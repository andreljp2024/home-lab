# Segurança

Postura de segurança real do Home Server. Nenhuma senha, chave ou token
neste documento.

## Princípios

- Nada exposto à Internet sem decisão arquitetural explícita.
- Acesso remoto por LAN e VPN overlay **ZeroTier** privada (`10.87.66.0/24`; ADR-030). Exposição WAN via
  tunnel Cloudflare ou similar **rejeitada** (risco crítico de segurança
  física); requer novo ADR e alteração das regras de ouro do `AGENTS.md`.
  Documentado em `CHANGELOG.md` (2026-10-27).
- Menor privilégio; segredos fora da documentação.

## Firewall

- nftables, unidade `homelab-firewall`, INPUT policy **drop** (IPv4+IPv6).
- Permitido: `lo`, established/related, ICMP, DHCP; da LAN
  `192.168.18.0/24` TCP `{22,53,80,443}` e UDP `53` (IPv6: `fe80::/10`).
- ZeroTier: `9993/udp` e `10.87.66.0/24` → TCP `{22,53,80,443}`/UDP `53`
  (IPv6: `9993/udp`) — ADR-030.
- Sem NAT/forwarding para a WAN; regras Docker restringem acesso direto
  aos IPs de containers.
- Membros ZeroTier alcançam o SSH do host e **somente portas publicadas**
  (DNAT/DOCKER); não containers internos nem a LAN. `DOCKER-USER` não foi
  ampliado. A rede é **PRIVATE** — revisar auto-authorize/membros.
- Verificar: `nft list ruleset`; `ss -tlnp`.

## Serviços de borda

- Traefik publica 80/443 e, na LAN, 8082/8083 (acesso por IP); Pi-hole
  publica 53. DoorIA/LightNVR publicam as portas LAN-only listadas abaixo.
  HA/ESPHome/LightNVR/Homepage/Uptime Kuma/MikroDash/Nasnet são acessados
  via Traefik.
- ESPHome protegido por BasicAuth; Homepage por BasicAuth; Uptime Kuma tem
  autenticação própria (`admin`; 2FA desativado em 2026-10-03 a pedido do
  operador) e uma **status page pública** em
  `uptime.home.arpa` (somente leitura de disponibilidade, sem dados
  sensíveis); **MikroDash** tem auth própria (`authMode=modern`; admin em
  `secrets/mikrodash/admin.txt`, 600), sem BasicAuth no Traefik e sem portas
  publicadas. O **Nasnet** não tem login próprio: usa Basic Auth com o usuário
  RouterOS `nasnet` read-only e uma allowlist de IP no Traefik; nunca usar
  credenciais de administração nele. Demais hosts dependem do controle de
  acesso da aplicação.
- Dashboard do Traefik (`traefik.homelab.local`): protegido por BasicAuth
  (`traefik-auth` na borda, desde 2026-10-03). A credencial existe apenas como
  **hash bcrypt** em `configs/traefik/dynamic/traefik-auth.htpasswd` (600); o
  arquivo em claro `secrets/traefik/traefik_pass.txt` foi **removido**
  (Etapa 34, 2026-10-08).
- Certificados: TLS local autoassinado, TLS ≥ 1.2, `sniStrict`.
- **DoorIA** (2026-10-09, homologação): painel exposto **só** via Traefik em
  `https://portaria.home.arpa` (app sem `ports`). Publica na LAN apenas o
  necessário para o porteiro SIP: `5060/udp`, `10000-10100/udp` (RTP),
  `8089/tcp` (WSS) e `8555/tcp+udp` (go2rtc). AMI `5038` e o Postgres são
  internos. **SIP sem TLS** (aceito em LAN durante a homologação; ADR-027).
  Produção: **LAN-only, sem WAN** — ver ADR-028 (firewall do host sem regras de WAN; a regra ZeroTier do ADR-030 é a única adicional;
  **ACL de rede no Asterisk** `acl-dooria-lan` rejeita registro/INVITE de fora
  da LAN, implementada em 2026-10-09).

## SSH

- Porta 22 (não alterar). `PermitRootLogin no`.
- `PubkeyAuthentication yes`, **`PasswordAuthentication yes`**.
- `~/.ssh` de `root` e `andreljp` preparados (700) com `authorized_keys`
  (600). **A2 (pendente):** falta instalar a chave pública do cliente e
  então desativar a senha (`PasswordAuthentication no`). Enquanto não houver
  chave verificada, a senha é mantida para não bloquear o acesso.
