# arm64-challenge

Portal académico **ARM64 Challenge — TecNM** (Lenguajes de Interfaz): asigna, recibe y evalúa ejercicios de ensamblador ARM64. Autor: René Solis R. (@IoTeacher). Licencia MIT.

## Stack

- Web: Vinext (Next.js sobre Vite) + React 19 + Tailwind/shadcn, en Cloudflare Workers.
- Datos: D1 (SQLite) vía Drizzle (`db/`, `drizzle/`), R2 para archivos.
- Evaluador: Python (`evaluator/`) en Raspberry Pi 5 nativa AArch64; contrato HTTPS en `evaluator/contracts-v1.json` y `lib/contracts.ts`. Ejercicios de prueba en `evaluator/fixtures/*.s` (algunos fallan a propósito).
- Banco de ejercicios: `data/bank.json`. Docs: `README.md` y `docs/` (instalación, evaluador, asistente, Wrangler, starter).

## Comandos

```sh
npm run install:ci   # dependencias
npm run dev          # desarrollo (vinext, :5173, loopback)
npm run build        # compila a dist/
npm start            # sirve el build con wrangler local
npm run lint
node scripts/test-academic.mjs ; node scripts/test-evaluator.mjs   # pruebas
```

## Reglas

- Nunca versionar credenciales, tokens, `.env*`, archivos de estudiantes ni datos de producción.
- Conservar identificadores, folios y el contrato HTTPS del evaluador.
- Pruebas con datos sintéticos; no tocar la Pi de producción ni desplegar sin autorización.
- Ensamblador (evaluador/fixtures): GNU `as`, AArch64 Linux (ELF); no ensamblar/ejecutar en macOS (Mach-O).
