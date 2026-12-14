#!/usr/bin/env bash
# Ativação inicial no Debian, com reversão das etapas iniciadas.
set -euo pipefail
umask 077
cd /opt/docker/stacks/epson
[[ $EUID == 0 && ${1:-} == --aplicar ]] || { echo 'Use como root com --aplicar'; exit 2; }
exec 9>/run/lock/homelab-epson.lock
flock -n 9 || { echo 'Outra ativação em andamento.' >&2; exit 1; }
[[ $(docker network inspect proxy --format '{{(index .IPAM.Config 0).Subnet}}') == 172.18.0.0/16 ]] ||
  { echo 'Rede proxy diferente do inventário. Revise access.conf.'; exit 1; }
ip -4 addr show | grep -F '192.168.18.254/24' >/dev/null
for arquivo in /etc/default/airsane /etc/airsane/access.conf /etc/cups/cupsd.conf; do
  [[ -f $arquivo && ! -L $arquivo ]] || { echo "Confira $arquivo" >&2; exit 1; }
done
systemctl is-active --quiet cups.service
systemctl is-active --quiet avahi-daemon.service
estado=$(systemctl show -p ActiveState --value airsaned.service)
habilitacao=$(systemctl show -p UnitFileState --value airsaned.service)
containers=$(docker ps -a --format '{{.Names}}')
pilha=$(docker compose ps -aq)
if [[ $estado != inactive || $habilitacao != disabled || -n $pilha ]] ||
   grep -Fxq scanservjs <<< "$containers" || lpstat -p Epson_L3110 >/dev/null 2>&1; then
  echo 'AirSane deve estar inativo e desabilitado. Confira também a fila e os containers existentes.' >&2
  exit 1
fi
bash fila.sh --verificar
docker compose config --quiet
docker compose pull scanservjs
copia=$(mktemp -d /var/backups/epson-XXXXXXXX)
echo "Configurações anteriores em $copia"
cp -a /etc/cups/cupsd.conf /etc/default/airsane /etc/airsane/access.conf "$copia/"
novo=$(mktemp /etc/cups/epson-XXXXXXXX)
air=0 painel=0 cups=0
finalizar() {
  local rc=$? falhou=0
  trap - EXIT
  trap '' INT TERM HUP
  set +e
  rm -f -- "$novo"
  if (( rc != 0 && air )); then
    echo 'Ativação interrompida. Revertendo as etapas iniciadas.' >&2
    if (( cups )); then
      cp -a "$copia/cupsd.conf" /etc/cups/cupsd.conf && systemctl restart cups || falhou=1
    fi
    if (( painel )); then
      docker compose rm -sf scanservjs || falhou=1
    fi
    if systemctl disable --now airsaned.service; then
      cp -a "$copia/airsane" /etc/default/airsane || falhou=1
      cp -a "$copia/access.conf" /etc/airsane/access.conf || falhou=1
    else
      falhou=1
    fi
    if (( falhou )); then echo "Reversão incompleta. Confira $copia" >&2; fi
    echo 'Confira a fila com lpstat -p Epson_L3110. Nenhuma fila foi removida automaticamente.' >&2
  fi
  exit "$rc"
}
trap finalizar EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP
python3 preparar-cups.py /etc/cups/cupsd.conf > "$novo"
cupsd -t -c "$novo"
air=1
install -m 0644 access.conf /etc/airsane/access.conf
install -m 0644 airsane /etc/default/airsane
systemctl enable --now airsaned.service
for tentativa in {1..15}; do
  if curl -fsS --max-time 4 http://127.0.0.1:8090/eSCL/ScannerCapabilities 2>/dev/null | grep -i L3110 >/dev/null; then
    break
  fi
  if (( tentativa == 15 )); then echo 'L3110 ausente no AirSane.' >&2; exit 1; fi
  sleep 2
done
painel=1
docker compose up -d --wait --wait-timeout 150 scanservjs
docker compose exec -T scanservjs scanimage -L | grep -i 'airscan:.*L3110'
# A fila é o último passo. Não remover filas ou trabalhos durante a reversão.
cups=1
install -m 0640 -o root -g lp "$novo" /etc/cups/cupsd.conf
systemctl restart cups
bash fila.sh --aplicar
echo 'Scanner e fila reconhecidos. Faça os testes físicos do README.'
