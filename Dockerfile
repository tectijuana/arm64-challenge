FROM node:22-bookworm-slim
WORKDIR /app
ENV WRANGLER_SEND_METRICS=false
COPY . .
RUN npm run install:ci && npm run build
RUN node -e 'const fs = require("node:fs"); const path = "dist/server/wrangler.json"; const config = JSON.parse(fs.readFileSync(path, "utf8")); config.d1_databases.find(({ binding }) => binding === "DB").migrations_dir = "../../drizzle"; fs.writeFileSync(path, JSON.stringify(config));'
RUN printf '%s\n' 'ARM64_OWNER_EMAIL=seedy@sites.test' > .dev.vars
CMD ["sh", "-ec", "node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 migrations apply DB --local --config dist/server/wrangler.json --persist-to .wrangler/state && exec npm run dev -- --hostname 0.0.0.0"]
