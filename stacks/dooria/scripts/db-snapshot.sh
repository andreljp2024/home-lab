#!/usr/bin/env bash
# =========================================================================
# db-snapshot.sh — snapshot consistente do banco do DoorIA (PostgreSQL 16).
#
# Regra de ouro: NUNCA copiar o data dir do Postgres ativo "em voo" (o Docker
# bind mount /opt/docker/data/dooria/postgres fica EXCLUIDO dos backups). A
# fonte de dados do backup e ESTE dump logico.
#
# Fluxo:
#   pg_dump -Fc (via socket local, DENTRO do container dooria-postgres)
#     -> dooria-<ts>.dump.tmp
#     -> valida (magic "PGDMP" + pg_restore -l)
#     -> chmod 600
#     -> mv atomico -> dooria-<ts>.dump
#     -> stamp de sucesso (para monitoramento)
#     -> retencao (mantem os RET mais recentes)
# Nenhuma falha critica resulta em exit 0 nem em stamp falso.
#
# Variaveis de ambiente (para testes controlados; nao usar em producao sem
# justificativa): DDS_CONTAINER, DDS_DB_USER, DDS_DB_NAME, DDS_SNAP_DIR,
# DDS_STAMP, DDS_LOG, DDS_LOCK, DDS_RET, DDS_MIN_KB.
#
# Uso:   /opt/docker/stacks/dooria/scripts/db-snapshot.sh
# Timer: dooria-db-snapshot.timer (systemd) — ver systemd/.
# =========================================================================
set -euo pipefail
umask 077
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

CONTAINER=${DDS_CONTAINER:-dooria-postgres}
DB_USER=${DDS_DB_USER:-dooria}
DB_NAME=${DDS_DB_NAME:-dooria_db}
SNAP_DIR=${DDS_SNAP_DIR:-/var/backups/dooria}
LOG_FILE=${DDS_LOG:-/var/log/dooria-db-snapshot.log}
LOCK_FILE=${DDS_LOCK:-/run/lock/dooria-db-snapshot.lock}
STAMP_FILE=${DDS_STAMP:-/opt/docker/data/monitoring/state/dooria-db-snapshot-last}
RET=${DDS_RET:-3}                 # snapshots locais mantidos
MIN_KB=${DDS_MIN_KB:-5120}        # 5 MiB (dump atual ~40 KiB; folga confortavel)

