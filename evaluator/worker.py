"""Outbound-only Linux AArch64 evaluator for the DEMO-001 pilot."""
import argparse
import base64
import binascii
import datetime as dt
import hashlib
import hmac
import json
import logging
import os
import platform
import re
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

from harness import Contract, program_gate
from sandbox import build_toolchain

PROTOCOL = 3
VERSION = "3.3"
HEARTBEAT_FIELDS = ("version", "architecture", "sandbox", "isolationSuite", "profile",
                    "state", "compiler", "linker", "gcc")
ISOLATION_SUITE = "u3-native-v1"
ENVELOPE = 4_000_000
SANDBOX = "gvisor-runsc"
SOURCE_LIMIT = 1_048_576
FIXTURES = Path(__file__).with_name("fixtures")
log = logging.getLogger("arm64-worker")


class SandboxFailure(Exception):
    pass


def json_bytes(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


class Sandbox:
    def __init__(self, image, socket, toolchain="binutils", pids_limit=256):
        if platform.system() != "Linux" or platform.machine() != "aarch64":
            raise SandboxFailure("Linux AArch64 nativo requerido")
        if not re.fullmatch(r"sha256:[0-9a-f]{64}", image or ""):
            raise SandboxFailure("ARM64_IMAGE debe contener el ID sha256 de una imagen local")
        if not socket.startswith("/") or "\x00" in socket:
            raise SandboxFailure("ARM64_DOCKER_SOCKET debe ser un socket Unix local")
        if type(pids_limit) is not int or not 32 <= pids_limit <= 256:
            raise SandboxFailure("ARM64_PIDS_LIMIT debe estar entre 32 y 256")
        self.pids_limit = pids_limit
        self.image = image
        self.build_toolchain = build_toolchain(toolchain)
        self.command = ["docker", "--host", "unix://" + socket]
        self.environment = {"PATH": os.defpath, "HOME": "/nonexistent", "LANG": "C"}
        try:
            info = subprocess.check_output(self.command + ["info", "--format", "{{json .}}"],
                                           timeout=8, env=self.environment, stderr=subprocess.DEVNULL)
            info = json.loads(info)
            runtime = info.get("Runtimes", {}).get("runsc", {})
            if Path(runtime.get("path") or "").name != "runsc" or runtime.get("runtimeArgs"):
                raise SandboxFailure("runtime runsc sin argumentos alternativos requerido")
            if info.get("CgroupVersion") != "2" or not all(info.get(key) for key in ("MemoryLimit", "PidsLimit", "CpuCfsQuota")):
                raise SandboxFailure("cgroups v2 con límites de memoria, CPU y procesos requeridos")
            info_image = subprocess.check_output(self.command + ["image", "inspect", "--format", "{{.Os}}/{{.Architecture}}", image],
                                                 timeout=8, env=self.environment, stderr=subprocess.DEVNULL)
            if info_image.strip() != b"linux/arm64":
                raise SandboxFailure("imagen Linux arm64 local requerida")
        except (OSError, subprocess.SubprocessError, ValueError) as exc:
            raise SandboxFailure("No se pudo verificar Docker y runsc") from exc

    def run(self, payload):
        name = "arm64-job-" + uuid.uuid4().hex
        command = self.command + [
            "run", "--name", name, "--rm", "--pull=never", "--runtime=runsc", "--network=none",
            "--read-only", "--cap-drop=ALL", "--security-opt=no-new-privileges=true", "--user=65534:65534",
            "--cpus=1", "--memory=128m", "--memory-swap=128m", f"--pids-limit={self.pids_limit}", "--ipc=none",
            "--ulimit", "fsize=8388608:8388608", "--ulimit", "nofile=64:64", "--ulimit", "core=0:0",
            "--tmpfs", "/work:rw,exec,nosuid,nodev,size=16m,mode=1777", "--log-driver=none",
            "-i", self.image,
        ]
        try:
            result = subprocess.run(command, input=json_bytes({**payload,"buildToolchain":self.build_toolchain}), stdout=subprocess.PIPE,
                                    stderr=subprocess.DEVNULL, env=self.environment, timeout=75, check=True)
            if len(result.stdout) > 256_000:
                raise SandboxFailure("respuesta del sandbox fuera de límite")
            return json.loads(result.stdout)
        except (OSError, subprocess.SubprocessError, ValueError) as exc:
            # Docker runs the sandbox independently of the CLI process.
            try:
                subprocess.run(self.command + ["rm", "-f", name], timeout=5, env=self.environment,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            except (OSError, subprocess.SubprocessError):
                log.error("No se pudo retirar el sandbox %s", name)
            raise SandboxFailure("sandbox sin respuesta válida") from exc


PILOT = json.loads(Path(__file__).with_name("contracts-v1.json").read_text(encoding="utf-8"))
PROBE_CONTRACT = Contract(PILOT["C01-P009"])
FILTER_PROBE = PROBE_CONTRACT.function([7]) + """
.text
paridad:
    and x0, x0, #1
    ret
"""


def version_of(spec, tests):
    raw = json.dumps({"spec":spec,"tests":tests},ensure_ascii=False,sort_keys=True,separators=(",",":"),allow_nan=False)
    return f"e{spec['schema']}-" + hashlib.sha256(raw.encode("utf-8")).hexdigest()



def evaluate(sandbox, job):
    try:
        if job["protocol"] != PROTOCOL or job["variantId"] != job["assignmentId"] or not isinstance(job["attempt"], int) or job["attempt"] < 1:
            raise ValueError("invalid job metadata")
        for key in ("id", "lease", "assignmentId"):
            uuid.UUID(job[key])
        if not job["studentId"] or job["exerciseId"] != job["contract"]["id"]:
            raise ValueError("invalid job assignment")
        encoded = job["sourceBase64"]
        if not isinstance(encoded, str) or len(encoded) > 1_398_104:
            raise ValueError("source outside limit")
        source = base64.b64decode(encoded, validate=True)
        if not 0 < len(source) <= SOURCE_LIMIT or not hmac.compare_digest(hashlib.sha256(source).hexdigest(), job["sha"]):
            return {"infrastructure": True, "code": "source_integrity"}
        spec = job["spec"]
        tests = job["tests"]
        if not hmac.compare_digest(job["testVersion"],version_of(spec,tests)):
            raise ValueError("invalid test version")
        contract = Contract(spec)
        cases = contract.prepare(tests)
        if contract.symbol and contract.symbol!=job["contract"].get("symbol"):
            raise ValueError("symbol mismatch")
        payload = {"source":encoded,"cases":[case for case,_ in cases],"probe":FILTER_PROBE,
                   "modes":contract.modes,"symbol":contract.symbol,"gate":program_gate(),
                   "timeoutMs":contract.timeout,"stdout":contract.stdout}
        if len(json_bytes(payload))>ENVELOPE:
            raise ValueError("sandbox envelope too large")
    except (AttributeError, KeyError, ValueError, TypeError, OverflowError):
        return {"infrastructure": True, "code": "contract_invalid"}

    try:
        response = sandbox.run(payload)
        build_error = response.get("buildError")
        if build_error in ("assembly_error", "link_error", "build_timeout"):
            return {"assembly": False, "buildError": build_error, "functionalPassed": 0, "edgePassed": 0, "outcomes": []}
        runs = response["runs"]
        mode = response["mode"]
        if mode not in contract.modes or len(runs) != len(cases):
            raise SandboxFailure("wrong number of results")
        outcomes = []
        for run, (_,want) in zip(runs,cases):
            state = run["state"]
            if state in ("timeout", "runtime_error", "resource_limit"):
                outcomes.append(state)
                continue
            if state != "output":
                raise SandboxFailure("invalid test status")
            output = base64.b64decode(run["data"], validate=True)
            outcomes.append("pass" if contract.compare(mode,output,want) else "wrong")
        split = len(tests["functional"])
        return {"assembly": True, "functionalPassed": outcomes[:split].count("pass"),
                "edgePassed": outcomes[split:].count("pass"), "outcomes": outcomes}
    except (SandboxFailure, KeyError, TypeError, AttributeError, binascii.Error):
        return {"infrastructure": True, "code": "sandbox_unavailable"}


def fixture_job(file, exercise="C01-P009", spec=None, tests=None):
    source = file.read_bytes()
    assignment = str(uuid.uuid4())
    spec = spec or PILOT[exercise]
    tests = tests or {"functional":[{"inputs":["7"],"expected":["1"]},{"inputs":["-8"],"expected":["0"]}],
                      "edge":[{"inputs":["0"],"expected":["0"]},{"inputs":["-2"],"expected":["0"]}]}
    return {
        "protocol": PROTOCOL,"id":str(uuid.uuid4()),"lease":str(uuid.uuid4()),"studentId":"DEMO-001",
        "assignmentId":assignment,"variantId":assignment,"exerciseId":exercise,"attempt":1,
        "contract":{"id":exercise,"symbol":spec.get("symbol"),"revision":1},"spec":spec,
        "testVersion":version_of(spec,tests),"tests":tests,
        "sourceBase64":base64.b64encode(source).decode("ascii"),"sha":hashlib.sha256(source).hexdigest(),
    }


def typed_fixtures():
    common={"schema":1,"modes":["function"],"limits":{"functional":4,"edge":4,"timeoutMs":1000,"stdout":256}}
    text={"type":"utf8","max":24}
    fp={"type":"f64"}
    array={"type":"i64_array","max":4}
    def cases(inputs,results):
        return {group:[{"inputs":[value],"expected":[expected]}] for group,value,expected in zip(("functional","edge"),inputs,results)}
    return [
        ("12-utf8.s",{**common,"symbol":"copia","inputs":[text],"outputs":[text],"args":["x0/x1"],"result":"buffer:x2"},
         cases(("Tijuana á",""),("Tijuana á",""))),
        ("13-f64.s",{**common,"symbol":"doble","inputs":[fp],"outputs":[{**fp,"absTol":"1e-12","relTol":"1e-12"}],"args":["d0"],"result":["d0"]},
         cases(("0.1","-0.125"),("0.2","-0.25"))),
        ("14-arreglo.s",{**common,"symbol":"inverso","inputs":[array],"outputs":[array],"args":["x0/x1"],"result":"buffer:x2"},
         cases((["1","-3","7"],[]),(["7","-3","1"],[]))),
    ]


def buffer_overflow_job():
    return fixture_job(FIXTURES/"15-buffer-fuera.s","C01-P066",tests={
        "functional":[{"inputs":["3","2","1"],"expected":["3","2","1"]}],
        "edge":[{"inputs":["-1","-2","-3"],"expected":["-1","-2","-3"]}],
    })


def self_test(sandbox):
    versions = sandbox.run({"version":True})
    if not versions.get("compiler","").startswith("GNU assembler") or not versions.get("linker","").startswith("GNU ld"):
        raise SandboxFailure("Herramientas GNU requeridas")
    if versions.get("buildToolchain")!=sandbox.build_toolchain or (sandbox.build_toolchain=="gcc" and not versions.get("gcc")):
        raise SandboxFailure("Perfil de construcción incompatible")
    fixtures = {
        "01-correcto.s":["pass"]*4,
        "02-sintaxis.s":"assembly_error",
        "03-incorrecto.s":["wrong"]*4,
        "04-ciclo.s":["timeout"]*4,
        "05-syscall-bloqueada.s":["runtime_error"]*4,
        "06-programa.s":["pass"]*4,
        "07-memoria.s":["resource_limit"]*4,
        "08-escritura.s":["runtime_error"]*4,
        "09-documentacion.s":["pass"]*4,
        "10-ciclo-programa.s":["timeout"]*4,
        "11-programa-local.s":["pass"]*4,
        "16-libc-no-permitida.s":"link_error",
        "17-paridad-generada-gcc.s":["pass"]*4,
        "18-clone-bloqueado.s":["runtime_error"]*4,
    }
    for name,want in fixtures.items():
        result=evaluate(sandbox,fixture_job(FIXTURES/name))
        if result.get("buildError",result.get("outcomes"))!=want:
            raise SandboxFailure("Autoprueba falló: "+name)
        log.info("Autoprueba real superada: %s",name)
    for name,spec,tests in typed_fixtures():
        result=evaluate(sandbox,fixture_job(FIXTURES/name,"TYPES",spec,tests))
        if result.get("outcomes")!=["pass","pass"]:
            raise SandboxFailure("Autoprueba de tipo falló: "+name)
    if evaluate(sandbox,buffer_overflow_job()).get("outcomes")!=["runtime_error","runtime_error"]:
        raise SandboxFailure("El arnés no detectó la escritura fuera del búfer")
    class Offline:
        def run(self,_payload):
            raise SandboxFailure("controlled transport fixture")
    if evaluate(Offline(),fixture_job(FIXTURES/"01-correcto.s"))!={"infrastructure":True,"code":"sandbox_unavailable"}:
        raise SandboxFailure("Clasificación de fallas incorrecta")
    return versions


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_args, **_kwargs):
        return None


class Portal:
    def __init__(self, address, token, site_token):
        url = urllib.parse.urlsplit(address)
        if url.scheme != "https" or not url.hostname or url.username or url.password or url.path not in ("", "/") or url.query or url.fragment:
            raise ValueError("ARM64_SITE_URL debe contener el origen HTTPS de Sites")
        if not re.fullmatch(r"[!-~]{32,256}", token) or not re.fullmatch(r"[!-~]{1,2048}", site_token):
            raise ValueError("Falta la credencial de evaluador o la autorización de servicio de Sites")
        self.address = address.rstrip("/")
        self.token = token
        self.site_token = site_token
        self.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())

    def call(self, endpoint, body, *, evaluator_auth=True):
        headers = {
            "OAI-Sites-Authorization": "Bearer " + self.site_token,
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        if evaluator_auth:
            headers["Authorization"] = "Bearer " + self.token
        request = urllib.request.Request(self.address + "/api/judge/" + endpoint, data=json_bytes(body), headers=headers)
        try:
            with self.opener.open(request, timeout=6) as response:
                if response.status == 204:
                    return 204, None
                raw = response.read(ENVELOPE + 1)
                if len(raw) > ENVELOPE or response.headers.get_content_type() != "application/json":
                    return 0, None
                return response.status, json.loads(raw)
        except urllib.error.HTTPError as error:
            status = error.code
            error.close()
            return status, None
        except (OSError, ValueError):
            return 0, None


def result_payload(job, report):
    return {"id": job["id"], "lease": job["lease"], "testVersion":job["testVersion"], **report}


def deliver(portal, job, report, sleep=time.sleep):
    payload = result_payload(job, report)
    expires = dt.datetime.fromisoformat(job["expires"])
    for delay in (0, 1, 2, 4, 8, 12):
        if dt.datetime.now(dt.timezone.utc) + dt.timedelta(seconds=delay) >= expires:
            break
        sleep(delay)
        status, confirmation = portal.call("result", payload)
        if status == 200 and confirmation == {"ok": True}:
            return True
        if status and status < 500 and status not in (408, 429):
            break
    return False


def heartbeat(portal, *, purpose="worker", versions=None, profile=None):
    status, response = portal.call("heartbeat", {"purpose": purpose, "phase": "challenge"})
    if status != 200 or not isinstance(response, dict) or response.get("protocol") != PROTOCOL:
        return status, None
    challenge = response.get("challenge")
    if not isinstance(challenge, str) or not re.fullmatch(r"[a-f0-9-]{36}", challenge):
        return 0, None
    fields = dict.fromkeys(HEARTBEAT_FIELDS)
    if purpose == "worker":
        fields.update(version=VERSION, architecture="aarch64", sandbox=SANDBOX,
                      isolationSuite=ISOLATION_SUITE, profile=profile,
                      state="ready" if versions else "error")
        if versions:
            fields.update(compiler=versions["compiler"], linker=versions["linker"], gcc=versions.get("gcc"))
    signed = json_bytes([purpose, challenge, PROTOCOL, *fields.values()])
    proof = hmac.new(portal.token.encode("ascii"), signed, hashlib.sha256).hexdigest()
    return portal.call("heartbeat", {"phase": "confirm", "purpose": purpose, "protocol": PROTOCOL,
                                     "challenge": challenge, "proof": proof, **fields})


def confirmed(status, response, purpose):
    return status == 200 and isinstance(response, dict) and response.get("ok") is True and response.get("purpose") == purpose


def sandbox_from_env():
    return Sandbox(os.getenv("ARM64_IMAGE"), os.getenv("ARM64_DOCKER_SOCKET", "/var/run/docker.sock"),
                   os.getenv("ARM64_BUILD_TOOLCHAIN", "binutils"), int(os.getenv("ARM64_PIDS_LIMIT", "256")))


def portal_from_env():
    return Portal(os.getenv("ARM64_SITE_URL", ""), os.getenv("ARM64_EVALUATOR_TOKEN", ""),
                  os.getenv("ARM64_SITES_SERVICE_TOKEN", ""))


def serve(portal):
    profile = build_toolchain(os.getenv("ARM64_BUILD_TOOLCHAIN", "binutils"))
    sandbox = versions = None
    next_check = next_heartbeat = 0.0
    ready = False
    while True:
        now = time.monotonic()
        if now >= next_check:
            try:
                sandbox = sandbox_from_env()
                versions = self_test(sandbox)
            except SandboxFailure as error:
                versions = None
                log.error("%s", error)
            next_check = time.monotonic() + (300 if versions else 30)
            next_heartbeat = 0.0
        if time.monotonic() >= next_heartbeat:
            status, response = heartbeat(portal, versions=versions, profile=profile)
            ready = bool(versions) and confirmed(status, response, "worker")
            if not ready:
                log.warning("Heartbeat sin autorización para obtener trabajo. HTTP %s", status or "sin respuesta")
            next_heartbeat = time.monotonic() + (15 if ready else 8)
        if ready:
            status, job = portal.call("next", {})
            if status == 200 and isinstance(job, dict):
                try:
                    report = evaluate(sandbox, job)
                    if not deliver(portal, job, report):
                        log.warning("Resultado sin confirmar para entrega %s", job.get("id"))
                except (KeyError, TypeError, ValueError):
                    log.error("Respuesta de cola no válida")
                next_heartbeat = 0.0
                continue
            if status not in (200, 204):
                ready = False
                log.warning("Cola no disponible. HTTP %s", status or "sin respuesta")
        time.sleep(3)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    if args.self_test:
        print(json.dumps(self_test(sandbox_from_env())))
        return
    if os.getenv("ARM64_WORKERS", "1") != "1":
        raise ValueError("Fix 3.3 admite un solo worker")
    serve(portal_from_env())


if __name__ == "__main__":
    try:
        main()
    except (SandboxFailure, ValueError) as error:
        raise SystemExit(str(error)) from None
