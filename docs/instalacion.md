# Guía de instalación

El portal se ejecuta **solo con Docker**: no necesitas instalar Node.js ni dependencias. Usa datos ficticios y emula D1 y R2 localmente; no toca producción ni la Raspberry Pi.

Contenido: [instalar](#instalar) · [operar](#operar) · [pruebas](#pruebas) · [problemas frecuentes](#problemas-frecuentes) · [el evaluador](#el-evaluador-raspberry-pi-5)

## Instalar

**Requisitos:** Docker con Compose v2 ([Docker Desktop](https://docs.docker.com/get-docker/) en macOS y Windows) y ~2 GB libres.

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

Abre <http://localhost:5173/>. Solo escucha en `127.0.0.1`: no queda expuesto a tu red. Entras automáticamente como `seedy@sites.test`.

El panel docente mostrará el **evaluador desconectado** hasta que la instancia reciba un *heartbeat* autenticado de un evaluador de prueba. Es lo esperado en una instalación local sin Raspberry Pi; las entregas ficticias quedan en cola.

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

## Operar

El estado (D1 y R2 locales) persiste en el volumen `arm64-challenge-local_state`.

```sh
docker compose up            # volver a iniciar, conservando los datos
docker compose down          # detener
docker compose down -v       # detener y borrar los datos locales
git pull && docker compose up --build   # actualizar a la última versión
```

## Pruebas

Las pruebas de aceptación usan datos ficticios (`owner@example.test`, `student@example.test`). Con el contenedor en marcha, en otra terminal:

```sh
docker compose exec portal node scripts/test-academic.mjs     # portal: asignaciones, entregas, folios, comprobantes
docker compose exec portal node scripts/test-evaluator.mjs    # protocolo del evaluador: cola, leases, reintentos
docker compose exec portal node scripts/test-overall.mjs      # promedio general sobre 40 ejercicios
```

Las pruebas del portal y del evaluador terminan con una línea `PASS: ...`; la del promedio imprime `OK 11/11`. Cualquier fallo termina con código distinto de cero.

## Problemas frecuentes

| Síntoma | Qué hacer |
| --- | --- |
| El puerto `5173` está ocupado | Detén el otro proceso, o cambia en `compose.yaml` el mapeo a `"127.0.0.1:4000:5173"` y abre `http://localhost:4000/`. |
| Quiero empezar con la base vacía | `docker compose down -v` y vuelve a levantar. |
| El `401` inicial en el log | Es normal; ver la salida esperada. |
| Docker indica que no puede conectar con el demonio | Abre Docker Desktop (o inicia el servicio de Docker) y reintenta. |

## El evaluador (Raspberry Pi 5)

El portal funciona localmente sin evaluador: las entregas quedan en cola. La evaluación técnica real corre en una Raspberry Pi 5 con Raspberry Pi OS de 64 bits, Docker y gVisor (`runsc`).

- [Cómo funciona la evaluación](evaluador.md): flujo de una entrega, rúbrica 70/30 y qué ve el docente.
- [Instalación en la Pi 5 y prueba DEMO-001](../evaluator/INSTALACION-PI5.md): requisitos, preparar la Pi (Docker, gVisor, cgroups), secretos, diagnóstico, operación 24/7 y problemas frecuentes.
- Variables del evaluador: [`evaluator/.env.example`](../evaluator/.env.example)

> macOS usa ejecutables Mach-O, no ELF: el ensamblador ARM64 de los ejercicios (`evaluator/fixtures/*.s`) se ensambla y ejecuta en Linux AArch64, no en la Mac.

## Seguridad

Usa solo datos ficticios. Nunca subas credenciales, `.env*`, `.dev.vars` ni archivos de estudiantes (ya están en `.gitignore`).