LOG_MSG() { printf '%s  %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" | tee -a "$LOG_FILE"; }
ERRO()   { printf 'ERRO: %s\n' "$*" >&2; LOG_MSG "ERRO: $*"; }

if [ "$(id -u)" -ne 0 ]; then
  echo "ERRO: execute como root." >&2
  exit 1
fi

# --- impedir execucao concorrente ------------------------------------------
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  LOG_MSG "outra execucao de snapshot em andamento; saindo."
  exit 1
fi

command -v docker >/dev/null || { ERRO "docker nao disponivel."; exit 1; }
if ! mkdir -p "$SNAP_DIR" "$(dirname "$STAMP_FILE")"; then
  ERRO "falha ao criar $SNAP_DIR ou $(dirname "$STAMP_FILE")."
  exit 1
fi

RUNNING=$(docker inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null || echo false)
[ "$RUNNING" = "true" ] || { ERRO "container $CONTAINER nao esta em execucao."; exit 1; }

# --- espaco minimo disponivel ----------------------------------------------
FREE_KB=$(df -Pk "$SNAP_DIR" 2>/dev/null | awk 'NR==2 {print $4}')
if [ -z "${FREE_KB:-}" ]; then
  ERRO "nao foi possivel medir espaco em $SNAP_DIR."
  exit 1
fi
if [ "$FREE_KB" -lt "$MIN_KB" ]; then
  ERRO "espaco insuficiente em $SNAP_DIR (${FREE_KB} KiB < ${MIN_KB} KiB)."
  exit 1
fi

# --- nice/ionice: nao prejudicar o kiosk/DoorIA (hardware limitado) ----------
renice -n 10 -p $$ >/dev/null 2>&1 || true
ionice -c3 -p $$ >/dev/null 2>&1 || true

TS=$(date +%Y%m%d-%H%M%S)
BASE="$SNAP_DIR/dooria-$TS"
TMP="$BASE.dump.tmp"
FINAL="$BASE.dump"

LOG_MSG "=== inicio snapshot do Postgres do DoorIA ==="

# --- pg_dump (formato custom) ----------------------------------------------
if ! docker exec "$CONTAINER" pg_dump -Fc -U "$DB_USER" -d "$DB_NAME" >"$TMP" 2>>"$LOG_FILE"; then
  rm -f "$TMP"
  ERRO "pg_dump falhou (ver $LOG_FILE)."
  exit 1
fi

# --- validacao: magic + indice do arquivo -----------------------------------
if [ "$(head -c 5 "$TMP" 2>/dev/null)" != "PGDMP" ]; then
  rm -f "$TMP"
  ERRO "dump sem assinatura PGDMP (arquivo invalido)."
  exit 1
fi
# Ler o índice inteiro evita SIGPIPE sob pipefail. Não registrar nomes de tabelas.
if ! docker exec -i "$CONTAINER" pg_restore -l <"$TMP" 2>>"$LOG_FILE" |
    awk '$4 == "TABLE" && $5 == "public" && $1 ~ /^[0-9]+;$/ { achou=1 } END { exit !achou }'; then
  rm -f "$TMP"
  ERRO "Índice inválido ou sem tabelas públicas. Cópia anterior preservada."
  exit 1
fi
SIZE=$(stat -c %s "$TMP" 2>/dev/null || echo 0)
if [ "$SIZE" -le 0 ]; then
  rm -f "$TMP"
  ERRO "dump vazio."
  exit 1
fi

# --- publicacao (permissao + rename atomico) --------------------------------
if ! chmod 600 "$TMP"; then
  rm -f "$TMP"; ERRO "falha ao ajustar permissao de $TMP."; exit 1
fi
if ! mv "$TMP" "$FINAL"; then
  ERRO "falha ao publicar $FINAL."
  exit 1
fi
PERM=$(stat -c %a "$FINAL" 2>/dev/null || true)
if [ "$PERM" != "600" ]; then
  ERRO "permissao inesperada apos chmod (${PERM:-?}) em $FINAL."
  exit 1
fi
LOG_MSG "snapshot OK: $(du -h "$FINAL" 2>/dev/null | cut -f1) ($(basename "$FINAL"), ${SIZE} B)"

# --- stamp (SO apos sucesso; atomico + confirmado) --------------------------
STAMP_TS=$(date +%s)
if ! printf '%s\n' "$STAMP_TS" > "$STAMP_FILE.tmp"; then
  ERRO "falha ao escrever stamp temporario."
  exit 1
fi
if ! chmod 600 "$STAMP_FILE.tmp"; then
  ERRO "falha ao ajustar permissao do stamp temporario."
  exit 1
fi
if ! mv "$STAMP_FILE.tmp" "$STAMP_FILE"; then
  ERRO "falha ao publicar stamp."
  exit 1
fi
if [ "$(cat "$STAMP_FILE" 2>/dev/null || true)" != "$STAMP_TS" ]; then
  ERRO "stamp nao confirmado (leitura de volta divergente)."
  exit 1
fi

# --- retencao (manter os RET mais recentes) ---------------------------------
while IFS= read -r old; do
  [ -z "$old" ] && continue
  rm -f -- "$old"
  LOG_MSG "expirou: $(basename "$old")"
done < <(ls -1 "$SNAP_DIR"/dooria-*.dump 2>/dev/null | sort | head -n "-$RET")

LOG_MSG "=== fim snapshot DoorIA (OK) ==="
exit 0
