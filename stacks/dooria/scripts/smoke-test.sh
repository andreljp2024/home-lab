#!/usr/bin/env bash
# ==============================================================================
# smoke-test.sh - teste funcional do DoorIA (nao destrutivo, modo simulado).
#
# Exercita a API atraves do Traefik (TLS interno) com o super admin inicial.
# NUNCA imprime a senha nem o token. Nao aciona hardware real:
#   - HARDWARE_MODE=simulated => acionamentos sao apenas logados/auditados.
#
# Uso: stacks/dooria/scripts/smoke-test.sh
# Saida: lista de OK/FAIL e codigo de saida != 0 se houver qualquer FAIL.
# ==============================================================================
set -u

ENVF="${DOORIA_ENV_FILE:-/opt/docker/secrets/dooria/app.env}"
BASE="${DOORIA_BASE_URL:-https://portaria.home.arpa}"
HOSTHDR="portaria.home.arpa"
RESOLVE=(-sk --http1.1 -H 'Connection: close' --resolve "${HOSTHDR}:443:127.0.0.1")
PUB="https://sevilla.ai.slz.br"
PUBRES=(-sk --http1.1 -H 'Connection: close' --resolve "sevilla.ai.slz.br:443:127.0.0.1")

if [ ! -r "$ENVF" ]; then
  echo "ERRO: segredo nao encontrado/legivel: $ENVF" >&2
  exit 2
fi

pass=0; fail=0
chk() { # nome esperado obtido
  if [ "$2" = "$3" ]; then echo "  OK   $1 ($3)"; pass=$((pass+1));
  else echo "  FAIL $1 (esperado $2, obtido $3)"; fail=$((fail+1)); fi
}

TMP=$(mktemp -d); chmod 700 "$TMP"; trap 'rm -rf "$TMP"' EXIT

# Le e desquote o .env em Python e grava o corpo JSON com modo 600, sem
# interpolar a senha na linha de comando/JSON (suporta aspas, $ e espacos).
if ! python3 - "$ENVF" "$TMP/login-body.json" <<'PY'
import json
import os
import pathlib
import sys

env_path, out_path = sys.argv[1], sys.argv[2]
wanted = ('INITIAL_ADMIN_USER', 'INITIAL_ADMIN_PASSWORD')
values = {}
for raw in pathlib.Path(env_path).read_text(encoding='utf-8').splitlines():
    line = raw.strip()
    if not line or line.startswith('#') or '=' not in line:
        continue
    key, val = line.split('=', 1)
    key = key.strip()
    if key not in wanted:
        continue
    val = val.strip()
    if len(val) >= 2 and val[0] == val[-1] and val[0] in ("'", '"'):
        quote = val[0]
        val = val[1:-1]
        if quote == '"':
            val = val.replace('\\\\', '\\').replace('\\"', '"')
    values[key] = val

if not values.get('INITIAL_ADMIN_USER') or not values.get('INITIAL_ADMIN_PASSWORD'):
    raise SystemExit(1)

fd = os.open(out_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, 'w', encoding='utf-8') as fh:
    json.dump({
        'username': values['INITIAL_ADMIN_USER'],
        'password': values['INITIAL_ADMIN_PASSWORD'],
    }, fh)
PY
then
  echo "ERRO: credenciais do admin ausentes em $ENVF" >&2
  exit 2
fi

code=$(curl "${RESOLVE[@]}" -o "$TMP/login.json" -w '%{http_code}' -X POST \
  "$BASE/api/v1/auth/login" -H 'Content-Type: application/json' \
  --data-binary "@$TMP/login-body.json")
chk "login super_admin" 200 "$code"

TOKEN=$(sed -n 's/.*"token":"\([^"]*\)".*/\1/p' "$TMP/login.json")
if [ -z "$TOKEN" ]; then echo "  sem token - abortando"; echo "RESULTADO: $pass OK, $fail FAIL"; exit 1; fi
AUTH="Authorization: Bearer $TOKEN"

