FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci -w api
COPY apps/api apps/api
RUN npm run build -w api && npm prune --omit=dev -w api

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production API_PORT=4000
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/apps/api apps/api
RUN mkdir -p /data/uploads && chown node /data/uploads
USER node
EXPOSE 4000
CMD ["sh", "-c", "node apps/api/dist/db/migrate.js && node apps/api/dist/main.js"]
