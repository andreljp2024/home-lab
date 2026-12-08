# RouterOS 7 — cadastro, permissões e observação de 24 h

Runbook preparado em **2026-11-13** e executado no `RB-Sevila`; atualizado em
**2026-11-17** com o segundo e o terceiro RBs (`RB-Anjo` e `RB-SFO-Enlace`) e
em **2026-11-18** com a permissão de escrita controlada. Serve para os próximos
RBs.

- Roteador local: `192.168.18.1` (`RB-Sevila`, **hEX PoE**, RouterOS 7.24.5).
- Segundo RB: `168.181.252.86` (`RB-Anjo`, RB3011UiAS, RouterOS 7.25), acessível
  pela WAN do enlace; a origem vista pelo RB é `200.80.127.70/32` (NAT).
- Terceiro RB: `10.0.18.1` (`RB-SFO-Enlace`, RB3011UiAS, RouterOS 7.24.5),
  acessível pelo link; a origem vista pelo RB é `10.0.18.99/32` (NAT).
- Host/API: MikroDash em `192.168.18.254` (container `172.18.0.11`, saída para a
  LAN com NAT pelo host).
- Estado atual do app: `routers.json` com **RB-Sevila** (ativo), **RB-Anjo** e
  **RB-SFO-Enlace** (secundários com leitura+escrita), `/healthz` **200**.
- Pré-flight original (2026-11-13): `192.168.18.1` respondia em `22/tcp` e
  `8291/tcp`; `8729/tcp` recusava (API-SSL desabilitada) — daí o passo 1.
  Hoje `8729` está aberta e restrita por RB.

> **Não apague `/data/routers.json` com o app rodando.** Um arquivo presente
> (mesmo `[]`) impede o seed legado de criar “My Router” em `192.168.88.1` e
> derrubar o `/healthz` para 503. Substitua o conteúdo apenas cadastrando o RB
> pela UI/API.

## 0. Antes de tocar no roteador

```bash
# baseline do banco e do estado
/opt/docker/scripts/mikrodash-db-snapshot.sh
docker exec mikrodash wget -qO- http://127.0.0.1:3081/healthz
ls -l /opt/docker/data/management/mikrodash/routers.json   # deve ser 600 e conter os RBs
```

Guarde o snapshot recém-criado em `/var/backups/mikrodash` como ponto de
retorno. O restic diário já cobre esse diretório e o `.secret`.

## 1. RouterOS — usuário dedicado e API-SSL

Executar **uma única vez**, com a conta de administração (WinBox ou SSH). Troque
`TROCAR` por uma senha longa e exclusiva; ela será usada apenas no MikroDash.

```routeros
/user group add name=mikrodash-manage policy=read,write,api,test comment="MikroDash monitoramento e alteracao"
/user add name=mikrodash group=mikrodash-manage password="TROCAR" address=192.168.18.254/32

/ip service disable telnet,ftp,www,api
/ip service set api-ssl disabled=no port=8729
```

No `RB-Anjo`, troque `192.168.18.254/32` por
`200.80.127.70/32,179.51.177.149/32` (WAN antiga e atual); no
`RB-SFO-Enlace`, por `10.0.18.99/32`. Em ambos, restrinja também
`available-from` no serviço `api-ssl`.

Conferências (somente leitura):

```routeros
/user print detail where name=mikrodash
/ip service print detail
```

Esperado: grupo com `read,write,api,test`, mas sem `policy`, `ftp`, `reboot` ou
`sensitive`; usuário restrito a `192.168.18.254/32`; `api-ssl` habilitada em
`8729`; `telnet`, `ftp`, `www` e `api` (8728) desabilitadas. **Não desabilite
`ssh` nem `winbox`.**

Opcional (defesa em profundidade): além do `address=` no usuário, restringir o
próprio serviço com `/ip service set api-ssl address=192.168.18.254/32`. Se o
RouterOS recusar o parâmetro, mantenha apenas a restrição no usuário — foi a
decisão do README/ADR-031.

Não habilitar escrita/FTP nesta fase: o backup de configuração RouterOS fica
fora do escopo inicial.

## 2. Certificado

O RouterOS gera um certificado autoassinado para a API-SSL. No cadastro:

- marcar **TLS** e usar porta `8729`;
- marcar **“Allow self-signed cert”** (`tlsInsecure`) **somente para este
  dispositivo** — não usar `ROUTER_TLS_INSECURE` global;
- se a UI oferecer o fluxo de confiança de certificado, aceitar a impressão do
  certificado apresentado e conferir que ele não mudou depois.

Se o teste falhar com erro de TLS, primeiro confirme que `8729` está aberto e
que o certificado é o do RB; não desative TLS.

## 3. Cadastro no MikroDash

