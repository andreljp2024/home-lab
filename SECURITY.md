# Segurança

Postura de segurança real do Home Server. Nenhuma senha, chave ou token
neste documento.

## Princípios

- Nada exposto à Internet sem decisão arquitetural explícita.
- Acesso remoto por LAN e VPN overlay **ZeroTier** privada (`10.87.66.0/24`; ADR-030).
  Exceções públicas explícitas: o web do DoorIA em `sevilla.ai.slz.br` via
  `.70` (ADR-034) e o Cloudflare Tunnel de saída `home.ai.slz.br` para
  Homepage, LightNVR e AdGuard atrás de `homepage-auth@file` (ADR-036). Novo
  hostname ou ampliação exige ADR e revisão da regra de ouro do `AGENTS.md`.
- Menor privilégio; segredos fora da documentação.

## Firewall

- nftables, unidade `homelab-firewall`, INPUT policy **drop** (IPv4+IPv6).
- Permitido: `lo`, established/related, ICMP, DHCP; da LAN
  `192.168.18.0/24` TCP `{22,53,80,443}` e UDP `53` (IPv6: `fe80::/10`).
- ZeroTier: `9993/udp` e `10.87.66.0/24` → TCP `{22,53,80,443}`/UDP `53`
  (IPv6: `9993/udp`) — ADR-030.
- Sem NAT/port-forward para a WAN no host; o DNAT do DoorIA é no RB-SFO
  (ADR-034) e o Cloudflare Tunnel é de saída (ADR-036). Regras Docker
  restringem acesso direto aos IPs de containers.
- Membros ZeroTier alcançam o SSH do host e **somente portas publicadas**
  (DNAT/DOCKER); não containers internos nem a LAN. `DOCKER-USER` não foi
  ampliado. A rede é **PRIVATE** — revisar auto-authorize/membros.
- Verificar: `nft list ruleset`; `ss -tlnp`.

## Serviços de borda

- Traefik publica 80/443 e, na LAN, 8082/8083 (acesso por IP); AdGuard Home
  publica 53. DoorIA/LightNVR publicam as portas LAN-only listadas abaixo.
  HA/ESPHome/LightNVR/Homepage/Uptime Kuma/MikroDash/Nasnet são acessados
  via Traefik.
- **Cloudflare Tunnel (ADR-036):** `cloudflared` faz saída para
  `home.ai.slz.br` → `http://localhost:8082` com Host
  `192.168.18.254`; Homepage, NVR (`/nvr/`) e AdGuard (`/adguard/`) passam
  por `homepage-auth@file`. Nenhuma porta publicada ou regra de firewall foi
  adicionada. Token em `/etc/cloudflared/token` (`600`); a Cloudflare termina
  TLS e vê o BasicAuth (não há Access/2FA configurado). O Nginx remove o
  header `Authorization` do Homepage antes do AdGuard e no handshake WebSocket
  público do NVR (`painel-traefik:8082`, que também restaura
  `Host: home.ai.slz.br` para casar com o `Origin` público); cada subcaminho
  mantém a autenticação própria (AdGuard e NVR usam cookie de sessão).
  Requisições HTTP públicas identificadas por `CF-Visitor` recebem `308` para
  `https://home.ai.slz.br/...` (`public-https-redirect.yml`) e respostas HTTPS
  levam HSTS de 1 ano (`lan-plain-headers`), sem alterar o acesso LAN por IP;
  em 2026-12-25 confirmou-se que a borda Cloudflare já responde `301` para
  `https://home.ai.slz.br/...` antes de atingir o origin. Cookies `agh_session`
  e `session` recebem `Secure` no HTTPS público via
  `proxy_cookie_flags` condicionado ao `CF-Visitor`, permanecendo sem `Secure`
  na LAN HTTP/IP.
  A Cloudflare injeta o beacon de Web Analytics no HTML de navegadores; o
  AdGuard bloqueia `static.cloudflareinsights.com` (`0.0.0.0`). As rotas
  públicas de HTML do Homepage, LightNVR e AdGuard enviam
  `Cache-Control: private, no-store, no-transform`, impedindo a injeção na
  borda; assets mantêm o cache normal. Chromium headless confirmou login NVR
  sem o beacon e sem requisições ao domínio; não liberar no AdGuard.
