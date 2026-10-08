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

## ADR-020 — SSH por chave pública (Etapa 32)

- Contexto/situação atual: autenticação administrativa por **senha** via
  `andreljp` de `192.168.18.106` (escalação para `root` via `su`; sem
  `sudo`). Config efetiva: drop-in `/etc/ssh/sshd_config.d/99-hardening.conf`
  com `PermitRootLogin no`, `PubkeyAuthentication yes`,
  `PasswordAuthentication yes`, `MaxAuthTries 4`; `KbdInteractiveAuthentication
  no` (main). `authorized_keys` de `andreljp` e `root` existem vazios
  (600/700). Pendência **A2** (SECURITY.md): risco **Alto** — senha exposta a
  força bruta/credencial vazada na LAN.
- Risco da migração: perder o acesso administrativo se a senha for
  desativada antes de a chave ser comprovada. Mitigação central: **nunca
  desabilitar `PasswordAuthentication` antes de uma NOVA sessão SSH,
  independente da atual, autenticar por chave** (princípio: provar a chave
  primeiro; desativar a senha depois).
- Decisão: migrar o usuário de login **`andreljp`** (evidência:
  `journalctl -u ssh` — todas as sessões administrativas) para Ed25519 do
  **cliente** `192.168.18.106`; instalar **somente a chave pública** em
  `~/.ssh/authorized_keys` (600). Chave privada **nunca** no Home Lab, no
  Git nem em `/opt/docker`; sem passphrase no host (passphrase fica no
  cliente). **Não alterar** `PermitRootLogin no`, porta 22, nftables,
  `DOCKER-USER` nem Traefik. `KbdInteractiveAuthentication no` permanece
  (já ineficaz para login por senha via PAM).
- Ordem obrigatória: (1) este ADR; (2) backup de `sshd_config` e do
  drop-in; (3) instalar chave pública; (4) `sshd -t`; (5) `systemctl reload
  ssh` **mantendo a senha**; (6) nova sessão do cliente por chave comprovada
  (`ssh -v`: offering/accepted/succeeded); (7) **somente então**
  `PasswordAuthentication no` + `sshd -t` + reload; (8) terceira sessão
  confirmando senha recusada e chave funcionando.
- Rollback: backups `/etc/ssh/sshd_config.bak.<ts>` e
  `99-hardening.conf.bak.<ts>` → restaurar `PasswordAuthentication yes` →
  `sshd -t` → `systemctl reload ssh`. Rotas de acesso de emergência:
  **console físico** (`tty1`, autologin do quiosque) e sessão SSH já
  estabelecida (reload não derruba sessões ativas). Se a chave for perdida:
  reabilitar senha pelo console.
- Critério para desabilitar a senha: apenas com evidência de sessão nova
  do cliente autenticada por chave. Critério de sucesso: checklist da
  Etapa 32 (§21 do spec) integralmente atendido. Critério de falha/parada:
  qualquer item da §22 (ex.: `sshd -t` falhar, chave não comprovada, risco
  de perder acesso) → manter senha e interromper.
- Impacto esperado: `andreljp` passa a autenticar só por chave; senha
  recusada; porta 22 e firewall preservados; sessão atual não é derrubada;
  root inalterado (console/`su`).
- Consequência: fecha a pendência **A2** com evidência operacional, sem
  ampliar superfície (sem novos usuários, sem mudança de porta, sem
  alteração de firewall). **Aceita (Etapa 32).**

## ADR-021 — Hardening do input do RB-Sevila (bloqueio de IPs externos)

- Contexto/auditoria (2026-10-07): a chain `input` do RB-Sevila
  (`192.168.18.1`/`45.238.236.82`) terminava em política **accept** (sem
  regra de drop). Verificação externa (Check-Host, ~58 nós): telnet 23,
  ssh 22, winbox 8291, api 8728 e ftp 21 **aceitavam conexão de 33–36 nós
  externos**. Log do router: brute-force de telnet contínuo (IPs rotativos
  `92.241.233.255`, `91.240.99.84`, `94.154.43.57`, …); sessão TCP de 22h
  de IP estrangeiro **nunca autenticada**; nenhum login externo bem-sucedido
  no buffer.
