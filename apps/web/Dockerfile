FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci -w web
COPY apps/web apps/web
ARG API_URL SITE_URL SITE_INDEXABLE
ENV API_URL=$API_URL SITE_URL=$SITE_URL SITE_INDEXABLE=$SITE_INDEXABLE NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
RUN npm run build -w web

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node /app/apps/web/.next/static apps/web/.next/static
COPY --from=build --chown=node /app/apps/web/src/fonts apps/web/src/fonts
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