- ESPHome protegido por BasicAuth; Homepage por BasicAuth; Uptime Kuma tem
  autenticação própria (`admin`; 2FA desativado em 2026-10-03 a pedido do
  operador) e uma **status page pública** em
  `uptime.home.arpa` (somente leitura de disponibilidade, sem dados
  sensíveis); **MikroDash** tem auth própria (`authMode=modern`; admin em
  `secrets/mikrodash/admin.txt`, 600), sem BasicAuth no Traefik e sem portas
  publicadas. O **Nasnet** não tem login próprio: usa Basic Auth com o usuário
  RouterOS `nasnet` read-only e uma allowlist de IP no Traefik; nunca usar
  credenciais de administração nele. Demais hosts dependem do controle de
  acesso da aplicação.
- Dashboard do Traefik (`traefik.homelab.local`): protegido por BasicAuth
  (`traefik-auth` na borda, desde 2026-10-03). A credencial existe apenas como
  **hash bcrypt** em `configs/traefik/dynamic/traefik-auth.htpasswd` (600); o
  arquivo em claro `secrets/traefik/traefik_pass.txt` foi **removido**
  (Etapa 34, 2026-10-08).
- Certificados: TLS local autoassinado, TLS ≥ 1.2, `sniStrict`.
- **DoorIA** (produção web desde 2026-12-26; hardware simulado): painel
  público em `https://sevilla.ai.slz.br` (Traefik/443, ADR-034) e na LAN em
  `https://portaria.home.arpa` / `http://192.168.18.254:8083` (app sem
  `ports`). Publica na LAN apenas o necessário para o porteiro SIP:
  `5060/udp`, `10000-10100/udp` (RTP), `8089/tcp` (WSS) e `8555/tcp+udp`
  (go2rtc). AMI `5038` e o Postgres são internos. **SIP sem TLS** (aceito em
  LAN; ADR-027); **SIP/RTP/WebRTC LAN-only** (ADR-028; firewall do host libera
  só `10.0.18.1→tcp/443` para o Traefik e o Cloudflare Tunnel do ADR-036 é de
  saída; ACL de rede no Asterisk
  `acl-dooria-lan` rejeita registro/INVITE de fora da LAN, implementada em
  2026-10-09). `TRUST_PROXY=true` + `TRUSTED_PROXIES=172.18.0.10` (Traefik)
  restauram IP real em auditoria/rate-limit; conta de teste `morador`
  desabilitada em 2026-12-26.

## SSH

- Porta 22 (não alterar). **Estado validado em 2026-12-29 17h (ADR-037
  revertida por solicitação explícita do administrador):** `PermitRootLogin yes`
  e `PasswordAuthentication yes`; credencial compartilhada entre `root` e
  `andreljp`, com `chage -M 90 -W 14` (expira 2027-03-29, mantido do
  endurecimento de 15:26). **F-01 reaberto** — exceção de risco alto, ver
  auditoria 2026-12-29 (P0/P1) e ADR-037 (decisão 17h).
- `PubkeyAuthentication yes`; `~/.ssh` de `root` e `andreljp` (700) com
  `authorized_keys` Ed25519 (600: 2 chaves em root, 1 em andreljp), login por
  chave validado. A2 reaberta: a senha SSH voltou a ser aceita.
- A mesma credencial compartilhada está reutilizada em `XPE_RTSP_PASSWORD`
  (`secrets/dooria/app.env`) e exposta no histórico público do GitHub;
  **rotacionar com urgência** (ver auditoria 2026-12-29).
- Acesso administrativo como `root` via console/credencial.
- `andreljp` não tem `sudo` nem grupo `docker`.

## VPN (ZeroTier)

- `zerotier-one` **1.16.2** (repo oficial Debian trixie); rede privada
  **`vpn_vps_enlace`** (`3b19b3a716b4b8a4`), nó **`d2b56ded47`**, IP
  **`10.87.66.73/24`**.
- `allowDefault=false` (não assume rota padrão), `allowManaged=true`,
  `allowDNS=false`; rota gerenciada apenas `10.87.66.0/24`.
