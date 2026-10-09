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

if [ ! -r "$ENVF" ]; then
  echo "ERRO: segredo nao encontrado/legivel: $ENVF" >&2
  exit 2
fi

U=$(awk -F= '/^INITIAL_ADMIN_USER=/{print $2}' "$ENVF")
P=$(awk -F= '/^INITIAL_ADMIN_PASSWORD=/{print $2}' "$ENVF")
[ -n "$U" ] && [ -n "$P" ] || { echo "ERRO: credenciais do admin ausentes em $ENVF" >&2; exit 2; }

pass=0; fail=0
chk() { # nome esperado obtido
  if [ "$2" = "$3" ]; then echo "  OK   $1 ($3)"; pass=$((pass+1));
  else echo "  FAIL $1 (esperado $2, obtido $3)"; fail=$((fail+1)); fi
}

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT

code=$(curl "${RESOLVE[@]}" -o "$TMP/login.json" -w '%{http_code}' -X POST \
  "$BASE/api/v1/auth/login" -H 'Content-Type: application/json' \
  -d "{\"username\":\"$U\",\"password\":\"$P\"}")
chk "login super_admin" 200 "$code"

TOKEN=$(sed -n 's/.*"token":"\([^"]*\)".*/\1/p' "$TMP/login.json")
if [ -z "$TOKEN" ]; then echo "  sem token - abortando"; echo "RESULTADO: $pass OK, $fail FAIL"; exit 1; fi
AUTH="Authorization: Bearer $TOKEN"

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

echo
echo "RESULTADO: $pass OK, $fail FAIL"
[ "$fail" -eq 0 ]
