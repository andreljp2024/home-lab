#!/usr/bin/env bash
# Reconstrói o contexto em diretório temporário, sem modificar a árvore externa.
set -euo pipefail
origem=${1:-/opt/dooria}
patches=$(cd "$(dirname "$0")/../patches" && pwd)
if ! revisao=$(git -C "$origem" rev-parse --verify '68c155a^{commit}' 2>/dev/null); then
  echo "Base DoorIA ausente ou sem a revisão 68c155a em $origem." >&2
  exit 1
fi
destino=$(mktemp -d)
trap 'rm -rf -- "$destino"' EXIT
git -C "$origem" archive "$revisao" | tar -x -C "$destino"
cd "$destino"
git init -q
for arquivo in "$patches"/000{1,2}-*.patch; do
  git apply --check "$arquivo"
  git apply "$arquivo"
done
for arquivo in Dockerfile src/db/init.sql package.json server.ts; do
  [[ -s "$arquivo" ]] || { echo "Arquivo necessário ausente: $arquivo" >&2; exit 1; }
done
echo "Base $revisao e patches compatíveis. Build ainda não executado."
