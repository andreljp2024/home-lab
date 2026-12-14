#!/usr/bin/env bash
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
touch "$tmp/env"
compose=(docker compose)
if [[ -n ${COMPOSE_BIN:-} ]]; then compose=("$COMPOSE_BIN"); fi
export POSTGRES_PASSWORD=teste_local
for arquivo in $(git ls-files 'stacks/*compose.y*ml'); do
  echo "$arquivo"
  sed -e "s|/opt/docker/secrets/esphome/dashboard.env|$tmp/env|g" \
      -e "s|/opt/docker/secrets/dooria/app.env|$tmp/env|g" "$arquivo" > "$tmp/compose.yml"
  "${compose[@]}" --env-file "$tmp/env" -p testes -f "$tmp/compose.yml" config --quiet
done
