#!/usr/bin/env bash
# =========================================================================
# restic-backup-common.sh — configuracao COMUM dos backups restic (A1.2).
#
# Fonte de verdade unica de fontes, exclusoes, tag e retencao usada pelos
# scripts de backup (hoje: backup-restic.sh; futuro: backup-restic-offsite.sh).
# Objetivo (spec A1.2): alterar fonte/exclusao UMA vez e manter local e
# remoto consistentes — sem duplicar listas em dois scripts.
#
# Este arquivo e apenas SUBSTITUIDO (source) pelos scripts de backup.
# NAO o execute diretamente e NAO coloque aqui valores especificos de
# repositorio (caminho, senha, stamp, lock, log) — isso fica em cada script.
# =========================================================================

# --- tag dos snapshots ------------------------------------------------------
RESTIC_TAG=homelab

# --- retencao (7 diarios + 4 semanais + 3 mensais) --------------------------
# Mesma retencao local e remota (desenho A1, PLANO-EVOLUCAO.md).
RET_DAILY=7        # manter 7 backups diarios
RET_WEEKLY=4       # manter 4 backups semanais
RET_MONTHLY=3      # manter 3 backups mensais

# --- fontes (categorias B: criticas e nao reproduziveis pelo Git) -----------
# /var/backups/lightnvr  = snapshots consistentes do LightNVR (Etapa 31.5);
# /var/backups/dooria    = snapshots consistentes do Postgres do DoorIA
#                          (stacks/dooria/scripts/db-snapshot.sh);
# /var/backups/mikrodash = snapshots consistentes do SQLite do MikroDash
#                          (scripts/mikrodash-db-snapshot.sh);
# /var/backups/cloudreve = snapshots consistentes do SQLite do Cloudreve
#                          (scripts/cloudreve-db-snapshot.sh);
# os bancos ATIVOS nao sao fonte (excluidos abaixo).
RESTIC_SOURCES=(
  /opt/docker
  /opt/scripts
  /opt/reports
  /var/backups/lightnvr
  /var/backups/dooria
  /var/backups/mikrodash
  /var/backups/cloudreve
  /etc/cron.d
  /etc/systemd/system/homelab-health.timer
  /etc/systemd/system/homelab-health.service
  /etc/systemd/system/homelab-firewall.service
  /etc/systemd/system/lightnvr-storage-guard.service
  /etc/systemd/system/lightnvr-storage-guard.timer
  /etc/systemd/system/postboot-validate.service
  /etc/systemd/system/docker.service.d
)

# --- exclusoes --------------------------------------------------------------
#   database/ do lightnvr        - banco ATIVO em voo NAO e fonte; a fonte e
#                                  o snapshot consistente em /var/backups/lightnvr
#   dooria/postgres/ do DoorIA   - data dir do Postgres ATIVO "em voo"; a fonte
#                                  e o dump consistente em /var/backups/dooria
#   lightnvr/var-log             - logs do NVR (descartaveis)
#   kuma error.log               - 146 MiB+, log regeneravel
#   *.bak-* / *.backups          - copias internas do propio lightnvr.db (160MiB)
#   *.tmp                        - artefatos temporarios de snapshot
#   gravity*/pihole-FTL*         - dbs regeneraveis pelo Pi-hole (legado/rollback)
#   adguard/work/                - querylog/stats/cache do AdGuard (regeneraveis);
#                                  conf/AdGuardHome.yaml e a fonte
#   www do lightnvr              - interface web, reproduzida pela imagem
#   *.log                        - logs (descartaveis)
#   .git, __pycache__, *.pyc    - repos internos / artefatos Python
#   var/log/*, crash, sessions  - estado temporario do lightnvr
RESTIC_EXCLUDES=(
  '/opt/docker/data/lightnvr/var-log/'
  '/opt/docker/data/lightnvr/var-lib/lightnvr/www/'
  '/opt/docker/data/lightnvr/var-lib/lightnvr/data/database/'
  '/opt/docker/data/dooria/postgres/'
  '/opt/docker/data/management/mikrodash/mikrodash.db'
  '/opt/docker/data/management/mikrodash/mikrodash.db-wal'
  '/opt/docker/data/management/mikrodash/mikrodash.db-shm'
  # Cloudreve: o SQLite ATIVO fica em voo; a fonte e o snapshot consistente em
  # /var/backups/cloudreve. uploads/ continua sendo fonte (dados do usuario).
  '/opt/docker/data/cloudreve/cloudreve.db'
  '/opt/docker/data/cloudreve/cloudreve.db-wal'
  '/opt/docker/data/cloudreve/cloudreve.db-shm'
  # Nasnet Panel: cache SQLite por RB, regeneravel e gravado em voo (WAL);
  # a fonte de verdade e o RouterOS. Config/compose seguem no /opt/docker.
  '/opt/docker/data/management/nasnet-panel/*.db'
  '/opt/docker/data/management/nasnet-panel/*.db-wal'
  '/opt/docker/data/management/nasnet-panel/*.db-shm'
  '/opt/docker/data/management/uptime-kuma/error.log'
  '/opt/docker/data/adguard/work/'
  '*.bak-*'
  '*.backups'
  '*.tmp'
  'gravity.db'
  'gravity_old.db'
  'gravity.db-journal'
  'pihole-FTL.db'
  'pihole-FTL.db-wal'
  'pihole-FTL.db-shm'
  '/opt/docker/data/pihole/config/listsCache/'
  '/opt/docker/data/pihole/config/config_backups/'
  '/opt/docker/data/pihole/config/gravity_backups/'
  '*.log'
  '*.log.?'
  '/opt/docker/data/lightnvr/var-lib/lightnvr/data/database/*.backups'
  '.git/'
  '__pycache__/'
  '*.pyc'
  '/opt/docker/data/lightnvr/var-lib/lightnvr/data/models/'
)
