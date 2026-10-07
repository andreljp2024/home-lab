# Decisões de Arquitetura (ADR)

Registro das decisões reais tomadas nas etapas. Formato:
contexto → decisão → consequência. Status: Aceita · Aceita (pendência) ·
Descartada · Adiada.

## ADR-001 — Containers com Docker (sem VMs)

- Contexto: um único notebook de baixa capacidade; necessidade de isolar
  serviços sem overhead de hipervisor.
- Decisão: usar Docker (overlay2, cgroup v2) em vez de Proxmox/VMs/LXC.
- Consequência: leve e simples; sem isolamento forte por VM. Grupo
  `docker` = root (usuário comum não usa). **Aceita.**

## ADR-002 — Traefik como borda

- Contexto: vários serviços HTTP internos; necessidade de TLS e nomes.
  - Decisão: Traefik v3.7 como reverse proxy com provider Docker + file.
- Consequência: hostnames `.home.arpa`/`.homelab.local`; socket montado
  **read-only**; sem exposição WAN. Dashboard protegido por BasicAuth
  (`traefik-auth`, desde 2026-10-03). **Aceita.**

## ADR-003 — Pi-hole como DNS local

- Contexto: DNS local coerente com nomes internos e bloqueio de anúncios.
- Decisão: Pi-hole na LAN, porta 53, registros `custom.list`.
- Consequência: RouterOS deve apontar DNS para `.254` (pendente);
  imagem fixada por digest. **Aceita.**

## ADR-004 — LightNVR como NVR

- Contexto: CFTV contínuo local, sem nuvem, gravação em RTSP.
- Decisão: LightNVR (`ghcr.io/opensensor/lightnvr`, oficial; atualizado de
  `caubequay00` 0.34.5 para 0.42.9 em 2026-10-03) com 6 câmeras 1080p30 H.264.
- Consequência: baixo CPU (sem transcode); digest fixado; lockout de câmera
  exige probe antes de religar. **Aceita.**

## ADR-005 — HDD dedicado para gravações

- Contexto: SSD de sistema pequeno (~112 GB) não comporta gravações.
- Decisão: HDD de 1 TB, ext4 `LIGHTNVR-REC`, montado **por UUID** e
  bind-mount em `/opt/lightnvr-recordings`.
- Consequência: isolamento sistema/dados; sem redundância; exige guard de
  montagem. **Aceita.**

## ADR-006 — Home Assistant para automação

- Contexto: camada de automação local; integração MQTT/ESPHome.
- Decisão: HA 2026.9.4 em Docker, integrações mínimas.
- Consequência: preparado mas sem automações reais; **não** é dependência
  do NVR. **Aceita (pendência de uso).**

## ADR-007 — Mosquitto como broker MQTT

- Contexto: comunicação interna HA ↔ dispositivos/sensores.
- Decisão: Eclipse Mosquitto 2.1.2, autenticação + ACL, porta só na rede
  Docker.
- Consequência: segmentação; senha gerenciada em arquivo 600.
  **Aceita.**

## ADR-008 — nftables (não UFW)

- Contexto: controle fino de INPUT e segmentação Docker.
- Decisão: nftables, policy drop, permitir somente LAN 22/53/80/443.
- Consequência: nenhuma porta WAN; edição requer cuidado. **Aceita.**

## ADR-009 — Sem stack de observabilidade pesada

- Contexto: hardware limitado; evitar consumo de recursos.
- Decisão: monitoramento próprio (scripts + timers + alertas), sem
  Grafana/Prometheus/InfluxDB/Loki.
- Consequência: baixo overhead; sem dashboards históricos. **Aceita.**

## ADR-010 — Sem VPN por ora

- Contexto: acesso remoto não é requisito imediato.
- Decisão: não instalar VPN; acesso apenas LAN.
- Consequência: sem exposição WAN; acesso remoto pendente. **Adiada.**

## ADR-011 — Alertas local-only

- Contexto: canal externo exigiria credenciais/serviços.
- Decisão: manter notificação local; canal externo opcional futuro.
- Consequência: sem alerta fora da rede. **Aceita (pendência).**

## ADR-012 — Retenção de gravação de 3 dias

- Contexto: 6 câmeras ~236 GB/dia em HDD de 1 TB.
- Decisão: `retention_days = 3` (global e por stream).
- Consequência: ~708 GB de gravações; margem de segurança. **Aceita.**

## ADR-013 — TLS local autoassinado

- Contexto: domínios internos não têm certificado público.
- Decisão: certificado local self-signed, TLS ≥ 1.2, SNI strict.
- Consequência: aviso de confiança no navegador; Let's Encrypt só com
  domínio público real. **Aceita.**

## ADR-014 — Sem transcodificação de vídeo

- Contexto: CPU antiga (i3 M380) sem GPU.
- Decisão: gravar H.264 direto (`copy`), sem transcode.
- Consequência: baixo uso de CPU; limita diversidade de codecs.
  **Aceita.**

## ADR-015 — Guard de armazenamento do NVR

- Contexto: risco de gravar no SSD se o HDD desmontar.
- Decisão: `lightnvr-storage-guard` a cada 2 min: para o LightNVR se o HDD
  não estiver montado.
- Consequência: evita encher o SSD; requer operação para religar após
  corrigir. **Aceita.**

## ADR-016 — Homepage como painel central

- Contexto: vários serviços internos com URLs distintas; necessidade de uma
  interface operacional única, leve e sem nova stack de observabilidade.
