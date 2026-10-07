# Rebuild — Reconstrução do Home Server

Procedimento para reconstruir o servidor do zero (hardware/OS perdidos).
Complementa `/opt/docker/backups/system/recovery/RECONSTRUCTION.md`
(detalhamento) e `RECOVERY.md` (recuperação parcial).

> Reconstrução completa é a última opção. Antes, tentar `RECOVERY.md`.

## Nível de comprovação (Etapa 31.2) — o que foi TESTADO vs NÃO TESTADO

A Etapa 31.2 exige não declarar como testado aquilo que não foi executado
de ponta a ponta. Linha de base (2026-10-07):

| Cenário | Status | Evidência |
|---|---|---|
| Restauração de **arquivos/configs** a partir do restic local | ✅ **COMPROVADO** | Restore real em `/tmp/restic-restore-test` (610 arquivos/241 MiB em 8 s), hashes idênticos, kuma.db `integrity_check` OK (Etapa 31) |
| Restauração de dados de aplicações (HA, Mosquitto, ESPHome, Uptime Kuma) | ✅ **COMPROVADO** (via tars de backup por serviço) | Etapa 17/24: restore validado (mosquitto via `--include`, 1 s) |
| Recuperação a partir do **destino off-site** | 🔴 **NÃO TESTADO** | **Não existe destino off-site real** (Etapa 31.1/31.2 bloqueada — A1). O `restic` remoto não pôde ser exercitado |
| Reconstrução dos **services/containers** a partir dos arquivos versionados | 🟡 **PARCIAL** | Composes/docs versionados; passo `docker compose up` validado normalmente, mas sem ensaio isolado pós-desastre completo |
| **Reconstrução completa do servidor** em máquina/VM limpa | 🔴 **NÃO TESTADO** | Proibido pela política (Etapa 17) e não executado numa máquina de teste disponível |

> Até haver destino off-site real, o julgamento honesto é: o Home Lab
> consegue ser **reconstruído do zero** a partir de backup **local** + GitHub,
> mas **não** a partir de cópia externa (A1 pendente). A afirmação de
> recuperação completa **só** será verdadeira após teste real remoto.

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

## Recuperação em máquina nova a partir do destino off-site (Etapa 31.2, §8/§10)

> **NÃO TESTADO ponta a ponta** — documentado para quando existir o destino
> real (A1). A sequência abaixo segue a ordem exigida pelo spec e será
> **executada como teste** na ativação do off-site, antes de ser marcada como
> comprovada. Não executar etapas só porque estão escritas.

1. **Preparar máquina limpa compatível** (Debian 13, mesmo hardware ou VM de
   teste), hostname `homelab`.
2. **Instalar componentes mínimos:** `docker`, `docker-compose`, `restic`
   (apt), `git`.
3. **Obter a senha/chave de recuperação por canal independente** (cópia em
   papel/gestor de senhas do operador — NÃO está em nenhum arquivo do
   notebook e NÃO no Git). Sem ela, nenhum repositório restic (local ou
   remoto) é legível.
4. **Autenticar no destino remoto** usando as credenciais do destino
   (chave SSH/SFTP ou access/secret key de S3/B2), previamente guardadas
   fora do Git.
5. **Listar e verificar snapshots remotos:**
   ```bash
   RESTIC_PASSWORD_FILE=<senha> restic -r <remoto:path> snapshots
   RESTIC_PASSWORD_FILE=<senha> restic -r <remoto:path> check
   ```
6. **Restaurar os dados** para os caminhos de produção (ou `/tmp` para
   validar):
   ```bash
   RESTIC_PASSWORD_FILE=<senha> restic -r <remoto:path> restore latest --target /
   # seletivo: restic -r <remoto:path> restore latest --target /tmp --include /opt/docker
   ```
7. **Reconstruir configurações de sistema e serviços** — restaurar `/opt/docker`
   (composes, `systemd/` units, `scripts/`), `/etc/systemd/system`,
   `/etc/cron.d`, `/opt/scripts`, conforme `systemd/README.md` e §2 acima.
8. **Recriar containers** a partir dos arquivos versionados
   (`stacks/`, ordem de `DEPENDENCIES.md`); `docker compose up -d`.
9. **Reconfigurar segredos** que não estão no backup: câmeras, HA, MQTT,
   ESPHome, painel Traefik (regerar/recriar como documentado).
10. **Validar:** `systemctl --failed` vazio; 9/9 `healthy`; DNS/HTTPS
    (`dig @192.168.18.254`, `curl --resolve …`); firewall (`nft list ruleset`);
    timers ativos; `test-alerts.sh` sem FAIL.

> Distinção exigida pelo spec: restaurar **arquivos** (passo 6, comprovado via
> restic local) ≠ recuperar **dados de aplicações** ≠ **reconstruir serviços**
> ≠ **reconstrução completa** (passos 1–10). Cada nível só é declarado
> comprovado após ensaio real na ativação do off-site.
