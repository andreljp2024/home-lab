#!/usr/bin/env bash
# Deteccao de cameras do DoorIA: varre RTSP/ONVIF/HTTP na LAN e cruza com o
# app.env. Sem credenciais (OPTIONS RTSP, WS-Discovery, HTTP GET apenas).
# Uso: detect-cameras.sh [--fast]   (--fast: so os hosts configurados)
# Gera /opt/reports/camera-detect-AAAAmmdd-HHMM.txt e imprime o resumo.
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
set -u

DIR="$(cd "$(dirname "$0")" && pwd)"
APP_ENV=/opt/docker/secrets/dooria/app.env
STAMP="$(date +%Y%m%d-%H%M)"
OUT="/opt/reports/camera-detect-${STAMP}.txt"
mkdir -p /opt/reports

python3 "$DIR/.detect-cameras.py" "$APP_ENV" "$@" 2>&1 | tee "$OUT"
rc=${PIPESTATUS[0]}
echo
echo "Relatorio salvo em $OUT  (exit=$rc)"
exit "$rc"