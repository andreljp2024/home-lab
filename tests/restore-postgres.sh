#!/usr/bin/env bash
# Dois clusters locais descartáveis. Apenas a interface Docker é simulada.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
bin=${PG_BIN:-/usr/lib/postgresql/16/bin}
[[ $bin == /* && -x "$bin/initdb" ]] || exit 2
tmp=$(mktemp -d)
limpar() {
  for lado in origem destino; do
    "$bin/pg_ctl" -D "$tmp/$lado" -m immediate stop >/dev/null 2>&1 || true
  done
  rm -rf -- "$tmp"
}
trap limpar EXIT
unset PGSERVICE PGSERVICEFILE PGHOSTADDR PGOPTIONS
export PGHOST=127.0.0.1 PGUSER=dooria PGDATABASE=dooria_db
python3 -c 'import secrets; print(secrets.token_hex(32))' > "$tmp/senha"
export PGPASSWORD
PGPASSWORD=$(cat "$tmp/senha")
declare -A portas
for lado in origem destino; do
  dir="$tmp/$lado"
  "$bin/initdb" -D "$dir" -U dooria -A scram-sha-256 --pwfile="$tmp/senha" --no-locale >/dev/null
  portas[$lado]=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')
  "$bin/pg_ctl" -D "$dir" -l "$tmp/$lado.log" -o "-p ${portas[$lado]} -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" -w start >/dev/null || { cat "$tmp/$lado.log"; exit 1; }
  PGPORT="${portas[$lado]}" "$bin/createdb" dooria_db
done
export PGPORT="${portas[origem]}"
export DRT_DUMP="$tmp/base.dump" DRT_LOG="$tmp/teste.log" DRT_CONTAINER=origem DRT_IMAGE=teste DRT_FRESH=1
# O script de produção exige root para Docker. Aqui não há acesso ao daemon.
id() { echo 0; }
docker() {
  case "$1" in
    inspect) echo true ;;
    run|rm) return 0 ;;
    exec)
      shift
      [[ $1 != -i ]] || shift
      local lado=destino
      if [[ $1 == origem ]]; then lado=origem; fi
      shift
      local ferramenta=$1
      shift
      if [[ ${1:-} == -h ]]; then shift 2; fi
      if [[ $ferramenta == pg_dump && "$*" == *--snapshot=* ]]; then
        # Gravação entre a contagem e o dump. Não pertence à fotografia.
        "$bin/psql" -X -q -c 'INSERT INTO amostra VALUES (2)' || return 1
      fi
      PGPORT="${portas[$lado]}" "$bin/$ferramenta" "$@"
      ;;
    *) return 1 ;;
  esac
}
criar_copia() (
  set -euo pipefail
  export DDS_CONTAINER=origem DDS_SNAP_DIR="$tmp/copias" DDS_LOG="$tmp/copia.log"
  export DDS_STAMP="$tmp/marca" DDS_LOCK="$tmp/trava"
  source stacks/dooria/scripts/db-snapshot.sh
)
rodar() (
  set -euo pipefail
  source stacks/dooria/scripts/restore-test.sh
)
"$bin/pg_dump" -Fc > "$DRT_DUMP"
set +e
criar_copia >"$tmp/sem-tabelas" 2>&1
vazio=$?
set -e
[[ $vazio != 0 && ! -e "$tmp/marca" ]]
grep -q 'sem tabelas públicas' "$tmp/sem-tabelas"
set +e
rodar >"$tmp/vazio" 2>&1
status=$?
set -e
[[ $status != 0 ]]
grep -q 'tabelas públicas ausentes' "$tmp/vazio"
"$bin/psql" -X -v ON_ERROR_STOP=1 -q -c 'CREATE TABLE amostra(id integer); INSERT INTO amostra VALUES(1); CREATE TABLE "Outra tabela"(nome text);'
criar_copia
[[ -s "$tmp/marca" ]]
copias=("$tmp"/copias/dooria-*.dump)
export DRT_DUMP="${copias[0]}"
[[ -s "$DRT_DUMP" ]]
rodar
[[ $("$bin/psql" -XAtc 'SELECT count(*) FROM amostra') == 2 ]]
[[ $(PGPORT="${portas[destino]}" "$bin/psql" -XAtc 'SELECT count(*) FROM amostra') == 1 ]]
echo "OK: banco vazio rejeitado e escrita concorrente isolada."
