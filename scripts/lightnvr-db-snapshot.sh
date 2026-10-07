#!/usr/bin/env bash
# =========================================================================
# lightnvr-db-snapshot.sh — snapshot consistente do banco do LightNVR
# (Etapa 31.5).
#
# Estrategia (Escolha A): SQLite Online Backup API (Connection.backup() da
# lib sqlite3 do Python 3.46.1 do host). O banco ativo fica em WAL com
# escritor concorrente; a backup API produz um arquivo autonomo e
# consistente SEM precisar parar o container e SEM copiar o banco "em voo"
# (a copia direta do arquivo ativo NÃO e um backup consistente).
#
# Fluxo:
#   banco ativo (WAL) --Backup API, leitura somente--> /var/backups/lightnvr/
#        lightnvr-<ts>.db.tmp -> valida (quick_check + integrity_check='ok')
#        -> os.replace() p/ lightnvr-<ts>.db (atomico, nunca publica parcial)
#   integridade anexa um stamp p/ monitoramento
#   retencao: mantem os RET snapshots mais recentes
#
# O Restic recebe ESTE diretorio como fonte do banco (nao o banco ativo).
# Se qualquer passo falhar: exit != 0 e o stamp NAO atualiza (o backup
# restic detecta e NAO roda como se estivesse tudo normal).
#
# Uso:   /opt/docker/scripts/lightnvr-db-snapshot.sh
# Timer: lightnvr-db-snapshot.timer (systemd) — ver systemd/.
# =========================================================================
set -euo pipefail
umask 077
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

DB=/opt/docker/data/lightnvr/var-lib/lightnvr/data/database/lightnvr.db
SNAP_DIR=/var/backups/lightnvr
LOG=/var/log/lightnvr-db-snapshot.log
LOCK=/run/lock/lightnvr-db-snapshot.lock
STAMP=/opt/docker/data/monitoring/state/lightnvr-db-snapshot-last
RET=3                    # snapshots locais mantidos (restore rapido)

LOG_MSG() { printf '%s  %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" | tee -a "$LOG"; }
ERRO()   { printf 'ERRO: %s\n' "$*" >&2; LOG_MSG "ERRO: $*"; }

if [ "$(id -u)" -ne 0 ]; then
  ERRO "execute como root."
  exit 1
fi

# --- impedir execucao concorrente (2 snapshots ao mesmo tempo) ------------
exec 9>"$LOCK"
if ! flock -n 9; then
  LOG_MSG "outra execucao de snapshot em andamento; saindo."
  exit 1
fi

mkdir -p "$SNAP_DIR" "$(dirname "$STAMP")"
[ -f "$DB" ] || { ERRO "banco ativo ausente: $DB."; exit 1; }
command -v python3 >/dev/null || { ERRO "python3 nao disponivel."; exit 1; }

# --- nice/ionice: nao prejudicar o kiosk/LightNVR (hardware limitado) -----
renice -n 10 -p $$ >/dev/null 2>&1 || true
ionice -c3 -p $$ >/dev/null 2>&1 || true

TS=$(date +%Y%m%d-%H%M%S)
BASE="$SNAP_DIR/lightnvr-$TS"

LOG_MSG "=== inicio snapshot do lightnvr.db ==="

# --- Backup API + validacao (escreve em *.tmp; so publica se valido) -------
python3 - "$DB" "$BASE" >>"$LOG" 2>&1 <<'PY'
import sqlite3, os, sys
db, base = sys.argv[1], sys.argv[2]
tmp = base + ".tmp"
try:
    src = sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=30)
    src.execute("PRAGMA busy_timeout=20000")
    dst = sqlite3.connect(tmp)
    src.backup(dst)                                   # online backup API
    qc = dst.execute("PRAGMA quick_check").fetchone()[0]
    ic = dst.execute("PRAGMA integrity_check").fetchone()[0]
    dst.execute("PRAGMA journal_mode=DELETE").fetchone()  # snapshot autonomo
    size = os.path.getsize(tmp)
    dst.close(); src.close()
    if qc != "ok" or ic != "ok":
        raise SystemExit(f"integridade falhou quick={qc} integrity={ic}")
    for aux in (tmp + "-wal", tmp + "-shm", base + ".db-wal", base + ".db-shm"):
        try:
            if os.path.exists(aux): os.remove(aux)
        except OSError:
            pass
    os.replace(tmp, base + ".db")                     # publicacao atomica
    print(f"  snapshot {os.path.basename(base)}.db size={size} quick={qc} integrity={ic}")
except BaseException as e:
    try:
        if os.path.exists(tmp): os.remove(tmp)
    except OSError:
        pass
    raise SystemExit(f"snapshot falhou: {e}")
PY
if [ $? -ne 0 ]; then
  ERRO "falha no snapshot (ver $LOG)."
  exit 1
fi

SNAP="$BASE.db"
if [ ! -s "$SNAP" ]; then
  ERRO "snapshot vazio/ausente apos execucao: $SNAP."
  exit 1
fi

LOG_MSG "snapshot OK: $(du -h "$SNAP" 2>/dev/null | cut -f1) ($(basename "$SNAP"))"

# --- marca para monitoramento ----------------------------------------------
printf '%s\n' "$(date +%s)" > "$STAMP"
chmod 600 "$STAMP"

# --- retencao (manter os RET mais recentes) ----------------------------------
# tolera ausencia/inconsistencia de nomes: so remove prefixo lightnvr- e sufixo .db
while IFS= read -r old; do
  [ -z "$old" ] && continue
  rm -f -- "$old"
  LOG_MSG "expirou: $(basename "$old")"
done < <(ls -1 "$SNAP_DIR"/lightnvr-*.db 2>/dev/null | sort | head -n "-$RET")

LOG_MSG "=== fim snapshot lightnvr (OK) ==="
exit 0