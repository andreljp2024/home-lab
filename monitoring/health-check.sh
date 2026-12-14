#!/usr/bin/env bash
#
# health-check.sh — monitoramento leve do Home Server "homelab" (Etapa 18).
# Atualizado na Etapa 20 para emitir CONDICOES ESTRUTURADAS consumidas pelo
# motor de alertas (alert-engine.sh).
#
# Gera:
#   /opt/reports/health-current.txt                     relatorio legivel
#   /opt/docker/data/monitoring/active-conditions.tsv   condicoes (CODE<TAB>KEY<TAB>MSG)
#   /opt/docker/data/monitoring/restart-counts          contadores de restart
#
# Nao reinicia containers, nao altera nada, somente observa.
#
set -uo pipefail
MON_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
. "$MON_DIR/lib.sh"

STATE_DIR=/opt/docker/data/monitoring
REPORT=/opt/reports/health-current.txt
COND_FILE="$STATE_DIR/active-conditions.tsv"
RESTART_FILE="$STATE_DIR/restart-counts"
TMP="$(mktemp)"
COND_TMP="$(mktemp)"
mkdir -p "$STATE_DIR"
chmod 750 "$STATE_DIR"

# ---------------------------------------------------------------- limites ---
# Valores conservadores, baseados no comportamento medido (Etapas 18/20).
# Documentados em /opt/docker/monitoring/README.md.
DISK_WARN=80; DISK_CRIT=90            # % uso SSD raiz e HD NVR
INODE_WARN=80; INODE_CRIT=90
RAM_AVAIL_WARN_MB=1024
RAM_AVAIL_CRIT_MB=512
SWAP_WARN=25                          # % de swap em uso
LOAD_WARN_FACTOR=150                  # load5 > 1.5 x threads
LOAD_CRIT_FACTOR=200                  # load5 > 2.0 x threads
TEMP_WARN=85; TEMP_CRIT=95            # temperatura maxima (C)
CONTAINERS_CRIT="traefik painel-traefik adguardhome lightnvr homeassistant mosquitto esphome homepage uptime-kuma mikrodash nasnet-panel nasnet-proxy-sevila nasnet-proxy-anjo nasnet-proxy-sfo"
# DoorIA em homologacao (ADR-027): monitorado, mas WARN (nao pagina) ate o go-live.
CONTAINERS_WARN="dooria-postgres dooria-app dooria-asterisk dooria-go2rtc cloudreve scanservjs"
# ---------------------------------------------------------------------------

WORST=0
ALERTS=()
cond() { # CODE KEY MESSAGE
  local code="$1" key="$2"; shift 2
  case "$code" in WARN) [ "$WORST" -lt 1 ] && WORST=1 ;; CRIT) WORST=2 ;; esac
  printf '  [%-4s] %s\n' "$code" "$*" >> "$TMP"
  printf '%s\t%s\t%s\n' "$code" "$key" "$*" >> "$COND_TMP"
  [ "$code" != "OK" ] && ALERTS+=("$code: $*")
  return 0
}

echo "MONITORAMENTO — HOME SERVER homelab" > "$TMP"
echo "Gerado em: $(date '+%Y-%m-%d %H:%M:%S %Z')" >> "$TMP"
# Resumo da ultima auditoria (arquivo opcional, mantido fora do relatorio).
if [ -r /opt/reports/last-audit.txt ]; then
  echo "Última auditoria: $(head -n1 /opt/reports/last-audit.txt)" >> "$TMP"
fi
echo "======================================================================" >> "$TMP"

# ------------------------------------------------------------------ HOST ---
{
  echo; echo "## HOST"
  echo "  hostname : $(hostname)"
  echo "  sistema  : $(. /etc/os-release; echo "$PRETTY_NAME")"
  echo "  kernel   : $(uname -r)"
  echo "  uptime   : $(uptime -p 2>/dev/null || uptime)"
  echo "  nucleos  : $(nproc) threads"
} >> "$TMP"

# ------------------------------------------------------------------- CPU ---
{
  echo; echo "## CPU"
  echo "  load avg : $(cut -d' ' -f1-3 /proc/loadavg)"
  read -r -a A < /proc/stat; sleep 1; read -r -a B < /proc/stat
  awk -v a0="${A[1]}" -v a1="${A[2]}" -v a2="${A[3]}" -v a3="${A[4]}" \
      -v b0="${B[1]}" -v b1="${B[2]}" -v b2="${B[3]}" -v b3="${B[4]}" 'BEGIN{
        dt=(b0+b1+b2+b3)-(a0+a1+a2+a3); di=(b0+b1+b2+b3)-(a0+a1+a2+a3)-((b3)-(a3));
        printf "  uso      : %.1f%%\n", (di/dt)*100}'
} >> "$TMP"
LOAD5=$(cut -d' ' -f2 /proc/loadavg)
NPROC=$(nproc)
LOAD_WARN=$(( NPROC * LOAD_WARN_FACTOR / 100 ))
LOAD_CRIT=$(( NPROC * LOAD_CRIT_FACTOR / 100 ))
if awk -v l="$LOAD5" -v c="$LOAD_CRIT" 'BEGIN{exit !(l>c)}'; then
  cond CRIT cpu_load "CPU: load5=$LOAD5 > $LOAD_CRIT (sustentada)"
elif awk -v l="$LOAD5" -v w="$LOAD_WARN" 'BEGIN{exit !(l>w)}'; then
  cond WARN cpu_load "CPU: load5=$LOAD5 > $LOAD_WARN"
else
  cond OK cpu_load "CPU: load5=$LOAD5 dentro do esperado (<= $LOAD_WARN)"
fi