- Firewall: `9993/udp` + `10.87.66.0/24` → `22/53/80/443`; sem NAT/WAN.
- Rede **PRIVATE**; controlador **self-hosted** no nó `3b19b3a716` (VPS
  `35.208.49.147`) — revisar auto-authorize e membros nele, não no ZeroTier
  Central.
- ADR-030; rollback em `/root/zerotier-install-20261111/`.

## Docker

- Os **15 containers base** aplicam `no-new-privileges:true` e `cap_drop: ALL`
  (política desde 2026-10-03); nenhum `privileged` nem `host-network`.
  `cap_add` mínimas:
  Traefik `NET_BIND_SERVICE`; AdGuard Home apenas `NET_BIND_SERVICE`
  (imagem v1.0.2, `no-new-privileges`); Home Assistant `NET_RAW`
  (ping/descoberta).
- **DoorIA (2026-10-09):** os 4 containers `dooria-*` aplicam
  `no-new-privileges:true` **e** `cap_drop: ALL`, com `cap_add` mínima
  testada apenas em `dooria-postgres`
  (`CHOWN`/`DAC_OVERRIDE`/`FOWNER`/`SETGID`/`SETUID`, entrypoint oficial
  chown/gosu); `dooria-asterisk`, `dooria-app` e `dooria-go2rtc` → nenhuma.
  Ainda: `read_only: true` nos **quatro**; tmpfs em `dooria-postgres`
  (`/run/postgresql`,`/tmp`), `dooria-app`/`dooria-go2rtc` (`/tmp`) e
  `dooria-asterisk` (`/run/asterisk`,`/var/cache/asterisk`,`/tmp`);
  `dooria-app` roda não-root (`1000:1000`), `dooria-go2rtc` como `nobody`
  (`65534`) e `dooria-asterisk` como `1000:1000` (gera `.conf` no volume
  `/etc/asterisk` e `astdb` em `/var/spool/asterisk`); `pids_limit` e `cpus`
  nos quatro. Validado com `docker ps` 4/4 `healthy` + smoke test 26 OK/0 FAIL
  (ADR-027/2026-10-29).
- **MikroDash (2026-11-13, ADR-031):** `no-new-privileges:true`,
  `cap_drop: ALL`, sem `cap_add`, sem `docker.sock`, sem portas publicadas e
  sem WAN. Rootfs **read-only**, `/tmp` em `tmpfs`, execução non-root
  **`65534:65534`**, `/data` 700 pertencente a `65534` e `routers.json` (600)
  sempre presente (evita o seed legado de `192.168.88.1`). Validado com
  `/healthz` 200, login 200 e escrita SQLite; revalidar em upgrades. Não
  publicar `13231/udp`;
  RouterOS deve usar usuário read-only via API-SSL `8729`, restrito à origem
  do MikroDash (`192.168.18.254/32` no RB-Sevila; `200.80.127.70/32` no
  RB-Anjo e `10.0.18.99/32` no RB-SFO, via NAT).
- **Nasnet Panel (2026-11-17, ADR-032):** `no-new-privileges:true`,
  `cap_drop: ALL`, sem `cap_add`, sem `docker.sock`, sem portas publicadas e
  sem WAN. Rootfs **read-only**, `/tmp` tmpfs, non-root `65534:65534`,
  `/data` 700. Acesso só por Traefik com allowlist
  (`192.168.18.0/24`, `10.87.66.0/24`, `172.18.0.1/32`). **Não tem login
  próprio**: recebe credenciais RouterOS via Basic Auth, então usar somente
  o usuário `nasnet`/grupo `nasnet-read` (`read,api,test`, sem `write`). Os
  três RBs continuam apenas com API-SSL `8729`; o `8728` sem TLS existe só
  na rede Docker `nasnet-routers`, atrás dos proxies socat. O teste
  `PUT /api/system/identity` foi rejeitado (`not enough permissions`) e não
  alterou o RB. Telemetria Sentry ativa por padrão (desabilitar no navegador).
- Socket Docker montado **read-only** e **somente** no Traefik e no
  Homepage (não montar em outros; o Uptime Kuma **não** recebe o socket —
  §9).
