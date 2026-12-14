# Rebuild — Reconstrução do Home Server

Para uma instalação vazia sem dados anteriores, use [Instalação com OpenCode](INSTALACAO.md). Este guia trata da recuperação do ambiente antigo.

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
| LightNVR config + db | `data/lightnvr/` | **Restic + snapshot consistente** (Etapa 31.5; `database/` ativo fora do restic; **self-heal** Etapa 31.6) | ✅ | ❌ | ✅ | **snapshot `lightnvr-*.db` via Backup API** — restore **ENSAIADO** (integrity ok); **restore funcional do container 🟡** (doc 031.5 §14) |
| AdGuard Home (config) | `data/adguardhome/conf/` | Restic + legado | ✅ | ❌ | ✅ | Restaurar também data/adguardhome/work e validar |
| Mosquitto (`conf`,`acl`,`passwd`) | `config/automation/mosquitto/` | Git (`conf`) + restic (todos) + tar mosquitto | ✅ | parcial | ✅ | `passwd`/`acl` só restic/legado (Git ignora) |
| Cloudreve config + db | `/opt/docker/data/cloudreve` | **Restic + snapshot consistente** (`cloudreve-*.db`, 05:35 timer) | ✅ | ❌ | ✅ | `conf.ini` e `uploads/` via restic; snapshot SQLite via timer (05:35) |
| ESPHome (YAML+secrets) | `data/automation/esphome/` | Restic + legado + tar esphome | ✅ | ❌ | ✅ | cache `.esphome` excluído (regenerável) |
| Traefik (acme) | `data/traefik/acme.json` | **Restic + legado** | ✅ | ❌ | ✅ | Git **não** versiona acme |
| Scripts host `/opt/scripts` | `/opt/scripts/*.{sh,py}` | **Git `host/scripts/`** (31.x) + Restic + legado | ✅ | ✅ (`host/scripts/`) | ✅ | Versionado 2026-12-08 (`cmp` byte-a-byte); sem secrets |
| Reports operacionais | `/opt/reports/` | **Restic** (+ legado) | ✅ | ❌ | ✅ | Não são versionados no Git |
| Crons de backup | `/etc/cron.d/backup-*` | Restic + legado | ✅ | ❌ | ✅ | Contêm horários PATH (sem segredo) |
| Units systemd custom | `/etc/systemd/system/{homelab-*,lightnvr-storage-guard.*,postboot-validate,backup-restic.*,dooria-db-snapshot.*}` | **Git `systemd/`** (backup/snapshot, operacionais, audit) + **`host/kiosk/`** | parcial | ✅ (maioria) | parcial | 2026-12-08: firewall/health/storage-guard/postboot-validate versionados; kiosk em `host/kiosk/` |
| `/etc/fstab, crypttab, network/interfaces, dhcpcd.conf, sshd_config(.d), docker/daemon.json, sysctl.d, default/grub, logrotate.d, lvm` | `/etc/…` | **Legado (`backups/system/etc`)** — **NÃO no restic, NÃO no Git** | ❌ | ❌ | ✅ | Fonte única: tar/`backups/system/etc` |
| Descanso HDD do NVR (UUID) | `/opt/lightnvr-recordings` (ext4) | **Legado `system/etc/fstab`** | ❌ | ❌ | ✅ | Montar por **UUID** `204f585b-…` (nunca `/dev/sdX`) |
| **Console local (kiosk)** — unit + scripts + autologin + dotfiles + Fluxbox | `/etc/systemd/system/homelab-kiosk.service`, `…/getty@tty1.service.d/autologin.conf`, `/usr/local/sbin/homelab-kiosk-x11`, `/usr/local/bin/homelab-kiosk`, `/usr/local/bin/homelab-display`(+links), `/home/andreljp/{.xinitrc,.bash_profile,.fluxbox/*}` | **Git `host/`** (Etapa 31.4 — declarativo) | ❌ | ❌ | ❌ | Instalação **NÃO TESTADA** pós-desastre (🟡); perfil Chromium e CA do host = recriação manual |
| **Scripts de rede/IP `.254` + boot** | `/usr/local/sbin/net-apply-254.sh`, `net-rollback-254.sh`, `homelab-keyless-root.sh` | **Git `host/`** (Etapa 31.4 — declarativo) | ❌ | ❌ | ❌ | Ferramentas de manutenção; **NÃO** executar no boot; instalação NÃO TESTADA (🟡) |

