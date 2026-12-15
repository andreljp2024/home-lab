#!/usr/bin/env bash
# =========================================================================
# backup-restic.sh — backup local cifrado com restic (Etapa 31).
#
# Estrategia:
#   - repositório restic cifrado em /var/backups/restic (fora do git);
#   - protege os dados criticos do Home Lab (categoria B) que NAO estao
#     no GitHub (secrets, .envs, certs, snapshots por servico, banco do
#     LightNVR, config do AdGuard Home, cron/systemd, scripts, relatorios);
#   - dados reproduziveis pelo Git (composes, docs, maioria de config/)
#     NAO sao duplicados aqui sem justificativa;
#   - gravações do NVR e logs/gravidade regeneraveis sao EXCLUIDOS;
#   - retencao: 7 diarios + 4 semanais + 3 mensais (--prune);
#   - fontes, exclusoes, tag e retencao vem do config COMUM
#     scripts/restic-backup-common.sh (A1.2, compartilhado c/ o remoto);
#   - apos o backup roda `restic check` (integridade estrutural);
#   - marca timestamp do ultimo sucesso p/ o health-check (monitoramento);
#   - senha do repositorio em /var/backups/restic/.repo-password (600),
#     nunca em logs e nunca no Git.
#   - Etapa 31.5/31.6/31.7: o lightnvr.db ativo NAO e copiado "em voo". A
#     fonte do banco e o snapshot consistente gerado por
#     lightnvr-db-snapshot.sh (/var/backups/lightnvr/), que precisa passar
#     pelas validacoes atuais (stamp recente <=26h, associacao stamp->arquivo,
#     tamanho >= 1 MiB e magic header SQLite). Se o snapshot estiver ausente,
#     invalido ou velho, este script tenta PRODUZIR um novo snapshot (self-heal,
#     Etapa 31.6, ate 3 tentativas) e revalida; somente se o self-heal falhar ou
#     nao gerar um snapshot valido o backup e abortado (exit != 0). NUNCA existe
#     fallback para copiar o banco ativo em voo.
#
# Retencao/espaco: com dedup e blob pack, snapshots diarios crescem pouco;
# o principal consumidor sao os snapshots do lightnvr.db (~95 MiB/dia).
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

# A1.2: fontes, exclusoes, tag e retencao vêm do CONFIG COMUM compartilhado
# com o futuro backup remoto (restic-backup-common.sh) — fonte única da
# verdade; não duplicar listas neste script (spec A1.2 §13).
COMMON=/opt/docker/scripts/restic-backup-common.sh

# Etapa 31.5/31.6/31.7: snapshot consistente do LightNVR deve existir e ser recente.
# SNAP_MAX_AGE = idade (s) MAXIMA aceitavel do snapshot usado pelo backup.
# NAO e garantia de pertencer ao mesmo ciclo do timer (ver docs/stages/031.5 §13 — RPO).
SNAP_STAMP=/opt/docker/data/monitoring/state/lightnvr-db-snapshot-last
SNAP_MAX_AGE=93600     # 26h: snapshot diario as 05:29 deixa folga > 24h
SNAP_DIR=/var/backups/lightnvr
SNAP_SCRIPT=/opt/docker/scripts/lightnvr-db-snapshot.sh
# Etapa 31.7: o stamp e associado deterministicamente ao arquivo — o snapshot
# mais recente tem a hora no proprio nome (lightnvr-YYYYMMDD-HHMMSS.db) e deve
# distar no maximo SNAP_STAMP_SKEW segundos do stamp (mesma execucao do script).
# Tamanho minimo e magic header SQLite impedem um arquivo "qualquer" de valer por
# snapshot valido. Mesmos limites baratos do health-check (NAO rodar integrity
# check a cada backup — o snapshooter ja o faz na publicacao).
SNAP_STAMP_SKEW=600
SNAP_MIN_SIZE=1048576  # 1 MiB

