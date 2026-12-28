# DoorIA (Enlace-DoorIA) no Home Lab

Stack isolada do DoorIA: portaria autônoma (SIP/Asterisk + painel web + go2rtc),
integrada ao Home Lab sem `network_mode: host` e sem alterar stacks existentes.

- Fonte do build: `/opt/dooria` (clone pinado, commit `68c155a`).
- Branch: `feat/dooria-integration`.
- Auditoria: `/opt/reports/dooria-01-auditoria-fase1-3.md`.

## Serviços

| Container | Imagem (digest) | Rede | Portas no host | Papel |
|---|---|---|---|---|
| `dooria-postgres` | `postgres:16-alpine` | dooria-net | — | Banco (21 tabelas) |
| `dooria-app` | `dooria-app:homolog` (build) | dooria-net + proxy | — (Traefik) | Painel/API Node na 3000 |
| `dooria-asterisk` | `andrius/asterisk:20-alpine` | dooria-net | `5060/udp`, `10000-10100/udp`, `8089/tcp` | SIP/PJSIP + AMI 5038 |
| `dooria-go2rtc` | `alexxit/go2rtc:1.9.4` | dooria-net | `8555/tcp+udp` | RTSP→WebRTC |

- Painel público (WAN): `https://sevilla.ai.slz.br` (Traefik `websecure` +
  TLS Let's Encrypt, rota `to-dooria-sevilla@file`; ADR-034). Web/API em
  `NODE_ENV=production`/`DEPLOY_TARGET=production`; SIP, RTP, WSS e go2rtc
  seguem **LAN-only**. `HARDWARE_MODE=simulated` (sem acionamento físico).
- Painel: `https://portaria.home.arpa` (Traefik + TLS interno; DNS no Pi-hole).
- Painel por IP na LAN (sem DNS): `http://192.168.18.254:8083` (entrypoint
  `homelandooria`, rota `dooria-lan-ip`). Para aparelhos com DNS externo que
  não resolvem `*.home.arpa`. Sem basicAuth — a proteção é o login próprio do
  DoorIA (JWT; APIs 401 sem token) + LAN-only via DOCKER-USER. Ver
  `configs/traefik/dynamic/homelan.yml` (2026-10-13).
- Rede `dooria-net` = `172.28.0.0/24` (sem conflito com `proxy`/`automation`).

## Segredos

Todos em `/opt/docker/secrets/dooria/app.env` (modo 600, `secrets/` ignorado no
Git). O Compose lê esse arquivo via `.env` (symlink) e como `env_file`.
`pjsip.conf`/`manager.conf` são gerados no start — **nunca** versionados.

`XPE_RTSP_PASSWORD` e `GO2RTC_CAMERA_PORTARIA_URL` já **resolvidos**. Campos
`CONDO_NAME/TRADING_NAME/CNPJ/CITY/STATE/...` **preenchidos** (valores do local a confirmar no go-live). Único pendente de env: `XPE_SIP_SECRET` na UI do device (ver §Pendências).

## Operação

```bash
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
cd /opt/docker/stacks/dooria

docker compose up -d          # sobe tudo
docker compose ps             # status/health
docker compose logs -f dooria-app

# rebuild do app após mudar /opt/dooria
docker compose build dooria-app && docker compose up -d dooria-app
```

Validar:

```bash
docker exec dooria-app wget -qO- http://127.0.0.1:3000/api/v1/health/ready
docker exec dooria-asterisk asterisk -rx 'pjsip show endpoints'
curl -sk --resolve portaria.home.arpa:443:127.0.0.1 https://portaria.home.arpa/api/v1/health
```

## Diagnóstico automatizado

Três scripts em `stacks/dooria/scripts/` (todos leem só `secrets/dooria/app.env`,
não imprimem segredos e retornam `!= 0` se houver falha):

```bash
bash stacks/dooria/scripts/smoke-test.sh        # 28 OK + 1 SKIP de origem externa sem alpine:3.20 (modo simulado)
bash stacks/dooria/scripts/preflight.sh         # prontidão para go-live
bash stacks/dooria/scripts/restore-test.sh      # prova que o último dump restaura
bash stacks/dooria/scripts/detect-cameras.sh    # detecção RTSP/ONVIF na LAN
bash stacks/dooria/scripts/check-totem-sip.sh   # status do registro SIP do XPE (device real)
bash stacks/dooria/scripts/simulate-sip-e2e.sh  # valida o SIP server-side SEM o device
bash stacks/dooria/scripts/watch-xpe-sip.sh     # monitor AO VIVO do SIP do device (REGISTER/401/200)
```

- **`watch-xpe-sip.sh`** — monitor **ao vivo** (read-only, `tcpdump -A`) de tudo
  que o device troca com o Asterisk em `UDP/5060`, com **veredito**:
  *device mudo* (Conta SIP desabilitada — nada sai), *REGISTER + 401* (falha de
  auth: usuário/senha) ou *REGISTER + 200* (registrado; mostra o contact
  `Avail`). Útil durante o provisionamento: rode e edite a Conta SIP na UI do
  XPE para ver o pacote aparecer. Uso: `watch-xpe-sip.sh [segundos]`.

- **`simulate-sip-e2e.sh`** — prova que o **servidor** SIP está pronto sem o
  device físico: faz um REGISTER digest do ramal `100` (`401` → `200 OK`), mantém
  o client vivo respondendo OPTIONS (qualify) para mostrar o contact **`Avail`**
  no PJSIP, testa o callback DTMF do dialplan (com `X-DOORIA-SHARED-SECRET` →
  `202`; sem o header → `401`) e desregistra no fim. É o par server-side do
  `check-totem-sip.sh` (que depende do device).

- **`smoke-test.sh`** — login `super_admin`, guarda de exposição estática
  (`/server.cjs` e `/server.cjs.map` devem retornar `404`), 11 GETs autenticados,
  DTMF válido (`202`) e inválido (`400`), trigger de portão e relé (`202`),
  `401` sem auth, os checks de **ACL SIP** do Asterisk (4 endpoints + origem
  permitida/negada) e uma **guarda de regressão do wiring do DTMF**
  (`features.conf` registra `door_pedestre`/`door_garagem`; `dooria-totem`
  inclui `dooria-features` e seta `DYNAMIC_FEATURES`). Resultado atual: **28 OK,
  0 FAIL + 1 SKIP** (imagem `alpine:3.20` ausente). O script desquota aspas
  simples/duplas do `app.env` ao ler o IAP (sem imprimir segredo) e cria o corpo
  JSON temporário com modo `600`; o parser antigo enviava as aspas e causava
  `401`.
- **`preflight.sh`** — segredos (modo 600), 4 containers `healthy`, DNS +
  Traefik, `/health/ready` (dependências), PJSIP (`transport-udp`, ramal `100`),
  portas publicadas, **validador de produção em dry-run** (`docker run`
  efêmero, não sobe serviço), alcance do XPE (ping/RTSP/SIP), **detecção das
  câmeras do DoorIA** (RTSP/ONVIF, sem credenciais) e firewall.
  Resultado atual: **24 OK, 0 WARN, 0 FAIL**.
- **`restore-test.sh`** — duas fases num Postgres **descartável** (mesma imagem,
  `--network none`, `docker rm -f` no fim): **Fase 1** restaura o dump
  **armazenado** mais recente e confere o esquema (tabelas + colunas/tipos);
  contagem divergente é `INFO` (dump pode ser mais antigo que o banco vivo).
  **Fase 2** tira um dump **fresco**, restaura no mesmo descartável e compara a
  contagem **exata** de linhas com a origem (falha se divergir). Somente
  leitura na origem. Resultado: esquema confere e round-trip exato. Rode após
  migrações de schema.

Sem FAIL: o `productionValidator` (strict) **aprova** — os `CONDO_*` já estão
preenchidos em homolog (valores do local a confirmar no go-live; CNPJ/UF passam
na validação estrutural). O único WARN é o **SIP do XPE**: o **lado servidor** já
aceita REGISTER (ramal `100`, digest validado `200 OK`; `simulate-sip-e2e.sh` OK)
e o **stack SIP do device responde `200 OK` a OPTIONS em `5060/udp`** (o probe
não usava `dev/tcp` por ser UDP — ver §Pendências), mas a **Conta SIP do device
não está registrada**; falta habilitá-la na **UI do XPE** (192.168.18.98) com
ramal `100`/senha em `XPE_SIP_SECRET`. É a pendência de go-live abaixo.

O dialplan `dooria-totem` e a URA `dooria-ura-maia` estão **validados** com
INVITE sintético (ramal 100 → 101 offline → URA → `Playback(custom/maia_saudacao)`).
O áudio de saudação é um **placeholder tonal**
(`config/asterisk/sounds/custom/maia_saudacao.wav`, bind-mount `:ro`); substituir
pela gravação real quando disponível.

## Câmeras (detecção e configuração)

No upstream as câmeras **não** têm CRUD/seed (`camera_devices` está morta); a
configuração real é **por variáveis de ambiente** que geram o `go2rtc.yaml`
(`src/config/go2rtcConfigGenerator.ts`). Replicamos essa lógica num gerador
host-side:

- **`scripts/gen-go2rtc-config.sh`** — lê `secrets/dooria/app.env` e escreve o
  runtime em `/opt/docker/secrets/dooria/go2rtc.yaml` (contém credenciais RTSP,
  **fora do Git**), montado em `/config/go2rtc.yaml` no `dooria-go2rtc`.
  Regras idênticas ao upstream: `api.origin` restrito, candidatos ICE =
  `LOCAL_SERVER_IP` (fallback `EXTERNAL_ADDRESS`), `rtsp` interno em
  `127.0.0.1:8554`, e **apenas** câmeras habilitadas com URL RTSP válida viram
  stream (**fail-fast** — habilitada sem URL aborta sem gerar config parcial).
  `camera_portaria` recebe áudio Opus via `ffmpeg:<URL-RTSP>#video=copy#audio=opus`
  (entrada = URL RTSP direta; a forma antiga `ffmpeg:<stream>#...`
  autorreferente travava o `AddConsumer` do go2rtc com `EOF` — corrigido em
  2026-10-09). O arquivo rastreado `config/go2rtc/go2rtc.yaml` é apenas
  **template de referência**.
  > **Permissão obrigatória: `644` (`root:root`).** O container roda como
  > `65534:65534`; com `600` o go2rtc sobe **sem streams** (`/api/streams` =
  > `{}`), o WebRTC devolve **502 `stream not found`** e o healthcheck antigo
  > ainda ficava `healthy`. O gerador já grava `644`; não restrinja para `600`
  > (o diretório `secrets/` é `700`, então o host continua protegido). O
  > healthcheck do compose agora exige `"producers"` em `/api/streams`.
  > Validado em 2026-10-29: answer SDP **200** + `frame.jpeg` real (13 KB).
- **`scripts/detect-cameras.sh`** — varre a LAN (`LOCAL_NET`) por servidores
  RTSP/ONVIF/HTTP e faz *fingerprint* **sem credenciais** (OPTIONS RTSP, WS-
  Discovery, HTTP GET), cruzando com as câmeras do `app.env`. Gera
  `/opt/reports/camera-detect-AAAAmmdd-HHMM.txt`. Use `--fast` para checar só os
  hosts configurados.

Câmeras suportadas por env (id de stream = `camera_<id>`): habilitadas por
`CAMERA_<ID>_ENABLED` (`portaria` é habilitada por padrão salvo `=false`;
`garagem/hall/gourmet` exigem `=true`), com a URL RTSP no nome **canônico do
upstream** `GO2RTC_CAMERA_<ID>_URL` (`portaria/garagem/hall/gourmet`). O
gerador local também aceita o alias antigo `CAMERA_<ID>_URL`.

**Portaria HABILITADA (2026-10-09)** — caminho RTSP resolvido para o XPE
(`.98`): qualquer path autenticado serve (o device ignora o path), então
`GO2RTC_CAMERA_PORTARIA_URL=rtsp://admin:<senha>@192.168.18.98:554/` (codecs
**H.264 + PCMU**). Aplicado em homolog:

```bash
# em secrets/dooria/app.env (fora do Git)
CAMERA_PORTARIA_ENABLED=true
GO2RTC_CAMERA_PORTARIA_URL=rtsp://admin:<senha>@192.168.18.98:554/
# aplicar
bash stacks/dooria/scripts/gen-go2rtc-config.sh
docker compose up -d dooria-go2rtc
docker exec dooria-go2rtc wget -qO- http://127.0.0.1:1984/api/streams
# validar midia fim-a-fim (deve gerar JPEG):
docker exec dooria-go2rtc wget -qO /tmp/f.jpg \
  "http://127.0.0.1:1984/api/frame.jpeg?src=camera_portaria"
```

O app **não** escreve `go2rtc.yaml` em runtime (`syncGo2rtcConfigFile` é
definido mas não chamado): o arquivo montado por `gen-go2rtc-config.sh` é a
única fonte.

**Descoberta (2026-10-09, `detect-cameras.sh`):** as 10 câmeras Hikvision
(`.12 .13 .14 .15 .17 .18 .19 .22 .26`), a Axis (`.10`) e o interfone
respondem em `554/tcp`. O totem é o **XPE 3115 IP** em `192.168.18.98`:
web `/fcgi/do?id=1` → `<title>XPE 3115 IP</title>` (o detector agora o
identifica automaticamente), `Server: Easy Rtsp 1.0` / `EasyHttpServer`, ONVIF
em `:80` (só `GetSystemDateAndTime` é anônimo; o resto exige auth), e RTSP que
responde **`401` Basic realm "Easy RTSP"** no `OPTIONS`/`DESCRIBE` — o **stream
só responde com credenciais**. O `192.168.18.99` **não** é o totem: é um
**gravador Intelbras (CFTV, protocolo Dahua — porta `37777`; RTSP `401 Digest`),
fora do escopo do DoorIA**. `.98` casa com `XPE_IP`. O caminho RTSP é resolvido
automaticamente pelo detector assim que `XPE_RTSP_PASSWORD` for preenchida.

## Perfil atual: PRODUÇÃO WEB (hardware simulado)

`NODE_ENV=production`, `DEPLOY_TARGET=production`, `HARDWARE_MODE=simulated`
(constatado em 2026-12-26; `/api/v1/health/ready` retorna
`productionConfig=valid` com Postgres/Asterisk/AMI/configuração OK).
**Não** é go-live físico: abertura de relé e chamadas reais permanecem
simuladas até `HARDWARE_MODE=real` e validação de campo no XPE (ver
`GO-LIVE.md`). Em `NODE_ENV=production`, botões demo e `/auth/switch-role`
ficam bloqueados (403); a sessão é revalidada em `system_users` e conta
inativa não autentica.

### Delta local em `/opt/dooria` (frontend + `server.ts`)

Para servir o build `dist/` sem o Vite dev server (o runner só tem `dist/`),
permitir o host do proxy e expor vídeo WebRTC real no painel:

- `SERVE_SPA=static` → usa `express.static(dist)` + fallback `index.html`
  (middleware bloqueia `server.cjs*`, `.map`, `.ts/.tsx`, `package*.json` e
  `.env*`; a imagem também remove `server.cjs.map`).
- `VITE_ALLOWED_HOSTS` → lista de hosts aceitos pelo Vite (quando em dev).
- **`POST /api/v1/cameras/:id/webrtc`** (novo) → proxy autenticado de sinalização
  SDP (offer→answer) para o go2rtc interno, com o mesmo `PolicyEngine` do
  stream; a mídia UDP vai direto navegador→`:8555`. O SDP é normalizado para
  CRLF com terminador final (RFC 8866) — sem isso o pion retorna `EOF`.
  **`webrtc.listen: ":8555"`** (sem sufixo, doc oficial) = TCP **e** UDP na
  porta fixa; candidates manuais são só `ip:port` (sufixo `/udp` quebra o
  ICE no 1.9.4). **`ice_servers: []`** remove os STUN defaults (Local-First:
  sem chamadas externas e sem IP público/srflx no SDP). Validado: answer com
  `192.168.18.254:8555` UDP+TCP e sem srflx (2026-10-13) — WebRTC com baixa
  latência para clientes da LAN/celular. Login por **usuário+senha** em
  `POST /api/v1/auth/login` contra `system_users` (scrypt+salt, rate limit de
  5 falhas/60s por IP+usuário → 429). A UI usa `GET /api/v1/auth/options` para
  exibir os atalhos demo somente fora de produção; `POST /auth/switch-role`
  responde **403 em qualquer `NODE_ENV=production`** (não só com
  `DEPLOY_TARGET=guarita`) e o logout revoga o token no servidor.
- **`WebRtcLivePlayer.tsx`** → WebRTC real (negociação via `apiFetch` + `video`
  nativo), com fallback para o gerador sintético se a negociação falhar; selo
  de status reflete `connecting/connected/reconnecting`, câmera do dispositivo
  e simulação. O fallback é explícito ("SINAL • Simulação") e nunca permanente:
  botão "Tentar vídeo real novamente" força renegociação.
- **Auditoria WebRTC (2026-10-10, Chromium 154 headless em tempo real, sem
  virtual-time)**: login→offer→answer HTTP 200, ICE `complete` (2 candidatos
  host), answer `sendonly` vídeo+áudio com CRLF final, `connectionState`
  `connected`, track vídeo `live`, frame **640×480** (resolução real do XPE) e
  pacotes RTP fluindo (`packetsReceived>0`). Achados corrigidos: CRLF duplo no
  offer quando já terminava com quebra de linha (normalização condicional);
  answer agora também normalizado; resolução não é mais fabricada antes do
  primeiro frame (mantém "Detectando..."); trilhas do canvas do gerador são
  encerradas no cleanup (sem vazamento no retry). Limites conhecidos (sem
  código): offer sintético de 1 codec recebe answer `inactive` do go2rtc/pion
  (browsers reais negociam `sendonly` — verificado). Câmeras **sem stream
  go2rtc real** nascem `status='offline'` no seed e exibem overlay "SEM
  SINAL" (sem negociação e sem gerador sintético — 2026-10-13); ao instalar a
  ONVIF física, preencher `GO2RTC_CAMERA_*_URL` e voltar o status a `online`.
- `CameraDevice.streamId` (+ `camera_devices.webrtc_stream_id`) → mapeia a
  câmera ao `src` do go2rtc (`camera_portaria`, ...), com fallback por
  papel/local.
- Cluster de status do header (Asterisk/Local-First/LAN/XPE) visível só a
  partir de 1500px (`min-[1500px]`): em 1280–1500px ele estourava o `h-16` e
  colidia com os títulos das páginas; a 1920px continua visível e sem
  sobreposição (verificado em screenshots).
- **Responsivo (2026-10-09, 360/390/768/1024/1280/1366px, overflowX=0 em
  tudo)**: header com `min-w-0`+truncate, breadcrumb/h1 só ≥`sm`,
  labels dos botões só ≥1150px (ícones abaixo disso), gaps/paddings
  reduzidos no mobile. Medido via Chromium headless
  (`ui-responsive.js`); page-level `scrollWidth` == viewport em todas as
  larguras × 3 telas, sem erros.
- **Tema escuro (2026-10-09)**: Painel, Câmeras (vídeo ao vivo), Moradores e
  Portaria verificados em `dark` — contraste íntegro, sem erros; toggle
  exibe o rótulo correto (`Claro`/`Escuro`).

O delta está versionado em **dois** patches (aplicar **nesta ordem**):
`stacks/dooria/patches/0001-homelab-serve-spa-static.patch` (SPA estático) e
`stacks/dooria/patches/0002-homelab-local-changes.patch` (todo o restante:
player WebRTC, rota `/webrtc`, DTMF shared secret, `CondominiumContext.tsx`,
migration `0001_amenities_reservations.sql`, seeds, RBAC etc.). O `0002`
substitui os antigos `0002-homelab-webrtc-live-player` e
`0003-dtmf-shared-secret` e **inclui arquivos não rastreados**. O build context
é o clone pinado `/opt/dooria` (commit `68c155a`). Ao **re-clonar** `/opt/dooria`:

```bash
cd /opt/dooria
git checkout 68c155a            # pin exato do build
for p in /opt/docker/stacks/dooria/patches/000*.patch; do
  git apply --check "$p" && git apply "$p"
done
cd /opt/docker/stacks/dooria && docker compose build dooria-app && docker compose up -d dooria-app
```

> Para regenerar o patch após novos ajustes (sem depender de lista manual de
> arquivos):
> `stacks/dooria/scripts/regen-patches.sh`
>
> O script gera o diff **completo** da árvore de `/opt/dooria` contra
> `68c155a` + `0001`, inclui arquivos não rastreados, aborta se detectar
> segredo conhecido e valida em um worktree limpo que `0001+0002` reproduzem
> `/opt/dooria` (`diff` zero). Gerado em 2026-11-04 (**5.861 linhas** após
> login por credenciais, CSP efetiva e hardening P1).
>
> Sem rede para o Docker Hub, a imagem pode ser remontada offline sobre a
> anterior (mesmas deps, só troca `dist/`+`db/`); o build canônico acima
> continua válido quando houver rede.

**Seed de homologação:** com `camera_devices` vazia a API lista `[]` (o
fallback do `DatabaseRepository` só atua em erro de banco). Para o painel
exibir a portaria, inserir 1 linha (`cam-totem-xpe`, `webrtc_stream_id=
camera_portaria`, `is_xpe_integrated=true`, RTSP `rtsp://192.168.18.98:554/`).
Idem para `units`/`residents` (fixtures demo do próprio upstream: `u-101`,
`u-102`, `u-201`, `u-202` + 2 moradores) — sem elas a Gestão de Moradores
vem vazia. Validado fim-a-fim em 2026-10-09 via Chromium headless: offer→answer HTTP 200,
`connected`, track de vídeo 640×480 `readyState=4` com pacotes fluindo.

**Câmeras do morador (RBAC CFTV, 2026-10-10):** o `devSeed` agora popula 5
câmeras — `cam-totem-xpe` (XPE integrada), `cam-garagem-entrada`,
`cam-hall-social`, `cam-salao-festas` (áreas sociais comuns: `garagem`/`hall`/
`salão`) e `cam-guarita-interna` (área técnica/restrita). Pelo
`PolicyEngine.ACESSAR_CAMERA`, o perfil **morador** recebe só o totem + as 3
sociais; a câmera técnica é filtrada da listagem (`GET /api/v1/cameras`) e
devolve **403** no stream (`GET /api/v1/cameras/:id/stream`). Validado com o
usuário de teste `morador` (conta **desabilitada** em 2026-12-26; senha de teste histórica removida) (unidade `101`, `u-101`): listagem
retorna 4 câmeras para o morador e 5 para o admin. As 3 sociais nascem com
`status='offline'` (sem stream go2rtc real — overlay "SEM SINAL" na UI e 503
`CAMERA_OFFLINE` na rota `/webrtc`); ao instalar as ONVIF físicas, preencher
`GO2RTC_CAMERA_{GARAGEM,HALL,GOURMET}_URL` e voltar o status a `online`
(2026-10-13 — antes exibiam o gerador sintético falso no lugar de imagem real).
A `cam-guarita-interna` também nasce `offline` como placeholder (sem stream
go2rtc próprio): antes estava `online` com `webrtc_stream_id=camera_portaria`,
ou seja, **aliasava o stream do totem** e o grid repetia o mesmo vídeo em dois
tiles — corrigido em 2026-10-16.

**Módulo "Dados do Condomínio" (2026-10-16):** corrigidos três defeitos do
`CondominiumSettingsModule` + `/api/v1/condominium*`: (1) `POST
/api/v1/condominium/reset` **não existia** (404; botão "Restaurar Padrões"
morto) — agora `CondominiumService.resetConfig()` + rota com
`requireRole(['super_admin','sindico','admin_sistema'])` e `logAudit`; (2)
`getConfig()` faz **merge profundo por sub-objeto** sobre
`buildDefaultConfig()`, eliminando campos `undefined` (bloco "Administradora
Parceira" em branco e `<select>` de PIX inválido em registros parciais); (3) o
botão de rodapé "Cancelar / Reverter" (que disparava reset destrutivo) virou
**"Descartar Alterações"** (recarrega a config persistida, sem escrita).
Validado via Traefik: reset sem token → 401, como morador → 403, admin → 200;
`GET` sem `undefined`; config real restaurada por `PUT` após o teste. Imagem
anterior preservada como `dooria-app:homolog-bak-20261016`.

**Auditoria visual (2026-10-09, Chromium headless 1366×768 + 390×844):**
login limpo; admin (Painel Central, Portaria, Câmeras com **vídeo IR real
ao vivo**, Financeiro, Moradores, Dispositivos, Engenharia) sem erros de
console e sem respostas 4xx com token real. Segunda rodada: Portaria &
Acessos, Áreas Comuns, Dados do Condomínio (PENDENTE esperado — `CONDO_*`
aberto) e Ajuda — todas íntegras, com empty-states corretos e zero erros.
Corrigidos após a auditoria:
IP do XPE no header, `ipRange` do `system/status` (`LOCAL_NET`), badge de
câmeras (era `4 ao vivo` fixo), `fetch` sem auth em Moradores/Discovery
(+ estado vazio) e subnet do Discovery (era `192.168.1.0/24`). Cosmeticamente
pendente no upstream: títulos h1 colidem com a barra flutuante de status em
1366px e textos de copy (`12 Unidades`, `14 ramais`) acima do seed demo.

## Segurança

Os quatro containers usam `no-new-privileges:true` **e** `cap_drop: ALL`, com
`cap_add` mínima testada apenas em `dooria-postgres`
(`CHOWN`/`DAC_OVERRIDE`/`FOWNER`/`SETGID`/`SETUID`, entrypoint oficial);
`dooria-asterisk`, `dooria-app` e `dooria-go2rtc` → nenhuma. Nenhum container
`privileged`/host-net.

Além disso: `read_only: true` nos **quatro**; tmpfs em `dooria-postgres`
(`/run/postgresql`,`/tmp`), `dooria-app`/`dooria-go2rtc` (`/tmp`) e
`dooria-asterisk` (`/run/asterisk`, `/var/cache/asterisk`, `/tmp`); limites de
memória/CPU (`mem_limit`/`cpus`) e `pids_limit` nos quatro (mitiga fork-bomb num
host já carregado). `dooria-app` roda como **não-root** (`1000:1000`, `node`),
`dooria-go2rtc` como `65534:65534` (`nobody`) e `dooria-asterisk` como
`1000:1000` (`asterisk`). O Asterisk gera `pjsip.conf`/`manager.conf` no volume
`/etc/asterisk` e grava `astdb` em `/var/spool/asterisk`; logs limitados a
10 MB × 3 pelo `daemon.json` global.

**Defense-in-depth de rede (ADR-028):** a ACL `[acl-dooria-lan]`
(`deny=0.0.0.0/0.0.0.0` + `permit` de `127.0.0.1`, `192.168.18.0/24` e
`172.28.0.0/24`) é gerada no **`acl.conf`** (named ACL do `res_acl`) e
referenciada pelos endpoints `100`/`101`/`102`/`201`. O `res_pjsip` **não**
carrega ACLs do `pjsip.conf` (`type=acl`) como named — defini-la lá causava
"ACL does not exist" / "failure to pass ACL (BASELINE)" e o REGISTER era
rejeitado (validado 2026-10-13). Registro/INVITE de origem fora dessas redes é
descartado **antes** da autenticação (verificado: origem permitida → `200 OK`
no digest do ramal 100; origem na `proxy` 172.18.x → sem resposta). Sem
alteração no firewall do host.

**Auditoria de 2026-12-27 (revisão 2):** o financeiro (`GET
/api/v1/finance/bills` e `/finance/agreements`) ficou restrito a papéis de
gestão (`super_admin`, `sindico`, `admin_sistema`, `admin_condominio`), com
`morador` vendo apenas a própria unidade e `403` para os demais. O catch de
pagamento voltou a usar `handleDbError` (mantendo só mensagens de negócio
`Segurança Bancária:`), os erros de `xpe/test-relay` e `xpe/trigger-relay` não
expõem mais `err.message`, `/cameras/:id/webrtc` registra auditoria
`SOLICITACAO_WEBRTC_CAMERA` (permitido/negado + IP) e o evento de inscrição de
push não persiste a URL do endpoint. O rate limit de `calls/{xpe,qr}/start`
foi aplicado depois da guarda de produção/auth, evitando que tráfego público
negado consuma o limitador global. Validação: `tsc --noEmit`, bundle
reconstruído, imagem `sha256:d8142b13…`, 4 containers `healthy`, `smoke-test.sh`
**26 OK/0 FAIL/1 SKIP**, `preflight.sh` **24 OK/0 WARN/0 FAIL**; rollback em
`/root/backups/dooria-finance-rbac-20261227-123536` e imagem
`dooria-app:homolog-pre-finance-rbac-20261227-123536`. A rotação dos segredos
anteriormente expostos e do IAP compartilhado segue pendente de decisão do
usuário.

**Auditoria de 2026-12-27 (revisão 3):** `GET /server.cjs` e
`GET /server.cjs.map` estavam públicos (`200`, bundle de 382 KB e source map de
700 KB); a varredura dos 9 valores sensíveis atuais no bundle/map retornou **0
ocorrências**, mas o código-fonte estava exposto. Agora um middleware antes de
`express.static` decodifica o caminho e devolve `404` para
`server.cjs/.js/.mjs`, `package*.json`, `.env*`, `.map` e `.ts/.tsx` (público e
LAN, inclusive `/%73erver.cjs` e `/server%2ecjs`), e a imagem não contém mais o
map. `POST /packages/:id/pickup` passou a exigir e comparar em tempo constante
o `pickupCode` (400/403 + auditoria `ENCOMENDA_RETIRADA_NEGADA` sem logar o
código), o PIN usa `crypto.randomInt` e o evento `PACKAGE_RECEIVED` não carrega
mais o PIN. `/auth/me` reutiliza o token validado (sem reemitir sessão) e
`AuthService` limpa caches de sessão/revogação expirados a cada 10 min. O
conflito de reserva não revela mais unidade/horário de terceiros e a simulação
LPR audita o usuário/papel/IP reais. Imagem atual `sha256:371e90d06c01…`
(sem `server.cjs.map`), 4 containers `healthy`, readiness `ready=true`,
`smoke-test.sh` **28 OK/0 FAIL/1 SKIP**, `preflight.sh` **24 OK/0 WARN/0 FAIL**,
`/auth/me` retornando o mesmo token em chamadas sucessivas; rollback em
`/root/backups/dooria-pickup-static-hardening-20261227-154633` e imagem
`dooria-app:homolog-pre-pickup-static-20261227-154633`. `npm test` continua
quebrado por apontar para `src/tests/regression.ts` ausente (pré-existente).
Riscos residuais mantidos: `GET /units` expõe CPF/telefone/e-mail de moradores a
perfis não-moradores (minimização pendente; só `super_admin` ativo),
`PushService` mantém janela DNS rebinding/TOCTOU e CSP usa `ws:`/`wss:` amplo.

**Auditoria de 2026-12-27 (revisão 4):** a rota pública `sevilla.ai.slz.br`
usava `http://dooria-app:3000` no Traefik; o DNS caía na `dooria-net` e o SNAT
fazia o app ver `172.18.0.1` em vez do Traefik (`172.18.0.10`), perdendo o IP
real em auditoria/rate-limit. A rota foi trocada para o serviço `dooria@docker`
(backend `172.18.0.13` na rede `proxy`) e `isTrustedProxyPeer` passou a confiar
só em loopback/`TRUSTED_PROXIES` explícito. Validado: `X-Forwarded-For:
127.0.0.1` forjado não spoofa `/log-error` nem `/calls/xpe/start`; a rota
pública registra backend `172.18.0.13`. Foram adicionados limites de 10/min por
usuário em `/ai/maia` e 5/min em `/panic/trigger`, e `/xpe/test-sip` agora só
aceita IP privado RFC1918/ULA (`8.8.8.8` → `400` antes do socket UDP). Imagem
atual `sha256:a27becda…`, 4 containers `healthy`, readiness ok,
`smoke-test.sh` **29 OK/0 FAIL/1 SKIP** (nova guarda de XFF forjado na rota
pública), `preflight.sh` **24 OK/0 WARN/0 FAIL**, `/ai/maia` 10×`200` → `429`;
rollback de bundle/imagem em
`/root/backups/dooria-proxy-ip-ai-hardening-20261227-125642` e
`dooria-app:homolog-pre-proxy-hardening-20261227-125642`; config anterior em
`/root/backups/dooria-public-router-ipfix-20261227/sevilla-ai-slz.yaml.bak`.

**PJSIP no Asterisk 20 (2026-12-27):** `video_tier=narrow` não é opção válida
nesta imagem (`Could not find option suitable for category '101' named
'video_tier'`), o que impedia o carregamento dos endpoints `101`/`102`/`201`.
Removido do template e do loop em `asterisk-entrypoint.sh`, mantendo `h264` em
`allow`; após restart, `pjsip show endpoints` lista `100/101/102/201`, todos com
`acl-dooria-lan`, e o XPE `100` aparece registrado (`Avail`).

**Exposição pública e auditoria (2026-12-26):** o painel responde em
`https://sevilla.ai.slz.br` (Traefik + TLS Let's Encrypt) com
`NODE_ENV=production`/`DEPLOY_TARGET=production`; o login usa
`system_users` (scrypt) e a sessão é revalidada no banco a cada requisição
(conta inativa é rejeitada). A conta de teste `morador` foi **desabilitada**
(`active=false`) por ainda ter senha padrão histórica; a senha padrão foi
removida desta documentação. `TRUST_PROXY=true` +
`TRUSTED_PROXIES=172.18.0.10` (IP atual do Traefik em `proxy`) restaura o IP
real do cliente em `audit_logs` e o rate limit por IP; XFF/Real-IP forjados
pelo cliente são ignorados pelo Traefik e pelo `extractClientIp`. Se o IP do
Traefik mudar, o fallback seguro volta a registrar o IP do proxy (rate limit
global por proxy) até atualizar `TRUSTED_PROXIES`. SIP/RTP/WSS/go2rtc
continuam LAN-only.

### Hardening P1 aplicado (2026-10-29)

Imagem remontada **offline** sobre `dooria-app:homolog` (sem `npm ci`/rede);
a anterior ficou como `dooria-app:homolog-pre-p1-20261029`
(`sha256:d11946d6a17e…`). Correções no código e validação:

- `GET /api/v1/devices/cameras` aplica o mesmo `PolicyEngine.ACESSAR_CAMERA`
  de `/cameras`: morador **4** câmeras, admin **5**; a técnica
  `cam-guarita-interna` não aparece mais para o morador.
- `GET /api/v1/units` devolve **somente a própria unidade** ao morador
  (validado `1` unidade, `101`); perfis administrativos recebem todas.
- `GET /api/v1/gates` omite `relayIp`/`relayPin` para não privilegiados
  (admin `2/2`, morador `0/2`); o frontend não usa esses campos.
- `GET /api/v1/system/status` redige IPs/topologia para não privilegiados
  (`xpe3115.ip='LAN'`, `ipRange='LAN'`, banco `local:0`); admin mantém os
  valores reais. `GET /api/v1/finance/summary` passou a exigir papel
  administrativo (`403` ao morador; `200` ao admin).
- `POST /api/v1/calls/{xpe,qr}/start` agora também bloqueiam com
  `NODE_ENV=production` (antes só `DEPLOY_TARGET=guarita`/
  `STRICT_PRODUCTION_AUDIT`). XPE exige IP confiável **ou** sessão
  administrativa/portaria; QR exige IP confiável **ou** sessão autenticada.
  **Efeito assumido:** visitante anônimo não usa QR virtual em produção (não
  há validação de `qrToken`); o totem físico segue via SIP/PJSIP.
- `x-powered-by` removido; adicionados `Referrer-Policy: no-referrer`,
  `Permissions-Policy` e `Content-Security-Policy` efetiva (o Traefik já
  fornece HSTS/X-Frame/nosniff). Fallback do IP XPE no header agora é `—`.
- Validação: `tsc --noEmit`, `vite build`, `esbuild`, smoke-test **26 OK/0
  FAIL**, SPA nova **200**, go2rtc `camera_portaria` com **2 produtores**,
  `frame.jpeg` 12.782 bytes (`ff d8`), 4 containers `healthy`; guarda de
  produção testada em container efêmero (sem auth **403**, morador XPE
  **403**, morador QR **200**, admin XPE **200**).
- Rollback: `docker tag dooria-app:homolog-pre-p1-20261029 dooria-app:homolog
  && docker compose up -d --no-deps dooria-app`. Para reverter o código,
  restaurar os patches antigos de
  `/root/dooria-audit-20261029/patches.bak-20261029/` e reconstruir.
- Patch `0002-homelab-local-changes.patch` regenerado: **4.439 linhas**,
  validação `0001+0002` com `diff` zero.

### Hardening P1b aplicado (2026-10-29)

- `dooria-asterisk` agora roda como `1000:1000` com `read_only: true`,
  `cap_drop: ALL` e **sem** `cap_add`. Volumes cobrem `/etc/asterisk`,
  `/var/log`, `/var/spool`; tmpfs cobre `/run/asterisk`,
  `/var/cache/asterisk` e `/tmp`. `astdb` foi para
  `/var/spool/asterisk`; o entrypoint remove `.conf` root antigos antes de
  recriá-los.
- Logs root antigos (`messages.log`, `queue_log`, CDR) foram copiados para
  `/root/dooria-audit-20261029/p1b/logs-before-p1b/` e recriados como uid
  1000. Em upgrade de volume antigo, remova/rotacione esses arquivos como
  uid 1000 se aparecer `Permission denied`.
- `pjsip.conf`: comentários `#` → `;`; `noload = res_pjsip_refer.so`
  (transferência SIP não usada) elimina `Too many modules registered`.
- `GET /api/v1/system/status`: `PJSIPShowEndpoints` + `CoreShowChannels`
  reais via AMI (**4 endpoints / 0 canais**, antes 14/2); `xpe3115.status`
  reflete o endpoint 100 (offline até o XPE registrar) e `asterisk.status`
  reflete o AMI. Sem fallback sintético.
- Validação: 4/4 `healthy`; `ps` como `asterisk`; rootfs read-only; E2E SIP
  `REGISTER` **200**, contact `Avail`, callback DTMF **202**/sem segredo
  **401**; smoke **26 OK/0 FAIL**; sem erros de módulo/permissão.
- Na etapa P1b, imagem `dooria-app:homolog` = `sha256:ca560e38…`; anterior
  preservada como `dooria-app:homolog-pre-p1b-20261029`
  (`sha256:5b5933b6…`); original em `dooria-app:homolog-pre-p1-20261029`
  (`sha256:d11946d6…`). Patch `0002` na etapa: **4.439 linhas**, `diff` zero.

### Hardening P1c aplicado (2026-10-29)

- Removidas as três tags do Google Fonts (`preconnect` + stylesheet) do
  `index.html`; a UI usa a stack local do sistema (`Segoe UI`/Roboto/
  `-apple-system`/DejaVu) com fallback para títulos. Nenhuma requisição
  externa de fonte em runtime (Local-First/offline).
- CSP Report-Only endurecida: `style-src 'self' 'unsafe-inline'` e
  `font-src 'self' data:` (sem `fonts.googleapis.com`/`gstatic.com`).
  Posteriormente promovida a **efetiva** em 2026-11-03.
- Validação: build sem referências a Google Fonts; SPA **200**
  (`index-B8W6z2NL.js`); CSP sem domínios Google; smoke **26 OK/0 FAIL**;
  4 containers `healthy`.
- Na etapa P1c, imagem `dooria-app:homolog` = `sha256:2f3181de…`; anterior
  preservada como `dooria-app:homolog-pre-p1c-20261029`
  (`sha256:958de27b…`). Patch `0002` na etapa: **4.468 linhas**, `diff`
  zero.

### Hardening P1d aplicado (2026-10-29)

- `uptime` do Asterisk agora vem do evento AMI `FullyBooted` (segundos desde o
  boot), formatado em `Xd Xh Xm`; sem valor fixo `99.98%`.
- `rulesActive` usa `PolicyEngine.ACTIVE_POLICY_RULES` (**7** ações canônicas
  com regra própria), não o valor fixo 28.
- `lastDecisionLatencyMs` é medido em `PolicyEngine.evaluate()` com
  `performance.now()` (última decisão real; validado `0.01 ms`).
- Validação: status `online/4/0`, uptime `2d 2h 21m`, XPE `offline`, `7`
  regras, `0.01 ms`; `tsc` OK; smoke **26 OK/0 FAIL**; 4 containers
  `healthy`.
- Na etapa P1d, imagem `dooria-app:homolog` = `sha256:95ff301f…`; anterior
  preservada como `dooria-app:homolog-pre-p1d-20261029`
  (`sha256:2f3181de…`). Patch `0002` na etapa: **4.559 linhas**, `diff`
  zero.

### Correção de refresh CFTV aplicada (2026-10-31)

- Seleção de perfil no login agora obtém o token do **role escolhido**
  (`/auth/switch-role`); antes o token permanecia `morador`. `logout` limpa o
  token. Desde 2026-11-03 a restauração é validada via `/auth/me` (sem reemitir
  token demo) e o logout revoga a sessão no servidor.
- O player WebRTC deixou de reiniciar o fallback sintético a cada poll de 3 s
  (dependências passaram de `camera` para `camera.id/name/status`) e agora
  renegocia quando a câmera muda de `offline` para `online`.

### Login por credenciais na UI (2026-11-03)

- O `LoginScreen` agora tem formulário de **usuário e senha** e chama
  `POST /api/v1/auth/login`; o token HMAC é gravado em `dooria_session_token`
  e o perfil em `enlace_dooria_session_user`.
- `AuthContext` valida o token restaurado via `GET /api/v1/auth/me` antes de
  liberar o app; token inválido/expirado volta para o login. `logout` chama o
  servidor para revogar a sessão e limpa o armazenamento local.
- `GET /api/v1/auth/options` (**público**) informa `demoLoginEnabled`. Em
  produção estrita, os botões demo do login e o seletor de papel da Sidebar
  ficam ocultos; `/auth/switch-role` continua retornando 403.
- Validado em Chromium headless: formulário → dashboard `super_admin`, logout →
  login; `/auth/me` 200 antes e 401 depois. Em container temporário
  `NODE_ENV=production`: `options.demoLoginEnabled=false`, 0 botões demo e
  `switch-role` 403.
- `refreshAllData` tem guarda de concorrência: as 18 chamadas de 3 s não se
  sobrepõem em rodadas lentas.
- Validação Chromium: admin **5 câmeras** (1 vídeo real 640×480
  `readyState=4` + 4 offline), morador/operador **4**; vídeo estável após F5;
  fallback forçado manteve **1** `captureStream` por 8 s.
- **Câmeras do morador (estado 2026-12-13; IP da Mibo atualizado em 2026-12-26):**
  as 3 sociais estão **online**, mapeadas por frame+overlay do NVR para as
  câmeras físicas — `cam-garagem-entrada`=`cam-15` (`.15`, overlay
  "Portao-Interno", acesso veicular), `cam-hall-social`=`cam-22` (`.22`,
  lobby/escada) e `cam-salao-festas` (=`gourmet`)=`cam-108` (`.119`, era
  `.108`; reserva DHCP estática; sala com mesas/copa).
  URLs em `GO2RTC_CAMERA_{GARAGEM,HALL,GOURMET}_URL` (`CAMERA_*_ENABLED=true`),
  streams `camera_garagem/hall/gourmet` no `go2rtc.yaml`. Resta **1 placeholder
  `offline`**: `cam-guarita-interna` (técnica/restrita, sem stream próprio; 403
  para morador). Validação: `frame.jpeg` com quadros reais, `/cameras` 4
  online, RBAC morador 4 (sem a técnica). Para (re)mapear outra câmera, trocar
  a `GO2RTC_CAMERA_*_URL`, rodar `gen-go2rtc-config.sh`, reiniciar o go2rtc e
  atualizar `camera_devices` (`stream_url`/`ip_address`/`webrtc_stream_id`/
  `status='online'`). Rollback em `/root/dooria-cameras-20261213-135441/`.
- **Ordem da grade (2026-11-09):** `CamerasGrid` ordena câmeras `online`
  primeiro, então o totem ao vivo aparece antes dos placeholders offline; o
  rodapé dos tiles offline mostra **"sem stream"** em vez das métricas falsas
  (32 ms / 4.2 Mbps). Validado em Chromium: totem visível no primeiro card.
- Imagem atual `dooria-app:homolog` = `sha256:da9fe7f1…`. Patch `0002`
  regenerado: **5.912 linhas**, validação `0001+0002` com `diff` zero.

### CSP efetiva aplicada (2026-11-03)

- `Content-Security-Policy` passou de Report-Only para **efetiva** em todas as
  respostas do app: `default-src 'self'`, `script-src 'self'`,
  `style-src 'self' 'unsafe-inline'`, `font-src 'self' data:`,
  `img-src 'self' data: blob:`, `media-src 'self' blob:`,
  `connect-src 'self' ws: wss:`, `worker-src 'self' blob:`,
  `object-src 'none'`, `frame-src 'self'`, `frame-ancestors 'self'`,
  `manifest-src 'self'`, `base-uri 'self'`, `form-action 'self'`.
- Validado em container de produção temporário e na homologação via Chromium:
  login por credenciais, todas as telas do menu, câmera real 640×480
  (`readyState=4`), PWA/service worker ativo, **sem violações CSP**, sem
  `loadingFailed` e sem exceções JS.
- `Permissions-Policy: camera=(self), microphone=(self)` mantém WebRTC/QR;
  `style-src 'unsafe-inline'` é necessário para o Tailwind.

### Qualify dos ramais SIP (2026-11-04)

- AORs `101`/`102`/`201` agora têm `qualify_frequency=30` (o AOR `100` do XPE
  já tinha). Isso faz um softphone registrado aparecer como `Avail` no
  `pjsip show contacts`, em vez de `NonQual`.
- Validado com cliente SIP sintético em **101, 102 e 201**: `REGISTER` digest
  **200**, contacts **Avail** (RTT ~3–4 ms), callback DTMF **202/401** e
  unregister limpo. O ramal real `100` permaneceu `Avail` após o restart do
  Asterisk.
- Nenhum efeito no fluxo de chamadas; o qualify é apenas monitoramento/health.

### Pendências de hardening remanescentes (2026-10-31)

- `health-check` segue **CRIT** por load5 do kiosk em Live View e `cam-16`
  físico (não são regressões do DoorIA).
- `npm audit --omit=dev` (2026-11-03): **0** vulnerabilidades. A árvore de
  desenvolvimento tem **18** (2 low/16 moderate) em ferramentas (`eslint`,
  `drizzle-kit`/`esbuild-kit`, `workbox`/`vite-plugin-pwa`); o `audit fix`
  exigiria downgrade/breaking change (sugere `eslint@4`), então foi aceito.
  Não afeta o bundle nem o runtime de produção.

## Pendências para go-live (intervenção física)

Roteiro de campo: [`FIELD-CHECKLIST.md`](FIELD-CHECKLIST.md).

> **Limitação atual:** o modal “WebPhone” do painel é demonstrativo (não
> registra SIP nem transporta áudio). O teste de áudio usa softphone SIP real
> registrado em `101`/`102`/`201`; cliente WebRTC nativo fica como evolução
> pós-go-live.

1. **XPE 3115 IP** (`192.168.18.98`): registrar o ramal **`100`** apontando para
   `192.168.18.254:5060` (UDP) com a senha em `XPE_SIP_SECRET` (valor em
   `secrets/dooria/app.env`, provisionada 2026-10-13; o Asterisk já aceita o
   digest — validado `200 OK`). O endpoint no Asterisk é nomeado como o ramal
   (`100`) —
   se o device registrar com outro username, atualizar `XPE_SIP_USERNAME` e
   recriar `dooria-asterisk`.

   **PJSIP vs chan_sip:** o XPE-3115-IP é um **cliente SIP padrão (RFC 3261)**
   — no fio o protocolo é idêntico, então "PJSIP ou chan_sip" é irrelevante. O
   servidor usa **apenas PJSIP** (`transport-udp` em `5060/udp`); o `chan_sip`
   **não** está carregado e ambos **não podem** escutar `5060/udp` ao mesmo
   tempo (conflito de porta). Se o XPE não registra, o problema é a **Conta SIP
   do device** (`Conta Habilitado` desmarcado, servidor/porta errados ou VTO
   ativo) — não o driver do Asterisk.

   **Estado atual (2026-11-03): registrado.** Conta SIP 1 habilitada em
   `100@192.168.18.254:5060/UDP`; `pjsip show contacts` mostra
   `100/sip:100@192.168.18.98:5062 Avail` e o `check-totem-sip.sh` fecha OK.
   **Causa raiz da falha anterior:** o **Outbound Proxy** do XPE estava
   habilitado em `10.10.0.91:5066`, desviando o REGISTER. Com o Outbound Proxy
   **desabilitado**, o registro direto passou a funcionar.

   **Configuração na UI do XPE** (login `admin`; senha da UI conforme manual do
   device — campos do manual Intelbras *Guia XPE 3115 IP*, §6.3 "Registrando uma
   conta SIP"):

   Aba **Conta** (Account), conta 1 ou 2:
   1. ~~Configuração~~ (VTO): **desabilitado** (não usamos protocolo VTO);
   2. **Ativar Conta / Conta Habilitado**: **marcar** (checkbox obrigatório);
   3. **Nome no Display** = **Nome de Usuário** = **Usuário de Autenticação**:
      `100`;
   4. **Nome de Registro** (Usuário de Registro): `100`;
   5. **Senha**: valor de `XPE_SIP_SECRET` (`secrets/dooria/app.env`);
   6. Servidor SIP — **IP do Servidor**: `192.168.18.254`; **Porta**: `5060`;
      **Tempo de Expiração**: `60`; **Habilitar Outbound**: `Desabilitado`
      (não basta deixar o IP em branco: se estiver habilitado, o REGISTER é
      desviado para o proxy).
   Aba **Conta > Avançado**:
   7. **Codecs de Áudio**: habilitar **PCMA e PCMU** (alaw/ulaw);
   8. **Codecs de Vídeo**: habilitar **H.264** (nosso endpoint permite h264);
   9. **Modo DTMF**: **SIP INFO** (ou **SIP INFO+RFC2833**).
   Por fim **Aplicar/Salvar** e reiniciar o device.

   Após configurar, rodar o script de diagnóstico:
   ```bash
   bash stacks/dooria/scripts/check-totem-sip.sh
   ```
   O script verifica: container, endpoint, contact registrado, porta 5060 UDP,
   alcance do totem e um **probe OPTIONS** (mostra o `User-Agent` do device). Se
   mostrar "Totem NÃO registrado", revisar a Conta SIP na UI do XPE.

   **DTMF de abertura (`*07` pedestre / `*08` garagem):** o device (ou o morador
   em chamada) envia o DTMF; o Asterisk **decodifica** e notifica o DoorIA. O
   wiring fica em `config/asterisk/features.conf`
   (`[applicationmap] door_pedestre/door_garagem → Gosub(dooria-features,*XX,1)`)
   + no contexto `dooria-totem` (`include => dooria-features` para discagem
   direta e `Set(__DYNAMIC_FEATURES=door_pedestre#door_garagem)` antes do `Dial`,
   propagando ao ramal do morador). Validado E2E (`*07`/`*08` na discagem direta
   e em chamada ativa → `dooria-features` → `/api/v1/calls/dtmf`). O XPE de
   fábrica costuma usar `*1`/`*2` (relé A/B) em **Interfonia > Acionamentos >
   DTMF** — alinhar o código no device (ou no dialplan) antes do teste real.

2. Preencher `CONDO_*` (identidade real). Credencial RTSP do XPE: **resolvida**
   (RTSP habilitado, portaria ativa em homolog — ver §Câmeras).
3. Totem **confirmado** como `192.168.18.98` (XPE 3115 IP; `.99` é o gravador
   Intelbras CFTV). Caminho RTSP e `GO2RTC_CAMERA_PORTARIA_URL` **resolvidos**.
4. Testar: registro SIP do totem; chamada totem→ramal; áudio bidirecional;
   DTMF `*07`/`*08` (abertura via relé — só após confirmar hardware/relé).
   O callback DTMF (Asterisk→DoorIA) é autenticado por
   `X-DOORIA-SHARED-SECRET` = `ASTERISK_AMI_SECRET` (incluído no patch 0002); o dialplan
   envia o header via `curl -H` e o `AST_SECRET` vem de `globals.conf` gerado
   pelo entrypoint. Validado E2E (`*07`/`*08` → `202` em modo simulado; sem
   header → `401`).
5. Web/API já opera em `NODE_ENV=production`/`DEPLOY_TARGET=production`
   (validado em 2026-12-26); faltam os itens físicos/hardware
   (`HARDWARE_MODE=real`, relé/SIP definitivos) e a validação de campo.

## Backup e restauração do banco

O data dir do Postgres (`/opt/docker/data/dooria/postgres/`) **não** é copiado
"em voo" (fica excluído dos backups). A fonte é o dump lógico consistente de
`scripts/db-snapshot.sh` (`pg_dump -Fc`, validado com `PGDMP`+`pg_restore -l`),
gravado em `/var/backups/dooria/` (retenção local 3), agendado pelo
`dooria-db-snapshot.timer` (05:33) e consumido pelo `backup-restic` (05:37).
Diagrama e units em `systemd/README.md`.

A retenção mantém os 3 dumps `dooria-YYYYMMDD-HHMMSS.dump` mais recentes por
mtime e preserva os backups manuais `dooria-pre-*.dump`. Em 2026-12-26 foi
corrigido um bug em que o `sort` lexicográfico apagava o dump recém-gerado
(`dooria-pre-*` ordenava depois de `dooria-YYYY...`); o `restore-test.sh`
validou Fase 1 e Fase 2 (21 relações) no mesmo dia.

```bash
systemctl start dooria-db-snapshot.service        # gera agora
ls -l /var/backups/dooria/                         # dooria-<ts>.dump
bash stacks/dooria/scripts/restore-test.sh         # prova que o dump restaura

# restore (ex.: para um banco vazio dooria_db):
docker exec -i dooria-postgres pg_restore -U dooria -d dooria_db --clean --if-exists \
  < /var/backups/dooria/dooria-<ts>.dump
```

## Reversão

```bash
cd /opt/docker
docker compose -f stacks/dooria/docker-compose.yml down -v   # -v remove o volume do banco
# remover portaria.home.arpa de data/pihole/dnsmasq/99-local.conf e
# data/pihole/config/pihole.toml, depois recarregar o DNS
git checkout main
```

`docker compose down` (sem `-v`) preserva o banco. Nenhum stack existente é afetado.
