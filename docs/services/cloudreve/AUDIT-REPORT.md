# AUDIT-REPORT — Integração do Cloudreve ao HomeLab (LOTE 0)

- **Data:** 2026-12-08
- **Nota (2026-12-29):** este documento é um snapshot histórico da integração
  (números de 2026-12-08: kernel `6.12.121`, 18→19 containers, HD NVR montado).
  O estado atual está em `INVENTORY.md` e na auditoria
  `/opt/reports/auditoria-20261229-senior.md` (kernel `6.12.122`, 19/19
  `healthy`, HD NVR ausente em monitor-only, Compose v5.8.1).
- **Escopo:** LOTE 0 — auditoria não destrutiva (nenhuma alteração no host/repo além deste relatório)
- **Idioma:** pt-BR
- **Nota de adaptação:** o documento de origem cita o projeto “Homelable”
  (`enlaceslz/homelable`), mas o repositório real desta máquina é
  `andreljp2024/home-lab` em `/opt/docker`. A integração foi **adaptada às
  convenções reais** descobertas (nada foi inventado).

## 1. Estado atual do HomeLab

| Item | Valor |
|---|---|
| SO | Debian GNU/Linux 13 (trixie) 13.8 |
| Kernel em uso | `6.12.121+deb13-amd64` (atualização já aplicada; sem reboot pendente) |
| CPU | Intel Core i3 M380 @2.53GHz — 4 threads (2 núcleos) |
| RAM | 7,6 GiB total, ~4,3 GiB em uso, ~3,3 GiB disponível; swap 5,7 GiB (0 usado) |
| Load | ~7,4 (crônico; WARN já conhecido no `health-check.sh`) |
| Docker / Compose | Engine 29.9.3 / Compose v5.7.1 |
| Containers | 18/18 `healthy` (14 base + 4 DoorIA) — **antes** do LOTE 3; após: 19/19 (+ Cloudreve) |
| Imagens | 23 |
| IP fixo / LAN | `192.168.18.254` / `192.168.18.0/24` (enp6s0) |
| Fuso | `America/Fortaleza` |
| Overlay/ZeroTier | `zerotier-one` ativo (`9993`) |

## 2. Recursos disponíveis e armazenamento

| Volume | Tam. | Usado | Disp. | Uso | Papel |
|---|---|---|---|---|---|
| `/` (LVM sobre LUKS, SSD) | 103 G | 41 G | **58 G** | 42% | sistema + Docker + `/opt/docker` |
| `/boot` | 943 M | 206 M | 672 M | 24% | boot |
| `/opt/lightnvr-recordings` (HD USB 1 TB, ext4) | 916 G | 191 G | 679 G | 22% | **exclusivo LightNVR — intocável** |

- `/opt/docker/data` = **1,9 G** (lightnvr 1,7 G, pihole 160 M, dooria 64 M, management 14 M, monitoring 25 M).
- **Conclusão de espaço:** há **~58 G livres no SSD**, suficiente para o Cloudreve com cota. Não existem `data/cloudreve` nem `stacks/cloudreve`. Porta `5212` livre.
- **Regra respeitada:** o HD de 1 TB **não** será usado para o Cloudreve.

## 3. Estrutura atual do Docker

- **Redes:** `proxy` (external, usada por 11 serviços), `automation`, `dooria-net`, `nasnet-routers`, `bridge`.
- **Padrão por serviço** (convenção do repo):
  - `stacks/<grupo>/<serviço>/compose.yaml` ou `stacks/<serviço>/docker-compose.yml`;
  - imagem **fixada por digest** (críticas) ou tag exata (jamais `latest`);
  - `container_name`, `restart: unless-stopped`;
  - `security_opt: no-new-privileges`, `cap_drop: ALL` + `cap_add` mínimo;
  - `networks: [proxy]` (external), **sem portas publicadas** quando atrás do proxy;
  - `volumes` bind para `/opt/docker/data/<svc>`;
  - `labels` Traefik (router/serviço/porta/middlewares) + `healthcheck`.
- **Segredos:** `.env`/`.envs/`/`secrets/` fora do Git (`.env.example` versionado). `check-secrets.sh` roda no pre-commit.
- **Bancos/cache existentes:** `dooria-postgres` (`postgres:16-alpine`, digest fixado) na rede `dooria-net` (interno, sem porta pública). **Não há Redis** no ambiente.

## 4. Proxy reverso identificado

- **Traefik `v3.7.13`** (digest fixado), rede `proxy`, providers `docker` (`exposedByDefault=false`, `network=proxy`) **e** `file` (`configs/traefik/dynamic/`).
- **Entrypoints:** `web :80` (redirect→https), `websecure :443`, `homelan :8082` (acesso por IP LAN), `homelandooria :8083`.
- **TLS:** CA local `certs/local/home.arpa.crt` para `*.home.arpa` (TLS ≥1.2, `sniStrict`). Não há domínio público.
- **Middlewares prontos:** `secure-headers@file`, `default-headers@file`, `homepage-auth@file`, `esphome-auth@file`, `traefik-auth@file`.
- **Domínios já usados:** `home/traefik/pihole/nvr/uptime/mikrodash/nasnet/ha/esphome/portaria/…home.arpa`.
- **DNS:** Pi-hole via `data/pihole/dnsmasq/99-local.conf` com `host-record=` **explícitos** (sem wildcard) → cada serviço novo exige um registro.

