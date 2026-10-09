# Serviços

Detalhamento por serviço. Status conforme `HOME-SERVER.md`.
Legenda: ATIVO · CONFIGURADO · TESTADO · PLANEJADO · PENDENTE ·
NÃO IMPLEMENTADO.

## Índice

| Serviço | Imagem | Status | Acesso | Função |
|---------|--------|--------|--------|--------|
| Traefik | `traefik:v3.7.13` | ATIVO/TESTADO | `traefik.homelab.local` | Borda HTTP/HTTPS |
| Homepage | `ghcr.io/gethomepage/homepage:v2.4.0` | ATIVO/TESTADO | `home.home.arpa` | Painel central |
| Uptime Kuma | `louislam/uptime-kuma:2.5.5` | ATIVO/TESTADO | `uptime.home.arpa` | Disponibilidade |
| Pi-hole | `pihole/pihole@sha256:5b9c8cf5…` | ATIVO/TESTADO | `pihole.home.arpa` | DNS + bloqueio |
| Home Assistant | `homeassistant/home-assistant:2026.9.4` | ATIVO/TESTADO | `ha.home.arpa` | Automação |
| Mosquitto | `eclipse-mosquitto:2.1.2-alpine` | ATIVO/TESTADO | rede `automation` | Broker MQTT |
| ESPHome | `ghcr.io/esphome/esphome:2026.9.1` | ATIVO (sem dispositivo) | `esphome.home.arpa` | Device builder |
| LightNVR | `ghcr.io/opensensor/lightnvr@sha256:8e0df8cb…` (0.42.9) | ATIVO/TESTADO | `nvr.home.arpa` | CFTV/gravação |
| DoorIA | `dooria-app:homolog` + Asterisk/go2rtc/Postgres | ATIVO (HOMOLOGAÇÃO) | `portaria.home.arpa` | Porteiro/interfone IP |
| WireGuard/Tailscale | — | NÃO IMPLEMENTADO | — | VPN |
| Zigbee2MQTT/Z-Wave/Matter | — | NÃO IMPLEMENTADO | — | Rádio/automação |

Serviços **proibidos** de instalar por decisão: Zigbee2MQTT, Z-Wave,
Matter, OpenThread, Node-RED, Frigate, Grafana, Prometheus, InfluxDB,
Portainer, Cockpit (Etapa 16 §30).

---

## Traefik

- Função: reverse proxy de borda; TLS interno (self-signed), middlewares.
- Dependências: Docker socket (ro); rede `proxy`.
- Config: `stacks/traefik/traefik.yml`; dinâmica em `configs/traefik/dynamic`.
- Verificação: `curl -kI https://ha.home.arpa` (302/200); dashboard
  `https://traefik.homelab.local`.
- Problema conhecido: `traefik.home.arpa` resolve no Pi-hole mas o router
  do dashboard só atende `traefik.homelab.local` (retorna 404). Documentado.
- Dashboard protegido por BasicAuth (`traefik-auth`; M1 resolvido em 2026-10-03).
- Logs: `access.log` + `traefik.log` em `/opt/docker/logs/traefik` (montados
  em `/var/log/traefik`), rotacionados por `/etc/logrotate.d/traefik`
  (`size 20M`, mantém 7, `compress`, `copytruncate`; 2026-10-08).

## Homepage

- Função: painel central (dashboard) do Home Lab — interface operacional.
  **NÃO** substitui os scripts de monitoramento/alertas (Etapas 18/20) nem
  o Uptime Kuma (Etapa 28), conforme §15. Etapa 29: reorganizado em grupos —
  **Monitoramento** (widget Uptime Kuma + widget `resources`),
  **Infraestrutura** (Home Server, Traefik, Pi-hole), **Automação** (Home
  Assistant, ESPHome), **Câmeras** (LightNVR) e **Portaria** (DoorIA; widget
  `customapi` em `http://dooria-app:3000/api/v1/health` — homologação);
  widgets `resources`
  (CPU/RAM/uptime/disco do host lidos de `/proc`) e `datetime`. Status dos
  containers vem da integração Docker; widget Kuma
  (`type: uptimekuma`, `url: http://uptime-kuma:3001`, `slug: homelab`).
- Acesso: `https://home.home.arpa` (Traefik + TLS interno) com BasicAuth
  (`homepage-auth`). **Sem portas publicadas** no host.
