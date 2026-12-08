#!/usr/bin/env bash
# ==============================================================================
# preflight.sh - checagens de prontidao do stack DoorIA (nao destrutivo).
#
# Cobre: segredos, containers, DNS, rota Traefik, saude, Asterisk, portas e o
# validador de producao do proprio DoorIA (dry-run, sem subir o servico).
# NUNCA imprime segredos. Nao aciona hardware.
#
# Uso: stacks/dooria/scripts/preflight.sh
# Saida: lista de OK/WARN/FAIL e codigo de saida != 0 se houver FAIL.
# ==============================================================================
set -u
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

ENVF="${DOORIA_ENV_FILE:-/opt/docker/secrets/dooria/app.env}"
IMAGE="${DOORIA_IMAGE:-dooria-app:homolog}"
XPE_IP=$(awk -F= '/^XPE_IP=/{print $2}' "$ENVF" 2>/dev/null)

ok=0; warn=0; fail=0
_pass(){ printf '  OK   %s\n' "$1"; ok=$((ok+1)); }
_warn(){ printf '  WARN %s\n' "$1"; warn=$((warn+1)); }
_fail(){ printf '  FAIL %s\n' "$1"; fail=$((fail+1)); }

echo "== 1. Segredos =="
if [ -r "$ENVF" ]; then
  mode=$(stat -c '%a' "$ENVF")
  [ "$mode" = "600" ] && _pass "app.env existe e modo 600" || _warn "app.env modo $mode (esperado 600)"
else
  _fail "app.env ausente/ilegivel: $ENVF"
fi

echo "== 2. Containers (esperado 4 healthy) =="
for c in dooria-postgres dooria-app dooria-asterisk dooria-go2rtc; do
  st=$(docker inspect -f '{{.State.Health.Status}}' "$c" 2>/dev/null || echo "ausente")
  [ "$st" = "healthy" ] && _pass "$c: healthy" || _fail "$c: $st"
done

echo "== 3. DNS e rota Traefik =="
if command -v dig >/dev/null 2>&1; then
  dnsip=$(dig +short @192.168.18.254 portaria.home.arpa 2>/dev/null | head -1)
  [ "$dnsip" = "192.168.18.254" ] && _pass "portaria.home.arpa -> $dnsip" \
    || _fail "portaria.home.arpa -> '${dnsip:-vazio}' (esperado 192.168.18.254)"
else
  _warn "dig ausente - pulei a checagem de DNS"