- Decisão (ordem direta do usuário): adicionar ao **fim** da chain `input`
  (a) `drop connection-state=invalid`; (b) `accept udp/5678` de WAN
  (preserva MNDP/neighbor do Anjo/SFO na vlan215-Star1); (c) **`drop
  in-interface-list=WAN`** — bloqueia origens externas (Star1/Aracagy/WAN-SFO)
  nos serviços do roteador. Preservado por ordem de regras: established/
  related (0/16), ICMP (1 — diagnóstico/monitoramento), WireGuard (2/3),
  LAN (4), Anjo/SFO próprios (ether1-SFO fora das lists) e **todo o
  forward/dstnat** (hotspot 80/443→.90, UISP 8444→.249, regra Star1→.254 —
  intocados). Remove-se o conntrack da sessão telnet estrangeira pendente.
- Efeito conhecido: gestão vindas de `10.0.18.x`/Aracagy (WAN1/WAN2, hoje
  desabilitados) seria bloqueada ao religar essas WANs — se necessário no
  futuro, adicionar accept específico para a origem confiável.
- Rollback: `/ip firewall filter remove [find comment~"HARDEN-021"]`
  (validar `ip firewall filter print` após). Sessões LAN ativas não caem.
- Validação: pós-aplicação reexecutar Check-Host nas portas 23/22/8291/
  8728/21 (esperado: timeout/drop em vez de "conectado"), sessão SSH da LAN
  viva, `/user active` estável e log sem novos `login failure` externos.
- Consequência: serviços do roteador expostos apenas à LAN/WG/estabelecidos;
  superfície de brute-force eliminada sem afetar o Home Lab (trafega na LAN),
  o hotspot nem os forwards. **Aceita (correção sob demanda).**

## ADR-022 — Hardening do RB-Anjo (168.181.252.86) e higiene do RB-Sevila

- Contexto/auditoria (2026-10-07, ordem "assuma, corrige e acesse"): o
  **RB-Anjo** (`168.181.252.86/30` em `vlan203_Link-86` + `10.0.18.86/24`
  em `vlan65-DJD-LInk`, ambos na lista **WAN-INTERNET**; RB3011UiAS,
  RouterOS 7.24.5, único usuário `andreljp`/full, sem chaves ssh) expunha à
  internet **winbox 8291 (Check-Host: 55/58 nós conectavam)**, **DNS 53**
  (`allow-remote-requests=yes` = resolvedor aberto), **reverse-proxy 443**
  (sem certificado — handshake TLS recusado, e **sem regras = infuncional**)
  e btest 2000; ssh/ftp/telnet/www/api/api-ssl estão desabilitados. A chain
  `input` **não tem drop final** (só estabelecidos/LAN/ICMP/DNS-LAN/
  GRE-EoIP/WG); ZeroTier (`zerotier1`, `10.87.66.0/24`, fora das lists) é o
   acesso remoto do usuário. Caminhos do home lab: `10.0.18.99` (masquerado
   via vlan65), `45.238.236.82` (masquerado via Star1) e, no caminho público
   para `168.181.252.86`, a origem vista pelo RB-Anjo é `200.80.127.70`
   (NAT do RB-SFO/DJD) — descoberto na execução. No **RB-Sevila** seguiam
   habilitados ftp/telnet/www/api/api-ssl/reverse-proxy (este último sem
   regras) e os usuários `admin`/`remote` (logins stale de 2025/nunca) —
   corrigido na execução (validação).
