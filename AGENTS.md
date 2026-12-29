# AGENTS.md — Instruções para agentes de IA

Guia operacional para agentes (opencode ou outro) que trabalham neste
repositório. Raiz do projeto: **`/opt/docker`**. O sistema é um Home Server
`homelab` (Debian 13, host físico único) que roda **19 containers Docker**
(15 base + 4 do stack **DoorIA** em produção web com hardware simulado, `stacks/dooria/`).
O **MikroDash** (`stacks/management/mikrodash/`) é o serviço de gestão de
RouterOS 7, implantado em 2026-11-13; três RBs gerenciados (leitura e escrita
de configuração; `RB-Sevila` ativo, `RB-Anjo` e `RB-SFO-Enlace` secundários)
foram cadastrados e o container roda `read_only`/non-root. O **Nasnet Panel**
(`stacks/management/nasnet-panel/`) é um painel de consulta read-only dos
mesmos 3 RBs, com 3 proxies socat TLS e sem login próprio.

Antes de agir: leia o doc do serviço/etapa relevante (`README-DOCUMENTATION.md`
é o índice) e os relatórios em `/opt/reports/`. Escreva em **português (pt-BR)**.

## Regras de ouro (não violar)

- **NÃO** rodar `apt full-upgrade`, `apt autoremove`, `docker system prune -a`
  nem `docker volume prune` (política da Etapa 19).
- **NÃO** instalar: Grafana, Prometheus, Zabbix, Loki, Elasticsearch/OpenSearch,
  Portainer, Cockpit, Node-RED, Frigate, ZoneMinder, Shinobi; nem Zigbee2MQTT,
  Z-Wave, Matter, OpenThread. Sem VLAN. Exposição à WAN proibida, **exceto**
  o web do DoorIA em `sevilla.ai.slz.br` via `.70` (ADR-034) e o Cloudflare
  Tunnel de saída para `home.ai.slz.br` (Homepage/LightNVR/AdGuard atrás de
  `homepage-auth@file`, ADR-036); SIP/RTP/WebRTC, fechaduras e administração
  sensível seguem LAN-only.
- **NÃO** usar tag `latest` cega nem autoupdate. AdGuard Home, LightNVR, Traefik
  e MikroDash são fixados por **digest**; trocar um digest é decisão consciente
  e registrada.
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
- O host **não** resolve `*.home.arpa` sem apontar para o AdGuard Home (o
  `/etc/resolv.conf` usa o DNS público do AdGuard; o console usa `/etc/hosts`):
  `dig @192.168.18.254 ha.home.arpa`.
- Os containers **não** alcançam as portas publicadas do host (bloqueio da ponte
  Docker). Para testar, use o nome/IP do container na rede `proxy`/`automation`.
- O firewall é `table ip filter` (não `inet`); `DOCKER-USER` restringe a entrada
  externa. Ver **ADR-008** (`ARCHITECTURE-DECISIONS.md`) antes de tocar.
- `config/` = configuração de **apps** (HA, Mosquitto, ESPHome, Homepage);
  `configs/` = **borda** (Traefik dinâmico/auth). Não confundir.
- O stack **DoorIA** (`stacks/dooria/`) foi criado na branch
  **`feat/dooria-integration`** (não em `main`) em 2026-10-09; o build context
  é o clone pinado `/opt/dooria` (fora do repositório) e os segredos ficam em
  `secrets/dooria/app.env` (600). Perfil **produção web** desde 2026-12-26
  (`NODE_ENV=production`, `DEPLOY_TARGET=production`, `HARDWARE_MODE=simulated`);
  painel público em `https://sevilla.ai.slz.br` (ADR-034), SIP/RTP/WSS/go2rtc
  LAN-only. Não reverter para development com o painel exposto na WAN. Testar com
  `docker exec dooria-app wget -qO- http://127.0.0.1:3000/api/v1/health/ready`.

## Fluxo seguro de mudança

