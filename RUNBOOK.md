# Runbook

Comandos operacionais do dia a dia. Tudo como `root` (ou console físico).
Não executar comandos destrutivos sem checklist.

## Conferência da homologação no Debian

Use estes comandos de leitura no servidor com o painel instalado.

```bash
cd /opt/docker
docker ps -a --format 'table {{.Names}}\t{{.Status}}'
findmnt /opt/lightnvr-recordings
dig @192.168.18.254 home.home.arpa A +short
dig +tcp @192.168.18.254 drive.home.arpa A +short
systemctl is-active homelab-gateway.service homelab-fail2ban.timer
curl -fsS http://127.0.0.1:3000/api/v1/health/ready
bash scripts/verificar-painel.sh --depois
```

- Compare os nomes com o [inventário](docs/services/inventory.md). O conjunto completo prevê 20 containers. Investigue ausências, reinícios e serviços em inicialização.
- Confirme o disco de gravação por UUID no [guia do LightNVR](stacks/lightnvr/README.md). Uma pasta vazia no SSD não comprova a montagem.
- As duas consultas DNS devem retornar `192.168.18.254`. Se houver divergência durante a troca, consulte a [reversão do DNS](stacks/adguardhome/README.md).
- A prontidão do gateway confirma que existe uma conta configurada. Confira separadamente a coleta administrativa do [Fail2Ban](stacks/FAIL2BAN.md). Antes da primeira ativação use `--antes` no lugar de `--depois`.

## Epson L3110

Veja [instalação, testes e reversão](stacks/epson/README.md). Confira a fila com `lpstat -p Epson_L3110 -a Epson_L3110` e a identificação do scanner com `bash stacks/epson/fila.sh --verificar`.

## Saúde geral

```bash
cat /opt/reports/health-current.txt
tail -n 30 /opt/docker/data/monitoring/logs/alerts.log
tail -n 20 /opt/docker/data/monitoring/logs/lightnvr-guard.log
systemctl --failed
systemctl is-active homelab-health.timer lightnvr-storage-guard.timer
```

## Containers

```bash
docker ps --format '{{.Names}}\t{{.Status}}'
docker stats --no-stream
docker logs --tail 50 <container>          # traefik|adguardhome|homeassistant|mosquitto|esphome|lightnvr
docker restart <container>
docker inspect <container> --format '{{.State.Health.Status}}'
```

## Docker

```bash
systemctl status docker
systemctl restart docker          # preserva containers (Etapa 24)
docker network ls
docker network inspect proxy automation
```

## Disco / armazenamento

```bash
df -h / /opt/lightnvr-recordings
findmnt /opt/lightnvr-recordings          # confirmar HDD
lsblk -f
ls -la /opt/lightnvr-recordings/
smartctl -a -d sat /dev/disk/by-id/ata-WDC_WD10SPZX-35Z10T0_WXR2AC0N5X6V | grep -Ei 'health|reallocat|pending|temperature'
```

Se o HDD não estiver montado — ver `RECOVERY.md` (montar por UUID):

```bash
mount UUID=204f585b-3f1d-4a77-b7fc-796ca8b1792c /opt/lightnvr-recordings
```

## Rede / DNS / HTTP

```bash
ip -br addr show enp6s0
ping -c2 192.168.18.1
dig @192.168.18.254 ha.home.arpa +short
dig @192.168.18.254 adguard.home.arpa +short
curl -kI https://ha.home.arpa
curl -kI https://nvr.home.arpa
curl -kI https://esphome.home.arpa      # 401 esperado (BasicAuth)
ss -tlnp
nft list ruleset | head
```

## LightNVR / câmeras

```bash
docker exec lightnvr ps aux | grep -i lightnvr        # se disponível
docker logs --since 10m lightnvr 2>&1 | grep -iE 'error|mp4writer'
tail -n 20 /opt/docker/data/monitoring/logs/lightnvr-guard.log
find /opt/lightnvr-recordings -type f -name '*.mp4' -mmin -5 | head
```

## Backup

```bash
ls -la /opt/docker/backups/*/
sha256sum -c /opt/docker/backups/<tipo>/<arquivo>.sha256
tar -tzf /opt/docker/backups/<tipo>/<arquivo>.tar.gz | head
/opt/scripts/backup-home-server.sh     # backup geral (hoje MANUAL)
```

## Home Assistant / MQTT

```bash
docker logs --tail 50 homeassistant
docker logs --tail 50 mosquitto
docker exec mosquitto mosquitto_sub -t '$SYS/broker/version' -C 1
```

## Timers / cron

```bash
systemctl list-timers --all | grep -E 'homelab-health|lightnvr-storage-guard'
systemctl status homelab-health.timer lightnvr-storage-guard.timer
cat /etc/cron.d/backup-homeassistant /etc/cron.d/backup-mosquitto /etc/cron.d/backup-esphome
```

## Logs do sistema

```bash
journalctl -p err --since '24 hours ago'
journalctl -u docker --since '1 hour ago'
journalctl -b -1                       # boot anterior
```

## Console local (Fluxbox + Chromium)

