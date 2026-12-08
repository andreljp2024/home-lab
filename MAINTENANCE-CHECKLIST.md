# Checklist de Manutenção

Rotina de manutenção do Home Server. Frequências alinhadas ao porte do
ambiente e à decisão de NÃO usar stack pesada (Etapa 19/§36).

## Diária (ou deixar o timer fazer)

- [ ] `cat /opt/reports/health-current.txt` — ver o último resultado.
- [ ] `tail -n 20 /opt/docker/data/monitoring/logs/alerts.log`.
- [ ] `docker ps --format '{{.Names}}\t{{.Status}}'` — 19/19 (15 base + 4 DoorIA).
- [ ] `df -h / /opt/lightnvr-recordings`; `findmnt /opt/lightnvr-recordings`.
- [ ] Confirmar timers ativos:
      `systemctl is-active homelab-health.timer lightnvr-storage-guard.timer`.

## Semanal

- [ ] `docker stats --no-stream` — CPU/RAM por container.
- [ ] `free -h` e `uptime` — swap e load.
- [ ] Espaço do HDD do NVR (`df -h /opt/lightnvr-recordings`) e nº de
      gravações recentes (12 câmeras ativas; 11 com tile).
- [ ] `journalctl -p err --since '7 days ago' | tail -n 50`.
- [ ] `docker logs --since 168h lightnvr 2>&1 | grep -i error | tail` —
      conferir erros `MP4Writer` (pré-existentes; investigar se aumentarem).
- [ ] Áudio da `cam-108`: `ffprobe` do segmento mais recente deve mostrar
      `aac,16000,1`; no Live View o áudio inicia mudo e é ativado no menu do
      tile (um tile por vez).
- [ ] Verificar backups recentes em `/opt/docker/backups/` e cron
      (`/etc/cron.d/backup-*`).

## Mensal

- [ ] Validar um backup: `sha256sum -c` + `tar -tzf` (rotacionar amostra).
- [ ] Revisar atualizações disponíveis (NÃO aplicar automaticamente):
      `apt list --upgradable`; `docker images` para tags `:latest`.
- [ ] Revisar `alerts.log` do mês — padrões recorrentes.
- [ ] Confirmar que `/opt/scripts/backup-home-server.sh` foi executado
      (hoje é manual; registrar se rodou).
- [ ] SMART do HDD: `smartctl -a -d sat /dev/disk/by-id/ata-WDC_WD10SPZX-35Z10T0_WXR2AC0N5X6V`
      (o HDD é o dispositivo montado em `/opt/lightnvr-recordings`; confirmar com
      `findmnt`) — `PASSED`, 0 setores realocados/pendentes. Atenção a
      `Start_Stop_Count`/`Load_Cycle_Count`.

## Trimestral

- [ ] Testar restauração em local alternativo (ver `RECOVERY.md` §7).
- [ ] Revisar firewall (`nft list ruleset`) e portas (`ss -tlnp`).
- [ ] Revisar usuários/ACL do Mosquitto e credenciais de serviços.
- [ ] Revisar logs do Traefik e certificados locais (validade).
- [ ] Revisar versões e decidir atualizações (com `REBOOT-CHECKLIST.md`).
- [ ] Confirmar integridade do LUKS/LVM (`lsblk`, `pvs`, `lvs`).

## Anual

- [ ] Revisar arquitetura e decisões (`ARCHITECTURE-DECISIONS.md`).
- [ ] Revisar capacidade (§28) frente ao uso real.
- [ ] Revisar este documento e os checklists.
- [ ] Avaliar A1 (backup off-site) e A2 (SSH por chave) — seguem pendentes.
- [ ] Planejar rotação de credenciais (ver `SECURITY.md`).

## Princípios (Etapa 19)

- NÃO usar `apt full-upgrade`, `apt autoremove`, `docker system prune -a`
  nem `docker volume prune`.
- Não adotar `latest` cegamente; Pi-hole e LightNVR estão fixados por
  digest desde 2026-10-03 — trocar o digest é uma decisão consciente.
- Não habilitar atualização automática.
- Não instalar Grafana/Prometheus/Zabbix/Loki/Elasticsearch/OpenSearch/
  Portainer/Cockpit/Node-RED/Frigate/ZoneMinder/Shinobi.
- Registrar toda mudança em `CHANGELOG.md`.
