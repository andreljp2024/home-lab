# Backups do Home Server `homelab`

Estratégia inicial, simples e testada (Etapa 17). O objetivo é permitir
**recuperação previsível**, não criar uma plataforma de backup complexa.

## O que é protegido

| Componente        | Fonte protegida |
|-------------------|-----------------|
| Infraestrutura    | `/opt/docker/stacks`, `/opt/docker/config`, `/opt/docker/configs`, `/opt/docker/templates`, `/opt/docker/networks`, `/opt/docker/backup-configs` |
| Dados persistentes| `/opt/docker/data` (exceto `lightnvr/var-log`, log) |
| Secrets           | `/opt/docker/secrets` |
| Certificados      | `/opt/docker/certs` (inclusive TLS local) |
| Scripts           | `/opt/docker/scripts` |
| Docker            | `daemon.json`, inventários (`docker ps/images/volume/network/info/mounts`) |
| Sistema           | `fstab`, `crypttab`, SSH, sysctl, cron, systemd (`homelab-firewall`), rede, LVM |
| Home Assistant    | config + `.storage` + snapshot consistente do banco SQLite |
| Mosquitto         | config (`mosquitto.conf`, `acl`, `passwd`) + persistência |
| ESPHome           | YAMLs, `secrets.yaml`, histórico `.git` |
| Traefik           | compose, configuração estática/dinâmica, certs locais |
| Pi-hole           | `pihole.toml`, `dnsmasq.d`, registros locais |
| LightNVR          | configuração e metadados (SEM gravações) |
| MikroDash         | config + snapshot consistente do SQLite (`/var/backups/mikrodash`; o banco ativo/`-wal`/`-shm` é excluído) + `/data/.secret` |
| Nasnet Panel      | config/compose + README; o SQLite por RB é **cache regenerável** e o banco ativo/`-wal`/`-shm` é excluído |
| DoorIA (Postgres) | config + snapshot consistente do banco (`pg_dump -Fc`; o data dir ativo é excluído) |
| Documentação      | `README.md`, `ARCHITECTURE.md`, relatórios |

## O que NÃO é protegido (proposital)

- **Gravações do LightNVR** (`/opt/lightnvr-recordings`, HD externo):
  armazenamento separado, não é copiado para o SSD.
- Imagens Docker (`overlay2`, camadas): baixáveis novamente.
- Logs e caches (`/opt/docker/logs`, `lightnvr/var-log`, logs do HA).
- Arquivos temporários, `/proc`, `/sys`, `/dev`, `/run`, swap.
- Passphrase LUKS (nunca armazenada).

## Onde está

```text
/opt/docker/backups/
├── README.md                         este arquivo
├── system/                           backup primário do servidor
│   ├── etc/                          configs do host legíveis (última)
│   ├── manifests/                    inventários legíveis (última)
│   ├── recovery/RECONSTRUCTION.md    procedimento de recuperação
│   ├── home-server-<stamp>.tar.gz    arquivo principal (600)
│   └── home-server-<stamp>.tar.gz.sha256
├── homeassistant/                    backups do HA (Etapa 13)
├── mosquitto/                        backups do broker (Etapa 14)
├── esphome/                          backups do ESPHome (Etapa 15)
└── etapa-16/                         rollback do hardening (Etapa 16)
```

O arquivo principal é um `tar.gz` que contém a árvore
`source/opt-docker/` + `system/etc/` + `manifests/` + `homeassistant/` +
`recovery/`.

## Como criar um backup

```bash
/opt/scripts/backup-home-server.sh
```

O script valida espaço, coleta inventários, copia configurações
preservando permissões, gera o `tar.gz` com SHA-256, valida a
integridade e mantém os **2 backups mais recentes** (atual + anterior).
**Inclui `secrets/`** (necessário à recuperação), mas não imprime o
conteúdo; o arquivo é `600` e deve ser tratado como sensível. Falha de
forma segura.

> **Agendamento:** `/etc/cron.d/backup-home-server` (04:53, retenção 2),
> criado em 2026-10-03. Os demais backups (HA, Mosquitto, ESPHome, Uptime
> Kuma) têm cron jobs próprios.

## Como validar

```bash
cd /opt/docker/backups/system
sha256sum -c home-server-<stamp>.tar.gz.sha256   # "OK"
tar -tzf home-server-<stamp>.tar.gz | head        # lista o conteúdo
```

## Como restaurar

1. Listar/extrair o arquivo:

   ```bash
   mkdir -p /tmp/restore
   tar -xzf /opt/docker/backups/system/home-server-<stamp>.tar.gz \
       -C /tmp/restore
   ```

2. Restaurar a estrutura:

   ```bash
   rsync -a --numeric-ids /tmp/restore/source/opt-docker/ /opt/docker/
   ```

3. Restaurar configs do host a partir de `/tmp/restore/system/etc/`.

4. Seguir `recovery/RECONSTRUCTION.md` para subir os containers.

Teste real de restauração (arquivo pequeno e container ESPHome) está
registrado em `/opt/reports/etapa-17-backup-recuperacao.txt`.

Para o banco do **DoorIA**, a restauração do dump é verificada de forma
automatizada por `stacks/dooria/scripts/restore-test.sh` (Postgres descartável;
compara tabelas e contagens) — ver `stacks/dooria/README.md`.

## Plano de evolução

As pendências (mídia externa, cópia off-site, gravações do LightNVR,
automação, retenção definitiva, padronização e ensaio de reconstrução)
estão detalhadas com procedimento passo a passo em
`/opt/docker/backups/PLANO-EVOLUCAO.md`.

## Limitações

- O backup fica **no mesmo SSD** do sistema. Protege contra erro
  operacional, exclusão acidental e atualização problemática, mas
  **NÃO** contra falha do SSD.
- Não protege as gravações do NVR.
- **BACKUP EXTERNO AINDA NÃO CONFIGURADO** (pendência legítima).
- As cópias `*_wal`/`*_shm` do banco do HA não são copiadas em quente;
  usa-se o snapshot consistente do script da Etapa 13.

## Verificação adicional do backup local

Instale scripts/verificar-snapshots.py junto com scripts/backup-restic.sh
em /opt/docker/scripts e mantenha Python 3 disponível. Antes da ativação
execute `python3 /opt/docker/scripts/verificar-snapshots.py` no servidor.
O retorno esperado é zero. Confira os timers se houver falhas.

Para DoorIA, Cloudreve e MikroDash, a marca deve ter até 26 horas.
O nome e a modificação do arquivo devem ficar a até 600 segundos da
marca. A verificação de tamanho e assinatura é preliminar e não prova
que a restauração funciona. O LightNVR mantém seu fluxo próprio.

Se uma verificação adicional falhar, a rotina tenta copiar os arquivos
e verificar o repositório. O ciclo retorna erro, mantém a marca anterior
e pula a retenção. Falhas persistentes exigem atenção ao espaço livre.
Após corrigir o snapshot, repita a rotina e confirme o novo horário de sucesso.
Para rollback, restaure o par de scripts da versão anterior.

O contador backup-restic-last-parciais em data/monitoring/state registra
falhas na verificação adicional desde o último ciclo completo. O monitor
emite aviso na primeira e alerta crítico a partir da segunda. O uso do volume
Restic gera aviso a partir de 80% e alerta crítico a partir de 90%.
Consulte também [a validação SQLite](../stacks/lightnvr/README.md).
