# Nasnet Panel 1.4.1 — RouterOS 7 read-only

Painel web para RouterOS 7, incorporado ao HomeLab em **2026-11-17** em modo
**somente leitura** e sem exposição WAN. Complementa o MikroDash: o Nasnet é
usado para consulta/visão geral; o MikroDash continua sendo o inventário e o
monitoramento de referência.

## Arquitetura

| Item | Valor |
|---|---|
| Imagem | `ghcr.io/nasnet-community/nasnet-panel:1.4.1@sha256:d027212d34d1e814de26a930dfac6597ebc8fe2c17a1cdd81aef1f9f5b637d31` |
| Container | `nasnet-panel` |
| Porta interna | `8080/tcp` (HTTP; `8443` não publicada) |
| Redes | `proxy` + `nasnet-routers` |
| Dados | `/opt/docker/data/management/nasnet-panel` → `/data` |
| URL | `https://nasnet.home.arpa` (via Traefik) |
| TLS | certificado local `*.home.arpa` no Traefik |
| Banco | SQLite por RB em `/data/*.db` (cache regenerável) |
| Proxy RouterOS | 3 containers `nasnet-proxy-*` (socat) |
| Acesso RouterOS | API-SSL `8729` com usuário `nasnet` read-only |
| Backups | config no restic; bancos ativos **excluídos** (cache) |
| WAN | nenhuma exposição; portas não publicadas |

Fluxo de cada RB:

```text
navegador -> Traefik (TLS) -> nasnet-panel:8080
                              |
                              +-> 172.31.0.11:8728 (texto, rede Docker)
                                    -> socat TLS -> 192.168.18.1:8729
```

O Nasnet fala a API RouterOS nativa **somente em 8728 sem TLS**. Para não
reabrir `8728` nos roteadores, cada RB tem um proxy socat na rede isolada
`nasnet-routers`. O trecho sem TLS fica restrito a essa rede Docker; o RB
continua aceitando apenas **API-SSL `8729`**.

| Proxy | IP em `nasnet-routers` | Destino TLS |
|---|---|---|
| `nasnet-proxy-sevila` | `172.31.0.11` | `192.168.18.1:8729` |
| `nasnet-proxy-anjo` | `172.31.0.12` | `168.181.252.86:8729` |
| `nasnet-proxy-sfo` | `172.31.0.13` | `10.0.18.1:8729` |

O proxy usa `verify=0` porque os certificados `mikrodash-api` são
autoassinados; o nome enviado é `snihost=mikrodash-api`.

## Segurança

- O painel **não tem login próprio**: o navegador envia as credenciais
  RouterOS por Basic Auth em cada requisição. Use **apenas** o usuário
  `nasnet`, do grupo `nasnet-read` (`read,api,test`; sem `write`, `ftp`,
  `policy`, `reboot`, `sensitive` etc.). Nunca use a conta de administração.
- As senhas ficam em `/opt/docker/secrets/nasnet/readonly.txt` (600; diretório
  700), no formato `RB|proxy-host|nasnet|senha|origem`. Não versionar, não
  imprimir e não colocar no compose.
- A UI é write-capable se receber credenciais com escrita. A proteção contra
  escrita é o **usuário RouterOS read-only**, não o painel. O teste
  `PUT /api/system/identity` com o usuário `nasnet` retornou
  `500 ... not enough permissions (9)` e o nome do RB permaneceu inalterado.
- Acesso somente pela LAN/ZeroTier: Traefik com
  `nasnet-lan@docker` (`192.168.18.0/24`, `10.87.66.0/24`, `172.18.0.1/32`)
  e headers de segurança. Sem portas publicadas no host e sem WAN.
- `cap_drop: ALL`, `no-new-privileges:true`, rootfs **read-only**, `/tmp` em
  `tmpfs` (64 MiB), execução non-root **`65534:65534`**, sem `docker.sock` e
  sem host network. `/data` é 700 de `65534:65534`.
- Telemetria **Sentry** ativa por padrão no build de produção. Não há env de
  runtime para desligar; desabilite por navegador em **Diagnostics** ou bloqueie
  o destino no Pi-hole. Decisão registrada na ADR-032.
