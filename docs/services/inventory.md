# Inventário de serviços — Home Lab

Inventário consolidado do estado em operação (Etapa 30.1). Atualização manual
ao mudar qualquer serviço — nunca confiar no "visto por último".

## Containers (13/13 `healthy`)

| Container | Imagem (fixada) | Rede | Função | URL |
|---|---|---|---|---|
| `traefik` | `traefik:v3.7.13` (digest fixado) | `proxy` | proxy reverso + TLS `*.home.arpa` | `https://traefik.home.arpa` (painel, basicAuth) |
| `pihole` | `pihole/pihole` (digest fixado) | `proxy` | DNS + ad-block | `https://pihole.home.arpa` |
| `lightnvr` | `ghcr.io/opensensor/lightnvr` (digest fixado, 0.42.9) | `proxy` | NVR / CFTV | `https://nvr.home.arpa` |
| `homepage` | `ghcr.io/gethomepage/homepage:v2.4.0` | `proxy` | painel central | `https://home.home.arpa` |
| `uptime-kuma` | `louislam/uptime-kuma:2.5.5` | `proxy` | monitor de disponibilidade | `https://uptime.home.arpa` |
| `homeassistant` | `homeassistant/home-assistant:2026.9.4` | `proxy` | automação residencial | `https://ha.home.arpa` |
| `esphome` | `ghcr.io/esphome/esphome:2026.9.1` | `proxy` | device builder (firmware ESP) | `https://esphome.home.arpa` |
| `mosquitto` | `eclipse-mosquitto:2.1.2-alpine` | `automation` | broker MQTT (somente interno) | — (sem URL) |
| `painel-traefik` | `nginx` | `proxy` | UI de status do Traefik | `https://traefik.home.arpa/status` (via `painel-traefik`) |
| `dooria-postgres` | `postgres:16-alpine` (digest fixado) | `dooria-net` | banco do DoorIA (Drizzle) | — (interno) |
| `dooria-app` | `dooria-app:homolog` (build local) | `dooria-net` + `proxy` | app/painel do porteiro | `https://portaria.home.arpa` |
| `dooria-asterisk` | `andrius/asterisk:20-alpine` (digest fixado) | `dooria-net` | SIP/PJSIP (ramais, totem) | IP interno (SIP `5060/udp` na LAN) |
| `dooria-go2rtc` | `alexxit/go2rtc:1.9.4` (digest fixado) | `dooria-net` | vídeo/WebRTC do interfone | `8555/tcp+udp` (LAN) |

> **Regra:** imagens críticas usam digest fixado (Pi-hole, LightNVR, Traefik,
> Postgres/Asterisk/go2rtc do DoorIA); as demais usam tag exata. Nada usa
> `latest` cego.
>
> Os containers `dooria-*` (2026-10-09) operam em **perfil homologação** —
> ver `HOME-SERVER.md` §32, ADR-027 e `stacks/dooria/README.md`.

## Componentes do host (fora do Docker)

- **Sistema:** Debian 13 (trixie), kernel `6.12.111+deb13-amd64`.
- **X11/console:** X.Org 1.21, Fluxbox, Chromium em kiosk (perfil de vídeo
  `extend` do monitor), autologin TTY1.
- **Firewall:** `homelab-firewall.service` (nftables) + script
  `/opt/docker/scripts/firewall.sh`.
- **Backups (cron):** HA/Mosquitto 04:23, ESPHome 04:33, Uptime Kuma 04:43,
  sistema 04:53 (`/etc/cron.d/backup-*`).
- **Monitoramento:** `monitoring/health-check.sh` por `homelab-health.timer`
  (5 min) + `alert-engine.sh`; guard de storage do NVR
  (`lightnvr-storage-guard.timer`).
- **Rede:** `192.168.18.254/24` (interface `enp6s0`, gateway `192.168.18.1`).

## Redes Docker externas

| Rede | Propósito |
|---|---|
| `proxy` | tráfego web via Traefik (todos os serviços web) |
| `automation` | Mosquitto/MQTT — isolada do Traefik |
| `dooria-net` | rede interna do stack DoorIA (`172.28.0.0/24`, bridge) |

## Volumes / binds mais sensíveis

| Host | Montado em |
|---|---|
| `/opt/docker/data/lightnvr/etc-lightnvr` + `var-lib` | gravações NVR no HD externo (`/opt/lightnvr-recordings`, UUID `204f585b-…`) |
| `/opt/docker/config/automation/homeassistant` | `/config` do HA |
| `/opt/docker/config/automation/mosquitto` | config do broker |
| `/opt/docker/data/automation/esphome` | `/config` do ESPHome |
| `/opt/docker/data/dooria/postgres` | dados do Postgres do DoorIA |

## Segredos — fora do Git

- `/opt/docker/secrets/` (modalidade 600/700) — credenciais de serviços.
- `/opt/docker/secrets/dooria/app.env` (600) — credenciais do stack DoorIA
  (Postgres, AMI/SIP, admin inicial, placeholders XPE/CONDO). As senhas internas
  de SIP/AMI são geradas em runtime pelo entrypoint do Asterisk.
- `.htpasswd` (basicAuth Traefik), `passwd`/`acl` do Mosquitto,
  `secrets.yaml` do ESPHome e do HA, certificado/ chaves em `certs/local/`,
  `acme.json`, `data/`, `logs/`, `backups/` (tarballs).

## Monitoramento (Uptime Kuma)

Ver `docs/services/uptime-kuma.md`.