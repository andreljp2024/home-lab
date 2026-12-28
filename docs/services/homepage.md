# Homepage — painel central (Etapa 30.1)

Painel do Home Lab: `https://home.home.arpa` (LAN, com basicAuth na borda).
Também servido localmente ao kiosk via rota `kiosk.home.arpa` (sem auth, só
allowlist de origem).

## Acesso remoto público (Cloudflare Tunnel)

- `https://home.ai.slz.br/` → Homepage (mesma credencial basicAuth; tráfego
  chega ao Traefik com Host `192.168.18.254`, porta LAN `homelan` 8082).
- LightNVR: `https://home.ai.slz.br/nvr/` (rotas em
  `configs/traefik/dynamic/public-nvr.yml`; API, páginas e assets cobertos).
  WebSocket público em `wss://home.ai.slz.br/go2rtc/api/ws?src=<camera>`
  (cookie `session` do NVR); o nginx interno `:8082` alinha
  `Host: home.ai.slz.br` ao `Origin` público e remove o BasicAuth do Homepage
  no handshake. Validado `101`; sem auth/sessão `401`. No HTTPS público o
  login passa pelo proxy interno `:8083` (`nvr-login-public`), que marca o
  cookie `session` com `Secure` via `CF-Visitor`; na LAN HTTP/IP ele permanece
  sem `Secure`. O middleware `nvr-strip-auth` descarta o `Authorization` do
  Homepage após a validação do Traefik; o LightNVR só recebe a sessão própria.
- AdGuard Home: `https://home.ai.slz.br/adguard/` (rotas em
  `configs/traefik/dynamic/public-adguard.yml`). O nginx do `painel-traefik`
  (porta interna 8081) remove o prefixo e reescreve redirects/links
  absolutos do AdGuard para `/adguard/...`; `/adguard` redireciona para
  `/adguard/` e, sem sessão AdGuard, para `/adguard/login.html`. Login,
  recuperação de senha, instalação e assets são servidos sob o prefixo. O
  Nginx remove o `Authorization` do Homepage antes do AdGuard, que valida o
  login próprio em cookie; login público e `/adguard/control/status` com
  cookie retornam `200` (sem cookie, `401`). No HTTPS público o Nginx repassa
  `X-Forwarded-Proto: https` e marca `agh_session` com `Secure` via
  `proxy_cookie_flags` condicionado ao `CF-Visitor`; na LAN por HTTP/IP o
  cookie continua sem `Secure` para preservar o login em
  `http://192.168.18.254:8082/adguard/`.
- DoorIA: o cartão aponta para `https://sevilla.ai.slz.br/` (já público pela
  ADR-034), utilizável também fora da LAN.
- Todas as rotas públicas passam por `homepage-auth@file`; sem auth retornam
  401. Depois da validação, `strip-homepage-auth` (Homepage/fallback NVR) e
  `nvr-strip-auth` (rotas do NVR) descartam o header `Authorization`, para que
  a senha do painel não chegue aos backends. `nvr.ai.slz.br` ainda aponta para o NOC (`200.80.127.91`) e não deve
  ser usado; para subdomínios próprios seria necessário DNS/Public Hostname
  no painel Cloudflare.
- Links públicos ficam em `config/management/homepage/services.yaml`; os
  demais serviços seguem com links internos (`*.home.arpa`) por segurança.

## Stack / identidade

- Container: `homepage` — imagem `ghcr.io/gethomepage/homepage:v2.4.0` **com
  pin por digest** (`sha256:643bd0be…`; v2.4.0 é a release mais recente do
  upstream, verificado em 2026-10-09). ghcr.io acessível; registry-1 (Docker
  Hub) segue bloqueado nesta janela.
- Rede: `proxy`. Porta interna 3000. Socket do Docker montado **ro**
  (integração com containers = status/CPU/RAM dos cartões).

## Configuração

- Raiz: `/opt/docker/config/management/homepage/` (app config).
  - `settings.yaml` — título/tema/idioma/leiaute dos grupos.
  - `services.yaml` — serviços reais (grupos: Monitoramento, Infraestrutura,
    Automação, Câmeras). **Somente links funcionais.**
  - `bookmarks.yaml`, `widgets.yaml`, `docker.yaml`, `kubernetes.yaml`,
    `proxmox.yaml` — integrações/URLs.
  - `custom.css` / `custom.js` — tema "matrix" (preto/verde) e animações.
  - `settings.yaml`: `disableIndexing: true`, `disableUpdateCheck: true`.

## Acesso / segurança

- `home.home.arpa` → basicAuth `homepage-auth@file` (LAN + TLS local).
- `kiosk.home.arpa` → **sem** basicAuth: allowlist de origem (só host).
  Motivo: Chromium em kiosk não responde ao desafio 401 (sem keyring para
  decifrar o `Login Data`). Ver `configs/traefik/dynamic/kiosk.yml`.
  **NÃO usar no celular**: de fora do host devolve 403 de propósito.

## Celular na mesma rede (sem trocar DNS no aparelho)

- Endereço direto: **`http://192.168.18.254:8082`** (funciona mesmo com DNS
  do roteador/externo, ex. `94.140.14.14`, que dá NXDOMAIN para
  `*.home.arpa`). O navegador pede o login (basicAuth, mesma credencial do
  acesso por nome) e entra. Validado 2026-10-10 com UA Android: 401 sem auth,
  **200** com auth, página renderizando.
