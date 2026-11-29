"""Verify the published HTTPS path without changing worker readiness or leasing a job."""
import sys

from worker import confirmed, heartbeat, portal_from_env


def main():
    portal = portal_from_env()
    rejected = True
    for endpoint in ("heartbeat", "next", "result"):
        status, _ = portal.call(endpoint, {}, evaluator_auth=False)
        print(f"POST /api/judge/{endpoint} sin token del evaluador: HTTP {status or 'sin respuesta'}")
        rejected &= status == 401
    status, response = heartbeat(portal, purpose="diagnostic")
    print(f"Desafío HTTPS autenticado: HTTP {status or 'sin respuesta'}")
    if not rejected or not confirmed(status, response, "diagnostic"):
        sys.exit("Diagnóstico HTTPS incompleto.")
    print(f"Desafío confirmado por Sites a las {response['at']} (UTC).")


if __name__ == "__main__":
    try:
        main()
    except ValueError as error:
        raise SystemExit(str(error)) from None
