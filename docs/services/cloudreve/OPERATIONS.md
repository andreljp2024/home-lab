# Operação — Cloudreve

## Primeiro acesso e admin (LOTE 4 — manual, no navegador)

1. Abrir `https://drive.home.arpa` em um dispositivo da LAN.
2. Concluir o assistente de instalação criando a conta **administradora** com
   senha forte (gerenciador de senhas). Não reutilizar senhas do host.
3. Em **Configurações → Armazenamento**, confirmar a política local apontando
   para `/cloudreve/data/uploads`.
4. Definir **cota** inicial (sugestão: 10 GB) em grupos/usuários.
5. (Opcional, se confirmado na Community Edition) habilitar WebDAV e revisar
   regras de compartilhamento (expiração/senha; sem upload público/guest).

> O hardening de primeira instalação é feito na UI; nada disso fica em Git.

## Serviço

```bash
# status / logs
docker ps --filter name=cloudreve
docker logs cloudreve --since 10m

# reiniciar / atualizar (sempre revalidar digest antes)
docker compose -f /opt/docker/stacks/cloudreve/compose.yaml restart
docker compose -f /opt/docker/stacks/cloudreve/compose.yaml pull
docker compose -f /opt/docker/stacks/cloudreve/compose.yaml up -d
```

## Monitoramento

- `monitoring/health-check.sh`: container `cloudreve` (nível WARN) e
  `https://drive.home.arpa/` (espera 200/302).
- Snapshot diário do SQLite via `cloudreve-db-snapshot.timer` (05:35).

## Capacidade e cota

- Dados em `/opt/docker/data/cloudreve` no SSD; acompanhar `df -h /`.
- A cota do Cloudreve **não** substitui o monitoramento de disco do host —
  um upload grande pode encher o SSD se a cota for alta demais.
- Ajustar a cota (~10 G) mantendo folga; o alerta de disco do `health-check`
  (80% WARN / 90% CRIT) continua valendo.

## Atualização de versão

1. Conferir release upstream e digest (`docker buildx imagetools inspect
   cloudreve/cloudreve:<nova>`).
2. Atualizar **tag+digest** em `stacks/cloudreve/compose.yaml`.
3. `pull` + `up -d`; validar health, login e um upload/download.
4. Registrar em `CHANGELOG.md` e no ADR correspondente.

## Troubleshooting

| Sintoma | Verificação |
|---|---|
| `drive.home.arpa` não resolve | `dig @192.168.18.254 drive.home.arpa`; conferir `pihole.toml` + restart do Pi-hole |
| HTTPS 502/503 no Traefik | `docker logs cloudreve`; healthcheck; rede `proxy` |
| Login não persiste / erro de DB | `data/cloudreve/cloudreve.db` presente e legível; espaço em `/` |
| Upload falha | cota do usuário; espaço no SSD; `uploads/` gravável |
