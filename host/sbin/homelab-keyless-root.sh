#!/usr/bin/env bash
#
# homelab-keyless-root.sh — habilita boot automatico do volume LUKS da raiz.
#
# O prompt de senha do LUKS nao vem do systemd, e do initramfs. Como nao ha TPM
# neste host e /boot (sda1) nao e cifrado, a unica forma de destravar sem
# prompt e embutir a chave no initramfs.
#
# Dois pontos que o script precisa acertar, ambos verificados no hook
# /usr/share/initramfs-tools/hooks/cryptroot desta maquina:
#
#  1. KEYFILE_PATTERN em /etc/cryptsetup-initramfs/conf-hook vem comentado
#     (vazio). Com o padrao vazio, o 'case' do hook nunca casa com o caminho
#     do keyfile e cai no ramo '*', que para o alvo rootfs emite
#     "Skipping root target ... uses a key file" e retorna 1 — o initramfs
#     deixaria de destravar a raiz e o boot entraria em panico. Entao o
#     KEYFILE_PATTERN precisa ser definido explicitamente para o hook copiar a
#     chave para /cryptroot/keyfiles/.
#
#  2. O aviso do proprio conf-hook pede UMASK restritivo ao gravar material
#     privado na imagem, senao a chave fica legivel dentro do initrd. Por isso
#     UMASK=0077 em /etc/initramfs-tools/initramfs.conf.
#
# O askpass permanece habilitado (ASKPASS=y, padrao), entao se a chave falhar
# o boot ainda aceita a digitacao manual da senha. A senha nunca e passada por
# argumento ou pipe: e lida via 'read -s' e validada com --test-passphrase
# antes de qualquer alteracao ser persistida.
#
# Uso: sudo homelab-keyless-root.sh
# Reverter: impresso ao final da execucao.
#
set -euo pipefail

CRYPT_NAME="sda5_crypt"
KEYFILE="/etc/cryptroot-keys/root-luks.key"
CONF_HOOK="/etc/cryptsetup-initramfs/conf-hook"
INITRAMFS_CONF="/etc/initramfs-tools/initramfs.conf"
STAMP="$(date +%Y%m%d-%H%M%S)"
CRYPTBACKUP="/etc/crypttab.bak-keyless-$STAMP"
HOOKBACKUP="${CONF_HOOK}.bak-keyless-$STAMP"
INITRAMFS_BACKUP="/root/initrd-pre-keyless-$STAMP.img"
KVER="$(uname -r)"