for blocked in server.cjs server.cjs.map; do
  c=$(curl "${RESOLVE[@]}" -o "$TMP/r.json" -w '%{http_code}' "$BASE/$blocked")
  chk "GET /$blocked bloqueado" 404 "$c"
done

# Guarda de spoof de IP: pela rota publica, X-Forwarded-For forjado pelo
# cliente nao pode fazer o app acreditar que a origem e 127.0.0.1/XPE.
c=$(curl "${PUBRES[@]}" -o "$TMP/r.json" -w '%{http_code}' -X POST \
  -H 'Content-Type: application/json' -H 'X-Forwarded-For: 127.0.0.1' \
  -H 'X-Real-IP: 127.0.0.1' -d '{"unitNumber":"101"}' \
  "$PUB/api/v1/calls/xpe/start")
chk "POST /calls/xpe/start XFF forjado na rota publica -> 403" 403 "$c"

for ep in condominium units gates cameras finance/bills iot/devices \
          devices/cameras audit events xpe/config system/status; do
  c=$(curl "${RESOLVE[@]}" -o "$TMP/r.json" -w '%{http_code}' -H "$AUTH" "$BASE/api/v1/$ep")
  chk "GET /api/v1/$ep" 200 "$c"
done

c=$(curl "${RESOLVE[@]}" -o "$TMP/r.json" -w '%{http_code}' -X POST -H "$AUTH" \
  -H 'Content-Type: application/json' -d '{"dtmf":"*07"}' "$BASE/api/v1/calls/dtmf")
chk "POST /calls/dtmf *07 (pedestre)" 202 "$c"

c=$(curl "${RESOLVE[@]}" -o "$TMP/r.json" -w '%{http_code}' -X POST -H "$AUTH" \
  -H 'Content-Type: application/json' -d '{"dtmf":"999"}' "$BASE/api/v1/calls/dtmf")
chk "POST /calls/dtmf invalido -> 400" 400 "$c"

GID=$(curl "${RESOLVE[@]}" -H "$AUTH" "$BASE/api/v1/gates" \
  | sed -n 's/.*"id":"\([^"]*\)".*/\1/p' | head -1)
if [ -n "$GID" ]; then
  c=$(curl "${RESOLVE[@]}" -o "$TMP/r.json" -w '%{http_code}' -X POST -H "$AUTH" "$BASE/api/v1/gates/$GID/trigger")
  chk "POST /gates/$GID/trigger" 202 "$c"
fi

c=$(curl "${RESOLVE[@]}" -o "$TMP/r.json" -w '%{http_code}' -X POST -H "$AUTH" \
  -H 'Content-Type: application/json' -d '{"relayNumber":1,"durationSeconds":2}' \
  "$BASE/api/v1/xpe/trigger-relay")
chk "POST /xpe/trigger-relay" 202 "$c"

c=$(curl "${RESOLVE[@]}" -o /dev/null -w '%{http_code}' "$BASE/api/v1/units")
chk "GET /units sem auth -> 401" 401 "$c"