- Acesso administrativo como `root` via console/credencial.
- `andreljp` não tem `sudo` nem grupo `docker`.

## VPN (ZeroTier)

- `zerotier-one` **1.16.2** (repo oficial Debian trixie); rede privada
  **`vpn_vps_enlace`** (`3b19b3a716b4b8a4`), nó **`d2b56ded47`**, IP
  **`10.87.66.73/24`**.
- `allowDefault=false` (não assume rota padrão), `allowManaged=true`,
  `allowDNS=false`; rota gerenciada apenas `10.87.66.0/24`.
- Firewall: `9993/udp` + `10.87.66.0/24` → `22/53/80/443`; sem NAT/WAN.
- Rede **PRIVATE**; controlador **self-hosted** no nó `3b19b3a716` (VPS
  `35.208.49.147`) — revisar auto-authorize e membros nele, não no ZeroTier
  Central.
- ADR-030; rollback em `/root/zerotier-install-20261111/`.

## Docker

- Os **15 containers base** aplicam `no-new-privileges:true` e `cap_drop: ALL`
  (política desde 2026-10-03); nenhum `privileged` nem `host-network`.
  `cap_add` mínimas:
  Traefik `NET_BIND_SERVICE`; Pi-hole `NET_ADMIN`/`NET_BIND_SERVICE`/
  `SETFCAP` (+ `CHOWN`/`DAC_OVERRIDE`/`FOWNER`/`SETGID`/`SETUID` para o
  entrypoint); Home Assistant `NET_RAW` (ping/descoberta).
- **DoorIA (2026-10-09):** os 4 containers `dooria-*` aplicam
  `no-new-privileges:true` **e** `cap_drop: ALL`, com `cap_add` mínima
  testada apenas em `dooria-postgres`
  (`CHOWN`/`DAC_OVERRIDE`/`FOWNER`/`SETGID`/`SETUID`, entrypoint oficial
  chown/gosu); `dooria-asterisk`, `dooria-app` e `dooria-go2rtc` → nenhuma.
  Ainda: `read_only: true` nos **quatro**; tmpfs em `dooria-postgres`
  (`/run/postgresql`,`/tmp`), `dooria-app`/`dooria-go2rtc` (`/tmp`) e
  `dooria-asterisk` (`/run/asterisk`,`/var/cache/asterisk`,`/tmp`);
  `dooria-app` roda não-root (`1000:1000`), `dooria-go2rtc` como `nobody`
  (`65534`) e `dooria-asterisk` como `1000:1000` (gera `.conf` no volume
  `/etc/asterisk` e `astdb` em `/var/spool/asterisk`); `pids_limit` e `cpus`
  nos quatro. Validado com `docker ps` 4/4 `healthy` + smoke test 26 OK/0 FAIL
  (ADR-027/2026-10-29).
- **MikroDash (2026-11-13, ADR-031):** `no-new-privileges:true`,
  `cap_drop: ALL`, sem `cap_add`, sem `docker.sock`, sem portas publicadas e
  sem WAN. Rootfs **read-only**, `/tmp` em `tmpfs`, execução non-root
  **`65534:65534`**, `/data` 700 pertencente a `65534` e `routers.json` (600)
  sempre presente (evita o seed legado de `192.168.88.1`). Validado com
  `/healthz` 200, login 200 e escrita SQLite; revalidar em upgrades. Não
  publicar `13231/udp`;
  RouterOS deve usar usuário read-only via API-SSL `8729`, restrito à origem
  do MikroDash (`192.168.18.254/32` no RB-Sevila; `200.80.127.70/32` no
  RB-Anjo e `10.0.18.99/32` no RB-SFO, via NAT).
- **Nasnet Panel (2026-11-17, ADR-032):** `no-new-privileges:true`,
  `cap_drop: ALL`, sem `cap_add`, sem `docker.sock`, sem portas publicadas e
  sem WAN. Rootfs **read-only**, `/tmp` tmpfs, non-root `65534:65534`,
  `/data` 700. Acesso só por Traefik com allowlist
  (`192.168.18.0/24`, `10.87.66.0/24`, `172.18.0.1/32`). **Não tem login
  próprio**: recebe credenciais RouterOS via Basic Auth, então usar somente
  o usuário `nasnet`/grupo `nasnet-read` (`read,api,test`, sem `write`). Os
  três RBs continuam apenas com API-SSL `8729`; o `8728` sem TLS existe só
  na rede Docker `nasnet-routers`, atrás dos proxies socat. O teste
  `PUT /api/system/identity` foi rejeitado (`not enough permissions`) e não
  alterou o RB. Telemetria Sentry ativa por padrão (desabilitar no navegador).
