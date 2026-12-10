#!/usr/bin/env bash
#
# notifier.sh — abstracao de notificacao (Etapa 20 §20-23).
#
# Uso: notifier.sh <SEVERITY> <KEY> <MESSAGE>
#   SEVERITY: INFO | WARNING | CRITICAL | RECOVERED
# Saida (stdout): token do resultado do envio, ex.: local-only | no-channel |
#                 telegram:ok | telegram:fail | telegram:no-credentials | ...
#
# Canais externos sao OPCIONAIS e so sao usados se configurados via arquivo de
# segredo (600) ou variaveis de ambiente. NENHUM segredo e impresso.
#   Arquivo opcional: /opt/docker/secrets/alerting/notify.env
#     ALERT_CHANNEL=telegram
#     TELEGRAM_BOT_TOKEN=...
#     TELEGRAM_CHAT_ID=...
#     # ou ALERT_CHANNEL=webhook ; ALERT_WEBHOOK_URL=...
#     # ou ALERT_CHANNEL=email ; ALERT_EMAIL_TO=...
#
set -uo pipefail

LEVEL="${1:-INFO}"; KEY="${2:-}"; MSG="${3:-}"
ENV_FILE="${ALERT_ENV_FILE:-/opt/docker/secrets/alerting/notify.env}"

if [ -r "$ENV_FILE" ]; then
  set -a
  # shellcheck source=/dev/null
  . "$ENV_FILE"
  set +a
fi

LINE="$(date '+%Y-%m-%d %H:%M:%S') [${LEVEL}] ${KEY}: ${MSG}"
CHANNEL="${ALERT_CHANNEL:-none}"

send_telegram() {
  if [ -z "${TELEGRAM_BOT_TOKEN:-}" ] || [ -z "${TELEGRAM_CHAT_ID:-}" ]; then
    echo "telegram:no-credentials"; return 0
  fi
  local code
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 \
    "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
    --data-urlencode "chat_id=${TELEGRAM_CHAT_ID}" \
    --data-urlencode "text=${LINE}" 2>/dev/null)
  case "$code" in 2*) echo "telegram:ok";; *) echo "telegram:fail(${code:-000})";; esac
}

send_webhook() {
  if [ -z "${ALERT_WEBHOOK_URL:-}" ]; then echo "webhook:no-url"; return 0; fi
  local code
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 -X POST \
    -H 'Content-Type: application/json' \
    --data "$(printf '{"level":"%s","key":"%s","message":"%s"}' "$LEVEL" "$KEY" "$MSG")" \
    "$ALERT_WEBHOOK_URL" 2>/dev/null)
  case "$code" in 2*) echo "webhook:ok";; *) echo "webhook:fail(${code:-000})";; esac
}

send_email() {
  if [ -z "${ALERT_EMAIL_TO:-}" ] || ! command -v mail >/dev/null 2>&1; then
    echo "email:not-configured"; return 0
  fi
  if printf '%s\n' "$LINE" | mail -s "[homelab] ${LEVEL}: ${KEY}" "$ALERT_EMAIL_TO" 2>/dev/null; then
    echo "email:ok"; else echo "email:fail"; fi
}

case "$CHANNEL" in
  telegram) send_telegram ;;
  webhook)  send_webhook ;;
  email)    send_email ;;
  none|"")  echo "local-only" ;;
  *)        echo "unknown-channel:$CHANNEL" ;;
esac
