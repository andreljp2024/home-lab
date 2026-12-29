# Monitoramento do Home Server (Etapa 18)

Monitoramento **leve e proporcional**: um script de verificação curta executado por
um `systemd` timer a cada 5 minutos. Não há agente persistente consumindo CPU/RAM,
nem stack de observabilidade (Prometheus/Grafana/InfluxDB não foram instalados).

## Componentes

| Item | Caminho |
|------|---------|
| Script de verificação | `/opt/docker/monitoring/health-check.sh` (750, root:root) |
| Relatório atual | `/opt/reports/health-current.txt` (reescrito a cada execução) |
| Última auditoria (resumo) | `/opt/reports/last-audit.txt` (opcional; exibido no topo do relatório) |
| Estado + alertas | `/opt/docker/data/monitoring/` (750) |
| Log de alertas | `/opt/docker/data/monitoring/alerts.log` (rotação em 256 KiB → `.1`) |
| Contadores de restart | `/opt/docker/data/monitoring/restart-counts` |
| Serviço | `homelab-health.service` (oneshot) |
| Timer | `homelab-health.timer` (`OnBootSec=2min`, `OnUnitActiveSec=5min`) |
| Guard de armazenamento NVR | `/opt/scripts/lightnvr-storage-guard.sh` (750) |
| Serviço/timer do guard | `lightnvr-storage-guard.service` / `.timer` (2 min) |

## Uso

```bash
/opt/docker/monitoring/health-check.sh          # roda agora
cat /opt/reports/health-current.txt             # relatório atual
systemctl list-timers homelab-health.timer      # próximo disparo
systemctl start homelab-health.service          # dispara via systemd
journalctl -u homelab-health.service -n 50      # histórico de execuções
tail -20 /opt/docker/data/monitoring/alerts.log # alertas recentes
```

O script **sempre** observa, nunca altera: não reinicia, não remove, não monta discos.

## O que é verificado

Cabeçalho: data de geração e, se `/opt/reports/last-audit.txt` existir, o
resumo de uma linha da última auditoria registrada.

Seções do relatório: `HOST`, `CPU`, `RAM`, `SWAP`, `SSD (/)`,
`HD NVR`, `CAMERAS NVR`, `TEMPERATURAS`, `DOCKER`, `CONTAINERS`, `REDE`, `DNS`,
`SERVICOS`, `SMART`.

- **CPU**: load average + amostra de uso em ~1 s (exclui iowait, para separar CPU de I/O).
- **RAM/SWAP**: memória disponível e uso de swap.
- **SSD/HD**: uso em % e inodes; o HD do NVR é checado quanto a estar montado.
- **Câmeras do NVR** (Etapa 23): para cada stream habilitado no banco do LightNVR,
  verifica o segmento `.mp4` mais recente. Sem novo segmento por >15 min = WARN;
  >30 min = CRIT. Há carência de 3 min após (re)início do container. Ignorado se
  o HD estiver desmontado ou o container parado.
- **Temperaturas**: lidas diretamente de `/sys/class/hwmon` (coretemp/acpitz) — não
  requer `lm-sensors` instalado.
- **Docker**: daemon ativo; e para cada container crítico (`traefik
  painel-traefik adguard lightnvr homeassistant mosquitto esphome homepage
  uptime-kuma mikrodash nasnet-panel nasnet-proxy-sevila nasnet-proxy-anjo
  nasnet-proxy-sfo`): status, healthcheck e contagem de restarts (aumento
  desde a última verificação gera aviso).
- **Rede/DNS**: rota default, gateway, HTTPS externo; DNS do AdGuard Home
  (`127.0.0.1` e `192.168.18.254`), nomes locais `*.home.arpa` (`homelab ha nvr
  pihole adguard traefik esphome home uptime mikrodash nasnet`) e aliases
  `traefik.homelab.local` / `pihole.homelab.local` / `adguard.homelab.local`.