- Socket Docker montado **read-only** e **somente** no Traefik e no
  Homepage (não montar em outros; o Uptime Kuma **não** recebe o socket —
  §9).
- Grupo `docker` equivale a root — não conceder a usuários comuns.
- Imagens `:latest` do Pi-hole e do LightNVR **fixadas por digest**
  (2026-10-03), MikroDash por digest (2026-11-13) e Nasnet Panel/socat por
  digest (2026-11-17) — atualização passa a ser decisão consciente.
- Backup geral do Home Server **agendado** (`/etc/cron.d/backup-home-server`,
  04:53, retenção 2).
- MikroDash: snapshot online 05:31 em `/var/backups/mikrodash` (600,
  retenção 7), incluído no restic; o banco ativo/`-wal`/`-shm` é excluído.
  `/data/.secret` cifra credenciais RouterOS e é crítico no restore.
- Nasnet Panel: config/compose no restic; o SQLite por RB é cache
  regenerável e o banco ativo/`-wal`/`-shm` é excluído. Não há timer de
  snapshot.

## MQTT

- `allow_anonymous false`; usuários `homeassistant` e `healthcheck`.
- ACL: `homeassistant` escreve só em `homeassistant/#`, `telemetry/#`,
  `sensor/#`, `device/#`; `healthcheck` lê só `$SYS/broker/version`.
- Porta 1883 apenas na rede Docker (não publicada).

## Segredos

- Localização: `/opt/docker/secrets/` e arquivos dedicados (600/700).
- Exemplos: `/opt/docker/secrets/traefik/esphome_pass.txt`,
  `/opt/docker/secrets/mosquitto/healthcheck_pass.txt`,
  `/opt/docker/secrets/mikrodash/admin.txt` (600),
  `/opt/docker/secrets/nasnet/readonly.txt` (600; diretório 700),
  `/root/.ha-owner-pass` (600), `/root/.kuma-admin-pass` (600),
  `go2rtc.yaml` (600), HA `.storage/core.config_entries`.
- MikroDash grava `/opt/docker/data/management/mikrodash/.secret` (600),
  usado para cifrar credenciais RouterOS; deve ser preservado no backup.
- Credenciais que o próprio serviço grava na config (fora de `secrets/`):
  `/opt/docker/data/lightnvr/etc-lightnvr/lightnvr.ini` — `600 10001:10001`
  desde 2026-10-03 (estava `755`; corrigido na revisão), com diretórios
  `etc-lightnvr` em `750`. O container roda como UID/GID `10001` e lê
  normalmente.
  (A cópia aninhada `.../lightnvr/lightnvr.ini` do layout 0.34.5 foi removida
  em 2026-10-06.)
  - No upgrade para 0.42.9 o entrypoint novo executa
    `chmod -R 755 /etc/lightnvr` (tornaria o `lightnvr.ini` legível por todos);
    o compose define `SKIP_PERMISSIONS_CHECK=true` para impedir isso.
- Regra: **nunca** reproduzir segredos em relatórios ou documentação.

## Console local (Fluxbox + Chromium)

- X.Org **sem** display manager; a `tty1` faz **autologin** do `andreljp`
  (drop-in `getty@tty1.service.d/autologin.conf`) e o `startx` roda via
  `~/.bash_profile`. `Xwrapper.config` com
  `allowed_users=anybody` + `needs_root_rights=yes` (necessário para iniciar
  X sem login manager). O acesso físico ao equipamento já implica confiança;
  não há exposição de rede adicional — **consequência aceita**: o console
  físico não pede senha (login manual permanece nas demais `tty`).
- Chromium em quiosque com confiança TLS ancorada por **SPKI** do
  certificado local — **não** usa `--ignore-certificate-errors` genérico.
- BasicAuth do Homepage mantido na borda. O Chromium **pode salvar a
  credencial** no perfil do quiosque (`~/.config/chromium-kiosk`, de
  `andreljp`) para acesso direto; **nenhuma senha é gravada em scripts,
  autostart ou argumentos de linha de comando**. A senha já reside no host
  em `secrets/traefik/homepage_pass.txt` (600, root). Remover o perfil força
  novo login.
