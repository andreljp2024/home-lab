#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
touch "$tmp/env"
compose=(docker compose)
if [[ -n ${COMPOSE_BIN:-} ]]; then compose=("$COMPOSE_BIN"); fi
export POSTGRES_PASSWORD=teste_local
git ls-files -z 'stacks/*compose.y*ml' > "$tmp/lista"
i=0
while IFS= read -r -d '' arquivo; do
  echo "$arquivo"
  sed -e "s|/opt/docker/secrets/esphome/dashboard.env|$tmp/env|g" \
      -e "s|/opt/docker/secrets/dooria/app.env|$tmp/env|g" "$arquivo" > "$tmp/compose.yml"
  i=$((i+1))
  "${compose[@]}" --env-file "$tmp/env" -p testes -f "$tmp/compose.yml" config --format json > "$tmp/$i.json"
done < "$tmp/lista"
python3 tests/inventario_compose.py "$tmp"
