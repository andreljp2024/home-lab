# Homepage — painel central (Etapa 30.1)

Painel do Home Lab: `https://home.home.arpa` (LAN, com basicAuth na borda).
Também servido localmente ao kiosk via rota `kiosk.home.arpa` (sem auth, só
allowlist de origem).

## Stack / identidade

- Container: `homepage` — imagem `ghcr.io/gethomepage/homepage:v2.4.0` (tag).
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

## Grupos atuais (services.yaml)

| Grupo | Serviços |
|---|---|
| Monitoramento | Uptime Kuma |
| Infraestrutura | Home Server, Traefik, Pi-hole |
| Automação | Home Assistant, ESPHome |
| Câmeras | LightNVR |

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

> Fonte: `config/management/homepage/*`, `README.md` (§Homepage),
> `CHANGELOG.md` (temas 2026-10-05/06).