# Recuperação operacional — Home Server `homelab` (Etapa 24)

Procedimentos **executáveis por outro administrador**. Todos os comandos
assumem acesso `root` (via console físico ou SSH). Nesta instalação o
caminho do administrador é `root`; `sudo` não está instalado.

Para reconstrução completa do zero, ver
`/opt/docker/backups/system/recovery/RECONSTRUCTION.md`.

Atalho de diagnóstico rápido:

```bash
/opt/docker/monitoring/health-check.sh        # estado atual -> /opt/reports/health-current.txt
tail -n 30 /opt/docker/data/monitoring/logs/alerts.log
docker ps --format '{{.Names}}\t{{.Status}}'
```

---

## 0. Backup local cifrado (restic) — Etapa 31

Backup local dos dados críticos em `/var/backups/restic` (AES-256, dedup),
disparado diariamente às 05:37 (`backup-restic.timer`). Documentação completa:
`docs/stages/031-backup-offsite.md`.

> **Importante (Etapa 31.2):** **não existe backup off-site real** (A1). Todo
> comando abaixo usa o repositório **local** `/var/backups/restic`. A
> recuperação a partir de um *destino remoto* está documentada (mas **NÃO
> comprovada**) em `REBUILD.md` → "Recuperação em máquina nova a partir do
> destino off-site". Se o SSD for perdido junto, o restic local morre junto;
> o GitHub + (`futuro`) destino remoto são o caminho de reconstrução. Não tratar
> um backup local OK como se o remoto existisse. A **fonte de cada item**
> (restic × legado × Git × lacuna) está na **matriz de recuperação** abaixo
> e no `REBUILD.md`.

```bash
# Listar snapshots
RESTIC_PASSWORD_FILE=/var/backups/restic/.repo-password \
  restic -r /var/backups/restic snapshots

# Restaurar tudo para /opt (NUNCA rodar sobre produção sem necessidade; usar /tmp)
RESTIC_PASSWORD_FILE=/var/backups/restic/.repo-password \
  restic -r /var/backups/restic restore latest --target /tmp/restic-restore

# Verificar integridade
RESTIC_PASSWORD_FILE=/var/backups/restic/.repo-password \
  restic -r /var/backups/restic check --with-cache

# Monitore a condição `backup_restic_local` no health-check (OK <= 28h / CRIT > 52h).
```

> Secret: a **senha** do repositório está em `/var/backups/restic/.repo-password`
> (root-only, fora do Git) **e** deve ter cópia em papel/gestor de senhas —
> sem ela o repositório é irrecuperável.

### Fontes por tipo de item (Etapa 31.3)

- **Dados de aplicação + runtime** (`/opt/docker/data`, `config/`, `configs/`,
  `secrets/`, `.envs`, `/opt/scripts`, `/opt/reports`, `/etc/cron.d` e as
  units/timers custom): **Restic** — banco em WAL é cópia em voo; para dados
  **consistentes** do HA/Uptime Kuma usar os **tars por serviço**
  (`backups/homeassistant/ha-config-*.tar.gz`,
  `backups/uptime-kuma/uptime-kuma-*.tar.gz`).
- **Configuração pura do host** (`fstab`, `crypttab`, `ssh/sshd_config(.d)`,
  `network/interfaces`, `dhcpcd.conf`, `docker/daemon.json`, `sysctl.d/*`,
  `grub`, `logrotate`, `lvm`): **SÓ no tar legado**
  (`backups/system/home-server-*.tar.gz` → `system/etc/`). Não estão no restic.
- **Units do `backup-restic`**: **Git** (`/opt/docker/systemd/`, Etapa 31.1).
- **Estado do host (kiosk + `/usr/local/sbin`)**: **Git `host/`** (Etapa 31.4 —
  ver `host/README.md`): `homelab-kiosk.service`, `homelab-kiosk-x11`,
  `getty@tty1.service.d/autologin.conf`, `~/.xinitrc`, `~/.bash_profile`,
  `.fluxbox/*`, `homelab-kiosk`, `homelab-display`(+links),
  `net-apply-254.sh`, `net-rollback-254.sh`, `homelab-keyless-root.sh`.
  → Instalação **em host novo NÃO TESTADO** (ver §13).
- **Perfil do Chromium do kiosk** (`~/.config/chromium-kiosk/`): **recriação
  manual** (contém BasicAuth/ordem da grade — nunca versionar).
- **CA do host** (`/usr/local/share/ca-certificates/home.arpa.crt`): derivar de
  `/opt/docker/certs/local/home.arpa.crt` (restic) + `update-ca-certificates`.
- **LightNVR (banco)**: snapshots consistentes em `/var/backups/lightnvr/`
  (`lightnvr-*.db`, via **SQLite Online Backup API**, Etapa 31.5) e no restic
  (fonte `/var/backups/lightnvr`; o `database/` ativo NÃO é mais fonte). O
  `backup-restic.sh` **gera** o snapshot se ausente/velho (**self-heal**, ≤26 h;
  Etapa 31.6) e só aborta se não conseguir. **Restore ENSAIADO**
  (snapshot → restic → restore → `integrity_check=ok`) — procedimento em
  `docs/stages/031.5-lightnvr-db-backup.md` §7; **restore funcional do
  container: 🟡 NÃO TESTADO** (exige parar o lightnvr).

