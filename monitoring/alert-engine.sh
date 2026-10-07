#!/usr/bin/env bash
#
# alert-engine.sh — motor de alertas do Home Server (Etapa 20).
#
# Fluxo: deteccao (health-check) -> decisao -> controle de repeticao ->
#        registro local -> notificacao (notifier.sh).
#
# Reutiliza a Etapa 18: executa health-check.sh, que grava as condicoes em
# /opt/docker/data/monitoring/active-conditions.tsv, e aplica uma maquina de
# estados por condicao (OK/WARN/CRIT) com deduplicacao, cooldown e recuperacao.
#
# Estados de alerta: NORMAL -> WARNING -> CRITICAL -> RECOVERED.
#
# Uso:
#   alert-engine.sh                                   execucao normal (timer)
#   alert-engine.sh --inject KEY SEV MSG              injeta 1 condicao (testes)
#       SEV em {OK,WARN,CRIT}; nao executa o health-check.
#
set -uo pipefail
MON_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STATE_ROOT=/opt/docker/data/monitoring
LOGS="$STATE_ROOT/logs"
STATE="$STATE_ROOT/state"
COND="$STATE_ROOT/active-conditions.tsv"
EVENTS="$LOGS/events.jsonl"
HUMAN="$LOGS/alerts.log"
BOOT_FILE="$STATE_ROOT/boot-id"
NOTIFIER="$MON_DIR/notifier.sh"
COND_STALE_SEC=900                     # condicoes mais velhas que isso = monitoramento parado
COOLDOWN="${ALERT_COOLDOWN:-900}"      # 15 min: nao repetir a mesma/similar condicao
REMIND="${ALERT_REMIND:-21600}"        # 6 h: lembrete periodico para condicao persistente
mkdir -p "$LOGS" "$STATE"
chmod 750 "$LOGS" "$STATE"

RUN_TS=$(date +%s)
ISO=$(date '+%Y-%m-%d %H:%M:%S%z')

sev_num() { case "$1" in OK) echo 0;; WARN) echo 1;; CRIT) echo 2;; *) echo 0;; esac; }
sev_name() { case "$1" in 0) echo RECOVERED;; 1) echo WARNING;; 2) echo CRITICAL;; *) echo INFO;; esac; }
evt_name() { case "$1" in 0) echo RECOVER;; 1|2) echo ALERT;; *) echo INFO;; esac; }
json_esc() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'; }

log_event() { # level key message prev send event
  local level="$1" key="$2" msg="$3" prev="$4" send="$5" event="$6"
  printf '{"ts":"%s","epoch":%s,"event":"%s","level":"%s","key":"%s","prev":"%s","message":"%s","send":"%s"}\n' \
    "$ISO" "$RUN_TS" "$event" "$level" "$key" "$prev" "$(json_esc "$msg")" "$send" >> "$EVENTS"
  if [ -f "$HUMAN" ] && [ "$(stat -c%s "$HUMAN" 2>/dev/null || echo 0)" -gt 262144 ]; then
    mv -f "$HUMAN" "$HUMAN.1"
  fi
  printf '%s  [%-9s] %-28s %s  (envio: %s)\n' "$ISO" "$level" "$key" "$msg" "$send" >> "$HUMAN"
}

notify() { # level key msg prev event
  local level="$1" key="$2" msg="$3" prev="$4" event="$5"
  local res
  res=$("$NOTIFIER" "$level" "$key" "$msg" 2>/dev/null); [ -n "$res" ] || res="unknown"
  log_event "$level" "$key" "$msg" "$prev" "$res" "$event"
  printf '  %-9s %-28s %s -> %s\n' "$level" "$key" "$msg" "$res"
}

ALERTS=0; RECOVERS=0

# --------------------------------------------------- deteccao / condicoes ---
declare -A CUR CURMSG
if [ "${1:-}" = "--inject" ]; then
  IKEY="${2:-test_key}"; ISEV="${3:-WARN}"; IMSG="${4:-alerta artificial de teste}"
  CUR["$IKEY"]=$(sev_num "$ISEV"); CURMSG["$IKEY"]="$IMSG"
  printf 'alert-engine: modo injecao (%s=%s) — %s\n' "$IKEY" "$ISEV" "$IMSG"