- **Serviços**: HTTP via Traefik (Traefik, HA, NVR, ESPHome, Homepage,
  AdGuard Home, Portaria/DoorIA — este em nível WARN durante a homologação —,
  MikroDash e Nasnet Panel) e
  healthcheck do MQTT; unidade systemd em falha.
- **Snapshots**: LightNVR 05:29 e MikroDash 05:31 (SQLite), DoorIA 05:33
  (`pg_dump -Fc`); o check valida stamp, arquivo mais recente, tamanho, cabeçalho
  SQLite e frescor (WARN >28 h, CRIT >52 h). Para o MikroDash, o snapshot mínimo
  é 4 KiB; o ativo/`-wal`/`-shm` é excluído do restic.
- **SMART**: `smartctl -H`/`-A` pelos caminhos **by-id** (a letra `/dev/sdX` muda
  entre boots): SSD de sistema (`ata-KEEPDATA_SSD_120GB_…`) e HD USB do NVR
  (`ata-WDC_WD10SPZX-…`, com `-d sat`).

## Limites (iniciais, conservadores)

Definidos no topo do script e ajustáveis. Foram escolhidos para **evitar falsos
positivos** (§28), com folga em relação ao comportamento medido.

| Métrica | Aviso (WARN) | Crítico (CRIT) | Base medida |
|---------|--------------|----------------|-------------|
| SSD `/` uso | ≥ 80% | ≥ 90% | 9% |
| SSD `/` inodes | ≥ 80% | ≥ 90% | 5% |
| HD NVR uso | ≥ 80% | ≥ 90% | 4% |
| HD NVR montado | — | não montado | montado |
| Câmera sem novo segmento | > 15 min | > 30 min | ~1 min |
| RAM disponível | < 1024 MiB | < 512 MiB | ~5,6 GiB |
| Swap usado | ≥ 25% | — | 0% |
| Temperatura | ≥ 85 °C | ≥ 95 °C | 62 °C |
| Load5 | > 1,5 × threads (6) | > 2,0 × threads (8) | ~2–4 |
| Container crítico | reiniciou | parado/unhealthy/ausente | 14/14 base healthy¹ |
| Container homologação (DoorIA) | parado/unhealthy/ausente/reiniciou | — (só WARN) | 4/4 `dooria-*` healthy |

¹ O `health-check.sh` monitora os **14 containers base** como **CRIT**
(`CONTAINERS_CRIT`) e os **4 `dooria-*`** como **WARN** (`CONTAINERS_WARN`): o
stack está em homologação (ADR-027), então uma falha dele **aparece no relatório
sem paginar** os alertas. A checagem funcional do DoorIA continua à parte, sob
demanda, pelos scripts do stack: `stacks/dooria/scripts/smoke-test.sh` (17
checagens), `preflight.sh` (prontidão de go-live) e `restore-test.sh` (restaura o
dump). Promover os `dooria-*` a **CRIT** é decisão de go-live.

## Alertas

Alertas são **locais** (sem integração externa, conforme o escopo). Vão para
`alerts.log` com timestamp; o relatório também lista os alertas da última execução.
O script sai com código 0 mesmo em WARN/CRIT (o status fica no relatório e no log)
para não marcar a unidade systemd como falha a cada alerta.

## Decisões

- **Opção B (systemd timer)** em vez de `cron`: logging/journal integrados,
  `Nice=10` + `IOSchedulingClass=idle` mantêm o consumo baixo.
- **`smartmontools` instalado** (leve) apenas para consultas `smartctl` sob demanda;
  o daemon `smartd` foi **desabilitado** (não é necessário e evitaria polling contínuo).
- **Sem `lm-sensors`**: as temperaturas já são acessíveis via `/sys`.

## Limitações conhecidas / próximos passos

