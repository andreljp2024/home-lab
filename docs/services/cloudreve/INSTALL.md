# Instalação — Cloudreve

## Pré-requisitos

- Docker Engine + Composev2, rede externa `proxy` e Traefik com TLS `*.home.arpa`.
- DNS local: `drive.home.arpa` → `192.168.18.254` no Pi-hole
  (`dns.hosts` em `data/pihole/config/pihole.toml`, espelhado em
  `data/pihole/dnsmasq/99-local.conf`).
- ~58 G livres no SSD (cota inicial sugerida: 10 G).
- **Não** usar o HD USB de 1 TB (exclusivo do LightNVR).

## Estrutura

```
stacks/cloudreve/compose.yaml
stacks/cloudreve/.env.example
data/cloudreve/            # runtime, fora do Git (700 root)
```

## Passos (o que foi feito em 2026-12-08)

1. Criar o diretório de dados com permissão restrita:
   ```bash
   install -d -m 700 /opt/docker/data/cloudreve
   ```
2. Validar o Compose (imagem fixada por digest, sem portas publicadas):
   ```bash
   docker compose -f /opt/docker/stacks/cloudreve/compose.yaml config -q
   ```
3. Baixar e subir:
   ```bash
   docker compose -f /opt/docker/stacks/cloudreve/compose.yaml pull
   docker compose -f /opt/docker/stacks/cloudreve/compose.yaml up -d
   ```
4. Validar:
   ```bash
   docker ps --filter name=cloudreve --format '{{.Names}} {{.Status}}'
   docker port cloudreve            # deve sair vazio (sem porta de host)
   curl -sk -o /dev/null -w '%{http_code}\n' \
     --resolve drive.home.arpa:443:127.0.0.1 https://drive.home.arpa/   # 200
   ```
5. DNS (feito no Pi-hole):
   ```
   host-record=drive.home.arpa,192.168.18.254
   ```
   Após editar `pihole.toml`/`99-local.conf`: `docker restart pihole` e validar
   `dig +short @192.168.18.254 drive.home.arpa` → `192.168.18.254`.

## Rollback

```bash
docker compose -f /opt/docker/stacks/cloudreve/compose.yaml down
```

- Remove o container; **preserva** `data/cloudreve/` (dados). O DNS pode ser
  removido do Pi-hole se o serviço não voltar.
- Nada de firewall/portas foi alterado — não há o que reverter além da rota
  Traefik (labels no próprio Compose) e do `host-record`.

## Observações

- O administrador é criado na **primeira abertura** da UI web (ver
  `OPERATIONS.md`); não há credencial padrão no repositório.
- O build oficial é multi-arch; o digest acima é o **índice** (manifest list).