---

## 1. Reiniciar o Docker (daemon)

Não derruba os containers em execução (o `containerd` os mantém); apenas
reconecta o daemon. Útil se a API do Docker travar.

```bash
systemctl restart docker
systemctl is-active docker
docker ps
```

Tempo medido na Etapa 24: daemon ativo em ~8 s; nenhum container caiu.

## 2. Reiniciar um container

```bash
docker restart <container>          # homeassistant|mosquitto|traefik|adguard|esphome|lightnvr
docker inspect <container> --format '{{.State.Status}} {{.State.Health.Status}}'
docker logs <container> --since 2m
```

Recovery esperado (medido Etapa 24): ESPHome ~7 s, HA ~16 s, LightNVR ~7 s.

## 3. Reiniciar o servidor

```bash
systemctl reboot
```

Nunca usar desligamento forçado. Após reconectar:

```bash
uptime; systemctl --failed
docker ps
findmnt /opt/lightnvr-recordings
```

Medido na Etapa 24: boot de ~36 s (kernel+userspace); parada→serviços
completos em ~2–3 min. Todos os 19 containers (15 base + 4 DoorIA) voltam sozinhos
(`restart: unless-stopped`). Um alerta `system_reboot` (WARNING) é
registrado pelo motor de alertas ao detectar o novo `boot_id`.

## 4. Verificar o HDD do LightNVR

O caminho **precisa** estar montado de fato (não basta o diretório existir).

```bash
findmnt /opt/lightnvr-recordings          # confirmar origem/UUID 204f585b-…
df -h /opt/lightnvr-recordings
smartctl -H -A -d sat /dev/disk/by-id/ata-WDC_WD10SPZX-35Z10T0_WXR2AC0N5X6V
```

Se `findmnt` não mostrar o dispositivo, o guard para o LightNVR
automaticamente (item 5). Para diagnosticar:

```bash
lsblk -o NAME,SIZE,FSTYPE,LABEL,MOUNTPOINT,UUID
ls -l /dev/disk/by-uuid/204f585b-3f1d-4a77-b7fc-796ca8b1792c
journalctl -b -k | grep -iE 'sdb|EXT4-fs'
mount /opt/lightnvr-recordings        # monta pelo UUID do fstab (nofail)
```

Nunca usar `/dev/sdX` fixo: a letra muda entre boots; usar UUID.

## 5. Verificar/recuperar o LightNVR

Proteção contra HDD desmontado (§7 da Etapa 23), a cada 2 min:

```bash
systemctl status lightnvr-storage-guard.timer --no-pager
tail -n 10 /opt/docker/data/monitoring/logs/lightnvr-guard.log
ls -l /opt/docker/data/monitoring/lightnvr-guard.stopped   # existe = LightNVR parado de propósito
```

- HDD montado → grava; guard só registra `OK`.
- HDD ausente → guard **para** o `lightnvr` (evita gravar no SSD) e cria o
  marcador. Quando o HDD volta, o guard reinicia o container sozinho.

Recuperação manual do container:

```bash
docker restart lightnvr
docker inspect lightnvr --format '{{.State.Health.Status}}'
curl -sk --resolve nvr.home.arpa:443:127.0.0.1 https://nvr.home.arpa/ -o /dev/null -w '%{http_code}\n'   # 200
```

Conferir gravação indo para o **HDD** (e não para o SSD):

```bash
find /opt/lightnvr-recordings/mp4 -name '*.mp4' -newermt '-5 min' | head
find /opt/docker/data/lightnvr/var-lib/lightnvr/data -name '*.mp4' | wc -l   # deve ser 0
```

Detalhes da stack: `/opt/docker/stacks/lightnvr/README.md`.

## 6. Restaurar uma configuração a partir do backup

Backup principal do sistema:

```bash
ls -l /opt/docker/backups/system/*.tar.gz
sha256sum -c /opt/docker/backups/system/home-server-<stamp>.tar.gz.sha256
tar -tzf /opt/docker/backups/system/home-server-<stamp>.tar.gz | head
```

O tar contém `source/opt-docker/` + `system/etc/` + `manifests/`.
Para extrair um único arquivo, sem sobrescrever produção:

```bash
tar -xzf /opt/docker/backups/system/home-server-<stamp>.tar.gz \
  -C /tmp/restore ./source/opt-docker/config/.../arquivo
diff -u /caminho/atual /tmp/restore/.../arquivo   # comparar antes de aplicar
```

Backups por serviço (menores): `/opt/docker/backups/{homeassistant,mosquitto,esphome}/`.
Exemplo — restaurar config do Mosquitto (validado na Etapa 24):

```bash
tar -xzf /opt/docker/backups/mosquitto/mosquitto-config-<stamp>.tar.gz -C /tmp/restore
diff -r /tmp/restore /opt/docker/config/automation/mosquitto   # deve ser idêntico
# se preciso: cp -a /tmp/restore/. /opt/docker/config/automation/mosquitto/
docker restart mosquitto
```

