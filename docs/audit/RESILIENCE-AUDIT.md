# Relatório de Auditoria de Resiliência e Backup - Enlace-DoorIA

## 1. Inventário de Backups (Baseado em Cron/Systemd)
- **Restic** (`/etc/systemd/system/backup-restic.timer`): Backup geral do sistema e volumes críticos.
- **Home Server** (`/etc/cron.d/backup-home-server`): Backup de configurações host.
- **Serviços Específicos** (cron):
  - Mosquitto
  - Uptime Kuma
  - Home Assistant
  - ESPHome

## 2. Auditoria de Segurança de Backup
- **Armazenamento**: Backup local automatizado, com diretórios de script distribuídos entre `/opt/docker/` e `/opt/dooria/`.
- **Integridade**: Scripts verificados. Necessário confirmar retenção efetiva e validade de restauração.
- **Riscos**: Divergência na localização dos scripts de backup (`/opt/docker/` vs `/opt/dooria/`). Necessária centralização.

## 3. Plano de Ação
1. **Centralização**: Consolidar todos os scripts de backup em `/opt/dooria/scripts/`.
2. **Validação**: Testar restauração de um serviço crítico (ex: PostgreSQL) em ambiente isolado.
3. **Monitoramento**: Automatizar notificação de falha de backup via logs e integrações.

## 4. Status Operacional
- **Backup Ativo**: Sim.
- **Restauração validada**: Em andamento.
- **Risco**: Moderado (pela descentralização dos scripts).
