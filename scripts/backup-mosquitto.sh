#!/bin/bash
# =========================================================================
# Backup da configuracao do Mosquitto (Etapa 14, secao 24)
#
# Guarda apenas o necessario para reconstruir o broker:
#   - mosquitto.conf (configuracao)
#   - acl           (politica de acesso)
#   - passwd        (hashes das credenciais - nunca a senha em texto)
#
# NAO copia: logs (secap 24), dados persistentes (retained, regeneraveis)
# nem os arquivos de /opt/docker/secrets (ficam no host, mode 600).
# =========================================================================
set -euo pipefail

SRC=/opt/docker/config/automation/mosquitto
DEST=/opt/docker/backups/mosquitto
STAMP=$(date +%Y%m%d-%H%M%S)
OUT="$DEST/mosquitto-config-$STAMP.tar.gz"

mkdir -p "$DEST"
tar -czf "$OUT" -C "$SRC" mosquitto.conf acl passwd
chmod 600 "$OUT"

# integridade do tar
tar -tzf "$OUT" >/dev/null

# retencao: 5 backups mais recentes
ls -1t "$DEST"/mosquitto-config-*.tar.gz 2>/dev/null | tail -n +6 | xargs -r rm -f

echo "$(date '+%Y-%m-%d %H:%M:%S') backup ok: $OUT ($(stat -c%s "$OUT") bytes)"