- Sem histórico/tendência (o relatório é sobrescrito); o `alerts.log` guarda os eventos.
- Sem notificação externa (e-mail/Telegram) — fora do escopo desta etapa.
- O HD do NVR é um WD Blue **SMR** e apresentou `UDMA_CRC_Error_Count=48` no baseline;
  recomenda-se observar se o contador cresce (possível cabo/ponte USB). Não há alerta
  automático para esse contador.
- Retenção do LightNVR definida em **3 dias** (Etapa 23), alinhada à capacidade
  real; o limite de 80% de uso do HD continua como aviso antecipado.

---

# Alertas operacionais (Etapa 20)

Camada leve de alertas sobre o monitoramento acima. **Sem plataforma pesada** e
**sem containers adicionais** (scripts + systemd + journald + arquivos de estado).

## Arquitetura

```
health-check.sh (deteccao) --> active-conditions.tsv
      --> alert-engine.sh (decisao + estado + dedup/cooldown + registro)
            --> logs/events.jsonl (maquina)  e  logs/alerts.log (humano)
            --> notifier.sh (canal externo OPCIONAL; padrao: local-only)
```

Reutiliza a Etapa 18: o `health-check.sh` passa a emitir condicoes estruturadas
(`CODE<TAB>KEY<TAB>MSG`) em `/opt/docker/data/monitoring/active-conditions.tsv`.

## Arquivos

| Item | Caminho |
|------|---------|
| Deteccao | `/opt/docker/monitoring/health-check.sh` |
| Helpers NVR | `/opt/docker/monitoring/lib.sh` |
| Motor de alertas | `/opt/docker/monitoring/alert-engine.sh` |
| Notificador | `/opt/docker/monitoring/notifier.sh` |
| Testes | `/opt/docker/monitoring/test-alerts.sh` |
| Condicoes atuais | `/opt/docker/data/monitoring/active-conditions.tsv` |
| Estado por alerta | `/opt/docker/data/monitoring/state/<key>.state` |
| Boot id | `/opt/docker/data/monitoring/boot-id` |
| Eventos (maquina) | `/opt/docker/data/monitoring/logs/events.jsonl` |
| Eventos (humano) | `/opt/docker/data/monitoring/logs/alerts.log` (rotacao 256 KiB) |
| Segredo de canal | `/opt/docker/secrets/alerting/notify.env` (opcional, 600) |
| Servico/timer | `homelab-health.service` / `homelab-health.timer` (5 min) |

## Estados e controle de spam

- Estados: `NORMAL` (OK) -> `WARNING` -> `CRITICAL` -> `RECOVERED`.
- Notifica em **transicao**: aparece/agrava (ALERT), melhora para OK (RECOVER).
- **Deduplicacao**: a mesma condicao nao e reenviada enquanto o estado nao muda.
- **Cooldown** (`ALERT_COOLDOWN`, padrao 900 s = 15 min): evita repeticao em flapping.
- **Lembrete** (`ALERT_REMIND`, padrao 21600 s = 6 h): reenvia condicao persistente.
  Use `ALERT_REMIND=0` para desativar lembretes.
- **Reboot detectado**: mudanca de `boot_id` gera um aviso (uma vez por boot).

## Alertas implementados

