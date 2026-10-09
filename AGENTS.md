# AGENTS.md — Instruções para agentes de IA

Guia operacional para agentes (opencode ou outro) que trabalham neste
repositório. Raiz do projeto: **`/opt/docker`**. O sistema é um Home Server
`homelab` (Debian 13, host físico único) que roda **13 containers Docker**
(9 pré-existentes + 4 do stack **DoorIA** em homologação, `stacks/dooria/`).

Antes de agir: leia o doc do serviço/etapa relevante (`README-DOCUMENTATION.md`
é o índice) e os relatórios em `/opt/reports/`. Escreva em **português (pt-BR)**.

## Regras de ouro (não violar)

- **NÃO** rodar `apt full-upgrade`, `apt autoremove`, `docker system prune -a`
  nem `docker volume prune` (política da Etapa 19).
- **NÃO** instalar: Grafana, Prometheus, Zabbix, Loki, Elasticsearch/OpenSearch,
  Portainer, Cockpit, Node-RED, Frigate, ZoneMinder, Shinobi; nem Zigbee2MQTT,
  Z-Wave, Matter, OpenThread. Sem VLAN e sem exposição à WAN.
- **NÃO** usar tag `latest` cega nem autoupdate. Pi-hole, LightNVR e Traefik são
  fixados por **digest**; trocar um digest é decisão consciente e registrada.
- **NÃO** alterar LUKS/LVM, o Docker Root Dir (`/var/lib/docker`), o DNS global
  do host, o SSH ou o firewall sem ler o ADR correspondente.
- **NUNCA** referenciar disco por `/dev/sdX` (a letra troca entre boots) — use
  **UUID**. Ex.: HDD = `204f585b-3f1d-4a77-b7fc-796ca8b1792c`.
- **NUNCA** depender de IP de container (o Docker reatribui ao recriar) — use os
  **nomes** de serviço (`http://homepage:3000`, rede `proxy`/`automation`).
- **NUNCA** colocar senha/chave/token em `compose`, docs ou relatórios. Segredos
  só em `/opt/docker/secrets/` (600/700).
- **NÃO** usar `chmod 777`.
- **NÃO** deixar de registrar a mudança: `CHANGELOG.md` + o(s) doc(s) afetado(s).

## Pegadinhas do ambiente (gotchas)

- `pkill -f <padrão>` pode matar o próprio shell/comando. Use `pkill -x nome`,
  padrão com colchete (`[h]omelab-kiosk`, `[X]org`) ou o PID exato.
- O shell não inclui `sbin` no PATH. Sempre:
  `export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin`
- **Não existe `sudo`.** A sessão já é `root`. O usuário `andreljp` não tem
  sudo nem grupo `docker`; a administração é feita como root.
- A sessão SSH atual vem de `192.168.18.106`. Trocar o IP do host (`.254`) ou
  reiniciar a rede **derruba a sessão** — use os scripts com rollback
  (`/usr/local/sbin/net-apply-254.sh` / `net-rollback-254.sh`).
- O host **não** resolve `*.home.arpa` sem apontar para o Pi-hole (o
  `/etc/resolv.conf` usa AdGuard): `dig @192.168.18.254 ha.home.arpa`.
- Os containers **não** alcançam as portas publicadas do host (bloqueio da ponte
  Docker). Para testar, use o nome/IP do container na rede `proxy`/`automation`.
- O firewall é `table ip filter` (não `inet`); `DOCKER-USER` restringe a entrada
  externa. Ver **ADR-008** (`ARCHITECTURE-DECISIONS.md`) antes de tocar.
- `config/` = configuração de **apps** (HA, Mosquitto, ESPHome, Homepage);
  `configs/` = **borda** (Traefik dinâmico/auth). Não confundir.
- O stack **DoorIA** (`stacks/dooria/`) foi criado na branch
  **`feat/dooria-integration`** (não em `main`) em 2026-10-09; o build context
  é o clone pinado `/opt/dooria` (fora do repositório) e os segredos ficam em
  `secrets/dooria/app.env` (600). Perfil **homologação** — não ligar
  `NODE_ENV=production` sem `CONDO_*` reais. Testar com
  `docker exec dooria-app wget -qO- http://127.0.0.1:3000/api/v1/health/ready`.

