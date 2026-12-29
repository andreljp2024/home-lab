# Arquitetura — Home Server `homelab`

Atualizado: 2026-11-13

## Princípios

1. **Docker em tudo.** Nenhum serviço instalado nativamente no Debian.
2. **SSD para estado, HD externo para gravações.** O banco, a configuração
   e os logs ficam no SSD; somente vídeo gravado vai para o HD externo
   (montado por UUID, nunca por `/dev/sdX`).
3. **Bind mounts explícitos.** Nenhum volume anônimo.
4. **Credenciais fora do compose.** Ficam em `/opt/docker/secrets/`.
5. **LAN apenas.** Nenhuma exposição à Internet.

## Diagrama

```
                      LAN 192.168.18.0/24
                              │
                    ┌─────────┴─────────┐
                    │   homelab        │
                    │   192.168.18.254 │
                    └─────────┬─────────┘
                              │
                  ┌───────────┴────────────┐
                  │      Traefik           │
                  │  (entrypoint da LAN)   │
                  └───┬────────┬────────┬──┘
                      │        │        │
              ┌───────┘        │        └────────┐
              ▼                ▼                 ▼
       ┌──────────────┐  ┌─────────────┐  ┌──────────────┐
       │ Home Assistant│  │   LightNVR  │  │ AdGuard Home │
       │ ha.home.arpa │  │nvr.home.arpa│  │adguard.home. │
       │              │  │             │  │    arpa      │
       │   porta 8123 │  │  porta 8080 │  │  porta 53    │
       │  (interna)   │  │  (interna)  │  │   (interna)  │
       └──────┬───────┘  └──────┬──────┘  └──────────────┘
               │                 │
               │            ┌────┴─────┐
        ┌──────┴──────┐     │  HD externo│
        │   / (SSD)   │     │  ext4 1TB │
        │  config, DB │     │ gravações │
        │  histórico  │     └──────────┘
        └──────┬──────┘
               │  rede Docker "automation" (172.19.0.0/16)
               │  1883/TCP — sem porta publicada, sem Traefik
               ▼
       ┌──────────────────┐
       │    Mosquitto     │
       │ broker MQTT      │──▶ /opt/docker/data/automation/mosquitto/data
       │ eclipse-mosquitto│    (mosquitto.db: retidos persistentes)
       │ 2.1.2-alpine     │
       └──────────────────┘

  ESPHome Device Builder (esphome.home.arpa, porta 6052 interna)
  entra pelo Traefik na rede "proxy"; sem dispositivos físicos ainda.
  O MQTT não é usado por ESPHome: a via é a API nativa do ESP.

  MikroDash (mikrodash.home.arpa, porta 3081 interna) entra pelo Traefik
  na rede "proxy" e guarda inventário/métricas de RouterOS 7 em SQLite local.
  Sem porta publicada, sem WAN e sem o agente UDP 13231 exposto.

  Nasnet Panel (nasnet.home.arpa, porta 8080 interna) também entra pelo
  Traefik na rede "proxy", mas lê os RBs por 3 proxies socat na rede isolada
  "nasnet-routers" (8728 local -> API-SSL 8729). É read-only, sem login
  próprio (Basic Auth com usuário RouterOS `nasnet`) e sem portas publicadas.
```

Nenhuma porta de serviço é publicada no host. Todo acesso externo
passa pelo Traefik; os containers só se enxergam pela rede `proxy` —
exceto o par Home Assistant ↔ Mosquitto, que usa a rede `automation`.

O MQTT **não** atravessa o Traefik e **não** tem host público: é protocolo
de máquina para máquina, não interface web. Misturá-lo na rede `proxy`
exporia o broker ao mesmo caminho que serve a web.

## Persistência

| Serviço | Configuração | Dados | Gravação |
|---|---|---|---|
| Traefik | `/opt/docker/stacks/traefik` | — | — |
| AdGuard Home | `/opt/docker/stacks/adguard` | `/opt/docker/data/adguard` | — |
| LightNVR | `/opt/docker/data/lightnvr/etc-lightnvr` | `.../var-lib` | `/opt/lightnvr-recordings` |
| Home Assistant | `/opt/docker/config/automation/homeassistant` | `/opt/docker/data/automation/homeassistant` | — |
| Mosquitto | `/opt/docker/config/automation/mosquitto` | `/opt/docker/data/automation/mosquitto/data` | — |
| ESPHome | `compose.yml` (stack) | `/opt/docker/data/automation/esphome` (`/config`) | — |
| MikroDash | `stacks/management/mikrodash` | `/opt/docker/data/management/mikrodash` (`/data`) | — |
| Nasnet Panel | `stacks/management/nasnet-panel` | `/opt/docker/data/management/nasnet-panel` (`/data`, cache) | — |

