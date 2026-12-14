#!/usr/bin/env bash
# Executar apenas no host de destino após revisar a configuração e o backup.
set -euo pipefail
cd "$(dirname "$0")"
[[ ${1:-} == --ativar || ${1:-} == --conferir ]] || { echo 'Uso: bash migrar.sh --conferir | --ativar' >&2; exit 2; }
for ferramenta in docker dig curl python3 flock; do command -v "$ferramenta" >/dev/null; done
exec 9>/run/lock/homelab-adguard.lock
flock -n 9 || { echo "Outra migração em andamento." >&2; exit 1; }
arquivo=/opt/docker/data/adguardhome/conf/AdGuardHome.yaml
[[ -s "$arquivo" ]]
[[ $(docker inspect -f '{{.State.Running}}' pihole) == true ]]
if docker inspect adguardhome >/dev/null 2>&1; then
  estado=$(docker inspect -f '{{.State.Status}}' adguardhome)
  id=$(docker inspect -f '{{.Id}}' adguardhome)
  proprio=$(docker compose ps --all --quiet adguardhome)
  if [[ "$estado" != exited || -z "$proprio" || "$id" != "$proprio" ]]; then
    echo 'Container ativo ou alheio ao stack. Troca cancelada.' >&2
    exit 1
  fi
  echo 'Retomando tentativa anterior com o container parado deste stack.'
fi
python3 preparar.py --importar /opt/docker/data/pihole/config/pihole.toml --conferir
dns_anterior() {
  for modo in +tcp +notcp; do
    dig +short +tries=1 +time=2 "$modo" @192.168.18.254 home.home.arpa A |
      grep -Fxq 192.168.18.254 || return 1
  done
}
dns_anterior || { echo 'DNS anterior indisponível. Troca cancelada.' >&2; exit 1; }
docker network inspect proxy >/dev/null
docker compose config --quiet
docker compose pull adguardhome
docker compose run --rm --no-deps --entrypoint /opt/adguardhome/AdGuardHome adguardhome \
  --check-config -c /opt/adguardhome/conf/AdGuardHome.yaml -w /opt/adguardhome/work
if [[ $1 == --conferir ]]; then
  echo 'Pré-verificação concluída. Pi-hole permanece ativo.'
  exit 0
fi
reverter() {
  trap - EXIT INT TERM
  echo 'Falha na troca. Restaurando Pi-hole.' >&2
  docker compose stop adguardhome || true
  if docker start pihole; then
    for tentativa in {1..10}; do
      if dns_anterior; then
        echo 'Pi-hole voltou a resolver home.home.arpa por TCP e UDP.' >&2
        exit 1
      fi
      sleep 2
    done
  fi
  echo 'ATENÇÃO: recuperação do DNS não confirmada. Verifique o host.' >&2
  exit 1
}
trap reverter EXIT
trap 'exit 1' INT TERM
docker stop pihole
docker compose up -d --wait --wait-timeout 120 adguardhome
for ip in 127.0.0.1 192.168.18.254; do
  for modo in +tcp +notcp; do
    for host in {homelab,ha,nvr,adguard,traefik,esphome,home,uptime,mikrodash,nasnet,drive,portaria,print,scanner}.home.arpa {traefik,adguard}.homelab.local; do
      dig +short +tries=1 +time=3 "$modo" "@$ip" "$host" A | grep -Fxq 192.168.18.254
    done
  done
done
dig +short +tries=2 +time=5 @192.168.18.254 example.org A | grep -Eq '^[0-9]+\.'
curl -kfsS --max-time 5 --retry 4 --retry-all-errors --resolve adguard.home.arpa:443:127.0.0.1 \
  https://adguard.home.arpa/login.html -o /dev/null
trap - EXIT INT TERM
echo 'AdGuard Home ativo. Pi-hole preservado e parado. Valide o certificado e o acesso de um cliente LAN.'