# ----------------------------------------------------------- RAM e SWAP ---
AVAIL_MB=$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo)
{
  echo; echo "## RAM"
  free -h | sed 's/^/  /'
  echo "  disponivel: ${AVAIL_MB} MiB"
} >> "$TMP"
if [ "$AVAIL_MB" -lt "$RAM_AVAIL_CRIT_MB" ]; then
  cond CRIT ram_available "RAM disponivel ${AVAIL_MB}MiB < ${RAM_AVAIL_CRIT_MB}MiB"
elif [ "$AVAIL_MB" -lt "$RAM_AVAIL_WARN_MB" ]; then
  cond WARN ram_available "RAM disponivel ${AVAIL_MB}MiB < ${RAM_AVAIL_WARN_MB}MiB"
else
  cond OK ram_available "RAM disponivel ${AVAIL_MB}MiB"
fi

SWAP_PCT=$(free | awk '/Swap:/{if($2>0) printf "%d", ($3/$2)*100; else print 0}')
echo; echo "## SWAP" >> "$TMP"
free -h | awk '/Swap:/{printf "  total %s  usado %s  livre %s\n",$2,$3,$4}' >> "$TMP"
echo "  uso: ${SWAP_PCT}%" >> "$TMP"
if [ "$SWAP_PCT" -ge "$SWAP_WARN" ]; then
  cond WARN swap_usage "SWAP em uso ${SWAP_PCT}% (>= ${SWAP_WARN}%)"
else
  cond OK swap_usage "SWAP em uso ${SWAP_PCT}%"
fi

# ------------------------------------------------------------------ SSD ---
USE=$(df -P / | awk 'NR==2{gsub("%","",$5); print $5}')
IU=$(df -Pi / | awk 'NR==2{gsub("%","",$5); print $5}')
{
  echo; echo "## SSD (/)"
  df -hT / | sed 's/^/  /'
  df -i / | sed 's/^/  /'
} >> "$TMP"
if [ "$USE" -ge "$DISK_CRIT" ]; then cond CRIT disk_root_usage "SSD / em ${USE}% (>= ${DISK_CRIT}%)"
elif [ "$USE" -ge "$DISK_WARN" ]; then cond WARN disk_root_usage "SSD / em ${USE}% (>= ${DISK_WARN}%)"
else cond OK disk_root_usage "SSD / em ${USE}%"; fi
if [ "$IU" -ge "$INODE_CRIT" ]; then cond CRIT disk_root_inodes "SSD / inodes em ${IU}%"
elif [ "$IU" -ge "$INODE_WARN" ]; then cond WARN disk_root_inodes "SSD / inodes em ${IU}%"
else cond OK disk_root_inodes "SSD / inodes em ${IU}%"; fi

# --------------------------------------------------- ARMAZENAMENTO (info) ---
{
  echo; echo "## ARMAZENAMENTO (/var/lib/docker, /opt/docker, /opt/reports, /opt/scripts)"
  docker system df 2>/dev/null | sed 's/^/  /'
  du -sh /opt/docker /opt/reports /opt/scripts 2>/dev/null | sed 's/^/  /'
} >> "$TMP"

# --------------------------------------------------------------- HD NVR ---
{
  echo; echo "## HD NVR ($NVR_PATH)"
} >> "$TMP"
if nvr_mounted && nvr_by_uuid; then
  NUSE=$(df -P "$NVR_PATH" | awk 'NR==2{gsub("%","",$5); print $5}')
  src=$(nvr_source); fst=$(nvr_fstype)
  findmnt -no SOURCE,FSTYPE,SIZE,USED,AVAIL,USE% "$NVR_PATH" | sed 's/^/  montado: /' >> "$TMP"
  cond OK nvr_mount "HD NVR montado ($src, $fst)"
  cond OK nvr_uuid "UUID do volume montado confirmado"
  if [ "$fst" != "$NVR_FSTYPE_EXPECTED" ]; then
    cond WARN nvr_fstype "HD NVR com filesystem '$fst' (esperado $NVR_FSTYPE_EXPECTED)"
  else
    cond OK nvr_fstype "HD NVR com filesystem $fst"
  fi
  # Teste de escrita seguro (cria e remove arquivo minusculo)
  wtest="$NVR_PATH/.health-write-test.$$"
  if ( : > "$wtest" ) 2>/dev/null; then rm -f "$wtest" 2>/dev/null; cond OK nvr_write "HD NVR com capacidade de escrita"
  else cond CRIT nvr_write "HD NVR montado mas SEM capacidade de escrita"; fi
  if [ "$NUSE" -ge "$DISK_CRIT" ]; then cond CRIT nvr_usage "HD NVR em ${NUSE}% (>= ${DISK_CRIT}%)"
  elif [ "$NUSE" -ge "$DISK_WARN" ]; then cond WARN nvr_usage "HD NVR em ${NUSE}% (>= ${DISK_WARN}%)"
  else cond OK nvr_usage "HD NVR em ${NUSE}%"; fi
else
  cond CRIT nvr_uuid "Volume ausente ou UUID incorreto em $NVR_PATH"
  echo "  Montagem do HD esperado não confirmada" >> "$TMP"
  cond CRIT nvr_mount "HD NVR esperado não confirmado em $NVR_PATH (risco de gravar no SSD)"
fi

