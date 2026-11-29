"""Local diagnostics for bundled fixtures only. Never imported by the production worker."""
import argparse
import base64
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

from harness import ENTRY, PROLOGUE
from sandbox import assembly_command, build_toolchain, link_command, mode_for, permitted_elf
from worker import FIXTURES, SandboxFailure, evaluate, fixture_job, typed_fixtures, buffer_overflow_job

ALLOWED = {path.read_bytes() for path in FIXTURES.rglob("*.s")}


class TrustedQemu:
    def __init__(self, toolchain="binutils"):
        self.build_toolchain=build_toolchain(toolchain)
        self.tools={name:os.environ.get("ARM64_"+name.upper(),default) for name,default in (
            ("as","aarch64-linux-gnu-as"),("ld","aarch64-linux-gnu-ld"),
            ("nm","aarch64-linux-gnu-nm"),("objcopy","aarch64-linux-gnu-objcopy"),("qemu","qemu-aarch64"),("gcc","aarch64-linux-gnu-gcc"),
        )}

    def run(self,payload):
        source=base64.b64decode(payload["source"],validate=True)
        if source not in ALLOWED:
            raise SandboxFailure("diagnóstico restringido a archivos de prueba incluidos")
        with tempfile.TemporaryDirectory() as tmp:
            directory=Path(tmp)
            def tool(name,*args,**kwargs):
                return subprocess.run([self.tools[name],*args],cwd=tmp,capture_output=True,timeout=4,**kwargs)
            (directory/"student.s").write_bytes(source)
            if tool(*assembly_command("student.s","student.o",self.build_toolchain)).returncode:
                return {"buildError":"assembly_error"}
            symbols={fields[0]:fields[1] for line in tool("nm","-P","--defined-only","student.o",check=True).stdout.decode().splitlines() if len(fields:=line.split())>=2}
            mode=mode_for(symbols,payload["modes"],payload["symbol"])
            if not mode:
                return {"buildError":"link_error"}
            student="student.o"
            if mode=="program" and symbols.get("_start")=="t":
                tool("objcopy","--globalize-symbol=_start",student,"entry.o",check=True)
                student="entry.o"
            runs=[]
            linker=self.build_toolchain if mode=="program" else "binutils"
            for case in payload["cases"]:
                harness=payload["gate"] if mode=="program" else case["harness"]
                # qemu-user cannot install the guest's seccomp filter. Assemble
                # the exact production text first, then use a diagnostic entry.
                (directory/"native.s").write_text(harness,encoding="ascii")
                tool("as","-o","native.o","native.s",check=True)
                if tool(*link_command("native","native.o",student,linker)).returncode:
                    return {"buildError":"link_error"}
                diag=harness.replace(PROLOGUE,f".text\n.global {ENTRY}\n{ENTRY}:\n",1)
                (directory/"h.s").write_text(diag,encoding="ascii")
                tool("as","-o","h.o","h.s",check=True)
                tool(*link_command("case","h.o",student,linker),check=True)
                if not permitted_elf(directory/"case"):
                    runs.append({"state":"resource_limit"})
                    continue
                stdin=case.get("stdin","").encode() if mode=="program" else b""
                try:
                    run=subprocess.run([self.tools["qemu"],str(directory/"case")],input=stdin,capture_output=True,
                                       cwd=tmp,timeout=payload["timeoutMs"]/1000)
                except subprocess.TimeoutExpired:
                    runs.append({"state":"timeout"})
                    continue
                if run.returncode:
                    runs.append({"state":"runtime_error"})
                elif len(run.stdout)>payload["stdout"]:
                    runs.append({"state":"resource_limit"})
                else:
                    runs.append({"state":"output","data":base64.b64encode(run.stdout).decode()})
            return {"mode":mode,"runs":runs}


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--job",action="store_true",help="read a local portal fixture job from stdin")
    parser.add_argument("--toolchain",choices=("binutils","gcc"),default=os.getenv("ARM64_BUILD_TOOLCHAIN","binutils"))
    args=parser.parse_args()
    sandbox=TrustedQemu(args.toolchain)
    if args.job:
        print(json.dumps(evaluate(sandbox,json.load(sys.stdin))))
        return
    want={
        "01-correcto.s":["pass"]*4,"02-sintaxis.s":"assembly_error","03-incorrecto.s":["wrong"]*4,
        "04-ciclo.s":["timeout"]*4,"06-programa.s":["pass"]*4,"07-memoria.s":["resource_limit"]*4,
        "08-escritura.s":["runtime_error"]*4,"09-documentacion.s":["pass"]*4,"10-ciclo-programa.s":["timeout"]*4,"11-programa-local.s":["pass"]*4,
        "16-libc-no-permitida.s":"link_error","17-paridad-generada-gcc.s":["pass"]*4,
    }
    for name,expected in want.items():
        result=evaluate(sandbox,fixture_job(FIXTURES/name))
        actual=result.get("buildError",result.get("outcomes"))
        if actual!=expected:
            raise AssertionError((name,result))
        print(name,actual)
    for name,spec,tests in typed_fixtures():
        actual=evaluate(sandbox,fixture_job(FIXTURES/name,"TYPES",spec,tests))
        assert actual.get("outcomes")==["pass","pass"],(name,actual)
        print(name,actual["outcomes"])
    overflow=evaluate(sandbox,buffer_overflow_job())
    assert overflow.get("outcomes")==["runtime_error","runtime_error"],overflow
    print("15-buffer-fuera.s",overflow["outcomes"])


if __name__=="__main__":
    main()
