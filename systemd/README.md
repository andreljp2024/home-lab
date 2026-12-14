# systemd/ — Units versionadas (Etapa 31.1)

Representação **declarativa/versionada** das units de backup/snapshot e de
auditoria pós-reboot no repositório (Etapa 31.1; MikroDash desde ADR-031;
`audit-pos-reboot` versionada em 2026-12-08). A instalação no Debian deve ser conferida separadamente.

O [guia do Fail2Ban](../stacks/FAIL2BAN.md) cobre a ativação de
[homelab-gateway.service](homelab-gateway.service), do
[coletor](homelab-fail2ban.service) e do [timer](homelab-fail2ban.timer).
As credenciais ficam fora do Git.

## Arquivos

| Arquivo | Instalação no host |
|---|---|
| `backup-restic.service` | `/etc/systemd/system/backup-restic.service` |
| `backup-restic.timer` | `/etc/systemd/system/backup-restic.timer` |
| `lightnvr-db-snapshot.service` | `/etc/systemd/system/lightnvr-db-snapshot.service` |
| `lightnvr-db-snapshot.timer` | `/etc/systemd/system/lightnvr-db-snapshot.timer` |
| `mikrodash-db-snapshot.service` | `/etc/systemd/system/mikrodash-db-snapshot.service` |
| `mikrodash-db-snapshot.timer` | `/etc/systemd/system/mikrodash-db-snapshot.timer` |
| `dooria-db-snapshot.service` | `/etc/systemd/system/dooria-db-snapshot.service` |
| `dooria-db-snapshot.timer` | `/etc/systemd/system/dooria-db-snapshot.timer` |
| `cloudreve-db-snapshot.service` | `/etc/systemd/system/cloudreve-db-snapshot.service` |
| `cloudreve-db-snapshot.timer` | `/etc/systemd/system/cloudreve-db-snapshot.timer` |
| `audit-pos-reboot.service` | `/etc/systemd/system/audit-pos-reboot.service` |
| `homelab-firewall.service` | `/etc/systemd/system/homelab-firewall.service` |
| `homelab-health.service` | `/etc/systemd/system/homelab-health.service` |
| `homelab-health.timer` | `/etc/systemd/system/homelab-health.timer` |
| `lightnvr-storage-guard.service` | `/etc/systemd/system/lightnvr-storage-guard.service` |
| `lightnvr-storage-guard.timer` | `/etc/systemd/system/lightnvr-storage-guard.timer` |
| `postboot-validate.service` | `/etc/systemd/system/postboot-validate.service` |

## Instalar (host novo / rebuild)

