FROM node:22-bookworm-slim@sha256:170fab707454b1350981adcdc2f536ec21f24d06d7f008e8d40064afeacb8a94 AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/backend/package.json apps/backend/package.json
COPY apps/frontend/package.json apps/frontend/package.json
RUN npm ci --workspace @leetkob/backend --include-workspace-root
COPY apps/backend/tsconfig.json apps/backend/tsconfig.json
COPY apps/backend/src apps/backend/src
COPY apps/backend/scripts/write-build-commit.mjs apps/backend/scripts/write-build-commit.mjs
RUN npm run build --workspace @leetkob/backend

FROM node:22-bookworm-slim@sha256:170fab707454b1350981adcdc2f536ec21f24d06d7f008e8d40064afeacb8a94
RUN apt-get update \
    && apt-get install -y --no-install-recommends g++ python3-clang-14 \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 65532 checker \
    && useradd --uid 65532 --gid 65532 --no-create-home \
        --home-dir /nonexistent --shell /usr/sbin/nologin checker \
    && mkdir /work && chown 65532:65532 /work && chmod 0700 /work
COPY docker/checker/offline-mode /usr/local/lib/leetkob-offline-checker
RUN ["node", "-e", "if(require('node:fs').readFileSync('/usr/local/lib/leetkob-offline-checker','utf8').trim()!=='v1')process.exit(1)"]
COPY docker/judge/analyze.py /usr/local/lib/leetkob-analyze.py
COPY --from=build /app/apps/backend/dist /app/apps/backend/dist
ENV MODEL_OFF=1 CHECKER_OFFLINE_IMAGE=1 LANG=C.UTF-8 TMPDIR=/work
WORKDIR /work
USER 65532:65532
ENTRYPOINT ["node", "/app/apps/backend/dist/checker/dataset.cli.js"]
