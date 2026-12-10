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
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$DST"
chmod 700 "$DST"

# 1. copia consistente do banco, feita de dentro do container parado nao e
#    necessaria: sqlite le o arquivo enquanto o HA escreve.
docker run --rm -v "$SRC":/c:ro -v "$WORK":/w homeassistant/home-assistant:2026.9.4 \
  python3 -c "
import sqlite3
src = sqlite3.connect('file:/c/home-assistant_v2.db?mode=ro', uri=True)
dst = sqlite3.connect('/w/home-assistant_v2.db')
src.backup(dst)
dst.close(); src.close()
print('banco copiado de forma consistente')
"

# 2. configuracao + banco em um unico tar plano (tar do host; o container
#    acima e usado apenas para a copia consistente do SQLite)
tar czf "$DST/ha-config-$TS.tar.gz" \
  -C "$SRC" . \
  --exclude='home-assistant.log*' \
  --exclude='*.db' \
  --exclude='*.db-wal' \
  --exclude='*.db-shm' \
  --exclude='__pycache__' \
  --exclude='.cache' \
  --exclude='tts' \
  --exclude='*.tar.gz' \
  -C "$WORK" ./home-assistant_v2.db
chmod 600 "$DST/ha-config-$TS.tar.gz"

# 3. retencao simples: manter os 5 mais recentes
ls -1t "$DST"/ha-config-*.tar.gz 2>/dev/null | tail -n +6 | xargs -r rm -f

echo "backup: $DST/ha-config-$TS.tar.gz"
du -h "$DST"/ha-config-$TS.tar.gz