# Pin the base image; refresh this digest deliberately when updating the toolchain.
FROM debian:bookworm-slim@sha256:734a72b3d6142a71993b4bc580ca01d8ca687f77a2c422d96a961d3376b179bc

RUN apt-get update \
    && apt-get install -y --no-install-recommends g++ python3-clang-14 \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid 65532 judge \
    && useradd --uid 65532 --gid 65532 --no-create-home \
        --home-dir /nonexistent --shell /usr/sbin/nologin judge \
    && mkdir /work \
    && chown 65532:65532 /work \
    && chmod 0700 /work

COPY limit-run.c /usr/local/src/leetkob-limit.c
COPY analyze.py /usr/local/lib/leetkob-analyze.py
RUN gcc -std=c11 -O2 -Wall -Wextra -Werror /usr/local/src/leetkob-limit.c \
    -o /usr/local/bin/leetkob-limit \
    && chmod 0555 /usr/local/bin/leetkob-limit \
    && rm /usr/local/src/leetkob-limit.c \
    && chmod 0444 /usr/local/lib/leetkob-analyze.py

ENV LANG=C.UTF-8 TMPDIR=/work
WORKDIR /work
USER 65532:65532

# The trusted runner will supply explicit commands in a later step.
CMD ["g++", "--version"]
