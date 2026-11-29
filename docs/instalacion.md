# Guía de instalación

Dos formas de ejecutar el portal en tu computadora. Ambas usan datos ficticios y emulan D1 y R2 localmente; no tocan producción ni la Raspberry Pi.

| Opción | Cuándo usarla |
| --- | --- |
| [A. Docker Compose](#a-docker-compose-recomendada) | Lo más simple: no instalas Node ni dependencias. |
| [B. Node.js](#b-nodejs-sin-docker) | Si vas a editar el código y quieres recarga en caliente (HMR). |

Después: [pruebas](#pruebas), [problemas frecuentes](#problemas-frecuentes) y [el evaluador](#el-evaluador-raspberry-pi-5).

## A. Docker Compose (recomendada)

**Requisitos:** Docker con Compose v2 y ~2 GB libres.

```sh
git clone https://github.com/tectijuana/arm64-challenge
cd arm64-challenge
docker compose up --build
```

La primera vez tarda ~1–2 minutos (construye la imagen). Docker se encarga de:

1. Construir la imagen sobre `node:22-bookworm-slim` e instalar y compilar el portal.
2. Crear un `.dev.vars` dentro de la imagen con `ARM64_OWNER_EMAIL=seedy@sites.test`, la cuenta docente de prueba.
3. Aplicar las migraciones `0000`–`0003` en una base D1 local.
4. Iniciar el servidor de desarrollo.

Abre <http://localhost:5173/>. Solo escucha en `127.0.0.1`: no queda expuesto a tu red.

El panel docente mostrará el **evaluador desconectado** hasta que la instancia reciba un *heartbeat* autenticado de un evaluador de prueba. Es lo esperado en una instalación local sin Raspberry Pi; las entregas ficticias quedan en cola.

El estado (D1 y R2 locales) persiste en el volumen `arm64-challenge-local_state`.

```sh
docker compose up            # volver a iniciar, conservando los datos
docker compose down          # detener
docker compose down -v       # detener y borrar los datos locales
```

<details>
<summary>Salida esperada (resumida)</summary>

```text
[+] up 4/4
 ✔ Image arm64-challenge-local-portal       Built
 ✔ Network arm64-challenge-local_default    Created
 ✔ Volume arm64-challenge-local_state       Created
 ✔ Container arm64-challenge-local-portal-1 Created
portal-1  |  ⛅️ wrangler 4.92.0
portal-1  | Migrations to be applied: 0000_tense_umar, 0001_flat_medusa,
portal-1  |                           0002_aromatic_gravity, 0003_curved_prima
portal-1  | 🌀 Executing on local database DB ... from .wrangler/state/v3/d1
portal-1  | 🚣 12 / 2 / 5 / 2 commands executed successfully.  (0000 ✅ 0001 ✅ 0002 ✅ 0003 ✅)
portal-1  |   vinext dev  (Vite 8.0.13)
portal-1  | Sites local sign-in: seedy@sites.test
portal-1  |   ➜  Local:   http://localhost:5173/
portal-1  |  GET /api/state 401        ← normal: aún no hay sesión
portal-1  |  GET /api/state 200
portal-1  |  POST /api/activate 200
portal-1  |  GET /api/admin/academic-integration 200
```

El primer `401` es normal: la sesión local se establece enseguida y las siguientes respuestas son `200`.

</details>

## B. Node.js (sin Docker)

**Requisitos:** Node.js `>=22.13.0` y npm. Funciona en Windows, macOS y Linux.

```sh
git clone https://github.com/tectijuana/arm64-challenge
cd arm64-challenge
npm run install:ci                                  # instalación con el lockfile (npm ci)
printf 'ARM64_OWNER_EMAIL=seedy@sites.test\n' > .dev.vars   # cuenta docente de prueba
npm run dev                                         # http://localhost:5173
```

- Inicia sesión simulada en <http://localhost:5173/signin-with-chatgpt?return_to=/> (entra como `seedy@sites.test`); cierra con `/signout-with-chatgpt?return_to=/`. Esta sesión solo existe en desarrollo local.
- Cambia el puerto con `npm run dev -- --port 4000`.
- Las migraciones de D1 se aplican con Wrangler; el procedimiento está en [docs/sites-starter.md](sites-starter.md#local-d1-migrations) (en inglés). Con Docker se aplican solas.

Otros comandos:

| Comando | Qué hace |
| --- | --- |
| `npm run build` | Compila el artefacto desplegable en `dist/`. |
| `npm start` | Sirve el build con Wrangler local (D1/R2 emulados). |
| `npm run lint` | Revisa el código con ESLint. |
| `npm run db:generate` | Genera migraciones Drizzle tras cambiar `db/schema.ts`. |

## Pruebas

Las pruebas de aceptación locales usan datos ficticios (`owner@example.test`, `student@example.test`) y leen el build de `dist/`:

```sh
npm run build
node scripts/test-academic.mjs      # portal: asignaciones, entregas, folios, comprobantes
node scripts/test-evaluator.mjs     # protocolo del evaluador: cola, leases, reintentos
```

## Problemas frecuentes

| Síntoma | Qué hacer |
| --- | --- |
| El puerto `5173` está ocupado | Detén el otro proceso, o usa `npm run dev -- --port 4000` (Node). |
| Quiero empezar con la base vacía | `docker compose down -v` y vuelve a levantar. |
| `npm` indica que no puede escribir su caché | Define otra ruta: `npm_config_cache=/ruta/escribible npm run install:ci`. |
| El `401` inicial en el log | Es normal; ver la salida esperada. |

## El evaluador (Raspberry Pi 5)

El portal funciona localmente sin evaluador: las entregas quedan en cola. La evaluación técnica real corre en una Raspberry Pi 5 con Raspberry Pi OS de 64 bits, Docker y gVisor (`runsc`).

- [Cómo funciona la evaluación](evaluador.md)
- [Instalación en la Pi 5 y prueba DEMO-001](../evaluator/INSTALACION-PI5.md)
- Variables del evaluador: [`evaluator/.env.example`](../evaluator/.env.example)

> macOS usa ejecutables Mach-O, no ELF: el ensamblador ARM64 de los ejercicios (`evaluator/fixtures/*.s`) se ensambla y ejecuta en Linux AArch64, no en la Mac.

## Seguridad

Usa solo datos ficticios. Nunca subas credenciales, `.env*`, `.dev.vars` ni archivos de estudiantes (ya están en `.gitignore`).
