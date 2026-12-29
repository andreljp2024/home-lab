# Home Lab

Laboratório doméstico da **Enlace** para infraestrutura, redes, automação,
monitoramento, IA e experimentação de serviços. Este repositório é a **fonte
oficial do histórico técnico** do projeto (Etapa 30.1).

## Objetivo

Manter documentado e versionado o Home Server `homelab` — um host físico
único onde toda a infraestrutura da casa roda sob **Docker**, com acesso
apenas via **LAN** (sem exposição à WAN).

## Hardware

- Notebook **Samsung R430/R480/R440** (vendor: Samsung Electronics)
- CPU: **Intel Core i3 M380 @ 2.53 GHz** (2 núcleos / 4 threads)
- RAM: 8 GiB (7,6 GiB utilizáveis)
- SSD interno: 111,8 GB (sistema, LUKS+LVM) — Docker Root Dir `/var/lib/docker`
- HD externo: 931,5 GB (ext4, label `LIGHTNVR-REC`, UUID `204f585b-…`) —
  **exclusivo** para gravações do LightNVR
- Rede: interface `enp6s0` (Ethernet), IP fixo `192.168.18.254/24`
- Vídeo: display interno LVDS-1 (1366×768) + saída HDMI (monitor externo)
- Sem UEFI dedicado observável: boot via BIOS legado (LUKS + LVM)

> Especificações confirmadas no ambiente atual; não contém suposições.

## Sistema operacional

- **Debian GNU/Linux 13 (trixie)** — kernel `6.12.122+deb13-amd64` (atualizado; sem reboot pendente)

## Infraestrutura

Composição real encontrada no ambiente (19 containers Docker, 7 redes):

```text
Debian 13 (homelab, 192.168.18.254)
  └── Docker
       ├── Traefik        proxy reverso (TLS local, *.home.arpa)
       ├── AdGuard Home   DNS local + ad-block (53/tcp-udp)
       ├── LightNVR       CFTV — 13 câmeras (HD externo ausente: monitor-only)
       ├── Home Assistant automação residencial (ha.home.arpa)
       ├── ESPHome        Device Builder (firmware ESP)
       ├── Mosquitto      broker MQTT (rede automation, só interno)
       ├── Homepage       painel central (home.home.arpa)
       ├── Uptime Kuma    monitoramento de serviços
       ├── MikroDash      gestão/monitoramento de RouterOS 7 (mikrodash.home.arpa)
       ├── Nasnet Panel   consulta RouterOS 7 read-only (nasnet.home.arpa)
       ├── Cloudreve      armazenamento em nuvem pessoal (drive.home.arpa)
       ├── painel-traefik UI de status do Traefik (nginx)
       └── DoorIA (produção web; hardware simulado) — porteiro/interfone IP (4 containers:
                    dooria-postgres, dooria-app, dooria-asterisk, dooria-go2rtc)
```

Componentes adicionais: Fluxbox (X11, sessão console do kiosk),
Chromium (quiosque com a grade do NVR), Xorg + Xwrapper, monitors systemd,
timers e crons de backup. Ver `SERVICES.md` / `INVENTORY.md`.

## Estado atual

Base estável: **Etapa 31.7** concluída (endurecimento da validação do snapshot
do LightNVR). O backup **local** cifrado (restic) e os snapshots consistentes
dos bancos (LightNVR, MikroDash, DoorIA, Cloudreve) estão ativos; o destino
**off-site continua bloqueado (A1)** por falta de credenciais/destino reais. A
gestão de RouterOS 7 roda em dois painéis (MikroDash e Nasnet Panel,
ADR-031/032), o **Cloudreve** (`drive.home.arpa`, ADR-033) foi implantado em
2026-12-08 com SQLite e backup consistente, e o **DoorIA** opera em **produção
web** (`NODE_ENV=production`/`DEPLOY_TARGET=production`) com hardware simulado;
SIP/relés do XPE seguem pendentes para o go-live físico. O reboot para o kernel `6.12.122` foi
**concluído** (kernel em uso: `6.12.122`).

