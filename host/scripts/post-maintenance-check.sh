#!/usr/bin/env bash
#
# post-maintenance-check.sh — verificacao POS-manutencao (Etapa 19 §34).
# Apenas verifica; NAO reinicia servicos automaticamente.
# Retorna != 0 se houver condicao critica.
#
set -uo pipefail
FAIL=0
ok()   { printf '  [OK]   %s\n' "$*"; }
warn() { printf '  [WARN] %s\n' "$*"; }
fail() { printf '  [FAIL] %s\n' "$*"; FAIL=1; }

echo "POS-MANUTENCAO — $(date '+%Y-%m-%d %H:%M:%S')"

# 1) Saude geral
/opt/docker/monitoring/health-check.sh >/dev/null 2>&1
status=$(awk -F': ' '/RESULTADO GERAL/{print $2}' /opt/reports/health-current.txt 2>/dev/null | awk '{print $1}')
case "$status" in
  OK)   ok   "saude do sistema: OK" ;;
  WARN) warn "saude do sistema: WARN (ver /opt/reports/health-current.txt)" ;;
  *)    fail "saude do sistema: ${status:-desconhecido}" ;;
esac

# 2) Containers criticos running + healthy
for c in traefik adguardhome lightnvr homeassistant mosquitto esphome; do
  st=$(docker inspect -f '{{.State.Status}}' "$c" 2>/dev/null)
  h=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}-{{end}}' "$c" 2>/dev/null)
  if [ "$st" = running ] && { [ "$h" = healthy ] || [ "$h" = "-" ]; }; then ok "container $c ($st/${h})"
  else fail "container $c ($st/${h:-?})"; fi
done

# 3) HD do NVR montado e com gravacao recente
if mountpoint -q /opt/lightnvr-recordings; then ok "HD do NVR montado"; else fail "HD do NVR NAO montado"; fi
recent=$(find /opt/lightnvr-recordings -type f -mmin -15 2>/dev/null | head -1)
[ -n "$recent" ] && ok "gravacao recente detectada no HD do NVR" \
                 || warn "nenhum arquivo novo no NVR nos ultimos 15 min (conferir gravacao)"

# 4) DNS interno e servicos via Traefik
[ -n "$(dig +short +time=2 +tries=1 @192.168.18.254 google.com 2>/dev/null)" ] && ok "DNS interno responde" || fail "DNS interno nao responde"
for pair in "ha ha.home.arpa 302" "nvr nvr.home.arpa 200" "esphome esphome.home.arpa 401"; do
  set -- $pair
  code=$(curl -sk -o /dev/null -w '%{http_code}' --max-time 8 --resolve "$2:443:192.168.18.254" "https://$2/" 2>/dev/null)
  case "$3" in *"$code"*) ok "$1 responde (HTTP $code)";; *) fail "$1 indisponivel (HTTP $code)";; esac
done
[ "$(docker inspect mosquitto -f '{{.State.Health.Status}}' 2>/dev/null)" = healthy ] && ok "MQTT healthy" || fail "MQTT nao healthy"

# 5) Contexto
echo "  kernel: $(uname -r)  |  uptime: $(uptime -p 2>/dev/null)"

echo
if [ "$FAIL" -eq 0 ]; then echo "POS-MANUTENCAO: OK"; exit 0
else echo "POS-MANUTENCAO: FALHA (investigar; NAO reiniciar automaticamente)"; exit 1; fi
