# Manutenção do Home Server (Etapa 19)

Ciclo de manutenção previsível e controlado: **ATUALIZAR → VALIDAR → DOCUMENTAR**.
Nada é atualizado indiscriminadamente; atualização não se usa para "consertar" problema
desconhecido. Upgrade de distribuição (Debian 13 → 14) **não** faz parte deste ciclo.

## Inventário de versões (registro)

| Componente | Versão/tag atual | Observação |
|------------|------------------|------------|
| Debian | 13 (trixie) 13.8 | |
| Kernel | `6.12.116+deb13-amd64` em uso; `6.12.121` instalado | **reboot pendente** |
| Docker Engine | 29.9.3 (repo oficial download.docker.com) | |
| Docker Compose | v5.7.1 (plugin) | |
| containerd.io | 2.4.2 | |
| Traefik | `v3.7.13` (upgrade de 3.6.25 em 2026-10-03) | fixado por digest |
| Pi-hole | `pihole/pihole@sha256:5b9c8cf5…` | digest fixado (v6.4.3) desde 2026-10-03 |
| Mosquitto | `eclipse-mosquitto:2.1.2-alpine` | atual |
| Home Assistant | `homeassistant/home-assistant:2026.9.4` | estável mais recente (2026.10 ainda em beta) |
| ESPHome | `ghcr.io/esphome/esphome:2026.9.1` | release mais recente |
| LightNVR | `ghcr.io/opensensor/lightnvr@sha256:67c5e589…` | oficial 0.48.2 (upgrade de `caubequay00` 0.34.5 em 2026-10-03); fixado por digest |

Regra §12: não adotar `latest` cegamente. Pi-hole e LightNVR passaram a ser
referenciados por digest (2026-10-03); atualização agora é mudança consciente.

## Frequência

### Semanal
- `apt update` + `apt list --upgradable` (não aplicar sem análise).
- Verificar espaço: `df -h /` `df -h /opt` `df -i /` `docker system df`.
- Saúde: `/opt/docker/monitoring/health-check.sh`; conferir `alerts.log`.
- Containers: `docker ps` (todos healthy, 0 restarts em loop).

### Mensal
- Revisão mais completa: `journalctl --disk-usage`, `systemctl --failed`.
- Backup: validar checksum + executar `backup-home-server.sh`; **teste de restauração**.
- Revisão de imagens: comparar digest local × remoto
  (`docker buildx imagetools inspect <imagem>`); ler changelog das que têm versão nova.
- Avaliar versões novas de HA/ESPHome (mensais) e Traefik.

### Extraordinário
Atualizar imediatamente diante de: vulnerabilidade crítica, falha relevante,
incompatibilidade ou necessidade operacional.

## Janela de manutenção (§32)

- Preferir madrugada/dia útil de baixa atividade das câmeras; **evitar 04:20–04:40**
  (crons de backup: HA/Mosquitto 04:23, ESPHome 04:33).
- Sugestão: **terças, 02:00–04:00**, com sessão SSH ativa e acesso ao console físico
  (recovery via `tty1`/`andreljp`) disponível.
- Não atualizar durante gravação crítica se puder ser evitado.

## Antes

1. `/opt/scripts/pre-maintenance-check.sh` — deve retornar **APTO** (bloqueia se crítico).
2. Backup manual: `/opt/scripts/backup-home-server.sh`; validar checksum.
3. Espaço livre suficiente (`/`, `/opt`, `docker system df`).
4. Confirmar gravação do NVR e HD montado.
5. Registrar estado: `date; uname -a; docker ps; docker images`.

## Durante

- **APT:** somente `apt upgrade` após análise. Nunca `apt full-upgrade` sem justificativa;
  nunca `apt autoremove` automático. Observar serviços reiniciados e mudança de kernel.
- **Docker:** avaliar changelog/compatibilidade; uma mudança relevante por vez.
- **Containers:** analisar cada stack (ordem sugerida: Traefik → Pi-hole → Mosquitto →
  Home Assistant → ESPHome → LightNVR), conforme criticidade/dependência.
  Cada stack: `docker compose config` antes de subir.
- LightNVR: não alterar simultaneamente nº de câmeras, retenção, resolução, FPS, codec.
- ESPHome: preservar YAML; não fazer OTA em massa.

## Depois

1. Reboot apenas se necessário/seguro (kernel novo): `uname -a`, `systemctl --failed`,
   `docker ps`, `findmnt /opt/lightnvr-recordings`.
2. `/opt/scripts/post-maintenance-check.sh` — deve retornar **OK**.
3. Comparar com baseline (Etapa 18 / `/opt/reports/health-current.txt`).
4. Registrar no relatório da etapa/manutenção.

## Rollback

- **Configuração:** restaurar de `/opt/docker/backups/system/` ou dos backups por serviço
  (`/opt/docker/backups/{homeassistant,mosquitto,esphome}`).
- **Imagem:** reverter a tag no compose para a versão/digest anterior e `docker compose up -d`.
  Manter a imagem antiga localmente (não executar `prune -a`).
- **Pacote:** reinstalar versão anterior (`apt-get install pkg=versão`) ou restaurar do backup.
- **Reconstrução total:** `/opt/docker/backups/system/recovery/RECONSTRUCTION.md`.

## Comandos proibidos / a evitar

- `apt full-upgrade` indiscriminado; `apt autoremove` sem `--dry-run` e análise.
- `docker system prune -a` e `docker volume prune` automáticos.
- Atualizar todos os containers cegamente; usar `latest` como estratégia.
- OTA de firmware ESPHome em massa; alterar câmeras/retenção do NVR.
- Alterar firewall, RouterOS, SSH, LUKS, LVM, particionamento/formatação.
- Habilitar atualizações automáticas agressivas (containers/imagens/HA/LightNVR/ESPHome).

## Automação/observação relacionada

- Monitoramento: `/opt/docker/monitoring/health-check.sh` + `homelab-health.timer` (5 min).
- `unattended-upgrades` **não** instalado (nenhuma atualização automática agressiva).
