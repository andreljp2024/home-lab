# Changelog

Histórico de mudanças do Home Server. Formato baseado em *Keep a Changelog*.
Datas exatas de execução constam nos relatórios em `/opt/reports/`.
Mudanças mais recentes primeiro.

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
- Usuário de teste `morador`/`morador123` (unidade `101`, `u-101`) para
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
  - Causa raiz do hack: ao validar com `http://user:pass@host/`, o navegador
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
  (`rtsp://…@192.168.18.10:554/axis-media/media.amp`).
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