- Grupo `docker` equivale a root — não conceder a usuários comuns.
- Imagens do AdGuard Home e do LightNVR **fixadas por digest**
  (AdGuard em 2026-12-15), MikroDash por digest (2026-11-13) e Nasnet
  Panel/socat por digest (2026-11-17) — atualização passa a ser decisão
  consciente.
- Backup geral do Home Server **agendado** (`/etc/cron.d/backup-home-server`,
  04:53, retenção 2).
- MikroDash: snapshot online 05:31 em `/var/backups/mikrodash` (600,
  retenção 7), incluído no restic; o banco ativo/`-wal`/`-shm` é excluído.
  `/data/.secret` cifra credenciais RouterOS e é crítico no restore.
- Nasnet Panel: config/compose no restic; o SQLite por RB é cache
  regenerável e o banco ativo/`-wal`/`-shm` é excluído. Não há timer de
  snapshot.

## MQTT

- `allow_anonymous false`; usuários `homeassistant` e `healthcheck`.
- ACL: `homeassistant` escreve só em `homeassistant/#`, `telemetry/#`,
  `sensor/#`, `device/#`; `healthcheck` lê só `$SYS/broker/version`.
- Porta 1883 apenas na rede Docker (não publicada).

## Segredos

- Localização: `/opt/docker/secrets/` e arquivos dedicados (600/700).
- Exemplos: `/opt/docker/secrets/traefik/esphome_pass.txt`,
  `/opt/docker/secrets/mosquitto/healthcheck_pass.txt`,
  `/opt/docker/secrets/mikrodash/admin.txt` (600),
  `/opt/docker/secrets/nasnet/readonly.txt` (600; diretório 700),
  `/root/.ha-owner-pass` (600), `/root/.kuma-admin-pass` (600),
  `go2rtc.yaml` (600), HA `.storage/core.config_entries`.
- MikroDash grava `/opt/docker/data/management/mikrodash/.secret` (600),
  usado para cifrar credenciais RouterOS; deve ser preservado no backup.
- Credenciais que o próprio serviço grava na config (fora de `secrets/`):
  `/opt/docker/data/lightnvr/etc-lightnvr/lightnvr.ini` — `600 10001:10001`
  desde 2026-10-03 (estava `755`; corrigido na revisão), com diretórios
  `etc-lightnvr` em `750`. O container roda como UID/GID `10001` e lê
  normalmente.
  (A cópia aninhada `.../lightnvr/lightnvr.ini` do layout 0.34.5 foi removida
  em 2026-10-06.)
  - No upgrade para 0.42.9 o entrypoint novo executa
    `chmod -R 755 /etc/lightnvr` (tornaria o `lightnvr.ini` legível por todos);
    o compose define `SKIP_PERMISSIONS_CHECK=true` para impedir isso.
- Regra: **nunca** reproduzir segredos em relatórios ou documentação.

## Console local (Fluxbox + Chromium)

- X.Org **sem** display manager; a `tty1` faz **autologin** do `andreljp`
  (drop-in `getty@tty1.service.d/autologin.conf`) e o `startx` roda via
  `~/.bash_profile`. `Xwrapper.config` com
  `allowed_users=anybody` + `needs_root_rights=yes` (necessário para iniciar
  X sem login manager). O acesso físico ao equipamento já implica confiança;
  não há exposição de rede adicional — **consequência aceita**: o console
  físico não pede senha (login manual permanece nas demais `tty`).
- Chromium em quiosque com confiança TLS ancorada por **SPKI** do
  certificado local — **não** usa `--ignore-certificate-errors` genérico.
- BasicAuth do Homepage mantido na borda. O Chromium **pode salvar a
  credencial** no perfil do quiosque (`~/.config/chromium-kiosk`, de
  `andreljp`) para acesso direto; **nenhuma senha é gravada em scripts,
  autostart ou argumentos de linha de comando**. A senha já reside no host
  em `secrets/traefik/homepage_pass.txt` (600, root). Remover o perfil força
  novo login.
- Suspensão/hibernação desabilitadas; DPMS desliga apenas o display.
- Sem Docker socket, sem portas novas e sem alteração de firewall.

## Varredura de segredos (Etapa 25, §30)

