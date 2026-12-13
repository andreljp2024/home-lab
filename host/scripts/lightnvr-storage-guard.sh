#!/usr/bin/env bash
#
# lightnvr-storage-guard.sh — proteção do §7 da Etapa 23 (revisado 2026-10-27).
#
# Risco coberto: se o HDD de gravações estiver desmontado, o diretório
# /opt/lightnvr-recordings continua existindo no SSD (é o mountpoint).
# Como o compose faz bind desse caminho em
# /var/lib/lightnvr/data/recordings, o LightNVR gravaria no SSD e poderia
# enchê-lo, degradando o Home Server.
#
# NOVO (2026-10-27, por solicitação): quando o HDD de gravação NÃO estiver
# disponível, o LightNVR NUNCA É PARADO só por esse motivo — ele continua
# rodando e exibindo a imagem ao vivo (live view). Só se o HDD não puder ser
# usado, as gravações recentes iriam para o SSD; para evitar encher o SSD
# completamente, o container é parado como EMERGÊNCIA de last-resort apenas
# quando o filesystem raiz ultrapassa LIMITE_EMERGENCIA (padrão 90%).
#
# Não apaga gravações, não formata, não desmonta nada.
#
set -uo pipefail
# helpers do monitoramento (NVR_PATH, NVR_UUID, nvr_mounted, nvr_by_uuid)
# shellcheck source=/dev/null
. /opt/docker/monitoring/lib.sh

STATE_DIR=/opt/docker/data/monitoring
LOG_DIR="$STATE_DIR/logs"
MARKER="$STATE_DIR/lightnvr-guard.stopped"
LOG="$LOG_DIR/lightnvr-guard.log"
ROOTFS_USAGE_EMERGENCY="${ROOTFS_USAGE_EMERGENCY:-90}"   # % de uso do raiz que dispara parada de emergência
mkdir -p "$LOG_DIR"; chmod 750 "$STATE_DIR" "$LOG_DIR" 2>/dev/null || true

log() { printf '%s  %s\n' "$(date '+%Y-%m-%d %H:%M:%S%z')" "$*" >> "$LOG"; }

running() { [ "$(docker inspect lightnvr --format '{{.State.Status}}' 2>/dev/null)" = "running" ]; }

rootfs_pct_used() {
  # uso em % do filesystem que contem /opt/lightnvr-recordings (o raiz / quando o HDD nao esta montado)
  df -P "$NVR_PATH" 2>/dev/null | awk 'NR==2 {gsub("%","",$5); print $5}'
}

if nvr_mounted; then
  if ! nvr_by_uuid; then
    log "CRÍTICO: UUID incorreto ou indisponível. Recuperação automática suspensa."
    exit 1
  fi
  log "OK: HD NVR montado ($(nvr_source), $(nvr_fstype))"
  if [ -f "$MARKER" ]; then
    if docker inspect lightnvr >/dev/null 2>&1; then
      if docker start lightnvr >/dev/null 2>&1; then
        log "RECOVERY: HD NVR voltou; lightnvr reiniciado automaticamente"
        rm -f "$MARKER"
      else
        log "FALHA: HD voltou mas nao foi possivel reiniciar o lightnvr"
      fi
    else
      rm -f "$MARKER"
    fi
  fi

  # Guard extra (2026-10-14): o disco USB pode RE-ENUMERAR (ex.: sdb->sdc). O
  # mount do HOST continua OK, mas o bind do container fica preso ao device
  # antigo (namespace de mount) e todo I/O em
  # /var/lib/lightnvr/data/recordings falha com -EIO — as cameras param de
  # gravar em silencio (incidente 2026-10-13/14: 40h sem gravacao). Detecta
  # comparando o st_dev do path no host vs. dentro do container (o mesmo
  # filesystem tem o mesmo st_dev nos dois namespaces); ao divergir (ou falhar
  # dentro do container), reinicia o container — o start re-cria o bind a
  # partir do mount atual do host. Sem tocar em gravacoes.
  if running; then
    dev_host=$(stat -c %d "$NVR_PATH" 2>/dev/null || true)
    dev_ctr=$(timeout 10 docker exec lightnvr stat -c %d /var/lib/lightnvr/data/recordings 2>/dev/null || true)
    if [ -n "$dev_host" ] && [ "$dev_ctr" != "$dev_host" ]; then
      log "CRITICO: bind obsoleto no lightnvr (host_st_dev=$dev_host container_st_dev=${dev_ctr:-ERRO}); reiniciando"
      if docker restart lightnvr >/dev/null 2>&1; then
        log "RECOVERY: lightnvr reiniciado; bind restabelecido a partir do mount atual"
      else
        log "FALHA: nao foi possivel reiniciar o lightnvr (bind obsoleto)"
      fi
    fi
  fi
  exit 0
fi

# ============================================================================
# HDD de gravação NÃO montado.
# Política (2026-10-27): manter o lightnvr RODANDO para preservar o live view
# (imagem continua disponível). As gravações recentes iriam para o SSD via o
# bind vazio do mountpoint; para não encher o SSD completamente, o container
# só é parado em EMERGÊNCIA quando o raiz ultrapassa LIMITE_EMERGENCIA.
# ============================================================================
log "ALERTA: HD NVR NAO montado em $NVR_PATH (UUID $NVR_UUID) — mantendo lightnvr rodando (live view); gravacoes recentes podem ir para o SSD"

pct=$(rootfs_pct_used)
if [ -n "$pct" ] && [ "$pct" -ge "$ROOTFS_USAGE_EMERGENCY" ]; then
  log "EMERGÊNCIA: raiz em ${pct}% (>= ${ROOTFS_USAGE_EMERGENCY}%); parando lightnvr para proteger o SSD"
  if docker inspect lightnvr >/dev/null 2>&1; then
    if running; then
      if docker stop lightnvr >/dev/null 2>&1; then
        touch "$MARKER"
        log "ACAO: lightnvr PARADO (emergência de SSD)"
      else
        log "FALHA: nao foi possivel parar o lightnvr (emergência de SSD)"
      fi
    else
      log "INFO: lightnvr ja estava parado"
    fi
  else
    log "INFO: container lightnvr ausente"
  fi
  exit 1
fi

# HDD ausente mas raiz ainda com espaço: mantém o container rodando (live view).
# Não toca em gravações; apenas registra e sai com sucesso (comportamento intencional).
log "OK (degradado): lightnvr mantido rodando sem HD NVR; sem parada de emergência (raiz ${pct:-indisponível}%)"
exit 0