## Próximos objetivos

Ver **`ROADMAP.md`**.

---

# Home Server `homelab` — Documentação da Infraestrutura

Atualizado: 2026-12-29
Host: Debian 13 (trixie) — kernel 6.12.122+deb13-amd64 (sem reboot pendente) — x86_64

## Visão geral

Todos os serviços rodam em containers Docker no SSD interno.
O HD externo de 1 TB é usado **exclusivamente** para gravações do LightNVR.

```
Debian 13 (homelab, 192.168.18.254)
  └── Docker
       ├── Traefik        proxy reverso
       ├── AdGuard Home   DNS local + ad-block
       ├── LightNVR ────── HD externo 1 TB (gravações)
       └── Home Assistant automação residencial
            └── ESPHome   Device Builder (firmware ESP)
```

## Estrutura de diretórios (SSD)

| Caminho | Conteúdo |
|---|---|
| `/opt/docker/stacks/` | um `docker-compose.yml` por serviço |
| `/opt/docker/configs/` | configuração não sensível |
| `/opt/docker/data/` | volumes persistentes |
| `/opt/docker/secrets/` | credenciais (modo 700) |
| `/opt/docker/backups/` | backups de configuração |
| `/opt/docker/logs/` | logs |
| `/opt/docker/certs/` | certificados TLS |

Docker Root Dir: `/var/lib/docker` (SSD, **não** alterar).

## Serviços

### Traefik
- Hostname: `traefik.home.arpa`
- Diretório: `/opt/docker/stacks/traefik`
- Rede: `proxy`
- Imagem: `traefik:v3.7.13@sha256:24841fe2…` (reporta v3.7.13)
- Atualizado de v3.4.5: o cliente Docker do Traefik usava a API 1.24,
  abaixo do mínimo 1.40 exigido pelo Docker 29, e o provider falhava.
- TLS interno por certificado local (abaixo). **Não** usa Let's Encrypt
  público — resolvido para hostnames que não são públicos.
- Certificado: `/opt/docker/certs/local/home.arpa.crt` + `.key` (chave 600),
  gerado por `/opt/docker/certs/local/gen-local-cert.sh`
  (self-signed, CN `home.arpa`, SAN `home.arpa`, `*.home.arpa`, `*.homelab.local`).
- Configuração dinâmica: `/opt/docker/configs/traefik/dynamic/tls.yml`
  (`sniStrict: true`, certificados default e de wildcard).
- Logs de acesso/erro em `/opt/docker/logs/traefik` (`access.log`,
  `traefik.log`), rotacionados por `/etc/logrotate.d/traefik`
  (`size 20M`, mantém 7, `compress`, `copytruncate` — 2026-10-08).

### AdGuard Home
- Hostname canônico: `adguard.home.arpa`; `pihole.home.arpa` e
  `pihole.homelab.local` seguem como aliases de compatibilidade.
- Diretório: `/opt/docker/stacks/adguard` (o stack legado `stacks/pihole`
  permanece parado para rollback).
- Rede: `proxy` (alias de rede `pihole` mantido para o Uptime Kuma).
- Porta DNS: 53/tcp e 53/udp (mesmo IP `192.168.18.254`; RouterOS/DHCP não mudam).
- UI/API: AdGuard Home v1.0.2 em `/` e `/control/*`, com BasicAuth própria.
- Usuário `admin`; senha em `/opt/docker/secrets/adguard/admin_pass.txt` (600).
- DNS local: rewrites em `/opt/docker/data/adguard/conf/AdGuardHome.yaml`
  (editar pela UI/API, não à mão com o container rodando).
- Migração Pi-hole → AdGuard concluída em 2026-12-15; ver
  `stacks/adguard/README.md` e a seção de rollback.

