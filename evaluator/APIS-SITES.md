# Viabilidad de las APIs de Sites

Origen publicado, de acceso privado para el propietario:

`https://arm64-challenge-tecnm.ioteacher.chatgpt.site`

Todas las llamadas del evaluador son POST JSON por HTTPS con dos encabezados.

| Encabezado | Función |
| --- | --- |
| `OAI-Sites-Authorization: Bearer <token de servicio del Site>` | Sites valida y consume el encabezado. Permite llegar a la aplicación sin una sesión de navegador. |
| `Authorization: Bearer <token del evaluador>` | La aplicación verifica su credencial de servidor mediante comparación en tiempo constante. |
| `Content-Type: application/json` | Representación de la solicitud. |

El token de servicio no otorga identidad de docente y la aplicación conserva su autorización adicional por ruta. Los datos privados no se entregan a solicitudes anónimas. La prueba del dominio publicado, realizada desde el entorno de trabajo, se registra en [el reporte](REPORTE-FIX-3.3.md).

| Ruta | Contrato Fix 3.3 |
| --- | --- |
| `POST /api/judge/heartbeat` | `phase=challenge` crea un nonce de 30 segundos. `phase=confirm` consume el nonce una vez mediante HMAC-SHA256. `purpose=diagnostic` solo verifica HTTPS. `purpose=worker` declara versión, perfil, estado de autoprueba y versiones GNU. |
| `POST /api/judge/next` | Un heartbeat saludable y reciente permite solicitar una reserva atómica. HTTP 204 cuando no hay un folio autorizado disponible. El trabajo incluye el código original, SHA-256, IDs, intento, contrato, casos privados, versión de pruebas y vencimiento. |
| `POST /api/judge/result` | Recibe folio, reserva, versión de pruebas y resultados de los grupos. Calcula 10/45/15 en el Site y confirma con `{"ok":true}`. Repetir el mismo resultado conserva el acuse. Una reserva vencida o un reporte distinto para una reserva cerrada devuelve HTTP 409. |
| `POST /api/judge/inspect` | Devuelve estado, SHA-256, intento, fallas y puntuación persistida de un folio DEMO-001 autorizado. Se usa para comprobar el piloto. |

La firma es hexadecimal minúscula. El mensaje es el JSON UTF-8 compacto del arreglo `[purpose,challenge,3,version,architecture,sandbox,isolationSuite,profile,state,compiler,linker,gcc]`. Para diagnóstico los nueve campos de estado son `null`. Para un worker saludable se exige protocolo 3, versión 3.3, `aarch64`, `gvisor-runsc`, `u3-native-v1` y GNU compatible. La clave HMAC es el token del evaluador. Un desafío firmado comprueba posesión del secreto, frescura y recepción por el Site. Las pruebas nativas y la evidencia del piloto son las que acreditan la ejecución en la Pi.

Las reservas duran 180 segundos y tienen retroceso después de fallas. La recuperación se aplica en la siguiente solicitud de cola autorizada. Los folios fuera de DEMO-001 quedan fuera de reservas, inspección y recepción de resultados. El profesor elige los folios mediante el panel existente. La versión Fix 3.3 permite una reserva activa a la vez. El estado de conexión pierde vigencia a los 90 segundos sin confirmación del worker.

El transporte directo es compatible con la plataforma. El Site no hace conexiones a la Raspberry y el paquete no incluye escucha HTTP. SSH, Docker y el servicio de salud quedan fuera de internet. No se necesita un puente Cloudflare Workers/D1 adicional para este diseño.