| Alerta (key) | Severidade | Threshold | Cooldown | Canal |
|--------------|-----------|-----------|----------|-------|
| `cpu_load` | WARN/CRIT | load5 > 6 / > 8 | 15 min | local (+externo) |
| `ram_available` | WARN/CRIT | < 1024 / < 512 MiB | 15 min | local |
| `swap_usage` | WARN | >= 25% | 15 min | local |
| `disk_root_usage` | WARN/CRIT | >= 80% / >= 90% | 15 min | local |
| `disk_root_inodes` | WARN/CRIT | >= 80% / >= 90% | 15 min | local |
| `nvr_mount` | WARN/**CRIT** | HD ausente em monitor-only confirmado / sem monitor-only | 15 min | local |
| `nvr_uuid` | WARN | UUID ausente | 15 min | local |
| `nvr_fstype` | WARN | != ext4 | 15 min | local |
| `nvr_write` | **CRIT** | sem escrita | 15 min | local |
| `nvr_usage` | WARN/CRIT | >= 80% / >= 90% | 15 min | local |
| `nvr_cam_<nome>` | WARN/CRIT | sem segmento > 15 / > 30 min | 15 min | local |
| `temperature` | WARN/CRIT | >= 85 / >= 95 C | 15 min | local |
| `docker_daemon` | **CRIT** | daemon inativo | 15 min | local |
| `container_<nome>` | **CRIT**/WARN | parado/unhealthy/ausente; reinicio novo = WARN | 15 min | local |
| `container_count` | WARN | > esperado + 3 | 15 min | local |
| `network_default_route` | CRIT | sem rota default | 15 min | local |
| `network_gateway` | WARN | sem resposta | 15 min | local |
| `network_external` | WARN | sem HTTPS externo | 15 min | local |
| `dns_adguard` | CRIT | DNS interno falha | 15 min | local |
| `dns_local_<nome>` | WARN | home.arpa nao resolve | 15 min | local |
| `dns_local_alias_<nome>` | WARN | homelab.local nao resolve | 15 min | local |
| `service_<nome>` | CRIT/WARN | HTTP fora do esperado (Portaria/DoorIA em WARN na homologação) | 15 min | local |
| `service_mqtt` | CRIT | unhealthy | 15 min | local |
| `systemd_failed` | WARN | >= 1 unidade falha | 15 min | local |
| `smart_<dev>_health` | CRIT | health != PASSED | 15 min | local |
| `smart_<dev>_realloc` | WARN | setores realocados > 0 | 15 min | local |
| `smart_<dev>_pending` | WARN | setores pendentes > 0 | 15 min | local |
| `engine_health` | CRIT | monitoramento estagnado/falho | 15 min | local |
| `system_reboot` | WARNING | novo boot_id | 15 min | local |

O alerta **mais importante** e o `nvr_mount`: usa `mountpoint` (nao `test -d`), pois
o diretorio existe no SSD mesmo com o HD desmontado. Com o estado monitor-only
confirmado (`record=0` em todos os streams + arquivo de estado do guard), o
alerta fica **WARN**; sem essa confirmacao, fica **CRIT** (risco de gravacao no
SSD). Nada e automaticamente desmontado/formatado/apagado.

**Nota (2026-12-29):** no modo monitor-only, `cam-99` (`enabled=1`,
`streaming_enabled=0`, sem tile, `record=0`) gera avisos
`Stream cam-99: no data flow`/`appears STUCK` a cada 30 s no log do
LightNVR. E falso positivo do watchdog (stream sem consumidor): o RTSP
da camera responde (`ffprobe` 1080p30) e os avisos cessam quando a
gravacao e restaurada com o HD montado.

## Guard de armazenamento (Etapa 23, §7)

O guard **age** a cada 2 min (e 2 min apos o boot): `lightnvr-storage-guard.sh`
verifica que o HD esta realmente montado (`mountpoint` + UUID). Se nao estiver,
corrige o ownership do mountpoint no SSD para `10001:10001`, salva as flags
`record` em `/opt/docker/data/monitoring/lightnvr-record-state.txt`, zera
`record` no banco (modo monitor-only, sem gravar no SSD) e mantem o container
`lightnvr` rodando para live view/API. Quando o HD volta, restaura as flags e
reinicia o container. O antigo marcador `lightnvr-guard.stopped` (parada de
emergencia) e removido automaticamente se existir. Registro em
`/opt/docker/data/monitoring/logs/lightnvr-guard.log`.

Os scripts `postboot-validate.sh` e `audit-pos-reboot.sh` reconhecem o modo
monitor-only confirmado (`record=0` + arquivo de estado): nao falham por o HD
estar ausente e ignoram a checagem de frescor de gravacao; sem essa confirmacao,
continuam acusando falha de armazenamento.

