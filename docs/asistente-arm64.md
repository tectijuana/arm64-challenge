# Asistente Académico ARM64 · Integración opcional

El panel docente identifica al plugin privado ARM64 Assembly Tutor for RaspbianOS Linux de Rene Solis Reyes. La disponibilidad del plugin en ChatGPT y la autorización para invocarlo desde Sites son independientes. Durante Update 4 no se pudo verificar una acción oficialmente invocable para este sitio. El estado publicado es **Plugin no conectado** y la última prueba de comunicación figura sin realizar.

## Flujo disponible

- El docente prepara una consulta con una guía local y puede abrir ChatGPT por separado para seleccionar el plugin en su cuenta.
- El sitio nunca incorpora el archivo del alumno a la guía ni inicia solicitudes de IA. La revisión externa solo debe utilizar material anonimizado y autorizado.
- El docente puede pegar un JSON con cinco objetos de puntuación y justificación. El orden corresponde a encabezado, solución en alto nivel, comentarios técnicos, reflexión y evidencia Asciinema.
- La propuesta permanece como borrador en la pantalla. El docente modifica los puntos y los aprueba explícitamente. La aprobación guarda únicamente la rúbrica documental definitiva y su evento en la bitácora.
- El evaluador Linux sigue siendo el único componente que ensambla, enlaza, ejecuta y registra la nota técnica.

## Preparación de una integración futura

Antes de habilitarla, verifica el identificador canónico del plugin, la elegibilidad de la acción en Sites y la conexión y el consentimiento del docente. Para un servicio autorizado alternativo, fija su origen y sus operaciones desde el servidor y exige autenticación y permisos equivalentes. En ambos casos valida una consulta real sin datos estudiantiles y registra su fecha y resultado antes de indicar conexión.

El adaptador futuro debe validar permisos y forma de la solicitud, mostrar al docente el material exacto que se compartirá, y rechazar cualquier archivo o dato personal sin autorización explícita. Las invocaciones y resultados pertenecen a una cola persistente independiente, con reservas idempotentes y un máximo global de diez trabajos en ejecución. La propuesta se guarda separada de las notas y se presenta con origen verificable, justificaciones y control docente. El registro técnico conserva códigos de error y marcas de tiempo sin almacenar datos sensibles ni credenciales. Los borradores manuales y la evaluación Linux siguen disponibles durante fallas de integración.
