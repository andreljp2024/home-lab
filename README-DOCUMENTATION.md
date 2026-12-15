# Índice da Documentação

**Primeira instalação** — [Debian 13 e OpenCode](INSTALACAO.md).

Mapa de toda a documentação do Home Server. Mantenha este índice
atualizado ao criar/remover documentos.

## Por onde começar

| Objetivo | Documentos |
|---|---|
| Entender o projeto | [README](README.md) · [Arquitetura](ARCHITECTURE.md) · [Topologia](docs/network/current-network.md) |
| Conferir o ambiente | [Servidor](HOME-SERVER.md) · [Inventário](INVENTORY.md) · [Containers](docs/services/inventory.md) · [Serviços](SERVICES.md) |
| Validar mudanças | [Testes e DoorIA offline](VALIDACAO.md) · [GitHub Actions](.github/workflows/gateway.yml) · [Histórico](CHANGELOG.md) |
| Compartilhar a Epson L3110 | [CUPS, AirSane e Scanservjs](stacks/epson/README.md) |
| Migrar DNS ou atualizar câmeras | [AdGuard Home](stacks/adguardhome/README.md) · [LightNVR](stacks/lightnvr/README.md) |
| Operar e diagnosticar | [Runbook](RUNBOOK.md) · [Fail2Ban](stacks/FAIL2BAN.md) · [Monitoramento](monitoring/README.md) · [Unidades systemd](systemd/README.md) |
| Recuperar o servidor | [Backups](backups/README.md) · [Recuperação](RECOVERY.md) · [Reconstrução](REBUILD.md) · [Pós-reinício](REBOOT-CHECKLIST.md) |
| Planejar a implantação | [Segurança](SECURITY.md) · [DoorIA](stacks/dooria/GO-LIVE.md) · [Roteiro](ROADMAP.md) |

Os relatórios de etapas registram condições observadas na época. Para conferir
a versão proposta use o Compose da branch. Para confirmar o estado instalado,
consulte o servidor.

## Etapa atual e rotas

| Item | Documento |
|------|-----------|
| Etapa em curso | `ROADMAP.md` (histórico 02–31 + próximos objetivos) |
| Etapa 30 (display/HDMI) | `docs/stages/030-display-hdmi.md` |
  | Etapa 31 (backup cifrado) | `docs/stages/031-backup-offsite.md` |
  | Etapa 31.1 (units versionadas + off-site pendente) | `docs/stages/031-backup-offsite.md` §12; `systemd/README.md` |
  | Etapa 31.2 (recomendação de destino + nível de comprovação — BLOQUEADA) | `docs/stages/031-backup-offsite.md` §12.5; `backups/PLANO-EVOLUCAO.md` |
  | Etapa 31.3 (correção do runbook + lacunas — CONCLUÍDA) | `docs/stages/031-backup-offsite.md` §12.6 |
  | Etapa 31.4 (fechamento das lacunas + estado do host versionado) | `docs/stages/031-backup-offsite.md` §12.7; `host/README.md` |
  | Etapa 31.5 (snapshot consistente do LightNVR + restore ensaiado) | `docs/stages/031.5-lightnvr-db-backup.md` |
  | Etapa 31.6 (hardening da orquestração: self-heal + erro explícito + docs) | `docs/stages/031.5-lightnvr-db-backup.md` §13–§15 |
  | Etapa 31.7 (endurecimento da validação do snapshot consumido + correção documental) | `docs/stages/031.5-lightnvr-db-backup.md` §16 |
  | Estrutura docs/ | `docs/README.md` |

## Operação

| Documento | Quando usar |
|-----------|-------------|
| `RUNBOOK.md` | Comandos operacionais rotineiros |
| `REBOOT-CHECKLIST.md` | Antes/depois de reiniciar o servidor |
| `MAINTENANCE-CHECKLIST.md` | Rotina diária/semanal/mensal/trimestral/anual |
| `INCIDENT-CHECKLIST.md` | Falha ou indisponibilidade |
| `RECOVERY.md` | Recuperar cenários específicos (12 cenários) |
| `REBUILD.md` | Reconstrução completa do zero |
| `FAILURE-SCENARIOS.md` | Cenários de falha catalogados |
| `RESILIENCE.md` | Propriedades de resiliência do sistema |

