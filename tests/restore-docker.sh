#!/usr/bin/env bash
# Banco sintético, sem rede externa, volumes do host ou dados de produção.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
[[ $(id -u) == 0 ]] || { echo "Execute no runner descartável como root." >&2; exit 1; }
imagem=$(awk '$1=="image:" && $2 ~ /^postgres:/ {print $2}' stacks/dooria/docker-compose.yml)
[[ $imagem =~ ^postgres:16-alpine@sha256:[a-f0-9]{64}$ ]]
tmp=$(mktemp -d)
origem=""
limpar() {
  if [[ -n $origem ]]; then docker rm -fv "$origem" >/dev/null || true; fi
  rm -rf -- "$tmp"
}
trap limpar EXIT
origem=$(docker run -d --rm --network none -e POSTGRES_USER=dooria \
  -e POSTGRES_DB=dooria_db -e POSTGRES_HOST_AUTH_METHOD=trust "$imagem")
sql() {
  docker exec "$origem" psql -X -h 127.0.0.1 -v ON_ERROR_STOP=1 -U dooria -d dooria_db -Atc "$1"
}
for _ in {1..60}; do
  if sql 'SELECT 1' >/dev/null 2>&1; then break; fi
  sleep 1
done
sql 'CREATE TABLE amostra(id integer PRIMARY KEY); INSERT INTO amostra VALUES (1),(2)'
export DDS_CONTAINER="$origem" DDS_SNAP_DIR="$tmp/copias" DDS_LOG="$tmp/snapshot.log"
export DDS_STAMP="$tmp/marca" DDS_LOCK="$tmp/trava"
export DRT_CONTAINER="$origem" DRT_SNAP_DIR="$DDS_SNAP_DIR" DRT_LOG="$tmp/restore.log"
export DRT_FRESH=1 DRT_KEEP=0 DRT_IMAGE="$imagem" DRT_DUMP=""
scripts=stacks/dooria/scripts
bash "$scripts/db-snapshot.sh"
arquivos=("$DDS_SNAP_DIR"/dooria-*.dump)
[[ ${#arquivos[@]} == 1 && -s $DDS_STAMP ]]
sha256sum "$DDS_STAMP" "${arquivos[0]}" > "$tmp/antes"
sql 'INSERT INTO amostra VALUES (3)'
docker ps -aq --no-trunc --filter 'name=dooria-restore-test-' | sort > "$tmp/containers"
bash "$scripts/restore-test.sh"
[[ $(sql 'SELECT count(*) FROM amostra') == 3 ]]
head -c 16 "${arquivos[0]}" > "$tmp/truncado.dump"
if DRT_DUMP="$tmp/truncado.dump" bash "$scripts/restore-test.sh" >"$tmp/falha" 2>&1; then
  echo 'Dump truncado aceito indevidamente.' >&2
  exit 1
fi
grep -q 'pg_restore do dump armazenado falhou' "$tmp/falha"
docker ps -aq --no-trunc --filter 'name=dooria-restore-test-' | sort > "$tmp/depois"
diff "$tmp/containers" "$tmp/depois"
sql 'DROP TABLE amostra'
if bash "$scripts/db-snapshot.sh" >"$tmp/vazio" 2>&1; then exit 1; fi
grep -q 'sem tabelas públicas' "$tmp/vazio"
sha256sum -c "$tmp/antes"
[[ $(find "$DDS_SNAP_DIR" -type f | wc -l) == 1 ]]
echo 'OK: restauração, rejeição de dump truncado, limpeza e preservação da cópia.'
