# docs/ — Documentação estruturada

Índice da documentação organizada deste repositório. Docs legadas (planas na
raiz) continuam válidas e apontadas pelo `README.md`.

[Instalação limpa com OpenCode](../INSTALACAO.md) · [Epson L3110](../stacks/epson/README.md)

## Rede
- [Rede atual](network/current-network.md) — topologia real encontrada no
  ambiente (LAN `192.168.18.0/24`, DNS, hosts, Docker networks).

## Serviços
- [Inventário de serviços](services/inventory.md) — tabela dos 20
  containers (16 base + 4 do DoorIA) + componentes do host, com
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