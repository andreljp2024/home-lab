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

## Rotas públicas via Cloudflare Tunnel

- `home.ai.slz.br` chega ao entrypoint `homelan` (:8082) com Host
  `192.168.18.254` (override do túnel); o hostname público é servido pelo
  `cloudflared` e protegido por `homepage-auth@file`.
- Acesso HTTP público (`CF-Visitor` com `"scheme":"http"`) casa com
  `public-http-to-https` (priority `1000`, `public-https-redirect.yml`) e
  recebe `308` para `https://home.ai.slz.br/...`, preservando path/query; não
  afeta HTTPS nem a LAN direta (sem `CF-Visitor`). `lan-plain-headers` força
  HSTS de 1 ano nas respostas HTTPS públicas via Cloudflare; na LAN por IP
  sobre HTTP o header é ignorado. Verificado em 2026-12-25: a borda
  Cloudflare já responde `301 Moved Permanently` para
  `http://home.ai.slz.br/...` → `https://home.ai.slz.br/...`, preservando
  path/query; o `308` do Traefik permanece como defesa em profundidade no
  origin/túnel. Nas rotas públicas,
  `lan-plain-headers@file` vem antes de `homepage-auth@file`/`nvr-strip@file`:
  respostas `401` da borda também recebem HSTS, `nosniff`, `X-Frame-Options` e
  `X-XSS-Protection`; respostas autenticadas mantêm `no-transform` no HTML.
- `public-nvr.yml` monta o LightNVR em `/nvr/`, com rotas específicas para
  API, páginas HTML, assets, locales (`.json` e `.png`) e `/go2rtc`
  (StripPrefix só em `/nvr`). O login do NVR carrega bandeiras em caminho
  absoluto `/locales/<idioma>.png`; `nvr-locales-public` cobre ambos os
  formatos atrás de `homepage-auth@file`.
  O WebSocket público `/go2rtc/api/ws` exige `Origin == Host`: o navegador
  envia `Origin: https://home.ai.slz.br`, mas o túnel entrega
  `Host: 192.168.18.254`. A rota `nvr-ws-public` (Origin público exato) envia
  ao nginx interno `painel-traefik:8082`, que restaura
  `Host: home.ai.slz.br`, preserva o cookie `session` e remove o
  `Authorization` do Homepage; sem Origin/LAN segue direto ao LightNVR.
  Validado: `101` com sessão, `401` sem auth/sessão, `400` chave/versão
  inválida e `403` Origin cruzado.
- `public-adguard.yml` encaminha `/adguard/` ao nginx do `painel-traefik`
  (`:8081`, rede proxy), que remove o prefixo e reescreve headers/links
  absolutos do AdGuard Home para o subcaminho; `/adguard/` sem sessão vira
  `/adguard/login.html` em vez de cair no `/login.html` do LightNVR.
  O Nginx remove o header `Authorization` do Homepage antes de encaminhar ao
  AdGuard, que exige login próprio e usa cookie de sessão (o BasicAuth do
  Homepage não é reutilizado no upstream). Validado: login público `200`,
  `/adguard/control/status` com cookie `200` e sem cookie `401`.
  O `painel-traefik` também serve o painel do Traefik em `:8080`; a nova
  porta interna não é publicada e só o Traefik a alcança.
- **Beacon Cloudflare Web Analytics:** a Cloudflare injeta
  `static.cloudflareinsights.com/beacon.min.js` no HTML para user-agents de
  navegador (não está nos arquivos do LightNVR/Homepage). Para impedir a
  injeção sem token/API Cloudflare, `public-html-no-transform.yml` envia
  `Cache-Control: private, no-store, no-transform` apenas às respostas HTML:
  `homepage-html-public` (`Path(/)`, priority `250`), `nvr-path-html-public`
  (`/nvr`, `/nvr/`, `/nvr/*.html`, priority `325`) e `nvr-pages-public`;
  assets do Homepage/NVR mantêm o cache original. No AdGuard, o Nginx do
  `painel-traefik` adiciona o mesmo header somente quando o upstream responde
  `text/html`. Validado com UA de navegador e Chromium headless: HTML sem
  beacon e zero requisições a `static.cloudflareinsights.com`; não liberar o
  domínio no AdGuard. Alternativa no painel: desativar Web Analytics.
- Entrypoints `homelandooria` (:8083) e `homelannvr` (:8084) continuam
  LAN-only; o IP público do host (`.70`) atende `sevilla.ai.slz.br` conforme
  ADR-034. A allowlist `DOCKER-USER` do firewall não foi alterada.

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
- `painel-traefik` é alcançado por `http://painel-traefik:8080` (painel; porta
  interna do nginx), `:8081` (AdGuard), `:8082` (WS público do NVR) e `:8083`
  (login público do NVR, para marcar `Secure` no cookie), **nunca** por IP do
  container.

> Fonte primária: `configs/traefik/dynamic/*.yml`, `stacks/traefik/*.yml`,
> `README.md` (§Traefik), `CHANGELOG.md`.