- Acesso do quiosque (2026-10-05): `https://kiosk.home.arpa` — **mesmo serviço,
  sem BasicAuth**, restrito a `ipAllowList` (`127.0.0.1/32` e `172.18.0.1/32`).
  Motivo: o Chromium do quiosque não tem keyring, então não consegue
  descriptografar a credencial cifrada no Login Data e travava num diálogo de
  login. Definido em `configs/traefik/dynamic/kiosk.yml`; o hostname é
  resolvido via `/etc/hosts` (`127.0.0.1 kiosk.home.arpa`) e precisa constar em
  `HOMEPAGE_ALLOWED_HOSTS` (o Next.js devolve 400 para host nãoallowed).
  `home.home.arpa` segue com BasicAuth para uso manual.
- Dependências: Docker socket (ro) para status/stats; rede `proxy`;
  Pi-hole (DNS de `home.home.arpa`); Traefik (acesso). Não é dependência de
  nenhum outro serviço.
- Config: `config/management/homepage/` (`services.yaml`, `settings.yaml`,
  `widgets.yaml`, `docker.yaml`, `bookmarks.yaml`) + customização visual
  `custom.css`/`custom.js`. Backup em `backups/homepage/`.
- Visual (2026-10-03): paleta `indigo`, dark com fundo aurora animado,
  cards em glassmorphism, hover com glow e spotlight, ícones por grupo e
  entrada escalonada. `fullWidth`, `cardBlur: md`, Quick Launch local
  (sem busca na internet). Atalho `/` foca a busca; `custom.js` só carrega
  após autenticação (seguro para os assets). Não muda rede/exposição.
  **Superado em 2026-10-05** pelo tema claro/escuro abaixo.
- Visual (2026-10-05): tema **claro/escuro** com toggle em runtime.
  - O Homepage monta a paleta em `--color-50..900` na classe `theme-indigo`
    do `<html>`; o `custom.css` redefine essas variáveis — é a sanctioned
    extension point, sem `!important` e sem depender de utilitárias.
  - **Escuro = "matrix"**: fundo **preto puro** (`#000`), texto verde
    (`rgb(34 255 72)`), fonte monoespaçada, *glow* de duas camadas e corrimas
    de terminal sutis (desligadas sob `prefers-reduced-motion`). Cartões em
    `rgb(13 13 13)` — um degrau acima do fundo para não colapsar visualmente.
  - **Claro**: neutro frio (slate), alto contraste.
  - Escolha persistida em `localStorage` (`hp-theme`); um `MutationObserver`
    reimpõe a escolha quando o React reescreve a classe do `<html>`.
    `settings.yaml` mantém `theme: dark` como padrão renderizado pelo
    servidor (evita *flash* no primeiro carregamento).
  - Contraste medido por CDP em 1920x1080: **106 trechos de texto, 0 cores de
    texto fora da rampa verde, 0 falhas WCAG** (pior caso 11.98:1),
    0 overflow, 0 elementos cortados, `lang="pt-BR"`, fundo `rgb(0 0 0)`.
  - **O Tailwind do Homepage compila `gray`/`slate`/`zinc`/`neutral`/`stone` em
    hex literal**, então sobrescrever `--color-*` **não** alcança esse texto
    (ficava `rgb(159 159 159)`). As variáveis `--color-<família>-*` são
    redefinidas para a rampa verde **e** há uma regra por seletor de classe
    (`[class*="text-gray-"]` etc.) com `!important`, que é o que de fato
    resolve. Cores de status (`good`/`warn`/`danger`) foram preservadas.
  - Rollback: `config/management/homepage/.bak/custom.{css,js}.20261005-203019`
    e `.bak/custom.css.20261005-215712` (tema preto/verde).
- Gotcha do Homepage 2.4.0: `custom.js` **é** suportado, mas não há
  referência a ele em `/app/src` (a imagem standalone não embarca todo o
  `src`). A injeção só aparece no bundle compilado
  (`/app/.next/static/chunks/pages/index-*.js`) e é `next/script`
  `afterInteractive` — logo, **não aparece no HTML de um `curl`** e só roda
  após a hidratação. Buscar por `custom.js` no `src` dá conclusão errada.
  Também existe `src/components/toggles/theme.jsx`, mas **nada o importa**
  (código morto); o toggle foi escrito à mão no `custom.js`.