Resultado real da varredura de `.md` e relatórios `.txt`:

- **Exposição encontrada:** credencial RTSP das câmeras em relatórios da
  Etapa 11 (`etapa-11-config-ui.txt`, `etapa-11-lightnvr-camera01.txt`,
  `etapa-11-camera-teste-validacao.txt` — e suas cópias em
  `final/relatorios-etapas/`).
- **Ação (Etapa 25):** segredo redigido (`***REDACTED***`) em 4 relatórios.
- **Re-auditoria (A1 revisão 2, 2026-10-07):** a redação anterior era
  **incompleta** — **6 arquivos ainda continham 12 credenciais RTSP ao vivo**
  (URL de streaming com senha no formato `user:senha@`) → redigidas nesta
  revisão (12 → 0; estilo `<redacted>`).
  Verificado: `go2rtc.yaml` de runtime está em `data/` (gitignored) — **0
  credenciais RTSP em arquivos versionados**; o `check-secrets.sh` varre
  apenas arquivos versionados.
- **Validade da credencial:** **NÃO TESTADA** (evitar tentativas de login e
  agravar o lockout da `cam-02`).
- **Pendência:** **rotação** da credencial RTSP (M4) — obrigatória, pois a
  credencial esteve exposta e ainda é válida nas câmeras. Registrar em
  `CHANGELOG.md` após rotacionar.
- O segredo permanece apenas onde é necessário para operar (config 600 e
  DB do LightNVR), o que é esperado.
- **Auditoria DoorIA (2026-12-27, revisão 2):** `GET /finance/bills` e
  `GET /finance/agreements` restritos a gestão (`super_admin`, `sindico`,
  `admin_sistema`, `admin_condominio`) ou `morador` da própria unidade (`403`
  para os demais); catch de `POST /finance/bills/:id/pay` sem `err.message`
  bruto (apenas negócio `Segurança Bancária:` ou `handleDbError`); catches de
  `xpe/test-relay` e `xpe/trigger-relay` com erro genérico; `GET
  /cameras/:id/webrtc` registra `SOLICITACAO_WEBRTC_CAMERA` (permitido/negado
  com IP); evento de push não guarda a URL do endpoint; rate limit de
  `calls/{xpe,qr}/start` ocorre após a guarda de produção/auth. Validado com
  `tsc`, `smoke-test.sh` (26 OK/0 FAIL/1 SKIP), `preflight.sh` (24 OK) e 4
  containers `healthy`; imagem `dooria-app:homolog` = `sha256:d8142b13…`;
  rollback em `/root/backups/dooria-finance-rbac-20261227-123536` e imagem
  `dooria-app:homolog-pre-finance-rbac-20261227-123536`. Revisados sem
  alteração: `/auth/me` renova token deslizante de 24 h; `/iot/devices` só
  devolve metadados sem segredos/IP; descoberta restrita a
  `super_admin`/`admin_sistema`.
- **Auditoria DoorIA (2026-12-27, revisão 3):** `GET /server.cjs` e
  `GET /server.cjs.map` estavam sendo servidos pelo `express.static` em
  produção (`200` público e LAN; source map com código-fonte). A varredura dos
  valores atuais de 9 chaves sensíveis no bundle/map deu **0 ocorrências**; não
  houve vazamento de segredo, apenas de código. Middleware antes do estático
  agora decodifica o caminho e bloqueia (`404`) `server.cjs/.js/.mjs`,
  `package*.json`, `.env*`, `.map` e `.ts/.tsx`; `Dockerfile` remove
  `dist/server.cjs.map` da imagem e `.dockerignore` exclui `.env`/map. Validado
  em público/LAN, inclusive `/%73erver.cjs` e `/server%2ecjs` → `404`, com SPA e
  assets em `200`. `POST /packages/:id/pickup` exige `pickupCode` e compara em
  tempo constante (hash SHA-256 + `timingSafeEqual`), registra negativa sem
  logar o código, gera PIN com `crypto.randomInt` e não envia mais o PIN ao
  evento `PACKAGE_RECEIVED`. `/auth/me` passou a reutilizar o token validado
  (corrige o texto da revisão 2 sobre renovação deslizante), `AuthService`
  limpa caches de sessão/revogação expirados a cada 10 min, conflito de reserva
  não expõe unidade/horário alheios e a simulação LPR registra ator/papel/IP
  reais. Validação: imagem `sha256:371e90d06c01…` sem o map, 4 containers
  `healthy`, `smoke-test.sh` **28 OK/0 FAIL/1 SKIP**, `preflight.sh` **24 OK**,
  `/auth/me` com o mesmo token do login em chamadas sucessivas; rollback em
  `/root/backups/dooria-pickup-static-hardening-20261227-154633` e imagem
  `dooria-app:homolog-pre-pickup-static-20261227-154633`; nada commitado.