### LightNVR
- Hostname: `nvr.home.arpa`
- Diretório: `/opt/docker/stacks/lightnvr`
- Imagem: `ghcr.io/opensensor/lightnvr@sha256:427a7d21…` (oficial 0.52.0; digest fixado)
- Configuração: `/opt/docker/data/lightnvr/etc-lightnvr`
- Dados: `/opt/docker/data/lightnvr/var-lib`
- Gravações: `/opt/lightnvr-recordings` — HD externo, ext4, montado por
  UUID `204f585b-3f1d-4a77-b7fc-796ca8b1792c` (label `LIGHTNVR-REC`).
  **Nunca referenciar por `/dev/sdX`**: a letra muda entre boots (ver abaixo).
- Logs internos (`lightnvr.log`, `go2rtc.log` em `data/lightnvr/var-log`)
  rotacionados por `/etc/logrotate.d/lightnvr` (diário, `size 20M`, mantém 7,
  `copytruncate` — o processo mantém o arquivo aberto).
- Ver `/opt/reports/etapa-12-lightnvr-capacidade.txt` antes de alterar
  qualquer câmera, retenção ou bitrate.

### Home Assistant
- Hostname: `ha.home.arpa`
- Diretório: `/opt/docker/stacks/automation/homeassistant`
- Configuração: `/opt/docker/config/automation/homeassistant` (700)
- Dados: `/opt/docker/data/automation/homeassistant` (700)
- Backups: `/opt/docker/backups/homeassistant` (700)
- Imagem: `homeassistant/home-assistant:2026.9.4` (tag exata, não `latest`)
- Rede: `proxy`; **sem** porta publicada, sem `network_mode: host`,
  sem privilégios e sem socket do Docker.
- Acesso: `https://ha.home.arpa` (certificado local; o navegador vai
  avisar que é autoassinado). Por trás do Traefik, porta 8123 interna.
- Backup manual: `/opt/docker/scripts/backup-homeassistant.sh`
  (banco copiado pela API de backup do SQLite, retenção dos 5 últimos).
- **Reverse proxy — obrigatório:** o HA responde `HTTP 400` a qualquer
  requisição que chegue com `X-Forwarded-For` se `use_x_forwarded_for`
  não estiver ativo. Nesta versão a migração YAML → `.storage/http`
  **descarta** `use_x_forwarded_for` e `trusted_proxies` e grava
  `yaml_migration_done: true`, ou seja, o `configuration.yaml` deixa de
  valer depois do primeiro arranque. As chaves estão gravadas em
  `.storage/http`; o `configuration.yaml` é mantido como fallback para
  uma reinstalação do zero.
- Conta de owner: `admin` (is_owner, grupo system-admin). Senha inicial
  em `/root/.ha-owner-pass` (600) — **trocar na interface**, pois ficou
  exposta no registro da instalação.
- Onboarding parcialmente concluído: `user` feito; `core_config`,
  `analytics` e `integration` pendentes de propósito, porque `core_config`
  cria 4 integrações externas automaticamente. Concluir pela interface.
- Logs internos do HA rotacionados por `/etc/logrotate.d/homeassistant`.
- Backup diário agendado em `/etc/cron.d/backup-homeassistant` (04:23);
  log em `/var/log/backup-homeassistant.log`.

### Mosquitto (broker MQTT)
- Diretório: `/opt/docker/stacks/automation/mosquitto`
- Configuração: `/opt/docker/config/automation/mosquitto` (750) — `mosquitto.conf`, `acl`, `passwd`
- Dados: `/opt/docker/data/automation/mosquitto/data` (persistência) e `.../log`
- Backups: `/opt/docker/backups/mosquitto` (700)
- Segredos: `/opt/docker/secrets/mosquitto` (700) — `passwd.txt` do usuário
  `homeassistant` (600) e `healthcheck_pass.txt` (640, grupo 1883)
- Imagem: `eclipse-mosquitto:2.1.2-alpine` (tag fixada; **não** `latest`)
- Container: `mosquitto`, processo como `uid 1883`, `restart: unless-stopped`
- Rede: **`automation`**, exclusiva. Não entra na rede `proxy` e não passa
  pelo Traefik — MQTT não é interface web, e não há host `mqtt.home.arpa`.