- Decisão: `gethomepage/homepage` v2.4.0 (imagem oficial fixada, sem
  `:latest`), rede `proxy`, acesso por `home.home.arpa` via Traefik com
  BasicAuth na borda; integração Docker com o socket montado **somente
  leitura**; `cap_drop: ALL` + `group_add` no GID do grupo docker do host.
- Consequência: acesso rápido e status dos containers sem duplicar o
  monitoramento das Etapas 18/20; o socket ro expõe metadados dos containers
  à aplicação (inclusive variáveis de ambiente) — risco aceito e
  documentado, mitigado por `:ro`, LAN + TLS + BasicAuth; sem auth própria,
  então a proteção é feita na borda. **Aceita.**

## ADR-017 — Uptime Kuma com monitores pela rede `proxy`

- Contexto: necessidade de uma visão visual de disponibilidade (UP/DOWN,
  latência, histórico) sem duplicar o monitoramento local (Etapa 18/20) nem
  instalar stack pesada (Prometheus/Grafana proibidos). O firewall do host
  bloqueia, por política, o tráfego da ponte Docker (`172.18.0.0/16`) às
  portas publicadas, e o Traefik usa `sniStrict` (rejeita SNI divergente).
- Decisão: `louislam/uptime-kuma:2.5.5` (fixada, sem `:latest`), rede
  `proxy`, acesso apenas via `uptime.home.arpa` (Traefik, TLS interno);
  auth própria (2FA desativado em 2026-10-03 a pedido do operador);
  `cap_drop: ALL`, `no-new-privileges`; **sem
  docker.sock**. Os monitores falam **direto com os containers** na rede
  `proxy` (ex.: `http://homepage:3000`, `http://lightnvr:8080`, TCP
  `traefik:443`) e o DNS é testado contra o container `pihole`. Não foi
  montado ping (exigiria `CAP_NET_RAW`) nem monitor do host (coberto pela
  Etapa 18).
- Consequência: nenhuma alteração de firewall, de Traefik ou do Pi-hole;
  sem dependência circular de DNS (§14); download/rota via Traefik
  preservado. Limitação: os monitores validam o processo de cada serviço,
  não o caminho TLS/roteamento externo — este continua coberto pelo
  health-check da Etapa 18. Canal de notificação fica pendente (sem
  credenciais, §20). **Aceita.**

## ADR-018 — Console local com Fluxbox + Chromium (sem desktop pesado)

- Contexto: necessidade de um console físico único para acompanhar o Home
  Lab a partir do próprio notebook, sem instalar desktop completo nem nova
  stack de observabilidade, respeitando o hardware de 2010 e a decisão de
  baixo overhead.
- Decisão: X.Org + **Fluxbox** (WM mínimo) + **Chromium** em modo quiosque
  apontando para o Homepage (`https://home.home.arpa`); **sem** display
  manager (**autologin** na `tty1` → `startx`); launcher com backoff e
  software rendering (`--disable-gpu`, pois a GPU Intel Ironlake não
  inicializa EGL/ANGLE). Suspensão e hibernação desabilitadas (host sempre
  ativo). Confiança TLS do Chromium ancorada por **SPKI**
  (`--ignore-certificate-errors-spki-list`) porque o Chromium rejeita o
  curinga `*.home.arpa` (`ERR_CERT_COMMON_NAME_INVALID`), **sem** desativar
  a verificação de certificado de forma genérica e **sem** alterar o
  Traefik.
- Consequência: console dedicado e leve; a interface é apenas uma janela do
  Homepage — a operação continua por SSH/Docker e **não** depende do X. Se o
  certificado local for regenerado, o SPKI muda e o launcher **recalcula** a
  partir de `/usr/local/share/ca-certificates/home.arpa.crt`. A credencial do
  BasicAuth pode ser salva no perfil do Chromium para acesso direto, sem ser
  gravada em scripts/autostart/argumentos. **Aceita.**

## ADR-019 — Perfis de vídeo por script (sem daemon de hotplug)

- Contexto: o console local (Etapa 29) precisa suportar rotação de tela
  (inclusive 180° para uso físico invertido) e monitor externo HDMI
  (espelhar/estender), sem instalar desktop pesado nem daemon de
  monitoramento gráfico e sem alterar serviços.
- Decisão: um **único** script (`/usr/local/bin/homelab-display`) com
  subperfis expostos por symlinks, descobrindo os outputs reais via
  `xrandr` (nada de nomes fixos). Alterações **manuais** por atalho/menu;
  **sem** daemon ou polling de hotplug. O perfil escolhido é salvo em
  `$HOME/.config/homelab-display.profile` e reaplicado no login; se exigir
  externo e ele estiver ausente, cai para `notebook`.
- Consequência: comportamento previsível, leve e reversível; ligar/desligar
  HDMI exige acionar o perfil (decisão consciente em vez de auto-detecção
  não confiável). Rotação e multi-monitor validados (`LVDS-1`/`HDMI-1`).
  **Aceita.**

## Pendências estruturais herdadas

- **A1** — backup off-site ausente (3-2-1 incompleto).
- **A2** — SSH apenas com senha; host preparado (`~/.ssh`), falta a chave
  pública do cliente para então desativar a senha.
- **M1** — RESOLVIDO: dashboard do Traefik com BasicAuth (`traefik-auth`).
- **M2/cap_drop** — RESOLVIDOS: imagens do Pi-hole/LightNVR por digest e
  `cap_drop: ALL` em todos os containers (2026-10-03).
