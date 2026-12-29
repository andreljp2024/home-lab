# Rede atual — Home Lab

Documento consolidado da topologia **real** encontrada no ambiente (Etapa
30.1). Nada aqui é projeto/desejado — reflete o que está em operação.

## Configuração de rede do host `homelab`

- Interface: `enp6s0` (Ethernet)
- Endereço: `192.168.18.254/24` (estático — Etapa "IP fixo .254")
- Gateway: `192.168.18.1`
- MAC: `e8:11:32:46:f2:c2`
- Domínio interno: `home.arpa` (certificado local; não público)
- Alias mantida: `homelab.local` (histórico de etapas anteriores)

## DNS

- **AdGuard Home** (container `adguard`) é o DNS local + ad-block da LAN,
  em `192.168.18.254:53`; substituiu o Pi-hole em 2026-12-15 (Pi-hole parado
  para rollback).
- `/etc/resolv.conf` do host aponta para o **DNS público do AdGuard**
  (`94.140.14.14`), não para o AdGuard Home local (decisão documentada:
  não alterar o DNS global do host).
- Consultas locais, quando necessário no host, devem usar o filtro explícito
  `dig @192.168.18.254 <nome>.home.arpa`.
- Nomes resolvidos para `192.168.18.254` (rewrites em
  `data/adguard/conf/AdGuardHome.yaml`): `homelab`, `traefik`, `pihole`,
  `adguard`, `ha`, `nvr`, `esphome`, `home`, `uptime`, `portaria`,
  `mikrodash`, `nasnet` (`*.home.arpa`); além de `traefik.homelab.local` /
  `pihole.homelab.local` / `adguard.homelab.local`.
- Câmeras/CFTV (rewrites): `cam-12`…`cam-19`, `cam-22`, `cam-26`,
  `cam-98` (totem XPE `.98`), `cam-99` (gravador Intelbras `.99`) resolvem
  para o **IP de cada dispositivo** (`192.168.18.NN`), não para o host.
  `kiosk.home.arpa` **não** entra no AdGuard de propósito (só `/etc/hosts`;
  a rota é protegida por allowlist — ver `kiosk.yml`).
- No **próprio host** (navegador e quiosque da TV), como ele não usa o
  AdGuard Home local, estes nomes são resolvidos por `/etc/hosts` →
  `127.0.0.1` (linha única com `home`, `ha`, `esphome`, `nvr`, `pihole`,
  `adguard`, `uptime`, **`portaria`**, **`mikrodash`**, **`nasnet`** e os
  aliases `.homelab.local`; `kiosk.home.arpa` em linha própria). Ao adicionar
  um serviço novo atrás do Traefik, inclua o nome aqui ou o quiosque abrirá
  em branco (`2026-10-09`: faltava `portaria.home.arpa`; `2026-11-13`:
  `mikrodash.home.arpa`; `2026-11-17`: `nasnet.home.arpa`; `2026-12-15`:
  `adguard.home.arpa`).

Mostra a resolução local com:

```bash
dig @192.168.18.254 ha.home.arpa
```

## Redes Docker

| Rede | Uso |
|---|---|
| `proxy` | Traefik + serviços web (adguard, lightnvr, homepage, uptime-kuma, homeassistant, esphome, mikrodash, nasnet-panel, painel) |
| `automation` | Mosquitto (MQTT) — comunidade isolada, fora do Traefik |
| `nasnet-routers` | Nasnet Panel + proxies socat (`172.31.0.0/24`) — tráfego 8728 sem TLS isolado; saída TLS para os RBs em 8729 |

## Superfície exposta

- **Superfície pública restrita:** web do DoorIA em `sevilla.ai.slz.br` via
  `.70` (ADR-034) e Cloudflare Tunnel de saída `home.ai.slz.br` para
  Homepage/LightNVR/AdGuard autenticados (ADR-036). O restante é LAN-only;
  acesso técnico externo por VPN overlay **ZeroTier** privada
  (`10.87.66.0/24`; ADR-030). Não há NAT/port-forward no host.
- Host escuta na LAN: `22` (SSH), `53` (DNS), `80/443` (Traefik) e
  `9993/udp` (ZeroTier).
- Display local: console X11 (Fluxbox + Chromium) no perfil de vídeo
  `extend` — kiosk com a grade do NVR (`nvr.home.arpa/?cols=4&rows=3&controls=0`).
  A grade **não** limita o carregamento: a UI abre streams de ~10 câmeras mesmo
  nos 4 tiles visíveis (CPU do renderer ~135% por software — ver `CHANGELOG.md`).

## VPN — ZeroTier

- `zerotier-one` **1.16.2** (repo oficial Debian trixie), **enabled/active**.
- Rede privada **`vpn_vps_enlace`** (`3b19b3a716b4b8a4`), nó
  **`d2b56ded47`**, IP **`10.87.66.73/24`**; interface `zttqhqoh5s`.
- Controlador **self-hosted** no nó `3b19b3a716` (VPS `35.208.49.147`),
  não no ZeroTier Central; revisar auto-authorize/membros nele.
- `allowDefault=false` (não assume rota padrão), `allowManaged=true`,
  `allowDNS=false`; rota gerenciada apenas `10.87.66.0/24`; default do host
  segue `192.168.18.1`.
- Peers P2P diretos: `73a8043301` (`168.181.252.86`, ~5 ms),
  `3b19b3a716` (`35.208.49.147`, ~182 ms) e `1538e7d952`
  (`191.178.173.194`). Hosts vivos na sub-rede: `.15`, `.24`, `.173` e `.207`;
  TLS em `.24:443` = `CN=3dguard.test`.
