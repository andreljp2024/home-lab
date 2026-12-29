# Home Server — Enlace

Documento principal. Reflete o estado **real** do ambiente em 2026-11-13.
Legenda de status: **ATIVO**, **CONFIGURADO**, **TESTADO**, **PLANEJADO**,
**PENDENTE**, **NÃO IMPLEMENTADO**. Nenhum serviço planejado é descrito
como instalado. Índice completo em `README-DOCUMENTATION.md`.

---

## 1. Visão geral

O Home Server `homelab` é o nó central do projeto **Enlace**: hospeda, em
um único notebook reaproveitado, os serviços de infraestrutura local do
ecossistema — rede (DNS), borda (reverse proxy), CFTV (gravação de
câmeras) e automação residencial.

- Propósito: oferecer serviços locais confiáveis, com dados sob controle
  do próprio usuário, sem dependência de nuvem.
- Função no Enlace: ponto de encontro da LAN; o `LightNVR` é o serviço de
  maior valor (vigilância contínua) e deve operar **independentemente** do
  `Home Assistant`.
- Sistema operacional: Debian GNU/Linux 13 (trixie).
- Hardware: notebook Samsung R430/R480/R440 (ver §2).
- Arquitetura geral: RouterOS → LAN → Home Server → Docker → containers
  (§5); portas publicadas no host: 80/443/8082/8083 (Traefik), 53 (AdGuard Home),
  5060/udp, 8089/tcp, 8555/8556/tcp+udp e 10000-10100/udp (DoorIA/LightNVR),
  todas LAN-only. Status: **ATIVO / TESTADO**.
- Filosofia: baixo consumo e baixo overhead. Um host, um hipervisor de
  containers (Docker), sem stack pesada de observabilidade (§36).

## 2. Hardware

| Item | Valor real |
|------|------------|
| Fabricante/Modelo | SAMSUNG ELECTRONICS CO., LTD. R430/R480/R440 (laptop) |
| Firmware | 05UZ.M013.20100525.XW (2010-05-25) |
| CPU | Intel(R) Core(TM) i3 CPU M 380 @ 2.53 GHz |
| Núcleos/Threads | 2 núcleos / 4 threads (4 CPUs lógicas) |
| Frequência | máx. 2533 MHz, mín. 933 MHz |
| RAM | 7,6 GiB (~8 GB; MemTotal 7.930.220 kB) |
| SSD de sistema | ~111,8 GB (KEEPDATA 120 GB) com LUKS+LVM; raiz ext4 ~105 GB |
| HDD de gravações | 1 TB (WDC WD10SPZX, UUID `204f585b-…`), ext4, dedicado ao NVR |
| Rede cabeada | Marvell 88E8040 PCI-E **Fast Ethernet (100 Mbps)** — `enp6s0` |
| Rede sem fio | Broadcom BCM4313 802.11bgn — `wlp2s0b1` (DOWN) |
| Virtualização | Não utilizada (host físico único; sem Proxmox/VM) |

Limitações conhecidas: ver §27. Este equipamento **não** é um servidor de
alta capacidade.

## 3. Sistema operacional

- Distribuição: Debian GNU/Linux 13 (trixie), `DEBIAN_VERSION_FULL=13.8`.
- Kernel: `6.12.122+deb13-amd64` em uso (atualizado; **sem reboot pendente**).
- Hostname: `homelab`; FQDN `homelab.home.arpa`.
- Filesystem: ext4 sobre LVM sobre LUKS.
- Arranjo de disco: SSD de sistema → partição 5 LUKS (`homelab-vg`; mapper `sda5_crypt`, nome histórico) → LVM
  (`homelab--vg-root` ext4 em `/`; `homelab--vg-swap_1` swap).
- Swap: 5,7 GiB (`/dev/mapper/homelab--vg-swap_1`).
- Boot medido (Etapa 24): kernel 24,4 s + userspace 11,9 s = ~36 s.
- **Idioma/locale padrão: `pt_BR.UTF-8`** (`LANGUAGE=pt_BR:pt:en`, layout
  X11 `br`), definido em `/etc/default/locale`. **Política:** português do
  Brasil sempre que o serviço oferecer suporte ao idioma.

Não há senhas nem chaves neste documento.

## 4. Rede

| Parâmetro | Valor real |
|-----------|------------|
| Interface | `enp6s0` (100 Mbps, full duplex) |
| IP | `192.168.18.254/24` — **IP FIXO** (`iface enp6s0 inet static`), aplicado em 2026-10-03 |
| Gateway | `192.168.18.1` (RouterOS) |
| MAC | `e8:11:32:46:f2:c2` |
| DNS do host | `94.140.14.14`, `94.140.15.15` (AdGuard; gravado pelo `post-up` do ifupdown, pois não há `resolvconf`) |
| DNS da LAN | AdGuard Home em `192.168.18.254` (porta 53) |
| Domínio local | `home.arpa` (também `homelab.local` no Traefik) |
| VPN | ZeroTier 1.16.2 — `vpn_vps_enlace` (`10.87.66.73/24`) |

O IP é **fixo (`inet static`)**, definido em `/etc/network/interfaces` em
2026-10-03 (`address 192.168.18.254/24`, `gateway 192.168.18.1`). Antes
disso era DHCP e o endereço mudava (`.126` → `.125` no reboot de
2026-10-03). `/etc/resolv.conf` NÃO deve ser editado à mão de forma
avulsa: é gravado pelo `post-up` do ifupdown.

> **Ação no RouterOS:** excluir (ou reservar) `192.168.18.254` do pool
> DHCP, MAC `e8:11:32:46:f2:c2`, para evitar conflito com o IP fixo.
> Referências do próprio host a nomes `.home.arpa` continuam em
> `127.0.0.1` (console e `health-check`), independentes do IP. Os registros
> DNS locais foram atualizados para `.254`.

## 5. Arquitetura

```text
Internet
   |
RouterOS (gateway 192.168.18.1)
   |
LAN 192.168.18.0/24
   |
Home Server 192.168.18.254  (firewall nftables, INPUT policy drop)
   |
Docker (overlay2)
   |
   +-----------------------------+
   | Traefik    (rede proxy)     |  <-- 80/443 publicados (LAN)
   | AdGuard Home (rede proxy)   |  <-- 53 publicada (LAN)
   | Home Assistant (proxy+automation)
   | Mosquitto  (rede automation)|
   | ESPHome    (rede proxy)     |
   | Homepage   (rede proxy)     |
   | Uptime Kuma (rede proxy)    |
   | MikroDash  (rede proxy)     |
   | Nasnet     (proxy+routers)  |
   | LightNVR   (rede proxy)     |
   +-----------------------------+
              |
       (gravações) -> HDD 1 TB /opt/lightnvr-recordings
```

- VPN: **ZeroTier 1.16.2** ativo (rede privada `vpn_vps_enlace`, `10.87.66.73/24`; ADR-030); não é exposição WAN direta. Exceções públicas: web do DoorIA via `.70` (ADR-034) e Cloudflare Tunnel `home.ai.slz.br` (ADR-036).
- Traefik publica 80/443 (e 8082/8083 para acesso por IP na LAN); AdGuard Home
  publica 53. DoorIA/LightNVR publicam portas específicas (5060/udp,
  8089/tcp, 8555/8556 e 10000-10100/udp), todas LAN-only; os demais serviços
  são acessados via Traefik na rede `proxy`. Mosquitto NÃO passa pelo Traefik.
- Console local: o próprio host roda X.Org + Fluxbox + Chromium (modo
  quiosque) apontando para o Homepage em `https://home.home.arpa` no
  console físico (§30). Não faz parte da pilha Docker; usa o mesmo Traefik.

## 6. Documentação dos serviços

Cada serviço realmente instalado tem seção detalhada nos capítulos
seguintes (§7–§13) e nas tabelas de `SERVICES.md`/`INVENTORY.md`.

## 7. Traefik

- Função: reverse proxy de borda (HTTP/HTTPS) para os serviços internos.
- Status: **ATIVO / TESTADO**.
  - Container: `traefik` — imagem `traefik:v3.7.13` (v3.7.13; digest fixado), 195 MB.
