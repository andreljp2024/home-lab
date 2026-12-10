#!/usr/bin/env bash
# =========================================================================
# mikrodash-observe-24h.sh — observação de saúde do MikroDash por 24 h.
#
# Somente leitura: consulta /healthz via Traefik, inspeciona o container
# (status/health/restarts), coleta CPU/RAM com `docker stats`, conta rotas em
# routers.json e linhas de erro no log. Não reinicia, não altera nada.
#
# Uso:
#   /opt/docker/scripts/mikrodash-observe-24h.sh
#   OBS_HOURS=24 OBS_INTERVAL=300 /opt/docker/scripts/mikrodash-observe-24h.sh
#
# Saída: /opt/reports/mikrodash-observe-<YYYYmmdd-HHMMSS>/
#          samples.csv   uma linha por amostra
#          summary.txt   veredito final
#          run.log       progresso
# =========================================================================
set -uo pipefail
umask 077
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
# CSV usa ponto decimal (independente do locale do host).
export LC_NUMERIC=C

HOURS=${OBS_HOURS:-24}
INTERVAL=${OBS_INTERVAL:-300}
HOST=${OBS_HOST:-mikrodash.home.arpa}
ROUTERS_JSON=/opt/docker/data/management/mikrodash/routers.json
OUT_DIR=/opt/reports/mikrodash-observe-$(date '+%Y%m%d-%H%M%S')
CSV="$OUT_DIR/samples.csv"
SUMMARY="$OUT_DIR/summary.txt"
RUNLOG="$OUT_DIR/run.log"

mkdir -p "$OUT_DIR" || exit 1
chmod 750 "$OUT_DIR"

LOG() { printf '%s  %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" | tee -a "$RUNLOG"; }

if ! [[ "$HOURS" =~ ^[0-9]+([.][0-9]+)?$ ]] || ! [[ "$INTERVAL" =~ ^[0-9]+$ ]] || [ "$INTERVAL" -lt 1 ]; then
  echo "OBS_HOURS/OBS_INTERVAL invalidos" >&2; exit 2
fi

START=$(date +%s)
END=$(( START + $(awk -v h="$HOURS" 'BEGIN{printf "%d", h*3600}') ))
SAMPLES=0; NON200=0; ERRORS=0; FAIL=0; WARN=0
BASE_RESTARTS=-1; FIRST_MEM=0; MIN_MEM=0; MAX_MEM=0; CPU_SUM=0; LAST_ROUTERS="?"
FINALIZED=0

ROUTERS_COUNT() {
  python3 - "$ROUTERS_JSON" <<'PY' 2>/dev/null || echo '?'
import json,sys
try:
    d=json.load(open(sys.argv[1]))
    print(len(d) if isinstance(d,list) else len(d.get('routers',[])))
except Exception:
    print('?')
PY
}

MEM_MIB() { # "61.33MiB / 7.563GiB" -> MiB
  awk '{v=$1; u=v; gsub(/[0-9.]/,"",u); n=v+0;
        if (u=="GiB") n*=1024; else if (u=="KiB") n/=1024; else if (u=="B") n/=1048576;
        printf "%.1f", n}' <<<"$1"
}

FINALIZE() {
  [ "$FINALIZED" -eq 1 ] && return 0
  FINALIZED=1
  local elapsed=$(( $(date +%s) - START ))
  local avg_cpu=0
  [ "$SAMPLES" -gt 0 ] && avg_cpu=$(awk -v s="$CPU_SUM" -v n="$SAMPLES" 'BEGIN{printf "%.3f", s/n}')
  local verdict="OK"
  [ "$WARN" -eq 1 ] && verdict="WARN"
  [ "$FAIL" -eq 1 ] && verdict="FAIL"
  {
    echo "OBSERVACAO MIKRODASH — $(date '+%Y-%m-%d %H:%M:%S %Z')"
    echo "Alvo: https://$HOST/healthz"
    echo "Duracao solicitada: ${HOURS}h | intervalo: ${INTERVAL}s"
    echo "Duracao efetiva: $(( elapsed/3600 ))h$(( (elapsed%3600)/60 ))m | amostras: $SAMPLES"
    echo "Amostras nao-200: $NON200"
    echo "Restarts: base=$BASE_RESTARTS final=$(RESTARTS_NOW)"
    echo "Memoria MiB: inicial=$FIRST_MEM min=$MIN_MEM max=$MAX_MEM"
    echo "CPU media: ${avg_cpu}% | rotas na ultima amostra: $LAST_ROUTERS"
    echo "Linhas de erro/panic no log (somadas): $ERRORS"
    echo "RESULTADO: $verdict"
    if [ "$verdict" = "OK" ]; then
      echo "Critério: 100% das amostras com /healthz 200, sem restart e sem erro novo."
    else
      echo "Investigar antes de cadastrar o proximo RB (ver ROUTEROS-FIRST-RB.md §7)."
    fi
  } > "$SUMMARY"
  LOG "FIM: $verdict — resumo em $SUMMARY"
}