- Porta: `1883` apenas dentro da rede `automation`. **Nenhuma** porta
  publicada no host (`PortBindings` vazio); 1883/8883 não escutam na LAN
  nem na WAN, e não há TLS/8883 configurado.
- Autenticação: obrigatória (`allow_anonymous false`). Usuários:
  `homeassistant` e `healthcheck` (este último só lê `$SYS/broker/version`).
- ACL: escrita só em `homeassistant/#`, `telemetry/#`, `sensor/#` e
  `device/#`. Leitura ampla (`topic read #`) porque o HA assina `#` para
  autodetectar entidades. Qualquer escrita fora desses prefixos é negada —
  validado com publicação QoS 1 + verificação de entrega.
- Persistência: `persistence true` + `mosquitto.db`; retidos sobreviveram
  a um `docker compose restart` (log: `Restored 1 retained messages`).
- Home Assistant: integração `mqtt` criada apontando para `mosquitto:1883`
  (host interno, **não** o endereço do Traefik nem o público). Para isso o
  compose do HA passou a declarar também a rede `automation`.
- Backup: `/opt/docker/scripts/backup-mosquitto.sh` (config, ACL e hashes;
  nunca a senha em texto), retenção dos 5 últimos, diário às 04:23 em
  `/etc/cron.d/backup-mosquitto`, log em `/var/log/backup-mosquitto.log`.

**Ordem obrigatória no `mosquitto.conf`:** `listener` precisa vir antes de
`max_connections`/`max_keepalive`, senão o broker cria um listener padrão
em 1883 e falha com `Error: Address in use`. E `per_listener_settings` foi
**deprecado no 2.1** — não usá-lo.

**O arquivo de ACL é organizado em blocos por usuário:** cada regra vale
para o usuário do bloco em que aparece. Uma regra acrescentada no fim do
arquivo pertence ao *último* usuário, não ao `homeassistant`.

### ESPHome (Device Builder)
- Hostname: `esphome.home.arpa`
- Diretório: `/opt/docker/stacks/automation/esphome`
- Dados: `/opt/docker/data/automation/esphome` (700) — projetos YAML,
  `secrets.yaml`, settings e histórico git
- Backups: `/opt/docker/backups/esphome` (700)
- Imagem: `ghcr.io/esphome/esphome:2026.9.1` (tag exata; **não** `latest`)
- Container: `esphome`, `restart: unless-stopped`
- Rede: **`proxy`** apenas. Sem porta publicada, sem `network_mode: host`,
  sem privileged e sem socket do Docker. O painel escuta **6052/TCP**
  internamente; o container é alcançável só pelo Traefik.
- **Dashboard:** a partir do 2026.9.x o painel embutido foi substituído
  pelo **Device Builder** (frontend SPA). O CLI `esphome dashboard` não
  existe mais nesta imagem; o entrypoint sobe o Device Builder, que serve
  o painel em 6052 e registra o mDNS `_esphomebuilder._tcp.local.` (e
  navega `_esphomelib._tcp.local.` para descobrir dispositivos).
- **Volume montado em `/config`, nunca em `/esphome`.** Nesta imagem o
  pacote Python `esphome` é um install editável cuja origem é `/esphome`;
  um bind mount ali esconde a árvore de código e o container morre com
  `ModuleNotFoundError: No module named 'esphome'`. Persistência = `/config`.
- **Autenticação em duas camadas (§19):**
  1. basicAuth do Traefik (`esphome-auth@file`), usuário `esphome`;
  2. autenticação nativa do Device Builder (`ESPHOME_USERNAME` /
     `ESPHOME_PASSWORD`), que sem isso sobe com o aviso
     “Dashboard is running WITHOUT AUTHENTICATION” e deixaria qualquer
     container da rede `proxy` gerenciar os dispositivos.
  - Senha do basicAuth: `/opt/docker/secrets/traefik/esphome_pass.txt` (600).
  - Hash: `/opt/docker/configs/traefik/dynamic/esphome-auth.htpasswd` (600),
    middleware em `.../dynamic/tls.yml`.
  - Credencial nativa: `/opt/docker/secrets/esphome/dashboard.env` (600),
    gerada a partir do mesmo segredo — uma credencial só para o usuário.
  - Não registrar senhas em relatórios.