## Fluxo seguro de mudança

1. Ler o doc/relatório da área e o ADR aplicável (`ARCHITECTURE-DECISIONS.md`).
2. Faça backup/rollback do que será tocado (ex.: `/root/<servico>-upgrade-<data>/`).
3. Validar sintaxe: `docker compose config` no stack afetado.
4. Aplicar (`docker compose up -d` / `docker restart`) e validar:
   - `docker ps` → **13/13 `healthy`** (9 base + 4 DoorIA);
   - `docker logs <container> --since 5m` (procurar `error`);
   - rotas via Traefik (`curl -sk --resolve nome:443:127.0.0.1 https://nome/`).
5. Rodar `/opt/docker/monitoring/health-check.sh` e conferir
   `/opt/reports/health-current.txt`.
6. Atualizar `CHANGELOG.md` + o(s) doc(s) afetado(s) e registrar o rollback.

## Comandos úteis

```bash
# Saúde e alertas
/opt/docker/monitoring/health-check.sh      # -> /opt/reports/health-current.txt
/opt/docker/monitoring/test-alerts.sh       # 8 checagens de alerta

# Backup completo (retenção 2) -> /opt/docker/backups/system/
/opt/scripts/backup-home-server.sh

# Backup local cifrado (restic, Etapa 31) -> /var/backups/restic
/opt/docker/scripts/backup-restic.sh     # execucao manual (service: backup-restic)
systemctl status backup-restic.timer     # diario 05:37
RESTIC_PASSWORD_FILE=/var/backups/restic/.repo-password restic -r /var/backups/restic snapshots
RESTIC_PASSWORD_FILE=/var/backups/restic/.repo-password restic -r /var/backups/restic restore latest --target /tmp/restore-test

# Snapshot consistente do banco do LightNVR (Etapa 31.5/31.6) -> /var/backups/lightnvr
/opt/docker/scripts/lightnvr-db-snapshot.sh   # snapshot + integrity_check + retencao 3
systemctl status lightnvr-db-snapshot.timer   # diario 05:29 (antes do restic 05:37)
# O backup-restic.sh GEROU o snapshot se ausente/velho (self-heal, <= 26h; Etapa 31.6)
# e so aborta se nao conseguir; NAO existe unit lightnvr.service — restaurar o db usa
# 'docker stop lightnvr': ver docs/stages/031.5-lightnvr-db-backup.md §7.

# Snapshot + teste de restauracao do banco do DoorIA (ADR-027)
systemctl status dooria-db-snapshot.timer    # diario 05:33 (antes do restic 05:37)
/opt/docker/stacks/dooria/scripts/restore-test.sh   # restaura o ultimo dump num Postgres descartavel e compara

# Units systemd versionadas (Etapa 31.1) -> systemd/ (sem secrets)
diff -q /etc/systemd/system/backup-restic.service systemd/backup-restic.service   # sincronia host <-> repo
diff -q /etc/systemd/system/backup-restic.timer  systemd/backup-restic.timer
cat systemd/README.md                          # instalar/verificar units no host

# Inventário
docker ps --format '{{.Names}}\t{{.Status}}'
docker compose ls
docker stats --no-stream

# Rede / discos / firewall
dig @192.168.18.254 nvr.home.arpa
findmnt -no SOURCE,FSTYPE /opt/lightnvr-recordings
lsblk -o NAME,SIZE,FSTYPE,LABEL,UUID,MOUNTPOINT
nft list ruleset            # leitura; aplicar exige cuidado
```

## Convenções do repositório

- Um stack por pasta em `stacks/<funcao>/<servico>/`; o arquivo pode ser
  `docker-compose.yml`, `compose.yml` ou `compose.yaml`.
- Nomes de host internos são roteados pelo Traefik (`*.home.arpa`) e resolvidos
  pelo Pi-hole (`dns.hosts` em `pihole.toml`, espelhado em
  `data/pihole/dnsmasq/99-local.conf`).
- Documentação: toda mudança de infra → `CHANGELOG.md` + doc afetado; manter
  `README-DOCUMENTATION.md` (índice) coerente. Nunca incluir segredos.