**Conclusão da matriz (atualizada na Etapa 31.4/31.5):** tudo que é **dado de
aplicação** tem fonte em Restic/legado/tar; o que é **arquivo de construção
reproduzível** tem fonte no Git — a partir da 31.4 **inclui o estado do host**
(`host/`: kiosk + `/usr/local/sbin`) e, desde 2026-12-08, os **scripts de
`/opt/scripts`** (`host/scripts/`) e as **units operacionais** (`homelab-*`
em `systemd/`). A lacuna real **restante** é o
**perfil do Chromium** do kiosk (contém BasicAuth/ordem da grade — recriação
manual, nunca versionar); o **snapshot consistente do `lightnvr.db`** foi
**implementado e comprovado na Etapa 31.5** (🟢).

## Em uma máquina nova — de onde vem cada coisa (Etapa 31.4, §11)

| # | Pergunta | Resposta |
|---|---|---|
| 1 | **O que vem do Git?** | Tudo que é **construção reproduzível**: `stacks/` (composes), `config/` (app), `configs/` (borda), docs, `scripts/*.sh`, `monitoring/`, units de `systemd/` (backup/snapshot, operacionais `homelab-*`/`lightnvr-storage-guard`/`postboot-validate`, `audit-pos-reboot`) e **estado do host** (`host/` — kiosk + `/usr/local/sbin` na 31.4; `host/scripts/` em 2026-12-08). |
| 2 | **O que vem do backup legado?** | **Configuração pura do host**: `fstab`, `crypttab`, `network/interfaces`, `dhcpcd.conf`, `ssh/sshd_config(.d)`, `docker/daemon.json`, `sysctl.d/*`, `default/grub`, `logrotate.d/*`, `lvm/lvmlocal.conf` — **só** no tar (`backups/system/home-server-*.tar.gz` → `system/etc/`). Não está no restic nem no Git. |
| 3 | **O que vem do Restic?** | **Dados de aplicação + runtime**: `/opt/docker/data` (bancos, `config`, `acme.json`, AdGuard Home config, LightNVR etc.), `config/automation/…/secrets.yaml`, `secrets/`, `.envs/`, `certs/`, `/opt/reports`, `/etc/cron.d` e o drop-in `docker.service.d` (`/opt/scripts` e as units `homelab-*`/`lightnvr-storage-guard`/`postboot-validate` também vêm do **Git** — `host/scripts/` e `systemd/`). |
| 4 | **O que vem dos backups específicos de serviço?** | **Bancos consistentes**: `backups/homeassistant/ha-config-*.tar.gz` (HA `.backup`), `backups/uptime-kuma/*` (Kuma `.backup`), `backups/mosquitto/*`, `backups/esphome/*`. Para **dados** de HA/Kuma **use sempre o tar por serviço**, não o db bruto do restic. |
| 5 | **O que precisa ser recriado manualmente?** | Perfil do Chromium do kiosk (`~/.config/chromium-kiosk/` — login/ordem da grade); CA do host (`/usr/local/share/ca-certificates/`) derivar de `certs/local/home.arpa.crt`; segredos não versionados (falta uma credencial RTSP/câmera, senha admin do painel, etc.); gravações do NVR (vazio). |
| 6 | **O que depende de credencial externa?** | Senha do repo restic (papel/gestor), credenciais do destino off-site (**inexistente**), RTSP das câmeras, senhas dos serviços, chaves SSH, passphrase LUKS. |
| 7 | **O que ainda não foi testado?** | Instalação do estado do host (`host/`) em máquina nova (🟡); reconstrução completa (🔴); recuperação **off-site** (🔴 — não existe destino). O restore do `lightnvr.db` passou a ser **ENSAIADO** na Etapa 31.5 (🟢); o **restore funcional do container** é **🟡 NÃO TESTADO** (Etapa 31.6 — requer parar o container em janela autorizada). |