# ------------------------------------------------- CÂMERAS DO NVR (§23) ---
{
  echo; echo "## CAMERAS NVR (frescor de gravacao)"
} >> "$TMP"
CAM_WARN=900    # 15 min sem novo segmento = aviso
CAM_CRIT=1800   # 30 min = critico (camera provavelmente parada)
CAM_GRACE=180   # carencia apos (re)inicio do container antes de checar cameras
CAM_LN_START=$(docker inspect lightnvr --format '{{.State.StartedAt}}' 2>/dev/null)
if nvr_mounted && nvr_by_uuid && [ "$(docker inspect lightnvr --format '{{.State.Status}}' 2>/dev/null)" = "running" ]; then
  start_epoch=$(date -d "$CAM_LN_START" +%s 2>/dev/null || echo 0)
  uptime_s=$(( $(date +%s) - start_epoch ))
  if [ "${start_epoch:-0}" -eq 0 ] || [ "$uptime_s" -lt "$CAM_GRACE" ]; then
    echo "  container iniciado ha ${uptime_s}s (< ${CAM_GRACE}s) — checagem de camera adiada" >> "$TMP"
  else
    mapfile -t CAMS < <(docker exec lightnvr sqlite3 /var/lib/lightnvr/data/database/lightnvr.db \
      "SELECT name FROM streams WHERE enabled=1 AND record=1;" 2>/dev/null)
    for cname in "${CAMS[@]}"; do
      [ -n "$cname" ] || continue
      cdir="$NVR_PATH/mp4/${cname//./_}"
      if [ ! -d "$cdir" ]; then
        printf '  %-26s diretorio ausente (%s)\n' "$cname" "$cdir" >> "$TMP"
        cond WARN "nvr_cam_$cname" "camera $cname: diretorio de gravacao ausente"
        continue
      fi
      newest=$(find "$cdir" -type f -name '*.mp4' -printf '%T@\n' 2>/dev/null | sort -n | tail -1)
      if [ -z "$newest" ]; then
        printf '  %-26s sem arquivos\n' "$cname" >> "$TMP"
        cond CRIT "nvr_cam_$cname" "camera $cname sem gravacoes no HD"
        continue
      fi
      now=$(date +%s); age=$(( now - ${newest%.*} ))
      printf '  %-26s ultimo segmento ha %ss\n' "$cname" "$age" >> "$TMP"
      if [ "$age" -ge "$CAM_CRIT" ]; then
        cond CRIT "nvr_cam_$cname" "camera $cname sem novo segmento ha ${age}s (>${CAM_CRIT}s)"
      elif [ "$age" -ge "$CAM_WARN" ]; then
        cond WARN "nvr_cam_$cname" "camera $cname sem novo segmento ha ${age}s (>${CAM_WARN}s)"
      else
        cond OK "nvr_cam_$cname" "camera $cname gravando (ultimo segmento ha ${age}s)"
      fi
    done
  fi
else
  echo "  ignorado (HD NVR nao montado ou container lightnvr fora do ar)" >> "$TMP"
fi

# --------------------------------------------------------- TEMPERATURAS ---
{
  echo; echo "## TEMPERATURAS"
} >> "$TMP"
TCORE_MAX=0
for h in /sys/class/hwmon/hwmon*; do
  [ -e "$h/name" ] || continue
  nm=$(cat "$h/name" 2>/dev/null)
  for t in "$h"/temp*_input; do
    [ -e "$t" ] || continue
    idx=$(basename "$t" _input | sed 's/temp//')
    lab=$(cat "$h/temp${idx}_label" 2>/dev/null)
    v=$(cat "$t" 2>/dev/null); [ -n "$v" ] || continue
    c=$(( v / 1000 ))
    printf '  %-9s %-10s %s C\n' "$nm" "${lab:-temp$idx}" "$c" >> "$TMP"
    [ "$c" -gt "$TCORE_MAX" ] && TCORE_MAX=$c
  done
done
if [ "$TCORE_MAX" -eq 0 ]; then cond OK temperature "Temperatura: nenhum sensor disponivel"
elif [ "$TCORE_MAX" -ge "$TEMP_CRIT" ]; then cond CRIT temperature "Temperatura maxima ${TCORE_MAX}C (>= ${TEMP_CRIT}C)"
elif [ "$TCORE_MAX" -ge "$TEMP_WARN" ]; then cond WARN temperature "Temperatura maxima ${TCORE_MAX}C (>= ${TEMP_WARN}C)"
else cond OK temperature "Temperatura maxima ${TCORE_MAX}C"; fi

# --------------------------------------------------------------- DOCKER ---
{
  echo; echo "## DOCKER"
} >> "$TMP"
if systemctl is-active --quiet docker; then
  echo "  daemon: ativo ($(docker --version 2>/dev/null))" >> "$TMP"
  cond OK docker_daemon "Docker daemon ativo"
else
  echo "  daemon: INATIVO" >> "$TMP"
  cond CRIT docker_daemon "Docker daemon INATIVO"
fi

# ----------------------------------------------------------- CONTAINERS ---
{
  echo; echo "## CONTAINERS"
  docker ps -a --format '  {{.Names}}  {{.Status}}' 2>/dev/null | sort
  echo "  -- consumo --"
  docker stats --no-stream --format '  {{.Name}}  CPU={{.CPUPerc}}  MEM={{.MemUsage}}' 2>/dev/null | sort
} >> "$TMP"
RESTART_TMP="$(mktemp)"
check_container() { # SEV NAME
  local sev="$1" c="$2" st restarting rc health prev
  st=$(docker inspect "$c" --format '{{.State.Status}}' 2>/dev/null)
  if [ -z "$st" ]; then cond "$sev" "container_$c" "container $c: AUSENTE"; return; fi
  restarting=$(docker inspect "$c" --format '{{.State.Restarting}}' 2>/dev/null)
  rc=$(docker inspect "$c" --format '{{.RestartCount}}' 2>/dev/null)
  health=$(docker inspect "$c" --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}-{{end}}' 2>/dev/null)
  echo "$c:$rc" >> "$RESTART_TMP"
  if [ "$st" != "running" ] || [ "$restarting" = "true" ]; then
    cond "$sev" "container_$c" "container $c: status=$st restarting=$restarting (parado/reiniciando)"
  elif [ "$health" = "unhealthy" ]; then
    cond "$sev" "container_$c" "container $c: unhealthy"
  elif [ "$health" != healthy ]; then
    cond WARN "container_$c" "container $c sem saúde confirmada ($health)"
  else
    prev=$(grep "^$c:" "$RESTART_FILE" 2>/dev/null | cut -d: -f2)
    if [ -n "$prev" ] && [ "$rc" -gt "$prev" ]; then
      cond WARN "container_$c" "container $c reiniciou desde a ultima verificacao (restarts $prev->$rc)"
    else
      cond OK "container_$c" "container $c running health=$health restarts=$rc"
    fi
  fi
}
for c in $CONTAINERS_CRIT; do check_container CRIT "$c"; done
for c in $CONTAINERS_WARN; do check_container WARN "$c"; done
mv "$RESTART_TMP" "$RESTART_FILE"
RUNNING=$(docker ps -q 2>/dev/null | wc -l)
EXPECTED=$(( $(echo "$CONTAINERS_CRIT" | wc -w) + $(echo "$CONTAINERS_WARN" | wc -w) ))
if [ "$RUNNING" -gt $(( EXPECTED + 3 )) ]; then
  cond WARN container_count "quantidade anormal de containers em execucao ($RUNNING, esperado ~$EXPECTED)"