- Integração Docker: socket montado **somente leitura**; status/stats via
  `/api/docker/statuses?server=homelab`. Risco aceito/documentado: o socket
  permite ler metadados dos containers (inclusive variáveis de ambiente)
  pela aplicação; mitigado com `:ro`, `cap_drop: ALL`, LAN + BasicAuth.
- Verificação: `401` sem credencial e `200` com credencial;
  `/api/docker/statuses?server=homelab` (status dos containers em execução —
  13 com o stack DoorIA em homologação).

## Uptime Kuma

- Função: camada **visual** de disponibilidade (UP/DOWN, latência, histórico)
  dos serviços. Complementa — **não substitui** — o health-check local, os
  alertas (Etapa 20) e as proteções do LightNVR (Etapa 23), §2/§5.
- Acesso: `https://uptime.home.arpa` (Traefik + TLS interno). **Sem portas
  publicadas**; autenticação própria do Kuma (`admin`; **2FA desativado** em
  2026-10-03 a pedido do operador). Senha em `/root/.kuma-admin-pass` (600) —
  nunca documentada. O segredo TOTP (`/root/.kuma-2fa`) foi removido.
- Dependências: rede `proxy`; Traefik (acesso); Pi-hole (DNS do nome). Não é
  dependência de nenhum outro serviço.
- Config: `stacks/management/uptime-kuma/compose.yaml` e `bootstrap.js`.
  Dados persistentes (SQLite) em `data/management/uptime-kuma/kuma.db`.
  Backup em `backups/uptime-kuma/`. O `error.log` do Kuma é rotacionado por
  `/etc/logrotate.d/uptime-kuma` (`size 20M`, mantém 3, `copytruncate`);
  em 2026-10-08 estava em **140 MB** por um erro repetido (`SQLITE_CONSTRAINT`
  em `stat_minutely`, já cessado) — truncado.
- Monitores (6, intervalos 120–180 s, `maxretries` 1):
  `Pi-hole DNS` (DNS `home.home.arpa` via container `pihole`), `Traefik`
  (TCP `traefik:443`), `Homepage` (HTTP `homepage:3000`, Host interno),
  `Home Assistant` (`homeassistant:8123`), `ESPHome` (`esphome:6052`),
  `LightNVR` (`lightnvr:8080`). Status page pública `homelab`.
- Rede/sem-círculo: os monitores falam direto com os containers na rede
  `proxy` (não pelo IP do host, bloqueado pelo firewall para a ponte Docker;
  e o Traefik usa `sniStrict`). O DNS é testado por monitor dedicado, sem
  criar dependência circular (§14).
- Sem docker.sock (§9). `cap_drop: ALL`, `no-new-privileges`.
- Sem canal de notificação configurado (sem credenciais) — **PENDENTE** (§20).
- Verificação: `/api/status-page/homelab` e `.../heartbeat/homelab`; testes
  DOWN/RECOVERED documentados no relatório.

## Pi-hole

- Função: DNS da LAN e bloqueio de anúncios.
- Dependências: nenhuma (roda na rede `proxy`); upstream `94.140.x`/1.1.1.1/8.8.8.8.
- Registros locais para 6 nomes `.home.arpa`.
- **Integração RouterOS**: DONE (2026-10-06) — DNS da LAN aponta **primário
  `192.168.18.254`** (Pi-hole) e **secundário `94.140.14.14`** (AdGuard), em
  `/ip dns` e no DHCP network.
- **SERVFAIL "pontual" (2026-10-06)**: investigação concluída — **não** é bloqueio
  nem NXDOMAIN real. Quando o host satura CPU (load >8), o FTL expira a resposta
  UDP dos upstreams (timeout 2 s) e entrega `SERVFAIL` em rajada (ex.: 688 no
  dia, crescendo 15:33→15:59 com load 7.8→13.2, e 0 após 16:01). Disparadores
  observados: restart do FTL e pico de CPU do kiosk/Cromio + NVR + go2rtc no
  i3 M380 (2c/4t). `update.pi-hole.net`/`fetch.traefik.io` retornam NXDOMAIN
  **legítimo** (não existem; NXDOMAIN até via 1.1.1.1). Bloqueios (158/dia)
  são ad-block normais (ogads, doubleclick).