- Rede `proxy` (bridge, `172.18.0.0/16`); IP `172.18.0.2`.
- Entrypoints: `web` (80) e `websecure` (443). Publica `80:80` e `443:443`.
- Hostnames roteados (labels/arquivos):
  - `ha.home.arpa` → Home Assistant
  - `esphome.home.arpa` → ESPHome (middleware `esphome-auth`, BasicAuth)
  - `nvr.home.arpa` → LightNVR
   - `adguard.home.arpa` → AdGuard Home; `pihole.home.arpa` e
     `pihole.homelab.local` seguem como aliases
   - `home.home.arpa` → Homepage (middleware `homepage-auth`, BasicAuth)
    - `uptime.home.arpa` → Uptime Kuma (auth própria do Kuma)
    - `mikrodash.home.arpa` → MikroDash (auth própria; sem BasicAuth)
    - `nasnet.home.arpa` → Nasnet Panel (sem login; allowlist LAN/VPN)
   - `traefik.homelab.local` → dashboard (serviço `api@internal`)
- Dashboard: exposto em `traefik.homelab.local` (não em
  `traefik.home.arpa`); protegido por BasicAuth (`traefik-auth` desde
  2026-10-03; apenas o hash bcrypt em
  `configs/traefik/dynamic/traefik-auth.htpasswd`, 600 — o arquivo em claro
  foi removido na Etapa 34).
- Autenticação: ESPHome, Homepage e dashboard do Traefik protegidos por
  BasicAuth (`secrets/traefik/{esphome,homepage}_pass.txt`, 600; dashboard do
  Traefik só com hash; htpasswds em `configs/traefik/dynamic/`). Uptime Kuma e
  MikroDash usam autenticação própria; no Kuma (`admin`; senha em
  `/root/.kuma-admin-pass`; **2FA desativado** em 2026-10-03 a pedido do
  operador). No MikroDash, admin/senha em `secrets/mikrodash/admin.txt` (600).
  O Nasnet **não tem login**: fica restrito por allowlist de IP e usa as
  credenciais RouterOS read-only (`nasnet`) em Basic Auth.
- Certificados: local autoassinado (`/opt/docker/certs/local`), TLS ≥1.2,
  `sniStrict`. Let's Encrypt só fará sentido com domínio público real.
- Configuração:
  - estática: `/opt/docker/stacks/traefik/traefik.yml`
  - dinâmica: `/opt/docker/configs/traefik/dynamic/` (`tls.yml`)
  - dados: `/opt/docker/data/traefik`
- Restart: `docker restart traefik`. Recuperação: `RECOVERY.md` §11.

> Traefik não deve ser exposto diretamente à Internet sem uma decisão
> arquitetural específica.

## 8. AdGuard Home

- Função: DNS local e bloqueio de anúncios.
- Status: **ATIVO / TESTADO** (substituiu o Pi-hole em 2026-12-15).
- Container: `adguard` — imagem `adguard/adguardhome:v1.0.2` (digest fixado),
  77,4 MB. O container `pihole` permanece **parado** para rollback.
- Rede `proxy` (aliases `adguard` e `pihole`). Publica `53/tcp` e `53/udp`
  (`0.0.0.0` e `[::]`); UI em `adguard.home.arpa` (aliases `pihole.*`).
- Upstream DNS: `94.140.14.14`, `94.140.15.15`, `1.1.1.1`, `8.8.8.8`;
  DNSSEC desligado (igual ao Pi-hole); PTR privado via `192.168.18.1`.
- DHCP desligado; query log/estatísticas ativos. UI/API com BasicAuth própria,
  usuário `admin`; senha em `/opt/docker/secrets/adguard/admin_pass.txt` (600).
- Registros locais: 29 rewrites em
  `data/adguard/conf/AdGuardHome.yaml` — `192.168.18.254` para `homelab`,
  `traefik`, `pihole`, `adguard`, `ha`, `nvr`, `esphome`, `home`, `uptime`,
  `portaria`, `mikrodash`, `nasnet` (`.home.arpa`), aliases `.homelab.local`
  e o IP de cada câmera. Editar pela UI/API; não à mão com o container rodando.
- Blocklist: StevenBlack; o filtro padrão do AdGuard foi desativado para manter
  o perfil de bloqueio do Pi-hole.
- Integração com RouterOS: **inalterada** — `/ip dns` e DHCP seguem com
  primário `192.168.18.254` e secundário público `94.140.14.14`.
  Pendente: **reservar/excluir `192.168.18.254` do pool DHCP** (manual).
- Diferença conhecida: o PTR de `192.168.18.254` não é sintetizado pelo
  AdGuard (o Pi-hole respondia `homelab.home.arpa`); resolução direta é
  equivalente.
- Verificar: `dig @192.168.18.254 google.com`; reiniciar:
  `docker restart adguard`; logs: `docker logs adguard`.
- Rollback documentado em `stacks/adguard/README.md`; backup da migração em
  `/root/pihole-adguard-migration-20261215/`.
- Não há credenciais neste documento.

## 9. VPN

**ATIVO / TESTADO (2026-11-11).** ZeroTier One **1.16.2** (repositório oficial
Debian trixie), serviço `zerotier-one` **enabled/active**; rede privada
**`vpn_vps_enlace`** (`3b19b3a716b4b8a4`), nó **`d2b56ded47`**, IP
**`10.87.66.73/24`**. `allowDefault=false` (não assume rota padrão),
`allowManaged=true`, `allowDNS=false`; rota gerenciada apenas
`10.87.66.0/24`. Firewall do host libera `9993/udp` e a sub-rede ZeroTier para
TCP `{22,53,80,443}`/UDP `53` (ADR-030). Sem port-forward/NAT para a WAN.
Validação: peers P2P diretos, ICMP/TCP para `10.87.66.15/.24/.173/.207`, TLS
`.24:443` (`CN=3dguard.test`); entrada ZT→22 e ZT→Traefik `200` (não-ZT→22
bloqueado, netns/veth). Segurança: rede **PRIVATE**; o controlador é
self-hosted no nó `3b19b3a716` (VPS `35.208.49.147`) — revisar
auto-authorize/membros nele, não no ZeroTier Central. Rollback em
`/root/zerotier-install-20261111/`.

## 10. LightNVR

- Função: CFTV — gravação contínua RTSP das câmeras.
- Status: **ATIVO / TESTADO**.
- Container: `lightnvr` — imagem `ghcr.io/opensensor/lightnvr@sha256:427a7d21…`
  (digest fixado; versão **0.52.0** desde 2026-12-26; antes `0.48.2` desde
  2026-11-26, `0.44.3` desde 2026-10-28 e `caubequay00/lightnvr` 0.34.5). Rede `proxy` (IP dinâmico).
  Portas internas: 8080 (web), 8554/8555 (RTSP/WebRTC); 1984 é loopback.
  Porta publicada: `8556/tcp+udp` (WebRTC). Acesso: `nvr.home.arpa`.
- Câmeras (13 cadastradas; HD USB externo ausente desde pelo menos 2026-12-27 → modo monitor-only, sem gravação; 11 com tile; `cam-16` desabilitada):

| Stream | IP | Resolução | Codec | FPS | Grava | Áudio | Estado |
|--------|----|-----------|-------|-----|-------|-------|--------|
| cam-12 | 192.168.18.12 | 1920x1080 | h264 | 15 | sim | não | ATIVO |
| cam-13 | 192.168.18.13 | 1920x1080 | h264 | 15 | sim | não | ATIVO |
| cam-14 | 192.168.18.14 | 1920x1080 | h264 | 15 | sim | não | ATIVO |
| cam-15 | 192.168.18.15 | 1920x1080 | h264 | 15 | sim | não | ATIVO |
| cam-16 | 192.168.18.16 | 0x0 | — | 0 | não | não | **DESABILITADA** |
| cam-17 | 192.168.18.17 | 1920x1080 | h264 | 15 | sim | não | ATIVO |
| cam-18 | 192.168.18.18 | 1920x1080 | h264 | 15 | sim | não | ATIVO |
| cam-19 | 192.168.18.19 | 1920x1080 | h264 | 15 | sim | não | ATIVO |
| cam-22 | 192.168.18.22 | 1920x1080 | h264 | 15 | sim | não | ATIVO |
| cam-26 | 192.168.18.26 | 1920x1080 | h264 | 15 | sim | não | ATIVO |
| cam-98 | 192.168.18.98 | 640x480 | h264 | 20 | sim | não | ATIVO (XPE) |
| cam-99 | 192.168.18.99 | 1920x1080 | h264 | 30 | sim | não | ATIVO (BVR; sem tile) |
| cam-108 | 192.168.18.119 | 1920x1080 | h264 | 20 | sim | sim | ATIVO (Mibo; era `.108`; reserva DHCP) |

> FPS/bitrate das Hikvision reduzidos em **2026-10-08** (30→15 fps, CBR
> 4096→2048 kbps, 1080p mantido) por ISAPI no canal 101; a cam-10 (Axis) não
> foi alterada (API sem bitrate/fps). Ver `stacks/lightnvr/README.md`.

