# MikroDash

Monitoramento e gestão de roteadores MikroTik RouterOS 7, incorporado ao
HomeLab em 2026-11-13. O escopo inicial é de até **10 RB/RouterOS 7**.

## Arquitetura

| Item | Valor |
|---|---|
| Imagem | `ghcr.io/secops-7/mikrodash:0.8.82@sha256:e67f3e33b5f9980773b5fba212f28b4effd900fd67ccb5a577754e9c2a0b7097` |
| Container | `mikrodash` |
| Porta interna | `3081/tcp` (nenhuma porta publicada no host) |
| Rede | `proxy` (externa) |
| Dados | `/opt/docker/data/management/mikrodash` → `/data` |
| URL | `https://mikrodash.home.arpa` (via Traefik) |
| TLS | certificado local `home.arpa` (`*.home.arpa`) |
| Banco | SQLite nativo em `/data/mikrodash.db` |
| Backups | `/var/backups/mikrodash` + restic |
| ZTP | desligado; `13231/udp` não publicado |

O acesso é **somente pela LAN e pela VPN**, através do Traefik. Não há exposição
WAN, porta de administração publicada nem `docker.sock`.

## Segurança

- O container roda com `cap_drop: ALL`, `no-new-privileges:true`, rootfs
  **read-only**, `/tmp` em `tmpfs` e usuário **`65534:65534`** (nobody), sem
  portas publicadas. `/data` é o único bind gravável e pertence a
  `65534:65534` (700); não montar em `777`.
- Testado em 2026-11-13 com rootfs read-only + non-root: `/healthz` 200,
  login 200 e escrita do SQLite OK. Revalidar esses três pontos a cada upgrade
  de imagem.
- `FORCE_HTTPS=true`: o cookie de sessão é `Secure`; login HTTP direto não é
  aceito. O `/healthz` continua acessível em loopback para o healthcheck.
- `MIKRODASH_ORIGINS=mikrodash.home.arpa` protege o handshake WebSocket atrás do
  proxy. `MIKRODASH_TRUSTED_PROXIES=172.18.0.0/16` faz o rate-limit e a
  auditoria enxergarem o cliente real.
- A autenticação local (`authMode=modern`) é obrigatória. O primeiro acesso usa
  um código de setup impresso no log; conclua o setup imediatamente.
- O `/data/.secret` cifra credenciais em repouso. Ele é crítico: sem ele, as
  senhas RouterOS salvas não podem ser recuperadas. Nunca versionar.
- Não habilitar ZTP, não publicar `13231/udp` e não expor o painel na internet.
- O usuário RouterOS deve ser dedicado, com `read,api,test` na primeira fase, e
  a API-SSL (`8729/tcp`) deve aceitar somente as origens do MikroDash:
  `192.168.18.254/32` no RB-Sevila,
  `200.80.127.70/32,179.51.177.149/32` no RB-Anjo e `10.0.18.99/32` no
  RB-SFO (origens NAT dos enlaces). Não usar a conta principal de
  administração.

## Primeiro acesso

O setup inicial já foi concluído em **2026-11-13**: usuário `admin`, senha
em `/opt/docker/secrets/mikrodash/admin.txt` (600; duas linhas, `username=` e
`password=`), `authMode=modern`, `firstRun=false`. A senha aleatória do setup
foi **redefinida pelo proprietário em 2026-11-13** via
`POST /api/account/password` (5 sessões revogadas no mesmo ato); o arquivo de
segredos foi atualizado na mesma data. O código de setup impresso no log
inicial não deve ser reutilizado.

Para trocar a senha novamente, autentique em `/api/auth/login` e envie
`{"currentPassword":"…","newPassword":"…"}` para `/api/account/password`;
atualize o `admin.txt` (600) na mesma janela e registre no `CHANGELOG.md`.

```bash
docker logs mikrodash --since 5m
docker exec mikrodash wget -qO- http://127.0.0.1:3081/healthz
```

Se o setup for refeito do zero, use o código do log e conclua imediatamente;
não prossiga com autenticação desligada.