- Rotas de plugin/self-update existem na aplicação e
  `/api/plugin/view/{pluginID}` não exige auth RouterOS. Mantenha a allowlist
  de LAN e não instale plugins de origem desconhecida.

## Credenciais e origem no RouterOS

Para cada RB, o usuário é restrito à origem NAT do enlace:

| RB | Endereço | Origem permitida |
|---|---|---|
| `RB-Sevila` | `192.168.18.1:8729` | `192.168.18.254/32` |
| `RB-Anjo` | `168.181.252.86:8729` | `200.80.127.70/32,179.51.177.149/32` (WAN atual e antiga) |
| `RB-SFO-Enlace` | `10.0.18.1:8729` | `10.0.18.99/32` |

Pré-requisitos no RouterOS (executar uma vez, com a conta de administração):

```routeros
/user group add name=nasnet-read policy=read,api,test
/user add name=nasnet group=nasnet-read password="TROCAR" \
  address=192.168.18.254/32
/ip service set api-ssl disabled=no port=8729
/ip service set api disabled=yes
```

Ajuste `address=` e `available-from=` por RB. O grupo já é coberto pelo
certificado `mikrodash-api`; não crie um segundo certificado sem necessidade.

## Primeiro acesso

1. Abra `https://nasnet.home.arpa` na LAN ou VPN.
2. Informe o host do **proxy** correspondente ao RB, não o IP público direto:
   - Sevila: `172.31.0.11`
   - Anjo: `172.31.0.12`
   - SFO: `172.31.0.13`
3. Usuário `nasnet`; senha da linha do RB em
   `/opt/docker/secrets/nasnet/readonly.txt`.
4. Deixe TLS desligado **no Nasnet** (o proxy já faz TLS para o RB); a porta é
   `8728` dentro da rede Docker.
5. Confirme a identidade e os recursos. Não salve credenciais de administração
   no painel.

### Lista de roteadores é local ao navegador

A lista de cards de roteadores **não fica no servidor**: o Nasnet a guarda no
`localStorage` do navegador, na chave `nasnet-panel.router-store.v1`. O servidor
só mantém os três proxies (`172.31.0.11/.12/.13`); não há endpoint para
cadastrar/editar a lista de RBs.

Em **2026-11-17** o Chromium do kiosk foi semeado com os três RBs
(`RB-Sevila`→`172.31.0.11`, `RB-Anjo`→`172.31.0.12`, `RB-SFO-Enlace`→
`172.31.0.13`). O backup do perfil antes da alteração está em
`/root/nasnet-panel-20261117/chromium-kiosk-localstorage-before-*.tar` (600).
Ao abrir `https://nasnet.home.arpa/`, o Traefik redireciona para `/seed`.
Se a lista local estiver vazia, a página grava os três cards e volta para
`/?seeded=1`; se já houver lista, **não sobrescreve**. A rota
`/?seeded=1` carrega o app direto, sem loop. Também é possível abrir
`https://nasnet.home.arpa/seed` manualmente. A página é servida pelo
`painel-traefik` (arquivo
`/opt/docker/static/traefik-dashboard/seed.html` e rota
`/opt/docker/configs/traefik/dynamic/nasnet-seed.yml`), sem container novo e
sem expor credenciais. Alternativa manual: **New Router → Add manually** com
esses hosts e o usuário `nasnet` read-only; não use `noc` (full) no painel.

Para refazer a semeadura no kiosk, pare o launcher/Chromium, remova os
`Singleton*` órfãos, rode um Chromium headless com o mesmo `--user-data-dir`,
abra `https://nasnet.home.arpa/`, defina a chave via `localStorage.setItem` e
reinicie o kiosk. A sessão/cookie é por aba; as senhas não são persistidas na
lista.

Validação feita em 2026-11-17 nos três RBs: `/api/system/identity`,
`/api/system/resources`, `/api/interface/interfaces` e `/api/net/status`
retornaram `200`; o painel respondeu `200` via Traefik. Em **2026-11-18** a
revalidação passou nos três RBs, após corrigir a allowlist do Anjo.

