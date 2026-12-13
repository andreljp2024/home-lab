#!/usr/bin/env bash
# =========================================================================
# restore-test.sh — prova que o backup do DoorIA RESTAURA (um backup nao
# testado nao e um backup). NAO toca no Postgres de producao.
#
# Fase 1 — ARTEFATO ARMAZENADO (o backup de fato):
#   restaura o dump mais recente (ou DRT_DUMP) num Postgres DESCARTAVEL e
#   confere tabelas + colunas/tipos contra a origem. Contagens divergentes
#   sao reportadas como INFO (o dump pode ser mais antigo que o banco vivo —
#   nao e falha).
# Fase 2 — FIDELIDADE (round-trip no instante do teste):
#   tira um dump FRESCO da origem, restaura no mesmo descartavel (apos
#   recriar o banco) e compara a contagem EXATA de linhas com a origem.
#   A contagem e o dump usam a mesma fotografia transacional.
#
# Seguro a qualquer momento (somente leitura na origem). O descartavel usa a
# mesma imagem do dooria-postgres, --network none e auth trust, e e removido
# sempre (trap).
# Variaveis (teste): DRT_CONTAINER, DRT_DB_USER, DRT_DB_NAME, DRT_SNAP_DIR,
# DRT_DUMP, DRT_IMAGE, DRT_LOG, DRT_FRESH (0 = so fase 1), DRT_KEEP.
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
FRESH=${DRT_FRESH:-1}
KEEP=${DRT_KEEP:-0}
TESTC="dooria-restore-test-$$-$RANDOM"
STARTED=0
FRESH_DUMP=""

