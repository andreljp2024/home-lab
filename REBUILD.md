# Rebuild — Reconstrução do Home Server

Procedimento para reconstruir o servidor do zero (hardware/OS perdidos).
Complementa `/opt/docker/backups/system/recovery/RECONSTRUCTION.md`
(detalhamento) e `RECOVERY.md` (recuperação parcial).

> Reconstrução completa é a última opção. Antes, tentar `RECOVERY.md`.

## Pré-requisitos

- Hardware equivalente (a arquitetura não exige hardware específico).
- Backups válidos em `/opt/docker/backups/` (ou cópia externa, se houver).
- Repositório restic local `/var/backups/restic` **e a senha** (cópia em papel/
  gestor de senhas — sem a senha o restic é irrecuperável).
- Acesso ao RouterOS e ao console físico.
- Passphrase LUKS (fora da documentação) e credenciais dos serviços.

## 1. Base

1. Instalar Debian 13 (trixie), hostname `homelab`.
2. Recriar partição LUKS + LVM + ext4 conforme `fstab`/`crypttab` de backup
   (ver `backups/system/`).
3. Configurar rede (`enp6s0`, DHCP, `192.168.18.254`; reserva no RouterOS).
4. Criar usuário `andreljp`; manter admin via console.
5. Instalar Docker Engine/Compose/Buildx (versões registradas em
   `INVENTORY.md`).

## 2. Restaurar sistema

1. Restaurar `/etc/fstab`, `/etc/crypttab`, rede, systemd units, timers
   (tudo isso está no backup restic **e** no tar do sistema). As units do
   `backup-restic` possuem cópia declarativa versionada em `systemd/`
   (sem secrets) — instalar com `install -m 644 systemd/backup-restic.{service,timer} /etc/systemd/system/` (Etapa 31.1).
2. Restaurar `/opt/scripts/`, `/opt/docker/` a partir do backup restic:
   ```bash
   export RESTIC_PASSWORD_FILE=/var/backups/restic/.repo-password
   restic -r /var/backups/restic restore latest --target / \
     --include /opt/docker --include /opt/scripts --include /etc/cron.d
   ```
   (ou a partir do `tar.gz` de `backups/system/`, se preferir a camada legada).
3. Restaurar unidades de firewall (`homelab-firewall`) e timers
   `homelab-health`/`lightnvr-storage-guard`/`backup-restic`.
4. Recarregar `systemd`: `systemctl daemon-reload`.

## 3. Restaurar serviços

1. Recriar o HDD de gravações (ext4 `LIGHTNVR-REC`); montar por UUID.
2. `docker compose up -d` por stack em `/opt/docker/stacks/` (ou stack
   geral), na ordem de `DEPENDENCIES.md`.
3. Restaurar dados persistentes em `/opt/docker/data` e configs.
4. Restaurar HA/Mosquitto/ESPHome a partir dos backups específicos.
5. Reconfigurar credenciais (não estão nos backups em claro): MQTT, HA,
   ESPHome BasicAuth, câmeras.

## 4. Revalidar

- [ ] `systemctl --failed` → vazio.
- [ ] 9/9 containers `healthy`.
- [ ] HDD montado por UUID; LightNVR gravando.
- [ ] `dig @192.168.18.254 ...` e HTTPS dos serviços OK.
- [ ] Firewall ativo (`nft list ruleset`).
- [ ] Timers/cron ativos; backups rodando (`backup-restic.timer`, crons 04:23–04:53).
   - [ ] `restic -r /var/backups/restic snapshots` lista o histórico.
- [ ] `test-alerts.sh` sem FAIL.
- [ ] Repetir a bateria da Etapa 24 (14 testes de resiliência).

## 5. Pós-rebuild

- [ ] Registrar em `CHANGELOG.md`.
- [ ] Revisar `ARCHITECTURE-DECISIONS.md` (aproveitar para corrigir A1/A2).
- [ ] Confirmar que nada sensível vazou para relatórios (ver `SECURITY.md`).
- [ ] Documentar qualquer desvio em relação a este runbook.

## O que NÃO está no backup

- Gravações do LightNVR.
- Imagens Docker (baixar novamente; fixar digests se possível).
- Passphrase LUKS e segredos (guardar separadamente).
- Senhas de câmeras, HA, MQTT (reconfigurar).

## Tempo estimado

- Base + sistema: 1–2 h.
- Serviços + validação: 1–3 h.
- Revalidar 6 câmeras e gravação: adicional.
