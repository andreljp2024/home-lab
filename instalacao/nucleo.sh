# Funções comuns do instalador e do ensaio em máquina descartável.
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
iniciar_local() {
    subir stacks/traefik/painel/docker-compose.yml
    subir stacks/management/homepage/compose.yaml -f instalacao/homepage.yaml
    subir stacks/management/uptime-kuma/compose.yaml
    borda local
}
