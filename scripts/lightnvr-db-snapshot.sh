#!/usr/bin/env bash
# =========================================================================
# lightnvr-db-snapshot.sh — snapshot consistente do banco do LightNVR
# (Etapa 31.5; hardening de erro/orquestracao na Etapa 31.6).
#
# Estrategia (Escolha A): SQLite Online Backup API (Connection.backup() da
# lib sqlite3 do Python 3.46.1 do host). O banco ativo fica em WAL com
# escritor concorrente; a backup API produz um arquivo autonomo e
# consistente SEM precisar parar o container e SEM copiar o banco "em voo"
# (a copia direta do arquivo ativo NAO e um backup consistente).
#
# Fluxo:
#   banco ativo (WAL) --Backup API, leitura somente--> lightnvr-<ts>.db.tmp
#        -> quick_check + integrity_check = 'ok'  (ANTES de publicar)
#        -> journal_mode=DELETE (snapshot autonomo)
#        -> os.replace() p/ lightnvr-<ts>.db (publicacao ATOMICA)
#        -> chmod 600 + conferencia de permissao/tamanho
#        -> stamp (escrita atomica + leitura de volta, SO apos sucesso)
#        -> retencao: mantem os RET snapshots mais recentes
#
# O Restic recebe ESTE diretorio como fonte do banco (nao o banco ativo).
# Regra de ouro (Etapa 31.5/31.6): nenhuma falha critica pode resultar em
# exit 0 nem em atualizacao falsa do stamp. Falha -> exit != 0, sem stamp.
#
# Config via variaveis de ambiente (para testes controlados/reversiveis;
# nunca usar na producao sem justificativa):
#   LNS_DB        fonte do banco (default: banco ativo do LightNVR)
#   LNS_SNAP_DIR  destino dos snapshots
#   LNS_STAMP     arquivo de stamp
#   LNS_LOG       arquivo de log
#   LNS_LOCK      arquivo de lock
#   LNS_RET       quantos snapshots locais manter (default 3)
#
# Uso:   /opt/docker/scripts/lightnvr-db-snapshot.sh
# Timer: lightnvr-db-snapshot.timer (systemd) — ver systemd/.
# =========================================================================
set -euo pipefail
umask 077
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

DB=${LNS_DB:-/opt/docker/data/lightnvr/var-lib/lightnvr/data/database/lightnvr.db}
SNAP_DIR=${LNS_SNAP_DIR:-/var/backups/lightnvr}
LOG_FILE=${LNS_LOG:-/var/log/lightnvr-db-snapshot.log}
LOCK_FILE=${LNS_LOCK:-/run/lock/lightnvr-db-snapshot.lock}
STAMP_FILE=${LNS_STAMP:-/opt/docker/data/monitoring/state/lightnvr-db-snapshot-last}
RET=${LNS_RET:-3}                  # snapshots locais mantidos (restore rapido)