- Timers: `homelab-health.timer` (5 min), `lightnvr-storage-guard.timer`,
  `lightnvr-db-snapshot.timer` (diário 05:29 — snapshot consistente do
  `lightnvr.db`, Etapa 31.5), `dooria-db-snapshot.timer` (diário 05:33 — dump
  `pg_dump -Fc` do Postgres do DoorIA, ADR-027) e `backup-restic.timer` (diário
  05:37, backup regional cifrado; ver `docs/stages/031-backup-offsite.md`).
  Etapa 31.6: os timers de snapshot e restic são independentes — o backup
  **self-heal** cobre snapshot ausente/velho.
- O Docker só sobe **após** o mount do HDD do NVR (drop-in
  `/etc/systemd/system/docker.service.d/10-lightnvr-mount.conf`, apenas `After=`);
  **não** trocar por `RequiresMountsFor` (faria o Docker inteiro falhar sem o HDD).
- Crons de backup: HA/Mosquitto 04:23, ESPHome 04:33, Uptime Kuma 04:43,
  sistema 04:53 (`/etc/cron.d/backup-*`).

## Pendências (bloqueadas / manuais)

- **A1** backup off-site cifrado (3-2-1 incompleto) — **BLOQUEADO (Etapa 31.2)**:
  backup **local** cifrado com restic implementado e validado
  (`/var/backups/restic`, timer 05:37, restore testado); **falta destino
  off-site real** (nenhum existe — não inventar credenciais). Recomendação
  objetiva de destino em `backups/PLANO-EVOLUCAO.md`; nível de comprovação e
  fluxo máquina nova em `REBUILD.md`. Avançar só independências até houver
  destino autorizado.
- **A2** SSH por chave pública (hoje só senha).
- **M4** rotação da credencial RTSP das câmeras (`cam-02` `.14` em lockout).
- Carga de CPU do console: **resolvida na Etapa 35 (ADR-025)** — o kiosk
  passou a exibir a **Homepage** (`kiosk.home.arpa`, sem vídeo) em vez da grade
  ao vivo; Chromium caiu de ~126% para ~45%. Para reabrir a grade na TV, use
  `HOMELAB_KIOSK_URL` (volta a ~126%; sem VA-API no Ironlake). O launcher
  **zera a sessão do Chromium** antes de cada start (evita restaurar a última
  aba em vez da Homepage após desligamento sujo) — ver `CHANGELOG.md`
  2026-10-08.
- Live View do LightNVR: **WebRTC desabilitado** (`webrtc_disabled=true` no
  `lightnvr.ini`, 2026-10-08) — o UDP 8555 não é publicado e o candidato
  `*:8555` cai no IP Docker, então a UI usa **MSE/HLS** via Traefik. Reabilitar
  WebRTC na LAN exige publicar `8555/udp` + candidato com IP da LAN (ADR).
  Ver `stacks/lightnvr/README.md`.
- Reserva/exclusão do IP `.254` no RouterOS (DHCP) — manual.
- Canal externo de alertas (Telegram/SMTP) — sem credenciais.
- Hardware ESP32 real (sem dispositivos hoje).
- **DoorIA** go-live: habilitar **SIP no XPE-3115-IP** (`.98`, porta 5060
  fechada hoje) e registrar o ramal `xpe3115`; preencher `CONDO_*` e
  `XPE_RTSP_PASSWORD` reais em `secrets/dooria/app.env`; testar áudio
  bidirecional e DTMF `*07`/`*08`; só então `NODE_ENV=production`. Exposição
  **LAN-only, sem WAN** e ACL `acl-dooria-lan` já decididas no **ADR-028**
  (firewall do host inalterado). Ver ADR-027, ADR-028 e `stacks/dooria/README.md`.
- Descoberta ONVIF periódica **quebrada upstream** no LightNVR 0.42.9 — usar o
  botão da UI (`POST /api/onvif/discovery/discover`).

Detalhes em `SECURITY.md`, `ARCHITECTURE-DECISIONS.md` e nos relatórios.

## Mapa da documentação

Ver `README-DOCUMENTATION.md`. Documento principal: `HOME-SERVER.md`.
