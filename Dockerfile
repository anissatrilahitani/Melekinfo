# syntax=docker/dockerfile:1

# ---- build ----
FROM node:22-alpine AS build
WORKDIR /app
# Server kecil (RAM 1 GiB): batasi heap Node supaya build tidak menghabiskan RAM,
# dan kurangi pekerjaan npm yang tidak perlu.
ARG BUILD_NODE_HEAP_MB=640
ENV NODE_OPTIONS=--max-old-space-size=${BUILD_NODE_HEAP_MB} \
    npm_config_audit=false \
    npm_config_fund=false \
    npm_config_update_notifier=false
COPY package.json package-lock.json ./
RUN npm ci --no-progress
COPY . .
ARG SITE_URL=https://melekinfo.com
ENV SITE_URL=$SITE_URL
RUN npm run build && npm prune --omit=dev

# ---- runtime: image kecil, tanpa source dan devDependencies ----
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4321

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./

USER node
EXPOSE 4321

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4321/robots.txt >/dev/null || exit 1

CMD ["node", "dist/server/entry.mjs"]