1. Ler o doc/relatório da área e o ADR aplicável (`ARCHITECTURE-DECISIONS.md`).
2. Faça backup/rollback do que será tocado (ex.: `/root/<servico>-upgrade-<data>/`).
3. Validar sintaxe: `docker compose config` no stack afetado.
4. Aplicar (`docker compose up -d` / `docker restart`) e validar:
   - `docker ps` → **19/19 `healthy`** (15 base + 4 DoorIA);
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

# Snapshot consistente do banco do MikroDash -> /var/backups/mikrodash (ADR-031)
/opt/docker/scripts/mikrodash-db-snapshot.sh  # backup online + integrity_check + retencao 7
systemctl status mikrodash-db-snapshot.timer  # diario 05:31 (antes do restic 05:37)

# Nasnet Panel (ADR-032): 3 RBs read-only; SQLite e cache (excluido do restic)
docker compose -f /opt/docker/stacks/management/nasnet-panel/compose.yaml config -q
docker ps --filter name=nasnet --format '{{.Names}}	{{.Status}}'
curl -sk https://nasnet.home.arpa/health   # sem credenciais; 200/healthy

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
zerotier-cli info; zerotier-cli listnetworks   # VPN overlay (ADR-030)
```

## Convenções do repositório

- Um stack por pasta em `stacks/<funcao>/<servico>/`; o arquivo pode ser
  `docker-compose.yml`, `compose.yml` ou `compose.yaml`.
- Nomes de host internos são roteados pelo Traefik (`*.home.arpa`) e resolvidos
  pelo AdGuard Home (rewrites em `data/adguard/conf/AdGuardHome.yaml`, editados
  pela UI/API de `adguard.home.arpa`).
- Documentação: toda mudança de infra → `CHANGELOG.md` + doc afetado; manter
  `README-DOCUMENTATION.md` (índice) coerente. Nunca incluir segredos.
- Timers: `homelab-health.timer` (5 min), `lightnvr-storage-guard.timer`,
  `lightnvr-db-snapshot.timer` (diário 05:29 — snapshot consistente do
  `lightnvr.db`, Etapa 31.5), `mikrodash-db-snapshot.timer` (diário 05:31 —
  snapshot online do SQLite do MikroDash, ADR-031), `dooria-db-snapshot.timer`
  (diário 05:33 — dump `pg_dump -Fc` do Postgres do DoorIA, ADR-027) e
  `backup-restic.timer` (diário 05:37, backup regional cifrado; ver
  `docs/stages/031-backup-offsite.md`).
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
- **A2/F-01** SSH: chaves Ed25519 de `root` e `andreljp` instaladas em
  2026-12-28, mas em 2026-12-29 o administrador reverteu a ADR-037
  (`PermitRootLogin yes` por senha, credencial compartilhada `root`/`andreljp`;
  `chage -M 90 -W 14` mantido após o endurecimento de 15:26 e reabilitação
  de 17h). Exceção de risco alto reaberta; a mesma credencial está em
  `XPE_RTSP_PASSWORD` e no histórico público do GitHub (rotacionar). Ver
  `/opt/reports/auditoria-20261229-senior.md` e ADR-037 (decisão 17h).
- **M4** rotação da credencial RTSP das câmeras (`cam-02` `.14` em lockout).
- **A3** acesso remoto externo (WAN) — **parcialmente autorizado**: (1) o web
  do DoorIA em `sevilla.ai.slz.br` via `200.80.127.70` foi liberado pelo
  **ADR-034** (RB-SFO `*17` → `192.168.18.254:443` + firewall só
  `10.0.18.1→tcp/443`); (2) o **ADR-036** autoriza o Cloudflare Tunnel de
  saída para `home.ai.slz.br` (Homepage/LightNVR/AdGuard, entrypoint `homelan`
  com `httpHostHeader: 192.168.18.254`, tudo atrás de `homepage-auth@file`),
  sem porta publicada ou regra extra de firewall. O restante segue
  **LAN-only**: SIP/RTP/WebRTC, fechaduras, administração de Traefik/MikroDash/
  Nasnet/HA/ESPHome/Cloudreve e demais UIs **não** vão para a WAN (ADR-028
  mantido nesses pontos). Caminho suportado para o resto: **VPN (Etapa 08)**.
  Documentado em `CHANGELOG.md` (2026-10-27, 2026-12-10 e 2026-12-23).
- **Nasnet Panel — implantado (2026-11-17, ADR-032):** stack
  `stacks/management/nasnet-panel/`, `https://nasnet.home.arpa`, sem portas
  publicadas e sem WAN. **Sem login próprio**: o navegador envia as
  credenciais RouterOS por Basic Auth; usar **somente** o usuário `nasnet`
  (`nasnet-read`: `read,api,test`, sem `write`). Senhas em
  `secrets/nasnet/readonly.txt` (600). O painel não fala API-SSL: 3 proxies
  socat aceitam `8728` na rede `nasnet-routers` e abrem TLS para os RBs em
  `8729` (`snihost=mikrodash-api`, `verify=0`); a `api` `8728` continua
  desabilitada nos RBs. Acesso via Traefik com allowlist
  (`192.168.18.0/24`, `10.87.66.0/24`, `172.18.0.1/32`). O SQLite por RB é
  cache regenerável e o banco ativo é excluído do restic. Sentry é ativo por
  padrão (desabilitar no navegador). Rollback/limitações em
  `stacks/management/nasnet-panel/README.md`. **Anjo (2026-11-18 02:49 -03):**
  o bloqueio por WAN antiga foi corrigido. O IP local passou de
  `200.80.127.70` para `179.51.177.149`; este `/32` foi incluído em
  `hmlab-mgmt`, `api-ssl available-from`, `user nasnet` e `user mikrodash`,
  mantendo a origem antiga. A gestão foi feita pelo ZeroTier `10.87.66.173`
  (chave), pois `22`/`8729` públicos estavam bloqueados; os três RBs foram
  validados com `nasnet` read-only em 2026-11-18. `/api/scan/verify` continua
  testando só o proxy local `8728`; não use o badge como prova de leitura.
  Export anterior do Anjo em
  `/root/anjo-export-before-20261118-024856.rsc` (600). A lista de RBs é local
  ao navegador; abrir `https://nasnet.home.arpa/` redireciona para `/seed` e
  volta para `/?seeded=1` após gravar os três cards (se a lista estiver vazia;
  não sobrescreve). **Atenção:** o login abre `/router/<id>/config` (wizard de
  configuração, não dashboard read-only); não clicar Next com `nasnet`.