- Suspensão/hibernação desabilitadas; DPMS desliga apenas o display.
- Sem Docker socket, sem portas novas e sem alteração de firewall.

## Varredura de segredos (Etapa 25, §30)

Resultado real da varredura de `.md` e relatórios `.txt`:

- **Exposição encontrada:** credencial RTSP das câmeras em relatórios da
  Etapa 11 (`etapa-11-config-ui.txt`, `etapa-11-lightnvr-camera01.txt`,
  `etapa-11-camera-teste-validacao.txt` — e suas cópias em
  `final/relatorios-etapas/`).
- **Ação (Etapa 25):** segredo redigido (`***REDACTED***`) em 4 relatórios.
- **Re-auditoria (A1 revisão 2, 2026-10-07):** a redação anterior era
  **incompleta** — **6 arquivos ainda continham 12 credenciais RTSP ao vivo**
  (URL de streaming com senha no formato `user:senha@`) → redigidas nesta
  revisão (12 → 0; estilo `<redacted>`).
  Verificado: `go2rtc.yaml` de runtime está em `data/` (gitignored) — **0
  credenciais RTSP em arquivos versionados**; o `check-secrets.sh` varre
  apenas arquivos versionados.
- **Validade da credencial:** **NÃO TESTADA** (evitar tentativas de login e
  agravar o lockout da `cam-02`).
- **Pendência:** **rotação** da credencial RTSP (M4) — obrigatória, pois a
  credencial esteve exposta e ainda é válida nas câmeras. Registrar em
  `CHANGELOG.md` após rotacionar.
- O segredo permanece apenas onde é necessário para operar (config 600 e
  DB do LightNVR), o que é esperado.

## Backups

- Arquivos 600, com checksum `.sha256`.
- O arquivo **inclui `secrets/`** (necessário à recuperação): contém
  credenciais em claro. Qualquer cópia off-site (**A1**) **deve** ser
  cifrada (`age`/`restic`/`gpg`).
- Apenas cópia local (1 mídia, 0 off-site) — **A1 (pendente)**.
- Sem cópia off-site, um desastre local não é recuperável.
- Agendado por `/etc/cron.d/backup-home-server` (04:53, retenção 2).

## Riscos residuais (Aceitos/Pendentes)

| ID | Descrição | Nível | Status |
|----|-----------|-------|--------|
| A1 | Backup off-site ausente (3-2-1) | Alto | PENDENTE |
| A2 | SSH apenas com senha | Alto | Host preparado; falta a chave pública do cliente |
| M1 | Dashboard Traefik sem auth | Médio | RESOLVIDO (BasicAuth `traefik-auth`) |
| M2 | Tags `:latest` sem digest | Médio | RESOLVIDO (Pi-hole/LightNVR por digest) |
| — | `cap_drop` ausente nos containers | Médio | RESOLVIDO (`cap_drop: ALL` em todos) |
| — | Credencial RTSP exposta em relatórios | Médio | Re-auditoria A1 rev.2 (2026-10-07): 12 vivas → 0 redigidas; **rotação pendente (M4)** |
| — | Credencial do Homepage salva no perfil do quiosque | Baixo | Aceito (console físico; sem senha em scripts) |
| — | Console X sem display manager (`allowed_users=anybody`) | Baixo | Aceito (acesso físico) |
| — | DoorIA: 5 portas SIP/RTP/WSS/WebRTC expostas na LAN, SIP sem TLS | Baixo | Aceito (LAN; ADR-027); produção LAN-only e ACL `acl-dooria-lan` bloqueia origem externa (ADR-028) |
| — | DoorIA: `cap_drop: ALL` ausente nos `dooria-*` | Baixo | RESOLVIDO (`cap_drop: ALL` + `cap_add` mínimas; 4/4 healthy; 2026-10-09) |
| — | DoorIA: rootfs gravável / sem limite de processos | Baixo | RESOLVIDO (`read_only` + tmpfs nos 4; não-root em app/go2rtc/asterisk; `pids_limit`/`cpus` nos 4; 2026-10-29) |

## Rotina de verificação

- Diária: `tail alerts.log`; timers ativos.
- Semanal: `systemctl --failed`; `journalctl -p err`.
- Trimestral: `nft list ruleset`; `ss -tlnp`; ACL MQTT; validade dos certs.
- Revisar A1/A2 anualmente (`MAINTENANCE-CHECKLIST.md`).