## Decisões e suas justificativas

**Home Assistant em bridge, não `host`.** A etapa adverte contra
`network_mode: host` por conveniência. Integrações que dependem de
mDNS/SSDP podem não funcionar em bridge — isso será testado e documentado
antes de qualquer mudança. Registre o resultado em vez de assumir.

**Banco padrão do Home Assistant (SQLite).** O servidor tem 4 threads e
7,6 GiB. PostgreSQL ou MariaDB só se houver necessidade real de volume
de histórico, retenção ou desempenho — não por preferência arquitetural.

**Mosquitto em rede própria, fora do `proxy`.** A etapa 14 proíbe
colocá-lo no `proxy` só porque o Traefik existe: o MQTT não é web e não
passa por proxy reverso. Uma rede `automation` dedicada mantém o broker
alcançável pelo Home Assistant sem ampliar a superfície do proxy, e permite
que devices futuros falem MQTT sem tocar no caminho da web.

**ACL restritiva, com leitura ampla deliberada.** Escrita só nos prefixos
`homeassistant/#`, `telemetry/#`, `sensor/#` e `device/#`; leitura em `#`
porque o Home Assistant assina `#` por padrão para autodetectar entidades
— sem isso ele loga `not authorised` continuamente. Negações foram
verificadas com QoS 1 e conferência de entrega, já que QoS 0 é
"fire-and-forget" e falha em silêncio.

**Sem `latest` no Mosquitto.** A etapa exige versão estável confirmada;
a tag fica em `2.1.2-alpine`.

**ESPHome em bridge, com `/config` (não `/esphome`).** Nesta imagem o
pacote Python `esphome` é um install editável cujo código-fonte é
`/esphome`. Bind mount ali esconderia a árvore de código e o container
subiria com `ModuleNotFoundError`. A persistência correta é `/config`.
Bridge (não `host`) porque a etapa proíbe host network por conveniência;
a descoberta mDNS pode não atravessar a bridge e isso será registrado.

**ESPHome com autenticação em duas camadas.** O Device Builder não tem
auth ativa por padrão (`Dashboard is running WITHOUT AUTHENTICATION`) e
qualquer container da rede `proxy` poderia gerenciá-lo. Por isso há
basicAuth no Traefik **e** `ESPHOME_USERNAME`/`ESPHOME_PASSWORD` no
container — defesa em profundidade para a API administrativa.

**Retenção do NVR limitada por disco.** 6 câmeras × 39,4 GB/dia
consomem 866 GB em ~3,7 dias. A retenção configurada é de 3 dias.
O servidor não é o gargalo; o bitrate da câmera é.

## Rede

- `proxy`: rede externa compartilhada por Traefik, AdGuard Home, LightNVR e
  Home Assistant. Containers se resolvem por nome.
- `automation`: rede externa compartilhada por Home Assistant e Mosquitto
  (Etapa 14). MQTT circula apenas aqui; 1883 não é publicado no host.
- ESPHome usa apenas `proxy` (Etapa 15): o painel é web e passa pelo
  Traefik, na porta interna 6052. Não entra na rede `automation`.
- Nenhum serviço exposto na LAN diretamente — apenas via Traefik.
- DNS local via AdGuard Home (53). Nomes `*.home.arpa` → `192.168.18.254`.
- `/etc/resolv.conf` do host não é alterado; aponta para o DNS público do
  AdGuard. Os nomes locais são resolvidos pelos clientes configurados
  para `192.168.18.254`.
- Firewall do host (Etapa 16): `INPUT` DROP com allow de LAN para
  `22/53/80/443`; `DOCKER-USER` bloqueia conexões novas de fora da LAN,
  preservando o tráfego de saída dos containers. Aplicado por
  `homelab-firewall.service` após o Docker. Ver
  `/opt/reports/etapa-16-hardening.txt`.

## Monitoramento e alertas (Etapas 18/20)

- Separação de responsabilidades: **detecção** (`health-check.sh`) emite condições
  estruturadas (`active-conditions.tsv`); **decisão/notificação** (`alert-engine.sh`)
  aplica máquina de estados (NORMAL/WARNING/CRITICAL/RECOVERED), deduplicação,
  cooldown e registro.
- Zero containers adicionais: scripts + systemd timer + journald + arquivos de estado.
- Estado por alerta em `/opt/docker/data/monitoring/state/<key>.state`; eventos em
  `logs/events.jsonl` (máquina) e `logs/alerts.log` (humano).
- Canal externo opcional (Telegram/webhook/e-mail) via segredo 600; padrão é local.
- Alerta de armazenamento do NVR independe do Home Assistant (evita dependência
  circular) e distingue "montado" de "diretório existente no SSD".

## Automação residencial (Etapa 22)

