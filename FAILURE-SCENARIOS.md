# Cenários de falha — Home Server `homelab` (Etapa 24)

Matriz preenchida **somente com evidências reais** dos testes da Etapa 24
(2026-10-02). Comandos de recuperação em `/opt/docker/RECOVERY.md`.

## Matriz

| Falha                     | Detecção | Recuperação | Dados preservados | Testado |
|---------------------------|----------|-------------|-------------------|---------|
| Container parado          | `container_esphome`/`service_esphome` CRITICAL via health-check (timer 5 min) | `docker start` (automático se `restart: unless-stopped`) | Sim | Sim — ESPHome CRIT→RECOVERED em ~35 s |
| Docker reiniciado         | Saude do daemon; alertas de container | Daemon volta em ~8 s; containers preservados pelo containerd | Sim | Sim |
| Servidor reiniciado       | `system_reboot` WARNING (novo `boot_id`) | `restart: unless-stopped` sobe 18/18 (14 base + 4 DoorIA) | Sim | Sim — boot ~36 s, completo em ~2–3 min |
| DNS indisponível          | Serviço `pihole`; consultas falham | `docker restart pihole`; conferir 53/tcp+udp | Sim (config) | Sim (verificado funcional pós-reboot) |
| Traefik indisponível      | Container `traefik` unhealthy / rotas 502 | `docker restart traefik` | Sim | Sim (rotas 200/302/401) |
| LightNVR reiniciado       | `container_lightnvr`, `service_lightnvr`, `nvr_cam_*` | `docker restart lightnvr` (~7 s) | Sim | Sim — +9 arquivos em 75 s, no HDD |
| HDD indisponível          | `nvr_cam_*` sem novos arquivos; guard CRITICO | Guard **para** o LightNVR; remonta pelo UUID e reinicia | Sim (nada gravado no SSD) | Sim — lógica + logs + sandbox (sem desmontar produção) |
| Backup restaurado         | — (procedimento) | Extrair tar, validar checksum, restaurar | Sim | Sim — config Mosquitto idêntica + broker iniciou |
| Home Assistant reiniciado | Container HA unhealthy | `docker restart homeassistant` (~16 s) | Sim (`.storage` intacto) | Sim |
| MQTT reiniciado           | Container `mosquitto` unhealthy | `docker restart mosquitto`; HA reconecta | Sim (persistência ativa) | Sim — pub/sub OK, HA reconectado |
| Rede reiniciada           | `network_default_route` CRITICAL (com debounce) | DHCP renova `enp6s0`; rota default volta | Sim | Verificado pós-reboot (IP/gw/DNS) |

## Detalhes de detecção

- Motor: `/opt/docker/monitoring/alert-engine.sh` (timer `homelab-health.timer`, 5 min).
- Estados: `NORMAL → WARNING → CRITICAL → RECOVERED`; deduplicação e cooldown (900 s).
- Suite de validação: `/opt/docker/monitoring/test-alerts.sh` → **8 PASS / 0 FAIL**.
- Guard do HDD: `lightnvr-storage-guard.timer` (2 min).

## Cenários NÃO testados (e por quê)

| Cenário | Motivo |
|---------|--------|
| Desmontar o HDD em produção | §16 da Etapa 24 proíbe; validado por sandbox com `docker` falso |
| Falha física de SSD/HDD/fonte/memória | §3 proíbe provocar falhas físicas |
| Restauração completa do servidor | §17/§29 — apenas procedimento documentado |
| VPN | Não instalada |
| Corrupção real de arquivos | §3 proíbe |
