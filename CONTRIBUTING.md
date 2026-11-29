# Guía de contribución

¡Gracias por interesarte en **arm64-challenge**! Este es un repositorio académico de la materia *Lenguajes de Interfaz* (ARM64 Assembly en Raspberry Pi OS).

Al participar aceptas el [Código de Conducta](CODE_OF_CONDUCT.md).

## Cómo contribuir

1. Busca en los [issues](https://github.com/tectijuana/arm64-challenge/issues) si ya existe lo que quieres reportar o proponer.
2. Haz un fork y crea una rama: `git checkout -b tipo/descripcion-corta` (ej. `fix/syscall-write`).
3. Haz tus cambios y verifica que el portal arranque con `docker compose up --build` y que pasen las pruebas (ver [docs/instalacion.md](docs/instalacion.md#pruebas)).
4. Haz commit con mensajes claros (ver abajo) y abre un Pull Request.

## Entorno

- Portal: solo Docker con Compose (`docker compose up --build`); ver [docs/instalacion.md](docs/instalacion.md).
- Evaluador y ensamblador: AArch64 Linux (Raspberry Pi OS 64-bit, o VM/contenedor Linux arm64) con `as`, `ld`, `gdb`. En macOS no se puede ensamblar/ejecutar (Mach-O ≠ ELF).
- Usa solo datos sintéticos; nunca subas credenciales, `.env*` ni archivos de estudiantes.

## Estilo de código ensamblador

- Sintaxis GNU `as`, archivos `.s` (p. ej. `evaluator/fixtures/`).
- Comenta cada bloque lógico y documenta registros usados al inicio de cada rutina.
- Respeta AAPCS64: args en `x0`–`x7`, retorno en `x0`, preserva `x19`–`x28`, `x29` (FP) y `x30` (LR).
- Indentación con tabulador para instrucciones; etiquetas en la columna 0.
- Respeta `.editorconfig`.

## Mensajes de commit

Formato [Conventional Commits](https://www.conventionalcommits.org/es/):

```
feat: agrega jornada de ejercicios de arreglos
fix: corrige validación de entregas .s
docs: aclara instalación del evaluador en la Pi
```

## Pull Requests

- Un cambio lógico por PR.
- Describe qué cambia y por qué; enlaza el issue (`Closes #N`).
- Incluye cómo lo probaste (equipo, versión de SO).

## Integridad académica

Contribuye solo trabajo propio o con la atribución correspondiente, y respeta las políticas de tu institución.
