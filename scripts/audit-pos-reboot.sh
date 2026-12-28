#!/usr/bin/env bash
# =========================================================================
# audit-pos-reboot.sh — valida o homelab depois de um reboot (kernel,
# servicos e CFTV). Roda uma vez por boot via audit-pos-reboot.service.
#
# O kernel esperado e o mais novo INSTALADO em /boot (o que o GRUB deve
# carregar apos o reboot), nao um valor fixo — assim o audit nao gera falso
# FAIL quando o reboot aplica uma atualizacao de kernel. Sobrescreva com
# EXPECTED_KERNEL=... se necessario.
#
# Gera /opt/reports/pos-reboot-audit-<8 chars do boot_id>.txt
# Exit 0 = tudo OK; 1 = alguma verificacao falhou.
# =========================================================================
set -uo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

EXPECTED_KERNEL="${EXPECTED_KERNEL:-$(ls -1 /boot/vmlinuz-* 2>/dev/null | sed 's#.*/vmlinuz-##' | sort -V | tail -1)}"
EXPECTED_CONTAINERS="${EXPECTED_CONTAINERS:-19}"
BOOT_ID=$(cat /proc/sys/kernel/random/boot_id)
OUT="/opt/reports/pos-reboot-audit-${BOOT_ID:0:8}.txt"
NVR=/opt/lightnvr-recordings
DB=/opt/docker/data/lightnvr/var-lib/lightnvr/data/database/lightnvr.db
RECORD_STATE=/opt/docker/data/monitoring/lightnvr-record-state.txt
RC=0
FAILS=0
RECORD_ON=$(sqlite3 "$DB" "SELECT COUNT(*) FROM streams WHERE record=1;" 2>/dev/null || echo "")
MONITOR_ONLY=0
if [ -f "$RECORD_STATE" ] && [ "$RECORD_ON" = "0" ]; then
  MONITOR_ONLY=1
fi

if [ -e "$OUT" ] && [ "${FORCE:-0}" != "1" ]; then
  echo "audit-pos-reboot: relatorio deste boot ja existe ($OUT)"
  exit 0
fi

ok()   { printf '  [OK]   %s\n' "$*" >>"$OUT"; }
bad()  { printf '  [FALHA] %s\n' "$*" >>"$OUT"; RC=1; FAILS=$((FAILS+1)); }
info() { printf '  %s\n' "$*" >>"$OUT"; }

: >"$OUT"
{
  echo "AUDITORIA POS-REBOOT — HOME SERVER homelab"
  echo "Gerado em : $(date '+%Y-%m-%d %H:%M:%S %Z')"
  echo "boot_id   : $BOOT_ID"
  echo "kernel    : $(uname -r) (esperado: $EXPECTED_KERNEL)"
  echo "uptime    : $(uptime -p)"
  echo "======================================================================"
  echo
} >>"$OUT"

echo "## KERNEL" >>"$OUT"
if [ "$(uname -r)" = "$EXPECTED_KERNEL" ]; then
  ok "kernel novo ativo ($EXPECTED_KERNEL)"
else
  bad "kernel ativo $(uname -r), esperado $EXPECTED_KERNEL"
fi

echo >>"$OUT"; echo "## SYSTEMD" >>"$OUT"
for s in docker ssh fail2ban homelab-firewall unattended-upgrades homelab-health.timer \
         lightnvr-storage-guard.timer backup-restic.timer; do
  st=$(systemctl is-active "$s" 2>/dev/null)
  if [ "$st" = active ]; then ok "$s ativo"; else bad "$s = $st"; fi
done
failed=$(systemctl --failed --no-legend --plain 2>/dev/null | wc -l)
if [ "$failed" -eq 0 ]; then ok "nenhuma unit falhou"; else
  bad "$failed unit(s) falharam: $(systemctl --failed --no-legend --plain | awk '{print $1}' | tr '\n' ' ')"
fi

echo >>"$OUT"; echo "## DOCKER" >>"$OUT"
running=$(docker ps -q 2>/dev/null | wc -l)
if [ "$running" -eq "$EXPECTED_CONTAINERS" ]; then ok "$running containers rodando"; else bad "$running containers rodando (esperado $EXPECTED_CONTAINERS)"; fi
badhc=$(docker ps --filter health=unhealthy --format '{{.Names}}' 2>/dev/null | tr '\n' ' ')
if [ -z "$badhc" ]; then ok "nenhum container unhealthy"; else bad "unhealthy: $badhc"; fi
starting=$(docker ps --filter health=starting --format '{{.Names}}' 2>/dev/null | tr '\n' ' ')
if [ -z "$starting" ]; then ok "nenhum container em health:starting"; else info "health:starting: $starting"; fi
docker ps --format '  {{.Names}} — {{.Status}}' 2>/dev/null >>"$OUT"