## 7. Validar um backup

```bash
# integridade do arquivo
sha256sum -c /opt/docker/backups/system/<arquivo>.tar.gz.sha256
tar -tzf /opt/docker/backups/system/<arquivo>.tar.gz >/dev/null && echo "tar OK"
# tamanho, data e permissões
ls -l /opt/docker/backups/system/*.tar.gz
```

Executar o script de backup (grava `.sha256` e inventários):

```bash
/opt/scripts/backup-home-server.sh
```

## 8. Diagnosticar DNS

AdGuard Home publica 53/tcp+udp no host. Teste local e via IP do servidor:

```bash
dig +short @127.0.0.1 google.com
dig +short @192.168.18.254 google.com
for n in adguard.home.arpa pihole.home.arpa traefik.home.arpa nvr.home.arpa ha.home.arpa esphome.home.arpa portaria.home.arpa; do
  dig +short @192.168.18.254 "$n"; done
```

Se falhar: `docker ps` (adguard healthy), `docker logs adguard --since 5m`,
e conferir se a porta 53 está escutando (`ss -lunp | grep :53`). **Não**
alterar o DNS global nem o RouterOS para resolver problema local.

## 9. Recuperar o Home Assistant

```bash
docker restart homeassistant
docker logs homeassistant --since 3m | grep -iE 'error|traceback'
curl -sk --resolve ha.home.arpa:443:127.0.0.1 https://ha.home.arpa/ -o /dev/null -w '%{http_code}\n'  # 302
```

Config em `/opt/docker/config/automation/homeassistant/`. Para restaurar:

```bash
docker stop homeassistant
tar -xzf /opt/docker/backups/homeassistant/ha-config-<stamp>.tar.gz -C /opt/docker/config/automation/homeassistant/
docker start homeassistant
```

A senha inicial do owner está em `/root/.ha-owner-pass` (600) — trocar no
primeiro uso.

## 10. Recuperar o Mosquitto

```bash
docker restart mosquitto
docker inspect mosquitto --format '{{.State.Health.Status}}'
# teste pub/sub com o usuário do HA (ver secrets) em tópico permitido (telemetry/#)
```

Config: `/opt/docker/config/automation/mosquitto/{mosquitto.conf,acl,passwd}`.
Nunca expor 1883 à WAN. O HA reconecta sozinho (cliente `172.19.0.2`).

## 11. Recuperar o Traefik

```bash
docker restart traefik
docker logs traefik --since 5m | grep -i error
curl -sk --resolve nvr.home.arpa:443:127.0.0.1 https://nvr.home.arpa/ -o /dev/null -w '%{http_code}\n'
```

Config dinâmica: `/opt/docker/configs/traefik/dynamic/`. O socket
`/var/run/docker.sock` é montado **read-only**; não remover.

## 12. Acesso via VPN

VPN **não instalada** (a Etapa 08 foi apenas preparação; a Etapa 24 proíbe
instalar novas VPNs). O acesso remoto hoje depende de SSH na LAN. Quando
a VPN for adotada, a recuperação consistirá em reiniciar o container do
servidor VPN e validar o túnel — ainda **sem** recuperação automatizada.

## 13. Falhas sem recuperação automatizada

- Falha física do SSD de sistema (LUKS/LVM): reconstrução manual (§ RECONSTRUCTION.md).
- Falha do HD do NVR: sem redundância; perda das gravações.
- Backup off-site ausente (pendência **A1**): um evento no local perde os dados
  (**OFF-SITE = BLOQUEADO / NÃO IMPLEMENTADO**).
- SSH aceita senha e chave (estado 2026-12-29: `PermitRootLogin yes` com credencial compartilhada, ADR-037 revertida); chaves Ed25519 instaladas para `root` e `andreljp`; reendurecer conforme auditoria 2026-12-29 (F-01).
- **Estado do host** (`host/` — kiosk + `/usr/local/sbin`): **versionado no Git
  desde a Etapa 31.4**, mas a **instalação em host novo é NÃO TESTADA**
  (procedimento em `host/README.md`).
- **`lightnvr.db`**: **RESOLVIDO na Etapa 31.5** — snapshot consistente
  (`/var/backups/lightnvr/lightnvr-*.db`, SQLite Online Backup API) + restic
  (fonte `/var/backups/lightnvr`; banco ativo fora). Restore **ENSAIADO**
  (integrity_check=ok). Procedimento: `docs/stages/031.5-lightnvr-db-backup.md`.
- Perfil do Chromium do kiosk: **recriação manual** (BasicAuth + ordem da grade).
- `cam-02` (.14) em lockout: requer probe RTSP manual.
- Canal externo de alertas: não configurado (local-only).

> Itens **PROCEDIMENTO DOCUMENTADO — SEM EVIDÊNCIA DE EXECUÇÃO**: fluxo de
> "máquina nova a partir do off-site" (`REBUILD.md`), instalação do estado do
> host (`host/README.md`). O snapshot consistente do `lightnvr.db` deixou de
> estar nesta lista (Etapa 31.5 — execução real comprovada).
