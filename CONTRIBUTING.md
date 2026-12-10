# CONTRIBUTING — Home Lab

Como contribuir com este repositório (documentação, configs, scripts) de forma
segura e consistente.

## Boas práticas

- Escreva em **pt-BR**.
- **Nunca** commite credenciais: senhas, tokens, chaves, cookies, hashes de
  senha, `.env` com valores reais. Use sinais (`<REDACTED>`) ou `.env.example`.
  Valores hoje em `/opt/docker/secrets/`, `.envs/` e `.htpasswd` **não** fazem
  parte do repositório (`.gitignore`).
- Antes de `git add`, rode o dry-run:
  ```bash
  git add -n --dry-run .
  git check-ignore <arquivo-suspeito>
  ```
- Uma guarda **pre-commit** roda `scripts/check-secrets.sh` de forma
  automática (hook em `githooks/`, ativado por `core.hooksPath=githooks`).
  Falsos positivos de documentação (ex.: descrição do formato de uma URL com
  `<placeholder>`) são tratados por exceção no próprio script — não bypassar.
  Ajuste a exceção em `scripts/check-secrets.sh` se necessário; nunca commite
  algo que o script acuse de segredo.
- Não adicione arquivos de `data/`, `logs/`, `backups/`, `certs/` (chaves).
  Doc `.md` de `backups/` é exceção consciente.

## Fluxo de mudança

```text
INSPECIONAR → PLANEJAR → IMPLEMENTAR → TESTAR → DOCUMENTAR → AUDITAR → COMMIT → PUSH
```

1. Sempre que possível, registre a mudança em `CHANGELOG.md` e nas docs
   afetadas (`SERVICES.md`, `README.md`, `docs/...`).
2. Crie a mudança (config/script/docs) em uma branch
   ex.: `chore/nome-ajustado`.
3. Revise o diff: `git diff --stat` e **confirme ausência de segredos**.
4. Commit com mensagem padrão nítida (ver histórico de `git log`).
5. Merge + push. Uma etapa, um commit consolidado.

## Teste mínimo esperado

- `docker compose config` (para stack alterada) — sem `secret` aparente.
- Bitwise-check para segredos: `git diff --check`.
- Se alterar firewall/backups/monitoramento, veja `RUNBOOK.md`/`MAINTENANCE.md`.

## Não fazer

- Não usar `apt full-upgrade`; não usar `docker system prune -a`.
- Não rotacionar credenciais sem a Etapa correspondente; não imprimir secrets
  em logs/relatórios.
- Não alterar LUKS/LVM, Docker Root Dir, nem referenciar discos por `/dev/sdX`
  (ver `README.md` — sempre UUID/label).