# DoorIA (Enlace-DoorIA) no Home Lab

Stack isolada do DoorIA: portaria autônoma (SIP/Asterisk + painel web + go2rtc),
integrada ao Home Lab sem `network_mode: host` e sem alterar stacks existentes.

- Fonte do build: `/opt/dooria` (clone pinado, commit `68c155a`).
- Branch: `feat/dooria-integration`.
- Auditoria: `/opt/reports/dooria-01-auditoria-fase1-3.md`.

## Serviços

| Container | Imagem (digest) | Rede | Portas no host | Papel |
|---|---|---|---|---|
| `dooria-postgres` | `postgres:16-alpine` | dooria-net | — | Banco (17 tabelas) |
| `dooria-app` | `dooria-app:homolog` (build) | dooria-net + proxy | — (Traefik) | Painel/API Node na 3000 |
| `dooria-asterisk` | `andrius/asterisk:20-alpine` | dooria-net | `5060/udp`, `10000-10100/udp`, `8089/tcp` | SIP/PJSIP + AMI 5038 |
| `dooria-go2rtc` | `alexxit/go2rtc:1.9.4` | dooria-net | `8555/tcp+udp` | RTSP→WebRTC |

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
`CONDO_NAME/TRADING_NAME/CNPJ/CITY/STATE/...` **preenchidos em homolog** (valores
do local a confirmar no go-live). Único pendente de env: `XPE_SIP_SECRET` na UI
do device (ver §Pendências).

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
bash stacks/dooria/scripts/smoke-test.sh        # 23 checagens funcionais (modo simulado)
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

- **`smoke-test.sh`** — login `super_admin`, 11 GETs autenticados, DTMF válido
  (`202`) e inválido (`400`), trigger de portão e relé (`202`), `401` sem auth,
  os checks de **ACL SIP** do Asterisk (4 endpoints + origem permitida/negada) e
  uma **guarda de regressão do wiring do DTMF** (`features.conf` registra
  `door_pedestre`/`door_garagem`; `dooria-totem` inclui `dooria-features` e seta
  `DYNAMIC_FEATURES`). Resultado na homologação: **27/27 OK**.
- **`preflight.sh`** — segredos (modo 600), 4 containers `healthy`, DNS +
  Traefik, `/health/ready` (dependências), PJSIP (`transport-udp`, ramal `100`),
  portas publicadas, **validador de produção em dry-run** (`docker run`
  efêmero, não sobe serviço), alcance do XPE (ping/RTSP/SIP), **detecção das
  câmeras do DoorIA** (RTSP/ONVIF, sem credenciais) e firewall.
  Resultado atual: **23 OK, 1 WARN, 0 FAIL**.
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

## Perfil atual: HOMOLOGAÇÃO

`NODE_ENV=development`, `DEPLOY_TARGET=homolog`, `HARDWARE_MODE=simulated`.
**Não** é go-live. O modo produção do DoorIA exige `CONDO_*` reais e falha no
bootstrap sem eles (`productionValidator`).

### Delta local em `/opt/dooria` (frontend + `server.ts`)

Para servir o build `dist/` sem o Vite dev server (o runner só tem `dist/`),
permitir o host do proxy e expor vídeo WebRTC real no painel:

- `SERVE_SPA=static` → usa `express.static(dist)` + fallback `index.html`.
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
  latência para clientes da LAN/celular. Login com rate limit (5 falhas/60s
  por IP+usuário → 429). `POST /auth/switch-role` bloqueado em **qualquer**
  `NODE_ENV=production` (não só `DEPLOY_TARGET=guarita`) — emite token de
  qualquer role sem autenticação, inaceitável em produção.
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

O delta está versionado como patches (aplicar **nesta ordem**):
`stacks/dooria/patches/0001-homelab-serve-spa-static.patch` (SPA estático) e
`stacks/dooria/patches/0002-homelab-webrtc-live-player.patch` (player WebRTC
real + rota de sinalização + `streamId`). O build context é o clone pinado
`/opt/dooria` (commit `68c155a`). Ao **re-clonar** `/opt/dooria`:

```bash
cd /opt/dooria
git checkout 68c155a            # pin exato do build
for p in /opt/docker/stacks/dooria/patches/000*.patch; do
  git apply --check "$p" && git apply "$p"
done
cd /opt/docker/stacks/dooria && docker compose build dooria-app && docker compose up -d dooria-app
```

> Para regenerar o patch 0002 após novos ajustes:
> `cd /opt/dooria && git diff -- server.ts src/types.ts src/App.tsx src/services/DatabaseRepository.ts src/components/WebRtcLivePlayer.tsx src/components/Header.tsx src/components/Sidebar.tsx src/components/AdminTopologyView.tsx src/components/CameraDiscoveryModule.tsx src/components/UnitManagementModule.tsx src/components/XpeIntercomSimulator.tsx src/components/PWAInstallButton.tsx src/components/DeviceManagementModule.tsx > /opt/docker/stacks/dooria/patches/0002-homelab-webrtc-live-player.patch`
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
usuário de teste `morador`/`morador123` (unidade `101`, `u-101`): listagem
retorna 4 câmeras para o morador e 5 para o admin. As 3 sociais nascem com
`status='offline'` (sem stream go2rtc real — overlay "SEM SINAL" na UI e 503
`CAMERA_OFFLINE` na rota `/webrtc`); ao instalar as ONVIF físicas, preencher
`GO2RTC_CAMERA_{GARAGEM,HALL,GOURMET}_URL` e voltar o status a `online`
(2026-10-13 — antes exibiam o gerador sintético falso no lugar de imagem real).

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
`cap_add` mínimas testadas: `dooria-postgres` → `CHOWN`/`DAC_OVERRIDE`/`FOWNER`/
`SETGID`/`SETUID` (entrypoint oficial); `dooria-asterisk` → `DAC_OVERRIDE`
(`/etc/asterisk` pertence ao uid 1000 e os `.conf` são gerados em runtime);
`dooria-app` e `dooria-go2rtc` → nenhuma. Nenhum container `privileged`/host-net.

Além disso: `read_only: true` em `dooria-postgres` (tmpfs `/run/postgresql` +
`/tmp`), `dooria-app` e `dooria-go2rtc` (tmpfs `/tmp`); limites de
memória/CPU (`mem_limit`/`cpus`) e `pids_limit` nos quatro (mitiga fork-bomb num
host já carregado). `dooria-app` roda como usuário **não-root** (`1000:1000`,
`node`) e `dooria-go2rtc` como `65534:65534` (`nobody`). O `dooria-asterisk`
**não** usa `read_only` nem `user` não-root: gera `pjsip.conf`/`manager.conf` em
`/etc/asterisk` no start (os estáticos são bind-mount `:ro`). Logs limitados a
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

## Pendências para go-live (intervenção física)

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

   **Estado atual:** o **stack SIP do device responde `200 OK` a OPTIONS em
   `5060/udp`** (probe do `preflight.sh`/`check-totem-sip.sh`) — porta e rede OK;
   o que falta é **habilitar a Conta SIP** na UI do device.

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
      **Tempo de Expiração**: `60`; **Outbound Proxy**: vazio.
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
   `X-DOORIA-SHARED-SECRET` = `ASTERISK_AMI_SECRET` (patch 0003); o dialplan
   envia o header via `curl -H` e o `AST_SECRET` vem de `globals.conf` gerado
   pelo entrypoint. Validado E2E (`*07`/`*08` → `202` em modo simulado; sem
   header → `401`).
5. Migrar para `NODE_ENV=production`/`DEPLOY_TARGET` real somente depois dos itens acima.

## Backup e restauração do banco

O data dir do Postgres (`/opt/docker/data/dooria/postgres/`) **não** é copiado
"em voo" (fica excluído dos backups). A fonte é o dump lógico consistente de
`scripts/db-snapshot.sh` (`pg_dump -Fc`, validado com `PGDMP`+`pg_restore -l`),
gravado em `/var/backups/dooria/` (retenção local 3), agendado pelo
`dooria-db-snapshot.timer` (05:33) e consumido pelo `backup-restic` (05:37).
Diagrama e units em `systemd/README.md`.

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
