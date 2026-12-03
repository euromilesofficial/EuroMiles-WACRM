# syntax=docker/dockerfile:1.7
# EuroMilesCRM — multi-stage production image.
# TanStack Start SSR bundled with Vite; runs on Node 22.

# ---------- 1. Dependencies ----------
FROM node:22-alpine AS deps
WORKDIR /app
RUN apk add --no-cache libc6-compat
COPY package.json .npmrc package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

# ---------- 2. Build ----------
FROM node:22-alpine AS build
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Public build-time env (VITE_*) is baked in here.
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ARG VITE_APP_ENV=production
ARG VITE_APP_MODE=production
ARG APP_VERSION=7.3.4
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL \
    VITE_SUPABASE_PUBLISHABLE_KEY=$VITE_SUPABASE_PUBLISHABLE_KEY \
    VITE_APP_ENV=$VITE_APP_ENV \
    VITE_APP_MODE=$VITE_APP_MODE \
    APP_VERSION=$APP_VERSION \
    APP_MODE=$VITE_APP_MODE
# Without a preset the build targets Cloudflare Workers and `node .output/server/index.mjs`
# below would not start a server. node-server emits a standalone HTTP server.
ENV NITRO_PRESET=node-server
RUN npm run build

# ---------- 3. Runtime ----------
FROM node:22-alpine AS runtime
ARG APP_VERSION=7.3.4
LABEL org.opencontainers.image.title="EuroMilesCRM" \
      org.opencontainers.image.description="EuroMilesCRM omnichannel messaging platform" \
      org.opencontainers.image.version="$APP_VERSION" \
      org.opencontainers.image.vendor="EuroMilesCRM"
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    APP_VERSION=$APP_VERSION
RUN addgroup -S euromilescrm && adduser -S euromilescrm -G euromilescrm
COPY --from=build --chown=euromilescrm:euromilescrm /app/.output ./.output
COPY --from=build --chown=euromilescrm:euromilescrm /app/package.json ./package.json

USER euromilescrm
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT}/api/public/health || exit 1

CMD ["node", ".output/server/index.mjs"]