fi
r=$(curl -sk --resolve portaria.home.arpa:443:127.0.0.1 -o /dev/null -w '%{http_code}' \
  https://portaria.home.arpa/api/v1/health/live 2>/dev/null)
[ "$r" = "200" ] && _pass "Traefik -> health/live (200)" || _fail "Traefik health/live retornou $r"

echo "== 4. Saude da aplicacao =="
live=$(docker exec dooria-app wget -qO- http://127.0.0.1:3000/api/v1/health/live 2>/dev/null || echo "")
echo "$live" | grep -q '"status":"alive"' && _pass "health/live alive" || _fail "health/live indisponivel"
ready=$(docker exec dooria-app wget -qO- http://127.0.0.1:3000/api/v1/health/ready 2>/dev/null || echo "")
if echo "$ready" | grep -q '"ready":true'; then
  _pass "health/ready ready=true"
  for dep in postgresql asterisk ami configuration; do
    echo "$ready" | grep -q "\"$dep\":\"ok\"" && _pass "dependencia $dep: ok" || _fail "dependencia $dep != ok"
  done
else
  _fail "health/ready indisponivel"
fi

echo "== 5. Asterisk (PJSIP) =="
if docker exec dooria-asterisk asterisk -rx 'pjsip show transports' 2>/dev/null | grep -q 'transport-udp'; then
  _pass "transport-udp presente"
else
  _fail "transport-udp ausente"
fi
if docker exec dooria-asterisk asterisk -rx 'pjsip show endpoints' 2>/dev/null | grep -qE 'InAuth:  auth-totem-xpe'; then
  _pass "endpoint totem (ramal ${XPE_SIP_USERNAME:-100}) definido"
else
  _fail "endpoint totem (ramal) ausente"
fi

echo "== 5b. Portas em escuta (host) =="
for p in 5060 8089 8555; do
  if ss -lun 2>/dev/null | grep -q ":$p " || ss -ltn 2>/dev/null | grep -q ":$p "; then
    _pass "porta $p em escuta"
  else
    _warn "porta $p nao detectada via ss"
  fi
done

echo "== 6. Validador de producao (dry-run) =="
if docker image inspect "$IMAGE" >/dev/null 2>&1; then
  vname="dooria-preflight-$$"
  # --network none + entrypoint sobrescrito: roda SO o validador (que dispara na
  # avaliacao do modulo, antes de tocar o banco). Nunca altera dados nem sobe servico.
  vlog=$(timeout 25 docker run --rm --name "$vname" --network none --env-file "$ENVF" \
      -e NODE_ENV=production -e DEPLOY_TARGET=guarita \
      --entrypoint node "$IMAGE" dist/server.cjs 2>&1 || true)
  docker rm -f "$vname" >/dev/null 2>&1 || true
  if printf '%s\n' "$vlog" | grep -q 'FATAL STARTUP ERROR'; then
    _fail "config de producao invalida - pendencias:"
    printf '%s\n' "$vlog" | grep -E '^\s*->' | sed 's/^/        /'
  else
    _pass "validador de producao aprovado"
  fi
else
  _warn "imagem $IMAGE ausente - pulei o validador"
fi

echo "== 7. Interfone XPE (${XPE_IP:-nao definido}) =="
if [ -n "$XPE_IP" ]; then
  ping -c1 -W2 "$XPE_IP" >/dev/null 2>&1 && _pass "XPE responde a ping" || _fail "XPE nao responde a ping"
  timeout 3 bash -c "echo > /dev/tcp/$XPE_IP/554" >/dev/null 2>&1 \
    && _pass "XPE RTSP (554/tcp) acessivel" || _warn "XPE RTSP (554/tcp) inacessivel"
  # SIP e UDP: /dev/tcp nao serve. O OPTIONS prova apenas que o stack SIP do
  # device esta vivo; o registro real e confirmado pelo contact no Asterisk
  # (fonte da verdade - ver check-totem-sip.sh).
  xpe_sip="$(XPE_IP="$XPE_IP" python3 - <<'PY' 2>/dev/null
import os, socket
ip = os.environ["XPE_IP"]
msg = ("OPTIONS sip:100@%s SIP/2.0\r\n"
       "Via: SIP/2.0/UDP 0.0.0.0:0;branch=z9hG4bKpf;rport\r\n"
       "From: <sip:preflight@%s>;tag=pf\r\n"
       "To: <sip:100@%s>\r\n"
       "Call-ID: pf@dooria\r\nCSeq: 1 OPTIONS\r\n"
       "Max-Forwards: 70\r\nContent-Length: 0\r\n\r\n") % (ip, ip, ip)
s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.settimeout(3)
try:
    s.sendto(msg.encode(), (ip, 5060)); d, _ = s.recvfrom(4096)
    print(d.decode(errors="replace").split("\r\n")[0])
except Exception:
    print("")
PY
)"
  contact="$(docker exec dooria-asterisk asterisk -rx 'pjsip show contacts' 2>/dev/null \
    | grep -E 'Contact:[[:space:]]+100/' || true)"
  if printf '%s\n' "$contact" | grep -q 'Avail'; then
    _pass "conta SIP 100 registrada no Asterisk (Avail)"
  else
    case "$xpe_sip" in
      *200*) _warn "XPE SIP stack OK (5060/udp); conta 100 nao registrada no Asterisk - ver check-totem-sip.sh" ;;
      "")    _warn "XPE nao responde em 5060/udp (SIP desabilitado?)" ;;
      *)     _warn "XPE SIP (5060/udp): ${xpe_sip}" ;;
    esac
  fi
fi

echo "== 7b. Cameras do DoorIA (deteccao RTSP/ONVIF, sem credenciais) =="
DET="$(dirname "$0")/.detect-cameras.py"
if [ -r "$DET" ] && command -v python3 >/dev/null 2>&1; then
  detout=$(python3 "$DET" "$ENVF" --fast 2>&1); drc=$?
  printf '%s\n' "$detout" | sed -n '/-- Status das cameras do DoorIA/,$p' \
    | sed '1d;/^(Nada abaixo/d;s/^/  /'
  if [ "$drc" -eq 0 ]; then
    _pass "cameras habilitadas alcancaveis (ver tabela acima)"
  else
    _fail "camera HABILITADA inalcancavel (URL/RTSP) - ver tabela acima"
  fi
else
  _warn "detector ausente (scripts/.detect-cameras.py) - pulado"
fi

echo "== 8. Firewall (LAN alcança as portas publicadas) =="
if iptables -S DOCKER-USER 2>/dev/null | grep -q -- '-s 192.168.18.0/24 .* -j RETURN'; then
  _pass "DOCKER-USER permite a LAN (SIP/RTP/WebRTC)"
else
  _warn "nao confirmei regra de LAN no DOCKER-USER"
fi

echo
echo "RESULTADO: $ok OK, $warn WARN, $fail FAIL"
[ "$fail" -eq 0 ]