LOG_MSG() { printf '%s  %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" | tee -a "$LOG_FILE"; }
ERRO()   { printf 'ERRO: %s\n' "$*" >&2; LOG_MSG "ERRO: $*"; }

if [ "$(id -u)" -ne 0 ]; then
  echo "ERRO: execute como root." >&2
  exit 1
fi

# --- impedir execucao concorrente (2 snapshots ao mesmo tempo) --------------
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  LOG_MSG "outra execucao de snapshot em andamento; saindo."
  exit 1
fi

if ! mkdir -p "$SNAP_DIR" "$(dirname "$STAMP_FILE")"; then
  echo "ERRO: falha ao criar $SNAP_DIR ou $(dirname "$STAMP_FILE")." >&2
  exit 1
fi
[ -f "$DB" ] || { ERRO "banco ativo ausente: $DB."; exit 1; }
command -v python3 >/dev/null || { ERRO "python3 nao disponivel."; exit 1; }

# --- espaco minimo disponivel no destino do snapshot ------------------------
FREE_KB=$(df -Pk "$SNAP_DIR" 2>/dev/null | awk 'NR==2 {print $4}')
if [ -z "${FREE_KB:-}" ]; then
  ERRO "nao foi possivel medir espaco em $SNAP_DIR."
  exit 1
fi
MIN_KB=204800    # 200 MiB: snapshot tipico ~95 MiB + folga p/ tmp + crescimento
if [ "$FREE_KB" -lt "$MIN_KB" ]; then
  ERRO "espaco insuficiente em $SNAP_DIR (${FREE_KB} KiB < ${MIN_KB} KiB)."
  exit 1
fi

# --- nice/ionice: nao prejudicar o kiosk/LightNVR (hardware limitado) --------
renice -n 10 -p $$ >/dev/null 2>&1 || true
ionice -c3 -p $$ >/dev/null 2>&1 || true

TS=$(date +%Y%m%d-%H%M%S)
BASE="$SNAP_DIR/lightnvr-$TS"

LOG_MSG "=== inicio snapshot do lightnvr.db ==="

# --- Backup API + validacao (escreve em *.tmp; so publica se valido) ---------
# Falha do python => exit != 0: nada e publicado, stamp nao atualiza.
if ! python3 - "$DB" "$BASE" "$(dirname "$0")" >>"$LOG_FILE" 2>&1 <<'PY'
import sqlite3, os, sys
from pathlib import Path
db, base, pasta = sys.argv[1:]
sys.path.insert(0, pasta)
sys.dont_write_bytecode = True
from validar_lightnvr import conferir
tmp = base + ".tmp"
src = dst = None
try:
    src = sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=30)
    src.execute("PRAGMA busy_timeout=20000")
    dst = sqlite3.connect(tmp)
    src.backup(dst)                                   # online backup API
    qc = dst.execute("PRAGMA quick_check").fetchone()[0]
    ic = dst.execute("PRAGMA integrity_check").fetchone()[0]
    if qc != "ok" or ic != "ok":
        raise RuntimeError(f"integridade falhou quick={qc} integrity={ic}")
    dst.execute("PRAGMA journal_mode=DELETE").fetchone()   # snapshot autonomo
    dst.commit()
    size = os.path.getsize(tmp)
    if size < 1048576:
        raise RuntimeError("snapshot inferior a 1 MiB")
    if dst is not None:
        dst.close(); dst = None
    if src is not None:
        src.close(); src = None
    for aux in (tmp + "-wal", tmp + "-shm", base + ".db-wal", base + ".db-shm"):
        if os.path.exists(aux):
            os.remove(aux)
    total = conferir(tmp)
    anterior = max(Path(base).parent.glob("lightnvr-*.db"), default=None)
    if anterior:
        try:
            antes = conferir(anterior)
        except (ValueError, sqlite3.Error, OSError):
            print("AVISO: snapshot anterior não comparável")
        else:
            if total < antes:
                print(f"AVISO: câmeras configuradas passaram de {antes} para {total}")
    os.replace(tmp, base + ".db")                     # publicacao atomica
    print(f"  snapshot {os.path.basename(base)}.db size={size} quick={qc} integrity={ic}")
except BaseException as e:
    for c in (dst, src):
        if c is not None:
            try: c.close()
            except Exception: pass
    if os.path.exists(tmp):
        try: os.remove(tmp)
        except OSError: pass
    raise SystemExit(f"snapshot falhou: {e}")
PY
then
  ERRO "falha no snapshot (ver $LOG_FILE)."
  exit 1
fi

SNAP="$BASE.db"
if [ ! -s "$SNAP" ]; then
  ERRO "snapshot vazio/ausente apos execucao: $SNAP."
  exit 1
fi
if ! chmod 600 "$SNAP"; then
  ERRO "falha ao ajustar permissao de $SNAP."
  exit 1
fi
PERM=$(stat -c %a "$SNAP" 2>/dev/null || true)
if [ "$PERM" != "600" ]; then
  ERRO "permissao inesperada apos chmod (${PERM:-?}) em $SNAP."
  exit 1
fi

LOG_MSG "snapshot OK: $(du -h "$SNAP" 2>/dev/null | cut -f1) ($(basename "$SNAP"))"

# --- marca para monitoramento (SO apos sucesso; atomica + confirmada) --------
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

# --- retencao (manter os RET mais recentes) -----------------------------------
# tolera ausencia/inconsistencia de nomes: so remove prefixo lightnvr- e sufixo .db
while IFS= read -r old; do
  [ -z "$old" ] && continue
  rm -f -- "$old"
  LOG_MSG "expirou: $(basename "$old")"
done < <(ls -1 "$SNAP_DIR"/lightnvr-*.db 2>/dev/null | sort | head -n "-$RET")

LOG_MSG "=== fim snapshot lightnvr (OK) ==="
exit 0