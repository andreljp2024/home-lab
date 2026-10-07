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

## Matriz de fontes de recuperação (Etapa 31.3)

Fonte real por arquivo/dado (inspecionado em 2026-10-07 — `git ls-files`,
`restic ls latest` e `backups/system/etc`):

| Dado / componente | Caminho real | Fonte de recuperação | No restic? | No Git? | No legado (`backups/system`)? | Observação / lacuna |
|---|---|---|---|---|---|---|
| Stacks, composes, docs, `.gitignore`, `scripts/*.sh` | `/opt/docker/…` | Git (principal) + restic (cópia) | ✅ | ✅ | ✅ | Restore p/ arquivos de config ✓ comprovado |
| `secrets/`, `.envs/`, `*.htpasswd`, `.env` | `/opt/docker/{secrets,.envs,configs/**}` | **Restic + legado** (Git **ignora**) | ✅ | ❌ (por design) | ✅ | Restaurar com modo correto (700/600) |
| Certificados + `acme.json` | `/opt/docker/{certs,data/traefik}` | **Restic + legado** | ✅ | ❌ (gitignore) | ✅ | Sensíveis; sem CA público fora |
| Config apps (YAML do HA, Homepage) | `config/…` | Git + restic | ✅ | ✅ | ✅ | YAMLs versionados; `.storage`/`secrets.yaml` só restic |
| Config borda Traefik (`*.ymls`, `tls.yml`) | `configs/traefik/dynamic/` | Git (sem `.htpasswd`) + restic (com) | ✅ | parcial | ✅ | `.htpasswd` só restic/legado |
| HAs dados `.storage`, auth | `data/automation/homeassistant/` | **Restic** (arquivo) + **tar por serviço** (consistente) | ✅ | ❌ | ✅ | **db bruto restic = WAL em voo**; usar `ha-config-*.tar.gz` p/ dados |
| Uptime Kuma | `data/management/uptime-kuma/` | Restic + **tar por serviço** | ✅ | ❌ | ✅ | `kuma.db` consistente via `.backup` do script |
| LightNVR config + db | `data/lightnvr/` | **Restic + legado** (no `var-log`/`www` excluídos) | ✅ | ❌ | ✅ | **sem backup consistente do `lightnvr.db`** (lacuna §F3) |
| Pi-hole (config) | `data/pihole/config/` | Restic + legado | ✅ | ❌ | ✅ | `gravity.db`/`FTL.db` regeneráveis → excluídos por design |
| Mosquitto (`conf`,`acl`,`passwd`) | `config/automation/mosquitto/` | Git (`conf`) + restic (todos) + tar mosquitto | ✅ | parcial | ✅ | `passwd`/`acl` só restic/legado (Git ignora) |
| ESPHome (YAML+secrets) | `data/automation/esphome/` | Restic + legado + tar esphome | ✅ | ❌ | ✅ | cache `.esphome` excluído (regenerável) |
| Traefik (acme) | `data/traefik/acme.json` | **Restic + legado** | ✅ | ❌ | ✅ | Git **não** versiona acme |
| Scripts host `/opt/scripts` | `/opt/scripts/*.sh` | **Restic + legado** (Git **não** os tem) | ✅ | ❌ | ✅ | `backup-home-server.sh` NÃO no Git |
| Reports operacionais | `/opt/reports/` | **Restic** (+ legado) | ✅ | ❌ | ✅ | Não são versionados no Git |
| Crons de backup | `/etc/cron.d/backup-*` | Restic + legado | ✅ | ❌ | ✅ | Contêm horários PATH (sem segredo) |
| Units systemd custom | `/etc/systemd/system/{homelab-*,lightnvr-storage-guard.*,postboot-validate,backup-restic.*}` | **ver matriz de units abaixo** | parcial | só `backup-restic` | parcial | `homelab-health.*` só restic; kiosk em **nenhum** |
| `/etc/fstab, crypttab, network/interfaces, dhcpcd.conf, sshd_config(.d), docker/daemon.json, sysctl.d, default/grub, logrotate.d, lvm` | `/etc/…` | **Legado (`backups/system/etc`)** — **NÃO no restic, NÃO no Git** | ❌ | ❌ | ✅ | Fonte única: tar/`backups/system/etc` |
| Descanso HDD do NVR (UUID) | `/opt/lightnvr-recordings` (ext4) | **Legado `system/etc/fstab`** | ❌ | ❌ | ✅ | Montar por **UUID** `204f585b-…` (nunca `/dev/sdX`) |
| **Console local (kiosk)** — unit + script + autologin | `/etc/systemd/system/homelab-kiosk.service` + `/usr/local/sbin/homelab-kiosk-x11` + `/etc/systemd/system/getty@tty1.service.d/autologin.conf` | **NENHUMA** | ❌ | ❌ | ❌ | **LACUNA: recriação manual** (§F2) |
| **Scripts de rede/IP `.254`** | `/usr/local/sbin/net-apply-254.sh`, `net-rollback-254.sh`, `homelab-keyless-root.sh` | **NENHUMA** | ❌ | ❌ | ❌ | **LACUNA: recriação manual** (§F2) |

