# The public live demo: guided lessons with Geniffy student memory (see GENIFFY.md). The Geniffy key, the cookie
# secret and the database address are given to the container as environment variables, never built into it.
FROM node:24-slim AS build
WORKDIR /app
COPY . .
# The web build needs the root tools only. Install scripts are skipped: nothing here needs Electron or voice models.
RUN npm ci --ignore-scripts --no-audit --no-fund && npm run build:demo

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/desktop/package.json apps/desktop/
COPY packages/protocol/package.json packages/protocol/
COPY packages/scene/package.json packages/scene/
COPY packages/simulation/package.json packages/simulation/
COPY packages/teacher/package.json packages/teacher/
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund --workspace @atlas/classroom-api && npm cache clean --force
COPY apps/api/src apps/api/src
COPY packages/protocol/src packages/protocol/src
COPY packages/teacher/src packages/teacher/src
COPY --from=build /app/apps/api/site-demo apps/api/site-demo
USER node
EXPOSE 8080
CMD ["node", "apps/api/src/demo-server.ts"]
