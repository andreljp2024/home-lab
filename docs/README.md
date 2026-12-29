# docs/ — Documentação estruturada

Índice da documentação organizada deste repositório. Docs legadas (planas na
raiz) continuam válidas e apontadas pelo `README.md`.

## Rede
- [Rede atual](network/current-network.md) — topologia real encontrada no
  ambiente (LAN `192.168.18.0/24`, DNS, hosts, Docker networks).

## Serviços
- [Inventário de serviços](services/inventory.md) — tabela completa dos 19
  containers (15 base + 4 do DoorIA) + componentes do host, com
  volumes/rede/acesso.
- [Traefik](services/traefik.md) — proxy reverso, TLS local, middlewares.
- [Homepage](services/homepage.md) — painel central (`home.home.arpa`).
- [Uptime Kuma](services/uptime-kuma.md) — monitoramento de disponibilidade.
- MikroDash — gestão de RouterOS 7 em `stacks/management/mikrodash/README.md`.
- Nasnet Panel — consulta RouterOS 7 read-only em
  `stacks/management/nasnet-panel/README.md`.
- [Cloudreve](services/cloudreve/README.md) — armazenamento em nuvem pessoal
  (`https://drive.home.arpa`): arquitetura, operação, segurança e backup.

## Etapas do projeto
- [Etapa 30 — Display, rotação e HDMI](stages/030-display-hdmi.md)
- [Etapa 31 — Backup off-site cifrado (restic)](stages/031-backup-offsite.md)
- [Etapa 31.5 — Snapshot consistente do LightNVR DB](stages/031.5-lightnvr-db-backup.md)

Sugestão de evolução: mover conteúdo das docs planas da raiz para cá nas
próximas etapas (mantendo compatibilidade de links).

## Auditoria e operação (2026-12-28/29)
- [Runbook operacional](RUNBOOK-2026-12-28.md) — acesso, topologia, serviços, firewall, backup e SOPs (rev. 2026-12-29).
- [Auditoria técnica 2026-12-28](../../reports/auditoria-20261228-senior.md) — achados P1–P3, evidências e plano de ação.
- [Auditoria técnica 2026-12-29](../../reports/auditoria-20261229-senior.md) — revisão de regressões, segredo exposto, correções e validação.
