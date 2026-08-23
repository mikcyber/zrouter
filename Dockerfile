# syntax=docker/dockerfile:1
# 9Router X — AI Gateway & Coding Intelligence Platform
# Multi-stage production image:
#   deps    → install node_modules with Bun (cached layer)
#   builder → generate Prisma client + build Next.js standalone bundle
#   runner  → slim runtime, runs schema push on start then launches the server

# ----------------------------------------------------------------------------
# Stage 1 — deps
# ----------------------------------------------------------------------------
FROM oven/bun:1 AS deps
WORKDIR /app

# Copy lockfile + manifest first so this layer is cached unless deps change.
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# ----------------------------------------------------------------------------
# Stage 2 — builder
# ----------------------------------------------------------------------------
FROM oven/bun:1 AS builder
WORKDIR /app

# Reuse installed deps from the previous stage.
COPY --from=deps /app/node_modules ./node_modules
# Copy the rest of the source (respecting .dockerignore).
COPY . .

# Generate the Prisma Client (also downloads the query-engine binaries into
# node_modules/.prisma — needed at runtime by @prisma/client).
RUN bun run db:generate

# Build the Next.js standalone bundle. The project's build script runs
# `next build` and then uses scripts/copy-standalone.mjs to copy `.next/static`
# and `public/` into `.next/standalone/`, so the result is self-contained.
RUN bun run build

# Next.js' standalone tracing does not always pick up the Prisma query engine.
# Copy it in explicitly so @prisma/client can load its native binary at runtime.
RUN mkdir -p .next/standalone/node_modules \
    && cp -r node_modules/.prisma .next/standalone/node_modules/.prisma \
    && cp -r node_modules/@prisma .next/standalone/node_modules/@prisma

# ----------------------------------------------------------------------------
# Stage 3 — runner (slim runtime)
# ----------------------------------------------------------------------------
FROM oven/bun:1 AS runner
WORKDIR /app

# Runtime configuration. DATABASE_URL points at the mounted /data volume so the
# SQLite file persists across container restarts. Production auth variables are
# intentionally supplied by Docker Compose or `docker run --env-file`, not baked in.
ENV NODE_ENV=production \
    DATABASE_URL=file:/data/custom.db \
    PORT=20128 \
    HOSTNAME=0.0.0.0

# Install the Prisma CLI globally so that the startup command
# (`bunx prisma db push ...`) resolves instantly without hitting npm on every boot.
RUN bun add -g prisma@6.19.3

# Copy the standalone server bundle (server.js + .next/static + public/ + node_modules).
COPY --from=builder /app/.next/standalone ./
# Copy the Prisma schema so `prisma db push` can initialize / migrate the DB.
COPY --from=builder /app/prisma         ./prisma
# Copy package.json so `bunx prisma` can resolve the installed prisma version.
COPY --from=builder /app/package.json   ./package.json

# Persistent volume for the SQLite database.
RUN mkdir -p /data
VOLUME ["/data"]

EXPOSE 20128

# Liveness probe — hits the public OpenAI-compatible /models endpoint.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD bun -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/v1/models').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# On every container start:
#   1. `bunx prisma db push --skip-generate` — create the SQLite file if missing
#      and bring the schema up to date without silently accepting data loss.
#   2. `node server.js` — launch the Next.js standalone server.
CMD ["sh", "-c", "bunx prisma db push --skip-generate && node server.js"]