## 5. Firewall / exposição (importante para o Cloudreve)

- nftables com `input`/`forward` **policy drop**; regra em `DOCKER-USER` libera **somente a LAN** (`192.168.18.0/24` em `enp6s0`) para portas publicadas específicas e **descarta novas conexões externas**.
- Portas publicadas hoje: `22,53,80,443,8082,8083,8089,8555,8556`, `5060/udp`, `10000-10100/udp`, `9993`.
- **Implicação:** publicar uma porta nova exigiria editar `scripts/firewall.sh` (mudança de firewall = precisa de ADR/autorização). **Portanto o Cloudreve não deve publicar portas** — só via rede `proxy` + Traefik (sem alterar firewall).

## 6. Conflitos encontrados

1. **DNS ausente:** `drive.home.arpa` não resolvia; sem wildcard. **Resolvido**
   em 2026-12-08: `host-record=drive.home.arpa,192.168.18.254` em
   `data/pihole/dnsmasq/99-local.conf` e em `dns.hosts` do `pihole.toml`
   (restart do Pi-hole validado com `dig`).
2. **Compose oficial do Cloudreve é inseguro para cá:** usa `POSTGRES_HOST_AUTH_METHOD=trust`, `redis:latest` e publica `5212/6888`. **Não será copiado.**
3. **Reuso de Postgres do DoorIA:** tecnicamente possível, mas quebra isolamento/credenciais exclusivas → **rejeitado**.
4. **Hardware apertado:** ~3,3 GiB livres e load alto → evitar DB/Redis extras desnecessários.
5. **Sem conflito de porta** (`5212` livre) e **sem conflito de diretório/rede**.
6. **Drift de documentação (menor):** `docs/services/inventory.md` ainda diz kernel `6.12.116` + reboot pendente, mas o host já está em `6.12.121`. **Corrigido** nos docs de estado atual (INVENTORY/HOME-SERVER/README/MAINTENANCE/inventory).

## 7. Avaliação técnica do Cloudreve (upstream)

| Aspecto | Constatação (oficial) |
|---|---|
| Versão estável | **4.19.1** (2026-09-18) |
| Imagem | `cloudreve/cloudreve:4.19.1` (multi-arch). Índice `sha256:5c6c5baf7fa5bc6e1bb9a7509c09dde00e80b618d180244eb1d5f7e36b358ea2` (amd64: `sha256:baf6c86e…fe5d`). **Fixar por digest** |
| Arquitetura | **1 binário Go** (API+web). Escuta `:5212` (HTTP, atrás de proxy). `6888/tcp+udp` só para Aria2/BitTorrent — **não usar** |
| Banco | SQLite (padrão), PostgreSQL, MySQL/MariaDB |
| Cache | **Redis opcional**; sem Redis usa cache em memória (`cache_persist.bin`) |
| Config | `/cloudreve/data/conf.ini`; override por env `CR_CONF_Seção.Chave` |
| Persistência | Volume único `/cloudreve/data` (DB sqlite, configs, avatares, uploads, temporários) |
| Funcionalidades | upload/download grandes, cotas/limites, grupos/usuários, compartilhamento externo, WebDAV. Na v4 parte das funções avançadas (ex.: SSO/OIDC, busca full-text/AI, controles finos) é marcada **[Pro]** — **validar o que existe na Community Edition** antes de prometer |
| Aria2/thumbnails | Componentes opcionais — **não habilitar** agora |

**Decisão DB/Redis recomendada:** **SQLite** (baixa concorrência doméstica, zero RAM extra, sem risco de `trust`). **Sem Redis** inicialmente. Se no futuro precisar de concorrência/durabilidade, avaliar **Postgres dedicado** (`postgres:16-alpine`, digest fixo, usuário/DB/senha exclusivos, rede privada `cloudreve-net`) — **nunca** reusar `dooria-postgres`.

## 8. Arquitetura recomendada