## Referência

| Documento | Conteúdo |
|-----------|----------|
| `HOME-SERVER.md` | Documento principal |
| `AGENTS.md` | Instruções para agentes de IA (regras, gotchas, fluxo) |
| `INVENTORY.md` | Hardware, containers, volumes, timers |
| `SERVICES.md` | Serviços por função/status |
| `DEPENDENCIES.md` | Mapa e ordem de dependências |
| `ARCHITECTURE-DECISIONS.md` | ADRs (contexto→decisão→consequência) |
| `SECURITY.md` | Postura de segurança e riscos residuais |
| `CHANGELOG.md` | Histórico de mudanças por etapa |
| `ARCHITECTURE.md` | Arquitetura técnica (doc original mantida) |
| `MAINTENANCE.md` | Políticas de manutenção (doc original) |

## Documentação de componentes

| Documento | Componente |
|-----------|------------|
| `monitoring/README.md` | Monitoramento, indicadores e limites |
| `stacks/lightnvr/README.md` | LightNVR (câmeras, retenção, HD) |
| `stacks/management/mikrodash/README.md` | MikroDash — gestão de RouterOS 7, segurança, DNS, backup e rollback (ADR-031) |
| `stacks/management/nasnet-panel/README.md` | Nasnet Panel — consulta RouterOS 7 read-only, proxies TLS, segurança e rollback (ADR-032) |
| `stacks/management/mikrodash/ROUTEROS-FIRST-RB.md` | MikroDash — passo a passo do primeiro RB (cadastro, RBAC, snapshot, observação de 24 h) |
| `stacks/dooria/README.md` | DoorIA — porteiro/interfone IP (SIP/Asterisk, go2rtc; homologação) |
| `stacks/dooria/GO-LIVE.md` | DoorIA — runbook de go-live (SIP do XPE, `CONDO_*`, produção, aceitação) |
| `stacks/dooria/FIELD-CHECKLIST.md` | DoorIA — roteiro de validação em campo (totem XPE, áudio, DTMF) |
| `stacks/dooria/scripts/` | DoorIA — `smoke-test.sh` (17 checagens), `preflight.sh` (prontidão de go-live), `db-snapshot.sh` (pg_dump -Fc), `restore-test.sh` (restaura o dump num Postgres descartável) e `regen-patches.sh` (regenera os patches locais) |
| `scripts/` | Scripts do host — `audit-pos-reboot.sh` (auditoria pós-reboot), `mikrodash-db-snapshot.sh` (backup online do SQLite) e `mikrodash-observe-24h.sh` (observação de 24 h, read-only) |
| `docs/services/inventory.md` | Inventário consolidado dos containers |
| `docs/services/traefik.md` | Traefik (TLS, middlewares, painel, kiosk) |
| `docs/services/homepage.md` | Homepage (painel central, kiosk) |
| `docs/services/uptime-kuma.md` | Uptime Kuma (monitoramento) |
| `docs/services/cloudreve/README.md` | Cloudreve — armazenamento em nuvem pessoal: arquitetura, operação, segurança e backup |
| `docs/network/current-network.md` | Topologia de rede real + tabela CFTV |
| `backups/README.md` | Estrutura de backups |
  | `backups/PLANO-EVOLUCAO.md` | Plano de evolução |
  | `backups/system/recovery/RECONSTRUCTION.md` | Reconstrução detalhada |
  | `backups/system/recovery/README.md` | Recuperação de sistema |
  | `host/README.md` | Estado do host versionado (kiosk + `/usr/local/sbin`) — Etapa 31.4 |
  | `config/automation/homeassistant/AUTOMATIONS.md` | Preparação de automações do HA |
  | `docs/stages/031-backup-offsite.md` | Estratégia Restic (Etapa 31) + RPO/RTO + pendência off-site + estado 31.1 |
  | `docs/stages/031.5-lightnvr-db-backup.md` | Snapshot consistente do LightNVR DB + automação (Etapa 31.5) + orquestração/self-heal (§13–§15, Etapa 31.6) + **endurecimento da validação do snapshot consumido** (§16, Etapa 31.7) |

