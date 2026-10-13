#!/usr/bin/env bash
# DoorIA - Verificação de registro SIP do totem XPE
# Uso: ./check-totem-sip.sh
set -euo pipefail

TOTEM_IP="${TOTEM_IP:-192.168.18.98}"
ASTERISK_IP="${ASTERISK_IP:-192.168.18.254}"
SIP_EXT="${SIP_EXT:-100}"
SIP_SECRET="${SIP_SECRET:-senha_102030}"
CONTAINER="${CONTAINER:-dooria-asterisk}"

echo "=== DoorIA - Verificação SIP Totem XPE ==="
echo "Totem: ${TOTEM_IP} | Asterisk: ${ASTERISK_IP} | Ramal: ${SIP_EXT}"
echo

# 1. Container rodando?
echo "[1/6] Container Asterisk..."
if ! docker ps --format '{{.Names}}' | grep -q "^${CONTAINER}$"; then
  echo "  ✗ Container ${CONTAINER} não está rodando"; exit 1
fi
echo "  ✓ Container rodando"

# 2. Endpoint existe?
echo "[2/6] Endpoint ${SIP_EXT} no PJSIP..."
if docker exec "${CONTAINER}" asterisk -rx "pjsip show endpoints" 2>/dev/null | grep -qE "^\s+Endpoint:\s+${SIP_EXT}\b"; then
  echo "  ✓ Endpoint configurado"
else
  echo "  ✗ Endpoint ${SIP_EXT} não encontrado"; exit 1
fi

# 3. Contact registrado?
echo "[3/6] Contact do totem..."
CONTACTS=$(docker exec "${CONTAINER}" asterisk -rx "pjsip show contacts" 2>/dev/null | grep -E "^\s+Contact:\s+${SIP_EXT}/" || true)
if echo "${CONTACTS}" | grep -qi "Avail"; then
  echo "  ✓ Totem registrado (Avail)"
else
  echo "  ⚠ Totem NÃO registrado (Unavailable)"
  echo "    → Verifique na UI do XPE: Conta SIP ${SIP_EXT}, Servidor ${ASTERISK_IP}, Senha ${SIP_SECRET}"
fi

# 4. Porta 5060 UDP acessível do host?
echo "[4/6] Porta 5060 UDP..."
if timeout 1 bash -c "echo >/dev/udp/${ASTERISK_IP}/5060" 2>/dev/null; then
  echo "  ✓ UDP 5060 acessível"
else
  echo "  ✗ UDP 5060 inacessível"; exit 1
fi

# 5. XPE alcançável?
echo "[5/6] Totem alcançável..."
if ping -c1 -W2 "${TOTEM_IP}" >/dev/null 2>&1; then
  echo "  ✓ Totem responde ping"
else
  echo "  ✗ Totem não responde ping"; exit 1
fi

# 6. SIP stack do totem ativo? (OPTIONS probe)
echo "[6/6] SIP stack do totem (OPTIONS probe)..."
PROBE_OUT=$(python3 - "${TOTEM_IP}" <<'PY' 2>/dev/null || true
import socket, sys
S=sys.argv[1]
s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM); s.bind(("0.0.0.0",0)); s.settimeout(2)
msg=("OPTIONS sip:100@%s SIP/2.0\r\nVia: SIP/2.0/UDP 0.0.0.0;rport\r\nMax-Forwards: 70\r\n"
     "From: <sip:probe@dooria>;tag=p\r\nTo: <sip:100@%s>\r\nCall-ID: p@dooria\r\nCSeq: 1 OPTIONS\r\nContent-Length: 0\r\n\r\n")%(S,S)
s.sendto(msg.encode(),(S,5060))
try:
    r=s.recvfrom(4096)[0].decode(errors="replace")
    ua=""
    for line in r.split("\r\n"):
        if line.lower().startswith("user-agent:"): ua=line.split(":",1)[1].strip()
    print("200" if "200" in r.split("\r\n")[0] else "OTHER", ua)
except Exception:
    print("TIMEOUT","")
s.close()
PY
)
if echo "${PROBE_OUT}" | grep -q '^200'; then
  UA=$(echo "${PROBE_OUT}" | cut -d' ' -f2-)
  echo "  ✓ Totem responde SIP 200 OK${UA:+ (${UA})}"
else
  echo "  ⚠ Totem NÃO responde SIP na porta 5060"
  echo "    → A Conta SIP do XPE parece desabilitada ou em modo servidor"
fi

echo
echo "=== Diagnóstico ==="
if echo "${CONTACTS}" | grep -qi "Avail"; then
  echo "✓ Tudo OK - totem registrado e pronto para chamadas"
  echo "  Teste: marque ${SIP_EXT} no DoorIA ou disque de um outro ramal"
else
  echo "⚠ Totem não registrado. Configure na UI do XPE (192.168.18.98):"
  echo "  1. Login: admin / @2201_Php"
  echo "  2. Vá em Conta SIP / Account"
  echo "  3. Enable: Yes"
  echo "  4. Account: ${SIP_EXT}"
  echo "  5. Registrar: ${ASTERISK_IP}"
  echo "  6. Registrar Port: 5060"
  echo "  7. Auth User: ${SIP_EXT}"
  echo "  8. Auth Password: ${SIP_SECRET}"
  echo "  9. Save/Reinicie o device"
  echo
  echo "  Após salvar, rode este script novamente em ~30s"
fi
