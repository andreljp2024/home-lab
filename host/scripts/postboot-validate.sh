#!/usr/bin/env bash
#
# postboot-validate.sh — valida (uma vez por boot) que o Docker só subiu
# DEPOIS do mount do HD do NVR, ou seja, que o drop-in
# /etc/systemd/system/docker.service.d/10-lightnvr-mount.conf foi efetivo,
# e que nada foi gravado no SSD.
#
# Gera /opt/reports/postboot-<8 chars do boot_id>.txt
# Exit 0 = tudo certo; 1 = problema (aparece em systemctl status).
#
set -uo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
# shellcheck source=/dev/null
. /opt/docker/monitoring/lib.sh

MOUNT_UNIT='opt-lightnvr\x2drecordings.mount'
SSD_REC=/opt/docker/data/lightnvr/var-lib/lightnvr/data/recordings

BOOT_ID=$(cat /proc/sys/kernel/random/boot_id)
OUT="/opt/reports/postboot-${BOOT_ID:0:8}.txt"

# idempotente: nao reexecuta para o mesmo boot
if [ -e "$OUT" ]; then
  echo "postboot-validate: relatorio deste boot ja existe ($OUT); nada a fazer"
  exit 0
fi

RC=0
monotonic() { systemctl show -p ActiveEnterTimestampMonotonic "$1" 2>/dev/null | cut -d= -f2; }
MOUNT_MS=$(monotonic "$MOUNT_UNIT")
DOCKER_MS=$(monotonic docker.service)

verdict() { # CODE MSG
  printf '  [%s] %s\n' "$1" "$2"
  [ "$1" != OK ] && RC=1
  return 0
}

{
  echo "VALIDACAO POS-BOOT — HOME SERVER homelab"
  echo "Gerado em: $(date '+%Y-%m-%d %H:%M:%S %Z')"
  echo "boot_id  : $BOOT_ID"
  echo "uptime   : $(uptime -p)"
  echo "======================================================================"
  echo
  echo "## ORDEM DE INICIALIZACAO (drop-in 10-lightnvr-mount.conf)"
  echo "  opt-lightnvr-recordings.mount : ${MOUNT_MS:-erro} ms (monotonic)"
  echo "  docker.service                : ${DOCKER_MS:-erro} ms (monotonic)"
} > "$OUT"

if [ -z "${MOUNT_MS:-}" ] || [ -z "${DOCKER_MS:-}" ] || [ "$MOUNT_MS" -eq 0 ] 2>/dev/null; then
  verdict CRIT "nao foi possivel ler os timestamps (unit da mount inativa?)" >> "$OUT"
elif [ "$DOCKER_MS" -gt "$MOUNT_MS" ]; then
  verdict OK "Docker subiu DEPOIS do mount do HD ($(( DOCKER_MS - MOUNT_MS )) ms depois) — drop-in efetivo" >> "$OUT"
else
  verdict CRIT "Docker subiu ANTES do mount do HD ($(( MOUNT_MS - DOCKER_MS )) ms antes) — corrida de boot presente" >> "$OUT"
fi

{
  echo
  echo "## ARMAZENAMENTO DO NVR"
  echo "  montado : $(nvr_mounted && echo sim || echo NAO)"
  echo "  fonte   : $(nvr_source)"
  echo "  fstype  : $(nvr_fstype)"
  echo "  by-uuid : $(nvr_by_uuid && echo presente || echo AUSENTE)"
  echo "  uso     : $(df -h "$NVR_PATH" | tail -1 | awk '{print $3" de "$2" ("$5")"}')"
} >> "$OUT"

nvr_mounted && verdict OK "HD do NVR montado" >> "$OUT" || verdict CRIT "HD do NVR NAO montado" >> "$OUT"
nvr_by_uuid && verdict OK "UUID $NVR_UUID presente" >> "$OUT" || verdict CRIT "UUID da montagem NVR incorreto ou ausente" >> "$OUT"

SSD_MP4=$(find "$SSD_REC" -type f -name '*.mp4' 2>/dev/null | wc -l)
if [ "$SSD_MP4" -eq 0 ]; then
  verdict OK "nenhuma gravacao no SSD ($SSD_REC)" >> "$OUT"
else
  verdict CRIT "$SSD_MP4 arquivo(s) .mp4 no SSD — gravacao no lugar errado" >> "$OUT"
fi

{
  echo
  echo "## CONTAINER LIGHTNVR"
  echo "  estado   : $(docker inspect -f '{{.State.Status}}' lightnvr 2>/dev/null || echo inexistente)"
  echo "  saude    : $(docker inspect -f '{{.State.Health.Status}}' lightnvr 2>/dev/null || echo n/a)"
  echo "  restarts : $(docker inspect -f '{{.RestartCount}}' lightnvr 2>/dev/null || echo n/a)"
  echo "  iniciado : $(docker inspect -f '{{.State.StartedAt}}' lightnvr 2>/dev/null || echo n/a)"
} >> "$OUT"

LS=$(docker inspect -f '{{.State.Status}}' lightnvr 2>/dev/null || echo inexistente)
LH=$(docker inspect -f '{{.State.Health.Status}}' lightnvr 2>/dev/null || echo none)
[ "$LS" = running ] && verdict OK "container lightnvr running" >> "$OUT" || verdict CRIT "container lightnvr $LS" >> "$OUT"
[ "$LH" = healthy ] && verdict OK "container lightnvr healthy" >> "$OUT" || verdict CRIT "saude do lightnvr = $LH" >> "$OUT"

GUARD=$(systemctl is-active lightnvr-storage-guard.timer 2>/dev/null || echo desconhecido)
echo "  guard.timer: $GUARD" >> "$OUT"
[ "$GUARD" = active ] && verdict OK "guard do HD ativo" >> "$OUT" || verdict WARN "guard do HD = $GUARD" >> "$OUT"

FAILED=$(systemctl --failed --no-legend 2>/dev/null | grep -c . || true)
echo "  units falha: $FAILED" >> "$OUT"

/opt/docker/monitoring/health-check.sh >/dev/null 2>&1
HC=$(grep '^RESULTADO GERAL' /opt/reports/health-current.txt 2>/dev/null || echo 'sem relatorio')
echo "  health-check: $HC" >> "$OUT"

{
  echo
  if [ "$RC" -eq 0 ]; then
    echo "RESULTADO: OK — boot validado"
  else
    echo "RESULTADO: FALHA — ver itens acima"
  fi
} >> "$OUT"

echo "postboot-validate: relatorio em $OUT (resultado: $([ "$RC" -eq 0 ] && echo OK || echo FALHA))"
exit "$RC"
