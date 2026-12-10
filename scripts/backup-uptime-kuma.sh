#!/bin/bash
# =========================================================================
# Backup do Uptime Kuma (Etapa 28, secao 25)
#
# Preserva:
#   - banco SQLite (kuma.db) via snapshot online (.backup), consistente mesmo
#     com o container em execucao e em modo WAL;
#   - db-config.json (backend do banco) e demais arquivos de /app/data;
#   - definicao declarativa (compose.yaml) e bootstrap.js.
#
# O tar contem hashes de senha e o segredo de 2FA: fica mode 600 no host e o
# conteudo nunca e reproduzido em relatorios.
# NAO envia para o HD do LightNVR (secao 26).
# =========================================================================
set -euo pipefail

CONTAINER=uptime-kuma
SRC=/opt/docker/data/management/uptime-kuma
STACK=/opt/docker/stacks/management/uptime-kuma
DEST=/opt/docker/backups/uptime-kuma
STAMP=$(date +%Y%m%d-%H%M%S)
OUT="$DEST/uptime-kuma-$STAMP.tar.gz"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$DEST" "$WORK/data" "$WORK/stack"

# --- 1. snapshot consistente do SQLite (sem parar o container) -------------
docker exec "$CONTAINER" sqlite3 /app/data/kuma.db ".backup '/tmp/kuma-snapshot.db'"
docker cp "$CONTAINER:/tmp/kuma-snapshot.db" "$WORK/data/kuma.db"
docker exec "$CONTAINER" rm -f /tmp/kuma-snapshot.db

# --- 2. demais dados persistentes (exceto WAL/SHM, ja incorporados) --------
for f in db-config.json docker-tls; do
  [ -e "$SRC/$f" ] && cp -a "$SRC/$f" "$WORK/data/" 2>/dev/null || true
done

# --- 3. definicao declarativa ---------------------------------------------
cp -a "$STACK/compose.yaml" "$WORK/stack/"
[ -e "$STACK/bootstrap.js" ] && cp -a "$STACK/bootstrap.js" "$WORK/stack/"

cat > "$WORK/RESTORE.txt" <<'EOF'
Restauracao do Uptime Kuma (Etapa 28):

1. Parar o servico:
     docker compose -f /opt/docker/stacks/management/uptime-kuma/compose.yaml down
2. Restaurar os dados (o banco deve ficar em .../data/management/uptime-kuma/kuma.db):
     tar -xzf uptime-kuma-<STAMP>.tar.gz -C /tmp/kuma-restore
     install -o root -g root -m 600 /tmp/kuma-restore/data/kuma.db \
       /opt/docker/data/management/uptime-kuma/kuma.db
     rm -f /opt/docker/data/management/uptime-kuma/kuma.db-wal \
           /opt/docker/data/management/uptime-kuma/kuma.db-shm
3. Subir novamente:
     docker compose -f /opt/docker/stacks/management/uptime-kuma/compose.yaml up -d
4. Validar: https://uptime.home.arpa (login admin + 2FA).
   A senha do admin esta em /root/.kuma-admin-pass e o segredo 2FA em
   /root/.kuma-2fa (ambos fora do servidor no fluxo normal).
EOF

tar -czf "$OUT" -C "$WORK" .
chmod 600 "$OUT"

# integridade do tar + checksum
tar -tzf "$OUT" >/dev/null
sha256sum "$OUT" > "$OUT.sha256"
chmod 600 "$OUT.sha256"

# retencao: 5 backups mais recentes
ls -1t "$DEST"/uptime-kuma-*.tar.gz 2>/dev/null | tail -n +6 | while read -r old; do
  rm -f "$old" "$old.sha256"
done

echo "$(date '+%Y-%m-%d %H:%M:%S') backup ok: $OUT ($(stat -c%s "$OUT") bytes)"