### Firmware das câmeras (atualizado 2026-11-26)

| Família | Modelo | Câmeras | Firmware atual | Observação |
|---------|--------|---------|----------------|------------|
| Hikvision R6 | DS-2CD2142FWD-IS | `.13 .18 .22` | V5.5.82 build 190909 | EOL — última publicada |
| Hikvision G0E | DS-2CD1323G0E-I | `.12 .14 .15 .17 .19 .26` | V5.5.84 build 210104 | última aplicável ao hardware |
| Axis | P1435-LE | `.10` | 9.80.132 (Nov/2025) | LTS recente |
| Intelbras Mibo | iM3B-C | `.119` (era `.108`) | 2.800.00IB007.0.R build 2026-08-04 | ONVIF SOAP 400; cadastro via RTSP direto |

- **Não há atualização viável.** As R6 estão em **EOL** (já na última) e a Axis
  já roda LTS recente. Para as **G0E** existe `V5.7.x` oficial, mas o **piloto na
  cam-09** (`.26`) foi rejeitado pela câmera com **`badDevType`**
  (`0x60000010`, "device type mismatch") — **tanto** com a imagem **oficial**
  (`V5.7.21_240422`, CDN `assets.hikvision.com`) **quanto** com um espelho de
  terceiros. A causa **não** é a fonte, e sim a **revisão de hardware** (unit de
  2020, `firmwareVersionInfo B-R-E3S-0`; o datasheet lista
  `DS-2CD1323G0E-I(...)(C)`).
- A rejeição é **segura** (checagem de tipo antes de gravar): nada foi escrito e
  a cam-09 seguiu em V5.5.84, gravando normalmente. Detalhes, hashes e logs em
  `/root/firmware-cameras-20261008/` (`FINDINGS.txt`).

- RTSP principal: Hikvision `rtsp://<host>:554/Streaming/Channels/101`
  (cam-12..26); URLs de `cam-98` (XPE), `cam-99` (BVR) e `cam-108` (Mibo,
  `/cam/realmonitor?channel=1&subtype=0`) no `stacks/lightnvr/README.md`.
  A Axis `.10` não está cadastrada.
- **Substream (2026-11-26)**: `sub_stream_url` configurado nas **11** câmeras
  com tile (`Channels/102` nas Hikvision; Mibo `subtype=1`; Axis
  `?resolution=640x360`) — usado **apenas no preview da grade** do quiosque.
  `cam-99` não tem tile e `cam-16` está desabilitada. Gravação e fullscreen
  usam sempre a stream principal (ver `stacks/lightnvr/README.md`).
- Vídeo ao vivo (Live View): **WebRTC habilitado** (2026-11-09) na LAN, com
  candidato explícito `192.168.18.254:8556` persistido em
  `system_settings.go2rtc_config_override` e porta host `8556:8555/udp+tcp`
  (a 8555 é do `dooria-go2rtc`). A grade usa substreams
  (`/Streaming/Channels/102`, 640×360/480) e a stream principal fica para
  fullscreen/gravação. HLS/MSE seguem como fallback. Desde a **0.48.2** o
  go2rtc fica em loopback e todo o `/go2rtc/*` passa pelo proxy autenticado do
  LightNVR na 8080; não há mais rota Traefik direta para 1984. Ver ADR-029 e
  `stacks/lightnvr/README.md`.

- RTSP: `rtsp://<host>:554/Streaming/Channels/101` (TCP). ONVIF: descoberta
  por botão na UI (`[onvif] discovery_network = 192.168.18.0/24`;
  `POST /api/onvif/discovery/discover`). O scan periódico de fundo
  (`discovery_enabled = true`) já falhava no 0.42.9; na **0.48.2** o start
  registra `Failed to start ONVIF discovery`/deprecated, mas o módulo inicializa
  e o inventário tem 12 dispositivos — usar o botão. Resultados ficam em
  `onvif_discovery_inventory`.
- Codec: H.264 Main, yuvj420p, 1080p (15 fps nas Hikvision; 20 fps na Mibo;
  ~21 fps na Axis). **Não há transcode de vídeo.** As Hikvision/XPE/BVR seguem
  com `record_audio = 0` (2026-10-08): nenhuma expõe faixa de áudio real
  (`<Audio>` ausente ou desabilitado). Com `record_audio=1` (estava em
  cam-08/09/10) o go2rtc adicionava uma fonte
  `ffmpeg ...#audio=aac#audio=opus` que falhava em loop
  (`codecs not matched: video:H264 => audio:ANY`) e **deixava essas streams
  instáveis**. Exceção: `cam-108` (Mibo) tem AAC-LC 16 kHz mono real e opera
  com `record_audio=1` desde 2026-11-26; os segmentos de 30 s contêm áudio.
- Bitrate: ~4 Mbps/câmera (1080p30) → **~16 GB/h ≈ 380–400 GB/dia** (2026-10-06).
  Após o ajuste de 2026-10-08 (15 fps / 2 Mbps nas Hikvision): **~2 Mbps/câmera ≈
  ~8 GB/h ≈ ~190 GB/dia** para 10 câmeras contínuas. O valor antigo
  (~39 GB/dia/cam × 6) não reflete o cadastro completo.
- Armazenamento: configuração/metadados no SSD
  (`/opt/docker/data/lightnvr`); **gravações no HDD** via bind
  `/opt/lightnvr-recordings` → `/var/lib/lightnvr/data/recordings`.
- Retenção: **1 dia** (global `retention_days=1` + por stream + 
  `mp4_retention_days=1`), alinhada à taxa real de gravação (HDD de 916 GB ≈
  ~4,5 dias no máximo físico após o ajuste de bitrate de 2026-10-08).
- HDD: 1 TB, ~216–230 GB usados (~27%), ~643 GB livres. SMART PASSED.
- Configuração: `/opt/docker/data/lightnvr/etc-lightnvr/lightnvr.ini`
  (`600 10001:10001`; contém a credencial da app — ver `SECURITY.md` §Segredos)
  (câmeras em DB `.../var-lib/lightnvr/data/database/lightnvr.db`).
- Upgrade 0.34.5→0.42.9 (2026-10-03): o entrypoint novo faz
  `chmod -R 755 /etc/lightnvr`; o compose define `SKIP_PERMISSIONS_CHECK=true`
  para preservar o `lightnvr.ini` em `600`. O bind-mount de `www` foi removido
  (assets agora vêm embutidos na imagem). O DB herdado do fork não tinha as
  colunas `streams.audio_voice_enhancement` (migration 0041) nem
  `streams.detection_url` (0042), embora constassem como aplicadas — sem elas
  nenhum stream carregava; aplicadas manualmente via `ALTER TABLE`.
- Upgrade 0.44.3→0.48.2 (2026-11-26): `pid_file` movido para
  `/var/run/lightnvr/lightnvr.pid`; rota Traefik `/go2rtc → 1984` removida;
  go2rtc API/RTSP em loopback e mídia pelo proxy autenticado na 8080; migrações
  0090–0096; backup/rollback em `/root/lightnvr-upgrade-20261126/`.
- Monitoramento/alertas: ver §20/§21 (`nvr_cam_*`, guard do HDD).
- Restart: `docker restart lightnvr` (~7 s). Recuperação: `RECOVERY.md` §5.
- Backup: config/metadados no backup geral (gravações NÃO entram).
- Problemas conhecidos: erros `MP4Writer … -5 (EIO)` pré-existentes e
  intermitentes (arquivos válidos); avisos `0 video packets`/`End of file`
  transitórios ao (re)abrir segmento (as gravações saem normalmente — conferir
  arquivos recentes); descoberta ONVIF periódica quebrada desde o 0.42.9 e
  ainda logando erro no start da 0.48.2 (usar o botão,
  `POST /api/onvif/discovery/discover`); log sem rotação.
- Péndencia M4: rotação da credencial RTSP das câmeras (cam-02 `.14` já saiu do
  lockout; verificar depois da rotação).

### BVR Intelbras NVD 1308 (equipamento externo, mesma LAN)

- Além do LightNVR, há um **BVR Intelbras NVD 1308** (`192.168.18.99`, web
  3.2.7 / fw `4.000.00IB001.0`, SN `I9HI4300301W6`) na LAN que grava as **mesmas
  8 câmeras** como dispositivos remotos **ONVIF** (RTSP 554, HTTP 80, privado
  37777). É um aparelho **autônomo** — não é gerenciado por este repositório.
