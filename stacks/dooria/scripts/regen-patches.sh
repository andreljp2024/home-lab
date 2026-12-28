#!/usr/bin/env bash
# ==============================================================================
# regen-patches.sh - regenera o patch local do DoorIA de forma reprodutivel.
#
# Gera patches/0002-homelab-local-changes.patch como o diff COMPLETO da arvore
# atual de /opt/dooria contra o commit pinado + 0001 (SPA estatico). Inclui
# arquivos nao rastreados (ex.: CondominiumContext.tsx e a migration 0001).
#
# Valida em um worktree limpo que 0001+0002 reproduzem exatamente /opt/dooria
# (ignorando .git, node_modules e dist). Aborta se houver segredo conhecido
# no patch.
#
# Uso: stacks/dooria/scripts/regen-patches.sh [SRC] [PIN]
#   SRC padrao: /opt/dooria   PIN padrao: 68c155a
# ==============================================================================
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
set -euo pipefail

SRC="${1:-/opt/dooria}"
PIN="${2:-68c155a}"
PDIR="$(cd "$(dirname "$0")/../patches" && pwd)"
P1="$PDIR/0001-homelab-serve-spa-static.patch"
OUT="$PDIR/0002-homelab-local-changes.patch"

[ -d "$SRC/.git" ] || { echo "ERRO: $SRC nao e um repositorio git" >&2; exit 1; }
[ -r "$P1" ] || { echo "ERRO: patch 0001 ausente: $P1" >&2; exit 1; }
git -C "$SRC" cat-file -e "$PIN^{commit}" 2>/dev/null || {
  echo "ERRO: commit pinado inexistente: $PIN" >&2; exit 1; }

TMP="$(mktemp -d /tmp/dooria-patches.XXXXXX)"
cleanup() {
  git -C "$SRC" worktree remove --force "$TMP/base" >/dev/null 2>&1 || true
  git -C "$SRC" worktree remove --force "$TMP/verify" >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap cleanup EXIT

echo "1/4 worktree base em $PIN + 0001"
git -C "$SRC" worktree add --detach "$TMP/base" "$PIN" >/dev/null
git -C "$TMP/base" apply "$P1"
mkdir -p "$TMP/base-snap" "$TMP/cur-snap"
tar -C "$TMP/base" --exclude=.git --exclude=node_modules --exclude=dist -cf - . \
  | tar -C "$TMP/base-snap" -xf -
tar -C "$SRC" --exclude=.git --exclude=node_modules --exclude=dist -cf - . \
  | tar -C "$TMP/cur-snap" -xf -

echo "2/4 diff completo (rastreados + nao rastreados)"
( cd "$TMP" && git diff --no-index --no-prefix base-snap cur-snap || true ) > "$TMP/raw.patch"
sed -E 's#^diff --git base-snap/(.*) cur-snap/(.*)$#diff --git a/\1 b/\2#; s#^diff --git cur-snap/(.*) cur-snap/(.*)$#diff --git a/\1 b/\2#; s#^--- base-snap/#--- a/#; s#^\+\+\+ cur-snap/#+++ b/#' \
  "$TMP/raw.patch" > "$TMP/0002.patch"

SECRETS_FILE="${DOORIA_ENV_FILE:-/opt/docker/secrets/dooria/app.env}"
LEAK_PATTERNS=()
if [ -r "$SECRETS_FILE" ]; then
  while IFS= read -r key; do
    val=$(awk -F= -v k="$key" '$1==k {print substr($0, index($0, "=") + 1); exit}' "$SECRETS_FILE")
    if [ "${#val}" -ge 2 ]; then
      first=${val:0:1}; last=${val: -1}
      if [ "$first" = "$last" ] && { [ "$first" = "'" ] || [ "$first" = '"' ]; }; then
        val=${val:1:${#val}-2}
      fi
    fi
    [ -n "$val" ] && LEAK_PATTERNS+=("$val")
  done <<'KEYS'
XPE_RTSP_PASSWORD
XPE_SIP_SECRET
ASTERISK_AMI_SECRET
SESSION_SECRET
INITIAL_ADMIN_PASSWORD
POSTGRES_PASSWORD
SIP_PASS_101
SIP_PASS_102
SIP_PASS_201
VAPID_PRIVATE_KEY
KEYS
fi
LEAK_FOUND=0
for secret in "${LEAK_PATTERNS[@]}"; do
  [ -n "$secret" ] || continue
  if grep -Fq -- "$secret" "$TMP/0002.patch"; then LEAK_FOUND=1; break; fi
done
if [ "$LEAK_FOUND" = "1" ]; then
  echo "ERRO: segredo conhecido encontrado no patch; nada foi gravado" >&2
  exit 1
fi
if grep -qE "$TMP|base-snap|cur-snap" "$TMP/0002.patch"; then
  echo "ERRO: caminho temporario vazou no patch; nada foi gravado" >&2
  exit 1
fi

echo "3/4 validacao em worktree limpo"
git -C "$SRC" worktree add --detach "$TMP/verify" "$PIN" >/dev/null
git -C "$TMP/verify" apply "$P1"
git -C "$TMP/verify" apply -p1 "$TMP/0002.patch"
if [ -n "$(diff -rq -x .git -x node_modules -x dist "$TMP/verify" "$SRC")" ]; then
  echo "ERRO: 0001+0002 nao reproduzem $SRC" >&2
  exit 1
fi

echo "4/4 gravando $OUT"
install -m 644 "$TMP/0002.patch" "$OUT"
rm -f "$PDIR/0002-homelab-webrtc-live-player.patch" "$PDIR/0003-dtmf-shared-secret.patch"
echo "OK: $(wc -l < "$OUT") linhas; reproduz $SRC a partir de $PIN + 0001"
