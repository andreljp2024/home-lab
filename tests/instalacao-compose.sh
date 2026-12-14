#!/usr/bin/env bash
set -euo pipefail
compose=(docker compose)
if [[ -n ${COMPOSE_BIN:-} ]]; then compose=("$COMPOSE_BIN"); fi
export GID_DOCKER=4321
conferir() {
  "${compose[@]}" -f "$1" -f "$2" config --format json | python3 -c '
import json,sys
servico, = json.load(sys.stdin)["services"].values()
if "group_add" in servico:
    assert list(map(str,servico["group_add"])) == ["4321"]
else:
    portas = {(p["host_ip"],str(p["published"]),p["protocol"]) for p in servico["ports"]}
    assert portas == {tuple(x.split("/")) for x in sys.argv[1:]}, portas
' "${@:3}"
}
conferir stacks/traefik/docker-compose.yml instalacao/traefik-local.yaml 127.0.0.1/443/tcp
conferir stacks/traefik/docker-compose.yml instalacao/traefik-lan.yaml 127.0.0.1/443/tcp 192.168.18.254/443/tcp
conferir stacks/adguardhome/docker-compose.yml instalacao/dns-local.yaml 127.0.0.1/53/tcp 127.0.0.1/53/udp
conferir stacks/management/homepage/compose.yaml instalacao/homepage.yaml