- **Stack isolada:** `stacks/cloudreve/compose.yaml` — 1 serviço `cloudreve`, rede `proxy` (external), **sem portas publicadas**.
- **Roteamento:** labels Traefik → `Host(\`drive.home.arpa\`)`, `entrypoints=websecure`, `tls=true`, `middlewares=secure-headers@file,default-headers@file`. **Sem basicAuth** (quebraria compartilhamentos/WebDAV); a autenticação é a própria do Cloudreve (login/admin).
- **Segurança do container:** `no-new-privileges`, `cap_drop: ALL` (+ mínimo), `logging json-file` com rotação, `healthcheck` em `http://127.0.0.1:5212/`.
- **Persistência:** bind `/opt/docker/data/cloudreve` → `/cloudreve/data` (modo `700 root`). Política de armazenamento local apontando para `/cloudreve/data/uploads`.
- **Backup:** snapshot consistente do SQLite (`sqlite3 .backup`), `conf.ini` e `uploads/` → integrar ao **restic** existente (+ unit/timer opcional `cloudreve-db-snapshot`, padrão do repo).
- **Monitoramento:** alerta de uso de disco/cota (mín. `monitoring/health-check.sh` ou guard semelhante ao `lightnvr-storage-guard`).
- **Inventário:** registrar em `INVENTORY.md`, `docs/services/inventory.md` e `config/management/homepage/services.yaml`.

## 9. Estimativa de consumo

| Recurso | Estimativa |
|---|---|
| RAM (idle) | ~80–200 MiB (Go); picos ~300–400 MiB em upload/thumbnail |
| CPU | baixíssimo em repouso (picos em transcodificação/thumbnail) |
| Disco (imagem) | ~150–300 MiB |
| Disco (dados) | **cota** — sugestão inicial **10–20 G** dos 58 G livres (deixa ≥38 G de folga) |
| Compatibilidade | **OK** com SQLite/sem Redis; **evitar** Postgres/Redis extras para não pressionar a RAM |

## 10. Riscos de segurança

- **Alto:** copiar o compose oficial (trust no Postgres + `redis:latest` + portas publicadas) → **proibido**.
- Credenciais padrão do admin / caminho de admin exposto → senha forte, considerar trocar o caminho do admin.
- Links compartilhados: configurar expiração/senha, desabilitar upload público/guest.
- Exposição: manter **sem porta de host**; acesso só via Traefik e **LAN-only** (já garantido pelo `DOCKER-USER`).
- Imagens: fixar digest, rodar scan (trivy/scout) e revisar CVE antes de subir; `no-new-privileges`/`cap_drop`.
- Dados sensíveis em `/opt/docker/data/cloudreve` → `700`; `.env`/segredos fora do Git; backup restic **criptografado**.
- Exaustão de disco por uploads grandes → cota + monitoramento.
- DNS: adicionar `drive.home.arpa` sem alterar `local=/home.arpa/` (só um `host-record`).

## 11. Arquivos a criar/modificar (lotes seguintes)

**Criar:**
- `stacks/cloudreve/compose.yaml`
- `stacks/cloudreve/.env.example` (+ `.env` real, fora do Git)
- `secrets/cloudreve/` (credenciais/segredos, se houver)
- `data/cloudreve/` (runtime, fora do Git; `uploads/`, `cloudreve.db`, `conf.ini`)
- `docs/services/cloudreve/{README,INSTALL,BACKUP-RESTORE,SECURITY,OPERATIONS}.md`
- (opcional) `scripts/cloudreve-db-snapshot.sh` + `systemd/cloudreve-db-snapshot.{service,timer}`

**Modificar:**
- `data/pihole/dnsmasq/99-local.conf` → `host-record=drive.home.arpa,192.168.18.254` (**requer autorização/ADR — DNS**)
- `INVENTORY.md`, `docs/services/inventory.md`, `config/management/homepage/services.yaml`
- `monitoring/` (alerta de cota/espaço) e `scripts/` de backup
- `CHANGELOG.md`/`SECURITY.md`/`REBUILD.md` (registro)

**NÃO alterar:** `scripts/firewall.sh` (sem porta nova), HD do LightNVR, `fstab`/LUKS/LVM, containers existentes.

## 12. Plano detalhado dos próximos lotes

- **LOTE 1 — Arquitetura (aprovação):** confirmar SQLite+sem Redis, `drive.home.arpa`, cota inicial, labels Traefik e plano de backup.
- **LOTE 2 — Preparação (após autorização):** criar `stacks/cloudreve/`, `data/cloudreve/` (700), Compose com digest fixo, `.env`, `compose config -q`; **sem subir**.
- **LOTE 3 — Implantação:** `docker compose pull && up -d`; validar healthcheck, persistência e logs; registrar no `CHANGELOG`.
- **LOTE 4 — Configuração:** primeiro admin (senha forte), política de armazenamento local, cotas/grupos, compartilhamento, (WebDAV só se confirmado na CE), HTTPS via Traefik + DNS.
- **LOTE 5 — Inventário/documentação:** `INVENTORY.md`, `docs/services/inventory.md`, Homepage, os 5 docs do serviço; atualizar backup/monitoração.
- **LOTE 6 — Validação final:** upload/download (inclusive arquivos grandes), compartilhamento, persistência pós-reboot, backup+restore (`.backup` + restic), consumo de CPU/RAM/disco e revisão de exposição de portas.

---

**LOTE 0 concluído.** Nenhum container foi criado/iniciado e nenhuma configuração
de host (rede/DNS/firewall/fstab) foi alterada. Este relatório é o único artefato
produzido. O LOTE 2 (criar estrutura/Compose) depende de autorização explícita.
