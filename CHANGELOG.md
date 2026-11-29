# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y versionado [SemVer](https://semver.org/lang/es/).

## [Sin publicar]

### Agregado

- Código fuente del portal ARM64 Challenge — TecNM: Vinext, Cloudflare D1/R2 con Drizzle, banco de ejercicios y evaluador Python para Raspberry Pi 5.
- Licencia MIT, `CITATION.cff` y avisos de terceros.
- Comunidad: `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`, `SECURITY.md`, plantillas de issues y pull requests, `CODEOWNERS`.
- Configuración del repo: `.editorconfig`, `.gitattributes`, `CLAUDE.md`.
- Documentación en español: README con bienvenida y mapa de documentación, `docs/instalacion.md` (solo Docker Compose: instalación, operación, pruebas y problemas frecuentes), guía de Wrangler/Cloudflare y diagrama de arquitectura.

### Cambiado

- La documentación se reorganiza en `docs/`: `EVALUADOR.md` → `docs/evaluador.md`, `ASISTENTE-ARM64.md` → `docs/asistente-arm64.md`, y el README del starter pasa a `docs/sites-starter.md` como referencia en inglés.
- `.gitignore` conserva `evaluator/.env.example` (excepción `!.env.example`).
- `docs/wrangler-cloudflare.md`: la sección 5 describe cómo usa Wrangler este proyecto (configuración generada en `dist/server/wrangler.json`, sin `wrangler.jsonc`).
- `evaluator/INSTALACION-PI5.md`: la instalación y actualización en la Pi usan `git clone` / `git pull` en lugar del ZIP de la versión Fix 3.3.

- `evaluator/INSTALACION-PI5.md`: sección de requisitos, sección 0 para preparar la Pi (Docker, gVisor/`runsc`, cgroups), aviso sobre `ARM64_SITE_URL` y tabla de problemas frecuentes.
- `docs/evaluador.md` reescrito: flujo de una entrega, qué se evalúa, rúbrica 70/30, panel docente y seguridad.
- Promedio general sobre 40 ejercicios (`lib/overall-grade.ts`, panel en el inicio del estudiante) y su prueba `scripts/test-overall.mjs`.

### Eliminado

- CI de GitHub Actions y Dependabot (el CI es interno).
- `corrida.md`: su contenido pasó a `docs/instalacion.md` como salida esperada.
- Enlace a `REPORTE-FIX-3.3.md` en `evaluator/APIS-SITES.md` (archivo no incluido en el repo).