RESTARTS_NOW() { docker inspect -f '{{.RestartCount}}' mikrodash 2>/dev/null || echo missing; }

trap 'LOG "interrompido; gerando resumo parcial"; FINALIZE; exit 130' INT TERM

LOG "inicio: ${HOURS}h, intervalo ${INTERVAL}s, saida $OUT_DIR"
printf 'timestamp,http,healthz_ok,container,health,restarts,cpu_pct,mem_mib,routers,log_errors\n' > "$CSV"

while :; do
  TS=$(date '+%Y-%m-%d %H:%M:%S')
  BODY=$(mktemp)
  CODE=$(curl -sk --max-time 15 --resolve "$HOST:443:127.0.0.1" \
           -o "$BODY" -w '%{http_code}' "https://$HOST/healthz" 2>/dev/null || echo 000)
  OK=$(python3 - "$BODY" <<'PY' 2>/dev/null || echo '?'
import json,sys
try:
    d=json.load(open(sys.argv[1]))
    print("yes" if d.get("ok") is True else "no")
except Exception:
    print("?")
PY
)
  rm -f "$BODY"
  CONTAINER=$(docker inspect -f '{{.State.Status}}' mikrodash 2>/dev/null || echo missing)
  HEALTH=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}-{{end}}' mikrodash 2>/dev/null || echo missing)
  RESTARTS=$(RESTARTS_NOW)
  STATS=$(docker stats --no-stream --format '{{.CPUPerc}} {{.MemUsage}}' mikrodash 2>/dev/null | head -1)
  CPU=$(awk '{gsub(/%/,"",$1); printf "%.2f", $1+0}' <<<"${STATS:-0 0MiB}")
  MEM=$(MEM_MIB "$(cut -d' ' -f2- <<<"${STATS:-0 0MiB}")")
  ROUTERS=$(ROUTERS_COUNT)
  ERRS=$(docker logs --since "${INTERVAL}s" mikrodash 2>&1 | grep -ciE 'error|panic|fatal' || true)
  ERRS=${ERRS:-0}

  [ "$BASE_RESTARTS" -lt 0 ] 2>/dev/null && BASE_RESTARTS="$RESTARTS"
  [ "$FIRST_MEM" = "0" ] && FIRST_MEM="$MEM"
  [ "$MIN_MEM" = "0" ] && MIN_MEM="$MEM"
  awk -v a="$MEM" -v b="$MIN_MEM" 'BEGIN{exit !(a<b)}' && MIN_MEM="$MEM"
  awk -v a="$MEM" -v b="$MAX_MEM" 'BEGIN{exit !(a>b)}' && MAX_MEM="$MEM"
  CPU_SUM=$(awk -v s="$CPU_SUM" -v c="$CPU" 'BEGIN{printf "%.3f", s+c}')
  SAMPLES=$((SAMPLES+1)); ERRORS=$((ERRORS+ERRS)); LAST_ROUTERS="$ROUTERS"
  printf '%s,%s,%s,%s,%s,%s,%s,%s,%s,%s\n' \
    "$TS" "$CODE" "$OK" "$CONTAINER" "$HEALTH" "$RESTARTS" "$CPU" "$MEM" "$ROUTERS" "$ERRS" >> "$CSV"
  LOG "amostra $SAMPLES: http=$CODE ok=$OK status=$CONTAINER/$HEALTH restarts=$RESTARTS cpu=${CPU}% mem=${MEM}MiB rotas=$ROUTERS erros=$ERRS"

  if [ "$CODE" != "200" ] || [ "$OK" != "yes" ]; then
    NON200=$((NON200+1)); FAIL=1
    LOG "ATENCAO: /healthz != 200 (http=$CODE ok=$OK)"
  fi
  [ "$CONTAINER" != "running" ] && { FAIL=1; LOG "ATENCAO: container $CONTAINER"; }
  if [ "$BASE_RESTARTS" -ge 0 ] 2>/dev/null && [ "$RESTARTS" -gt "$BASE_RESTARTS" ] 2>/dev/null; then
    WARN=1; LOG "ATENCAO: restarts $BASE_RESTARTS -> $RESTARTS"
  fi
  [ "$ERRS" -gt 0 ] && { WARN=1; LOG "ATENCAO: $ERRS linha(s) de erro no log"; }
  if [ "$FIRST_MEM" != "0" ] && awk -v m="$MEM" -v f="$FIRST_MEM" 'BEGIN{exit !(m>f*1.5 && m>f+64)}'; then
    WARN=1; LOG "ATENCAO: memoria ${MEM}MiB > 1.5x inicial (${FIRST_MEM}MiB)"
  fi

  NOW=$(date +%s)
  [ "$NOW" -ge "$END" ] && break
  REMAIN=$(( END - NOW ))
  [ "$REMAIN" -lt "$INTERVAL" ] && SLEEP_FOR="$REMAIN" || SLEEP_FOR="$INTERVAL"
  sleep "$SLEEP_FOR"
done

FINALIZE
exit 0