Caminho principal (UI, `https://mikrodash.home.arpa`): **Adicionar roteador** e
preencher:

| Campo | Valor |
|---|---|
| Nome/rótulo | `RB3011-borda` (ou o padrão do inventário) |
| Host | `192.168.18.1` |
| Porta | `8729` |
| TLS | ligado |
| Allow self-signed cert | ligado (apenas este RB) |
| Usuário | `mikrodash` |
| Senha | a definida no passo 1 |
| Interface padrão | `ether1` (ajustar se o uplink for outro) |
| Ping target | `1.1.1.1` (padrão) |

Clique em **Test connection** — deve retornar o modelo/board do RB — e só então
em **Salvar**. O teste é obrigatório: o botão de salvar fica bloqueado até
passar.

### 3.1 Ativar o RB (obrigatório)

Salvar não basta: enquanto o RB não estiver ativo, `/api/routers` mostra
`activeId` vazio e o `/healthz` responde **503**, mesmo com a sessão conectada
(`[session] ... connected` no log). Na UI, marque o dispositivo como primário
(checkbox de dispositivo primário no modal); por API:

```bash
curl -sk --resolve mikrodash.home.arpa:443:127.0.0.1 -b "$J" -X POST \
  https://mikrodash.home.arpa/api/routers/<ID>/activate
# → {"ok":true,"switching":true}
```

Aguarde alguns segundos e confirme `/healthz` **200** e um `activeId`
preenchido. Esse passo foi validado no primeiro cadastro (2026-11-13).

Alternativa por API (mesmo efeito; evita copiar a senha para o histórico):

```bash
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
U=$(grep '^username=' /opt/docker/secrets/mikrodash/admin.txt | cut -d= -f2-)
P=$(grep '^password=' /opt/docker/secrets/mikrodash/admin.txt | cut -d= -f2-)
J=$(mktemp); trap 'rm -f "$J" /tmp/rb.json' EXIT
curl -sk --resolve mikrodash.home.arpa:443:127.0.0.1 -c "$J" \
  -H 'Content-Type: application/json' \
  -d "$(python3 -c 'import json,sys;print(json.dumps({"username":sys.argv[1],"password":sys.argv[2]}))' "$U" "$P")" \
  https://mikrodash.home.arpa/api/auth/login >/dev/null
read -rsp 'Senha do usuário mikrodash: ' RBPASS; echo
python3 - "$RBPASS" > /tmp/rb.json <<'PY'
import json,sys
print(json.dumps({
  "label": "RB3011-borda",
  "host": "192.168.18.1",
  "port": 8729,
  "username": "mikrodash",
  "password": sys.argv[1],
  "defaultIf": "ether1",
  "pingTarget": "1.1.1.1",
  "tls": True,
  "tlsInsecure": True,
}))
PY
chmod 600 /tmp/rb.json
curl -sk --resolve mikrodash.home.arpa:443:127.0.0.1 -b "$J" \
  -H 'Content-Type: application/json' --data @/tmp/rb.json \
  https://mikrodash.home.arpa/api/routers/test
curl -sk --resolve mikrodash.home.arpa:443:127.0.0.1 -b "$J" \
  -H 'Content-Type: application/json' --data @/tmp/rb.json \
  https://mikrodash.home.arpa/api/routers
```

Não use a conta `andreljp`/admin do RB e não reutilize a senha do painel.

## 4. Validação imediata (T+0 a T+15 min)

```bash
# healthz e rotas
docker exec mikrodash wget -qO- http://127.0.0.1:3081/healthz
docker exec mikrodash sh -c 'cat /data/routers.json'   # 1 entrada, sem segredos
docker logs --since 15m mikrodash | grep -E '\[session\]|\[auth\]|error'

# sessão real do app (cookie)
U=$(grep '^username=' /opt/docker/secrets/mikrodash/admin.txt | cut -d= -f2-)
P=$(grep '^password=' /opt/docker/secrets/mikrodash/admin.txt | cut -d= -f2-)
J=$(mktemp)
curl -sk --resolve mikrodash.home.arpa:443:127.0.0.1 -c "$J" \
  -H 'Content-Type: application/json' \
  -d "$(python3 -c 'import json,sys;print(json.dumps({"username":sys.argv[1],"password":sys.argv[2]}))' "$U" "$P")" \
  https://mikrodash.home.arpa/api/auth/login >/dev/null
curl -sk --resolve mikrodash.home.arpa:443:127.0.0.1 -b "$J" \
  https://mikrodash.home.arpa/api/routers
rm -f "$J"
```

Checklist:

- [ ] `/healthz` continua **200** (se virar 503, veja §3.1/§7);
- [ ] `/api/routers` lista 1 RB com `activeId` preenchido e sem `disabled`;
- [ ] UI mostra CPU, memória, interfaces, tráfego e temperatura do RB;
- [ ] logs sem `error`/`panic` e com sessão estabelecida;
- [ ] Uptime Kuma monitor 14 segue `200 - OK`;
- [ ] `docker stats mikrodash` estável (baseline ~0,02–0,3% CPU, 40–65 MiB);
- [ ] nenhum novo WARN no `health-current.txt` atribuível ao MikroDash.

## 5. Observação de 24 h

Coletor somente-leitura:

```bash
/opt/docker/scripts/mikrodash-observe-24h.sh
```

Ele grava em `/opt/reports/mikrodash-observe-<data-hora>/`:

- `samples.csv` — a cada 5 min: HTTP do `/healthz`, estado/health/restarts do
  container, CPU, memória, nº de rotas e linhas de erro no log;
- `run.log` — progresso;
- `summary.txt` — veredito ao final.

Para rodar em segundo plano (o processo **não** sobrevive a reboot):

```bash
setsid nohup /opt/docker/scripts/mikrodash-observe-24h.sh \
  >/var/log/mikrodash-observe-24h.out 2>&1 < /dev/null &
```

Acompanhamento: `tail -f /var/log/mikrodash-observe-24h.out` e, ao final,
`cat /opt/reports/mikrodash-observe-*/summary.txt`. Sem systemd/timer
permanente — é uma observação pontual.

Checkpoints manuais (além do coletor):

| Momento | O que conferir |
|---|---|
| T+15 min | validação do §4; CPU/RAM do app e do RB |
| T+1 h | `/healthz` sem oscilação; sem restart; log limpo; Kuma verde |
| T+6 h | memória sem crescimento monotônico; load do host não piorou |
| T+24 h | `summary.txt` = OK; snapshot manual; revisar `health-current.txt` |

Critérios de sucesso: **todas** as amostras com `/healthz` 200, 0 restarts,
nenhum `error`/`panic` novo, memória estável e UI responsiva. Qualquer 503,
restart, vazamento de memória ou erro de TLS interrompe a observação e vira
investigação antes de cadastrar o próximo RB.

No RouterOS, ao final, conferir `/system/resource/print` (CPU/RAM),
`/interface/print` (sem flap) e `/log/print topics=system,error`.

## 6. Depois de 24 h

- Rodar `/opt/docker/scripts/mikrodash-db-snapshot.sh` e confirmar o snapshot;
- registrar o resultado no `CHANGELOG.md` e atualizar a pendência do README;
- só então avaliar o próximo RB, mantendo o mesmo usuário dedicado e a
  restrição por endereço.

## 8. Segundo RB — RB-Anjo (executado em 2026-11-17)

O `RB-Anjo` foi cadastrado como **secundário**; o `RB-Sevila` continua ativo.

- `RB-Anjo` em `168.181.252.86:8729` (RB3011UiAS, RouterOS 7.25), com
  `defaultIf=vlan203_Link-86` e `tlsInsecure=true`.
- Grupo `mikrodash-manage` (`read,write,api,test`; migrado de
  `mikrodash-read` em 2026-11-18) e usuário `mikrodash` restrito a
  `200.80.127.70/32,179.51.177.149/32`; `api-ssl` com certificado
  `mikrodash-api` e `available-from` para as duas origens.
- Certificado RSA 2048/SHA-256, válido até 2036-11-14; fingerprint SHA-256
  `E6:D4:0C:81:AD:AA:89:9C:9E:58:5E:CD:0B:EF:74:EA:01:D0:F8:A1:FC:9D:D2:CE:51:F4:1D:5D:14:E7:B2:B1`.
- Teste no MikroDash: `{"boardName":"RB3011UiAS","ok":true}`; RB salvo com id
  `a85efad3-8c75-4a2a-bd85-e39f615c5835`, sem ativá-lo.
- Validação: `[session] RB-Anjo (RB3011UiAS) connected`, `/healthz` 200,
  `activeId` ainda `e32115a2-bac6-4719-a911-dde95b6cd852` (RB-Sevila), Kuma
  id 14 em `200 - OK` e memória ~78,6 MiB com os dois RBs.
- Observação de 2 RBs iniciada às 18:53 em
  `/opt/reports/mikrodash-observe-20261117-185319/`; foi interrompida ao
  cadastrar o RB-SFO e substituída pela observação de 3 RBs em `191027`.

Rollback do RB-Anjo: removê-lo/desabilitá-lo na UI e, no RouterOS,
`/user set [find name=mikrodash] group=mikrodash-read` (ou
`/user remove [find name=mikrodash]`), `/user group remove mikrodash-manage`,
`/ip service set api-ssl disabled=yes` e `/certificate remove mikrodash-api`.
A API-SSL estava habilitada sem certificado e aberta antes do cadastro; não
voltar a esse estado.