- Imagem fixada por digest (2026-10-03) — atualização consciente.
- Verificação: `dig @192.168.18.254 google.com`.

## Home Assistant

- Função: automação local. Integrações: sun, analytics, backup, go2rtc,
  mqtt. Sem integração de câmera (0 entidades camera).
- Dependências: Mosquitto (MQTT), Traefik (acesso). NÃO é dependência do
  LightNVR.
- Config: `config/automation/homeassistant` (owner `admin`; senha em
  `/root/.ha-owner-pass`, 600).
- Automações: vazias. `config/automation/homeassistant/AUTOMATIONS.md`
  documenta a preparação.
- Repairs abertos: `country_not_configured`, `http.deprecated_yaml`,
  `http.yaml_still_present_after_migration`.
- Verificação: `curl -kI https://ha.home.arpa`.

## Mosquitto

- Função: broker MQTT interno. `allow_anonymous false`, ACL restritiva.
- Usuários: `homeassistant` (HA), `healthcheck` (só `$SYS`).
- Dependência de: Home Assistant (consumidor). Não publicado no host.
- Verificação: pub/sub em `telemetry/#` (Etapa 24 teste 06).

## ESPHome

- Função: compilar/gerenciar firmware ESP. Sem dispositivos reais.
- Acesso via Traefik com BasicAuth (`esphome-auth`).
- Dependência: nenhuma crítica. Verificação: HTTP 401 sem credencial.

## LightNVR

- Função: CFTV — gravação contínua das **10 câmeras** (1080p H.264; 15 fps nas
  Hikvision desde 2026-10-08, ~2 Mbps/câmera ≈ ~8 GB/h, **1 dia de retenção**)
  no HDD de 1 TB.
- Dependências: HDD montado; câmeras na LAN. **NÃO** depende do HA.
- Scripts: guard do HDD (2 min) + `nvr_cam_*` no health-check (5 min).
- Verificação: novo segmento em `/opt/lightnvr-recordings`;
  `curl -kI https://nvr.home.arpa`.
- Transporte ao vivo: **WebRTC desabilitado** (`webrtc_disabled = true` no
  `lightnvr.ini`, 2026-10-08) — o UDP 8555 não é publicado e o candidato
  `*:8555` cai no IP Docker, então o Live View usa **MSE/HLS** via Traefik.
  Detalhes/rollback em `stacks/lightnvr/README.md` e `CHANGELOG.md`.
- Substream (2026-10-06): `sub_stream_url` nas 10 cams (`Channels/102` / Axis
  `?resolution=640x360`) — preview da grade em 640x360; gravação/fullscreen
  sempre na stream principal (limitação do app).
- Problemas conhecidos: `MP4Writer EIO` intermitente (arquivos válidos),
  ONVIF discovery periódico quebrado upstream (usar o botão). Logs internos
  rotacionados por `/etc/logrotate.d/lightnvr` (desde 2026-10-03).
- Visualização ao vivo: grade **3×4** forçada por URL (`?cols=3&rows=4`; link do
  Homepage já a inclui) — a UI da 0.42.9 só oferece grade quadrada. Detalhes em
  `stacks/lightnvr/README.md`.

## DoorIA (porteiro/interfone) — HOMOLOGAÇÃO

- Função: porteiro eletrônico IP que opera o **interfone Intelbras
  XPE-3115-IP** (ver §10 de `HOME-SERVER.md`) com política de acesso, painel
  web e roteamento de chamadas SIP. Reúne 4 containers: `dooria-postgres`
  (Drizzle/PostgreSQL 16), `dooria-app` (Node/Express + React), `dooria-asterisk`
  (SIP/PJSIP) e `dooria-go2rtc` (vídeo/WebRTC).
- Status: **ATIVO/CONFIGURADO, TESTADO (software)** — stack em homologação
  (`NODE_ENV=development`, `HARDWARE_MODE=simulated`). Issues de 2026-10-09.
- Acesso: painel **só via Traefik** em `https://portaria.home.arpa` (TLS
  interno); app sem `ports`, sem `network_mode: host`.
- Dependências: `dooria-net` interna; `proxy` (Traefik) só para o app. Não é
  dependência de nenhum outro serviço.
