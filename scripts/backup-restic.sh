#!/usr/bin/env bash
# =========================================================================
# backup-restic.sh — backup local cifrado com restic (Etapa 31).
#
# Estrategia:
#   - repositório restic cifrado em /var/backups/restic (fora do git);
#   - protege os dados criticos do Home Lab (categoria B) que NAO estao
#     no GitHub (secrets, .envs, certs, snapshots por servico, banco do
#     LightNVR, config do Pi-hole, cron/systemd, scripts, relatorios);
#   - dados reproduziveis pelo Git (composes, docs, maioria de config/)
#     NAO sao duplicados aqui sem justificativa;
#   - gravações do NVR e logs/gravidade regeneraveis sao EXCLUIDOS;
#   - retencao: 7 diarios + 4 semanais + 3 mensais (--prune);
#   - apos o backup roda `restic check` (integridade estrutural);
#   - marca timestamp do ultimo sucesso p/ o health-check (monitoramento);
#   - senha do repositorio em /var/backups/restic/.repo-password (600),
#     nunca em logs e nunca no Git.
#
# Retencao/espaco: com dedup e blob pack, snapshots diarios crescem pouco;
# o principale consumidor e o lightnvr.db (~90 MiB) que evolui a cada dia.
#
# Uso:   /opt/docker/scripts/backup-restic.sh
# Timer: backup-restic.timer (systemd) — ver /etc/systemd/system/
# =========================================================================
set -euo pipefail
umask 077
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

REPO=/var/backups/restic
PW=/var/backups/restic/.repo-password
LOG=/var/log/backup-restic.log
LOCK=/run/lock/backup-restic.lock
STAMP=/opt/docker/data/monitoring/state/backup-restic-last

RET_DAILY=7        # manter 7 backups diarios
RET_WEEKLY=4       # manter 4 backups semanais
RET_MONTHLY=3      # manter 3 backups mensais

LOG_MSG() { printf '%s  %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" | tee -a "$LOG"; }
ERRO()   { printf 'ERRO: %s\n' "$*" >&2; LOG_MSG "ERRO: $*"; }

if [ "$(id -u)" -ne 0 ]; then
  ERRO "execute como root."
  exit 1
fi

# --- impedir execucao concorrente ------------------------------------------
exec 9>"$LOCK"
if ! flock -n 9; then
  LOG_MSG "outra execucao em andamento; saindo."
  exit 0
fi

# --- pre-requisitos ---------------------------------------------------------
[ -d "$REPO" ] || { ERRO "repositorio $REPO nao existe (restic init).";        exit 1; }
[ -s "$PW" ]   || { ERRO "arquivo de senha ausente: $PW.";                     exit 1; }
command -v restic >/dev/null || { ERRO "restic nao instalado.";                exit 1; }
mkdir -p "$(dirname "$STAMP")" /var/backups/restic

export RESTIC_REPOSITORY="$REPO"
export RESTIC_PASSWORD_FILE="$PW"

# --- nice/ionice: nao prejudicar o kiosk/LightNVR (hardware limitado) -------
if command -v renice >/dev/null && [ -n "${BACKUP_RESTIC_NO_NICE:-}" ]; then
  : # teste: mantem prioridade normal
else
  renice -n 10 -p $$ >/dev/null 2>&1 || true
  ionice -c3 -p $$ >/dev/null 2>&1 || true
fi

LOG_MSG "=== inicio backup-local restic ==="

# --- backup (fontes + exclusoes) --------------------------------------------
# sources: /opt/docker, /opt/scripts, /opt/reports, e config de sistema local
# (cron + units systemd relevantes) nao reproduziveis unicamente pelo Git.
# exclusoes:
#   lightnvr/var-log            - logs do NVR (descartaveis)
#   kuma error.log              - 146 MiB+, log regeneravel
#   *.bak-* / *.backups         - copias internas do propio lightnvr.db (160MiB)
#   gravity*/pihole-FTL*        - dbs regeneraveis pelo Pi-hole
#   www do lightnvr             - interface web, reproduzida pela imagem
#   *.log                       - logs (descartaveis)
#   .git, __pycache__, *.pyc    - repos internos / artefatos Python
#   var/log/*, crash, sessions  - estado temporario do lightnvr
if ! restic backup \
    --tag homelab \
    --verbose 1 \
    --exclude '/opt/docker/data/lightnvr/var-log/' \
    --exclude '/opt/docker/data/lightnvr/var-lib/lightnvr/www/' \
    --exclude '/opt/docker/data/management/uptime-kuma/error.log' \
    --exclude '*.bak-*' \
    --exclude '*.backups' \
    --exclude 'gravity.db' \
    --exclude 'gravity_old.db' \
    --exclude 'gravity.db-journal' \
    --exclude 'pihole-FTL.db' \
    --exclude 'pihole-FTL.db-wal' \
    --exclude 'pihole-FTL.db-shm' \
    --exclude '/opt/docker/data/pihole/config/listsCache/' \
    --exclude '/opt/docker/data/pihole/config/config_backups/' \
    --exclude '/opt/docker/data/pihole/config/gravity_backups/' \
    --exclude '*.log' \
    --exclude '*.log.?' \
    --exclude '/opt/docker/data/lightnvr/var-lib/lightnvr/data/database/*.backups' \
    --exclude '.git/' \
    --exclude '__pycache__/' \
    --exclude '*.pyc' \
    --exclude '/opt/docker/data/lightnvr/var-lib/lightnvr/data/models/' \
    /opt/docker \
    /opt/scripts \
    /opt/reports \
    /etc/cron.d \
    /etc/systemd/system/homelab-health.timer \
    /etc/systemd/system/homelab-health.service \
    /etc/systemd/system/homelab-firewall.service \
    /etc/systemd/system/lightnvr-storage-guard.service \
    /etc/systemd/system/lightnvr-storage-guard.timer \
    /etc/systemd/system/postboot-validate.service \
    /etc/systemd/system/docker.service.d \
    >>"$LOG" 2>&1; then
  ERRO "restic backup falhou (ver $LOG)."
  exit 1
fi
LOG_MSG "backup concluido."

# --- retencao ---------------------------------------------------------------
if ! restic forget \
    --keep-daily "$RET_DAILY" --keep-weekly "$RET_WEEKLY" --keep-monthly "$RET_MONTHLY" \
    --prune >>"$LOG" 2>&1; then
  ERRO "restic forget/prune falhou (ver $LOG)."
  exit 1
fi
LOG_MSG "retencao aplicada (daily=$RET_DAILY weekly=$RET_WEEKLY monthly=$RET_MONTHLY)."

# --- integridade ------------------------------------------------------------
if ! restic check --with-cache >>"$LOG" 2>&1; then
  ERRO "restic check falhou (repositorio corrompido? ver $LOG)."
  exit 1
fi
LOG_MSG "integridade OK (restic check)."

# --- marca para monitoramento ----------------------------------------------
printf '%s\n' "$(date +%s)" > "$STAMP"
chmod 600 "$STAMP"

l=$(restic snapshots --latest 1 --json 2>/dev/null | tr -d '\n')
LOG_MSG "ultimo snapshot: $l"
LOG_MSG "=== fim backup-local restic (OK) ==="
exit 0