# --- Asterisk: endurecimento de rede por ACL (ADR-028, defense-in-depth) ---
# A ACL so aceita registro/INVITE da LAN e da rede interna da stack; fontes
# externas sao descartadas antes da autenticacao.
if docker inspect dooria-asterisk >/dev/null 2>&1; then
  for e in 100 101 102 201; do
    acl=$(docker exec dooria-asterisk asterisk -rx "pjsip show endpoint $e" 2>/dev/null \
          | awk -F: '/^ acl /{gsub(/ /,"",$2);print $2}')
    chk "Asterisk ACL no endpoint $e" "acl-dooria-lan" "$acl"
  done

  # --- Asterisk: wiring do DTMF de abertura *07/*08 (guarda de regressao) ---
  # O contexto dooria-features precisa estar ALCANCAVEL: (1) registrado como
  # feature dinamica em features.conf [applicationmap] e (2) incluido em
  # dooria-totem com DYNAMIC_FEATURES setado. Sem isso o DTMF nunca chega ao
  # dialplan (defeito corrigido em 2026-10-14).
  fshow=$(docker exec dooria-asterisk asterisk -rx 'features show' 2>/dev/null)
  dshow=$(docker exec dooria-asterisk asterisk -rx 'dialplan show dooria-totem' 2>/dev/null)
  chk "DTMF feature door_pedestre (*07) registrada" yes \
      "$(printf '%s' "$fshow" | grep -q door_pedestre && echo yes || echo no)"
  chk "DTMF feature door_garagem (*08) registrada" yes \
      "$(printf '%s' "$fshow" | grep -q door_garagem && echo yes || echo no)"
  chk "dooria-totem inclui dooria-features" yes \
      "$(printf '%s' "$dshow" | grep -q 'Include =>.*dooria-features' && echo yes || echo no)"
  chk "dooria-totem define DYNAMIC_FEATURES" yes \
      "$(printf '%s' "$dshow" | grep -q 'DYNAMIC_FEATURES=door_pedestre#door_garagem' && echo yes || echo no)"

  # Teste funcional (precisa de python3): OPTIONS de origem permitida
  # (rede da stack -> gateway 172.28.0.1) deve ser atendido (401 = auth).
  if command -v python3 >/dev/null 2>&1; then
    aip=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' dooria-asterisk)
    sip_opt() { python3 - "$1" "$2" <<'PY'
import socket, sys
ip, tag = sys.argv[1], sys.argv[2]
msg=("OPTIONS sip:192.168.18.254 SIP/2.0\r\n"
 f"Via: SIP/2.0/UDP 0.0.0.0:5099;branch=z9hG4bK-{tag};rport\r\nMax-Forwards: 70\r\n"
 f"From: <sip:t@localhost>;tag={tag}\r\nTo: <sip:192.168.18.254>\r\n"
 f"Call-ID: {tag}@local\r\nCSeq: 1 OPTIONS\r\nContact: <sip:t@0.0.0.0:5099>\r\n"
 "Content-Length: 0\r\n\r\n")
s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM); s.settimeout(4)
s.sendto(msg.encode(),(ip,5060))
try: print(s.recvfrom(4096)[0].decode(errors="replace").split("\r\n")[0])
except Exception: print("")
PY
    }
    perm=$(sip_opt "$aip" smokeok)
    case "$perm" in SIP/2.0*) chk "SIP OPTIONS de origem permitida responde" ok ok ;;
      *) chk "SIP OPTIONS de origem permitida responde" ok "(sem resposta)" ;; esac

    # Origem NAO permitida (rede proxy 172.18.x): deve ser descartada. Só roda
    # se houver uma imagem local para o container efêmero; caso contrário, pula.
    if docker image inspect alpine:3.20 >/dev/null 2>&1; then
      denied=$(docker run --rm --network proxy alpine:3.20 sh -c "
printf 'OPTIONS sip:192.168.18.254 SIP/2.0\r\nVia: SIP/2.0/UDP 172.18.0.99:5099;branch=z9hG4bK-d;rport\r\nMax-Forwards: 70\r\nFrom: <sip:x@proxy>;tag=d\r\nTo: <sip:192.168.18.254>\r\nCall-ID: d@local\r\nCSeq: 1 OPTIONS\r\nContact: <sip:x@172.18.0.99:5099>\r\nContent-Length: 0\r\n\r\n' | nc -u -w3 $aip 5060 | head -1" 2>/dev/null)
      if [ -z "$denied" ]; then chk "SIP de origem nao permitida e descartado" silencio silencio
      else chk "SIP de origem nao permitida e descartado" silencio "(respondeu)"; fi
    else
      echo "  SKIP SIP origem nao permitida (imagem alpine:3.20 ausente)"
    fi
  fi
else
  echo "  SKIP checks do Asterisk (container ausente)"
fi

echo
echo "RESULTADO: $pass OK, $fail FAIL"
[ "$fail" -eq 0 ]