**Conclusão da matriz:** tudo que é **dado de aplicação** tem fonte em
Restic/legado/tar; o que é **arquivo de construção reproduzível** tem fonte no
Git. As **lacunas reais** de recuperação identificadas são o índice de
**console local (kiosk)** e o **conjunto `/usr/local/sbin`** (rede + keyless)
— nenhum backup os cobre.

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

> **Fonte de cada item (Etapa 31.3).** O restic captura **dados de aplicação
> e runtime** (`/opt/docker/data`, `config/`, `secrets/`, `.envs`) + **script**
> de sistema (cron, units custom, firewall) que **não estão no Git**. O **tar
> legado** (`backups/system/etc`) captura **configuração pura do host**
> (`fstab`, `crypttab`, ssh, rede, grub, sysctl, daemon) que **não está no
> restic**. Não confundir os meios: um item ausente de um está no outro.

1. Restaurar configuração pura do host a partir do **tar legado**
   (`backups/system/home-server-*.tar.gz` → `system/etc/`): `fstab`,
   `crypttab`, `hostname`, `hosts`, `network/interfaces`, `dhcpcd.conf`,
   `default/grub`, `ssh/*`, `docker/daemon.json`, `sysctl.d/*`, `logrotate.d/*`,
   `lvm/*`. Estes arquivos **não estão no restic** (não são capturados).
2. Restaurar dados de aplicação + runtime a partir do **restic** (inclui
   `/opt/docker/data`, `config/`, `configs/`, `secrets/`, `.envs`,
   `/opt/scripts`, `/opt/reports`, `/etc/cron.d` e as units custom):
   ```bash
   export RESTIC_PASSWORD_FILE=/var/backups/restic/.repo-password
   restic -r /var/backups/restic restore latest --target / \
     --include /opt/docker --include /opt/scripts --include /opt/reports \
     --include /etc/cron.d \
     --include /etc/systemd/system/homelab-firewall.service \
     --include /etc/systemd/system/homelab-health.service \
     --include /etc/systemd/system/homelab-health.timer \
     --include /etc/systemd/system/lightnvr-storage-guard.service \
     --include /etc/systemd/system/lightnvr-storage-guard.timer \
     --include /etc/systemd/system/postboot-validate.service \
     --include /etc/systemd/system/docker.service.d
   ```
   > Nota banco: o `home-assistant_v2.db` / `kuma.db` capturados pelo restic são
   > cópia de arquivo em voo (WAL). Para restaurar **dados consistentes** use
   > sempre o tar por serviço (`backups/homeassistant/ha-config-*.tar.gz`,
   > `backups/uptime-kuma/uptime-kuma-*.tar.gz`), não o db bruto do restic.
3. Instalar units do **backup-restic** a partir do **Git** (`systemd/` — Etapa
   31.1; não estão no restic):
   ```bash
   install -m 644 systemd/backup-restic.service /etc/systemd/system/
   install -m 644 systemd/backup-restic.timer  /etc/systemd/system/
   ```
4. Ausentes de todos os backups (recriação manual, ver **Lacunas** abaixo):
   `homelab-kiosk.service`, `/usr/local/sbin/homelab-kiosk-x11`,
   `/usr/local/sbin/net-apply-254.sh`, `net-rollback-254.sh`,
   `homelab-keyless-root.sh` e `getty@tty1.service.d/autologin.conf`.
5. Recarregar `systemd`: `systemctl daemon-reload`; depois **ativar** as units
   conforme a tabela abaixo.

## 2.1 Tabela de units/timers de systemd (origem + instalação)

