#!/usr/bin/env bash
#
# backup-home-server.sh — backup primario do Home Server "homelab" (Etapa 17).
#
# Uso:   /opt/scripts/backup-home-server.sh
#
# Caracteristicas:
#   - valida espaco disponivel antes de comecar;
#   - coleta inventarios (Docker + host);
#   - copia configuracoes preservando permissoes;
#   - inclui snapshot consistente do banco do Home Assistant;
#   - gera tar.gz + SHA-256 e valida a integridade;
#   - mantem os 2 backups mais recentes (atual + anterior);
#   - INCLUI secrets/ para permitir a recuperacao, mas NAO imprime o
#     conteudo (arquivo 600; tratar como sensivel);
#   - falha de forma segura (nao apaga backups antigos sem validar o novo).
#
set -euo pipefail
umask 077

LOG()  { printf '%s  %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"; }
ERRO() { printf 'ERRO: %s\n' "$*" >&2; }

if [ "$(id -u)" -ne 0 ]; then
  ERRO "execute como root."
  exit 1
fi

DEST=/opt/docker/backups/system
STAMP=$(date +%Y%m%d-%H%M%S)
ARCHIVE="$DEST/home-server-$STAMP.tar.gz"
SHAFILE="$ARCHIVE.sha256"
RETENCAO=2
ESPACO_MIN_KB=$((5 * 1024 * 1024))   # 5 GiB

mkdir -p "$DEST"
chmod 700 "$DEST"

WORK="$(mktemp -d "$DEST/.stage.XXXXXX")"
cleanup() { rm -rf "$WORK"; }
trap cleanup EXIT

# --- 1. validar espaco disponivel -----------------------------------------
DISPONIVEL_KB=$(df -Pk "$DEST" | awk 'NR==2{print $4}')
if [ "$DISPONIVEL_KB" -lt "$ESPACO_MIN_KB" ]; then
  ERRO "espaco insuficiente em $DEST (${DISPONIVEL_KB}KB < ${ESPACO_MIN_KB}KB)."
  exit 1
fi
LOG "espaco disponivel: $((DISPONIVEL_KB / 1024 / 1024)) GiB"

# --- 2. diretorio de execucao ---------------------------------------------
mkdir -p "$WORK/source/opt-docker" "$WORK/system" \
         "$WORK/manifests" "$WORK/homeassistant" "$WORK/recovery"
LOG "area de trabalho: $WORK"

# --- 3. coletar inventarios ------------------------------------------------
if command -v docker >/dev/null 2>&1; then
  docker ps -a   --format '{{.Names}}\t{{.Image}}\t{{.Status}}'          > "$WORK/manifests/docker-ps.txt"      2>&1 || true
  docker images      --format '{{.Repository}}:{{.Tag}}\t{{.Size}}'      > "$WORK/manifests/docker-images.txt"  2>&1 || true
  docker volume ls   --format '{{.Driver}}\t{{.Name}}'                   > "$WORK/manifests/docker-volumes.txt" 2>&1 || true
  docker network ls  --format '{{.Driver}}\t{{.Name}}'                   > "$WORK/manifests/docker-networks.txt" 2>&1 || true
  docker info          > "$WORK/manifests/docker-info.txt"   2>&1 || true
  docker info --format '{{range .Plugins.Volume}}{{.}} {{end}}' >/dev/null 2>&1 || true
  for c in $(docker ps -a --format '{{.Names}}'); do
    echo "### $c"
    docker inspect "$c" --format '{{range .Mounts}}[{{.Type}}] {{.Source}} -> {{.Destination}} rw={{.RW}}{{"\n"}}{{end}}'
    echo
  done > "$WORK/manifests/docker-mounts.txt" 2>&1 || true
fi

{
  hostnamectl 2>/dev/null
  echo; uname -a; echo
  lsblk -o NAME,SIZE,FSTYPE,MOUNTPOINT,UUID 2>/dev/null
  echo; findmnt -o TARGET,SOURCE,FSTYPE,OPTIONS 2>/dev/null | grep -vE 'overlay|docker/netns'
  echo; df -hT 2>/dev/null
  echo; ip -br addr 2>/dev/null
  echo; ip route 2>/dev/null
  echo; ss -lntup 2>/dev/null
  echo; systemctl list-unit-files --state=enabled --no-legend 2>/dev/null
  echo; systemctl --failed --no-legend 2>/dev/null
  echo; free -h
} > "$WORK/manifests/host-inventory.txt" 2>&1 || true
LOG "inventarios coletados"

# --- 4. copiar configs do host (preservando permissoes) --------------------
SISTEMA_PATHS="
etc/fstab etc/crypttab etc/hostname etc/hosts etc/os-release
etc/dhcpcd.conf etc/network/interfaces etc/default/grub
etc/ssh/sshd_config etc/ssh/sshd_config.d
etc/docker/daemon.json
etc/sysctl.conf etc/sysctl.d
etc/cron.d
etc/logrotate.d
 etc/lvm/lvmlocal.conf
 etc/systemd/system/homelab-firewall.service
 etc/systemd/system/lightnvr-storage-guard.service
 etc/systemd/system/lightnvr-storage-guard.timer
 etc/systemd/system/docker.service.d
etc/systemd/system/postboot-validate.service
"
for p in $SISTEMA_PATHS; do
  case "$p" in
    *'*'*) [ -e /$p ] && cp -a --parents "/$p" "$WORK/system/" ;;
    *)     [ -e "/$p" ] && cp -a --parents "/$p" "$WORK/system/" ;;
  esac