- O Home Assistant é a camada de automação (o "cérebro"), mas **nesta etapa não
  há dispositivos reais** — só entidades virtuais (`sun`, `backup`, `person`) e
  a integração MQTT conectada ao broker. Nenhuma automação, cena, script ou
  helper foi criada.
- Motivo registrado: a Etapa 21 deixou riscos **ALTOS** pendentes (A1 backup
  off-site, A2 SSH sem chave); a §1 da Etapa 22 determina limitar a etapa à
  preparação/documentação enquanto isso não for resolvido. Ver
  `/opt/docker/config/automation/homeassistant/AUTOMATIONS.md`.
- Regra permanente: a automação **nunca desliga** infraestrutura (Home Server,
  RouterOS, switch, HD/LightNVR, AdGuard Home, MQTT). Lista de protegidos documentada
  em `/opt/docker/config/automation/homeassistant/AUTOMATIONS.md`.
- Notificações de infraestrutura continuam na Etapa 20, fora do HA (evita
  dependência circular com o AdGuard Home/HA).

## LightNVR — consolidação operacional (Etapa 23)

- **Fluxo:** câmera → RTSP/TCP → go2rtc → LightNVR → gravação MP4 no **HD 1 TB**
  (UUID `204f585b-…`, ext4, montado em `/opt/lightnvr-recordings`). SSD fica só
  com sistema/Docker/config/DB; gravações nunca no SSD.
- **Câmeras:** 6 ativas 1080p30 H.264 (~4,03 Mbps cada). Só `cam-01` tem áudio
  (transcode leve por `ffmpeg:...#audio=aac`); **sem transcoding de vídeo**.
  Hardware acceleration (`/dev/dri` existe) permanece **desligada** — CPU não é o
  gargalo. Ver `stacks/lightnvr/README.md`.
- **Retenção:** 3 dias (per-stream e global), `auto_delete_oldest=true`; o próprio
  LightNVR gerencia remoção/disk-pressure (sem script externo de limpeza).
- **Proteção do SSD (§7):** `lightnvr-storage-guard.timer` (2 min) para o container
  se o HD estiver desmontado e o reinicia quando o HD volta.
- **Montagem por UUID** no fstab com `nofail`; unidade systemd
  `opt-lightnvr-recordings.mount`.
- **Acesso:** `nvr.home.arpa` via Traefik (rede `proxy`); nenhuma porta publicada no
  host; RTSP/ONVIF só na LAN; sem exposição WAN.
- **Monitoramento (Etapa 18/20):** montagem, UUID, fstype, escrita, uso, SMART do
  HD e **frescor de gravação por câmera** (`nvr_cam_<nome>`).

## Limites conhecidos

1. LightNVR: senha alterada de `admin/admin` (2026-10-03) para a credencial
   padronizada; a rotação RTSP das câmeras (M4) segue pendente.
2. LightNVR: imagem oficial `ghcr.io/opensensor/lightnvr` fixada por digest
   (0.48.2 em 2026-10-03, upgrade do fork `caubequay00` 0.34.5; **0.52.0**
   desde 2026-12-26) — não usa `latest`.
3. Câmeras `.12` e `.14` sofreram lockout de autenticação — ver
   `/opt/reports/etapa-12-lightnvr-capacidade.txt`.
4. RouterOS: DHCP/DNS local ainda não configurados (etapas 07/08
   ficaram apenas com preparação documentada).
5. VPN overlay **ZeroTier** ativa (`10.87.66.73/24`, ADR-030); sem
   exposição WAN direta.
6. ESPHome: sem hardware ESP físico confirmado — painel validado, mas
   nenhum firmware compilado, nenhum `/dev/ttyUSB*` mapeado e nenhuma
   integração de dispositivo feita. Descoberta mDNS em bridge ainda não
   testada contra dispositivo real.
7. DNS: o AdGuard Home é configurado pela UI/API; os rewrites ficam em
   `data/adguard/conf/AdGuardHome.yaml`. Alterações de DNS devem ser
   revalidadas com `dig @192.168.18.254`.
8. SSH (atualizado 2026-12-29): chaves Ed25519 de `root` e `andreljp`
   instaladas, mas `PermitRootLogin yes` e `PasswordAuthentication yes`
   reabilitados por solicitação do administrador (ADR-037 revertida; F-01
   reaberto; credencial compartilhada). Plano de reendurecimento na auditoria
   2026-12-29.
9. Traefik monta o Docker socket — superfície crítica; avaliar socket-proxy.
10. Home Assistant: sem dispositivos reais (Tuya/ESPHome/luzes/tomadas/sensores).
    Automações dependem de hardware ainda inexistente — ver
    `/opt/docker/config/automation/homeassistant/AUTOMATIONS.md`.