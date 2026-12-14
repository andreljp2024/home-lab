#!/usr/bin/env bash
# Somente no filesystem efêmero do job, sem acesso ao Docker do host.
set -euo pipefail
[[ -f /.dockerenv && ! -e /var/run/docker.sock && ! -e /opt/docker ]]
mkdir /opt/docker
cd /opt/docker
tar -xf -
bash instalacao/debian.sh --plano
bash instalacao/pacotes.sh
git init -q
git add .
docker compose version
bash tests/validar-compose.sh
bash tests/instalacao-compose.sh
python3 -B instalacao/gerar.py
python3 -B instalacao/gerar.py
python3 -B instalacao/lan.py
python3 stacks/adguardhome/preparar.py --novo --conferir
python3 -m unittest discover -s tests -p test_instalacao.py
git check-ignore secrets/gateway.env data/adguardhome/conf/AdGuardHome.yaml certs/local/home.arpa.key
git add -A
if git ls-files | grep -E '^(secrets/|data/|certs/)|[.]htpasswd$'; then exit 1; fi
