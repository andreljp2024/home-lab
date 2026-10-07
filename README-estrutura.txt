# Estrutura Docker - Homelab
Data: 2026-10-02T14:33:12-03:00
Hostname: homelab

Diretórios organizados no SSD (/opt/docker):
- stacks/      : docker-compose.yml por serviço/stack
- configs/     : arquivos de configuração não sensíveis
- data/        : volumes/persistência (dados)
- secrets/     : dados sensíveis (permissões restritas 700)
- backup-configs/: backups de configs antes de mudanças
- logs/        : logs customizados
- scripts/     : scripts utilitários
- networks/    : definições de rede customizadas
- certs/       : certificados/TLS
- templates/   : templates
- .envs/       : arquivos .env por stack

Docker Root Dir: /var/lib/docker (SSD)
Não conectado: HD externo USB 1TB (reservado p/ LightNVR)
