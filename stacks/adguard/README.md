# AdGuard Home — DNS local e bloqueio

**ATIVO / TESTADO (2026-12-15).** Substituiu o Pi-hole como DNS da LAN, no
mesmo `192.168.18.254:53` (tcp+udp). O RouterOS/DHCP não foi alterado.

## Imagem e container

- Imagem fixada por digest:
  `adguard/adguardhome@sha256:bf07bd1fcdc47c4b5878897442d77ff8ed103de9cbe65c6b1d868829bf86d152`
  (v1.0.2).
- Container `adguard`, `restart: unless-stopped`, rede externa `proxy` com
  aliases `adguard` e `pihole` (compatibilidade com o Uptime Kuma).
- Publica `53/tcp` e `53/udp`; a UI escuta em `3000` apenas na rede Docker.
- Hardening: `no-new-privileges:true`, `cap_drop: ALL`,
  `cap_add: NET_BIND_SERVICE`.

## Acesso

- UI: `https://adguard.home.arpa/` (também `adguard.homelab.local`).
- Aliases legados: `pihole.home.arpa` / `pihole.homelab.local` apontam para o
  AdGuard (sem redirect para `/admin/`).
- Usuário `admin`; senha em `/opt/docker/secrets/adguard/admin_pass.txt`
  (`600`; hash `bcrypt` no `AdGuardHome.yaml`; última rotação em 2026-12-26,
  backup em `/root/backups/password-reset-20261226-134020`). No acesso direto pela LAN,
  `POST /control/login` cria sessão por cookie e `/control/*` também aceita o
  BasicAuth do AdGuard.
- No caminho público `https://home.ai.slz.br/adguard/`, a borda exige o
  BasicAuth do Homepage e o Nginx remove esse header `Authorization` antes do
  AdGuard; o AdGuard então exige seu próprio login em `/adguard/login.html` e
  usa cookie de sessão. Nunca repassar a credencial do Homepage ao AdGuard
  (isso conta falhas de auth e bloqueia o login).
- Rotação da senha: parar `adguard`, gerar novo hash `bcrypt`, atualizar o
  YAML e regravar o segredo como `600`, depois iniciar; validar login público
  e BasicAuth direta. Backup/validação no `CHANGELOG.md` (2026-12-24).
- O host resolve esses nomes por `/etc/hosts`; clientes da LAN usam o próprio
  AdGuard em `192.168.18.254`.

## Configuração DNS

- Upstreams: `94.140.14.14`, `94.140.15.15`, `1.1.1.1`, `8.8.8.8`.
- DNSSEC desligado (mesmo perfil do Pi-hole); PTR privado via
  `192.168.18.1`.
- DHCP desligado — o RouterOS continua servindo DHCP.
- 29 rewrites em `data/adguard/conf/AdGuardHome.yaml`, incluindo
  `*.home.arpa`, `*.homelab.local`, os aliases `pihole*` e o IP das câmeras.
- Blocklist StevenBlack ativa (`90.768` regras na migração); filtro padrão do
  AdGuard e AdAway desativados para preservar o perfil anterior.
- Config editada pela UI/API. Não editar `AdGuardHome.yaml` à mão com o
  container rodando.

## Operação

```bash
cd /opt/docker/stacks/adguard
docker compose config -q
docker compose up -d
docker ps --filter name=^adguard$ --format '{{.Names}} {{.Status}}'
docker logs adguard --since 5m
```

Verificação:

```bash
dig @192.168.18.254 google.com
dig @192.168.18.254 adguard.home.arpa
dig @192.168.18.254 pihole.home.arpa
dig @192.168.18.254 doubleclick.net   # deve ser bloqueado
curl -skI https://adguard.home.arpa/  # 302 para o login
```

## Dados e backup

- Config: `/opt/docker/data/adguard/conf/` (incluído no restic).
- Runtime/estatísticas: `/opt/docker/data/adguard/work/` (excluído do restic;
  regenerável).
- Senha: `/opt/docker/secrets/adguard/admin_pass.txt` (600; incluída no
  restic).
- Backup da migração: `/root/pihole-adguard-migration-20261215/`.

## Rollback para o Pi-hole

1. `docker compose -f /opt/docker/stacks/adguard/docker-compose.yml stop`
   (libera a porta 53).
2. Restaurar o redirect da raiz (necessário no Pi-hole v6):
   `cp /root/pihole-adguard-migration-20261215/pihole-redirect.yml /opt/docker/configs/traefik/dynamic/`.
3. `docker compose -f /opt/docker/stacks/pihole/docker-compose.yml up -d`.
4. Validar `dig @192.168.18.254 google.com` e `https://pihole.home.arpa/admin/`.
5. Reverter `monitoring/health-check.sh`, scripts `pre/post` e o monitor id 8 do
   Uptime Kuma para `pihole` usando o backup da migração.

O stack `stacks/pihole/` permanece no repositório apenas como legado/rollback.

## Diferenças conhecidas

- PTR de `192.168.18.254`: o Pi-hole respondia `homelab.home.arpa`; o AdGuard
  retorna vazio. Resolução direta e funcionamento são equivalentes.
- A primeira consulta a `adguard.home.arpa` via gateway `192.168.18.1` pode
  ficar vazia até expirar o cache do RouterOS; consultar direto em `.254`.

## Migração

- Origem: `stacks/pihole` (Core 6.5/Web 6.6.1/FTL 6.8), parado em 2026-12-15.
- Dados e compose do Pi-hole preservados; blocklist convertida para StevenBlack
  no AdGuard; 29 rewrites recriados; senha web mantida.
- Nenhuma mudança de firewall, RouterOS, DHCP ou Traefik além das labels do
  novo container.
