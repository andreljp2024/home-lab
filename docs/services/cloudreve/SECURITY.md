# Segurança — Cloudreve

## Superfície de exposição

- **LAN-only**: sem WAN, sem túnel, sem porta publicada no host. O acesso é
  exclusivamente `https://drive.home.arpa` via Traefik na rede `proxy`.
- O firewall (`DOCKER-USER`, `policy drop` + liberação só da LAN) **não** foi
  alterado; o Cloudreve não adiciona portas ao host.
- TLS pelo CA local `*.home.arpa` (TLS ≥ 1.2). Não há domínio público.

## Hardening aplicado

| Controle | Valor |
|---|---|
| Usuário no container | **root (uid 0)** — padrão da imagem oficial (ver risco residual) |
| `no-new-privileges` | `true` |
| Capabilities | `cap_drop: ALL` (sem `cap_add`) |
| Porta interna | `5212` (escuta > 1024) |
| Porta no host | **nenhuma** |
| Logs | `json-file` 10 MB × 3 |
| Dados | `/opt/docker/data/cloudreve` `700 root` |
| Imagem | tag+digest fixos (`4.19.1@sha256:5c6c5baf…`) |

## Autenticação e compartilhamentos

- Sem `basicAuth` no Traefik: a autenticação é a do Cloudreve (necessário para
  WebDAV/compartilhamentos).
- **Admin:** senha forte, exclusiva, criada no primeiro acesso (ver
  `OPERATIONS.md`); não há credencial padrão no repositório.
- Compartilhamentos: usar expiração e, quando possível, senha; evitar upload
  público/guest. Revisar permissões de grupos.
- Não habilitar Aria2/BitTorrent (`6888`) — fora de escopo e amplia a superfície.

## Dados e segredos

- Nenhum segredo obrigatório na configuração padrão (SQLite/sem Redis).
- Se no futuro migrar para Postgres/Redis dedicados, a senha vai em
  `secrets/cloudreve/` (600/700) — **nunca** no Compose/Git.
- Backup restic é **criptografado** (repositório com senha fora do Git); o
  snapshot SQLite versionado em `/var/backups/cloudreve` é `600`.

## Riscos residuais e cuidados

- **Container como root:** mitigado por `cap_drop: ALL`, `no-new-privileges` e
  ausência de portas de host; ainda assim, tratar uploads como não confiáveis e
  manter a imagem atualizada.
- **Exaustão de disco** por uploads grandes: cota por usuário/grupo + alerta de
  disco do host (80/90%).
- **Exposição acidental:** não publicar portas nem adicionar `Host()` público;
  não abrir WAN (ADR-028/regras do `AGENTS.md`).
- **Imagem:** revisar CVE/scan antes de trocar o digest; troca de digest é
  decisão consciente e registrada (`CHANGELOG.md`).

## Verificações rápidas

```bash
docker port cloudreve                                  # vazio
docker inspect cloudreve --format '{{.HostConfig.CapDrop}} {{.HostConfig.SecurityOpt}}'
ss -lntp | grep -E ':5212\b' || echo "5212 nao publicado no host (esperado)"
curl -sk -o /dev/null -w '%{http_code}\n' --resolve drive.home.arpa:443:127.0.0.1 https://drive.home.arpa/
```
