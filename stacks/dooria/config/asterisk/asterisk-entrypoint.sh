#!/bin/sh
set -e

# ==============================================================================
# DoorIA (Home Lab) - entrypoint do Asterisk 20.
# Os arquivos estaticos (extensions/rtp/http) sao montados em /etc/asterisk.
# Este script gera pjsip.conf e manager.conf em runtime a partir do ambiente,
# de modo que NENHUM segredo SIP/AMI fica versionado no Git.
# ==============================================================================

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
read=system,call,command,agent,user,config,dtmf,reporting,cdr,log
write=system,call,command,agent,user,config,dtmf,reporting,cdr,log
permit=127.0.0.1/255.255.255.255
permit=${REAL_DOCKER_SUBNET}
EOF
  [ -n "$ASTERISK_AMI_PERMIT" ] && echo "permit=${ASTERISK_AMI_PERMIT}" >> /etc/asterisk/manager.conf
else
  echo "AVISO: AMI user/secret ausentes; AMI desabilitado." >&2
  printf '[general]\nenabled=no\n' > /etc/asterisk/manager.conf
fi

# -----------------------------------------------------------------------------
# 2. pjsip.conf - segredos vindos do ambiente
# -----------------------------------------------------------------------------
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

; ACL de rede (defense-in-depth, ADR-028): rejeita registro/INVITE de fora da
; LAN e da rede interna da stack, mesmo que uma porta venha a ser exposta.
; A semantica do res_pjsip e "o ultimo match vence": o deny cobre o resto e os
; permits especificos liberam as origens legitimas (totem, ramais da LAN).
[acl-dooria-lan]
type=acl
deny=0.0.0.0/0.0.0.0
permit=127.0.0.1/255.255.255.255
permit=${LOCAL_NET:-192.168.18.0/24}
permit=${DOCKER_LOCAL_NET:-172.28.0.0/24}

[endpoint-template](!)
type=endpoint
context=dooria-intercom
disallow=all
allow=alaw
allow=ulaw
dtmf_mode=rfc4733
direct_media=no
acl=acl-dooria-lan

[aor-totem-xpe]
type=aor
max_contacts=1

[auth-totem-xpe]
type=auth
auth_type=userpass
username=${XPE_SIP_USERNAME}
password=${XPE_SIP_SECRET}

[totem-xpe]
type=endpoint
context=dooria-totem
disallow=all
allow=alaw
allow=ulaw
allow=h264
dtmf_mode=rfc4733
aors=aor-totem-xpe
auth=auth-totem-xpe
acl=acl-dooria-lan

$(for u in 101 102 201; do
  case "$u" in
    101) p="$SIP_PASS_101";;
    102) p="$SIP_PASS_102";;
    201) p="$SIP_PASS_201";;
  esac
  printf '[%s](endpoint-template)\naors=%s\nauth=auth-%s\n\n[%s]\ntype=aor\nmax_contacts=3\n\n[auth-%s]\ntype=auth\nauth_type=userpass\nusername=%s\npassword=%s\n\n' "$u" "$u" "$u" "$u" "$u" "$u" "$p"
done)
EOF
chmod 640 /etc/asterisk/manager.conf /etc/asterisk/pjsip.conf 2>/dev/null || true

echo "[DoorIA] Asterisk config gerado; iniciando..."
exec /usr/sbin/asterisk -f -vvv