## Matriz final de recuperação (Etapa 31.4, §13)

> Colunas: presença de fonte em cada meio + **testado** (evidência real).
> `I` = inventário/inspeção desta etapa. 🟢 recuperável (fonte clara +
> procedimento comprovado); 🟡 fonte clara, falta teste real; 🟠 recriação
> manual; 🔴 lacuna crítica. Legenda: ✅ protegido · ⚠︎ parcial/protegido em
> contrapartida · ❌ não protegido.

| Componente | Caminho | Git | Restic | Legado | Backup específico | Recriação manual | Testado | Status |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Docker (config/inventários) | `docker/daemon.json`, `manifests/` | ❌ | ❌ | ✅ | — | — | ✅ (tar) | 🟢 |
| Compose/stacks | `stacks/` | ✅ | ✅ | ✅ | — | — | ✅ (restore) | 🟢 |
| Traefik (config + TLs) | `configs/traefik/**`, `data/traefik` | ⚠︎ (sem `.htpasswd`) | ✅ | ✅ | — | — | ✅ | 🟢 |
| AdGuard Home (config) | `data/adguardhome/conf` | ❌ | ✅ | ✅ | — | — | ✅ | 🟢 |
| Home Assistant | `config/…/homeassistant` + `data` | ⚠︎ (YAMLs) | ✅ (db em voo) | ✅ | ✅ `homeassistant/` (`.backup` consistente) | — | ✅ (tar) | 🟢 |
| Mosquitto | `config/automation/mosquitto` | ⚠︎ (`conf`) | ✅ | ✅ | ✅ `mosquitto/` | — | ✅ (Etapa 24) | 🟢 |
| ESPHome | `data/automation/esphome` + YAMLs | ⚠︎ | ✅ | ✅ | ✅ `esphome/` | — | ✅ (Etapa 17) | 🟢 |
| Uptime Kuma | `data/management/uptime-kuma` | ❌ | ✅ (db em voo) | ✅ | ✅ `uptime-kuma/` (`.backup` consistente) | — | ✅ (integrity OK) | 🟢 |
| LightNVR | `data/lightnvr` (db ~95 MiB, SQLite/WAL) | ❌ | ✅ (**snapshot consistente** `lightnvr-*.db`, Etapa 31.5) | ✅ | ✅ `lightnvr/` (snapshot) | — | ✅ (integrity + restore ENSAIADO) | 🟢 |
| DoorIA (Postgres) | `data/dooria` (data dir ativo) + `/var/backups/dooria` (dump) | ⚠︎ (`stacks/dooria/`) | ✅ (config/queries + `secrets/dooria`) | ❌ | ✅ `/var/backups/dooria/dooria-*.dump` (`pg_dump -Fc`) | — | ✅ (esquema + round-trip exato, `restore-test.sh`) | 🟢 |
| Scripts host (`/usr/local/sbin`) | `net-apply-254.sh`, `net-rollback-254.sh`, `homelab-keyless-root.sh`, `homelab-kiosk-x11` | ✅ **`host/` (31.4)** | ❌ | ❌ | — | — | ⚠︎ instalação NÃO testada | 🟡 |
| Scripts host (`/opt/scripts`) | `backup-home-server.sh`, `lightnvr-storage-guard.sh`, `postboot-validate.sh`, `pre-/post-maintenance-check.sh`, `cdp-eval.py` | ✅ **`host/scripts/` (2026-12-08)** | ✅ | ✅ | — | — | ✅ (`cmp`, `bash -n`, `py`) | 🟡 |
| Kiosk (cadeia completa) | `homelab-kiosk.service`, `getty@tty1…/autologin.conf`, `~/.xinitrc`, `~/.bash_profile`, `.fluxbox/*`, `homelab-kiosk`, `homelab-display`+links | ✅ **`host/` (31.4)** | ❌ | ❌ | — | perfil `chromium-kiosk` + CA | ⚠︎ instalação NÃO testada | 🟡 |
| Systemd (units custom) | backup/snapshot, `homelab-*`, `lightnvr-storage-guard.*`, `postboot-validate`, `audit-pos-reboot` → **Git `systemd/`**; kiosk → **`host/kiosk/`**; `docker.service.d` → legado | ✅ (maioria) | ✅ | ✅ | — | — | ✅ (`verify`, `diff -q`) | 🟢/🟡 |
| Cron (backups) | `/etc/cron.d/backup-*`, `backup-home-server` | ❌ | ✅ | ❌ | — | — | ✅ | 🟢 |
| Firewall | `homelab-firewall.service` + script | ⚠︎ (script em `scripts/`) | ✅ | ✅ | — | — | ✅ (nft check) | 🟢 |
| Rede (IP fixo `.254`) | `network/interfaces` (+ `host/sbin/net-*.sh`) | ⚠︎ scripts em `host/` | ❌ | ✅ (`system/etc`) | — | — | ⚠︎ | 🟡 |
| SSH (config) | `ssh/sshd_config(.d)` | ❌ | ❌ | ✅ | — | chave do cliente (A2) | ✅ | 🟢 |
| Certificados | `certs/`, `acme.json`, CA do host | ❌ (gitignore) | ✅ | ✅ | — | CA host derivar | ✅ | 🟢 |
| Secrets / `.envs` / `.htpasswd` | `secrets/`, `.envs/`, `configs/**/.htpasswd` | ❌ (by design) | ✅ | ✅ | — | — | ✅ (perms 600) | 🟢 |
| Bancos consistentes (HA, Kuma) | `.backup` por serviço | ❌ | ⚠︎ (voo) | ⚠︎ | ✅ | — | ✅ | 🟢 |
| Relatórios / inventários | `/opt/reports`, `manifests/` | ❌ | ✅ | ✅ | — | — | ✅ | 🟢 |

