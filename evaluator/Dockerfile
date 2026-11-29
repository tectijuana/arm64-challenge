FROM debian:trixie-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends binutils python3 && rm -rf /var/lib/apt/lists/*
COPY sandbox.py /opt/arm64-sandbox.py
WORKDIR /work
USER 65534:65534
ENTRYPOINT ["/usr/bin/python3", "-I", "/opt/arm64-sandbox.py"]

FROM base AS gcc
USER root
RUN apt-get update && apt-get install -y --no-install-recommends gcc && rm -rf /var/lib/apt/lists/*
USER 65534:65534

FROM base AS binutils
