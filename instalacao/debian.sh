#!/usr/bin/env bash
# Orquestrador de instalação nova. Não usar para atualizar o servidor antigo.
set -euo pipefail
cd "$(dirname "$0")/.."
modo=${1:---plano}
erro() { echo "PENDENTE — $*" >&2; exit 1; }
case "$modo" in
  --plano|--preparar|--iniciar|--verificar|--lan|--local|--automacao|--arquivos) ;;
  *) erro "Opção inválida. Consulte INSTALACAO.md." ;;
esac
. /etc/os-release
[[ $ID == debian && $VERSION_ID == 13 && $(uname -m) == x86_64 ]] || erro 'Requer Debian 13 amd64.'
if [[ $modo == --plano ]]; then
  printf 'Sistema %s | raiz %s\n' "$PRETTY_NAME" "$PWD"
  df -h /opt
  if command -v ip >/dev/null; then ip -br -4 addr 2>/dev/null || echo "Interfaces indisponíveis neste ambiente."; fi
  if command -v ss >/dev/null; then ss -lntu 2>/dev/null | grep -E ':(53|443|3000|631|8090) ' || true; fi
  echo 'Plano somente leitura. Núcleo local, validação, módulos opcionais e LAN separada.'
  exit 0
fi
[[ $EUID == 0 && $(pwd -P) == /opt/docker && -d .git ]] || erro 'Use root no clone em /opt/docker.'
[[ -d /run/systemd/system ]] || erro 'O host precisa do systemd ativo.'
[[ $(stat -c %u .) == 0 ]] || erro 'Clone deve pertencer ao root.'
unset DOCKER_HOST DOCKER_CONTEXT COMPOSE_FILE COMPOSE_PROJECT_NAME
export DOCKER_HOST=unix:///var/run/docker.sock
exec 9>/run/lock/homelab-instalacao.lock
flock -n 9 || erro 'Instalação em andamento.'
estado=/var/lib/homelab-instalacao
if [[ $modo == --preparar ]]; then
  if [[ ! -e $estado/origem ]]; then
    for item in data secrets certs .env configs/traefik/dynamic/*.htpasswd /var/lib/docker /var/lib/containerd /run/docker.sock; do
      [[ ! -e $item && ! -L $item ]] || erro "Estado prévio em $item. Use REBUILD.md para recuperação."
    done
    git diff --quiet HEAD || erro 'Clone com mudanças locais.'
    [[ -z $(git ls-files --others --exclude-standard) ]] || erro 'Clone contém arquivos adicionais.'
    if command -v ip >/dev/null; then
      rotas=$(ip -4 route show)
      if grep -q '^172\.18\.' <<< "$rotas"; then erro 'Conflito de rede em 172.18.0.0/16.'; fi
    fi
    install -d -m 0700 "$estado"
    stat -c '%d:%i' .git > "$estado/origem"
  fi
fi
[[ -f $estado/origem && $(cat "$estado/origem") == "$(stat -c '%d:%i' .git)" ]] || erro 'Execute --preparar neste clone novo.'
if [[ $modo == --preparar ]]; then
  bash instalacao/pacotes.sh
  systemctl enable --now docker
  docker info >/dev/null
  docker compose version
  bash tests/validar-compose.sh
  /usr/bin/python3 -B instalacao/gerar.py
  if ! docker network inspect proxy >/dev/null 2>&1; then
    docker network create --driver bridge --subnet 172.18.0.0/16 --gateway 172.18.0.1 proxy
  fi
  touch "$estado/preparado"
fi
[[ -f $estado/preparado ]] || erro 'Preparação incompleta. Retome --preparar.'
[[ $(docker network inspect proxy -f '{{(index .IPAM.Config 0).Subnet}} {{(index .IPAM.Config 0).Gateway}}') == '172.18.0.0/16 172.18.0.1' ]] || erro 'Rede proxy divergente.'
GID_DOCKER=$(stat -c %g /var/run/docker.sock)
export GID_DOCKER
registrar() { printf '%s %s %s\n' "$(date -Is)" "$(git rev-parse --short HEAD)" "$1" >> "$estado/historico"; }
subir() {
  local base=$1
  shift
  docker compose -f "$base" "$@" config --quiet
  docker compose -f "$base" "$@" up -d --wait --wait-timeout 240
  registrar "$base"
}
verificar() {
  local nome host
  for nome in traefik painel-traefik homepage adguardhome uptime-kuma; do
    [[ $(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$nome") =~ ^(healthy|running)$ ]] || return 1
  done
  for host in home.home.arpa traefik.homelab.local; do
    [[ $(curl --noproxy '*' --max-time 8 -sS --cacert certs/local/home.arpa.crt --resolve "$host:443:127.0.0.1" -o /dev/null -w '%{http_code}' "https://$host/") == 401 ]] || return 1
  done
  for nome in +tcp +notcp; do
    [[ $(dig "$nome" +tries=1 +time=3 +short @127.0.0.1 home.home.arpa A) == 192.168.18.254 ]] || return 1
  done
  echo 'Núcleo ativo. HTTPS protegido e DNS local TCP/UDP conferidos.'
}
borda() {
  if [[ $1 == lan ]]; then
    subir stacks/adguardhome/docker-compose.yml
  else
    subir stacks/adguardhome/docker-compose.yml -f instalacao/dns-local.yaml
  fi
  subir stacks/traefik/docker-compose.yml -f "instalacao/traefik-$1.yaml"
}
case "$modo" in
  --preparar) registrar preparado; echo 'Preparação concluída. Próxima etapa --iniciar.'; exit 0 ;;
  --iniciar)
    [[ ! -e $estado/lan ]] || erro 'LAN já habilitada. Use --verificar ou --local.'
    subir stacks/traefik/painel/docker-compose.yml
    subir stacks/management/homepage/compose.yaml -f instalacao/homepage.yaml
    subir stacks/management/uptime-kuma/compose.yaml
    borda local ;;
  --lan)
    [[ ${LIBERAR_LAN:-} == 192.168.18.0/24 ]] || erro 'Confira os pré-requisitos de LAN em INSTALACAO.md.'
    verificar || erro 'Núcleo local indisponível.'
    ip -o -4 addr show | grep -F ' 192.168.18.254/24 ' >/dev/null || erro 'IP da LAN ausente.'
    /usr/bin/python3 -B instalacao/lan.py
    recuperar() {
      local codigo=$?
      trap - EXIT
      if (( codigo != 0 )); then
        echo 'Falha na LAN. Tentando retornar ao modo local.' >&2
        borda local
        rm -f "$estado/lan"
      fi
      exit "$codigo"
    }
    trap recuperar EXIT
    borda lan
    touch "$estado/lan" ;;
  --local) borda local; rm -f "$estado/lan" ;;
  --automacao)
    [[ ! -e $estado/lan ]] || erro "Use --local antes de cadastrar administradores."
    verificar || erro 'Confira o núcleo.'
    bash instalacao/mqtt.sh
    subir stacks/automation/mosquitto/compose.yml
    subir stacks/automation/homeassistant/compose.yml
    subir stacks/automation/esphome/compose.yml ;;
  --arquivos)
    [[ ! -e $estado/lan ]] || erro "Use --local antes de cadastrar administradores."
    verificar || erro 'Confira o núcleo.'
    subir stacks/cloudreve/compose.yaml ;;
  --verificar) ;;
esac
for tentativa in {1..12}; do
  if verificar; then registrar "$modo"; exit 0; fi
  sleep 3
done
echo 'Falha na validação do núcleo.' >&2
false
