#!/usr/bin/env bash
# lib.sh — helpers compartilhados do monitoramento/alerta (Etapa 20).
# Nao executa nada sozinho; deve ser "sourceado".

NVR_PATH="${NVR_PATH:-/opt/lightnvr-recordings}"
NVR_UUID="${NVR_UUID:-204f585b-3f1d-4a77-b7fc-796ca8b1792c}"
NVR_FSTYPE_EXPECTED="${NVR_FSTYPE_EXPECTED:-ext4}"

# Verdadeiro apenas se o caminho for um ponto de montagem REAL.
# Nao confundir com "o diretorio existe" (test -d), que permanece verdadeiro
# mesmo com o HD desmontado (o diretorio fica no SSD).
nvr_mounted() { mountpoint -q "$NVR_PATH"; }

nvr_source()  { findmnt -no SOURCE --target "$NVR_PATH" 2>/dev/null; }
nvr_fstype()  { findmnt -no FSTYPE --target "$NVR_PATH" 2>/dev/null; }
nvr_by_uuid() {
  local atual
  atual=$(findmnt -rn -o UUID --mountpoint "$NVR_PATH" 2>/dev/null) || return 1
  [[ -n "$atual" && "${atual,,}" == "${NVR_UUID,,}" ]]
}