- Config: `stacks/dooria/` (`docker-compose.yml`, `config/asterisk/*`,
  `config/go2rtc/go2rtc.yaml`, `README.md`). Segredos em
  `secrets/dooria/app.env` (600, fora do Git); `pjsip.conf`/`manager.conf` são
  gerados em runtime.
- Verificação: `docker exec dooria-app wget -qO- http://127.0.0.1:3000/api/v1/health/ready`;
  `docker exec dooria-asterisk asterisk -rx 'pjsip show endpoints'`.
- **Pendências (bloqueiam go-live):** habilitar SIP no XPE e registrar o ramal
  `xpe3115`; preencher `CONDO_*`/`XPE_RTSP_PASSWORD` reais; testar áudio
  bidirecional e DTMF `*07`/`*08`; só então `NODE_ENV=production`. Ver ADR-027.

## Console local (Fluxbox + Chromium + Homepage)

- Função: console físico de operação — transforma o notebook em terminal
  dedicado ao Homepage. Status **ATIVO/CONFIGURADO** (boot automático via
  autologin na `tty1` — ver `RUNBOOK.md`; ex.: reboot 2026-10-06 anterior não
  subia o quiosque; recuperação manual registrada em `RUNBOOK.md`).
- Componentes: X.Org 1.21.1.16 + `xserver-xorg-video-intel`, Fluxbox 1.3.7,
  Chromium 154.0.8037.92 (modo quiosque), `xterm`, `scrot`. **Sem** display
  manager; o X sobe no boot pelo autologin do `getty@tty1` (drop-in
  `/etc/systemd/system/getty@tty1.service.d/autologin.conf`) → `.bash_profile`
  → `startx`, que cria a sessão logind no seat0/tty1 (`-keeptty -auth`) — o
  caminho validado em boot. A unit `homelab-kiosk.service` está **desabilitada**
  como reserva (no boot ela subia X sem sessão logind e o DRM era revogado).
- Launcher `/usr/local/bin/homelab-kiosk` (755): aguarda o backend do
  quiosque responder HTTP 2xx (timeout 360 s — evita tela branca no boot), apaga
  os dados de sessão do Chromium (`limpar_sessao`, para não restaurar a última
  aba após desligamento sujo) e abre
  `https://kiosk.home.arpa` em `--kiosk --disable-gpu` com backoff de
  reinício; confiança TLS ancorada por SPKI (ver ADR-018). O cache de disco do
  Chromium é **limitado** (`--disk-cache-size=64M`, `--media-cache-size=128M`);
  sem isso o cache do kiosk (vídeo HLS na grade do NVR) chegou a **1,6 GB**
  (2026-10-08). Como o `--kiosk`
  do Chromium abre no monitor onde a janela nasce (não no primário do X), o
  launcher calcula o offset da saída conectada **não-primária** via `xrandr` e
  injeta `--window-position=<X>,<Y>` — descoberta por nome, igual ao
  `homelab-display` (nomes de output não são fixos). `HOMELAB_KIOSK_WINDOW="X,Y"`
  sobrescreve. Sem saída não-primária (perfis `hdmi`/`notebook`) não há flag e
  o `--kiosk` preenche a tela única.
  - Ao reiniciar o launcher: **parar o launcher antes** e matar os Chromium com
    `pgrep -x chromium`. Só matar o Chromium pelo PID "filho do launcher" deixa
    um órfão (`ppid=1`) segurando o lock do profile, e o launcher entra em
    laço com `Opening in existing browser session.`.
- Reinício/encerramento pelo Fluxbox: `Ctrl+Alt+K` encerra, e o item de menu
  *Reiniciar quiosque* encerra e sobe de novo. Ambos usam
  `pkill -x -f "/bin/sh /usr/local/bin/homelab-kiosk"` + `pkill -x chromium`.
  **Nunca** `pkill -f homelab-kiosk` sem colchetes: o item roda via `/bin/sh -c`,
  a própria linha de comando cita o caminho e o shell se auto-mata (SIGTERM)
  antes de o `nohup` seguinte rodar — o quiosque some e não volta. O padrão entre
  colchetes não resolve (o resto da linha ainda casa). `pkill -x chromium` casa
  o *nome* do processo, então é seguro.
- Energia: suspensão/hibernação mascaradas
  (`/etc/systemd/logind.conf.d/10-homelab-console.conf`).