## 7. Falhas comuns e rollback

| Sintoma | Causa provável | Ação |
|---|---|---|
| Teste: connection refused | `api-ssl` desligada ou porta errada | §1; confirmar `8729` |
| Teste: timeout | firewall do RB ou `address=` errado | conferir `192.168.18.254/32` e regras de input |
| Erro de certificado | autoassinado sem `tlsInsecure` | marcar “Allow self-signed” só neste RB |
| Login OK, sem dados | política `read` insuficiente | conferir `policy=read,write,api,test` |
| `/healthz` 503 após cadastrar | RB inacessível; `/healthz` reflete a sessão | corrigir acesso; se necessário desabilitar o RB na UI |
| App degradado | regressão do RB/credencial | desabilitar o RB na UI; se não responder, parar o container e restaurar `routers.json` do snapshot/restic |

Rollback completo do cadastro: remover/desabilitar o RB pela UI (não editar o
SQLite à mão). Para retirar a escrita sem remover o monitoramento:
`/user set [find name=mikrodash] group=mikrodash-read`; o grupo
`mikrodash-manage` pode ser removido. O usuário `mikrodash` também pode ser
removido (`/user remove [find name=mikrodash]`) se não for mais usado. Nada
disso reinicia containers.

## 9. Terceiro RB — RB-SFO-Enlace (executado em 2026-11-17)

O `RB-SFO-Enlace` foi cadastrado como **secundário**; o `RB-Sevila` continua ativo.

- `RB-SFO-Enlace` em `10.0.18.1:8729` (RB3011UiAS, RouterOS 7.24.5), também
  acessível em `10.10.0.1`; `defaultIf=bridge65-LinkSFO` e `tlsInsecure=true`.
- O usuário `mikrodash` foi criado inicialmente como `full` pelo proprietário e
  usado para o setup; em seguida foi movido para `mikrodash-read`
  (`read,api,test`) e, em 2026-11-18, para `mikrodash-manage`
  (`read,write,api,test`), restrito a `10.0.18.99/32`. A origem é o NAT do
  enlace, não o IP da LAN.
- Chave do host adicionada ao usuário `andreljp` para acesso de emergência:
  `/user ssh-keys add user=andreljp key="ssh-ed25519 … root@homelab->routeros"`;
  login por chave em `10.0.18.1:2222` validado. Revalidado em 2026-11-17 via
  LAN (`10.0.18.1:2222`) e ZeroTier (`10.87.66.15:2222`); o IP público
  `200.80.127.70:2222` segue fechado. O `ssh` do `mikrodash` continua
  desabilitado pela política (sem `ssh`).
- Certificado `mikrodash-api` (RSA 2048/SHA-256, válido até 2036-11-14;
  fingerprint SHA-256
  `9D:55:C4:C1:9D:0B:EA:27:0C:F5:71:CF:59:97:6A:2B:0A:97:5F:CA:48:3E:FD:85:5E:EB:C7:CC:C6:20:69:9B`)
  e `api-ssl` habilitada em `8729` com `available-from=10.0.18.99/32`.
- Teste no MikroDash: `{"boardName":"RB3011UiAS","ok":true}`; RB salvo com id
  `b69616ba-09ce-46b2-afef-53d468e0de10`, sem ativá-lo.
- Validação: `[session] RB-SFO-Enlace (RB3011UiAS) connected`, `/healthz` 200,
  `activeId` ainda `e32115a2-bac6-4719-a911-dde95b6cd852` (RB-Sevila), Kuma
  id 14 em `200 - OK`; com 3 RBs o consumo ficou em ~85,4 MiB.
- Observação de 3 RBs iniciada às 19:10 em
  `/opt/reports/mikrodash-observe-20261117-191027/` (5 min; 3 rotas). Série
  encerrada em 2026-11-18 03:44 para validar o novo RBAC: 102 amostras, 0
  não-200, WARN por 1 erro de conectividade, sem restart contabilizado.
- Nova observação de 24 h após a mudança de RBAC em
  `/opt/reports/mikrodash-observe-20261118-034412/` (5 min; 3 rotas).
- Backups: `mikrodash-20261117-191048.db` e restic `26c12421`.

Rollback do RB-SFO: remover/desabilitar o RB na UI; no RouterOS, com a chave
`andreljp`, devolver o usuário ao grupo `mikrodash-read` ou remover
usuário/grupo/certificado, e desabilitar `api-ssl`. Não restaurar o estado
anterior com `mikrodash` `full` sem restrição e API-SSL desabilitada.
