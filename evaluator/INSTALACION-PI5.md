# Instalación y actualización en Raspberry Pi 5

Esta guía deja una Raspberry Pi 5 física funcionando como evaluador del portal. Para entender qué hace el evaluador antes de instalarlo, lee [cómo funciona la evaluación](../docs/evaluador.md).

## Requisitos

- Raspberry Pi 5 con **Raspberry Pi OS de 64 bits** (`uname -m` debe dar `aarch64`), acceso `sudo` y red con salida TCP 443. No se abre ningún puerto de entrada.
- Acceso de **propietario** al portal publicado, para obtener el token de servicio y guardar el secreto del evaluador (sección 2).
- Una Mac o PC con terminal privada para generar el token del evaluador (`openssl rand -hex 32`).
- Tiempo: la preparación de la sección 0 y la construcción de las imágenes de la sección 1 tardan varios minutos.

El flujo completo es: **0** preparar la Pi → **1** construir imágenes y diagnosticar → **2** instalar y configurar secretos → **3** diagnosticar HTTPS → **4** probar DEMO-001 → **5** dejarla en operación. Al final hay una tabla de [problemas frecuentes](#problemas-frecuentes).

## 0. Preparar la Pi (una sola vez)

> Los comandos de esta sección siguen la documentación oficial de Docker y gVisor. Valídalos en tu Pi; si una URL o paquete cambió, prevalece la documentación oficial.

**Sistema al día y Git:**

```bash
sudo apt update && sudo apt full-upgrade -y
sudo apt install -y git curl ca-certificates gnupg python3
```

**Docker.** Descarga el script oficial, revísalo y ejecútalo:

```bash
curl -fsSL https://get.docker.com -o get-docker.sh
less get-docker.sh
sudo sh get-docker.sh
sudo systemctl enable --now docker
```

**gVisor (`runsc`)**, el runtime que aísla el código de los estudiantes, registrado en Docker:

```bash
curl -fsSL https://gvisor.dev/archive.key | sudo gpg --dearmor -o /usr/share/keyrings/gvisor-archive-keyring.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/gvisor-archive-keyring.gpg] https://storage.googleapis.com/gvisor/releases release main" | sudo tee /etc/apt/sources.list.d/gvisor.list >/dev/null
sudo apt update && sudo apt install -y runsc
sudo runsc install
sudo systemctl restart docker
sudo docker run --rm --runtime=runsc hello-world
```

`runsc install` agrega el runtime a `/etc/docker/daemon.json` **sin argumentos adicionales**; el worker rechaza un `runsc` con `runtimeArgs`. No cambies esa entrada.

**Límites de memoria (cgroups v2).** Revisa que el controlador `memory` esté activo:

```bash
grep -w memory /sys/fs/cgroup/cgroup.controllers
```

Si no imprime nada, edita `/boot/firmware/cmdline.txt` (es **una sola línea**: agrega al final, separado por un espacio, sin saltos de línea) `cgroup_enable=memory cgroup_memory=1` y reinicia con `sudo reboot`. Si después `docker info` advierte que no hay soporte de límite de swap, agrega también `swapaccount=1`.

Continúa con la sección 1, cuyo primer bloque verifica que todo quedó bien.

## 1. Verificar el host y construir las dos imágenes

En la Pi, clona el repositorio (si falta Git: `sudo apt install -y git`) y entra al directorio `evaluator`. Si ya lo clonaste antes, el mismo comando lo actualiza con `git pull`:

```bash
git clone https://github.com/tectijuana/arm64-challenge || git -C arm64-challenge pull
cd arm64-challenge/evaluator
uname -m
getconf PAGESIZE
grep -w memory /sys/fs/cgroup/cgroup.controllers
sudo docker info --format 'Runtimes={{json .Runtimes}} cgroup={{.CgroupVersion}} memory={{.MemoryLimit}} pids={{.PidsLimit}} CPU={{.CpuCfsQuota}}'
python3 -c 'import json, ssl, urllib.request'
sudo docker build --platform linux/arm64 -f Dockerfile.binutils -t tecnm-arm64:3.3-binutils .
sudo docker build --platform linux/arm64 -f Dockerfile.gcc -t tecnm-arm64:3.3-gcc .
binutils_image="$(sudo docker image inspect --format '{{.Id}}' tecnm-arm64:3.3-binutils)"
gcc_image="$(sudo docker image inspect --format '{{.Id}}' tecnm-arm64:3.3-gcc)"
sudo env ARM64_PIDS_LIMIT=256 python3 test_toolchain_native.py --binutils-image "$binutils_image" --gcc-image "$gcc_image"
```

El host preparado reporta `aarch64`, páginas de 4096 bytes, cgroups v2, los tres límites activos y `runsc`. El diagnóstico nativo prueba ambas imágenes con contenedores nuevos y material de prueba de confianza. Comprueba cinco contratos, versiones de GNU, sintaxis, libc rechazada, bucle infinito, restricciones de syscall y controles de memoria. El valor 256 es el punto de partida funcional validado por el docente en la Pi para la configuración anterior. La aprobación de seguridad de Fix 3.3 queda pendiente.

## 2. Instalar archivos y configurar secretos

Si hay un worker anterior activo, detén su unidad por su nombre antes de continuar. Esto libera la ejecución local y deja que el Site recupere reservas vencidas. Los comandos conservan la configuración existente y copian una versión nueva del código.

```bash
if ! id tecnm-arm64 >/dev/null 2>&1; then
  sudo useradd --system --user-group --no-create-home --shell /usr/sbin/nologin tecnm-arm64
fi
sudo install -d -m 0755 /opt/tecnm-arm64
sudo install -d -m 0700 /etc/tecnm-arm64
sudo install -d -m 0700 -o tecnm-arm64 -g tecnm-arm64 /var/lib/tecnm-arm64
if sudo systemctl is-active --quiet tecnm-arm64-evaluator.service; then
  sudo systemctl stop tecnm-arm64-evaluator.service
fi
if sudo test -d /opt/tecnm-arm64/evaluator; then
  sudo cp -a /opt/tecnm-arm64/evaluator "/opt/tecnm-arm64/evaluator.backup.$(date -u +%Y%m%dT%H%M%SZ)"
fi
sudo install -d -m 0755 /opt/tecnm-arm64/evaluator/fixtures
sudo install -m 0644 *.py contracts-v1.json /opt/tecnm-arm64/evaluator/
sudo cp -r fixtures/. /opt/tecnm-arm64/evaluator/fixtures/
if ! sudo test -e /etc/tecnm-arm64/evaluator.env; then
  sudo install -m 0600 .env.example /etc/tecnm-arm64/evaluator.env
fi
sudo chmod 0600 /etc/tecnm-arm64/evaluator.env
sudo install -m 0644 tecnm-arm64-evaluator.service /etc/systemd/system/
sudo systemctl daemon-reload
printf 'ARM64_IMAGE=%s\n' "$binutils_image"
sudoedit /etc/tecnm-arm64/evaluator.env
```

En `evaluator.env`, usa el ID impreso para `ARM64_IMAGE`. Mantén `ARM64_BUILD_TOOLCHAIN=binutils` y `ARM64_WORKERS=1`. Para el perfil GCC, asigna el ID de `tecnm-arm64:3.3-gcc` y cambia el perfil a `gcc`.

Los dos secretos tienen propósitos independientes:

- `ARM64_SITES_SERVICE_TOKEN` es el token de servicio del Site **ARM64 Challenge — TecNM**, disponible para el propietario mediante el acceso de servicio de Sites. Es el valor `siwc_bypass_bearer_token` del proyecto. En el archivo se guarda el valor sin el prefijo `Bearer`. Limita su uso al dominio del proyecto.
- `ARM64_EVALUATOR_TOKEN` es un valor aleatorio independiente. Genéralo en un entorno local privado con `openssl rand -hex 32`. Guárdalo también como secreto de ejecución `ARM64_EVALUATOR_TOKEN` en la configuración de Sites del proyecto y publica la versión Fix 3.3 con la revisión nueva de secretos. Usa el mismo valor en `evaluator.env`. Si existe un token reservado para el diagnóstico de publicación, reemplázalo por el que quedará custodiado en la Pi.

`ARM64_SITE_URL` ya apunta al dominio del portal del curso. Si publicas el portal en otro dominio, cámbialo por el origen HTTPS nuevo (sin ruta final). Los dos tokens son secretos: nunca los pegues en el repositorio, en capturas ni en mensajes; el archivo `evaluator.env` debe quedar con permisos `0600`.

El acceso al socket Docker lo tiene la cuenta de servicio del host, que es privilegiada frente a Docker. Los contenedores de ejecución reciben cero montajes del host y cero secretos. La unidad requiere salida TCP 443 al Site y resolución DNS normal. Su configuración no publica puertos.

## 3. Diagnosticar HTTPS desde la Pi

Con el servicio permanente aún detenido:

```bash
sudo systemd-run --wait --collect --pipe \
  -p User=tecnm-arm64 -p SupplementaryGroups=docker \
  -p EnvironmentFile=/etc/tecnm-arm64/evaluator.env \
  /usr/bin/python3 /opt/tecnm-arm64/evaluator/diagnose_https.py
```

La salida esperada son tres HTTP 401 cuando se omite el token del evaluador y HTTP 200 para el desafío autenticado. El diagnóstico no cambia el estado operativo ni reserva entregas.

## 4. Probar DEMO-001 de principio a fin

1. Inicia sesión como propietario. Entra a DEMO-001 y busca **C01-P009 · Paridad de un entero**. Debe haber tres intentos disponibles en este ejercicio. Los archivos siguientes son fixtures del paquete y se suben como tres entregas individuales porque el Site admite un archivo por ejercicio dentro de cada lote.
2. Sube, por separado, `01-correcto.s`, `02-sintaxis.s` y `03-incorrecto.s`. Descarga los tres PDF y conserva los folios completos. Confirma que aparecen en cola con SHA-256 y nombre de archivo.
3. Desde **Conexión ARM64**, guarda únicamente esos tres folios en el campo de piloto. Mantén detenido el servicio permanente mientras corre la prueba.
4. Sustituye los valores de las tres variables por los folios correspondientes y ejecuta desde la Pi:

```bash
folio_correcto='FOLIO_COMPLETO_DE_01'
folio_sintaxis='FOLIO_COMPLETO_DE_02'
folio_incorrecto='FOLIO_COMPLETO_DE_03'
evidencia="/var/lib/tecnm-arm64/demo-001-$(date -u +%Y%m%dT%H%M%SZ).json"
sudo systemd-run --wait --collect --pipe \
  -p User=tecnm-arm64 -p SupplementaryGroups=docker \
  -p EnvironmentFile=/etc/tecnm-arm64/evaluator.env \
  /usr/bin/python3 /opt/tecnm-arm64/evaluator/demo_integration.py \
    --correct "$folio_correcto" --syntax "$folio_sintaxis" --wrong "$folio_incorrecto" \
    --evidence "$evidencia"
sudo cat "$evidencia"
```

La prueba ejecuta primero las autopruebas reales con Docker y runsc. Interrumpe deliberadamente una reserva al omitir el resultado inicial y mantiene el heartbeat durante el tiempo de recuperación. Verifica una reserva nueva, el rechazo del resultado antiguo, el mismo folio, SHA-256, número de intento, bytes originales, acuse idempotente y nota persistida. Resultados técnicos esperados de los fixtures: **70/70** correcto, **0/70** sintaxis, **10/70** incorrecto porque ensambla y enlaza. La espera normal de recuperación supera tres minutos. El script verifica que el rechazo de la reserva antigua devuelve HTTP 409.

5. En el historial del Site, recarga y verifica las tres calificaciones técnicas, los mismos folios y los PDF. Descarga de nuevo el código fuente original y coteja `sha256sum` con el PDF y la evidencia. Conserva los PDF, el JSON y la hora del heartbeat como evidencia del piloto. Guarda el campo de folios vacío para pausar nuevas reservas.

## 5. Operación 24/7 para folios de piloto

Tras verificar el piloto, el propietario puede dejar la unidad encendida. El Site conserva en cola las entregas de estudiantes reales.

```bash
sudo systemctl enable --now tecnm-arm64-evaluator.service
sudo systemctl status tecnm-arm64-evaluator.service
sudo journalctl -u tecnm-arm64-evaluator.service -n 80 --no-pager
```

Para pausar nuevas reservas, guarda vacío el campo de folios. Para detener el worker, usa `sudo systemctl stop tecnm-arm64-evaluator.service`. Una reserva que ya salió puede finalizar mientras está vigente. Conserva el archivo privado de entorno y los respaldos locales al actualizar. Un worker Fix 3.2 requiere el protocolo anterior y no es compatible con este Site Fix 3.3.


## Problemas frecuentes

| Síntoma | Causa probable y qué hacer |
| --- | --- |
| `docker info` no muestra `runsc` en `Runtimes` | Falta registrar gVisor. Ejecuta `sudo runsc install && sudo systemctl restart docker` (sección 0). |
| El worker dice `runtime runsc sin argumentos alternativos requerido` | `/etc/docker/daemon.json` tiene `runtimeArgs` en `runsc`. Déjalo como lo dejó `runsc install`, sin argumentos. |
| `grep -w memory /sys/fs/cgroup/cgroup.controllers` no imprime nada | Activa el controlador en `/boot/firmware/cmdline.txt` y reinicia (sección 0). |
| `ARM64_IMAGE debe contener el ID sha256 de una imagen local` | `ARM64_IMAGE` está vacío o no es el ID. Imprímelo con el `printf 'ARM64_IMAGE=%s\n' "$binutils_image"` de la sección 2 y cópialo en `evaluator.env`. |
| `ARM64_PIDS_LIMIT debe estar entre 32 y 256` | Corrige el valor en `evaluator.env`. |
| El servicio no arranca en una máquina que no es Pi | La unidad exige `ConditionArchitecture=arm64`. Instálala solo en la Pi. |
| El diagnóstico HTTPS devuelve 401 aun con tokens | El token del evaluador de `evaluator.env` no coincide con el secreto `ARM64_EVALUATOR_TOKEN` del Site, o el Site no se republicó después de guardarlo. Vuelve a guardarlos iguales. |
| El diagnóstico HTTPS no llega al Site | Revisa DNS, la hora de la Pi y que el token de servicio esté sin el prefijo `Bearer` y corresponda al dominio de `ARM64_SITE_URL`. |
| El portal muestra "Evaluador desconectado" | El estado pierde vigencia a los 90 s sin confirmación. Revisa `sudo systemctl status tecnm-arm64-evaluator.service` y `sudo journalctl -u tecnm-arm64-evaluator.service -n 80 --no-pager`. |
| Las entregas se quedan en cola | Revisa en **Conexión ARM64** que el evaluador esté conectado y que la evaluación estudiantil esté habilitada, o que el folio esté autorizado en el piloto. Las entregas fuera de esa autorización esperan en cola. |
| Un resultado se rechaza con HTTP 409 | La reserva venció (dura 180 s) o ya se cerró con otro reporte. Es esperado en la prueba DEMO-001; en operación normal el sitio reasigna la entrega en la siguiente solicitud. |
| Actualizar el worker | `git -C arm64-challenge pull`, repite la sección 2 (conserva `evaluator.env` y respalda la versión anterior) y vuelve a correr el diagnóstico de la sección 1. |
