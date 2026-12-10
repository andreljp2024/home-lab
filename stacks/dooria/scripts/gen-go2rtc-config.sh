#!/usr/bin/env bash
# Gera o go2rtc.yaml efetivo do DoorIA a partir de secrets/dooria/app.env.
# Replica fielmente src/config/go2rtcConfigGenerator.ts (upstream):
#   - api.origin restrito (""), webrtc :8555/tcp+:8555/udp com candidatos do servidor,
#     rtsp interno 127.0.0.1:8554.
#   - streams so para cameras HABILITADAS com URL RTSP valida (fail-fast).
#   - Portaria habilitada por padrao (camera_portaria) com audio Opus via ffmpeg.
# O arquivo com credenciais sai em secrets/dooria/go2rtc.yaml (fora do Git);
# o template rastreado (config/go2rtc/go2rtc.yaml) e apenas referencia.

export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
set -u

APP_ENV="${DOORIA_ENV_FILE:-/opt/docker/secrets/dooria/app.env}"
OUT="${DOORIA_GO2RTC_OUT:-/opt/docker/secrets/dooria/go2rtc.yaml}"

[ -r "$APP_ENV" ] || { echo "ERRO: $APP_ENV ilegivel"; exit 1; }

python3 "$(dirname "$0")/.gen-go2rtc.py" "$APP_ENV" "$OUT" || { echo "ERRO: geracao falhou"; exit 1; }
echo "OK: $OUT (credenciais dentro; permissao 644, dir secrets e 700 root)"
echo "    Template de referencia: config/go2rtc/go2rtc.yaml"