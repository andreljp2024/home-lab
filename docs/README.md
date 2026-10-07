# docs/ — Documentação estruturada (Etapa 30.1)

Índice da documentação organizada deste repositório. Docs legadas (planas na
raiz) continuam válidas e apontadas pelo `README.md`.

## Rede
- [Rede atual](network/current-network.md) — topologia real encontrada no
  ambiente (LAN `192.168.18.0/24`, DNS, hosts, Docker networks).

## Serviços
- [Inventário de serviços](services/inventory.md) — tabela completa dos 9
  containers + componentes do host, com volumes/rede/acesso.
- [Traefik](services/traefik.md) — proxy reverso, TLS local, middlewares.
- [Homepage](services/homepage.md) — painel central (`home.home.arpa`).
- [Uptime Kuma](services/uptime-kuma.md) — monitoramento de disponibilidade.

## Etapas do projeto
- [Etapa 30 — Display, rotação e HDMI](stages/030-display-hdmi.md)

Sugestão de evolução: mover conteúdo das docs planas da raiz para cá nas
próximas etapas (mantendo compatibilidade de links).