else
  "$MON_DIR/health-check.sh" >/dev/null 2>&1 || true
  if [ -s "$COND" ]; then
    while IFS=$'\t' read -r code key msg; do
      [ -n "${key:-}" ] || continue
      CUR["$key"]=$(sev_num "$code"); CURMSG["$key"]="$msg"
    done < "$COND"
  fi
  # Guarda: monitoramento estagnado/falho
  if [ ! -s "$COND" ]; then
    CUR[engine_health]=2; CURMSG[engine_health]="health-check nao gerou condicoes"
  else
    now=$(date +%s); mt=$(stat -c %Y "$COND" 2>/dev/null || echo 0)
    if [ $(( now - mt )) -gt "$COND_STALE_SEC" ]; then
      CUR[engine_health]=2; CURMSG[engine_health]="condicoes de monitoramento estagnadas (>${COND_STALE_SEC}s)"
    fi
  fi
fi

# ----------------------------------------------------- reboot inesperado ---
if [ "${1:-}" != "--inject" ]; then
  boot_id=$(cat /proc/sys/kernel/random/boot_id 2>/dev/null || echo unknown)
  prev_boot=""
  [ -f "$BOOT_FILE" ] && prev_boot=$(cat "$BOOT_FILE" 2>/dev/null)
  printf '%s\n' "$boot_id" > "$BOOT_FILE"
  if [ -n "$prev_boot" ] && [ "$boot_id" != "$prev_boot" ]; then
    notify WARNING system_reboot "sistema reiniciou (novo boot_id); uptime $(uptime -p 2>/dev/null)" "" REBOOT
    ALERTS=$((ALERTS+1))
  fi
fi

# ----------------------------------------------------------- processamento --
process_key() { # key
  local key="$1"
  local cur="${CUR[$key]}" msg="${CURMSG[$key]}"
  local statefile="$STATE/$key.state"
  local prev=0 ln=0 lc=0
  if [ -f "$statefile" ]; then IFS=$'\t' read -r prev ln lc < "$statefile" || true; fi
  [ -n "${prev:-}" ] || prev=0; [ -n "${ln:-}" ] || ln=0; [ -n "${lc:-}" ] || lc=0
  local did_notify=0 event="" level=""
  if [ "$cur" -gt "$prev" ]; then
    level=$(sev_name "$cur"); event=ALERT
    notify "$level" "$key" "$msg" "$(sev_name "$prev")" "$event"; did_notify=1
    ALERTS=$((ALERTS+1))
  elif [ "$cur" -lt "$prev" ]; then
    level=$(sev_name "$cur"); event=$(evt_name "$cur")
    local note="$msg"; [ "$cur" -eq 0 ] && note="normalizado"
    notify "$level" "$key" "$note" "$(sev_name "$prev")" "$event"; did_notify=1
    [ "$cur" -eq 0 ] && RECOVERS=$((RECOVERS+1)) || ALERTS=$((ALERTS+1))
  else
    if [ "$cur" -gt 0 ]; then
      if [ "$REMIND" -gt 0 ] && [ $(( RUN_TS - ln )) -ge "$REMIND" ]; then
        notify "$(sev_name "$cur")" "$key" "lembrete: $msg" "$(sev_name "$prev")" REMIND; did_notify=1
      fi
    fi
  fi
  local newln="$ln" newlc="$lc"
  if [ "$did_notify" -eq 1 ]; then newln="$RUN_TS"; fi
  [ "$cur" -ne "$prev" ] && newlc="$RUN_TS"
  printf '%s\t%s\t%s\t%s\n' "$cur" "$newln" "$newlc" "$msg" > "$statefile"
}

for key in "${!CUR[@]}"; do
  process_key "$key"
done

# ----------------------------------------- recuperacao de condicoes sumidas --
if [ "${1:-}" != "--inject" ]; then
  shopt -s nullglob
  for f in "$STATE"/*.state; do
    key=$(basename "$f" .state)
    [ -n "${CUR[$key]+x}" ] && continue
    IFS=$'\t' read -r prev ln lc < "$f" || continue
    [ -n "${prev:-}" ] || prev=0
    if [ "$prev" -ne 0 ]; then
      notify RECOVERED "$key" "condicao ausente/normalizada" "$(sev_name "$prev")" RECOVER
      RECOVERS=$((RECOVERS+1))
    fi
    printf '0\t%s\t%s\tcondicao normalizada\n' "$RUN_TS" "$RUN_TS" > "$f"
  done
  shopt -u nullglob
fi

echo "alert-engine: $ALERTS alerta(s)/escalonamento(s), $RECOVERS recuperacao(oes) — $ISO"
exit 0
