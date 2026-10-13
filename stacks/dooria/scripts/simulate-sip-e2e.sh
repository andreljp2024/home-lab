#!/usr/bin/env bash
# ==============================================================================
# DoorIA - Validacao E2E SINTETICA do SIP (server-side), SEM o device fisico.
# Prova que o Asterisk esta pronto para receber o ramal do totem:
#   [1] REGISTER digest do ramal (401 Unauthorized -> 200 OK)
#   [2] Contact do ramal visivel no PJSIP e qualificado como "Avail"
#       (o client sintetico responde OPTIONS, como um device real faria)
#   [3] Callback DTMF do dialplan (com X-DOORIA-SHARED-SECRET -> 202;
#       sem o header -> 401, fail-safe)
# Ao final desregistra (Expires: 0). NAO imprime segredos.
# Uso: ./simulate-sip-e2e.sh
# ==============================================================================
set -euo pipefail

ASTERISK_IP="${ASTERISK_IP:-192.168.18.254}"
SIP_PORT="${SIP_PORT:-5060}"
SIP_EXT="${SIP_EXT:-100}"
LOCAL_IP="${LOCAL_IP:-${ASTERISK_IP}}"
LOCAL_PORT="${LOCAL_PORT:-5061}"
HOLD_SECONDS="${HOLD_SECONDS:-8}"
CONTAINER="${CONTAINER:-dooria-asterisk}"
APP_HOST="${APP_HOST:-dooria-app:3000}"
ENV_FILE="${ENV_FILE:-/opt/docker/secrets/dooria/app.env}"

SIP_PASS="${SIP_PASS:-$(sed -n 's/^XPE_SIP_SECRET=//p' "${ENV_FILE}" 2>/dev/null | head -1)}"
if [ -z "${SIP_PASS}" ]; then
  echo "ERRO: XPE_SIP_SECRET ausente em ${ENV_FILE} (ou defina SIP_PASS)." >&2
  exit 1
fi

echo "=== DoorIA - Validacao E2E SIP (sintetica) ==="
echo "Asterisk: ${ASTERISK_IP}:${SIP_PORT} | Ramal: ${SIP_EXT} | Client: ${LOCAL_IP}:${LOCAL_PORT}"
echo