fi

# ----------------------------------------------------------------- REDE ---
{
  echo; echo "## REDE"
  ip -br addr show enp6s0 | sed 's/^/  /'
  ip route | grep default | sed 's/^/  /'
} >> "$TMP"
# debounce: o DHCP pode remover/repor a rota por instantes (falso positivo B8/Etapa 21)
DEFAULT_OK=0
for _ in 1 2 3; do
  if ip route | grep -q '^default'; then DEFAULT_OK=1; break; fi
  sleep 1
done
if [ "$DEFAULT_OK" -eq 1 ]; then cond OK network_default_route "Rota default presente"; else cond CRIT network_default_route "Sem rota default (apos 3 tentativas)"; fi
if ping -c 2 -W 2 192.168.18.1 >/dev/null 2>&1; then cond OK network_gateway "Gateway 192.168.18.1 responde"
else cond WARN network_gateway "Gateway 192.168.18.1 nao respondeu"; fi
if curl -sI --max-time 8 https://www.google.com >/dev/null 2>&1; then cond OK network_external "Conectividade externa (HTTPS) OK"
else cond WARN network_external "Sem conectividade externa (HTTPS)"; fi

# ------------------------------------------------------------------ DNS ---
{
  echo; echo "## DNS"
} >> "$TMP"
DNS_CRIT=0
# O IP do host e fixo (192.168.18.254), mas testamos o AdGuard Home tambem pelo
# loopback (porta 53 publicada no loopback e na LAN) para nao depender do IP.
HOST_IP=$(ip -4 -o addr show enp6s0 2>/dev/null | awk '{print $4}' | cut -d/ -f1)
DNS_SERVERS="127.0.0.1"
if [ -n "$HOST_IP" ] && [ "$HOST_IP" != "127.0.0.1" ]; then DNS_SERVERS="$DNS_SERVERS $HOST_IP"; fi
for srv in $DNS_SERVERS; do
  if out=$(dig +short +time=3 +tries=1 "@$srv" google.com A 2>/dev/null) && [ -n "$out" ]; then
    echo "  @$srv google.com -> OK" >> "$TMP"
  else
    echo "  @$srv google.com -> FALHOU" >> "$TMP"; DNS_CRIT=1
  fi
done
if [ "$DNS_CRIT" -eq 1 ]; then cond CRIT dns_adguardhome "DNS do AdGuard Home indisponivel"; else cond OK dns_adguardhome "DNS do AdGuard Home respondendo"; fi
# Endereços do proxy e do servidor, sem incluir câmeras.
for nome in {homelab,ha,nvr,adguard,traefik,esphome,home,uptime,mikrodash,nasnet,drive,portaria,print,scanner}.home.arpa {traefik,adguard}.homelab.local; do
  if out=$(dig +short +time=3 +tries=1 @127.0.0.1 "$nome" A 2>/dev/null) && [[ "$out" == 192.168.18.254 ]]; then
    cond OK "dns_local_$nome" "$nome aponta para o servidor"
  else
    cond WARN "dns_local_$nome" "DNS local $nome divergente ou ausente"
  fi
done

for unidade in homelab-gateway.service homelab-fail2ban.timer; do
  if systemctl is-active --quiet "$unidade"; then
    cond OK "$unidade" "$unidade ativo"
  else
    cond WARN "$unidade" "$unidade inativo ou não instalado"
  fi
done
if python3 - /run/homelab-fail2ban/status.json 2>/dev/null <<'PY'
import json, sys, time
with open(sys.argv[1]) as arquivo:
    dados = json.load(arquivo)
ts = dados["collectedAt"]
jails = dados["jails"]
if type(ts) is not int or not 0 <= int(time.time()*1000) - ts <= 90000:
    sys.exit(1)
if not isinstance(jails, list) or not jails:
    sys.exit(1)
for jail in jails:
    if not jail["name"] or any(type(jail[k]) is not int or jail[k] < 0
                               for k in ("failed", "banned", "totalBanned")):
        sys.exit(1)
PY
then
  cond OK painel_fail2ban "Coleta atual do Fail2Ban"
else
  cond WARN painel_fail2ban "Coleta Fail2Ban ausente, vencida, parcial ou sem jails"
fi