echo >>"$OUT"; echo "## ARMAZENAMENTO / CFTV" >>"$OUT"
if findmnt -n "$NVR" >/dev/null 2>&1; then
  ok "HD do NVR montado: $(findmnt -n -o SOURCE,FSTYPE "$NVR" | tr -s ' ')"
  cams=$(find "$NVR/mp4" -type f -name '*.mp4' -mmin -10 2>/dev/null | sed 's#.*/mp4/##' | cut -d/ -f1 | sort -u)
  ncams=$(printf '%s\n' "$cams" | grep -c . || true)
  if [ "$ncams" -ge 10 ]; then ok "$ncams cameras com gravacao nos ultimos 10 min"; else
    bad "$ncams cameras com gravacao nos ultimos 10 min (esperado >=10): $(echo $cams | tr '\n' ' ')"
  fi
  if printf '%s\n' "$cams" | grep -qx 'cam-99'; then info "cam-99 gravando (camera online; health deve recuperar)"; else info "cam-99 sem gravacao recente (offline conhecido; health mantem CRIT)"; fi
else
  if [ "$MONITOR_ONLY" -eq 1 ]; then
    ok "HD do NVR ausente — modo monitor-only confirmado (record=0; gravacao desativada)"
    info "checagem de frescor de gravacao ignorada (monitor-only)"
  else
    bad "HD do NVR NAO montado em $NVR"
  fi
fi

echo >>"$OUT"; echo "## REDE / DNS / BORDA" >>"$OUT"
ip=$(ip -4 -o addr show enp6s0 2>/dev/null | awk '{print $4}')
if [ "$ip" = "192.168.18.254/24" ]; then ok "IP fixo $ip"; else bad "IP em enp6s0: ${ip:-ausente}"; fi
if [ "$(dig +short @127.0.0.1 ha.home.arpa 2>/dev/null | head -1)" = "192.168.18.254" ]; then
  ok "DNS interno resolve ha.home.arpa"
else
  bad "DNS interno nao resolve ha.home.arpa"
fi
if [ -n "$(dig +short @127.0.0.1 debian.org 2>/dev/null | head -1)" ]; then
  ok "DNS externo resolve"
else
  bad "DNS externo nao resolve"
fi
for h in home.home.arpa ha.home.arpa nvr.home.arpa; do
  code=$(curl -sk -o /dev/null -w '%{http_code}' --max-time 10 --resolve "$h:443:127.0.0.1" "https://$h/" 2>/dev/null)
  case "$code" in 200|301|302|401) ok "https://$h -> $code" ;; *) bad "https://$h -> ${code:-sem resposta}" ;; esac
done

echo >>"$OUT"; echo "## FIREWALL / SSH" >>"$OUT"
if iptables -S INPUT 2>/dev/null | grep -q '^-P INPUT DROP'; then
  ok "politica INPUT = DROP"
else
  bad "politica INPUT nao esta DROP"
fi
if iptables -S DOCKER-USER 2>/dev/null | grep -q 'multiport --dports'; then
  ok "DOCKER-USER com allowlist por porta"
else
  bad "DOCKER-USER sem allowlist (regra ampla?)"
fi
if fail2ban-client status sshd >/dev/null 2>&1; then ok "jail sshd ativa"; else bad "jail sshd inativa"; fi
if systemctl is-enabled unattended-upgrades >/dev/null 2>&1; then ok "unattended-upgrades habilitado"; else bad "unattended-upgrades nao habilitado"; fi

echo >>"$OUT"; echo "## MONITORAMENTO" >>"$OUT"
timeout 120 systemctl start homelab-health >/dev/null 2>&1 || true
COND=/opt/docker/data/monitoring/active-conditions.tsv
if [ -f "$COND" ]; then
  c99=$(awk -F'\t' '$1!="OK" && $2=="nvr_cam_cam-99"' "$COND")
  if [ -z "$c99" ]; then ok "cam-99 sem alerta ativo"; else info "cam-99 em alerta conhecido: $c99"; fi
  badcams=$(awk -F'\t' '$1=="CRIT" && $2 ~ /^nvr_cam_/ && $2!="nvr_cam_cam-99"' "$COND" | wc -l)
  if [ "$badcams" -eq 0 ]; then ok "nenhuma camera em CRITICAL"; else bad "$badcams camera(s) em CRITICAL"; fi
  awk -F'\t' '$2=="cpu_load" || $2 ~ /^nvr_cam_/ {printf "  %-7s %-22s %s\n", $1, $2, $3}' "$COND" >>"$OUT"
else
  bad "arquivo de condicoes ausente ($COND)"
fi

echo >>"$OUT"; echo "## RECURSOS" >>"$OUT"
info "load   : $(cut -d' ' -f1-3 /proc/loadavg)"
info "memoria: $(free -h | awk '/Mem.:/{print $3" usada de "$2}')"
info "swap   : $(free -h | awk '/Swap:/{print $3" de "$2}')"
info "disco /: $(df -h / | awk 'NR==2{print $3" de "$2" ("$5")"}')"
info "NVR    : $(df -h "$NVR" 2>/dev/null | awk 'NR==2{print $3" de "$2" ("$5")"}')"

echo >>"$OUT"; echo "======================================================================" >>"$OUT"
if [ "$RC" -eq 0 ]; then
  echo "RESULTADO: OK — nenhuma falha" >>"$OUT"
else
  echo "RESULTADO: $FAILS falha(s) — ver itens [FALHA] acima" >>"$OUT"
fi
ln -sf "$OUT" /opt/reports/pos-reboot-ultimo.txt
echo "relatorio: $OUT (atalho: /opt/reports/pos-reboot-ultimo.txt)"

exit "$RC"