# ------------------------------------------------------------------ SIP client
# modes: register (so registra) | hold (registra e responde OPTIONS) | unregister
run_sip() {
  SIP_MODE="$1" SIP_SERVER="$ASTERISK_IP" SIP_PORT="$SIP_PORT" \
  SIP_USER="$SIP_EXT" SIP_PASS="$SIP_PASS" \
  SIP_LOCAL_IP="$LOCAL_IP" SIP_LOCAL_PORT="$LOCAL_PORT" \
  SIP_HOLD="${HOLD_SECONDS:-8}" \
  python3 - <<'PY'
import hashlib, os, re, socket, time

mode = os.environ["SIP_MODE"]
server = os.environ["SIP_SERVER"]
port = int(os.environ["SIP_PORT"])
user = os.environ["SIP_USER"]
pw = os.environ["SIP_PASS"]
lip = os.environ["SIP_LOCAL_IP"]
lport = int(os.environ["SIP_LOCAL_PORT"])
hold = float(os.environ.get("SIP_HOLD", "8"))

def md5(s): return hashlib.md5(s.encode()).hexdigest()

def build(auth=None, cseq=1, expires=3600, branch="z9hG4bK-1", callid="e2e@dooria"):
    aor = f"sip:{user}@{server}"
    lines = [
        f"REGISTER sip:{server} SIP/2.0",
        f"Via: SIP/2.0/UDP {lip}:{lport};branch={branch};rport",
        "Max-Forwards: 70",
        f"From: <{aor}>;tag=e2e",
        f"To: <{aor}>",
        f"Call-ID: {callid}",
        f"CSeq: {cseq} REGISTER",
        f"Contact: <sip:{user}@{lip}:{lport}>",
        f"Expires: {expires}",
        "User-Agent: DoorIA-E2E/1.0",
        "Content-Length: 0",
    ]
    if auth: lines.insert(7, f"Authorization: {auth}")
    return ("\r\n".join(lines) + "\r\n\r\n").encode()

def digest(chal):
    m = re.search(r'WWW-Authenticate:\s*Digest\s+(.+)', chal, re.I)
    kv = dict(re.findall(r'(\w+)="([^"]*)"', m.group(1)))
    realm, nonce = kv.get("realm",""), kv.get("nonce","")
    uri = f"sip:{server}:{port}"
    ha1 = md5(f"{user}:{realm}:{pw}"); ha2 = md5(f"REGISTER:{uri}")
    resp = (md5(f"{ha1}:{nonce}:00000001:e2ecnonce:auth:{ha2}") if kv.get("qop")
            else md5(f"{ha1}:{nonce}:{ha2}"))
    parts = [f'username="{user}"', f'realm="{realm}"', f'nonce="{nonce}"',
             f'uri="{uri}"', f'response="{resp}"',
             f'algorithm={kv.get("algorithm","MD5")}']
    if kv.get("opaque"): parts.append(f'opaque="{kv["opaque"]}"')
    if kv.get("qop"): parts += ["qop=auth", "nc=00000001", 'cnonce="e2ecnonce"']
    return "Digest " + ", ".join(parts)

s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
s.bind((lip, lport))
s.settimeout(3.0)

def rtt(pkt):
    s.sendto(pkt, (server, port))
    try: return s.recvfrom(4096)[0].decode(errors="replace")
    except socket.timeout: return ""

def hdr(req, name):
    for line in req.split("\r\n")[1:]:
        if line.lower().startswith(name + ":"):
            return line.split(":", 1)[1].strip()
    return ""

if mode in ("register", "hold"):
    first = rtt(build())
    status1 = first.split("\r\n")[0] if first else "(sem resposta)"
    if "200" in status1:
        print(f"  [1] REGISTER (sem auth): {status1}  (auth dispensada)")
        final = "200"
    elif "401" in status1 or "407" in status1:
        print(f"  [1] REGISTER (sem auth): {status1}  (challenge recebido, correto)")
        authed = rtt(build(auth=digest(first), cseq=2, branch="z9hG4bK-2", callid="e2e@dooria-2"))
        status2 = authed.split("\r\n")[0] if authed else "(sem resposta)"
        print(f"  [1] REGISTER (digest):   {status2}")
        final = "200" if "200" in status2 else f"FAIL {status2}"
    else:
        print(f"  [1] REGISTER: {status1}")
        final = f"FAIL {status1}"
    print("RESULT: " + final)
    if mode == "hold" and final == "200":
        # Responde OPTIONS (qualify) do PJSIP, como um device real, para que o
        # contact fique "Avail". Echo dos headers obrigatorios na resposta.
        deadline = time.time() + hold
        while True:
            remaining = deadline - time.time()
            if remaining <= 0: break
            s.settimeout(remaining)
            try:
                data, addr = s.recvfrom(4096)
            except socket.timeout:
                break
            req = data.decode(errors="replace")
            if not req.startswith("OPTIONS"): continue
            to = hdr(req, "to")
            if "tag=" not in to: to = to + ";tag=e2euas"
            resp = "\r\n".join([
                "SIP/2.0 200 OK",
                "Via: " + hdr(req, "via"),
                "From: " + hdr(req, "from"),
                "To: " + to,
                "Call-ID: " + hdr(req, "call-id"),
                "CSeq: " + hdr(req, "cseq"),
                f"Contact: <sip:{user}@{lip}:{lport}>",
                "Content-Length: 0", "", "",
            ])
            try: s.sendto(resp.encode(), addr)
            except OSError: pass
else:  # unregister
    chal = rtt(build(cseq=3, expires=0, branch="z9hG4bK-3", callid="e2e@dooria"))
    if "401" in chal or "407" in chal:
        resp = rtt(build(auth=digest(chal), cseq=4, expires=0,
                         branch="z9hG4bK-4", callid="e2e@dooria-4"))
        print("  [*] unregister (Expires: 0): " + (resp.split("\r\n")[0] if resp else "(sem resposta)"))
    else:
        print("  [*] unregister: " + (chal.split("\r\n")[0] if chal else "(sem resposta)"))

s.close()
PY
}

