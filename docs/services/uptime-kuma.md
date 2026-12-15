# Uptime Kuma — monitoramento de disponibilidade (Etapa 30.1)

Monitor visual da disponibilidade dos serviços do Home Lab.

## Stack / identidade

- Container: `uptime-kuma` — imagem `louislam/uptime-kuma:2.5.5` (tag fixada).
- Rede: `proxy`; acesso **somente** via Traefik (`uptime.home.arpa`), sem
  portas publicadas no host.
- `cap_drop: ALL` (monitores HTTP/TCP/DNS rodam dentro do processo Node; sem
  PING). `security_opt: no-new-privileges`.
- **Sem** docker.sock (§9): o Kuma não controla o Docker — o host
  (CPU/RAM/disco/temperatura) é coberto pelo monitoramento local (Etapa 18).
- Persistência: SQLite (`UPTIME_KUMA_DB_TYPE: sqlite`) em
  `/opt/docker/data/management/uptime-kuma` (`/app/data` no container).
- `TZ: America/Fortaleza`; bootstrap: `stacks/management/uptime-kuma/bootstrap.js`
  (admin criado via env `ADMIN_USER`/`ADMIN_PASS` — **não** hardcoded).

## Endpoints monitorados (padrão da Etapa 28)

- Monitores falam **diretamente** com os containers pelos **nomes** na rede
  `proxy` (ex.: `http://homepage:3000`, `http://adguard:3000`) e DNS pelo
  container `adguard` (`server: adguard`).
- **Não** usam `192.168.18.254`: a ponte Docker do host é bloqueada pelo
  firewall (política) e o Traefik usa `sniStrict` (não aceita SNI divergente).
  Evita dependência circular com o AdGuard Home e não exige abertura de firewall.
- O caminho externo (TLS/roteamento via Traefik) é validado à parte pelo
  `health-check.sh` (Etapa 18).
- **8 monitores** (intervalos 120–180 s, `maxretries` 1): AdGuard DNS,
  Traefik, Homepage, Home Assistant, ESPHome, LightNVR, **MikroDash**
  (`http://mikrodash:3081/healthz`, id 14, intervalo 120 s) e **Nasnet Panel**
  (`http://nasnet-panel:8080/health`, id 15, intervalo 120 s). Os monitores
  do MikroDash e do Nasnet foram inseridos no SQLite com backup prévio em
  `/root/mikrodash-install-20261113/kuma-before-mikrodash.db` e
  `/root/nasnet-panel-20261117/kuma-before-nasnet.db`; heartbeats validados
  `200 - OK`.

## Acesso

- `https://uptime.home.arpa` (LAN, TLS local, middlewares secure/default-headers).
- Widget status no Homepage: `http://uptime-kuma:3001`, slug `homelab`.
- 2FA **desativado** (decisão registrada no CHANGELOG 2026-10-03).

## Notas

- Backups frequência/manutenção: `scripts/backup-uptime-kuma.sh` (cron 04:43).
- Não criar monitores PING (exigiria `CAP_NET_RAW`).

> Fonte: `stacks/management/uptime-kuma/compose.yaml`, `README.md`,
> `CHANGELOG.md` (Etapa 28, 2FA).