# systemd/ — Units versionadas (Etapa 31.1)

Representação **declarativa/versionada** das units do `backup-restic` no
repositório (melhoria arquitetural da Etapa 31.1). As cópias aqui são
byte-a-byte idênticas às units instaladas em `/etc/systemd/system/` — **sem
nenhum secret**.

## Arquivos

| Arquivo | Instalação no host |
|---|---|
| `backup-restic.service` | `/etc/systemd/system/backup-restic.service` |
| `backup-restic.timer` | `/etc/systemd/system/backup-restic.timer` |
| `lightnvr-db-snapshot.service` | `/etc/systemd/system/lightnvr-db-snapshot.service` |
| `lightnvr-db-snapshot.timer` | `/etc/systemd/system/lightnvr-db-snapshot.timer` |

## Instalar (host novo / rebuild)

```bash
install -m 644 systemd/backup-restic.service /etc/systemd/system/
install -m 644 systemd/backup-restic.timer  /etc/systemd/system/
install -m 644 systemd/lightnvr-db-snapshot.service /etc/systemd/system/
install -m 644 systemd/lightnvr-db-snapshot.timer  /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now backup-restic.timer
systemctl enable --now lightnvr-db-snapshot.timer
systemctl list-timers backup-restic.timer lightnvr-db-snapshot.timer
```

> A service depende de `/opt/docker/scripts/backup-restic.sh` (versionado em
> `scripts/`) e do repositório `/var/backups/restic` (+ senha em
> `/var/backups/restic/.repo-password`, fora do Git). Ver
> `docs/stages/031-backup-offsite.md` e `REBUILD.md`.
>
> A service `lightnvr-db-snapshot` depende de
> `/opt/docker/scripts/lightnvr-db-snapshot.sh` (snapshot consistente do
> `lightnvr.db`) e é **consumida** pelo `backup-restic.service` (que, sem
> snapshot recente, gera um —**self-heal**, Etapa 31.6 — e só aborta se não
> conseguir). Ver `docs/stages/031.5-lightnvr-db-backup.md`.

## Verificar sincronia host ↔ repo

```bash
diff -q /etc/systemd/system/backup-restic.service systemd/backup-restic.service
diff -q /etc/systemd/system/backup-restic.timer  systemd/backup-restic.timer
diff -q /etc/systemd/system/lightnvr-db-snapshot.service systemd/lightnvr-db-snapshot.service
diff -q /etc/systemd/system/lightnvr-db-snapshot.timer  systemd/lightnvr-db-snapshot.timer
sha256sum /etc/systemd/system/backup-restic.service systemd/backup-restic.service
```

## Rastreabilidade do conteúdo

- `backup-restic.service`: `Type=oneshot`, `Nice=10`, `IOSchedulingClass=idle`,
  `CPUQuota=50%`, `MemoryMax=512M`, `ProtectSystem=strict`, **`NoNewPrivileges=yes`**,
  `ReadWritePaths` restrito (escrita apenas em `/var/backups/restic`,
  `/var/lib/restic-cache`, `…/monitoring/state`, `/run`,
  `/var/log/backup-restic.log` e, desde a **Etapa 31.6** (self-heal),
  `/var/backups/lightnvr` + `/var/log/lightnvr-db-snapshot.log`), `flock` via script.
  Executa `backup-restic.sh` (exclusões, retenção 7/4/3, `restic check`).
  Hardening validado em 2026-10-07 (Etapa 31.1): `NoNewPrivileges` + caminho de
  log específico + `IOSchedulingClass=idle` (minúsculo) — o valor `Idle` era
  ignorado pelo systemd.
- `backup-restic.timer`: diário às **05:37** (`Persistent=true`,
  `RandomizedDelaySec=180`), RPO 24 h. Etapa 31.6: independente do horário do
  snapshot — se faltar snapshot recente, o serviço **self-heal** cobre.
- `lightnvr-db-snapshot.service` (Etapa 31.5): `Type=oneshot`, hardening
  idêntico ao `backup-restic` (`ProtectSystem=strict`, `NoNewPrivileges`,
  `ReadOnlyPaths` sobre o dir do db ativo, escrita restrita a
  `/var/backups/lightnvr`, `…/monitoring/state`, `/run`,
  `/var/log/lightnvr-db-snapshot.log`), `flock` via script. Executa
  `lightnvr-db-snapshot.sh` (backup API SQLite read-only, `integrity_check`,
  `journal_mode=DELETE`, retenção local 3, stamp) — Etapa 31.6: stamp **só
  após sucesso** (atômico+confirmado), espaço ≥ 200 MiB, `LNS_*` p/ testes.
- `lightnvr-db-snapshot.timer`: diário às **05:29** (`Persistent=true`,
  `RandomizedDelaySec=60`) — produtor **preemptivo** do fluxo normal; termina
  antes do `backup-restic` (05:37), que **exige** o snapshot recente (≤ 26 h)
  ou **self-heal** (Etapa 31.6).