- API: plataforma **Dahua** — login em `POST /RPC2_Login` (desafio
  `global.login`, `encryption=Default`, hash MD5 em 2 estágios) e métodos em
  `POST /RPC2` (`configManager.getConfig/setConfig`, `magicBox.*`). Os CGI
  antigos (`/cgi-bin/...`) respondem **404** neste firmware; ONVIF em
  `/onvif/device_service`.
- **2026-10-08**: o canal 3 (`.13`, "Cam_Rua_Aveniida") estava com
  `Enable=false` e `DeviceType` vazio → sem imagem (os demais canais, inclusive
  `.17` no ch8, estavam OK). Reabilitado via
  `configManager.setConfig {name:"RemoteDevice"}`; o BVR reconectou e
  re-identificou (`DS-2CD2142FWD-IS`). Os **8 canais** voltaram a exibir 1080p.

### Interfone Intelbras XPE-3115-IP (equipamento externo, mesma LAN, 2026-10-08)

- Há também um **interfone/porteiro eletrônico Intelbras XPE-3115-IP**
  (`192.168.18.98`, fw `220.57.1.231`, SN `220.0`, HW `4851CF5A4A27`) na LAN.
  Como o BVR NVD 1308, é um aparelho **autônomo** — **não** é gerenciado nem
  gravado por este repositório (decisão de 2026-10-08: **apenas documentar**).
- Serviços: HTTP 80 (`EasyHttpServer`; a UI redireciona para `/fcgi/do?id=1`),
  HTTPS 443 (`lighttpd/1.4.59`), RTSP 554 (`Easy Rtsp 1.0`); 8080 responde 404.
- **RTSP** (autenticação **Basic**, realm `Easy RTSP`): serve um **único stream
  fixo** (ignora o path); `Content-Base` = `rtsp://<host>:554/live/ch00_0/`.
  Vídeo **H.264 Main 640×480 @ 20 fps** + áudio **PCMU/G.711 8 kHz mono**
  (tracks `trackID=0` vídeo e `trackID=1` áudio).
- **ONVIF**: `/onvif/device_service` responde; `GetDeviceInformation` funciona
  **sem** auth, mas `GetProfiles`/`GetStreamUri` exigem WS-Security e retornam
  `NotAuthorized`. **Não** expõe snapshot por HTTP (rotas testadas → 404/401).
- Credencial do equipamento **não** é armazenada neste repositório (ver
  `SECURITY.md`).
- **2026-10-09**: passou a existir uma stack dedicada — **DoorIA** — para
  operar o interfone como **porteiro SIP** (Asterisk + app + go2rtc). A
  integração está em **homologação** e depende de habilitar SIP no próprio
  XPE (porta 5060 ainda fechada). Ver §32 e `stacks/dooria/README.md`.

> O diretório `/opt/lightnvr-recordings` não significa necessariamente que
> o HDD esteja montado. Sempre usar `findmnt` antes de assumir que o
> armazenamento correto está disponível.

## 11. Home Assistant

- Função: camada de automação local (**ATIVO / TESTADO**).
- Container: `homeassistant` — imagem `homeassistant/home-assistant:2026.9.4`
  (2,34 GB). Redes `proxy` (`172.18.0.8`) e `automation` (`172.19.0.2`).
  Acesso: `ha.home.arpa`. (Também existe a imagem `:stable` com o mesmo
  digest.)
- Armazenamento: `/opt/docker/config/automation/homeassistant/`
  (`configuration.yaml`, `.storage/`, `home-assistant_v2.db`).
- Integrações reais (5): `sun`, `analytics`, `backup`, `go2rtc`, `mqtt`.
  NÃO há Tuya nem integração de câmera (0 entidades `camera`).
- Entities registry: 3; devices: 3; areas: 1. MQTT configurado via
  broker local. ESPHome: integração via rede, sem dispositivos reais.
- Automações/cenas/scripts: **vazio** (`automations.yaml` = `[]`;
  `scenes.yaml`/`scripts.yaml` vazios). Documentado em
  `config/automation/homeassistant/AUTOMATIONS.md`.
- Backups: `/opt/docker/backups/homeassistant/` (cron diário 04:23).
- Recuperação: `docker restart homeassistant` (~16 s); `RECOVERY.md` §9.

> Home Assistant é a camada de automação local. Ele **não** deve ser uma
> dependência obrigatória para o funcionamento básico do LightNVR.

## 12. MQTT (Mosquitto)

- Função: broker MQTT interno (**ATIVO / TESTADO**).
- Container: `mosquitto` — imagem `eclipse-mosquitto:2.1.2-alpine`
  (25,3 MB). Rede `automation`; IP `172.19.0.3`. Porta 1883 apenas na
  rede Docker (NÃO publicada no host/WAN).
- Autenticação: `allow_anonymous false` + `password_file`. Usuários:
  `homeassistant` (cliente do HA) e `healthcheck` (só `$SYS/broker/version`).
- ACL: leitura ampla para o HA; escrita apenas em `homeassistant/#`,
  `telemetry/#`, `sensor/#`, `device/#`. Tópicos fora disso são negados.
- Persistência: `persistence true` (`autosave_interval 300`), dados em
  `/opt/docker/data/automation/mosquitto/data`.
- Cliente: Home Assistant (`172.19.0.2`), reconecta automaticamente.
- Restart: `docker restart mosquitto`. Diagnóstico: `docker logs mosquitto`.
- Senha NÃO documentada (ver `/opt/docker/secrets/mosquitto/`).

## 13. ESPHome

- Função: compilador/gerenciador de dispositivos ESP (Device Builder).
- Status: **ATIVO**, porém **sem dispositivos reais** (NÃO IMPLEMENTADO
  quanto a nós ESP). Imagem `ghcr.io/esphome/esphome:2026.9.1` (984 MB).
  Rede `proxy`; IP `172.18.0.3`. Acesso `esphome.home.arpa` (BasicAuth).
- Dispositivos: nenhum. Busca mDNS `_esphomebuilder._tcp` = 0 registros.
- Config: `/opt/docker/data/automation/esphome/` (apenas `secrets.yaml`).
- Backup: cron diário 04:33 (`backup-configs`). Não registrar segredos.

## 14. Estrutura de diretórios

| Diretório | Finalidade |
|-----------|------------|
| `/opt/scripts/` | scripts de operação (backup, verificação, guard do HDD) |
| `/opt/reports/` | relatórios das etapas + `health-current.txt` |
| `/opt/docker/` | raiz da infraestrutura (documentação + stacks) |
| `/opt/docker/stacks/` | `docker-compose.yml`/`compose.yml` por serviço |
| `/opt/docker/config/` | configuração de aplicações (ex.: HA, Mosquitto) |
| `/opt/docker/configs/` | config. de borda (ex.: Traefik dinâmico) |
| `/opt/docker/data/` | dados persistentes (bind mounts) |
| `/opt/docker/secrets/` | segredos (600/700; fora de documentação) |
| `/opt/docker/backups/` | backups (600) e procedimentos de recuperação |
| `/opt/lightnvr-recordings/` | **ponto de montagem do HDD** (gravações) |

## 15. Mapa de armazenamento

| Dispositivo | Função | Filesystem | Local | Dados |
|-------------|--------|------------|-------|-------|
| SSD ~112 GB (KEEPDATA 120 GB) | Sistema | LUKS+LVM/ext4 | `/` | SO + Docker + configs + `data/` |
| HDD 1 TB (UUID `204f585b-…`) | NVR | ext4 (`LIGHTNVR-REC`) | `/opt/lightnvr-recordings` | Gravações |

UUID do HDD: `204f585b-3f1d-4a77-b7fc-796ca8b1792c` (montado por UUID,
`nofail`). **Nunca** usar `/dev/sdX` fixo.

## 16. Docker

- Engine 29.10.2; Compose v5.8.1; Buildx v0.39.1; containerd 2.4.3.
- Docker Root Dir: `/var/lib/docker`; storage driver `overlay2`; cgroup v2;
  logging driver `json-file` (rotação 10m × 3 via `daemon.json`).
- Redes: `proxy` (`172.18.0.0/16`), `automation` (`172.19.0.0/16`) +
  padrão (`bridge`/`host`/`none`).
- IPs de container são **dinâmicos** (Docker reatribui na ordem de criação ao
  recriar); referenciar serviços sempre pelos **nomes**, nunca pelos IPs.
- Stacks em `/opt/docker/stacks/`; política de restart
  `unless-stopped` em todos os 19 containers (15 base + 4 DoorIA).
- Comandos: `docker ps`, `docker compose ls`, `docker stats`,
  `docker logs <c>`, `docker restart <c>`, `docker inspect <c>`.

