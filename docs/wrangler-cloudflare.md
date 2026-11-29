**⛅️ Wrangler 4.92.0** es una herramienta de línea de comandos (CLI) desarrollada por **Cloudflare**, utilizada para desarrollar, configurar y desplegar aplicaciones web en su infraestructura de computación en la nube.

Si aparece durante la compilación o publicación de una aplicación en **ChatGPT Sites**, es un indicio de que el proceso de despliegue utiliza tecnología de Cloudflare Workers.

Wrangler no es un modelo de inteligencia artificial ni una herramienta exclusiva de OpenAI. El número `4.92.0` corresponde a la versión de Wrangler que está utilizando ese proceso.

## **1. ¿Qué función cumple Wrangler?**

| Componente         | Función                                                    |
| ------------------ | ---------------------------------------------------------- |
| Cloudflare Workers | Ejecución del backend sin servidor dedicado.               |
| Wrangler           | Compilación, configuración y despliegue.                   |
| D1                 | Base de datos SQL basada en SQLite.                        |
| R2                 | Almacenamiento de archivos y objetos, similar a Amazon S3. |
| KV                 | Almacenamiento de clave-valor.                             |
| Secrets            | Administración de credenciales y variables secretas.       |

Wrangler permite administrar estos servicios, aunque no necesariamente todos están disponibles dentro de ChatGPT Sites.

## **2. Arquitectura de ChatGPT Sites**

![Arquitectura de ChatGPT Sites: ChatGPT/Codex → Build → Wrangler 4.92.0 → Cloudflare Workers → D1, R2 y HTTPS](../img/arquitectura.png)

Representación conceptual del proceso de publicación de una aplicación con almacenamiento persistente.

## **3. Comandos principales**

```
# Consultar versión
npx wrangler --version

# Ejecutar aplicación localmente
npx wrangler dev

# Desplegar aplicación
npx wrangler deploy

# Consultar registros de ejecución
npx wrangler tail

# Consultar bases de datos
npx wrangler d1 list

# Consultar versiones
npx wrangler versions list
```

Estos comandos corresponden a un entorno de Cloudflare con los permisos correspondientes. No implican acceso directo a la infraestructura administrada por OpenAI.

## **4. Equivalencias con AWS**

| Cloudflare   | Equivalente aproximado en AWS |
| ------------ | ----------------------------- |
| Workers      | AWS Lambda                    |
| Wrangler     | AWS SAM CLI                   |
| D1           | Amazon RDS                    |
| R2           | Amazon S3                     |
| KV           | Amazon DynamoDB               |
| Workers Logs | Amazon CloudWatch             |

## **5. Wrangler en este proyecto**

El portal usa Cloudflare Workers con dos enlaces (*bindings*) declarados en `.openai/hosting.json`: `DB` (D1) y `BUCKET` (R2). En local, Wrangler emula ambos servicios (ver [instalación](instalacion.md)).

Este proyecto **no incluye `wrangler.jsonc`**: la configuración de Wrangler se genera al compilar, en `dist/server/wrangler.json` (`npm run build`). Las migraciones SQL están en `drizzle/`.

Llevar el portal a una cuenta propia de Cloudflare es posible en principio (mismos bindings `DB` y `BUCKET`, migraciones de `drizzle/`), pero requiere crear la configuración de despliegue y **no está probado ni documentado en este repositorio**. Conservar la comunicación HTTPS con el evaluador en la Raspberry Pi 5 exigiría además actualizar `ARM64_SITE_URL` en `evaluator/.env.example`.

## **Documentación oficial**

- [Cloudflare Wrangler](https://developers.cloudflare.com/workers/wrangler/)
- [Configuración de Wrangler](https://developers.cloudflare.com/workers/wrangler/configuration/)
- [Repositorio oficial de Wrangler en GitHub](https://github.com/cloudflare/workers-sdk)
- [Documentación de ChatGPT Sites](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites)