## Cadastro de RouterOS 7

Runbook detalhado (pré-flight, certificado, validação imediata, observação de
24 h e rollback): `ROUTEROS-FIRST-RB.md`. Coletor da observação:
`/opt/docker/scripts/mikrodash-observe-24h.sh`.

RBs cadastrados (situação em 2026-11-18):

| RB | Modelo/OS | Endereço | Papel | Origem permitida |
|---|---|---|---|---|
| `RB-Sevila (hEX PoE)` | hEX PoE / 7.24.5 | `192.168.18.1:8729` | ativo/primário | `192.168.18.254/32` |
| `RB-Anjo (RB3011UiAS)` | RB3011UiAS / 7.25 | `168.181.252.86:8729` | secundário (leitura+escrita) | `200.80.127.70/32,179.51.177.149/32` |
| `RB-SFO-Enlace (RB3011UiAS)` | RB3011UiAS / 7.24.5 | `10.0.18.1:8729` | secundário (leitura+escrita) | `10.0.18.99/32` |

Pré-requisitos no roteador (executar com a conta de administração, uma única vez):

```routeros
/user group add name=mikrodash-manage policy=read,write,api,test comment="MikroDash monitoramento e alteracao"
/user add name=mikrodash group=mikrodash-manage password="TROCAR" address=192.168.18.254/32
/ip service disable telnet,ftp,www,api
/ip service set api-ssl disabled=no port=8729
```

No RB-Anjo a origem é o IP público do enlace
(`200.80.127.70/32,179.51.177.149/32`, WAN antiga e atual); no RB-SFO é
`10.0.18.99/32`. Ajuste `address=` e `available-from=` por RB.

`write` está habilitado desde 2026-11-18 para alterações de configuração; não
habilitar `policy`, `ftp`, `reboot` ou `sensitive`. O backup de configuração
RouterOS exige `ftp` e continua **fora do escopo**. O grupo anterior
`mikrodash-read` (`read,api,test`) permanece para rollback.

> **Seed legado:** se `settings.json` existir e `routers.json` não existir, o
> app cria no boot um “My Router” em `192.168.88.1:8729` e o `/healthz` passa a
> responder 503 até esse endereço conectar. Antes do primeiro RB mantivemos
> `/data/routers.json` como `[]`; hoje ele contém `RB-Sevila`, `RB-Anjo` e
> `RB-SFO-Enlace` (600). **Não apagar** esse arquivo: sem ele, o próximo boot
> recria o seed falso.

No MikroDash, cadastre cada RB com:

- endereço do roteador;
- porta `8729`;
- usuário `mikrodash` e a senha definida acima;
- TLS/API-SSL habilitado; se o certificado for autoassinado, aceitar a exceção
  apenas para esse dispositivo.

Valide CPU, memória, interfaces, tráfego e temperatura antes de cadastrar os
demais. Expanda gradualmente até 10 RBs, observando o consumo do host e do
LightNVR.

## Backup e restauração

O SQLite ativo **não** é copiado em voo. O script
`/opt/docker/scripts/mikrodash-db-snapshot.sh` usa a SQLite Online Backup API,
valida `quick_check`/`integrity_check`, publica o snapshot de forma atômica em
`/var/backups/mikrodash` e só então atualiza o stamp de monitoramento.

```bash
# snapshot manual
/opt/docker/scripts/mikrodash-db-snapshot.sh

# timer diário (05:31, antes do restic das 05:37)
systemctl status mikrodash-db-snapshot.timer
systemctl list-timers mikrodash-db-snapshot.timer

# restic inclui /var/backups/mikrodash e exclui o DB ativo
/opt/docker/scripts/backup-restic.sh
```

Validado em 2026-11-13: snapshot `mikrodash-20261113-003248.db` no restic
(snapshot `b6e41c18`), com `quick_check=ok` e `integrity_check=ok` após
restore; o banco ativo **não** aparece no snapshot. O restic diário seguiu
normalmente; o snapshot `f51bd48e` (2026-11-15) contém o `RB-Sevila` e o
snapshot `5f9f6071` (2026-11-17) contém dois RBs e o `26c12421` contém os
três no `routers.json`, além do snapshot SQLite
`mikrodash-20261117-191048.db`.

