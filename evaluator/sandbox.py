"""Trusted driver inside gVisor. The submission never receives expected outputs."""
import base64
import json
import os
import platform
import resource
import shutil
import struct
import subprocess
import sys
from pathlib import Path

ENTRY = "__tecnm_arm64_entry"
ENVELOPE = 4_000_000
ELF_LIMIT = 32 * 1024 * 1024
ALLOWED_HEADERS = {0,1,4,6,0x6474e550,0x6474e551,0x6474e552,0x6474e553}


def tool_version(tool):
    return subprocess.check_output([tool,"--version"],timeout=3,text=True).splitlines()[0]


def build_toolchain(value):
    if value not in ("binutils","gcc"):
        raise ValueError("ARM64_BUILD_TOOLCHAIN debe ser binutils o gcc")
    return value


def assembly_command(source, output, toolchain):
    driver=["gcc","-c","-x","assembler"] if toolchain=="gcc" else ["as"]
    return driver+["-o",output,source]


def link_command(output, harness, student=None, toolchain="binutils"):
    if toolchain=="gcc":
        driver=["gcc","-nostdlib","-static","-no-pie","-fno-use-linker-plugin",
                "-Wl,--build-id=none,-e,"+ENTRY+",-z,noexecstack"]
    else:
        driver=["ld","-static","-z","noexecstack","-e",ENTRY]
    return driver+["-o",output,harness]+([student] if student else [])


def compile_file(command,error):
    try:
        result=subprocess.run(command,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,
                              stderr=subprocess.DEVNULL,timeout=4)
    except subprocess.TimeoutExpired:
        return "build_timeout"
    return error if result.returncode else None


def exports(path):
    with open("symbols","w+b") as out:
        subprocess.run(["nm","-P","--defined-only",path],check=True,timeout=4,stdout=out,stderr=subprocess.DEVNULL)
        out.seek(0)
        return {x[0]:x[1] for line in out.read(1_000_000).decode("ascii",errors="replace").splitlines()
                if len(x:=line.split())>=2}


def mode_for(symbols,modes,symbol):
    if "program" in modes and symbols.get("_start") in ("T","W","t"):
        return "program"
    if "function" in modes and symbols.get(symbol) in ("T","W"):
        return "function"
    return None


def permitted_elf(path):
    with open(path,"rb") as file:
        header=file.read(64)
        if len(header)!=64 or header[:7]!=b"\x7fELF\x02\x01\x01":
            return False
        etype,machine=struct.unpack_from("<HH",header,16)
        entry,phoff=struct.unpack_from("<QQ",header,24)
        phsize,count=struct.unpack_from("<HH",header,54)
        if (etype,machine)!=(2,183) or phsize!=56 or not 1<=count<=64:
            return False
        file.seek(phoff)
        memory=0
        executable=False
        for _ in range(count):
            raw=file.read(phsize)
            if len(raw)!=phsize:
                return False
            kind,flags,_,address,_,_,memsize,_=struct.unpack("<IIQQQQQQ",raw)
            if kind not in ALLOWED_HEADERS or (kind in (1,0x6474e551) and flags&3==3):
                return False
            if kind==1:
                memory+=memsize
                executable |= bool(flags&1 and address<=entry<address+memsize)
        return executable and memory<=ELF_LIMIT


def run_case(path,stdin,timeout_ms,stdout_limit):
    if not permitted_elf(path):
        return {"state":"resource_limit"}
    def limits():
        resource.setrlimit(resource.RLIMIT_NPROC,(1,1))
        resource.setrlimit(resource.RLIMIT_CPU,(2,2))
        resource.setrlimit(resource.RLIMIT_FSIZE,(stdout_limit+1,stdout_limit+1))
        resource.setrlimit(resource.RLIMIT_AS,(64*1024*1024,64*1024*1024))
    with open("result.bin","w+b") as out:
        try:
            child=subprocess.run(["./"+path],input=stdin,stdout=out,stderr=subprocess.DEVNULL,
                                 env={},timeout=timeout_ms/1000,preexec_fn=limits)
        except subprocess.TimeoutExpired:
            return {"state":"timeout"}
        if child.returncode:
            return {"state":"runtime_error"}
        out.seek(0)
        data=out.read(stdout_limit+1)
    if len(data)>stdout_limit:
        return {"state":"resource_limit"}
    return {"state":"output","data":base64.b64encode(data).decode("ascii")}


def link_harness(harness,output,student=None,toolchain="binutils"):
    Path("harness.s").write_text(harness,encoding="ascii")
    if compile_file(["as","-o","harness.o","harness.s"],"harness_error"):
        raise RuntimeError("trusted harness failed to assemble")
    return compile_file(link_command(output,"harness.o",student,toolchain),"link_error")


def verify_filter(probe):
    if link_harness(probe,"probe") or run_case("probe",b"",1500,8)!={"state":"output","data":"AQAAAAAAAAA="}:
        raise RuntimeError("sandbox filter did not pass its probe")


def main():
    if platform.machine()!="aarch64" or os.getuid()==0 or Path.cwd()!=Path("/work"):
        raise RuntimeError("invalid sandbox environment")
    raw=sys.stdin.buffer.read(ENVELOPE+1)
    if len(raw)>ENVELOPE:
        raise ValueError("input limit")
    job=json.loads(raw)
    toolchain=build_toolchain(job.get("buildToolchain","binutils"))
    if toolchain=="gcc" and not shutil.which("gcc"):
        raise RuntimeError("la imagen no contiene el perfil GCC")
    if job.get("version") is True:
        versions={"compiler":tool_version("as"),"linker":tool_version("ld"),"buildToolchain":toolchain}
        if toolchain=="gcc":
            versions["gcc"]=tool_version("gcc")
        return versions
    verify_filter(job["probe"])
    Path("student.s").write_bytes(base64.b64decode(job["source"],validate=True))
    failure=compile_file(assembly_command("student.s","student.o",toolchain),"assembly_error")
    if failure:
        return {"buildError":failure}
    try:
        symbols=exports("student.o")
    except (subprocess.CalledProcessError,subprocess.TimeoutExpired):
        return {"buildError":"link_error"}
    mode=mode_for(symbols,job["modes"],job["symbol"])
    if not mode or ENTRY in symbols:
        return {"buildError":"link_error"}
    cases=job["cases"]
    timeout=job["timeoutMs"]
    limit=job["stdout"]
    if not 1<=len(cases)<=24 or not 100<=timeout<=2000 or not 8<=limit<=4096:
        raise ValueError("invalid sandbox limits")
    runs=[]
    if mode=="program":
        student="student.o"
        if symbols.get("_start")=="t":
            failure=compile_file(["objcopy","--globalize-symbol=_start",student,"entry.o"],"link_error")
            if failure:
                return {"buildError":failure}
            student="entry.o"
        failure=link_harness(job["gate"],"student",student,toolchain)
        if failure:
            return {"buildError":failure}
    for case in cases:
        if mode=="function":
            failure=link_harness(case["harness"],"student","student.o")
            if failure:
                return {"buildError":failure}
        stdin=case["stdin"].encode("utf-8") if mode=="program" else b""
        if len(stdin)>65_536:
            raise ValueError("stdin limit")
        runs.append(run_case("student",stdin,timeout,limit))
    return {"mode":mode,"runs":runs}


if __name__=="__main__":
    print(json.dumps(main(),separators=(",",":")))