```bash
install -m 644 systemd/backup-restic.service /etc/systemd/system/
install -m 644 systemd/backup-restic.timer  /etc/systemd/system/
install -m 644 systemd/lightnvr-db-snapshot.service /etc/systemd/system/
install -m 644 systemd/lightnvr-db-snapshot.timer  /etc/systemd/system/
install -m 644 systemd/mikrodash-db-snapshot.service /etc/systemd/system/
install -m 644 systemd/mikrodash-db-snapshot.timer  /etc/systemd/system/
install -m 644 systemd/dooria-db-snapshot.service /etc/systemd/system/
install -m 644 systemd/dooria-db-snapshot.timer  /etc/systemd/system/
install -m 644 systemd/cloudreve-db-snapshot.service /etc/systemd/system/
install -m 644 systemd/cloudreve-db-snapshot.timer  /etc/systemd/system/
install -m 644 systemd/audit-pos-reboot.service /etc/systemd/system/
install -m 644 systemd/homelab-firewall.service /etc/systemd/system/
install -m 644 systemd/homelab-health.service /etc/systemd/system/
install -m 644 systemd/homelab-health.timer /etc/systemd/system/
install -m 644 systemd/lightnvr-storage-guard.service /etc/systemd/system/
install -m 644 systemd/lightnvr-storage-guard.timer /etc/systemd/system/
install -m 644 systemd/postboot-validate.service /etc/systemd/system/
# dirs/arquivo exigidos pelo sandbox (ReadWritePaths) — precisam existir ANTES:
install -d -m 700 /var/backups/mikrodash
install -d -m 700 /var/backups/dooria
install -d -m 700 /var/backups/cloudreve
install -m 600 /dev/null /var/log/mikrodash-db-snapshot.log
install -m 600 /dev/null /var/log/dooria-db-snapshot.log
install -m 600 /dev/null /var/log/cloudreve-db-snapshot.log
systemctl daemon-reload
systemctl enable --now backup-restic.timer
systemctl enable --now lightnvr-db-snapshot.timer
systemctl enable --now mikrodash-db-snapshot.timer
systemctl enable --now dooria-db-snapshot.timer
systemctl enable --now cloudreve-db-snapshot.timer
# operacionais do host (Etapa 16/18/23 + validação de boot)
systemctl enable homelab-firewall.service
systemctl enable --now homelab-health.timer
systemctl enable --now lightnvr-storage-guard.timer
systemctl enable postboot-validate.service
systemctl enable audit-pos-reboot.service
systemctl list-timers backup-restic.timer lightnvr-db-snapshot.timer mikrodash-db-snapshot.timer dooria-db-snapshot.timer cloudreve-db-snapshot.timer homelab-health.timer lightnvr-storage-guard.timer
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
>
> A service `mikrodash-db-snapshot` depende de
> `/opt/docker/scripts/mikrodash-db-snapshot.sh` (SQLite Online Backup API do
> `mikrodash.db`, `quick_check`/`integrity_check`, retenção 7) e é **fonte** do
> `backup-restic.service`; o banco ativo/`-wal`/`-shm` é **excluído**. Requer
> `/var/backups/mikrodash` (700) e o log pré-criados — ver
> `stacks/management/mikrodash/README.md` e ADR-031.
>
> A service `dooria-db-snapshot` depende de
> `/opt/docker/stacks/dooria/scripts/db-snapshot.sh` (dump `pg_dump -Fc`
> consistente do Postgres do DoorIA) e é **fonte** do `backup-restic.service`
> (o data dir ativo `/opt/docker/data/dooria/postgres/` é **excluído**). Requer
> `/var/backups/dooria` (700) e o log pré-criados — ver `stacks/dooria/README.md`.
>
> A service `cloudreve-db-snapshot` depende de
> `/opt/docker/scripts/cloudreve-db-snapshot.sh` (SQLite Online Backup API do
> `cloudreve.db`, `quick_check`/`integrity_check`, retenção 7) e é **fonte** do
> `backup-restic.service`; o banco ativo/`-wal`/`-shm` é **excluído**, enquanto
> `uploads/` continua no restic. Requer `/var/backups/cloudreve` (700) e o log
> pré-criados — ver `docs/services/cloudreve/BACKUP-RESTORE.md`.

## Verificar sincronia host ↔ repo

```bash
diff -q /etc/systemd/system/backup-restic.service systemd/backup-restic.service
diff -q /etc/systemd/system/backup-restic.timer  systemd/backup-restic.timer
diff -q /etc/systemd/system/lightnvr-db-snapshot.service systemd/lightnvr-db-snapshot.service
diff -q /etc/systemd/system/lightnvr-db-snapshot.timer  systemd/lightnvr-db-snapshot.timer
diff -q /etc/systemd/system/mikrodash-db-snapshot.service systemd/mikrodash-db-snapshot.service
diff -q /etc/systemd/system/mikrodash-db-snapshot.timer  systemd/mikrodash-db-snapshot.timer
diff -q /etc/systemd/system/dooria-db-snapshot.service systemd/dooria-db-snapshot.service
diff -q /etc/systemd/system/dooria-db-snapshot.timer  systemd/dooria-db-snapshot.timer
diff -q /etc/systemd/system/cloudreve-db-snapshot.service systemd/cloudreve-db-snapshot.service
diff -q /etc/systemd/system/cloudreve-db-snapshot.timer  systemd/cloudreve-db-snapshot.timer
diff -q /etc/systemd/system/audit-pos-reboot.service  systemd/audit-pos-reboot.service
diff -q /etc/systemd/system/homelab-firewall.service  systemd/homelab-firewall.service
diff -q /etc/systemd/system/homelab-health.service    systemd/homelab-health.service
diff -q /etc/systemd/system/homelab-health.timer      systemd/homelab-health.timer
diff -q /etc/systemd/system/lightnvr-storage-guard.service systemd/lightnvr-storage-guard.service
diff -q /etc/systemd/system/lightnvr-storage-guard.timer  systemd/lightnvr-storage-guard.timer
diff -q /etc/systemd/system/postboot-validate.service systemd/postboot-validate.service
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
- `mikrodash-db-snapshot.service` (ADR-031): `Type=oneshot`,
  `ProtectSystem=strict`, `NoNewPrivileges`, `ReadOnlyPaths` sobre
  `/opt/docker/data/management/mikrodash`, escrita restrita a
  `/var/backups/mikrodash`, `…/monitoring/state`, `/run` e
  `/var/log/mikrodash-db-snapshot.log`; `flock` via script. Executa
  `mikrodash-db-snapshot.sh` (backup online, `journal_mode=DELETE`, retenção
  7, stamp só após sucesso, mínimo 4 KiB no health-check).
