#!/usr/bin/env bash
# Gerar hashes dentro da imagem da própria stack, sem instalar broker no host.
set -euo pipefail
umask 077
cd /opt/docker
dir=config/automation/mosquitto
mkdir -p config/automation/homeassistant/themes secrets/mosquitto
for pasta in data/automation/mosquitto/{data,log}; do
  if [[ ! -d $pasta ]]; then install -d -o 1883 -g 1883 -m 0700 "$pasta"; fi
done
if [[ -s $dir/passwd && -s $dir/acl && -s secrets/mosquitto/healthcheck_pass.txt && -s secrets/mosquitto/ha_pass.txt ]]; then exit 0; fi
for arquivo in "$dir"/{passwd,acl} secrets/mosquitto/{healthcheck,ha}_pass.txt; do
  [[ ! -e $arquivo ]] || { echo "Estado parcial em $arquivo. Preserve os arquivos e revise." >&2; exit 1; }
done
imagem=$(docker compose -f stacks/automation/mosquitto/compose.yml config --images)
docker pull "$imagem"
tmp=$(mktemp -d secrets/mosquitto/.novo-XXXXXXXX)
trap 'rm -rf -- "$tmp"' EXIT
for usuario in healthcheck ha; do
  openssl rand -hex 24 > "$tmp/${usuario}_pass.txt"
  printf '%s:%s\n' "$usuario" "$(cat "$tmp/${usuario}_pass.txt")" >> "$tmp/passwd"
done
docker run --rm --network none --user 0:0 --entrypoint mosquitto_passwd \
  -v "$PWD/$tmp:/gerar" "$imagem" -U /gerar/passwd
cat > "$tmp/acl" <<'ACL'
user healthcheck
topic read $SYS/broker/version
user ha
topic readwrite homeassistant/#
topic readwrite homelab/#
ACL
install -o 1883 -g 1883 -m 0600 "$tmp/passwd" "$tmp/acl" "$dir/"
install -o 1883 -g 1883 -m 0400 "$tmp/healthcheck_pass.txt" secrets/mosquitto/
install -m 0600 "$tmp/ha_pass.txt" secrets/mosquitto/