- Tela **sempre ligada** (2026-10-08): `~/.fluxbox/startup` desliga o descanso
  de tela, o blanking do X e o DPMS (`xset s off; xset s noblank; xset dpms 0 0 0;
  xset -dpms`) — o painel não desliga por inatividade.
- Autostart `~/.fluxbox/startup`; atalhos/menu em `~/.fluxbox/{keys,menu}`.
- Dependências: Homepage (painel), Traefik/TLS, Pi-hole (DNS de
  `home.home.arpa`) e `/etc/hosts` do host (`kiosk.home.arpa` → 127.0.0.1),
  servidor X.
- Verificação: `pgrep -x Xorg/fluxbox/chromium`; janela em fullscreen
  (`_NET_WM_STATE = FULLSCREEN`). Recuperação em `RUNBOOK.md` (Console).
- Vídeo (Etapa 30): perfis de orientação e multi-monitor via
  `/usr/local/bin/homelab-display` (`normal/90/180/270/notebook/hdmi/extend/
  mirror`, `restore`), com outputs reais `LVDS-1`/`HDMI-1`; sem daemon de
  hotplug. Ver `HOME-SERVER.md` §31.
  - Perfil salvo em `~/.config/homelab-display.profile`, hoje **`extend`**
    (painel do notebook + monitor externo à direita). Como o `extend` marca o
    painel interno como primário, é o `--window-position` do launcher que
    joga o quiosque no monitor externo. Monitor plugado após o boot **não**
    entra no layout sozinho: rode `homelab-display extend` (ou `hdmi`/`mirror`).
- Ordem das câmeras na grade do NVR (só relevante quando a TV roda a grade,
  via `HOMELAB_KIOSK_URL` — o padrão desde a Etapa 35 é a Homepage): o LightNVR
  ordena a grade 4×4 via
  `localStorage["lightnvr-camera-order"]` no perfil do Chromium do kiosk
  (`~/.config/chromium-kiosk`) — um array com os **nomes** dos streams (sem o
  sufixo `_sub`) na ordem de exibição. Sem essa chave, a grade usa a ordem do
  banco (por id de criação, `cam-01`…`cam-10`, que mistura os IPs). Definida em
  2026-10-06 para ordem **crescente de IP**:
  `cam-10(.10), cam-07(.12), cam-01(.13), cam-02(.14), cam-03(.15), cam-04(.17),
  cam-05(.18), cam-06(.19), cam-08(.22), cam-09(.26)`. Como é persistida no
  perfil do navegador, sobrevive a reboots — se o kiosk for recriado com outro
  profile, redefinir. Para inspecionar/ajustar: relance o Chromium com
  `--remote-debugging-port=9222`, use
  `localStorage.setItem("lightnvr-camera-order", JSON.stringify([...]))` via
  CDP (helper seguro em `/opt/scripts/cdp-eval.py`) e recarregue.
  - **IMPORTANTE**: o `localStorage` só persiste se o kiosk gravar no disco.
    Já houve regressão porque
    `~/.config/chromium-kiosk/Default/Local Storage/leveldb` ficou
    `root:root 775` (criada em execução antiga como root) — sem escrita do
    `andreljp`, a chave vivia só em memória e sumia a cada religada
    (sintoma: `.17`/`.18` preto + grade fora de ordem). Verificar dono:
    `ls -ld ~/.config/chromium-kiosk/Default/Local\ Storage/leveldb`; corrigir
    com `chown -R andreljp:andreljp .../leveldb`.

> **Recuperação (Etapa 31.4):** todos os arquivos do console (unit, autologin,
> `~/.xinitrc`, `~/.bash_profile`, `.fluxbox/*`, `/usr/local/bin/homelab-kiosk`,
> `/usr/local/bin/homelab-display` + links, `/usr/local/sbin/homelab-kiosk-x11`)
> estão **versionados no Git** em `host/` (ver `host/README.md` — instalação e
> verificação). O perfil `~/.config/chromium-kiosk/` (credenciais + `localStorage`)
> é **recriação manual** após rebuild.

## Não implementados (referência)

- VPN: nenhuma instalada; acesso remoto apenas LAN.
- Rádio/Zigbee/Z-Wave/Matter/Thread: nenhum.
- Observabilidade pesada (Grafana/Prometheus/InfluxDB): nenhuma.
