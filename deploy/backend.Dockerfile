# Backend: NestJS + Prisma + ffmpeg (video). Kontekst: ./backend
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build

FROM node:22-bookworm-slim AS run
ENV NODE_ENV=production
WORKDIR /app
# ffmpeg: videoni HLS ga o'tkazish. openssl: Prisma.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && useradd --system --uid 10001 --no-create-home app \
 && mkdir -p /data/video /data/receipts /data/covers /data/files && chown -R app /data /app
COPY --from=build --chown=app /app/package*.json ./
COPY --from=build --chown=app /app/node_modules ./node_modules
COPY --from=build --chown=app /app/dist ./dist
# migratsiyalar: `npx prisma migrate deploy` (alohida "migrate" xizmati)
COPY --from=build --chown=app /app/prisma ./prisma
COPY --from=build --chown=app /app/prisma.config.ts ./
USER app
ENV VIDEO_STORAGE_DIR=/data/video RECEIPTS_DIR=/data/receipts
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main"]
