# Inventário

Inventário do Home Server `homelab`. Valores reais; sem credenciais.

## Hardware

| Componente | Detalhe |
|------------|---------|
| Equipamento | Notebook Samsung R430/R480/R440 |
| Firmware | 05UZ.M013.20100525.XW |
| CPU | Intel Core i3 M 380 @ 2.53 GHz (2C/4T) |
| RAM | ~8 GB (7.930.220 kB / 7,6 GiB) |
| SSD sistema | ~111,8 GB (KEEPDATA 120 GB), LUKS+LVM, ext4 ~105 GB |
| HDD gravações | 1 TB WDC WD10SPZX (UUID `204f585b-…`), ext4 `LIGHTNVR-REC` |
| UUID HDD | `204f585b-3f1d-4a77-b7fc-796ca8b1792c` (montagem por UUID) |
| NIC | Marvell 88E8040 Fast Ethernet (100 Mbps) `enp6s0` |
| WiFi | Broadcom BCM4313 `wlp2s0b1` (DOWN, não usada) |
| MAC | `e8:11:32:46:f2:c2` |

## Sistema

| Item | Valor |
|------|-------|
| SO | Debian GNU/Linux 13 (trixie) 13.8 |
| Kernel | `6.12.122+deb13-amd64` em uso (atualizado; **sem reboot pendente**) |
| Hostname / FQDN | `homelab` / `homelab.home.arpa` |
| IP / Gateway | `192.168.18.254/24` **fixo** (`inet static`) / `192.168.18.1` |
| DNS host | `94.140.14.14`, `94.140.15.15` (ifupdown `post-up`) |
| DNS LAN | AdGuard Home `192.168.18.254:53` |
| Firewall | nftables, INPUT policy drop (`homelab-firewall`) |
| SSH | porta 22, `PermitRootLogin yes` por senha (ADR-037 revertida em 2026-12-29; F-01 aberto), `PasswordAuthentication yes`; chaves Ed25519 instaladas para `root` e `andreljp` |
| Console local | X.Org 1.21.1.16 + Fluxbox 1.3.7 + Chromium 156 (quiosque; sem display manager) |

## Docker

| Item | Valor |
|------|-------|
| Engine | 29.10.2 |
| Compose | v5.8.1 |
| Buildx | v0.39.1 |
| containerd | 2.4.3 |
| Root Dir | `/var/lib/docker` |
| Storage driver | `overlay2` |
| Cgroup | v2 |
| Logging | `json-file` (10m × 3) |
| Redes | `proxy` 172.18.0.0/16; `automation` 172.19.0.0/16; `dooria-net` 172.28.0.0/24 (DoorIA); `nasnet-routers` 172.31.0.0/24 (Nasnet) |

## Containers (19/19)

| Nome | Imagem | Rede / IP | Portas host | Status |
|------|--------|-----------|-------------|--------|
| traefik | `traefik:v3.7.13@sha256:24841fe2…` (3.7.13) | proxy / .2 | 80, 443 | ATIVO |
| adguard | `adguard/adguardhome@sha256:bf07bd1f…` (v1.0.2, pinado) | proxy / dinâmico | 53/tcp+udp | ATIVO (Pi-hole parado p/ rollback) |
| painel-traefik | `nginx` (digest fixado) | proxy / dinâmico | via Traefik | ATIVO |
| homeassistant | `homeassistant/home-assistant:2026.9.4` | proxy .8; automation .2 | via Traefik | ATIVO |
| mosquitto | `eclipse-mosquitto:2.1.2-alpine` | automation / .3 | — (interna) | ATIVO |
| esphome | `ghcr.io/esphome/esphome:2026.9.1` | proxy / .3 | via Traefik | ATIVO |
| homepage | `ghcr.io/gethomepage/homepage:v2.4.0` | proxy / .4 | via Traefik | ATIVO |
| uptime-kuma | `louislam/uptime-kuma:2.5.5` | proxy / .5 | via Traefik | ATIVO |
| mikrodash | `ghcr.io/secops-7/mikrodash:0.8.82@sha256:e67f3e33…` (pinado) | proxy / dinâmico | via Traefik | ATIVO |
| nasnet-panel | `ghcr.io/nasnet-community/nasnet-panel:1.4.1@sha256:d027212d…` (pinado) | proxy + nasnet-routers / .2 | via Traefik | ATIVO |
| nasnet-proxy-sevila | `alpine/socat:1.8.1.3@sha256:71131702…` (pinado) | nasnet-routers / .11 | — (interna) | ATIVO |
| nasnet-proxy-anjo | `alpine/socat:1.8.1.3@sha256:71131702…` (pinado) | nasnet-routers / .12 | — (interna) | ATIVO |
| nasnet-proxy-sfo | `alpine/socat:1.8.1.3@sha256:71131702…` (pinado) | nasnet-routers / .13 | — (interna) | ATIVO |
| lightnvr | `ghcr.io/opensensor/lightnvr@sha256:427a7d21…` (0.52.0, pinado) | proxy / .7 | 8556/tcp+udp (WebRTC) | ATIVO |
| cloudreve | `cloudreve/cloudreve@sha256:5c6c5baf…` (4.19.1, pinado) | proxy / dinâmico | via Traefik | ATIVO |
| dooria-postgres | `postgres:16-alpine@sha256:721873c3…` (pinado) | dooria-net | — (interna) | ATIVO (produção web; HW simulado) |
| dooria-app | `dooria-app:homolog` (build `/opt/dooria`) | dooria-net + proxy | via Traefik | ATIVO (produção web; HW simulado) |
| dooria-asterisk | `andrius/asterisk:20-alpine@sha256:6a016b13…` (pinado) | dooria-net | 5060/udp, 10000-10100/udp, 8089/tcp | ATIVO |
| dooria-go2rtc | `alexxit/go2rtc:1.9.4@sha256:61b8f04e…` | dooria-net | 8555/tcp+udp | ATIVO |