## Relatórios das etapas

Em `/opt/reports/` (`etapa-NN-*.txt`). O mais recente resume cada área.
`health-current.txt` traz a última verificação de saúde.

## Legenda de status

**ATIVO** · **CONFIGURADO** · **TESTADO** · **PLANEJADO** · **PENDENTE** ·
**NÃO IMPLEMENTADO**. Nada planejado deve ser lido como instalado.

## Pendências conhecidas

- **A1** backup off-site (3-2-1 incompleto) — ALTO.
- **A2** SSH apenas com senha — ALTO. **PENDENTE**: `PasswordAuthentication yes` em LAN/VPN via `Match Address` blocks; falta a chave pública do cliente e desativar a senha (ADR-020; ver `SECURITY.md`).
- **M1** dashboard Traefik — RESOLVIDO (BasicAuth `traefik-auth`).
- **M2/cap_drop** — RESOLVIDOS (AdGuard Home/LightNVR por digest; `cap_drop: ALL`
  em todos os containers).
- Rotação da credencial RTSP (exposta em relatórios da Etapa 11; **re-auditoria
  A1 rev.2 em 2026-10-07** encontrou 12 credenciais ainda vivas em 6 relatórios
  → redigidas, 0 restantes; **rotação pendente — M4**).
- Na migração para o AdGuard Home, conferir a reserva DHCP e o DNS do RouterOS.
- **MikroDash** implantado em 2026-11-13; três RBs gerenciados (leitura +
  escrita): `RB-Sevila` (hEX PoE, ativo), `RB-Anjo` e `RB-SFO-Enlace`
  (RB3011UiAS, secundários desde 2026-11-17). Observação de 24 h **OK** com 1
  RB (288 amostras, 0 erros); `read_only`/non-root e restore funcional
  validados (2026-11-15); `write` validado nos três RBs em 2026-11-18, sem
  `ftp`/`reboot`/`policy`/`sensitive`.
- **Nasnet Panel** implantado em 2026-11-17 em modo read-only (ADR-032);
  mesmos 3 RBs, proxies socat TLS e allowlist de LAN/VPN. Sem login próprio;
  cache SQLite excluído do restic. Teste de escrita rejeitado pelo RouterOS.
- Sem dispositivos ESPHome reais.
- **Validar o drop-in do Docker** (`10-lightnvr-mount.conf`) — **RESOLVIDO em
  2026-10-05**: reboot executado, Docker subiu 8,7 s **depois** do mount e o
  relatório `/opt/reports/postboot-9b7849de.txt` deu OK. A checagem agora é
  automática a cada boot (`postboot-validate.service`).
- Canal externo de alertas (Telegram/SMTP) — sem credenciais.
- **Snapshot consistente do `lightnvr.db`** — **RESOLVIDO (Etapa 31.5)** —
  implementado e comprovado (integrity + restore ensaiado). Ver
  `docs/stages/031.5-lightnvr-db-backup.md`.
- **Instalação do estado do host (`host/`) em máquina nova** — versionado
  (fechou as lacunas kiosk/`/usr/local/sbin` da 31.3), mas o procedimento de
  instalação **NÃO foi testado** (🟡).
- Descoberta ONVIF periódica **quebrada upstream** no LightNVR (0.42.9 e ainda
  logando erro no start da 0.48.2) — usar o botão "Discover" da UI.
- Folga do HD do NVR **resolvida em 2026-10-05**: retenção de 3 → 2 dias levou o
  disco de 78% para **55%** (392 GB livres). Ressalva: ~105 arquivos órfãos
  (1,9 GB) sem linha no banco, que o reaper não recupera — monitorar.

## Manutenção da documentação

- Toda mudança de infraestrutura: atualizar `CHANGELOG.md` + o doc afetado.
- Nunca incluir senhas, chaves ou tokens.
- Manter este índice coerente com os arquivos existentes.