- **Sem dispositivos físicos ainda.** Nenhum hardware ESP foi confirmado,
  então não há `/dev/ttyUSB*` mapeado nem firmware compilado. Quando houver
  hardware, mapear somente o device USB específico e compilar pelo painel.
- Dispositivos ESP não usam MQTT: a via é a API nativa do ESPHome. O
  Mosquitto não entra “só porque existe”.
- Backup: `/opt/docker/scripts/backup-esphome.sh` (YAMLs, secrets, projetos,
  histórico git e o `compose.yml`; exclui o cache de build `.esphome`),
  retenção dos 5 últimos, diário às 04:33 em `/etc/cron.d/backup-esphome`,
  log em `/var/log/backup-esphome.log`. O tarball contém segredos dos
  dispositivos — fica modo 600 e **não** vai para o HD do LightNVR.

## Rede

- Interface: `enp6s0`
- Endereço: `192.168.18.254/24`
- Gateway: `192.168.18.1`
- MAC: `e8:11:32:46:f2:c2`
- Redes Docker externas: `proxy` (web/Traefik) e `automation` (MQTT)

Nomes locais resolvidos pelo AdGuard Home para `192.168.18.254` (rewrites em
`AdGuardHome.yaml`): `homelab`, `traefik`, `pihole`, `adguard`, `ha`, `nvr`,
`esphome`, `home`, `uptime` (`*.home.arpa`) e `traefik.homelab.local` /
`pihole.homelab.local` / `adguard.homelab.local`.

O `/etc/resolv.conf` do host aponta para o **DNS público do AdGuard**
(`94.140.14.14`), não para o AdGuard Home local, e a etapa 13 proíbe alterar o
DNS global. Logo, no próprio host é preciso consultar o AdGuard Home
explicitamente:

```bash
dig @192.168.18.254 ha.home.arpa
```

Sem o `@192.168.18.254`, o `dig ha.home.arpa` no host não resolve — isso
é uma condição pré-existente do host, não um efeito da Etapa 13.

## Discos: nunca usar `/dev/sdX`

A enumeração SATA deste host **não é estável**. A cada reboot os discos podem
trocar de letra: o HD externo já apareceu como `/dev/sdb1` e como `/dev/sda1`, e
o SSD de sistema já foi `/dev/sda` e `/dev/sdb`.

Como o `/etc/fstab` monta por UUID, nada quebrou — mas qualquer
referência por letra é frágil e pode apontar para o disco errado.

| Função | Identificador estável |
|---|---|
| HD externo (gravações) | UUID `204f585b-3f1d-4a77-b7fc-796ca8b1792c`, label `LIGHTNVR-REC` |
| Sistema (LUKS/LVM) | UUID `5d3fb78e-bb3d-49cd-9daa-ee06dd9a5617` |

Para conferir sempre:

```bash
findmnt -no SOURCE,FSTYPE /opt/lightnvr-recordings
lsblk -o NAME,SIZE,FSTYPE,LABEL,UUID,MOUNTPOINT
```

Nenhum serviço é exposto à WAN.

## Recursos medidos (2026-10-02)

| Métrica | Valor |
|---|---|
| CPU total | 4 threads (i3 M380) |
| RAM | 7,6 GiB |
| Swap | 5,7 GiB |
| SSD (`/`) | 103 GB — 91 GB livres |
| HD externo | 916 GB — 850 GB livres |

LightNVR com 6 câmeras 1080p30: ~34% CPU, ~121 MiB RAM,
~39,4 GB/dia por câmera.

Mosquitto consome ~2 MiB de RAM e <0,1% de CPU — o peso vem do LightNVR.
ESPHome Device Builder: ~135 MiB de RAM e ~0% de CPU em repouso
(processo Python/aiohttp), sem limite de memória no compose.

## Segurança (Etapa 16)