- **MikroDash — implantado (2026-11-13, ADR-031):** stack
  `stacks/management/mikrodash/`, `https://mikrodash.home.arpa`, sem portas
  publicadas e sem WAN; usuário admin local com senha em
  `secrets/mikrodash/admin.txt` (600). **RBs cadastrados:** `RB-Sevila`
  (hEX PoE, `192.168.18.1`, 7.24.5, ativo em 2026-11-13), `RB-Anjo`
  (RB3011UiAS, `168.181.252.86`, 7.25) e `RB-SFO-Enlace` (RB3011UiAS,
  `10.0.18.1`, 7.24.5), os dois últimos secundários em 2026-11-17. Usuário
  `mikrodash`/grupo `mikrodash-manage` (`read,write,api,test`) desde
  2026-11-18 e API-SSL `8729` com certificado `mikrodash-api`; origem restrita
  a `192.168.18.254/32` no RB-Sevila,
  `200.80.127.70/32,179.51.177.149/32` no RB-Anjo e `10.0.18.99/32` no
  RB-SFO. Sem `ftp`/`reboot`/`policy`/`sensitive` (backup de config, reboot e
  administração de usuários RouterOS fora do escopo). RBAC anterior em
  `/root/mikrodash-rbac-before-20261118/` (600); rollback para
  `mikrodash-read`.
  Não publicar `13231/udp`. Observação de 24 h concluída em 2026-11-14 com
  **288 amostras, 0 não-200, 0 restarts e 0 erros** (`RESULTADO: OK`); rollback
  em `stacks/management/mikrodash/README.md`.
