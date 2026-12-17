# AMS container image (Unit 6). Build and run from the repository root:
#   docker build -t ams:0.6.0 .
#   docker compose up -d          (see docker-compose.yml and docs/deployment/configuration.md)
# Node.js 22 LTS includes node:sqlite, so the image needs no compiler or native add-ons.
FROM node:22-alpine

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    AMS_DB_PATH=/var/lib/ams/ams.db \
    AMS_BACKUP_DIR=/var/lib/ams/backups \
    AMS_SESSION_HOURS=8

WORKDIR /app/src
# Dependencies first: this layer is rebuilt only when package files change.
COPY src/package.json src/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src/server ./server
COPY src/client ./client

# Records live on a volume outside the image, owned by the unprivileged "node" user.
RUN mkdir -p /var/lib/ams/backups && chown -R node:node /var/lib/ams
USER node
VOLUME ["/var/lib/ams"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/api/health || exit 1
CMD ["node", "server/index.js"]