**Off-site: 🔴 BLOQUEADO — NÃO IMPLEMENTADO** (nenhuma linha acima depende de
ele existir; a recuperação só é 3-2-1 após destino real, ver `PLANO-EVOLUCAO`).

## Classificação de recuperação (Etapa 31.4, §14)

- 🟢 **RECUPERÁVEL**: config/stacks/Git, dados de aplicação via restic/tar,
  config pura do host via legado, secrets/certs via restic, cron/firewall.
- 🟡 **RECUPERÁVEL COM PROCEDIMENTO NÃO TESTADO**: estado do host (`host/` —
  instalação nunca ensaiada), units/timers custom nunca ensaiados num build
  pós-desastre, rede/IP `.254`.
- 🟠 **RECONSTRUÇÃO MANUAL**: perfil `~/.config/chromium-kiosk/` (login/grade),
  CA do host (derivável), gravações do NVR (perda), segredos não cobertos.
- 🔴 **LACUNA CRÍTICA**: apenas o **off-site inexistente** (3-2-1 = 0 cópia
  externa) — o `lightnvr.db` deixou de ser lacuna na **Etapa 31.5**
  (snapshot consistente + restore ensaiado, 🟢).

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
4. Estado do host **versionado** em `host/` (kiosk + `/usr/local/sbin` na
    31.4; **`host/scripts/` → `/opt/scripts` em 2026-12-08**) — instalar a
    partir do **Git** (ver `host/README.md`; instalação **NÃO TESTADA** de
    ponta a ponta):
    ```bash
    # kiosk (unit, autologin, X, fluxbox, bin, sbin), scripts de rede/boot
    # e scripts de operação em /opt/scripts
    # -> seguir host/README.md (instalação + symlinks homelab-display-*).
    ```
    As units operacionais (`homelab-*`, `lightnvr-storage-guard.*`,
    `postboot-validate`, `audit-pos-reboot`) vêm de `systemd/` — ver tabela 2.1.
 5. Recarregar `systemd`: `systemctl daemon-reload`; depois **ativar** as units
    conforme a tabela abaixo.

