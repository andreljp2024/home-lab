# Backup e restauração — Cloudreve

## O que é protegido

| Item | Onde | Como |
|---|---|---|
| Banco SQLite (metadados/usuários/shares) | `data/cloudreve/cloudreve.db` | **snapshot consistente** em `/var/backups/cloudreve` (Online Backup API) |
| Configuração | `data/cloudreve/conf.ini` | direto no restic (`/opt/docker`) |
| Arquivos enviados | `data/cloudreve/uploads/` | direto no restic (`/opt/docker`) |
| Compose/stack | `stacks/cloudreve/` | Git |

O **banco ativo** em voo (`cloudreve.db`, `-wal`, `-shm`) é **excluído** do
restic; a fonte de verdade para restauração do DB é o snapshot diário.

## Snapshot consistente do SQLite (diário 05:35)

- Script: `/opt/docker/scripts/cloudreve-db-snapshot.sh`
- Unit/timer: `cloudreve-db-snapshot.{service,timer}` (versionadas em `systemd/`)
- Destino: `/var/backups/cloudreve/cloudreve-<AAAAMMDD-HHMMSS>.db` (`600`)
- Retenção: **7** snapshots
- Validação embutida: `quick_check` + `integrity_check`; `journal_mode=DELETE`
  no snapshot; publicação atômica (`os.replace`)

```bash
systemctl status cloudreve-db-snapshot.timer
systemctl start cloudreve-db-snapshot.service     # execução manual
ls -l /var/backups/cloudreve/
tail -n 20 /var/log/cloudreve-db-snapshot.log
cat /opt/docker/data/monitoring/state/cloudreve-db-snapshot-last
```

> O snapshot usa a **SQLite Online Backup API** (Python 3, presente no host),
> **sem parar o container** e sem copiar o arquivo em voo.

## Restic (diário 05:37)

`scripts/restic-backup-common.sh` inclui `/var/backups/cloudreve` e
`/opt/docker` (que contém `data/cloudreve` exceto o DB ativo) e exclui os
arquivos ativos `cloudreve.db*`. Assim o restic guarda:

- o snapshot consistente do banco (`/var/backups/cloudreve`),
- `conf.ini` e `uploads/` (via `/opt/docker/data/cloudreve`).

```bash
systemctl status backup-restic.timer
RESTIC_PASSWORD_FILE=/var/backups/restic/.repo-password \
  restic -r /var/backups/restic snapshots --tag homelab
# conferir que o snapshot contém os caminhos do Cloudreve:
RESTIC_PASSWORD_FILE=/var/backups/restic/.repo-password \
  restic -r /var/backups/restic ls latest | grep -E 'cloudreve' | head
```

## Restauração

### A) Somente o banco (cenário mais comum)

```bash
cd /opt/docker
docker compose -f stacks/cloudreve/compose.yaml stop
# escolher o snapshot mais recente válido
SNAP=$(ls -1t /var/backups/cloudreve/cloudreve-*.db | head -1)
install -m 600 "$SNAP" data/cloudreve/cloudreve.db
rm -f data/cloudreve/cloudreve.db-wal data/cloudreve/cloudreve.db-shm
docker compose -f stacks/cloudreve/compose.yaml start
# validar: login, listagem e download de um arquivo
```

### B) Dados completos (banco + uploads + conf) a partir do restic

```bash
RESTIC_PASSWORD_FILE=/var/backups/restic/.repo-password \
  restic -r /var/backups/restic restore latest --target /tmp/restore-cloudreve \
  --include /var/backups/cloudreve --include /opt/docker/data/cloudreve
# parar o serviço, preservar o atual e publicar o restaurado
cd /opt/docker
docker compose -f stacks/cloudreve/compose.yaml stop
mv data/cloudreve "data/cloudreve.bak-$(date +%Y%m%d-%H%M%S)"
cp -a /tmp/restore-cloudreve/opt/docker/data/cloudreve data/cloudreve
# usar o snapshot de banco mais recente (o DB dentro do backup pode ser o ativo/excluído)
SNAP=$(ls -1t /tmp/restore-cloudreve/var/backups/cloudreve/cloudreve-*.db | head -1)
install -m 600 "$SNAP" data/cloudreve/cloudreve.db
chown -R root:root data/cloudreve && chmod 700 data/cloudreve
docker compose -f stacks/cloudreve/compose.yaml start
```

### C) Rebuild em máquina nova

1. Recriar stack e diretório (`REBUILD.md`, `INSTALL.md`).
2. Restaurar do restic os caminhos `/opt/docker/data/cloudreve` e
   `/var/backups/cloudreve` (ou só o DB, com uploads já repostos).
3. Subir e validar login/upload/download e a rota `drive.home.arpa`.

## Validação realizada

- Snapshot executado em 2026-12-08: `quick_check=ok`, `integrity_check=ok`,
  ~484 KiB, publicado em `/var/backups/cloudreve` (`600`).
- Timer `cloudreve-db-snapshot.timer` **enabled/active** (próximo 05:35).
- Restauração completa (itens A/B) deve ser ensaiada em janela controlada
  antes de declarar RTO — procedimento acima documentado.
