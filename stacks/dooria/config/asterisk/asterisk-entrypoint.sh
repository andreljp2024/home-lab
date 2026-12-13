#!/bin/sh
set -e

# ==============================================================================
# DoorIA (Home Lab) - entrypoint do Asterisk 20.
# Os arquivos estaticos (extensions/rtp/http) sao montados em /etc/asterisk.
# Este script gera pjsip.conf e manager.conf em runtime a partir do ambiente,
# de modo que NENHUM segredo SIP/AMI fica versionado no Git.
# ==============================================================================

# Remove arquivos gerados por execucoes anteriores. Eles podem pertencer a
# root (container antigo) e, com o processo agora em uid 1000 + rootfs
# read-only, o redirecionamento falharia com "Permission denied".
rm -f /etc/asterisk/manager.conf /etc/asterisk/pjsip.conf \
      /etc/asterisk/acl.conf /etc/asterisk/globals.conf \
      /etc/asterisk/asterisk.conf

# -----------------------------------------------------------------------------
# 1. manager.conf (AMI) - restrito a rede interna da stack
# -----------------------------------------------------------------------------
AMI_BINDADDR="${ASTERISK_AMI_BINDADDR:-0.0.0.0}"
if [ -n "$ASTERISK_AMI_USERNAME" ] && [ -n "$ASTERISK_AMI_SECRET" ]; then
  case "$ASTERISK_AMI_PERMIT" in
    0.0.0.0/0|0.0.0.0/0.0.0.0)
      echo "ERRO DE SEGURANCA: ASTERISK_AMI_PERMIT nao pode permitir 0.0.0.0/0." >&2; exit 1 ;;
  esac
  REAL_DOCKER_SUBNET="${DOCKER_SUBNET:-172.28.0.0/255.255.255.0}"
  cat <<EOF > /etc/asterisk/manager.conf
[general]
enabled=yes
port=5038
bindaddr=${AMI_BINDADDR}

[${ASTERISK_AMI_USERNAME}]
secret=${ASTERISK_AMI_SECRET}
# Hardening P0: menor privilegio (validado em Asterisk 20.8 / AMI 9.0.0).
# Neste build CoreShowChannels exige write=reporting e PJSIPShowEndpoints exige
# write=system (listagens sao gateadas no lado write); PlayDTMF/Hangup usam
# write=call. read mantem apenas eventos/campos necessarios.
# PROIBIDO: command (exec shell), config, user, agent.
read=system,call,dtmf,reporting,cdr,log
write=call,reporting,system
permit=127.0.0.1/255.255.255.255
permit=${REAL_DOCKER_SUBNET}
EOF
  [ -n "$ASTERISK_AMI_PERMIT" ] && echo "permit=${ASTERISK_AMI_PERMIT}" >> /etc/asterisk/manager.conf
else
  echo "AVISO: AMI user/secret ausentes; AMI desabilitado." >&2
  printf '[general]\nenabled=no\n' > /etc/asterisk/manager.conf
fi

# -----------------------------------------------------------------------------
# 2. acl.conf + pjsip.conf - segredos vindos do ambiente
# -----------------------------------------------------------------------------
# ACL de rede (defense-in-depth, ADR-028): rejeita SIP de fora da LAN e da
# rede interna da stack. Definida em acl.conf (named ACL do res_acl) — o
# res_pjsip NAO carrega ACLs do pjsip.conf (type=acl) como named; defini-la
# la causava "ACL does not exist" / "failure to pass ACL (BASELINE)" e o
# REGISTER era rejeitado (validado 2026-10-13). Netmask decimal (nao /24).
cat <<EOF > /etc/asterisk/acl.conf
[acl-dooria-lan]
deny=0.0.0.0/0.0.0.0
permit=127.0.0.1/255.255.255.255
permit=${LOCAL_NET:-192.168.18.0/24}
permit=${DOCKER_LOCAL_NET:-172.28.0.0/24}
EOF

XPE_SIP_USERNAME="${XPE_SIP_USERNAME:-xpe3115}"
cat <<EOF > /etc/asterisk/pjsip.conf
; Gerado dinamicamente por asterisk-entrypoint.sh - NAO versionar.
[transport-udp]
type=transport
protocol=udp
bind=0.0.0.0:5060
local_net=${LOCAL_NET:-192.168.18.0/24}
local_net=${DOCKER_LOCAL_NET:-172.28.0.0/24}
external_media_address=${EXTERNAL_ADDRESS}
external_signaling_address=${EXTERNAL_ADDRESS}

[transport-wss]
type=transport
protocol=wss
bind=0.0.0.0:8089

