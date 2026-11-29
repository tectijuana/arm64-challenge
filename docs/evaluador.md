# Cómo funciona la evaluación

El portal no ejecuta código de estudiantes. La evaluación técnica la hace un **worker en Python** en una **Raspberry Pi 5** (AArch64 nativa) que *llama al portal*: la Pi inicia toda la comunicación por HTTPS y el portal nunca se conecta a la Pi. No se abre ningún puerto en la Pi.

Para instalarlo: [instalación en la Pi 5](../evaluator/INSTALACION-PI5.md). Contrato de las APIs: [APIS-SITES.md](../evaluator/APIS-SITES.md).

## Flujo de una entrega

1. El estudiante sube su archivo `.s`. El portal lo guarda en R2, calcula su SHA-256, emite el **folio** y el comprobante PDF, y deja la entrega **en cola** (D1).
2. El worker envía un **heartbeat** autenticado con firma HMAC. Si es saludable y reciente, el portal lo marca como conectado.
3. El worker pide trabajo (`/api/judge/next`). El portal le **reserva** una entrega por 180 s y le envía el código, el contrato del ejercicio y los casos privados. Sin trabajo responde HTTP 204.
4. El worker ensambla, enlaza y ejecuta el código dentro de un contenedor **Docker + gVisor (`runsc`)**, sin red, de solo lectura, con límites de CPU, memoria, procesos y tiempo.
5. El worker devuelve el resultado (`/api/judge/result`). El portal calcula el puntaje técnico, lo guarda de forma idempotente y lo muestra al estudiante junto con el folio.
6. Si la reserva vence o el worker falla, la entrega **regresa a la cola** con retroceso y se reasigna; un resultado de una reserva vencida se rechaza con HTTP 409.

## Qué se evalúa

Cada ejercicio tiene un contrato en `evaluator/contracts-v1.json` (símbolo, entradas, salidas, registros, límites). El evaluador comprueba, en este orden:

- **Ensamblado y enlace** con GNU `as`/`ld` (perfil `binutils`) o `gcc` (perfil `gcc`). Una entrega que no ensambla o no enlaza obtiene 0 en la parte funcional.
- **Casos funcionales y de borde**, privados, contra el contrato del ejercicio.
- **Restricciones**: sin libc, sin syscalls bloqueadas, sin escritura al sistema de archivos, sin ciclos infinitos (tiempo límite) ni exceso de memoria.

La calificación del ejercicio usa la **rúbrica 70/30**: **70 puntos** técnicos (calculados por el evaluador) y **30 puntos** documentales (los asigna el docente). Un estudiante puede tener hasta tres intentos por ejercicio; el promedio general toma la mejor calificación completa de cada uno de los 40 ejercicios. El docente puede ajustar la parte técnica de forma persistente y reversible.

## Qué ve el docente

En **Conexión ARM64** el panel muestra el estado (conectado, ocupado, con error o desconectado), el último heartbeat, versión, perfil GNU, la cola y el historial de errores de infraestructura. Desde ahí se **habilita o pausa la evaluación estudiantil** (jornadas 01 a 04) y se autorizan los folios del piloto DEMO-001. Pausar conserva la cola y deja terminar la reserva en curso. Sin heartbeat durante 90 s el portal marca el evaluador como desconectado y las entregas esperan en cola.

## Seguridad

- Dos credenciales independientes: el token de servicio del Site y el token del evaluador (verificado en tiempo constante). Ninguno se guarda en el repositorio.
- El código del estudiante corre sin red, sin montajes del host y sin secretos, con un usuario sin privilegios.
- Los datos privados (código original, casos) no se entregan a solicitudes anónimas.

## Probar sin Raspberry Pi

El portal local con Docker Compose funciona sin evaluador: las entregas quedan en cola y el panel muestra "evaluador desconectado". `scripts/test-evaluator.mjs` verifica el protocolo (cola, reservas, reintentos) con un evaluador simulado. La ejecución real de ensamblador solo se prueba en Linux AArch64; en macOS no, porque genera Mach-O y no ELF.
