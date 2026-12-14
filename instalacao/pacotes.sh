#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y --no-install-recommends --no-remove docker.io docker-cli docker-compose \
    python3 python3-yaml python3-bcrypt openssl curl ca-certificates iproute2 dnsutils \
    git jq util-linux mosquitto-clients
