<img width="1895" height="1065" alt="image" src="https://github.com/user-attachments/assets/10e3b4ff-6c9b-46bc-9490-05cab62eca0d" />


# ARM64 Challenge — TecNM

👋 **¡Bienvenido!** Este es el portal académico de **Lenguajes de Interfaz** del TecNM Campus Tijuana: una plataforma para **asignar, entregar y evaluar ejercicios de ensamblador ARM64** (AArch64 en Raspberry Pi OS).

Está pensado para dos públicos:

- 🎓 **Docentes y alumnos del curso:** ver cómo funciona el portal, probarlo en tu computadora y consultar cómo se evalúan las entregas.
- 🛠️ **Quien quiera aprender o adaptar el proyecto:** el código es abierto (MIT). Puedes leerlo, ejecutarlo, modificarlo y reutilizarlo para tus propios cursos.

> Este repositorio es material educativo. Si algo no queda claro, abre un [issue](https://github.com/tectijuana/arm64-challenge/issues); toda mejora es bienvenida.

## Contenido

1. [¿Qué hace el portal?](#qué-hace-el-portal)
2. [Arquitectura](#arquitectura)
3. [Inicio rápido (5 minutos)](#inicio-rápido-5-minutos)
4. [Mapa de la documentación](#mapa-de-la-documentación)
5. [Estructura del repositorio](#estructura-del-repositorio)
6. [Contribuir, seguridad y licencia](#contribuir-seguridad-y-licencia)
7. [Autor](#autor)

## ¿Qué hace el portal?

- **Ocho jornadas de cinco ejercicios** de ensamblador ARM64, tomados de un banco de problemas.
- **Docentes:** asignan ejercicios del banco por jornada, administran la convocatoria y revisan entregas, comprobantes e historial.
- **Alumnos:** entregan su programa `.s`, reciben un folio con comprobante en PDF y consultan su calificación.
- **Evaluación técnica real:** una **Raspberry Pi 5** nativa AArch64 ensambla, enlaza y ejecuta cada entrega en un entorno aislado (Docker + gVisor) y devuelve el resultado al portal. El evaluador es quien inicia toda la comunicación HTTPS: toma trabajos de una cola y reporta resultados.
- **Rúbrica 70/30:** la parte técnica la califica el evaluador Linux; la parte documental, el docente.

## Arquitectura

![Arquitectura: ChatGPT/Codex → Build → Wrangler → Cloudflare Workers → D1, R2 y HTTPS](img/arquitectura.png)

| Pieza | Tecnología |
| --- | --- |
| Portal web y API | [Vinext](https://github.com/cloudflare/vinext) (Next.js sobre Vite), React 19, Tailwind y shadcn |
| Ejecución | Cloudflare Workers |
| Base de datos | Cloudflare D1 (SQLite) con Drizzle ORM |
| Archivos | Cloudflare R2 |
| Evaluador | Worker en Python sobre Raspberry Pi 5 (AArch64) con Docker |

## Inicio rápido (5 minutos)

Necesitas [Docker](https://docs.docker.com/get-docker/) con Compose.

```sh
git clone https://github.com/tectijuana/arm64-challenge
cd arm64-challenge
docker compose up --build
```

Cuando veas `Local: http://localhost:5173/`, abre <http://localhost:5173/>. El portal arranca con una **cuenta docente ficticia** (`seedy@sites.test`) y una base de datos local vacía: no necesitas cuentas ni credenciales.

¿Necesitas la salida esperada, las pruebas, cómo reiniciar los datos o actualizar? Consulta la **[guía de instalación](docs/instalacion.md)**.

## Mapa de la documentación

| Quiero… | Lee |
| --- | --- |
| Instalar y ejecutar el portal (Docker) | [docs/instalacion.md](docs/instalacion.md) |
| Entender cómo se evalúan las entregas | [docs/evaluador.md](docs/evaluador.md) |
| Instalar el evaluador en la Raspberry Pi 5 | [evaluator/INSTALACION-PI5.md](evaluator/INSTALACION-PI5.md) |
| Conocer el contrato de las APIs entre portal y evaluador | [evaluator/APIS-SITES.md](evaluator/APIS-SITES.md) |
| Saber qué hace el asistente académico opcional | [docs/asistente-arm64.md](docs/asistente-arm64.md) |
| Entender Wrangler y el despliegue en Cloudflare | [docs/wrangler-cloudflare.md](docs/wrangler-cloudflare.md) |
| Consultar la referencia técnica del starter (en inglés) | [docs/sites-starter.md](docs/sites-starter.md) |
| Avisos de terceros y procedencia del banco de ejercicios | [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) |

## Estructura del repositorio

```text
app/          Interfaz y rutas de la API del portal
components/   Componentes de interfaz (shadcn)
lib/          Lógica académica: jornadas, evaluación, contratos y folios
db/, drizzle/ Esquema de D1 y migraciones SQL
data/         Banco de ejercicios (bank.json)
evaluator/    Worker Python, Dockerfiles, fixtures .s y guías para la Raspberry Pi
worker/       Punto de entrada del Worker de Cloudflare
scripts/      Utilidades de instalación, desarrollo, build y pruebas
docs/         Documentación
```

## Contribuir, seguridad y licencia

- 🤝 [Guía de contribución](CONTRIBUTING.md) y [Código de Conducta](CODE_OF_CONDUCT.md).
- 🔒 Para reportar vulnerabilidades usa la [política de seguridad](SECURITY.md); no abras un issue público.
- 📄 Licencia [MIT](LICENSE): puedes usar, copiar y adaptar el código conservando el aviso de copyright.
- 📚 Si lo usas en un trabajo académico, cítalo con [CITATION.cff](CITATION.cff) (GitHub ofrece el botón *Cite this repository*).

## Autor

**René Solis R.** ([@IoTeacher](https://github.com/IoTeacher)) · TecNM Campus Tijuana.