> Os containers `dooria-*` foram adicionados em **2026-10-09** (stack
> `stacks/dooria/`). Perfil constatado em 2026-12-26: **produção web**
> (`NODE_ENV=production`, `DEPLOY_TARGET=production`) com
> `HARDWARE_MODE=simulated`; painel público em `https://sevilla.ai.slz.br`,
> SIP/RTP/WSS/go2rtc LAN-only. Detalhes em §32 de `HOME-SERVER.md`,
> ADR-027/ADR-034 e `stacks/dooria/README.md`.

> **Hardening:** todos os 19 usam `no-new-privileges:true` e `cap_drop: ALL`
> com `cap_add` mínimas por serviço (DoorIA desde 2026-10-09; ver ADR-027 e
> `SECURITY.md`).

> Os IPs de container são atribuídos **dinamicamente** pelo Docker e mudam
> quando um container é recriado (ordem de criação). Serviços e monitores
> devem referenciar-se pelos **nomes** (rede `proxy`/`automation`), não pelos
> IPs. Confirmar com `docker inspect -f
> '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' <container>`.

Imagens adicionais presentes: as do stack **DoorIA** (2026-10-09) —
`postgres:16-alpine` e `alexxit/go2rtc:1.9.4` e `andrius/asterisk:20-alpine`
(fixadas por digest) e a build local `dooria-app:homolog`; a do **MikroDash**
(2026-11-13, digest fixado); e as do **Nasnet Panel** e **socat** (2026-11-17,
digest fixado). Fora essas, somente as imagens base pré-existentes. Removidas em
2026-10-03: as de rollback `traefik:v3.6` e `caubequay00/lightnvr:latest`
(reaproveitáveis por `docker pull` se necessário) e, antes, o alias
`homeassistant:stable` (da `2026.9.4`), `caddy:latest`, `python:3.12-alpine`,
`alpine:3` e `alpine:3.20`.

Hardening (2026-10-03): todos os containers usam `no-new-privileges:true`
e `cap_drop: ALL`, com `cap_add` mínimas por serviço.

## Volumes persistentes (bind mounts)

| Container | Host | Container |
|-----------|------|-----------|
| traefik | `/opt/docker/data/traefik`; `/opt/docker/configs/traefik/dynamic`; `/opt/docker/stacks/traefik/traefik.yml`; `/opt/docker/certs/local`; `/opt/docker/logs/traefik`; `/var/run/docker.sock` (ro) | `/etc/traefik`; `/etc/traefik/dynamic`; `/etc/traefik/traefik.yml`; `/etc/traefik/certs`; `/var/log/traefik`; `/var/run/docker.sock` |
| adguard | `/opt/docker/data/adguard/conf`; `/opt/docker/data/adguard/work` | `/opt/adguardhome/conf`; `/opt/adguardhome/work` |
| pihole (legado) | `/opt/docker/data/pihole/config`; `/opt/docker/data/pihole/dnsmasq`; `/opt/docker/logs/pihole` | `/etc/pihole`; `/etc/dnsmasq.d`; `/var/log/pihole` |
| homeassistant | `/opt/docker/config/automation/homeassistant`; `/opt/docker/data/automation/homeassistant`; `/opt/docker/backups/homeassistant` | `/config`; `/data`; `/backups` |
| mosquitto | `/opt/docker/config/automation/mosquitto` (ro); `/opt/docker/data/automation/mosquitto/{data,log}`; `/opt/docker/secrets/mosquitto/healthcheck_pass.txt` | `/mosquitto/config`; `/mosquitto/data`; `/mosquitto/log`; `/mosquitto/secrets/healthcheck_pass` |
| esphome | `/opt/docker/data/automation/esphome` | `/config` |
| homepage | `/opt/docker/config/management/homepage`; `/var/run/docker.sock` (ro) | `/app/config`; `/var/run/docker.sock` |
| uptime-kuma | `/opt/docker/data/management/uptime-kuma` | `/app/data` |
| mikrodash | `/opt/docker/data/management/mikrodash` | `/data` |
| nasnet-panel | `/opt/docker/data/management/nasnet-panel` | `/data` |
| lightnvr | `/opt/docker/data/lightnvr/etc-lightnvr`; `/opt/docker/data/lightnvr/var-log`; `/opt/docker/data/lightnvr/var-lib/lightnvr/data`; `/opt/lightnvr-recordings` | `/etc/lightnvr`; `/var/log/lightnvr`; `/var/lib/lightnvr/data`; `/var/lib/lightnvr/data/recordings` |
| dooria-postgres | `/opt/docker/data/dooria/postgres`; `/opt/dooria/src/db/init.sql` (ro) | `/var/lib/postgresql/data`; `/docker-entrypoint-initdb.d/01-init.sql` |
| dooria-app | `/etc/localtime` (ro) | `/etc/localtime` |
| dooria-asterisk | `/opt/docker/stacks/dooria/config/asterisk/*` (ro, inclui entrypoint que gera `pjsip.conf`/`manager.conf`) | `/etc/asterisk/*` |
| dooria-go2rtc | `/opt/docker/stacks/dooria/config/go2rtc/go2rtc.yaml` (ro) | `/config/go2rtc.yaml` |

