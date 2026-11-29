# Corrida local con Docker Compose

Registro de una ejecución local del portal ARM64 Challenge — TecNM con Docker Compose (Vinext + Wrangler 4.92.0, D1 local emulado).

## Resultado

| Paso | Estado |
| --- | --- |
| Build de la imagen (`node:22-bookworm-slim`, `npm run install:ci && npm run build`) | ✅ 72 s |
| Volumen `arm64-challenge-local_state` y red creados | ✅ |
| Migraciones D1 `0000`–`0003` aplicadas en la base local | ✅ |
| Servidor `vinext dev` (Vite 8.0.13) en `http://localhost:5173/` | ✅ |
| Sesión local de prueba: `seedy@sites.test` (cuenta ficticia) | ✅ |
| Endpoints `/api/state`, `/api/activate`, `/api/admin/*` | ✅ 200 |

El primer `GET /api/state` devuelve 401 porque aún no hay sesión; después responde 200.

## Cómo reproducirlo

```sh
git clone https://github.com/tectijuana/arm64-challenge
cd arm64-challenge
docker compose up --build
```

Abre <http://localhost:5173/>. El estado local (D1/R2 emulados) persiste en el volumen `arm64-challenge-local_state`. Para empezar de cero: `docker compose down -v`.

## Salida de la terminal

```text
❯ docker compose up --build
[+] Building 69.9s (14/14) FINISHED
 => [internal] load build definition from Dockerfile                          0.0s
 => [internal] load metadata for docker.io/library/node:22-bookworm-slim      1.5s
 => [internal] load .dockerignore                                             0.0s
 => [1/6] FROM docker.io/library/node:22-bookworm-slim@sha256:be979e55...     7.7s
 => [internal] load build context                                             0.1s
 => [2/6] WORKDIR /app                                                        0.3s
 => [3/6] COPY . .                                                            0.0s
 => [4/6] RUN npm run install:ci && npm run build                            28.3s
 => [5/6] RUN node -e '... dist/server/wrangler.json ...'                     0.4s
 => [6/6] RUN printf '%s\n' 'ARM64_OWNER_EMAIL=seedy@sites.test' > .dev.vars  0.1s
 => exporting to image                                                       31.3s
 => => naming to docker.io/library/arm64-challenge-local-portal:latest        0.0s
 => => unpacking to docker.io/library/arm64-challenge-local-portal:latest     8.1s
[+] up 4/4
 ✔ Image arm64-challenge-local-portal       Built                            72.0s
 ✔ Network arm64-challenge-local_default    Created                           0.0s
 ✔ Volume arm64-challenge-local_state       Created                           0.0s
 ✔ Container arm64-challenge-local-portal-1 Created                           0.3s
Attaching to portal-1
portal-1  |  ⛅️ wrangler 4.92.0
portal-1  | ───────────────────
portal-1  | Resource location: local
portal-1  |
portal-1  | Migrations to be applied:
portal-1  | ┌───────────────────────────┐
portal-1  | │ name                      │
portal-1  | ├───────────────────────────┤
portal-1  | │ 0000_tense_umar.sql       │
portal-1  | │ 0001_flat_medusa.sql      │
portal-1  | │ 0002_aromatic_gravity.sql │
portal-1  | │ 0003_curved_prima.sql     │
portal-1  | └───────────────────────────┘
portal-1  | ? About to apply 4 migration(s)
portal-1  | Your database may not be available to serve requests during the migration, continue?
portal-1  | 🤖 Using fallback value in non-interactive context: yes
portal-1  | 🌀 Executing on local database DB (00000000-0000-4000-8000-000000000000) from .wrangler/state/v3/d1:
portal-1  | 🚣 12 commands executed successfully.   (0000 ✅)
portal-1  | 🚣 2 commands executed successfully.    (0001 ✅)
portal-1  | 🚣 5 commands executed successfully.    (0002 ✅)
portal-1  | 🚣 2 commands executed successfully.    (0003 ✅)
portal-1  |
portal-1  | > site-creator-vinext-starter@0.1.0 dev
portal-1  | > node scripts/run-framework.mjs dev --hostname 0.0.0.0
portal-1  |
portal-1  |   vinext dev  (Vite 8.0.13)
portal-1  |
portal-1  | Sites local sign-in: seedy@sites.test
portal-1  | Using secrets defined in .dev.vars
portal-1  |   ➜  Local:   http://localhost:5173/
portal-1  |   ➜  Network: http://172.18.0.2:5173/
portal-1  |  GET / 200 in 1.9s
portal-1  |  GET /api/state 401 in 352ms
portal-1  |  GET / 200 in 95ms
portal-1  |  GET /api/state 200 in 25ms
portal-1  |  POST /api/activate 200 in 52ms
portal-1  |  GET /api/state 200 in 21ms
portal-1  |  GET /api/admin/academic-integration 200 in 33ms
portal-1  |  GET /api/admin/data 200 in 29ms
portal-1  |  GET /api/admin/connection 200 in 73ms
```

> Resumen del registro original: se omitieron las líneas repetidas de capas de Docker, los tableros intermedios de migraciones y las repeticiones de `GET /api/admin/connection`.
