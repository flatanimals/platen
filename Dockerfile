# Platen: one image, two process groups.
#   web (default):  docker run -p 3847:3847 platen
#   worker:         docker run platen node dist/worker.js
#   Run node directly (not `npm run worker`): npm 9+ doesn't reliably forward SIGTERM, so the
#   worker's graceful drain would never run.
# Chromium (headless shell) is installed by the same Playwright version as
# node_modules, so browser and library always match.

ARG NODE_VERSION=22

# ---- deps: full install for building --------------------------------------
FROM node:${NODE_VERSION}-bookworm-slim AS deps
WORKDIR /app
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
COPY package.json package-lock.json ./
RUN npm ci

# ---- build: Next.js app + bundled worker ----------------------------------
FROM deps AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN npm run build && npm run build:worker

# ---- prod-deps: runtime node_modules only ---------------------------------
FROM node:${NODE_VERSION}-bookworm-slim AS prod-deps
WORKDIR /app
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ---- runtime --------------------------------------------------------------
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    PORT=3847

COPY --from=prod-deps /app/node_modules ./node_modules
COPY package.json package-lock.json next.config.mjs ./

# Chromium headless shell + its system libraries, pinned to node_modules/playwright.
RUN node node_modules/playwright/cli.js install --with-deps --only-shell chromium \
    && rm -rf /var/lib/apt/lists/* \
    && chmod -R a+rX /ms-playwright

COPY --from=build /app/.next ./.next
COPY --from=build /app/dist ./dist
COPY --from=build /app/drizzle ./drizzle

USER node
EXPOSE 3847
# Default: web app. Worker: override the command with `node dist/worker.js`.
CMD ["node", "node_modules/next/dist/bin/next", "start", "-p", "3847"]