## 2.1 Tabela de units/timers de systemd (origem + instalação)

| Unit | Arquivo de origem | Instalação | Perm. | `daemon-reload` | Ativação | Teste de estado | Dependências |
|---|---|---|---|---|---|---|---|
| `backup-restic.service` | **Git** `systemd/backup-restic.service` | `install -m 644 … /etc/systemd/system/` | 644 | `systemctl daemon-reload` | (oneshot, pelo timer) | `systemctl status backup-restic.service` (após exec) / `Restart`? | script `backup-restic.sh` + repo `/var/backups/restic` + senha |
| `backup-restic.timer` | **Git** `systemd/backup-restic.timer` | `install -m 644 … /etc/systemd/system/` | 644 | idem | `systemctl enable --now backup-restic.timer` | `systemctl list-timers backup-restic.timer` | `After=homelab-health.timer` |
| `dooria-db-snapshot.service` | **Git** `systemd/dooria-db-snapshot.service` | `install -m 644 …` + `install -d -m 700 /var/backups/dooria` + `install -m 600 /dev/null /var/log/dooria-db-snapshot.log` | 644 | idem | (oneshot, pelo timer) | `systemctl status dooria-db-snapshot.service` | `stacks/dooria/scripts/db-snapshot.sh`; `After=docker.service` |
| `dooria-db-snapshot.timer` | **Git** `systemd/dooria-db-snapshot.timer` | `install -m 644 …` | 644 | idem | `systemctl enable --now dooria-db-snapshot.timer` | `systemctl list-timers dooria-db-snapshot.timer` | 05:33 (antes do restic 05:37) |
| `homelab-health.service` | **Git** `systemd/homelab-health.service` | `install -m 644 systemd/homelab-health.service /etc/systemd/system/` | 644 | idem | (oneshot, pelo timer) | `systemctl status homelab-health.service` | `monitoring/alert-engine.sh` |
| `homelab-health.timer` | **Git** `systemd/homelab-health.timer` | `install -m 644 systemd/homelab-health.timer /etc/systemd/system/` | 644 | idem | `systemctl enable --now homelab-health.timer` | `systemctl list-timers homelab-health.timer` | `After=docker.service network-online.target`; `/opt/docker/monitoring` |
| `homelab-firewall.service` | **Git** `systemd/homelab-firewall.service` | `install -m 644 systemd/homelab-firewall.service /etc/systemd/system/` | 644 | idem | `systemctl enable homelab-firewall.service` | `systemctl status` + `nft list ruleset` | `scripts/firewall.sh apply`; `After=docker.service` |
| `lightnvr-storage-guard.service` | **Git** `systemd/lightnvr-storage-guard.service` | `install -m 644 systemd/lightnvr-storage-guard.service /etc/systemd/system/` | 644 | idem | (oneshot, pelo timer) | `systemctl status` | `/opt/scripts/lightnvr-storage-guard.sh`; `After=…mount` |
| `lightnvr-storage-guard.timer` | **Git** `systemd/lightnvr-storage-guard.timer` | `install -m 644 systemd/lightnvr-storage-guard.timer /etc/systemd/system/` | 644 | idem | `systemctl enable --now lightnvr-storage-guard.timer` | `systemctl list-timers` | `OnBootSec=2min` / `OnUnitActiveSec=2min` |
| `postboot-validate.service` | **Git** `systemd/postboot-validate.service` | `install -m 644 systemd/postboot-validate.service /etc/systemd/system/` | 644 | idem | `systemctl enable postboot-validate.service` | `systemctl status` | `/opt/scripts/postboot-validate.sh`; `After=…mount` |
| `docker.service.d/10-lightnvr-mount.conf` | **restic** | `install -m 644 -D` no drop-in dir | 644 | idem | (drop-in automático; `systemctl edit` não) | `systemctl show docker -p After` | apenas `After=` (não `RequiresMountsFor`) |
| `homelab-kiosk.service` | **Git** `host/kiosk/homelab-kiosk.service` | `install -m 644 -D` | 644 | idem | `systemctl enable homelab-kiosk.service` *(opcional)* | status | `host/sbin/homelab-kiosk-x11` |
| `getty@tty1.service.d/autologin.conf` | **Git** `host/kiosk/getty-tty1-autologin.conf` | `install -m 644 -D` no drop-in dir | 644 | idem | (autologin) | agetty/`loginctl` | autologin do kiosk |