- **Auditoria DoorIA (2026-12-27, revisão 4):** a rota pública do Traefik
  (`sevilla.ai.slz.br`) usava serviço file `http://dooria-app:3000`, cujo DNS
  caía na `dooria-net` e, via SNAT, fazia o app enxergar `172.18.0.1` em vez
  do Traefik (`172.18.0.10`); resultado: `X-Forwarded-For` legítimo era
  ignorado e auditoria/rate-limit perdiam o IP real. A rota passou a reusar
  `dooria@docker` (backend `172.18.0.13` na rede `proxy`) e
  `isTrustedProxyPeer` agora confia só em loopback e `TRUSTED_PROXIES`
  explícito, sem sub-redes Docker inteiras. Testes com
  `X-Forwarded-For/X-Real-IP: 127.0.0.1` forjados em `/log-error` e
  `/calls/xpe/start` registraram/negaram pelo IP real (`172.18.0.1`), sem
  spoof; access log do Traefik confirma backend `172.18.0.13`. Também foram
  adicionados limites de 10/min por usuário em `/ai/maia` e 5/min em
  `/panic/trigger` (mapas limitados com limpeza), e `/xpe/test-sip` passou a
  aceitar somente IP privado RFC1918/ULA (rejeita `8.8.8.8` com `400` antes do
  socket UDP). Validação: imagem `sha256:a27becda…`, 4 containers `healthy`,
  readiness ok, `smoke-test.sh` **29 OK/0 FAIL/1 SKIP**, `preflight.sh`
  **24 OK**, `/ai/maia` 10×`200` → `429`; rollback de bundle/imagem em
  `/root/backups/dooria-proxy-ip-ai-hardening-20261227-125642` e
  `dooria-app:homolog-pre-proxy-hardening-20261227-125642`; config anterior em
  `/root/backups/dooria-public-router-ipfix-20261227/sevilla-ai-slz.yaml.bak`;
  nada commitado.
- **Auditoria DoorIA (2026-12-27):** guardas do `regen-patches.sh` (duas cópias)
  continham literais atuais de `XPE_RTSP_PASSWORD`/`XPE_SIP_SECRET` e um token
  legado; removidos, com leitura dinâmica do `app.env` e desquote de aspas
  simples/duplas. `backup-configs` e `/root/backups` ajustados para `700`/`600`
  (scripts `700`); varredura dos valores atuais: **0 ocorrências** fora de
  segredos/dados. Rotação dos segredos anteriormente expostos e do IAP do admin
  compartilhado com AdGuard/LightNVR/Mibo/Homepage Traefik segue **pendente de
  decisão do usuário**; não rotacionar sem atualizar hash do DB, `app.env` e
  `smoke-test.sh`.

## Backups

- Arquivos 600, com checksum `.sha256`.
- O arquivo **inclui `secrets/`** (necessário à recuperação): contém
  credenciais em claro. Qualquer cópia off-site (**A1**) **deve** ser
  cifrada (`age`/`restic`/`gpg`).
- Apenas cópia local (1 mídia, 0 off-site) — **A1 (pendente)**.
- Sem cópia off-site, um desastre local não é recuperável.
- Agendado por `/etc/cron.d/backup-home-server` (04:53, retenção 2).

## Riscos residuais (Aceitos/Pendentes)

