# Inventário de serviços — Home Lab

Inventário consolidado do estado em operação (Etapa 30.1). Atualização manual
ao mudar qualquer serviço — nunca confiar no "visto por último".

## Containers (19/19 `healthy`)

| Container | Imagem (fixada) | Rede | Função | URL |
|---|---|---|---|---|
| `traefik` | `traefik:v3.7.13` (digest fixado) | `proxy` | proxy reverso + TLS `*.home.arpa` | `https://traefik.home.arpa` (painel, basicAuth) |
| `adguard` | `adguard/adguardhome` (digest fixado) | `proxy` | DNS + ad-block | `https://adguard.home.arpa` |
| `lightnvr` | `ghcr.io/opensensor/lightnvr` (digest fixado, 0.52.0) | `proxy` | NVR / CFTV | `https://nvr.home.arpa` |
| `homepage` | `ghcr.io/gethomepage/homepage:v2.4.0` | `proxy` | painel central | `https://home.home.arpa` |
| `uptime-kuma` | `louislam/uptime-kuma:2.5.5` | `proxy` | monitor de disponibilidade | `https://uptime.home.arpa` |
| `cloudreve` | `cloudreve/cloudreve:4.19.1` (digest fixado) | `proxy` | armazenamento em nuvem pessoal (SQLite) | `https://drive.home.arpa` |
| `mikrodash` | `ghcr.io/secops-7/mikrodash:0.8.82` (digest fixado) | `proxy` | gestão/monitoramento de RouterOS 7 | `https://mikrodash.home.arpa` (auth própria) |
| `nasnet-panel` | `ghcr.io/nasnet-community/nasnet-panel:1.4.1` (digest fixado) | `proxy` + `nasnet-routers` | painel de consulta RouterOS 7 (read-only) | `https://nasnet.home.arpa` (sem login; allowlist) |
| `nasnet-proxy-sevila` | `alpine/socat:1.8.1.3` (digest fixado) | `nasnet-routers` | proxy TLS do `RB-Sevila` | — (interna) |
| `nasnet-proxy-anjo` | `alpine/socat:1.8.1.3` (digest fixado) | `nasnet-routers` | proxy TLS do `RB-Anjo` | — (interna) |
| `nasnet-proxy-sfo` | `alpine/socat:1.8.1.3` (digest fixado) | `nasnet-routers` | proxy TLS do `RB-SFO-Enlace` | — (interna) |
| `homeassistant` | `homeassistant/home-assistant:2026.9.4` | `proxy` | automação residencial | `https://ha.home.arpa` |
| `esphome` | `ghcr.io/esphome/esphome:2026.9.1` | `proxy` | device builder (firmware ESP) | `https://esphome.home.arpa` |
| `mosquitto` | `eclipse-mosquitto:2.1.2-alpine` | `automation` | broker MQTT (somente interno) | — (sem URL) |
| `painel-traefik` | `nginx` (digest fixado) | `proxy` | UI de status do Traefik | `https://traefik.home.arpa/status` (via `painel-traefik`) |
| `dooria-postgres` | `postgres:16-alpine` (digest fixado) | `dooria-net` | banco do DoorIA (Drizzle) | — (interno) |
| `dooria-app` | `dooria-app:homolog` (build local) | `dooria-net` + `proxy` | app/painel do porteiro | `https://portaria.home.arpa` e `https://sevilla.ai.slz.br` |
| `dooria-asterisk` | `andrius/asterisk:20-alpine` (digest fixado) | `dooria-net` | SIP/PJSIP (ramais, totem) | IP interno (SIP `5060/udp` na LAN) |
| `dooria-go2rtc` | `alexxit/go2rtc:1.9.4` (digest fixado) | `dooria-net` | vídeo/WebRTC do interfone | `8555/tcp+udp` (LAN) |

