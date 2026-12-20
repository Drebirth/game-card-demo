# Stage 1: Build do Painel Admin React + Vite
FROM node:22-bookworm-slim AS admin-builder

WORKDIR /app/admin
COPY admin/package*.json ./
RUN npm ci || npm install

COPY admin/ ./
RUN npm run build

# Stage 2: Build do Cliente React + Vite (Login, Lobby, Deck, Studio, Duel)
FROM node:22-bookworm-slim AS client-builder

WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci || npm install

COPY client/ ./
RUN npm run build

# Stage 3: Runtime do Servidor (Express + WebSocket + Prisma/PostgreSQL)
FROM node:22-bookworm-slim AS runtime

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci || npm install

COPY prisma ./prisma
RUN npx prisma generate

COPY src ./src
COPY public ./public
COPY --from=admin-builder /app/public/admin ./public/admin
COPY --from=client-builder /app/public/app ./public/app
COPY docker/entrypoint.sh /app/docker/entrypoint.sh

RUN sed -i 's/\r$//' /app/docker/entrypoint.sh \
    && chmod +x /app/docker/entrypoint.sh \
    && mkdir -p /app/public/audio

ENV NODE_ENV=production \
    PORT=3000

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["sh", "/app/docker/entrypoint.sh"]