| Unit | Arquivo de origem | Instalação | Perm. | `daemon-reload` | Ativação | Teste de estado | Dependências |
|---|---|---|---|---|---|---|---|
| `backup-restic.service` | **Git** `systemd/backup-restic.service` | `install -m 644 … /etc/systemd/system/` | 644 | `systemctl daemon-reload` | (oneshot, pelo timer) | `systemctl status backup-restic.service` (após exec) / `Restart`? | script `backup-restic.sh` + repo `/var/backups/restic` + senha |
| `backup-restic.timer` | **Git** `systemd/backup-restic.timer` | `install -m 644 … /etc/systemd/system/` | 644 | idem | `systemctl enable --now backup-restic.timer` | `systemctl list-timers backup-restic.timer` | `After=homelab-health.timer` |
| `homelab-health.service` | **restic** `/etc/systemd/system/homelab-health.service` | `install -m 644` | 644 | idem | (oneshot, pelo timer) | `systemctl status homelab-health.service` | `monitoring/alert-engine.sh` |
| `homelab-health.timer` | **restic** (idem) | 644 | idem | `systemctl enable --now homelab-health.timer` | `systemctl list-timers homelab-health.timer` | `After=docker.service network-online.target`; `/opt/docker/monitoring` |
| `homelab-firewall.service` | **restic** (também no legado) | 644 | idem | `systemctl enable --now homelab-firewall.service` | `systemctl status` + `nft list ruleset` | `scripts/firewall.sh apply`; `After=docker.service` |
| `lightnvr-storage-guard.service` | **restic** (também no legado) | 644 | idem | (oneshot, pelo timer) | `systemctl status` | `lightnvr-storage-guard.sh`; `After=…mount` |
| `lightnvr-storage-guard.timer` | **restic** (também no legado) | 644 | idem | `systemctl enable --now` | `systemctl list-timers` | `OnBootSec=2min` / `OnUnitActiveSec=2min` |
| `postboot-validate.service` | **restic** (também no legado) | 644 | idem | `systemctl enable --now postboot-validate.service` | `systemctl status` | `/opt/scripts/postboot-validate.sh`; `After=…mount` |
| `docker.service.d/10-lightnvr-mount.conf` | **restic** | `install -m 644 -D` no drop-in dir | 644 | idem | (drop-in automático; `systemctl edit` não) | `systemctl show docker -p After` | apenas `After=` (não `RequiresMountsFor`) |
| `homelab-kiosk.service` | **NENHUMA** (lacuna) | recriar manualmente | 644 | idem | `systemctl enable …` | status | `/usr/local/sbin/homelab-kiosk-x11` (lacuna) |
| `getty@tty1.service.d/autologin.conf` | **NENHUMA** (lacuna) | recriar manualmente | 644 | idem | (autologin) | agetty/`loginctl` | autologin do kiosk |

> Units do host instaladas: `homelab-health.timer`(5min),
> `lightnvr-storage-guard.timer`(2min), `backup-restic.timer`(diário 05:37).
> `backup-restic.service` NÃO é capturado pelo restic (origem Git) — ver tabela.

## 3. Restaurar serviços

1. Recriar o HDD de gravações (ext4 `LIGHTNVR-REC`); montar por **UUID**
   `204f585b-3f1d-4a77-b7fc-796ca8b1792c` via `fstab` (nunca `/dev/sdX`).
2. `docker compose up -d` por stack em `/opt/docker/stacks/` (ou stack
   geral), na ordem de `DEPENDENCIES.md`.
3. Restaurar dados persistentes: usar os **tars por serviço** para bancos
   consistentes (`backups/homeassistant/*`, `backups/uptime-kuma/*`,
   `backups/mosquitto/*`, `backups/esphome/*`) e o restic p/ arquivos/config.
4. **LightNVR**: como não há tar por serviço, restaurar `data/lightnvr/` do
   restic (db com WAL; ver Lacuna F3 — sem snapshot consistente).
5. Restaurar/secrets já cobertos pelo `restic restore` (§2.2); reconfigurar
   credenciais que **não** estão em nenhum backup: **câmeras (RTSP)**,
   **senhas HA/Admin/Traefik/painel** e **chaves SSH**.
6. **Console local (kiosk)**: recriar manualmente `homelab-kiosk.service`,
   `/usr/local/sbin/homelab-kiosk-x11`, `getty@tty1…/autologin.conf` e
   scripts de rede `/usr/local/sbin/net-apply-254.sh` / `net-rollback-254.sh`
   (nenhum backup os cobre — Lacunas F2). Documentar a recriação em `logs/`.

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

