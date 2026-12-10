# Cloudreve — armazenamento em nuvem pessoal

- **Serviço:** `cloudreve` (stack `stacks/cloudreve/`)
- **Acesso:** `https://drive.home.arpa` (LAN-only; TLS pelo CA local `*.home.arpa`)
- **Versão:** `cloudreve/cloudreve:4.19.1` fixada por digest
  `sha256:5c6c5baf7fa5bc6e1bb9a7509c09dde00e80b618d180244eb1d5f7e36b358ea2`
- **Implantado:** 2026-12-08 (integração por lotes; ver `AUDIT-REPORT.md`)
- **Runtime:** `data/cloudreve/` (700 `root`) → `/cloudreve/data`

## Arquitetura (decisões)

| Tema | Decisão | Motivo |
|---|---|---|
| Banco | **SQLite embutido** (`cloudreve.db`) | baixa concorrência doméstica, zero RAM extra, sem `trust` |
| Cache | **sem Redis** | cache em memória (`cache_persist.bin`) é suficiente |
| Portas | **nenhuma publicada no host** | acesso só via Traefik (`proxy`); não altera firewall |
| Roteamento | `Host(\`drive.home.arpa\`)` → `5212` (websecure, TLS) | padrão do repositório |
| Auth | login próprio do Cloudreve (**sem** `basicAuth`) | `basicAuth` quebraria compartilhamentos/WebDAV |
| Hardening | `no-new-privileges`, `cap_drop: ALL` | superfície mínima (escuta 5212 > 1024) |
| Persistência | bind único `/opt/docker/data/cloudreve` | DB, config, avatares, uploads e temporários |
| HD do NVR | **não usado** | o HD USB de 1 TB é exclusivo do LightNVR |

> A imagem oficial do Cloudreve roda como **root (uid 0)** no container. O
> isolamento vem de `no-new-privileges` + `cap_drop: ALL` + bind `700`; não há
> porta de host exposta.

## Estrutura de `data/cloudreve/`

| Caminho | Conteúdo |
|---|---|
| `cloudreve.db` | banco SQLite (metadados, usuários, shares) |
| `conf.ini` | configuração persistida do Cloudreve |
| `uploads/` | arquivos enviados (criado no primeiro upload) |
| `avatar/`, `cache/`, `temp/` | avatares, cache e temporários (quando existirem) |

## Relacionados

- `INSTALL.md` — instalação/validação/rollback
- `OPERATIONS.md` — operação, cotas e criação do admin
- `SECURITY.md` — postura de segurança e riscos
- `BACKUP-RESTORE.md` — snapshot SQLite + restic e restauração
- `monitoring/health-check.sh` — monitora `cloudreve` (WARN) e `drive.home.arpa`
- `systemd/cloudreve-db-snapshot.{service,timer}` — snapshot diário 05:35
