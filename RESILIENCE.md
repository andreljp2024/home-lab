# Resiliência e pontos únicos de falha — Home Server `homelab` (Etapa 24)

Avaliação baseada nos testes controlados de 2026-10-02. Sem inventar
redundância que não existe. Legenda: **SPOF** (ponto único de falha),
**MITIGADO**, **NÃO MITIGADO**, **ACEITÁVEL**, **PENDENTE**.

## 1. Pontos únicos de falha

### Infraestrutura

| Item | Classificação | Observação |
|------|---------------|------------|
| SSD de sistema (LUKS+LVM; KEEPDATA 120 GB) | SPOF / NÃO MITIGADO | Sem espelhamento; backup cobre dados, não o hardware |
| HD do NVR (ext4, UUID `204f585b-…`) | SPOF / NÃO MITIGADO | Gravações sem redundância; SMART saudável (35 °C, 0 realocados) |
| Notebook (host) | SPOF / NÃO MITIGADO | Peça única, sem cluster |
| Fonte de alimentação | SPOF / NÃO MITIGADO | Sem nobreak/UPS |
| Memória RAM (7,6 GiB) | SPOF / NÃO MITIGADO | Sem ECC confirmado |
| Rede (NIC `enp6s0` + switch + DHCP) | SPOF / NÃO MITIGADO | Uma interface física; sem link redundante |
| RouterOS (roteador/gateway) | SPOF / NÃO MITIGADO | Fora do escopo do projeto; não alterado |

### Software

| Item | Classificação | Observação |
|------|---------------|------------|
| Docker (daemon) | MITIGADO | `restart: unless-stopped`; daemon reinicia em ~8 s; `live-restore` no daemon.json |
| AdGuard Home | PENDENTE | Instância única; DNS local sem 2º resolvedor |
| Traefik (80/443) | MITIGADO | Container `healthy`; reinicia com o daemon; socket read-only |
| VPN | ACEITÁVEL | ZeroTier 1.16.2 (`10.87.66.73/24`); overlay privado, sem WAN (ADR-030) |
| Home Assistant | MITIGADO | `.storage` + DB preservados no restart; backup dedicado |
| LightNVR | MITIGADO | Guard do HDD; restart ~7 s; config com backup |
| Mosquitto | MITIGADO | `persistence true`; HA reconecta sozinho |
| ESPHome | ACEITÁVEL | Sem dispositivo real; restart ~7 s |

### Dados

| Item | Classificação | Observação |
|------|---------------|------------|
| Configurações (`/opt/docker/{stacks,config,configs}`) | MITIGADO | Backup `system/` + por serviço |
| Banco do Home Assistant (SQLite) | MITIGADO | Snapshot consistente no backup |
| Gravações do LightNVR | NÃO MITIGADO | Sem cópia; retenção 3 dias |
| Backups | SPOF / NÃO MITIGADO | Todos no SSD local; **sem cópia off-site (A1)** |
| Secrets (`/opt/docker/secrets`, 600/700) | MITIGADO | Incluídos no backup; mesmo disco |

## 2. Métricas antes × depois do reboot (§23)

| Métrica | Antes (22:15) | Depois (22:20) |
|---------|---------------|----------------|
| Uptime | 1 h 24 min | 3 min (boot 22:16:27) |
| Load (1/5/15) | 4,07 / 3,16 / 2,81 | 2,96 / 1,42 / 0,57 |
| RAM usada | 2,1 GiB | 2,0 GiB |
| Swap usado | 256 KiB | 0 |
| SSD `/` | 8,6 G / 9% | 8,6 G / 9% |
| HDD `/opt/lightnvr-recordings` | 44 G / 6% | 45 G / 6% |
| Docker | active, 8/8 healthy *(na data do teste; hoje 19/19 — 15 base + 4 DoorIA)* | active, 8/8 healthy *(na data do teste; hoje 19/19 — 15 base + 4 DoorIA)* |
| Containers | 6 | 6 |
| Unidades falhas | 0 | 0 |
| IP / gateway | 192.168.18.254 / .1 | idênticos |
| DNS (externo + local) | OK | OK |
| LightNVR — câmeras gravando | 6 | 6 |
| Gravações (mp4 no HDD) | 1791 | 1815 |
| Erros de gravação | erros `MP4Writer` pré-existentes (desde 16:40), intermitentes | idênticos; arquivos válidos |
| SMART HD | PASSED, 0 realocados | PASSED, 35 °C, 0 realocados |
| Backups | válidos (sha256+tar) | válidos |

## 3. Recomendações (não implementadas nesta etapa)

Prioridade alta:
1. **A1** — backup off-site cifrado (ex.: `restic`/`borg`/`age`+`rclone`) de `/opt/docker/backups`. **[PENDENTE]**
2. **A2/F-01** — chaves Ed25519 de `root` e `andreljp` instaladas/validadas em 2026-12-28, mas a senha SSH foi reabilitada e compartilhada em 2026-12-29 (ADR-037 revertida). Reendurecer: separar senhas, `chage -M 90`, `PermitRootLogin prohibit-password` e depois `PasswordAuthentication no` (ver auditoria 2026-12-29).
3. Trocar a senha padrão `admin/admin` do painel do LightNVR. **[FEITO 2026-10-03 — painel trocado; RTSP/câmeras M4 pendente]**
4. Fixar imagens por digest. **[FEITO 2026-10-03: LightNVR; 2026-12-15: AdGuard Home]**

Prioridade média:
5. BasicAuth no dashboard do Traefik (M1) e `cap_drop` nos containers. **[FEITO 2026-10-03]**
6. Rotação do log do LightNVR (`lightnvr.log` ~16 MB) e dos volumes órfãos.
7. Considerar um 2º resolvedor DNS (AdGuard Home secundário) e nobreak.

## 4. Conclusão

O servidor **recupera de falhas de software e reinício** de forma
confiável e majoritariamente automática (Docker, containers, HDD, DNS,
Traefik, HA, MQTT, LightNVR). Os pontos únicos de falha são
**físicos** (SSD, HD, host, energia, rede) e a **ausência de backup
off-site** — nenhum deles causa perda silenciosa de gravações no SSD
(o guard cobre isso) nem recuperação dependente de procedimento
desconhecido (documentada em `RECOVERY.md`).
