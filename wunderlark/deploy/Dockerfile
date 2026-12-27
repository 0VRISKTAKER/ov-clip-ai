# Build from the wunderlark folder: docker build -f deploy/Dockerfile -t wunderlark .
FROM node:22-bookworm-slim AS build
WORKDIR /src
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
COPY desktop/package.json desktop/
RUN ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci --no-audit --no-fund
COPY . .
RUN npm run build
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libgomp1 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build --chown=node:node /src/server/dist ./
RUN mkdir /data && chown node:node /data
USER node
ENV WL_HOST=0.0.0.0 WL_HOME=/data WL_WEB=/app/web WL_FONTS=/app/fonts NODE_ENV=production
VOLUME /data
EXPOSE 4747
HEALTHCHECK --interval=30s --start-period=15s CMD ["node", "-e", "fetch('http://127.0.0.1:4747/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "--disable-warning=ExperimentalWarning", "server.mjs"]