Teste funcional em 2026-11-15: cópia do `/data` + snapshot
`mikrodash-20261115-053124.db` subiu em container descartável
(`read_only`/`65534`) com `/healthz` 200, login 200, `GET /api/routers` 200
(`RB-Sevila` ativo) e `GET /api/devices/overview` 200; depois foi removido.

Restauração:

1. pare o container: `docker stop mikrodash`;
2. preserve o `/data` atual como rollback;
3. restaure o snapshot mais recente de `/var/backups/mikrodash` como
   `/opt/docker/data/management/mikrodash/mikrodash.db`;
4. garanta que `.secret` e os JSONs de configuração sejam os mesmos do snapshot;
5. suba o container e valide `/healthz` e o login.

Ensaio de restore (não mexe no container):

```bash
RESTIC_PASSWORD_FILE=/var/backups/restic/.repo-password \
  restic -r /var/backups/restic restore latest --target /tmp/mikrodash-restore \
  --include /var/backups/mikrodash
python3 -c 'import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); print(c.execute("PRAGMA integrity_check").fetchone()[0])' \
  /tmp/mikrodash-restore/var/backups/mikrodash/mikrodash-*.db
```

## Operação

```bash
# sintaxe
docker compose -f /opt/docker/stacks/management/mikrodash/compose.yaml config

# subir/atualizar
docker compose -f /opt/docker/stacks/management/mikrodash/compose.yaml up -d

# logs
docker logs mikrodash --since 5m

# saúde direta (sem DNS)
docker exec mikrodash wget -qO- http://127.0.0.1:3081/healthz

# rota via Traefik
curl -sk --resolve mikrodash.home.arpa:443:127.0.0.1 \
  https://mikrodash.home.arpa/healthz
```

## Atualização

Alterar a versão e o digest no `compose.yaml` de forma consciente, validar a
release upstream e repetir os testes de login, `/healthz`, WebSocket e leitura
de um RB. Não usar `latest` nem autoupdate.

## Rollback

```bash
docker compose -f /opt/docker/stacks/management/mikrodash/compose.yaml down
mv /opt/docker/data/management/mikrodash /root/mikrodash-data-rollback-$(date +%F)
```

O DNS e as labels do Traefik saem junto com o stack. Os RouterOS não são
alterados pelo rollback; remova o usuário dedicado apenas se ele não for mais
usado.

## Pendências

- três RBs cadastrados: `RB-Sevila` ativo desde 2026-11-13 (24 h **OK** em
  2026-11-14), `RB-Anjo` e `RB-SFO-Enlace` secundários desde 2026-11-17;
  todos com `mikrodash-manage` (`read,write,api,test`) desde 2026-11-18;
- observação anterior (2026-11-17 19:10) encerrada em 2026-11-18 03:44 após a
  mudança de RBAC: 102 amostras, 0 não-200, **WARN** por 1 linha de erro de
  conectividade, sem restart contabilizado; nova observação de 24 h em
  `/opt/reports/mikrodash-observe-20261118-034412/` (5 min; não sobrevive a
  reboot); a expansão para até 10 RBs segue condicionada à CPU/RAM do host e
  ao LightNVR;
- avaliar backup de configuração RouterOS somente após decisão explícita sobre
  escrita/FTP;
- revalidar rootfs read-only + non-root (`/healthz`, login e escrita SQLite) a
  cada upgrade de imagem;
- repetir o teste funcional de restore após mudanças de schema/upgrade (o
  ensaio de 2026-11-15 passou com `/healthz`, login e RB ativo).

Integrações concluídas: DNS (Pi-hole + `/etc/hosts` do kiosk), Homepage
(`customapi /healthz`), Uptime Kuma (monitor id 14) e endurecimento
`read_only`/non-root.
