#!/usr/bin/env bash
#
# test-alerts.sh — testes controlados dos alertas (Etapa 20 §24-25).
# Seguro e reexecutavel. NAO para servicos criticos.
#
set -uo pipefail
MON_DIR=/opt/docker/monitoring
STATE=/opt/docker/data/monitoring/state
EVENTS=/opt/docker/data/monitoring/logs/events.jsonl
mkdir -p "$STATE"
PASS=0; FAIL=0; SKIP=0
res() { if [ "$1" = 0 ]; then echo "  [PASS] $2"; PASS=$((PASS+1)); else echo "  [FAIL] $2"; FAIL=$((FAIL+1)); fi; }
skip() { echo "  [SKIP] $1"; SKIP=$((SKIP+1)); }
count() { local n; n=$(grep -c "\"event\":\"$2\".*\"key\":\"$1\"" "$EVENTS" 2>/dev/null); echo "${n:-0}"; }

echo "== Teste 1: alerta artificial =="
rm -f "$STATE/test_alert.state"
before=$(count test_alert ALERT)
"$MON_DIR/alert-engine.sh" --inject test_alert CRIT "alerta artificial de teste" >/dev/null
after=$(count test_alert ALERT)
[ "$after" -gt "$before" ]; res $? "condicao injetada gerou evento ALERT (log+envio)"
grep -q '"key":"test_alert"' "$EVENTS" && res 0 "evento registrado no log local" || res 1 "evento no log local"

echo "== Teste 2: deduplicacao =="
n1=$(count test_alert ALERT)
"$MON_DIR/alert-engine.sh" --inject test_alert CRIT "alerta artificial de teste" >/dev/null
"$MON_DIR/alert-engine.sh" --inject test_alert CRIT "alerta artificial de teste" >/dev/null
n2=$(count test_alert ALERT)
[ "$n2" -eq "$n1" ]; res $? "repeticao da mesma condicao nao gerou novos alertas ($n1 -> $n2)"

echo "== Teste 3: recuperacao =="
before=$(count test_alert RECOVER)
"$MON_DIR/alert-engine.sh" --inject test_alert OK "normalizado" >/dev/null
after=$(count test_alert RECOVER)
[ "$after" -gt "$before" ]; res $? "condicao normalizada gerou evento RECOVER"
rm -f "$STATE/test_alert.state"

echo "== Teste 4: container nao critico (esphome) =="
if docker inspect esphome >/dev/null 2>&1; then
  docker stop esphome >/dev/null 2>&1
  "$MON_DIR/alert-engine.sh" >/dev/null 2>&1
  a=$(count container_esphome ALERT)
  [ "$a" -gt 0 ]; res $? "esphome parado detectado (evento ALERT)"
  docker start esphome >/dev/null 2>&1
  for i in $(seq 1 20); do
    [ "$(docker inspect esphome -f '{{.State.Health.Status}}' 2>/dev/null)" = healthy ] && break; sleep 2
  done
  "$MON_DIR/alert-engine.sh" >/dev/null 2>&1
  r=$(count container_esphome RECOVER)
  [ "$r" -gt 0 ]; res $? "esphome recuperado detectado (evento RECOVER)"
else
  res 1 "container esphome ausente"
fi

echo "== Teste 5: distincao do armazenamento do NVR (§25) =="
# shellcheck source=/dev/null
. "$MON_DIR/lib.sh"
if nvr_mounted; then
  res 0 "HD NVR real reconhecido como MONTADO"
elif ! nvr_by_uuid; then
  skip "HD NVR ausente (modo monitor-only): montagem real nao testavel"
else
  res 1 "HD NVR presente mas NAO montado"
fi
fake=$(mktemp -d /tmp/nvr-desmontado.XXXXXX)
( NVR_PATH="$fake"; . "$MON_DIR/lib.sh"; nvr_mounted ) && r=0 || r=1
[ "$r" -eq 1 ]; res $? "diretorio existente NAO montado reconhecido como DESMONTADO"
rmdir "$fake" 2>/dev/null

echo
echo "== RESULTADO: $PASS PASS / $FAIL FAIL / $SKIP SKIP =="
[ "$FAIL" -eq 0 ]
