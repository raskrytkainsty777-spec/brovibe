FROM oven/bun:1.4.5 AS base
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/admin/package.json apps/admin/package.json
COPY apps/client/package.json apps/client/package.json
COPY apps/server/package.json apps/server/package.json

FROM base AS build
RUN bun install --frozen-lockfile
COPY tsconfig.base.json ./
COPY apps/admin apps/admin
COPY apps/client apps/client
RUN bun --bun run build

FROM base AS server
ENV NODE_ENV=production
RUN bun install --production --frozen-lockfile
COPY apps/server/src apps/server/src
COPY apps/server/drizzle apps/server/drizzle
USER bun

FROM server AS migrate
CMD ["bun", "apps/server/src/migrate.ts"]

FROM server AS runtime
COPY --from=build /app/apps/admin/dist apps/admin/dist
COPY --from=build /app/apps/client/dist apps/client/dist
EXPOSE 3000
CMD ["bun", "apps/server/src/index.ts"]