> **Regra:** imagens críticas usam digest fixado (AdGuard Home, LightNVR, Traefik,
> Postgres/Asterisk/go2rtc do DoorIA); as demais usam tag exata. Nada usa
> `latest` cego.
>
> Os containers `dooria-*` (2026-10-09) operam desde 2026-12-26 em **produção
> web** (`NODE_ENV=production`, `DEPLOY_TARGET=production`) com
> `HARDWARE_MODE=simulated` e painel público em `https://sevilla.ai.slz.br`;
> SIP/RTP/WSS/go2rtc seguem LAN-only. Ver `HOME-SERVER.md` §32, ADR-027/ADR-034
> e `stacks/dooria/README.md`.

## Componentes do host (fora do Docker)

- **Sistema:** Debian 13 (trixie) 13.8, kernel `6.12.122+deb13-amd64`
  (atualizado; sem reboot pendente).
- **X11/console:** X.Org 1.21, Fluxbox, Chromium em kiosk (perfil de vídeo
  `extend` do monitor), autologin TTY1.
- **Firewall:** `homelab-firewall.service` (nftables) + script
  `/opt/docker/scripts/firewall.sh`.
- **Backups (cron):** HA/Mosquitto 04:23, ESPHome 04:33, Uptime Kuma 04:43,
  sistema 04:53 (`/etc/cron.d/backup-*`).
- **Snapshots consistentes:** LightNVR 05:29, MikroDash 05:31, DoorIA 05:33,
  Cloudreve 05:35; restic local diário 05:37.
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
| `nasnet-routers` | rede interna do Nasnet (`172.31.0.0/24`, bridge) — proxies socat para `8729` |

## Volumes / binds mais sensíveis

| Host | Montado em |
|---|---|
| `/opt/docker/data/lightnvr/etc-lightnvr` + `var-lib` | config/estado do NVR; **HD externo ausente desde 2026-12-27** (`/opt/lightnvr-recordings`, UUID `204f585b-…`) → modo monitor-only (`record=0`), ver Auditoria 2026-12-28 F-04 |
| `/opt/docker/config/automation/homeassistant` | `/config` do HA |
| `/opt/docker/config/automation/mosquitto` | config do broker |
| `/opt/docker/data/automation/esphome` | `/config` do ESPHome |
| `/opt/docker/data/management/mikrodash` | `/data` do MikroDash (`.secret`, `users.json`, `settings.json`, `routers.json`, `mikrodash.db`) |
| `/opt/docker/data/cloudreve` | `/cloudreve/data` do Cloudreve (`cloudreve.db`, `conf.ini`, `uploads/`) |
| `/opt/docker/data/management/nasnet-panel` | `/data` do Nasnet (cache SQLite por RB; 700 `65534:65534`) |
| `/opt/docker/data/dooria/postgres` | dados do Postgres do DoorIA |

## Segredos — fora do Git

- `/opt/docker/secrets/` (modalidade 600/700) — credenciais de serviços.
- `/opt/docker/secrets/dooria/app.env` (600) — credenciais do stack DoorIA
  (Postgres, AMI/SIP, admin inicial, placeholders XPE/CONDO). As senhas internas
  de SIP/AMI são geradas em runtime pelo entrypoint do Asterisk.
- `/opt/docker/secrets/mikrodash/admin.txt` (600) — linhas `username=` e
  `password=` do admin do MikroDash. O `/data/.secret` do MikroDash cifra as senhas
  RouterOS e também é crítico para backup.
- `/opt/docker/secrets/nasnet/readonly.txt` (600; diretório 700) — credenciais
  `nasnet` read-only por RB, usadas no Basic Auth do Nasnet Panel.
- `/opt/docker/secrets/mibo/access_key.txt` e `username.txt` (600; diretório
  700) — credencial RTSP/ONVIF da câmera Intelbras Mibo `192.168.18.119`
  (era `.108`; reserva DHCP estática).
- `.htpasswd` (basicAuth Traefik), `passwd`/`acl` do Mosquitto,
  `secrets.yaml` do ESPHome e do HA, certificado/ chaves em `certs/local/`,
  `acme.json`, `data/`, `logs/`, `backups/` (tarballs).

## Monitoramento (Uptime Kuma)

Ver `docs/services/uptime-kuma.md`.