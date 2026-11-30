# syntax=docker/dockerfile:1
# --- 1. build the PWA --------------------------------------------------------------------------
FROM node:22-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.ts tsconfig*.json ./
COPY public ./public
COPY src ./src
RUN npm run build

# --- 2. compile the server, then keep only production dependencies -----------------------------
FROM node:22-slim AS server
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci
COPY server/tsconfig.json server/tsconfig.build.json ./
COPY server/src ./src
RUN npm run build && npm prune --omit=dev

# --- 3. runtime: small, non-root, compiled JS only ---------------------------------------------
FROM node:22-slim
ENV NODE_ENV=production PORT=8787 STATIC_DIR=/app/public
WORKDIR /app
RUN useradd --system --uid 10001 --no-create-home app
COPY --from=server /app/server/node_modules ./node_modules
COPY --from=server /app/server/dist ./dist
COPY --from=server /app/server/package.json ./package.json
COPY --from=web /app/dist ./public
USER app
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD node -e "fetch('http://localhost:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# JWT_SECRET (>=32 chars) and DATABASE_URL must be provided at run time; the server refuses to start without a secret.
CMD ["node", "dist/index.js"]