| ID | Descrição | Nível | Status |
|----|-----------|-------|--------|
| A1 | Backup off-site ausente (3-2-1) | Alto | PENDENTE |
| A2 | SSH apenas com senha | Alto | Host preparado; falta a chave pública do cliente |
| M1 | Dashboard Traefik sem auth | Médio | RESOLVIDO (BasicAuth `traefik-auth`) |
| M2 | Tags `:latest` sem digest | Médio | RESOLVIDO (AdGuard Home/LightNVR por digest) |
| — | `cap_drop` ausente nos containers | Médio | RESOLVIDO (`cap_drop: ALL` em todos) |
| — | Credencial RTSP exposta em relatórios | Médio | Re-auditoria A1 rev.2 (2026-10-07): 12 vivas → 0 redigidas; **rotação pendente (M4)** |
| — | Credencial do Homepage salva no perfil do quiosque | Baixo | Aceito (console físico; sem senha em scripts) |
| — | Console X sem display manager (`allowed_users=anybody`) | Baixo | Aceito (acesso físico) |
| — | DoorIA: 5 portas SIP/RTP/WSS/WebRTC expostas na LAN, SIP sem TLS | Baixo | Aceito (LAN; ADR-027); web público via `.70` (ADR-034), SIP/RTP/WebRTC LAN-only e ACL `acl-dooria-lan` bloqueia origem externa (ADR-028) |
| — | DoorIA: `cap_drop: ALL` ausente nos `dooria-*` | Baixo | RESOLVIDO (`cap_drop: ALL` + `cap_add` mínimas; 4/4 healthy; 2026-10-09) |
| — | DoorIA: rootfs gravável / sem limite de processos | Baixo | RESOLVIDO (`read_only` + tmpfs nos 4; não-root em app/go2rtc/asterisk; `pids_limit`/`cpus` nos 4; 2026-10-29) |
| — | Cloudflare Tunnel `home.ai.slz.br`: TLS termina no edge; BasicAuth compartilhado sem Access/2FA; token do túnel | Médio | Aceito (ADR-036); token `600`, revisar Access/2FA e rotação |
| — | DoorIA: IAP do admin reutilizado em AdGuard/LightNVR/Mibo/Homepage Traefik | Médio | PENDENTE (decisão do usuário; rotação exige atualizar hash do DB, `app.env` e `smoke-test.sh`; nunca imprimir) |
| — | DoorIA: `XPE_RTSP_PASSWORD`/`XPE_SIP_SECRET` já hardcoded em `regen-patches.sh` | Médio | Guardas corrigidas e segredos atuais fora do script (2026-12-27); **rotação pendente** de decisão do usuário |
| — | DoorIA: `/server.cjs` e `/server.cjs.map` servidos por `express.static` | Médio | RESOLVIDO (revisão 3, 2026-12-27; 404 no estático + map removido da imagem; 0 segredos no bundle/map) |
| — | DoorIA: rota pública via DNS `dooria-app` perdia IP real/ignorava XFF confiável; `isTrustedProxyPeer` confiava em sub-redes Docker amplas | Médio | RESOLVIDO (revisão 4, 2026-12-27; rota usa `dooria@docker` em 172.18.0.13 e confiança restrita a loopback/`TRUSTED_PROXIES`; XFF forjado não spoofa) |
| — | DoorIA: `/ai/maia` sem limite de custo, `/panic/trigger` sem limite de flood e `/xpe/test-sip` aceitava IP público/loopback | Médio | RESOLVIDO (revisão 4, 2026-12-27; 10/min MaIA, 5/min pânico e teste SIP restrito a IP privado RFC1918/ULA) |
| — | DoorIA: `GET /units` expõe CPF/telefone/e-mail de moradores a perfis não-moradores | Baixo | PENDENTE de minimização (UI de gestão usa os campos; somente `super_admin` ativo) |
| — | DoorIA: `PushService` valida IP/HTTPS antes do POST (janela DNS rebinding/TOCTOU) | Baixo | PENDENTE (fixar IP resolvido/allowlist) |

## Rotina de verificação

- Diária: `tail alerts.log`; timers ativos.
- Semanal: `systemctl --failed`; `journalctl -p err`.
- Trimestral: `nft list ruleset`; `ss -tlnp`; ACL MQTT; validade dos certs.
- Revisar A1/A2 anualmente (`MAINTENANCE-CHECKLIST.md`).
