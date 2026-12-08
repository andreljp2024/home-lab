# Checklist de Incidente

Procedimento genérico de resposta a incidentes. Ordem: conter → diagnosticar
→ recuperar → registrar. Nunca fazer alterações destrutivas às cegas.

## 1. Registro inicial

- [ ] Hora do início e do primeiro aviso.
- [ ] O que está indisponível (DNS, NVR, HA, acesso, disco, energia).
- [ ] Quem foi afetado.
- [ ] O que mudou nas últimas horas (reboot, update, energia, rede).
- [ ] NÃO registrar senhas/chaves nos relatórios.

## 2. Triagem rápida

- [ ] `docker ps --format '{{.Names}}\t{{.Status}}'` — 19/19 esperado (15 base + 4 DoorIA).
- [ ] `systemctl --failed`.
- [ ] `uptime`; `free -h`; `df -h / /opt/lightnvr-recordings`.
- [ ] `findmnt /opt/lightnvr-recordings` — HDD montado?
- [ ] `tail -n 40 /opt/docker/data/monitoring/logs/alerts.log`.
- [ ] `dig @127.0.0.1 ha.home.arpa +short` — DNS local (Pi-hole via loopback).
- [ ] `ping -c2 192.168.18.1` — gateway.
- [ ] `journalctl -p err -b | tail -n 50`.

## 3. Prioridade por serviço

1. **Rede/energia/HDD** — sem isso, nada importa.
2. **LightNVR/HDD** — vigilância contínua é o serviço crítico.
3. **DNS/Traefik** — acesso aos demais.
4. **Home Assistant** — automação (não bloqueia o NVR).
5. **MQTT/ESPHome** — menor impacto.

## 4. Contenção

- [ ] Isolar a causa (container/serviço/rede/disco) sem derrubar o resto.
- [ ] Evitar `prune`, `rm -rf`, formatação e `full-upgrade` durante o incidente.
- [ ] Preservar evidências: copiar logs relevantes antes de reiniciar.

## 5. Recuperação (conforme o caso)

- [ ] Container parado → `docker restart <container>`.
- [ ] Docker parado → `systemctl restart docker` (Etapa 24: containers
      preservados pelo containerd).
- [ ] HDD não montado → seguir `RECOVERY.md` (montar por UUID, sem `-L`).
- [ ] Servidor reiniciado → `REBOOT-CHECKLIST.md`.
- [ ] Backup/config corrompida → `RECOVERY.md` §10/§11.
- [ ] Rebuild total → `REBUILD.md`.

## 6. Verificação e encerramento

- [ ] 19/19 containers `healthy` (15 base + 4 DoorIA); HDD montado; DNS resolvendo.
- [ ] LightNVR gravando novamente (segmento novo em minutos).
- [ ] `alerts.log` com `[RECOVERED]`; estado normal no `health-current.txt`.
- [ ] Espaço em disco voltou ao esperado.
- [ ] Causa raiz identificada (ou hipótese registrada).

## 7. Pós-incidente

- [ ] Registrar no `CHANGELOG.md` (data, causa, ações, duração).
- [ ] Abrir pendência se houver correção estrutural (ex.: rotação de
      credencial, ajuste de retenção, aumento de disco).
- [ ] Atualizar `RUNBOOK.md`/`RECOVERY.md` se o procedimento mudou.

## Contatos/limites

- Acesso remoto: LAN + VPN overlay ZeroTier privada (`10.87.66.0/24`, ADR-030).
- Trimestre de recuperação de desastre: console físico.
- Folha de rotas completa: `HOME-SERVER.md` §23.
