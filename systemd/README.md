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

## Instalar (host novo / rebuild)

```bash
install -m 644 systemd/backup-restic.service /etc/systemd/system/
install -m 644 systemd/backup-restic.timer  /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now backup-restic.timer
systemctl list-timers backup-restic.timer
```

> A service depende de `/opt/docker/scripts/backup-restic.sh` (versionado em
> `scripts/`) e do repositório `/var/backups/restic` (+ senha em
> `/var/backups/restic/.repo-password`, fora do Git). Ver
> `docs/stages/031-backup-offsite.md` e `REBUILD.md`.

## Verificar sincronia host ↔ repo

```bash
diff -q /etc/systemd/system/backup-restic.service systemd/backup-restic.service
diff -q /etc/systemd/system/backup-restic.timer  systemd/backup-restic.timer
sha256sum /etc/systemd/system/backup-restic.service systemd/backup-restic.service
```

## Rastreabilidade do conteúdo

- `backup-restic.service`: `Type=oneshot`, `Nice=10`, `IOSchedulingClass=idle`,
  `CPUQuota=50%`, `MemoryMax=512M`, `ProtectSystem=strict`, **`NoNewPrivileges=yes`**,
  `ReadWritePaths` restrito (escrita apenas em `/var/backups/restic`,
  `/var/lib/restic-cache`, `…/monitoring/state`, `/run` e
  `/var/log/backup-restic.log`), `flock` via script.
  Executa `backup-restic.sh` (exclusões, retenção 7/4/3, `restic check`).
  Hardening validado em 2026-10-07 (Etapa 31.1): `NoNewPrivileges` + caminho de
  log específico + `IOSchedulingClass=idle` (minúsculo) — o valor `Idle` era
  ignorado pelo systemd.
- `backup-restic.timer`: diário às **05:37** (`Persistent=true`,
  `RandomizedDelaySec=180`), RPO 24 h.