## Dispositivos

### Câmeras (rede IP)

Cadastro atual do LightNVR (2026-11-26), nomes `cam-<último octeto>`:

| Nome | IP | Resolução | Estado |
|------|----|-----------|--------|
| cam-12 | 192.168.18.12 | 1080p15 h264 (Hik) | ATIVO |
| cam-13 | 192.168.18.13 | 1080p15 h264 (Hik) | ATIVO |
| cam-14 | 192.168.18.14 | 1080p15 h264 (Hik) | ATIVO |
| cam-15 | 192.168.18.15 | 1080p15 h264 (Hik) | ATIVO |
| cam-16 | 192.168.18.16 | — | DESABILITADA (offline físico) |
| cam-17 | 192.168.18.17 | 1080p15 h264 (Hik) | ATIVO |
| cam-18 | 192.168.18.18 | 1080p15 h264 (Hik) | ATIVO |
| cam-19 | 192.168.18.19 | 1080p15 h264 (Hik) | ATIVO |
| cam-22 | 192.168.18.22 | 1080p15 h264 (Hik) | ATIVO |
| cam-26 | 192.168.18.26 | 1080p15 h264 (Hik) | ATIVO |
| cam-98 | 192.168.18.98 | 640x480 20fps h264 (XPE) | ATIVO |
| cam-99 | 192.168.18.99 | 1080p30 h264 (BVR) | ATIVO; sem tile |
| cam-108 | 192.168.18.119 | 1080p20 h264 + AAC (Mibo) | ATIVO; com tile e áudio (era `.108`; reserva DHCP) |

**HD USB externo ausente desde pelo menos 2026-12-27 → modo monitor-only (`record=0`), sem gravação**; **11 com tile**; 11 câmeras com substream para preview
(`Channels/102` nas Hikvision, `subtype=1` na Mibo). A Axis `.10` não está
cadastrada.

### ESP

Nenhum dispositivo ESP32/ESP8266 real (NÃO IMPLEMENTADO). Busca mDNS = 0.

## Console local

| Item | Valor |
|------|-------|
| X.Org | 1.21.1.16 (driver `xserver-xorg-video-intel`) |
| WM | Fluxbox 1.3.7 (sem display manager) |
| Navegador | Chromium 156.0.8078.159 (kiosk, software rendering) |
| Resolução | 1366×768 |
| Sessão | `~/.xinitrc` → `~/.fluxbox/startup` |
| Launcher | `/usr/local/bin/homelab-kiosk` (755) |
| Perfis de tela | `/usr/local/bin/homelab-display` + symlinks (rotação/monitor) |
| Destino | `https://home.home.arpa` (Homepage) |
| CA local | `/usr/local/share/ca-certificates/home.arpa.crt` |
| Perfil | `/home/andreljp/.config/chromium-kiosk` |
| Energia | suspensão/hibernação mascaradas (`logind` + targets) |

## Timers / cron

| Unidade | Frequência | Função |
|---------|-----------|--------|
| `homelab-health.timer` | 5 min | `alert-engine.sh` |
| `lightnvr-storage-guard.timer` | 2 min | Guard do HDD NVR |
| `/etc/cron.d/backup-homeassistant` | diário 04:23 | Backup HA |
| `/etc/cron.d/backup-mosquitto` | diário 04:23 | Backup Mosquitto |
| `/etc/cron.d/backup-esphome` | diário 04:33 | Backup ESPHome |
| `/etc/cron.d/backup-uptime-kuma` | diário 04:43 | Backup Uptime Kuma |
| `lightnvr-db-snapshot.timer` | diário 05:29 | Snapshot consistente do `lightnvr.db` |
| `mikrodash-db-snapshot.timer` | diário 05:31 | Snapshot online do SQLite do MikroDash |
| `dooria-db-snapshot.timer` | diário 05:33 | Snapshot consistente do Postgres do DoorIA |
| `backup-restic.timer` | diário 05:37 | Backup local cifrado (restic) |

`/opt/scripts/backup-home-server.sh` existe mas **NÃO está agendado**.
