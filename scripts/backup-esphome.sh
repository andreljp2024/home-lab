#!/bin/bash
# =========================================================================
# Backup do ESPHome Device Builder (Etapa 15, secao 26)
#
# Preserva:
#   - configuracoes YAML dos dispositivos
#   - secrets.yaml (segredos via !secret - arquivo mode 600)
#   - estrutura de projetos e historico (.git)
#   - definicao declarativa do servico (compose.yml)
#
# NAO copia: cache de build/download (.esphome, regeneravel) nem logs.
# O tar contem segredos de dispositivos: fica mode 600 no host e o
# conteudo nunca e reproduzido em relatorios.
# NAO envia para o HD do LightNVR (secao 26).
# =========================================================================
set -euo pipefail

SRC=/opt/docker/data/automation/esphome
COMPOSE=/opt/docker/stacks/automation/esphome/compose.yml
DEST=/opt/docker/backups/esphome
STAMP=$(date +%Y%m%d-%H%M%S)
OUT="$DEST/esphome-$STAMP.tar.gz"

mkdir -p "$DEST"

tar -czf "$OUT" -C /opt \
    --exclude='docker/data/automation/esphome/.esphome' \
    docker/data/automation/esphome \
    docker/stacks/automation/esphome/compose.yml
chmod 600 "$OUT"

# integridade do tar
tar -tzf "$OUT" >/dev/null

# retencao: 5 backups mais recentes
ls -1t "$DEST"/esphome-*.tar.gz 2>/dev/null | tail -n +6 | xargs -r rm -f

echo "$(date '+%Y-%m-%d %H:%M:%S') backup ok: $OUT ($(stat -c%s "$OUT") bytes)"