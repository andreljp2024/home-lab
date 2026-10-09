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

- **Pi-hole** (container) é o DNS local + ad-block da LAN.
- `/etc/resolv.conf` do host aponta para o **AdGuard**, não para o Pi-hole
  (decisão documentada: não alterar o DNS global do host).
- Consultas locais, quando necessário no host, devem usar o filtro explícito
  `dig @192.168.18.254 <nome>.home.arpa`.
- Nomes resolvidos para `192.168.18.254` (campo `dns.hosts` em `pihole.toml`):
  `homelab`, `traefik`, `pihole`, `ha`, `nvr`, `esphome`, `home`, `uptime`,
  `portaria` (`*.home.arpa`); além de `traefik.homelab.local` /
  `pihole.homelab.local`.
- No **próprio host** (navegador e quiosque da TV), como ele não usa o Pi-hole,
  estes nomes são resolvidos por `/etc/hosts` → `127.0.0.1` (linha única com
  `home`, `ha`, `esphome`, `nvr`, `pihole`, `uptime`, **`portaria`** e
  `traefik.homelab.local`; `kiosk.home.arpa` em linha própria). Ao adicionar um
  serviço novo atrás do Traefik, inclua o nome aqui ou o quiosque abrirá em
  branco (`2026-10-09`: faltava `portaria.home.arpa`).

Mostra a resolução local com:

```bash
dig @192.168.18.254 ha.home.arpa
```

## Redes Docker

| Rede | Uso |
|---|---|
| `proxy` | Traefik + serviços web (pihole, lightnvr, homepage, uptime-kuma, homeassistant, esphome, painel) |
| `automation` | Mosquitto (MQTT) — comunidade isolada, fora do Traefik |

## Superfície exposta

- **Nada** é exposto à WAN. Acesso externo é criptografado via VPN (Etapa 08).
- Host escuta na LAN: `22` (SSH), `53` (DNS), `80/443` (Traefik).
- Display local: console X11 (Fluxbox + Chromium) no perfil de vídeo
  `extend` — kiosk com a grade do NVR (`nvr.home.arpa/?cols=4&rows=4&controls=0`).

## Firewall

- `nftables` (via `iptables`/`ip6tables`): `INPUT` DROP por padrão, com
  loopback, ESTABLISHED, ICMP, DHCP e LAN `192.168.18.0/24` → `22/53/80/443`.
- Cadeia `DOCKER-USER` restringe entrada externa aos containers; retorno de
  saída preservado.
- Serviço: `homelab-firewall.service` (`After=docker`);
  script: `/opt/docker/scripts/firewall.sh` (`apply|rollback|status`).

## Segurança de rede

- Kernel: `/etc/sysctl.d/99-hardening.conf` (redirects off, syncookies,
  `icmp_echo_ignore_broadcasts`).
- DHCP do Docker tem DNS explícito definido em `/etc/docker/daemon.json`
  (evita containers sem DNS no boot).

## CFTV

- 10 câmeras IP na VLAN/LAN `192.168.18.0/24`, mapeamento (config do
  LightNVR/go2rtc):

  | Cam | IP | Observação |
  |---|---|---|
  | cam-01 | `192.168.18.13` | |
  | cam-02 | `192.168.18.14` | em lockout RTSP (pendência M4) |
  | cam-03 | `192.168.18.15` | |
  | cam-04 | `192.168.18.17` | |
  | cam-05 | `192.168.18.18` | |
  | cam-06 | `192.168.18.19` | |
  | cam-07 | `192.168.18.12` | |
  | cam-08 | `192.168.18.22` | |
  | cam-09 | `192.168.18.26` | |
  | cam-10 | `192.168.18.10` | Axis (endpoint `axis-media/media.amp`) |

- Todas servidas via LightNVR → `nvr.home.arpa`; go2rtc escuta em
  `1984` (rota `go2rtc`). As câmeras **não** são expostas individualmente na
  LAN além do NVR.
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