done
LOG "configs do host copiadas"

# --- 5. copiar estrutura /opt/docker (preservando permissoes) --------------
ITENS="stacks config configs static data secrets certs scripts templates networks backup-configs .envs README.md ARCHITECTURE.md README-estrutura.txt"
for it in $ITENS; do
  [ -e "/opt/docker/$it" ] || continue
  rsync -a --numeric-ids \
    --exclude 'lightnvr/var-log/' \
    --exclude 'homeassistant/*.db' \
    --exclude 'homeassistant/*.db-wal' \
    --exclude 'homeassistant/*.db-shm' \
    --exclude 'homeassistant/home-assistant.log*' \
    --exclude '__pycache__/' \
    --exclude '*.pyc' \
    "/opt/docker/$it" "$WORK/source/opt-docker/"
done
LOG "estrutura /opt/docker copiada"

# --- 6. snapshot consistente do Home Assistant (Etapa 13) ------------------
if [ -x /opt/docker/scripts/backup-homeassistant.sh ] && command -v docker >/dev/null 2>&1; then
  if /opt/docker/scripts/backup-homeassistant.sh >/dev/null 2>&1; then
    HA_NOVO=$(ls -1t /opt/docker/backups/homeassistant/ha-config-*.tar.gz 2>/dev/null | head -1 || true)
    if [ -n "$HA_NOVO" ]; then
      cp -a "$HA_NOVO" "$WORK/homeassistant/"
      LOG "snapshot consistente do HA incluido: $(basename "$HA_NOVO")"
    fi
  else
    LOG "aviso: backup-homeassistant.sh falhou; HA segue com as configs copiadas"
  fi
fi

# --- 7. documentacao de recuperacao ----------------------------------------
for doc in /opt/docker/backups/README.md /opt/docker/backups/PLANO-EVOLUCAO.md /opt/docker/backups/system/recovery/RECONSTRUCTION.md; do
  [ -f "$doc" ] && cp -a "$doc" "$WORK/recovery/"
done
LOG "documentacao de recuperacao incluida"

# --- 8. gerar arquivo de backup --------------------------------------------
tar czf "$ARCHIVE" -C "$WORK" .
chmod 600 "$ARCHIVE"
LOG "arquivo gerado: $ARCHIVE ($(du -h "$ARCHIVE" | cut -f1))"

# --- 9. checksum + validacao -----------------------------------------------
( cd "$DEST" && sha256sum "$(basename "$ARCHIVE")" > "$(basename "$SHAFILE")" )
chmod 600 "$SHAFILE"

if ! tar -tzf "$ARCHIVE" >/dev/null 2>&1; then
  ERRO "arquivo tar.gz invalido; backup descartado."
  rm -f "$ARCHIVE" "$SHAFILE"
  exit 1
fi

if ! ( cd "$DEST" && sha256sum -c "$(basename "$SHAFILE")" >/dev/null 2>&1 ); then
  ERRO "checksum nao confere; backup descartado."
  rm -f "$ARCHIVE" "$SHAFILE"
  exit 1
fi
LOG "integridade validada (tar ok + sha256 ok)"

# --- 10. publicar copias legiveis da ultima execucao -----------------------
mkdir -p "$DEST/etc" "$DEST/manifests" "$DEST/recovery"
rsync -a --delete "$WORK/system/etc/" "$DEST/etc/"       2>/dev/null || true
rsync -a --delete "$WORK/manifests/" "$DEST/manifests/"  2>/dev/null || true
rsync -a --delete "$WORK/recovery/"  "$DEST/recovery/"   2>/dev/null || true
LOG "copias legiveis atualizadas em $DEST/{etc,manifests,recovery}"

# --- 11. retencao (atual + anterior) ---------------------------------------
mapfile -t ANTIGOS < <(ls -1t "$DEST"/home-server-*.tar.gz 2>/dev/null | tail -n +$((RETENCAO + 1)))
for f in "${ANTIGOS[@]:-}"; do
  [ -n "$f" ] && [ -f "$f" ] && { rm -f "$f" "$f.sha256"; LOG "removido backup antigo: $(basename "$f")"; }
done

LOG "backup concluido com sucesso: $(basename "$ARCHIVE")"
exit 0
