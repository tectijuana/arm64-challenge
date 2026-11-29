"""Native outbound integration. Requires three explicit, newly uploaded DEMO-001 folios."""
import argparse
import base64
import hashlib
import json
import time
import uuid
from pathlib import Path

from worker import (FIXTURES, PROTOCOL, confirmed, deliver, evaluate, heartbeat, portal_from_env,
                    result_payload, sandbox_from_env, self_test)

CASES = {
    "correct": ("01-correcto.s", 70),
    "syntax": ("02-sintaxis.s", 0),
    "wrong": ("03-incorrecto.s", 10),
}


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def read(portal, folio):
    status, result = portal.call("inspect", {"id": folio})
    require(status == 200 and isinstance(result, dict), f"Folio {folio}: inspección HTTP {status}")
    return result


def connect(portal, sandbox, versions):
    status, response = heartbeat(portal, versions=versions, profile=sandbox.build_toolchain)
    require(confirmed(status, response, "worker"), f"Heartbeat ARM64 sin confirmar, HTTP {status}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for case in CASES:
        parser.add_argument("--" + case, required=True, type=uuid.UUID)
    parser.add_argument("--evidence", type=Path, required=True)
    args = parser.parse_args()
    known = {str(getattr(args, case)): name_score for case, name_score in CASES.items()}
    require(len(known) == len(CASES), "Usa tres folios distintos.")
    portal, sandbox = portal_from_env(), sandbox_from_env()
    originals = {}
    for folio, (filename, _) in known.items():
        original = (FIXTURES / filename).read_bytes()
        state = read(portal, folio)
        require(state["status"] == "pending" and state["technical"] is None and state["sha"] == hashlib.sha256(original).hexdigest(),
                f"Folio {folio}: se espera un archivo de prueba original recién recibido y en cola.")
        originals[folio] = (original, state)
    versions = self_test(sandbox)
    connect(portal, sandbox, versions)

    expired = None
    evidence = []
    finished = set()
    deadline = time.monotonic() + 420
    last_heartbeat = time.monotonic()
    while len(finished) < len(known) and time.monotonic() < deadline:
        if time.monotonic() - last_heartbeat >= 15:
            connect(portal, sandbox, versions)
            last_heartbeat = time.monotonic()
        status, job = portal.call("next", {})
        if status == 204:
            time.sleep(3)
            continue
        require(status == 200 and isinstance(job, dict), f"Reserva HTTP {status}")
        folio = job["id"]
        require(folio in known and folio not in finished and job["exerciseId"] == "C01-P009", "Reserva ajena a los tres casos de paridad.")
        original, before = originals[folio]
        require(job["protocol"] == PROTOCOL and job["sha"] == before["sha"] and job["attempt"] == before["attempt"] and
                base64.b64decode(job["sourceBase64"], validate=True) == original, f"Archivo o intento alterado: {folio}")
        if expired is None:
            expired = (folio, job["lease"], result_payload(job, {"infrastructure": True, "code": "sandbox_unavailable"}))
            print(f"Reserva interrumpida deliberadamente para {folio}. Se espera el vencimiento real.", flush=True)
            continue
        recovered = expired[0] == folio
        if recovered:
            require(job["lease"] != expired[1], "Se reutilizó una reserva interrumpida.")
            stale, _ = portal.call("result", expired[2])
            require(stale == 409, f"Reserva antigua no rechazada: HTTP {stale}")
        report = evaluate(sandbox, job)
        require(not report.get("infrastructure"), f"Falla de infraestructura: {folio}")
        require(deliver(portal, job, report), f"Resultado sin confirmar: {folio}")
        repeated, ack = portal.call("result", result_payload(job, report))
        require(repeated == 200 and ack == {"ok": True}, f"Confirmación repetida no idempotente: {folio}")
        saved = read(portal, folio)
        require(saved["status"] == "evaluated" and saved["technical"] == known[folio][1] and
                saved["sha"] == before["sha"] and saved["attempt"] == before["attempt"], f"Persistencia incorrecta: {folio}")
        if recovered:
            require(saved["infraFailures"] == before["infraFailures"] + 1, "La desconexión no quedó trazada.")
        evidence.append({"folio": folio, "sha256": saved["sha"], "attempt": saved["attempt"],
                         "technical": saved["technical"], "detail": json.loads(saved["detail"]), "recovered": recovered})
        finished.add(folio)
        last_heartbeat = 0
        print(f"{folio} · resultado confirmado y persistido · {saved['technical']}/70", flush=True)
    require(len(finished) == len(known), "El piloto no terminó en el plazo previsto.")
    with args.evidence.open("x", encoding="utf-8") as report:
        json.dump({"site": portal.address, "toolchain": versions, "results": evidence}, report, ensure_ascii=False, indent=2)
        report.write("\n")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, RuntimeError) as error:
        raise SystemExit(str(error)) from None
