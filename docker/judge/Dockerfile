# Pin the base image; refresh this digest deliberately when updating the toolchain.
FROM debian:bookworm-slim@sha256:734a72b3d6142a71993b4bc580ca01d8ca687f77a2c422d96a961d3376b179bc

RUN apt-get update \
    && apt-get install -y --no-install-recommends g++ \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 65532 judge \
    && useradd --uid 65532 --gid 65532 --no-create-home \
        --home-dir /nonexistent --shell /usr/sbin/nologin judge \
    && mkdir /work \
    && chown 65532:65532 /work \
    && chmod 0700 /work

ENV LANG=C.UTF-8 TMPDIR=/work
WORKDIR /work
USER 65532:65532

# The trusted runner will supply explicit commands in a later step.
CMD ["g++", "--version"]