> Units do host instaladas: `homelab-firewall.service` (oneshot no boot),
> `homelab-health.timer`(5min), `lightnvr-storage-guard.timer`(2min),
> `postboot-validate.service` (oneshot no boot), `audit-pos-reboot.service`
> (oneshot no boot), `backup-restic.timer`(diário 05:37),
> `lightnvr-db-snapshot.timer`(diário 05:29, Etapa 31.5) e
> `dooria-db-snapshot.timer`(diário 05:33, ADR-027).
> `backup-restic.service`/`lightnvr-db-snapshot.*`/`dooria-db-snapshot.*` NÃO
> são capturados pelo restic (origem Git) — ver tabela.

## 3. Restaurar serviços

1. Recriar o HDD de gravações (ext4 `LIGHTNVR-REC`); montar por **UUID**
   `204f585b-3f1d-4a77-b7fc-796ca8b1792c` via `fstab` (nunca `/dev/sdX`).
2. `docker compose up -d` por stack em `/opt/docker/stacks/` (ou stack
   geral), na ordem de `DEPENDENCIES.md`.
3. Restaurar dados persistentes: usar os **tars por serviço** para bancos
   consistentes (`backups/homeassistant/*`, `backups/uptime-kuma/*`,
   `backups/mosquitto/*`, `backups/esphome/*`) e o restic p/ arquivos/config.
4. **LightNVR**: restaurar o banco a partir do **snapshot consistente**
   (`/var/backups/lightnvr/lightnvr-*.db` ou via restic — Etapa 31.5, teste
   ensaiado; ver `docs/stages/031.5-lightnvr-db-backup.md` §7) e demais
   `data/lightnvr/` do restic.
5. **DoorIA (Postgres)**: restaurar o banco a partir do dump consistente
   `/var/backups/dooria/dooria-*.dump` (no restic; o data dir ativo **não** é
   copiado) — subir a stack, depois
   `docker exec -i dooria-postgres pg_restore -U dooria -d dooria_db --clean --if-exists < dump`;
   validar com `stacks/dooria/scripts/restore-test.sh`. O app é rebuildado do
   clone `/opt/dooria` + patch (`stacks/dooria/patches/`).
6. Restaurar/secrets já cobertos pelo `restic restore` (§2.2); reconfigurar
   credenciais que **não** estão em nenhum backup: **câmeras (RTSP)**,
   **senhas HA/Admin/Traefik/painel** e **chaves SSH** (`secrets/dooria/app.env`
   vem do restic).
7. **Console local (kiosk)**: instalar a partir do **Git** (`host/README.md` —
   unit `homelab-kiosk.service`, `/usr/local/sbin/homelab-kiosk-x11`,
   `getty@tty1…/autologin.conf`, `~/.xinitrc`, `~/.bash_profile`, Fluxbox,
   `homelab-kiosk`, `homelab-display` + links). **Recriação manual** apenas do
   perfil `~/.config/chromium-kiosk/` (login + ordem da grade) e do CA do host
   (derivar de `certs/local/home.arpa.crt`). Scripts de rede/boot em
   `host/sbin/` — disponíveis no Git.

## 4. Revalidar