- Como funciona: entrypoint `homelan` (:8082) no Traefik + rota
  `Host(192.168.18.254)` com basicAuth (`configs/traefik/dynamic/homelan.yml`).
  Sem redirect HTTPS/HSTS de propósito (https por IP é inviável com
  `sniStrict` + sem cert público p/ IP). Compromisso: HTTP em LAN confiável
  (WPA), login obrigatório; o acesso primário segue `https://home.home.arpa`.
- Widgets validados visualmente (2026-10-10, Chromium headless 1366×900 na
  rota kiosk): docker stats em todos os cartões (CPU/Mem/RX/TX coloridos),
  Uptime Kuma (6 no ar, 100%), DoorIA (STATUS ok, DB connected), zero erros.
  Nota de teste: screenshots headless com credencial embutida na URL exibem
  "Erro da API" porque o Chromium não propaga esse auth para os `fetch`
  internos — artefato do harness, não do produto (navegador real após login
  e kiosk rendem íntegros).
- Proteção: **LAN-only** (DOCKER-USER dá DROP fora de `192.168.18.0/24`) e
  `HOMEPAGE_ALLOWED_HOSTS` inclui o IP com e sem porta (o Homepage valida o
  Host com a porta: `192.168.18.254:8082`).
- Alternativa (com DNS): apontar o Wi-Fi do celular para `192.168.18.254`
  (AdGuard Home) e usar `https://home.home.arpa`; definitivo via encaminhamento
  condicional `home.arpa → .254` no RouterOS (manual).
- `kiosk.home.arpa` no celular dá 403 de propósito (só o próprio host).

## Grupos atuais (services.yaml)

| Grupo | Serviços |
|---|---|
| Monitoramento | Uptime Kuma |
| Infraestrutura | Home Server, Traefik, AdGuard Home |
| Automação | Home Assistant, ESPHome |
| Câmeras | LightNVR |
| Portaria | DoorIA (produção web) |

## Notas operacionais

- Kiosk do monitor: `/usr/local/bin/homelab-kiosk` apaga os dados de sessão do
  Chromium (`limpar_sessao`) **antes de cada start**, para que um desligamento
  sujo (`exit_type: Crashed`) não faça a TV restaurar a última aba (ex.: o Live
  View do NVR) em vez de abrir a Homepage. Efetivo após reiniciar o launcher
  (reboot ou `kill` do processo + relançar); não é serviço systemd.
- Cartão "Home Server" usa `href: /` (resolve para o host atual: LAN ou
  `https://home.ai.slz.br/`); NVR e AdGuard apontam para os subcaminhos públicos
  em `https://home.ai.slz.br/`.
- Cartão LightNVR (atualmente `https://home.ai.slz.br/nvr/`; LAN em
  `https://nvr.home.arpa/`): o **comentário no YAML** informa
  que, no LightNVR **0.42.9**, `cols`/`rows` na query string **não são
  honrados** — a grade é definida pela UI (seletor de grade quadrada). O kiosk
  do monitor usa `?cols=4&rows=4&controls=0`, mas é o controle do kiosk, não o
  cartão.
- Sem credenciais em `*.yaml` (segredos só em `secrets/`).
- Responsivo 2026-10-09 (Chromium headless 390/768/1366, overflow 0, sem
  erros): botão flutuante `#hp-rot-toggle` ("Rotação") cobria cards no
  mobile → vira ícone 38×38 abaixo de 768px (`custom.css`).
- Layout denso 2026-10-09 (cabe na mesma tela, sem rolagem):
  `Câmeras` + `Portaria` (1 card cada) dividem a fileira em ≥1280px
  (seções marcadas via `custom.js` → `data-hp-group`); em altura ≤800px
  compacta títulos, esconde descrições dos cards, aperta stats, recolhe
  rodapé e limita ícones a 28px. Medido: **overflow 0 em 1920×1080 e
  1366×768**; mobile 390 fica ~45% mais compacto (rola moderado).
  Todo o conteúdo funcional é preservado (nada é removido, só reespaçado).
- Kiosk/TV 1920×1080 e tema claro verificados em 2026-10-09 (Chromium
  headless): tudo em uma tela, sem erros; descrições voltam em telas altas.
- Idioma: shell segue o locale do browser (kiosk/TV com `LANG=pt_BR` exibe
  PT; headless en-US exibe EN); rótulos de config sempre PT. Sem ação.
- Log `warn: Failed to update prerender cache ... EACCES` (pré-existente,
  1 ocorrência em 60m): imagem roda não-root e `.next` é read-only; só afeta
  revalidação ISR, sem impacto funcional.
- Tema estilo Grafana 2026-10-10 (`custom.css`): dark neutro `#111217` com
  painéis `#1e1e24`, texto cinza-claro, destaque azul `#5794f2`, status
  verde/laranja/vermelho (`#73bf69/#ff9830/#f2495c`), sem brilho nem
  scanlines, fonte Inter/sistema. `blockHighlights` acompanham no
  `settings.yaml`.
- Idioma (resolvido 2026-10-10): shell segue o locale do browser — kiosk/TV
  (`LANG=pt_BR`) exibe PT, headless en-US exibe EN; rótulos de config sempre
  PT. Variação vista nos testes era artefato do ambiente headless. Sem ação.

> Fonte: `config/management/homepage/*`, `README.md` (§Homepage),
> `CHANGELOG.md` (temas 2026-10-05/06).