# -------------------------------------------------------------- SERVICOS ---
{
  echo; echo "## SERVICOS (HTTP via Traefik)"
} >> "$TMP"
http_check() { # nome host path esperado [nivel: CRIT|WARN]
  local nome="$1" host="$2" path="${3:-/}" chk="$4"
  local code
  code=$(curl -sk -o /dev/null -w '%{http_code}' --max-time 8 \
         --resolve "$host:443:127.0.0.1" "https://$host$path" 2>/dev/null) || code=000
  printf '  %-9s %-22s -> %s\n' "$nome" "$host" "${code:-000}" >> "$TMP"
  if [[ "$code" =~ ^[1-5][0-9]{2}$ ]]; then
    while (( ${#chk} >= 3 )); do
      if [[ "${chk:0:3}" == "$code" ]]; then
        cond OK "service_$nome" "$nome responde ($code)"
        return
      fi
      chk=${chk:3}
    done
  fi
  cond "${5:-CRIT}" "service_$nome" "$nome indisponivel (HTTP ${code:-000})"
}
http_check traefik traefik.homelab.local / 401
http_check ha      ha.home.arpa      / 200302
http_check nvr     nvr.home.arpa     / 200
http_check esphome esphome.home.arpa / 200401
http_check uptime  uptime.home.arpa  / 200302
http_check mikrodash mikrodash.home.arpa /healthz 200
http_check nasnet  nasnet.home.arpa  /health 200
http_check cloudreve drive.home.arpa / 200302
http_check home    home.home.arpa    / 200401
http_check adguardhome  adguard.home.arpa  / 200301302303307
http_check portaria portaria.home.arpa / 200 WARN
# A borda HTTP responde 401 sem credenciais. A saúde do backend vem do Docker.
http_check scanner scanner.home.arpa / 401 WARN
if LC_ALL=C lpstat -p Epson_L3110 2>/dev/null | grep -q "^printer Epson_L3110 " &&
   ! LC_ALL=C lpstat -p Epson_L3110 2>/dev/null | grep -q disabled &&
   LC_ALL=C lpstat -a Epson_L3110 2>/dev/null | grep -q '^Epson_L3110 accepting requests'; then
  cond OK fila_epson "Fila Epson_L3110 aceita trabalhos"
else
  cond WARN fila_epson "Confira a fila Epson_L3110 no CUPS"
fi
if curl -fsS --max-time 6 http://127.0.0.1:8090/eSCL/ScannerCapabilities 2>/dev/null | grep -i 'L3110' >/dev/null; then
  cond OK scanner_epson "AirSane reconhece a L3110"
else
  cond WARN scanner_epson "AirSane sem resposta da L3110"
fi
if [ "$(docker inspect mosquitto --format '{{.State.Health.Status}}' 2>/dev/null)" = "healthy" ]; then
  echo "  mosquitto healthcheck -> healthy" >> "$TMP"; cond OK service_mqtt "MQTT (mosquitto) healthy"
else
  echo "  mosquitto healthcheck -> NAO healthy" >> "$TMP"; cond CRIT service_mqtt "MQTT (mosquitto) nao esta healthy"
fi
FAILED=$(systemctl --failed --no-legend 2>/dev/null | wc -l)
if [ "$FAILED" -gt 0 ]; then cond WARN systemd_failed "systemd: $FAILED unidade(s) falha(s)"
else cond OK systemd_failed "systemd: nenhuma unidade falha"; fi

# ----------------------------------------------------------------- SMART ---
{
  echo; echo "## SMART"
} >> "$TMP"
if command -v smartctl >/dev/null 2>&1; then
  # Caminhos estaveis via by-id (a letra /dev/sdX muda entre boots).
  # Formato: papel|caminho by-id|args do smartctl|rotulo
  smart_devs=(
    "ssd|/dev/disk/by-id/ata-KEEPDATA_SSD_120GB_5E6DC17D11072049554||SSD sistema"
    "hdd|/dev/disk/by-id/ata-WDC_WD10SPZX-35Z10T0_WXR2AC0N5X6V|-d sat|HD NVR (USB)"
  )
  for entry in "${smart_devs[@]}"; do
    IFS='|' read -r name d args label <<<"$entry"
    if [ ! -b "$d" ]; then
      cond WARN "smart_${name}_health" "SMART $label: dispositivo ausente ($d)"
      continue
    fi
    health=$(smartctl -H $args "$d" 2>/dev/null | awk -F: '/overall-health/{print $2}' | xargs)
    temp=$(smartctl -A $args "$d" 2>/dev/null | awk '/Temperature_Celsius/{print $10}' | head -1)
    real=$(smartctl -A $args "$d" 2>/dev/null | awk '/Reallocated_Sector_Ct/{print $10}' 2>/dev/null)
    pend=$(smartctl -A $args "$d" 2>/dev/null | awk '/Current_Pending_Sector/{print $10}' 2>/dev/null)
    printf '  %-11s health=%s temp=%sC realloc=%s pending=%s\n' "$name" "${health:-?}" "${temp:-?}" "${real:-0}" "${pend:-0}" >> "$TMP"
    case "$health" in
      PASSED*|*PASSED) if [ -z "$health" ]; then cond WARN "smart_${name}_health" "SMART $label: sem leitura"; else cond OK "smart_${name}_health" "SMART $label: $health"; fi;;
      *) cond CRIT "smart_${name}_health" "SMART $label: health='${health:-sem leitura}'";;
    esac
    if [ "${real:-0}" -gt 0 ] 2>/dev/null; then cond WARN "smart_${name}_realloc" "SMART $label: setores realocados=$real"; fi
    if [ "${pend:-0}" -gt 0 ] 2>/dev/null; then cond WARN "smart_${name}_pending" "SMART $label: setores pendentes=$pend"; fi
  done
else
  echo "  smartctl indisponivel" >> "$TMP"
fi

# ---------------------------------------------------------------- BACKUPS ---
# Cópias parciais não atualizam a marca do último sucesso.
parciais=$(cat "$STATE_DIR/state/backup-restic-last-parciais" 2>/dev/null || echo 0)
if ! [[ "$parciais" =~ ^[0-9]{1,8}$ ]]; then
  cond WARN restic_parciais "Contador de cópias parciais inválido"
elif (( 10#$parciais >= 2 )); then
  cond CRIT restic_parciais "$parciais ciclos parciais sem sucesso completo"
elif (( 10#$parciais == 1 )); then
  cond WARN restic_parciais "Backup parcial sem retenção"
else
  cond OK restic_parciais "Sem ciclos parciais pendentes"
fi
uso_repo=$(df -P /var/backups/restic 2>/dev/null | awk 'NR==2 {gsub("%","",$5); print $5}' || true)
if ! [[ "$uso_repo" =~ ^[0-9]+$ ]]; then
  cond WARN restic_espaco "Uso do volume Restic indisponível"
elif (( uso_repo >= DISK_CRIT )); then
  cond CRIT restic_espaco "Volume Restic em ${uso_repo}%"
elif (( uso_repo >= DISK_WARN )); then
  cond WARN restic_espaco "Volume Restic em ${uso_repo}%"
else
  cond OK restic_espaco "Volume Restic em ${uso_repo}%"
fi

# Etapa 31: backup local cifrado (restic) — valida idade do ultimo sucesso.
# O script backup-restic.sh grava um timestamp epoch em STATE/backup-restic-last.
# Limite de idade (segundos): WARN 28h, CRIT 52h (timer roda diario ~05:37).
{
  echo; echo "## BACKUP (restic)"
  echo -n "  ultimo snapshot marcado: "
  if [ -f "$STATE_DIR/state/backup-restic-last" ]; then
    B_TS=$(cat "$STATE_DIR/state/backup-restic-last")
    B_AGE=$(( $(date +%s) - B_TS ))
    printf '%s ago (%s)\n' "$(date -u -d "@$B_TS" '+%Y-%m-%d %H:%M:%SZ' 2>/dev/null || echo "$B_TS")" \
      "$(printf '%dh%02dm' $((B_AGE/3600)) $(((B_AGE%3600)/60)))" >> "$TMP"
  else
    echo "ausente (nenhum backup restic registrado)" >> "$TMP"
  fi
} >> "$TMP"
B_TS=""
if [ -f "$STATE_DIR/state/backup-restic-last" ]; then
  B_TS=$(cat "$STATE_DIR/state/backup-restic-last" 2>/dev/null || echo "")
fi
if [ -z "$B_TS" ] || ! echo "$B_TS" | grep -qE '^[0-9]+$'; then
  cond CRIT backup_restic_local "Backup restic: sem registro de ultimo sucesso"
elif [ -x /opt/docker/scripts/backup-restic.sh ] && [ ! -d /var/backups/restic ]; then
  cond CRIT backup_restic_local "Backup restic: repositorio /var/backups/restic ausente"
else
  B_AGE=$(( $(date +%s) - B_TS ))
  if [ "$B_AGE" -gt 187200 ]; then   # 52h
    cond CRIT backup_restic_local "Backup restic: ultimo em $B_TS (ha $((B_AGE/3600))h, > 52h)"
  elif [ "$B_AGE" -gt 100800 ]; then # 28h
    cond WARN backup_restic_local "Backup restic: ultimo em $B_TS (ha $((B_AGE/3600))h, > 28h)"
  else
    cond OK backup_restic_local "Backup restic: ultimo ha $((B_AGE/3600))h$(( (B_AGE%3600)/60 ))m (<= 28h)"
  fi
fi

# ------------------------------------------------------------ SNAPSHOT NVR ---
# Etapa 31.5/31.6: snapshot consistente do lightnvr.db (SQLite Backup API).
# O script lightnvr-db-snapshot.sh grava o stamp e valida integridade antes de
# publicar; aqui conferimos "frescor + presenca + tamanho + cabecalho SQLite"
# (checagem barata; nao re-rodamos integrity_check a cada 5 min em 95 MiB).
# Etapa 31.6: snapshot in <=1MiB ou sem magic header SQLite (16 bytes) -> CRIT.
# Limites iguais aos do restic: WARN 28h, CRIT 52h (timer diario ~05:29).
{
  echo; echo "## SNAPSHOT LIGHTNVR (db consistente)"
  echo -n "  ultimo snapshot marcado: "
  if [ -f "$STATE_DIR/state/lightnvr-db-snapshot-last" ]; then
    LN_TS=$(cat "$STATE_DIR/state/lightnvr-db-snapshot-last")
    LN_AGE=$(( $(date +%s) - LN_TS ))
    printf '%s ago (%s)\n' "$(date -u -d "@$LN_TS" '+%Y-%m-%d %H:%M:%SZ' 2>/dev/null || echo "$LN_TS")" \
      "$(printf '%dh%02dm' $((LN_AGE/3600)) $(((LN_AGE%3600)/60)))" >> "$TMP"
  else
    echo "ausente (nenhum snapshot lightnvr registrado)" >> "$TMP"
  fi
  LN_NUM=$(ls -1 /var/backups/lightnvr/lightnvr-*.db 2>/dev/null | wc -l)
  echo "  arquivos em /var/backups/lightnvr: $LN_NUM" >> "$TMP"
  LN_NEW=$(ls -t /var/backups/lightnvr/lightnvr-*.db 2>/dev/null | head -1)
  if [ -n "$LN_NEW" ]; then
    echo "  mais recente: $(basename "$LN_NEW") ($(stat -c %s "$LN_NEW" 2>/dev/null || echo 0) B, perm $(stat -c %a "$LN_NEW" 2>/dev/null || echo '?'))" >> "$TMP"
  fi
} >> "$TMP"
LN_TS=""
if [ -f "$STATE_DIR/state/lightnvr-db-snapshot-last" ]; then
  LN_TS=$(cat "$STATE_DIR/state/lightnvr-db-snapshot-last" 2>/dev/null || echo "")
fi
if [ -z "$LN_TS" ] || ! echo "$LN_TS" | grep -qE '^[0-9]+$'; then
  cond CRIT lightnvr_db_snapshot "Snapshot lightnvr.db: sem registro de ultimo sucesso"
elif [ "$LN_NUM" -eq 0 ]; then
  cond CRIT lightnvr_db_snapshot "Snapshot lightnvr.db: diretorio sem arquivos de snapshot"
else
  LN_NEW=$(ls -t /var/backups/lightnvr/lightnvr-*.db 2>/dev/null | head -1)
  LN_SZ=$([ -f "$LN_NEW" ] && stat -c %s "$LN_NEW" 2>/dev/null || echo 0)
  LN_AGE=$(( $(date +%s) - LN_TS ))
  if [ "$LN_SZ" -lt 1048576 ]; then
    cond CRIT lightnvr_db_snapshot "Snapshot lightnvr.db mais recente invalido (${LN_SZ} B < 1 MiB)"
  elif [ "$(head -c 16 "$LN_NEW" 2>/dev/null | od -An -tx1 2>/dev/null | tr -d ' \n')" != "53514c69746520666f726d6174203300" ]; then
    cond CRIT lightnvr_db_snapshot "Snapshot lightnvr.db mais recente invalido (cabecalho nao e SQLite)"
  elif [ "$LN_AGE" -lt 0 ] || ! python3 /opt/docker/scripts/validar_lightnvr.py "$LN_NEW" >/dev/null 2>&1; then
    cond CRIT lightnvr_db_snapshot "Snapshot LightNVR com data futura ou conteúdo inválido"
  elif [ "$LN_AGE" -gt 187200 ]; then
    cond CRIT lightnvr_db_snapshot "Snapshot lightnvr.db: ultimo ha $((LN_AGE/3600))h (> 52h)"
  elif [ "$LN_AGE" -gt 100800 ]; then
    cond WARN lightnvr_db_snapshot "Snapshot lightnvr.db: ultimo ha $((LN_AGE/3600))h (> 28h)"
  else
    cond OK lightnvr_db_snapshot "Snapshot lightnvr.db: ultimo ha $((LN_AGE/3600))h$(( (LN_AGE%3600)/60 ))m, ${LN_SZ} B"
  fi
fi

# ---------------------------------------------------- SNAPSHOT MIKRODASH ---
# O SQLite ativo do MikroDash nao e copiado em voo. Este bloco valida o
# snapshot consistente gerado por scripts/mikrodash-db-snapshot.sh, que roda
# diariamente as 05:31 (antes do restic das 05:37).
{
  echo; echo "## SNAPSHOT MIKRODASH (db consistente)"
  echo -n "  ultimo snapshot marcado: "
  if [ -f "$STATE_DIR/state/mikrodash-db-snapshot-last" ]; then
    MD_TS_SHOW=$(cat "$STATE_DIR/state/mikrodash-db-snapshot-last")
    MD_AGE_SHOW=$(( $(date +%s) - MD_TS_SHOW ))
    printf '%s ago (%s)\n' "$(date -u -d "@$MD_TS_SHOW" '+%Y-%m-%d %H:%M:%SZ' 2>/dev/null || echo "$MD_TS_SHOW")" \
      "$(printf '%dh%02dm' $((MD_AGE_SHOW/3600)) $(((MD_AGE_SHOW%3600)/60)))" >> "$TMP"
  else
    echo "ausente (nenhum snapshot MikroDash registrado)" >> "$TMP"
  fi
  MD_NUM=$(ls -1 /var/backups/mikrodash/mikrodash-*.db 2>/dev/null | wc -l)
  echo "  arquivos em /var/backups/mikrodash: $MD_NUM" >> "$TMP"
  MD_NEW=$(ls -t /var/backups/mikrodash/mikrodash-*.db 2>/dev/null | head -1)
  if [ -n "$MD_NEW" ]; then
    echo "  mais recente: $(basename "$MD_NEW") ($(stat -c %s "$MD_NEW" 2>/dev/null || echo 0) B, perm $(stat -c %a "$MD_NEW" 2>/dev/null || echo '?'))" >> "$TMP"
  fi
} >> "$TMP"
MD_TS=""
if [ -f "$STATE_DIR/state/mikrodash-db-snapshot-last" ]; then
  MD_TS=$(cat "$STATE_DIR/state/mikrodash-db-snapshot-last" 2>/dev/null || echo "")
fi
if [ -z "$MD_TS" ] || ! echo "$MD_TS" | grep -qE '^[0-9]+$'; then
  cond CRIT mikrodash_db_snapshot "Snapshot mikrodash.db: sem registro de ultimo sucesso"
elif [ "$MD_NUM" -eq 0 ]; then
  cond CRIT mikrodash_db_snapshot "Snapshot mikrodash.db: diretorio sem arquivos de snapshot"
else
  MD_NEW=$(ls -t /var/backups/mikrodash/mikrodash-*.db 2>/dev/null | head -1)
  MD_SZ=$([ -f "$MD_NEW" ] && stat -c %s "$MD_NEW" 2>/dev/null || echo 0)
  MD_AGE=$(( $(date +%s) - MD_TS ))
  if [ "$MD_SZ" -lt 4096 ]; then
    cond CRIT mikrodash_db_snapshot "Snapshot mikrodash.db mais recente invalido (${MD_SZ} B < 4096)"
  elif [ "$(head -c 16 "$MD_NEW" 2>/dev/null | od -An -tx1 2>/dev/null | tr -d ' \n')" != "53514c69746520666f726d6174203300" ]; then
    cond CRIT mikrodash_db_snapshot "Snapshot mikrodash.db mais recente invalido (cabecalho nao e SQLite)"
  elif [ "$MD_AGE" -gt 187200 ]; then
    cond CRIT mikrodash_db_snapshot "Snapshot mikrodash.db: ultimo ha $((MD_AGE/3600))h (> 52h)"
  elif [ "$MD_AGE" -gt 100800 ]; then
    cond WARN mikrodash_db_snapshot "Snapshot mikrodash.db: ultimo ha $((MD_AGE/3600))h (> 28h)"
  else
    cond OK mikrodash_db_snapshot "Snapshot mikrodash.db: ultimo ha $((MD_AGE/3600))h$(( (MD_AGE%3600)/60 ))m, ${MD_SZ} B"
  fi
fi

# ---------------------------------------------------- SNAPSHOT CLOUDREVE ---
# O SQLite ativo do Cloudreve nao e copiado em voo. Este bloco valida o
# snapshot consistente gerado por scripts/cloudreve-db-snapshot.sh, que roda
# diariamente as 05:35 (antes do restic das 05:37).
{
  echo; echo "## SNAPSHOT CLOUDREVE (db consistente)"
  echo -n "  ultimo snapshot marcado: "
  if [ -f "$STATE_DIR/state/cloudreve-db-snapshot-last" ]; then
    CR_TS_SHOW=$(cat "$STATE_DIR/state/cloudreve-db-snapshot-last")
    CR_AGE_SHOW=$(( $(date +%s) - CR_TS_SHOW ))
    printf '%s ago (%s)\n' "$(date -u -d "@$CR_TS_SHOW" '+%Y-%m-%d %H:%M:%SZ' 2>/dev/null || echo "$CR_TS_SHOW")" \
      "$(printf '%dh%02dm' $((CR_AGE_SHOW/3600)) $(((CR_AGE_SHOW%3600)/60)))" >> "$TMP"
  else
    echo "ausente (nenhum snapshot Cloudreve registrado)" >> "$TMP"
  fi
  CR_NUM=$(ls -1 /var/backups/cloudreve/cloudreve-*.db 2>/dev/null | wc -l)
  echo "  arquivos em /var/backups/cloudreve: $CR_NUM" >> "$TMP"
  CR_NEW=$(ls -t /var/backups/cloudreve/cloudreve-*.db 2>/dev/null | head -1)
  if [ -n "$CR_NEW" ]; then
    echo "  mais recente: $(basename "$CR_NEW") ($(stat -c %s "$CR_NEW" 2>/dev/null || echo 0) B, perm $(stat -c %a "$CR_NEW" 2>/dev/null || echo '?'))" >> "$TMP"
  fi
} >> "$TMP"
CR_TS=""
if [ -f "$STATE_DIR/state/cloudreve-db-snapshot-last" ]; then
  CR_TS=$(cat "$STATE_DIR/state/cloudreve-db-snapshot-last" 2>/dev/null || echo "")
fi
if [ -z "$CR_TS" ] || ! echo "$CR_TS" | grep -qE '^[0-9]+$'; then
  cond CRIT cloudreve_db_snapshot "Snapshot cloudreve.db: sem registro de ultimo sucesso"
elif [ "$CR_NUM" -eq 0 ]; then
  cond CRIT cloudreve_db_snapshot "Snapshot cloudreve.db: diretorio sem arquivos de snapshot"
else
  CR_NEW=$(ls -t /var/backups/cloudreve/cloudreve-*.db 2>/dev/null | head -1)
  CR_SZ=$([ -f "$CR_NEW" ] && stat -c %s "$CR_NEW" 2>/dev/null || echo 0)
  CR_AGE=$(( $(date +%s) - CR_TS ))
  if [ "$CR_SZ" -lt 4096 ]; then
    cond CRIT cloudreve_db_snapshot "Snapshot cloudreve.db mais recente invalido (${CR_SZ} B < 4096)"
  elif [ "$(head -c 16 "$CR_NEW" 2>/dev/null | od -An -tx1 2>/dev/null | tr -d ' \n')" != "53514c69746520666f726d6174203300" ]; then
    cond CRIT cloudreve_db_snapshot "Snapshot cloudreve.db mais recente invalido (cabecalho nao e SQLite)"
  elif [ "$CR_AGE" -gt 187200 ]; then
    cond CRIT cloudreve_db_snapshot "Snapshot cloudreve.db: ultimo ha $((CR_AGE/3600))h (> 52h)"
  elif [ "$CR_AGE" -gt 100800 ]; then
    cond WARN cloudreve_db_snapshot "Snapshot cloudreve.db: ultimo ha $((CR_AGE/3600))h (> 28h)"
  else
    cond OK cloudreve_db_snapshot "Snapshot cloudreve.db: ultimo ha $((CR_AGE/3600))h$(( (CR_AGE%3600)/60 ))m, ${CR_SZ} B"
  fi
fi

# --------------------------------------------------------------- RESULTADO -
STATUS="OK"; [ "$WORST" -eq 1 ] && STATUS="WARN"; [ "$WORST" -eq 2 ] && STATUS="CRIT"
{
  echo; echo "======================================================================"
  echo "RESULTADO GERAL: $STATUS  ($(date '+%Y-%m-%d %H:%M:%S'))"
  if [ "${#ALERTS[@]}" -gt 0 ]; then
    echo "Alertas:"; for a in "${ALERTS[@]}"; do echo "  - $a"; done
  else
    echo "Alertas: nenhum"
  fi
} >> "$TMP"

# publica relatorio e condicoes atomicamente
mv "$TMP" "$REPORT.new" && mv "$REPORT.new" "$REPORT"
chmod 644 "$REPORT"
mv "$COND_TMP" "$COND_FILE.new" && mv "$COND_FILE.new" "$COND_FILE"
chmod 644 "$COND_FILE"

echo "health-check: $STATUS — relatorio em $REPORT"
exit 0
