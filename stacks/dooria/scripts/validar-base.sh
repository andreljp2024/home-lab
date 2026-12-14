#!/usr/bin/env bash
# Reconstrói a revisão em área temporária, sem atualizar o clone nem subir serviços.
set -euo pipefail
umask 077
export GIT_NO_REPLACE_OBJECTS=1 GIT_NO_LAZY_FETCH=1
pin=68c155a
modo=base
if [[ ${1:-} == --conferir ]]; then modo=conferir; shift; fi
if (( $# > 1 )); then echo "Uso: $0 [--conferir] [clone ou bundle]" >&2; exit 2; fi
origem=${1:-/opt/dooria}
patches=$(cd "$(dirname "$0")/../patches" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
if [[ -f "$origem" ]]; then
  [[ $modo == base ]] || { echo "--conferir exige um clone local." >&2; exit 2; }
  pacote=$(realpath -- "$origem")
  origem="$tmp/base"
  git init -q "$origem"
  git -C "$origem" bundle verify "$pacote" >/dev/null
  git -C "$origem" bundle unbundle "$pacote" >/dev/null
elif [[ ! -d "$origem" || ! -e "$origem/.git" ]]; then
  echo "Clone DoorIA ausente em $origem. Informe o clone ou um bundle completo." >&2
  exit 1
else
  origem=$(cd "$origem" && pwd -P)
fi
# Resolva pelo identificador do objeto, sem aceitar uma tag homônima.
revisao=$(git -C "$origem" rev-parse --disambiguate="$pin")
if [[ ! $revisao =~ ^[0-9a-f]{40}$ || $(git -C "$origem" cat-file -t "$revisao") != commit ]]; then
  echo "Revisão DoorIA $pin ausente ou ambígua." >&2
  exit 1
fi
destino="$tmp/contexto"
git init -q "$destino"
git -C "$origem" archive "$revisao" | tar -x -C "$destino"
cd "$destino"
for arquivo in "$patches/0001-homelab-serve-spa-static.patch" "$patches/0002-homelab-local-changes.patch"; do
  git apply --check "$arquivo"
  git apply "$arquivo"
done
for arquivo in Dockerfile src/db/init.sql package.json server.ts; do
  [[ -s "$arquivo" && ! -L "$arquivo" ]] || { echo "Arquivo necessário ausente: $arquivo" >&2; exit 1; }
done
echo "Base $revisao e patches compatíveis. Build ainda não executado."
if [[ $modo == conferir ]]; then
  [[ $(git -C "$origem" rev-parse HEAD) == "$revisao" ]] || { echo "HEAD diferente da revisão esperada." >&2; exit 1; }
  find . -name .git -prune -o -type f -print0 > "$tmp/lista"
  while IFS= read -r -d '' arquivo; do
    if [[ -L "$origem/$arquivo" || ! -f "$origem/$arquivo" ]] || ! cmp -s "$arquivo" "$origem/$arquivo"; then
      echo "Arquivo divergente no clone: $arquivo" >&2
      exit 1
    fi
  done < "$tmp/lista"
  echo "Conteúdo dos arquivos regulares esperados confirmado no clone."
fi