[endpoint-template](!)
 type=endpoint
 context=dooria-intercom
 disallow=all
 allow=alaw
 allow=ulaw
 allow=h264
 dtmf_mode=rfc4733
 direct_media=no
 video_tier=narrow
 acl=acl-dooria-lan

; Totem XPE: o endpoint recebe o MESMO nome do ramal SIP (XPE_SIP_USERNAME=100)
; para que o distributor do PJSIP case o REGISTER do device (To: sip:100@server)
; no endpoint. Se o endpoint se chamar totem-xpe e so a AOR for 100, o
; res_pjsip responde "No matching endpoint found" (validado 2026-10-13).
[auth-totem-xpe]
type=auth
auth_type=userpass
username=${XPE_SIP_USERNAME}
password=${XPE_SIP_SECRET}

[${XPE_SIP_USERNAME}]
type=aor
qualify_frequency=30
max_contacts=1

[${XPE_SIP_USERNAME}]
type=endpoint
context=dooria-totem
disallow=all
allow=alaw
allow=ulaw
allow=h264
dtmf_mode=rfc4733
direct_media=no
trust_id_inbound=yes
send_pai=yes
aors=${XPE_SIP_USERNAME}
auth=auth-totem-xpe
acl=acl-dooria-lan

$(for u in 101 102 201; do
  case "$u" in
    101) p="$SIP_PASS_101";;
    102) p="$SIP_PASS_102";;
    201) p="$SIP_PASS_201";;
  esac
  # Adicionando suporte a video (h264) para todos os endpoints de moradores
  printf '[%s](endpoint-template)\naors=%s\nauth=auth-%s\nvideo_tier=narrow\n\n[%s]\ntype=aor\nmax_contacts=3\nqualify_frequency=30\n\n[auth-%s]\ntype=auth\nauth_type=userpass\nusername=%s\npassword=%s\n\n' "$u" "$u" "$u" "$u" "$u" "$u" "$p"
done)
EOF
chmod 640 /etc/asterisk/manager.conf /etc/asterisk/pjsip.conf /etc/asterisk/acl.conf 2>/dev/null || true

# Nao carregar transferencia (REFER): o DoorIA usa SIP apenas para o totem e
# DTMF (*07/*08). No Asterisk 20 desta imagem o res_pjsip_refer estoura o
# limite de servicos do pjproject ("Too many modules registered") sem uso real.
if ! grep -qE '^[[:space:]]*noload[[:space:]]*=[[:space:]]*res_pjsip_refer\.so' /etc/asterisk/modules.conf 2>/dev/null; then
  printf '\n; DoorIA: transferencia SIP nao utilizada (evita limite do pjproject)\nnoload = res_pjsip_refer.so\n' >> /etc/asterisk/modules.conf
fi

# -----------------------------------------------------------------------------
# 3. globals.conf - variavel global AST_SECRET (dialplan dooria-features)
# O dialplan usa ${AST_SECRET} no header X-DOORIA-SHARED-SECRET do curl que
# aciona o DoorIA (DTMF *07/*08). Valor = ASTERISK_AMI_SECRET (segredo
# compartilhado ja existente; NAO versionar). Incluido via #include no
# extensions.conf (asterisk.conf [global] NAO vira global de dialplan).
# Se ausente, dialplan envia vazio e o DoorIA responde 401 (fail-safe).
# -----------------------------------------------------------------------------
printf '[globals]\nAST_SECRET=%s\n' "${ASTERISK_AMI_SECRET:-}" > /etc/asterisk/globals.conf
chmod 640 /etc/asterisk/globals.conf 2>/dev/null || true

# asterisk.conf apenas com diretorios/verbosidade (sem [global] - vejo globals.conf)
cat <<EOF > /etc/asterisk/asterisk.conf
[directories]
astcachedir => /var/cache/asterisk
astetcdir => /etc/asterisk
astmoddir => /usr/lib/asterisk/modules
astvarlibdir => /var/lib/asterisk
astdbdir => /var/spool/asterisk
astkeydir => /var/lib/asterisk
astdatadir => /var/lib/asterisk
astagidir => /var/lib/asterisk/agi-bin
astspooldir => /var/spool/asterisk
astrundir => /var/run/asterisk
astlogdir => /var/log/asterisk
astsbindir => /usr/sbin

[options]
verbose = 3
EOF
chmod 640 /etc/asterisk/asterisk.conf 2>/dev/null || true

echo "[DoorIA] Asterisk config gerado; iniciando..."
exec /usr/sbin/asterisk -f -vvv
