FROM node:22-bookworm-slim
WORKDIR /load
COPY --chown=node:node run.mjs .
USER node
ENTRYPOINT ["node", "run.mjs"]
