## [Auditoria & Hardening] — 2026-12-28 — Auditoria técnica, ADR-037, controle de versão e upgrades

- **Auditoria técnica completa** publicada em `/opt/reports/auditoria-20261228-senior.md`
  e runbook em `/opt/docker/docs/RUNBOOK-2026-12-28.md` (11 achados P1–P3 com
  evidências e plano de ação).
- **ADR-037:** exceção `PermitRootLogin yes` documentada e encerrada no mesmo
  dia → `PermitRootLogin prohibit-password`; chaves Ed25519 instaladas para
  `root` e `andreljp`, senhas rotacionadas/separadas, `chage -M 90 -W 14`.
  Login root direto preservado por chave.
- **Controle de mudanças:** 44 arquivos pendentes consolidados em `60e4b3a`
  com tag `v2026.12.28`; `core.hooksPath=githooks` ativado; `check-secrets.sh`
  corrigido para operar de qualquer diretório.
- **Docs sincronizadas:** kernel `6.12.122`, firewall `DOCKER-USER`, HD NVR
  ausente (monitor-only), `/opt/reports/last-audit.txt`, versões do Docker.
- **Manutenção:** `apt upgrade` de 8 pacotes (Docker 29.10.2, containerd 2.4.3,
  Compose 5.8.1, Buildx 0.39.1, Node 24.24.0, gh 2.108.0) sem interrupção
  graças a `live-restore: true`; 19/19 containers `healthy`, 0 restarts.
- **Higiene:** `image prune -f`, `builder prune --filter until=168h` (~562 MiB),
  diretórios de segredo em `/root` para `700`, `/opt/dooria/stacks/ARCHIVED.md`.