**Bind obsoleto (2026-10-14):** o guard tambem cobre o caso em que o HD esta
montado no *host*, mas o **namespace de mount do container** ficou preso a um
device antigo porque o disco USB re-enumerou (ex.: `sdb`→`sdc`). Nesse caso todo
I/O em `/var/lib/lightnvr/data/recordings` falha com `-EIO` e as cameras param de
gravar em silencio (incidente de ~40h em 2026-10-13/14, que o guard antigo nao
pegava porque o mount do host estava integro). O guard compara o `st_dev` do path
no host vs. dentro do container (`docker exec ... stat -c %d`) e **reinicia** o
container quando divergem; o `docker restart` refaz o bind a partir do mount
atual do host.

```bash
systemctl status lightnvr-storage-guard.timer
systemctl start  lightnvr-storage-guard.service   # executa agora
tail -20 /opt/docker/data/monitoring/logs/lightnvr-guard.log
```

O `health-check.sh` continua **somente-observacao** (nunca reinicia/para nada);
a ação de enforcement fica isolada no guard.

## Canais de notificacao

- Padrao: **local-only** (registro em log; nenhuma credencial necessaria).
- Canais externos (opcionais): `telegram`, `webhook`, `email`, via
  `/opt/docker/secrets/alerting/notify.env` (600). Veja `notify.env.example`.
- Nenhum segredo e gravado em estado/log/relatorio. O notifier nunca imprime tokens.
- Para independencia (evitar dependencia circular com o Home Assistant), alertas de
  Docker/AdGuard Home/LightNVR/armazenamento usam o canal local/externo, nao o HA.

## Como testar

```bash
/opt/docker/monitoring/test-alerts.sh          # testes 1-5 (inclui NVR §25)
/opt/docker/monitoring/alert-engine.sh --inject test_x CRIT "mensagem"   # alerta artificial
/opt/docker/monitoring/alert-engine.sh --inject test_x OK   "ok"         # recuperacao
```

## Operacao

```bash
systemctl start homelab-health.service            # executa agora
journalctl -u homelab-health.service -n 50        # historico de execucoes
tail -20 /opt/docker/data/monitoring/logs/alerts.log
cat /opt/docker/reports/health-current.txt        # (relatorio fica em /opt/reports)

# Desativar / reativar
systemctl disable --now homelab-health.timer
systemctl enable  --now homelab-health.timer
```

## Ajustar thresholds / cooldown

- Thresholds: constantes no topo de `health-check.sh` (`DISK_*`, `RAM_*`, `SWAP_WARN`,
  `LOAD_*`, `TEMP_*`, `CONTAINERS_CRIT`, `CONTAINERS_WARN`).
- Cooldown/lembrete: variaveis de ambiente `ALERT_COOLDOWN` / `ALERT_REMIND`.
  Para persistir, adicione `Environment=` em `homelab-health.service`.

## Adicionar novo canal

1. Copie `notify.env.example` para `notify.env` (600) e defina `ALERT_CHANNEL` +
   credenciais.
2. Se for um canal novo, implemente `send_<canal>()` em `notifier.sh` e adicione ao
   `case`.
3. Teste com `alert-engine.sh --inject test_x CRIT "teste"` e confira `events.jsonl`.

## Troubleshooting

- Nenhum alerta chegando: confira `active-conditions.tsv` (condicoes), `state/`
  (estado atual) e `events.jsonl` (envios). O motivo do envio fica no campo `send`
  (ex.: `local-only`, `telegram:no-credentials`).
- Falsos positivos: ajuste thresholds/cooldown; o baseline medido esta acima.
- Monitoramento parado: gera `engine_health=CRIT` (condicoes estagnadas > 15 min).
- Rodar sem systemd para depurar: `/opt/docker/monitoring/alert-engine.sh`.