**Estado atual (2026-11-18 02:49 -03):** validação de leitura **3/3 aprovada**;
o bloqueio do Anjo foi corrigido.

- `RB-Sevila`: `/api/system/info`, `/api/system/identity`,
  `/api/system/resources`, `/api/interface/interfaces` e `/api/net/status`
  responderam `200`; identidade `RB-Sevila`, hEX PoE, RouterOS `7.24.5`,
  uptime `1d 23h`, 10 interfaces.
- `RB-SFO-Enlace`: os mesmos cinco endpoints responderam `200`; identidade
  `RB-SFO-Enlace`, RB3011UiAS, RouterOS `7.25.1`, uptime `1h 07m`, 28
  interfaces. O painel registra
  `Failed to fetch interfaces from 172.31.0.13: connection is closed` a cada
  ~10 s, embora as leituras diretas sigam `200`; é problema de conexão
  persistente do monitor, não queda do RB.
- `RB-Anjo`: os cinco endpoints responderam `200`; identidade `RB-Anjo`,
  RB3011UiAS, RouterOS `7.25`, uptime `1d 23h`, 26 interfaces. O acesso de
  gestão foi feito pelo ZeroTier `10.87.66.173` (chave), pois `22`/`8729`
  públicos ainda estavam bloqueados. No Anjo, `179.51.177.149/32` foi
  adicionado a `hmlab-mgmt`, `api-ssl available-from`, `user nasnet` e
  `user mikrodash`; as origens antigas `200.80.127.70/32` foram mantidas.
  Export anterior em `/root/anjo-export-before-20261118-024856.rsc` (600).
  Rollback: remover `179.51.177.149/32` dessas quatro origens ou restaurar o
  export.
- O card `RB-Anjo` continua dependendo de `/api/scan/verify`, que só testa a
  porta `8728` do proxy local; com o upstream corrigido, retorna
  `isOnline:true`. O badge não é prova isolada de leitura.
- O caminho público via SFO também foi testado, mas o TCP para `22`/`8729` não
  respondeu; a correção foi feita pelo ZeroTier. Recomenda-se DDNS para a WAN
  residencial, que mudou de `200.80.127.70` para `179.51.177.149`.

O login com `nasnet` na `RB-Sevila` foi aceito, mas abre
`/router/rb-sevila/config` (wizard de configuração, não dashboard read-only);
não clicar Next. A lista de RBs continua local ao navegador.

### Validação visual no fluxbox/Chromium

Em **2026-11-18**, um Chromium separado foi aberto no `DISPLAY=:0` (fluxbox),
com perfil novo, e validou:

- os três cards aparecem com os hosts `172.31.0.11/.12/.13`; após a correção
  do Anjo, o upstream dos três responde. O badge continua limitado ao teste do
  proxy local `8728` e pode piscar;
- o login com `nasnet` na `RB-Sevila` foi aceito, mas o painel abriu
  **`/router/rb-sevila/config`**, o wizard de configuração (Setup mode), e não
  um dashboard read-only. **Não clique em Next**: o wizard é orientado a
  escrita e o usuário `nasnet` deve ser rejeitado pelo RB, mas não há razão
  para testar isso em produção;
- o badge `ONLINE/OFFLINE` pode piscar. Chamadas repetidas e rápidas a
  `POST /api/scan/verify` retornaram `isOnline:false` intermitente para os
  **três** RBs, mesmo com proxy saudável, ping `0%` e TLS direto OK. O SFO
  também teve um burst `Host is unreachable` às 04:15 e voltou. Não confunda
  esse falso negativo com queda real; valide com ping/TLS e com o MikroDash.

O Chromium de validação foi fechado e o kiosk voltou ao NVR. As capturas estão
em `/tmp/nasnet-final-cards.png` e `/tmp/nasnet-router-after-login3.png`.

## Operação

```bash
docker compose -f /opt/docker/stacks/management/nasnet-panel/compose.yaml config -q

docker compose -f /opt/docker/stacks/management/nasnet-panel/compose.yaml up -d --wait

docker ps --filter name=nasnet --format '{{.Names}}\t{{.Status}}'

docker exec nasnet-panel wget -qO- http://127.0.0.1:8080/health

curl -sk https://nasnet.home.arpa/health
```