```bash
pgrep -a -x Xorg; pgrep -a -x fluxbox; pgrep -a -x chromium
pgrep -af '[h]omelab-kiosk'
journalctl -u systemd-logind --since '1 hour ago'
ls -la /home/andreljp/.config/chromium-kiosk
```

- Quiosque travado: `pkill -x chromium` (o launcher reabre com backoff).
- **Confirme que há um único launcher** antes de qualquer coisa:
  `pgrep -fc '^/bin/sh /usr/local/bin/homelab-kiosk'` tem que devolver `1`
  (a trava em `/tmp/homelab-kiosk.lock` impede uma segunda instância; se
  aparecer `outra instancia ativa (pid N)` no log, a segunda saiu sozinha).
  Lock órfã de processo morto é recuperada automaticamente pelo launcher.
- **Nunca** use `pkill -f '^/usr/local/bin/homelab-kiosk'`: o processo real é
  `/bin/sh /usr/local/bin/homelab-kiosk`, o `^` ancorado não casa e o launcher
  fica vivo ressuscitando o Chromium. Encerre por PID exato.
- Ver em qual monitor o painel foi aberto:
  `tail -n 20 ~/.config/homelab-kiosk.log | grep -E 'janela|saida de video'`.
  `--window-position=X,Y` = monitor externo; `(tela cheia do monitor primario)`
  = cabo da TV desconectado (ou o monitor não secundário).
- Painel travado numa tela errada depois de mexer no cabo: o launcher só
  recalcula a posição a cada start do Chromium, então force um restart
  (`pkill -x chromium`) depois de reconectar o monitor.
- Painel abrindo a **aba errada** (ex.: Live View do NVR em vez da Homepage):
  o launcher zera os dados de sessão do Chromium antes de cada start
  (`limpar_sessao`, `CHANGELOG.md` 2026-10-08). Se persistir, mate o Chromium
  (`pkill -x chromium`) e confira `~/.config/chromium-kiosk/Default/Preferences`
  (`profile.exit_type`) e a pasta `Default/Sessions/`.
- **Boot automático**: o `getty@tty1` faz **autologin** do `andreljp` (drop-in
  `/etc/systemd/system/getty@tty1.service.d/autologin.conf`) → `.bash_profile`
  → `startx` (sessão logind no seat0/tty1, com `-keeptty -auth`) → Fluxbox →
  kiosk. A unit `homelab-kiosk.service` ficou **desabilitada** como caminho
  alternativo: no boot ela subia um X **sem sessão logind** e o DRM era
  revogado ~5 s depois ("config/udev: removing GPU device" → "Server
  terminated successfully"), derrubando o quiosque. Se a sessão cair, o agetty
  reinicia em 5 s e re-loga (quiosque volta sozinho).
- O launcher espera o backend do quiosque responder HTTP 2xx (timeout 360 s)
  antes de abrir o Chromium — sem isso o boot branco fica até um reload manual.
- Reiniciar a sessão: `Ctrl+Alt+Q` (encerra); o getty reloga sozinho em ~5 s,
  ou `loginctl terminate-user andreljp`.
- Relançar a sessão do boot manualmente (após parar o X, ex. manutenção):
  `su - andreljp -c 'startx'` na `tty1`, ou reabilitar a unit de reserva
  (`systemctl enable --now homelab-kiosk.service` — só se não houver X).
- Voltar ao terminal de texto: `Ctrl+Alt+F1` (`chvt 1`).
- Sem interface gráfica: o host continua administrável por SSH/console de
  texto; Docker e serviços **não** dependem do X.
- Testar/relançar sem reboot: `su - andreljp -c 'startx -- :1 vt2'` (sessão
  paralela de teste); encerrar com `pkill -x Xorg`.
- Cuidado com `pkill -f <texto>`: o padrão pode casar com o próprio comando.
  Preferir `pkill -x` ou matar por PID.

### Tela / monitores (Etapa 30)

```bash
homelab-display status          # outputs, modo atual e perfil salvo
homelab-display-normal          # 0 graus
homelab-display-180             # invertida (notebook de cabeca p/ baixo)
homelab-display-90              # 90 graus
homelab-display-270             # 270 graus
homelab-display-notebook        # so o painel interno (desliga externo)
homelab-display-extend          # interno + HDMI a direita
homelab-display-mirror          # mesma imagem nos dois
homelab-display-hdmi            # so o monitor externo
homelab-display restore         # reaplica o perfil salvo
xrandr --query                  # diagnostico bruto
xrandr --output LVDS-1 --rotate normal   # recuperacao de tela girada
```

- Recuperação de tela inutilizável: `Ctrl+Alt+T` (xterm) e rodar
  `homelab-display-normal`, ou `Ctrl+Alt+F1` e executar como o usuário do
  console (`HOME=/home/andreljp`).
- Sem monitor externo nada quebra: o autostart cai em `notebook`/normal.

## Escalonamento

- Reboot: `REBOOT-CHECKLIST.md`
- Manutenção: `MAINTENANCE-CHECKLIST.md`
- Incidente: `INCIDENT-CHECKLIST.md`
- Recuperação: `RECOVERY.md`
- Rebuild: `REBUILD.md`
