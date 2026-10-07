# Uptime Kuma — configuração

O Uptime Kuma **não utiliza arquivos de configuração**. Toda a configuração
(usuário, monitores, notificações, status pages) é armazenada no banco SQLite
persistente:

```
/opt/docker/data/management/uptime-kuma/kuma.db
```

Este diretório (`config/management/uptime-kuma`) existe apenas para manter o
padrão de organização do Home Lab e para documentação. Nenhum arquivo é montado
a partir daqui no container.

- Dados persistentes: `/opt/docker/data/management/uptime-kuma` -> `/app/data`
- Backup: `/opt/docker/backups/uptime-kuma`
- Automação de bootstrap: `../../stacks/management/uptime-kuma/bootstrap.js`