Health esperado:

```json
{"status":"healthy","server":"nasnet-panel","version":"v1.4.1"}
```

Logs:

```bash
docker logs nasnet-panel --since 10m
docker logs nasnet-proxy-sevila --since 10m
```

O aviso socat `refusing to set empty SNI host name` indica que o
`snihost=mikrodash-api` foi removido do comando; recoloque e recrie o proxy.
O aviso `EIO`/`Connection reset` isolado é o healthcheck TCP fechando a sessão;
não é falha do túnel.

## DNS, Homepage e Uptime Kuma

- DNS autoritativo: `pihole.toml` → `dns.hosts` com
  `192.168.18.254 nasnet.home.arpa nasnet`; `/etc/hosts` do kiosk também
  recebeu `nasnet.home.arpa`. `dnsmasq.d/99-local.conf` **não é carregado**
  (`misc.etc_dnsmasq_d=false`) e não é fonte.
- Homepage: grupo **Monitoramento**, `customapi` em
  `http://nasnet-panel:8080/health`.
- Uptime Kuma: id **15**, `http://nasnet-panel:8080/health`, intervalo 120 s;
  backup prévio do banco em
  `/root/nasnet-panel-20261117/kuma-before-nasnet.db` (600). O `/health` é do
  **processo**, não de cada RB: no episódio de 20:26 o Anjo ficou inacessível
  e painel/Kuma seguiram `200`; o caminho voltou às 22:20. Não há monitor Kuma
  por RB configurado.

## Backup e restauração

O banco do Nasnet é **cache de leitura por RB**, não fonte de verdade. O
`compose.yaml` e o README entram no restic; os SQLite ativos
(`/opt/docker/data/management/nasnet-panel/*.db`, `-wal`, `-shm`) são
**excluídos** para não copiar banco em voo e porque podem ser recriados
reabrindo o painel e consultando os RBs. Não há timer de snapshot para este
stack. O snapshot restic `f1f5a049` (2026-11-17) foi validado: contém
`compose.yaml`/README e **não** contém os `.db` ativos.

Se for necessário preservar o cache, pare o painel e copie o diretório
`/opt/docker/data/management/nasnet-panel` com `tar`; não copie `.db` com o
container em execução. Para restaurar, pare o painel, restaure o diretório
como `65534:65534` (700) e suba novamente.

## Atualização

A versão é fixada por **tag + digest**. Não usar `latest` nem autoupdate.
Antes de trocar o digest, leia as notas da release, faça backup do compose e
repita: health, login read-only, leitura dos três RBs e o teste de rejeição de
escrita. Se a release mudar o schema, valide o cache ou apague os `.db` para
recoletar.

## Rollback

```bash
docker compose -f /opt/docker/stacks/management/nasnet-panel/compose.yaml down
```

Depois:

1. remover `nasnet.home.arpa` de `pihole.toml` (`dns.hosts`) e `/etc/hosts`;
2. reiniciar o Pi-hole e remover a entrada do Homepage e o monitor 15 do Kuma;
3. opcionalmente remover os usuários/grupo `nasnet` dos três RBs:
   `/user remove [find name=nasnet]` e `/user group remove nasnet-read`;
4. preservar `/opt/docker/secrets/nasnet/readonly.txt` se houver intenção de
   reinstalar; remover `/opt/docker/data/management/nasnet-panel` apenas após
   decidir que o cache não será reutilizado.

O MikroDash e os RBs não dependem do Nasnet; o rollback não altera a API-SSL
`8729` nem o usuário `mikrodash`.

## Pendências e limitações

- sem autenticação própria; a segurança depende do usuário read-only e da
  allowlist de LAN;
- telemetria Sentry padrão (desabilitar por navegador quando necessário);
- sem suporte nativo a `8729`; os proxies socat são obrigatórios;
- o cache SQLite não é versionado nem copiado em voo;
- validar o comportamento após upgrades de RouterOS ou da imagem;
- `/health`/Kuma não detectam perda de um RB isolado; o teste de leitura dos
  três RBs é manual (ou usar os monitores do MikroDash/Kuma por RB, ainda não
  configurados).