- **SSH:** porta 22. `MaxAuthTries 4`, `LoginGraceTime 30`, sessões ociosas
  encerradas em 15 min. Drop-in em `/etc/ssh/sshd_config.d/99-hardening.conf`.
  **Estado em 2026-12-29 (ADR-037 revertida por solicitação do administrador):**
  `PermitRootLogin yes` e `PasswordAuthentication yes`, credencial compartilhada
  entre `root` e `andreljp` (`chage` sem expiração); chaves Ed25519 de `root` e
  `andreljp` permanecem instaladas. Exceção de risco alto (F-01 reaberto) — ver
  `ARCHITECTURE-DECISIONS.md` ADR-037 e `/opt/reports/auditoria-20261229-senior.md`.
  `X11Forwarding` mantido (em uso).
- **Firewall:** `nftables` via `iptables/ip6tables`. `INPUT` DROP, com
  loopback, ESTABLISHED, ICMP, DHCP e LAN `192.168.18.0/24` para
  `22/53/80/443`. `DOCKER-USER` restringe entrada externa; o retorno das
  conexões de saída dos containers é preservado. Serviço:
  `/etc/systemd/system/homelab-firewall.service` (After=docker);
  script `/opt/docker/scripts/firewall.sh` (`apply|rollback|status`).
- **Kernel:** `/etc/sysctl.d/99-hardening.conf` (redirects desligados,
  `tcp_syncookies` e `icmp_echo_ignore_broadcasts` garantidos).
- **DNS do Docker:** `daemon.json` define `dns` explícito. Sem isso, no
  boot o `resolv.conf` do host é escrito depois do Docker subir e os
  containers ficavam sem DNS até serem reiniciados.
- **Docker socket:** montado em `traefik` (necessário ao provider). É
  superfície crítica — considerar socket-proxy em etapa futura.
- `bluetooth` e `wpa_supplicant` estão ativos (candidatos a desativar).
- `fail2ban`/`sshguard` **não** instalados (SSH restrito à LAN).
- Relatório completo: `/opt/reports/etapa-16-hardening.txt`.
- Backups/rollback: `/opt/docker/backups/etapa-16/`.

## Backup e recuperação (Etapa 17)

- Backup primário: `/opt/docker/backups/system/` (arquivos
  `home-server-*.tar.gz` + `.sha256`, retenção de 2). Script:
  `/opt/scripts/backup-home-server.sh`.
- Procedimento de reconstrução:
  `/opt/docker/backups/system/recovery/RECONSTRUCTION.md`; visão geral em
  `/opt/docker/backups/README.md`.
- As gravações do LightNVR (`/opt/lightnvr-recordings`) **não** entram no
  backup. **Backup externo ainda não configurado.**
- Relatório: `/opt/reports/etapa-17-backup-recuperacao.txt`.

## Monitoramento e alertas (Etapas 18/20)

- Monitoramento leve, sem agente e sem stack de observabilidade:
  `/opt/docker/monitoring/health-check.sh`, executado por `homelab-health.timer`
  a cada 5 min (`Nice=10`, IO idle).
- Alertas: `/opt/docker/monitoring/alert-engine.sh` consome as condições
  estruturadas do health-check e aplica máquina de estados com deduplicação,
  cooldown e recuperação; registra em `/opt/docker/data/monitoring/logs/`.
  Canal externo é opcional (padrão `local-only`; sem credenciais configuradas).
- Relatório atual: `/opt/reports/health-current.txt`. Documentação completa:
  `/opt/docker/monitoring/README.md`.
- Relatórios: `/opt/reports/etapa-18-monitoramento.txt`,
  `/opt/reports/etapa-20-alertas.txt`.

## Convenções

- Nunca usar `chmod 777`.
- Credenciais apenas em `/opt/docker/secrets/` (modo 600/700).
- Nada de senha em `docker-compose.yml` ou em relatórios.
- Bind mounts explícitos; evitar volumes anônimos.
- Não alterar LUKS/LVM nem o Docker Root Dir.