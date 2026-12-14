Home Lab | Estrutura de homologação em 13/12/2026

Raiz de instalação no Debian — /opt/docker
  stacks/        14 definições Compose, patches e guias de serviços
  config/        configurações de aplicações
  configs/       configuração dinâmica do Traefik
  static/        páginas locais, incluindo o painel Fail2Ban
  systemd/       unidades a conferir antes da instalação no host
  scripts/       diagnósticos, backups e restauração
  monitoring/    verificações e alertas
  tests/         testes de laboratório e inventário integrado
  docs/          rede, serviços e registros históricos

Dados e pré-requisitos externos ao clone
  /opt/docker/data/                dados persistentes
  /opt/docker/secrets/             credenciais privadas
  /opt/docker/certs/               certificados locais
  /opt/dooria/                     aplicação externa na revisão 68c155a
  /opt/lightnvr-recordings/        montagem do disco de gravações
  /run/homelab-fail2ban/status.json coleta temporária do painel

Consulte README.md, README-DOCUMENTATION.md e REBUILD.md antes de reconstruir.