Risco do grupo `docker`: pertencer ao grupo `docker` equivale a root no
host. O usuário `andreljp` **não** está no grupo `docker` nem possui
`sudo`; administração é feita como `root`.

## 17. SSH

- Porta: 22 (padrão; não alterar — §1).
- Usuário administrativo: `root` (via console/credencial).
- **Estado em 2026-12-29 (ADR-037 revertida por solicitação do administrador):**
  `PermitRootLogin yes`; `PubkeyAuthentication yes`; **`PasswordAuthentication yes`**;
  credencial compartilhada entre `root` e `andreljp` (`chage` sem expiração).
- `authorized_keys` Ed25519 instaladas e válidas: `root` (2 chaves, 600) e
  `andreljp` (1 chave, 600) — login por chave preservado; A2 reaberta porque a
  senha SSH voltou a ser aceita. Ver ADR-037 e auditoria 2026-12-29 (F-01/P0).
- Firewall: 22 permitida a partir da LAN `192.168.18.0/24`, de `fe80::/10`
  e do overlay ZeroTier `10.87.66.0/24` (ADR-030).
- Acesso via VPN: **ZeroTier** `10.87.66.0/24` liberado para SSH 22 (ADR-030). Não registrar senha/chave/segredo.

## 18. Firewall

- Tecnologia: **nftables** (NÃO UFW), unidade `homelab-firewall`.
- `INPUT` policy **drop** (IPv4 e IPv6) → `HOMELAB-INPUT`:
  - aceita `lo`, `ct state related,established`, ICMP (IPv4) /
    ipv6-icmp, DHCP (67→68, 546);
  - aceita da LAN `192.168.18.0/24`: TCP `{22,53,80,443}` e UDP `53`;
    em IPv6, de `fe80::/10`;
  - ZeroTier: `9993/udp` e `10.87.66.0/24` → TCP `{22,53,80,443}`/UDP `53`
    (IPv6: `9993/udp`) — ADR-030;
  - `DOCKER-USER` não foi ampliado: a VPN alcança o SSH do host e **só
    portas publicadas** (DNAT/DOCKER), como a LAN; não roteia para a LAN; o
    resto de `enp6s0` continua dropado;
  - todo o resto: drop.
- Portas escutando no host: 22 (sshd), 53/tcp+udp, 80, 443 (docker-proxy),
  9993/udp (zerotier-one).
- Bloqueio WAN: nada roteado do exterior; regras `raw`/`DOCKER` impedem
  acesso direto aos IPs dos containers. Acesso VPN: ZeroTier `10.87.66.0/24` (ADR-030).

## 19. RouterOS

Somente o necessário para o Home Server:
- Endereço: `192.168.18.1` (gateway).
- DHCP: **excluir `.254` do pool** (o host usa IP fixo desde 2026-10-03,
  MAC `e8:11:32:46:f2:c2`). Alternativa equivalente: reservar `.254` para
  esse MAC. **PENDENTE** (execução manual).
- DNS: aponta para o AdGuard Home (`192.168.18.254`) — **DONE** (mesma
  configuração desde 2026-10-06, preservada na migração de 2026-12-15).
- VPN: **ZeroTier** no host (`10.87.66.73`); o RouterOS já usa as redes `zerotier1/2` (ADR-030).
- Gestão: **MikroDash** em `https://mikrodash.home.arpa` (ADR-031). Três
  RouterOS 7 gerenciados (leitura + escrita de configuração): `RB-Sevila`
  (hEX PoE, 2026-11-13, ativo), `RB-Anjo` (RB3011UiAS, secundário) e
  `RB-SFO-Enlace` (RB3011UiAS, secundário), via API-SSL `8729`; origem
  `192.168.18.254/32` no RB-Sevila, `200.80.127.70/32,179.51.177.149/32` no
  RB-Anjo e `10.0.18.99/32` no RB-SFO; sem `ftp`/`reboot`/`policy`/`sensitive`;
  manter `13231/udp` fechado.
- Nenhuma regra de port forwarding criada. Não registrar credenciais.

## 20. Monitoramento

- Scripts: `/opt/docker/monitoring/health-check.sh`,
  `alert-engine.sh`, `notifier.sh`, `lib.sh`, `test-alerts.sh`.
- Timers: `homelab-health.timer` (5 min, chama `alert-engine.sh`),
  `lightnvr-storage-guard.timer` (2 min).
- Logs/estado: `/opt/docker/data/monitoring/` (`active-conditions.tsv`,
  `logs/alerts.log`, `logs/events.jsonl`, `logs/lightnvr-guard.log`).
  - Indicadores verificados: CPU/load, RAM disponível, swap, SSD, HDD,
    temperatura, Docker/containers (19), DNS (`*.home.arpa` + aliases
    `.homelab.local`), rede, serviços HTTP via Traefik, LightNVR e câmeras.
- **Uptime Kuma** (Etapa 28): camada **visual** de disponibilidade em
  `uptime.home.arpa` (8 monitores, inclui MikroDash e Nasnet Panel), complementar a este monitoramento —
  não substitui scripts, timers nem alertas.
- Limites: RAM aviso 1024 MB / crítico 512 MB; swap aviso 25%; load5 >
  1,5× (aviso) e 2,0× (crítico) threads; temperatura 85/95 °C; câmera
  15/30 min sem segmento (aviso/crítico); restart-loop de container.
- Detalhes em `/opt/docker/monitoring/README.md`.

## 21. Alertas

- Estados: `NORMAL → WARNING → CRITICAL → RECOVERED`, com deduplicação e
  cooldown (900 s). Prioridade especial: HDD desmontado, armazenamento
  crítico, LightNVR parado, Docker parado, DNS indisponível, backup
  inválido.
- Verificar: `tail -n 30 /opt/docker/data/monitoring/logs/alerts.log`.
- Confirmar recuperação: o mesmo log emite `[RECOVERED]`.
- Canal atual: `local-only` (sem envio externo — PENDENTE).
- Suite: `test-alerts.sh` (8 PASS/0 FAIL na Etapa 24).

## 22. Backup

- O que é salvo: `/opt/docker` (stacks, config, configs, data, secrets,
  certs, scripts) + sistema (`fstab`, `crypttab`, SSH, systemd, rede, LVM)
  + inventários + Home Assistant + Mosquitto + ESPHome.
- Onde: `/opt/docker/backups/` (`system/`, `homeassistant/`, `mosquitto/`,
  `esphome/`, `etapa-16/`), arquivos 600.
- Periodicidade atual:
  - Home Assistant: cron diário 04:23 (`/etc/cron.d/backup-homeassistant`)
  - Mosquitto: cron diário 04:23 (`/etc/cron.d/backup-mosquitto`)
  - ESPHome: cron diário 04:33 (`/etc/cron.d/backup-esphome`)
  - Uptime Kuma: cron diário 04:43 (`/etc/cron.d/backup-uptime-kuma`)
  - Snapshots consistentes: LightNVR 05:29, **MikroDash 05:31**, DoorIA 05:33
    (`/var/backups/{lightnvr,mikrodash,dooria}`), incluídos no restic local.
  - Restic local cifrado: diário 05:37 (`backup-restic.timer`) — inclui
    `/var/backups/mikrodash` e exclui o `mikrodash.db` ativo/`-wal`/`-shm`.
  - **Backup geral do servidor (`/opt/scripts/backup-home-server.sh`):
    NÃO agendado automaticamente** — execução manual (PENDENTE).
- Validar: `sha256sum -c <arquivo>.sha256` + `tar -tzf`.
- Restaurar: ver `RECOVERY.md` §6/§7.
- O que NÃO é salvo: gravações do LightNVR, imagens Docker, logs/caches,
  passphrase LUKS.

> As gravações do LightNVR **não** devem ser tratadas como backup geral do
> Home Server.

Modelo 3-2-1: **1** cópia (SSD local), **1** mídia, **0** off-site.

```text
BACKUP EXTERNO: NÃO IMPLEMENTADO
```

## 23. Recuperação

Procedimentos completos em `/opt/docker/RECOVERY.md` (12 cenários) e
`/opt/docker/FAILURE-SCENARIOS.md`. Cenários cobertos: container parado,
Docker parado, DNS, Traefik, Home Assistant, MQTT, LightNVR, HDD não
montado, servidor reiniciado, configuração perdida, restauração de backup
e rebuild completo (`REBUILD.md`).

## 24–26. Checklists

