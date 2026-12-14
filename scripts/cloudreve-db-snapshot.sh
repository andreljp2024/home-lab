#!/usr/bin/env bash
# =========================================================================
# cloudreve-db-snapshot.sh — snapshot consistente do SQLite do Cloudreve.
#
# Estratégia: SQLite Online Backup API (Python 3), sem parar o container e sem
# copiar o banco ativo em voo. O snapshot é validado (quick_check +
# integrity_check), convertido para journal_mode=DELETE e publicado de forma
# atômica em /var/backups/cloudreve. O stamp de monitoramento só é atualizado
# após sucesso.
#
# O restic consome ESTE diretório; os arquivos ativos do SQLite em
# /opt/docker/data/cloudreve/ são excluídos das fontes (uploads/ seguem no
# restic, pois são dados do usuário).
#
# Uso:   /opt/docker/scripts/cloudreve-db-snapshot.sh
# Timer: cloudreve-db-snapshot.timer (diário 05:35)
# =========================================================================
set -euo pipefail
umask 077
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

DB=${CR_DB:-/opt/docker/data/cloudreve/cloudreve.db}
SNAP_DIR=${CR_SNAP_DIR:-/var/backups/cloudreve}
LOG_FILE=${CR_LOG:-/var/log/cloudreve-db-snapshot.log}
LOCK_FILE=${CR_LOCK:-/run/lock/cloudreve-db-snapshot.lock}
STAMP_FILE=/opt/docker/data/monitoring/state/cloudreve-db-snapshot-last
RET=${CR_RET:-7}

LOG_MSG() { printf '%s  %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" | tee -a "$LOG_FILE"; }
ERRO()   { printf 'ERRO: %s\n' "$*" >&2; LOG_MSG "ERRO: $*"; }

if [ "$(id -u)" -ne 0 ]; then
  echo "ERRO: execute como root." >&2
  exit 1
fi

exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  LOG_MSG "outra execucao de snapshot em andamento; saindo."
  exit 1
fi

mkdir -p "$SNAP_DIR" "$(dirname "$STAMP_FILE")"
[ -f "$DB" ] || { ERRO "banco ativo ausente: $DB."; exit 1; }
command -v python3 >/dev/null || { ERRO "python3 nao disponivel."; exit 1; }

FREE_KB=$(df -Pk "$SNAP_DIR" 2>/dev/null | awk 'NR==2 {print $4}')
[ -n "${FREE_KB:-}" ] || { ERRO "nao foi possivel medir espaco em $SNAP_DIR."; exit 1; }
MIN_KB=102400
if [ "$FREE_KB" -lt "$MIN_KB" ]; then
  ERRO "espaco insuficiente em $SNAP_DIR (${FREE_KB} KiB < ${MIN_KB} KiB)."
  exit 1
fi

renice -n 10 -p $$ >/dev/null 2>&1 || true
ionice -c3 -p $$ >/dev/null 2>&1 || true

TS=$(date +%Y%m%d-%H%M%S)
BASE="$SNAP_DIR/cloudreve-$TS"

LOG_MSG "=== inicio snapshot do cloudreve.db ==="

if ! python3 - "$DB" "$BASE" >>"$LOG_FILE" 2>&1 <<'PY'
import os
import sqlite3
import sys

db, base = sys.argv[1], sys.argv[2]
tmp = base + ".tmp"
src = dst = None
try:
    src = sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=30)
    src.execute("PRAGMA busy_timeout=20000")
    dst = sqlite3.connect(tmp)
    src.backup(dst)
    if not dst.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name NOT GLOB 'sqlite_*'").fetchone():
        raise ValueError("Banco sem tabelas de aplicação")
    qc = dst.execute("PRAGMA quick_check").fetchone()[0]
    ic = dst.execute("PRAGMA integrity_check").fetchone()[0]
    if qc != "ok" or ic != "ok":
        raise RuntimeError(f"integridade falhou quick={qc} integrity={ic}")
    dst.execute("PRAGMA journal_mode=DELETE").fetchone()
    dst.commit()
    size = os.path.getsize(tmp)
    if size <= 0:
        raise RuntimeError("snapshot temporario vazio")
    if dst is not None:
        dst.close()
        dst = None
    if src is not None:
        src.close()
        src = None
    for aux in (tmp + "-wal", tmp + "-shm", base + ".db-wal", base + ".db-shm"):
        if os.path.exists(aux):
            os.remove(aux)
    os.replace(tmp, base + ".db")
    print(f"  snapshot {os.path.basename(base)}.db size={size} quick={qc} integrity={ic}")
except BaseException as exc:
    for conn in (dst, src):
        if conn is not None:
            try:
                conn.close()
            except Exception:
                pass
    if os.path.exists(tmp):
        try:
            os.remove(tmp)
        except OSError:
            pass
    raise SystemExit(f"snapshot falhou: {exc}")
PY
then
  ERRO "falha no snapshot (ver $LOG_FILE)."
  exit 1
fi

SNAP="$BASE.db"
[ -s "$SNAP" ] || { ERRO "snapshot vazio/ausente apos execucao: $SNAP."; exit 1; }
chmod 600 "$SNAP"
PERM=$(stat -c %a "$SNAP")
[ "$PERM" = "600" ] || { ERRO "permissao inesperada em $SNAP ($PERM)."; exit 1; }

LOG_MSG "snapshot OK: $(du -h "$SNAP" | cut -f1) ($(basename "$SNAP"))"

STAMP_TS=$(date +%s)
printf '%s\n' "$STAMP_TS" > "$STAMP_FILE.tmp"
chmod 600 "$STAMP_FILE.tmp"
mv "$STAMP_FILE.tmp" "$STAMP_FILE"
[ "$(cat "$STAMP_FILE")" = "$STAMP_TS" ] || { ERRO "stamp nao confirmado."; exit 1; }

while IFS= read -r old; do
  [ -n "$old" ] || continue
  rm -f -- "$old"
  LOG_MSG "expirou: $(basename "$old")"
done < <(ls -1 "$SNAP_DIR"/cloudreve-*.db 2>/dev/null | sort | head -n "-$RET")

LOG_MSG "=== fim snapshot cloudreve (OK) ==="
exit 0
