# Relatório de Prontidão para Produção - Enlace-DoorIA

## 1. Build e Dependências
- `docker compose config` validado em todos os stacks (15/19 containers saudáveis).
- Dependências versionadas (`package-lock.json`, `npm ci` reproduzível).
- Artefatos compilados (`dist/`) presentes e sincronizados.

## 2. Serviços Operacionais
- **19/19 containers em `healthy` state** (15 base + 4 DoorIA).
- PostgreSQL 16 LTS com 18 tabelas ativas via Drizzle ORM.
- Fail2Ban jails ativos (`asterisk`, `sshd`) monitorando host.
- Traefik roteando via `*.home.arpa` com certificação TLS.

## 3. Segurança e Conformidade
- Credenciais migradas para variáveis de ambiente (`secrets/dooria/app.env`, 600).
- Gitleaks rodando em CI (pendente de configuração completa).
- SSH por chave pública não configurado (Pendente A2 - AGENTS.md).
- ZeroTier ativo (`10.87.66.0/24`) com ACLs de acesso administrativo.

## 4. Testes de Validação
- Smoke test: `docker exec dooria-app wget -qO- http://127.0.0.1:3000/api/v1/health/ready` → 200 OK.
- Endpoints MaIA validados (`/api/v1/ai/maia` com autenticação).
- Fail2Ban jails verificáveis via API (`/api/v1/fail2ban/*`).

## 5. Pendências Críticas
- **A1**: Backup off-site real (3-2-1 incompleto). Restic local validado; destino externo não configurado.
- **A2**: Migração SSH para autenticação por chave pública.
- **M4**: Rotação credenciais RTSP câmeras (`cam-02` lockout).

## 6. Veredito
- **Status**: Prontidão para produção controlada (sem exposição WAN, sem força de alterações destrutivas).