- Reboot: `/opt/docker/REBOOT-CHECKLIST.md`
- Manutenção: `/opt/docker/MAINTENANCE-CHECKLIST.md`
- Incidente: `/opt/docker/INCIDENT-CHECKLIST.md`

## 27. Limitações do hardware

- CPU antiga (Intel i3 M380, 2010) — 2 núcleos / 4 threads, ~2,53 GHz.
- RAM de 7,6 GiB, sem ECC confirmado.
- SSD de ~112 GB (com LUKS+LVM) — espaço compartilhado com Docker.
- HDD de 1 TB dedicado ao NVR — **sem redundância**.
- Host único (notebook), fonte única, sem nobreak, NIC 100 Mbps única.
- Limitações térmicas: temperaturas observadas ~35 °C (HDD) e ~61 °C
  (zonas térmicas da CPU); sem `lm-sensors` instalado.
- I/O do HDD/fonte pode ser limitante; `Start_Stop`/`Load_Cycle` elevados.
- Impacto de múltiplas câmeras: ver §28.
- IA/transcodificação: **não testado**; CPU antiga provavelmente não
  suporta várias câmeras com transcodificação. **Não recomendado** agora.

Não apresentar este equipamento como servidor de alta capacidade.

## 28. Capacidade comprovada

### Comprovado
- 6 câmeras 1080p30 H.264 contínuas (~4,03 Mbps cada; ~236 GB/dia) com
  6/6 gravando e HDD com folga (≈10% usado: ~82 GB de 916 GB).
- Reinício/recuperação de Docker, dos 19 containers (15 base + 4 DoorIA) e do servidor (Etapa 24).
- Conjunto de serviços simultâneos em ~7,6 GiB sem swap significativo.

### Provável
- 1 câmera adicional de mesmo perfil (há folga de CPU/RAM/rede e o HDD
  comportaria), desde que validada por probe antes.

### Não testado
- >7 câmeras; bitrate acima de ~4 Mbps; detecção/IA; transcodificação;
  retenção acima de 3 dias.

### Não recomendado
- IA/reconhecimento facial; transcodificação de vídeo; expandir câmeras
  sem medir CPU/HDD; rodar stack de observabilidade pesada.

## 29. Segurança

Ver `/opt/docker/SECURITY.md`. Resumo: firewall nftables com INPUT drop;
apenas 22/53/80/443 na LAN; exposição WAN restrita ao web do DoorIA via `.70`
(ADR-034) e ao Cloudflare Tunnel autenticado de `home.ai.slz.br` (Homepage/
LightNVR/AdGuard, ADR-036), sem porta nova; SSH com senha (A2 pendente);
Docker socket montado read-only só no Traefik; secrets em 600/700; ZeroTier
privado (ADR-030); backups locais 600 sem cópia externa.

> Nenhum serviço deve ser exposto à Internet simplesmente porque funciona
> na LAN; exceções exigem ADR e autenticação na borda.

## 30. Console local (Fluxbox + Chromium + Homepage)

Transforma o próprio notebook em console local de operação (Etapa 29).
Status: **ATIVO / CONFIGURADO** — teste de reboot físico ainda não
realizado (validar presencialmente).

- Fluxo de boot: **autologin** do `andreljp` na `tty1` (drop-in
  `getty@tty1.service.d/autologin.conf`) → `startx` (via
  `~/.bash_profile`) → Fluxbox → Chromium (kiosque) → Homepage
  `https://kiosk.home.arpa` (rota sem BasicAuth; TLS por SPKI, ver ADR-018).
  A unit `homelab-kiosk.service` é reserva desabilitada (no boot ela subia X
  sem sessão logind e o DRM era revogado).
- Stack: X.Org 1.21.1.16 (driver Intel `xserver-xorg-video-intel`),
  Fluxbox 1.3.7, Chromium 156.0.8078.159, `xterm`, `scrot`, `x11-utils`.
  **Sem** display manager e **sem** GNOME/KDE/XFCE.
- Resolução nativa 1366×768; software rendering (`--disable-gpu`), pois a
  GPU Intel Ironlake não inicializa EGL/ANGLE.
- Sessão: `~/.xinitrc` (`dbus-run-session -- startfluxbox`); autostart em
  `~/.fluxbox/startup`; launcher do quiosque
  `/usr/local/bin/homelab-kiosk` (backoff de reinício). O launcher **apaga os
  dados de sessão do Chromium antes de cada start** (função `limpar_sessao`),
  para que um desligamento sujo (`exit_type=Crashed`) não faça o kiosk
  restaurar a última aba em vez de abrir a URL configurada (2026-10-08).
- Atalhos: `Ctrl+Alt+T` terminal (xterm), `Ctrl+Alt+Espaço` menu,
  `Ctrl+Alt+H` Homepage, `Ctrl+Alt+K` encerra o quiosque, `Ctrl+Alt+R`
  reinicia o Fluxbox, `Ctrl+Alt+Q` encerra a sessão. `Ctrl+Alt+F1..F6`
  continua alternando para os terminais de texto.
- Menu (botão direito): Homepage, Uptime Kuma, Home Assistant, LightNVR,
  ESPHome, AdGuard Home, Traefik, Terminal, Reiniciar quiosque, Reiniciar
  Fluxbox, Encerrar sessão.
- Homepage: reorganizado como centro de controle (§15/`SERVICES.md`):
  grupos Monitoramento (Uptime Kuma, MikroDash, Nasnet Panel + widget `resources`), Infraestrutura
  (Home Server, Traefik, AdGuard Home), Automação (Home Assistant, ESPHome),
  Câmeras (LightNVR) e Portaria (DoorIA, widget `customapi` apontando para
  `http://dooria-app:3000/api/v1/health`); widgets `resources`
  (CPU/RAM/uptime/disco via `/proc`) e `datetime`.
- Resolução local: como o host não usa o AdGuard Home local, o navegador e o
  quiosque resolvem os nomes `.home.arpa` servidos pelo Traefik por `/etc/hosts`
  (`127.0.0.1`), incluindo `home`, `ha`, `esphome`, `nvr`, `pihole`, `adguard`, `uptime`,
  **`portaria`**, **`mikrodash`**, **`nasnet`** e `traefik.homelab.local`
  (`kiosk.home.arpa` à parte). Serviço novo atrás do Traefik exige a entrada
  aqui, senão o quiosque abre em branco (`2026-10-09`: faltava
  `portaria.home.arpa`; `2026-11-13`: `mikrodash.home.arpa`; `2026-11-17`:
  `nasnet.home.arpa`; ver §32/§33/§34).
- Energia: suspensão/hibernação **desabilitadas** (alvos
  `sleep/suspend/hibernate/hybrid-sleep` mascarados; logind com tampa/idle
  ignorados em `/etc/systemd/logind.conf.d/10-homelab-console.conf`). A **tela
  fica sempre ligada** (2026-10-08): sem descanso de tela, blanking do X nem
  DPMS (`xset s off; xset s noblank; xset dpms 0 0 0; xset -dpms` em
  `~/.fluxbox/startup`); o sistema continua ativo.
- TLS: CA local confiada no host
  (`/usr/local/share/ca-certificates/home.arpa.crt` +
  `update-ca-certificates`) e importada no banco NSS de `andreljp`. O
  Chromium rejeita o curinga `*.home.arpa` (`ERR_CERT_COMMON_NAME_INVALID`);
  o quiosque ancora a confiança pelo **SPKI** do certificado
  (`--ignore-certificate-errors-spki-list`), sem desativar a verificação
  geral. Ver ADR-018.
- Autenticação: a rota do kiosk `kiosk.home.arpa` **não** tem BasicAuth
  (allowlist de origem), pois o Chromium em kiosk não responde ao desafio 401
  sem keyring. O painel `home.home.arpa` segue protegido pelo BasicAuth do
  Traefik (`homepage-auth`); **nenhuma senha é armazenada em scripts/autostart/
  argumentos**. Ver `docs/services/homepage.md` e `SERVICES.md`.
- Recuperação: ver `RUNBOOK.md` (seção Console). Não depende da interface
  gráfica: SSH, terminais de texto e Docker seguem disponíveis.

## 31. Console visual e monitores

Orientação de tela e monitores do console local (Etapa 30). Tudo
**reversível**; não altera serviços, rede, firewall nem armazenamento.

### Hardware gráfico
- GPU: Intel Core Processor Integrated Graphics (Ironlake/Arrandale),
  `8086:0046`, driver kernel **i915**; X.Org X Server 1.21.1.16 com o
  driver `xserver-xorg-video-intel` (sessão **X11**, não Wayland).
- Sem aceleração EGL/ANGLE: o quiosque usa software rendering
  (`--disable-gpu`).

