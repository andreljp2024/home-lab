# Homepage — painel central (Etapa 30.1)

Painel do Home Lab: `https://home.home.arpa` (LAN, com basicAuth na borda).
Também servido localmente ao kiosk via rota `kiosk.home.arpa` (sem auth, só
allowlist de origem).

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

## Celular na mesma rede ("não foi possível encontrar o endereço")

- Causa (confirmada 2026-10-10): o celular usa o DNS automático do roteador
  (`192.168.18.1`), que responde **NXDOMAIN** para `*.home.arpa`. Só o
  Pi-hole (`192.168.18.254`) resolve esses nomes (`host-record` em
  `data/pihole/dnsmasq/99-local.conf`). Sem DNS não há conexão — nada chega
  ao Traefik (logs sem origem mobile). Firewall e rotas estão corretos.
- Correção imediata (no celular, por rede Wi-Fi): DNS manual/estático =
  `192.168.18.254` (Android: Wi-Fi → rede → Privacidade/DNS; iOS: Wi-Fi →
  ⓘ → Configurar DNS → Manual). Desative "DNS privado" (DoT) ou ele
  contorna o Pi-hole. Depois abra `https://home.home.arpa` e entre com o
  basicAuth (usuário em `homepage-auth.htpasswd`, senha em
  `secrets/traefik/homepage_pass.txt`).
- Correção definitiva (manual, uma vez no RouterOS): encaminhamento
  condicional `home.arpa → 192.168.18.254` (ex.: `/ip dns static add
  name=home.home.arpa address=192.168.18.254` ou `forward-to` do domínio),
  para todos os aparelhos sem tocar em cada um.
- Validado 2026-10-10 simulando o celular (DNS Pi-hole + UA Android):
  `home.home.arpa` → 401 sem auth e **200** com auth; `kiosk.home.arpa` da
  LAN → 403 (proposital).

## Grupos atuais (services.yaml)

| Grupo | Serviços |
|---|---|
| Monitoramento | Uptime Kuma |
| Infraestrutura | Home Server, Traefik, Pi-hole |
| Automação | Home Assistant, ESPHome |
| Câmeras | LightNVR |
| Portaria | DoorIA (homologação) |

## Notas operacionais

- Kiosk do monitor: `/usr/local/bin/homelab-kiosk` apaga os dados de sessão do
  Chromium (`limpar_sessao`) **antes de cada start**, para que um desligamento
  sujo (`exit_type: Crashed`) não faça a TV restaurar a última aba (ex.: o Live
  View do NVR) em vez de abrir a Homepage. Efetivo após reiniciar o launcher
  (reboot ou `kill` do processo + relançar); não é serviço systemd.
- Cartão LightNVR (`https://nvr.home.arpa/`): o **comentário no YAML** informa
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