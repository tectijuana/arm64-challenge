# arm64-challenge

Portal académico **ARM64 Challenge — TecNM** (Lenguajes de Interfaz): asigna, recibe y evalúa ejercicios de ensamblador ARM64. Autor: René Solis R. (@IoTeacher). Licencia MIT.

## Stack

- Web: Vinext (Next.js sobre Vite) + React 19 + Tailwind/shadcn, en Cloudflare Workers.
- Datos: D1 (SQLite) vía Drizzle (`db/`, `drizzle/`), R2 para archivos.
- Evaluador: Python (`evaluator/`) en Raspberry Pi 5 nativa AArch64; contrato HTTPS en `evaluator/contracts-v1.json` y `lib/contracts.ts`. Ejercicios de prueba en `evaluator/fixtures/*.s` (algunos fallan a propósito).
- Banco de ejercicios: `data/bank.json`. Docs: `README.md` y `docs/` (instalación, evaluador, asistente, Wrangler, starter).

## Comandos

```sh
docker compose up --build                                    # portal en http://localhost:5173
docker compose exec portal node scripts/test-academic.mjs    # pruebas (con el contenedor en marcha)
docker compose exec portal node scripts/test-evaluator.mjs
docker compose exec portal node scripts/test-overall.mjs     # promedio general
docker compose down -v                                       # detener y borrar datos locales
```

Solo se usa Docker; no se instala Node en el host.

## Reglas

- Nunca versionar credenciales, tokens, `.env*`, archivos de estudiantes ni datos de producción.
- Conservar identificadores, folios y el contrato HTTPS del evaluador.
- Pruebas con datos sintéticos; no tocar la Pi de producción ni desplegar sin autorización.
- Ensamblador (evaluador/fixtures): GNU `as`, AArch64 Linux (ELF); no ensamblar/ejecutar en macOS (Mach-O).