die() { printf 'ERRO: %s\n' "$1" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "execute como root."
command -v cryptsetup >/dev/null 2>&1 || die "cryptsetup ausente."
[ -f "$CONF_HOOK" ] || die "$CONF_HOOK ausente."

UUID="$(awk -v n="$CRYPT_NAME" '$1==n {print $2}' /etc/crypttab)"
[ -n "$UUID" ] || die "entrada $CRYPT_NAME ausente no /etc/crypttab."
UUID="${UUID#UUID=}"
DEV="/dev/disk/by-uuid/$UUID"
[ -b "$DEV" ] || die "$DEV nao encontrado."

printf 'Volume alvo: %s (%s)\n\n' "$CRYPT_NAME" "$DEV"

read -rsp "Senha LUKS de ${CRYPT_NAME}: " PW1; printf '\n'
read -rsp "Repita a senha: " PW2; printf '\n'
[ -n "$PW1" ] || die "senha vazia. Nada foi alterado."
[ "$PW1" = "$PW2" ] || die "as senhas nao conferem. Nada foi alterado."

printf '%s' "$PW1" | cryptsetup open --test-passphrase --key-file - "$DEV" 2>/dev/null \
  || die "senha invalida. Nada foi alterado."
printf 'Senha validada.\n'

install -d -m 0700 "${KEYFILE%/*}"
umask 077
printf '%s' "$PW1" > "$KEYFILE"
chmod 0600 "$KEYFILE"
unset PW1 PW2

cryptsetup open --test-passphrase --key-file "$KEYFILE" "$DEV" 2>/dev/null \
  || { rm -f "$KEYFILE"; die "chave nao destrava o volume. Nada foi alterado."; }
printf 'Chave gravada em %s (0600)\n' "$KEYFILE"

cp -a /etc/crypttab "$CRYPTBACKUP"
cp -a "$CONF_HOOK" "$HOOKBACKUP"
printf 'Backups: %s\n          %s\n' "$CRYPTBACKUP" "$HOOKBACKUP"

if [ -f "/boot/initrd.img-$KVER" ]; then
  cp -a "/boot/initrd.img-$KVER" "$INITRAMFS_BACKUP"
  printf 'initrd anterior copiado para %s\n' "$INITRAMFS_BACKUP"
fi

sed -i "s#^\(${CRYPT_NAME}[[:space:]]\{1,\}[^[:space:]]\{1,\}[[:space:]]\{1,\}\)none[[:space:]]\{1,\}#\1${KEYFILE} #" /etc/crypttab
grep -q "^${CRYPT_NAME}.*${KEYFILE}" /etc/crypttab \
  || { cp -a "$CRYPTBACKUP" /etc/crypttab; rm -f "$KEYFILE"; die "falha ao reescrever o crypttab; restaurado."; }
printf 'crypttab: %s\n' "$(grep "^${CRYPT_NAME}" /etc/crypttab)"

sed -i "/^[[:space:]]*KEYFILE_PATTERN=/d;/^[[:space:]]*ASKPASS=/d" "$CONF_HOOK"
printf '\n# Adicionado por homelab-keyless-root.sh: permite ao hook cryptroot\n# embutir a chave do volume raiz na imagem do initramfs.\nKEYFILE_PATTERN=%s\nASKPASS=y\n' "$KEYFILE" >> "$CONF_HOOK"
grep -qE "^KEYFILE_PATTERN=${KEYFILE}\$" "$CONF_HOOK" || die "nao consegui definir KEYFILE_PATTERN."
printf 'KEYFILE_PATTERN definido no conf-hook.\n'

if ! grep -qE "^UMASK=" "$INITRAMFS_CONF"; then
  printf 'UMASK=0077\n' >> "$INITRAMFS_CONF"
fi
printf 'UMASK=0077 aplicado (chave legivel apenas por root dentro do initrd).\n'

update-initramfs -u -k all
printf '\n'

EMBEDDED="$(lsinitramfs "/boot/initrd.img-$KVER" 2>/dev/null | grep -c 'cryptroot/keyfiles' || true)"
CRYPTREF="$(lsinitramfs "/boot/initrd.img-$KVER" 2>/dev/null | grep -c 'cryptroot/crypttab' || true)"
if [ "${EMBEDDED:-0}" -gt 0 ] && [ "${CRYPTREF:-0}" -gt 0 ]; then
  printf 'OK: chave embutida (%s) e crypttab presente (%s) em initrd.img-%s\n' "$EMBEDDED" "$CRYPTREF" "$KVER"
else
  printf 'FALHA: chave nao embutida. Revertendo automaticamente.\n' >&2
  cp -a "$CRYPTBACKUP" /etc/crypttab
  cp -a "$HOOKBACKUP" "$CONF_HOOK"
  rm -f "$KEYFILE"
  update-initramfs -u -k all
  die "initramfs restaurado ao estado com prompt de senha."
fi

cat <<EOF

Concluido. A raiz sera destravada automaticamente no proximo boot.

Seguranca: a chave passou a residir em /boot (initramfs), que esta no MESMO
disco fisico do sda5 e NAO e cifrado. Quem levar o sda inteiro le a chave ao
lado do ciphertext. O LUKS deixa de proteger contra furto do disco.

O askpass segue embutido: se a chave falhar, ainda da para digitar a senha.
Em ultimo caso, restaure o initrd anterior:

  cp -a ${INITRAMFS_BACKUP} /boot/initrd.img-${KVER}

Para reverter de vez:

  cp -a ${CRYPTBACKUP} /etc/crypttab
  cp -a ${HOOKBACKUP} ${CONF_HOOK}
  rm -f ${KEYFILE}
  update-initramfs -u -k all
EOF
