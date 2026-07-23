# syntax=docker/dockerfile:1.6
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM node:20-alpine AS runtime
ENV NODE_ENV=production \
    PORT=5002 \
    HOST=0.0.0.0 \
    FORCE_HTTPS=false \
    ENABLE_CSP=true
WORKDIR /app
RUN apk add --no-cache wget curl \
    && addgroup -S imis && adduser -S imis -G imis
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN mkdir -p uploads && chown -R imis:imis /app
USER imis
EXPOSE 5002
HEALTHCHECK --interval=30s --timeout=15s --start-period=90s --retries=5 \
  CMD wget -q -O- http://127.0.0.1:5002/api/health/live >/dev/null 2>&1 || wget -q -O- http://127.0.0.1:5002/ >/dev/null 2>&1 || exit 1
CMD ["node", "src/server.js"]