### Outputs (nomes reais)
- Interno: **`LVDS-1`** — painel 1366×768 @60 Hz, 309×174 mm,
  connected/primary.
- Externo: **`HDMI-1`** (no kernel, `HDMI-A-1`) — 1920×1080 @60 preferido
  quando há monitor; 480×270 mm (≈21,5").
- Presentes e desconectados: `DP-1`, `VGA-1`.
- Rotações suportadas: `normal` (0°), `left` (90°), `inverted` (180°),
  `right` (270°) — RandR completo.

### Perfis (motor único)
`/usr/local/bin/homelab-display` (+ atalhos por symlink
`homelab-display-<perfil>`), com descoberta de outputs via `xrandr` (sem
nomes fixos).

| Perfil | Efeito |
|--------|--------|
| `normal` | painel interno 0° |
| `90` / `180` / `270` | painel interno left / inverted / right |
| `notebook` | painel interno normal; externo desligado |
| `hdmi` | somente monitor externo (painel interno desligado) |
| `extend` | interno (primary) + externo à direita |
| `mirror` | mesma imagem nos dois (maior modo comum) |
| `restore` | reaplica o perfil salvo (usado no autostart) |
| `status` | outputs/modos e perfil salvo |

- O perfil é salvo em `$HOME/.config/homelab-display.profile` (usuário do
  console: `andreljp`) e reaplicado no login; se exigir monitor externo e
  ele estiver ausente, cai para `notebook`.
- Comandos diretos: `homelab-display-normal`,
  `homelab-display-180` (`--rotate inverted`),
  `homelab-display-90` (`--rotate left`),
  `homelab-display-270` (`--rotate right`).
- Atalhos Fluxbox: `Ctrl+Alt+0/1/2/3` = 0°/90°/180°/270°; menu “Tela” reúne
  todos os perfis.
- Recuperação: `xrandr --output LVDS-1 --rotate normal` ou
  `homelab-display-normal`.

### Multi-monitor (testado com monitor HDMI real)
- `extend`: `LVDS-1 1366x768+0+0` + `HDMI-1 1920x1080+1366+0`.
- `mirror`: ambos em `1280x720` (maior modo comum; o HDMI não suporta
  1366×768).
- `hdmi`: somente `HDMI-1 1920x1080+0+0` (LVDS desligado).
- Detecção de HDMI: **manual por perfil** (ADR-019) — sem daemon/polling; a
  conexão é reconhecida por HPD (`xrandr` mostra `connected`).

### Chromium / quiosque
- Idioma: o quiosque inicia com `--lang=pt-BR`, `--accept-lang=pt-BR,pt,en`
  e `LANG`/`LANGUAGE` pt-BR (em `/usr/local/bin/homelab-kiosk`). As UIs que
  seguem o idioma do navegador (Home Assistant, Uptime Kuma, ESPHome,
  LightNVR) abrem em português. A Homepage é fixada em `language: pt-BR`
  (`config/management/homepage/settings.yaml`). O dashboard do Traefik não tem
  i18n (permanece em inglês); o AdGuard Home tem UI em português.
- Após rotação (768×1366 em 90°/270°) e em mirror (1280×720), o Chromium
  redimensiona sozinho para o modo primário; não requer configuração
  especial nem desaparece ao ligar o HDMI.

> O monitor externo é **opcional**: sem HDMI, o console inicia em `notebook`
> e o Homepage abre normalmente (ADR-018/019).

## 32. DoorIA (porteiro/interfone) — PRODUÇÃO WEB (hardware simulado)

- Função: stack de **porteiro eletrônico IP** sobre o **interfone Intelbras
  XPE-3115-IP** (§10). Reúne 4 containers: `dooria-postgres`, `dooria-app`
  (Node/Express + painel React), `dooria-asterisk` (SIP/PJSIP) e
  `dooria-go2rtc` (vídeo/WebRTC). Imagem do app: `dooria-app:homolog`.
- Status: **ATIVO/CONFIGURADO, TESTADO (software)** — issues de **2026-10-09**.
  Perfil constatado em 2026-12-26: **produção web** (`NODE_ENV=production`,
  `DEPLOY_TARGET=production`) com `HARDWARE_MODE=simulated`; hardware/relé
  físico seguem pendentes de go-live (`GO-LIVE.md`).
- Acesso: painel público em `https://sevilla.ai.slz.br` (Traefik + TLS Let's
  Encrypt; ADR-034) e na LAN em `https://portaria.home.arpa` /
  `http://192.168.18.254:8083`; login JWT próprio. Sem `ports` no app; **sem**
  `network_mode: host`.
- Rede: `dooria-net` (`172.28.0.0/24`, bridge) + `proxy` (só o app).
- Portas publicadas no host: SIP `5060/udp`, RTP `10000-10100/udp`, WSS
  `8089/tcp` (Asterisk), `8555/tcp+udp` (go2rtc) e `8556/tcp+udp`
  (LightNVR WebRTC). AMI 5038 é interna.
- Segredos: `/opt/docker/secrets/dooria/app.env` (600, fora do Git). As
  senhas SIP/AMI (`pjsip.conf`/`manager.conf`) são **geradas em runtime** pelo
  entrypoint — nada de segredo versionado. Imagens fixadas por digest.
- DNS: `portaria.home.arpa` → `192.168.18.254` (rewrite do AdGuard Home).
- Topologia SIP: o **Asterisk é o servidor**; o **XPE registra** como ramal
  `100` (`192.168.18.98` → `192.168.18.254:5060`). Ramais de teste 101/102/201.
  `local_net = 192.168.18.0/24` + `172.28.0.0/24`; `external_* =
  192.168.18.254`.
- Segurança de rede: painel web público via Traefik/443 com login JWT,
  rate limit e guardas de produção; **SIP/RTP/WSS/go2rtc continuam LAN-only** e
  ACL `[acl-dooria-lan]` no Asterisk descarta registro/INVITE de fora da LAN e
  da rede interna antes da autenticação (ADR-028). `TRUST_PROXY=true` +
  `TRUSTED_PROXIES=172.18.0.10` (Traefik em `proxy`) restauram IP real em
  auditoria/rate-limit; conta de teste `morador` desabilitada em 2026-12-26.
  Validado por `smoke-test.sh` (27/27).
- Vídeo/portaria: config do go2rtc é gerada por
  `stacks/dooria/scripts/gen-go2rtc-config.sh` (env → `secrets/dooria/go2rtc.yaml`,
  fora do Git); `detect-cameras.sh` faz detecção RTSP/ONVIF sem credenciais.
  Em 2026-10-09 o RTSP do totem (`.98`) respondeu e surgiu um Intelbras em
  `.99` a confirmar (ver `stacks/dooria/README.md` §Câmeras).
- Documentação do stack: `stacks/dooria/README.md`; runbook de go-live em
  `stacks/dooria/GO-LIVE.md`; auditoria e implementação
  em `/opt/reports/dooria-01-auditoria-fase1-3.md` e
  `/opt/reports/dooria-02-implementacao.md`.
- **Backup:** o data dir do Postgres não é copiado "em voo"; a fonte é o dump
  `pg_dump -Fc` de `stacks/dooria/scripts/db-snapshot.sh` em `/var/backups/dooria`
  (`dooria-db-snapshot.timer`, 05:33), incluído no `backup-restic`. Retenção
  corrigida em 2026-12-26 (bug lexicográfico apagava o dump recém-gerado;
  agora mantém os 3 mais recentes por mtime e preserva `dooria-pre-*`), com
  `restore-test.sh` validado (Fases 1 e 2, 21 relações). Restaura com
  `pg_restore` (ver `stacks/dooria/README.md`).
- **Pendências (bloqueiam o go-live físico):** (1) habilitar SIP no XPE e registrar o
  ramal; (2) preencher `CONDO_*` e `XPE_RTSP_PASSWORD` reais no segredo;
  (3) testar chamada totem→ramal, áudio bidirecional e DTMF `*07`/`*08`;
  (4) `HARDWARE_MODE=real` e validação de campo (o perfil web já está em
  produção). Decisão de rede/segredos em **ADR-027**.

## 33. MikroDash (gestão de RouterOS 7)

- Função: inventário, métricas e saúde de até **10 RouterOS 7** (MikroTik),
  com UI web própria. Stack `stacks/management/mikrodash/`; imagem
  `ghcr.io/secops-7/mikrodash:0.8.82` fixada por digest; Go + SQLite.
- Status: **ATIVO/TESTADO** desde **2026-11-13**; três RBs gerenciados
  (leitura + escrita de configuração) — `RB-Sevila` (hEX PoE, `192.168.18.1`,
  7.24.5) ativo, `RB-Anjo` (RB3011UiAS, `168.181.252.86`, 7.25) e
  `RB-SFO-Enlace` (RB3011UiAS, `10.0.18.1`, 7.24.5) secundários desde
  2026-11-17; `write` liberado em 2026-11-18.
- Acesso: `https://mikrodash.home.arpa` via Traefik (auth própria,
  `authMode=modern`); **sem portas publicadas** e sem WAN.
- Rede: `proxy`; dados em `/opt/docker/data/management/mikrodash/`
  (`mikrodash.db`, `users.json`, `settings.json`, `routers.json`, `.secret`).
- Segurança: `cap_drop: ALL`, `no-new-privileges`, rootfs **read-only**,
  `/tmp` em `tmpfs`, non-root **`65534:65534`**, sem `docker.sock`; porta
  interna `3081`; `13231/udp` do agente **não** publicada. Admin em
  `/opt/docker/secrets/mikrodash/admin.txt` (600); `.secret` cifra as senhas
  RouterOS e é crítico para backup.
- RouterOS: usuário dedicado `mikrodash` no grupo `mikrodash-manage`
  (`read,write,api,test`) desde 2026-11-18, via **API-SSL 8729**, certificado
  `mikrodash-api` e `available-from` por RB (`192.168.18.254/32` no
  RB-Sevila; `200.80.127.70/32,179.51.177.149/32` no RB-Anjo;
  `10.0.18.99/32` no RB-SFO); sem `ftp`/`reboot`/`policy`/`sensitive`; ZTP
  desligado. `write` validado nos três RBs com address-list temporária
  (adicionada e removida). Backup de configuração RouterOS exige `ftp` e
  **não** faz parte do escopo; o RBAC anterior está em
  `/root/mikrodash-rbac-before-20261118/` (600).
- Backup: `/opt/docker/scripts/mikrodash-db-snapshot.sh` (online backup,
  `quick_check`/`integrity_check`, retenção 7) → `/var/backups/mikrodash`;
  `mikrodash-db-snapshot.timer` diário **05:31**; restic 05:37 inclui o
  diretório e exclui o banco ativo.
- Monitoramento: Uptime Kuma id 14 (`http://mikrodash:3081/healthz`);
  `health-check.sh` valida container, DNS, HTTP e snapshot. Observação de 24 h
  concluída em 2026-11-14 com **OK**: 288 amostras, 0 não-200, 0 restarts e
  0 erros; memória 49,2–83,6 MiB e CPU média 0,568%.
- Validação: container `healthy`, rota `200`, login `200`, DNS resolve,
  Homepage e Kuma integrados; RB-Sevila, RB-Anjo e RB-SFO conectados
  (`/healthz` 200 e modelo/OS detectados); snapshot incluído no restic (`b6e41c18`, `07cbef38`; diário
  `f51bd48e` já com o RB) e restore com `quick_check`/`integrity_check=ok`,
  sem o banco ativo no snapshot; restore funcional em container descartável
  (2026-11-15) com `/healthz` 200, login 200 e `/api/routers` 200; rootfs
  read-only + UID `65534` validados com `/healthz`, login e escrita SQLite.
  Health-check geral ainda **CRIT por CPU pré-existente** (LightNVR/kiosk),
  não pelo MikroDash.
- Rollback: `docker compose -f stacks/management/mikrodash/compose.yaml
  down`; remover timer/unidade e registros DNS/Homepage/Kuma. Detalhes em
  `stacks/management/mikrodash/README.md` e **ADR-031**.

## 34. Nasnet Panel (RouterOS 7 read-only)

- Função: painel web de **consulta** de RouterOS 7; complementa o MikroDash
  (inventário/monitoramento) sem substituí-lo. Stack
  `stacks/management/nasnet-panel/`; imagem
  `ghcr.io/nasnet-community/nasnet-panel:1.4.1` fixada por digest; porta
  interna `8080`.
- Status: **ATIVO/TESTADO** desde **2026-11-17**; em **2026-11-18** os três
  RBs foram validados por API com o usuário `nasnet` read-only (Anjo com 26
  interfaces). **Anjo:** o bloqueio por WAN antiga foi corrigido em
  2026-11-18 02:49 -03 via ZeroTier `10.87.66.173`; `179.51.177.149/32` foi
  adicionado a `hmlab-mgmt`, `api-ssl available-from`, `user nasnet` e
  `user mikrodash`, mantendo `200.80.127.70/32`. `/api/scan/verify` ainda
  testa só o proxy local `8728`; confirmar pelos endpoints. Recomenda-se
  DDNS para a WAN residencial, que mudou de IP.
  **Validação visual (fluxbox, 2026-11-18):** os três cards aparecem; login
  `nasnet` na Sevila abre o wizard `/config` (não dashboard read-only; não
  clicar Next). O badge pode piscar e não substitui a leitura.
- Acesso: `https://nasnet.home.arpa` via Traefik, com allowlist
  `192.168.18.0/24`, `10.87.66.0/24` e `172.18.0.1/32`; sem portas publicadas
  e sem WAN. **Sem login próprio**: o navegador envia as credenciais RouterOS
  por Basic Auth; usar somente `nasnet`/`nasnet-read`. A lista de RBs é local
  ao navegador; abrir `https://nasnet.home.arpa/` redireciona para `/seed`,
  que grava os três cards se a lista estiver vazia e volta para
  `/?seeded=1` (não sobrescreve).
- Rede: `proxy` + `nasnet-routers` (`172.31.0.0/24`). Três proxies socat
  (`172.31.0.11`/`.12`/`.13`) aceitam `8728` no Docker e abrem TLS para o RB
  em `8729` (`snihost=mikrodash-api`, `verify=0`). A `api` `8728` continua
  desabilitada nos RBs.
- Segurança: `cap_drop: ALL`, `no-new-privileges`, rootfs read-only, `/tmp`
  tmpfs, non-root `65534:65534`, sem `docker.sock`; `/data` 700. Senhas em
  `secrets/nasnet/readonly.txt` (600). O teste de escrita
  `PUT /api/system/identity` foi rejeitado (`not enough permissions`) sem
  alterar o RB. Sentry é ativo por padrão (desabilitar por navegador).
- Backup: config no restic; o SQLite por RB é cache regenerável e o banco
  ativo/`-wal`/`-shm` é excluído. Sem timer de snapshot.
- Monitoramento: Uptime Kuma id 15 (`http://nasnet-panel:8080/health`);
  Homepage (`customapi /health`); `health-check.sh` valida DNS, containers e
  HTTP.
- Rollback: `docker compose -f
  stacks/management/nasnet-panel/compose.yaml down`; remover DNS/Homepage/Kuma
  e, opcionalmente, `nasnet`/`nasnet-read` dos RBs. Detalhes em
  `stacks/management/nasnet-panel/README.md` e **ADR-032**.

## 35. Cloudreve (armazenamento em nuvem pessoal)

- **Serviço:** stack `stacks/cloudreve/` com `cloudreve/cloudreve:4.19.1` fixada por digest (`sha256:5c6c5baf…ea2`), **SQLite** (sem Redis), rede `proxy`, **sem portas publicadas**; acesso `https://drive.home.arpa` via Traefik (`websecure`, TLS do CA local, `secure-headers`/`default-headers`, sem `basicAuth`). Hardening `no-new-privileges` + `cap_drop: ALL`; dados em `/opt/docker/data/cloudreve` (700). ADR-033.
- **Backup:** `scripts/cloudreve-db-snapshot.sh` (SQLite Online Backup API, `quick_check`/`integrity_check`, retenção 7) + units `systemd/cloudreve-db-snapshot.{service,timer}` (diário **05:35**). Restic agora inclui `/var/backups/cloudreve` e exclui o DB ativo; `uploads/` segue no restic.
- **DNS:** rewrite `drive.home.arpa` → `192.168.18.254` no AdGuard Home (`data/adguard/conf/AdGuardHome.yaml`; `dig` validado).
- **Docs:** `docs/services/cloudreve/{README,INSTALL,OPERATIONS,SECURITY,BACKUP-RESTORE,AUDIT-REPORT}.md`; `docs/README.md`, `README-DOCUMENTATION.md`, `INVENTORY.md`, `docs/services/inventory.md`, `config/management/homepage/services.yaml` (grupo "Arquivos").
- **Monitoramento:** `health-check.sh` inclui `cloudreve` (WARN) e checagem HTTP de `drive.home.arpa`.
