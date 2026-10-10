# DoorIA — Runbook de go-live

Passo a passo para tirar o stack DoorIA da **homologação**
(`NODE_ENV=development`, `HARDWARE_MODE=simulated`) e colocá-lo em **produção**
(SIP real + relé físico). Cada passo indica a validação e o rollback.

- Host: `homelab` (`192.168.18.254`). Interfone: **XPE-3115-IP** `192.168.18.98`.
- Segredos: `/opt/docker/secrets/dooria/app.env` (600). **Nunca** versionar.
- Diagnóstico: `stacks/dooria/scripts/preflight.sh` (deve fechar **0 FAIL`) e
  `scripts/smoke-test.sh` (17/17).

> Ordem obrigatória: **1→2→3** (dados) → **4** (validação strict) → **5**
> (produção). O totem só registra depois da config física (Passo 1).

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
| Usuário (auth) | `xpe3115` (valor de `XPE_SIP_USERNAME`) |
| Senha | `XPE_SIP_SECRET` (de `secrets/dooria/app.env`) |
| Nome/Display | `totem-xpe` |

Hoje a porta `5060` do XPE está **fechada** (`preflight.sh` → WARN). Após
habilitar, validar do host:

```bash
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
docker exec dooria-asterisk asterisk -rx 'pjsip show contacts' | grep xpe3115
# esperado: 1 contato "Avail" apontando para 192.168.18.98:5060
```

> Snapshot 2026-10-09 (lado Asterisk pronto, aguardando o XPE): endpoints
> `101/102/201/totem-xpe` carregados, todos `Unavailable`, `pjsip show
> contacts` → `No objects found`. Web do XPE **não** expõe API estilo Dahua
> (`configManager.cgi` → 404); só `fcgi/do` com sessão — habilitação do SIP
> é manual pela UI web, sem atalho por API.

## Passo 2: credenciais e dados reais (segredos)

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
HARDWARE_MODE=real           # aciona o relé via HTTP (abaixo)
```

Aplicar e validar:

```bash
cd /opt/docker/stacks/dooria
docker compose up -d --force-recreate dooria-app
docker exec dooria-app wget -qO- http://127.0.0.1:3000/api/v1/health/live
docker exec dooria-app wget -qO- http://127.0.0.1:3000/api/v1/health/ready
bash scripts/smoke-test.sh         # 17/17 OK
```

`HARDWARE_MODE=real`: `RealHardwareAdapter` dispara
`http://${XPE_IP}/cgi-bin/relay.cgi?action=open&relay=1|2` (relay 1 = pedestre,
2 = garagem). Em `simulated` apenas registra no audit/log — **sem** acionar o
relé físico.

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
`172.28.0.0/24`, aplicada aos endpoints 101/102/201 e `totem-xpe`), para
rejeitar registro/INVITE externo **mesmo** que uma porta fosse exposta. A
origem permitida recebe `401` (desafio de auth); a não permitida é descartada
antes da autenticação. Coberto por `smoke-test.sh` (23/23).

**Promover a CRIT:** no go-live, mover os `dooria-*` de `CONTAINERS_WARN` para
`CONTAINERS_CRIT` em `monitoring/health-check.sh`.

## Passo 6: aceitação (fim a fim)

1. Registro SIP do totem: `pjsip show contacts` → `xpe3115` `Avail`.
2. Chamada totem → ramal (`101`/`102`/`201`, definidos no
   `asterisk-entrypoint.sh`) → **áudio bidirecional**. Para atender todas as
   unidades, ampliar a lista de ramais no entrypoint (hoje 3).
3. DTMF `*07` (pedestre) e `*08` (garagem) → abertura via relé (ver AUDIT/log).
4. `POST /api/v1/gates/<id>/trigger` e `/xpe/trigger-relay` → `202`.
5. Vídeo (se habilitado): stream no painel via go2rtc (WebRTC/MSE na LAN).
6. `preflight.sh` e `smoke-test.sh` sem FAIL; `SECURITY.md` coerente.
7. Backup restaurável: `bash scripts/restore-test.sh` → OK (Fase 1: esquema do
   dump armazenado confere; Fase 2: round-trip exato); confirmar que o dump
   diário está no restic (`05:33` → `05:37`).

## Rollback

```bash
# volta ao perfil homologação (sem tocar no banco)
cd /opt/docker/stacks/dooria
# editar secrets/dooria/app.env: NODE_ENV=development, DEPLOY_TARGET=homolog,
#                               HARDWARE_MODE=simulated
docker compose up -d --force-recreate dooria-app
```

Reversão completa da stack: `README.md` §Reversão. Backup do `pihole.toml` do
DNS em `/root/dooria-20261009/`; backup do compose pré-hardening em
`/root/dooria-capdrop-20261009/`.
