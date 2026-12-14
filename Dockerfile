# syntax=docker/dockerfile:1
# Production images for the API and the web app, built from the repo root:
#   docker build --target api -t school-api .
#   docker build --target web -t school-web --build-arg API_URL=http://api:4000 .
# docker-compose.yml builds both with: docker compose --profile app up --build

ARG NODE_IMAGE=node:22-bookworm-slim

# ---- Everything installed and built once ------------------------------
FROM ${NODE_IMAGE} AS build
ENV TURBO_TELEMETRY_DISABLED=1 NEXT_TELEMETRY_DISABLED=1 CI=1
RUN corepack enable
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile
# Rewrites in next.config.ts are fixed at build time: the web image only
# ever forwards /api/* to this address.
ARG API_URL=http://api:4000
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
ENV API_URL=${API_URL} NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL} NEXT_OUTPUT=standalone
RUN pnpm turbo run build --filter=api --filter=web
# A self-contained copy of the API with production dependencies only.
RUN pnpm --filter api deploy --prod --legacy /deploy/api \
  && rm -rf /deploy/api/src /deploy/api/test

# ---- Database migrations and the optional demo seed --------------------
# Runs as the database owner (DATABASE_URL), then exits.
FROM build AS migrate
WORKDIR /repo/apps/api
CMD ["sh", "-c", "pnpm db:deploy && if [ \"$SEED_DEMO\" = \"true\" ]; then pnpm db:seed; fi"]

# ---- API runtime: the API's production dependencies only ---------------
FROM ${NODE_IMAGE} AS api
ENV NODE_ENV=production PORT=4000 STORAGE_DIR=/data/storage
WORKDIR /app
COPY --from=build --chown=node:node /deploy/api ./
RUN mkdir -p /data/storage && chown -R node:node /data
USER node
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=3s --retries=6 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main"]

# ---- Web runtime: Next.js standalone server ----------------------------
FROM ${NODE_IMAGE} AS web
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static apps/web/.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --retries=6 \
  CMD node -e "fetch('http://127.0.0.1:3000/login').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]