- `mikrodash-db-snapshot.timer`: diário às **05:31** (`Persistent=true`,
  `RandomizedDelaySec=60`) — entre LightNVR (05:29) e DoorIA/restic. O
  `backup-restic` consome `/var/backups/mikrodash` às 05:37.
- `dooria-db-snapshot.service` (ADR-027): `Type=oneshot`, hardening idêntico
  (`ProtectSystem=strict`, `NoNewPrivileges`, escrita restrita a
  `/var/backups/dooria`, `…/monitoring/state`, `/run`,
  `/var/log/dooria-db-snapshot.log`), `flock` via script. Executa
  `stacks/dooria/scripts/db-snapshot.sh` (`pg_dump -Fc` via socket local do
  container, validação `PGDMP`+`pg_restore -l`, `chmod 600`, publicação atômica,
  retenção local 3, stamp só após sucesso).
- `dooria-db-snapshot.timer`: diário às **05:33** (`Persistent=true`,
  `RandomizedDelaySec=60`) — entre o LightNVR (05:29) e o `backup-restic`
  (05:37), que consome `/var/backups/dooria` como fonte do banco do DoorIA.
- `audit-pos-reboot.service` (2026-12-08): `Type=oneshot`, `Nice=10`,
  `IOSchedulingClass=idle`, `After`/`Wants` do Docker, rede e mount do NVR.
  Executa `/opt/docker/scripts/audit-pos-reboot.sh` ~150 s após o boot; o
  kernel esperado é o **mais novo instalado** em `/boot` (não fixo), evitando
  falso FAIL quando o reboot aplica uma atualização de kernel. Grava
  `/opt/reports/pos-reboot-audit-<boot_id>.txt` e o atalho
  `/opt/reports/pos-reboot-ultimo.txt`.
- **Units operacionais do host (2026-12-08):** `homelab-firewall.service`
  (Etapa 16, `scripts/firewall.sh apply`), `homelab-health.service`/`.timer`
  (Etapas 18/20, `monitoring/alert-engine.sh` a cada 5 min),
  `lightnvr-storage-guard.service`/`.timer` (Etapa 23,
  `/opt/scripts/lightnvr-storage-guard.sh` a cada 2 min) e
  `postboot-validate.service` (`/opt/scripts/postboot-validate.sh`, ~120 s após
  o boot). As cópias são **byte-a-byte** idênticas às do host; os scripts de
  `/opt/scripts/` estão versionados em `host/scripts/` (ver `host/README.md`).