- Decisão:
  1. **RB-Anjo — ssh**: habilitar o serviço e importar a chave pública do
     host (`id_ed25519_routeros.pub`) para `andreljp`. Restrição por
     `allowed-address` no serviço é **inviável nesta versão** (`/ip service
     set ssh allowed-address=...` → `bad parameter`; o RouterOS 7.24.5 não
     expõe a propriedade) — a origem é restrita pela cadeia `input`
     (regras `mgmt tcp`/`mgmt geral` + `drop externos`). Comportamento
     constatado e confirmado no manual MikroTik: com chave importada o
     servidor **recusa a senha** do usuário (`password-authentication` =
     `yes-if-no-key`) → ssh do RB-Anjo ficou **somente-chave** (para
     reabrir seria `/ip ssh set password-authentication=yes` — não
     desejado). Sessões precisam de `-o KexAlgorithms=curve25519-sha256 -o
     HostKeyAlgorithms=ssh-rsa`: o KEX pós-quantum `mlkem768x25519` desta
     build trava com o OpenSSH do host.
  2. **RB-Anjo — HARDEN-022** ao fim da `input`, nesta ordem:
     `drop invalid` → `accept tcp/22,8291` e `accept geral` de
     `src-address-list=hmlab-mgmt` (lista = `10.0.18.99`, `45.238.236.82`
     e `200.80.127.70`) → `accept udp/5678` de WAN-INTERNET (MNDP) →
     **`drop in-interface-list=WAN-INTERNET`**. Preservados: established,
     LAN (bridges/PPPoE), ICMP, DNS-LAN, GRE/EoIP (.99 e 172.18.2.99),
     WG `back-to-home`, dhcp/pppoe-gato/zerotier (fora das lists) e todo
     forward/dstnat. Membros das lists **não** são alterados (topologia do
     operador intacta; vlan215-Star1 segue fora das lists = L2 confiável
     com Sevilla/SFO — registrar como recomendação futura).
  3. **RB-Anjo** — desabilitar `reverse-proxy` 443 (sem certificado e sem
     regras; mera exposição morta).
  4. **RB-Sevila — higiene**: desabilitar serviços plaintext
     `ftp/telnet/www/api/api-ssl` e `reverse-proxy` (vazio) — feito; só
     `ssh` + `winbox` permanecem ativos — e desativar os usuários
     `admin`/`remote` (mantém `andreljp`; o login por senha do ssh já era
     recusado desde a importação da chave e o winbox segue atrás do drop
     do ADR-021). A linha `Dc telnet` de `62.210.142.179` em `/ip service`
     é residual (sem entrada em conntrack — a remoção do ADR-021 valeu;
     pacotes dessa origem caem no `drop externos`).
- Efeito conhecido: da internet direta, .86 perde winbox/DNS/btest/443
  (usuário remoto passa a usar ZeroTier, que não é bloqueado); ping externo
  ao .86 morre (se o monitoramento GCP/ISP precisar, reabrir icmp WAN);
  algum cliente que usasse o DNS público `.86` deve apontar para o
  resolver do provedor; o login ssh por senha nos MikroTiks com chave
  importada deixa de ser aceito (somente-chave). Nada disso afeta o home
  lab (LAN, vlan65, EoIP, hotspots).
- Rollback: `/ip firewall filter remove [find comment~"HARDEN-022"]`,
  `/ip firewall address-list remove [find list=hmlab-mgmt]`, no Anjo
  `/ip service set ssh disabled=yes` e `reverse-proxy disabled=no`, remover
  a chave com `/user ssh-keys remove [find]` (devolve o login por senha) e
  reativar serviços/usuários do RB-Sevila com os valores registrados aqui.
- Validação (2026-10-07, pós-execução): Check-Host `168.181.252.86` —
  8291, 53, 443, 22, 21, 23, 8728, 8729 e 2000 = **0/5-10 nós abertos**
  (baseline 8291 = 55/58); `ssh -i id_ed25519_routeros -o BatchMode=yes` +
  KEX forçado OK nos dois caminhos (`KEYOK-LAN` via `10.0.18.86`,
  `KEYOK-PUB` via `168.181.252.86` — origem vista como `200.80.127.70`);
  chave ed25519 `root@homelab->routeros` presente em `/user ssh-keys
  print` nos dois MikroTiks; contadores HARDEN-022 vivos (drop externos
  >43 mil pkts, mgmt 30/43 pkts); rede funcional (resolução fresh via `.1`
  e `.86`, peers ZeroTier planet/GCP/SFO ativos, forward LAN→WAN do Anjo
  com 115M pkts; as regras ANJO↔SEVILLA/UISP seguem com 0 pkts — caminho
  ocioso pré-existente, não tocado); RB-Sevila só com `ssh`+`winbox` e
  `admin`/`remote` desativados; winbox 8291 local OK nos dois MikroTiks.
- Aceita pelo usuário ("assuma, corrige e acesse").

## Pendências estruturais herdadas

- **A1** — backup off-site ausente (3-2-1 incompleto).
- **A2** — SSH apenas com senha; host preparado (`~/.ssh`), falta a chave
  pública do cliente para então desativar a senha.
- **M1** — RESOLVIDO: dashboard do Traefik com BasicAuth (`traefik-auth`).
- **M2/cap_drop** — RESOLVIDOS: imagens do Pi-hole/LightNVR por digest e
  `cap_drop: ALL` em todos os containers (2026-10-03).
