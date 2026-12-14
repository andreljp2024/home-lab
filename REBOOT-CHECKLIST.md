# Checklist de Reboot

Procedimento para reiniciar o Home Server `homelab` com segurança.
Baseado no teste real da Etapa 24 (boot ~36 s; serviços completos ~2–3 min).

> **Estado (2026-12-08):** o reboot pendente para o kernel `6.12.121` foi
> **concluído** (`uname -r` = `6.12.121+deb13-amd64`; sem `reboot-required`).
> Este runbook permanece válido para **futuros** reboots.

## Antes

- [ ] Avisar usuários (HA/LightNVR ficam indisponíveis alguns minutos).
- [ ] `uptime` — registrar carga atual.
- [ ] `df -h / /opt/lightnvr-recordings` — confirmar HDD montado.
- [ ] `docker ps` — confirmar 20 containers após ativação da Epson.
- [ ] `findmnt /opt/lightnvr-recordings` — confirmar HDD por UUID montado.
- [ ] `tail -n 20 /opt/docker/data/monitoring/logs/alerts.log` — ver pendências.
- [ ] `systemctl list-timers --all | grep -E 'homelab-health|lightnvr-storage-guard|db-snapshot|backup-restic'`.
- [ ] Anotar `boot_id`: `cat /proc/sys/kernel/random/boot_id`.
- [ ] Confirmar kernel **em uso** × **instalado** e o motivo do reboot:
      `uname -r` e `cat /var/run/reboot-required.pkgs` (ex.: kernel novo
      instalado e kernel antigo ainda em uso).
- [ ] Opcional: backup manual do geral: `/opt/scripts/backup-home-server.sh`.

## Durante

- [ ] `systemctl reboot` (via console; **não existe `sudo`** — a sessão já é
      root). Reiniciar a rede ou trocar o IP derruba a sessão SSH — use o
      console físico/`tty1` ou a VPN.
- [ ] (Opcional) monitorar por ping: `ping -c1 192.168.18.254`.

## Depois

- [ ] `uptime` e `cat /proc/sys/kernel/random/boot_id` (deve mudar).
- [ ] `uname -r` — deve mostrar o kernel instalado (ex.: `6.12.121`); se ainda
      mostrar o antigo, o boot usou a entrada anterior (conferir GRUB).
- [ ] Auditoria consolidada: `/opt/docker/scripts/audit-pos-reboot.sh`
      (espera 20 containers após ativação da Epson e `rc=0`; ver `/opt/reports/`).
- [ ] Relatório automático: `postboot-validate.service` roda ~120 s após o
      boot e grava `/opt/reports/postboot-<boot_id>.txt`.
- [ ] `systemctl --failed` — esperado: vazio (0 failed).
- [ ] `docker ps` — 20 previstos com a Epson (aguardar ~2–3 min).
- [ ] `findmnt /opt/lightnvr-recordings` — HDD remontado por UUID.
- [ ] `systemctl status homelab-firewall --no-pager` — ativo.
- [ ] `dig @192.168.18.254 ha.home.arpa +short` — esperar `192.168.18.254`.
- [ ] Se o painel estiver instalado, executar `bash /opt/docker/scripts/verificar-painel.sh --depois`.
- [ ] `curl -kI https://ha.home.arpa` / `https://nvr.home.arpa` /
      `https://adguard.home.arpa` / `https://esphome.home.arpa` (401 é OK);
      `https://portaria.home.arpa` → 200/302 (DoorIA, sem auth);
      `https://mikrodash.home.arpa/healthz` → 200;
      `https://nasnet.home.arpa/health` → 200 (e 3 `nasnet-proxy-*` healthy).
- [ ] `tail -n 30 /opt/docker/data/monitoring/logs/alerts.log` —
      esperar `[RECOVERED]`/estado normal; conferir aviso `system_reboot`.
- [ ] `systemctl list-timers --all | grep -E 'homelab-health|lightnvr-storage-guard|db-snapshot|backup-restic'` — ativos.
- [ ] Verificação rápida de gravação nova em `/opt/lightnvr-recordings`.
- [ ] (Se usar o console físico) a `tty1` faz **autologin** do `andreljp` e a
      sessão gráfica inicia sozinha (`startx` → Fluxbox → Chromium/
      Homepage). Conferir com `pgrep -a -x Xorg fluxbox chromium`.
- [ ] Console visual (Etapa 30): `homelab-display status` (como
      `andreljp` no console) — confirma `LVDS-1` e o perfil salvo; sem HDMI
      o perfil deve resolver para `notebook`/normal.
- [ ] Registrar o reboot (data/hora, motivo, resultado, anomalias).

## Verificação rápida (referência real Etapa 24)

| Métrica | Esperado |
|---------|----------|
| Boot total | ~36 s (kernel ~24,4 s + userspace ~11,9 s) |
| Serviços completos | ~2–3 min |
| Containers | 19/19 `healthy` automáticos (15 base + 4 DoorIA) |
| `systemctl --failed` | 0 |
| HDD | remontado por UUID |
| Alertas | `system_reboot` WARNING detectado e limpo |

## Se algo falhar

1. Console físico (`andreljp` em `tty1`).
2. `systemctl --failed` e `journalctl -p err -b`.
3. Recuperação: `/opt/docker/RECOVERY.md` (§ servidor reiniciado / § HDD).
4. Incidente: `/opt/docker/INCIDENT-CHECKLIST.md`.
