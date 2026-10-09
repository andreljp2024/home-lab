#!/usr/bin/env bash
# =========================================================================
# restore-test.sh — prova que o dump do DoorIA RESTAURA (um backup nao
# testado nao e um backup). NAO toca no Postgres de producao.
#
# Fluxo:
#   1. pega o dump mais recente de /var/backups/dooria (ou DRT_DUMP)
#   2. sobe um Postgres DESCARTAVEL (mesma imagem do dooria-postgres,
#      --network none, auth trust, nome unico)
#   3. pg_restore --exit-on-error --no-owner --no-acl  (rc != 0 => FALHA)
#   4. compara com a origem: lista de tabelas (public) e contagem EXATA
#      de linhas por tabela
#   5. derruba o descartavel (sempre, via trap) e reporta OK/FALHA
#
# Seguro para rodar a qualquer momento (somente leitura na origem).
# Variaveis (teste): DRT_CONTAINER, DRT_DB_USER, DRT_DB_NAME, DRT_SNAP_DIR,
# DRT_DUMP, DRT_IMAGE, DRT_LOG, DRT_KEEP (1 = nao derruba p/ debug).
#
# Uso:   /opt/docker/stacks/dooria/scripts/restore-test.sh
# =========================================================================
set -euo pipefail
umask 077
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

SRC_CONTAINER=${DRT_CONTAINER:-dooria-postgres}
DB_USER=${DRT_DB_USER:-dooria}
DB_NAME=${DRT_DB_NAME:-dooria_db}
SNAP_DIR=${DRT_SNAP_DIR:-/var/backups/dooria}
LOG_FILE=${DRT_LOG:-/var/log/dooria-db-snapshot.log}
KEEP=${DRT_KEEP:-0}
TESTC="dooria-restore-test-$$"
STARTED=0

LOG_MSG() { printf '%s  %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" | tee -a "$LOG_FILE"; }
ERRO()   { printf 'ERRO: %s\n' "$*" >&2; LOG_MSG "ERRO: $*"; }

cleanup() {
  if [ "$STARTED" = "1" ] && [ "$KEEP" != "1" ]; then
    docker rm -f "$TESTC" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

if [ "$(id -u)" -ne 0 ]; then
  echo "ERRO: execute como root." >&2
  exit 1
fi
command -v docker >/dev/null || { ERRO "docker nao disponivel."; exit 1; }

# --- selecionar dump --------------------------------------------------------
DUMP=${DRT_DUMP:-}
if [ -z "$DUMP" ]; then
  DUMP=$(ls -1t "$SNAP_DIR"/dooria-*.dump 2>/dev/null | head -n1 || true)
fi
[ -n "$DUMP" ] && [ -f "$DUMP" ] || { ERRO "nenhum dump em $SNAP_DIR."; exit 1; }

# --- imagem do descartavel (mesma da origem, salvo override) -----------------
IMAGE=${DRT_IMAGE:-}
if [ -z "$IMAGE" ]; then
  IMAGE=$(docker inspect -f '{{.Image}}' "$SRC_CONTAINER" 2>/dev/null || true)
fi
[ -n "$IMAGE" ] || { ERRO "nao foi possivel obter a imagem do Postgres."; exit 1; }

SRC_RUNNING=$(docker inspect -f '{{.State.Running}}' "$SRC_CONTAINER" 2>/dev/null || echo false)
[ "$SRC_RUNNING" = "true" ] || { ERRO "container origem $SRC_CONTAINER nao esta rodando."; exit 1; }

LOG_MSG "=== inicio teste de restauracao DoorIA ($(basename "$DUMP")) ==="

# --- subir descartavel ------------------------------------------------------
docker rm -f "$TESTC" >/dev/null 2>&1 || true
if ! docker run -d --rm --name "$TESTC" --network none \
      -e POSTGRES_USER="$DB_USER" -e POSTGRES_DB="$DB_NAME" \
      -e POSTGRES_HOST_AUTH_METHOD=trust \
      "$IMAGE" >/dev/null; then
  ERRO "falha ao subir o Postgres descartavel."
  exit 1
fi
STARTED=1

ready=0
for _ in $(seq 1 40); do
  if docker exec "$TESTC" psql -U "$DB_USER" -d "$DB_NAME" -Atc 'select 1' >/dev/null 2>&1; then
    ready=1; break
  fi
  sleep 1
done
[ "$ready" = "1" ] || { ERRO "Postgres descartavel nao ficou pronto."; exit 1; }

# --- restore estrito (retry so em falha transitoria de conexao/startup) -----
restore_ok=0
for attempt in 1 2 3 4 5; do
  out=$(docker exec -i "$TESTC" pg_restore --exit-on-error --no-owner --no-acl \
          -U "$DB_USER" -d "$DB_NAME" <"$DUMP" 2>&1) && { restore_ok=1; break; }
  printf '%s\n' "$out" >>"$LOG_FILE"
  if printf '%s' "$out" | grep -qiE 'starting up|connection to server|the database system is'; then
    LOG_MSG "restore: servidor ainda subindo (tentativa $attempt); aguardando..."
    sleep 3
    continue
  fi
  break
done
if [ "$restore_ok" != "1" ]; then
  ERRO "pg_restore falhou (ver $LOG_FILE)."
  exit 1
fi

# --- comparar tabelas (public) ---------------------------------------------
SRC_TBL=$(docker exec "$SRC_CONTAINER" psql -U "$DB_USER" -d "$DB_NAME" -Atc \
  "select tablename from pg_tables where schemaname='public' order by 1")
DST_TBL=$(docker exec "$TESTC" psql -U "$DB_USER" -d "$DB_NAME" -Atc \
  "select tablename from pg_tables where schemaname='public' order by 1")
if [ "$SRC_TBL" != "$DST_TBL" ]; then
  ERRO "conjunto de tabelas divergente."
  exit 1
fi

# --- comparar contagem EXATA de linhas por tabela ---------------------------
DIVERG=0
while IFS= read -r t; do
  [ -z "$t" ] && continue
  q="select count(*) from public.\"$t\""
  s=$(docker exec "$SRC_CONTAINER" psql -U "$DB_USER" -d "$DB_NAME" -Atc "$q")
  d=$(docker exec "$TESTC" psql -U "$DB_USER" -d "$DB_NAME" -Atc "$q")
  if [ "$s" != "$d" ]; then
    ERRO "linhas divergentes em $t (origem=$s destino=$d)."
    DIVERG=1
  fi
done <<< "$SRC_TBL"
[ "$DIVERG" = "0" ] || exit 1

TOTAL=$(printf '%s\n' "$SRC_TBL" | grep -c . || true)
LOG_MSG "restore OK: $(basename "$DUMP") — $TOTAL tabelas e contagens identicas."
LOG_MSG "=== fim teste de restauracao DoorIA (OK) ==="
exit 0