LOG_MSG() { printf '%s  %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" | tee -a "$LOG_FILE"; }
ERRO()   { printf 'ERRO: %s\n' "$*" >&2; LOG_MSG "ERRO: $*"; }
INFO()   { LOG_MSG "INFO: $*"; }

cleanup() {
  [ -n "$FRESH_DUMP" ] && rm -f "$FRESH_DUMP" || true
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

# --- selecionar dump armazenado --------------------------------------------
DUMP=${DRT_DUMP:-}
if [ -z "$DUMP" ]; then
  DUMP=$(ls -1t "$SNAP_DIR"/dooria-*.dump 2>/dev/null | head -n1 || true)
fi
[ -n "$DUMP" ] && [ -f "$DUMP" ] || { ERRO "nenhum dump em $SNAP_DIR."; exit 1; }

# --- imagem do descartavel (mesma da origem, salvo override) ----------------
IMAGE=${DRT_IMAGE:-}
if [ -z "$IMAGE" ]; then
  IMAGE=$(docker inspect -f '{{.Image}}' "$SRC_CONTAINER" 2>/dev/null || true)
fi
[ -n "$IMAGE" ] || { ERRO "nao foi possivel obter a imagem do Postgres."; exit 1; }

SRC_RUNNING=$(docker inspect -f '{{.State.Running}}' "$SRC_CONTAINER" 2>/dev/null || echo false)
[ "$SRC_RUNNING" = "true" ] || { ERRO "container origem $SRC_CONTAINER nao esta rodando."; exit 1; }

LOG_MSG "=== inicio teste de restauracao DoorIA ($(basename "$DUMP")) ==="

psql_src() { docker exec "$SRC_CONTAINER" psql -X -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME" -Atc "$1"; }
psql_dst() { docker exec "$TESTC" psql -X -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME" -Atc "$1"; }
SCHEMA_Q="select table_name||'.'||column_name||':'||data_type from information_schema.columns where table_schema='public' order by 1"
TABLES_Q="select tablename from pg_tables where schemaname='public' order by 1"

# O servidor cita cada identificador. Falhas do psql invalidam a comparação.
contar() {
  local container="$1" fotografia="${2:-}"
  {
    echo 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;'
    if [[ -n "$fotografia" ]]; then
      printf "SET TRANSACTION SNAPSHOT '%s';\n" "$fotografia"
    fi
    cat <<'SQL'
SELECT format('SELECT %L, count(*) FROM public.%I', tablename, tablename)
FROM pg_tables WHERE schemaname='public' ORDER BY tablename COLLATE "C"
\gexec
COMMIT;
SQL
  } | docker exec -i "$container" psql -X -qAt -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME"
}

# Mantém a sessão exportadora viva somente até o fim do pg_dump.
dump_consistente() {
  coproc ORIGEM { docker exec -i "$SRC_CONTAINER" psql -X -qAt -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME"; }
  local pid=$ORIGEM_PID entrada=${ORIGEM[1]} saida=${ORIGEM[0]} fotografia
  printf '%s\n' 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;' \
    "SET LOCAL idle_in_transaction_session_timeout = '10min';" \
    'SELECT pg_export_snapshot();' >&"$entrada"
  if ! IFS= read -r -t 30 fotografia <&"$saida" || [[ ! $fotografia =~ ^[0-9A-Fa-f-]+$ ]]; then
    ERRO "Fase 2: não foi possível exportar a fotografia do PostgreSQL."
    exit 1
  fi
  src_counts=$(contar "$SRC_CONTAINER" "$fotografia")
  if ! docker exec "$SRC_CONTAINER" pg_dump -Fc --snapshot="$fotografia" \
      -U "$DB_USER" -d "$DB_NAME" >"$FRESH_DUMP" 2>>"$LOG_FILE"; then
    ERRO "Fase 2: pg_dump da origem falhou."
    exit 1
  fi
  printf 'ROLLBACK;\n' >&"$entrada"
  exec {entrada}>&-
  wait "$pid"
}

restore_file() { # FILE -> 0/1 (retry em startup do entrypoint)
  local f="$1" attempt out
  for attempt in 1 2 3 4 5; do
    out=$(docker exec -i "$TESTC" pg_restore --single-transaction --exit-on-error --no-owner --no-acl \
            -U "$DB_USER" -d "$DB_NAME" <"$f" 2>&1) && return 0
    printf '%s\n' "$out" >>"$LOG_FILE"
    if printf '%s' "$out" | grep -qiE 'starting up|connection to server|the database system is'; then
      sleep 3; continue
    fi
    return 1
  done
  return 1
}

# --- subir descartavel ------------------------------------------------------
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
  if docker exec "$TESTC" psql -h 127.0.0.1 -X -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME" -Atc 'select 1' >/dev/null 2>&1; then
    ready=1; break
  fi
  sleep 1
done
[ "$ready" = "1" ] || { ERRO "Postgres descartavel nao ficou pronto."; exit 1; }

# ============================ FASE 1: artefato ==============================
if ! restore_file "$DUMP"; then
  ERRO "Fase 1: pg_restore do dump armazenado falhou (ver $LOG_FILE)."
  exit 1
fi
src_schema=$(psql_src "$SCHEMA_Q")
dst_schema=$(psql_dst "$SCHEMA_Q")
tbl=$(psql_src "$TABLES_Q")
if [[ -z "$tbl" || -z "$src_schema" || "$tbl" != "$(psql_dst "$TABLES_Q")" ]]; then
  ERRO "Fase 1: tabelas públicas ausentes ou divergentes."
  exit 1
fi
if [ "$src_schema" != "$dst_schema" ]; then
  ERRO "Fase 1: esquema do dump diverge da origem (tabelas/colunas)."
  exit 1
fi
n_col=$(printf '%s\n' "$src_schema" | grep -c . || true)
INFO "Fase 1 OK: dump armazenado restaura e o esquema confere ($n_col colunas public)."

# contagens do dump armazenado: apenas informativo (pode ser mais antigo)
src_counts=$(contar "$SRC_CONTAINER")
dst_counts=$(contar "$TESTC")
if [ "$src_counts" != "$dst_counts" ]; then
  INFO "Fase 1: contagens divergem (dump mais antigo que o banco vivo) — esperado:"
  diff <(printf '%s\n' "$dst_counts") <(printf '%s\n' "$src_counts") | sed 's/^/      /' >>"$LOG_FILE" || true
else
  INFO "Fase 1: contagens identicas a origem (dump atualizado)."
fi

# ============================ FASE 2: fidelidade ============================
if [ "$FRESH" = "1" ]; then
  FRESH_DUMP=$(mktemp /tmp/dooria-roundtrip-XXXXXX.dump)
  dump_consistente
  if ! docker exec "$TESTC" psql -X -v ON_ERROR_STOP=1 -U "$DB_USER" -d postgres -Atc \
        "drop database if exists \"$DB_NAME\"" >/dev/null 2>>"$LOG_FILE"; then
    ERRO "Fase 2: falha ao dropar $DB_NAME no descartavel."
    exit 1
  fi
  if ! docker exec "$TESTC" psql -X -v ON_ERROR_STOP=1 -U "$DB_USER" -d postgres -Atc \
        "create database \"$DB_NAME\" owner \"$DB_USER\"" >/dev/null 2>>"$LOG_FILE"; then
    ERRO "Fase 2: falha ao recriar $DB_NAME no descartavel."
    exit 1
  fi
  if ! restore_file "$FRESH_DUMP"; then
    ERRO "Fase 2: pg_restore do dump fresco falhou (ver $LOG_FILE)."
    exit 1
  fi
  dst_counts=$(contar "$TESTC")
  if [[ -z "$src_counts" || "$src_counts" != "$dst_counts" ]]; then
    ERRO "Fase 2: contagens divergentes após restauração:"
    diff <(printf '%s\n' "$src_counts") <(printf '%s\n' "$dst_counts") | sed 's/^/      /' >&2 || true
    exit 1
  fi
  n_rel=$(printf '%s\n' "$src_counts" | grep -c . || true)
  INFO "Fase 2 OK: restauração concluída — $n_rel relacoes com contagem identica."
fi

LOG_MSG "=== fim teste de restauracao DoorIA (OK) ==="
exit 0
