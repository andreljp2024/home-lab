## [Auditoria & Segurança] — 2026-12-29 — Auditoria sênior, remoção de segredo exposto, restauração do CHANGELOG e saneamento de docs

- **Auditoria técnica 2026-12-29** publicada em `/opt/reports/auditoria-20261229-senior.md`.
- **Segredo exposto:** literal de credencial removido de `ARCHITECTURE-DECISIONS.md`
  (worktree e histórico local não publicado) e do histórico local dos commits
  de 2026-12-28 (`filter-branch` em `2f2992c..HEAD`); `scripts/check-secrets.sh`
  ganhou varredura por valores ativos de `/opt/docker/secrets` (sem exibir valores).
  A credencial precisa ser rotacionada: o valor está no histórico público do GitHub
  (`origin/main`/`origin/feat`) e é reutilizado por `secrets/dooria/app.env`
  (`XPE_RTSP_PASSWORD`). Ver achado P0 da auditoria.
- **ADR-037:** reversão de 2026-12-29 registrada na ADR sem literal; F-01 reaberto
  (`PermitRootLogin yes` por senha, credencial compartilhada, `chage` 99999).
  Chaves Ed25519 preservadas. SSH não foi alterado (decisão explícita do
  administrador), com plano de reendurecimento documentado.
- **CHANGELOG restaurado:** histórico completo recuperado de `2f2992c:CHANGELOG.md`
  (5.875 linhas, truncado por engano em `591c8f5`) + entradas de 2026-12-28/29.
- **Docs sincronizadas:** README, INVENTORY, MAINTENANCE, HOME-SERVER, SECURITY,
  `docs/network/current-network.md`, `docs/RUNBOOK-2026-12-28.md` e `AGENTS.md`
  (kernel 6.12.122, Docker 29.10.2/Compose 5.8.1, SSH revertido, HD NVR monitor-only).
- **Operação:** `homelab-kiosk.service` desabilitado (unit alternativa conflitava
  com o autologin da tty1 no boot); `test-alerts.sh` Teste 5 trata HD NVR ausente
  como SKIP; `systemd/lightnvr-storage-guard.service` sincronizado com o host;
  `.bak` removido de `/etc/ssh/sshd_config.d/`; permissões de `/root/backups`
  fechadas para `go-rwx`.
- **Validação:** 19/19 containers `healthy`, 0 restarts, `check-secrets` OK,
  `restic check` OK, 0 pacotes pendentes, `docker compose config -q` OK nos 14 stacks,
  `sshd -t` OK; health monitor com WARN apenas do HD NVR ausente.
- **Follow-up operacional (15:00):** `cam-99` estava com RTSP íntegro
  (`ffprobe` 1080p30 OK) e o `appears STUCK` é falso positivo do watchdog
  no modo monitor-only (stream `enabled=1`, `streaming_enabled=0`,
  `record=0`, sem tile → sem consumidor; volta a fluir quando o HD retornar).
  O restart do container `lightnvr` pelo compose reduziu CPU (~68% → ~42%),
  memória (~218 → ~109 MiB) e temperatura (76 → 72 °C), mas os avisos de
  `cam-99` retornaram após ~3 min (comportamento esperado); 19/19 `healthy`.
- **Limpeza de disco:** `docker builder prune -af` liberou 4,989 GB de
  build cache (SSD 51% → 46%, 54 GB livres); imagem `lightnvr` em uso
  por digest foi preservada; volumes órfãos (251 MB) mantidos.

## [Auditoria & Hardening] — 2026-12-28 — Auditoria técnica, ADR-037, controle de versão e upgrades

- **Auditoria técnica completa** publicada em `/opt/reports/auditoria-20261228-senior.md`
  e runbook em `/opt/docker/docs/RUNBOOK-2026-12-28.md` (11 achados P1–P3 com
  evidências e plano de ação).
- **ADR-037:** exceção `PermitRootLogin yes` documentada e encerrada no mesmo
  dia → `PermitRootLogin prohibit-password`; chaves Ed25519 instaladas para
  `root` e `andreljp`, senhas rotacionadas/separadas, `chage -M 90 -W 14`.
  Login root direto preservado por chave.
- **Controle de mudanças:** 44 arquivos pendentes consolidados em `60e4b3a`
  com tag `v2026.12.28`; `core.hooksPath=githooks` ativado; `check-secrets.sh`
  corrigido para operar de qualquer diretório.
- **Docs sincronizadas:** kernel `6.12.122`, firewall `DOCKER-USER`, HD NVR
  ausente (monitor-only), `/opt/reports/last-audit.txt`, versões do Docker.
- **Manutenção:** `apt upgrade` de 8 pacotes (Docker 29.10.2, containerd 2.4.3,
  Compose 5.8.1, Buildx 0.39.1, Node 24.24.0, gh 2.108.0) sem interrupção
  graças a `live-restore: true`; 19/19 containers `healthy`, 0 restarts.
- **Higiene:** `image prune -f`, `builder prune --filter until=168h` (~562 MiB),
  diretórios de segredo em `/root` para `700`, `/opt/dooria/stacks/ARCHIVED.md`.


## [Segurança] — 2026-12-27 — Auditoria DoorIA (revisão 4): IP real atrás do Traefik, limites de MaIA/pânico e teste SIP LAN-only

- **Cadeia de IP confiável corrigida:** a rota pública `sevilla.ai.slz.br`
  usava serviço file `http://dooria-app:3000`; o DNS escolhia a rede
  `dooria-net` e o SNAT fazia o app ver `172.18.0.1` em vez do Traefik
  (`172.18.0.10`), ignorando o `X-Forwarded-For` legítimo e colapsando IP real
  de auditoria/rate-limit no IP do gateway. A rota agora reusa o serviço
  `dooria@docker` (rede `proxy`, backend `172.18.0.13`), e
  `isTrustedProxyPeer` passou a confiar somente em loopback e no
  `TRUSTED_PROXIES` explícito, sem sub-redes Docker inteiras. Validado:
  `X-Forwarded-For: 127.0.0.1` forjado em `/api/v1/log-error` e em
  `/api/v1/calls/xpe/start` continua tratado como cliente `172.18.0.1` (não
  spoofa `127.0.0.1`/XPE) e a rota pública aparece no access log do Traefik com
  backend `172.18.0.13:3000`.
- **Abuso/custo:** `POST /ai/maia` agora limita a 10 chamadas/minuto por
  usuário autenticado (`429` na 11ª; validado com o motor offline) e
  `POST /panic/trigger` a 5/minuto por usuário, ambos com mapa limitado e
  limpeza periódica. `POST /xpe/test-sip` só aceita IP literal em faixa
  privada RFC1918/ULA (`isAllowedCameraTargetIp`); IP público como `8.8.8.8`
  retorna `400` antes de abrir o socket UDP, fechando SSRF/scan UDP.
- **Validação:** `tsc --noEmit` e `node --check` OK; imagem
  `dooria-app:homolog` = `sha256:a27becdac71020815515d0770bec16e147cb4f8f8f86a2ecf6e66d3e11d82565`;
  4 containers `healthy`; readiness `ready=true`/`productionConfig=valid`;
  `smoke-test.sh` **29 OK, 0 FAIL, 1 SKIP** (nova guarda de XFF forjado na rota
  pública); `preflight.sh` **24 OK, 0 WARN, 0 FAIL**; `/xpe/test-sip` público
  `400`; `/ai/maia` 10×`200` e depois `429`; logs recentes sem erros/segredos.
  Backup/config anterior em
  `/root/backups/dooria-public-router-ipfix-20261227/sevilla-ai-slz.yaml.bak`;
  rollback de bundle/imagem em
  `/root/backups/dooria-proxy-ip-ai-hardening-20261227-125642` e imagem
  `dooria-app:homolog-pre-proxy-hardening-20261227-125642`; nada commitado.
- **Pendências mantidas:** `GET /units` com PII de moradores, janela DNS
  rebinding/TOCTOU do `PushService`, CSP `ws:`/`wss:` amplo, rotação do IAP
  compartilhado e de `XPE_RTSP_PASSWORD`/`XPE_SIP_SECRET` (decisão do usuário)
  e `npm test` pré-existente apontando para `src/tests/regression.ts` ausente.

## [Segurança] — 2026-12-27 — Auditoria DoorIA (revisão 3): bundle/source map público, PIN de encomenda, sessão e auditoria

- **Exposição pública corrigida:** `GET /server.cjs` (382 KB) e
  `GET /server.cjs.map` (700 KB) retornavam **HTTP 200** tanto em
  `sevilla.ai.slz.br` quanto na LAN, entregando o bundle do backend e o source
  map com o código-fonte. Varredura dos valores atuais de 9 chaves sensíveis
  no bundle/map: **0 ocorrências** (sem segredo, mas código-fonte exposto).
  Corrigido com middleware antes de `express.static` que decodifica o caminho
  e responde `404` para `server.cjs/.js/.mjs`, `package*.json`, `.env*`,
  `.map`, `.ts`/`.tsx`; `Dockerfile` remove `dist/server.cjs.map` da imagem;
  `.dockerignore` exclui `.env` e o map. Validado em público e LAN, inclusive
  variantes codificadas (`/%73erver.cjs`, `/server%2ecjs`): **404**. SPA e
  assets continuam **200**.
- **Encomendas:** `POST /packages/:id/pickup` passou a exigir `pickupCode`
  (string até 16 chars) e comparar com o código persistido em tempo constante
  (SHA-256 + `timingSafeEqual`); ausente/inválido retorna `400`/`403` e registra
  `ENCOMENDA_RETIRADA_NEGADA` sem logar o código. PIN gerado com
  `crypto.randomInt(1000, 10000)` substitui `Math.random`; evento
  `PACKAGE_RECEIVED` deixou de carregar o PIN e passou a incluir `packageId`.
- **Sessão:** `GET /auth/me` reutiliza o token Bearer já validado (sem emitir
  novo token a cada chamada); `AuthService` limpa `activeSessions` e
  `revokedSessions` expirados a cada 10 min (timer `unref`). Validado: `/auth/me`
  devolve exatamente o token do login em chamadas sucessivas; sem auth → `401`.
- **Privacidade/auditoria:** conflito de reserva deixou de revelar unidade e
  horários de terceiros (`Conflito de horário! Este espaço já está reservado
  nesse período.`); `POST /vehicles/lpr-simulate` e `/lpr-simulate` registram
  ator, papel, IP e `requestedByUserId` reais em vez de `Sistema LPR (Simulado)`
  /`sistema`.
- **Validação:** `tsc --noEmit` e `node --check` OK; imagem
  `dooria-app:homolog` = `sha256:371e90d06c010f91eed053b9c53660aab048c1e9caebeaf7b166f07c32db805c`
  sem `server.cjs.map`; 4 containers `healthy`; readiness `ready=true` com
  `postgresql/asterisk/ami/configuration=ok`; `smoke-test.sh` **28 OK, 0 FAIL,
  1 SKIP** (`alpine:3.20` ausente; inclui as 2 guardas novas de exposição);
  `preflight.sh` **24 OK, 0 WARN, 0 FAIL**; logs recentes sem erros/segredos.
  Rollback em `/root/backups/dooria-pickup-static-hardening-20261227-154633` e
  imagem `dooria-app:homolog-pre-pickup-static-20261227-154633`; nada commitado.
- **Pendência pré-existente:** `npm test` aponta para `src/tests/regression.ts`,
  arquivo ausente no checkout atual; a validação desta rodada usou
  `tsc`, `node --check`, smoke, preflight e testes HTTP diretos. Rotação do IAP
  compartilhado e de `XPE_RTSP_PASSWORD`/`XPE_SIP_SECRET` continua pendente de
  decisão do usuário.

## [Segurança] — 2026-12-27 — Auditoria DoorIA (revisão 2): RBAC financeiro, erros de relé, auditoria WebRTC e anti-flood

- **Financeiro/RBAC:** `GET /api/v1/finance/bills` e
  `GET /api/v1/finance/agreements` agora aceitam apenas papéis de gestão
  (`super_admin`, `sindico`, `admin_sistema`, `admin_condominio`) ou
  `morador` limitado à própria unidade; outros perfis autenticados recebem
  `403`.
- **Erros:** o catch de `POST /api/v1/finance/bills/:id/pay` ainda devolvia
  `err.message` bruto na revisão anterior; agora preserva somente mensagem de
  negócio `Segurança Bancária:` e delega o restante a `handleDbError`. Os
  catches de `POST /api/v1/xpe/test-relay` e `POST /api/v1/xpe/trigger-relay`
  devolvem mensagem genérica sem detalhes internos (log do servidor registra
  apenas o nome do erro).
- **Privacidade/WebRTC:** `GET /api/v1/cameras/:id/webrtc` passou a registrar
  auditoria `SOLICITACAO_WEBRTC_CAMERA` (permitido/negado, usuário, câmera e
  IP), equivalente ao `/stream`. O evento `PUSH_SUBSCRIPTION_REGISTERED` deixou
  de persistir a URL completa do endpoint de push (capacidade/token), mantendo
  apenas `userId`.
- **Anti-flood:** o rate limit de 1 s de `POST /api/v1/calls/xpe/start` e
  `POST /api/v1/calls/qr/start` foi movido para depois das guardas de
  produção/auth; requisições públicas negadas não consomem mais o limitador
  global.
- **Validação:** `tsc --noEmit` e `node --check` OK; bundle reconstruído;
  imagem `dooria-app:homolog` = `sha256:d8142b13…`; 4 containers `healthy`;
  `smoke-test.sh` **26 OK, 0 FAIL, 1 SKIP** (`alpine:3.20` ausente);
  `preflight.sh` **24 OK, 0 WARN, 0 FAIL**; logs recentes sem erros/segredos.
  Rollback de código/imagem em `/root/backups/dooria-finance-rbac-20261227-123536`
  e `dooria-app:homolog-pre-finance-rbac-20261227-123536`; nada commitado.
- **Revisado sem alteração (baixo risco):** `GET /auth/me` continua emitindo
  novo token deslizante (24 h) a cada chamada; `GET /iot/devices` expõe apenas
  metadados sem credenciais/IP; endpoints de descoberta seguem restritos a
  `super_admin`/`admin_sistema`. Rotação do IAP compartilhado e de
  `XPE_RTSP_PASSWORD`/`XPE_SIP_SECRET` continua **pendente de decisão do
  usuário**.

## [Segurança] — 2026-12-27 — Auditoria DoorIA: RBAC/IDOR, vazamento de erros, segredos em scripts, permissões e PJSIP

- **RBAC/IDOR:** `POST /finance/bills/:id/pay` restrito a `morador` (com
  `unitNumber` igual ao da fatura) e papéis de gestão; encomendas/visitantes/
  reservas de morador exigem `unitId`/`unitNumber`; `PolicyEngine.ABRIR_PORTAO`
  por morador exige chamada ativa na própria unidade (`DENY_CALL_TARGET_UNKNOWN`
  / `DENY_CROSS_UNIT_CALL`), com 7 cenários unitários OK.
- **Erros/WebRTC:** `/health/ready` não devolve `err.message` do PostgreSQL;
  `/cameras/:id/webrtc` consome a resposta do go2rtc e só registra status no
  servidor; pagamentos preservam apenas a mensagem de negócio
  `Segurança Bancária:`; falhas de banco usam `handleDbError`.
- **Segredos/permissões:** `regen-patches.sh` (duas cópias) não contém mais
  literais atuais de `XPE_RTSP_PASSWORD`/`XPE_SIP_SECRET` nem token legado;
  guarda lê chaves sensíveis do `app.env` em runtime e desquota aspas simples/
  duplas. `/opt/docker/backup-configs` e `/root/backups` ficaram `700` (arquivos
  `600`, scripts `700`); varredura dos valores atuais retornou 0 ocorrências
  fora de segredos/dados.
- **Smoke/PJSIP:** `smoke-test.sh` passou a desquota corretamente a senha do
  `app.env` (aspas simples causavam 401) e cria JSON temporário `600`; resultado
  **26 OK, 0 FAIL, 1 SKIP** (`alpine:3.20` ausente). No Asterisk 20,
  `video_tier=narrow` era rejeitado no template/endpoints `101`/`102`/`201`
  (`Could not find option suitable ... named 'video_tier'`); removido de
  `asterisk-entrypoint.sh`, mantendo `h264`. Após restart, `pjsip show
  endpoints` lista `100/101/102/201`, todos com ACL `acl-dooria-lan`, e o XPE
  `100` registra `Avail`.
- **Deploy/validação:** `tsc --noEmit` OK; bundle `dist/server.cjs` gerado
  (esbuild 0.25.12, `node --check` OK); nova imagem `dooria-app:homolog`
  implantada; 4 containers `healthy`; `preflight.sh` **24 OK, 0 WARN, 0 FAIL**.
  Rollback em `/root/backups/dooria-rbac-audit-20261227-001205` e imagem
  `dooria-app:homolog-pre-rbac-audit-20261227-001205`; backup do entrypoint em
  `/root/backups/dooria-pjsip-videotier-20261227-001900`; nada commitado.
- **Pendente (decisão do usuário):** rotação do IAP do admin compartilhado com
  AdGuard/LightNVR/Mibo/Homepage Traefik e das credenciais anteriormente
  expostas; não alterar sem atualizar hash do DB, `app.env` e smoke-test.

## [Corrigido] — 2026-12-26 — Retenção do snapshot do DoorIA apagava o dump recém-gerado (backup diário ausente)

- **Diagnóstico:** `db-snapshot.sh` expirava os "mais antigos" com
  `ls | sort | head -n -3`; nomes `dooria-pre-*` ordenam depois de
  `dooria-YYYY...`, então o dump novo era o 4º e era apagado na mesma execução.
  Os dumps diários não estavam sendo preservados; só restavam os backups
  manuais, e o `backup-restic` de 05:38 não recebia o snapshot diário novo.
- **Correção:** retenção agora filtra `dooria-YYYYMMDD-HHMMSS.dump`, ordena por
  mtime e mantém os 3 mais recentes, preservando `dooria-pre-*`; permissões dos
  dumps manuais ajustadas para `600` (diretório continua `700`).
- **Validação:** teste em diretório temporário com 4 gerações reteve 3 e
  preservou `dooria-pre-*`; snapshot real `dooria-20261226-154823.dump`
  (`600`, ~120 KB) permaneceu; `restore-test.sh` OK (Fase 1 `247 colunas` e
  21 relações, Fase 2 round-trip exato); `backup-restic` manual OK com os dumps
  `154413`/`154823` no snapshot mais recente. README/HOME-SERVER/INVENTORY/
  docs atualizados; nada commitado.

## [Segurança] — 2026-12-26 — Auditoria DoorIA: conta de teste desabilitada, IP real atrás do Traefik e perfil documentado

- **Morador:** a conta ativa `morador` ainda validava a senha padrão histórica
  documentada em README/CHANGELOG; não havia login de morador desde 2026-12-13
  (27 sucessos, nenhum via proxy/WAN após a exposição de 2026-12-10).
  Desabilitada (`active=false`, `updated_at` 2026-12-26) com backup prévio em
  `/root/backups/dooria-audit-20261226-1546/dooria-before-morador-disable.dump`
  (`700`/`600`); `AuthService` revalida `system_users.active` em toda requisição,
  então tokens existentes também deixam de valer. Senha padrão removida de
  README/CHANGELOG; literal permanece apenas em fixture do patch upstream.
- **Proxy/IP:** `TRUST_PROXY=true` + `TRUSTED_PROXIES=172.18.0.10` adicionados
  em `secrets/dooria/app.env` (backup
  `/root/backups/dooria-trust-proxy-20261226-1548`), `dooria-app` recriado.
  Teste público com e sem `X-Forwarded-For`/`X-Real-IP` forjados gravou o IP
  real do cliente (`172.18.0.1`) em `audit_logs`; rate limit volta a ser por
  cliente. Se o IP do Traefik mudar, o fallback seguro volta a registrar o IP
  do proxy; SIP/RTP/WSS/go2rtc seguem LAN-only.
- **Docs:** perfil atual corrigido de "homologação" para **produção web**
  (`NODE_ENV=production`, `DEPLOY_TARGET=production`,
  `HARDWARE_MODE=simulated`) em README, GO-LIVE, FIELD-CHECKLIST,
  HOME-SERVER §32, INVENTORY, docs/services, AGENTS, SERVICES,
  README-DOCUMENTATION e notas de estado em ADR-027/028/SECURITY.
  4 containers `healthy`; `/health/ready` `ready=true`/`productionConfig=valid`;
  nada commitado; segredos não foram impressos.

## [Corrigido] — 2026-12-26 — Rota go2rtc da `cam-99` corrigida (fim dos `STUCK` no monitor-only)

- **Diagnóstico:** a `cam-99` permanece em monitor-only por CPU
  (`enabled=1`, `streaming_enabled=0`, `record=0`), mas o
  `streams.go2rtc_source_override` ainda apontava para
  `rtsp://<user>:<senha>@192.168.18.99:554/#transport=tcp#timeout=30`, sem o
  caminho `/cam/realmonitor?channel=1&subtype=0`; `streams.url` já estava
  correto. O `go2rtc.yaml` gerado usava o override inválido e o watchdog
  registrava `Stream cam-99: appears STUCK` (28 ocorrências em 30 min).
- **Correção:** backup em `/root/backups/lightnvr-cam99-override-20261226-152745`
  (`700`/`600`: `cam-99-row-before.json` e `go2rtc.yaml`); apenas
  `go2rtc_source_override` atualizado para
  `…:554/cam/realmonitor?channel=1&subtype=0#transport=tcp#timeout=30`,
  preservando credencial, URL base e flags; LightNVR reiniciado e
  `go2rtc.yaml` regenerado.
- **Validação:** frame JPEG da `cam-99` `200` (~102 KB), `0` novos `STUCK` da
  `cam-99` após o restart, `quick_check=ok`, `foreign_key_check` vazio, 11
  streams ativos (`cam-99` Stopped por design, `cam-16` desabilitada), 2 sessões
  preservadas, DB `600` `10001:10001`, container healthy. README atualizado;
  nada commitado.

## [Segurança] — 2026-12-26 — Redigidas credenciais em URLs no histórico do CHANGELOG

- 4 URLs de entradas históricas deste changelog tinham `userinfo` (usuário/senha)
  embutido; o trecho foi substituído por `<redacted>@`, sem alterar os
  arquivos/backups de configuração reais (fora do Git). Verificação posterior
  não encontrou mais URLs com credenciais neste arquivo.

## [Corrigido] — 2026-12-26 — `cam-108` (Mibo) remapeada de `192.168.18.108` para `192.168.18.119`

- **Diagnóstico:** a câmera Intelbras Mibo `iM3B-C` (MAC
  `54:BA:D9:29:85:A4`, hostname `iM3B-C-9845`) estava inalcançável em
  `192.168.18.108` (ARP `INCOMPLETE`, ping/TCP 554 falhando). Varredura ARP/TCP
  na LAN encontrou o mesmo MAC em `192.168.18.119`, com RTSP respondendo `401`
  sem credencial e stream principal/substreams validados por `ffprobe`
  (1080p20 e 640x48015, H.264). Consulta read-only ao `RB-Sevila` mostrou lease
  DHCP dinâmico `bound` em `.119` (pool `.100`–`.200`, `dhcp-lan`, lease 12 h),
  sem reserva estática para o MAC.
- **Correção:** backup em `/root/backups/lightnvr-cam108-ip-20261226-145926`
  (`700`/`600`) da linha do LightNVR e dos arquivos do DoorIA. No SQLite do
  LightNVR, `url`, `sub_stream_url` e `go2rtc_source_override` de `cam-108`
  atualizados para `.119`; `override.yaml` preservado; LightNVR reiniciado e
  `go2rtc.yaml` regenerado com `.119`. No DoorIA, `app.env` (e symlink `.env`)
  e `go2rtc.yaml` atualizados para `.119`, preservando permissões; `dooria-app`
  e `dooria-go2rtc` recriados.
- **Validação:** LightNVR healthy e `cam-108` em `Running` (11 streams ativos;
  `cam-99` permanece parada por ser monitor-only); frame JPEG `200` (~80 KB);
  sem novos `STUCK` da `cam-108` após o restart; 2 sessões existentes
  preservadas. DoorIA: ambos containers healthy, `camera_gourmet` presente no
  go2rtc interno e frame JPEG real (~80 KB); `GO2RTC_CAMERA_GOURMET_URL` do
  app/container aponta para `.119`.
- **Reserva DHCP estática:** via terminal do MikroDash no `RB-Sevila`
  (RouterOS 7.24.5, comando auditado), o lease dinâmico da câmera foi convertido
  com `make-static` e recebeu `comment="cam-108 Mibo"`; snapshots em
  `/root/backups/lightnvr-cam108-ip-20261226-145926/routeros-dhcp-{before,after}.json`.
  Verificação read-only posterior: `dynamic=false`, `address=192.168.18.119`,
  `server=dhcp-lan`, `status=bound`; leases do `dhcp-lan` 12 (5 estáticos, 7
  dinâmicos), câmera fixada em `.119`.
- **Documentação:** atualizados `stacks/lightnvr/README.md`,
  `stacks/dooria/README.md`, `docs/network/current-network.md`,
  `docs/services/inventory.md`, `INVENTORY.md` e `HOME-SERVER.md`. Nada
  commitado.

## [Corrigido] — 2026-12-26 — Removida observação órfã de câmera no SQLite do LightNVR

- **Diagnóstico:** `PRAGMA foreign_key_check` no DB pós-upgrade 0.52.0 apontou
  1 linha órfã em `camera_observations` (`rowid=2`, `camera_uuid`
  `4e1cf3a9-2da1-4791-ba90-cd9a3112b8a9`, última mídia em 2026-10-29), sem
  stream correspondente; o mesmo órfão existia no backup pré-upgrade.
- **Correção:** backup da linha em
  `/root/backups/lightnvr-orphan-observation-20261226-141011` (`700`/`600`) e
  `DELETE` transacional da única linha órfã; nenhuma configuração de câmera foi
  tocada. Resultado: `camera_observations` 13 → 12 linhas, streams 13, 12
  habilitados, `PRAGMA quick_check=ok` e `PRAGMA foreign_key_check` vazio.
- **Validação:** container `lightnvr` healthy; API/login permanecem
  funcionais. Documentação atualizada em `stacks/lightnvr/README.md`; nada
  commitado.

## [Atualizado] — 2026-12-26 — LightNVR 0.48.2 → 0.52.0

- **Solicitação:** atualizar e validar o LightNVR para a release `v0.52.0`.
- **Imagem:** `ghcr.io/opensensor/lightnvr@sha256:427a7d21…` (**0.52.0**, build
  2026-12-25, commit `81a8f0a`; manifest amd64 `3cd7b89b…`), substituindo
  `67c5e589…` (0.48.2). Runtime confirmado com FFmpeg `9.1-3+b1` e go2rtc
  `1.11.0+dev`.
- **Backup/rollback:** `/root/backups/lightnvr-upgrade-v0.52.0-20261226-134905`
  (`700`/`600`) com compose, `etc-lightnvr`, DB consistente
  `lightnvr-pre-upgrade.db` (1,3 GB, `quick_check=ok`), digest/versão anteriores
  e baselines (`96` migrações, `13` streams/`12` habilitados/`12` gravações,
  `1` usuário). Rollback: parar o container, restaurar compose/config/DB
  (remover `-wal`/`-shm`), owner `10001:10001` e subir com `67c5e589…`.
- **Upgrade:** container parado com `docker stop -t 60` (exit `0`), digest
  atualizado no Compose e recriado via `docker compose up -d`. Migrações
  `0097`–`0103` aplicadas (`103` no total, `max=0103`); streams, gravações e
  usuário preservados. `go2rtc` regenerado, `override.yaml` mantido idêntico e
  permissões `600`/`10001:10001`.
- **Validação:** `LightNVR v0.52.0`; `/api/health` `200` e container healthy;
  `PRAGMA quick_check=ok`; login/verify/logout públicos do NVR
  `200/200/200`; `/api/streams` `200` (13 streams), sem sessão `401`;
  `/go2rtc/api/streams` `200` com sessão; porta 1984 não exposta no host e
  apenas `8556/8555` publicada. Chromium público abriu
  `/nvr/?cols=4&rows=4` com 10/10 vídeos em `readyState=4` após aquecimento
  (~18 s), sem erros HTTP/rede/console; as páginas `recordings.html`,
  `streams.html`, `timeline.html`, `plates.html`, `investigation.html`,
  `hls.html`, `settings.html`, `system.html`, `users.html` e `api-docs.html`
  carregaram sem erros HTTP/console.
- **Observações:** órfão de FK em `camera_observations` (`camera_uuid`
  `4e1cf3a9…`) já existia no backup; `cam-108` sem rota e `cam-98`/`cam-99`
  com `STUCK` já apareciam antes do upgrade; nenhuma configuração de câmera foi
  alterada. A API de recordings retorna vazio tanto antes quanto depois (sem
  arquivos de mídia no diretório montado); a reprodução de gravações não foi
  validada nesta rodada.
- **Documentação:** `stacks/lightnvr/README.md` (seção Upgrade 0.52.0),
  `docs/services/inventory.md` e este changelog. Nada commitado.

## [Alterado] — 2026-12-26 — Redefinição das senhas administrativas (Homepage, LightNVR, AdGuard e DoorIA)

- **Escopo definido pelo usuário:** somente Homepage (BasicAuth), administrador
  do LightNVR, administrador web do AdGuard Home e super_admin do DoorIA.
  Não foram alterados PostgreSQL, SIP/XPE, SESSION_SECRET, câmeras, MQTT,
  Pi-hole, MikroDash/RouterOS, Nasnet, Mibo nem ESPHome. Senha não registrada
  em documentação/logs.
- **Homepage:** o valor solicitado já era o vigente no BasicAuth; hash `bcrypt`
  cost 12 regenerado em `configs/traefik/dynamic/homepage-auth.htpasswd` e
  segredo sincronizado em `secrets/traefik/homepage_pass.txt` (`600`).
- **LightNVR:** novo hash `PBKDF2-HMAC-SHA256` (10.000 iterações, salt 16 B,
  hash 32 B) para `admin` na tabela `users`, sessões existentes limpas (já
  estavam vazias), seed `[admin] password` do INI e segredo
  `secrets/lightnvr/admin_pass.txt` alinhados.
- **AdGuard Home:** container parado, hash `bcrypt` cost 12 substituído em
  `data/adguard/conf/AdGuardHome.yaml`, segredo
  `secrets/adguard/admin_pass.txt` sincronizado e container iniciado
  `healthy`; sem edição pela UI/API para evitar sobrescrita.
- **DoorIA:** hash `scrypt` (N=16384, r=8, p=1, salt hex usado como string,
  conforme `AuthService`) do usuário `usr-superadmin` atualizado em
  `system_users`; `INITIAL_ADMIN_PASSWORD` regravado com aspas simples em
  `secrets/dooria/app.env` para o `$` literal no Compose; `dooria-app`
  recriado (invalida sessões em memória) e `healthy`. Apenas o super_admin
  foi alterado; o usuário morador permaneceu intacto.
- **Validado:** Homepage público `200`; login/verify/logout público do
  LightNVR `200/200/200` e zero sessões restantes; login/status público do
  AdGuard `200/200` com cookie `agh_session` `Secure`; login/logout interno do
  DoorIA `200/200` como `super_admin`; hashes antigos não validam e os novos
  validam offline; containers `homepage`, `traefik`, `painel-traefik`,
  `lightnvr`, `adguard`, `dooria-app` e `dooria-postgres` healthy.
- **Segurança:** a mesma senha foi aplicada aos quatro serviços conforme
  solicitação explícita; isso reduz o isolamento entre credenciais e é
  recomendável migrar futuramente para senhas únicas e fortes por serviço.
- **Backup:** `/root/backups/password-reset-20261226-134020` (`700`/`600`;
  arquivos anteriores, linhas de hash/salt do LightNVR e DoorIA, INI, YAML e
  `app.env`).

## [Corrigido] — 2026-12-26 — BasicAuth também descartado no Homepage da LAN (`home.home.arpa`)

- **Diagnóstico:** a rota Docker `homepage` (label `Host(home.home.arpa)`)
  autenticava com `homepage-auth@file`, mas ainda encaminhava o `Authorization`
  ao backend do Homepage; as rotas públicas/IP já haviam sido corrigidas.
- **Correção:** label
  `traefik.http.routers.homepage.middlewares` passou a incluir
  `strip-homepage-auth@file` após `homepage-auth@file`; container recriado via
  `docker compose ... up -d homepage`.
- **Validado:** `https://home.home.arpa/` e `https://home.ai.slz.br/` com auth
  retornam `200 text/html`; Homepage `healthy`; HSTS e
  `Cache-Control: private, no-store, no-transform` no público mantidos.
- **Backup:** `/root/backups/homepage-lan-strip-auth-20261226-125900/compose.yaml`
  (`700`/`600`).

## [Corrigido] — 2026-12-26 — BasicAuth do Homepage removido antes do backend Homepage e fallback NVR

- **Diagnóstico:** as rotas do Homepage e o fallback `nvr-public` passavam o
  header `Authorization` do BasicAuth já validado pelo Traefik ao backend; o
  app Homepage não precisa dessa credencial e o NVR tem sessão própria.
- **Correção:** middleware `strip-homepage-auth` (`customRequestHeaders:
  Authorization: ""`) em `homelan.yml`, aplicado depois de `homepage-auth@file`
  em `homepage-html-public`, `homepage-lan-ip` e `nvr-public`.
- **Validado:** Chromium em `/` autenticou e renderizou `Homepage` com os
  cartões Home Server/AdGuard/LightNVR, zero erros HTTP/rede/console/beacon;
  `Cache-Control: private, no-store, no-transform` e HSTS mantidos; Traefik
  healthy; `git diff --check` limpo.
- **Backup:** `/root/backups/homepage-strip-auth-20261226-014603/homelan.yml`
  (`700`/`600`).

## [Corrigido] — 2026-12-25 — BasicAuth do Homepage removido antes do backend LightNVR

- **Diagnóstico:** as rotas públicas do NVR passavam o header `Authorization`
  (credencial BasicAuth do Homepage já validada pelo Traefik) ao LightNVR; só
  o proxy WebSocket e o login/AdGuard removiam. A senha do painel não deve
  trafegar até o backend do NVR.
- **Correção:** novo middleware `nvr-strip-auth` (`customRequestHeaders:
  Authorization: ""`) aplicado depois de `homepage-auth@file` em todas as rotas
  públicas do NVR (`public-nvr.yml`); `nginx.conf` `:8083` também limpa
  `Authorization` por defesa em profundidade. O NVR continua autenticando pela
  sessão própria (`session`).
- **Validado:** `GET /api/streams` e `/api/auth/verify` só com BasicAuth do
  Homepage retornam `401 application/json` (`Unauthorized`) do LightNVR; login
  público em Chromium abriu `/nvr/?cols=4&rows=4` com 9 vídeos em
  `readyState=4`, sem erros HTTP/rede/beacon, logout `200`; `nginx -t`/reload e
  Traefik healthy; sessões permanecem apenas `id=28`.
- **Backup:** `/root/backups/nvr-strip-homepage-auth-20261225-195647`
  (`public-nvr.yml`, `nginx.conf`; `700`/`600`).

## [Verificado] — 2026-12-25 — Borda Cloudflare já redireciona HTTP para HTTPS

- Teste externo em `http://home.ai.slz.br/` e
  `http://home.ai.slz.br/adguard/login.html?x=1`: a Cloudflare responde
  `301 Moved Permanently` para a URL HTTPS equivalente, preservando path/query,
  antes de atingir o origin. O `308` do Traefik (`public-http-to-https`)
  permanece como defesa em profundidade.
- Auditoria adicional do AdGuard: rotas SPA `#/dashboard`, `#/logs`, `#/guide`,
  `#/settings`, `#/clients` e `#/dhcp` em Chromium sem erros HTTP/rede/beacon;
  APIs `control/*` retornam `200`.
- Documentação atualizada (`docs/services/traefik.md`, `SECURITY.md`).

## [Corrigido] — 2026-12-25 — Cookie de sessão do LightNVR com `Secure` no HTTPS público

- **Diagnóstico:** o cookie `session` do LightNVR saía sem `Secure` mesmo no
  acesso público HTTPS; o app não marca o atributo e o túnel entrega HTTP ao
  Traefik.
- **Correção:** novo proxy interno no `painel-traefik` (`nginx.conf`, `:8083`,
  apenas `POST /api/auth/login`) aplica `proxy_cookie_flags session` com
  `Secure` somente quando `CF-Visitor` indica HTTPS; o router
  `nvr-login-public` (priority `340`) encaminha `/api/auth/login` para ele atrás
  de `lan-plain-headers`/`homepage-auth`. LAN HTTP/IP segue sem `Secure`.
- **Validado:** login público retorna `session` com `HttpOnly; SameSite=Lax;
  Secure` (Chromium confirmou `secure: true`), LAN HTTP sem `Secure`; login
  público em Chromium abriu `/nvr/?cols=4&rows=4` com 9 vídeos em
  `readyState=4`, zero erros HTTP/rede/beacon, logout `200`; `nginx -t`/reload
  OK e sessões permanecem apenas com `id=28`.
- **Backup:** `/root/backups/nvr-cookie-secure-20261225-131900`
  (`nginx.conf`, `public-nvr.yml` anteriores; `700`/`600`).

## [Corrigido] — 2026-12-24 — Cookie de sessão do AdGuard com `Secure` no HTTPS público

- **Diagnóstico:** o cookie `agh_session` saía sem `Secure`; o Nginx do painel
  falava HTTP com o AdGuard atrás do túnel e enviava `X-Forwarded-Proto: $scheme`
  (`http`).
- **Correção:** em `/opt/docker/stacks/traefik/painel/nginx.conf`, maps sobre
  `CF-Visitor` passaram a enviar `X-Forwarded-Proto: https` ao AdGuard no acesso
  público e a aplicar `proxy_cookie_flags agh_session secure`; sem
  `CF-Visitor` (LAN HTTP/IP) o cookie permanece sem `Secure`, preservando
  `http://192.168.18.254:8082/adguard/`.
- **Validado:** login público retorna `agh_session` com `HttpOnly; SameSite=Lax;
  Secure`, logout `302`; login LAN HTTP sem `Secure` e logout `302`; Chromium
  autenticou no dashboard `AdGuard Home` sem erros HTTP/rede/beacon; `nginx -t`
  e reload OK.
- **Backup:** `/root/backups/adguard-cookie-secure-20261224-192909/nginx.conf`
  (`700`/`600`).

## [Corrigido] — 2026-12-24 — Cabeçalhos de segurança também nas respostas `401` públicas

- **Diagnóstico:** nas rotas públicas o `homepage-auth@file` vinha antes de
  `lan-plain-headers@file`; o `401` da BasicAuth (antes do login) saía sem
  HSTS, `X-Content-Type-Options`, `X-Frame-Options` e `X-XSS-Protection`.
- **Correção:** `lan-plain-headers@file` passou a ser o middleware externo nas
  rotas públicas de `homelan.yml`, `public-nvr.yml` e `public-adguard.yml`,
  antes de `homepage-auth@file`/`nvr-strip@file`. Validado: `/`, `/nvr/` e
  `/adguard/` retornam `401` com HSTS (`max-age=31536000`, sem includeSubDomains)
  e `nosniff`/`SAMEORIGIN`; respostas autenticadas seguem `200`, HTML com
  `Cache-Control: private, no-store, no-transform`, API `/api/health` e
  `/nvr/api/health` `200`; Traefik e painel healthy.
- **Backup:** `/root/backups/public-headers-401-20261224-171125` (`homelan.yml`,
  `public-nvr.yml`, `public-adguard.yml` anteriores; `700`/`600`).

## [Corrigido] — 2026-12-24 — Ícone inválido do Homepage e auditoria final do acesso público

- **Diagnóstico:** auditoria em Chromium público do Homepage mostrou `404` em
  `cdn.jsdelivr.net/.../svg/hard-disk.svg`: `settings.yaml` usava
  `mdi-hard-disk`, mas o nome MDI correto é `harddisk`.
- **Correção:** `config/management/homepage/settings.yaml` passou a usar
  `mdi-harddisk`; `homepage` reiniciado e `healthy`. Os demais ícones MDI
  usados no Homepage foram conferidos no CDN (`200`).
- **Home Server no menu:** o cartão apontava para `https://home.home.arpa`,
  inacessível fora da LAN; `services.yaml` passou a usar `href: /`, resolvendo
  para `https://home.ai.slz.br/` no acesso público e mantendo o mesmo host na
  LAN. Validado em Chromium junto com os cartões AdGuard/LightNVR, sem erros
  HTTP/rede/beacon.
- **Validação final em Chromium headless:** Homepage `/` sem erros HTTP,
  requisições falhas ou beacon; AdGuard `/adguard/` login e dashboard sem
  erros/404; LightNVR `/nvr/` com login público e 9 streams de vídeo tocando
  (`640x360`/`640x480`, `readyState=4`), sem erros HTTP pós-login, zero
  requisições ao beacon e sem falhas SSL/DNS externas. O único `401` restante é
  o `/api/auth/verify` inicial esperado antes do login. Logout NVR `200`;
  sessões permanecem só com `id=28`; todas as páginas HTML do NVR auditadas em
  Chromium sem erros/404.
- **Backups:** `/root/backups/homepage-icon-20261224-103257` (`settings.yaml`
  anterior) e `/root/backups/homepage-self-link-20261224-134245`
  (`services.yaml` anterior; `700`/`600`).

## [Corrigido] — 2026-12-24 — Beacon Cloudflare removido do HTML público com `no-transform`

- **Diagnóstico:** a Cloudflare Web Analytics injetava
  `static.cloudflareinsights.com/beacon.min.js` no HTML servido atrás do túnel
  (só para UA de navegador; ausente nos arquivos da origem). O AdGuard resolve
  esse domínio para `0.0.0.0`, gerando erro de rede no console; não há
  token/API Cloudflare local para alterar o painel.
- **Correção:** novo `public-html-no-transform.yml` com o middleware
  `public-html-no-transform` (`Cache-Control: private, no-store, no-transform`);
  a Cloudflare respeita `no-transform` e deixa de injetar o beacon. Aplicado
  apenas em HTML:
  `homepage-html-public` (priority `250`, `Path(/)`; assets `/_next` continuam
  em `homepage-lan-ip` com seu cache);
  `nvr-path-html-public` (priority `325`, `/nvr`, `/nvr/` e `/nvr/*.html`);
  `nvr-pages-public` (páginas HTML na raiz). Assets do NVR seguem em
  `nvr-path-public`/`nvr-static-public` sem o override. No `painel-traefik`,
  o Nginx do AdGuard adiciona o header só quando o upstream responde
  `text/html` (`map $upstream_http_content_type`), via `nginx -t` e reload.
- **Validação:** com UA de navegador, `cloudflareinsights` = 0 em
  `/nvr/login.html?...`, `/`, `/nvr/`, `/adguard/login.html` e `/adguard/`;
  HTML retorna `cache-control: private, no-store, no-transform`; asset do
  Homepage mantém `public, max-age=31536000, immutable`. Chromium headless:
  login público completo → `/nvr/?cols=4&rows=4` (`cam-18` visível), zero
  requisições ao beacon, zero falhas SSL/DNS externas; logout `200`; sessões
  permanecem só com `id=28`.
- **Backup:** `/root/backups/public-no-transform-20261224-011348`
  (`homelan.yml`, `public-nvr.yml`, `nginx.conf`, `700`/`600`).

## [Corrigido] — 2026-12-24 — Bandeiras de idioma do login do LightNVR em `/locales/*.png`

- **Diagnóstico:** o login do LightNVR carrega as bandeiras em caminho absoluto
  `/locales/<idioma>.png`; a rota pública `nvr-locales-public` só casava
  `.json`, então os 18 PNGs caíam na Homepage e retornavam `404`.
- **Correção:** `public-nvr.yml` passou a casar
  `^/locales/[^/]+\.(json|png)$` em `nvr-locales-public` (mesmo serviço
  `lightnvr@docker`, atrás de `homepage-auth@file`).
- **Validação:** os 18 PNGs de `/locales/*.png` via
  `https://home.ai.slz.br/locales/` retornam `200 image/png`;
  `/locales/en.json` e `/locales/pt-BR.json` continuam `200`;
  `/locales/nope.png` retorna `404`; `/locales/en.png` sem auth = `401`; LAN
  direta `/locales/en.png` = `200`; `/nvr/locales/en.png` = `200`; login
  `login.html?auth_required=true&redirect=%2Fnvr%2F` = `200`. Traefik sem erros.
- **Backup:** `/root/backups/nvr-locales-png-20261224-005230` (`public-nvr.yml`
  anterior, `700`/`600`).
- **Análise do console (Chromium headless):** login público completo
  (`login.html` → `/nvr/?cols=4&rows=4`, título `Live View - LightNVR`, streams
  visíveis) sem `404`; restou apenas o beacon
  `static.cloudflareinsights.com/beacon.min.js`, injetado pela Cloudflare só
  para UA de navegador (ausente na origem) e bloqueado pelo AdGuard
  (`0.0.0.0`). O beacon foi em seguida eliminado na origem com
  `Cache-Control: no-transform` (entrada acima), sem liberar o domínio no
  AdGuard.

## [Adicionado] — 2026-12-24 — Redirecionamento HTTPS público e HSTS

- **Diagnóstico:** `http://home.ai.slz.br/` chegava ao Traefik pelo túnel e
  respondia `401` do BasicAuth em vez de redirecionar para HTTPS; o navegador
  podia enviar a credencial do Homepage e o cookie de sessão do NVR em HTTP até
  a borda Cloudflare.
- **Correção:** novo `configs/traefik/dynamic/public-https-redirect.yml` cria o
  middleware `public-http-redirect` (`redirectRegex`, permanente) e o router
  `public-http-to-https` (priority `1000`), que só casa
  `Host(192.168.18.254)` com `HeaderRegexp(CF-Visitor, "scheme":"http")` no
  entrypoint `homelan`; redireciona para o host público explícito
  `https://home.ai.slz.br/...`, preservando caminho e query string, sem afetar
  requisições HTTPS nem o acesso direto da LAN (sem `CF-Visitor`).
- **HSTS:** `stsSeconds: 31536000` + `forceSTSHeader: true` em
  `lan-plain-headers` (`homelan.yml`) para que respostas HTTPS via Cloudflare
  enviem `Strict-Transport-Security` mesmo com TLS terminado no edge; na LAN
  por IP sobre HTTP o header é ignorado pelos navegadores. Sem `includeSubDomains`
  e sem `preload`.
- **Validação:** `http://home.ai.slz.br/` → `308` com
  `Location: https://home.ai.slz.br/`; `/nvr/?x=1&y=2` → `308` com path/query
  preservados; HTTPS sem auth continua `401`; HTTPS autenticado `/`, `/nvr/` e
  `/adguard/` (`302` login) enviam `strict-transport-security: max-age=31536000`;
  LAN direta `http://127.0.0.1:8082/` com `Host: 192.168.18.254` e auth →
  `200`, sem redirect. Traefik sem erros de parse/router; `git diff --check`
  limpo.
- **Limitação:** o redirecionamento e o HSTS são aplicados após o tráfego HTTP
  chegar à Cloudflare; para bloquear o primeiro acesso HTTP antes do edge, ativar
  “Always Use HTTPS” no painel Cloudflare quando houver acesso (não há
  sessão/API local). **Backup:** `/root/backups/home-https-redirect-20261224-004657`
  (`homelan.yml` anterior, `700`/`600`); rollback = remover
  `public-https-redirect.yml` e restaurar `homelan.yml`.

## [Corrigido] — 2026-12-24 — Rotação da senha do LightNVR e WebSocket público

- **Diagnóstico:** a senha real do usuário `admin` no SQLite do LightNVR não
  era a senha seed do INI, então o login público falhava; além disso, o
  WebSocket do player (`/go2rtc/api/ws`) retornava `403 WebSocket origin
  denied`, pois o LightNVR exige `Origin == Host`, o túnel entrega
  `Host: 192.168.18.254` e o navegador envia
  `Origin: https://home.ai.slz.br`.
- **Correção da credencial:** hash `PBKDF2-HMAC-SHA256` (10.000 iterações,
  salt 16 B, hash 32 B) do `admin` rotacionado no DB e sincronizado com
  `/opt/docker/secrets/lightnvr/admin_pass.txt` (`600`); seed `[admin] password`
  do INI alinhado ao mesmo segredo (nenhuma senha foi exibida). Privilégios e
  sessões existentes preservados.
- **Correção do WebSocket:** novo bloco `nvr-ws-public` em `public-nvr.yml`,
  aplicável só a `/go2rtc/api/ws` com `Origin` público exato, encaminha ao
  nginx interno `painel-traefik:8082`; este restaura
  `Host: home.ai.slz.br`, mantém `Origin`, `Cookie` e headers de upgrade e
  remove o `Authorization` do Homepage. A LAN e clientes sem `Origin` seguem
  direto ao LightNVR. `nginx -t`/reload sem erros e sem erros de router no
  Traefik.
- **Validação:** login público `/api/auth/login` = `200`;
  `/api/auth/verify` autenticado (`admin`, `must_change_password=false`);
  `/api/streams` e `/go2rtc/api/streams` com sessão = `200`. Handshake público
  `https://home.ai.slz.br/go2rtc/api/ws?src=cam-18` com Homepage + cookie NVR =
  `101 Switching Protocols`; fluxo MSE real negociou
  `video/mp4; codecs="avc1.4D0029"` e entregou 7 frames binários (203.496 B);
  HLS público também validado: playlist mestre e de mídia `200`
  (`application/vnd.apple.mpegurl`) e primeiro segmento `200` (`video/mp2t`);
  sem auth = `401`, sem cookie NVR = `401`; local direto com chave/versão
  inválida = `400` e `Origin` cruzado = `403`. Sessões criadas nos testes
  foram revogadas via `/api/auth/sessions` e logout; permaneceu somente a
  sessão `id=28` pré-existente.
- **Documentação:** `stacks/lightnvr/README.md`, `docs/services/traefik.md`,
  `docs/services/homepage.md`, `SECURITY.md` e este changelog.
- **Backups:** `/root/backups/lightnvr-admin-reset-20261224-002834` (hash/salt
  anteriores e segredo stale) e `/root/backups/nvr-ws-origin-20261224-003238`
  (`nginx.conf`, `public-nvr.yml` e INI anteriores; `700`/`600`).

## [Corrigido] — 2026-12-24 — Login do AdGuard no Cloudflare Tunnel e rotação de credencial

- **Diagnóstico (dois defeitos):** (1) o `admin_pass.txt` existente não
  correspondia ao hash `bcrypt` do `AdGuardHome.yaml` (a API respondia 403);
  (2) o nginx do `painel-traefik` repassava o header `Authorization: Basic` do
  Homepage ao AdGuard, que tentava validá-lo como credencial própria, contava
  falhas e aplicava rate-limit (429 por 15 min). Isso afetava login, assets e
  checagens sob `/adguard/`.
- **Correção:** adicionado `proxy_set_header Authorization "";` no upstream do
  AdGuard em `stacks/traefik/painel/nginx.conf` (o BasicAuth do Homepage é
  consumido na borda; a sessão do AdGuard usa cookie). Senha `admin` rotacionada
  para valor forte aleatório (não exibido em logs/docs), com hash `bcrypt`
  cost 12 no `AdGuardHome.yaml` e segredo regravado em
  `secrets/adguard/admin_pass.txt` (`600`); `adguard` parado, editado e
  iniciado, `healthy`. `nginx -t`/reload do `painel-traefik` sem erros.
- **Validação:** público `POST /adguard/control/login` = 200;
  `/adguard/` e `/adguard/control/status` com cookie de sessão = 200; sem
  cookie, status = 401; `/`, `/nvr/` e `/adguard/` sem auth Homepage = 401
  (`/adguard/` com auth Homepage e sem sessão AdGuard = 302 login). Acesso
  direto LAN `adguard.home.arpa/control/status` com a nova BasicAuth = 200 e
  sem auth = 401. Logs do AdGuard sem novas falhas de auth; containers
  `adguard`, `homepage`, `lightnvr`, `painel-traefik` e `traefik` healthy.
- **Documentação:** atualizados `stacks/adguard/README.md`,
  `docs/services/traefik.md`, `docs/services/homepage.md`, `SECURITY.md`,
  `ARCHITECTURE-DECISIONS.md` (ADR-036) e este changelog.
- **Backup:** `/root/backups/adguard-auth-fix-20261224-002200` (`700`, arquivos
  `600`) com `nginx.conf`, `public-adguard.yml`, `AdGuardHome.yaml` e o
  `admin_pass.txt` anteriores.

## [Adicionado] — 2026-12-23 — Acesso remoto do dashboard e subcaminhos NVR/AdGuard

- **Solicitação:** acessar o dashboard e sistemas do homelab fora da LAN por
  `https://home.ai.slz.br/`, incluindo LightNVR em subcaminho.
- **Cloudflare Tunnel:** `cloudflared` 2026.12.2 com `home.ai.slz.br` →
  `http://localhost:8082` e `httpHostHeader: 192.168.18.254`; DNS e túnel
  públicos validados (401 sem auth, 200 com auth do Homepage). Sem sessão/API
  do painel Cloudflare no servidor não há como criar outro Public Hostname;
  `nvr.ai.slz.br` continua resolvendo para o NOC (`200.80.127.91`). O
  `sevilla.ai.slz.br` (DoorIA, ADR-034) permanece público e inalterado.
- **LightNVR em `/nvr/`:** novo `configs/traefik/dynamic/public-nvr.yml`
  encaminha páginas HTML, API, assets, locales e go2rtc, com `StripPrefix` em
  `/nvr` e `homepage-auth@file` em todas as rotas. Validados localmente e via
  Cloudflare: Homepage `/` e NVR `/nvr/`, assets, APIs e locales; sem auth
  retornam 401. O WebSocket real do frontend é
  `wss://<host>/go2rtc/api/ws?src=<camera>` (não `/api/ws`); sem sessão NVR
  retorna 401 JSON, confirmando que a rota alcança o backend, mas o handshake
  101 não foi validado por não haver login NVR válido (senha real no banco não
  é a inicial do INI; credenciais não foram alteradas). **(Resolvido em
  2026-12-24: credencial rotacionada e handshake 101/MSE validados; ver
  entrada no topo.)**
- **AdGuard Home em `/adguard/`:** novo
  `configs/traefik/dynamic/public-adguard.yml` encaminha o prefixo ao nginx
  já existente do `painel-traefik` (porta interna 8081, rede proxy), que
  remove `/adguard` antes do AdGuard e reescreve `Location`, redirects e
  literais de navegação do frontend de volta para `/adguard/...`. O link do
  Homepage é `https://home.ai.slz.br/adguard/`. Validados local e via
  Cloudflare: `/adguard` → 308 `/adguard/` → 302 `/adguard/login.html`,
  login/forgot_password/install e assets 200, `control/status` 401 do
  AdGuard (não do basicAuth), e reescritas de JS preservando as constantes de
  base path (`/login.html` interno). Todas as rotas continuam passando por
  `homepage-auth@file`. A UI autenticada não foi revalidada nesta rodada
  porque o endpoint de login do AdGuard aplicou rate-limit após a sondagem
  (causa e correção no registro de 2026-12-24).
- **Homepage:** o cartão do DoorIA agora aponta para a URL pública já
  existente `https://sevilla.ai.slz.br/` (ADR-034), funcionando também fora da
  LAN; os demais cartões seguem com links internos (`*.home.arpa`) por
  segurança. `/api/services` confirmou os hrefs públicos de AdGuard, LightNVR e
  DoorIA.
- **Política/documentação:** registrado o **ADR-036** (Cloudflare Tunnel de
  saída `home.ai.slz.br`, exceção autorizada; sem portas/regras novas); regra
  de ouro e A3 do `AGENTS.md`, `SECURITY.md`, `HOME-SERVER.md`,
  `docs/network/current-network.md` e nota de escopo no ADR-034 atualizados
  para refletir as exceções ADR-034/036. `home.ai.slz.br` validado novamente:
  sem auth `401`, com auth `200`.
- **Backups:** `/root/backups/nvr-path-20261223-153746`,
  `/root/backups/adguard-path-20261223-154609` e
  `/root/backups/adguard-proxy-20261223-173113` (configs/links anteriores).

## [Auditado] — 2026-12-17 — Auditoria completa do LightNVR

- **Escopo:** compose/imagem, rede e portas, permissões, configuração INI,
  banco SQLite, gravações, guard, snapshots/backups, logs, systemd, saúde e
  kiosk. Imagem continua fixada por digest (`0.48.2`, revisão `674f46af…`);
  `/api/streams` exige sessão (401), login `admin/admin` retorna 401 (senha
  real no banco não é a padrão) e o acesso às portas publicadas é restrito à
  LAN pelo `DOCKER-USER` (`8555/8556`).
- **Systemd (guarda):** `lightnvr-storage-guard.service` tinha
  `Wants=opt-lightnvr-recordings.mount`; sem o HD, isso criava jobs de
  device/fsck/mount presos e fazia `systemctl start` da guarda travar. Removido
  o `Wants` do mount (mantido apenas `After=` e `Wants=docker.service`);
  jobs antigos cancelados; `systemctl start` agora retorna em <1 s e a guarda
  continua monitor-only. Backup da unit em
  `/root/lightnvr-sem-hd-20261216/lightnvr-storage-guard.service.pre-audit`.
- **Guarda:** corrigida corrida `find | grep -q` sob `pipefail` (agora captura
  `find -print -quit` em variável); `chmod 750` no diretório de gravações
  (SSD e HD) para impedir leitura por outros usuários locais; `var-run`
  reduzido de `777` para `750`.
- **Snapshots do DB:** checagem estática de 200 MiB substituída por
  `2 × tamanho do banco + 200 MiB` (o banco tem ~1,3 GiB), evitando publicar
  snapshot/tmp sem espaço; backup API + `quick_check`/`integrity_check`
  mantidos. Teste isolado com banco temporário: OK.
- **Permissões/logs:** `var-log` 750; `lightnvr.log` 640; `go2rtc.log*` 600
  (logs rotacionados com URLs RTSP); `/etc/logrotate.d/lightnvr` já aponta para
  o caminho ativo correto (`var-log/lightnvr.log` e `go2rtc.log`), mantido.
- **Config/credencial inicial:** `[admin] password` do INI estava com o valor
  padrão `admin` (usado só como seed; o login real vem da tabela `users`, e
  `admin/admin` continua 401). Rotacionado para valor aleatório de 48 hex,
  armazenado em `/opt/docker/secrets/lightnvr/admin_pass.txt` (600 root); INI
  anterior em
  `/root/lightnvr-sem-hd-20261216/lightnvr.ini.pre-audit-20261217`.
  LightNVR reiniciado: healthy, `record=0`, web 200, kiosk com os 11 tiles e
  `cam-17` visível.
- **Verificações:** `PRAGMA quick_check(1)` do DB ativo = `ok` (25 s); nenhum
  MP4 novo após o modo monitor-only (só o cursor de observações de 62 B);
  `lightnvr-db-snapshot.service` e guarda validados; `postboot-validate` e
  `audit-pos-reboot` OK; `health-check` sem falhas do LightNVR (WARN esperados
  de HD ausente/SMART). Durante a auditoria o `load5` passou de 8 (CRIT de CPU
  do health-check) pela soma do processo `opencode` da sessão (~120% de CPU),
  Chromium do kiosk com `--disable-gpu` (~130–140%) e go2rtc (~35–45%), não
  por vazamento do LightNVR.
- **Achados aceitos/observados:** `cam-17` continua com perda física (cabo/
  porta PoE) e workaround substream TCP; `cam-99` gera logs `STUCK` por estar
  sem tile/gravação no monitor-only (ruído do watchdog, não afeta a grade);
  ~1,4 GiB de MP4 antigos permanecem no SSD sob o mountpoint (ocultos quando o
  HD volta) e podem ser arquivados/removidos depois; `force_mfa_on_login=false`
  e `trusted_proxy_cidrs` vazio foram mantidos por compatibilidade/segurança.

## [Corrigido] — 2026-12-16 — LightNVR em monitor-only sem HD de gravação

- **Solicitação:** manter o LightNVR funcionando e monitorando (live view/API)
  mesmo sem o HD de gravação (`UUID 204f585b-…`) presente.
- **Diagnóstico:** `/opt/lightnvr-recordings` estava no SSD raiz (`/`), com
  `root:root 755`; o container `lightnvr` entrava em crash-loop
  (`Restarting (1)`, 38 restarts) porque o entrypoint exige escrita por
  `10001:10001`. O guard antigo mantinha o container rodando, mas permitia
  gravação no SSD e só parava o NVR em emergência quando a raiz passasse de
  90%, comprometendo o monitoramento. Também havia 1,4 GB de MP4 antigos no SSD.
- **Correção:** `/opt/scripts/lightnvr-storage-guard.sh` revisado para modo
  **monitor-only**: corrige ownership do mountpoint no SSD, salva as flags
  `record` em `/opt/docker/data/monitoring/lightnvr-record-state.txt`, grava
  `record=0` em todos os streams, reinicia o container e o mantém rodando sem
  gravar no SSD. Quando o HD volta, restaura as flags e reinicia o container;
  o bind obsoleto (`st_dev`) continua coberto. `health-check.sh` passa a
  classificar `nvr_mount` como **WARN** no monitor-only confirmado e **CRIT**
  apenas se `record=1` ou o estado estiver ausente.
- **Validação:** `lightnvr` `Up (healthy)`, `/api/health` 200, web
  `https://nvr.home.arpa/` 200; live view via `go2rtc` (`cam-18` 1080p15)
  funcionando; 0 novos MP4 após 18:31; 12 câmeras ativas com `record=0`
  (`cam-16` já desabilitada); guard idempotente no segundo ciclo. A descoberta
  ONVIF automática foi desabilitada (`discovery_enabled = false`, backup em
  `lightnvr.ini.pre-onvif-disable`) para eliminar o erro de startup
  conhecido; as 13 streams são estáticas (`is_onvif=0`), sem impacto no live
  view.
- **Validação pós-boot:** `postboot-validate.sh` e `audit-pos-reboot.sh`
  ajustados para reconhecer o monitor-only confirmado; revalidados com
  `FORCE=1` (`RESULTADO: OK`), units falhas antigas limpas com
  `systemctl reset-failed`; `health-check.sh` agora só mantém WARN de HD
  ausente/monitor-only e SMART do HD ausente (sem `nvr_mount` CRIT nem units
  falhas).
- **`cam-17` — workaround substream TCP:** reboot via ISAPI retornou OK, mas a
  perda física persistiu (8,7% ociosa, 12% sob stream, link 10 Mbps half e
  erros de decodificação; ARP só com o MAC da câmera e NIC do host sem erros).
  Para manter o monitoramento utilizável até a troca física de cabo/porta,
  `streams.protocol=0` e `go2rtc_source_override` da `cam-17` passou a apontar
  para o substream (`/Streaming/Channels/102#transport=tcp#timeout=30`);
  grade e fullscreen usam temporariamente 640×360 TCP. Validação via go2rtc:
  `cam-17`, `cam-17_sub` e `cam-18_sub` com `rc=0` e 0 erros; o main 1080p
  continua degradado pela falha física. Rollback: `protocol=1`, override de
  volta para a URL principal com `#transport=udp#timeout=30` e reiniciar o
  container.
- **`health-check.sh`:** corrigida corrida em `ip route | grep -q '^default'`
  com `pipefail`, que gerava CRIT intermitente falso de rota default; agora usa
  `ip route show default` capturado em variável. Também passou a repetir a
  consulta DNS até 3 vezes antes de marcar `dns_adguard` como CRIT, evitando
  falso positivo quando o upstream DoH do AdGuard expira uma consulta.
  Revalidado: apenas WARN de HD ausente/monitor-only e SMART ausente (além de
  load5 transitório durante a bateria de testes).
- **Kiosk preso em “404 page not found”:** o Chromium do console ficou na
  página 404 aberta às 18:04 após 360 s sem backend 2xx durante o crash-loop do
  LightNVR, mesmo depois do NVR voltar; por isso a TV não mostrava imagem
  embora o `cam-17` já servisse o substream TCP. `/usr/local/bin/homelab-kiosk`
  agora aguarda HTTP 2xx sem limite (log a cada 60 s) antes de abrir o
  Chromium; backup em
  `/root/lightnvr-sem-hd-20261216/homelab-kiosk.pre-wait-fix`. Kiosk
  reiniciado e validado: grade 4×3 com 11 tiles, `cam-17` visível e
  `cam-17_sub` com consumidor `webrtc/whep` ativo.
- **Backup/rollback:** `/root/lightnvr-sem-hd-20261216/` (700) com
  `lightnvr.db`, WAL/SHM, script do guard, `docker-compose.yml` e
  `lightnvr.ini`. Para reverter, restaurar o script e o DB do backup, ajustar
  ownership de `/opt/lightnvr-recordings` para `10001:10001` e reiniciar o
  container — somente com o HD montado, para não voltar a gravar no SSD.
- **Docs/scripts:** `stacks/lightnvr/README.md` (§Proteção contra HD desmontado,
  §Monitoramento), `monitoring/README.md`, `monitoring/health-check.sh`,
  `scripts/audit-pos-reboot.sh` e `/opt/scripts/postboot-validate.sh`
  atualizados.

## [Alterado] — 2026-12-15 — DNS: Pi-hole substituído pelo AdGuard Home

- **Solicitação:** migrar do Pi-hole para o AdGuard Home mantendo o mesmo IP
  (`192.168.18.254`), porta 53/tcp+udp, nomes locais e perfil de bloqueio, com
  rollback disponível. Backup completo em
  `/root/pihole-adguard-migration-20261215/` (700).
- **Novo stack:** `stacks/adguard/docker-compose.yml`, imagem
  `adguard/adguardhome:v1.0.2` fixada por digest
  (`bf07bd1f…d152`); container `adguard`, rede `proxy` (aliases `adguard` e
  `pihole`), `no-new-privileges`, `cap_drop: ALL` e só `NET_BIND_SERVICE`.
- **Configuração:** upstreams `94.140.14.14`, `94.140.15.15`, `1.1.1.1`,
  `8.8.8.8`; DNSSEC desligado; PTR privado via `192.168.18.1`; DHCP desligado;
  29 rewrites (`*.home.arpa`, `*.homelab.local`, câmeras e aliases `pihole*`);
  StevenBlack com **90.768 regras**; filtro padrão do AdGuard e AdAway
  desativados para preservar o comportamento anterior. Senha web mantida,
  em `secrets/adguard/admin_pass.txt` (600).
- **Corte:** Pi-hole parado (dados/compose preservados), staging removido e
  AdGuard publicado na 53. RouterOS/DHCP/firewall não foram alterados.
  Traefik agora roteia `adguard.home.arpa`, `adguard.homelab.local`,
  `pihole.home.arpa` e `pihole.homelab.local` para `adguard:3000`;
  `pihole-redirect.yml` foi removido (backup acima). Homepage, menu do
  Fluxbox e `/etc/hosts` do host atualizados para `adguard.home.arpa`.
- **Automação:** `monitoring/health-check.sh` usa `adguard`, `dns_adguard` e
  hosts/aliases novos; `host/scripts/{pre,post}-maintenance-check.sh` passaram
  a `.254`/`adguard`; restic mantém `data/adguard/conf` e exclui `work/`;
  Uptime Kuma id `8` renomeado para `AdGuard DNS` com `dns_resolve_server=adguard`
  (DB antigo em `uptime-kuma-kuma.db.before`).
- **Validação:** 19/19 containers healthy; `dig @192.168.18.254` para
  `google.com`, `adguard.home.arpa`, `pihole.home.arpa` e domínio bloqueado;
  TCP 53; UI `adguard`/`pihole` 302 para login; API autenticada 200.
  `health-check` segue CRIT por load5 alto (migração/opencode) e WARN por
  `SMART HD NVR Pending=3` — nenhum é regressão do DNS.
- **Diferenças conhecidas:** PTR de `192.168.18.254` não é sintetizado pelo
  AdGuard (Pi-hole respondia `homelab.home.arpa`); primeira consulta a
  `adguard.home.arpa` via gateway `192.168.18.1` pode falhar até expirar o
  cache do RouterOS. Reserva/exclusão do `.254` no DHCP segue manual.
- **Rollback:** `docker compose -f stacks/adguard/docker-compose.yml stop`;
  restaurar `pihole-redirect.yml` do backup e
  `docker compose -f stacks/pihole/docker-compose.yml up -d`; reverter
  health/scripts/Uptime Kuma para `pihole`. Detalhes em
  `stacks/adguard/README.md`.
- **Docs:** `README.md`, `SERVICES.md`, `HOME-SERVER.md`, `ARCHITECTURE.md`,
  `DEPENDENCIES.md`, `INVENTORY.md`, `RUNBOOK.md`, `SECURITY.md`, `REBUILD.md`,
  `RECOVERY.md`, `MAINTENANCE.md`, `RESILIENCE.md`, `AGENTS.md`,
  `README-DOCUMENTATION.md`, `monitoring/README.md`, `docs/network/current-network.md`,
  `docs/services/{homepage,uptime-kuma,inventory}.md`, Cloudreve
  (`INSTALL`/`OPERATIONS`), `backups/README.md`, ADR-035 e
  `stacks/adguard/README.md`.

## [Corrigido] — 2026-12-15 — Permissões dos segredos de MikroDash e DoorIA

- `secrets/mikrodash/sevilla_user.txt`, `sevilla_pass.txt` e `RB-SFO-Enlace.txt`
  estavam `664`; como são cópias de consulta no host (o container não os monta),
  foram fechados para `600 root:root`.
- `secrets/dooria/go2rtc.yaml` estava `644`; é montado em `dooria-go2rtc`
  (uid/gid `65534`), então foi ajustado para `640 root:65534` — fecha leitura por
  outros sem quebrar o container. Validado `test -r` como `65534`, health
  `healthy`, `/health/ready` = ready e rotas `mikrodash`/`portaria` 200.
- `secrets/mosquitto/healthcheck_pass.txt` permanece `640 root:1883` por ser
  lido pelo Mosquitto (uid 1883).

## [Corrigido] — 2026-12-15 — Redirect da raiz do alias pihole.homelab.local

- `configs/traefik/dynamic/pihole-redirect.yml` redirecionava `/` → `/admin/`
  apenas para `pihole.home.arpa`; o alias legado `pihole.homelab.local` (regra
  `Host` no compose do Pi-hole) caía no 404 do webroot v6. Regra e `redirectRegex`
  ampliadas para os dois hosts, com replacement canônico
  `https://pihole.home.arpa/admin/`.
- Validado após hot reload (sem erro no Traefik): ambos retornam 301 para
  `/admin/`, `/admin/` segue 302 → `/admin/login`; `home`/`esphome` (arquivos
  dinâmicos) 401 e `nvr` 200; 19/19 containers healthy.

## [Corrigido] — 2026-12-15 — cam-17: transporte UDP real elimina segmentos vazios

- A `cam-17` falhava ~28% (8/29 segmentos de 48 B em 25 min). `protocol` estava
  em `0` (TCP), mas todas as 13 câmeras têm `go2rtc_source_override` com
  `#transport=tcp` embutido (confirmado no `go2rtc.yaml` gerado), então o teste
  anterior que mudou só `protocol` não trocou o transporte real.
- Alterado **somente** na `cam-17` `go2rtc_source_override` para
  `#transport=udp` (e `protocol=1`); backup consistente do DB e do
  `go2rtc.yaml` anterior em `/root/cam17-udp-test-20261215/` (700, 600);
  `docker restart lightnvr` (healthy; 19/19 containers).
- Resultado: **29/29 segmentos válidos em 15,2 min (0% falha; antes 28%)**,
  1,4–2,7 MB (mediana 2,2 MB), `ffprobe` H.264 1920x1080 / 30,13 s; outras 12
  câmeras 126/126 válidos; 0 erros de `cam-17` no `lightnvr.log`. Rollback:
  trocar `udp`→`tcp` no override, `protocol=0` e reiniciar o container.
- Nota: o `go2rtc.log` (3,7 MB) acumula vários dias porque o `logrotate` só
  gira acima de 20 MB; não havia flood atual (0 linhas/10 s).

## [Melhoria] — 2026-12-15 — LightNVR em log WARN (fim do flood de INFO)

- `lightnvr.ini` estava em `log_level = 2` (INFO), gerando 346 mil linhas
  `[INFO]` em 11 h (~97% do log; 272 mil de `MP4Writer`), ~100 MB/dia em
  `lightnvr.log` e ~33 mil linhas/h no stdout (json-file 3×10 MB girava em
  ~1 h). Alterado para `log_level = 1` (WARN); backup do ini anterior em
  `/root/lightnvr-log-level-20261215/`. `docker restart lightnvr` (healthy em
  10 s, API `/api/health` ok, HTTPS 200; 19/19 containers healthy, failed 0).
- Validação pós-mudança (~5 min): **0 `[INFO]`** no arquivo e no stdout;
  ~70 linhas (67 WARN + 3 ERROR) preservando `cam-17` e HTTP lento; gravação
  retomou (56 MP4 recentes em 15 câmeras); projeção ~4 MB/dia (~25× menor).
- Ruído do Pi-hole investigado sem alteração: 25 timeouts UDP/24 h no minuto
  `:00` são PTR reversos de IPs da LAN (`192.168.18.102/.105/.108`, cliente
  `127.0.0.1`/FTL); resolução normal, mudar DNS exigiria ADR.

## [Corrigido] — 2026-12-15 — Crons de backup de HA e ESPHome ignorados por falta de newline

- `/etc/cron.d/backup-homeassistant` (04:23) e `/etc/cron.d/backup-esphome`
  (04:33) estavam sem newline final (último byte `0x31`); o cron Debian
  ignora o arquivo inteiro em silêncio. O cron dedicado do HA não rodava desde
  2026-10-02 (o HA seguia coberto pelo snapshot consistente às 04:53 dentro do
  backup do sistema) e o backup dedicado do ESPHome estava parado em
  2026-10-02 (o ESPHome seguia coberto pelo tar do sistema, 76 itens).
- Corrigido no host (`printf '\n' >>` nos dois arquivos, backup em
  `/root/cron-newline-fix-20261215/`), `cron` reiniciado e catch-up manual com
  os mesmos comandos dos crons: `esphome-20261215-105840.tar.gz` (59 itens,
  15.786 B, modo 600, `secrets.yaml` incluído) e
  `ha-config-20261215-105840.tar.gz` (47 itens, 2,1 MB, modo 600, banco
  consistente), ambos exit 0. Retenção: ESPHome 4, HA 5. Aviso de newline
  adicionado ao `RUNBOOK.md`.

## [Corrigido] — 2026-12-15 — Retenção do restic efetiva entre mudanças de paths

- `restic forget` usava o agrupamento padrão (`host,paths`); cada mudança
  histórica do conjunto de paths (novos diretórios de backup) criava um grupo
  novo que nunca expirava: **35 snapshots / 14 GB**. Adicionado `--group-by host`
  em `scripts/backup-restic.sh` para a retenção 7d/4w/3m valer para todo o host.
- Um lock obsoleto (criado 2026-12-14 21:04 por um `restic` interrompido por
  SIGPIPE em comando de diagnóstico) fez o `backup-restic.service` de
  2026-12-15 05:42 falhar após o snapshot: prune não rodou, marcador não
  atualizou e o health-check acusou "restic há 28h" + 1 unidade failed. Lock
  removido com `restic unlock` e serviço reexecutado: retenção aplicada,
  `restic check` OK, marcador atualizado.
- Pós-correção: **35 → 11 snapshots**, repo **14 GB → 7,3 GB** (prune removeu 405
  arquivos / 5,87 GiB), integridade OK, 19/19 containers healthy, failed units 0.
  Lição: não fechar o pipe de comandos `restic` antes do fim (ex. `grep -mN` ou
  `python3 - <<heredoc`) para não deixar lock.

## [Atenção] — 2026-12-14 — HD do NVR com falha de leitura no self-test longo

- Resultado do self-test **Extended offline** (agendado em 2026-12-13):
  **"Completed: read failure"**, primeiro erro no LBA `1853901992`
  (~949 GB absoluto, ≈95% da partição — **na cauda livre**; uso real ~19%).
  Short test segue OK; health **PASSED**; `Reallocated=0`,
  `Current_Pending_Sector=3`, `UDMA_CRC=48`, 36 °C, 2992 h.
- Leitura: o setor ruim está em **área não usada**, então o risco imediato aos
  dados é baixo, mas o disco (**WDC WD10SPZX**, USB) está **degradando** →
  **planejar substituição**. Backups já validados (restic 2026-12-14; dump
  DoorIA 05:33); as gravações do NVR (916 GB) não entram no restic — são
  transitórias (retenção 30 d). Recomendação: trocar o disco e/ou reduzir a
  retenção até a troca; manter monitoramento de `pending`/CRC.

## [Monitor] — 2026-12-13 — SMART do HD do NVR (setores pendentes)

- `WDC WD10SPZX-35Z10T0` (1 TB USB, 22% usado): health **PASSED**, self-test
  **curto: Completed without error**; `Reallocated=0`,
  `Offline_Uncorrectable=0`, mas `Current_Pending_Sector=3` e
  `UDMA_CRC_Error_Count=48` (histórico de link/cabo USB). Temperatura 36 °C.
- Backup já **validado** (restic + snapshots de hoje), dado protegido. Ação
  tomada: **self-test longo agendado** para 2026-12-14 01:30 via timer
  transitório `smart-long-nvr` (cancelar: `systemctl stop smart-long-nvr.timer`).
  Recomendação: monitorar tendência de `pending`/CRC e testar cabo/porta USB.

## [Validado] — 2026-12-13 — LightNVR v0.47.3 + go2rtc (consolidação)

- Registro consolidado no repo canônico (antes só no clone `/opt/dooria`):
  LightNVR **v0.47.3** (digest `67c5e589…`) validado; `go2rtc` integrado;
  substream `cam-98` (`Channels/102`) verificado; `cam-108` com áudio
  (`record_audio=1`); `/api/health` OK; `nvr.home.arpa` via Traefik OK.

## [Alterado] — 2026-12-13 — DoorIA: 3 câmeras sociais ligadas (go2rtc)

- **Objetivo:** tirar as câmeras sociais do estado `offline` (placeholders)
  mapeando-as para as câmeras físicas já existentes no LightNVR.
- **Método de identificação (sem adivinhação):** capturado um frame de cada
  stream do NVR via `ffmpeg` e lido o **overlay** de cada câmera + a cena.
  Mapa autoritativo (overlay entre parênteses):
  - `CAMERA_GARAGEM` → **cam-15** `192.168.18.15` (overlay "Portao-Interno",
    acesso veicular com carros/cobertura);
  - `CAMERA_HALL` → **cam-22** `192.168.18.22` (lobby interno com escada e
    portas — circulação comum);
  - `CAMERA_GOURMET` (= `cam-salao-festas`) → **cam-108** `192.168.18.108`
    (sala interna com mesas e copa/cozinha);
  - `cam-guarita-interna` **permanece `offline`** (placeholder técnico/restrito,
    sem `GO2RTC_CAMERA_*` correspondente no gerador — por design).
    Descartadas como sociais: cam-12/13/14/18 (ruas/perímetro), cam-26 (piscina).
- **Aplicação (reversível):**
  - `secrets/dooria/app.env`: `CAMERA_{GARAGEM,HALL,GOURMET}_ENABLED=true` +
    `GO2RTC_CAMERA_*_URL` preenchidas (reaproveitando as URLs RTSP do NVR).
  - `gen-go2rtc-config.sh` regenerou `secrets/dooria/go2rtc.yaml`:
    **4 câmeras ativas** (`camera_portaria/garagem/hall/gourmet`).
  - `dooria-go2rtc` reiniciado para carregar o novo config.
  - `camera_devices` atualizado (via stdin do `psql`, rootfs read-only):
    `stream_url`, `ip_address`, `webrtc_stream_id` e `status='online'` nas 3.
- **Validação:**
  - `go2rtc /api/frame.jpeg` retorna **quadros reais**: garagem 131 KB,
    hall 82 KB, gourmet 89 KB; cada stream com 1 producer.
  - `GET /api/v1/cameras` (admin): 4 `online` + guarita `offline`.
  - rota `/stream` admin = 200 nas 4; **morador** vê 4 câmeras (sem a guarita)
    e recebe **403** no stream da guarita (RBAC CFTV preservado).
  - `health/ready` `ready=True` (postgresql/asterisk/ami/configuration ok).
- **Rollback:** `app.env.bak`, `go2rtc.yaml.bak` e `docker-compose.yml.bak` em
  `/root/dooria-cameras-20261213-135441/`; reverter flags/URLs, regenerar o
  `go2rtc.yaml`, reiniciar o go2rtc e voltar `status='offline'` + limpar
  `ip_address`/`webrtc_stream_id` das 3 no DB.
- **Nota:** a confirmação visual do mapa (qual IP é qual ambiente) é a
  evidência usada; se o dono renomear/usar outros IPs, basta trocar as URLs.

## [Validado] — 2026-12-13 — Reauditoria do home lab pós-remediação do DoorIA

- **Contexto:** segunda passada de revisão/auditoria/validação após a
  remediação de 2026-12-12 (compose truncado, Postgres sem hardening, dataset
  canônico, AMI). Objetivo: confirmar que os hardenings **persistiram** e
  limpar alertas obsoletos.
- **Estabilidade:** **19/19 containers `healthy`**, **0 restarts**; o stack
  DoorIA (app/postgres/asterisk) está de pé há ~16h desde a remediação.
  Postgres segue `read_only=true`, `cap_drop=ALL`, `mem_limit=512m`,
  healthcheck `healthy`. AMI permanece endurecido
  (`read=system,call,log,dtmf,reporting,cdr` / `write=system,call,reporting`;
  `Command` bloqueado). `health/ready` com todas as deps `ok`, 18 tabelas;
  dados em uso: **822 audit_logs**, 2 usuários, 5 câmeras, 2 portões.
- **cam-22 recuperada (NVR):** estava em CRIT por "sem novo segmento". Hoje
  responde a ping e RTSP 554 (1080p H.264) e está **gravando**
  (`último segmento há 0s`). Sem mudança de configuração — instabilidade
  transitória de rede. 12 câmeras gravando.
- **`audit-pos-reboot.service` saneada:** a unit estava `failed` desde
  **2026-12-12 13:47 (pré-remediação)**. As 4 falhas do relatório eram o estado
  antigo (18 containers, `dooria-app` unhealthy, snapshots falhando, cam-22
  CRIT). O script tem guarda de idempotência por boot; o relatório antigo foi
  arquivado (`pos-reboot-audit-03591ea7.txt.PRÉ-REMEDIACAO`), o marcador
  `failed` foi limpo (`systemctl reset-failed`) e a auditoria foi regenerada:
  **`RESULTADO: OK — nenhuma falha`** (19 containers, nenhum unhealthy,
  cam-22 OK). `systemctl --failed` = **0**.
- **Alerta remanescente (esperado):** CPU em WARN/CRIT flutuante (load5 ~6–9),
  causado pelo **Live View**: kiosk Chromium na grade 4×3 (~74%+69%) +
  `go2rtc` (~42%) + `lightnvr` (~20%), sem VA-API no Ironlake. É o
  comportamento **documentado** em ADR-025/AGENTS.md — não é defeito. Não foi
  alterado; mitigação opcional é apontar `HOMELAB_KIOSK_URL` para a Homepage.
- **Sem alteração de configuração de serviço** nesta passada (só saneamento de
  estado do systemd e documentação). Rollback: reverter este CHANGELOG se
  necessário; o relatório pré-remediação foi preservado em `/opt/reports/`.

## [Corrigido] — 2026-12-12 — Hardening AMI do Asterisk (DoorIA) reaplicado

- **Achado de auditoria:** o `manager.conf` gerado pelo
  `asterisk-entrypoint.sh` estava com permissões **completas**
  (`read/write = system,call,command,agent,user,config,dtmf,reporting,cdr,log`),
  contrariando o hardening do PROMPT4. `write=command` permite execução
  arbitrária via AMI (risco alto), ainda que o `permit` fosse só
  `127.0.0.1` + `172.28.0.0/24`.
- **Descoberta empírica (Asterisk 20.8 / AMI 9.0.0):** `CoreShowChannels`
  exige `write=reporting` e `PJSIPShowEndpoints` exige `write=system` (ações
  de listagem gateadas no lado `write`), o que explica por que o conjunto
  "5 essenciais" do PROMPT4 quebrava o status do XPE.
- **Correção no entrypoint:** `read=system,call,dtmf,reporting,cdr,log` e
  `write=call,reporting,system`. Removidos `command`, `config`, `user`,
  `agent`. Validado: `CoreShowChannels` OK, `PJSIPShowEndpoints` OK,
  `Action: Command` = **Permission denied**; app `ready` com `ami=ok`; XPE
  `online` (1 endpoint) após re-registro.
- **Rollback:** reverter `stacks/dooria/config/asterisk/asterisk-entrypoint.sh`
  (backup em `/root/dooria-remediation-20261212-213611/`).

## [Corrigido] — 2026-12-12 — Remediação DoorIA: compose truncado, Postgres sem
## hardening e banco canônico não usado

- **Causa raiz:** o `stacks/dooria/docker-compose.yml` deployado estava
  **truncado** (sem `name:`/`services:` e sem o serviço `dooria-postgres`).
  Numa recuperação anterior o Postgres foi recriado à mão (`docker run`), o que
  (a) usou um diretório de dados **novo** (`/opt/docker/data/postgres`) e
  (b) **perdeu o hardening** (sem `read_only`, `cap_drop`, healthcheck,
  `mem_limit`). O app bootstrappou esse banco do zero, mascarando a perda dos
  dados históricos que permaneciam no dataset canônico
  `/opt/docker/data/dooria/postgres/pgdata`.
- **Correção:**
  - Compose reconstruído (cabeçalho + serviço `dooria-postgres` endurecido do
    source pinado `/opt/dooria`, com `app`/`asterisk`/`go2rtc` byte-a-byte do
    deployado). `docker compose config -q` = válido (4 serviços).
  - Postgres agora recriado **via compose** no dataset canônico, com
    `read_only=true`, `cap_drop=ALL` + 5 caps, healthcheck `pg_isready`,
    `mem_limit=512m`. Status `healthy`.
  - Dataset novo (bootstrap de hoje) preservado como backup em
    `/opt/docker/data/postgres.fresh-20261212`.
  - Senha do `admin` (super_admin) no dataset canônico diferia do
    `INITIAL_ADMIN_PASSWORD` do `app.env`; reassentada no mesmo formato do app
    (`scryptSync(pass, salt, 64)` hex, salt 16B hex). Login `admin` = **200**.
- **Validação:** `audit_logs` **816** (antes 8), `system_users` **2**
  (admin+morador), `camera_devices` **5**, `gates` **2**, 18 tabelas;
  `health/ready` ready com deps `postgresql/asterisk/ami/config = ok`;
  `system/status` = asterisk online (1 endpoint), **XPE online**, Policy Engine
  online (7 regras); go2rtc `camera_portaria` 2 producers; `portaria.home.arpa`
  HTTPS = **200**.
- **Rollback:** restaurar `/root/dooria-remediation-20261212-213611/` e
  apontar o volume de volta; o dataset novo está preservado para inspeção.
- **Nota:** o cadastro de câmeras de 2026-12-12 (entrada abaixo) foi feito no
  banco descartável do bootstrap e é **superado** — o dataset canônico já tinha
  as 5 câmeras.

## [Alterado] — 2026-12-12 — Câmeras cadastradas no DoorIA (`camera_devices`)

- A tabela `camera_devices` do `dooria-postgres` estava **vazia**, por isso a
  UI/API do DoorIA não listava nenhuma câmera (`GET /api/v1/cameras` = `[]`).
- Populado o seed documentado no `stacks/dooria/README.md` (5 linhas):
  `cam-totem-xpe` (portaria XPE, `webrtc_stream_id=camera_portaria`,
  `online`), `cam-garagem-entrada`, `cam-hall-social`, `cam-salao-festas` e
  `cam-guarita-interna` (placeholders `offline` até instalar as ONVIF físicas e
  preencher `GO2RTC_CAMERA_{GARAGEM,HALL,GOURMET}_URL`).
- **Validação:** login admin OK; `GET /api/v1/cameras` retorna 5 câmeras;
  `GET /api/v1/cameras/cam-totem-xpe/stream` = **200** (`online`); go2rtc
  `camera_portaria` probe H264 **640×480** + áudio PCMU vivo. Câmera `cam-22`
  do LightNVR (`192.168.18.22`) está **offline** no NVR (sem segmento novo),
  sem relação com o DoorIA.
- **Persistência:** linhas em Postgres (volume + dump diário
  `dooria-db-snapshot.timer`); não há reseed automático em produção.
- **Rollback:** `DELETE FROM camera_devices WHERE id LIKE 'cam-%';`

## [Auditado] — 2026-12-10 — Auditoria e ajustes RB-SFO-Enlace / RB-Sevila

- Auditoria de configuração dos dois roteadores (identidade, firewall, NAT,
  serviços, usuários, rotas, versões). Relatório completo em
  `reports/auditoria-rb-sfo-sevila-20261210.md`.
- **RB-Sevila (`192.168.18.1`):** desabilitado o `btest`/bandwidth-server
  (`2000/tcp`) e desabilitado (`disabled=yes`, reversível) o NAT morto
  `*1B` (`45.238.236.82:3000 → 192.168.18.254:3000` — host sem serviço na
  `:3000`; 525 pkts de scan). NATs `*18`/`*1A` (80/443 via Star1) têm tráfego
  real e **não** foram tocados. Limpeza adicional: regras de INPUT WireGuard
  `*2E` (`13231/udp`) e `*2F` (`10.8.0.0/24`) desabilitadas (ambas 0 pacotes;
  sem interface/peer/rota WireGuard no roteador).
- **RB-SFO-Enlace (`10.0.18.1`):** sem mudanças nesta rodada; `ADR-034`
  (`*17`→`.254`, forward `*12`) confirmado ativo (`https://sevilla.ai.slz.br/`
  via `.70` = **200**).
- **Validação:** Sevila identidade ok, gateway `192.168.18.1` ping 0% loss,
  WAN1-SFO ativa, internet OK, `2000/tcp` recusado, `*1B disabled=true`.
- **Recomendações (não aplicadas):** atualização RouterOS/firmware exige
  janela (reboot derruba enlaces); revisar exposição Star1 `:80/:443`; remover
  regra WG `13231/udp` sem tráfego; sincronizar credenciais `mikrodash`.
- **Rollback:** `/tool/bandwidth-server set enabled=yes`;
  `/ip/firewall/nat set *1B disabled=no`.

## [Alterado] — 2026-12-10 — Senha do super_admin do DoorIA redefinida

- A pedido do proprietário, a senha do usuário `admin` (super_admin) do DoorIA
  foi redefinida usando o **mesmo formato do app** (`scrypt`+salt: salt =
  `randomBytes(16)` hex, hash = `scryptSync(senha, salt, 64)` hex), direto em
  `system_users` no `dooria-postgres`. Resultado: `UPDATE 1`;
  `hash_len=128`, `salt_len=32`; `updated_at` atualizado.
- **Validado:** `POST /api/v1/auth/login` (`admin` + nova senha) via Traefik
  retorna **HTTP 200** com `success`/`session`/`token`. O segredo não é
  registrado aqui.
- **Rollback:** redefinir novamente ou restaurar o dump do banco
  (`dooria-db-snapshot`, ADR-027).

## [Adicionado] — 2026-12-10 — Exposição WAN do web do DoorIA (ADR-034)

- **Política:** novo **ADR-034** autoriza **somente** o web (tcp/443) do
  DoorIA em `https://sevilla.ai.slz.br/` via IP público `200.80.127.70`,
  sobrescrevendo o ADR-028 **apenas** nesse ponto; SIP/RTP/WSS/WebRTC
  (`5060/udp`, `8089/tcp`, `8555`, `10000-10100/udp`), fechaduras e CFTV
  permanecem **LAN-only**. `AGENTS.md` (regra de ouro + A3 + go-live) ajustado.
- **RB-SFO (`10.0.18.1`):** `dst-nat *17` (`NOC HTTPS WAN`) passa de
  `10.10.0.185` para `192.168.18.254:443` (Traefik do homelab). Como a regra
  `filter/forward` `NOC HTTPS WAN forward` só aceitava `dst-address=10.10.0.185`,
  criou-se `*12` (`accept`, `connection-nat-state=dstnat`,
  `dst-address=192.168.18.254`, `in-interface=bridge65-LinkSFO`, `tcp/443`)
  antes do `FWD-default-deny`; sem ela o DNAT caía no drop padrão. `.91`/`noc`
  intacto.
- **Firewall do host:** `scripts/firewall.sh` libera **apenas** `10.0.18.1/32`
  (RB-SFO, que mascara o tráfego do `.70`) para `tcp/443` no `HOMELAB-INPUT`
  e no `DOCKER-USER` (comentário `ADR-034`), antes do DROP. Nenhuma outra
  porta/origem mudou; INPUT continua `drop`.
- **Validação externa (check-host.net):** HTTP **3/3 nós `200`** via
  `200.80.127.70`; TCP 2/3 conectando em 0.35–0.54 s (nó `ro1` com timeout
  transitório); leitor externo Jina retornou
  `Title: Enlace-DoorIA - Portaria Autônoma Inteligente`; `noc.ai.slz.br`
  (`.91`) segue 302. Fetch do RB-SFO a `https://192.168.18.254/` estabelece TLS.
- **Pegadinha (conntrack):** conexões keep-alive abertas **antes** da troca de
  `*17` ficam presas ao NOC (`.185`) no conntrack do RB-SFO (estabelecido ~24 h)
  e seguem retornando 404 até reconectar. Ao migrar, remover as entradas
  `tcp/443` antigas em `/ip/firewall/connection` (feito; `*9EE1`). No cliente,
  fechar a aba/recarregar forte resolve.
- **TLS Let's Encrypt (ADR-034):** o router `sevilla` passou a usar
  `certResolver: letsencrypt` com validação **TLS-ALPN-01** na 443 (sem token
  de DNS e sem abrir `:80`); cert emitido por Let's Encrypt (`CN=YR2`, validade
  até 2027-03-10), gravado em `data/traefik/acme.json` (600), renovação
  automática. Handshake via `.70`: `Verify return code 0 (ok)`. Resolve o erro
  de SSL e libera o **ServiceWorker** (`/sw.js` 200 `application/javascript`).
  O cert autoassinado do sevilla e seu CA em
  `/usr/local/share/ca-certificates/` foram removidos; o quiosque
  (`host/bin/homelab-kiosk` + `/usr/local/bin/homelab-kiosk`) ancora por SPKI
  **apenas** `*.home.arpa`. Backup: `/root/traefik-acme-20261210-003616/`.
- **Login (401):** o 401 em `POST /api/v1/auth/login` é credencial inválida;
  usar `INITIAL_ADMIN_USER`/`INITIAL_ADMIN_PASSWORD` de
  `secrets/dooria/app.env` (usuários `admin` super_admin e `morador`).
- **Rollback:** RB-SFO `*17` de volta a `10.10.0.185` e remover `*12`; tirar a
  regra `10.0.18.1→443` de `scripts/firewall.sh` e rodar `firewall.sh apply`;
  reverter ADR-034, a regra de ouro e este registro.

## [Corrigido] — 2026-12-09 — sevilla.ai.slz.br no Traefik + quiosque (Chromium)

- **Traefik (causa raiz):** `configs/traefik/dynamic/tls.yml` estava
  sobrescrito e havia perdido as definições de `default-headers`,
  `secure-headers`, `traefik-auth`, `homepage-auth` e `esphome-auth`, bem como a
  store/default certificate `home.arpa`; `stacks/traefik/traefik.yml` havia
  perdido os entrypoints `homelan` (:8082) e `homelandooria` (:8083).
  Restaurados a partir do Git (`git checkout`). Sem `default-headers@file` o
  router `dooria@docker` (`portaria.home.arpa`) era descartado e respondia 404.
- **Rota nova:** `configs/traefik/dynamic/sevilla-ai-slz.yaml` registra o cert
  `sevilla.ai.slz.br` e encaminha `Host(sevilla.ai.slz.br)` (websecure) para
  `dooria-app:3000`, reusando `secure-headers`/`default-headers`.
- **Quiosque (Fluxbox/Chromium):** `host/bin/homelab-kiosk` e
  `/usr/local/bin/homelab-kiosk` ancoram por SPKI **ambos** os certificados
  (`home.arpa` + `sevilla.ai.slz.br`) numa lista separada por vírgula. O cert do
  sevilla foi publicado em `/usr/local/share/ca-certificates/sevilla.ai.slz.br.crt`
  (644) e instalado via `update-ca-certificates`.
- **Validação:** `/` , `/favicon.ico`, `/assets/` e `/api/v1/health` respondem
  200 via sevilla; headless Chromium **com** pin carrega `<title>Enlace-DoorIA…`
  e **sem** pin falha o certificado. Rotas: portaria 200, sevilla 200, kiosk 200,
  mikrodash 302.

## [Melhorado] — 2026-12-08 — Homepage UI Update

- Modernização da interface (`settings.yaml`, `services.yaml`, `widgets.yaml`): reorganização por categorias (Visão Geral, Infraestrutura, Armazenamento, Automação, Segurança), widgets simplificados e visual mais limpo/intuitivo (tema `slate`, layout funcional).

## [Adicionado] — 2026-12-08 — Cloudreve (`drive.home.arpa`) + snapshot SQLite

- **Serviço:** stack `stacks/cloudreve/` com `cloudreve/cloudreve:4.19.1`
  fixada por digest (`5c6c5baf…ea2`), **SQLite** (sem Redis), rede `proxy`,
  **sem portas publicadas**; acesso `https://drive.home.arpa` via Traefik
  (`websecure`, TLS do CA local, `secure-headers`/`default-headers`, sem
  `basicAuth`). Hardening `no-new-privileges` + `cap_drop: ALL`; dados em
  `/opt/docker/data/cloudreve` (700). ADR-033.
- **Backup:** `scripts/cloudreve-db-snapshot.sh` (SQLite Online Backup API,
  `quick_check`/`integrity_check`, retenção 7) + units
  `systemd/cloudreve-db-snapshot.{service,timer}` (diário 05:35). Restic passa a
  incluir `/var/backups/cloudreve` e exclui o DB ativo; `uploads/` segue no
  restic.
- **DNS:** `host-record=drive.home.arpa,192.168.18.254` em
  `data/pihole/dnsmasq/99-local.conf` e em `dns.hosts` do `pihole.toml`
  (Pi-hole reiniciado; `dig` validado).
- **Docs:** `docs/services/cloudreve/{README,INSTALL,OPERATIONS,SECURITY,
  BACKUP-RESTORE,AUDIT-REPORT}.md`; `docs/README.md`,
  `README-DOCUMENTATION.md`, `INVENTORY.md`, `docs/services/inventory.md`,
  `config/management/homepage/services.yaml` (grupo "Arquivos").
- **Monitoramento:** `health-check.sh` inclui `cloudreve` (WARN) e checagem
  HTTP de `drive.home.arpa`.

## [Corrigido] — 2026-12-08 — contagem de containers 18 → 19

- Cloudreve elevou o total para **19** (15 base + 4 DoorIA). Atualizados:
  `scripts/audit-pos-reboot.sh` (`EXPECTED_CONTAINERS` 19),
  `AGENTS.md`, `README.md`, `INVENTORY.md`, `HOME-SERVER.md`, `SECURITY.md`,
  `SERVICES.md`, `RECOVERY.md`, `REBUILD.md`, `RESILIENCE.md`,
  `FAILURE-SCENARIOS.md`, `INCIDENT-CHECKLIST.md`,
  `MAINTENANCE-CHECKLIST.md`, `REBOOT-CHECKLIST.md`, `docs/README.md` e
  `docs/services/inventory.md`. Históricos (CHANGELOG, ADRs anteriores,
  `docs/stages/`) preservados.

## [Versionado] — 2026-12-08 — units operacionais + `/opt/scripts` no repo

- **Units:** `systemd/` passa a versionar, além das de backup/snapshot e
  `audit-pos-reboot`, as operacionais do host: `homelab-firewall.service`,
  `homelab-health.service`/`.timer`, `lightnvr-storage-guard.service`/`.timer`
  e `postboot-validate.service` — cópias **byte-a-byte** do host (`diff -q`
  OK), `systemd-analyze verify` OK, **sem secrets**. `systemd/README.md`
  atualizado (tabela, instalação, sincronia, rastreabilidade).
- **Scripts:** `host/scripts/` versiona os scripts de `/opt/scripts`
  (`backup-home-server.sh`, `lightnvr-storage-guard.sh`,
  `postboot-validate.sh`, `pre-/post-maintenance-check.sh`, `cdp-eval.py`),
  antes **sem fonte de recuperação**. Paridade por `cmp`; `bash -n` e
  `py_compile` OK; `check-secrets` OK. `host/README.md` atualizado (tabela,
  permissões, instalação, sincronia).
- **Sem mudança de runtime:** os arquivos do host não foram alterados; apenas
  versionados no repositório.
- **Docs:** `CHANGELOG.md`, `systemd/README.md`, `host/README.md` e
  `REBUILD.md` (matriz de fontes, §"de onde vem cada coisa", matriz final §13
  e tabela de units 2.1 agora apontam `host/scripts/` e `systemd/` como origem
  no Git).

## [Corrigido] — 2026-12-08 — audit-pos-reboot: kernel esperado não fixo

- **Bug:** `scripts/audit-pos-reboot.sh` fixava `EXPECTED_KERNEL=6.12.116`, mas
  o reboot pendente aplica `6.12.121`; após o reboot o audit daria **FAIL**
  falso no kernel (e o `audit-pos-reboot.service` falharia).
- **Correção:** o kernel esperado passa a ser o **mais novo instalado** em
  `/boot` (`ls /boot/vmlinuz-* | sort -V | tail -1`), sobrescrevível por
  `EXPECTED_KERNEL=...`.
- **Validação:** `bash -n` OK; com o default (`6.12.121`) sobre o kernel atual
  (`6.12.116`) o check de kernel reporta FAIL **como esperado** (pré-reboot);
  com `EXPECTED_KERNEL` = kernel atual, o audit completo retorna **rc=0**
  (todos os demais itens OK). A execução de teste foi feita em cópia temporária
  (`/tmp`), sem sobrescrever o relatório real de `/opt/reports`.
- **Versionamento:** `audit-pos-reboot.service` (enabled no host) agora é
  versionada em `systemd/` (Description sem kernel fixo), com paridade
  host↔repo (`diff -q` idêntico) e entrada em `systemd/README.md`.
- **Docs:** `CHANGELOG.md`, `systemd/README.md`, `scripts/audit-pos-reboot.sh`.

## [Publicado] — 2026-12-08 — `main` consolidada (fast-forward) + validação

- **Repo:** `main` estava 70 commits atrás de `feat/dooria-integration`
  (ancestral direto, sem divergência). `main` foi avançada por **fast-forward**
  até `feat/dooria-integration` e publicada em `origin`, alinhando o
  repositório remoto ao estado real e validado do host. O trabalho continua na
  branch `feat/dooria-integration` (mesmo commit). Reversão, se necessário:
  `git push --force origin dfd1bb9:main`.
- **Validação (2026-12-08):** **18/18** containers `healthy`; `docker compose
  config -q` **OK** nos 12 stacks; `bash -n` **OK** em todos os scripts;
  `systemd-analyze verify` **OK** em todas as units versionadas; rotas via
  Traefik **OK** (`nasnet/health` 200, `mikrodash/healthz` 200, `nvr/api/health`
  200, `pihole/` 301→`/admin/`, `home` 401 e `ha`/`uptime` 302 como esperado);
  `health-check.sh` só com o **WARN crônico de CPU** (kiosk/grade), restante OK
  (SMART SSD/HDD, restic, snapshots LightNVR/MikroDash).
- **Fora deste item:** o **reboot pendente** (kernel `6.12.121`) permanece ação
  manual em janela controlada (derruba a sessão SSH) — não executado aqui.
- **Docs:** `CHANGELOG.md`.

## [Documentado] — 2026-12-08 — Consolidação da documentação e do repositório

- **Objetivo:** alinhar os índices de documentação ao estado real do host
  (**18 containers**: 14 base + 4 do DoorIA) e versionar os artefatos de gestão
  que ainda estavam fora do Git (MikroDash, Nasnet Panel, scripts de
  auditoria/snapshot, units systemd e rotas Traefik).
- **Índice:** `README-DOCUMENTATION.md` passa a listar
  `stacks/dooria/FIELD-CHECKLIST.md`,
  `stacks/management/mikrodash/ROUTEROS-FIRST-RB.md`, `regen-patches.sh` e os
  scripts do host (`audit-pos-reboot.sh`, `mikrodash-db-snapshot.sh`,
  `mikrodash-observe-24h.sh`). `docs/README.md` corrige a contagem de
  containers (9 → 18) e inclui as Etapas 31/31.5 e os painéis de gestão.
- **Guarda de segredos:** `scripts/check-secrets.sh` trata
  `stacks/dooria/patches/*.patch` como documentação (placeholders de formato de
  URL como `rtsp://<redacted>@]host`), evitando falso positivo no pre-commit
  sem afrouxar a checagem de valores reais.
- **Precisão de fatos:** alinhados ao host em 2026-12-08 — Debian **13.8**,
  kernel **`6.12.116`** em uso com **`6.12.121` instalado (reboot pendente)**,
  Docker Engine **29.9.3**, Compose **5.7.1**, Buildx **0.39.0**, containerd
  **2.4.2**; `SECURITY.md` corrige "10 containers base" → **14**; LightNVR com
  **13 câmeras** (12 gravando; 11 com tile, `cam-16` desativada, `cam-99` sem
  tile) confirmado no `lightnvr.db`. `docs/services/traefik.md` corrige o painel
  para `nginx` **fixado por digest** (não `nginx:alpine`).
- **Runbook de reboot:** `REBOOT-CHECKLIST.md` troca `sudo reboot` por
  `systemctl reboot` (não existe `sudo`), confere kernel em uso × instalado
  (`/var/run/reboot-required.pkgs`) e referencia `audit-pos-reboot.sh` e o
  relatório automático `postboot-validate.service`.
- **Sem mudança de runtime:** nenhuma configuração de serviço, firewall ou
  segredo foi alterada; é apenas consolidação documental e de versionamento.
  O **reboot pendente** (kernel `6.12.121`) segue como ação manual, fora deste
  commit.
- **Docs:** `CHANGELOG.md`, `README-DOCUMENTATION.md`, `docs/README.md`,
  `README.md`, `INVENTORY.md`, `HOME-SERVER.md`, `MAINTENANCE.md`,
  `SECURITY.md`, `docs/services/inventory.md`.

## [Corrigido] — 2026-11-26 — LightNVR: áudio da `cam-108`

- **Sintoma:** áudio da câmera Mibo não passava.
- **Causa:** o cadastro inicial ficou com `record_audio=0`; a câmera e o
  go2rtc tinham AAC-LC 16 kHz mono válido, mas o MP4Writer abria a saída
  apenas com vídeo (`audio packets: 0`).
- **Correção:** `UPDATE streams SET record_audio=1 WHERE name='cam-108'` +
  `docker compose restart lightnvr`. Segmentos novos contêm faixa AAC-LC
  16 kHz mono (ex.: 468/469 pacotes de áudio em 30 s); `cam-108` e
  `cam-108_sub` expõem áudio no go2rtc.
- **Live View:** o player inicia **mudo por tile**; usar o menu do tile →
  “Ativar áudio”. No Chromium/kiosk o autoplay pode exigir interação; somente
  um tile fica com áudio por vez.
- **Validação extra:** `volumedetect` no segmento: `mean_volume=-35.3 dB`,
  `max_volume=-10.9 dB` (não é silêncio); o usuário `admin` tem `audio.listen`
  via papel `Administrator`.
- **Rollback:** `record_audio=0` + restart; snapshot anterior em
  `/var/backups/lightnvr/lightnvr-20261126-153421.db`. Snapshot pós-correção:
  `/var/backups/lightnvr/lightnvr-20261126-160626.db` (777 MB, quick/integrity
  `ok`); o pré-cadastro `...-150154.db` também foi preservado.
- **Docs:** `stacks/lightnvr/README.md`, `HOME-SERVER.md`, `SERVICES.md`,
  `INVENTORY.md`, `MAINTENANCE-CHECKLIST.md`, `CHANGELOG.md`.

## [Configurado] — 2026-11-26 — LightNVR: câmera Mibo `cam-108` (192.168.18.108)

- **Solicitação:** revisar, configurar e validar a câmera Intelbras Mibo.
- **Dispositivo:** Intelbras `iM3B-C` (`iM3B-C-9845`), serial
  `DHA0006599845`, firmware `2.800.00IB007.0.R` build `2026-08-04`, MAC
  `54:ba:d9:29:85:a4`, IP `192.168.18.108`. Portas abertas: `80`, `554`,
  `37777`; web `/` 404; CGI/ONVIF exigem autenticação. ONVIF SOAP
  `GetDeviceInformation`/`GetProfiles` retornou `400`; não foi usado.
- **RTSP (validado por `ffprobe`, TCP e UDP):** principal
  `rtsp://admin:<senha>@192.168.18.108:554/cam/realmonitor?channel=1&subtype=0`
  (h264 1920x1080 20 fps + AAC); substream `subtype=1` (640x480 15 fps + AAC).
- **Credencial:** usuário `admin`; senha em
  `/opt/docker/secrets/mibo/access_key.txt` (600 root) e usuário em
  `.../username.txt`; não versionada nem ecoada.
- **Cadastro no LightNVR:** `streams.id=14`, `name=cam-108`, `enabled=1`,
  `record=1`, `streaming_enabled=1`, `width=1920`, `height=1080`, `fps=20`,
  `codec=h264`, `protocol=0` (RTSP), `is_onvif=0`, `record_audio=0`
  (inicialmente; áudio habilitado na entrada `[Corrigido]` acima),
  `segment_duration=30`, `retention_days=-1`, `playback_transport=webrtc_only`;
  `go2rtc_source_override` e `sub_stream_url` com
  `#transport=tcp#timeout=30`; `camera_uuid=67b58799-f7a8-415e-91a8-f831aead6d7d`;
  `location_uuid=85340f99-…` (Unassigned). Áudio AAC disponível; ficou
  inicialmente em `record_audio=0` (padrão de sessão única) e foi habilitado
  na entrada `[Corrigido]` acima.
- **Validação:** `docker compose restart lightnvr`; `cam-108` e `cam-108_sub`
  presentes no `go2rtc.yaml`; gravação contínua iniciada; segmento fechado
  h264 `1920x1080`, 20 fps, `30,05 s`; `ffprobe` via
  `rtsp://localhost:8554/cam-108` e `/cam-108_sub` OK; `cam-108_sub` com 1
  consumidor (grade); logs sem erro; **12 câmeras gravando** e **11 com tile**
  (`cam-99` sem tile); `health-check.sh` segue apenas com CRIT crônico de
  CPU/SWAP.
- **Rollback:** `DELETE FROM streams WHERE name='cam-108'` + restart; snapshot
  pré-cadastro `/var/backups/lightnvr/lightnvr-20261126-150154.db`.
- **Docs:** `stacks/lightnvr/README.md`, `HOME-SERVER.md`, `SERVICES.md`,
  `README.md`, `docs/network/current-network.md`,
  `docs/services/inventory.md`.

## [Atualizado] — 2026-11-26 — LightNVR 0.44.3 → 0.48.2 (mídia autenticada)

- **Solicitação:** atualizar e validar o LightNVR.
- **Imagem:** `ghcr.io/opensensor/lightnvr@sha256:67c5e589…` (**0.48.2**, build
  2026-11-13), substituindo `0.44.3` (`72e308a7…`). Runtime `10001:10001`;
  `latest` continua não usado.
- **Backup/rollback:** `/root/lightnvr-upgrade-20261126/` (700) com compose,
  `etc-lightnvr`, digest anterior e `lightnvr-pre-upgrade.db` (768 MB,
  `quick_check=ok`; sha256 `f5bdbde4…`). Snapshot pós-upgrade:
  `/var/backups/lightnvr/lightnvr-20261126-150154.db` (770 MB, OK).
- **Proxy de mídia:** removida a rota Traefik `PathPrefix(/go2rtc) → 1984` e o
  middleware `nvr-go2rtc-origin`. O go2rtc API (`1984`) e RTSP (`8554`) ficam em
  loopback; MSE/WebRTC/HLS/snapshots passam pelo proxy autenticado do LightNVR
  na 8080. `8556/tcp+udp` continua publicada para o WebRTC.
- **Config:** `pid_file` movido para `/var/run/lightnvr/lightnvr.pid` (diretório
  já existente, `10001:10001`). O `override.yaml` legado ainda tem
  `api.listen: 0.0.0.0:1984`, mas a política gerenciada da 0.48.2 é aplicada
  depois e força loopback (validado).
- **Migrações:** 0090–0096 aplicadas; 96/96. O boot gerou config go2rtc antes
  das migrações e logou `no such column: observation_evidence_enabled`; após as
  migrações o config foi refeito e as streams subiram.
- **Validação:** `LightNVR v0.48.2`; 18/18 containers `healthy`, 0 restarts;
  11 câmeras gravando (`cam-12..26, cam-98, cam-99` naquele momento); `/api/health` 200;
  `/go2rtc/api/streams` e `/go2rtc/api/webrtc` 401 sem sessão;
  `/go2rtc/api/config` 404; WebSocket sem login 401; Traefik e host não
  alcançam 1984; `health-check.sh` mantém apenas o CRIT crônico de CPU.
- **Observação:** o start ainda loga `Failed to start ONVIF discovery` /
  deprecated, mas o módulo inicializa e o inventário tem 12 dispositivos; o
  cadastro por botão continua sendo o caminho.
- **Docs:** `stacks/lightnvr/README.md`, `HOME-SERVER.md`, `SERVICES.md`,
  `INVENTORY.md`, `MAINTENANCE.md`, `ARCHITECTURE.md`, `README.md`,
  `docs/network/current-network.md`, `docs/services/inventory.md` e
  `backups/system/recovery/RECONSTRUCTION.md`.

## [Corrigido] — 2026-11-26 — Auditoria: monitor Traefik, pós-reboot e portas

- **Health-check:** o teste do Traefik passou de `traefik.home.arpa` (404,
  falso OK) para `traefik.homelab.local`, esperando `401`.
- **Auditoria pós-reboot:** passa a esperar **18 containers** (14 base + 4
  DoorIA) e não trata mais `cam-99` como “deveria estar desativada”; a câmera
  está habilitada de propósito e voltou a gravar. Alerta de `cam-99` é
  registrado como condição conhecida, sem mascarar outras câmeras em CRIT.
- **Permissões:** `go2rtc.yaml` do LightNVR em `600 10001:10001` e o da
  DoorIA em `600 65534:65534` (container `nobody` continua lendo; removida a
  leitura por terceiros).
- **Docs:** portas publicadas no host e contagens de containers corrigidas em
  `HOME-SERVER.md`, `SECURITY.md` e no RTO de `docs/stages/031`.
- **Validação:** 18/18 containers `healthy`; `health-check.sh` passou a marcar
  Traefik `401` como OK e `cam-99` voltou a gravar; `audit-pos-reboot.sh`
  concluiu com `rc=0` (resta apenas o CRIT crônico de CPU do quiosque).
- **Mibo:** detectada em `192.168.18.108` (Intelbras `iM3B-C-9845`, MAC
  `54:ba:d9:29:85:a4`) via ONVIF/WS-Discovery; chave de acesso obtida e
  cadastro no LightNVR concluído em 2026-11-26 (ver entrada
  `[Configurado]` acima).

## [Alterado] — 2026-11-18 — MikroDash: leitura+escrita nos 3 RBs

- **RBAC:** criado o grupo `mikrodash-manage` com
  `policy=read,write,api,test` e comentário de monitoramento+alteração; o
  usuário `mikrodash` foi movido de `mikrodash-read` para esse grupo nos três
  RBs (`RB-Sevila`, `RB-Anjo` e `RB-SFO-Enlace`). Origens, senha e API-SSL
  `8729` não mudaram. O grupo `mikrodash-read` foi preservado para rollback.
- **Escopo:** não foram concedidos `ftp`, `reboot`, `policy` ou `sensitive`;
  backup de configuração RouterOS e reboot continuam fora do escopo.
- **Backup:** estado anterior de grupos/usuários em
  `/root/mikrodash-rbac-before-20261118/{sevila,sfo,anjo}.txt` (diretório 700,
  arquivos 600).
- **Validação:** container reiniciado `healthy`; `/healthz` e login `200`; as
  três sessões (`RB-SFO-Enlace`, `RB-Anjo`, `RB-Sevila`) conectaram; o
  Terminal do app reportou `mayRun=true`; em cada RB foi adicionada, impressa
  e removida uma entrada temporária `mikrodash-rbac-test` em address-list. A
  remoção foi confirmada e não restou entrada de teste.
- **Observação:** a série de 3 RBs iniciada em 2026-11-17 19:10 foi encerrada
  em 2026-11-18 03:44 para validar o novo RBAC (102 amostras, 0 não-200,
  **WARN** por 1 linha de erro de conectividade, sem restart contabilizado).
  Nova observação de 24 h em
  `/opt/reports/mikrodash-observe-20261118-034412/`.
- **Auditoria:** os 12 comandos de teste (add/print/remove por RB) aparecem em
  `audit_events` como `terminal.run`, `outcome=ok`, ator `admin`, com o
  `router_id` correto; `/api/audit?action=terminal.run` retorna `200`.
- **Causa dos blips:** não é o MikroDash. A NIC do host `enp6s0` (Marvell
  88E8040, driver `sky2`) perde o link em quatro rajadas diárias por volta de
  03:39, com `rx error` no kernel e ASPM L0s/L1 habilitado; as sessões dos 3
  RBs caem juntas e reconectam em segundos. Correção de NIC/cabo/ASPM fica
  pendente de teste em janela controlada; **decisão de 2026-11-18: apenas
  monitorar, sem alteração de rede/NIC agora**.
- **Rollback:** `/user set [find name=mikrodash] group=mikrodash-read` em cada
  RB (ou remover usuário/grupo). Sem commit.

## [Corrigido] — 2026-11-18 — Nasnet: 3/3 RBs; Anjo liberado via ZeroTier

- **Diagnóstico:** o firewall do Anjo ainda aceitava SSH/API-SSL apenas de
  `200.80.127.70/32`; a WAN residencial mudou para `179.51.177.149`. O card
  ONLINE não provava leitura porque `/api/scan/verify` só testa o proxy local
  `8728`.
- **Acesso:** gestão pelo ZeroTier `10.87.66.173` com a chave
  `id_ed25519_routeros`; export anterior em
  `/root/anjo-export-before-20261118-024856.rsc` (600). O caminho público via
  SFO não foi usado porque o TCP a `22`/`8729` não respondeu.
- **Alteração no Anjo:** `179.51.177.149/32` incluído em `hmlab-mgmt`,
  `api-ssl available-from`, `user nasnet` e `user mikrodash`; as origens
  antigas `200.80.127.70/32` foram preservadas. Sem alteração de senhas ou
  grupos.
- **Validação:** os cinco endpoints (`/api/system/info`,
  `/api/system/identity`, `/api/system/resources`,
  `/api/interface/interfaces`, `/api/net/status`) responderam `200` nos três
  RBs; Anjo com 26 interfaces. Login nativo e proxy `172.31.0.12:8728`
  retornaram `RB-Anjo`/`7.25`; `/api/scan/verify` agora retorna
  `isOnline:true`. O SFO continua registrando `connection is closed` no
  monitor persistente, sem afetar as leituras.
- **Pendência:** trocar o `/32` da WAN residencial por DDNS para evitar nova
  quebra em mudança de IP. Sem commit.

## [Validado] — 2026-11-18 — Nasnet: 2/3 RBs; Anjo bloqueado por mudança de WAN

- **Método:** leitura direta pelo painel com `Authorization: Basic` e
  `X-RouterOS-Host` para `172.31.0.11/.12/.13`, nos endpoints
  `/api/system/info`, `/api/system/identity`, `/api/system/resources`,
  `/api/interface/interfaces` e `/api/net/status`; sem escrita nos RBs.
- **Passou:** `RB-Sevila` (hEX PoE, RouterOS 7.24.5, 10 interfaces) e
  `RB-SFO-Enlace` (RB3011UiAS, 7.25.1, 28 interfaces), todos `200`. O painel
  registra `connection is closed` ao buscar interfaces do SFO a cada ~10 s,
  apesar de as leituras diretas seguirem `200`.
- **Falhou:** `RB-Anjo` retornou `504` em todos os endpoints; o proxy registra
  `connect(168.181.252.86:8729): Operation timed out`. Ping ao IP público:
  0% de perda, mas `22`/`8729` bloqueados. A WAN local mudou de
  `200.80.127.70` para `179.51.177.149` e a allowlist do Anjo continua na
  origem antiga; o L2L `10.10.86.1` não respondeu.
- **Falso positivo:** o card do Anjo mostra `ONLINE` porque
  `/api/scan/verify` só testa a porta `8728` do proxy local. O firewall do
  Anjo **não** foi alterado; falta atualizar a origem permitida (idealmente
  DDNS) e revalidar.
- **UI:** perfil limpo abriu `/`, terminou em `/?seeded=1` e mostrou os três
  cards; login `nasnet` na Sevila abre `/router/rb-sevila/config` (wizard,
  não dashboard read-only). Sem commit.

## [Alterado] — 2026-11-18 — Nasnet: URL principal configura os RBs sozinha

- **Motivo:** o usuário abriu `https://nasnet.home.arpa/` e continuou vendo a
  lista vazia; o `/seed` só funcionava se fosse visitado manualmente.
- **Implementação:** router Traefik `nasnet-seed-bootstrap`
  (`Host(nasnet.home.arpa) && Path('/') && !Query('seeded','1')`) responde
  `302` para `/seed`. O `/seed` só grava
  `nasnet-panel.router-store.v1` quando a lista está vazia e devolve para
  `/?seeded=1`; essa query carrega o app direto, sem loop. Se já houver
  lista, ela é preservada.
- **Validação:** perfil limpo abriu `/`, terminou em
  `https://nasnet.home.arpa/?seeded=1` e mostrou os três cards; uma segunda
  abertura manteve a lista. `/seed` e `/health` seguem `200`; sem novo
  container.

## [Validado] — 2026-11-18 — Nasnet no fluxbox/Chromium (3 cards e wizard)

- **Método:** Chromium separado no `DISPLAY=:0` (fluxbox), perfil novo, com
  `--remote-debugging-port`; o kiosk/NVR não foi alterado e foi restaurado ao
  final.
- **Resultado:** os três cards (`RB-Sevila`, `RB-Anjo`, `RB-SFO-Enlace`)
  apareceram com os proxies corretos; todos exibiram `ONLINE` (o Anjo era
  falso positivo, confirmado em 2026-11-18). O
  login com `nasnet` na Sevila foi aceito e abriu
  `/router/rb-sevila/config` — o **wizard de configuração** (Setup mode), não
  um dashboard read-only. Não foi clicado Next.
- **Instabilidade do badge:** chamadas repetidas a `POST /api/scan/verify`
  retornaram `isOnline:false` intermitente para os três RBs, mesmo com proxy
  saudável, ping `0%` e TLS direto OK. O SFO teve um burst
  `Host is unreachable` às 04:15 e voltou. É falso negativo do verificador,
  não queda dos três RBs; validar com ping/TLS/MikroDash.
- **Evidências:** `/tmp/nasnet-final-cards.png` e
  `/tmp/nasnet-router-after-login3.png`. O perfil temporário do Chromium foi
  removido.

## [Adicionado] — 2026-11-17 — Nasnet: `/seed` configura os 3 RBs no navegador

- **Motivo:** a lista de roteadores do Nasnet é local ao navegador; semear só
  o kiosk não ajuda quem abre o painel em outro navegador.
- **Implementação:** `static/traefik-dashboard/seed.html` e
  `configs/traefik/dynamic/nasnet-seed.yml`; rota
  `Host(nasnet.home.arpa) && PathPrefix(/seed)` para `painel-traefik@file`,
  com `replacePath` para `/seed.html` e a mesma allowlist do Nasnet
  (`192.168.18.0/24`, `10.87.66.0/24`, `172.18.0.1/32`). Sem container novo,
  sem basicAuth (a página só grava hosts/portas, não credenciais).
- **Uso:** a página `/seed` grava `nasnet-panel.router-store.v1` com
  `RB-Sevila` (`172.31.0.11`), `RB-Anjo` (`172.31.0.12`) e
  `RB-SFO-Enlace` (`172.31.0.13`) e volta para `/?seeded=1`. Desde a entrada
  mais recente, abrir `https://nasnet.home.arpa/` já redireciona para ela.
- **Validação:** `/seed` retornou `200` por LAN e ZeroTier; em perfil limpo o
  navegador redirecionou para `/` e mostrou os três cards; `/health` seguiu
  `200`. O seed do kiosk não vale para outro navegador; cada navegador precisa
  passar pelo `/seed` (hoje isso ocorre automaticamente ao abrir `/`).

## [Corrigido] — 2026-11-17 — RB-Anjo: caminho público recuperado

- **Estado:** às 20:26 as portas públicas `22`/`8729` do `RB-Anjo`
  (`168.181.252.86`) davam timeout; às 22:20 voltaram a abrir. O SSH entrega
  `SSH-2.0-ROSSSH` e o TLS de `8729` apresenta `CN=mikrodash-api` (certificado
  com `NotBefore` 2026-11-17 21:40 UTC). Os três cards do Nasnet ficaram
  online.
- **Causa:** não confirmada; o episódio foi transitório no caminho
  público/NAT ou no management. Nenhuma alteração foi feita no RB e não há
  fallback configurado. Manter o monitoramento; o L2L via SFO
  (`10.10.86.1`) segue como caminho de diagnóstico.

## [Alterado] — 2026-11-17 — Kiosk: lista dos 3 RBs no Nasnet

- **Interface:** a lista de roteadores do Nasnet é local ao navegador
  (`localStorage`, chave `nasnet-panel.router-store.v1`), não ao servidor.
  O Chromium do kiosk foi semeado com `RB-Sevila` (`172.31.0.11`),
  `RB-Anjo` (`172.31.0.12`) e `RB-SFO-Enlace` (`172.31.0.13`), usando os
  proxies existentes e o usuário `nasnet` read-only. Backup do perfil antes:
  `/root/nasnet-panel-20261117/chromium-kiosk-localstorage-before-20261117-213946.tar`
  (600). O kiosk foi reiniciado e voltou ao NVR; a lista foi validada em
  perfil de teste.

## [Adicionado] — 2026-11-17 — Usuário NOC na RB-SFO

- **Acesso:** criado o usuário `noc` na `RB-SFO-Enlace` com grupo **`full`**,
  sem restrição de origem, a pedido do proprietário. Login SSH por senha
  validado em `10.0.18.1:2222` (LAN) e `10.87.66.15:2222` (ZeroTier).
  A senha **não** é versionada. O IP público `200.80.127.70:2222` continua
  fechado.

## [Adicionado] — 2026-11-17 — Nasnet Panel 1.4.1 read-only (3 RBs)

- **Stack:** `stacks/management/nasnet-panel/compose.yaml`; imagem
  `ghcr.io/nasnet-community/nasnet-panel:1.4.1` fixada por digest
  `sha256:d027212d…`; `read_only`, non-root `65534:65534`, `cap_drop: ALL`,
  `no-new-privileges`, `/tmp` tmpfs, sem portas publicadas, sem `docker.sock`
  e sem WAN. Dados/cache em `/opt/docker/data/management/nasnet-panel` (700).
- **TLS:** o Nasnet só fala API RouterOS nativa em `8728` sem TLS; criados 3
  proxies `alpine/socat` (digest fixado) na rede `nasnet-routers`
  (`172.31.0.0/24`) que abrem TLS para `8729` com `snihost=mikrodash-api` e
  `verify=0` (certificados autoassinados). A `api` `8728` permanece
  desabilitada nos três RBs.
- **Credenciais:** grupo `nasnet-read` (`read,api,test`, sem `write`) e usuário
  `nasnet` nos três RBs, restrito à origem NAT: `192.168.18.254/32`
  (`RB-Sevila`), `200.80.127.70/32` (`RB-Anjo`) e `10.0.18.99/32`
  (`RB-SFO-Enlace`). Senhas em `/opt/docker/secrets/nasnet/readonly.txt`
  (600; diretório 700). Backups pré-mudança em
  `/root/nasnet-panel-20261117/RB-*-before.txt` (600).
- **Acesso:** `https://nasnet.home.arpa` via Traefik com allowlist
  `192.168.18.0/24`, `10.87.66.0/24` e `172.18.0.1/32`; **sem login próprio**
  (Basic Auth repassa as credenciais RouterOS read-only). Sentry ativo por
  padrão (desabilitar no navegador).
- **Validação:** `docker compose config -q` OK; 4 containers `healthy`;
  `/health` retornou `{"status":"healthy","server":"nasnet-panel",
  "version":"v1.4.1"}`; `https://nasnet.home.arpa/` 200; `/api/system/identity`,
  `/api/system/resources`, `/api/interface/interfaces` e `/api/net/status` 200
  nos 3 RBs. Teste de escrita `PUT /api/system/identity` retornou
  `500 ... not enough permissions` e o nome do RB não mudou.
- **Estado posterior (20:26):** `RB-Anjo` (`168.181.252.86`) passou a
  responder ping mas com **timeout** em `22` e `8729` (todos os testes TCP),
  inclusive para o MikroDash; os outros dois RBs seguem `200`. Não é falha do
  Nasnet: o proxy apenas reporta timeout de conexão. Pelo link L2L via
  `RB-SFO-Enlace` (`10.10.86.1`, rota temporária via ZeroTier), ping e TCP
  `22`/`8729` respondem, mas o SSH dá `auth timeout` e o TLS de `8729` fecha
  sem handshake; o RB está vivo, o problema é o caminho público/NAT ou o
  management. Nenhuma alteração foi feita no Anjo e não foi configurado
  fallback. **Resolvido às 22:20:** os `22`/`8729` voltaram a abrir e o TLS
  passou a apresentar certificado válido; ver entrada mais recente.
- **Integrações:** DNS `nasnet.home.arpa` em `pihole.toml` (`dns.hosts`) +
  `/etc/hosts` do kiosk; Homepage (grupo Monitoramento, `customapi /health`);
  Uptime Kuma id 15 (`http://nasnet-panel:8080/health`, backup prévio
  `kuma-before-nasnet.db`); `health-check.sh` valida containers, DNS e HTTP.
- **Backup:** o SQLite por RB é cache regenerável; `*.db`/`-wal`/`-shm` ativos
  foram excluídos do restic. Não há timer de snapshot. Config/README entram no
  restic; snapshot `f1f5a049` (2026-11-17) confirmado com os arquivos do stack
  e **sem** os bancos ativos.
- **Rollback:** `docker compose -f
  stacks/management/nasnet-panel/compose.yaml down`; remover DNS/Homepage/Kuma
  e, opcionalmente, `nasnet`/`nasnet-read` dos RBs. Detalhes em
  `stacks/management/nasnet-panel/README.md` e **ADR-032**.

## [Adicionado] — 2026-11-17 — Terceiro RouterOS 7 (RB-SFO-Enlace) no MikroDash

- **Acesso:** `RB-SFO-Enlace` (`10.0.18.1` / `10.10.0.1`, RB3011UiAS, RouterOS
  7.24.5) via SSH `2222`; export salvo antes em
  `/root/mikrodash-rb-sfo-20261117-220745/rb-sfo-export.rsc` (600). A chave do
  host foi adicionada ao usuário `andreljp` para acesso de emergência e o login
  por chave foi validado. Revalidado em 2026-11-17 via LAN
  (`10.0.18.1:2222`) e ZeroTier (`10.87.66.15:2222`); público
  `200.80.127.70:2222` fechado.
- **Usuário read-only:** o usuário `mikrodash` foi criado inicialmente como
  `full` pelo proprietário; após o setup foi movido para `mikrodash-read`
  (`read,api,test`) e restrito a `10.0.18.99/32` (origem NAT do enlace), sem
  `write`/`ftp`/`ssh`/`winbox`.
- **TLS/API:** criado certificado `mikrodash-api` (RSA 2048/SHA-256, válido até
  2036-11-14, fingerprint `9D:55:...:69:9B`) e habilitada `api-ssl` em `8729`
  com `available-from=10.0.18.99/32`.
- **Cadastro:** teste `POST /api/routers/test` retornou
  `{"boardName":"RB3011UiAS","ok":true}`; RB salvo com id
  `b69616ba-09ce-46b2-afef-53d468e0de10`, label `RB-SFO-Enlace (RB3011UiAS)`,
  `defaultIf=bridge65-LinkSFO`, `tls=true`, `tlsInsecure=true`. **Não ativado**:
  `activeId` permanece `e32115a2-bac6-4719-a911-dde95b6cd852` (`RB-Sevila`).
- **Validação:** `[session] RB-SFO-Enlace (RB3011UiAS) connected`; `/healthz`
  200; Kuma id 14 `200 - OK`; `routers.json` 600 com os três RBs; consumo
  ~85,4 MiB com 3 RBs. Snapshot `mikrodash-20261117-191048.db` + restic
  `26c12421` contêm o estado pós-mudança.
- **Observação:** iniciada em 2026-11-17 19:10 em
  `/opt/reports/mikrodash-observe-20261117-191027/` (24 h, 5 min, 3 rotas); a
  observação de 2 RBs em `185319` foi interrompida ao cadastrar o SFO.
- **Rollback:** remover/desabilitar o RB na UI; com a chave `andreljp`, remover
  usuário/grupo/certificado ou devolver `mikrodash` ao grupo `full` e
  desabilitar `api-ssl`. Não restaurar o estado inseguro anterior
  (`mikrodash` full sem restrição e API-SSL desabilitada). Detalhes em
  `ROUTEROS-FIRST-RB.md` §9.
- **Docs:** `stacks/management/mikrodash/README.md`, `ROUTEROS-FIRST-RB.md`,
  `ARCHITECTURE-DECISIONS.md` (ADR-031), `SERVICES.md`, `HOME-SERVER.md` §33,
  `SECURITY.md`, `AGENTS.md` e `README-DOCUMENTATION.md`.

## [Adicionado] — 2026-11-17 — Segundo RouterOS 7 (RB-Anjo) no MikroDash

- **Acesso:** `RB-Anjo` (`168.181.252.86`, RB3011UiAS, RouterOS 7.25) via chave
  dedicada `/root/.ssh/id_ed25519_routeros`; export de configuração salvo antes
  em `/root/mikrodash-rb-anjo-20261117-213815/rb-anjo-export.rsc` (600).
- **Correção de segurança no RB:** a `api-ssl` estava habilitada em `8729` sem
  certificado e com `available-from=""` (aberta). Criado certificado
  `mikrodash-api` (RSA 2048/SHA-256, válido até 2036-11-14, fingerprint
  `E6:D4:...:B2:B1`) e restringido o serviço a `200.80.127.70/32`.
- **Usuário read-only:** grupo `mikrodash-read` (`read,api,test`) e usuário
  `mikrodash` restrito a `200.80.127.70/32` (origem NAT do enlace); sem
  `write`/`ftp`/`ssh`/`winbox`.
- **Cadastro:** `POST /api/routers/test` retornou `{"boardName":"RB3011UiAS","ok":true}`;
  RB salvo com id `a85efad3-8c75-4a2a-bd85-e39f615c5835`, label
  `RB-Anjo (RB3011UiAS)`, `defaultIf=vlan203_Link-86`, `tls=true` e
  `tlsInsecure=true` (somente este RB). **Não ativado**: `activeId` continua
  `e32115a2-bac6-4719-a911-dde95b6cd852` (`RB-Sevila`).
- **Validação:** `[session] RB-Anjo (RB3011UiAS) connected`; `/healthz` 200;
  Kuma id 14 `200 - OK`; `routers.json` 600 com os dois RBs; consumo ~78,6 MiB
  com os dois (baseline de 1 RB ~57,8 MiB). Snapshot SQLite
  `mikrodash-20261117-184918.db` + restic `5f9f6071` (2026-11-17) contêm o
  estado pós-mudança; o snapshot `mikrodash-20261117-183819.db` foi o
  pré-mudança.
- **Rollback:** remover/desabilitar o RB na UI; no RouterOS remover usuário,
  grupo, certificado e desabilitar `api-ssl`. Não restaurar o estado anterior
  sem certificado/restrição. Detalhes em `ROUTEROS-FIRST-RB.md` §8.
- **Observação:** iniciada em 2026-11-17 18:53 em
  `/opt/reports/mikrodash-observe-20261117-185319/` (24 h, 5 min, 2 rotas);
  interrompida ao cadastrar o RB-SFO e substituída pela observação de 3 RBs
  em `191027`.
- **Docs:** `stacks/management/mikrodash/README.md`, `ROUTEROS-FIRST-RB.md`,
  `ARCHITECTURE-DECISIONS.md` (ADR-031), `SERVICES.md`, `HOME-SERVER.md` §33,
  `SECURITY.md` e `AGENTS.md`.

## [Corrigido] — 2026-11-13 — LightNVR: `cam-99` (NVR .99) sem gravar havia 5 dias

- **Sintoma:** DB `streams` com `cam-99` em `enabled=0`, `streaming_enabled=1`,
  `record=0` e último segmento em **2026-11-08 15:01** — 5 dias sem gravação,
  sem alarme no painel.
- **Causa raiz:** `streams.url` estava truncada em
  `rtsp://<user>:<senha>@192.168.18.99:554/`, **sem o caminho do canal**;
  nenhum `ffprobe` abre stream nessa URL.
- **Correção (com o container parado):** `url = …/cam/realmonitor?channel=1&subtype=0`
  (mesmas credenciais já no DB, validada por `ffprobe` → h264 1920x1080 30 fps),
  `enabled=1`, `record=1`, `streaming_enabled=0`. Backup prévio em
  `/root/lightnvr-cam99-20261113-203418/lightnvr.db` (700).
- **`streaming_enabled=0` (decisão medida):** o tile ao vivo do NVR não tem
  substream e decodifica 1080p30 em software — subia o renderer do kiosk de
  **81% → 121%** de um core e o total de 71% → 81% (4 threads). Sem o tile a
  gravação continua (o stream permanece no `go2rtc.yaml`; o `MP4Writer` lê de
  `rtsp://localhost:8554/cam-99`), validado com segmentos fechados de 30 s.
- **Validação:** segmentos novos desde 20:35 (`recording_20261113_203904.mp4` =
  h264 1920x1080, 30,8 s); 11 streams gravando; `lightnvr` `running/healthy`,
  0 restarts; `load5` 4,18 e **`health-check` sem alertas**.
- **Rollback:** restaurar o `lightnvr.db` do backup acima e `docker compose
  restart lightnvr`.
- **Docs:** `stacks/lightnvr/README.md` (tabela, bullet do `cam-99`, uso de
  disco e medição de CPU).

## [Corrigido] — 2026-11-13 — Doc do LightNVR: substreams da grade e CPU real do kiosk

- **Defeito de documentação:** `stacks/lightnvr/README.md` afirmava que
  `sub_stream_url` estava vazio em todas as streams e que a grade usava a stream
  principal — contradizia a seção de 2026-11-09 e o próprio `go2rtc.yaml`
  (10 entradas `cam-NN_sub`).
- **Verificação (somente leitura):** cópia de `data/database/lightnvr.db`,
  tabela `streams` — as **10** câmeras habilitadas têm
  `sub_stream_url = …/Streaming/Channels/102`; `cam-16` (desabilitada) e
  `cam-99` (sem rota) sem substream, como esperado.
- **Medição de CPU (60 s, kiosk 4×3):** 70% de 4 threads (~2,8 cores);
  chromium gpu-process 75%, renderer 81%, go2rtc 43%, Xorg 13%, lightnvr 9%.
  Sem agente na janela, `load5` fica em 4,5–5,0; o `WARN` de `load5 > 6` do
  health-check aparece durante uso interativo e é esperado.
- **Sem mudança de configuração:** a grade já usa substreams; o custo é
  intrínseco (`--disable-gpu` + Ironlake sem VA-API H.264). Nada em
  `compose`, DB ou câmeras foi alterado; `health-check.sh` continua com seu
  limiar intacto.
- **Docs:** `stacks/lightnvr/README.md` (bullet do substream reescrito +
  nova seção “Medição de CPU do kiosk”).

## [Alterado] — 2026-11-13 — Senha do `admin` do MikroDash redefinida

- **Motivo:** pedido do proprietário; a senha aleatória do setup inicial deixou
  de ser usada.
- **Método:** API autenticada do próprio app, sem tocar no SQLite nem em
  `users.json`: `POST /api/auth/login` (conta atual) → `POST /api/account/password`
  com `currentPassword`/`newPassword`. Resposta `{"ok":true,"revokedOtherSessions":5}`
  — 5 sessões antigas foram revogadas.
- **Segredo:** `/opt/docker/secrets/mikrodash/admin.txt` reescrito de forma
  atômica na mesma janela (600, `root:root`, duas linhas `username=`/`password=`);
  nada em `compose`, docs ou relatórios.
- **Validação:** login com a senha nova → `200` (`role=admin`); senha anterior
  → `401 Invalid username or password`; `/healthz` `200`; container
  `running/healthy`, 0 restarts; log `[account] password changed — user="admin"`.
- **Rollback:** redefinir a senha pela mesma API usando a credencial vigente do
  `admin.txt`; não há backup de senha anterior (hash não é reversível).
- **Docs:** `stacks/management/mikrodash/README.md` § Primeiro acesso (procedimento
  de troca).

## [Adicionado] — 2026-11-13 — Primeiro RouterOS 7 (RB-Sevila) cadastrado no MikroDash

- **Acesso:** habilitado com a chave dedicada `/root/.ssh/id_ed25519_routeros`
  como `andreljp@192.168.18.1` (sem senha em texto claro). O RB é um
  **hEX PoE** (`RB-Sevila`, RouterOS 7.24.5).
- **Certificado:** `/certificate add name=mikrodash-api` + `sign`, RSA 2048,
  SHA-256, `trusted=yes`, válido até 2036-11-10; usado pela API-SSL.
- **Usuário read-only:** grupo `mikrodash-read` com `policy=read,api,test` e
  `!write,!policy,!ssh,!telnet,!ftp,!reboot,!winbox,!password,!web,!sniff,!sensitive,!romon`;
  usuário `mikrodash` restrito a `192.168.18.254/32`, senha aleatória de 40
  caracteres (não registrada em texto claro; os temporários foram removidos).
- **Serviço:** `api-ssl` habilitada em `8729/tcp` com
  `certificate=mikrodash-api` e `available-from=192.168.18.254/32`. `telnet`,
  `ftp`, `www` e `api` (8728) já estavam desabilitados; `ssh` e `winbox`
  preservados. Firewall de input já aceitava a LAN, sem regra nova.
- **Cadastro:** teste `POST /api/routers/test` retornou `ok`/`hEX PoE`; RB salvo
  com id `e32115a2-bac6-4719-a911-dde95b6cd852`, label `RB-Sevila (hEX PoE)`,
  `tls`/`tlsInsecure` e `defaultIf=ether1`. **Salvar não ativou o RB**: o
  `/healthz` respondeu **503** até `POST /api/routers/<id>/activate`
  (`{"ok":true,"switching":true}`); depois voltou a **200** com `activeId`
  preenchido e modelo/OS/serial (`7253063D50D1`) detectados.
- **Validação:** `[session] RB-Sevila (hEX PoE) connected`; `/healthz` 200;
  `/api/devices/overview` 200; `health-check.sh` **OK** com
  `mikrodash -> 200`; 0 restarts, ~0,22% CPU e 57,8 MiB RAM; sem erros no log.
- **Observação de 24 h:** concluída em **2026-11-14 10:06** em
  `/opt/reports/mikrodash-observe-20261113-100604/` (5 min, somente leitura):
  **288 amostras, 0 não-200, 0 restarts, 0 erros**, 1 rota, memória
  49,2–83,6 MiB e CPU média 0,568%; `RESULTADO: OK`. O processo não sobrevive a
  reboot e não gera notificação automática ao final.
- **Rollback:** desabilitar/remover o RB na UI do MikroDash; no RouterOS,
  `/user remove [find name=mikrodash]`, `/user group remove mikrodash-read`,
  `/ip service set api-ssl disabled=yes` e `/certificate remove mikrodash-api`;
  remover o diretório da observação (se ainda existir) e não apagar
  `routers.json` sem antes remover o RB pela UI.
- **Docs:** `stacks/management/mikrodash/ROUTEROS-FIRST-RB.md` (passo 3.1 de
  ativação), `AGENTS.md`, `ARCHITECTURE-DECISIONS.md` (ADR-031) e README do
  stack.

## [Adicionado] — 2026-11-13 — Preparação do primeiro RouterOS 7 e observação de 24 h

- **Runbook:** `stacks/management/mikrodash/ROUTEROS-FIRST-RB.md` — pré-flight,
  criação do usuário read-only (`read,api,test`) restrito a
  `192.168.18.254/32`, habilitação da API-SSL `8729`, tratamento do
  certificado autoassinado, cadastro pela UI/API, validação imediata,
  observação de 24 h, falhas comuns e rollback. **Nada foi executado no
  RouterOS**; o cadastro depende da conta de administração do RB.
- **Pré-flight (2026-11-13):** `192.168.18.1` responde em `22` e `8291`, mas
  **recusa `8729`** — API-SSL desabilitada, coerente com o passo 1 do runbook.
  MikroDash segue `healthy`, `/healthz` 200 e `routers.json=[]`.
- **Coletor:** `scripts/mikrodash-observe-24h.sh` (750, somente leitura);
  amostra a cada 5 min por 24 h em `/opt/reports/mikrodash-observe-<data>/`
  (`samples.csv`, `run.log`, `summary.txt`), com veredito OK/WARN/FAIL para
  HTTP do `/healthz`, estado/health/restarts, CPU, memória, nº de rotas e
  linhas de erro no log. Testado com duração curta; CSV em ponto decimal
  (`LC_NUMERIC=C`).
- **Não alterado:** containers, compose, firewall, RouterOS e
  `routers.json`. O runbook não cria timer/serviço permanente; a observação é
  pontual via `setsid nohup` e não sobrevive a reboot.
- **Rollback:** remover o runbook e o script; nenhum serviço é afetado.
- **Docs:** `stacks/management/mikrodash/README.md` (link para o runbook e o
  coletor).

## [Auditado] — 2026-11-13 — Homelab e estabilidade do MikroDash

- **Escopo:** auditoria somente leitura (host, Docker, stack MikroDash, dados,
  backup/restic, monitoramento e borda). Nenhum container, configuração,
  firewall ou RouterOS foi alterado; sem restart e sem `compose up/down`.
- **MikroDash — estável:** container `healthy` com 0 restarts e sem OOM;
  `/healthz` `{"ok":true}` no loopback e `200` via Traefik; login real
  `POST /api/auth/login` `200` (admin) com cookie `mikrodash_sid`
  `Secure`/`HttpOnly`/`SameSite=Strict`; `/api/routers` `200` autenticado
  (`routers: []`) e `401` sem sessão; logs sem `error`/`panic`/`warn`; digest
  da imagem confere com o pin; rootfs read-only, non-root `65534`, `cap_drop`
  `ALL`, sem portas publicadas.
- **Dados e backup:** banco ativo com `quick_check`/`integrity_check=ok`;
  timer 05:31 com 4 snapshots (último 499.712 B, 600); restic de 05:39 inclui
  `.secret`, `routers.json`, `settings.json`, `users.json` e `admin.txt`,
  excluindo o DB ativo; Uptime Kuma monitor 14 com `200 - OK`.
- **Host:** 14/14 containers `healthy`, nenhuma unidade systemd falha, SMART
  SSD/HDD `PASSED`, `/` 31% e NVR 21%, restic com 19 snapshots. WARN de CPU
  intermitente (`load5` 6,78) atribuído ao Chromium do kiosk + go2rtc/LightNVR
  (Live View); MikroDash ~0,02% de CPU; verificação seguinte voltou a **OK**
  (`load5` 4,80).
- **Achados:** integração RouterOS **não exercitada** (nenhum RB cadastrado);
  backup off-site (A1) pendente com restic local; restore funcional do
  container ainda não ensaiado; build cache Docker ~4,0 GB recuperável
  (política proíbe `prune`).
- **Registro:** relatório completo em `/opt/reports/auditoria-20261113.md`;
  resumo de uma linha em `/opt/reports/last-audit.txt`, agora exibido no topo
  de `/opt/reports/health-current.txt` pelo `monitoring/health-check.sh`
  (arquivo opcional; ausência não altera o resultado).
- **Rollback:** remover a linha “Última auditoria” do `health-check.sh` e o
  arquivo `/opt/reports/last-audit.txt`; nenhum serviço é afetado.
- **Docs:** `monitoring/README.md` (cabeçalho do relatório e arquivo de
  resumo).

## [Adicionado] — 2026-11-13 — MikroDash para gestão de RouterOS 7

- **Stack:** `stacks/management/mikrodash/` (`compose.yaml`, `README.md`);
  imagem `ghcr.io/secops-7/mikrodash:0.8.82` fixada pelo digest
  `sha256:e67f3e33…`; Go + SQLite, porta interna `3081`.
- **Rede/exposição:** rede `proxy`, **sem portas publicadas**, sem WAN e sem
  `13231/udp`. Traefik em `https://mikrodash.home.arpa` (auth própria,
  `secure-headers` + `default-headers`, sem BasicAuth); dados em
  `data/management/mikrodash` (bind `700`).
- **Integrações:** DNS no Pi-hole (`pihole.toml`, `99-local.conf`,
  `custom.list`, validado em `127.0.0.1` e `192.168.18.254`); `/etc/hosts` do
  kiosk (`mikrodash.home.arpa` → `127.0.0.1`); Homepage (Monitoramento,
  `customapi /healthz`); Uptime Kuma (monitor id 14); `health-check.sh`
  (container/DNS/HTTP/snapshot).
- **Backup:** `scripts/mikrodash-db-snapshot.sh` (SQLite Online Backup API,
  `quick_check` + `integrity_check`, retenção 7) → `/var/backups/mikrodash`;
  `mikrodash-db-snapshot.timer` diário **05:31**; restic 05:37 inclui o
  diretório e exclui `mikrodash.db`/`-wal`/`-shm` ativos.
- **Segurança:** `cap_drop: ALL`, `no-new-privileges`, sem `docker.sock` e sem
  privilégios extras; rootfs **read-only**, `/tmp` em `tmpfs`, non-root
  **`65534:65534`**, `/data` 700 e `routers.json` sempre presente (600) para
  impedir o seed legado de `192.168.88.1`; admin em
  `secrets/mikrodash/admin.txt` (600, linhas
  `username=`/`password=`); `/data/.secret` (600) cifra credenciais RouterOS.
  RouterOS: usuário read-only `read,api,test` via API-SSL `8729`, restrito a
  `192.168.18.254/32`, sem `write`/`ftp`; backup de config RouterOS fora do
  escopo inicial.
- **Validação:** 14/14 containers `healthy`; rota `200`; setup/login `200`;
  `authMode=modern`/`firstRun=false`; DNS OK; Kuma `200 - OK`; snapshot
  `mikrodash-20261113-003248.db` válido, incluído no restic (snapshot
  `b6e41c18`) e restaurado com `quick_check`/`integrity_check=ok`; banco ativo
  ausente do snapshot. Endurecimento validado em 2026-11-13: com
  `read_only`+`65534`, `/healthz`/login 200 e escrita SQLite OK; novo snapshot
  consistente `mikrodash-20261113-013846.db` e backup restic `07cbef38`.
  Restore funcional em 2026-11-15: snapshot `mikrodash-20261115-053124.db` +
  `/data` copiado subiu em container descartável com `/healthz` 200, login 200,
  `GET /api/routers` 200 (`RB-Sevila` ativo) e `/api/devices/overview` 200;
  restic diário `f51bd48e` contém o RB. Consumo ~40–51 MiB RAM e ~0,25% CPU.
  `health-check` geral continua **CRIT por CPU pré-existente**
  (LightNVR/kiosk), não pelo MikroDash.
- **Rollback:** `docker compose -f stacks/management/mikrodash/compose.yaml
  down`; remover timer/unit; restaurar
  `/root/mikrodash-install-20261113/` (Pi-hole, Homepage, health-check, restic
  common, Kuma DB e `/etc/hosts`). Detalhes no README do stack.
- **Pendente:** revalidar `read_only`/non-root e repetir o restore funcional a
  cada upgrade; sem benchmark de 10 RBs. O primeiro RB (`RB-Sevila`) e o
  restore funcional foram concluídos nas entradas posteriores.
- **Docs:** `ARCHITECTURE-DECISIONS.md` (ADR-031), `HOME-SERVER.md`,
  `SERVICES.md`, `INVENTORY.md`, `docs/services/inventory.md`, `SECURITY.md`,
  `AGENTS.md`, `ARCHITECTURE.md`, `REBUILD.md`, `README-DOCUMENTATION.md`,
  `monitoring/README.md`, `docs/services/uptime-kuma.md`, `systemd/README.md`
  e docs de backup.

## [Adicionado] — 2026-11-11 — VPN ZeroTier (`vpn_vps_enlace`)

- **Instalação:** `zerotier-one` **1.16.2** pelo repositório oficial Debian
  trixie; serviço `zerotier-one` **enabled/active**.
- **Rede:** `vpn_vps_enlace` (`3b19b3a716b4b8a4`), nó `d2b56ded47`, IP
  `10.87.66.73/24`; `allowDefault=false` (sem rota padrão),
  `allowManaged=true`, `allowDNS=false`; rota apenas `10.87.66.0/24`.
- **Firewall:** `scripts/firewall.sh` libera `9993/udp` e `10.87.66.0/24` →
  TCP `{22,53,80,443}`/UDP `53` (IPv6: `9993/udp`); `DOCKER-USER` não foi
  ampliado (VPN alcança o SSH do host e só portas publicadas via DNAT/DOCKER,
  sem rotear para a LAN). Sem NAT/forward WAN.
- **Validação:** rede OK; peers P2P diretos (`73a8043301` ~5 ms,
  `3b19b3a716` ~182 ms, `1538e7d952`); ICMP OK em `10.87.66.15/.24/.173/.207`;
  TLS `.24:443` = `CN=3dguard.test`; 13/13 containers healthy; Traefik `200`;
  rota padrão inalterada. Entrada validada por netns/veth: ZT→22 abriu,
  não-ZT→22 bloqueou; ZT→Traefik `200`; DNS TCP/UDP OK (peer real não
  exercitado por falta de credenciais). Após restart do `zerotier-one`,
  reingressou OK; ICMP/TCP reais para `.15/.24/.173`; firewall reaplicado
  idempotente.
- **Segurança:** rede PRIVATE; controlador **self-hosted** `3b19b3a716`
  (VPS `35.208.49.147`) — revisar auto-authorize/membros nele. Membros
  alcançam o SSH do host e **somente portas publicadas**
  (DNAT/DOCKER), não containers internos nem a LAN; nada exposto direto à
  WAN.
- **Rollback:** `zerotier-cli leave ...` + `systemctl disable --now
  zerotier-one` + `apt-get remove zerotier-one` + restaurar
  `/root/zerotier-install-20261111/firewall.sh.before` e `firewall.sh apply`.
- **Docs:** `ARCHITECTURE-DECISIONS.md` (ADR-030), `HOME-SERVER.md`,
  `SERVICES.md`, `SECURITY.md`, `docs/network/current-network.md`,
  `AGENTS.md` e `ROADMAP.md`.

## [Corrigido] — 2026-11-09 — DoorIA: câmera online visível na grade de Câmeras

- **Sintoma:** em `/cameras`, o único stream online (`cam-totem-xpe`) ficava
  abaixo da dobra atrás dos 4 placeholders offline no grid 2×2; parecia "sem
  imagem".
- **Correção:** `CamerasGrid.tsx` ordena `status === 'online'` primeiro
  (`useMemo`) e o rodapé offline passa a **"sem stream"** (remove 32 ms /
  4.2 Mbps sintéticos).
- **Validação:** `tsc` + `vite build` OK; regressão **478/478**; smoke **26
  OK**; preflight **24 OK**; screenshot do totem no primeiro card. Imagem
  `dooria-app:homolog` = `sha256:da9fe7f1…`; patch `0002` = **5.912 linhas**.
- **Docs:** `stacks/dooria/README.md`.

## [Corrigido] — 2026-11-09 — LightNVR: Live View WebRTC de baixa latência

- **Sintoma:** imagens ao vivo do LightNVR com atraso perceptível (HLS desde
  2026-11-03); kiosk da TV com tiles pretas/“Iniciando o stream…”.
- **Causa:** WebRTC desabilitado e candidato `*:8555` inalcançável; o host
  8555 já é do `dooria-go2rtc`.
- **Correção:** LightNVR publica `8556:8555/udp+tcp`; `webrtc_disabled=false`;
  candidato persistido em `system_settings.go2rtc_config_override`
  (`192.168.18.254:8556`, `ice_servers: []`); `playback_transport='webrtc_only'`
  nas 11 streams; `sub_stream_url=/Streaming/Channels/102` nas 10 câmeras
  alcançáveis (a grade usa 640×360/480); kiosk em grade **4×3** com um único
  Chromium (sem consumers duplicados).
- **Validação:** SDP só com `192.168.18.254:8556` (sem `*:8555`/srflx);
  10/10 câmeras com **1** consumer `webrtc/whep` cada; kiosk real com 10 tiles
  ao vivo; `cam-99` segue fora da LAN; gravação na stream principal; CPU do
  renderer ~135% (sem VA-API no Ironlake, como antes).
- **Rollback:** restaurar
  `/root/lightnvr-webrtc-fix-20261109/lightnvr.db` + `docker-compose.yml`,
  `lightnvr.ini` e `override.yaml`; para desfazer só os substreams, usar
  `db-before-substreams.db`; `docker compose up -d` e recarregar o kiosk.
- **Docs:** `stacks/lightnvr/README.md`; `AGENTS.md` (pendência resolvida).

## [Corrigido] — 2026-11-03 — LightNVR: tiles pretas no Live View (MSE → HLS)

- **Sintoma:** `cam-14` (e depois `cam-18`) sem imagem no kiosk, apesar de frame
  JPEG `200`, gravação e consumer no go2rtc. O defeito migrava de câmera ao
  recarregar a página.
- **Causa observada:** no modo **Auto/MSE**, o tile preto acumulava **dois
  consumers `mse/fmp4`** no go2rtc; os tiles com imagem tinham um. Recarregar o
  Chromium do kiosk criava o consumer da `cam-14`, mas deixava outra câmera preta.
- **Correção:** `UPDATE streams SET playback_transport='hls_only' WHERE
  enabled=1 AND streaming_enabled=1` (11 streams). O `CHECK` do schema exige
  `'hls_only'`, não `'hls'`.
- **Validação:** grade 2×2 paginada (4+4+3) no kiosk; 11/11 câmeras com imagem
  nas páginas 1–3, incluindo `cam-14`; 4 consumers HLS por página, sem duplicata
  MSE.
- **Rollback:** restaurar
  `/root/lightnvr-camfix-20261103/lightnvr.db.bak-hls-20261103` ou voltar
  `playback_transport='auto'` e recarregar o Chromium (sem restart do container).
- **Docs:** `stacks/lightnvr/README.md` atualizado com a causa e o rollback.

## [Corrigido] — 2026-11-03 — LightNVR: `cam-99` sem gravação e `cam-16` fantasma

- **`cam-99` (BVR .99) sem gravação:** a câmera ficou fora da LAN desde
  2026-11-01; quando voltou, o `MP4Writer` permaneceu em cooldown e não criava
  segmentos (último `.mp4` de 2026-11-01). `docker restart lightnvr` refez o
  writer; validado frame JPEG `200` e segmentos novos de 30 s.
- **`cam-16` (.16) sem imagem:** sem resposta em 80/443/554/8000, `recv=0`,
  nenhum `.mp4` e loop de recuperação a cada 30 s. Marcada no DB como
  `enabled=0`, `streaming_enabled=0`, `record=0` para remover o tile preto e o
  ruído; reabilitar só após probe RTSP `200 OK`.
- **Validação:** 11 streams ativas com frame JPEG `200`; 11 com segmento novo
  (≤2 s); `cam-16` responde `404` no go2rtc; `health-check` sem alertas
  `nvr_cam` (resta o CRIT de CPU do kiosk). `lightnvr` `healthy`.
- **Docs:** `stacks/lightnvr/README.md` atualizado para 0.44.3
  (`72e308a7…`), inventário real de 12 streams (11 ativas + `cam-16`),
  segmentos de 30 s, retenção herdada (`-1`) e observação de que `cam-10`
  (Axis .10) responde na LAN mas não está cadastrada no DB atual.
- **Backup/rollback:** DB e config em `/root/lightnvr-camfix-20261103/`;
  reverter com o DB pré-fix + `docker restart lightnvr`.

## [Corrigido] — 2026-10-31 — DoorIA: refresh de perfil e player CFTV

- **Perfil/token:** os botões de perfil do `LoginScreen` agora chamam
  `POST /api/v1/auth/switch-role`, gravam o token correspondente e só então
  montam a sessão. Antes o token continuava `morador` mesmo escolhendo
  Super Admin/Síndico (o admin via só 4 câmeras e o perfil errado).
- **Refresh do navegador:** ao restaurar o usuário demo, o App valida o
  payload do token (role + `expiresAt`) e reemite o token do perfil correto
  se houver divergência; `logout` limpa o token. F5 mantém o perfil e as
  câmeras permitidas.
- **Player CFTV:** efeitos deixaram de depender do objeto `camera` inteiro
  (recriado a cada poll de 3 s). O fallback sintético não reinicia mais a
  cada atualização, e a transição `offline ↔ online` renegocia/derruba o
  stream corretamente.
- **Polling:** `refreshAllData` ganhou guarda de concorrência; os 18 GETs
  não se sobrepõem mais quando uma rodada demora >3 s.
- **Validação Chromium:** admin **5 câmeras** (1 vídeo real 640×480
  `readyState=4` + 4 tiles offline), morador/operador **4**; vídeo continuou
  fluindo após F5; fallback forçado manteve `captureStream=1` por 8 s (antes
  reiniciava a cada poll).
- **Auditoria CFTV:** as 4 câmeras sem imagem são placeholders
  intencionalmente `offline` (`CAMERA_GARAGEM/HALL/GOURMET_ENABLED=false`,
  sem RTSP/go2rtc; `cam-guarita-interna` sem stream próprio). Só o XPE
  `192.168.18.98` tem imagem real; para exibir as demais é necessário
  configurar RTSP/go2rtc e marcar o status como `online`.
- **Imagem:** `dooria-app:homolog` = `sha256:a59dd6a3…`; anterior preservada
  como `dooria-app:homolog-pre-p1e-20261031` (`sha256:95ff301f…`).
- **Patches:** `0002` regenerado (**4.788 linhas**), `0001+0002` reproduzem
  `/opt/dooria` com `diff` zero; smoke **26 OK/0 FAIL**.

## [Corrigido] — 2026-10-29 — DoorIA: status sem campos sintéticos

- **`uptime` real:** o evento AMI `FullyBooted` (`Uptime` em segundos) passa a
  alimentar `asteriskAmi.getUptimeSeconds()`; o `/system/status` devolve, por
  exemplo, `2d 2h 21m` em vez de `99.98%`.
- **`rulesActive`:** passou a usar `PolicyEngine.ACTIVE_POLICY_RULES` (7 ações
  canônicas com regra própria), em vez do valor fixo 28.
- **`lastDecisionLatencyMs`:** `PolicyEngine.evaluate()` mede a latência real
  de cada decisão (`performance.now()`) e expõe o último valor; validado
  `0.01 ms` após uma avaliação de câmeras.
- **Validação:** `tsc` OK; status `online / 4 endpoints / 0 canais /
  uptime 2d 2h 21m / XPE offline / 7 regras / 0.01 ms`; smoke **26 OK/0 FAIL**;
  4 containers `healthy`.
- **Na etapa P1d:** imagem `dooria-app:homolog` = `sha256:95ff301f…`; anterior
  preservada como `dooria-app:homolog-pre-p1d-20261029` (`sha256:2f3181de…`).
- **Patches na etapa P1d:** `0002-homelab-local-changes.patch` regenerado (**4.559
  linhas**), `0001+0002` reproduzem `/opt/dooria` com `diff` zero.
- **Remanescente:** apenas `health-check` CRIT por load5 do kiosk em Live View
  e `cam-16` físico; go-live do XPE depende de habilitar a conta SIP no device.

## [Corrigido] — 2026-10-29 — DoorIA: fontes locais e CSP sem Google

- **Local-First/offline:** removidos `preconnect` e stylesheet do Google
  Fonts do `index.html`; a UI passa a usar a stack local do sistema
  (`Segoe UI`/Roboto/`-apple-system`/DejaVu) com fallback para títulos. Nenhuma
  requisição a `fonts.googleapis.com`/`gstatic.com` em runtime.
- **CSP:** Report-Only endurecida para `style-src 'self' 'unsafe-inline'` e
  `font-src 'self' data:` (sem domínios Google).
- **Validação:** build sem referências a Google Fonts; SPA **200**
  (`index-B8W6z2NL.js`); header CSP sem domínios externos; smoke **26 OK/0
  FAIL**; 4 containers `healthy`.
- **Na etapa P1c:** imagem `dooria-app:homolog` = `sha256:2f3181de…`; anterior
  preservada como `dooria-app:homolog-pre-p1c-20261029` (`sha256:958de27b…`). Rollback:
  reaplicar a tag e `docker compose up -d --no-deps dooria-app`.
- **Patches na etapa P1c:** `0002-homelab-local-changes.patch` regenerado (**4.468
  linhas**), `0001+0002` reproduzem `/opt/dooria` com `diff` zero.
- **Remanescente:** `uptime`/`rulesActive`/`lastDecisionLatencyMs` estáticos;
  `health-check` segue CRIT por kiosk/cam-16.

## [Corrigido] — 2026-10-29 — DoorIA: Asterisk não-root/read-only e status real via AMI

- **Asterisk sem root/rootfs gravável:** `dooria-asterisk` agora roda como
  `1000:1000` (asterisk) com `read_only: true`, `cap_drop: ALL` e **sem**
  `cap_add`; escritas ficam nos volumes (`/etc/asterisk`, `/var/log`,
  `/var/spool`) ou em tmpfs (`/run/asterisk`, `/var/cache/asterisk`, `/tmp`).
  O `astdb` foi movido para `/var/spool/asterisk` e o entrypoint remove
  `.conf` gerados por execuções antigas como root antes de recriá-los.
- **Logs:** `messages.log`/`queue_log`/`CDR` antigos pertenciam a root e
  causavam `Permission denied`; foram copiados para
  `/root/dooria-audit-20261029/p1b/logs-before-p1b/` e recriados como uid 1000.
- **`pjsip.conf`:** comentários gerados passaram de `#` para `;` (sintaxe
  Asterisk). `res_pjsip_refer.so` foi `noload` (transferência SIP não é usada
  pelo DoorIA; DTMF/portões não dependem dela), eliminando o erro
  `Too many modules registered` do pjproject.
- **`/system/status` real:** `PJSIPShowEndpoints` + `CoreShowChannels` via AMI
  substituem os valores fixos. Validado **4 endpoints / 0 canais** (antes
  14/2); `xpe3115.status` agora deriva do estado real do endpoint 100
  (**offline** até o XPE registrar) e `asterisk.status` do AMI. Sem fallback
  sintético quando o AMI está indisponível.
- **Validação:** 4 containers `healthy`; `ps` mostra `asterisk` (não root);
  rootfs read-only confirmado; endpoints 100/101/102/201 preservados; smoke
  **26 OK/0 FAIL**; E2E SIP `REGISTER` digest **200**, contact `Avail`,
  callback DTMF **202** e sem segredo **401**; sem `Too many modules` nem
  `Permission denied` nos logs recentes.
- **Imagem:** `dooria-app:homolog` = `sha256:ca560e3810bf…`; anterior
  preservada como `dooria-app:homolog-pre-p1b-20261029`
  (`sha256:5b5933b6…`). Rollback: reaplicar essa tag (ou
  `homolog-pre-p1-20261029` para o estado anterior ao P1) e
  `docker compose up -d --no-deps dooria-app`.
- **Patches:** `0002-homelab-local-changes.patch` regenerado (**4.439
  linhas**), `0001+0002` reproduzem `/opt/dooria` com `diff` zero.
- **Remanescente na etapa:** fontes Google externas (corrigidas no P1c);
  `uptime`, `rulesActive` e `lastDecisionLatencyMs` do status ainda são
  estáticos; `health-check` segue CRIT por kiosk/cam-16.

## [Corrigido] — 2026-10-29 — DoorIA: hardening P1 (RBAC, privacidade, chamadas e headers)

- **Solicitação:** corrigir os P1 da auditoria, assumindo as decisões e validando sem quebrar o modo LAN-only/homologação.
- **Decisão:** corrigir no código (`server.ts`/`Header.tsx`) e remontar a imagem **offline** sobre `dooria-app:homolog` (sem `npm ci`/rede). A imagem anterior foi preservada como `dooria-app:homolog-pre-p1-20261029` (`sha256:d11946d6a17e…`) para rollback.
- **RBAC/privacidade corrigidos:**
  - `GET /api/v1/devices/cameras` agora aplica o mesmo `PolicyEngine.ACESSAR_CAMERA` de `/cameras`: morador **4 câmeras**, admin **5**; `cam-guarita-interna` deixou de aparecer para o morador.
  - `GET /api/v1/units`: morador recebe **somente a própria unidade** (validado `1` unidade, `101`); perfis administrativos seguem recebendo todas.
  - `GET /api/v1/gates`: `relayIp`/`relayPin` só para `super_admin`/`sindico`/`admin_sistema`/`admin_condominio` (admin `2/2` com relé; morador `0/2`). O frontend não usava esses campos.
  - `GET /api/v1/system/status`: não privilegiados recebem `xpe3115.ip='LAN'`, `localNetwork.ipRange='LAN'` e banco `host='local'`, `port=0`; admin continua vendo `192.168.18.98`/`dooria-postgres`/`192.168.18.0/24`.
  - `GET /api/v1/finance/summary`: passou a exigir papel administrativo (`403` para morador; `200` para admin). O módulo financeiro do morador continua exibindo apenas os próprios boletos.
- **Chamadas em produção:** `POST /api/v1/calls/{xpe,qr}/start` agora bloqueia com `NODE_ENV=production` (antes só `DEPLOY_TARGET=guarita`/`STRICT_PRODUCTION_AUDIT`). XPE aceita IP confiável **ou** sessão `super_admin`/`sindico`/`admin_sistema`/`admin_condominio`/`operador`/`portaria`; QR aceita IP confiável **ou** sessão autenticada (inclui `morador`). **Efeito assumido:** visitante anônimo não inicia QR virtual em produção (não há validação criptográfica de `qrToken`); o totem físico continua via SIP/PJSIP.
- **Headers/UI:** `app.disable('x-powered-by')`; adicionados `Referrer-Policy: no-referrer`, `Permissions-Policy` (camera/microphone self) e `Content-Security-Policy-Report-Only` (WebRTC; o Traefik já fornece HSTS/X-Frame/nosniff). Fallback do IP XPE no header trocado de `192.168.1.150` para `—`. Na etapa P1c as fontes Google foram removidas e a CSP passou a `self`/`data:`.
- **Validação (homologação):** typecheck `tsc --noEmit` OK; `vite build` + `esbuild` OK; smoke-test **26 OK / 0 FAIL** (1 SKIP `alpine:3.20`); SPA nova (`index-Cnu3e7Pw.js`) **200**; WebRTC/go2rtc `camera_portaria` com **2 produtores**; `frame.jpeg` **12.782 bytes** (`ff d8`); 4 containers DoorIA `healthy`; headers efetivos via Traefik.
- **Guarda de produção validada em container efêmero** (`NODE_ENV=production`, mesma rede/DB, chamadas a partir de IP não confiável): sem auth XPE/QR = **403**; morador XPE = **403**; morador QR = **200**; admin XPE = **200**; `/system/status` sem auth = **401**. Container removido após o teste.
- **Patches:** `0002-homelab-local-changes.patch` regenerado por `scripts/regen-patches.sh` (**4.297 linhas**) e validado em worktree limpo (`0001+0002` reproduzem `/opt/dooria`, `diff` zero).
- **Rollback:** `docker tag dooria-app:homolog-pre-p1-20261029 dooria-app:homolog && docker compose up -d --no-deps dooria-app`; para reverter também o código, restaurar os patches antigos em `/root/dooria-audit-20261029/patches.bak-20261029/` e reconstruir.
- **Pendências remanescentes:** corrigidas nas entradas P1b/P1c/P1d (Asterisk não-root/read-only, `pjsip.conf`/módulos, contagens/uptime/latência reais e fontes locais). Resta `health-check` **CRIT** por load5 do kiosk em Live View e `cam-16` físico.

## [Corrigido/Auditado] — 2026-10-29 — DoorIA: WebRTC restaurado, patches reprodutíveis e auditoria funcional

- **Solicitação:** auditar o DoorIA e validar todas as funcionalidades e menus (assumir, decidir e validar).
- **Achado P0 (WebRTC quebrado em todas as câmeras):** `secrets/dooria/go2rtc.yaml` estava `600 root:root`, mas o `dooria-go2rtc` roda como `65534:65534`. O go2rtc subia **sem streams** (`/api/streams` = `{}`) e o app devolvia **502 `stream not found`**; o healthcheck antigo só consultava a API e permanecia `healthy`. Os logs provavam que o config não era lido (`rtsp :8554` em vez de `127.0.0.1:8554`).
- **Correção P0:** `chmod 644` no runtime (modo já previsto por `gen-go2rtc-config.sh`; `secrets/` continua `700`), healthcheck do compose passou a exigir `"producers"` em `/api/streams`, e `dooria-go2rtc` foi recriado.
- **Validação P0:** `POST /cameras/cam-totem-xpe/webrtc` → **200** com answer SDP; `frame.jpeg` real do XPE → **13.593 bytes** (`ff d8`); `/api/streams` lista `camera_portaria` (2 produtores); logs `rtsp 127.0.0.1:8554` e `webrtc :8555`; smoke-test sem regressão.
- **Achado P0-2 (build não reprodutível):** o patch `0002` falhava em `68c155a` (`server.ts:2090`), o `0003` não tinha cabeçalho de diff e dois arquivos (`CondominiumContext.tsx`, migration `0001_amenities_reservations.sql`) estavam fora dos patches.
- **Correção P0-2:** novo `0002-homelab-local-changes.patch` (diff completo, 4.140 linhas) + `scripts/regen-patches.sh` (inclui untracked, aborta se achar segredo conhecido e valida em worktree limpo com `diff` zero). `0001+0002` reproduzem `/opt/dooria`; antigos `0002`/`0003` foram substituídos (backup em `/root/dooria-audit-20261029/patches.bak-20261029/`).
- **Auditoria funcional:** 75 rotas; GETs do super admin = 200; sem token = 401; RBAC bloqueia `xpe/config`, `audit`, `events`, `discovery`, `condominium/reset`, `xpe/trigger-relay` e gravações; câmeras 5→4 para morador; stream da câmera técnica 403; E2E `start→answer→*07→hangup` OK (“atendida”); Asterisk 4 endpoints/ACL/DTMF/AMI OK; Postgres 18 tabelas/2 migrations; 3 dumps + timer ativos; PWA/SPA e deep links 200.
- **Pendências P1:** RBAC/privacidade/chamadas/headers corrigidos no P1; Asterisk não-root/read-only e contagens reais no P1b; Google Fonts removido no P1c; `uptime`/`rulesActive`/latência reais no P1d. Resta o `health-check` CRIT por kiosk/cam-16. Ver `stacks/dooria/README.md` §Hardening.
- **Contexto:** `health-check` segue **CRIT** por load5 9,48 (kiosk em Live View) e `cam-16` físico; o DoorIA em si usa pouco recurso (app 2,8%, go2rtc 8,4%, Asterisk 1%, Postgres 0%).
- **Rollback:** restaurar `docker-compose.yml` de `/root/dooria-audit-20261029/` e `chmod 600 secrets/dooria/go2rtc.yaml` (volta a quebrar o WebRTC); patches antigos no backup citado.

## [Diagnosticado] — 2026-10-29 — Carga de CPU do kiosk (Live View) e retry do cam-16

- **Contexto:** o `health-check` passou a acusar `CRIT: CPU load5>8` de forma sustentada após o kiosk ser posto em Live View 2×2 (ADR-025).
- **Causa raiz (medida):** o Chromium do kiosk abre **MSE/HLS para ~10 câmeras**, não só as 4 visíveis do `cols=2&rows=2` (a UI embutida no binário não limita o carregamento por grade). Resultado: `renderer` ~**135%** de CPU (decodificação por software; Ironlake sem VA-API), `go2rtc` ~31% e **33 consumidores** no go2rtc (`preload` + `rtsp` de gravação + `mse/fhl`). Load5 fica ~8,5 em 4 threads; PSI CPU `some` ~50–58%, `full` = 0 (não há travamento total).
- **cam-16 offline:** além do `MP4Writer` (retry a cada ~25 s), o monitor do go2rtc registra `appears STUCK` a cada ~30 s. **Decisão:** manter `record=1` e `streaming_enabled=1` para a câmera **voltar a gravar sozinha** quando o PoE/cabo for restaurado; o `CRIT` de frescor do cam-16 é o sinal correto da falha **física** (não suprimido).
- **Decisão sobre CPU:** preservar a escolha do usuário (Live View em tela cheia). **Não** foi alterada a grade nem o `HOMELAB_KIOSK_URL`. Enquanto o kiosk estiver em Live View, o `health-check` seguirá **CRIT** por CPU; a **Homepage** (`HOMELAB_KIOSK_URL=https://kiosk.home.arpa/`, ADR-025) leva o Chromium a ~45% e devolve o relatório a **OK** (exceto o cam-16 físico).
- **Validação:** 13/13 containers healthy; **11/11 câmeras** com segmento novo (≤4 s); `cam-16` confirmada `record=1` no DB e na API.
- **Sincronização de drift:** fonte `/opt/docker/host/kiosk/homelab-kiosk.service` (ainda 3×4) igualada ao `/etc` em **2×2** (`diff` vazio); comentário de "lazy-load" corrigido (a UI **não** limita); `stacks/lightnvr/README.md`, `SERVICES.md` (grade 2×2 + digest LightNVR 0.44.3), `docs/network/current-network.md` e `AGENTS.md` atualizados.
- **Rollback/ajustes:** nenhuma mudança destrutiva. Para trocar o kiosk: editar `HOMELAB_KIOSK_URL` em `/etc/systemd/system/homelab-kiosk.service` e `systemctl restart homelab-kiosk`.

## [Atualizado] — 2026-10-29 — Pi-hole v6: auditoria, atualização, bloqueio religado e DNS de câmeras

- **Solicitação do usuário:** verificar se o Pi-hole está devidamente configurado, atualizado e validado; assumir, decidir e validar.
- **Achados da auditoria:**
  1. **Bloqueio DESABILITADO** (`pihole status` → `blocking is disabled`), apesar de a estrutura de listas existir.
  2. **Desatualizado:** Core 6.4.3 / Web 6.6 / FTL 6.7.1. O upstream publicou digest novo (`latest` → `sha256:d3413471…`).
  3. **`kiosk.home.arpa` ausente do Pi-hole** — porém isso é **proposital** (só `/etc/hosts`; rota protegida por allowlist em `configs/traefik/dynamic/kiosk.yml`). Não foi adicionado.
  4. Câmeras sem nome DNS (`cam-*.home.arpa` falhavam).
  5. Raiz `pihole.home.arpa` respondia **404** (Pi-hole v6 serve a UI em `/admin/`).
- **Mudanças:**
  1. `docker-compose.yml` do Pi-hole: digest `5b9c8cf5…` → `d3413471…` (Core **6.5**, Web **6.6.1**, FTL **6.8**, todas as últimas).
  2. Bloqueio religado (`pihole enable`); persistido em `pihole.toml` (`dns.blocking.active=true`).
  3. Novos `host-record` das câmeras em **`pihole.toml` (`dns.hosts`) e `99-local.conf`** (espelhados, conforme `AGENTS.md`): `cam-12`…`cam-19`, `cam-22`, `cam-26`, `cam-98`→`.98`, `cam-99`→`.99`.
  4. Novo `configs/traefik/dynamic/pihole-redirect.yml`: 301 de `https://pihole.home.arpa/` → `/admin/`.
  5. `monitoring/health-check.sh`: o check do Pi-hole passa a aceitar **301** (`200301403302`); antes o redirect legítimo era contado como indisponível.
- **Validação:**
  - `pihole -v` → Core 6.5 / Web 6.6.1 / FTL 6.8; `blocking is enabled`; container `healthy`.
  - 23 hosts no TOML (11 serviços + 12 câmeras); 23 `host-record` no `99-local.conf`; `kiosk.home.arpa` segue **NXDOMAIN** de propósito.
  - 22 nomes testados via `dig @192.168.18.254` → 0 falhas; bloqueio retorna `0.0.0.0` para `doubleclick.net`, `googlesyndication.com` etc.; upstream externo OK.
  - `https://pihole.home.arpa/` → **301** → `/admin/login` → **200**; Homepage já apontava para `/admin/`.
- **Rollback:** reverter o digest no compose para `5b9c8cf5…` e `docker compose up -d`; remover `pihole-redirect.yml`; restaurar `/root/pihole-20261029/99-local.conf.bak-*` e `data/pihole/config/pihole.toml.bak-20261029-*`.
- **Observação (fora do escopo):** o `health-check` geral segue **CRIT** por dois motivos conhecidos — `cam-16` offline (físico) e load5 ~9 (kiosk em **Live View 2×2**, trade-off do ADR-025; a Homepage é o padrão de baixo CPU). Nenhum dos dois é regressão do Pi-hole.

## [Configurado] — 2026-10-28 — Kiosk da TV exibe o Live View do LightNVR em tela cheia

- **Solicitação do usuário:** as imagens do LightNVR em tela cheia (kiosk da TV) não estavam exibindo; corrigir e validar, usando Chromium + Fluxbox.
- **Estado anterior:** o quiosque exibia a **Homepage** (`kiosk.home.arpa`, estática, sem vídeo) desde a Etapa 35/ADR-025 para economizar CPU do notebook (Chromium ~126% → ~45%).
- **Correção:**
  1. Definido `HOMELAB_KIOSK_URL="https://nvr.home.arpa/?cols=3&rows=4&controls=0"` no `homelab-kiosk.service` (e na fonte em `stacks/lightnvr/../homelab-kiosk.service`): grade 3×4, sem controles, lazy-load (só as tiles visíveis abrem stream no go2rtc).
  2. O kiosk foi re-iniciado (Xorg :0 + Fluxbox + Chromium --kiosk); a janela abre em **fullscreen** com o título "Live View - LightNVR".
  3. O go2rtc escutava apenas em `127.0.0.1:1984` dentro do container, então o Traefik (fora do container) não alcançava `/go2rtc` (Bad Gateway) e as tiles ficavam brancas. Definido `go2rtc_config_override` (`api.listen: 0.0.0.0:1984`) via API de settings do LightNVR; agora o Traefik alcança o go2rtc (HTTP 200) e serve playlist HLS válida.
- **Validação:**
  - Chromium em fullscreen mostrando o Live View do NVR.
  - go2rtc com consumidores ativos vindos do kiosk (23 consumidores totais; cada câmera visível consome stream).
  - HLS (`/go2rtc/api/stream.m3u8?src=cam-13`) HTTP 200 com playlist válida via Traefik.
  - Container lightnvr `running | healthy`; todos os containers do stack healthy (health-check OK).
- **Trade-off:** grade ao vivo decodifica vídeo por software (CPU do kiosk sobe; era ~126% com 10 câmeras). Conforme ADR-025, a Homepage segue como padrão; o Live View fica disponível via `HOMELAB_KIOSK_URL`.
- **Docs:** entrada neste `CHANGELOG.md`; comportamento documentado em `stacks/lightnvr/README.md`, `SERVICES.md`, `AGENTS.md` e `ARCHITECTURE-DECISIONS.md` (HOMELAB_KIOSK_URL).

## [Configurado] — 2026-10-28 — LightNVR: inventário completo das câmeras Hikvision e correção do volume de banco

- **Solicitação do usuário:** revisar, corrigir e validar que **todas** as câmeras Hikvision estejam configuradas e exibindo imagem na aba *Live View*.
- **Descoberta (scan `192.168.18.0/24`, porta 554):** 12 câmeras Hikvision físicas acessíveis com RTSP — `.12` (Cam-Portao), `.13` (Cam_Rua_Avenida), `.14`, `.15`, `.17`, `.18`, `.19` (Portao-Interno-2), `.22`, `.26` (Piscina), `.98` (640x480), `.99`; `.16` **offline** (sem ARP/ping, portas 80/443/554 fechadas). `.10` responde na 554 mas não autentica com as credenciais das câmeras (não é destas).
- **Adicionadas/configuradas:** `cam-12`, `cam-19`, `cam-22`, `cam-26`, `cam-99` (as demais já existiam). Todas com `admin` + senha RTSP das câmeras.
- **Causa raiz de configuração enganosa:** a **imagem** declara `VOLUME /var/lib/lightnvr/data/database`, então o Docker criava um **volume anônimo** que *sobrepunha* o bind mount do host nesse subdiretório. Por isso edições no `lightnvr.db` do host não tinham efeito (havia dois bancos divergentes: host obsoleto de 226 MB e volume anônimo em uso, com credencial antiga `admin:12345` em `cam-13/15/16/17/18`).
  - **Correção:** bind explícito adicionado ao `stacks/lightnvr/docker-compose.yml`:
    `- /opt/docker/data/lightnvr/var-lib/lightnvr/data/database:/var/lib/lightnvr/data/database:rw`
    (sobrepõe o `VOLUME` da imagem). DB real sincronizado para o host e container recriado; `database` agora aponta para o caminho do host.
- **Causa raiz de lockout/erros RTSP:** o LightNVR abria **3 sessões RTSP por câmera** (fonte + `ffmpeg:#audio` + `ffmpeg:#video`). Modelos Hikvision de entrada (ex.: DS-2CD1323G0E-I) têm limite baixo de sessões, gerando `401 Unauthorized`/lockout e travando o *Live View*, inclusive de câmeras que antes funcionavam.
  - **Correção:** para cada stream, `go2rtc_source_override` = URL RTSP única (`#transport=tcp#timeout=30`) e `record_audio=0` → **1 sessão por câmera** com multiplexação no go2rtc (gravação + Live View compartilham a mesma sessão).
- **Recuperação de lockout:** `cam-12` entrou em *Illegal Login Lock*; foi desabilitada por ~90 s (cessar reconexões), o ISAPI voltou a `200` e ela foi reabilitada e validada.
- **Validação (Live View via MSE/HLS — WebRTC segue desabilitado):**
  - 11/11 câmeras acessíveis exibindo imagem (frame JPEG decodificado via go2rtc) e `Running`/`Degraded`.
  - HLS (`/go2rtc/api/stream.m3u8?src=...`) HTTP 200 com playlist válida.
  - Todas as 11 gravando (6–7 segmentos `.mp4` a cada 3 min).
  - Container `running | healthy`; `/api/health` `healthy:true`.
- **Pendente (físico):** `cam-16` — câmera **offline na rede** (inacessível); requer verificação de alimentação/PoE/cabo no local. Configuração (URL `.../Streaming/Channels/101`) mantida para subir sozinha quando voltar.
- **Observação:** permanece um stream duplicado `cam-02-192.168.18.14` (mesma câmera de `cam-14`, herdado). Não removido para não alterar preferência do usuário; pode ser excluído se desejado.
- **Docs:** entrada neste `CHANGELOG.md`; pendência **M4** (lockout RTSP das câmeras) atualizada — recuperação agora automatizada pela configuração de sessão única.

## [Corrigido] — 2026-10-27 — LightNVR: rollback para 0.42.9 apos tentativa falhada de atualizacao para 0.44.3

- **Solicitacao do usuario:** atualizar o LightNVR para a versao 0.44.3.
- **O que aconteceu:** a imagem `ghcr.io/opensensor/lightnvr:0.44.3` (digest `sha256:72e308a79050e48a6423940d92dcfffcf486eba7421cfd5d7262fbbd9d1f375f`) foi baixada e o `docker-compose.yml` atualizado com o novo digest. O container foi recriado, mas entrou em loop de restart (unhealthy).
- **Causa raiz:** a versao 0.44+ roda como UID:GID 10001:10001 (nao-root), enquanto as versoes anteriores rodavam como root. Os volumes bind-mounted estao owned by root (0:0), e o novo usuario nao consegue gravar neles. Mensagem de erro do LightNVR: "LightNVR runs as UID:GID 10001:10001 and cannot change ownership of existing volumes."
- **Correcao:** rollback imediato para a versao 0.42.9 (digest `sha256:8e0df8cbf0ef82ddcbd39c37a55de93a45debf0ff5f08cc86dc2eec1fc2cfca5`), que ja estava funcionando. O `docker-compose.yml` foi revertido para o digest anterior.
- **Validacao apos rollback:** container `running | healthy`, `nvr.home.arpa` HTTP 200, health interno `{"healthy":true,"failedRequests":0}`, 10 segmentos de gravacao recentes em todas as 10 cameras.
- **Para migrar para 0.44+ no futuro:** e necessario executar, com o container parado, `chown -R 10001:10001` nos diretorios de bind mount do host (`/opt/docker/data/lightnvr/etc-lightnvr`, `/opt/docker/data/lightnvr/var-log`, `/opt/docker/data/lightnvr/var-lib/lightnvr/data`, `/opt/lightnvr-recordings`), depois recriar o container com o novo digest. Isso altera permissao dos arquivos de configuracao e dados existentes.
- **Docs:** `stacks/lightnvr/README.md` ja documenta o guard e a protecao do HD; a nota sobre o rollback foi adicionada ao `docker-compose.yml`.

## [Corrigido] — 2026-10-27 — LightNVR: rollback para 0.42.9 apos tentativa falhada de atualizacao para 0.44.3 (3a tentativa)

- **Solicitacao do usuario:** atualizar o LightNVR para a versao 0.44.3.
- **O que aconteceu:** a imagem `ghcr.io/opensensor/lightnvr:0.44.3` (digest `sha256:72e308a79050e48a6423940d92dcfffcf486eba7421cfd5d7262fbbd9d1f375f`) foi baixada e testada 3 vezes. Todas falharam com loop de restart (unhealthy).
- **Causa raiz:** a versao 0.44+ roda como UID:GID 10001:10001 (nao-root), enquanto as versoes anteriores rodavam como root. O container tem hardening `cap_drop: ALL` + `no-new-privileges:true`, o que impede o usuario 10001 de:
  1. Gravar o PID file em `/var/run/lightnvr.pid` (mesmo com tmpfs em /var/run, nao resolveu)
  2. Gravar no banco de dados em `/var/lib/lightnvr/data/database/lightnvr.db` ("unable to open database file")
- **Correcao:** rollback imediato para a versao 0.42.9 (digest `sha256:8e0df8cbf0ef82ddcbd39c37a55de93a45debf0ff5f08cc86dc2eec1fc2cfca5`), que ja estava funcionando. O `docker-compose.yml` foi revertido para o digest anterior.
- **Validacao apos rollback:** container `running | healthy`, `nvr.home.arpa` HTTP 200, health interno `{"healthy":true,"failedRequests":0}`, gravacoes retomando.
- **Para migrar para 0.44+ no futuro:** e necessario mais do que chown nos bind mounts. Seriam precisos ajustes no compose (capabilities especificas, user, volumes adicionais para /var/run e possivelmente outros caminhos), com o container parado, `chown -R 10001:10001` nos diretorios de bind mount do host, e testes cuidadosos. Nao eh uma mudanca trivial devido ao hardening do container.

## [Pendência] — 2026-10-27 — Acesso remoto externo (WAN) mantido bloqueado (LAN-only)

- **Solicitação do usuário:** expor `home.ai.slz.br` via tunnel Cloudflare para acessar o home lab de fora da LAN.
- **Decisão:** NÃO executado. Manter a postura **LAN-only, sem WAN** conforme `AGENTS.md` e **ADR-028** (`ARCHITECTURE-DECISIONS.md`).
- **Motivo:** expor DoorIA (controle de fechaduras, PIN de encomendas, convites QR) e LightNVR (câmeras CFTV) à WAN é um risco crítico de segurança física. Exigiria novo ADR, mudança nas regras de ouro e avaliação de risco antes de qualquer alteração.
- **Caminho suportado:** acesso remoto via **VPN (Etapa 08)**. Conectar na VPN e acessar normalmente como se estivesse na LAN:
  - `https://portaria.home.arpa`
  - `https://nvr.home.arpa`
  - `http://192.168.18.254:8083` (DoorIA por IP, login JWT)
- **Se a VPN ainda não estiver configurada:** configurar WireGuard no RouterOS (RB-Sevila), expondo apenas a porta da VPN na WAN (não os serviços internos).
- **Validação:** firewall `nftables` confirmado — `DOCKER-USER` dá DROP para origem fora de `192.168.18.0/24`; nenhum serviço publicado na WAN; `INPUT` do host aceita apenas `{22, 53, 80, 443}` da LAN.
- **Para avançar:** usuário deve criar um novo ADR autorizando exposição WAN e alterar as regras de ouro do `AGENTS.md`. Sem isso, não há execução.

## [Corrigido] — 2026-10-27 — LightNVR: guard não para mais o container só por HD de gravação ausente (preserva live view)

- **Solicitação:** o LightNVR deve continuar exibindo imagem (live view) mesmo quando o HDD de gravações não estiver montado, em vez de ficar totalmente offline.
- **Antes:** `lightnvr-storage-guard.sh` parava o container `lightnvr` sempre que `/opt/lightnvr-recordings` não estava montado (UUID `204f585b-…`), deixando o NVR indisponível.
- **Depois:** o guard **mantém o container rodando** quando o HDD está ausente (live view e API seguem acessíveis) e apenas grava um alerta crítico. As gravações recentes iriam para o SSD via bind vazio do mountpoint, então o container só é parado como **EMERGÊNCIA de last-resort** quando o filesystem raiz ultrapassa `ROOTFS_USAGE_EMERGENCY` (padrão 90%, ajustável via env). Quando o HDD volta, o guard reinicia o container automaticamente (marcador `lightnvr-guard.stopped`).
- **Detecção de bind obsoleto (re-enumeração USB sdb→sdc) mantida:** reinicia o container quando `st_dev` do path no host difere do container.
- **Validação:** `bash -n` OK; execução com HDD montado → `OK: HD NVR montado`, exit 0; container `lightnvr` segue `running healthy`; backup diário do DB (integrity=ok, rotação 3) inalterado.
- **Docs:** `stacks/lightnvr/README.md` §"Proteção contra HD desmontado" e §Recuperação atualizados.
- **Nota:** o arquivo `go2rtc.yaml` (senha RTSP em texto claro) já foi deixado `600` nesta mesma data.

## [Corrigido] — 2026-10-27 — LightNVR: go2rtc.yaml expunha senha RTSP em texto claro com permissão 644

- **Achado de auditoria:** `/opt/docker/data/lightnvr/etc-lightnvr/go2rtc/go2rtc.yaml` continha a senha RTSP (`admin:<REDACTED>`) em texto claro em cada URL de stream (`rtsp://<redacted>@192.168.18.x:554/...`) e estava com permissao `644` (legivel por todos), enquanto `lightnvr.ini` ja estava `600`. Viola a regra de segredos (senhas nao em configuracao legivel por todos).
- **Causa raiz:** o go2rtc/LightNVR exige user:pwd na URL RTSP; o arquivo era deixado com permissao padrao 644.
- **Correcao:** `chmod 600 go2rtc.yaml` (somente root le/escrita). O container roda como root e monta o caminho rw, entao segue funcionando.
- **Validacao:** permissao confirmada `600`; container `lightnvr` segue `running healthy`; dashboard via Traefik (nvr.home.arpa) HTTP 200; as 10 camereas respondem na porta 554 e gravaram mp4 hoje (27 out); snapshot diario (integrity=ok, rotacao 3) e storage-guard (HD montado, protege SSD) seguem operacionais.
- **Nota residual:** a senha permanece em texto claro no conteudo do arquivo (limitacao do go2rtc, que nao suporta secrets para RTSP); o arquivo nao e versionado no git (gitignored) e o acesso ao host ja e restrito a root.

## [Corrigido] — 2026-10-27 — DoorIA: `npm run test` abortava contra o env real do deploy (fixtures AMI não-herméticos)

- **Sintoma:** a suíte de regressão falhava na **seção 8** com
  `❌ FALHA: Canal preferencial existente e ativo é validado com sucesso`
  (1ª asserção da seção 8, abortando o restante) quando executada com o
  **env real do deploy**.
- **Causa raiz:** os fixtures AMI assumem a identidade canônica do XPE
  (**25** `callerIdNum: '8000'`, **zero** `'100'`; endpoint `xpe_3115`), mas
  `findActiveChannelForXpe` deriva o `xpeId` de `XPE_SIP_USERNAME` — fixado como
  **`100`** em `secrets/dooria/app.env`. Só **1 de ~20** chamadas da suíte passava
  `xpeIdentifier` explícito, então todo o resto herdava o env. O Asterisk real
  possui endpoints `100/101/102/201` (não existe `xpe_3115`/`8000`), confirmando
  que o cenário do teste é sintético e independente do deploy.
- **Correção:** `runRegressionTests()` agora fixa
  `process.env.XPE_SIP_USERNAME = '8000'` (cenário canônico dos fixtures),
  tornando a suíte **hermética**. Nenhuma alteração na lógica de produção:
  o canal real `PJSIP/100-*` continua casando por construção com `xpeId=100`
  (Critérios 1 e 2 de `isDirectXpeChannel`).
- **Validação:** **478/478 aprovados** rodando com o **env real (`XPE_SIP_USERNAME=100`)**,
  sem overrides; antes falhava já na asserção 8.1. Smoke test **27 OK / 0 FAIL**.

## [Corrigido] — 2026-10-27 — DoorIA: `tsc --noEmit` acusava evento inexistente `XPE_RELAY_TESTED`

- **Sintoma:** `npm run lint`/`tsc --noEmit` retornava
  `server.ts(2643,20): error TS2345: Argument of type '"XPE_RELAY_TESTED"' is not assignable to parameter of type 'EventBusEventType'.`
  (único erro do repositório).
- **Causa raiz:** o endpoint `POST /api/v1/xpe/test-relay` (criado na correção das
  5 rotas mortas) publica o evento `XPE_RELAY_TESTED`, que **não** foi adicionado
  ao union `EventBusEventType` em `src/types.ts`. Passou despercebido porque o
  build de produção usa `esbuild`, que **não** typechecka.
- **Correção:** `| 'XPE_RELAY_TESTED'` incluído no union (mudança apenas de tipo,
  apagada na compilação → **sem rebuild** do `dooria-app`).
- **Validação:** `tsc --noEmit` → **EXIT=0 (0 erros)**. Observação operacional: o
  host ganhou `node_modules` completo (gitignored, `package*.json` intactos),
  viabilizando o typecheck no host — antes `tsc` não estava disponível.

## [Corrigido] — 2026-10-16 — DoorIA: visualizador de Auditoria perdia o histórico (lia memória, não o banco)

- **Sintoma:** módulo "Engenharia & Auditoria" exibia **"Logs de Auditoria
  Imutáveis (8)"** — praticamente vazio — mesmo com **550 registros** no banco.
- **Causa raiz:** `GET /api/v1/audit` devolvia o **array em memória** (`auditLogs`,
  zerado a cada restart do container) em vez da tabela `audit_logs`; o parâmetro
  `limit` era **ignorado**. O histórico durável persistido pelo `AuditService`
  nunca era consultado.
- **Correção:**
  - Rota `GET /api/v1/audit` agora chama `AuditService.getRecentLogs(limit)`
    (lê do PostgreSQL), com `limit` respeitado (1..500, default 100).
  - `AuditService.getRecentLogs` agora ordena por `timestamp DESC` (antes sem
    `orderBy`, o `limit` retornava as entradas **mais antigas**).
- **Validação:** `limit=5/20/500` → 5/20/500 registros; ordem decrescente
  confirmada; default 100; histórico alcança 2026-10-16 (sobrevive a restarts);
  UI passou a exibir **(100)** em vez de (8). Smoke test **27 OK / 0 FAIL**.

## [Corrigido] — 2026-10-16 — DoorIA: 5 botões mortos (rotas de API inexistentes = 404)

- **Metodologia:** varredura de **todas** as chamadas `apiFetch`/`fetch` do
  frontend cruzadas com as rotas declaradas em `server.ts` (72 chamadas únicas).
- **5 rotas chamadas pelo front sem backend (retornavam 404):**
  1. `POST /api/v1/units/:id/residents` — "cadastrar morador" (Gestão de Moradores).
  2. `DELETE /api/v1/units/:id/residents/:residentId` — "remover morador".
  3. `POST /api/v1/xpe/test-connection` — teste de rede do assistente XPE.
  4. `POST /api/v1/xpe/test-sip` — teste de registro SIP do assistente XPE.
  5. `POST /api/v1/xpe/test-relay` — teste de relé do assistente XPE.
- **Correções:**
  - **Moradores:** novos métodos `DatabaseRepository.addResident`/`deleteResident`
    (tabelas `units`/`residents` já existiam no schema) + rotas com RBAC
    (`super_admin`/`sindico`/`admin_sistema`), validação (nome/telefone
    obrigatórios → 400; unidade/morador inexistente → 404) e audit log
    (`MORADOR_CADASTRADO`/`MORADOR_REMOVIDO`).
  - **Teste de rede XPE:** reachability real por TCP na porta HTTP do device
    (latência real; sucesso/falha honestos; IP inválido → 400).
  - **Teste SIP XPE:** probe **SIP OPTIONS via UDP** (não TCP — SIP é UDP, um
    teste TCP daria falso negativo). Asterisk respondeu `401` → `success=true`
    com RTT real; host inalcançável → `success=false` honesto.
  - **Teste de relé XPE:** delega ao `GateControlService` (mesmo caminho do
    `trigger-relay` existente), sem burlar RBAC/audit.
- **Validação:** 5 rotas respondem (201/200/400/404 corretos; cadastro persiste
  e remoçãosome do `GET /units`); re-varredura = **0 rotas mortas**; smoke test
  **27 OK / 0 FAIL**; containers `healthy`.

## [Corrigido] — 2026-10-16 — DoorIA: revisão completa do sidebar (Síndico → Dispositivos & XPE em branco)

- **Escopo:** auditoria de **todo o sidebar** em 3 papéis (Super Admin, Síndico,
  Morador), incluindo as 10 abas, 5 modais/atalhos (WebPhone, Totem XPE, QR
  Intercom, Notificações Push, MaIA) e o seletor de papel RBAC.
- **Resultado geral:** nenhum `ErrorBoundary` ("Recuperação do Sistema") e
  nenhum `console.error` em nenhum item, para nenhum papel. Todos os módulos
  montam e os modais abrem.
- **Defeito encontrado e corrigido:** no papel **Síndico**, clicar em
  **"Dispositivos & XPE"** (ou no atalho "Assistente XPE 3115") levava a uma
  **área de conteúdo em branco** (`<main>` vazio). Causa raiz: `App.tsx`
  renderizava `DeviceManagementModule` apenas para `super_admin`/`admin_sistema`
  (`App.tsx:566`), mas o **sidebar do síndico oferecia o botão** e a **API já
  permitia síndico** (`requireRole(['super_admin','sindico','admin_sistema'])`
  em câmeras/iot/xpe) → desalinhamento sidebar × renderização × backend.
- **Correção:** `App.tsx` agora também renderiza `DeviceManagementModule` para
  `session.role === 'sindico'`.
- **Validação pós-deploy:** Síndico → "Dispositivos & XPE" agora exibe "Gestão
  de Dispositivos, Câmeras & IoT"; Morador (5 itens), Síndico (8 itens) e Super
  Admin (10 itens + 5 modais + troca de papel) todos montam sem recovery/erros.
  Smoke test: **27 OK / 0 FAIL**; containers `healthy`.
- **Refino (mesma revisão):** ao liberar "Dispositivos" para o síndico, o painel
  de **Discovery de câmeras** (que varre a rede e é restrito pela API a
  `super_admin`/`admin_sistema`) passou a ser exibido a um papel sem permissão.
  `DeviceManagementModule` agora recebe `session` e exibe o `CameraDiscoveryModule`
  **apenas** para administradores; síndico vê uma nota "Discovery automático de
  rede disponível apenas para administradores". Alinhamento renderização × API.
  Validado: síndico sem painel de varredura; super_admin com o painel.

## [Revisado] — 2026-10-16 — DoorIA: módulo "Dados do Condomínio" auditado (sem defeito)

- **Escopo:** revisão completa do módulo `CondominiumSettingsModule` após o
  pedido "ao clicar no Dados do Condomínio, revise, corrija e valide".
- **Resultado:** **nenhum defeito de código encontrado.** O módulo não exibe a
  tela de recuperação; todas as 4 sub-abas ("Dados Gerais & Gestão", "Regras
  da Portaria & Acesso", "Parâmetros Financeiros & PIX", "Infraestrutura &
  Rede LAN"), o **Salvar** e o **Restaurar Padrões** funcionam.
- **Auditoria:** os 61 campos do formulário (`handleUpdate`) mapeiam para
  campos reais de `CondominiumConfig` (nenhum campo órfão descartado em
  silêncio); todas as seções do type são editáveis; `GET /api/v1/condominium`
  devolve config **completa** para gestores (projeção pública só para morador,
  que não vê o módulo); datas de mandato já vêm em `YYYY-MM-DD` (input `date`
  OK); endpoint `POST /condominium/reset` responde 200.
- **Obs.:** o módulo **não** tem caminho para o assistente XPE (só um campo
  `xpeIp`), então não reproduz o crash corrigido na entrada anterior.
- **Dados:** durante a validação o botão "Restaurar Padrões" foi exercitado e
  **zerou o cadastro** (nome `PENDENTE`); a identidade foi **restaurada** via
  `PUT /api/v1/condominium` → `Sevilla Residencial`, 42 unidades, 3 blocos,
  4 andares, 36 vagas, vencimento dia 10. Smoke test: **27 OK / 0 FAIL**.

## [Corrigido] — 2026-10-16 — DoorIA: "Recuperação do Sistema" ao configurar dispositivos (assistente XPE)

- **Sintoma:** ao entrar em "Configurar Dispositivos" (e abrir/avançar no
  Assistente XPE 3115-IP) o PWA exibia a tela de contenção do `ErrorBoundary`
  ("Recuperação do Sistema Enlace-DoorIA").
- **Causa raiz:** no `XpeIntegrationWizardModal`, o `useEffect` de carga fazia
  `setConfig(data)` substituindo o objeto de configuração **inteiro** pela
  resposta de `GET /api/v1/xpe/config`. Essa API devolve `videoStream`, mas
  **não** `rtspStream` (nem todos os campos do formulário). Resultado:
  `config.rtspStream` virava `undefined` e a Etapa 4 (Parâmetros de Vídeo)
  quebrava em `config.rtspStream.rtspPort` / `.subType` (linhas 895/910) →
  `TypeError: Cannot read properties of undefined` → `ErrorBoundary`.
- **Correção:** `setConfig` agora faz **merge por seção** sobre o config atual
  (`relay1`, `relay2` e `rtspStream` preservados; `rtspStream` também absorve
  `videoStream` quando presente), e os acessos passaram a usar optional
  chaining com fallback (`config.rtspStream?.rtspPort ?? 554`,
  `?.subType ?? 0`). Reforço defensivo no card IoT
  (`(dev.type || '').replace(...)`).
- **Validação (`dooria-app` rebuilt `dooria-app:homolog`):** headless CDP —
  "Configurar Dispositivos" monta (câmeras, IoT, totem) sem recovery; assistente
  XPE abre e avança até a **Etapa 4**, campo "Porta RTSP" renderiza com `554`
  preservado, **sem `ErrorBoundary` e sem erros de console**. Regressão: módulo
  íntegro; `smoke-test` = **27 OK / 0 FAIL**; containers `healthy`. Rollback:
  imagem `dooria-app:homolog-bak-20261016`.

## [Corrigido] — 2026-10-16 — DoorIA: PUT do condomínio com merge raso e sem validação server-side

- **`PUT /api/v1/condominium` — perda de dados em PATCHes parciais.** O
  `CondominiumService.updateConfig` usava um *merge* raso
  (`{...current, ...newConfig}`): enviar apenas uma seção parcial (ex.
  `{financialSettings:{dueDay:15}}`) substituía a seção inteira e apagava os
  campos irmãos (`pixKeyType`, `standardFee`, `bankName`, pulses, etc.).
  **Correção:** *merge* profundo por seção — `address`, `sindico`,
  `administrator`, `operationalSettings`, `financialSettings` e
  `technicalSettings` são mesclados campo a campo sobre a base; escalares
  (`unitsCount`, `floorsCount`, `parkingSpotsCount`, `blocks`) só são
  sobrescritos quando presentes no patch.
- **Ausência de validação server-side.** O endpoint aceitava qualquer payload
  (nome vazio, `unitsCount` negativo, `dueDay` fora de 1–28, `pixKeyType`
  inválido). **Correção:** `CondominiumService.validateConfigPatch` valida os
  campos presentes no patch (nome obrigatório ≤160, unidades 1–500, andares
  1–100, vagas 0–2000, blocos ≤50 strings não vazias, `dueDay` 1–28,
  `pixKeyType` enum, DTMF não vazio) e a rota devolve `400` com a mensagem.
- **Validação (`dooria-app` rebuilt `dooria-app:homolog`):** `PUT` com
  `unitsCount=0`, `dueDay=30` e `name="   "` → **400** com mensagem; PATCH
  parcial de `financialSettings`/`operationalSettings` altera só o campo
  enviado e **preserva** os demais (merge profundo confirmado); PUT completo
  (fluxo do formulário) → **200** íntegro; `dueDay` restaurado a 10 após os
  testes. Regressão headless (CDP): aba Condomínio carrega com os valores
  persistidos (nome, blocos), **sem erros de console**. `smoke-test` = **27 OK /
  0 FAIL**; container `healthy`. Rollback: imagem `dooria-app:homolog-bak-20261016`.
- **Notas:** validação só cobre campos presentes no patch (PUTs parciais
  legítimos continuam permitidos); `id` não é alterável via payload.

## [Corrigido] — 2026-10-16 — DoorIA: botões de IoT mortos e campos de estrutura física do condomínio sem UI

- **Dispositivos IoT — botões "Editar" e "Remover" sem ação.** O card "IoT &
  Relés Zigbee" exibia os ícones de edição e exclusão, mas nenhum tinha
  `onClick`, e o backend só expunha `GET /api/v1/devices/iot` e `toggle`
  (sem mutação). **Correção:** novos endpoints
  `PATCH /api/v1/devices/iot/:id` (altera nome/localização) e
  `DELETE /api/v1/devices/iot/:id`, com `requireRole` (gestor), `404` quando
  inexistente, `400` sem campos e auditoria (`IOT_EDITADO`/`IOT_REMOVIDO`).
  `DatabaseRepository` ganha `updateIotDevice`/`deleteIotDevice`. Frontend:
  modal de edição IoT e exclusão com confirmação, ambos via `apiFetch`.
- **Condomínio — `blocks`, `floorsCount` e `parkingSpotsCount` persistidos mas sem UI.** Os três campos já existiam no schema, no tipo `CondominiumConfig` e
  eram persistidos pelo `PUT /api/v1/condominium`, mas não tinham formulário
  (admin não conseguia cadastrá-los). **Correção:** novo bloco "Estrutura
  Física do Condomínio" na aba Cadastral do `CondominiumSettingsModule`
  (Blocos em texto separado por vírgula ↔ `string[]`, Andares e Vagas de
  Garagem numéricos).
- **Validação (`dooria-app` rebuilt `dooria-app:homolog`):** `PATCH`/`DELETE`
  IoT → `200`; id inexistente → `404`; body vazio → `400`; auditoria gravada
  (`IOT_EDITADO`/`IOT_REMOVIDO`). `PUT /condominium` grava e relê
  `blocks=['Bloco A','Bloco B','Bloco C']`, `floorsCount=4`,
  `parkingSpotsCount=36` (confirmado no banco). Auditoria headless (CDP):
  modal IoT editou e persistiu na lista; campos de condomínio renderizam com
  o valor do banco; **sem erros de console**. `smoke-test` = **27 OK / 0 FAIL**;
  `health-check` = apenas WARN transitório de CPU (load5); containers
  `healthy`. Rollback: imagem `dooria-app:homolog-bak-20261016`.
- **Notas:** não há seed de dispositivos IoT (lista vazia por padrão);
  `GET /api/v1/condominium` já expunha os três campos — a omissão era só de UI.

## [Corrigido] — 2026-10-16 — DoorIA: alinhamento do banco às regras de negócio do frontend (Áreas Comuns + QR Intercom)

- **Auditoria de regras de negócio × banco.** Foram encontrados e corrigidos
  dois desalinhamentos entre o frontend e o PostgreSQL:
  1. **Áreas Comuns & Reservas persistiam só em `localStorage`.** O
     `AmenitiesModule` gravava amenities e reservas no navegador
     (`enlace_amenities`/`enlace_reservations`), violando a arquitetura
     *Local-First* (perdia dados ao limpar o navegador ou trocar de aparelho),
     e existia uma tabela **órfã** `common_area_reservations` com modelo
     divergente do tipo `Reservation` do front (usava `period` em vez de
     `startTime`/`endTime`, sem `guestCount`/`feeAddedToBill`).
     **Correção:** nova migração `0001_amenities_reservations` cria as tabelas
     `amenities` e `reservations` modeladas **1:1** sobre os tipos `Amenity` e
     `Reservation` do front (`openTime`/`closeTime`/`feeAmount`/`maxDurationHours`;
     `reservationDate`/`startTime`/`endTime`/`guestCount`/`feeAddedToBill`/`status`),
     **remove** a tabela órfã e faz **seed** das 4 áreas padrão do piloto.
     `DatabaseRepository` ganha `getAmenities/createAmenity/updateAmenityStatus`,
     `getReservations/createReservation/updateReservationStatus` e
     `findReservationConflict`. Novos endpoints:
     `GET/POST /api/v1/amenities`, `PATCH /api/v1/amenities/:id/status`,
     `GET/POST /api/v1/reservations`, `PATCH /api/v1/reservations/:id/status`.
     O módulo foi reescrito para persistir via `apiFetch` (sai do `localStorage`).
  2. **`POST /api/v1/calls/qr/start` inexistente.** O QR Virtual Intercom
     (`App.tsx`) chamava essa rota, mas ela **não existia** no servidor → `404`
     (chamada via QR quebrada). **Correção:** endpoint implementado com o mesmo
     modelo do `/calls/xpe/start` (origem `qr_virtual_intercom`, anti-flood e
     guarda de produção física), devolvendo o `ActiveCall`.
- **Regras de negócio de reserva agora validadas no servidor:** janela de
  funcionamento do espaço, duração máxima (`maxDurationHours`), capacidade
  (`guestCount ≤ capacity`), **conflito de horário** no mesmo espaço/data
  (`409`), status automático (`pendente` se `requiresApproval`, senão `aprovada`)
  e permissão de decisão (gestor aprova/rejeita; morador só cancela a própria).
- **Validação (`dooria-app` rebuilt `dooria-app:homolog`, migração `0001`
  aplicada):** tabelas `amenities`/`reservations` criadas, órfã removida, seed
  de 4 áreas. `GET /amenities` → 4; `POST` cria; `PATCH` status OK;
  `POST /reservations` → `pendente`; **conflito → `409`**; **fora da janela → `400`**;
  `PATCH` aprova → `aprovada`; `GET /reservations` devolve o objeto completo do
  tipo do front. `POST /calls/qr/start` → `200` com `origin=qr_virtual_intercom`.
  Auditoria headless (CDP): aba "Áreas Comuns" renderiza as 4 áreas com
  **`localStorage` limpo** (prova de que os dados vêm do banco), **sem erros de
  console**. `smoke-test` = **27 OK / 0 FAIL**; `health-check` OK; container
  `healthy`. Rollback: imagem `dooria-app:homolog-bak-20261016`.
- **Notas:** `GET /api/v1/amenities` devolve todas as áreas a qualquer
  autenticado; exclusão de área não expôs endpoint (seed/limpeza via DB);
  reservas de teste removidas após a validação.

## [Corrigido] — 2026-10-16 — DoorIA: módulo "Configurar Dispositivos" não persistia câmeras (stubs de API)

- **Revisão** de `DeviceManagementModule`, `CameraDiscoveryModule` e das rotas
  `/api/v1/devices/cameras*` e `/api/v1/discovery/import`. Defeitos corrigidos:
  1. **`POST /api/v1/devices/cameras` era um stub:** apenas emitia evento e
     respondia `{success:true}` sem **inserir no PostgreSQL** (ignorava o corpo).
     A câmera "cadastrada" sumia ao recarregar. Agora valida o nome (400 se
     vazio), persiste via `DatabaseRepository.addCamera()` (novo) e devolve a
     câmera sanitizada (`201`).
  2. **`DELETE /api/v1/devices/cameras/:id` era um stub:** não removia nada; o
     frontend removia de forma otimista e a câmera reaparecia no reload. Agora
     deleta via `DatabaseRepository.deleteCamera()` (novo), retorna `404` se
     inexistente e `200` ao remover.
  3. **`POST /api/v1/discovery/import` prometia "importada com sucesso no CFTV"
     mas não persistia** o dispositivo validado (fluxo "Escanear Rede Local" →
     "Ativar no CFTV"). Agora persiste a câmera REAL_HARDWARE validada e retorna
     `201`; falha de persistência vira `500` (não mais falso positivo).
  4. Menores: o `logAudit` do import usava autor fixo `'Super Admin'` (passou a
     usar o usuário autenticado + IP do cliente); o rótulo **"Ramal SIP: 8000"**
     era hardcoded (real é o `sipExtension` do `/api/v1/xpe/config`, hoje `100`)
     e os chips DTMF `*07`/`*08` agora vêm de `operationalSettings`; o frontend
     passou a usar `apiFetch` (antes `fetch` cru) e a exibir **erro no modal**
     em vez de falhar em silêncio.
- **Validação (`dooria-app` rebuilt `dooria-app:homolog`):** `POST` → `GET`
  reflete a nova câmera e a linha **existe no PostgreSQL** (consulta direta em
  `camera_devices`); `DELETE` → `200`, `GET` volta à contagem anterior e a linha
  some do banco; `DELETE` repetido → `404`; `POST` sem nome → `400`; import sem
  validação física → `422` (sem crash). Auditoria headless (CDP) na tela
  "Configurar Dispositivos": POST e DELETE disparados pela UI e refletidos na
  lista, **Ramal SIP = `100`** (lido de `/xpe/config`), DTMF `*07`/`*08`,
  **sem erros de console**. `smoke-test` = **27 OK / 0 FAIL**; `dooria-app`
  `healthy`. Rollback: imagem `dooria-app:homolog-bak-20261016`.
- **Notas / pendências menores:** botão de editar dispositivo IoT sem `onClick`
  (inerte); a validação RTSP do Discovery segue dependente de hardware físico.

## [Revisado] — 2026-10-16 — DoorIA: auditoria do módulo "Dados do Condomínio" (campo morto de IA + exposição de dados)

- **Revisão completa** de `CondominiumService`, rotas `/api/v1/condominium*`,
  `CondominiumSettingsModule` e `CondominiumContext`. Dois defeitos corrigidos:
  1. **Campo morto de IA/Nuvem (`cloudIntegration`):** a seção "Inteligência
     Artificial (MaIA) & Integração Nuvem" (Gateway de IA + Chave da API) era
     editável, mas **não existia coluna** no schema, não era mesclada em
     `getConfig()` nem persistida em `updateConfig()`/`resetConfig()`, e o
     servidor **nunca a lia** (a MaIA usa só `process.env.GEMINI_API_KEY`,
     `server.ts:308`). O `PUT` devolvia o valor (aparentando salvar) e o `GET`
     seguinte o descartava → **perda silenciosa de dados**, além de contrariar o
     `AGENTS.md` ("provisionamento automático no backend; nunca pedir
     chaves/URLs em telas"). **Removida** a seção da UI, o campo do tipo
     `CondominiumConfig` e o import `Sparkles` órfão.
  2. **Exposição excessiva de dados sensíveis:** o `GET /api/v1/condominium` só
     exigia `requireAuth` e devolvia a config inteira (CPF do síndico,
     PIX/conta bancária, IPs internos) a **qualquer** autenticado. Agora aplica
     **menor privilégio**: papéis de gestão (`super_admin`, `admin_sistema`,
     `admin_condominio`, `sindico`) recebem a config completa; `morador` (e
     demais) recebem apenas a **projeção pública** (id, nome, fantasia, endereço,
     contagens, telefones/e-mail, `pilotLocation`, `updatedAt`).
- **Validação (`dooria-app` rebuilt `dooria-app:homolog`):** `GET` como admin →
  chaves incl. `sindico`/`financialSettings`/`technicalSettings`; como `morador`
  → **sem** `sindico`/`financialSettings`/`technicalSettings` (CPF `undefined`);
  `cloudIntegration` ausente em ambos. `smoke-test` = **27 OK / 0 FAIL`.
  Auditoria headless (CDP) do módulo: aba "Infraestrutura & Rede LAN" renderiza,
  "Integração Nuvem"/"Gateway de IA" ausentes, sem erros de console.
- **Notas / pendências menores (não corrigidas):** `updateConfig()` faz merge
  raso e grava sub-objetos inteiros (um `PUT` parcial sobrescreveria o
  sub-objeto; a UI sempre envia o objeto completo); sem validação server-side
  (faixas, CNPJ/e-mail, `pixKeyType`); `blocks`/`floorsCount`/
  `parkingSpotsCount` existem no tipo/DB mas não têm UI.

## [Corrigido] — 2026-10-16 — DoorIA: nome do condomínio hardcoded ("Solar das Palmeiras") na UI

- **Defeito:** o nome "Solar das Palmeiras" (dado do *piloto*) estava
  hardcoded em vários componentes, ignorando a identidade real cadastrada em
  `CondominiumSettingsModule` (`/api/v1/condominium`). Com a config viva
  "Condominio Sevilla", a UI exibia o nome errado (Header, dashboards, URA do
  interfone, simulações).
- **Correção:** novo **`src/context/CondominiumContext.tsx`**
  (`CondominiumProvider`/`useCondominium`; `name = tradingName || name`,
  `location = "cidade - UF"`). `App.tsx` busca `/api/v1/condominium` no
  `refreshAllData` e envolve a árvore autenticada no provider. Passaram a
  consumir o hook (em vez de string fixa): `Header`, `FinancialModule`,
  `ResidentDashboard`, `QrVirtualIntercomModal`,
  `FinancialSimulationCalculator`, `PortariaModule`, `XpeIntercomSimulator`
  (saudação TTS da URA) e `AdminDashboard`. `devSeed.ts` (dados de seed) e
  placeholders `Ex: ...` do formulário foram mantidos.
- **Validação (`dooria-app` rebuilt `dooria-app:homolog`):**
  `smoke-test` = **27 OK / 0 FAIL**; `GET /api/v1/condominium` acessível também
  como `morador` (`tradingName="Sevilla"`); auditoria headless via CDP
  (Chromium + `node:22`) logado como Super Admin → breadcrumb do Header exibiu
  **"Sevilla / Sao José de Ribamar - MA"**, `body` renderizado e **sem erros de
  console/exceções**.
- **Nota:** rollback da imagem = `dooria-app:homolog-bak-20261016`.

## [Corrigido] — 2026-10-16 — DoorIA: módulo "dados do condomínio" (reset 404, merge parcial e botão enganoso)

- **Defeitos (módulo `CondominiumSettingsModule` + `/api/v1/condominium*`):**
  1. **`POST /api/v1/condominium/reset` não existia** → `404`. O botão
     "Restaurar Padrões" chamava a rota inexistente (função morta).
  2. **Sub-objetos parciais sem merge de padrões:** o registro vivo tinha
     `administrator:{}` e `financialSettings`/`technicalSettings` sem várias
     chaves (`pixKeyType`, `pixKey`, `bank*`, `xpeIp`, `iotGatewayIp`,
     `subnetRange`). `CondominiumService.getConfig()` só aplicava defaults
     quando o **sub-objeto inteiro** estava ausente → campos `undefined` em
     inputs controlados (bloco "Administradora Parceira" em branco, `<select>`
     de PIX inválido).
  3. **Botão "Cancelar / Reverter" enganoso:** no rodapé executava
     `handleReset` (reset de fábrica destrutivo com confirm), não um
     cancelar/descartar.
- **Correção:**
  1. `CondominiumService.buildDefaultConfig()` (novo) — estrutura padrão única
     (identidade via `CONDO_*`; rede/hardware vazios, Local-First).
  2. `getConfig()` faz **merge profundo por sub-objeto** sobre os padrões
     (`{...defaults.X, ...(row.X || {})}`) → nunca retorna `undefined`.
  3. `CondominiumService.resetConfig()` (novo) + rota
     `POST /api/v1/condominium/reset` com
     `requireAuth` + `requireRole(['super_admin','sindico','admin_sistema'])`
     e `logAudit` (`CONFIGURACOES_CONDOMINIO_RESTAURADAS`).
  4. Botão de rodapé renomeado para **"Descartar Alterações"** e agora
     recarrega a config persistida (`fetchCondominiumData`), sem escrita.
  5. Textos enganosos corrigidos: o `confirm()` do reset citava o
     **"Piloto Solar das Palmeiras"** (condomínio errado), o tooltip dizia
     "Restaurar valores padrão do piloto" e o campo exibia "Quantidade de
     Unidades (Piloto)". Placeholders de exemplo (`Ex: ...`) mantidos.
- **Validação (via Traefik, `dooria-app` rebuilt `dooria-app:homolog`):**
  `POST …/reset` sem token → **401** (rota existe, ≠ 404); como `morador` →
  **403**; como admin → **200** (`name` = `CONDO_NAME` do ambiente,
  `pixKeyType` preenchido). `GET /api/v1/condominium` → **sem campos
  `undefined`** (`administrator`, `financialSettings`, `technicalSettings`
  completos). Config do condomínio restaurada em seguida a partir de backup
  (`PUT`, `200`); `GET` confirmou "Condominio Sevilla"/CNPJ/unidades/síndico.
- **Nota:** rollback da imagem = `dooria-app:homolog-bak-20261016`. Rebuild
  também publicou as demais mudanças pendentes (todas com mtime anterior ao
  build de 2026-10-13). `health-check` = 13/13 `healthy` (WARN de CPU `load5`
  transitório, causado pelo próprio build).

## [Corrigido] — 2026-10-16 — DoorIA: grid de câmeras exibia vídeo duplicado (stream aliasado)

- **Defeito (módulo de câmeras / streaming WebRTC):** a câmera
  `cam-guarita-interna` ("Guarita Interna (Técnica)") estava cadastrada com
  `status='online'` e `webrtc_stream_id='camera_portaria'` — o **mesmo stream do
  totem** (`cam-totem-xpe`). Resultado no grid CFTV: o mesmo vídeo aparecia em
  **dois tiles** e o contador de câmeras ao vivo superestimava (2 em vez de 1).
- **Causa raiz:** erro de seed em `src/db/seeds/devSeed.ts` (bloco copiado do
  totem sem trocar `webrtcStreamId`). O `go2rtc.yaml` só define
  `camera_portaria`, então a câmera interna não tinha stream próprio e herdava o
  do totem.
- **Correção:**
  1. `devSeed.ts`: `cam-guarita-interna` passa a ser **placeholder offline** com
     `webrtcStreamId='camera_guarita'` (mesmo padrão das câmeras sociais sem
     device físico).
  2. Banco ao vivo (`dooria_db.camera_devices`): `UPDATE` idempotente do mesmo
     registro.
- **Validação (WebRTC real, Chromium headless via backend):** `cam-totem-xpe`
  → `200` + `ice:connected` (2 tracks); `cam-guarita-interna`,
  `cam-garagem-entrada` → `503 CAMERA_OFFLINE`. `/api/v1/cameras` agora retorna
  apenas o totem como `online`.
- **Nota:** correção aplicada no banco em execução; o `devSeed.ts` só afeta
  bancos novos de desenvolvimento (produção usa `runProductionBootstrap`, sem
  câmeras). Não foi necessário rebuild da imagem `dooria-app:homolog`.

## [Corrigido] — 2026-10-15 — DoorIA: runbook de go-live com endpoint/serviço/mecanismo desatualizados

- **Defeito (documentação operacional, poderia queimar o go-live):**
  1. `smoke-test.sh` citado como `17/17`/`23/23` (real: **27/27**).
  2. Ramal do totem descrito como `xpe3115`/`totem-xpe`, mas o **endpoint/aor é
     `100`** (= `XPE_SIP_USERNAME`; renomeado em 2026-10-09 — ver entrada abaixo).
  3. `HARDWARE_MODE=real` descrito como CGI HTTP
     (`/cgi-bin/relay.cgi?action=open`), mas o mecanismo **canônico homologado é
     o AMI `PlayDTMF` `*07`/`*08`** no canal PJSIP ativo do XPE — e o
     `productionValidator` **rejeita** `TRIGGER_METHOD=http_cgi` com
     `DEPLOY_TARGET=guarita`.
- **Correção (só docs):** `stacks/dooria/GO-LIVE.md` (Passos 1/4/5/6: endpoint
  `100`, `27/27`, abertura via AMI `PlayDTMF`, `TRIGGER_METHOD=ami`,
  via inversa `features.conf`+`DYNAMIC_FEATURES` documento); `HOME-SERVER.md`
  (topologia SIP), `SERVICES.md` e `AGENTS.md` (ramal `xpe3115` → `100`);
  `SECURITY.md` (smoke `17/17` → `27/27`). ADRs e entradas históricas do
  `CHANGELOG.md` **não** foram reescritas (são registros datados).

## [Corrigido] — 2026-10-14 — LightNVR: 10 câmeras ~40h sem gravar (bind obsoleto após re-enumeração USB)

- **Incidente:** o `health-check` acusou **CRIT** para as 10 câmeras ("sem novo
  segmento há 144360s"). O log do `lightnvr` mostrava
  `[MP4Writer] Failed to create directory ...: Input/output error`.
- **Causa raiz:** o HD USB das gravações **re-enumerou** de `/dev/sdb` para
  `/dev/sdc` (mesma UUID `204f585b-…`, às 2026-10-13 00:23 — exatamente quando os
  segmentos pararam). O mount do *host* seguiu a UUID (`/dev/sdc1`, `rw`, escrita
  OK), mas o **namespace de mount do container** ficou preso ao `/dev/sdb1`
  antigo → todo I/O em `/var/lib/lightnvr/data/recordings` falhava com `-EIO`.
- **Correção:** `docker restart lightnvr` — o start re-cria o bind a partir do
  mount atual; as 10 câmeras voltaram a gravar (novos `.mp4` em todas).
  `health-check` voltou de **CRIT** para **WARN**.
- **Prevenção:** `/opt/scripts/lightnvr-storage-guard.sh` (capturado por
  restic; ver `REBUILD.md`) agora detecta o **bind obsoleto** comparando o
  `st_dev` do path no host vs. dentro do container e reinicia o container ao
  divergir (o guard só cobria HD desmontado — o mount do host estava íntegro).
  Docs: `stacks/lightnvr/README.md` e `monitoring/README.md`.

## [Adicionado] — 2026-10-14 — DoorIA: guarda de regressão do wiring de DTMF no smoke-test

- **`scripts/smoke-test.sh`**: 4 novas checagens que impedem a regressão do
  defeito do contexto `dooria-features` morto — confirma que `features show`
  registra `door_pedestre` (`*07`) e `door_garagem` (`*08`) e que
  `dialplan show dooria-totem` contém o `Include => dooria-features` e o
  `Set(__DYNAMIC_FEATURES=door_pedestre#door_garagem)`. Resultado na
  homologação: **27/27 OK** (antes 23).

## [Corrigido] — 2026-10-14 — DoorIA/Asterisk: DTMF de abertura (`*07`/`*08`) estava inalcançável

- **Defeito:** o contexto `dooria-features` (`_*07`/`_*08` → `curl` para
  `/api/v1/calls/dtmf`) **não era incluído em contexto algum**, não havia
  `features.conf` com `[applicationmap]` e nenhum endpoint tinha
  `DYNAMIC_FEATURES`. Resultado: o DTMF de abertura (`*07` pedestre / `*08`
  garagem) nunca chegava ao dialplan. O `Return()` nas extensões denunciava a
  intenção de `Gosub` via `applicationmap`, mas o wiring estava ausente.
- **`config/asterisk/features.conf`** (novo, montado `:ro`): `[applicationmap]`
  mapeia `door_pedestre => *07,self,Gosub(dooria-features,*07,1)` e
  `door_garagem => *08,self,Gosub(dooria-features,*08,1)`.
- **`config/asterisk/extensions.conf`**: no contexto `dooria-totem`, adicionado
  `include => dooria-features` (cobre discagem direta `*07`/`*08`) e
  `Set(__DYNAMIC_FEATURES=door_pedestre#door_garagem)` antes do `Dial` — o
  prefixo `__` propaga a variável ao canal de saída (ramal do morador), de modo
  que **qualquer** das pontas aciona (`ActivateOn=self`).
- **`docker-compose.yml`**: novo mount
  `.../features.conf:/etc/asterisk/features.conf:ro`.
- **Validado E2E (sem depender do device):** `features show` lista as features
  dinâmicas (`*07`/`*08`); `dialplan show dooria-totem` mostra o `include` e o
  `Set`; `Local/*07@dooria-totem` → `dooria-features` → `curl` →
  `/api/v1/calls/dtmf` → `SIMULATION_ADAPTER` acionou o portão; teste com
  **ponte sintética** (`SendDTMF(*08)` durante a chamada ativa) disparou o
  acionamento da garagem. Container `healthy`.

## [Corrigido] — 2026-10-13 — DoorIA/Asterisk: remove ruído de auth AMI no healthcheck

- **`config/asterisk/healthcheck.sh`**: o passo de "socket TCP do AMI" usava
  `nc -z 127.0.0.1 5038` (connect **anônimo**), o que levava o Asterisk a logar
  `== Connect attempt from '127.0.0.1' unable to authenticate` **a cada 20s**
  (intervalo do healthcheck do Docker) — ruído que parecia falha de autenticação.
  Esse passo era **redundante** com o handshake autenticado já existente
  (Login → Ping → CoreShowChannels → Logoff), que prova o socket **e** a
  autenticação. Passo removido (com NOTA para não reintroduzir `nc -z`).
  Validado: **0** mensagens "unable to authenticate" em 45s (antes ~1/20s) e
  container segue `healthy`.

## [Adicionado] — 2026-10-13 — DoorIA: monitor ao vivo do SIP do XPE + decisão PJSIP-only

- **Decisão (com evidência): manter PJSIP-only.** O XPE-3115-IP é um **cliente
  SIP padrão (RFC 3261)** — "PJSIP ou chan_sip" é irrelevante no fio. Reproduzido
  agora: `tcpdump host 192.168.18.98` = **0 pacotes** (qualquer porta/protocolo),
  e `pjsip show endpoint 100` = `Unavailable` com `auth-totem-xpe`
  (`auth_type=userpass`, user `100`), ACL `acl-dooria-lan` e
  `transport-udp 0.0.0.0:5060`. `chan_sip` não é carregado e conflita na 5060
  (deprecado/removido no Asterisk 21). O device **não registra porque a Conta SIP
  está desabilitada** (nada é enviado) — não é o driver do Asterisk nem a senha.
- **`watch-xpe-sip.sh`** (novo, read-only): monitor **ao vivo** (`tcpdump -A`) do
  SIP trocado entre o device e o Asterisk em `UDP/5060`, com **veredito**:
  *device mudo* (conta desabilitada), *REGISTER+401* (falha de auth) ou
  *REGISTER+200* (registrado, mostra o contact `Avail`). Validado nos três casos
  (mudo real `.98`; registro sintético `200`; senha errada `401`).
- README: seção de scripts ganhou o `watch-xpe-sip.sh`.

## [Corrigido] — 2026-10-13 — DoorIA/preflight: probe SIP do XPE via UDP + docs alinhadas

- **`preflight.sh`**: a checagem "XPE SIP (5060)" usava
  `echo > /dev/tcp/<xpe>/5060` (**TCP**), mas SIP é **UDP** — dava sempre
  `WARN XPE SIP (5060) fechado`, o que é **falso**: o device responde
  `200 OK` a OPTIONS em `5060/udp` (User-Agent `Intelbras XPE-3115-IP`, stack
  ativo). Agora faz um **probe OPTIONS/UDP** real e reporta com precisão:
  "stack OK; conta SIP nao registrada - habilitar na UI do device" (o que
  realmente falta é a Conta SIP registrada). Resultado: **23 OK, 1 WARN, 0 FAIL**.
- **README DoorIA** alinhado: resultado do preflight (era `22 OK, 1 WARN, 1 FAIL`;
  o `productionValidator` **aprova** com os `CONDO_*` preenchidos em homolog),
  `XPE_RTSP_PASSWORD`/`GO2RTC_CAMERA_PORTARIA_URL` marcados como **resolvidos**, e
  registrado que o stack SIP do XPE responde em `5060/udp` (falta só registrar a
  Conta SIP na UI).

## [Adicionado] — 2026-10-13 — DoorIA/Asterisk: validação E2E sintética do SIP (server-side)

- **Script `simulate-sip-e2e.sh`**: prova que o **servidor** SIP está pronto
  **sem o device físico**. REGISTER digest do ramal `100` (`401` → `200 OK`),
  client sintético que responde OPTIONS (qualify) para o contact ficar **`Avail`**
  no PJSIP (validado: `Avail 5.8ms`), callback DTMF do dialplan
  (`X-DOORIA-SHARED-SECRET` → `202`; sem header → `401`) e unregister
  (`Expires: 0`) no fim. Par server-side do `check-totem-sip.sh` (device real).
  Lê só `secrets/dooria/app.env`, não imprime segredos; `exit != 0` em falha.
- README: seção de scripts atualizada (5 → 6 scripts) com a descrição do novo.
- Corrigido no próprio teste um falso-positivo de status (grep de `Avail`
  casando `Unavail`).
- **Corrigida intermitência do `[2]`** (falhava ~50% das execuções com
  "contact 100 nao apareceu" apesar do `200 OK`): o client usava **Call-ID e Via
  branch fixos** entre execuções, então o Asterisk **deduplicava** o REGISTER como
  retransmissão da transação anterior — respondia `200 OK` do cache e **não
  re-adicionava o contact**. Agora Call-ID/branch são únicos por transação
  (`UID` por execução), além de porta local única, polling de contact e dump raw
  de diagnóstico em falha. Validado: **8/8 execuções OK** consecutivas.

## [Adicionado] — 2026-10-13 — DoorIA/Asterisk: diagnóstico SIP do totem XPE + script de verificação

- **Diagnóstico completo do XPE 3115 IP** (`192.168.18.98`): o device tem stack
  SIP ativo (responde `200 OK` a OPTIONS na porta 5060, User-Agent
  `Intelbras XPE-3115-IP 220.57.1.231`), mas **não envia REGISTER** em 180s de
  captura. O device atua como **servidor SIP** (escuta), não como **cliente**
  (registra em um PBX). Asterisk pronto: endpoint `100`, auth digest `200 OK`
  validado, ACL `acl-dooria-lan` permite `192.168.18.0/24`, porta 5060 UDP
  escutando.
- **Script `check-totem-sip.sh`**: 6 checagens (container, endpoint, contact,
  porta 5060 UDP, ping, probe OPTIONS com User-Agent). Imprime instruções
  passo-a-passo da UI do XPE se o totem não estiver registrado.
- **PJSIP vs chan_sip (esclarecido, sem mudança de driver)**: o XPE-3115-IP é um
  **cliente SIP padrão (RFC 3261)** — no fio o protocolo é idêntico, então
  "PJSIP ou chan_sip" é **irrelevante**. O servidor usa **apenas PJSIP**
  (`transport-udp` `5060/udp`, `transport-wss` `8089`); o `chan_sip` **não** está
  carregado (`module show` não o lista) e ambos **não podem** escutar `5060/udp`
  ao mesmo tempo (conflito de porta). Tentativa de co-carregar `chan_sip` via
  bloco `2b. sip.conf` no entrypoint foi **revertida** (o conflito + um `chmod`
  não-fatal deixaram o container em loop de restart); entrypoint restaurado ao
  estado estável e `dooria-asterisk` de volta a **healthy**. `docker logs` e
  `pjsip show contacts` confirmam **zero** atividade do `192.168.18.98`: o device
  **não envia REGISTER** — logo o problema é a **Conta SIP do device**
  (desabilitada/incorreta/VTO ativo), não o driver do Asterisk.
- **Ação necessária (manual)** — campos do manual Intelbras *Guia XPE 3115 IP*
  (§6.3), UI do XPE (login `admin`):
  Aba **Conta**: `Configuração`(VTO) **desabilitado**; **Ativar Conta**
  (checkbox **obrigatório**); Nome/Usuário/Registro/Autenticação = `100`;
  Senha = `XPE_SIP_SECRET` (`secrets/dooria/app.env`); **IP do Servidor** =
  `5060`. Aba **Conta > Avançado**: codecs **PCMA + PCMU**, vídeo **H.264**,
  DTMF **SIP INFO**. Salvar e reiniciar.
- **DTMF de abertura**: o dialplan envia `*07`/`*08`; o XPE de fábrica costuma
  usar `*1`/`*2` (relé A/B) em **Interfonia > Acionamentos** — alinhar os códigos.
- README atualizado com os campos exatos da UI (manual Intelbras) e comando do
  script de diagnóstico.

## [Corrigido] — 2026-10-13 — DoorIA: DTMF do totem não acionava o portão (callback sem autenticação)

- **Bug ponta-a-ponta**: o dialplan `dooria-features` chamava
  `POST /api/v1/calls/dtmf` via `System(curl …)` **sem token** → `401`. O totem
  digitando `*07`/`*08` **não abria o portão** (caminho quebrado entre Asterisk
  e DoorIA).
- **Correção**: middleware no DoorIA aceita `X-DOORIA-SHARED-SECRET` comparado
  ao `ASTERISK_AMI_SECRET` (com `timingSafeEqual`) e sintetiza sessão de
  serviço (`super_admin`) para a rota. Dialplan envia o header via `curl -H`;
  `${AST_SECRET}` vem de `globals.conf` gerado pelo entrypoint (o `[global]` do
  `asterisk.conf` **não** vira variável global de dialplan no Asterisk 20).
- Áudio `custom/beep.wav` (feedback sonoro do DTMF) adicionado — o container
  Alpine não traz sons.
- **Validado E2E**: `*07` → `202` Portão Pedestre, `*08` → `202` Portão
  Garagem, `Playback(custom/beep)` toca; sem header → `401` (fail-safe).
  Regressão: smoke 23/23; preflight 23 OK/0 FAIL.

## [Adicionado] — 2026-10-13 — DoorIA/Asterisk: áudio de saudação da URA MaIA + fluxo de chamada validado

- **Áudio placeholder** da URA (`config/asterisk/sounds/custom/maia_saudacao.wav`,
  8 kHz mono, tom de 1,5 s) gerado e **bind-mount** `:ro` em
  `/var/lib/asterisk/sounds/custom/` no `dooria-asterisk`. O dialplan
  `dooria-ura-maia` já referenciava `custom/maia_saudacao`; sem o arquivo o
  `Playback` falharia. Substituir pela gravação real quando disponível.
- **Fluxo de chamada totem→apartamento validado** com INVITE sintético
  (script `/tmp/opencode/sip-call-test.py`): REGISTER do ramal 100 → `200 OK`;
  INVITE para 101 (offline) → dialplan `dooria-totem` → `Dial(PJSIP/101)` →
  `CHANUNAVAIL` → rota alternativa `dooria-ura-maia` → `Answer()` →
  `Playback(custom/maia_saudacao)` → `Playing 'custom/maia_saudacao.slin'`
  (conversão wav→slin nativa) → `Hangup()`. Caminho BUSY (`DIALSTATUS=BUSY`
  → URA) coberto pelo `GotoIf`.
- Correção de robustez: dialplan da URA simplificado (removido `ExecIf` de
  fallback que dependia de `PLAYBACK_STATUS`, variável vazia neste build
  Alpine sem transcoder — o `Playing` já prova que o arquivo abre e o áudio
  toca). Regressão: smoke 23/23; preflight 23 OK/0 FAIL.

## [Corrigido] — 2026-10-13 — DoorIA/Asterisk: ramal SIP do XPE provisionado (100) + ACL no lugar correto (acl.conf)

- **Ramal do totem XPE**: device provisionado para registrar como ramal **100**
  (senha em `XPE_SIP_SECRET`) em `192.168.18.254:5060`. `app.env` atualizado
  (`XPE_SIP_USERNAME=100`, `XPE_SIP_SECRET`).
- **Endpoint renomeado** `totem-xpe` → `100` (mesmo nome do ramal): o
  distributor do PJSIP casa REGISTER por endpoint name = AOR; com nome
  diferente respondia "No matching endpoint found".
- **ACL movida para `acl.conf`** (named ACL do `res_acl`): o `res_pjsip` **não**
  carrega ACLs do `pjsip.conf` (`type=acl`) — defini-la lá causava
  "ACL does not exist" / "failure to pass ACL (BASELINE)" e o REGISTER era
  rejeitado (403). O OPTIONS do smoke "passava" porque 403 ainda é resposta SIP.
- **Validado** com REGISTER digest manual (ramal 100 + `XPE_SIP_SECRET` → `200 OK`);
  smoke 23/23; preflight 23 OK/0 FAIL. ACL agora é lida (origem permitida
  autentica; origem fora da LAN continua descartada).
- Pendência: o device XPE (192.168.18.98) ainda não enviou REGISTER — o SIP
  precisa estar habilitado na UI do device com o ramal 100/senha acima.

## [Corrigido] — 2026-10-13 — DoorIA: guard de produção do switch-role + template go2rtc dessincronizado

- `POST /api/v1/auth/switch-role` só era bloqueado com `DEPLOY_TARGET=guarita`
  (ou `STRICT_PRODUCTION_AUDIT`). Se o go-live rodasse `NODE_ENV=production`
  **sem** essas env, o endpoint — que emite token de qualquer role preset sem
  autenticação — ficaria **aberto em produção**. Guard reforçado para
  bloquear em **qualquer** `NODE_ENV=production` (defesa em profundidade;
  homolog continua liberado, validado com 200).
- Template `config/go2rtc/go2rtc.yaml` ainda documentava
  `listen: ":8555/tcp"` (antes da correção UDP+TCP) — sincronizado com o
  gerador (`:8555` + `ice_servers: []`) para não induzir a erro.
- Manifest PWA validado no `:8083` (`start_url`/`scope` relativos); restore
  do snapshot DoorIA validado (round-trip 17 relações idênticas). Smoke
  23/23.

## [Corrigido] — 2026-10-13 — DoorIA: brute-force de login + chamada STUN externa (Local-First)

- **Rate limit de login** (`POST /api/v1/auth/login`): 5 falhas / 60s por
  IP+usuário → `429 RATE_LIMITED`; sucesso limpa o contador; janela expirada
  restaura o acesso. Antes o brute-force era livre (só audit log). Validado:
  5×401 → 429 → login correto bloqueado na janela (200 após 60s); smoke
  23/23.
- **STUN removido do go2rtc** (`ice_servers: []` no gerador): o answer SDP
  vazava o IP público (`200.80.127.70` srflx) e o container ligava para
  servidores STUN externos a cada negociação — contra o princípio
  Local-First. Agora só candidates host da LAN (`192.168.18.254:8555`
  UDP+TCP, loopback, bridge). Validado via harness: SDP sem srflx, vídeos
  640×480 reais, zero erros.
- Patch `0002` regenerado (server.ts); imagem `dooria-app:homolog`
  reconstruída.

## [Corrigido] — 2026-10-13 — DoorIA: mídia WebRTC em UDP na porta fixa 8555 (alcance do celular na LAN)

- O `webrtc.listen` do go2rtc estava `":8555/tcp"` (TCP fixo + UDP em
  portas **aleatórias**, inalcançáveis atrás do Docker). O answer SDP só
  anunciava `192.168.18.254:8555` em **TCP** — o vídeo para o celular
  funcionaria, mas com latência pior (WebRTC sobre TCP).
- Gerador `.gen-go2rtc.py` corrigido para `listen: ":8555"` (formato da doc
  oficial do go2rtc para Docker: TCP **e** UDP na porta fixa) + candidate
  manual `192.168.18.254:8555`. O compose já publicava `8555/tcp` e
  `8555/udp` (LAN-only via DOCKER-USER).
- **Armadilha documentada**: sufixo de protocolo em candidates manuais
  (`ip:port/udp`) **não** é suportado no go2rtc 1.9.4 — vira string
  inválida no campo da porta e **quebra o ICE do navegador** (vídeos caem
  no gerador sintético 1280×720). Apenas `ip:port`.
- Validado via harness CDP (negociação real): answer com
  `192.168.18.254 8555 UDP typ host` **+** `TCP`, vídeos 640×480 reais,
  smoke 23/23 OK.

## [Corrigido] — 2026-10-13 — DoorIA: race de boot que derrubava sessão logada + ordem RBAC do 503 offline

- **Race de sessão (App.tsx)**: o efeito de boot
  `if (!getSessionToken()) handleSwitchRole('morador','101')` podia concluir
  DEPOIS de um login rápido e sobrescrever o token legítimo — um admin
  logado sob carga virava morador (observado no harness: `audit`/`events` com
  403 permanente + grade reduzida às permissões de morador). Corrigido com
  `opts.onlyIfEmpty`: a sessão demo só grava se ninguém autenticou durante o
  fetch. Validado com **2 runs seguidas** do harness: token do login
  preservado (263 chars), `audit`/`events` 403 transiente→200, grade com 2
  vídeos 640×480, zero erros.
- **Ordem RBAC do endpoint `/webrtc` (server.ts)**: o check `CAMERA_OFFLINE`
  (503) foi movido para DEPOIS do `PolicyEngine` — antes, um ator sem
  permissão sobre a câmera recebia 503 (vazando existence/status) quando ela
  estava offline; agora recebe 403 normal. Validado com guarita forçada a
  offline: morador 403, admin 503; restaurada a `online`.
- Smoke test 23/23 OK; patch `0002` regenerado; imagem `dooria-app:homolog`
  reconstruída.

## [Adicionado] — 2026-10-13 — DoorIA: acesso por IP na LAN (http://192.168.18.254:8083)

- Novo entrypoint `homelandooria` (:8083) + rota `dooria-lan-ip`
  (`Host(192.168.18.254)`) → `dooria@docker`. Celulares com DNS do
  roteador/externo (NXDOMAIN p/ `*.home.arpa`) acessam o DoorIA sem trocar
  DNS — mesmo racional do acesso da Homepage em :8082. Porta dedicada porque
  a SPA ocupa a raiz (`/`) e não pode dividir a porta com a Homepage.
- Sem basicAuth (diferente da Homepage): o DoorIA tem autenticação de
  aplicação própria e obrigatória (login JWT na SPA; APIs respondem 401 sem
  token). Proteção combinada: login DoorIA + LAN-only via DOCKER-USER
  (origem fora de `192.168.18.0/24` é DROP — vale para qualquer porta
  publicada).
- Validado: `:8083/` serve a SPA (HTML pt-BR), `:8083/api/v1/health` 200,
  `:8083/api/v1/units` sem token 401; rotas por nome intactas
  (`portaria.home.arpa` 200, `home.home.arpa` 401, `:8082` 401). Traefik
  recriado (healthy, sem erros); smoke test do DoorIA 23/23 OK no mesmo
  período. Rollback: reverter o commit e `up -d traefik`.
- **E2E WebRTC via IP** (harness CDP, Chromium 154, `HARNESS_BASE=
  http://192.168.18.254:8083`): login 200, grade com **2 vídeos reais
  640×480** (`readyState=4`, `srcObject` presente), negociações
  `cam-totem-xpe`/`cam-guarita-interna` 200, zero erros de console. O
  acesso por IP é equivalente ao por nome, incluindo mídia. Snapshot do
  banco do DoorIA gerado no mesmo dia (`dooria-20261013-012242.dump`,
  pós-`UPDATE status='offline'`).

## [Corrigido] — 2026-10-13 — DoorIA: câmeras sem stream real não exibem mais simulação falsa

- **Causa raiz de "imagens das câmeras não aparecem"**: as 3 câmeras sociais
  do `devSeed` (`cam-garagem-entrada`, `cam-hall-social`, `cam-salao-festas`)
  apontavam para streams go2rtc inexistentes (`GO2RTC_CAMERA_*_URL` vazias) →
  negociação 502 → fallback ao **gerador sintético 1920×1080** (portão animado
  falso). O usuário via animação de demonstração no lugar de imagem real, e os
  geradores 1080p×N congelavam clientes modestos (renderer sem GPU).
- Seed: câmeras sociais agora nascem `status='offline'` (placeholder honesto;
  ao instalar as ONVIF físicas, preencher as URLs go2rtc e voltar a
  `online`). Banco do homolog atualizado via `UPDATE`.
- `WebRtcLivePlayer`: câmera offline não negocia WebRTC e **não inicia o
  gerador sintético** — renderiza overlay "SEM SINAL — CÂMERA OFFLINE"
  explicativo. Gerador de fallback (quando ainda usado) reduzido para 720p
  fixo (metade dos pixels).
- `CamerasGrid`: dot vermelho + badge "Offline" para status ≠ online.
- Backend `POST /api/v1/cameras/:id/webrtc`: recusa 503 `CAMERA_OFFLINE`
  antes do PolicyEngine (defesa em profundidade).
- **Validação** (harness CDP real, Chromium 154): grade com **apenas 2
  `<video>`**, ambos **640×480 reais** "AO VIVO • WebRTC" (totem + guarita,
  imagem noturna da calçada visível), zero chamadas às câmeras offline, zero
  502, zero erros de console, renderer responsivo (screenshot da grade
  capturada sem timeout). Badge do painel corrigido para "2 ao vivo".
- Imagem `dooria-app:homolog` reconstruída (build canônico); patch
  `0002-homelab-webrtc-live-player.patch` regenerado (15 arquivos).

## [Adicionado] — 2026-10-10 — Homepage: acesso direto por IP na LAN (sem DNS)

- Novo: `http://192.168.18.254:8082` (entrypoint `homelan` + rota
  `Host(192.168.18.254)` com basicAuth). Celulares com DNS do roteador/externo
  (ex. `94.140.14.14`, NXDOMAIN p/ `*.home.arpa`) entram sem trocar nada no
  aparelho. LAN-only via DOCKER-USER; sem HTTPS por IP (sniStrict + sem cert
  público — compromisso documentado, primário segue `https://home.home.arpa`).
  `HOMEPAGE_ALLOWED_HOSTS` inclui o IP com/sem porta. Validado com UA Android:
  401 sem auth, **200** com auth. Health 13/13 OK.

## [Corrigido] — 2026-10-10 — DoorIA: auditoria WebRTC com Chromium realtime + rebuild

- E2E em tempo real (Chromium 154 headless, sem virtual-time — que distorce
  timers/RTP): login→offer→answer HTTP 200 via `POST
  /api/v1/cameras/cam-totem-xpe/webrtc`, ICE `complete`, answer `sendonly`
  vídeo+áudio, `connected`, track vídeo `live`, frame **640×480** e pacotes
  RTP fluindo. RBAC reconfirmado (morador 4 câmeras, técnica 403, sociais
  placeholder 502).
- Correções (imagem `dooria-app:homolog` reconstruída via build canônico —
  Docker Hub voltou): sem CRLF duplo no offer; answer normalizado com CRLF
  final; sem resolução fabricada antes do primeiro frame; retry explícito
  ("Tentar vídeo real novamente") + cleanup das trilhas do gerador.
- Patch `0002-homelab-webrtc-live-player.patch` regenerado (14 arquivos,
  reverso confere). Limite documentado: offer sintético single-codec recebe
  `inactive` do go2rtc/pion (browsers reais OK).

## [Adicionado] — 2026-10-10 — DoorIA: câmeras de morador (RBAC CFTV) + usuário de teste

- `devSeed` passa a popular **5 câmeras** em `camera_devices`: totem XPE
  (`cam-totem-xpe`, integrada), 3 áreas sociais comuns (`cam-garagem-entrada`,
  `cam-hall-social`, `cam-salao-festas`) e 1 área técnica restrita
  (`cam-guarita-interna`).
- Usuário de teste `morador`/`(senha de teste histórica removida)` (unidade `101`, `u-101`) para
  validar o `PolicyEngine.ACESSAR_CAMERA`: morador vê **4** câmeras (totem +
  sociais), a técnica é filtrada (`GET /api/v1/cameras`) e devolve **403** no
  stream. Admin vê as 5. Validado fim-a-fim via API (login→listagem→stream).
- URLs RTSP das sociais são placeholders até haver stream go2rtc real
  (`GO2RTC_CAMERA_{GARAGEM,HALL,GOURMET}_URL`). Patch
  `0002-homelab-webrtc-live-player.patch` regenerado (14 arquivos).

## [Alterado] — 2026-10-10 — Homepage: tema estilo Grafana no modo escuro

- Fim do neon "matrix": fundo `#111217`, painéis `#1e1e24`, texto neutro,
  acento azul `#5794f2`, status `#73bf69/#ff9830/#f2495c`, sem brilho,
  scanlines ou monoespaçada (Inter/sistema). `blockHighlights` no
  `settings.yaml` acompanham.   Claro mantido. Verificado dark/light/mobile,
  overflow 0, sem erros.

## [Alterado] — 2026-10-09 — Homepage: pin por digest + botão Rotação no mobile

- v2.4.0 **é a release mais recente** do upstream (nada a atualizar);
  compose passa a fixar o digest (`sha256:643bd0be…`, conferido via pull no
  ghcr.io — registry do Docker Hub segue bloqueado).
- `#hp-rot-toggle` ("Rotação") cobria cards no mobile → ícone 38×38 abaixo
  de 768px (`custom.css`); overflow 0 em 390/768/1366, sem erros.
- **Layout denso**: `Câmeras`+`Portaria` lado a lado em ≥1280px; compactação
  em altura ≤800px (títulos, stats, sem descrições/rodapé). **Overflow 0 em
  1920×1080 e 1366×768** (era ~410px); mobile ~45% mais compacto.
  Doc `docs/services/homepage.md` sincronizado (digest, grupo Portaria).
- Observação em aberto: idioma do shell variou PT/EN entre execuções
  headless (mesma imagem+config); a reconfirmar num browser real pt-BR.

## [Verificado] — 2026-10-09 — DoorIA: backup restaura (restore-test OK) + PWA

- `restore-test.sh`: Fase 1 OK (dump armazenado restaura, esquema confere —
  213 colunas) e Fase 2 OK (round-trip fresco com contagem exata em 17
  relações). Somente leitura na origem; Postgres descartável removido.
- PWA: `manifest.webmanifest` servido com nome/ícones/tema corretos.

## [Corrigido] — 2026-10-09 — DoorIA: varredura de consistência (fetch global + último IP fixo)

- Varredura dos 29 `fetch('/api…')` crus: **sem defeito** — `main.tsx` instala
  `installFetchInterceptor()`, que injeta o Bearer em toda chamada `/api/`.
  Padrão mantido (sem churn).
- Cartão do totem em Dispositivos exibia `IP LAN 192.168.1.150` fixo → busca
  `xpeIp` em `/api/v1/xpe/config` (verificado `.98`, 0 erros). Patch 0002
  regenerado (13 arquivos).

## [Corrigido] — 2026-10-09 — DoorIA: responsividade (overflow zero em 360–1366px)

- Auditoria em 6 larguras media `overflowX` por tela: header estourava a
  página em 360–1024px (culpado único em todas). Corrigido com `min-w-0` +
  truncate, breadcrumb/h1 só ≥`sm`, labels dos botões só ≥1150px (ícones
  abaixo), gaps reduzidos. Re-medição: **overflow 0 nas 6 larguras × 3 telas**,
  sem erros. Patch 0002 regenerado (12 arquivos).

## [Corrigido] — 2026-10-09 — DoorIA: smoke test de interações (Testar RTSP com auth + IP do totem)

- Smoke test headless de 8 interações (modais Totem/QR/WebPhone, drawer MaIA,
  sub-abas, scan de rede, Testar RTSP, calculadora): **0 console errors,
  0 page errors, 0 respostas 4xx** após as correções.
- `POST /api/v1/discovery/test-stream` retornava **422 no XPE real** (DESCRIBE
  sem credenciais) → a rota injeta `XPE_RTSP_USERNAME/PASSWORD` do ambiente
  quando o IP é o `XPE_IP` (creds nunca vão ao frontend). Agora retorna
  `REAL_HARDWARE/STREAM_VALIDATED/H.264/18ms`.
- Modal do totem exibia `IP 192.168.1.150` fixo → prop `xpeIp` desde
  `systemStatus` (`.98`). Patch 0002 regenerado (11 arquivos).

## [Corrigido] — 2026-10-09 — DoorIA: auditoria visual (dados reais no lugar de placeholders dev)

- Auditoria em Chromium headless (desktop 1366×768 + mobile 390×844, token
  super_admin): **zero erros de console e zero 4xx**; vídeo IR real ao vivo
  no painel de Câmeras.
- Header exibia `XPE: 192.168.1.150` fixo → usa `systemStatus.xpe3115.ip`
  (`.98`); `system/status.localNetwork.ipRange` era `192.168.1.0/24` fixo no
  backend → lê `LOCAL_NET` (`.18.0/24`); badges da Engenharia/Discovery
  acompanham; badge do sidebar era `4 ao vivo` fixo → contagem real.
- `UnitManagementModule` e `CameraDiscoveryModule` usavam `fetch` sem Bearer
  (inconsistente com o app) → `apiFetch`; Moradores ganhou estado vazio;
  subnet do Discovery vem do backend. Seed demo do upstream (`u-101/102/
  201/202` + 2 moradores) aplicado — página vinha em branco.
- Patch 0002 regenerado (10 arquivos); imagem remontada offline; 13/13 healthy.

## [Adicionado] — 2026-10-09 — DoorIA: player de vídeo WebRTC real no painel (fim-a-fim validado)

- **Rota de sinalização** `POST /api/v1/cameras/:id/webrtc` no backend
  (proxy autenticado offer→answer ao go2rtc interno, com `PolicyEngine`;
  mídia UDP direta navegador→`:8555`) + **`WebRtcLivePlayer.tsx` real**
  (negociação via `apiFetch`, `video` nativo, fallback ao gerador sintético).
  Delta versionado em `patches/0002-homelab-webrtc-live-player.patch`.
- **`CameraDevice.streamId`** (+ `camera_devices.webrtc_stream_id`) mapeia a
  câmera ao `src` do go2rtc; seed de homologação `cam-totem-xpe` inserido
  (`camera_portaria`, `is_xpe_integrated=true`) — tabela vazia lista `[]`.
- **Correções raiz encontradas no caminho**: gerador go2rtc emitia
  `ffmpeg:<stream>#...` **autorreferente** (travava `AddConsumer` com `EOF`;
  entrada agora é a URL RTSP) e o backend fazia `.trim()` no SDP (o pion
  exige o **CRLF final** — normalizado para RFC 8866 no proxy).
- **E2E Chromium headless** (`https://portaria.home.arpa`): HTTP 200,
  `connected`, track de vídeo **640×480 `readyState=4`** com pacotes de
  áudio/vídeo fluindo. `preflight`: **22 OK, 1 WARN, 1 FAIL**; 13/13 healthy.
- Nota operacional: sem acesso ao Docker Hub nesta janela, a imagem
  `dooria-app:homolog` foi remontada **offline** sobre a anterior (mesmas
  deps de produção, só `dist/`+`db/` novos); `docker compose build` canônico
  continua válido (ver README §Delta local).

## [Adicionado] — 2026-10-09 — DoorIA: vídeo da portaria habilitado (RTSP do XPE resolvido)

- **RTSP do XPE 3115 IP (`.98`)** resolvido com as credenciais reais
  (`XPE_RTSP_USERNAME=admin` + `XPE_RTSP_PASSWORD`, em `secrets/dooria/app.env`,
  fora do Git). O device **ignora o path**: qualquer path autenticado retorna o
  mesmo SDP (**H.264 + PCMU/G.711**), então o caminho canônico é `/`.
- **Nome canônico de env do upstream**: `GO2RTC_CAMERA_PORTARIA_URL` (o app lê
  esse nome em `go2rtcConfigGenerator`/`productionValidator`); corrigido de
  `CAMERA_PORTARIA_URL` no `app.env` e nos docs. `CAMERA_PORTARIA_ENABLED=true`.
- `gen-go2rtc-config.sh` regerado; `dooria-go2rtc` recriado **healthy**;
  validação fim-a-fim por `GET /api/frame.jpeg?src=camera_portaria` → **JPEG**
  (auth + decode H.264 OK).
- `preflight.sh`: FAIL deixa de incluir a câmera (agora só `CONDO_*`); segue
  **22 OK, 1 WARN (SIP do XPE fechado), 1 FAIL (`CONDO_*`)**. 13/13 containers
  `healthy`.
- Nota: o app **não** grava `go2rtc.yaml` em runtime (`syncGo2rtcConfigFile` é
  definido mas não chamado) — o YAML montado pelo gerador é a fonte única.

## [Alterado] — 2026-10-09 — DoorIA: totem confirmado (`.98` = XPE 3115 IP) e modelo/caminho RTSP na detecção

- **Identificação definitiva**: o totem é o **XPE 3115 IP** em `192.168.18.98`
  (web `/fcgi/do?id=1` → `<title>XPE 3115 IP</title>`, `web_version=1.0.1.74`,
  `PLATFORMID=7 MODELID=220 OEMID=57`; MAC `48:51:cf:5a:4a:27`; ONVIF em `:80`
  com só `GetSystemDateAndTime` anônimo; RTSP `401` Basic realm "Easy RTSP").
  `.98` casa com `XPE_IP`. O `192.168.18.99` (MAC `80:8f:e8:c3:40:e4`) é o
  **gravador Intelbras CFTV (Dahua `37777`; RTSP `401 Digest`)**, já inventariado
  como BVR NVD 1308 — **não** é o totem.
- `detect-cameras.sh`/`.detect-cameras.py`: identifica o **modelo** via web
  (`/fcgi/do?id=1`) e marca hosts com `37777` como **NVR/DVR Dahua**; quando
  `XPE_RTSP_PASSWORD` está preenchida, resolve o **caminho RTSP** do interfone
  (DESCRIBE Basic sobre candidatos) e imprime `GO2RTC_CAMERA_PORTARIA_URL`.
- Docs: `docs/network/current-network.md` §CFTV, `stacks/dooria/README.md`
  §Câmeras/pendências e `GO-LIVE.md` Passo 2 atualizados (removida a ambiguidade
  `.98` vs `.99`).

## [Adicionado] — 2026-10-09 — DoorIA: infra e lógica de câmeras (detecção + configuração)

- `stacks/dooria/scripts/gen-go2rtc-config.sh` (+ `.gen-go2rtc.py`): gera o
  runtime do go2rtc a partir de `secrets/dooria/app.env`, replicando
  `src/config/go2rtcConfigGenerator.ts` (streams só para câmeras habilitadas com
  URL RTSP válida, **fail-fast**; `api.origin` restrito; candidatos ICE =
  `LOCAL_SERVER_IP`; `rtsp` interno `127.0.0.1:8554`; `camera_portaria` com
  áudio Opus). Saída em `secrets/dooria/go2rtc.yaml` (fora do Git). Corrige o
  bug do `${EXTERNAL_ADDRESS}` literal que existia no YAML montado.
- `stacks/dooria/scripts/detect-cameras.sh` (+ `.detect-cameras.py`): detecção
  RTSP/ONVIF/HTTP **sem credenciais** na LAN (OPTIONS RTSP, WS-Discovery,
  HTTP GET), cruzando com as câmeras do `app.env` e gerando
  `/opt/reports/camera-detect-*.txt`.
- `docker-compose.yml`: `dooria-go2rtc` passa a montar
  `/opt/docker/secrets/dooria/go2rtc.yaml`; `config/go2rtc/go2rtc.yaml` vira
  **template de referência**.
- `preflight.sh`: nova seção **7b** de detecção das câmeras do DoorIA (usa o
  detector, `--fast`); resultado **22 OK, 1 WARN, 1 FAIL**.
- Descoberta: RTSP `554` aberto em todas as 10 cams + totem (`.98`,
  `Easy Rtsp 1.0`); dispositivo Intelbras em `192.168.18.99` (web `Intelbras`,
  RTSP `401 Digest`) — depois confirmado como gravador CFTV (ver entrada acima).
- Docs: `stacks/dooria/README.md` §Câmeras, `GO-LIVE.md` Passo 2,
  `docs/network/current-network.md` §CFTV, `HOME-SERVER.md` §32.

## [Adicionado] — 2026-10-09 — Monitoração HTTP do painel DoorIA

- `monitoring/health-check.sh`: `http_check` agora aceita nível opcional
  (CRIT por padrão) e foi incluída a checagem
  `http_check portaria portaria.home.arpa / 200 WARN` — o painel passa a ser
  verificado via Traefik no `health-check` de 5 min (WARN durante homologação,
  como os containers `dooria-*`). Validado: `portaria -> 200` em
  `/opt/reports/health-current.txt`.
- `monitoring/README.md`: lista de nomes/serviços e tabela de alertas atualizadas
  (`service_portaria`; `service_<nome>` CRIT/WARN).

## [Adicionado] — 2026-10-09 — DoorIA: ACL de rede no Asterisk (ADR-028, defense-in-depth)

- `stacks/dooria/config/asterisk/asterisk-entrypoint.sh`: gera a seção
  `[acl-dooria-lan]` no `pjsip.conf` (`deny=0.0.0.0/0.0.0.0` + `permit` de
  `127.0.0.1`, `192.168.18.0/24` e `172.28.0.0/24`) e a referencia em
  `endpoint-template` (ramais 101/102/201) e `totem-xpe`. Registro/INVITE de
  fora dessas redes é descartado **antes** da autenticação, mesmo que uma porta
  seja exposta. Firewall do host **inalterado**.
- Validado: `dooria-asterisk` recriado (`healthy`); `pjsip show endpoint` mostra
  `acl: acl-dooria-lan` nos 4 endpoints; origem permitida → `401`; origem na
  rede `proxy` (172.18.x) → sem resposta. `smoke-test.sh` agora com checks de
  ACL/SIP: **23/23 OK**.
- Docs: **ADR-028** (status → Aceita; item 4 implementado),
  `stacks/dooria/GO-LIVE.md` §5, `stacks/dooria/README.md` §Segurança,
  `SECURITY.md`, `HOME-SERVER.md` §32, relatório `dooria-02`.

## [Correção] — 2026-10-09 — /etc/hosts sem `portaria.home.arpa` (card DoorIA abria em branco)

- Sintoma: ao clicar no card **DoorIA** da Homepage no console/quiosque
  (`kiosk.home.arpa`, TV), a página não abria. Causa: o host **não usa o
  Pi-hole** para resolver `.home.arpa`; o navegador do host e o Chromium do
  quiosque dependem de `/etc/hosts`, que listava `home`, `ha`, `esphome`,
  `nvr`, `pihole`, `uptime` — mas **não** `portaria.home.arpa`. O nome não
  resolvia (`ERR_NAME_NOT_RESOLVED`) → tela em branco.
- Correção: incluído `portaria.home.arpa` na linha `127.0.0.1 ...` de
  `/etc/hosts` (backup em `/root/dooria-hosts-20261009/hosts.bak`). Validação:
  `getent hosts portaria.home.arpa` → `127.0.0.1` e
  `curl -sk https://portaria.home.arpa/` → HTTP 200; renderização headless
  mostra a tela de login do DoorIA.
- Docs: `docs/network/current-network.md` (nomes do Pi-hole + resolução no
  host), `HOME-SERVER.md` §30 (novo bullet de resolução local), `RECOVERY.md`
  §8 (loop de diagnóstico inclui `portaria.home.arpa`).
- Cabe ao operador adicionar toda URL nova atrás do Traefik ao `/etc/hosts`,
  senão o quiosque abre em branco.

## [Adicionado] — 2026-10-09 — ADR-028: postura de firewall/exposição do DoorIA para produção

- `ARCHITECTURE-DECISIONS.md`: **ADR-028** — produção **LAN-only, sem WAN**;
  firewall do host inalterado (o `DOCKER-USER` já restringe à LAN); sem
  NAT/forward; sem pin de SIP/RTP por IP; **ACL no Asterisk** (`identify`/`acl`
  do `pjsip.conf`) como defense-in-depth (proposto); acesso remoto só via VPN
  (ADR futuro); go-live promove `dooria-*` de WARN→CRIT. **Proposta —
  aguardando autorização**; nenhuma regra/entrypoint alterado.
- `stacks/dooria/GO-LIVE.md` §Passo 5: verificação de firewall (de fora da LAN
  nada responde) + ACL proposta + promoção a CRIT.
- `SECURITY.md`: seção DoorIA e matriz de riscos apontam para o ADR-028.

## [Adicionado] — 2026-10-09 — Homepage: card do DoorIA no grupo "Portaria"

- `config/management/homepage/services.yaml`: novo grupo **Portaria** com o
  card **DoorIA** (`https://portaria.home.arpa`, ícone `mdi-doorbell-video`,
  `server/container: dooria-app`) e widget `customapi` em
  `http://dooria-app:3000/api/v1/health` (`status`, `database`). Homepage e
  `dooria-app` compartilham a rede `proxy`, então o widget alcança o app.
- `settings.yaml`: layout do grupo `Portaria` (row, 1 coluna,
  `mdi-doorbell-video`). Backup em
  `config/management/homepage/.bak/services.yaml.20261009-*`.
- Validado: homepage reiniciada `healthy`; `/api/services` serve o grupo
  **Portaria**/card **DoorIA**; sem erros de YAML no log.
- Docs: `SERVICES.md` §Homepage e `HOME-SERVER.md` §30.

## [Corrigido] — 2026-10-09 — DoorIA: `restore-test.sh` com semântica correta (2 fases)

- O teste comparava o dump armazenado com o banco **vivo**: como o banco é
  escrito (ex.: `audit_logs`), divergia por **staleness** e dava falso FAIL.
- Agora: **Fase 1** restaura o dump armazenado e compara o **esquema**
  (tabelas + colunas/tipos); diferença de contagem vira `INFO`. **Fase 2**
  faz um dump **fresco**, restaura e compara **contagem exata** com a origem —
  divergência aí é FALHA real de fidelidade.
- Revalidado: Fase 1 OK (213 colunas), Fase 2 OK (17 relações idênticas),
  `rc=0`; casos negativos (dump corrompido / ausente / fase única) `rc != 0`;
  nenhum container residual.

## [Adicionado] — 2026-10-09 — DoorIA: patch do delta do clone (`server.ts`) versionado

- `stacks/dooria/patches/0001-homelab-serve-spa-static.patch` captura o único
  delta local do clone `/opt/dooria` (commit pinado `68c155a`) — flags
  `SERVE_SPA=static` e `VITE_ALLOWED_HOSTS`. Antes, o delta existia só no clone
  (fora do Git); agora é **reproduzível** num re-clone.
- Validado: `git apply --check` aplica limpo sobre `68c155a` (worktree
  descartável). Instruções de aplicação em `stacks/dooria/README.md`.

## [Endurecido] — 2026-10-09 — DoorIA: app e go2rtc como usuário não-root

- `dooria-app` → `user: 1000:1000` (`node`); `dooria-go2rtc` → `user:
  65534:65534` (`nobody`). Ambos já eram `read_only` + `cap_drop: ALL`, então a
  camada da imagem já não era gravável; agora também **não são root**. O
  `dooria-asterisk` permanece root (gera `pjsip.conf`/`manager.conf` em
  `/etc/asterisk` no start).
- Validado: app `id=uid=1000(node)` e go2rtc `uid=65534(nobody)`, ambos
  `healthy`; `/health/ready` ok; smoke test **17/17**; API go2rtc responde.
  Docs: stack README §Segurança, `SECURITY.md`, ADR-027.

## [Adicionado] — 2026-10-09 — Monitoramento: DoorIA observado (WARN) no health-check

- `monitoring/health-check.sh`: nova lista `CONTAINERS_WARN` com os 4
  `dooria-*` — verificados como **WARN** (aparecem no relatório, **não**
  paginam) enquanto o stack é homologação (ADR-027). Loop de containers
  refatorado em `check_container SEV NAME`; `EXPECTED` agora conta base + DoorIA.
- Validado: `health-check.sh` lista os 4 como `OK` (4/4 healthy) e os únicos
  alertas seguem sendo o load5 CRIT pré-existente (LightNVR); `test-alerts.sh`
  **8/8 PASS**. Docs: `monitoring/README.md`.

## [Endurecido] — 2026-10-09 — DoorIA: read_only, tmpfs e limites de CPU/processos

- **`read_only: true`** em `dooria-postgres` (tmpfs `/run/postgresql`,`/tmp`),
  `dooria-app` e `dooria-go2rtc` (tmpfs `/tmp`). O `dooria-asterisk` fica de
  fora: gera `pjsip.conf`/`manager.conf` em `/etc/asterisk` no start.
- **`pids_limit`** (256/128) e **`cpus`** (1.0/0.5) nos quatro (mitiga fork-bomb
  e saturação de CPU num host já carregado). Logs já limitados pelo
  `daemon.json` global (10 MB × 3).
- Validado: `docker compose config` OK, 4/4 `healthy`, `/health/ready`
  (`postgresql/asterisk/ami/configuration` ok) e smoke test **17/17**. Backup do
  compose em `/root/dooria-hardening2-20261009/`. Docs: stack README §Segurança,
  `SECURITY.md`, ADR-027.

## [Adicionado] — 2026-10-09 — DoorIA: teste de restauração do dump (backup testado)

- **`stacks/dooria/scripts/restore-test.sh`**: restaura o dump mais recente num
  Postgres **descartável** (mesma imagem do `dooria-postgres`, `--network none`,
  auth `trust`, sem senha persistida), com `pg_restore --exit-on-error
  --no-owner --no-acl`; compara **tabelas** (`public`) e **contagem exata de
  linhas** com a origem (somente leitura). Derruba o descartável sempre (trap) e
  retorna `!= 0` em qualquer divergência. `wait` robusto (query real + retry em
  erro de startup do entrypoint). Variáveis `DRT_*` para teste.
- **Resultado**: dump atual restaura — **17 tabelas / contagens idênticas**.
  Casos negativos validados (dump corrompido e ausência de dump → `rc != 0`;
  nenhum container residual).
- **Docs**: `stacks/dooria/README.md` (§Diagnóstico, §Backup), `GO-LIVE.md`
  (aceitação, passo 7), `backups/README.md`, `README-DOCUMENTATION.md`.

## [Adicionado] — 2026-10-09 — DoorIA: backup consistente do Postgres (pg_dump + restic)

- **Problema**: o novo Postgres do DoorIA só era copiado como data dir ativo
  (torn-read risk) — sem snapshot consistente.
- **`stacks/dooria/scripts/db-snapshot.sh`**: dump lógico `pg_dump -Fc` via
  socket local do container `dooria-postgres`, validado (magic `PGDMP` +
  `pg_restore -l`), `chmod 600`, publicação atômica, retenção local 3 e stamp de
  sucesso (`…/monitoring/state/dooria-db-snapshot-last`). Falha → `exit != 0`
  sem stamp. Variáveis `DDS_*` para testes.
- **systemd**: `dooria-db-snapshot.service`/`.timer` (diário **05:33**, entre o
  LightNVR 05:29 e o restic 05:37), versionadas em `systemd/` e **instaladas**
  (`/var/backups/dooria` 700 + log pré-criados por causa do sandbox).
- **restic**: `/var/backups/dooria` adicionado às fontes e
  `/opt/docker/data/dooria/postgres/` às exclusões
  (`scripts/restic-backup-common.sh`). Validado com `restic backup --dry-run`:
  o dump entra e o data dir ativo fica de fora.
- **Docs**: `systemd/README.md`, `backups/README.md`, `INVENTORY.md` (timers),
  `AGENTS.md`, `HOME-SERVER.md` §32, ADR-027, `stacks/dooria/README.md`
  (backup/restore).

## [Adicionado/Endurecido] — 2026-10-09 — DoorIA: hardening dos containers + runbook de go-live

- **Hardening**: os 4 containers `dooria-*` passam a aplicar `cap_drop: ALL`
  (além de `no-new-privileges:true`), com `cap_add` mínimas **testadas**:
  `dooria-postgres` → `CHOWN`/`DAC_OVERRIDE`/`FOWNER`/`SETGID`/`SETUID`
  (entrypoint oficial chown/gosu); `dooria-asterisk` → `DAC_OVERRIDE`
  (`/etc/asterisk` é do uid 1000 e os `.conf` são gerados em runtime);
  `dooria-app` e `dooria-go2rtc` → nenhuma. Validado: 4/4 `healthy`, restart do
  Postgres OK e `smoke-test.sh` 17/17. Backup do compose em
  `/root/dooria-capdrop-20261009/`.
- **Runbook**: `stacks/dooria/GO-LIVE.md` — passo a passo (habilitar SIP no
  XPE-3115-IP e registrar `xpe3115`; preencher `CONDO_*`/`XPE_RTSP_PASSWORD`;
  dry-run do validador; `NODE_ENV=production`/`HARDWARE_MODE=real`; firewall;
  aceitação fim a fim; rollback).
- **Diagnóstico**: `preflight.sh` passa a rodar o validador de produção de forma
  isolada (`--network none` + entrypoint sobrescrito) — nunca sobe serviço nem
  toca o banco; `smoke-test.sh` com `--http1.1`/`Connection: close` (evita falso
  `000`). Resultado: **21 OK, 1 WARN (SIP do XPE fechado), 1 FAIL** (`CONDO_CNPJ`/
  `CONDO_STATE`).
- **Docs**: `SECURITY.md` (DoorIA endurecido), `INVENTORY.md`, `ARCHITECTURE-DECISIONS.md`
  (ADR-027), `stacks/dooria/README.md` (seção Segurança), `README-DOCUMENTATION.md`
  (índice: `GO-LIVE.md` + `scripts/`) e `monitoring/README.md` (verificação do
  DoorIA é manual; **sem timer** de propósito — o `preflight` sobe container
  efêmero sob demanda).

## [Adicionado] — 2026-10-09 — DoorIA: scripts de smoke test e preflight (homologação)

- **Contexto**: análise sênior do stack DoorIA na branch
  `feat/dooria-integration` — padronizar validação funcional e de prontidão.
- **`stacks/dooria/scripts/smoke-test.sh`**: 17 checagens funcionais (modo
  `simulated`): login `super_admin`, 11 GETs autenticados, DTMF `*07` (`202`) e
  inválido (`400`), trigger de portão/relé (`202`) e `401` sem auth. Não imprime
  segredos; retorna `!= 0` em falha. **Resultado: 17/17 OK.**
- **`stacks/dooria/scripts/preflight.sh`**: prontidão para go-live — segredos
  (modo 600), 4 containers `healthy`, DNS + Traefik, `/health/ready` +
  dependências, PJSIP (`transport-udp`, `totem-xpe`), portas publicadas,
  **validador de produção em dry-run** (`docker run` efêmero, não sobe serviço),
  alcance do XPE (ping/RTSP/SIP) e firewall. **Resultado: 21 OK, 1 WARN, 1 FAIL.**
- **Gaps confirmados** (não bloqueiam a homologação): `productionValidator`
  strict reprova `CONDO_CNPJ` (14 dígitos válidos) e `CONDO_STATE` (UF); WARN =
  SIP do XPE (`.98:5060`) fechado — intervenção física.
- **Doc**: seção "Diagnóstico automatizado" em `stacks/dooria/README.md`.

## [Adicionado] — 2026-10-09 — DoorIA (Enlace-DoorIA) integrado ao Home Lab (stack isolada, homologação)

- **Contexto**: integração do DoorIA (`github.com/sevillacond/DoorIA`, commit
  `68c155a`) ao Home Lab, seguindo `/tmp/dooria01.txt`. Auditoria read-only em
  `/opt/reports/dooria-01-auditoria-fase1-3.md`.
- **Branch**: `feat/dooria-integration` (não mergeada na `main`).
- **Stack**: `stacks/dooria/` — 4 containers (`dooria-postgres`, `dooria-app`,
  `dooria-asterisk`, `dooria-go2rtc`), rede dedicada `dooria-net` `172.28.0.0/24`
  + rede `proxy`. Painel exposto **só** via Traefik em `https://portaria.home.arpa`
  (sem `ports` no app). Imagens fixadas por digest.
- **Sem `network_mode: host`**: Asterisk em bridge publica apenas `5060/udp`,
  faixa RTP `10000-10100/udp` e `8089/tcp` (WSS); go2rtc publica `8555/tcp+udp`.
  AMI 5038 restrito à rede `dooria-net`. `local_net` corrigido para
  `192.168.18.0/24`; `external_media_address=192.168.18.254`.
- **Segredos fora do Git**: `secrets/dooria/app.env` (600, `secrets/` ignorado).
  `pjsip.conf`/`manager.conf` são gerados em runtime pelo entrypoint (as senhas
  hardcodadas do upstream **não** foram trazidas). Nada versionado.
- **Mudança local no source** (`/opt/dooria`): `server.ts` ganhou
  `SERVE_SPA=static` (serve o build `dist/` sem depender do Vite dev server) e
  `VITE_ALLOWED_HOSTS` (host do proxy). Alternativa a rodar em modo produção,
  que exigiria dados reais de condomínio inexistentes hoje.
- **DNS**: `portaria.home.arpa` adicionado em `pihole.toml` (`[dns] hosts`) e
  espelhado em `data/pihole/dnsmasq/99-local.conf`.
- **Perfil**: `NODE_ENV=development`, `DEPLOY_TARGET=homolog`,
  `HARDWARE_MODE=simulated`. **Não** é go-live de produção.
- **Validação**: 13/13 containers `healthy`; `/api/v1/health/ready` →
  `postgresql=ok, asterisk=ok, ami=ok`; login `super_admin` OK (interno e via
  Traefik); rotas existentes (nvr/ha/traefik/homepage/uptime) intactas. Footprint
  do DoorIA ~90 MiB RAM e ~1% CPU (a carga CRIT do host é do LightNVR).
- **Pendências (exigem intervenção física/autorização)**: habilitar SIP no XPE
  3115 IP (`.98`, porta 5060 fechada), preencher `CONDO_*` e `XPE_RTSP_PASSWORD`
  reais, e testar chamada do totem + áudio bidirecional + DTMF `*07`/`*08`.
- **Backup/rollback**: `pihole.toml` salvo em `/root/dooria-20261009/`;
  reversão = `docker compose -f stacks/dooria/docker-compose.yml down` +
  remover `portaria.home.arpa` + `git checkout main`.
- **Docs**: `stacks/dooria/README.md`, `HOME-SERVER.md` §32,
  `SERVICES.md`, `INVENTORY.md`, `docs/services/inventory.md`,
  `DEPENDENCIES.md`, `SECURITY.md`, `ARCHITECTURE-DECISIONS.md` (ADR-027),
  `AGENTS.md`, `README-DOCUMENTATION.md` e
  `/opt/reports/dooria-01-auditoria-fase1-3.md`.

## [Corrigido] — 2026-10-08 — LightNVR: áudio desativado nas câmeras (intermitência em cam-08/09/10)

- **Sintoma**: câmeras voltaram a ficar intermitentes no LightNVR.
- **Diagnóstico**: `streams.record_audio=1` em **cam-08 (`.22`), cam-09 (`.26`) e
  cam-10 (`.10`)** — mas **nenhuma** câmera tem áudio real. Isso fazia o go2rtc
  criar uma fonte ffmpeg de áudio (`#audio=aac#audio=opus`) que falhava em loop:
  `codecs not matched: video:H264 => audio:ANY`, deixando **essas 3 streams**
  instáveis. As outras 7 (`record_audio=0`) não emitiam o erro; a cam-01 já
  havia sido corrigida isoladamente em 2026-10-08, mas não as demais.
- **Evidência**: último `codecs not matched` por câmera — cam-01 `19:03`,
  cam-08 `20:36`, cam-09 `20:19`, cam-10 `20:03` (antes do restart).
- **Correção**: `UPDATE streams SET record_audio=0` (ids 9, 10, 11) +
  `docker stop/start lightnvr` (regenera o `go2rtc.yaml` **sem** fontes de áudio).
- **Validação**: após o restart (20:56) — **zero** `codecs not matched`; 10/10
  streams com vídeo; 10/10 gravando; 9/9 containers `healthy`. Contribuição
  secundária: `load5` elevado (kiosk/go2rtc) agrava timeouts na rotação de
  segmento, mas os segmentos se recuperam via retry.
- **Backup/rollback**: `/root/lightnvr-audio-20261008/` (DB, `go2rtc.yaml`,
  `lightnvr.ini`).
- **Docs**: `HOME-SERVER.md` §10.

## [Documentado] — 2026-10-08 — interfone Intelbras XPE-3115-IP (.98): inventário (sem integração)

- **Contexto**: equipamento adicional na LAN — o interfone/porteiro
  **Intelbras XPE-3115-IP** (`192.168.18.98`, fw `220.57.1.231`, SN `220.0`,
  HW `4851CF5A4A27`) — autônomo, como o BVR NVD 1308.
- **Reconhecimento (somente leitura)**: portas 80 (`EasyHttpServer`; UI
  redireciona para `/fcgi/do?id=1`), 443 (`lighttpd/1.4.59`) e 554
  (`Easy Rtsp 1.0`); 8080 → 404.
- **RTSP**: um **único stream fixo** (ignora o path), auth **Basic** (realm
  `Easy RTSP`); base `rtsp://<host>:554/live/ch00_0/`; vídeo **H.264 Main
  640×480 @ 20 fps** + áudio **PCMU/G.711 8 kHz mono** (2 tracks).
- **ONVIF**: `/onvif/device_service` responde; `GetDeviceInformation` funciona
  **sem** auth, mas `GetProfiles`/`GetStreamUri` exigem WS-Security e retornam
  `NotAuthorized`. **Não** expõe snapshot por HTTP (404/401).
- **Decisão**: **apenas documentar** (não integrar ao LightNVR nem ao Home
  Assistant nesta etapa). Nenhuma credencial em arquivo/log.
- **Docs**: `HOME-SERVER.md` §10 (subseção do interfone).

## [Documentado] — 2026-10-08 — câmeras: nenhum firmware novo aplicável (piloto bloqueado)

- **Objetivo**: atualizar o firmware das 10 câmeras e validar a exibição nos
  dois NVRs. **Inventário**: R6 `DS-2CD2142FWD-IS` (`.13 .18 .22`) em
  **V5.5.82 build 190909** (EOL — última publicada); G0E `DS-2CD1323G0E-I`
  (`.12 .14 .15 .17 .19 .26`) em **V5.5.84 build 210104**; Axis `P1435-LE`
  (`.10`) em **9.80.132** (Nov/2025, LTS recente).
- **Piloto (cam-09 `.26` "Piscina", somente no LightNVR)**: a Hikvision publica
  `V5.7.x` para o modelo G0E, mas a aplicação via
  `PUT /ISAPI/System/updateFirmware` foi rejeitada com **`badDevType`**
  (`0x60000010`, "device type mismatch") **tanto** com a imagem **oficial**
  (`V5.7.21_240422`, CDN `assets.hikvision.com`) **quanto** com um espelho de
  terceiros — logo a causa **não** é a fonte, e sim a **revisão de hardware**
  (unit fabricado em 2020; datasheet lista `DS-2CD1323G0E-I(...)(C)`).
- **Segurança/efeito**: a rejeição ocorre **antes de gravar** — nada foi escrito;
  a cam-09 permaneceu em V5.5.84, snapshot HTTP 200 e gravação normal no
  LightNVR. **Nenhuma alteração no sistema.**
- **Conclusão**: as G0E já rodam o firmware mais recente aplicável ao seu
  hardware; as R6 estão em EOL; a Axis já é recente. **Não há upgrade viável.**
- **Backup/logs**: `/root/firmware-cameras-20261008/` — backup ISAPI da cam-09,
  logs das duas tentativas, firmware oficial + release note e `FINDINGS.txt`.
- **Docs**: `HOME-SERVER.md` §10 (subseção "Firmware das câmeras").

## [Corrigido] — 2026-10-08 — BVR Intelbras NVD 1308: canal 3 (.13) reabilitado

- **Contexto**: há um **BVR Intelbras NVD 1308** (`192.168.18.99`, web 3.2.7 /
  fw `4.000.00IB001.0`) na LAN que grava as mesmas câmeras como dispositivos
  remotos **ONVIF** — equipamento autônomo, fora do escopo do repositório.
- **Sintoma**: a câmera `.13` (canal 3, "Cam_Rua_Aveniida") não exibia no BVR.
- **Diagnóstico**: o canal estava com **`Enable=false`** e `DeviceType` vazio no
  `RemoteDevice` (os demais canais — inclusive `.17` no ch8 — estavam OK). O
  ONVIF do `.13` responde normalmente (POST `GetSystemDateAndTime` → 200), logo
  era config do BVR.
- **Correção**: API Dahua do BVR — login `POST /RPC2_Login`
  (`global.login`/`encryption=Default`, MD5 2 estágios) + `POST /RPC2`;
  `configManager.setConfig {name:"RemoteDevice"}` ligando o canal 3. O BVR
  reconectou e re-identificou (`DS-2CD2142FWD-IS`).
- **Validação**: os **8 canais** do BVR voltaram a servir RTSP 1080p
  (`rtsp://…:554/cam/realmonitor?channel=N&subtype=0`).
- **Docs**: `HOME-SERVER.md` §10 (subseção do BVR). Nenhuma credencial em
  arquivo/log.

## [Corrigido] — 2026-10-08 — câmeras: SVC/SmartCodec e áudio (intermitência)

- **Sintoma**: cam-01 (`.13`), cam-04 (`.17`) e cam-05 (`.18`) exibiam a imagem
  de forma intermitente no Live View.
- **Diagnóstico**: as câmeras com **SVC habilitado** (`.13`, `.18`, `.22` — as
  três `DS-2CD2142FWD-IS`, fw `V5.5.82`) divergiam das demais; SVC/scalable é
  fonte conhecida de incompatibilidade com clientes RTSP de terceiros. O
  **go2rtc** registrava, só para a cam-01, um fluxo contínuo de
  `codecs not matched: video:H264 => audio:ANY` (**535** ocorrências/dia vs.
  0–45 nas boas), causado por `record_audio=1` no LightNVR **sem** áudio
  habilitado na câmera (`<Audio><enabled>false>`). Sem perda de pacotes (0% em
  todas) e sem reboots (uptime ~21,8 dias). A cam-04 (`.17`) **não** tinha
  anomalia de config (idêntica à boa `.15`) nem erro nos logs.
- **Aplicado (ISAPI `PUT /ISAPI/Streaming/channels/{101,102}`)**:
  - `SVC` → `false` na cam-01 (`.13`), cam-05 (`.18`) e cam-08 (`.22`);
    `SmartCodec` → `false` na cam-08. Todas `statusCode OK`; a cam-08 respondeu
    **Reboot Required** (HTTPS+digest) e foi **reiniciada** (~42 s, OK).
  - **LightNVR**: `record_audio` → **0** na cam-01 (a câmera não tem áudio
    ativo) — `go2rtc.yaml` regenerado **sem** a fonte ffmpeg de áudio.
- **Rollback**: XMLs originais por canal em `/root/cameras-svc-20261008/`
  (re-PUT via ISAPI; cam-08 com `--digest`).
- **Validação**: **10/10 câmeras gravando**; frames 1920x1080; monitor RTSP de
  **100 s** em sub+main de `.13/.17/.18/.15` → **0 erros de conexão**;
  containers 9/9 `healthy`. A intermitência de `.17`/`.18` **não reproduziu**;
  hipótese residual: física/cliente (não confirmável via host).
- **Docs**: `stacks/lightnvr/README.md`.

## [Alterado] — 2026-10-08 — câmeras: bitrate/fps reduzidos (1080p mantido)

- **Objetivo**: maior tempo de gravação, menor carga de rede/CPU e menor
  latência de tempo real, **sem** reduzir resolução (mantido 1080p/H.264).
  A grade do kiosk já usa o substream (640x360); o 1080p é a gravação/fullscreen.
- **Aplicado (9 Hikvision, canal 101)** por ISAPI
  `PUT /ISAPI/Streaming/channels/101`: `constantBitRate` 4096 → **2048** kbps
  (CBR) e `maxFrameRate` 3000 → **1500** (15 fps); `GovLength=30` e
  `H264Profile=Main` inalterados; resolução 1920x1080 mantida. Todas
  responderam `statusCode=1 OK`. cam-08 (`.22`) exigiu **digest**
  (`curl --digest`); cam-01/08/19/26 respondem apenas em **HTTPS**.
  (O `403` documentado antes era só no **substream**/canal 102; o canal 101
  aceita escrita.)
- **Não alterado**: **cam-10** (Axis, `.10`) — a API (`param.cgi`) **não expõe**
  bitrate/fps do H.264 (só `Image.I0.Appearance.Resolution`, e o bitrate é ABR);
  já é a mais leve (~2,9 Mbps @ ~21 fps). Reduzir exigiria stream profile ou
  baixar a resolução (não feito).
- **Medido (ffmpeg no container, 2026-10-08)**: Hikvision ~4 Mbps/30 fps →
  **~2,1 Mbps/15 fps**; ~16 GB/h → ~8 GB/h (retenção de 1 dia ≈ dobra o tempo).
- **Rollback**: XMLs originais do canal 101 em
  `/root/cameras-bitrate-20261008/ch101_<ip>.xml` (re-PUT via ISAPI; cam-08 com
  `--digest`).
- **Validação**: 9/9 containers `healthy`; **10/10 câmeras gravando** (segmentos
  frescos no `health-check`); `go2rtc` sem erros de producer. O `CRIT load5`
  do health-check é a carga da sessão de admin (pré-existente).
- **Docs**: `stacks/lightnvr/README.md`.

## [Limpeza] — 2026-10-08 — cache do kiosk e error.log do Uptime Kuma

- **Kiosk (Chromium)**: o cache de disco (`~/.cache/chromium-kiosk/Default/Cache`)
  chegou a **1,6 GB** (vídeo HLS na grade do NVR; o launcher limpava só a
  sessão, não o cache). Corrigido na origem: `--disk-cache-size=67108864`
  (64 MiB) e `--media-cache-size=134217728` (128 MiB) em
  `host/bin/homelab-kiosk` (deploy em `/usr/local/bin/homelab-kiosk`, 755,
  `cmp` OK). Cache limpo: 1,6 GB → 31 MB. Flags aplicadas com o **restart do
  kiosk** (2026-10-08 ~18:37; Chromium voltou em `kiosk.home.arpa`).
- **Uptime Kuma**: `data/management/uptime-kuma/error.log` em **140 MB**, com o
  mesmo `SQLITE_CONSTRAINT` em `stat_minutely` repetido ~215 mil vezes (parou em
  2026-10-07 15:42). Truncado e passou a ser rotacionado por
  `/etc/logrotate.d/uptime-kuma` (`size 20M`, mantém 3, `copytruncate`).
- **Docs**: `SERVICES.md` (§Console local, §Uptime Kuma).
- **Órfãos extras**: removido `/linux-x64-deb` (189 MB) — instalador do
  `opencode` v2.0.22 baixado na instalação e nunca limpo (não instalado via
  dpkg nem referenciado; o `opencode` roda de `/root/.opencode/bin`) — e os
  artefatos soltos na raiz `/install.sh`, `/install.sh.save`, `/timeA.txt` e
  `/timeB.txt` (saídas de erro de `/usr/bin/time` inexistente e sobras de
  heredoc/backup de editor, sem referência).
- **Validação**: `sh -n` OK; deploy idêntico; 9/9 `healthy`.

## [Limpeza] — 2026-10-08 — faxina de duplicatas, órfãos e backups obsoletos

- **Objetivo**: remover arquivos temporários, caches e backups/rollbacks
  antigos sem quebrar nenhuma dependência viva. Docker **já estava limpo**
  (0 volumes órfãos, 0 imagens dangling, 9/9 containers ativos; `lightnvr:latest`
  e `:0.42.9` são a **mesma** imagem) — nada de `docker prune`.
- **Removidos (~0,7 GB)**:
  - Sistema: `apt-get clean` (365 MB), `journalctl --vacuum-size=50M` (80 MB),
    `/var/log/installer` (15 MB).
  - `/tmp`: `screen_kiosk.png` e 2 temporários fora de uso.
  - LightNVR: 3 backups manuais obsoletos (`lightnvr.db.bak-{cam02,layout,review}`,
    168 MB). **Mantidos** o `lightnvr.db.bak` (caminho de backup do próprio app,
    `backup_interval_minutes=0`) e `lightnvr.db.backups/` (gerenciado pelo app).
  - `config/management/homepage/services.yaml.bak.1791240434` (sem referência).
    **Mantido** `config/management/homepage/.bak/` (rollback citado em `SERVICES.md`).
  - Rollbacks antigos em `/root/` (2026-10-03/05/06): `devsdx-docs-cleanup`,
    `homepage-premium`, `kuma-db-backup`, `lightnvr-guard-unit-fix`,
    `lightnvr-upgrade`, `pw-rotation-backup`, `traefik-upgrade`,
    `lightnvr-go2rtc-route`, `lightnvr-obsolete-config`, `routeros-dns-clean`,
    `routeros-dns-dual`, `lightnvr-retention-20261005`,
    `initrd-pre-keyless-20261006-010208.img` e os `homelab-kiosk.bak*`; mais os
    one-offs `fluxbox-bak`, `relatorio-auditoria-…20261002`, `painel-harness.js`,
    `docker-setup-ok.txt`, `compose.yaml.bak-kiosk`, `install.sh`.
- **Preservados (dependência/uso vivo)**: `/root/net-254-backup-20261003`
  (usado por `host/sbin/net-{apply,rollback}-254.sh`), `traefik-pass-backup-20261008`
  (única cópia da credencial do painel), `lightnvr-webrtc-fix-20261008`,
  credenciais `/root/.ha-owner-pass` e `/root/.kuma-admin-pass`, e os backups
  gerenciados (`backups/system`, `/var/backups/lightnvr`).
- **Docs vivas ajustadas** (referências a caminhos removidos): `HOME-SERVER.md`,
  `SERVICES.md`, `SECURITY.md`, `stacks/lightnvr/README.md`,
  `stacks/lightnvr/docker-compose.yml`. As entradas **históricas** abaixo que
  citam `/root/<…>-2026100{3,5,6}/` referem-se a backups **já removidos** nesta
  faxina.
- **Não feito**: remover o kernel `6.12.107` (exige `apt autoremove`, proibido
  pela Etapa 19); kernel atual `6.12.111`.
- **Validação**: 9/9 containers `healthy`; `health-check` só com o WARN de
  `load5` (sessão de admin); `lightnvr.db` intacto e em escrita.

## [Traefik] — 2026-10-08 — rotação de logs (access.log a 1,3 GB sem rotação)

- **Diagnóstico**: o `access.log` do Traefik (`/opt/docker/logs/traefik`)
  chegou a **1,3 GB** (cresce a cada requisição, sobretudo HLS do NVR) e **não**
  havia `/etc/logrotate.d/traefik` — só lightnvr e homeassistant eram cobertos.
  Risco de encher a raiz em semanas.
- **Mudança**: criado `/etc/logrotate.d/traefik` para
  `/opt/docker/logs/traefik/*.log` (`daily`, `size 20M`, `rotate 7`,
  `compress`, `copytruncate`); forçada uma rotação para recuperar espaço.
- **Validação**: `logrotate --debug` OK; após `-f`, `access.log` 1,3 GB →
  `access.log.1.gz` (91 MB) + `access.log` zerado e voltando a crescer;
  `traefik.log` idem; disco 18% → 16%; container `healthy`.
- **Rollback**: remover `/etc/logrotate.d/traefik` (não altera o Traefik).

## [Console kiosk] — 2026-10-08 — tela sempre ligada (sem DPMS/descanso)

- **Pedido**: a TV/console não deve entrar em descanso/proteção de tela.
- **Causa**: `~/.fluxbox/startup` (Etapa 29/30) fazia `xset dpms 0 0 900`,
  ligando o DPMS com Off em 15 min (`xset q` → `Off: 900`, `DPMS is Enabled`).
  O descanso de tela do X já estava off (`timeout 0`); o apagamento vinha do DPMS.
- **Mudança**: `host/kiosk/fluxbox-startup` (e a cópia instalada) passa a
  `xset s off; xset s noblank; xset dpms 0 0 0; xset -dpms` → `xset q` mostra
  `prefer blanking: no`, `Off: 0`, `DPMS is Disabled`. Aplicado ao vivo na
  sessão atual (sem reiniciar o X). logind já era `IdleAction=ignore`;
  `consoleblank=0`.
- **Validação**: `xset q` com DPMS desabilitado; kiosk segue exibindo a Homepage.
- **Rollback**: reverter as linhas do `xset` em `~/.fluxbox/startup` e
  reaplicar (`xset dpms 0 0 900`).
- **Extra**: `host/README.md` corrige o modo do `fluxbox-startup` (755; o loop
  de instalação usava 644 para todos os arquivos do Fluxbox).

## [Segurança — painel Traefik] — 2026-10-08 — credencial só como hash (Etapa 34)

- **Diagnóstico**: o painel `traefik.homelab.local` (BasicAuth `traefik-auth`)
  já dependia só do hash bcrypt
  (`configs/traefik/dynamic/traefik-auth.htpasswd`), mas havia o segredo **em
  claro** em `secrets/traefik/traefik_pass.txt` (600). O único consumidor de
  código era o harness versionado `stacks/traefik/painel/test-render.js`, que o
  lia por caminho absoluto fixo.
- **Mudança**: `test-render.js` passa a obter a credencial do ambiente
  (`TRF_USER`, `TRF_PASS`) e aborta (rc 2) se `TRF_PASS` faltar — sem caminho de
  segredo no código versionado. Removido `secrets/traefik/traefik_pass.txt`.
  Não altera o Traefik (já usava o hash) nem firewall/rotas; decisão em
  **ADR-026**.
- **Validação**: harness OK com `TRF_PASS` (backup) → `app.js OK em todas as
  vistas`; `node --check` OK; painel sem credencial → `401`, com credencial →
  `200` (painel e `/api/overview`).
- **Backup/rollback**: `/root/traefik-pass-backup-20261008/traefik_pass.txt`
  (0600); restaurar o arquivo + reverter o harness (a autenticação **não**
  depende do arquivo).
- **Custo**: a senha do painel passa a existir só como hash; esquecê-la exige
  regenerar o htpasswd.

## [NVR — Live View] — 2026-10-08 — WebRTC desabilitado (tiles sem imagem)

- **Diagnóstico**: no Live View as tiles podiam ficar **pretas** porque a UI
  (`default_playback_transport = auto`) escolhia **WebRTC**, cuja mídia (UDP
  8555) **não tem caminho na LAN**: o `go2rtc.yaml` anuncia
  `candidates: ["*:8555", "stun:..."]`, mas `*:8555` dentro do container =
  IP Docker `172.18.0.4`, e o UDP 8555 **não é publicado** no host
  (`docker port lightnvr` vazio; nada em `ss -lunp :8555`). MSE/HLS funcionam
  (vão por HTTPS via Traefik `/go2rtc`→1984) — confirmado em
  `/go2rtc/api/streams` (clientes LAN rodando em MSE/HLS; só um cliente WAN em
  WebRTC).
- **Mudança**: `webrtc_disabled = true` no `[web]` do `lightnvr.ini`
  (gitignored, em `data/`) → a UI usa **MSE/HLS** via Traefik. Não toca
  firewall/rotas (sem ADR). `docker compose config -q` OK; `docker restart
  lightnvr` → `healthy`.
- **Validação**: kiosk/LAN consumindo MSE/HLS (0 WebRTC); tela com conteúdo.
- **Backup/rollback**: `/root/lightnvr-webrtc-fix-20261008/lightnvr.ini.bak`;
  reverter para `webrtc_disabled = false` + `docker restart lightnvr`.
- **Custo**: o WebRTC deixa de ser oferecido (o `/go2rtc/*` já é restrito à LAN
  pelo `nvr-go2rtc-origin`). Reabilitá-lo na LAN exigiria publicar `8555/udp` e
  pôr o IP da LAN nos `candidates` — exige ADR.

## [NVR — console kiosk] — 2026-10-08 — kiosk não restaura mais a aba anterior

- **Diagnóstico**: após o reboot, a TV aparecia no **Live View do LightNVR**
  (sem imagem) em vez da Homepage, ainda que o kiosk abrisse
  `kiosk.home.arpa`. Causa: o perfil `~/.config/chromium-kiosk` estava com
  **restauração de sessão** ligada (`exit_type: Crashed` +
  `Default/Sessions/Tabs_*`); o desligamento sujo fazia o Chromium reabrir a
  última aba, ignorando a URL passada no start.
- **Mudança**: `/usr/local/bin/homelab-kiosk` (e a cópia em
  `/opt/docker/host/bin/homelab-kiosk`) ganha a função `limpar_sessao`, que
  apaga `Default/Sessions/Tabs_*` e `Current/Last Session|Tabs` **antes de
  cada start** do Chromium — o kiosk passa a abrir sempre a URL configurada.
  Não há flag CLI confiável de Chromium para desligar o restore, por isso a
  limpeza dos arquivos de sessão. `sh -n` OK.
- **Validação**: launcher reiniciado (serviço não é usado; sobe por
  `.fluxbox/startup`); a TV voltou a exibir **"Home Lab"** (Homepage, cartões
  com ícones) e o log registrou `kiosk iniciando … / backend respondeu
  HTTP 200`.
- **Rollback**: remover a função `limpar_sessao` e a chamada `limpar_sessao`
  no laço de relançamento.

## [NVR — console kiosk] — 2026-10-08 — kiosk passa a exibir a Homepage (Etapa 35, ADR-025)

- **Diagnóstico** do `CRIT load5>8` do `health-check`: **saturação de CPU**
  (`top`: `id≈0`, `wa≈0`, `us≈71%`, `sy≈21%`, `si≈7,9%`;
  `vmstat r=5–19`). Consumidores: kiosk Chromium ~126–157%, `go2rtc`
  ~27–47%, `lightnvr` ~14%, `Xorg` ~9%.
- **Restrições**: GPU Intel Ironlake (2010) sem ANGLE/EGL → kiosk em
  **software**; **VA-API indisponível** (sem `libva`); transporte já é
  **MSE/fmp4 sobre WS**; só a **cam-02** aceitou reduzir fps por ISAPI
  (cam-03..09 → 403; cam-01/08 sem ISAPI HTTP); a grade é *lazy* e **3×4**
  (12 células) exibe as 10 câmeras → CPU ~126% (**não** alivia).
- **Mudança aplicada** (ordem "assuma, decida, continue e valide"):
  - kiosk passa a abrir a **Homepage** `https://kiosk.home.arpa/` por
    padrão (painel estático, **sem decodificação de vídeo**) em
    `/usr/local/bin/homelab-kiosk` e `/usr/local/sbin/homelab-kiosk-x11`
    (+ cópias em `/opt/docker/host/{bin,sbin}/`); a grade do NVR fica
    disponível por `HOMELAB_KIOSK_URL` (ex.: `?cols=3&rows=4&controls=0`);
  - cam-02 (192.168.18.14): substream `maxFrameRate` 3000→1000 (10fps)
    via ISAPI PUT no canal 102 (verificado por leitura e `ffprobe`).
- **Validação**: CPU do Chromium do kiosk **~126% → ~45%**; consumidores
  de vídeo do kiosk no `go2rtc` **~10 → 0**; `load5` ~9,9 → ~5,9 (com a
  sessão de admin ativa); gravação das 10 câmeras intacta.
- **Ressalva**: reabrir a grade na TV volta a ~126% (reduzir células não
  reduz CPU enquanto as 10 câmeras seguem visíveis); vídeo na TV segue
  limitado pelo hardware (sem VA-API no Ironlake).
- **Rollback**: reverter a URL padrão para
  `https://nvr.home.arpa/?cols=3&rows=4&controls=0` nos 4 arquivos;
  cam-02: restaurar `maxFrameRate=3000` por ISAPI PUT.

## [Rede — firewall RB-SFO] — 2026-10-08 — bloqueio de acesso externo (ADR-024)

- **Auditoria do RB-SFO-Enlace** (`10.0.18.1`, RB3011UiAS, RouterOS
  7.24.5 — borda do site DJD, WAN `200.80.127.70/30`): `/ip firewall
  filter` **vazio** (input em `accept`), expondo à internet `ssh 2222`,
  `winbox 8291`, `api-ssl 8729`, `btest 2000`, `reverse-proxy 443`,
  `snmp`, `dns`, `ntp`, `discover`; **força-bruta SSH ativa** (`root`
  de `176.53.159.197` a cada ~10 s; `77.91.71.91`; e antes do reboot
  uma sessão de `182.92.201.119`/Alibaba). Nenhum login externo
  bem-sucedido. A lista `LOCAL-NETS` existia mas estava sem uso.
- **Correção (ordem "assuma, corrija; não permita acesso de IPs do
  exterior")**: 6 regras `HARDEN-024` **só na chain `input`**
  (established/related + `LOCAL-NETS` + link Anjo + zerotier1/2 + `drop`),
  **sem tocar em forward/NAT**. Filtro por **origem** (não há
  interface-list WAN; `bridge65-LinkSFO` mistura VLANs de WAN e LAN).
- **Validação**: `drop` com contador subindo (365+ pkts); conntrack só
  com sessões internas (`10.0.18.99`); **nenhuma falha de login externa**
  após a aplicação; `check-host.net` de fora → 8291/2222/8729 em
  **timeout em todos os nós**; LAN (`10.0.18.99`) e `10.10.0.90` OK;
  `fetch` de saída preservado. Efeito: ZeroTier P2P UDP/9993 cai para
  relay (funcional). Rollback: `/ip firewall filter remove [find
  comment~"HARDEN-024"]`.
- Ver **ADR-024** em `ARCHITECTURE-DECISIONS.md`.
- **Higiene (`dney`)**: usuário `dney` **desabilitado** (3ª conta `full`
  sem uso; restam `andreljp`/`admin`). A senha dele não é recuperável
  (hash de 16 bytes não reversível no `/user`; `.backup` também não a
  expõe). O `.backup` expõe segredos em claro (senha `/tool e-mail`,
  `ssh-private-keys`, `ppp/secret`, `hotspot/*`) e baixa via SCP com a
  senha do `admin`.

## [Rede — failover RB-Sevila] — 2026-10-07 — failover (ADR-023)

- **Auditoria do failover** do RB-Sevila (design declarado: WAN1 SFO →
  WAN2 Aracagy → WAN3 Star1): cadeia por distância (1/2/3) +
  `check-gateway=ping` nas três, sem mangle/PCC = **failover puro, não
  balanceamento** (comportamento desejado).
- Achados: **WAN2 desabilitada à mão às 20:07** (WinBox `andreljp@
  192.168.18.106`, comentário trocado p/ `WAN2`) → cadeia efetiva era
  1→3; **SPOF físico**: `vlan65-SFO` e `vlan215-Star1` compartilham o
  mesmo `ether1-SFO` (MAC `6C:3B:6B:7C:12:E4`) — sem a WAN2, um corte
  de cabo derrubava WAN1+WAN3 juntas = **queda total**; `check-gateway`
  é cego p/ "gw vivo/internet morta" e o `netwatch` está **vazio**
  (as rotas `Monitor *` não têm consumidor).
- **Prova empírica de failover**: corte manual da WAN1 de 20:17:02 a
  21:10:09 (53 min) com a WAN2 também fora → site servido pela WAN3/
  Star1, pihole com apenas **4 erros de upstream (8 s) às 21:00**, vs
  **0** na janela-controle 19:00–20:00.
- **Reativada a WAN2** (`/interface enable ether3-Aracagy`, rollback =
  `disable`): porta **R**, `172.18.2.99/24` válido, d2 em standby com
  `immediate-gw=172.18.2.1%ether3-Aracagy`, d1 `As` intacta. Validação
  das três saídas (IPs fixados por WAN, pós-reativação): `1.1.1.1` =
  **0% ~16 ms** (WAN1), `8.8.8.8` = **0% ~41 ms** (WAN2),
  `8.8.4.4` = **0% ~47 ms** (WAN3, + traceroute ao Google 0% loss).
- **Teste de corte ao vivo** (ordem do usuário): `vlan65-SFO` +
  `ether3-Aracagy` desligadas **juntas** → internet **continuou via
  WAN3: HTTP 204 em 1 s**; religadas → **failback em 0 s**; pós-teste
  tudo restaurado (`ether3` `R` após ~8 s de carrier, d1 `As`, três
  saídas 0% loss — latência Star1 variou 47→174 ms, sem perda).
- **Netwatch por WAN + rota duplicada** (ordem "assuma e corrija"):
  3 sondas `tcp-conn:443` (30 s) nos IPs fixados — `NW-WAN1` 1.1.1.1,
  `NW-WAN2` 8.8.8.8, `NW-WAN3` 8.8.4.4 — com `down-script` desabilitando
  a rota padrão da WAN (`WAN1-SFO`/`WAN2-ARACAGY`/`WAN3-STAR1`,
  renomeadas) e `up-script` religando: fecha a cegueira do
  `check-gateway` ("gw vivo/internet morta"). Em 7.24.5 os parâmetros
  são `up-script`/`down-script` (não `on-up`/`on-down`). Validação: 3
  sondas `up`; ciclo manual → d1 `Xs`/d2 `As` → d1 `As`. Rota
  `45.238.236.82/32` duplicada removida (ECMP `+` sumiu; resta 1 `As`).
- Pendências restantes no ADR-023: diversificar a WAN3 para outro porto
  físico (hoje WAN1+WAN3 compartilham o ether1).

## [Segurança — RB-Anjo + higiene RB-Sevila] — 2026-10-07 — hardening (ADR-022)

- **Auditoria RB-Anjo** (`168.181.252.86` + `10.0.18.86`, RB3011UiAS,
  RouterOS 7.24.5): winbox 8291 público (Check-Host: **55/58 nós**
  conectavam), DNS 53 aberto (`allow-remote-requests=yes`), reverse-proxy
  443 morto (sem certificado/regras), btest 2000; cadeia `input` sem drop
  final; caminho público do home lab aparece com origem `200.80.127.70`
  (NAT do RB-SFO/DJD) — por isso `168.181.252.86` bloqueava nosso próprio
  acesso.
- **HARDEN-022 aplicado** (5 regras ao **fim** da `input`, após os accepts
  pré-existentes de established/LAN/ICMP/DNS-LAN/GRE-EoIP): drop
  `invalid` → accept 22/8291 e geral de `src-address-list=hmlab-mgmt`
  (`10.0.18.99`, `45.238.236.82`, `200.80.127.70`) → MNDP udp/5678 via
  WAN → **drop `in-interface-list=WAN-INTERNET`**; `reverse-proxy`
  desabilitado. Membros das lists intocados (topologia do operador).
- **ssh habilitado + chave importada**: `id_ed25519_routeros.pub` →
  `andreljp` (ed25519/256, `root@homelab->routeros`); `BatchMode` validado
  nos dois caminhos (`10.0.18.86` e `168.181.252.86`). Com chave presente
  o RouterOS **recusa senha** (manual: `password-authentication` =
  `yes-if-no-key`) → acesso somente-chave; `allowed-address` do serviço
  **não existe** em 7.24.5 (`bad parameter`) → restrição via firewall; KEX
  pós-quantum (`mlkem768x25519`) trava com o OpenSSH do host → usar
  `-o KexAlgorithms=curve25519-sha256 -o HostKeyAlgorithms=ssh-rsa`
  (detalhes e rollback no ADR-022).
- **RB-Sevila — higiene**: ftp/telnet/www/api/api-ssl/reverse-proxy
  desabilitados (restam só `ssh` + `winbox`); usuários `admin`/`remote`
  desativados (mantém `andreljp`); linha `Dc telnet` do `62.210.142.179` =
  resíduo visual sem conntrack (morte no ADR-021; tráfego dela cai no
  drop).
- **Validação**: Check-Host `168.181.252.86` pós = **0/5-10 nós abertos**
  em 8291/53/443/22/21/23/8728/8729/2000 (baseline 8291 = 55/58);
  contadores HARDEN-022 vivos (drop externos >43 mil pkts); resolução DNS
  fresh via `.1` e `.86`; peers ZeroTier planet/GCP/SFO ativos; forward
  LAN→WAN do Anjo com 115M pkts; winbox 8291 local OK nos dois
  MikroTiks.
- Rollback: ADR-022 (remover regras/lista/chave, reativar serviços e
  usuários com os valores registrados).

## [Segurança — RB-Sevila] — 2026-10-07 — hardening do input (ADR-021)

- **Auditoria externa (Check-Host, ~58 nós)**: `45.238.236.82` com telnet 23,
  ssh 22, winbox 8291, api 8728 e ftp 21 **abertos** (33–36 nós conectavam);
  brute-force de telnet contínuo (IPs rotativos); sessão TCP estrangeira de
  22h nunca autenticada; **0** logins externos bem-sucedidos.
- **Hardening aplicado** (chave SSH, somente leitura prévia + 3 regras):
  drop `invalid` + accept MNDP (udp/5678) via WAN + **`drop in-interface-list=WAN`**
  ao fim da `input`; conntrack da sessão telnet estrangeira removido.
  Preservados: LAN, WG, ICMP, estabelecidos, dstnat/hotspot/UISP e caminhos
  Anjo/SFO. Rollback: `remove [find comment~"HARDEN-021"]`.
- **ADR-020** (Etapa 32 — SSH por chave) registrado como decisão; execução
  ainda **pendente** do `.pub` do cliente (A2 segue parcialmente aberta).
- MikroTiks `45.238.236.81` (ST1) e `10.0.18.1` (WAN1-SFO): inacessíveis daqui
  (sem serviço TCP / vlan65-SFO desabilitada por decisão do usuário).
- **Validação**: contador `drop externos` = 932 pacotes descartados; conntrack
  do telnet estrangeiro (21h) esvaziado; testes frescos Check-Host pós
  hardening: 23/22/8291/8728/21 = **0 nós abertos** (antes 33–36); MNDP via
  WAN aceito (23 pkts), sessão ssh/LAN e vizinhos Anjo/SFO intactos.

## [A1 — ativação] — 2026-10-07 — spec `/tmp/contiinua14.txt` — 🔴 BLOQUEADA (sem destino)

- **Verificação §5 exaustiva do host → destino/credencial/autorização de
  custo INEXISTENTES** (`secrets/` sem credencial de backup; sem NFS/SMB/
  SSHFS; sem `rclone`/`s3cmd`/`mc`; sem env/cron/chave SSH de backup; sem
  units nem condição off-site). Spec §29: **implementação PARADA** — não
  criou `backup-restic-offsite.sh`, units nem condição falsa; **3-2-1 não
  declarada**.
- **§12 segredos**: `check-secrets.sh` **OK (114)**; RTSP **0 credenciais
  reais** em `/opt/reports` (só placeholders `<redacted>`/`<host>`);
  varredura `AKIA…`/`ghp_…`/`sk-…`/`BEGIN … PRIVATE` = **0**. M4 segue
  pendente.
- **§22 validação verde**: `bash -n` ×4 · `systemd-analyze` · compose
  **todas as stacks** · `restic check` local **no errors** (4 snapshots) ·
  health-check **rc=0** (`backup_restic_local` 🟢) · **9/9 healthy** ·
  timers/stamps/logs OK. CRIT único = CPU `load5` (pré-existente).
- **Housekeeping**: removido órfão `data/monitoring/state/backup_restic.state`
  (chave antiga pós-rename; o `alert-engine.sh` o normalizava para
  `condicao normalizada` por design) — pipeline só com `backup_restic_local`.
- **§25 (16 questões)**: remoto/restore remoto/independência/imutabilidade/
  RPO-RTO remoto/3-2-1 = **NÃO COMPROVADO**; rebuild 🔴 **NÃO TESTADO**.
  Docs: `docs/stages/031-backup-offsite.md` §12.11, `ROADMAP.md`,
  `backups/PLANO-EVOLUCAO.md`.

## [A1 — revisão 3] — 2026-10-07 — spec `/tmp/contiinua13.txt` — 🔴 BLOQUEADA (mantido)

- **Objetivo**: implementação final da A1/3-2-1 (spec `contiinua13`).
  **Sem destino/credencial real** (reinspeção reconfirmou) → **nada foi
  ativado; A1 continua 🔴 BLOQUEADA** (§34: não inventar fornecedor/bucket/
  preço/restore).
- **§6 preços pesquisados com fontes (não inventados)**: B2 **$6,95/TB/30d**
  (10 GB grátis, API grátis desde 01/05/2026, sem duração mínima, egress
  grátis até 3×) · R2 **$0,015/GB-mês** + free tier 10 GB, egress grátis ·
  Wasabi **$7,99/TB-mês com mínimo de 1 TB e duração mínima 90 dias** ·
  VPS **€2,21 (Netcup) a €5,49/mês (Hetzner)**. Custo projetado p/ o cenário
  (257 MiB, +6–9 GB/ano): B2/R2 ≈ **$0/mês** no free tier; Wasabi $7,99
  fixos; VPS €2–5/mês.
- **§7 decisão**: **1) B2, 2) R2, 3) VPS/SFTP**; **Wasabi rejeitado**
  (mínimo de 1 TB cobra $7,99/mês para 0,26 GB; 90 dias conflitam com
  `prune`). Revalidar preços na ativação.
- **§8 delete × prune × imutabilidade**: host com credencial **sem delete**
  apenas cria (backup não apaga); `forget`/`prune` **fora do host** com
  credencial destrutiva do operador; Object Lock/versionamento **a testar na
  ativação**; risco aceito: flood de gravação (mitigar com cota/alerta).
- **§9 SFTP ≠ append-only**: POSIX não separa criar × deslink; design
  documentado (`rest-server --append-only` recomendado / snapshot no VPS /
  B2-R2 direto) — **NÃO COMPROVADO** (sem VPS para testar).
- **§13 config comum IMPLEMENTADO E TESTADO**: novo
  `scripts/restic-backup-common.sh` (fontes, exclusões, tag, retenção 7/4/3)
  + `backup-restic.sh` refatorado (monta array e executa). Paridade
  comprovada: dois backups reais consecutivos com `restic ls latest`
  idêntico **exceto** `+ scripts/restic-backup-common.sh` (12 fontes e 23
  exclusões iguais; rc=0; retenção/check/stamp OK). Fonte única p/ local e
  futuro remoto.
- **§17 monitoramento**: condição renomeada `backup_restic` →
  **`backup_restic_local`** (`monitoring/health-check.sh` + `RECOVERY.md`);
  `backup_restic_offsite` **não criada** (condição falsa proibida sem
  implementação). Rename seguro (alert-engine consome `code\tkey\tmsg`);
  health-check rc=0, `backup_restic_local` 🟢. **§18:** `restic check`
  diário já observável via stamp (escrito só após check OK).
- **§25 correções históricas**: "8/8"/"8 containers" → **9/9** em
  `FAILURE-SCENARIOS.md` e `SECURITY.md` (hardening 9/9 verificado por
  `docker inspect`); `RESILIENCE.md` (tabela de reboot histórica) anotada
  com contexto. **§10 reconfirmação**: 0 credenciais RTSP vivas em
  `/opt/reports`; **rotação M4 segue obrigatória**.
- **§14 units off-site NÃO criadas** (só após infra); sequência 05:29 →
  05:37 → 05:47 proposta. Testes: `bash -n` ×3 OK; `docker compose config`
  OK; `check-secrets.sh` OK; `git diff --check` OK; dois backups reais OK.
- **A1 NÃO é declarada concluída** (§1/§32): sem destino remoto real, restore
  remoto e independência → **3-2-1 NÃO COMPROVADA**. Relatório:
  `/opt/reports/etapa-A1-contiinua13.md`.

## [A1 — revisão 2] — 2026-10-07 — spec `/tmp/contiinua12.txt` — 🔴 BLOQUEADA (mantido)

- **Objetivo**: revisão da A1 com as fases novas do spec: benchmark das
  estratégias restic, auditoria de credenciais em `/opt/reports` e correção da
  nomenclatura 31.1. **Sem destino/credencial remota** (reinspeção confirmou:
  sem NFS/SFTP/S3/B2/R2/Wasabi, sem `rclone`, sem VPS, sem credencial de
  backup) → **nada foi ativado; A1 continua 🔴 BLOQUEADA**.
- **Benchmark (§12)** em `/tmp` com repos temporários (removidos), fonte =
  snapshot LightNVR 102 MiB / snapshot local mais recente:
  **A — backup direto** `restic backup` → 11 s / 81 MiB pico / 102 MiB;
  **B — `restic copy`** → 46 s / 131 MiB pico / 416 MiB (169 MiB packed,
  1.193 blobs). **Decisão: Estratégia A — backup remoto direto ao 2º repo
  independente** (custo equivalente; B depende do repo local íntegro antes da
  cópia, fere a independência §22; A reusa o padrão validado de
  `backup-restic.sh`); `restic copy` fica como alternativa documentada.
- **Auditoria `/opt/reports` (§10)**: 6 relatórios da Etapa 11 com **12
  ocorrências de credencial RTSP ao vivo** (a redação da Etapa 25 cobria outros
  arquivos) → **redigidas no host (12 → 0)**; validade **NÃO TESTADA** (evitar
  login/lockout da `cam-02`); **rotação = requisito M4**; verificado que
  `go2rtc.yaml` (runtime) está em `data/` gitignored — **0 credenciais RTSP em
  arquivos versionados**; relatórios permanecem no restic cifrado, sem
  credencial viva.
- **Nomenclatura 31.1 (§27)**: títulos ajustados para "preparação/hardening da
  ativação" em `ROADMAP.md` (linha da tabela) e `CHANGELOG.md` (entrada
  original) — histórico preservado; nenhuma fonte declarava 31.1 concluída.
- **Docs**: `backups/PLANO-EVOLUCAO.md` (seção "Revisão 2");
  `docs/stages/031-backup-offsite.md` **§12.9**; `ROADMAP.md` (item A1);
  `README-DOCUMENTATION.md` + `SECURITY.md` (redação RTSP re-verificada).
- **Nenhum componente operacional tocado** (scripts/units/timers/restic
  intocados). Testes: `check-secrets.sh` OK; `git diff --check` OK.
- **A1 NÃO é declarada concluída** (§31 do spec): restore remoto,
  independência do host e 3-2-1 **NÃO COMPROVADOS**. Relatório:
  `/opt/reports/etapa-A1-contiinua12.md`.

## [A1] — 2026-10-07 — Backup off-site real / estratégia 3-2-1 — 🔴 BLOQUEADA (implementação)

- **Objetivo**: transformar o backup local cifrado em **3-2-1** com cópia
  independente do host (spec `/tmp/contiinua11.txt`).
- **Inspeção (Fase 1, revalidada)**: **não existe destino/credencial off-site
  real** — sem montagens NFS/SMB/CIFS/SSHFS; `rclone` ausente; sem conta
  S3/B2/R2/Wasabi/VPS; sem chave SSH de backup (a única chave do host é a do
  RouterOS `.254`); `secrets/` sem credencial de backup; `fstab` 100% local.
  Repo local medido: **257 MiB** em disco (4 snapshots), **~17,5 MiB/dia**
  compactados → ~6–9 GB/ano; 82 GB livres no volume local (não é o gargalo).
  Sem destino, **nada foi ativado** (proibido inventar credenciais/implementação
  falsa).
- **Entregues (independentes do destino, sem credenciais)**:
  - `backups/PLANO-EVOLUCAO.md`: estimativas atualizadas + **desenho técnico
    consolidado** — **Opção B** (segundo repositório restic independente),
    mesmas fontes/exclusões do local (snapshot **consistente** do `lightnvr.db`,
    nunca o banco ativo em voo), retenção remota **igual à local 7/4/3**,
    credenciais de escopo mínimo fora do Git e senha de repo **independente**,
    proteção contra exclusão (credencial sem delete + Object Lock/
    versionamento/`append-only`, a testar na ativação), orquestração prevista
    `backup-restic-offsite.{service,timer}` (hardening como o local, **não
    ativada**), comportamento em falha (off-site nunca mascara o local),
    monitoramento `backup_restic_offsite` (**só na ativação**), RPO/RTO
    off-site **NÃO COMPROVADO**, **checklist de ativação em 8 passos**.
  - `docs/stages/031-backup-offsite.md`: nova **§12.8 A1** (status 🔴 +
    resumo do desenho).
  - `ROADMAP.md`: item A1 atualizado com o estado da Etapa A1.
- **Nenhum código operacional tocado**: `backup-restic.sh`,
  `lightnvr-db-snapshot.sh`, `health-check.sh`, `systemd/`, timers, restic e
  retenção **NÃO ALTERADOS**. Sem novas exits/units ativas; sem credenciais no
  Git.
- **Testes**: `git diff --check` OK; `check-secrets.sh` OK; `git status`
  somente documentação.
- **A1 NÃO é declarada concluída.** 3-2-1 só com cópia independente **e**
  restore remoto comprovado. Relatório: `/opt/reports/etapa-A1-contiinua11.md`.

## [Etapa 31.7.1] — 2026-10-07 — Fechamento documental da Etapa 31.7 (microcorreção) — CONCLUÍDA

- **Objetivo**: corrigir exclusivamente inconsistências documentais encontradas
  na auditoria da Etapa 31.7 (spec `/tmp/contiinua9.txt`). **Código NÃO
  alterado** (`backup-restic.sh`, `lightnvr-db-snapshot.sh`, `health-check.sh`
  e `systemd/` permanecem intocados).
- **ROADMAP (`Próximas etapas`)**: o item 1 deixou de tratar "Etapa 31.1" como
  próxima execução e passou a ser **A1 — Implementar backup off-site real /
  completar a estratégia 3-2-1** (histórico preservado: a 31.1 ocorreu e
  entregou apenas units versionadas + hardening; destino off-site até hoje não
  existe).
- **README-DOCUMENTATION**: a descrição do doc `031.5` em "Documentação de
  componentes" passou a citar também a **Etapa 31.7** (endurecimento da
  validação do snapshot consumido, §16).
- **Correção de textos que pareciam descrever o comportamento vigente como
  "restic aborta sem snapshot recente"**: `docs/stages/031-backup-offsite.md`
  (transição 31.4→31.5) e as 2 cópias de `backups/PLANO-EVOLUCAO.md` agora
  deixam claro que desde a **31.6** o comportamento é **self-heal** (sem
  snapshot válido → o backup gera e revalida → só `exit 1` se não conseguir;
  banco ativo nunca é copiado). Histórico da 31.5 preservado.
- **Testes**: `git diff --check` OK; `check-secrets.sh` OK (113 arquivos).
- **Sem alteração de RPO, retenção, `SNAP_STAMP_SKEW` ou `SNAP_MIN_SIZE`**.
- **Melhoria futura não bloqueadora** (Espec. §11): avaliar a relação entre o
  timestamp do nome do snapshot e o tempo de publicação caso a geração
  ultrapasse a janela de 600 s — **não corrigida nesta microetapa**.
- **Microcorreção (spec `/tmp/contiinua10.txt`)**: comentário legado no
  cabeçalho do `backup-restic.sh` que descrevia "aborta (exit != 0) se o
  snapshot recente não existir" foi **alinhado ao comportamento vigente**
  (self-heal desde a 31.6: gera e revalida; só aborta se não conseguir; banco
  ativo nunca é fallback). Alteração **exclusivamente documental** — nenhuma
  instrução executável modificada (`bash -n` OK).
- Relatório: `/opt/reports/etapa-3171-contiinua9.md` (31.7.1) e
  `/opt/reports/microcorrecao-contiinua10.md`.

## [Etapa 31.7] — 2026-10-07 — Endurecimento da validação do snapshot LightNVR + correção documental — CONCLUÍDA (off-site continua bloqueado)

- **Objetivo**: corrigir lacunas da auditoria da Etapa 31.6 sem reabrir a
  arquitetura (spec `/tmp/contiinua8.txt`): `backup-restic.sh` aceitava
  "stamp recente + **qualquer** `lightnvr-*.db`", sem associar stamp→arquivo,
  sem tamanho mínimo e sem verificar cabeçalho SQLite.
- **`scripts/backup-restic.sh` — `SNAP_FRESH` endurecido (Etapa 31.7)**:
  além do stamp (presente, numérico, idade ≤ 26 h), o **snapshot mais recente
  (por nome** `lightnvr-YYYYMMDD-HHMMSS.db`) deve estar a **≤ 600 s**
  (`SNAP_STAMP_SKEW`) do stamp (associação **determinística** stamp→arquivo —
  o próprio script gera nome e stamp na mesma execução), ter **≥ 1 MiB**
  (`SNAP_MIN_SIZE`) e **magic header SQLite** (16 bytes `SQLite format 3\0`).
  Rejeita: stamp novo + snapshot antigo, arquivo "qualquer" (tamanho/header),
  nome mais novo que o stamp. **Fail-safe preservado**: qualquer falha →
  self-heal (≤3 tentativas) → só então `exit 1`; banco ativo **nunca** é fallback
  (continua excluído da fonte). Correções baratas (stat + 16 bytes), sem
  manifestos/hashes — sem `integrity_check` no fluxo do backup (o snapshooter
  já valida na publicação).
- **Correção documental**: ROADMAP 31.5 reescrito para **preservar o histórico**
  (na 31.5 o restic foi projetado para abortar sem snapshot) e deixar claro que
  o comportamento **vigente** (desde a 31.6) é **sem snapshot válido → self-heal →
  aborta só se não conseguir**.
- **Testes**: `bash -n`×3 OK; `systemd-analyze verify`×4 OK; fixture isolada de
  `SNAP_FRESH` em `/tmp` (9 casos, não destrutivo) **pegou um bug real** nos
  índices de substring do nome (corrigido: `ts:9:2/11:2/13:2`) → 9/9 PASS;
  snapshot real (`lightnvr-20261007-140643.db`, `quick=ok integrity=ok`, 65
  tabelas); `systemctl start backup-restic.service` → log
  `snapshot lightnvr.db OK: …140643.db (106610688 B, ha 33s)` → backup concluído
  → `restic check` sem erros (4 snapshots); health-check `[OK] Snapshot
  lightnvr.db` (leve, sem integrity periódico).
- **Docs**: `ROADMAP.md`, `CHANGELOG.md`, `README-DOCUMENTATION.md`,
  `docs/stages/031.5-lightnvr-db-backup.md` (§16).
- Relatório: `/opt/reports/etapa-317-contiinua8.md`. Off-site (A1) **continua
  bloqueado**; não iniciar Etapa 32/33/34/35 nem GenieACS/WA-AKG/MaIA sem nova
  autorização.

## [Etapa 31.6] — 2026-10-07 — Hardening da orquestração do backup LightNVR — CONCLUÍDA (off-site continua bloqueado)

- **Objetivo**: fechar as ressalvas de orquestração/tratamento de erro/documentação
  da auditoria da Etapa 31.5 (spec `/tmp/contiinua7.txt`) — **sem redo** da solução.
- **Orquestração — Opção C (self-heal)**: `backup-restic.sh` valida o stamp e a
  presença de snapshot (≤ **26 h**) e, se ausente/velho, **gera** o snapshot
  (`lightnvr-db-snapshot.sh`, até 3 tentativas) antes do backup; só **aborta**
  (`exit 1`) se não conseguir — fail-safe mantido (nunca copia banco em voo).
  `BACKUP_RESTIC_NO_SELFHEAL=1` desativa (testes). Decisão A/B/C/D documentada
  em `docs/stages/031.5-lightnvr-db-backup.md` §13 (B duplicaria I/O todo dia;
  A não resolve "aborte à toa"; D acopla monitoramento). Timers seguem
  **independentes** — o 05:29 vira produtor **preemptivo** do fluxo normal.
- **`backup-restic.service`**: `ReadWritePaths` += `/var/backups/lightnvr` +
  `/var/log/lightnvr-db-snapshot.log` (self-heal roda o snapshooter dentro do
  sandbox `ProtectSystem=strict`). Units instaladas; `daemon-reload`;
  `systemd-analyze verify` OK; host ↔ repo byte-idêntico.
- **`lightnvr-db-snapshot.sh` (hardening)**: `if ! cmd; then exit 1; fi` nos
  pontos críticos; **espaço ≥ 200 MiB** (`df`); **stamp só após sucesso**
  (atômico tmp+`mv`+**leitura de volta**); conferência `chmod 600` + arquivo
  não vazio; overrides de teste **`LNS_DB/SNAP_DIR/STAMP/LOG/LOCK/RET`**.
- **`health-check.sh`**: snapshot antigo `<1 MiB` **ou** sem **magic header
  SQLite** (16 bytes) → **CRIT "snapshot inválido"**; relatório mostra o arquivo
  mais recente (nome/tamanho/perm). Deep `integrity_check` continua só no
  snapshooter (não a cada 5 min).
- **Documentação corrigida**: **não existe `lightnvr.service`** — restore usa
  **`docker stop lightnvr`**; permissões do db verificadas (`root:root` **755**,
  container roda como root); RPO 26 h com semântica explícita (§13); restore
  funcional do container registrado como **🟡 NÃO TESTADO** (§14); matriz de
  recuperação (🟢/🟡/🔴) em §15.
- **Prova real (evidência)**: falhas controladas (banco ausente/corrompido →
  `exit 1`, sem stamp, snapshot válido anterior intacto); sucesso → stamp ==
  agora, `perm=600`, `integrity=ok`, retenção correta; self-heal **interativo**
  e **via `systemctl start backup-restic.service`** (sandbox) → restic
  `452be2f8` e `8ce4f457`, `exit 0`, stamp fresco; abort com
  `BACKUP_RESTIC_NO_SELFHEAL=1` → `exit 1`; restore via restic →
  `integrity_check=ok` (65 tabelas/191 índices); `restic check` sem erros;
  health-check `[OK] Snapshot lightnvr.db`.
- **Docs**: `docs/stages/031.5-lightnvr-db-backup.md` (§7/§13/§14/§15),
  `REBUILD.md`, `RECOVERY.md`, `README-DOCUMENTATION.md`, `ROADMAP.md`,
  `CHANGELOG.md`, `systemd/README.md`, `stacks/lightnvr/README.md`, `AGENTS.md`.
- Relatório: `/opt/reports/etapa-316-contiinua7.md`. Off-site (A1) **continua
  bloqueado**; não iniciar Etapa 32/33/35 sem nova autorização.

## [Etapa 31.5] — 2026-10-07 — Backup consistente e recuperação do LightNVR DB — CONCLUÍDA (off-site continua bloqueado)

- **Objetivo**: eliminar a cópia "em voo" (WAL) do `lightnvr.db` e entregar
  snapshot consistente + restore comprovado (spec `/tmp/contiinua6.txt`),
  **sem off-site** (permanece bloqueado).
- **Inspeção (leitura somente)**: `lightnvr.db` 95 191 040 B (~94,9 MiB) em
  SQLite **WAL** ativo (container v0.42.9 `healthy`); SQLite embutido 3.53.4
  (container) × 3.46.1 (host, via `python3`); 65 tabelas, 191 índices;
  `lightnvr.db.backups/` do app parado desde 2026-10-03 (não depender).
- **Estratégia A escolhida** — **SQLite Online Backup API** (`Connection.backup()`,
  leitura read-only, sem parar o container). VACUUM INTO (B) descartada por
  custo; frio com `docker stop` (C) = **fallback documentado**; nativa (D)
  inexistente na 0.42.9.
- **`scripts/lightnvr-db-snapshot.sh`** (novo): `flock` + nice/ionice +
  `quick_check`/`integrity_check` + `journal_mode=DELETE` + publicação **atômica**
  (`os.replace`, nunca expõe parcial) + retenção local **3** + stamp; falha →
  `exit≠0` sem atualizar stamp.
- **`scripts/backup-restic.sh`** (alterado): **exige snapshot recente (≤26 h) e
  aborta (`exit 1`) sem ele**; adiciona fonte `/var/backups/lightnvr`;
  exclui `--exclude '.../data/database/'` (banco ativo fora) e `*.tmp`.
- **Automação**: `systemd/lightnvr-db-snapshot.{service,timer}` (diário **05:29**,
  `Persistent`+`RandomizedDelaySec=60`, hardening idêntico ao `backup-restic`)
  instaladas no host e **byte-idênticas** ao repo; ordenação garante snapshot
  antes do restic (05:37).
- **Monitoramento**: `health-check.sh` — novo bloco `## SNAPSHOT LIGHTNVR` e
  condição `lightnvr_db_snapshot` (WARN >28 h / CRIT >52 h, presença e tamanho
  mínimo do snapshot).
- **Prova real (evidência)**: snapshot manual 8,7 s (`integrity_check=ok`, gravações
  continuam) → snapshot script 95 272 960 B → restore direto `/tmp`
  (`integrity_check=ok`, 65 tabelas/191 índices, streams=10/users=1) → restic
  `030a4bcc` (`database/` fora; `restic check` OK) → **restore via restic** →
  `integrity_check=ok`. LightNVR `healthy` durante toda a etapa.
- **Docs**: novo `docs/stages/031.5-lightnvr-db-backup.md`; `REBUILD.md`
  (matriz LightNVR 🔴→🟢, lacuna crítica §F3 fechada), `RECOVERY.md` (§13),
  `README-DOCUMENTATION.md` (índice/pendência), `ROADMAP.md` (linha 31.5),
  `systemd/README.md`, `stacks/lightnvr/README.md`, `backups/PLANO-EVOLUCAO.md`,
  `docs/stages/031` §12.7 (transição 31.5).
- **Auditoria**: `check-secrets.sh` OK; `bash -n`; `systemd-analyze verify`;
  `restic check`; `git status` limpo após commit/push (hash no rodapé do
  relatório `/opt/reports/etapa-315-contiinua6.md`).
- **Pendência que permanece**: **off-site (A1)** — BLOQUEADO (sem destino).

## [Etapa 31.4] — 2026-10-07 — Fechamento das lacunas de recuperação, kiosk, scripts de host e consistência do runbook — CONCLUÍDA (off-site continua bloqueado)

- **Objetivo**: auditar e fechar as lacunas encontradas na 31.3 sem criar o
  off-site (spec `/tmp/contiinua5.txt`); eliminar falsas garantias.
- **`host/` versionado no Git** — estado do host que na 31.3 não tinha fonte
  nenhuma: kiosk (`homelab-kiosk.service`, `getty@tty1…/autologin.conf`,
  `homelab-kiosk-x11`, `~/.xinitrc`, `~/.bash_profile`, `.fluxbox/*`,
  `homelab-kiosk`, `homelab-display`+9 symlinks) e `/usr/local/sbin`
  (`net-apply-254.sh`, `net-rollback-254.sh`, `homelab-keyless-root.sh`).
  16 arquivos **byte-a-byte iguais** ao host (`cmp`), sem secrets, com
  instalação/verificação em `host/README.md`. **Instalação em host novo NÃO
  TESTADA** (🟡). Perfil `~/.config/chromium-kiosk/` e CA do host =
  recriação manual (nunca versionar).
- **`REBUILD.md`**: seção "Em uma máquina nova" com as **7 perguntas** (§11);
  **matriz final de recuperação** (23 linhas, §13) e **classificação
  🟢/🟡/🟠/🔴** (§14). Kiosk e scripts migraram de "recriação manual" para
  "Git `host/` (🟡)".
- **`RECOVERY.md`**: "Fontes por tipo" + §13 atualizados (kiosk/scripts → Git;
  perfil/CA manual; `lightnvr.db` **NÃO TESTADO**; off-site BLOQUEADO).
- **`stacks/lightnvr/README.md`**: seção **"Banco de dados"** — diagnóstico do
  `lightnvr.db` (SQLite/WAL ~94 MiB, sem snapshot consistente, restore nunca
  ensaiado) + proposta A/B documentada, **sem implementação** (per spec §7/§16).
- **`docs/stages/031` §12.7**: estado da 31.4 + diagnóstico/proposta LightNVR.
- **`README-DOCUMENTATION.md`**: etapas 31.1–31.4 + `host/` no índice +
  pendências descobertas (LightNVR, instalação do host NÃO testada).
- **`ROADMAP.md`**: linha 31.4.
- **Achado F8**: `net-apply-254.sh` referencia um `net-rollback.timer` ausente
  no host (rollback real = chamada direta). Registrado em `host/README.md` —
  rede não foi alterada (proibido pelo spec).
- **Inventário systemd (revisado)**: 9 units custom + 2 drop-ins
  (`docker.service.d`, `getty@tty1.service.d`); nenhuma nova unit foi criada.
  `net-rollback.{service,timer}` **não existem** (não inventar).
- **Testes (F15)**: `check-secrets.sh` OK; `bash -n` dos scripts; `cmp`
  byte-a-byte dos 16 arquivos `host/`; `systemd-analyze verify` das units
  instaladas; `docker compose config -q` das stacks; health-check único CRIT
  = `cpu_load` (pré-existente, Etapa 35).
- Commit/push: ver `git log`.

## [Etapa 31.3] — 2026-10-07 — Correção do runbook, auditoria das fontes de backup e preparação do off-site — CONCLUÍDA (off-site contínua bloqueado)

- **Objetivo**: auditoria corretiva da recuperação sem declarar concluído o
  que não foi testado (spec `/tmp/contiinua4.txt`); off-site segue bloqueado.
- **Matriz de fontes de recuperação** (Git × restic × legado × recriação)
  criada no `REBUILD.md` — 14 linhas componentes com caminhos reais, presença
  em cada meio e lacuna.
- **`REBUILD.md`**: restore restic corrigido (agora inclui units systemd
  custom que ficavam fora do `--include`); config pura do host (`fstab`, ssh,
  rede, grub, sysctl, daemon.json) corretamente atribuída ao **tar legado**
  (não está no restic — sobrepromessa "tudo isso está no backup restic e no
  tar" corrigida); units do `backup-restic` → origem **Git**; nova tabela §2.1
  com instalação/permissões/ativação/teste/dependências das 11 units/timers;
  seção "Nível de comprovação" preservada (off-site 🔴, reconstrução 🔴).
- **`RECOVERY.md`**: seção "Fontes por tipo de item" (restic × legado × Git ×
  recriação); notas em §13 sobre lacunas.
- **`backups/PLANO-EVOLUCAO.md`**: recomendação curta §6 (destino, custo,
  capacidade, autenticação, **proteção contra exclusão acidental**, restic
  0.18.0 nativo SFTP/B2/S3/WebDAV, recuperação, autorizações do operador).
- **`docs/stages/031-backup-offsite.md` §12.6**: estado da etapa + lacunas.
- **Lacunas identificadas (recriação manual — NENHUM backup cobre):** console
  local/kiosk (`homelab-kiosk.service`, `/usr/local/sbin/homelab-kiosk-x11`,
  `getty@tty1…/autologin.conf`); `/usr/local/sbin/net-apply-254.sh`,
  `net-rollback-254.sh`, `homelab-keyless-root.sh`; **`lightnvr.db` sem
  snapshot consistente** (só WAL no restic) — proposta de `.backup` por
  serviço registrada, não implementada (toca rotina ativa).
- **Validado (F6)**: `check-secrets.sh` OK (92 arquivos); `bash -n` dos
  scripts; `systemd-analyze verify` units; `docker compose config -q` de todas
  as stacks; `git status` limpo; único CRIT = `cpu_load` (pré-existente).
- **Critérios do teste independente (F5)**: 13 itens do spec §7 registrados em
  `REBUILD.md` — **PENDENTES** até existir destino remoto real.
- Commit/push: ver `git log`.

## [Etapa 31.2] — 2026-10-07 — Fechamento do off-site + recuperação independente + auditoria final — BLOQUEADA (sem destino)

- **Objetivo**: concluir o off-site real, provar recuperação sem
  `/var/backups/restic` e auditoria final (spec `/tmp/contiinua3.txt`).
  **Status: BLOQUEADA/PARCIALMENTE CONCLUÍDA** — destino off-site real **não
  existe** (Fase 2 revalidada 2026-10-07). Per spec §1/§13/§14: bloqueio
  documentado, avançadas apenas tarefas independentes.
- **Entregue (independente do destino)**:
  - **Recomendação objetiva de destino** em `backups/PLANO-EVOLUCAO.md`
    (§Pendência 2): SFTP/VPS → Backblaze B2 → S3-compat (R2/Wasabi) → WebDAV,
    com estimativas de custo p/ repo ~127 MiB, critérios §4 e a lista exata
    de credenciais/autorizações faltantes.
  - **REBUILD.md**: tabela "nível de comprovação" (restore arquivos ✅ (Etapa
    31), dados apps ✅, off-site 🔴, serviços 🟡, reconstrução completa 🔴) +
    fluxo "máquina nova a partir do off-site" (10 passos, marcado **não
    comprovado** até ativação).
  - **RECOVERY.md §0**: distinção explícita — comandos usam repo **local**;
    backup local OK ≠ remoto existente.
  - **docs/stages/031-backup-offsite.md §12.5**: estado 31.2 + entregue +
    pendente; monitoramento remoto documentado (não criada condição falsa em
    `health-check.sh`).
- **Validação**: backup local operacional (3 snapshots, 127 MiB, timer ok);
  `check-secrets.sh` OK; health `backup_restic` OK.
- **Bloqueado (exige destino real + credenciais)**: backup remoto, snapshot,
  `restic check` remoto, restore `/tmp/restore-offsite-test/`, teste sem repo
  local, recuperação em máquina nova comprovada, condição de monitoramento
  remoto (a ser adicionada em `health-check.sh` na ativação).

## [Etapa 31.1] — 2026-10-07 — Revisão do spec continua2 (hardening units, arquitetura, NVR/check) — OFF-SITE continua NÃO CONCLUÍDO

- **Objetivo**: fechar o backup off-site real + restore remoto + DR
  (`/tmp/contiinua2.txt`). **Status: continua NÃO CONCLUÍDO** — reinspeção
  2026-10-07 confirmou **nenhum destino off-site real** (sem NFS/SMB/rclone/
  credenciais S3/B2/WebDAV; única chave SSH é do MikroTik). Spec proíbe
  inventar/simular.
- **Executado (itens independentes do destino, §4/§11/§12/§13 do spec)**:
  - **Hardening das units** `backup-restic`: `NoNewPrivileges=yes`;
    `ReadWritePaths` restrito (`/var/log` → `/var/log/backup-restic.log`);
    corrigido `IOSchedulingClass=Idle`→`idle` (valor maiúsculo **era ignorado**
    pelo systemd; `systemd-analyze verify` agora limpo). Aplicado em
    `/etc/systemd/system/` e `systemd/` (sincronizados).
  - **Validação real**: `backup-restic.service` rodando sob o novo hardening →
    `Result=success`, exit 0, snapshot `4652d855` (475 arquivos, 16 s);
    health `backup_restic` OK.
  - **§4 Arquitetura**: decidido **Opção B — repositórios separados** (local +
    remoto independente), retenção remota 7/4/3; documentar na ativação.
  - **§12 `restic check`**: medido **~2 s** (com cache) → **manter check diário**
    (sem evidência de custo). **§13 NVR**: confirmado ausente do snapshot
    (`restic ls` — sem `.mp4`/`var-log`); espaço estrutural ≈ 120 MiB.
- **Documentação**: `docs/stages/031-backup-offsite.md` §12.4; `systemd/README.md`
  (rastreabilidade com hardening).
- **Próximo passo**: fornecer **destino real + credenciais** (VPS/SFTP, S3, B2,
  WebDAV) para executar backup remoto → restore remoto → teste sem
  `/var/backups/restic` (§18 do spec).

## [Etapa 31.1] — 2026-10-07 — Preparação/hardening da ativação do backup off-site (restauração remota NÃO realizada) — off-site NÃO CONCLUÍDO

- **Objetivo**: ativar o destino off-site real e provar o restore **sem o
  backup local** (spec `/tmp/contiinua.txt`). **Status: NÃO CONCLUÍDA** — não
  existe destino off-site real no ambiente (verificado: sem NFS/SMB/rclone/
  credenciais S3/SFTP/WebDAV); spec proíbe inventar endpoint/credenciais e
  simular backup remoto.
- **Entregue (melhoria arquitetural independente do destino, §12-13 do spec)**:
  - `systemd/backup-restic.service` + `backup-restic.timer`: representação
    **declarativa/versionada** das units do backup (**sem secrets**), cópias
    byte-a-byte das instaladas em `/etc/systemd/system/`.
  - `systemd/README.md`: instalação no host (rebuild/DR), verificação
    (`diff -q`, `sha256sum`) e rastreabilidade do conteúdo.
  - Disaster recovery (`REBUILD.md` §2) deixa de depender "da unit existente
    manualmente" — reconstrução a partir do repo.
- **Documentação**: `docs/stages/031-backup-offsite.md` §12 (estado 31.1 +
  pré-requisitos de aceitação off-site); `ROADMAP.md` (nova linha 31.1 +
  retomada da prioridade); `AGENTS.md` (units versionadas + pendência A1).
- **Validação**: `diff -q` units host↔repo = idênticas; health-check
  `backup_restic` OK; `check-secrets.sh` sem achados.
- **Próximo passo**: quando existir **destino + credenciais reais**, ativar o
  off-site e executar restore remoto validado (§22 do spec).

## [Etapa 31] — 2026-10-07 — Backup off-site cifrado + restauração validada (CONCLUÍDA COM PENDÊNCIA)

- **Objetivo**: proteger os dados críticos do Home Lab com backup local cifrado,
  verificável, com retenção e teste real de restauração — sem colocar secrets no
  GitHub e sem sobrecarregar o notebook. Destino off-site: **pendente** (não
  existe no ambiente; infraestrutura preparada, ver §10 do doc).
- **Ferramenta**: `restic 0.18.0` (apt) — deduplicação + AES-256 + zstd +
  `check` + retenção granular + suporte nativo a futuro remoto (SFTP/S3/B2/rclone).
  Justificativa comparada com borg e com tar legado em
  `docs/stages/031-backup-offsite.md`.
- **Implementação**:
  - Repositório cifrado `/var/backups/restic/` (700); senha
    `/var/backups/restic/.repo-password` (600, fora do Git).
  - `scripts/backup-restic.sh`: fontes `/opt/docker`, `/opt/scripts`,
    `/opt/reports`, `/etc/cron.d`, units systemd (homelab + docker drop-in);
    exclusões (gravações NVR 312 GiB, logs, `error.log` kuma 146 MiB,
    `gravity/FTL dbs`, `*.bak-*`, `www`, caches); retenção
    **7 diários + 4 semanais + 3 mensais**; `restic check` a cada execução;
    `flock` contra concorrência; log em `/var/log/backup-restic.log`.
  - `backup-restic.service` + `backup-restic.timer` (systemd) diário às 05:37
    (`Persistent`, atraso 0–180 s); service com `Nice=10`, IO Idle,
    `CPUQuota=50%`, `MemoryMax=512M`. RPO 24 h; RTO estado ~10 min /
    máquina completa ~1 dia útil (documentado).
- **Testes**:
  - Backup 1ª vez: 252,8 MiB → 115,0 MiB, 28 s. Incremental (dedup): 8 s,
    9 MiB, exit 0 (service systemd 2.27 s CPU / 43.6 MiB pico).
  - `restic check`: sem erros (2 snapshots; 120 MiB).
  - **Restore real** p/ `/tmp/restic-restore-test`: 610 arquivos / 241 MiB em
    **8 s**; permissões preservadas; `PRAGMA integrity_check` do kuma.db = OK;
    sha256 idêntico produção×restaurado em 7 arquivos críticos (secrets, passwd
    mosquitto, lightnvr.ini, go2rtc.yaml, esphome secrets, tar do sistema).
    Restore por serviço (mosquitto via `--include`) em 1 s.
  - Exclusões confirmadas ausentes no snapshot via `restic ls`.
- **Monitoramento**: `health-check.sh` ganhou condição `backup_restic`
  (OK ≤ 28 h / WARN > 28 h / CRIT > 52 h ou repo sem registro) — validado OK
  no `health-current.txt`; alimenta o `alert-engine.sh`.
- **Documentação**: `docs/stages/031-backup-offsite.md` (nova); `ROADMAP.md` e
  `README-DOCUMENTATION.md` atualizados; estratégia de recuperação de secret
  documentada (senha do repo = papel/gestor de senhas do operador).
- **Status**: CONCLUÍDA COM PENDÊNCIA — off-site requer destino real
  (declarado, não inventado).

## [Adicionado] — 2026-10-06 — Guarda de segredos pré-commit (Etapa 30.1)

- `scripts/check-secrets.sh`: varredura de padrões de segredo (RTSP com
  credencial, `user:pass@`, `%40`, hashes bcrypt/APR1, chaves privadas) sobre
  `git ls-files`. Exit 0/limpo ~ exit 1/achou. Falsos positivos documentais
  (formato de URL com placeholders) tratados por exceção no script.
- `githooks/pre-commit`: ativado via `core.hooksPath=githooks`; roda o script
  nos arquivos stagead e bloqueia o commit se achar segredo.
- `CONTRIBUTING.md`: documenta a guarda e a política de não-bypass.
- Validação: commit `69726a9` passou pelo hook com "check-secrets: OK".

## [Etapa 30.1] — 2026-10-06 — Versionamento Git + documentação estruturada + preparação GitHub

- **Objetivo**: transformar `/opt/docker` em repositório Git versionado com
  documentação estruturada e pronta para auditoria — sem alterar a
  infraestrutura funcional.
- **Feito**:
  - `git init` no `/opt/docker` (branch `main`); identidade local
    `homelab <andreljp@gmail.com>`.
  - `.gitignore` cobrindo segredos/artefatos (secrets/, .envs/, .htpasswd,
    chaves/certificados, acme.json, data/, logs/, backups/ e seus tarballs,
    base do HA, `.db`, etc.);
    exceção consciente: `backups/README.md` e `backups/PLANO-EVOLUCAO.md`
    (documentação, não dados).
  - `.env.example` sanitizado no raiz (valores nunca commitados).
  - `README.md`: novo preâmbulo com identidade do projeto (objetivo,
    hardware confirmado, SO, infraestrutura real, estado atual, próximos
    objetivos).
  - `ROADMAP.md`: histórico das etapas 02–30 com fonte de confirmação +
    próximas etapas prioritárias (31 backup off-site, 32 SSH por chave,
    33 rotação RTSP/cam-02 lockout, 34 credencial do painel Traefik).
  - `CONTRIBUTING.md`: boas práticas, fluxo de mudança, não-fazer.
  - `docs/`: estrutura nova;
    `docs/stages/030-display-hdmi.md` (Etapa 30 consolidada);
    `docs/services/{inventory,traefik,homepage,uptime-kuma}.md`;
    `docs/network/current-network.md` (topologia real + tabela CFTV
    cam↔IP confirmada no go2rtc.yaml).
  - Verificação pré-commit: dry-run `git add -n` + `git check-ignore` com
    76 arquivos elegíveis; **nenhum** segredo na lista; mapeamento de
    câmeras corrigido (.10 = Axis cam-10, não "cam-06").
- **Status**: commit inicial + tag `v0.1.0` e push para repo privado
  (autenticado em 2026-10-06). Repositório: `https://github.com/andreljp2024/home-lab`
  (PRIVADO). Relatório: `/opt/reports/etapa-30.1-versionamento-github.md`.

## [Alterado] — 2026-10-06 — Console: grade do NVR ordenada por IP (todas as 10 câmeras validadas)

- **Sintoma**: a grade 4×4 do LightNVR exibia as câmeras na ordem do banco
  (`cam-01`…`cam-10`, ou seja .13, .14, .15, .17, .18, .19, .12, .22, .26, .10),
  longe da ordem numérica de IP — difícil correlacionar câmera ↔ posição na TV.
- **Causa**: o LightNVR ordena o Live View por `localStorage["lightnvr-camera-order"]`
  no perfil do navegador (array com os nomes dos streams na ordem desejada;
  função `yi()` em `LiveView-*.js`). A chave nunca tinha sido definida e o grid
  caía na ordem da API (id de criação). Não há persistência server-side
  (a coluna `priority` da tabela `streams` não é usada pela grade).
- **Correção**: definida a chave no Chrome do kiosk (`~/.config/chromium-kiosk`)
  com a ordem **crescente de IP**:
  `cam-10(.10), cam-07(.12), cam-01(.13), cam-02(.14), cam-03(.15), cam-04(.17),
  cam-05(.18), cam-06(.19), cam-08(.22), cam-09(.26)`. Foi injetada via CDP:
  Chromium relançado com `--remote-debugging-port=9222` (só loopback), expressão
  `localStorage.setItem(...)` avaliada com websocket puro (helper novo
  `/opt/scripts/cdp-eval.py`, sem dependências), página recarregada.
- **Validação**: reload do grid em modo debug → células no DOM com
  `data-stream-name` na ordem por IP; depois que o buffer estabilizou, todas as
  **10 câmeras** com `<video>` `readyState=4` reproduzindo (`currentTime`
  avançando, incluindo a `.10` AXIS que conecta via HLS e demora a encher o
  buffer). Voltei a subir o kiosk **sem** a porta de debug (fechada, nada
  exposto) e a ordem persistiu (localStorage vive no perfil, sobrevive a
  reboots/matadas dos Chromium).
- **Nota de manutenção**: se o perfil do kiosk for recriado, redefinir a chave
  (`CHANGELOG` + `SERVICES.md` documentam o procedimento via `cdp-eval.py`).

## [Corrigido] — 2026-10-06 — Console: ordem do grid NVR voltava a `null` (permissão do Local Storage do kiosk)

- **Sintoma**: dias depois de definir a ordem por IP, as câmeras `.17`/`.18`
  (cam-04/cam-05) apareciam sem imagem — e a grade voltava à ordem do banco.
  Mesmo reaplicando `localStorage['lightnvr-camera-order']`, a chave sumia a
  cada religada do Chromium.
- **Causa raiz**: a pasta
  `/home/andreljp/.config/chromium-kiosk/Default/Local Storage/leveldb` estava
  `root:root` mode `775`. O Chromium roda como `andreljp`, que não tem escrita
  nos outros — logo o LevelDB **nunca** era gravado em disco; o `localStorage`
  ficava só em memória e evaporava no `pkill`/fechamento. (A pasta havia sido
  criada numa execução antiga como root.)
- **Correção**: `chown -R andreljp:andreljp .../leveldb` + `chmod 700`. Única
  entrada fora do dono `andreljp` em todo o profile.
- **Validação**: reaplicada a ordem e confirmado pelo decodificador do LevelDB
  (`000003.log`) que `nvr.home.arpa` → `lightnvr-camera-order` agora **persiste
  no disco**; kiosk relançado normal (porta 9222 fechada) e as 10 câmeras
  exibidas EM MOVIMENTO na ordem por IP.
- **Investigações descartadas**: backend 100% saudável (producers `.17`/`.18`
  recebendo ~844MB/~842MB, player `mse/fmp4` conectado, gravação ativa, zero
  erros nos logs) — não era problema de RTSP/rede; os segmentos vazios vistos
  no log eram consequência do `pkill` durante a manutenção.

## [Corrigido] — 2026-10-06 — Console local: quiosque sobe sozinho no boot (autologin tty1)

- **Sintoma**: após reboot físico o X/Fluxbox/Chromium não subiam — o autostart
  dependia de um helper em `/tmp` (`/tmp/quiosque-up.sh`), que sumia a cada boot.
  Em 2026-10-06 isso foi observado: o host reiniciou e o quiosque saiu sem X;
  recuperação manual via `xinit` + `.xinitrc` → fluxbox → kiosk.
- **1ª tentativa (unit `homelab-kiosk.service`)**: unit `WantedBy=graphical.target`
  → wrapper `/usr/local/sbin/homelab-kiosk-x11` (espera DNS 120 s, limpa lock
  stale, idempotente se já há X em `:0`, roda
  `runuser -u andreljp -- xinit ... -- :0 vt1 -nolisten tcp`). No 1º boot o X
  morria ~1 s: corrida com o `systemd-logind` (unit subia antes; ao assumir o
  seat o logind revogava DRM/input). `After=systemd-logind.service` corrigiu o
  1º boot, mas **não o 2º**.
- **Causa raiz definitiva (2 boots)**: a unit subia um X **sem sessão logind**
  (serviço de sistema, fora do seat0/tty1). ~5 s depois, quando logind/udev
  terminavam de acertar o seat no boot, o DRM era revogado
  (`config/udev: removing GPU device /dev/dri/card0` → todos os inputs removidos
  → `Server terminated successfully (0)` — sem DENIEDs do AppArmor; descartado).
  A sessão manual validada (`loginctl show-session` = `seat0/tty1`) e o `startx`
  do login usam `-keeptty -auth /tmp/serverauth.*` e têm sessão logind — e
  subiram **sempre** estáveis.
- **Correção final**: autologin do `andreljp` na `tty1`
  (`/etc/systemd/system/getty@tty1.service.d/autologin.conf`: `agetty
  --autologin andreljp`, `RestartSec=5`) → `.bash_profile` → `startx` → Fluxbox
  → kiosk. Cria a sessão logind no seat0/tty1 e, se a sessão cair, o agetty
  re-loga em ~5 s (auto-recuperação). Unit `homelab-kiosk.service`
  **desabilitada** (arquivos mantidos como reserva); `.bash_profile` mantém a
  guarda "só `startx` se não houver X ativo em `:0`".
- **Bug na guarda do `.bash_profile` (encontrado na validação)**: o padrão
  `^/usr/lib/xorg/Xorg :0 ` nunca casava com o cmdline real
  (`Xorg -nolisten tcp :0 …`) — a guarda era inofensiva e permitiria um
  segundo X. Corrigido para `^/usr/lib/xorg/Xorg .* :0( |$)` (também no
  wrapper da unit de reserva).
- **Página em branco no boot (corrigido)**: com o autologin, o Chromium abria
  junto/antes de o LightNVR responder → tela 100% branca até um reload manual
  (título ficava "nvr.home.arpa/… - Chromium" em vez de "Live View - LightNVR").
  `.bash_profile`/`startx` não tinham a espera de DNS que existia no wrapper da
  unit — e DNS nem bastava (`/etc/hosts` já resolve `*.home.arpa` → 127.0.0.1).
  Correção no launcher `/usr/local/bin/homelab-kiosk`: espera o **HE endpoint**
  (`curl -sk` ao alvo) retornar 2xx, timeout 360 s, logando o resultado;
  abre mesmo assim se não responder.
- **Validação**: drop-in testado de verdade no `tty2`
  (`getty@tty2` + mesmo drop-in → sessão `seat0/tty2` criada e shell abriu);
  sem `-o '-- \u'` — com ele o agetty 2.41 chamava `login --` sem `-f` e o
  autologin não logava. `systemd-analyze verify` OK; `homelab-kiosk.service` →
  `disabled`. Reboot pendente de verificação (janela "Live View - LightNVR" em
  fullscreen com vídeo em movimento após subir).
- **Reboot de validação (2026-10-06 ~21:19, boot físico) — APROVADO**:
  autologin subiu a sessão `seat0/tty1` e o Xorg com `-keeptty -auth`; a grade
  "Live View - LightNVR" abriu em fullscreen 1366×768 e o vídeo **em movimento**
  (~35–41% dos pixels mudam a cada 2 s). Derrubar o X recriou a sessão sozinha
  pelo autologin (~20–35 s), validando a auto-recuperação. `systemctl --failed`
  vazio.
- Sem rollback: mudança aditiva (unit nova + guarda no script de login).

## [Corrigido] — 2026-10-06 — LightNVR: Live View do quiosque sem vídeo (rota /go2rtc → 1984)

- **Sintoma**: grade ao vivo (`?cols=4&rows=4&controls=0`) abria e autenticava,
  porém todas as tiles ficavam em branco. Causa: o Traefik envava **tudo** de
  `nvr.home.arpa` para a porta 8080 (app lightnvr), cujo proxy interno p/ go2rtc é
  HTTP-only (libcurl). `/go2rtc/api/ws`, `/go2rtc/api/webrtc` e `/go2rtc/api/stream.m3u8`
  retornavam 404 do roteador da 8080 (browser autenticado, confirmado no
  `/opt/docker/logs/traefik/access.log`).
- **Correção** (`/opt/docker/stacks/lightnvr/docker-compose.yml`): segundo roteador
  Traefik `Host(nvr.home.arpa) && PathPrefix(/go2rtc)` com `priority=100` apontando
  para a porta **1984** (processo go2rtc embed, `base_path=/go2rtc`), conforme
  `docs/REVERSE_PROXY.md` do upstream. Middleware `nvr-go2rtc-origin` (`ipAllowList`
  192.168.18.0/24 + 127.0.0.1 + 172.18.0.1) porque o embed não tem auth própria.
- **Validação**: `curl https://nvr.home.arpa/go2rtc/api/streams` → 200; `m3u8` →
  200; WS upgrade → 400/101 (não mais 404); HLS segments `.m4s` → 200 contínuos
  (10 cams LIVE). Tiles do quiosque agora exibem vídeo.
- **Backup/rollback**: `/root/lightnvr-go2rtc-route-20261006/` (compose anterior).
- Obs.: exigiu recriação do container (`docker compose up -d`).

## [Alterado] — 2026-10-06 — RouterOS: DNS primário Pi-hole + secundário AdGuard

- Definido em `/ip dns set servers=192.168.18.254,94.140.14.14` e no
  `/ip dhcp-server network set 0 dns-server=192.168.18.254,94.140.14.14`
  (validado: `:put [/ip dns get servers]` = `192.168.18.254;94.140.14.14`).
  Ordem: **primário `192.168.18.254`** (Pi-hole) e **secundário `94.140.14.14`**
  (AdGuard) — se o Pi-hole parar, o RouterOS usa o secundário sem travar a LAN.
- Resolução validada: `google.com` → 142.251.0.100; `pihole.home.arpa` →
  192.168.18.254; domínio inexistente → erro "dns name does not exist" (rápido).
- **Reversão**: `/ip dns set servers=192.168.18.254` e DHCP idem.
- Api de hoje é reversão parcial da limpeza da manhã (que deixara só o `.254`);
  o backup da manhã segue em `/root/routeros-dns-clean-20261006/`,
  o backup deste estado em `/root/routeros-dns-dual-20261006/`.

## [Removido] — 2026-10-06 — LightNVR: resíduo de config do layout 0.34.5

- Removido `/opt/docker/data/lightnvr/etc-lightnvr/lightnvr/` (subdir com
  `lightnvr.ini` e `go2rtc/`) — resíduo do layout **pré-0.42.9** (data 2026-10-02/03,
  `retention_days=3`). O processo ativo usa `-c /etc/lightnvr/lightnvr.ini`
  (raiz, montado pelo compose); nada referenciava o subdir.
- **Backup**: `/root/lightnvr-obsolete-config-20261006/` (16K).
- `SECURITY.md` atualizado (o ini de segredo agora é o único path).

## [Investigado] — 2026-10-06 — Pi-hole: SERVFAIL "pontual" é saturação de CPU, não bloqueio

### Diagnóstico (concluído, sem alteração de config)
- **Sintoma**: consultas pontuais com NXDOMAIN/SERVFAIL percebidas pelos clientes.
- **Causa raiz**: quando o host satura CPU (load >~8), o FTL expira a resposta
  UDP dos upstreams (timeout 2000 ms, log
  `Cannot receive UDP DNS reply: Timed out`) e responde `SERVFAIL`.
  Observado em rajada 15:33→16:00 com load 7.8→13.2 (688 SERVFAIL no dia, 0
  após 16:01 quando o pico cessou). Disparadores: restart do FTL (01:06; 85–364
  SERVFAIL/REFUSED em minutos) e CPU do kiosk/Chromium + LightNVR + go2rtc
  (i3 M380 2c/4t).
- **Descartado**: `update.pi-hole.net` e `fetch.traefik.io` retornam NXDOMAIN
  **legítimo** (domínios inexistentes; mesmo via 1.1.1.1). Bloqueios (158/dia)
  são ad-block normais (ogads, doubleclick).
- **Sem ação necessária na config do Pi-hole.** Mitigação indireta: reduzir o
  consumo de CPU do quiosque/NVR se quiser eliminar os SERVFAIL sob load.

## [Alterado] — 2026-10-06 — NVR: retenção de 1 dia e substream no preview da grade

### Armazenamento
- **Taxa real de gravação reavaliada**: ~16 GB/h (~380–400 GB/dia) em 1080p com
  10 câmeras — bem acima da estimativa inicial de ~60 GB/dia.
- **`retention_days` global reduzido de 2 para 1 dia** via `POST /api/settings`
  (LightNVR 0.42.9 rejeita `PUT` nesse campo; o endpoint aceito é `POST`).
  Sincronizado no `lightnvr.ini` (`[storage]`).
- **`mp4_retention_days = 1`** (era 2) em `lightnvr.ini` — campo não exposto na
  API, editado direto no ini e aplicado com `docker restart lightnvr`.
- Limpeza confirmada: `StorageManager` ativo (intervalo 900s, deep 21600s).
  Disco HDD (`/dev/sdb1`, UUID `204f585b-3f1d-4a77-b7fc-796ca8b1792c`): de ~85%
  para ~27% de uso.

### Live view / grade
- **`sub_stream_url` configurado nas 10 câmeras** (Hikvision `Channels/102`;
  Axis `resolution=640x360`). O go2rtc regenerou as streams `*_sub`
  automaticamente. A grade 3x4 do quiosque agora faz preview em 640x360.
- **Nota (limitação do app)**: o substream é usado **apenas no preview da grade**.
  Por design do LightNVR 0.42.9, *gravação e fullscreen sempre usam a stream
  principal* (1080p) — confirmado pelo help text (`subStreamUrlHelp`) e por teste
  reversível (segmento gravado continuou 1920x1080). Logo, não há como gravar só
  o substream mantendo 1080p ao vivo; a mitigação de espaço é via retenção de 1
  dia, não via redução da resolução gravada.

### Rolling back
- Retenção: `POST /api/settings` com `{"retention_days":2}` + `mp4_retention_days=2`
  no ini + `docker restart lightnvr`.
- Substream: API `PUT /api/streams/<nome>` com `{"sub_stream_url":""}` em cada cam.

## [Alterado] — 2026-10-05 — Homepage: tema preto/verde e rota local do quiosque

### Interface
- **Fundo preto puro e tipografia verde** no tema escuro, a pedido do usuário.
  A paleta `--color-50..900` inteira passa a ser verde; o fundo da página é
  `rgb(0 0 0)` e os cartões ficam em `rgb(13 13 13)` — um degrau acima do preto
  para não colapsar visualmente.
  Medido por CDP em 1920x1080: **106 trechos de texto, 0 cores de texto fora da
  rampa verde, 0 falhas WCAG** (pior caso 11.98:1), 0 overflow horizontal e
  vertical, 0 elementos cortados, `lang="pt-BR"`, fundo `rgb(0 0 0)`.
  Confirmado por pixel na tela real: fundos `rgb(13 13 13)`/`rgb(19 19 19)`,
  texto `rgb(34 255 72)` e `rgb(0 255 65)`.
- Cores de status (`good`/`warn`/`danger`) **preservadas** — em painel de
  monitoramento "erro" não pode parecer "verde".
- Rollback: `config/management/homepage/.bak/custom.css.20261005-215712`.

### Corrigido
- **Rota `kiosk.home.arpa` sem BasicAuth** (`configs/traefik/dynamic/kiosk.yml`,
  `ipAllowList` `127.0.0.1/32` + `172.18.0.1/32`, serviço `homepage@docker`).
  O Chromium do quiosque não tem keyring e não descriptografa a credencial
  cifrada no Login Data, então abria um diálogo de login travado sobre a tela
  cinza. `home.home.arpa` **segue com BasicAuth** para uso manual.
  O hostname exigiu entrada em `HOMEPAGE_ALLOWED_HOSTS` (o Next.js devolve 400
  para host não permitido) e em `/etc/hosts` (`127.0.0.1 kiosk.home.arpa`).
- **Instâncias duplicadas do `homelab-kiosk`** eram a causa do reinício
  constante do Chromium (`código 0`) e da troca de abas no quiosque: o script
  tem `while :; do chromium …; sleep …; done`, então N launchers disputam o
  mesmo navegador e cada saída de um relança o outro.
  Causa raiz: `pkill -f '^/usr/local/bin/homelab-kiosk'` **não casa** com o
  processo real, que é `/bin/sh /usr/local/bin/homelab-kiosk` (o `^` ancorado
  falha). O launcher continuava vivo e ressuscitava o Chromium após cada
  `pkill -x chromium`. Encerrar por PID exato e conferir
  `pgrep -fc '^/bin/sh /usr/local/bin/homelab-kiosk'` = 1 ao religar.
- Tema neutro do Tailwind: sobrescrever `--color-*` **não** alcança
  `gray`/`slate`/`zinc`/`neutral`/`stone`, porque o Homepage compila essas
  famílias em **hex literal** (ficava `rgb(159 159 159)` na tela). Resolvido
  redefinindo `--color-<família>-*` **e** com regra por seletor de classe
  (`[class*="text-gray-"]` etc.) usando `!important`.

- **Validação final na própria TV** (HDMI-1, 1920x1080): fundo preto
  (`rgb(13 13 13)`/`rgb(25 25 25)`), 88,5% da tela em luminância muito escura e
  texto em `rgb(34 255 72)` / `rgb(0 255 65)`. O DOM não tem **nenhum** trecho
  de texto fora da rampa verde; os 2 únicos elementos não verdes são ícones SVG
  de serviço (2 blocos de 32x31 px em `#18BCF2`), que mantêm a cor própria por
  decisão de hierarquia visual.
- **`homelab-kiosk` agora tem trava de instância única** (`mkdir` atômico em
  `/tmp/homelab-kiosk.lock`, com recuperação de lock órfã). Era a causa real do
  reinício em laço: com dois launchers, o Chromium recém-aberto com o mesmo
  `--user-data-dir` **delega** para o processo que já está rodando e sai com
  `código 0` em menos de 1s. O log tem **13 saídas com 0s** e **6 com 1s** —
  exatamente essa assinatura, e datam de 2026-10-03. Um launcher iniciado solto
  (fora do Fluxbox) sobrevive ao logout do X e colide com o do boot seguinte.
  Agora a segunda instância registra `outra instancia ativa (pid N); esta
  saindo` e sai. Testado: subindo uma segunda instância ela sai com `0` e
  continua 1 launcher + 1 Chromium. Backup:
  `/root/homelab-kiosk.bak-20261005-2335`.
- O `homelab-kiosk` agora **recalcula a posição da janela a cada start** do
  Chromium (antes era só uma vez, antes do loop). O cabo do monitor externo
  entrou e saiu durante a sessão, e com o cálculo único o quiosque ficava preso
  no `LVDS-1` mesmo com a TV ligada. Agora, a cada reinício do navegador, o
  `xrandr` é consultado de novo e a flag `--window-position` é remontada; o log
  registra a troca (`saida de video mudou (janela: ...)`). Sem mudar de janela
  não há reinício extra. Backup: `/root/homelab-kiosk.bak-20261005-2325`.

### Gotchas
- Arquivos em `configs/traefik/dynamic/` são renderizados como **template Go**:
  qualquer `{{...}}` — **inclusive dentro de comentário** — aborta o provider
  inteiro e derruba todas as rotas com 404. Erro visto:
  `template: … can't evaluate field IPAM in type bool`.
- O `file.provider` tem `watch: true`, mas o diretório é montado **read-only** e
  a edição in-place não recarregou; foi preciso reiniciar o Traefik.
- **O cabo do monitor externo está intermitente.** O `HDMI-1` alternou entre
  `connected` (1920x1080+1366+0) e `disconnected` (0mm x 0mm) várias vezes em
  ~10 minutos, sem que ninguém mexesse no monitor. Quando desconectado, a saída
  continua aparecendo no `xrandr --query` **com geometria** (`1920x1080+1366+0`),
  então filtrar só por "tem geometria" não basta — o launcher checa
  `$2 == "connected"` e ignora corretamente. Suspeita de cabo/porta frouxo:
  **é hardware, revisar a conexão física.**
- Editar `/usr/local/bin/homelab-kiosk` com o script em execução é perigoso: o
  `sh` lê o arquivo por offset e pode executar lixo. Matar o launcher antes de
  editar.
- Editar o CSS/JS do Homepage **não** exige reiniciar o container (o arquivo é
  montado), mas o Chromium **cacheia**: é preciso reiniciar o quiosque para ver
  a mudança.
- `pkill -f '<frase com espaços>'` interpreta a frase como vários padrões e o
  shell pode se matar. Preferir PID exato ou `pgrep -f '[/]usr/local/bin/...'`.

## [Alterado] — 2026-10-05 — Kiosk: dashboard movido para o monitor externo (perfil de vídeo `extend`)

### Interface
- **Monitor externo (`HDMI-1`) habilitado via `homelab-display extend`.** A saída
  estava conectada na placa (1920x1080, 480x270 mm) mas **fora do layout**:
  `xrandr --listmonitors` reportava 1 monitor só. Causa: o `startx` não tem
  hotplug de vídeo, então um monitor plugado depois precisa de um perfil
  aplicado. Layout: `LVDS-1` 1366x768+0+0 (primary) + `HDMI-1`
  1920x1080+1366+0. Raiz do X: 3286x1080.
- **Dashboard movido do painel do notebook para o monitor grande.** Janela do
  quiosque em `1920x1080`, origem absoluta `X=1366 Y=0`. O `LVDS-1` passa a
  mostrar a área de trabalho do Fluxbox.
- Perfil salvo em `~/.config/homelab-display.profile` = `extend`, reaplicado no
  boot por `homelab-display restore` (`~/.fluxbox/startup:18`). Antes era
  `normal`, que faz `--output <externo> --off` — o layout manual teria sido
  apagado no próximo reboot.

### Corrigido
- **`--kiosk` do Chromium ignora o monitor primário do X.** Ele abre em tela
  cheia no monitor onde a *janela nasce*, não no primário. No perfil `extend` o
  painel interno é o primário, então o quiosque caía no painel do notebook.
  `/usr/local/bin/homelab-kiosk` agora calcula o offset via `xrandr` e injeta
  `--window-position=<X>,<Y>`, a cada start.
  - A saída alvo é descoberta como a **conectada e não-primária**, seguindo o
    mesmo princípio do `homelab-display`: *"os nomes de output NÃO são fixos"*.
    Não é `HDMI-1` fixo. Saída `--off` aparece como `connected` **sem
    geometria** e por isso é ignorada — no perfil `hdmi` (só o externo) não há
    flag e o `--kiosk` preenche a tela única.
  - A geometria é varrida por padrão `NNNxNNN+X+Y` em vez de campo fixo: o
    `xrandr` insere o texto `primary` entre `connected` e a geometria quando a
    saída é primária, deslocando o índice.
  - Feito em `awk`, não `sed`: em BRE o `\+` é quantificador ("1 ou mais"), não
    o literal `+` — a versão com `sed` zerava o X e gerava `--window-position=,`.
  - `HOMELAB_KIOSK_WINDOW="X,Y"` sobrescreve a descoberta.
- **Chromium órfão segurava o profile lock.** Encerrar o launcher (`TERM`) não
  mata o Chromium filho: ele é reparentado para o `init` (`ppid=1`) e segue
  segurando o lock de `~/.config/chromium-kiosk`. O launcher reiniciava em
  laço com `Opening in existing browser session.`, encerrando em ~1 s por
  vez. Procedimento correto: parar o launcher **antes** e matar os Chromium por
  `pgrep -x chromium` (nunca `pkill -f 'cr-hp'`, que casa com o próprio shell).
- **Atalho "Reiniciar quiosque" do Fluxbox não reiniciava** — matava o quiosque e
  deixava a tela em branco. Duas causas somadas, ambas em
  `~/.fluxbox/{keys,menu}`:
  1. `pkill -f homelab-kiosk` **casa com o próprio shell que o executa** (o
     Fluxbox roda o item via `/bin/sh -c`, e a linha de comando contém o
     caminho). O shell se auto-mata com SIGTERM (rc=143) **antes** do `nohup`
     seguinte — nunca chegava a reiniciar. Verificado em
     `/tmp/selftest.sh`: sem colchetes rc=143, com colchetes sobrevive.
     O padrão entre colchetes `[h]omelab-kiosk` **não resolve**, porque o resto
     da linha (`nohup /usr/local/bin/homelab-kiosk …`) ainda casa sem colchetes
     (medido: 4 processos em vez de 1). Passou a ser
     `pkill -x -f "/bin/sh /usr/local/bin/homelab-kiosk"` — casa a linha de
     comando **inteira**, 1 processo. Sem aspas o `pkill` recebe dois padrões e
     aborta (`apenas um padrão pode ser fornecido`).
  2. Só matava o launcher, deixando o Chromium órfão segurar o profile lock
     (ver item acima). Acrescentado `pkill -x chromium`, que casa o **nome** do
     processo e portanto não tem risco de auto-matar o shell.

### Alterado (preferências do quiosque)
- **Rotação de tela zerada.** O profile tinha `hp-rot=rotate-180` gravado, que
  virava o dashboard de cabeça para baixo. O `localStorage` foi limpo — só
  existiam `hp-rot`, `hp-theme` e `nextauth.message`. Sem `hp-rot`,
  `montarRotacao()` não aplica `rotate-180` no `body`. A senha BasicAuth **não**
  foi afetada: fica no `Login Data` (sqlite), fora do `localStorage`.
- O tema volta ao padrão do `settings.yaml` (`dark`) até o usuário usar o toggle.

### Rollback
- Launcher: `cp -a /root/homelab-kiosk.bak.20261005-210702 /usr/local/bin/homelab-kiosk`
- Display: `homelab-display notebook` (só o painel interno) ou
  `homelab-display normal`. `restore` reaplica o perfil salvo.

### Validação
- `xrandr --listmonitors` → 2 monitores; `xdpyinfo` → `3286x1080`;
  `homelab-display status` → interno `LVDS-1`, externo `HDMI-1`, salvo `extend`.
- `xwininfo` da janela → `1920x1080+1366+0`, `WM_NAME = "Home Lab - Chromium"`.
- Flag confirmada no processo: `--window-position=1366,0`; log do launcher
  registra `janela=--window-position=1366,0`.
- Chromium com `ppid` = launcher (sem órfão), 1 instância do launcher.
- `sh -n` e `awk` OK. Lógica de descoberta exercitada nos 3 perfis reais:
  `extend`→`1366,0`; `hdmi`→sem flag; `notebook`→sem flag.
- Amostragem de pixels em `HDMI-1`: `#041408` 34,1%, 67,4% muito escuros, 2,7%
  esverdeados (matrix ativo). Em `LVDS-1`: 100% luminância média (area de
  trabalho do Fluxbox, como esperado).
- `docker ps` → 9/9 `healthy`; `health-check.sh` → **OK** (era CRIT por causa
  do Live View do LightNVR, que consumia ~113% de CPU no Chromium).
- **Revalidação do painel no viewport real (1920x1080)** por CDP, já que a
  medição de contraste/layout anterior era de 1366x768. Chromium *headless*
  com `--remote-debugging-pipe` (stdio fd 3/4, sem WebSocket — o Node 20 não
  tem `WebSocket` global), profile temporário, `Emulation.setDeviceMetricsOverride`
  para forçar 1920x1080 exato, pin SPKI do launcher e header `Authorization`
  injetado pelo próprio pipe (a credencial não vai no argv):
  - `docScroll` 1920x1080 = `clientSize` → **overflow horizontal 0 px**,
    vertical 0 px (cabe sem rolar), **0 elementos cortados**;
  - `<html class="dark scheme-dark theme-indigo">`, `<body class="">` →
    tema matrix ativo e **sem `rotate-180`** (a rotação zerada de fato);
  - `lang="pt-BR"`, `body background rgb(2, 10, 4)` = `#020A04`;
  - 106 textos visíveis (106 vs 92 em 1366x768 — o viewport maior mostra mais);
  - pior contraste **13,87:1**, **0 falhas WCAG AA**.

## [Alterado] — 2026-10-05 — Homepage: tema claro/escuro + escuro "matrix" (preto com verde aceso)

### Interface
- **Re-tematização total do Homepage via variáveis CSS, sem `!important`.**
  O Homepage 2.4.0 monta a paleta como `--color-50..900` na classe
  `theme-<cor>` do `<html>`, e os componentes consomem
  `rgb(var(--color-NNN)/1)`. Redefinir essas variáveis re-tematiza a interface
  inteira — essa é a sanctioned extension point do projeto, então não há
  briga com o Tailwind e não se depende de classes utilitárias.
  - **Escuro — "matrix"**: fundo `#020A04` (quase preto com tom esverdeado),
    texto `#8FFFA8`, fonte monoespaçada e *glow* de tubo
    (`text-shadow` em duas camadas). Corrimas de terminal sutis via
    `body::after`, desligadas sob `prefers-reduced-motion`.
  - **Claro**: neutro frio (slate), alto contraste, sem *glow*.
- **Toggle de tema em runtime** (botão fixo no canto inferior direito):
  alterna `dark`/`light` + `scheme-dark`/`scheme-light` no `<html>` e persiste
  em `localStorage` (`hp-theme`). Um `MutationObserver` reaplica a escolha
  quando o React do Homepage reescreve a classe do `<html>` em um re-render.
- **Correção de contraste**: `--color-500` do tema claro escurecido para
  `rgb(71 85 105)`. A descrição dos serviços estava em 4.55:1 (margem mínima
  sobre 4.5:1); passou a 7.24:1.
- **Cores semânticas preservadas**: `good`/`warn`/`danger` continuam
  emerald/amber/rose. Não foram "matrixizadas" — em um painel de
  monitoramento, indistinguishable "erro" de "verde" seria perigoso.

### Bug corrigido
- `<html lang="en">` → `pt-BR`. O Homepage 2.4.0 **ignora** `language:` do
  `settings.yaml` e sempre emite `lang="en"`, apesar de `language: pt-BR`.
  Corrigido no `custom.js`. Afeta leitores de tela e hifenização.

### Regressão
- Botão "voltar ao topo" e o menu de rotação/espelhamento foram preservados
  intactos. Os `inline styles` índigo/cinza que conflitavam com o tema
  foram removidos; a cor passou a vir do `custom.css`.

### Validação
- Contraste medido por CDP percorrendo todo texto visível em ambos os temas:
  **92 trechos, 0 falhas WCAG**. Pior caso: **13.87:1** no escuro (AAA) e
  **7.24:1** no claro (AAA).
- Toggle validado nos dois sentidos + persistência após reload; rotação
  validada (`matrix(-1,0,0,-1,0,0)`) e revertida a `none`; **0 erro de JS**.
- `9/9` containers `healthy`; `health-check.sh` OK.

### Curiosidade técnica
- **O Homepage 2.4.0 suporta `custom.js`, apesar de não haver referência a ele
  em `/app/src`.** A imagem standalone não embarca todo o `src`; a injeção
  `<script src="/api/config/custom.js">` só aparece no bundle compilado
  (`/app/.next/static/chunks/pages/index-*.js`), via `next/script`
  `afterInteractive`. Por isso **não aparece no HTML do `curl`** e só executa
  após a hidratação — carregou normalmente no navegador. Uma busca por
  "custom.js" no `src` daria a conclusão errada de que não é suportado.
- Existe `src/components/toggles/theme.jsx` (toggle nativo, com
  `MdToggleOn`/`MdToggleOff`) mas **nada o importa** — código morto em 2.4.0.
  O `ThemeToggle` não aparece na UI; foi por isso que o toggle foi escrito em
  `custom.js`.

### Rollback
- `config/management/homepage/.bak/custom.css.20261005-203019`,
  `.bak/custom.js.20261005-203019` e `.bak/settings.yaml.20261005-203019`
  (este último inalterado). Basta restaurar os arquivos — não há estado no
  container, tudo é lido de `/app/config` a cada request.

## [Corrigido] — 2026-10-05 — Painel: senha BasicAuth removida do HTML + Axis 192.168.18.10 integrada

### Segurança (prioridade)
- **Removida a credencial BasicAuth embutida no HTML do painel.**
  `index.html` carregava `window.__TRF_AUTH__ = "Basic " + btoa(...)` com
  usuário e senha em texto puro. Quem abrisse a página lia a senha — e a página
  é servida a qualquer cliente autorizado a ver o HTML.
  - Causa raiz do hack: ao validar com `http://<redacted>@host/`, o navegador
    **rejeita** `fetch()` relativo com credenciais na URL
    (`Request cannot be constructed from a URL that includes credentials`).
    Era um **artefato do método de teste**, não um defeito de produção.
  - Correção: apagado o `<script>` do `index.html` e removido o ramo
    `Authorization` de `pega()` em `app.js`. O Traefik continua aplicando
    BasicAuth e o navegador reaproveita as credenciais do prompt nativo em
    requisições same-origin. `window.__TRF_AUTH__` não existe mais.
  - Validado por CDP com a credencial injetada **na camada de rede**
    (`Network.setExtraHTTPHeaders`), que é o que o navegador faz nativamente:
    painel renderiza `10` roteadores / `11` serviços / `6` middlewares /
    `2` entradas, `0 erro(s)`, sem segredo no DOM. Sem auth, tudo segue `401`.
- **Corrigido o harness de regressão** `stacks/traefik/painel/test-render.js`,
  que estava quebrado desde a mudança de `pega()` para URL absoluta: o mock
  não tinha `window.location.origin`. Corrigido e passando
  (`RESULTADO: app.js OK em todas as vistas`).

### NVR
- **Câmera Axis 192.168.18.10 integrada** como `cam-10-192.168.18.10`
  (`rtsp://<redacted>@192.168.18.10:554/axis-media/media.amp`).
  - Diagnóstico: a Axis exige **autenticação Digest** (`401`,
    `WWW-Authenticate: Digest realm="AXIS_B8A44F02447A"`); ONVIF também exige
    credencial (`SOAP Fault`). Verificado com `ffprobe` que **as mesmas
    credenciais das outras câmeras** servem, com as mesmas flags de toque.
  - `h264 1920x1080 30fps`, gravando e com `go2rtc native HLS ready`.
  - ONVIF periódico segue **quebrado upstream** no 0.42.9 (usar o botão da UI).
- **Normalizadas as URLs RTSP de `.22` e `.26`** (inseridas direto no SQLite
  anteriormente). Tinham a senha com `@` **cru**, deixando dois `@` na URL —
  só funcionavam porque a RFC usa o **último** `@` como delimitador, e eram
  inconsistentes com as outras 7 (`%40`). Backup do banco antes da alteração:
  `backups/system/lightnvr.db.pre-urlfix.20261005-195326`.
- **Validação real de todas as 10 streams** via `ffprobe` no caminho de
  live-view do go2rtc (`:8554`): **9 no ar** em `h264 1920x1080`;
  `cam-02` (`.14`) segue desabilitada por lockout M4. `.22` é a única a
  entregar **60fps**. 8 segmentos concluídos conferidos com `ffprobe`.
  - Learned lesson: sondar o segmento **mais recente** dá falso `FALHA`,
    porque o `moov` só é escrito no fechamento — é preciso um segmento já
    concluído.

### Corrigido
- **`services.yaml` do Homepage** com informação falsa: anunciava "6 câmeras
  ativas" e um comentário afirmando que `?layout=grid&cols=3&rows=4` forçava
  grade 3x4 — a query string é **ignorada** no 0.42.9. Removida a query,
  descrição corrigida para "10 câmeras (9 no ar + 1 desativada)".

### Diagnosticado — **alarme falso, desfeito** (registrado para não repetir)
- Cheguei a alertar risco de encher o disco ("44,2 GB fora da janela"). **Era
  erro meu de consulta**: contei arquivos por *data*, não por *órfão*.
  - Medição correta: **87 arquivos órfãos = 2,0 GB** (raiz do stream, sem pasta
    de data, último escrito em 2026-10-03 01:03). O layout legado **parou** nessa
    data — não é recorrente.
  - `SELECT COUNT(*) FROM recordings WHERE file_path NOT LIKE '%/2026/%'`
    → **0**. Nenhuma gravação do banco usa caminho legado; as 1.485 gravações
    (500 GB) estão todas em pastas `2026/10/DD`, coerentes com os 505 GB em disco.
  - A retenção está **funcionando**: janela no banco de 2026-10-03 20:10 a
    2026-10-05 20:13 (exatamente 2 dias). O `StorageManager` roda a cada
    ~15–25 min e libera 2,2–7,7 GB por ciclo (~13 GB/h), contra escrita de
    ~10 GB/h — ou seja, **encolhe**. Disco estável em 55%, 398 GB livres.
  - Os 2,0 GB órfãos **não foram apagados**: sem registro no banco, invisíveis
    à retenção, e sem urgência (398 GB livres). Benefitício marginal para ação
    irreversível.

###.Display local (descoberta)
- O **Xorg `:0` com fluxbox está funcionando**; `Xvfb` não está instalado.
  Captura de tela exige o cookie X11:
  `DISPLAY=:0 XAUTHORITY=$(ls /tmp/serverauth.*) scrot -o saida.png`.
  Evitar `DISPLAY=localhost:10.0` (é display encaminhado por SSH, inexistente).
  Screenshot em `reports/screenshots/fluxbox-kiosk-homepage-20261005.png`.

## [Alterado] — 2026-10-05 — NVR: retenção 3 → 2 dias + validador pós-boot

### Alterado
- **Retenção do NVR reduzida de 3 para 2 dias** (autorizado pelo operador), para
  dar folga ao alerta `nvr_usage` (80%): o disco estava em 77% (673 GB).
  - A fonte efetiva é `streams.retention_days` no SQLite
    (`data/database/lightnvr.db`) — `storage_policies` está **vazia** (novo
    storage engine sem policy) e o INI só traz defaults.
  - Alterado com o container **parado**, `integrity_check=ok`, `BEGIN/COMMIT`,
    backup do banco em `/root/lightnvr-retention-20261005/lightnvr.db.bak`
    (sha256 `83f11fcb…`); as 7 streams (6 ativas + `cam-02` desabilitada) foram
    atualizadas e todas as URLs RTSP permaneceram íntegras.
  - `lightnvr.ini` alinhado (`retention_days`/`mp4_retention_days = 2`), arquivo
    mantido em 600. Alterar apenas o INI não teria efeito.
  - `lightnvr` voltou `healthy` em ~20 s, gravação retomada, 0 restarts;
    remoções registradas em `storage_deletions` com motivo `recording deletion`
    (o LightNVR libera o espaço em lotes). Uso esperado ~470–500 GB (~52–55%).
  - **Dados removidos são irrecuperáveis** (era o objetivo: ganhar folga).
- **Novo `postboot-validate.service`** + `/opt/scripts/postboot-validate.sh`
  (755): valida uma vez por boot que o Docker subiu **depois** do mount do HDD
  (drop-in `10-lightnvr-mount.conf`), que o HD está montado pelo UUID, que
  **nenhum `.mp4`** foi gravado no SSD e que `lightnvr` está running/healthy com o
  guard ativo. Grava `/opt/reports/postboot-<8 do boot_id>.txt`; idempotente por
  `boot_id`.
  - Necessário porque falha de ordenação no boot é silenciosa — e o reboot
    encerra a sessão SSH, então a checagem precisa rodar sozinha.
  - O nome real da unit de montagem é `opt-lightnvr\x2drecordings.mount`
    (systemd escapa o hífen); ler sem o escape devolve timestamp 0.
- `scripts/backup-home-server.sh`: passou a capturar
  `etc/systemd/system/postboot-validate.service`.
- Docs: `stacks/lightnvr/README.md` (capacidade/retenção, origem da retenção,
  nova seção de validação pós-boot), `CHANGELOG.md`.

### Verificado
- A corrida de boot **existe** no boot atual (drop-in criado depois dele):
  `docker.service` em `28762179` ms e o mount em `32304036` ms monotônicos —
  Docker ~3,5 s **antes** do mount. O validador detecta isso corretamente
  (`RESULTADO: FALHA`), o que valida o próprio mecanismo de detecção.
- Observação: `storage_targets.mount_required = 0` — o LightNVR não exige o
  mount por conta própria; a proteção é o guard externo + o drop-in do Docker.

### Validado no reboot (boot_id `9b7849de`)

- **Drop-in do Docker CONFIRMADO**: `docker.service` subiu em `245269304` ms e o
  mount em `236591089` ms monotônicos — Docker **8,7 s depois** do mount (antes
  subia 3,5 s antes). Relatório: `/opt/reports/postboot-9b7849de.txt`
  (`RESULTADO: OK`).
- Demais checagens pós-boot: HD montado pelo UUID `204f585b…`, ext4, **nenhum
  `.mp4` no SSD**, `lightnvr` running/healthy com 0 restarts, guard ativo,
  0 units em falha, health-check OK.
- Pós-reboot: **9/9 containers healthy**, `test-alerts.sh` **8 PASS / 0 FAIL**.
- **Retenção 2 dias efetiva**: o ciclo do `StorageManager` (900 s) liberou
  **3.511 gravações** e o disco caiu de **674 GB (78%) → 478 GB (55%)**, com
  **392 GB livres** — folca ampla abaixo do alerta de 80%.
- Ressalva observada: restam **105 arquivos (1,9 GB)** mais antigos que a
  retenção e **sem linha no banco** (órfãos do reaper; o `recordings` já não os
  conhece, então não voltam a ser apagados). Impacto 0,2% do disco —
  **não** removidos à mão, para não mexer na árvore de gravações por 1,9 GB.
  Monitorar; se crescer, revisar upstream.
- Backup pré-reboot: `home-server-20261005-140251.tar.gz` (23 MB, tar+sha256 OK),
  já com o `postboot-validate.service` incluído.

## [Verificação] — 2026-10-05 — auditoria de 2 dias de operação autônoma

### Verificado
- **Backup/restauração**: drill do `home-server-20261005-045301.tar.gz`
  (sha256 OK) → 463 arquivos; todos os críticos presentes (`fstab`, `crypttab`,
  `docker/daemon.json`, `cron.d/`, `logrotate.d/lightnvr`, drop-in do Docker,
  `settings.yaml`/`custom.css` do Homepage, `lightnvr.ini`, Traefik dinâmico).
- **Crons**: backups rodaram sozinhos em 04 e 05/out (Mosquitto 04:23,
  HA 04:33, Kuma 04:43, sistema 04:53); retenção 2 rotacionou corretamente.
- **Containers**: 9/9 `healthy`, `RestartCount=0`, uptime 2d11h, sem units falhas.
- **Rotação de logs**: `logrotate.service` executou em 04 e 05/out. O
  `lightnvr.log` tem 24 MB (~12 MB/dia); como `size 20M` **ignora** o intervalo
  diário, a rotação ocorre na próxima execução (06/out 00:20) — comportamento
  esperado, não falha. Cadência e teto (~7 × 20 MB) documentados.
- **HD do NVR**: **77%** (673 GB = 6 × ~112 GB = 3 dias de retenção), abaixo do
  alerta de 80%. A retenção age ao cruzar 3 dias ⇒ regime estável 73–78%,
  com folga curta (alavanca: bitrate nas câmeras / M4).

### Pendência adicionada
- **Validar o drop-in do Docker** `10-lightnvr-mount.conf` (guard do HD no
  boot): foi criado **depois** do boot atual, então só tem efeito no próximo
  boot. Exige reinício (derruba a sessão SSH) → janela programada.

## [Manutenção] — 2026-10-03 — LightNVR: rotação de logs

### Alterado
- Novo `/etc/logrotate.d/lightnvr` (644): rotaciona
  `data/lightnvr/var-log/{lightnvr,go2rtc}.log` — `daily`, `size 20M`,
  `rotate 7`, `compress`/`delaycompress`, `copytruncate` (o processo mantém o
  arquivo aberto, então não há sinal de reopen). Resolve a pendência
  "log sem rotação".
- `scripts/backup-home-server.sh`: passou a incluir `etc/logrotate.d`
  (antes nem a rotação do HA era capturada).
- Docs atualizados: `README.md`, `SERVICES.md`, `stacks/lightnvr/README.md`.

### Verificado
- Rotação forçada (`logrotate -f`): `lightnvr.log.1` (7,9 MB) gerado, `.log`
  zerado e voltando a crescer; processo seguiu gravando (health-check do
  container OK). Sem alteração de imagem/rede.
- **Limiar de carga do health-check mantido** (WARN `load5 > 1,5×threads` = 6;
  CRIT `> 2,0×` = 8). Em regime o host fica `load5 ~3,7` (CPU ~80%, iowait ~1);
  os WARN observados vieram das tarefas de administração (backup/apt/opencode),
  não de defeito. Registrado para evitar falso diagnóstico.

## [Manutenção] — 2026-10-03 — revisão geral, verificação de versões e limpeza

### Verificado
- **SO**: Debian 13.7, kernel `6.12.111+deb13-amd64`; `apt` **sem atualizações**
  pendentes; sem reboot requerido.
- **Imagens Docker**: todas já na **última versão** — esphome `2026.9.1`,
  homepage `v2.4.0`, lightnvr `0.42.9` (digest), HA `2026.9.4`, mosquitto
  `2.1.2-alpine`, uptime-kuma `2.5.5`, traefik `v3.7.13` (digest), pihole
  `2026.09.0` (digest). Conferido via Docker Hub API e GitHub Releases.
- **Host**: 9/9 containers `healthy`, `RestartCount=0`, 0 unidades falhas, TLS
  `CN=home.arpa` válido até 2036, firewall ativo, guard do HD ativo, drop-in do
  Docker presente. `health-check.sh` WARN apenas por `load5` (ambiental:
  opencode+kiosk+go2rtc); `test-alerts.sh` 8 PASS / 0 FAIL.

### Alterado
- Removidas as imagens de rollback `traefik:v3.6` e `caubequay00/lightnvr:latest`
  (liberou ~813 MB; Docker passa a 8 imagens, 0 B reclamável). Reaproveitáveis
  por `docker pull` se necessário.
- `backups/system/recovery/RECONSTRUCTION.md`: lista de imagens do rebuild
  corrigida (estava com `traefik:v3.6`/`caubequay00` e sem Homepage/Kuma).
- `INVENTORY.md`: nota de imagens adicionais atualizada (nenhuma de rollback).
- `SERVICES.md`: nota da grade ao vivo **3×4** no LightNVR (link do Homepage).

## [Correção] — 2026-10-03 — LightNVR: grade ao vivo 3×4 (regressão da 0.42.9)

### Contexto
- Após o upgrade `0.34.5` → `0.42.9`, a visualização ao vivo deixou de exibir o
  layout **3×4**. Desde a 0.31.3 o LightNVR impõe grade **quadrada** no seletor;
  com 6 câmeras ativas o teto é `ceil(√6)=3` → **3×3**. A grade é client-side.

### Alterado
- `config/management/homepage/services.yaml`: link do LightNVR passa a
  `https://nvr.home.arpa/?cols=3&rows=4` (força o layout a cada carga).
- `stacks/lightnvr/README.md`: nova seção "Layout da visualização ao vivo"
  (causa, contorno por URL e por `localStorage`, limitações).
- Nenhuma alteração de servidor/imagem/rede. Não se alteram os assets embutidos
  da imagem (`/var/lib/lightnvr/www`) — contorno por URL/localStorage do cliente.

### Verificado
- `ge.length` (= `orderedStreams`) confirma o teto do seletor; render aceita
  retângulo via `--grid-cols/--grid-rows`. Link do painel refletindo a query.
  Restart do `homepage`: `healthy`, `RestartCount=0`.

## [Manutenção] — 2026-10-03 — Homepage: visual premium (tema, animações, JS)

### Alterado
- `config/management/homepage/settings.yaml`: paleta `slate` → `indigo`,
  `fullWidth: true`, `cardBlur: md`, Quick Launch local
  (`searchDescriptions: true`, `hideInternetSearch: true`, `hideVisitURL: true`),
  `blockHighlights` custom e ícones MDI por grupo
  (`mdi-chart-timeline-variant`, `mdi-server`, `mdi-home-automation`, `mdi-cctv`).
- `config/management/homepage/custom.css` (novo, ~5,4 KB): fundo aurora animado
  (indigo/ciano/magenta), cards em glassmorphism com borda gradiente, hover com
  elevação/glow, spotlight que segue o cursor, títulos de grupo em gradiente,
  entrada escalonada dos cards, scrollbar e foco da busca customizados;
  respeita `prefers-reduced-motion`.
- `config/management/homepage/custom.js` (novo): spotlight do cursor nos cards,
  atalho `/` para focar a busca e botão "voltar ao topo".
- Sem alteração de imagem, rede, exposição (segue só via Traefik + BasicAuth) ou
  permissões. Backup em `/root/homepage-premium-20261003/`.

### Verificado
- YAML válido (js-yaml no container); `node --check` no `custom.js`.
- Restart do container: `healthy`, `RestartCount=0`; página `200` com
  `initialSettings` refletindo as opções; `/api/config/custom.css` (5397 B) e
  `custom.js` (2056 B) servidos. Aviso `EACCES … pages/en.html` no cache de
  prerender é **pré-existente** (`cap_drop: ALL`), não introduzido agora.

## [Correção] — 2026-10-03 — boot: `lightnvr` subia antes do mount do HDD

### Contexto
- Reboot do host pelo operador (`boot_id` `48642b62…` → `1f2ef08f…`). Pós-boot,
  `lightnvr` ausente (**7/8**) e `lightnvr-storage-guard.service` marcada
  `failed`.

### Causa
- O Docker subia o `lightnvr` **antes** de o HDD ser montado. O timer do guard
  (`OnBootSec=2min`) disparou durante o fsck (`LIGHTNVR-REC: recovering journal`,
  ~13 s), viu o HDD desmontado, parou o container (proteção do SSD) e saiu `1`.
  Quando o HDD montou, o guard recuperou o container (`RECOVERY`).

### Alterado
- **`docker.service`** (drop-in `/etc/systemd/system/docker.service.d/10-lightnvr-mount.conf`):
  `After=opt-lightnvr\x2drecordings.mount` — o Docker só sobe **depois** de o HDD
  montar, eliminando a escrita do LightNVR no SSD. Usada **apenas ordenação**
  (`After=`), não `RequiresMountsFor` (que adiciona `Requires=` e faria o Docker
  inteiro falhar com o HDD ausente).
- `lightnvr-storage-guard.service`: `Wants=`/`After=opt-lightnvr\x2drecordings.mount`
  (mantém o guard como rede de proteção em runtime). Backup em
  `/root/lightnvr-guard-unit-fix-20261003/`.
- `monitoring/health-check.sh`: SMART passa a usar **by-id estável**
  (`ata-KEEPDATA_…` / `ata-WDC_WD10SPZX-…`) em vez de `/dev/sda`,`/dev/sdb`;
  chaves de alerta agora `smart_ssd_*`/`smart_hdd_*`. Testado: `test-alerts.sh`
  8 PASS/0 FAIL; SMART `PASSED` (SSD 40 °C, HDD 34 °C).
- Docs: removidas referências fixas a `/dev/sdX` (`INVENTORY`, `HOME-SERVER`,
  `ARCHITECTURE`, `RESILIENCE`, `RECOVERY`, `RUNBOOK`, `MAINTENANCE-CHECKLIST`,
  `README`, `monitoring/README`, `stacks/lightnvr/README`,
  `backups/PLANO-EVOLUCAO`, `backups/system/recovery/RECONSTRUCTION`) — uso de
  UUID/`by-id`. `fstab` **não** alterado (um `x-systemd.device-timeout` agressivo
  poderia impedir o mount do HDD). Backup em
  `/root/devsdx-docs-cleanup-20261003/`.

### Observado
- Letras de disco trocaram novamente no boot: HDD agora `/dev/sdb1` (antes
  `/dev/sda1`) — reforça o uso de **UUID**/by-id.

## [Manutenção] — 2026-10-03 — revisão geral: Traefik 3.6.25 → 3.7.13

### Revisado (sem mudanças necessárias)
- SO Debian 13 (trixie) 100% atualizado: `apt update` + `full-upgrade` = 0
  pendências; kernel `6.12.111` atual; sem reboot pendente. Fontes apt padrão
  Debian + Docker (`stable`).
- Imagens já na última versão: pihole `2026.09.0` (digest), esphome `2026.9.1`,
  homepage `v2.4.0`, lightnvr `0.42.9` (digest), HA `2026.9.4` (última estável;
  `2026.10.0` ainda beta), mosquitto `2.1.2-alpine`, uptime-kuma `2.5.5`.
- Repositórios git: apenas o repo local de config do ESPHome (sem remote
  upstream) — nada a atualizar.

### Alterado
- **Traefik `3.6.25` → `3.7.13`**, fixado por digest
  (`traefik:v3.7.13@sha256:24841fe2…`) — antes a tag era `v3.6` (mutável).
  Compatível com a config atual (providers Docker/file; sem k8s/CRD). Rotas
  validadas: `nvr`=200, `ha`=302, `esphome`=401, `home`=401, `pihole`=403,
  `uptime`=302, `traefik`=401; sem erros no log. Backup em
  `/root/traefik-upgrade-20261003/`.

### Corrigido
- **Falso WARN de câmeras no `health-check.sh`:** o 0.42.9 passou a gravar em
  subpastas por data (`cam-XX/AAAA/MM/DD/*.mp4`), mas a checagem usava
  `find -maxdepth 1`, enxergando só os MP4 "planos" antigos (último ~01:55) →
  câmeras reportadas como paradas embora gravando. Corrigido para recursar.
  Resultado volta a **OK** (câmeras a 0s); `test-alerts.sh` 8 PASS / 0 FAIL.

### Limpeza
- Removidas imagens órfãs (não referenciadas por compose/containers):
  `homeassistant/home-assistant:stable` (alias da `2026.9.4`), `caddy:latest`,
  `python:3.12-alpine`, `alpine:3`, `alpine:3.20`. Mantidas as de rollback
  `traefik:v3.6` e `caubequay00/lightnvr:latest`.
- Gravações antigas (layout plano, ~3111 registros) **mantidas**: já indexadas
  no DB por `file_path`; migrar quebraria as referências. Não migrado.

### Auditoria (pós-manutenção)
- Sem unidades systemd falhas; portas de escuta conforme esperado (22, 53, 80,
  443). `apt-get check` / `dpkg --audit` limpos; sem configs `dpkg-dist`.
- Corrigido `Documentation=` sem URI em `lightnvr-storage-guard.service`
  (aviso do systemd no boot) → `file:/opt/reports/...`; `systemd-analyze verify`
  sem erros.
- Removidos 11 volumes Docker `dangling` (~6 MB) — sobras das recriações do
  LightNVR, incluindo cópias antigas de `lightnvr.ini`/DB (ganho de segurança).
- Corrigidas referências `/dev/sdX` trocadas nos docs (letras trocaram entre
  boots): SSD de sistema = `/dev/sdb`, HDD do NVR = `/dev/sda1`. Afetava
  comandos de SMART em `MAINTENANCE-CHECKLIST.md`, `RUNBOOK.md`,
  `RECOVERY.md` e `stacks/lightnvr/README.md` (checariam o disco errado), além
  de tabelas em `HOME-SERVER.md`, `INVENTORY.md`, `ARCHITECTURE.md` e
  `RESILIENCE.md`. UUID do HDD inalterado (`204f585b-…`).
- Docs anteriores às Etapas 27/28 corrigidos: contagem de containers de 6 → **8**
  em `INCIDENT-CHECKLIST.md`, `MAINTENANCE-CHECKLIST.md`, `REBOOT-CHECKLIST.md`,
  `REBUILD.md`, `RECOVERY.md`, `RESILIENCE.md`, `SERVICES.md`,
  `FAILURE-SCENARIOS.md` e `HOME-SERVER.md` (todos os 8 com
  `restart: unless-stopped`).
- SMART **PASSED** nos dois discos (`sda` HDD NVR; `sdb` SSD). Certificado TLS
  local `home.arpa.crt` válido até 2036. Teste de restauração do backup OK
  (extrai `system/`, `manifests/`, `recovery/`, `source/`).

### Auditoria profunda da documentação (2026-10-03)
- **IPs de container corrigidos** (estavam pré-recriação; Docker reatribui na
  ordem de criação): pihole `.6`, lightnvr `.7`, homeassistant `.8` (proxy);
  homeassistant/mosquitto `.2`/`.3` (automation); homepage `.4`; uptime-kuma
  `.5`. Adicionada nota de "IPs dinâmicos, usar nomes" em `INVENTORY.md` e
  `HOME-SERVER.md`.
- **Tabela de bind mounts do `INVENTORY.md` reescrita** conforme
  `docker inspect` (ESPHome só `data/`; Pi-hole `config`+`dnsmasq`; HA com
  `/data` e `/backups`; traefik/mosquitto/lightnvr completos).
- **Uso do HDD** `6%` → `~10%` (~82 GB de 916 GB) e **snapshot SMART** do HD
  atualizado em `stacks/lightnvr/README.md` (1263 h, 35 °C,
  `Load_Cycle_Count=112225`).
- Conferidos e **OK**: Pi-hole v6.4.3/Web v6.6/FTL v6.7.1; 6 monitores do
  Uptime Kuma; 10 nomes DNS locais; horários dos crons de backup; caminhos de
  config/data/backup citados; separação `config/` (apps) × `configs/` (borda).
- Observação: `data/pihole/dnsmasq/hosts.local` (5 registros) é sobra não
  referenciada — a fonte autoritativa é `pihole.toml` `dns.hosts` (espelhada
  em `99-local.conf`). Mantido por segurança.
- Criado `AGENTS.md` (regras de ouro, gotchas do ambiente, fluxo seguro de
  mudança, comandos úteis e pendências) e indexado em `README-DOCUMENTATION.md`.

### Notas
- As ~525 gravações antigas por câmera seguem no layout plano (0.34.5) ao lado
  da nova árvore por data; continuam no HD. Migração **descartada**: já estão
  indexadas no DB por `file_path` e mover os arquivos quebraria as referências.

## [LightNVR] — 2026-10-03 — upgrade 0.34.5 → 0.42.9 e detecção de câmeras

### Alterado
- Imagem trocada de `caubequay00/lightnvr@sha256:e416869a…` (0.34.5) para a
  oficial `ghcr.io/opensensor/lightnvr@sha256:8e0df8cb…` (**0.42.9**), fixada
  por digest no compose.
- Compose: removido o bind-mount de `/var/lib/lightnvr/www` (assets agora vêm
  embutidos na imagem); adicionado `SKIP_PERMISSIONS_CHECK=true` para o
  entrypoint novo não rodar `chmod -R 755 /etc/lightnvr` (mantém `lightnvr.ini`
  em 600) e `LIGHTNVR_ONVIF_NETWORK=192.168.18.0/24`.
- ONVIF: `discovery_network = 192.168.18.0/24` no `lightnvr.ini`. O scan
  periódico de fundo (`discovery_enabled = true`) falha no 0.42.9
  (`start_onvif_discovery is deprecated`); a descoberta funciona pelo botão da
  UI (`POST /api/onvif/discovery/discover`) e grava em
  `onvif_discovery_inventory`.

### Corrigido
- **Câmeras não apareciam/gravavam:** o DB herdado do fork tinha o histórico de
  migrations completo (até 0087) mas não possuía as colunas
  `streams.audio_voice_enhancement` (migration 0041) e `streams.detection_url`
  (0042) — o app falhava com `no such column` e não carregava nenhum stream.
  Colunas adicionadas via `ALTER TABLE`; o schema agora coincide com o oficial
  (0 tabelas oficiais faltando; 5 tabelas extras do fork são ignoradas).

### Validado
- Versão 0.42.9; container `healthy`; `/api/health` 200 (container e Traefik);
  UI `nvr.home.arpa` 200; **6/6 câmeras gravando** (novos `.mp4`).
- Descoberta ONVIF manual HTTP 200, **10 dispositivos** na LAN em
  `onvif_discovery_inventory` (inclui as 6 câmeras). `lightnvr.ini` segue 600.
- `health-check.sh` rc=0 (0 CRIT / 0 WARN).

### Backup/rollback
- `/root/lightnvr-upgrade-20261003/` (700): tar de `etc-lightnvr` e do `data`,
  `docker-compose.yml.bak`, `lightnvr.ini.bak`, `lightnvr.db.pre-alter` e
  `rollback-image.txt` (imagem/digest antigos, preservados localmente).

## [Uptime Kuma] — 2026-10-03 — 2FA desativado

### Alterado
- 2FA do usuário `admin` do Uptime Kuma **desativado a pedido do operador**:
  em `kuma.db`, `twofa_status=0`, `twofa_secret=NULL`, `twofa_last_token=NULL`;
  o segredo TOTP `/root/.kuma-2fa` foi removido. Backup do banco antes da
  alteração em `/root/kuma-db-backup-20261003/` (700 — contém o segredo antigo).
- Login passa a exigir apenas `admin` + senha; container reiniciado `healthy`.

### Notas
- Reduz a proteção da conta do Kuma (antes `admin` + 2FA). A **status page**
  pública segue somente leitura de disponibilidade. Docs atualizados:
  `HOME-SERVER.md`, `SECURITY.md`, `SERVICES.md` e
  `ARCHITECTURE-DECISIONS.md` (ADR-017).

## [Monitoramento] — 2026-10-03 — cobertura de checagens

### Adicionado
- `health-check.sh` passa a monitorar o container **`homepage`** (estava fora
  de `CONTAINERS_CRIT`) e a checar os serviços HTTP **Homepage**
  (`home.home.arpa`) e **Pi-hole** (`pihole.home.arpa`) via Traefik.
- Checagem DNS: incluídos `homelab` e `home` em `*.home.arpa` e os aliases
  `traefik.homelab.local` / `pihole.homelab.local` (nova condição
  `dns_local_alias_<nome>`), cobrindo a lacuna que deixou o alias faltante
  passar despercebido.
- `monitoring/README.md`: lista de containers críticos (9/9), nomes locais,
  serviços e nova condição documentados.

### Validado
- `health-check.sh` rc=0, **0 CRIT/0 WARN**; execução via systemd OK;
  `test-alerts.sh` = **8 PASS / 0 FAIL**. Script segue `750 root:root`.

## [Revisão e validação] — 2026-10-03 — pós-mudanças

### Corrigido
- **Segurança:** `data/lightnvr/etc-lightnvr/lightnvr.ini` (e a cópia
  aninhada) estavam `755` e contêm a senha da app em texto → ajustados para
  `600 root:root`; diretórios `etc-lightnvr` para `750`. O container (root)
  segue `healthy`. Documentado em `SECURITY.md` e `HOME-SERVER.md`.

### Validado (tudo OK)
- 8/8 containers `healthy`; `health-check` rc=0, **0 CRIT / 0 WARN**.
- IP fixo `192.168.18.254`; LAN liberada (TCP 22/53/80/443, UDP 53).
- DNS: 8 nomes `*.home.arpa` + 2 `*.homelab.local` → `.254`; sem vazamento
  upstream para `homelab.local`; resolução pública OK.
- Traefik pela LAN: `ha`=302, `esphome`=401, `nvr`=200, `pihole`=403,
  `home`=401, `uptime`=302, `traefik`=401. BasicAuth `admin`+senha nova →
  `home`/`esphome` 200, `traefik` 302.
- Hardening `cap_drop: ALL` nos 8 com `cap_add` mínimas; digests pinados
  (`pihole`, `lightnvr`); secrets `600` (mosquitto healthcheck `640`).
- SSH: `~/.ssh` `700` e `authorized_keys` `600` (root e `andreljp`).
- Backup `home-server-20261003-011617.tar.gz` checksum OK, retenção 2,
  cron `04:53`; HDD do NVR montado por UUID com `nofail`.
- Segredos: nenhuma senha em `/opt/docker/*.md` nem em `/opt/reports` (só
  menções descritivas); a senha reside apenas nos locais previstos.

## [DNS interno] — 2026-10-03 — nomes `.homelab.local`

### Adicionado
- `traefik.homelab.local` e `pihole.homelab.local` → `192.168.18.254` em
  `pihole.toml` `dns.hosts` e `dnsmasq/99-local.conf`; incluídos
  `local=/homelab.local/` e os registros que faltavam no `99-local.conf`
  (`esphome`, `home`, `uptime`), alinhando-o à fonte autoritativa.

### Corrigido
- `HOME-SERVER.md`/`README.md`: lista de registros locais atualizada
  (faltavam `home`, `uptime` e os aliases `.homelab.local`); removida a
  referência incorreta a `custom.list` como espelho.

### Validado
- `dig @192.168.18.254`: resolve os 8 `*.home.arpa` e os 2
  `*.homelab.local`; nome inexistente sob `homelab.local` **não** vaza
  upstream. HTTPS via LAN: `traefik.homelab.local` → 401,
  `pihole.homelab.local` → 403 (`/admin` 302), iguais aos equivalentes
  `.home.arpa`.

## [Auditoria de backup/documentação] — 2026-10-03 — consistência

### Corrigido
- Documentação enganosa: `/opt/scripts/backup-home-server.sh` e
  `backups/README.md` afirmavam que o arquivo **não** contém senhas; na
  verdade ele **inclui `secrets/`** (necessário à recuperação), conforme a
  Etapa 17 (§77) e o `RECONSTRUCTION.md` (Passo 6). Textos corrigidos.
- `SECURITY.md`: agora alerta que o arquivo contém credenciais em claro e
  que qualquer cópia off-site (**A1**) **deve** ser cifrada.
- `backups/README.md`: nota de agendamento atualizada (cron `04:53` desde
  2026-10-03).

### Alterado
- Backup geral reexecutado após hardening/senhas/idioma:
  `home-server-20261003-011617.tar.gz` (8,2M, checksum validado, snapshot
  consistente do HA incluído, retenção 2 aplicada).

## [Idioma padrão pt-BR] — 2026-10-03 — localização

### Alterado
- Política: **português do Brasil** como idioma padrão sempre que o serviço
  suportar. O SO já estava em `pt_BR.UTF-8` (`/etc/default/locale`,
  `LANGUAGE=pt_BR:pt:en`, layout X11 `br`).
- **Homepage:** `settings.yaml` `language: pt` → `pt-BR`.
- **Quiosque Chromium:** adicionados `--lang=pt-BR` e
  `--accept-lang=pt-BR,pt,en` + export de `LANG`/`LANGUAGE` em
  `/usr/local/bin/homelab-kiosk`; kiosque reiniciado. Isso cobre as UIs que
  seguem o idioma do navegador (Home Assistant, Uptime Kuma, ESPHome,
  LightNVR).
- `HOME-SERVER.md` (§3 e §31): documentada a política de idioma.

### Notas
- Pi-hole Web e o dashboard do Traefik **não possuem i18n** (permanecem em
  inglês). Uptime Kuma e Home Assistant guardam idioma por usuário; o padrão
  inicial segue o navegador (agora pt-BR).

## [Rotação/padronização de senhas] — 2026-10-03 — usuário `admin`

### Alterado
- Padronizadas as credenciais das aplicações web para usuário **`admin`**
  (quando aplicável) e uma **senha única** definida pelo operador (não
  registrada neste changelog).
- **BasicAuth (Traefik/ESPHome/Homepage):** htpasswd regenerados (user
  `admin`) e secrets atualizados; Traefik recarrega por file provider,
  ESPHome recriado. Validado: sem credencial → `401`; com credencial →
  `200`/`302`.
- **Pi-hole:** senha da UI aplicada via `PIHOLE_WEBPASSWORD`
  (`stacks/pihole/.env` + `.envs/pihole.env`) e container recriado; login na
  API v6 → `200` e DNS intacto.
- **LightNVR:** senha atualizada no SQLite `lightnvr.db` e em `lightnvr.ini`
  (usuário `admin`; PBKDF2-HMAC-SHA256, 10.000 iterações). Login novo →
  `200`; antigo → `401`.
- **Uptime Kuma:** hash bcrypt do `admin` atualizado em `kuma.db`
  (**2FA preservado**); bcrypt confere a nova e rejeita a antiga.
- **Home Assistant:** hash bcrypt (base64) do owner `admin` atualizado em
  `.storage/auth_provider.homeassistant` (HA parado durante a troca);
  validado dentro do HA. Usuário já era `admin`.
- Quiosque: `Login Data` (credencial BasicAuth salva) removido e Chromium
  reiniciado para usar a nova credencial.
- Secrets de referência atualizados: `/root/.ha-owner-pass`,
  `/root/.kuma-admin-pass`, `secrets/traefik/*_pass.txt`,
  `secrets/esphome/dashboard.env`, `secrets/pihole/webpassword.txt`.
- Backup das credenciais anteriores em
  `/root/pw-rotation-backup-20261003/` (0700).
- `ARCHITECTURE.md`/`RESILIENCE.md`: LightNVR `admin/admin` marcado como
  resolvido.

### Notas
- Senha **única e reaproveitada** entre serviços → menor isolamento em caso
  de vazamento. Foi digitada no chat/terminal do operador e deve ser tratada
  como potencialmente exposta; considerar rotação futura.
- MQTT (Mosquitto) e a credencial RTSP das câmeras **não** foram alterados
  (dependências/integrações); permanecem como credenciais próprias.

## [Hardening M1/M2/M3/M5] — 2026-10-03 — pendências da Etapa 26

### Adicionado
- **M1:** BasicAuth no dashboard do Traefik (`traefik.homelab.local`).
  Middleware `traefik-auth` em `configs/traefik/dynamic/tls.yml` +
  `traefik-auth.htpasswd` (600); segredo em
  `secrets/traefik/traefik_pass.txt` (600). Sem credencial → `401`.
- **M5:** backup geral agendado em `/etc/cron.d/backup-home-server`
  (04:53, retenção 2); `backup-home-server.sh` validado (tar 8,1M).
- **M3:** `cap_drop: ALL` em **todos os 8 containers**, com `cap_add`
  mínimas: Traefik `NET_BIND_SERVICE`; Pi-hole `NET_ADMIN`/
  `NET_BIND_SERVICE`/`SETFCAP`/`CHOWN`/`DAC_OVERRIDE`/`FOWNER`/`SETGID`/
  `SETUID`; HA `NET_RAW`; Mosquitto e LightNVR sem capability alguma.

### Alterado
- **M2:** imagens `:latest` do Pi-hole e do LightNVR fixadas por digest
  (`sha256:5b9c8cf…` e `sha256:e416869…`).
- Serviços recriados com o hardening; `health-check` = 0 CRIT / 0 WARN e
  9/9 `healthy` (DNS, HTTPS e MQTT validados).
- `SECURITY.md`: M1/M2/`cap_drop` marcados como resolvidos; A2 registrado
  como "host preparado, aguardando chave pública do cliente"; `~/.ssh` de
  `root`/`andreljp` criados (700) com `authorized_keys` (600).

### Notas
- **A1** (backup off-site) e **M4** (rotação RTSP) permanecem pendentes
  (dependem de mídia externa / acesso às câmeras). **M6** (`X11Forwarding`)
  mantido de forma intencional (túneis X11 em uso).

## [IP fixo .254] — 2026-10-03 — endereço estático

### Alterado
- `enp6s0` passou de DHCP para **IP fixo `192.168.18.254/24`** (gateway
  `192.168.18.1`; DNS `94.140.14.14`/`94.140.15.15` gravados pelo `post-up`
  do ifupdown, não há `resolvconf`). Aplicado com **rollback automático**
  via `systemd-run` e validado (IPOK/GWOK/EXTOK/SVC OK). Relatório:
  `/opt/reports/ip-fixo-254.txt`; backup em `/root/net-254-backup-20261003/`.
- Pi-hole: `dns.hosts` (e arquivos legados `custom.list`/`hosts.local`/
  `99-local.conf`) atualizados de `.126` para `.254`; nomes `.home.arpa`
  resolvem para `.254`.
- Docs atualizados para `.254`: HOME-SERVER §4/§19, INVENTORY, ARCHITECTURE,
  RECOVERY, REBUILD, SERVICES, RUNBOOK, RESILIENCE, REBOOT-CHECKLIST,
  monitoring, lightnvr, uptime-kuma.

### Notas
- **Pendente no RouterOS:** excluir/reservar `.254` do pool DHCP (MAC
  `e8:11:32:46:f2:c2`) para evitar conflito com o IP fixo.
- `/etc/hosts` e `health-check.sh` seguem usando `127.0.0.1` (robustez).

## [Pós-reboot Etapas 29/30] — 2026-10-03 — validação e correção de IP

### Corrigido
- **Reboot físico executado** (1º teste real do console). O host subiu com
  8/8 containers `healthy` e sem units falhas; a sessão gráfica
  (Xorg + Fluxbox + Chromium) subiu automaticamente no login de `andreljp`
  em `tty1` e o Homepage abriu.
- O reboot revelou que o **IP do host é dinâmico** (passou de `.126` para
  `.125`; reserva DHCP ainda pendente). Referências do próprio host movidas
  para `127.0.0.1`:
  - `/etc/hosts` (nomes `.home.arpa`/`homelab.local` do console);
  - `monitoring/health-check.sh` (DNS e `--resolve` HTTPS por `127.0.0.1`
    + IP atual detectado, sem fixar endereço).
- `INCIDENT-CHECKLIST.md`: `dig @127.0.0.1`.

### Notas
- Os registros do Pi-hole permanecem em `.126` (assumem a reserva); enquanto
  ela não existir, clientes da LAN receberiam um IP obsoleto — mas a
  integração RouterOS↔Pi-hole ainda não está ativa.
- Console agora **independente do IP**: o quiosque usa `127.0.0.1` e não
  quebra em futuras mudanças de endereço.

## [Etapa 30] — 2026-10-03 — Console visual (rotação + HDMI + monitores)

### Adicionado
- Motor único de perfis de vídeo `/usr/local/bin/homelab-display` (755) com
  atalhos por symlink `homelab-display-{normal,90,180,270,notebook,hdmi,
  extend,mirror}`; descobre outputs via `xrandr` (sem nomes fixos);
  `restore` reaplica o perfil salvo no autostart.
- Perfil persistido em `~/.config/homelab-display.profile` (fallback para
  `notebook` se o perfil exigir externo ausente).
- Atalhos Fluxbox `Ctrl+Alt+0/1/2/3` (0/90/180/270°); submenu “Tela” com
  rotações e perfis HDMI (notebook/hdmi/extend/mirror).
- Chamada `homelab-display restore` no `~/.fluxbox/startup`.
- Relatório `/opt/reports/etapa-30-display-hdmi.txt`.

### Testado
- Rotação `normal`/`inverted`(180°)/`left`(90°)/`right`(270°) no `LVDS-1`,
  sempre com retorno a `normal`; Chromium redimensiona sozinho.
- HDMI real detectado (`HDMI-1`, EDID 256 B, 1920×1080@60 preferido):
  `extend` (`HDMI 1920x1080+1366+0`), `mirror` (1280×720 nos dois) e
  `hdmi` (somente externo) funcionando; retorno a `notebook` OK.

### Notas
- Detecção de HDMI é **manual por perfil**, sem daemon/polling (ADR-019).
- `mirror` usa o maior modo comum (1280×720): o HDMI não oferece 1366×768.
- `DP-1` e `VGA-1` existem e estão desconectados.
- Teste de reboot físico segue pendente (mesma limitação da Etapa 29).
- Etapa exclusivamente local: Docker/serviços/rede/firewall inalterados.

## [Etapa 29] — 2026-10-02 — Console local (Fluxbox + Chromium + Homepage)

### Adicionado
- Console físico: X.Org 1.21.1.16 (`xserver-xorg`, driver
  `xserver-xorg-video-intel`, `xserver-xorg-legacy`), **Fluxbox 1.3.7**,
  **Chromium 154.0.8037.92** (quiosque), `xterm`, `scrot`, `x11-utils`,
  `dbus-x11`, fontes DejaVu/Liberation; **sem** display manager nem desktop
  completo.
- Sessão: `/home/andreljp/.xinitrc` (`dbus-run-session -- startfluxbox`),
  `~/.fluxbox/{startup,menu,keys,init}`, `~/.bash_profile` (startx em
  `tty1`); launcher `/usr/local/bin/homelab-kiosk` (755, backoff + SPKI).
- `/etc/X11/Xwrapper.config` (`allowed_users=anybody`,
  `needs_root_rights=yes`).
- CA local confiada no host (`/usr/local/share/ca-certificates/home.arpa.crt`
  + `update-ca-certificates`) e importada no banco NSS de `andreljp`.
- Energia: `/etc/systemd/logind.conf.d/10-homelab-console.conf` (tampa/
  idle/suspend ignorados); alvos `sleep/suspend/hibernate/hybrid-sleep`
  mascarados.
- `/etc/hosts` do host recebe os nomes `.home.arpa`/`homelab.local` usados
  na LAN (o resolver externo não os conhece).
- Homepage reorganizado: grupos Monitoramento, Infraestrutura, Automação e
  Câmeras; widget `resources` (CPU/RAM/uptime/disco do host) + `datetime`.
- Atalhos `Ctrl+Alt+T/H/K/R/Q/Espaço` e menu completo do Fluxbox.
- Relatório `/opt/reports/etapa-29-console-local.txt`.

### Testado
- Quiosque relança sozinho ao morrer (backoff) e mantém fullscreen; restart
  da sessão X restaura o painel; Homepage parado não afeta SSH/Docker;
  painel abre direto quando a credencial está salva no navegador.

### Notas
- Chromium rejeita `*.home.arpa` (domínio de uso especial) — resolvido por
  pinagem **SPKI** (ADR-018), sem desativar a verificação geral do certificado.
- GPU Intel Ironlake sem EGL/ANGLE → software rendering.
- BasicAuth mantido (§14); **nenhuma senha** em scripts/args/autostart.
- Teste de **reboot físico** não executado remotamente (derrubaria a sessão
  de administração): validar pré-requisitos de boot e marcar como pendente
  de validação presencial.
- Etapa aditiva: nenhum serviço existente alterado além do Homepage e do
  `/etc/hosts`.

## [Etapa 28] — 2026-10-02 — Uptime Kuma (disponibilidade)

### Adicionado
- `louislam/uptime-kuma:2.5.5` (imagem fixada, digest
  `sha256:c74379ac…`) em `stacks/management/uptime-kuma/compose.yaml`;
  rede `proxy`; sem portas publicadas; `cap_drop: ALL`; sem docker.sock.
- Dados persistentes (SQLite) em `data/management/uptime-kuma/`; backend
  definido declarativamente por `UPTIME_KUMA_DB_TYPE=sqlite`.
- Rota Traefik `uptime.home.arpa` com TLS interno; registro DNS
  `uptime.home.arpa`/`uptime` no Pi-hole (backup do toml antes).
- Admin `admin` com **2FA habilitado**; senha em `/root/.kuma-admin-pass`
  (600) e segredo em `/root/.kuma-2fa` (600) — fora dos relatórios.
- 6 monitores: `Pi-hole DNS` (DNS via container `pihole`), `Traefik` (TCP
  `traefik:443`), `Homepage`, `Home Assistant`, `ESPHome`, `LightNVR`
  (HTTP direto nos containers da rede `proxy`); intervalos 120–180 s.
- Status page pública `homelab` (grupos Infraestrutura, Automação,
  Câmeras / NVR) e 3 tags.
- Integração no Homepage: grupo **Monitoramento** com widget `uptimekuma`.
- Health-check (Etapa 18) atualizado: container `uptime-kuma`, DNS e HTTP
  de `uptime.home.arpa`.
- Backup `backups/uptime-kuma/uptime-kuma-*.tar.gz` (600, snapshot online
  do SQLite) + sha256; `scripts/backup-uptime-kuma.sh` agendado (04:43).
- Relatório `/opt/reports/etapa-28-uptime-kuma.txt`.

### Notas
- Monitores falam direto com os containers na rede `proxy` (não pelo IP do
  host): evita alterar o firewall e criar dependência circular de DNS
  (ver ADR-017). O caminho TLS/roteamento via Traefik segue no health-check.
- Canal de notificação não configurado (sem credenciais) — PENDENTE (§20).
- Etapa aditiva: nenhum serviço existente alterado, exceto o health-check
  local e um registro DNS no Pi-hole.

## [Etapa 27] — 2026-10-02 — Homepage (painel central)

### Adicionado
- `ghcr.io/gethomepage/homepage:v2.4.0` (imagem fixada) em
  `stacks/management/homepage/compose.yaml`; rede `proxy`; sem portas
  publicadas.
- Config em `config/management/homepage/`: `services.yaml`, `settings.yaml`,
  `widgets.yaml`, `docker.yaml`, `bookmarks.yaml` (grupos Infraestrutura,
  Rede, Automação, Câmeras).
- Rota Traefik `home.home.arpa` com TLS interno e BasicAuth
  (`homepage-auth`); segredo em `secrets/traefik/homepage_pass.txt` (600).
- Registro DNS `home.home.arpa`/`home` no Pi-hole (`pihole.toml dns.hosts`;
  backup do toml antes da alteração).
- Backup `backups/homepage/homepage-config-*.tar.gz` (600) + sha256.
- Relatório `/opt/reports/etapa-27-homepage.txt`.

### Segurança
- `HOMEPAGE_ALLOWED_HOSTS=home.home.arpa`, `disableIndexing: true`,
  `cap_drop: ALL`, `no-new-privileges`, socket Docker somente leitura.
- Risco documentado: socket ro permite leitura de metadados dos containers.

### Notas
- Homepage é apenas interface operacional: não substitui Etapa 18/20.
- Etapa puramente aditiva; nenhum serviço existente foi alterado, exceto a
  adição de um registro DNS no Pi-hole.

## [Etapa 25] — 2026-10-02 — Documentação completa

### Adicionado
- `HOME-SERVER.md`, `REBOOT-CHECKLIST.md`, `MAINTENANCE-CHECKLIST.md`,
  `INCIDENT-CHECKLIST.md`, `INVENTORY.md`, `SERVICES.md`,
  `DEPENDENCIES.md`, `RUNBOOK.md`, `REBUILD.md`,
  `ARCHITECTURE-DECISIONS.md`, `SECURITY.md`, `CHANGELOG.md`,
  `README-DOCUMENTATION.md`.
- Relatório `/opt/reports/etapa-25-documentacao.txt`.

### Segurança
- Varredura de segredos na documentação (§30): credencial RTSP redigida em
  4 relatórios da Etapa 11; rotação registrada como pendência.
- Registrada a interpretação do §5 (Estado B — saudável com pendências).

### Notas
- Etapa puramente documental: nenhuma mudança de infraestrutura.

## [Etapa 24] — 2026-10-02 — Recuperação e resiliência

### Adicionado
- `RECOVERY.md` (230 linhas), `FAILURE-SCENARIOS.md`, `RESILIENCE.md`.
- Snapshots `etapa24-pre-reboot.txt`, `etapa24-pos-reboot.txt`;
  relatório `etapa-24-recuperacao-resiliencia.txt` (250 linhas).

### Testado
- 14 testes; 12 aprovados, 2 com ressalvas (ESPHome sem dispositivo;
  MP4Writer), 0 reprovados. Reboot validado (~36 s; 6/6 healthy).
- Recuperações: Docker, DNS, Traefik, HA, MQTT, LightNVR, guard, backups,
  restauração de config, alertas.

### Conhecido
- `[MP4Writer] ... -5 (EIO)` pré-existente e intermitente (arquivos
  válidos); log do LightNVR sem rotação (~16 MB).

## [Etapa 23] — 2026-10-02 — Consolidação do LightNVR

### Adicionado
- `/opt/scripts/lightnvr-storage-guard.sh` + `lightnvr-storage-guard.timer`
  (2 min).
- Seção `nvr_cam_*` no `health-check.sh`; debounce `network_default_route`.
- `stacks/lightnvr/README.md`, `monitoring/README.md`.

### Alterado
- Retenção do NVR: 30 → **3 dias**.
- Permissões de config do LightNVR para 700/600.

### Corrigido
- Falso positivo `network_default_route` (B8) com debounce.

## [Etapa 22] — 2026-10-02 — Home Assistant (preparação)

### Adicionado
- `config/automation/homeassistant/AUTOMATIONS.md`; backup
  `ha-config-*.tar.gz`; relatório da etapa.

### Notas
- Nenhuma automação criada; preparação documental apenas.

## [Etapa 21] — Auditoria completa

### Adicionado
- `etapa-21-auditoria-completa.txt` (0 CRÍTICO).

### Identificado
- A1 (backup off-site) e A2 (SSH por senha) como riscos altos; M1–M6,
  B1–B8.

## [Etapa 20] — 2026-10-02 — Alertas

### Adicionado
- `lib.sh`, `health-check.sh`, `alert-engine.sh`, `notifier.sh`,
  `test-alerts.sh`; `homelab-health.timer` (5 min);
  `secrets/alerting/notify.env.example`.

### Testado
- `test-alerts.sh`: 8 PASS / 0 FAIL.

## [Etapa 19] — Manutenção

### Adicionado
- `MAINTENANCE.md`; políticas de não usar `full-upgrade`/`prune`/
  autoupdates.

## [Etapa 18] — Monitoramento

### Adicionado
- Monitoramento por scripts e relatórios de saúde.

## [Etapa 17] — Backup e recuperação

### Adicionado
- Scripts de backup e estrutura `/opt/docker/backups/`; backups
  agendados (HA, Mosquitto, ESPHome).

## [Etapa 16] — Hardening

### Adicionado
- nftables (`homelab-firewall`), `no-new-privileges`, secrets 600/700.
- Proibições de serviços/arquiteturas amplas (Zigbee, Z-Wave, Matter,
  Node-RED, Frigate, Grafana, Prometheus, InfluxDB, Portainer, Cockpit).

## [Etapa 15] — ESPHome

### Adicionado
- ESPHome 2026.9.1 com BasicAuth via Traefik; sem dispositivos reais.

## [Etapa 14] — MQTT

### Adicionado
- Mosquitto 2.1.2 com autenticação e ACL; integração com HA.

## [Etapa 13] — Home Assistant

### Adicionado
- HA em Docker; owner `admin`; TLS local autoassinado do Traefik.

## [Etapa 12] — Capacidade do LightNVR

### Adicionado
- Testes de capacidade (6 câmeras 1080p30; ~4 Mbps cada).

## [Etapa 11] — Câmeras

### Adicionado
- Configuração das câmeras RTSP/ONVIF no LightNVR.

## [Etapa 10] — Autorização e preparação do LightNVR

### Adicionado
- Estrutura de autorização e preparação do NVR.

## [Etapa 09] — LightNVR e armazenamento

### Adicionado
- HDD de 1 TB, ext4 `LIGHTNVR-REC`, montagem por UUID.

## [Etapa 08] — VPN

### Notas
- Apenas auditoria/preparação. **Nenhuma VPN instalada.**

## [Etapa 07] — RouterOS

### Notas
- Leitura/auditoria; recomendações de reserva DHCP e DNS (pendentes).

## [Etapa 06] — Pi-hole

### Adicionado
- Pi-hole com registros locais `.home.arpa`.

## [Etapa 05] — Traefik

### Adicionado
- Traefik v3.6 como reverse proxy.

## [Etapa 04] — Estrutura Docker

### Adicionado
- Estrutura `/opt/docker` (stacks, configs, data, secrets, backups).

## [Etapa 03] — Docker

### Adicionado
- Docker Engine 29.8.2, overlay2, cgroup v2.

## [Etapa 02] — Debian 13

### Adicionado
- Debian 13 (trixie) com LUKS/LVM.
