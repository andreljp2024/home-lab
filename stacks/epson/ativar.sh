#!/usr/bin/env bash
# Ativação inicial em Debian com CUPS local. O operador instala os pacotes antes.
set -euo pipefail
umask 077
cd /opt/docker/stacks/epson
[[ $EUID == 0 && ${1:-} == --aplicar ]] || { echo 'Use como root com --aplicar'; exit 2; }
[[ $(docker network inspect proxy --format '{{(index .IPAM.Config 0).Subnet}}') == 172.18.0.0/16 ]] ||
  { echo 'Rede proxy diferente do inventário. Revise access.conf.'; exit 1; }
ip -4 addr show | grep -F '192.168.18.254/24' >/dev/null
[[ -f /etc/default/airsane && -f /etc/airsane/access.conf ]]
if systemctl is-active --quiet airsaned.service || lpstat -p Epson_L3110 >/dev/null 2>&1; then
  echo 'Instalação existente. Não será substituída.'
  exit 1
fi
bash fila.sh --verificar
docker compose config --quiet
docker compose pull scanservjs
copia=$(mktemp -d /var/backups/epson-XXXXXXXX)
echo "Configurações anteriores em $copia"
cp -a /etc/cups/cupsd.conf /etc/default/airsane /etc/airsane/access.conf "$copia/"
novo=$(mktemp /etc/cups/epson-XXXXXXXX)
trap 'rm -f -- "$novo"' EXIT
python3 preparar-cups.py /etc/cups/cupsd.conf > "$novo"
cupsd -t -c "$novo"
install -m 0644 access.conf /etc/airsane/access.conf
install -m 0644 airsane /etc/default/airsane
install -m 0640 -o root -g lp "$novo" /etc/cups/cupsd.conf
systemctl restart cups
bash fila.sh --aplicar
systemctl enable --now airsaned.service
for tentativa in {1..15}; do
  if curl -fsS --max-time 4 http://127.0.0.1:8090/eSCL/ScannerCapabilities 2>/dev/null | grep -i L3110 >/dev/null; then
    docker compose up -d --wait --wait-timeout 150
    docker compose exec -T scanservjs scanimage -L | grep -i 'airscan:.*L3110'
    echo 'Scanner reconhecido. Faça os testes físicos do README.'
    exit 0
  fi
  sleep 2
done
echo 'Não foi possível confirmar a L3110 em /eSCL. Consulte o procedimento de reversão.' >&2
exit 1
