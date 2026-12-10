# Traefik — proxy reverso (Etapa 30.1)

Proxy reverso do Home Lab: roteia `*.home.arpa` (e `*.homelab.local`), TLS
local autoassinado, middlewares de segurança e autenticação na borda.

## Stack / identidade

- Container: `traefik` — imagem `traefik:v3.7.13` (**digest fixado**).
- Rede: `proxy` (externa). Docker provider `exposedByDefault: false`
  (serviços optam em ser expostos).
- Configução estática: `/opt/docker/stacks/traefik/docker-compose.yml`
  + `/opt/docker/stacks/traefik/traefik.yml`; dinâmica (file provider):
  `/opt/docker/configs/traefik/dynamic/*.yml`.
- Portas: `80/443` publicadas no host; container interno `painel-traefik`
  (`nginx`, digest fixado) serve a UI pt-BR de `static/traefik-dashboard`
  (`test-render.js` é harness de desenvolvimento, **não** é servido).

## TLS

- Certificados **locais autoassinados** (`certs/local/home.arpa.crt`/`.key`,
  CN/SAN `home.arpa`, `*.home.arpa`, `*.homelab.local`) — **não** usar
  Let's Encrypt público para domínios internos.
- `minVersion: VersionTLS12`, `sniStrict: true`, cipher suites GCM.
- `tls.yml`: cert default + wildcard, middlewares e options.

## Middlewares (file provider)

| Middleware | Função |
|---|---|
| `esphome-auth@file` | basicAuth (`esphome-auth.htpasswd`) — painel ESPHome |
| `homepage-auth@file` | basicAuth — painel Homepage |
| `traefik-auth@file` | basicAuth — dashboard + API do Traefik |
| `default-headers@file` | frameDeny, XSS, nosniff, STS (includeSubdomains, preload) |
| `secure-headers@file` | idem + CORS (GET/OPTIONS/PUT) e `SAMEORIGIN` |
| `kiosk-local-only@file` | `ipAllowList` 127.0.0.1/32 + 172.18.0.1/32 (rota `kiosk.home.arpa`) |

> Hashes basicAuth ficam em `configs/traefik/dynamic/*.htpasswd` (modo 600) —
> **fora do Git** (`.gitignore`). ESPHome/Homepage mantêm a senha-fonte em
> `secrets/traefik/*_pass.txt` (600). A credencial do **painel Traefik** existe
> só como hash (Etapa 34, 2026-10-08): `secrets/traefik/traefik_pass.txt` foi
> **removido**; o harness `stacks/traefik/painel/test-render.js` recebe a senha
> pelo ambiente (`TRF_USER`/`TRF_PASS`).

## Painel

- `https://traefik.homelab.local/` — painel pt-BR próprio (origem
  `/opt/docker/static/traefik-dashboard`) servido por `painel-traefik`
  (`nginx`, digest fixado), consumindo `api@internal`.
- Rotas: `/api` → `api@internal` (priority 200), resto `/` → painel
  (priority 100); ambos `traefik-auth@file`.
- O caminho antigo `/dashboard/` é redirecionado para `/` pelo nginx.

## Rota do quiosque (kiosk.home.arpa)

- Existe para servir o mesmo Homepage sem basicAuth ao Chromium em kiosk
  (que não consegue responder ao desafio 401; sem keyring não decifra o
  `Login Data`). Proteção = **allowlist de origem** (só o próprio host) em
  vez de senha. Maiores detalhes no próprio `kiosk.yml`.

## Logs

- `access.log` e `traefik.log` em `/opt/docker/logs/traefik` (montados no
  container em `/var/log/traefik`; `bufferingSize: 100`).
- Rotação: `/etc/logrotate.d/traefik` (`daily`+`size 20M`, `rotate 7`,
  `compress`, `copytruncate`) — criado em 2026-10-08 depois de o `access.log`
  chegar a **1,3 GB sem rotação**. O `size` sobrepõe o `daily` (rotaciona no
  `logrotate.timer` de 00:20 só se ≥ 20 MiB). `copytruncate` evita sinal no
  Traefik (que segue escrevendo no mesmo fd); confirmado que o arquivo volta a
  crescer após a rotação.
- Não versionado em Git: recuperação vem do backup de sistema
  (`/etc/logrotate.d` entra em `backup-home-server.sh`/restic).

## Gotchas

- **File provider aborta TUDO se um arquivo falhar no parse.** Editar
  `dynamic/*.yml` requer conferir o log do traefik logo após.
- YAML dos `dynamic/*.yml` é tratado como template Go — evitar `${...}`/keys
  duplas em comentários/valores.
- `painel-traefik` é alcançado por `http://painel-traefik:8080` (porta interna
  do nginx), **nunca** por IP do container.

> Fonte primária: `configs/traefik/dynamic/*.yml`, `stacks/traefik/*.yml`,
> `README.md` (§Traefik), `CHANGELOG.md`.