- **VPN — implementada (2026-11-11, ADR-030):** ZeroTier One 1.16.2, rede
  privada `vpn_vps_enlace` (`3b19b3a716b4b8a4`), nó `d2b56ded47`, IP
  `10.87.66.73/24`; `allowDefault=false`; firewall libera `9993/udp` e
  `10.87.66.0/24` → `22/53/80/443` (VPN alcança SSH do host e só portas
  publicadas; não roteia para a LAN). Não é exposição WAN direta. Revisar
  auto-authorize/membros no controlador self-hosted `3b19b3a716` (VPS
  `35.208.49.147`), não no ZeroTier Central.
- Carga de CPU do console: **resolvida na Etapa 35 (ADR-025)** — o kiosk
  passou a exibir a **Homepage** (`kiosk.home.arpa`, sem vídeo) em vez da grade
  ao vivo; Chromium caiu de ~126% para ~45%. Para reabrir a grade na TV, use
  `HOMELAB_KIOSK_URL` (volta a ~126%; sem VA-API no Ironlake). **Reaberta em
  2026-10-29** em grade 2×2 (hoje 4×3 com substreams WebRTC desde 2026-11-09):
  renderer ~135%, load5 ~8,5, e o `health-check` fica **CRIT** por CPU
  enquanto o Live View estiver ativo (a grade não limita o carregamento — ver
  `CHANGELOG.md` 2026-10-29). O launcher
  **zera a sessão do Chromium** antes de cada start (evita restaurar a última
  aba em vez da Homepage após desligamento sujo) — ver `CHANGELOG.md`
  2026-10-08.
- Live View do LightNVR: **WebRTC habilitado** (2026-11-09) em `webrtc_only`,
  com candidato LAN `192.168.18.254:8556` persistido em
  `system_settings.go2rtc_config_override` e porta host `8556:8555` (a 8555 é
  do DoorIA). A grade 4×3 usa substreams `/Streaming/Channels/102` para caber
  em 10 tiles; ver `stacks/lightnvr/README.md`. O launcher do Fluxbox
  (`/usr/local/bin/homelab-kiosk`) abre a URL 4×3.
- **NIC `enp6s0` (host):** Marvell 88E8040/`sky2` a 100 Mbps perde o link em
  4 rajadas diárias por volta de 03:39, com `rx error` no kernel e ASPM L0s/L1
  habilitado; derruba as sessões dos 3 RBs por segundos. Não é o MikroDash.
  Testar ASPM off (sysfs/udev), cabo e porta do `ether2-Servidor` em janela
  controlada, com rollback. **Decisão 2026-11-18:** apenas monitorar; nenhuma
  alteração de NIC/ASPM/cabo foi feita. Ver `CHANGELOG.md` 2026-11-18.
- Reserva/exclusão do IP `.254` no RouterOS (DHCP) — manual.
- Canal externo de alertas (Telegram/SMTP) — sem credenciais.
- Hardware ESP32 real (sem dispositivos hoje).
- **DoorIA** go-live: habilitar **SIP no XPE-3115-IP** (`.98`, porta 5060
  fechada hoje) e registrar o ramal `100`; preencher `CONDO_*` e
  `XPE_RTSP_PASSWORD` reais em `secrets/dooria/app.env`; testar áudio
  bidirecional e DTMF `*07`/`*08`; só então   `NODE_ENV=production`. **Web público** (`sevilla.ai.slz.br`, tcp/443) liberado
  pelo **ADR-034**; SIP/RTP/WSS/WebRTC e a ACL `acl-dooria-lan` continuam
  **LAN-only** conforme **ADR-028** (softphone remoto só via VPN). Ver ADR-027,
  ADR-028, ADR-034 e `stacks/dooria/README.md`.
- Descoberta ONVIF periódica **quebrada upstream** no LightNVR (0.42.9 e ainda
  logando erro no start da 0.48.2) — usar o botão da UI
  (`POST /api/onvif/discovery/discover`).

Detalhes em `SECURITY.md`, `ARCHITECTURE-DECISIONS.md` e nos relatórios.

## Mapa da documentação

Ver `README-DOCUMENTATION.md`. Documento principal: `HOME-SERVER.md`.