- Sem NAT/port-forward no host; DNAT do DoorIA no RB-SFO (ADR-034) e
  Cloudflare Tunnel outbound (ADR-036); ver ADR-030 e
  `/root/zerotier-install-20261111/` (rollback).

## Firewall

- `nftables` (via `iptables`/`ip6tables`): `INPUT` DROP por padrão, com
  loopback, ESTABLISHED, ICMP, DHCP, `22/tcp`, `80/tcp`, `443/tcp`, `53/udp`
  (qualquer interface que alcance INPUT); `FORWARD` DROP; `OUTPUT` ACCEPT.
- ZeroTier: `9993/udp` e `10.87.66.0/24` → `22/53/80/443` no host (ADR-030);
  a VPN **não roteia para a LAN**. Verificação netns: ZT→SSH 22 e
  ZT→Traefik 200, não-ZT→22 bloqueado.
- `DOCKER-USER` (entrada `enp6s0`, `ctstate NEW`) libera explicitamente:
  - `192.168.18.0/24`: `tcp {53,80,443,8082,8083,8084,8089,8555,8556}`,
    `udp {53,5060,8555,8556}` e `udp 10000-10100`;
  - `10.0.18.1/32`: `tcp 443` (ADR-034 DoorIA web via `.70`);
  - qualquer outro `NEW` → `DROP`; retorno de saída preservado.
- Tabela `raw PREROUTING` descarta pacotes destinados a IPs de container
  oriundos de fora da bridge correspondente (anti-bypass).
- **SSH (2026-12-29):** `PermitRootLogin yes` e `PasswordAuthentication yes`
  com credencial compartilhada `root`/`andreljp` (ADR-037 revertida por
  solicitação do administrador; chaves Ed25519 de ambos instaladas e válidas).
  Exceção de risco alto com F-01 reaberto; para encerrar: separar senhas,
  aplicar `chage -M 90`, voltar `PermitRootLogin prohibit-password` e depois
  `PasswordAuthentication no`. Ver auditoria 2026-12-29.
- Serviço: `homelab-firewall.service` (`After=docker`);
  script: `/opt/docker/scripts/firewall.sh` (`apply|rollback|status`).

## Segurança de rede

- Kernel: `/etc/sysctl.d/99-hardening.conf` (redirects off, syncookies,
  `icmp_echo_ignore_broadcasts`).
- DHCP do Docker tem DNS explícito definido em `/etc/docker/daemon.json`
  (evita containers sem DNS no boot).

## CFTV

- 13 câmeras cadastradas na VLAN/LAN `192.168.18.0/24` (HD USB ausente desde
  pelo menos 2026-12-27 → modo monitor-only, sem gravação; 11 com tile),
  mapeamento atual (config do LightNVR/go2rtc):

  | Cam | IP | Observação |
  |---|---|---|
  | cam-12 | `192.168.18.12` | |
  | cam-13 | `192.168.18.13` | |
  | cam-14 | `192.168.18.14` | |
  | cam-15 | `192.168.18.15` | |
  | cam-16 | `192.168.18.16` | desabilitada |
  | cam-17 | `192.168.18.17` | |
  | cam-18 | `192.168.18.18` | |
  | cam-19 | `192.168.18.19` | |
  | cam-22 | `192.168.18.22` | |
  | cam-26 | `192.168.18.26` | |
  | cam-98 | `192.168.18.98` | XPE/totem |
  | cam-99 | `192.168.18.99` | BVR; grava sem tile ao vivo |
  | cam-108 | `192.168.18.119` | Mibo; RTSP direto, com tile (era `.108`; reserva DHCP estática) |

- Todas servidas via LightNVR → `nvr.home.arpa`; desde a 0.48.2 o go2rtc
  API/RTSP escuta em loopback e a mídia passa pelo proxy autenticado na 8080
  (sem rota direta para `1984`). As câmeras **não** são expostas individualmente
  na LAN além do NVR.
- Ordem do grid do kiosk (tela local) usa a chave de armazenamento local
  `lightnvr-camera-order` — ordem por IP crescente, persistida no Chromium
  (ver `docs/stages/030-display-hdmi.md`).
- O arquivo de streams (`data/lightnvr/etc-lightnvr/go2rtc/go2rtc.yaml`)
  contém **credenciais RTSP embutidas** e é ignorado pelo Git (`.gitignore` →
  `data/`).
- Interfone/portaria (DoorIA): `detect-cameras.sh` (2026-10-09) confirmou
  **RTSP 554 aberto** no totem **XPE 3115 IP** em `192.168.18.98`
  (web `/fcgi/do?id=1` → `<title>XPE 3115 IP</title>`, `Server: Easy Rtsp 1.0`
  / `EasyHttpServer`, ONVIF `:80`, RTSP só com autenticação Basic;
  MAC `48:51:cf:5a:4a:27`). O `192.168.18.99` (MAC `80:8f:e8:c3:40:e4`) **não**
  é o totem: é um **gravador Intelbras (linha CFTV, protocolo Dahua — porta
  `37777`; web `Intelbras`, RTSP `401 Digest`; já inventariado como BVR NVD
  1308)**, fora do escopo do DoorIA. `.98` casa com `XPE_IP` do env. O caminho
  RTSP do interfone é resolvido por `detect-cameras.sh` assim que a senha
  (`XPE_RTSP_PASSWORD`) for preenchida. Configuração de vídeo por env +
  `gen-go2rtc-config.sh` (`stacks/dooria/README.md` §Câmeras).