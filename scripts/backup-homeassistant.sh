#!/usr/bin/env bash
# Backup manual do Home Assistant.
# Uso: /opt/docker/scripts/backup-homeassistant.sh
#
# O banco SQLite e copiado pela API de backup online do proprio SQLite
# (PRAGMA/backup), e nao por cp, para garantir um arquivo consistente
# mesmo com o container em execucao (modo WAL).
# Os logs sao excluidos: nao tem valor de restauracao e crescem sem limite.
set -euo pipefail

SRC=/opt/docker/config/automation/homeassistant
DST=/opt/docker/backups/homeassistant
TS=$(date +%Y%m%d-%H%M%S)
umask 077
mkdir -p "$DST"
chmod 700 "$DST"
WORK=$(mktemp -d "$DST/.ha-XXXXXXXX")
trap 'rm -rf "$WORK"' EXIT
DB=home-assistant_v2.db
python3 - "$SRC/$DB" "$WORK/$DB" <<'PY'
from contextlib import closing
from pathlib import Path
import sqlite3
import sys

uri = Path(sys.argv[1]).as_uri() + "?mode=ro"
with closing(sqlite3.connect(uri, uri=True)) as src, closing(sqlite3.connect(sys.argv[2])) as dst:
    src.backup(dst)
    dst.execute("PRAGMA journal_mode=DELETE")
    if dst.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
        raise ValueError("Banco inconsistente")
    if not dst.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name NOT GLOB 'sqlite_*'").fetchone():
        raise ValueError("Banco sem tabelas de aplicação")
PY

# As exclusões só se aplicam à configuração. Anexe a cópia validada separadamente.
tar -cf "$WORK/config.tar" -C "$SRC" \
  --exclude='home-assistant.log*' --exclude='*.db' --exclude='*.db-*' \
  --exclude='__pycache__' --exclude='.cache' --exclude='tts' --exclude='*.tar.gz' .
tar -rf "$WORK/config.tar" -C "$WORK" "./$DB"
gzip "$WORK/config.tar"
tar -tzf "$WORK/config.tar.gz" >/dev/null
mv "$WORK/config.tar.gz" "$DST/ha-config-$TS.tar.gz"

# Retenção por nome cronológico.
arquivos=("$DST"/ha-config-*.tar.gz)
if (( ${#arquivos[@]} > 5 )); then
  rm -f -- "${arquivos[@]:0:${#arquivos[@]}-5}"
fi
echo "backup: $DST/ha-config-$TS.tar.gz"