- Gravações do LightNVR (`/opt/lightnvr-recordings`).
- Imagens Docker (baixar novamente; fixar digests se possível).
- Passphrase LUKS e segredos (guardar separadamente).
- Senhas de câmeras, HA, MQTT (reconfigurar).
- **Console local (kiosk)**: `homelab-kiosk.service`,
  `/usr/local/sbin/homelab-kiosk-x11`,
  `/etc/systemd/system/getty@tty1.service.d/autologin.conf`.
- **Scripts `/usr/local/sbin`**: `net-apply-254.sh`, `net-rollback-254.sh`,
  `homelab-keyless-root.sh`, `homelab-kiosk-x11`.
- **Configuração pura do host**: `fstab`, `crypttab`, `network/interfaces`,
  `dhcpcd.conf`, `ssh/sshd_config(.d)`, `docker/daemon.json`, `sysctl.d/*`,
  `default/grub`, `logrotate.d/*`, `lvm/lvmlocal.conf` — **só** no tar legado
  (`backups/system/etc/`), **não** no restic nem no Git.
- **Snapshot consistente do `lightnvr.db`**: o restic captura o arquivo bruto
  (modo WAL em execução) — não há tar por serviço que gere `.backup`/SQLite
  online como HA e Uptime Kuma. Tratar a restauração do LightNVR como
  **ponto a validar** após o rebuild.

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
7. **Reconstruir configurações de sistema e serviços** — dos **tars ou meios**
   certos (ver §2.1): dados/units do **restic**, config pura do host
   (`fstab`/ssh/rede) do **legado** `backups/system/etc`, units do
   `backup-restic` do **Git** `systemd/`; recriar manualmente `/usr/local/sbin`
   e kiosk (lacunas). Conforme `systemd/README.md` e §2/§2.1 acima.
8. **Recriar containers** a partir dos arquivos versionados
   (`stacks/`, ordem de `DEPENDENCIES.md`); `docker compose up -d`.
9. **Reconfigurar segredos** que não estão no backup: câmeras, HA, MQTT,
   ESPHome, painel Traefik (regerar/recriar como documentado).
10. **Validar:** `systemctl --failed` vazio; 9/9 `healthy`; DNS/HTTPS
    (`dig @192.168.18.254`, `curl --resolve …`); firewall (`nft list ruleset`);
    timers ativos; `test-alerts.sh` sem FAIL.

### Critérios do teste de recuperação independente (Etapa 31.3 §7) — executar quando houver destino remoto

> Regra: **nenhum** destes testes é declarado "aprovado" apenas por estar
> escrito ou porque há snapshots listados. Serão marcados como **executados
> em <data>** com evidência real. Enquanto não houver destino remoto, o bloco
> inteiro permanece **PENDENTE**.

1. Confirmar que o backup remoto foi concluído (log do `backup-restic` no
   destino/`restic backups`; timestamp).
2. Listar snapshots remotos (`restic -r <remoto> snapshots`).
3. Verificação de integridade do repositório remoto (`restic check`).
4. Restaurar arquivos para diretório temporário (`restore latest --target
   /tmp/restore-offsite-test`).
5. Comparar hashes dos arquivos críticos (ex.: `configuration.yaml`,
   `mosquitto.conf`, `fstab`) vs produção.
6. Validar dados de aplicação com procedimentos próprios (`integrity_check`
   do kuma.db; `ha db check`; mosquitto pub/sub; ESPHome `config`).
7. Demonstrar acesso independente à senha do restic e às credenciais remotas
   (canal fora do host — papel/gestor).
8. Ambiente limpo sem acesso ao `/var/backups/restic` (repo local original).
9. Recuperar os dados a partir do remoto (não do local).
10. Reinstalar units, timers e configurações de sistema (tabela §2.1).
11. Reconstruir os serviços na ordem de `DEPENDENCIES.md`.
12. Validar DNS, HTTPS, firewall, persistência e saúde dos containers.
13. Registrar limitações e **tempo real** de recuperação.

> Distinção exigida pelo spec: restaurar **arquivos** (passo 6, comprovado via
> restic local) ≠ recuperar **dados de aplicações** ≠ **reconstruir serviços**
> ≠ **reconstrução completa** (passos 1–10). Cada nível só é declarado
> comprovado após ensaio real na ativação do off-site.
