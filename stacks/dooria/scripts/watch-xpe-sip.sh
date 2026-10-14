#!/usr/bin/env bash
# =============================================================================
# DoorIA - Monitor AO VIVO do SIP do totem XPE (read-only)
# =============================================================================
# Mostra, em tempo real, TODO pacote SIP trocado entre o device XPE e o
# Asterisk -- e da um veredito do estado do registro:
#   * device mudo           -> Conta SIP desabilitada (nada sai do device)
#   * REGISTER + 401        -> autenticacao falhando (usuario/senha divergentes)
#   * REGISTER + 200 + cont -> registrado (contact aparece "Avail")
#
# "PJSIP vs chan_sip" NAO se aplica: o XPE e um cliente SIP padrao (RFC 3261);
# no fio o protocolo e identico. O servidor usa apenas PJSIP (transport-udp em
# 0.0.0.0:5060). Este monitor mostra o transporte real (UDP/5060) usado.
#
# Nao altera nada. Uso:  watch-xpe-sip.sh [segundos]   (default 60)
# =============================================================================
set -uo pipefail

export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

XPE_IP="${XPE_IP:-192.168.18.98}"
SIP_PORT="${SIP_PORT:-5060}"
DUR="${1:-60}"
CONTAINER="${CONTAINER:-dooria-asterisk}"

if ! command -v tcpdump >/dev/null 2>&1; then
  echo "ERRO: tcpdump ausente (instale o pacote tcpdump)." >&2
  exit 1
fi

CAP="$(mktemp)"
trap 'rm -f "$CAP"' EXIT

echo "=== DoorIA - Monitor SIP do XPE (${XPE_IP}:${SIP_PORT}/udp) por ${DUR}s ==="
echo "Servidor: Asterisk PJSIP (${CONTAINER}) | transporte: UDP/${SIP_PORT}"
echo "Agora ligue/edite a Conta SIP na UI do device e observe aparecer aqui."
echo "==================================================================="
echo

# -A imprime o payload (texto SIP); -s0 captura inteiro; -l line-buffered.
timeout "${DUR}" tcpdump -i any -n -A -s0 -l \
  "host ${XPE_IP} and udp port ${SIP_PORT}" 2>/dev/null \
  | tee "${CAP}" \
  | grep --line-buffered -E 'REGISTER|OPTIONS|INVITE|SIP/2\.0|User-Agent:|To:|From:|Contact:|WWW-Authenticate:'

echo
echo "=== Veredito ==="

# Sem ancoras '^': com 'tcpdump -A' a 1a linha do payload vem prefixada de lixo.
register_count=$(grep -c -E 'REGISTER sip:' "${CAP}" 2>/dev/null || true)
resp401=$(grep -c -E 'SIP/2\.0 401' "${CAP}" 2>/dev/null || true)
resp200=$(grep -c -E 'SIP/2\.0 200' "${CAP}" 2>/dev/null || true)
resp403=$(grep -c -E 'SIP/2\.0 403' "${CAP}" 2>/dev/null || true)
ua=$(grep -m1 -E 'User-Agent:' "${CAP}" 2>/dev/null | tr -d '\r' || true)
[ -n "$ua" ] && echo "  User-Agent do device: ${ua#User-Agent: }"

if [ "${register_count}" -gt 0 ] && [ "${resp200}" -gt 0 ]; then
  echo "  OK   o XPE enviou REGISTER e o Asterisk respondeu 200 OK."
  c="$(docker exec "${CONTAINER}" asterisk -rx 'pjsip show contacts' 2>/dev/null \
        | grep -E "Contact:\s+100/" || true)"
  [ -n "$c" ] && echo "  Contact: $(echo "${c}" | tr -s ' ' | head -1)"
  exit 0
elif [ "${register_count}" -gt 0 ] && [ "${resp401}" -gt 0 ]; then
  echo "  FALHA DE AUTH: o device ENVIA REGISTER mas o Asterisk responde 401."
  echo "  -> Confira Usuario/Autenticacao (100) e Senha (= XPE_SIP_SECRET) na UI."
  exit 2
elif grep -q -E 'SIP/2\.0|OPTIONS sip:|INVITE sip:' "${CAP}" 2>/dev/null; then
  echo "  SIP do device visto, mas SEM REGISTER (so OPTIONS/resposta)."
  echo "  -> A Conta SIP nao esta habilitada para REGISTRAR; revise a UI do XPE."
  exit 3
else
  echo "  DEVICE MUDO: nenhum pacote SIP do ${XPE_IP} em ${DUR}s."
  echo "  Isto significa Conta SIP DESABILITADA no device (nada e enviado)."
  echo "  Nao e 'PJSIP vs chan_sip' nem falha de senha: revise na UI do XPE:"
  echo "    - marcar 'Ativar Conta / Conta Habilitado';"
  echo "    - Usuario/Registro/Autenticacao = 100; Senha = XPE_SIP_SECRET;"
  echo "    - IP do Servidor = 192.168.18.254 ; Porta = ${SIP_PORT} ; VTO desabilitado."
  exit 2
fi
