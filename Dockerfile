FROM node:22-bookworm-slim AS deps
WORKDIR /src/apps/web
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY apps/web/package.json apps/web/package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS build
WORKDIR /src
COPY --from=deps /src/apps/web/node_modules ./apps/web/node_modules
COPY apps/web ./apps/web
COPY _diseases ./_diseases
COPY _data ./_data
COPY assets/images ./assets/images
COPY assets/data/questions ./assets/data/questions
COPY data/questionbanks ./data/questionbanks
WORKDIR /src/apps/web
ENV CONTENT_ROOT=/src
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app/server
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV CONTENT_ROOT=/app
ENV DATABASE_PATH=/data/notebook.sqlite
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates util-linux && rm -rf /var/lib/apt/lists/* \
  && groupadd --system --gid 1001 appuser \
  && useradd --system --uid 1001 --gid appuser --home-dir /app --shell /usr/sbin/nologin appuser \
  && mkdir -p /data
COPY --from=build /src/apps/web/.next/standalone ./
COPY --from=build /src/apps/web/.next/static ./.next/static
COPY --from=build /src/apps/web/public ./public
COPY --from=build /src/apps/web/src/db/migrations ./src/db/migrations
COPY --from=build /src/_diseases /app/_diseases
COPY --from=build /src/_data /app/_data
COPY --from=build /src/assets/images /app/assets/images
COPY --from=build /src/assets/data/questions /app/assets/data/questions
COPY --from=build /src/data/questionbanks /app/data/questionbanks
COPY --from=build /src/apps/web/package.json /app/apps/web/package.json
COPY --from=build /src/apps/web/tsconfig.json /app/apps/web/tsconfig.json
COPY --from=build /src/apps/web/scripts /app/apps/web/scripts
COPY --from=build /src/apps/web/src /app/apps/web/src
COPY --from=build /src/apps/web/node_modules /app/apps/web/node_modules
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod 755 /usr/local/bin/docker-entrypoint.sh /app/apps/web/scripts/backup-daily.sh
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["node", "server.js"]
