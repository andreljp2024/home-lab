# DoorIA — Runbook de go-live físico

O perfil web/API já opera em **produção** (`NODE_ENV=production`,
`DEPLOY_TARGET=production`, validado em 2026-12-26), com painel público em
`https://sevilla.ai.slz.br`; `HARDWARE_MODE=simulated`. Este runbook cobre os
passos restantes para o **go-live físico** (SIP real + relé físico) e a
mudança para `HARDWARE_MODE=real`. Cada passo indica a validação e o rollback.

- Host: `homelab` (`192.168.18.254`). Interfone: **XPE-3115-IP** `192.168.18.98`.
- Segredos: `/opt/docker/secrets/dooria/app.env` (600). **Nunca** versionar.
- Diagnóstico: `stacks/dooria/scripts/preflight.sh` (deve fechar **0 FAIL`) e
  `scripts/smoke-test.sh` (26 OK + 1 SKIP).

> Ordem obrigatória para o go-live físico: **1→2→3** (dados) → **4** (validação
> strict) → **5** (hardware real). O perfil web já opera em produção; o totem
> só registra depois da config física (Passo 1).

---

## 0. Pré-requisitos (bloqueios)

| Item | Onde | Necessário para |
|------|------|-----------------|
| Acesso à UI do XPE-3115-IP (`192.168.18.98`, admin) | rede LAN | habilitar SIP/RTSP |
| Dados reais do condomínio | operador | `CONDO_*` |
| Senha RTSP do interfone | UI do XPE | vídeo da portaria |
| Autorização para `HARDWARE_MODE=real` (aciona o relé físico) | operador | abertura real de porta |

Nada aqui deve ser inventado/estimado (regra do repositório).

## Passo 1 — SIP no XPE-3115-IP (físico)

Na UI web do interfone (`http://192.168.18.98`), habilitar **SIP** e configurar o
registro do ramal do totem:

| Campo | Valor |
|-------|-------|
| Servidor/Proxy SIP | `192.168.18.254` |
| Porta | `5060` (UDP) |
| Usuário (auth) | `100` (valor de `XPE_SIP_USERNAME`) |
| Senha | `XPE_SIP_SECRET` (de `secrets/dooria/app.env`) |
| Nome/Display | `100` (livre; o registro/endpoint é `100`) |

> **Atenção (causa raiz já identificada):** a conta SIP do XPE pode estar
> habilitada e ainda assim falhar com **"Falha no registro"** se o
> **Outbound Proxy** estiver ativo. No device desta instalação ele apontava
> para `10.10.0.91:5066`; com o Outbound Proxy **desabilitado**, o registro
> direto em `192.168.18.254:5060/UDP` passou a funcionar. Deixe **Habilitar
> Outbound = Desabilitado** (os campos de IP/porta podem permanecer, mas não
> são usados).

Status validado em **2026-11-03**: conta SIP 1 registrada, `pjsip show
contacts` → `Contact: 100/sip:100@192.168.18.98:5062 Avail`. Validar do host:

```bash
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
docker exec dooria-asterisk asterisk -rx 'pjsip show contacts'
docker exec dooria-asterisk asterisk -rx 'pjsip show endpoint 100'
bash stacks/dooria/scripts/check-totem-sip.sh
# esperado: Contact 100 Avail; check-totem-sip.sh sem warnings
# (o endpoint do totem tem o MESMO nome do usuario SIP: XPE_SIP_USERNAME=100,
#  nao "totem-xpe"/"xpe3115" — ver nota no asterisk-entrypoint.sh)
```

> O XPE **não** expõe API estilo Dahua (`configManager.cgi` → 404); só
> `fcgi/do` com sessão — a configuração do SIP é manual pela UI web, sem
> atalho por API.

## Passo 2: credenciais e dados reais (segredos)

O login da UI usa **usuário + senha** contra `system_users` (`POST /api/v1/auth/login`).
Os atalhos de demonstração só aparecem fora de produção estrita; em produção o
frontend os oculta via `GET /api/v1/auth/options` e o servidor bloqueia
`/auth/switch-role` com 403.

Editar `/opt/docker/secrets/dooria/app.env` (nunca versionar):

| Variável | Ação |
|----------|------|
| `XPE_RTSP_PASSWORD` | ✅ preenchida (2026-10-09; RTSP validado fim-a-fim) |
| `CONDO_NAME`/`TRADING_NAME` | razão social / nome fantasia |
| `CONDO_CNPJ` | **14 dígitos válidos** (obrigatório no strict) |
| `CONDO_ADDRESS`/`NUMBER`/`DISTRICT`/`CITY` | endereço |
| `CONDO_STATE` | **UF com 2 letras** (ex.: `SP`, `MA`) |
| `CONDO_ZIP` | CEP (`00000-000`) |
| `CONDO_PHONE` | telefone do condomínio |
| `INITIAL_ADMIN_USER` | usuário do super_admin inicial (padrão `admin`) |
| `INITIAL_ADMIN_PASSWORD` | senha do super_admin inicial (**usada no login por credenciais da UI**; manter sincronizada com o hash `scrypt` em `system_users`) |
| `INITIAL_ADMIN_EMAIL` | e-mail do super_admin (não pode ser placeholder) |

Vídeo do interfone no painel. O caminho RTSP do XPE já foi **resolvido**
(2026-10-09): o device ignora o path, então `rtsp://admin:<senha>@192.168.18.98:554/`
(H.264 + PCMU). Para re-detectar/confirmar (o detector resolve o caminho e imprime
`GO2RTC_CAMERA_PORTARIA_URL` quando `XPE_RTSP_PASSWORD` está preenchida):

```bash
bash /opt/docker/stacks/dooria/scripts/detect-cameras.sh --fast
# 2026-10-09: totem = XPE 3115 IP em .98 (web /fcgi/do?id=1 -> "XPE 3115 IP";
# 'Easy Rtsp 1.0'; RTSP 401 Basic). O .99 e o gravador Intelbras CFTV (Dahua
# 37777), nao o totem. Path valido: / (qualquer path autenticado serve).
```

Config canônica (nomes do upstream) em `secrets/dooria/app.env`; regenere o gateway:

```bash
CAMERA_PORTARIA_ENABLED=true
GO2RTC_CAMERA_PORTARIA_URL=rtsp://<user>:<senha>@<ip>:554/<caminho>
# aplicar:
bash /opt/docker/stacks/dooria/scripts/gen-go2rtc-config.sh
docker compose -f /opt/docker/stacks/dooria/docker-compose.yml up -d dooria-go2rtc
docker exec dooria-go2rtc wget -qO- http://127.0.0.1:1984/api/streams
# midia fim-a-fim (deve gerar um JPEG):
docker exec dooria-go2rtc wget -qO /tmp/f.jpg \
  "http://127.0.0.1:1984/api/frame.jpeg?src=camera_portaria"
```

A URL RTSP embute as credenciais (`XPE_RTSP_USERNAME`/`XPE_RTSP_PASSWORD` do
arquivo de segredos; a senha do XPE precisa de `@` → `%40` na URL) — **nunca**
versionar a URL com a senha real. O `gen-go2rtc-config.sh` escreve o runtime em
`secrets/dooria/go2rtc.yaml` (fora do Git) e falha rápido se a câmera estiver
habilitada sem URL válida.

## Passo 3: validar configuração (dry-run, sem subir produção)

```bash
bash /opt/docker/stacks/dooria/scripts/preflight.sh
# esperado: "validador de producao aprovado" e RESULTADO sem FAIL
```

O `preflight` roda o `productionValidator` em um container **efêmero**
(`docker run`, sem servir tráfego nem tocar o banco da stack). Enquanto
`CONDO_CNPJ`/`CONDO_STATE` estiverem inválidos, aparecem:

```
-> [CRÍTICO] CONDO_CNPJ deve conter 14 dígitos válidos.
-> [CRÍTICO] CONDO_STATE deve ser a sigla da UF (ex: SP, MA, RJ).
```

## Passo 4: migrar para produção (homologação → real)

Só após o Passo 3 sem FAIL e o XPE registrado. Ajustar em
`secrets/dooria/app.env`:

```
NODE_ENV=production
DEPLOY_TARGET=guarita        # ou o alvo real combinado
HARDWARE_MODE=real           # abertura via Asterisk AMI PlayDTMF (*07/*08; abaixo)
TRIGGER_METHOD=ami            # valor deste repo; http_cgi é REJEITADO com guarita
```

Aplicar e validar:

```bash
cd /opt/docker/stacks/dooria
docker compose up -d --force-recreate dooria-app
docker exec dooria-app wget -qO- http://127.0.0.1:3000/api/v1/health/live
docker exec dooria-app wget -qO- http://127.0.0.1:3000/api/v1/health/ready
bash scripts/smoke-test.sh         # 26 OK + 1 SKIP
```

`HARDWARE_MODE=real` — mecanismo canônico homologado: `RealHardwareAdapter` →
`AsteriskAMI` → **AMI `PlayDTMF`** injetando `*07` (pedestre) ou `*08` (garagem)
no **canal PJSIP ativo da chamada do XPE** (resolvido/validado dinamicamente;
se houver ambiguidade — mais de um canal XPE — o envio é **recusado** por
segurança). O relé físico abre no próprio interfone ao receber o DTMF.
O caminho HTTP CGI (`HttpCgiRelayDriver`, `http://${XPE_IP}/cgi-bin/relay.cgi
?action=open&relay=1|2`) só roda com `TRIGGER_METHOD=http_cgi` **fora** do alvo
`guarita`, e o `productionValidator` **rejeita** essa combinação em guarita. Em
`simulated` apenas registra no audit/log — **sem** acionar o relé físico.

## Passo 5: firewall

Postura de produção definida no **ADR-028** (`ARCHITECTURE-DECISIONS.md`):
**LAN-only, sem exposição à WAN**. Na configuração atual o `DOCKER-USER` faz
`RETURN` para `192.168.18.0/24` e descarta o resto (`NEW` vinda da NIC): as
portas do DoorIA (SIP/RTP/WSS/WebRTC) são alcançáveis **somente da LAN** — não
há mudança de firewall necessária para uso local, e **não** se faz NAT/forward
na WAN. Expor outra sub-rede ou a WAN exigiria novo ADR.

Verificação no go-live (ver ADR-028):

```bash
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
iptables -S INPUT | grep '^-P'      # -P INPUT DROP
iptables -S DOCKER-USER             # RETURN LAN + DROP NEW + RETURN
# de FORA da LAN (ex.: hotspot): nada deve responder
nc -vzu <ip-publico> 5060 ; nc -vzu <ip-publico> 8555   # timeout/recusa
# na LAN: transports ativos
docker exec dooria-asterisk asterisk -rx 'pjsip show transports'
```

**Defense-in-depth (ADR-028, item 4 — implementado em 2026-10-09):** ACL de
rede no próprio Asterisk (`[acl-dooria-lan]` no `pjsip.conf` gerado:
`deny 0.0.0.0/0`, `permit` de `127.0.0.1`, `192.168.18.0/24` e
`172.28.0.0/24`, aplicada aos endpoints `100/101/102/201`), para
rejeitar registro/INVITE externo **mesmo** que uma porta fosse exposta. A
origem permitida recebe `401` (desafio de auth); a não permitida é descartada
antes da autenticação. Coberto por `smoke-test.sh` (26 OK + 1 SKIP).

**Promover a CRIT:** no go-live, mover os `dooria-*` de `CONTAINERS_WARN` para
`CONTAINERS_CRIT` em `monitoring/health-check.sh`.

## Passo 6: aceitação (fim a fim)

Checklist de campo para imprimir/executar no totem e portão:
[`FIELD-CHECKLIST.md`](FIELD-CHECKLIST.md).

0. Login na UI com `INITIAL_ADMIN_USER`/`INITIAL_ADMIN_PASSWORD` → `/auth/me` 200;
   logout → `/auth/me` 401 (token revogado); atalhos demo ausentes.
1. Registro SIP do totem: `pjsip show contacts` → endpoint/aor `100` `Avail`
   (nome = `XPE_SIP_USERNAME`, **não** `xpe3115`).
2. Chamada totem → ramal (`101`/`102`/`201`, definidos no
   `asterisk-entrypoint.sh`) → **áudio bidirecional em softphone SIP real**
   registrado no ramal. O modal “WebPhone” do painel é demonstrativo e não
   transporta áudio. Para atender todas as unidades, ampliar a lista de ramais
   no entrypoint (hoje 3).
3. DTMF `*07` (pedestre) e `*08` (garagem) **→ abertura via AMI `PlayDTMF`**
   (canônica; ver Passo 4). A via inversa — DTMF recebido pelo Asterisk durante
   a chamada (`features.conf` `[applicationmap]` + `DYNAMIC_FEATURES` em
   `dooria-totem`, ligado em 2026-10-14) — notifica o DoorIA via
   `POST /api/v1/calls/dtmf`; ambas coexistem. Ver AUDIT/log do `dooria-app`.
4. `POST /api/v1/gates/<id>/trigger` e `/xpe/trigger-relay` → `202`.
5. Vídeo (se habilitado): stream no painel via go2rtc (WebRTC/MSE na LAN).
6. `preflight.sh` e `smoke-test.sh` sem FAIL; `SECURITY.md` coerente.
7. Backup restaurável: `bash scripts/restore-test.sh` → OK (Fase 1: esquema do
   dump armazenado confere; Fase 2: round-trip exato); confirmar que o dump
   diário está no restic (`05:33` → `05:37`).

## Rollback

```bash
# NÃO reverter para development com o painel exposto na WAN (ADR-034).
# Para rollback físico mantendo o perfil de produção web:
cd /opt/docker/stacks/dooria
# editar secrets/dooria/app.env: HARDWARE_MODE=simulated
docker compose up -d --force-recreate dooria-app
```

Reversão completa da stack: `README.md` §Reversão. Backup do `pihole.toml` do
DNS em `/root/dooria-20261009/`; backup do compose pré-hardening em
`/root/dooria-capdrop-20261009/`.