- [ ] `systemctl --failed` → vazio.
- [ ] 19/19 containers `healthy` (15 base + 4 DoorIA).
- [ ] HDD montado por UUID; LightNVR gravando.
- [ ] `dig @192.168.18.254 ...` e HTTPS dos serviços OK.
- [ ] Firewall ativo (`nft list ruleset`).
- [ ] Timers/cron ativos; backups rodando (`backup-restic.timer`, crons 04:23–04:53).
   - [ ] Snapshots 05:29/05:31/05:33 (`lightnvr`, `mikrodash`, `dooria`) e
     `restic -r /var/backups/restic snapshots` lista o histórico.
- [ ] MikroDash: `https://mikrodash.home.arpa/healthz` = `200`; DNS e
  monitor Uptime Kuma id 14 OK.
- [ ] Nasnet Panel: `https://nasnet.home.arpa/health` = `200`; 3 proxies
  `nasnet-proxy-*` `healthy`; DNS e monitor Uptime Kuma id 15 OK.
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
- **Estado do host** (agora **versionado** em `host/` — kiosk + `/usr/local/sbin`
  desde a **Etapa 31.4**; `/opt/scripts` via `host/scripts/` em 2026-12-08):
  disponível no **Git**; a **instalação** em máquina nova **NÃO foi testada** de
  ponta a ponta (🟡). Recriação manual restrita ao
  perfil `~/.config/chromium-kiosk/` (credenciais + ordem da grade) e ao CA do
  host (derivável de `certs/local`).
- **Configuração pura do host**: `fstab`, `crypttab`, `network/interfaces`,
  `dhcpcd.conf`, `ssh/sshd_config(.d)`, `docker/daemon.json`, `sysctl.d/*`,
  `default/grub`, `logrotate.d/*`, `lvm/lvmlocal.conf` — **só** no tar legado
  (`backups/system/etc/`), **não** no restic nem no Git.
- **Snapshot consistente do `lightnvr.db`**: **RESOLVIDO na Etapa 31.5** — o
  restic agora usa o snapshot consistente (`/var/backups/lightnvr/lightnvr-*.db`
  via **SQLite Online Backup API**, `integrity_check=ok`) e o `database/` ativo
  está **fora** do source; **Etapa 31.6**: `backup-restic.sh` **gera** o
  snapshot se ausente/velho (**self-heal**) e **aborta** se não o conseguir; o restore foi **ensaiado** (restic → `integrity_check=ok`). Ver
  `docs/stages/031.5-lightnvr-db-backup.md` e `stacks/lightnvr/README.md`.
  Tratar a restauração como **procedimento comprovado**; o **restore funcional
  do container é 🟡 NÃO TESTADO** (§14 do doc 031.5 — exige parar o container).
- **MikroDash:** o banco ativo (`data/management/mikrodash/mikrodash.db` e
  `-wal`/`-shm`) é excluído; o snapshot consistente em
  `/var/backups/mikrodash` e o `/data/.secret` entram no restic. Em
  2026-11-13 o snapshot foi localizado no restic (`b6e41c18`) e restaurado com
  `quick_check`/`integrity_check=ok`; em 2026-11-15 o restore funcional em
  container descartável passou (`/healthz`, login e `RB-Sevila` via
  `/api/routers`). O restic `f51bd48e` contém um RB, `5f9f6071` dois e
  `26c12421` (2026-11-17) contém `RB-Sevila`, `RB-Anjo` e `RB-SFO-Enlace`.
  Após restore, validar login e recadastrar RouterOS se o `.secret` não for
  restaurado.
- **Nasnet Panel:** config/compose/README entram no restic; o SQLite por RB
  (`data/management/nasnet-panel/*.db`, `-wal`, `-shm`) é cache regenerável e
  fica **fora**. Após restore, subir o stack, abrir o painel e consultar cada
  RB com o usuário `nasnet` read-only; as credenciais estão em
  `secrets/nasnet/readonly.txt` (600). Não há snapshot/timer próprio.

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
   ESPHome, painel Traefik (regerar/recriar como documentado) e DoorIA
   (`secrets/dooria/app.env` + clone `/opt/dooria` para rebuild do app).
10. **Validar:** `systemctl --failed` vazio; 19/19 `healthy` (15 base + 4 DoorIA); DNS/HTTPS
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
