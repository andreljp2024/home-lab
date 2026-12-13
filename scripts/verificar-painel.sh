#!/usr/bin/env bash
# Diagnóstico local. Não altera serviços, permissões ou configuração.
set -uo pipefail
modo=${1:---antes}
case "$modo" in
  --antes|--depois) ;;
  *) echo 'Uso: bash scripts/verificar-painel.sh [--antes|--depois]' >&2; exit 2 ;;
esac
cd /opt/docker || exit 1
falhas=0
verificar() {
  local nome=$1
  shift
  if "$@" >/dev/null 2>&1; then
    printf 'OK     %s\n' "$nome"
  else
    printf 'FALHA  %s\n' "$nome"
    falhas=$((falhas+1))
  fi
}
verificar 'Execução como administrador do host' test "$(id -u)" = 0
verificar 'Node 24 ou superior no PATH do serviço' env PATH=/usr/local/bin:/usr/bin:/bin node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 24 ? 0 : 1)'
verificar 'Dependência express' node -e 'require.resolve("express")'
verificar 'Servidor compilado' node --check server.js
for arquivo in index.html painel.js painel.css; do
  verificar "Interface $arquivo" test -s "static/fail2ban/$arquivo"
done
verificar 'Grupo homelab-monitor' getent group homelab-monitor
verificar 'Configuração privada com admin e endereço local' /usr/bin/python3 - <<'PY'
from pathlib import Path
import stat
p = Path('secrets/gateway.env')
s = p.lstat()
if not stat.S_ISREG(s.st_mode) or s.st_uid != 0 or s.st_mode & 0o077:
    raise SystemExit(1)
valores = {}
for linha in p.read_text().splitlines():
    if '=' in linha and not linha.lstrip().startswith('#'):
        k, v = linha.split('=', 1)
        valores[k.strip()] = v.strip().strip(chr(34)+chr(39))
ok = (valores.get('HOST','127.0.0.1') == '127.0.0.1'
      and valores.get('PORT','3000') == '3000'
      and valores.get('GATEWAY_ADMIN_PASSWORD')
      and valores.get('FAIL2BAN_STATUS_FILE','/run/homelab-fail2ban/status.json')
          == '/run/homelab-fail2ban/status.json')
raise SystemExit(0 if ok else 1)
PY
verificar 'Unidades systemd válidas' systemd-analyze verify systemd/homelab-{gateway,fail2ban}.service systemd/homelab-fail2ban.timer
verificar 'Fail2Ban ativo' systemctl is-active fail2ban.service
verificar 'Coleta completa com pelo menos uma jail' timeout 25 /usr/bin/python3 -B - <<'PY'
from scripts.coletar_fail2ban import coletar
jails = coletar()
raise SystemExit(0 if jails and all(None not in j.values() for j in jails) else 1)
PY
if [[ $modo == --antes ]]; then
  verificar 'Porta local 3000 disponível' /usr/bin/python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",3000))'
else
  for unidade in homelab-fail2ban.timer homelab-gateway.service; do
    verificar "$unidade ativo" systemctl is-active "$unidade"
  done
  verificar 'Dados recentes e legíveis pelo grupo' /usr/bin/python3 - <<'PY'
import grp,json,time
from pathlib import Path
p = Path('/run/homelab-fail2ban/status.json')
gid = grp.getgrnam('homelab-monitor').gr_gid
s = p.stat()
d = json.loads(p.read_text())
ok = (s.st_gid == gid and s.st_mode & 0o777 == 0o640
      and p.parent.stat().st_gid == gid and p.parent.stat().st_mode & 0o010
      and 0 <= time.time()*1000 - d['collectedAt'] <= 90000 and d['jails'])
raise SystemExit(0 if ok else 1)
PY
  base=http://127.0.0.1:3000
  verificar 'Página de login' curl --noproxy '*' -fsS --max-time 4 "$base/fail2ban/"
  verificar 'Gateway pronto' curl --noproxy '*' -fsS --max-time 4 "$base/api/v1/health/ready"
  codigo=$(curl --noproxy '*' -s --max-time 4 -o /dev/null -w '%{http_code}' "$base/api/v1/fail2ban/status")
  verificar 'API exige login' test "$codigo" = 401
fi
printf 'Pendências: %d\n' "$falhas"
(( falhas == 0 ))
