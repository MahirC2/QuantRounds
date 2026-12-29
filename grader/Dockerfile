FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY server.js worker.js ./
USER node
EXPOSE 2358
CMD ["node", "--wasm-max-mem-pages=8192", "server.js"]
