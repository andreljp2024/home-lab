#!/usr/bin/env bash
#
# pre-maintenance-check.sh — verificacao PRE-manutencao (Etapa 19 §33).
# NAO atualiza nem altera nada. Retorna != 0 se houver condicao critica.
#
set -uo pipefail
FAIL=0
ok()   { printf '  [OK]   %s\n' "$*"; }
warn() { printf '  [WARN] %s\n' "$*"; }
fail() { printf '  [FAIL] %s\n' "$*"; FAIL=1; }

echo "PRE-MANUTENCAO — $(date '+%Y-%m-%d %H:%M:%S')"

# 1) Saude geral (reutiliza o monitoramento da Etapa 18)
/opt/docker/monitoring/health-check.sh >/dev/null 2>&1
status=$(awk -F': ' '/RESULTADO GERAL/{print $2}' /opt/reports/health-current.txt 2>/dev/null | awk '{print $1}')
case "$status" in
  OK)   ok   "saude do sistema: OK" ;;
  WARN) warn "saude do sistema: WARN (ver /opt/reports/health-current.txt)" ;;
  *)    fail "saude do sistema: ${status:-desconhecido}" ;;
esac

# 2) Backup integro e recente
latest=$(ls -t /opt/docker/backups/system/home-server-*.tar.gz 2>/dev/null | head -1)
if [ -n "$latest" ] && ( cd "$(dirname "$latest")" && sha256sum -c "$(basename "$latest").sha256" >/dev/null 2>&1 ); then
  ok "backup integro: $(basename "$latest") ($(du -h "$latest" | cut -f1))"
else
  fail "backup ausente ou checksum invalido -> nao prosseguir com mudanca de alto risco"
fi

# 3) Espaco livre
avail_kb=$(df -P /opt | awk 'NR==2{print $4}')
if [ "${avail_kb:-0}" -ge 5242880 ]; then ok "espaco em /opt: $((avail_kb/1024)) MiB"
else warn "espaco em /opt baixo: $((avail_kb/1024)) MiB (< 5 GiB)"; fi

# 4) HD do NVR montado
if mountpoint -q /opt/lightnvr-recordings; then ok "HD do NVR montado"; else fail "HD do NVR NAO montado"; fi

# 5) Containers criticos em execucao
missing=""
for c in traefik adguardhome lightnvr homeassistant mosquitto esphome; do
  [ "$(docker inspect -f '{{.State.Status}}' "$c" 2>/dev/null)" = running ] || missing="$missing $c"
done
[ -z "$missing" ] && ok "containers criticos em execucao (6/6)" || fail "containers nao running:$missing"

# 6) Unidades systemd falhas
n=$(systemctl --failed --no-legend 2>/dev/null | wc -l)
[ "$n" -eq 0 ] && ok "systemd sem unidades falhas" || warn "systemd: $n unidade(s) falha(s) (avaliar)"

# 7) Temperatura
tmax=$(for f in /sys/class/hwmon/hwmon*/temp*_input; do cat "$f" 2>/dev/null; done | sort -n | tail -1)
tmax=$(( ${tmax:-0} / 1000 ))
[ "$tmax" -lt 85 ] && ok "temperatura maxima ${tmax}C" || warn "temperatura alta: ${tmax}C"

# 8) Rede e DNS
ping -c1 -W2 192.168.18.1 >/dev/null 2>&1 && ok "gateway 192.168.18.1 responde" || fail "gateway nao responde"
[ -n "$(dig +short +time=2 +tries=1 @192.168.18.254 google.com 2>/dev/null)" ] && ok "DNS do AdGuard Home responde" || fail "DNS do AdGuard Home nao responde"

echo
if [ "$FAIL" -eq 0 ]; then echo "PRE-MANUTENCAO: APTO"; exit 0
else echo "PRE-MANUTENCAO: BLOQUEADO (condicoes criticas)"; exit 1; fi