LOG_MSG() { printf '%s  %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" | tee -a "$LOG"; }
ERRO()   { printf 'ERRO: %s\n' "$*" >&2; LOG_MSG "ERRO: $*"; }

# --- config comum (fontes/exclusoes/tag/retencao — A1.2) ---------------------
[ -f "$COMMON" ] || { ERRO "config comum ausente: $COMMON."; exit 1; }
# shellcheck source=scripts/restic-backup-common.sh
. "$COMMON"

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

# --- Etapa 31.5/31.6: exigir snapshot consistente do LightNVR recente -----------
# Orquestracao (Opcao C — self-heal, ver docs/stages/031.5 §13):
# os timers lightnvr-db-snapshot (05:29) e backup-restic (05:37) sao
# INDEPENDENTES (Persistent=true; horario nao e dependencia rigida). O restic
# so roda com snapshot valido (stamp presente, numerico, idade <= 26h). Se o
# stamp estiver ausente/velho, o backup TENTA produzir o snapshot (self-heal,
# com tentativas limitadas) e so ABORTA se nao conseguir — mantendo o fail-safe:
# NUNCA copiar o banco ativo "em voo".
# BACKUP_RESTIC_NO_SELFHEAL=1 desativa o self-heal (apenas testes).
SNAP_FRESH() {
  [ -f "$SNAP_STAMP" ] || return 1
  local snap_ts snap_age
  snap_ts=$(cat "$SNAP_STAMP" 2>/dev/null || echo 0)
  echo "$snap_ts" | grep -qE '^[0-9]+$' || return 1
  snap_age=$(( $(date +%s) - snap_ts ))
  [ "$snap_age" -ge 0 ] && [ "$snap_age" -le "$SNAP_MAX_AGE" ] || return 1
  SNAP_FILE=$(ls -1 "$SNAP_DIR"/lightnvr-*.db 2>/dev/null | sort | tail -1)
  [ -n "$SNAP_FILE" ] && [ -f "$SNAP_FILE" ] || return 1
  # Erro 31.7: associar stamp -> snapshot e exigir arquivo plausivel.
  # 1) o nome do snapshot mais recente (lightnvr-YYYYMMDD-HHMMSS.db) deve
  #    coincidir com o stamp dentro de SNAP_STAMP_SKEW s (mesma execucao);
  # 2) tamanho >= 1 MiB;
  # 3) magic header SQLite (16 bytes "SQLite format 3\0").
  local ts name_epoch skew size magic
  ts=$(basename "$SNAP_FILE" .db); ts=${ts#lightnvr-}   # YYYYMMDD-HHMMSS
  name_epoch=$(date -d "${ts:0:4}-${ts:4:2}-${ts:6:2} ${ts:9:2}:${ts:11:2}:${ts:13:2}" +%s 2>/dev/null || echo 0)
  skew=$(( name_epoch - snap_ts )); [ "${skew#-}" -le "$SNAP_STAMP_SKEW" ] || return 1
  SNAP_SIZE=$(stat -c %s "$SNAP_FILE" 2>/dev/null || echo 0)
  [ "$SNAP_SIZE" -ge "$SNAP_MIN_SIZE" ] || return 1
  magic=$(head -c 16 "$SNAP_FILE" 2>/dev/null | od -An -tx1 2>/dev/null | tr -d ' \n')
  [ "$magic" = "53514c69746520666f726d6174203300" ] || return 1
  python3 /opt/docker/scripts/validar_lightnvr.py "$SNAP_FILE" >>"$LOG" 2>&1 || return 1
  return 0
}

if ! SNAP_FRESH; then
  if [ -x "$SNAP_SCRIPT" ] && [ -z "${BACKUP_RESTIC_NO_SELFHEAL:-}" ]; then
    LOG_MSG "snapshot do lightnvr.db ausente/velho (stamp > ${SNAP_MAX_AGE}s) — gerando (self-heal) antes do backup."
    for attempt in 1 2 3; do
      if "$SNAP_SCRIPT" >>"$LOG" 2>&1; then
        SNAP_FRESH && break
      fi
      LOG_MSG "snapshot via self-heal falhou (tentativa ${attempt}) — mantendo abort apos limite."
      sleep 20
      if SNAP_FRESH; then
        break
      fi
    done
  fi
fi
if ! SNAP_FRESH; then
  ERRO "sem snapshot consistente RECENTE do lightnvr.db (<= 26h) mesmo apos self-heal — backup ABORTADO (nao copiar banco em voo)."
  exit 1
fi
SNAP_AGE=$(( $(date +%s) - $(cat "$SNAP_STAMP" 2>/dev/null || echo 0) ))
LOG_MSG "snapshot lightnvr.db OK: $(basename "$SNAP_FILE") (${SNAP_SIZE} B, ha ${SNAP_AGE}s, dentro de ${SNAP_MAX_AGE}s) — prosseguindo."

# --- nice/ionice: nao prejudicar o kiosk/LightNVR (hardware limitado) -------
if command -v renice >/dev/null && [ -n "${BACKUP_RESTIC_NO_NICE:-}" ]; then
  : # teste: mantem prioridade normal
else
  renice -n 10 -p $$ >/dev/null 2>&1 || true
  ionice -c3 -p $$ >/dev/null 2>&1 || true
fi

LOG_MSG "=== inicio backup-local restic ==="

# Preservar os demais dados mesmo se um dos três snapshots estiver atrasado.
PARCIAL=0
if ! python3 /opt/docker/scripts/verificar-snapshots.py >>"$LOG" 2>&1; then
  PARCIAL=1
  contador="${STAMP}-parciais"
  n=$(cat "$contador" 2>/dev/null || echo 0)
  [[ "$n" =~ ^[0-9]{1,8}$ ]] || n=0
  printf '%s\n' "$((10#$n + 1))" > "$contador.tmp"
  mv "$contador.tmp" "$contador"
  LOG_MSG "Snapshots adicionais pendentes. Cópia parcial sem retenção automática."
fi

# --- backup (fontes + exclusoes do CONFIG COMUM; A1.2) ----------------------
# As listas vivem em restic-backup-common.sh (fonte única da verdade,
# compartilhada com o backup remoto futuro) — o comentário completo das
# exclusões está lá. Este script só monta e executa o comando.
BACKUP_CMD=(restic backup --tag "$RESTIC_TAG" --verbose 1)
for ex in "${RESTIC_EXCLUDES[@]}"; do BACKUP_CMD+=(--exclude "$ex"); done
BACKUP_CMD+=("${RESTIC_SOURCES[@]}")
if ! "${BACKUP_CMD[@]}" >>"$LOG" 2>&1; then
  ERRO "restic backup falhou (ver $LOG)."
  exit 1
fi
LOG_MSG "backup concluido."

# --- integridade ------------------------------------------------------------
if ! restic check --with-cache >>"$LOG" 2>&1; then
  ERRO "restic check falhou (repositorio corrompido? ver $LOG)."
  exit 1
fi
LOG_MSG "integridade OK (restic check)."

if [ "$PARCIAL" -ne 0 ]; then
  ERRO "Cópia parcial. Verifique os snapshots no log. Marca de sucesso preservada."
  exit 1
fi

# --- retencao ---------------------------------------------------------------
# Agrupa por host: o padrao (host,paths) cria um grupo novo a cada mudanca
# historica de paths, entao snapshots antigos nunca expiram.
if ! restic forget \
    --group-by host \
    --keep-daily "$RET_DAILY" --keep-weekly "$RET_WEEKLY" --keep-monthly "$RET_MONTHLY" \
    --prune >>"$LOG" 2>&1; then
  ERRO "restic forget/prune falhou (ver $LOG)."
  exit 1
fi
LOG_MSG "retencao aplicada (daily=$RET_DAILY weekly=$RET_WEEKLY monthly=$RET_MONTHLY)."

# --- marca para monitoramento ----------------------------------------------
printf '%s\n' "$(date +%s)" > "$STAMP"
chmod 600 "$STAMP"
rm -f "${STAMP}-parciais"

l=$(restic snapshots --latest 1 --json 2>/dev/null | tr -d '\n')
LOG_MSG "ultimo snapshot: $l"
LOG_MSG "=== fim backup-local restic (OK) ==="
exit 0