FAIL=0

# [1]+[2] REGISTER (client fica vivo respondendo OPTIONS) e checa o contact
echo "[1/3] REGISTER digest do ramal ${SIP_EXT}..."
run_sip hold &
HOLD_PID=$!
sleep 3
CONTACT="$(docker exec "${CONTAINER}" asterisk -rx 'pjsip show contacts' 2>/dev/null \
  | grep -E "Contact:\s+${SIP_EXT}/" || true)"
echo "[2/3] Contact do ramal no PJSIP..."
if echo "${CONTACT}" | grep -qE '(^|[^A-Za-z])Avail([^A-Za-z]|$)'; then
  echo "  OK   contact Avail: $(echo "${CONTACT}" | tr -s ' ' | head -1)"
elif [ -n "${CONTACT}" ]; then
  echo "  FAIL contact presente mas nao Avail: $(echo "${CONTACT}" | tr -s ' ' | head -1)"
  FAIL=1
else
  echo "  FAIL contact ${SIP_EXT} nao apareceu no PJSIP"
  FAIL=1
fi
wait "${HOLD_PID}" || true

# [3] Callback DTMF (como o dialplan faz, de dentro do container Asterisk)
echo "[3/3] Callback DTMF (dialplan -> DoorIA)..."
SECRET="$(docker exec "${CONTAINER}" sh -c "sed -n 's/^AST_SECRET=//p' /etc/asterisk/globals.conf" 2>/dev/null || true)"
if [ -z "${SECRET}" ]; then
  echo "  WARN AST_SECRET ausente no globals.conf - pulando teste de callback"
else
  CODE_OK="$(docker exec "${CONTAINER}" sh -c \
    "curl -s -o /dev/null -w '%{http_code}' -X POST http://${APP_HOST}/api/v1/calls/dtmf \
     -H 'Content-Type: application/json' -H 'X-DOORIA-SHARED-SECRET: ${SECRET}' \
     -d '{\"dtmf\":\"*07\",\"caller\":\"${SIP_EXT}\"}'" 2>/dev/null || true)"
  CODE_NO="$(docker exec "${CONTAINER}" sh -c \
    "curl -s -o /dev/null -w '%{http_code}' -X POST http://${APP_HOST}/api/v1/calls/dtmf \
     -H 'Content-Type: application/json' -d '{\"dtmf\":\"*07\",\"caller\":\"${SIP_EXT}\"}'" 2>/dev/null || true)"
  echo "  com X-DOORIA-SHARED-SECRET: HTTP ${CODE_OK} (esperado 202)"
  echo "  sem o header:               HTTP ${CODE_NO} (esperado 401)"
  [ "${CODE_OK}" = "202" ] && [ "${CODE_NO}" = "401" ] || FAIL=1
fi

# cleanup
echo
echo "[*] Limpando registro sintetico..."
run_sip unregister >/dev/null 2>&1 || true
sleep 1
STILL="$(docker exec "${CONTAINER}" asterisk -rx 'pjsip show contacts' 2>/dev/null \
  | grep -E "Contact:\s+${SIP_EXT}/" || true)"
[ -z "${STILL}" ] && echo "  OK   contact removido" || echo "  WARN contact ainda presente (expira sozinho)"

echo
if [ "${FAIL}" -eq 0 ]; then
  echo "RESULTADO: OK - servidor SIP pronto para o totem registrar (ramal ${SIP_EXT})."
  echo "  Proximo passo: habilitar a Conta SIP na UI do XPE e rodar check-totem-sip.sh"
else
  echo "RESULTADO: FAIL - ver itens acima."
fi
exit "${FAIL}"
