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
  **Superado pelo ADR-030 (2026-11-11)** — VPN overlay ZeroTier
  `vpn_vps_enlace` ativa no host, sem exposição WAN direta.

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

## ADR-023 — Failover do RB-Sevila em cadeia WAN1→WAN2→WAN3

- Contexto/auditoria (2026-10-07, design declarado pelo usuário: "o
  Sevila deve funcionar como failover: WAN1 SFO, WAN2 Aracagy, WAN3
  Star1"): desenho atual é failover ativo/standby por **distância** em
  `/ip route` (`0.0.0.0/0` → d1 `10.0.18.1`%vlan65-SFO, d2
  `172.18.2.1`%ether3-Aracagy, d3 `45.238.236.81`%vlan215-Star1, todas
  com `check-gateway=ping`), sem mangle/PCC — ou seja, **failover puro,
  não balanceamento** (bate com o spec).
- Achados da auditoria:
  1. **WAN2 fora da cadeia**: `ether3-Aracagy` foi **desabilitada à mão
     em 2026-10-07 20:07 via WinBox** (`andreljp@192.168.18.106` — o
     próprio usuário; o comentário `WAN2` foi trocado no mesmo comando);
     endereço `172.18.2.99/24` inválido (flag I) e rota d2 inativa
     (`Is`). Cadeia efetiva: 1→3.
  2. **Teste real de failover já aconteceu**: o usuário desabilitou a
     WAN1 de 20:17:02 a 21:10:09 (53 min). Com a WAN2 também fora, o
     site ficou servido pela **WAN3/Star1** — o pihole registrou apenas
     4 erros de upstream (8 s) às 21:00:02–21:00:08 na janela, contra
     **0** na janela-controle 19:00–20:00. A virada por distância
     funcionou na prática.
  3. **Saídas individuais confirmadas**: WAN1 → `1.1.1.1` 0% ~17 ms
     (via `200.80.127.69` da RB-SFO, caminho `10.0.18.1 → 200.80.127.69
     → … → 45.68.72.137`); WAN3 → `8.8.4.4` 0% ~48 ms **e** traceroute
     completo até o Google com 0% loss (gw `45.238.236.81` a 9 ms);
     WAN2 ainda não testável com a porta desabilitada (o `/32`
     `8.8.8.8` fixado caía no default da WAN1, `Is`).
  4. **SPOF físico**: `vlan65-SFO` e `vlan215-Star1` são VLANs sobre o
     **mesmo `ether1-SFO`** (MAC `6C:3B:6B:7C:12:E4`) — um corte de
     cabo derruba WAN1 e WAN3 juntas; a única diversidade física é
     `ether3` (WAN2), hoje desabilitada. Sem ela, falha no ether1 =
     **queda total do site**.
  5. **Cegueira do `check-gateway=ping`**: só prova que o *gateway*
     responde, não que há internet ("gw vivo, link morto" não gera
     failover). Existem rotas `Monitor WAN1/Star1/WAN2` (fixando
     `1.1.1.1`/`8.8.4.4`/`8.8.8.8` por WAN) mas o **`/tool netwatch`
     está vazio** — nada as consome hoje.
- Decisão: preservar o failover por distância + `check-gateway=ping` (sem
  ECMP/PCC — o spec pede failover, não balance) e **reativar a WAN2**
  (`/interface enable ether3-Aracagy`) para restaurar a cadeia 1→2→3.
  O NAT `masquerade out-interface-list=WAN` e a lista de interfaces
  `WAN` (ether3-Aracagy, vlan65-SFO, vlan215-Star1) já cobrem as três.
- Validação (2026-10-07, pós-reativação): `ether3-Aracagy` **R
  (running)**; `172.18.2.99/24` válido (sem flag I); rota d2 com
  `immediate-gw=172.18.2.1%ether3-Aracagy` em **standby** (`s`) e d1
  `As` intacta; gw `172.18.2.1` 0% (0,8 ms); saída internet pela Aracagy
  provada pelo `/32` fixado `8.8.8.8` = **0% ~41 ms**; WAN1 `1.1.1.1` =
  0% ~17 ms e WAN3 `8.8.4.4` = 0% ~48 ms (+ traceroute ao Google 0%
  loss). Cadeia **1→2→3 completa**, uma perna verificada por WAN.
- Teste de corte ao vivo (2026-10-07, ordem do usuário "teste"):
  `vlan65-SFO` + `ether3-Aracagy` desabilitadas **simultaneamente** →
  **internet manteve no ar: HTTP 204 pela WAN3 em 1 s** (1ª tentativa
  já OK — a queda de interface é detectada na hora, sem esperar o
  `check-gateway`); religadas → **failback em 0 s** (d1 `As`
  imediata). Pós-teste: `ether3` voltou a `R` (carrier renegociou em
  ~8 s — a porta é lenta a voltar, não está morta), d2 em standby e as
  três saídas com 0% loss (16/41/174 ms — a latência da Star1 variou
  de 47 p/ 174 ms no mesmo dia: instável, mas sem perda). Watchdog de
  150 s (re-enable de segurança) armado e cancelado ao fim; LAN, Anjo
  e hosts intactos; DNS local OK.
- Efeito conhecido: com a WAN2 desligada a cadeia é 1→3 (comportamento
  seguro); se a WAN2 voltar com gw vivo mas internet morta, o failover
  escolheria ela antes da WAN3 — **mitigado pelo netwatch** (item abaixo).
- Rollback: `/interface disable ether3-Aracagy` (devolve o estado
  auditado; a rota d2 volta a `Is` e o endereço, a inválido).
- **Netwatch aplicado** (2026-10-07, ordem "assuma e corrija"): 3 sondas
  `tcp-conn:443` (`interval=30s`, `timeout=3s`, `start-delay` padrão 3 s)
  — `NW-WAN1`→`1.1.1.1`, `NW-WAN2`→`8.8.8.8`, `NW-WAN3`→`8.8.4.4`
  (cada um pelos `/32` já fixados na WAN correspondente); rotas padrão
  renomeadas `WAN1-SFO`/`WAN2-ARACAGY`/`WAN3-STAR1` (nomes sem espaço
  p/ uso em `find`); `down-script=/ip route disable [find comment=…]` e
  `up-script=… enable …` — desliga a rota padrão da WAN com "gw vivo/
  internet morta" (cegueira do `check-gateway`) e religa ao voltar.
  Obs.: em 7.24.5 os parâmetros são `up-script`/`down-script` (os
  `on-up`/`on-down` da v6 dão `bad parameter`). Rota
  `45.238.236.82/32` duplicada removida (resta 1, `As`, sem ECMP `+`;
  `comment=""` no `find` não casou — feito por remove+re-add).
  Validação: 3 sondas `up` (23:25:08); ciclo manual dos scripts →
  d1 `Xs` + **d2 assumiu `As`** → reenable → d1 `As` (failback
  instantâneo). Rollback: `/tool netwatch remove [find comment~"NW-"]`
  + `/ip route enable [find comment~"^WAN[123]"]` (desligar o netwatch
  com uma rota recém-desabilitada deixa ela `X` — religar na mão).
- Recomendações restantes: (c) teste de corte — **EXECUTADO** em
  2026-10-07 (virada 1 s, failback 0 s — ver Validação acima);
  (d) diversificar a WAN3 para outro
  porto físico (hoje WAN1+WAN3 compartilham o ether1).
- Aceita pelo usuário (design declarado em 2026-10-07).

## ADR-024 — Firewall de entrada do RB-SFO (bloqueio de acesso externo)

- Contexto/auditoria (2026-10-08): o **RB-SFO-Enlace** (`10.0.18.1`,
  RB3011UiAS, RouterOS 7.24.5) é o **roteador de borda do site DJD**
  (WAN pública `200.80.127.70/30`). Acesso de gestão conquistado via
  **SSH porta 2222** e **api-ssl 8729** (cifras anônimas DH, sem
  certificado); credenciais do usuário (não registradas aqui). Achados:
  `/ip firewall/filter` **vazio** → `input` em `accept` padrão, com
  `ssh 2222`, `winbox 8291`, `api-ssl 8729`, `btest 2000`,
  `reverse-proxy 443`, `snmp`, `dns`, `ntp` e `discover` expostos à
  internet. Havia **força-bruta SSH ativa** (`root` de
  `176.53.159.197`, a cada ~10 s; e `77.91.71.91`), e antes do reboot
  uma sessão SSH estabelecida de `182.92.201.119` (Alibaba). Nenhum
  login externo teve sucesso. A lista `LOCAL-NETS` já existia
  (`192.168.18.0/24` Sevilla, `10.10.0.0/24` SFO, `10.0.18.0/24` Link,
  `172.16.100.0/24` ANJO) mas **não era usada**.
- Ordem do usuário: **"assuma, corrija. nao permita acesso de ips do
  exterior."**
- Decisão: criar regras **somente na chain `input`** (comentário
  `HARDEN-024`), **sem tocar em `forward`/NAT** (o tráfego do site
  continua roteando/natando normalmente): (0) `accept`
  `connection-state=established,related`; (1) `accept`
  `src-address-list=LOCAL-NETS`; (2) `accept src-address=10.10.86.0/30`
  (link Anjo); (3) `accept src-address=10.144.0.0/16` (zerotier1);
  (4) `accept src-address=10.87.66.0/24` (zerotier2); (5) **`drop`**.
  Não há interface-list `WAN` no SFO e o `bridge65-LinkSFO` carrega
  VLANs de WAN **e** LAN juntas — por isso o filtro é por
  **origem** (allow-list), não por interface.
- Validação (2026-10-08, pós-execução): regras adicionadas às 00:47:31;
  contador do `drop` **subindo** (365+ pkts); conntrack com **apenas**
  sessões internas (`10.0.18.99` em 2222 e 8291); após as regras,
  **nenhuma falha de login externa** (as de `176.53.159.197`/`77.91.71.91`
  foram anteriores às 00:47:31); `check-host.net` de fora → 8291, 2222 e
  8729 = **timeout em todos os nós**; gestão LAN (`10.0.18.99`) e
  `10.10.0.90` OK; `fetch` de saída (`sip.ai.slz.br`) preservado pelo
  `established`. Obs.: o campo `invalid=true` que a API reportou na
  primeira leitura das regras era **artefato** — no CLI não há flag `I`
  e os contadores avançam.
- Efeito conhecido: o handshake **ZeroTier P2P UDP/9993** vindo da
  internet agora é descartado → cai para **relay** (funcional; os
  sub-redes zt `10.144.0.0/16`/`10.87.66.0/24` seguem aceitos). Acesso
  externo direto (WinBox/SSH/api-ssl/btest/443) deixa de existir; a
  gestão remota passa por **ZeroTier** ou pela LAN/links internos.
- Higiene adicional (2026-10-08, ordem "desabilite dney"): usuário
  **`dney` desabilitado** (`/user disable dney`) — 3º conta `full` sem
  uso; restam `andreljp` e `admin`. Obs.: a senha do `dney` **não** é
  recuperável (em `/user` fica só hash de 16 bytes não reversível; o
  `.backup` também não a expõe — verificado), por isso a via é
  desabilitar/redefinir. O `.backup` **expõe outros segredos em claro**
  (senha do `/tool e-mail` e seções `ssh-private-keys`/`ppp/secret`/
  `hotspot/*`) e é baixável por SCP com a senha do `admin` — backup
  tratado como material sensível.
- Rollback: `/ip firewall filter remove [find comment~"HARDEN-024"]`
  (devolve o `input` a `accept` padrão — estado auditado);
  `/user enable dney` (reabilita o usuário).
- Aceita pelo usuário (2026-10-08).

## ADR-025 — Carga de CPU do console local (kiosk) — Etapa 35

- Contexto: o `health-check` acusa `CRIT load5>8` recorrente (desde
  2026-10-06) por **saturação de CPU** no notebook do Home Lab. A
  pendência "Carga de CPU do console: kiosk 4×4 em software rendering"
  estava marcada como **não alterar sem antes registrar a decisão**
  (ROADMAP Etapa 35).
- Diagnóstico (2026-10-08):
  - `top` mostra `id≈0`, `wa≈0`, `us≈71%`, `sy≈21%`, `si≈7,9%`;
    `vmstat` com `r=5–19` → **CPU-bound**, sem I/O pendente.
  - Consumidores: kiosk Chromium ~126–157%, `go2rtc` ~27–47%,
    `lightnvr` ~14%, `Xorg` ~9%. (A própria sessão de administração/
    `opencode` consome ~80–236% durante a medição e **some** ao
    encerrar — infla o `loadavg` e confunde a leitura.)
  - GPU: **Intel Ironlake** (2010); o Chromium 154 **não** inicializa
    ANGLE/EGL, então o kiosk renderiza por **software** (`--disable-gpu`).
    **VA-API descartado**: não há `libva`/`vainfo` no host.
  - Transporte: o kiosk já usa **MSE/fmp4 sobre WebSocket** (o caminho
    mais eficiente) — confirmado em `/go2rtc/api/streams` (consumidor
    `Mozilla`, `format_name:mse/fmp4`, `protocol:ws`). Nada a ganhar
    trocando transporte.
  - A grade do Live View é **lazy**: só puxa as streams das células
    **visíveis** (4×4 → 10 consumidores Mozilla; 2×2 → ~4–5).
  - Medição de CPU do kiosk (soma dos processos `chromium`, métrica
    independente da sessão de admin): **4×4 (10 tiles) = 129%**,
    **2×2 (4 tiles) = 97%** → **custo fixo alto** (~0,9 core, composição
    em software) e **~5% por tile**.
  - Substreams das câmeras: 640×360 @ 30fps. Tentativa de reduzir o
    `maxFrameRate` por ISAPI: **só a cam-02 aceitou** (10fps); cam-03..09
    respondem **403 "Invalid Operation"**; cam-01/cam-08 sem ISAPI por
    HTTP (redirect/SSL).
- Decisão (ordem do usuário "assuma, decida, continue e valide"):
  - **Apontar o kiosk para a Homepage** (`https://kiosk.home.arpa/`) por
    padrão: painel **estático, sem decodificação de vídeo**, eliminando a
    maior fonte de CPU local. A grade ao vivo do NVR fica disponível por
    `HOMELAB_KIOSK_URL` (ex.:
    `https://nvr.home.arpa/?cols=3&rows=4&controls=0`) quando for preciso.
  - Manter o substream da **cam-02 em 10fps** (reversível).
  - **Não** adotar `renice`/priorização (degradaria a gravação, função
    primária) nem transcodificação (aumenta a CPU).
  - Registrar que, **se** o NVR for reaberto na TV, a grade **3×4** exibe
    as 10 câmeras e volta a ~126% (reduzir células **não** reduz CPU
    enquanto as 10 câmeras seguem visíveis; só menos câmeras visíveis
    reduziriam).
- Validação (2026-10-08): kiosk na Homepage → **CPU do Chromium caiu de
  ~126% (grade 3×4) para ~45%**; **0 consumidores** de vídeo no `go2rtc`
  pelo kiosk (era ~10); `load5` caiu de ~9,9 para ~5,9 (com a sessão de
  admin ativa). `/etc/hosts` resolve `kiosk.home.arpa` → 127.0.0.1 e o
  Traefik serve a rota sem BasicAuth (`HTTP 200`); a Homepage **não** tem
  iframe/vídeo do NVR.
- Consequência: o kiosk deixa de decodificar vídeo; o `CRIT load5>8`
  deixa de ser atribuível ao console (pode persistir só por carga real de
  gravação/admin em hardware de 2010). A gravação das 10 câmeras não é
  afetada. Vídeo ao vivo na TV segue limitado pelo hardware (sem VA-API
  no Ironlake). **Aceita.**
- Rollback: reverter a URL padrão para
  `https://nvr.home.arpa/?cols=3&rows=4&controls=0` (ou `4×4`) em
  `/usr/local/bin/homelab-kiosk` e `/usr/local/sbin/homelab-kiosk-x11`
  (e cópias em `/opt/docker/host/{bin,sbin}/`); cam-02: restaurar
  `maxFrameRate=3000` no canal 102 por ISAPI PUT.
- Aceita pelo usuário (2026-10-08).
- **Follow-ups (2026-10-08)**:
  - O launcher passou a **zerar a sessão do Chromium** (`limpar_sessao`) antes
    de cada start: após desligamento sujo (`exit_type=Crashed`) o Chromium
    restaurava a última aba (o Live View, sem imagem) em vez da Homepage. Não
    há flag CLI confiável para desligar o restore.
  - **WebRTC desabilitado** no LightNVR (`webrtc_disabled = true` no
    `lightnvr.ini`): no Live View o `default_playback_transport=auto` podia
    escolher WebRTC, cuja mídia (UDP 8555) **não tem caminho na LAN** — o UDP
    8555 não é publicado no host e o candidato `*:8555` do go2rtc cai no IP
    Docker. A UI passa a usar **MSE/HLS** via Traefik. Reabilitar WebRTC na LAN
    exigiria publicar `8555/udp` e pôr o IP da LAN nos `candidates` (muda
    firewall/exposição → novo ADR). Detalhes em `stacks/lightnvr/README.md`.
    **Superado pelo ADR-029 (2026-11-09):** WebRTC habilitado na LAN com host
    `8556:8555`, candidato `192.168.18.254:8556` e substreams na grade.

## ADR-026 — Credencial do painel Traefik só como hash (Etapa 34)

- Contexto: o painel `traefik.homelab.local` é protegido por BasicAuth
  (`traefik-auth@file`), cujo hash bcrypt vive em
  `configs/traefik/dynamic/traefik-auth.htpasswd` (600, fora do Git). Existia
  ainda o **segredo em claro** `secrets/traefik/traefik_pass.txt` (600) — a
  única ferramenta versionada que o lia era o harness de regressão
  `stacks/traefik/painel/test-render.js`, por caminho absoluto fixo. Era uma
  cópia em claro de uma credencial de borda sem necessidade de operação.
- Decisão: **remover** `secrets/traefik/traefik_pass.txt`; o harness passa a
  receber a credencial **pelo ambiente** (`TRF_USER`/`TRF_PASS`) e aborta com
  mensagem clara se ausente — nenhum arquivo versionado lê segredo por caminho
  fixo. Nenhuma mudança em Traefik (já usava o hash) ou firewall.
- Consequência: a senha do painel passa a existir apenas como hash bcrypt (mais
  a memória do operador). Perder a senha exige rotação (regenerar o htpasswd).
  O harness deixa de rodar sem a variável de ambiente.
- Rollback: restaurar `/root/traefik-pass-backup-20261008/traefik_pass.txt`
  (600) e reverter o harness para a leitura do arquivo. A autenticação **não**
  depende desse arquivo.
- Aceita pelo usuário (2026-10-08).

## ADR-027 — DoorIA (porteiro/interfone) isolado, em bridge e em homologação

> **Estado em 2026-12-26:** o runtime está em produção web
> (`NODE_ENV=production`, `DEPLOY_TARGET=production`,
> `HARDWARE_MODE=simulated`), com painel público via ADR-034 e
> SIP/RTP/WSS/go2rtc LAN-only; o go-live físico permanece pendente.

- Contexto: o **interfone Intelbras XPE-3115-IP** (§10 de `HOME-SERVER.md`)
  precisa ser operado como **porteiro SIP** (chamada ao totem, campainha,
  DTMF de abertura). O upstream `sevillacond/DoorIA` (Node/Express + React +
  Drizzle/PostgreSQL + Asterisk 20/PJSIP + go2rtc) foi escrito para
  `network_mode: host`, publica o app em `3000`, versiona segredos SIP e usa
  `local_net`/`extensions.conf` apontando para `127.0.0.1` — incompatível com
  as regras deste repositório (`AGENTS.md`, `docker01.txt`).
- Decisão: integrar o DoorIA como **stack isolada** em
  `stacks/dooria/`, com as seguintes escolhas:
  1. **Sem `network_mode: host`** — Asterisk/go2rtc/Postgres em rede bridge
     `dooria-net` (`172.28.0.0/24`); publicadas no host apenas as portas
     estritamente necessárias (SIP `5060/udp`, RTP `10000-10100/udp`, WSS
     `8089/tcp`) e o WebRTC do go2rtc (`8555/tcp+udp`). O painel é exposto
     **somente via Traefik** (`portaria.home.arpa`), sem `ports` no app.
  2. **Segredos fora do Git** — `secrets/dooria/app.env` (600); `pjsip.conf`
     e `manager.conf` são **gerados em runtime** pelo entrypoint do Asterisk.
  3. **Imagens fixadas por digest** (Postgres 16, Asterisk 20, go2rtc 1.9.4).
  4. **Perfil homologação** (`NODE_ENV=development`, `HARDWARE_MODE=simulated`)
     enquanto não houver dados reais; a produção exige `CONDO_*` e as
     credenciais do XPE e roda `productionValidator`.
  5. DNS `portaria.home.arpa` no Pi-hole e `local_net`/`external_*` corretos
     (`192.168.18.0/24` + `172.28.0.0/24`; `192.168.18.254`).
  6. **Backup consistente do banco**: o data dir do Postgres **não** é copiado
     "em voo" (excluído do restic); a fonte é o dump `pg_dump -Fc`
     (`stacks/dooria/scripts/db-snapshot.sh`), em `/var/backups/dooria`, via
     `dooria-db-snapshot.timer` (05:33).
  7. **Hardening**: `no-new-privileges` + `cap_drop: ALL` (com `cap_add`
     mínimas), `read_only: true` + tmpfs em Postgres/app/go2rtc (o Asterisk
     gera `.conf` em runtime), `pids_limit` e `cpus` nos quatro; app/go2rtc
     rodam como usuário **não-root**. Restauração do dump validada por
     `stacks/dooria/scripts/restore-test.sh` (Postgres descartável; tabelas e
     contagens idênticas).
- Consequência: nenhuma mudança em serviços existentes (4 containers novos,
  13/13 `healthy`); o host modesto recebe ~90 MiB RAM / ~1% CPU. Em
  contrapartida, **5 portas ficam expostas à LAN** (SIP/RTP/WSS/WebRTC). Os
  containers `dooria-*` aplicam `no-new-privileges:true` **e** `cap_drop: ALL`
  com `cap_add` mínimas testadas (Postgres `CHOWN`/`DAC_OVERRIDE`/`FOWNER`/
  `SETGID`/`SETUID`; Asterisk `DAC_OVERRIDE`; app e go2rtc nenhuma) — validado
  com 4/4 `healthy` e smoke test 17/17 (2026-10-09; ver `SECURITY.md`). O
  diagnóstico é reprodutível por `stacks/dooria/scripts/smoke-test.sh` e
  `scripts/preflight.sh`. O go-live depende de **configuração física** do XPE
  (habilitar SIP) e da migração do firewall — não feita por este ADR.
- Rollback: `docker compose -f stacks/dooria/docker-compose.yml down`, remover
  o DNS `portaria.home.arpa` e voltar a branch `main`. Nada é compartilhado
  com os demais stacks.
- Aceita pelo usuário (2026-10-09). Detalhes em `stacks/dooria/README.md` e
  `/opt/reports/dooria-0{1,2}-*.md`.

## ADR-028 — Exposição e firewall do DoorIA em produção (LAN-only, sem WAN)

> **Estado em 2026-12-26:** o painel web é exceção pública via Traefik/443
> (`https://sevilla.ai.slz.br`, ADR-034); SIP/RTP/WSS/go2rtc continuam
> LAN-only conforme esta decisão.

- Contexto: ao promover o DoorIA (ADR-027) de homologação para produção
  (`NODE_ENV=production`, `HARDWARE_MODE=real`) é preciso definir a
  **postura de exposição**. O stack publica no host 5 portas —
  `5060/udp` (SIP/UDP), `10000-10100/udp` (RTP), `8089/tcp` (WSS/WebSocket) e
  `8555/tcp+udp` (WebRTC do go2rtc) — e o totem XPE (`192.168.18.98`) está na
  **mesma LAN** `192.168.18.0/24`. As regras do repositório proíbem exposição
  à WAN (`AGENTS.md`), e ADR-008/ADR-010 fixam INPUT `drop` e ausência de VPN.
- Decisão: manter a produção **LAN-only** e **não expor o DoorIA à WAN**:
  1. **Sem mudança no firewall do host** para o cenário atual (totem na LAN).
     O `DOCKER-USER` versionado (`scripts/firewall.sh`) já faz `RETURN` para
     `192.168.18.0/24` e `DROP` de conexões `NEW` vindas da NIC física
     (`enp6s0`); logo as 5 portas alcançam **somente a LAN**, e o tráfego
     container→fora segue por `RETURN`. INPUT permanece `drop`.
  2. **Sem NAT/port-forward** no roteador para qualquer porta do DoorIA.
  3. **Não fixar SIP/RTP por IP de origem** no firewall (ex.: só `.98`):
     os ramais softphone `101/102/201` podem estar em qualquer host da LAN, e
     a segregação por identidade é feita **na aplicação** (auth SIP), não por
     IP. Pinar no firewall quebraria softphones legítimos.
  4. **Defense-in-depth no Asterisk** (config do stack, não firewall do host):
     ACL de rede no `pjsip.conf` gerado pelo `asterisk-entrypoint.sh`
     (`[acl-dooria-lan]`: `deny=0.0.0.0/0.0.0.0` + `permit` de `127.0.0.1`,
     `192.168.18.0/24` e `172.28.0.0/24`), referenciada por
     `endpoint-template` (101/102/201) e `totem-xpe`, para rejeitar
     registro/INVITE de fora da LAN **mesmo** que uma porta venha a ser
     exposta. O AMI (5038) já é restrito a `127.0.0.1` + sub-rede Docker.
     **Implementado (2026-10-09)** e validado: origem permitida responde
     (`401` em OPTIONS), origem fora do permitido é descartada antes da
     autenticação; `smoke-test.sh` com 23/23.
  5. **Acesso remoto** (moradores/guarita fora da LAN), se um dia for
     requisito, **somente via VPN** — nunca publicar `5060/udp`, RTP,
     `8089/tcp` ou `8555` na WAN. Exigiria novo ADR (hoje ADR-010 adia a VPN);
     com VPN, ajustar `external_media_address`/candidates do WebRTC para o IP
     alcançável pela VPN.
  6. **Go-live**: promover `dooria-*` de **WARN → CRIT** no
     `monitoring/health-check.sh` e incluir a verificação de firewall abaixo
     no `stacks/dooria/GO-LIVE.md`.
- Consequências: nenhuma porta nova é aberta e nenhuma regra do host muda no
  go-live LAN-only; a superfície externa continua **zero**. O item 4 reduz a
  exposição **dentro** da LAN (um host comprometido não fala SIP com o
  Asterisk). Em contrapartida, acesso remoto de moradores fica **indisponível**
  até existir VPN — limitação aceita por ora.
- Verificação (go-live): `iptables -S INPUT | grep '^-P'` → `-P INPUT DROP`;
  `iptables -S DOCKER-USER` → `RETURN` LAN, `DROP` `NEW`, `RETURN`; de **fora**
  da LAN (ex.: hotspot) `nc -vzu <ip-público> 5060` e `8555` devem dar
  timeout/recusa; na LAN `docker exec dooria-asterisk asterisk -rx 'pjsip show
  transports'` lista os transports ativos.
- Rollback: item 4 revertível pelo Git (reverter
  `asterisk-entrypoint.sh` e recriar o container `dooria-asterisk`); nenhuma
  regra de firewall do host é adicionada por este ADR, que permanece íntegro
  por `scripts/firewall.sh apply` (idempotente) ou `scripts/firewall.sh
  rollback`.
- **Aceita (2026-10-09)**. Item 4 (ACL no Asterisk) implementado e validado
  (`smoke-test.sh` 23/23); firewall do host inalterado. Detalhes operacionais
  no `stacks/dooria/GO-LIVE.md` §Passo 5.

## ADR-029 — WebRTC LAN no LightNVR (porta 8556 + candidato explícito)

- **Contexto:** o Live View do LightNVR usava HLS desde 2026-11-03 (follow-up
  do ADR-025) e o atraso era perceptível. O WebRTC estava desabilitado porque
  o UDP 8555 não era publicado e o candidato `*:8555` caía no IP Docker. O
  host 8555 já pertence ao `dooria-go2rtc`.
- **Decisão (2026-11-09):** habilitar WebRTC **somente na LAN**:
  - publicar `8556:8555/udp` e `8556:8555/tcp` no compose do LightNVR;
  - `webrtc_disabled = false` no `lightnvr.ini`;
  - candidato `192.168.18.254:8556` + `ice_servers: []` persistidos em
    `system_settings.go2rtc_config_override` (o `override.yaml` é regenerado
    pelo LightNVR no start; não editar o arquivo);
  - `playback_transport='webrtc_only'` nas 11 streams;
  - `sub_stream_url=<principal>/Streaming/Channels/102` nas 10 câmeras
    alcançáveis; a grade 4×3 usa substreams e o fullscreen/gravação usa a
    principal.
- **Exposição:** a porta 8556 é publicada, mas o `DOCKER-USER` só retorna a LAN
  `192.168.18.0/24` em `enp6s0` e dropa `NEW` de outras origens; a rota
  Traefik `/go2rtc` já tem `ipAllowList` LAN. Sem WAN, sem UPnP, sem DMZ.
- **Alternativas:** HLS (mantém atraso); MSE (consumers duplicados/tiles
  pretas); transcode (CPU alta); grade 2×2 (perde cobertura de 6 câmeras).
- **Consequências:** atraso menor; 10 consumidores WebRTC simultâneos; CPU do
  renderer ~135% (sem VA-API no Ironlake) — o `health-check` pode seguir CRIT
  por CPU; nova porta publicada `8556` apenas na LAN.
- **Rollback:** restaurar `/root/lightnvr-webrtc-fix-20261109/lightnvr.db`,
  `docker-compose.yml`, `lightnvr.ini` e `override.yaml`; `docker compose up
  -d`; recarregar o Chromium. Para desfazer só os substreams, usar
  `db-before-substreams.db`.
- **Aceita e implementada (2026-11-09)**. Validação: SDP somente
  `192.168.18.254:8556`; 10/10 câmeras com 1 consumer WebRTC; kiosk 4×3 com 10
  tiles ao vivo; `cam-99` segue sem rota no momento.

## ADR-030 — VPN overlay ZeroTier (`vpn_vps_enlace`)

- **Contexto:** a Etapa 08 era só auditoria e a VPN seguia pendente; o acesso
  remoto era apenas LAN. O usuário forneceu a rede ZeroTier
  **`vpn_vps_enlace`** (`3b19b3a716b4b8a4`) para ser instalada, configurada e
  validada no host.
- **Decisão (2026-11-11):** instalar o **ZeroTier One 1.16.2** pelo repositório
  oficial Debian trixie (`/etc/apt/sources.list.d/zerotier.list`, chave em
  `/usr/share/keyrings/zerotier-debian-package-key.gpg`), serviço
  `zerotier-one` **enabled/active**, e entrar na rede. Nó **`d2b56ded47`**,
  IP atribuído **`10.87.66.73/24`**; `allowDefault=false` (não assume rota
  padrão), `allowManaged=true`, `allowDNS=false`; rota gerenciada apenas
  `10.87.66.0/24`. O prefixo `3b19b3a716` do Network ID é o nó
  **controlador self-hosted** (também peer em `35.208.49.147`), não o
  ZeroTier Central.
- **Firewall do host:** `scripts/firewall.sh` passou a aceitar `9993/udp`
  (P2P do ZeroTier) e a sub-rede `10.87.66.0/24` para TCP `{22,53,80,443}` e
  UDP `53`, espelhando a LAN; IPv6 aceita `9993/udp`. O `DOCKER-USER` não foi
  ampliado: a VPN alcança o SSH do host e **somente as portas publicadas**
  (DNAT/DOCKER), como a LAN; não roteia para a LAN nem para containers
  internos. Sem NAT/port-forward para a WAN e sem alteração da rota padrão.
- **Validação:** `zerotier-cli info` ONLINE; rede **OK**; peers P2P diretos
  `73a8043301` (`168.181.252.86`, ~5 ms), `3b19b3a716` (`35.208.49.147`,
  ~182 ms) e `1538e7d952` (`191.178.173.194`); ICMP para `10.87.66.15`,
  `.24`, `.173` e `.207`; TLS em `.24:443` = `CN=3dguard.test`; host com
  **13/13 containers healthy** e Traefik interno `200`; rota padrão
  `192.168.18.1` inalterada. Entrada validada com origem sintética na
  sub-rede (netns/veth): `10.87.66.250`→22 abriu; `10.88.88.88`→22 foi
  bloqueado; `10.87.66.250`→Traefik (`nvr.home.arpa`) = **200**; DNS
  TCP/UDP OK. Após `systemctl restart zerotier-one`, reingressou **OK**;
  ICMP/TCP reais para `.15/.24/.173` (`.24` teve falha transitória de ICMP,
  depois OK); `homelab-firewall` reaplicado de forma idempotente. Um peer real
  não foi exercitado por falta de credenciais.
- **Segurança:** rede **PRIVATE**; o ingresso foi aceito pelo controlador sem
  intervenção local — **revisar auto-authorize e membros no controlador
  self-hosted `3b19b3a716`** (VPS `35.208.49.147`), não no ZeroTier Central.
  Membros da rede alcançam o SSH do host e **somente as portas
  publicadas** (DNAT/DOCKER); não containers internos nem a LAN. O
  `DOCKER-USER` continua restringindo `enp6s0` e não foi ampliado. Nada é
  exposto diretamente à WAN. `allowDefault=false` evita sequestro da rota
  padrão.
- **Alternativas:** WireGuard/Tailscale (não instalados; sem credenciais
  fornecidas); IPsec (complexidade); manter sem VPN (rejeitado pelo usuário).
- **Rollback:** `zerotier-cli leave 3b19b3a716b4b8a4`; `systemctl disable
  --now zerotier-one`; `apt-get remove zerotier-one`; remover
  `/etc/apt/sources.list.d/zerotier.list` e a chave; restaurar
  `/root/zerotier-install-20261111/firewall.sh.before` sobre
  `scripts/firewall.sh` e rodar `scripts/firewall.sh apply`.
- **Aceita e implementada (2026-11-11)**. Backup do estado anterior em
  `/root/zerotier-install-20261111/` (nftables/iptables antes, firewall.sh,
  rede e info).

## ADR-031 — MikroDash para gestão de RouterOS 7

- **Contexto:** o HomeLab não tinha inventário/monitoramento central dos
  RouterOS 7. A proposta do MikroDash (Go + SQLite, até 10 RBs, agente UDP
  opcional) foi analisada em `/tmp/mk.txt`; a arquitetura deve permanecer
  LAN-only, sem stack pesada de observabilidade e sem exposição WAN.
- **Decisão (2026-11-13):** implantar o MikroDash como container
  `mikrodash` em `stacks/management/mikrodash/compose.yaml`, imagem
  `ghcr.io/secops-7/mikrodash:0.8.82` fixada pelo digest
  `sha256:e67f3e33b5f9980773b5fba212f28b4effd900fd67ccb5a577754e9c2a0b7097`.
  - Rede externa `proxy`; **nenhuma porta publicada**; dados em
    `/opt/docker/data/management/mikrodash` (bind, modo `700`).
  - Traefik `https://mikrodash.home.arpa` com `secure-headers@file` +
    `default-headers@file`; **sem BasicAuth**, pois o app tem auth própria
    (`authMode=modern`).
  - DNS autoritativo no Pi-hole (`dns.hosts`, `99-local.conf`, `custom.list`);
    `/etc/hosts` do host recebeu `mikrodash.home.arpa` para o kiosk.
  - `FORCE_HTTPS=true`, origem `mikrodash.home.arpa`, proxies confiáveis
    `172.18.0.0/16` e endereços de RouterOS limitados a `private`.
  - Homepage (grupo Monitoramento, `customapi /healthz`) e Uptime Kuma
    (monitor id 14) integrados; `health-check.sh` valida container, DNS, HTTP
    e snapshot.
- **Backup:** snapshot online do SQLite (`mikrodash-db-snapshot.sh`,
  `quick_check`/`integrity_check`, retenção 7) em `/var/backups/mikrodash`,
  timer diário **05:31**; o restic (05:37) inclui o diretório e exclui o
  banco ativo/`-wal`/`-shm`. `/data/.secret` cifra credenciais RouterOS e é
  crítico no restore.
- **Segurança:** `cap_drop: ALL`, `no-new-privileges:true`, rootfs
  **read-only**, `/tmp` em `tmpfs`, execução non-root **`65534:65534`**, sem
  `docker.sock`, sem WAN e sem publicar `13231/udp`; admin local em
  `/opt/docker/secrets/mikrodash/admin.txt` (600). `/data` é 700 de `65534` e
  `routers.json` fica presente (600) para evitar o seed legado. RouterOS deve
  usar usuário **read-only** (`read,api,test`) via API-SSL `8729`, restrito à
  origem do MikroDash (`192.168.18.254/32` no RB-Sevila; `200.80.127.70/32`
  no RB-Anjo e `10.0.18.99/32` no RB-SFO, via NAT); sem `write`/`ftp`.
  Backup de configuração RouterOS exige `write`+`ftp` e fica **fora do
  escopo inicial**.
- **Validação:** 14/14 containers `healthy`; `https://mikrodash.home.arpa/healthz`
  = **200**; setup/login = **200**; `authMode=modern`, `firstRun=false`;
  DNS OK em `127.0.0.1` e `192.168.18.254`; Kuma heartbeat **200 - OK**;
  snapshot válido, incluído no restic (`b6e41c18`; diário `f51bd48e` de
  2026-11-15 já com um RB; `5f9f6071` com dois e `26c12421` de 2026-11-17 com
  os três) e restaurado com `quick_check`/`integrity_check=ok`;
  o banco ativo/`-wal`/`-shm` não aparece no snapshot. Restore funcional em
  container descartável (2026-11-15): `/healthz` 200, login 200,
  `/api/routers` 200 (`RB-Sevila` ativo) e `/api/devices/overview` 200.
  `read_only`/non-root validados com `/healthz`/login/escrita SQLite OK.
  Consumo ~40–51 MiB RAM com 1 RB, ~78,6 MiB com 2 e ~85,4 MiB com 3;
  ~0,25% CPU em repouso. O `health-check` geral segue **CRIT por CPU
  pré-existente** (LightNVR/kiosk), não pelo MikroDash.
- **Alternativas:** Grafana/Prometheus/Zabbix (proibidos e pesados para o
  i3 M380); scripts próprios + SSH (mais manutenção); acesso direto à API
  RouterOS (sem inventário/UI). MikroDash foi escolhido por ser um binário
  Go + SQLite, leve e LAN-only.
- **Consequências:** +1 container (14/14), +~40–85 MiB RAM, nova rota DNS/TLS,
  mais um banco a proteger. Três RouterOS 7 cadastrados (um ativo e dois
  secundários read-only); sem benchmark de 10 RBs e sem backup de configuração
  RouterOS.
- **Rollback:** `docker compose -f stacks/management/mikrodash/compose.yaml
  down`; desabilitar/remover `mikrodash-db-snapshot.timer` e a unit;
  restaurar os backups em `/root/mikrodash-install-20261113/` (Pi-hole,
  Homepage, health-check, restic common, Kuma DB e `/etc/hosts`); remover
  `/var/backups/mikrodash` se não for mais usado. Detalhes em
  `stacks/management/mikrodash/README.md`.
- **Aceita e implementada (2026-11-13)**; o primeiro RouterOS real, o
  endurecimento `read_only`/non-root e o restore funcional já foram concluídos.
- **Atualização (2026-11-13):** primeiro RB cadastrado — `RB-Sevila` (hEX PoE,
  `192.168.18.1`, RouterOS 7.24.5), usuário `mikrodash`/grupo
  `mikrodash-read` (`read,api,test`) restrito a `192.168.18.254/32`, API-SSL
  `8729` com certificado próprio `mikrodash-api` e `available-from` `.254`.
  A sessão conectou e o `/healthz` voltou a **200** após ativar o RB como
  primário; a observação de 24 h foi concluída com **OK** (288 amostras, 0
  não-200, 0 restarts). O endurecimento `read_only`/non-root foi aplicado e
  validado (rootfs read-only, `/tmp` tmpfs, UID/GID `65534`; `/healthz`,
  login e escrita SQLite OK).
- **Atualização (2026-11-17):** segundo RB cadastrado como **secundário** —
  `RB-Anjo` (RB3011UiAS, RouterOS 7.25, `168.181.252.86`, id
  `a85efad3-8c75-4a2a-bd85-e39f615c5835`), usuário `mikrodash` read-only
  restrito a `200.80.127.70/32`, certificado próprio `mikrodash-api` e
  `api-ssl` com `available-from=200.80.127.70/32`. O `RB-Sevila` continua
  ativo (`activeId` inalterado); `[session] RB-Anjo ... connected`,
  `/healthz` 200 e consumo ~78,6 MiB com os dois RBs. Observação de 2 RBs
  iniciada em 2026-11-17 18:53 em
  `/opt/reports/mikrodash-observe-20261117-185319/`; interrompida ao cadastrar
  o RB-SFO e substituída pela observação de 3 RBs em `191027`.
- **Atualização (2026-11-17):** terceiro RB cadastrado como **secundário** —
  `RB-SFO-Enlace` (RB3011UiAS, RouterOS 7.24.5, `10.0.18.1`, id
  `b69616ba-09ce-46b2-afef-53d468e0de10`). O usuário `mikrodash`, inicialmente
  `full`, foi convertido para `mikrodash-read` (`read,api,test`) e restrito a
  `10.0.18.99/32`; certificado `mikrodash-api` e `api-ssl` com
  `available-from=10.0.18.99/32`. Chave do host adicionada ao `andreljp` para
  acesso de emergência. O `RB-Sevila` continua ativo; `[session]
  RB-SFO-Enlace ... connected`, `/healthz` 200 e consumo ~85,4 MiB com 3 RBs.
  Observação de 3 RBs em `/opt/reports/mikrodash-observe-20261117-191027/`.

## ADR-032 — Nasnet Panel read-only com proxies TLS

- **Contexto:** além do MikroDash, havia interesse em uma segunda UI para
  RouterOS 7 (Nasnet Panel 1.4.1). O Nasnet fala **somente** a API RouterOS
  nativa em `8728` **sem TLS**, **não tem login próprio** (o navegador envia
  as credenciais RouterOS por Basic Auth) e é **write-capable** quando recebe
  uma conta com escrita. Reabrir `8728` ou usar a conta de administração
  contrariaria o endurecimento do MikroDash (ADR-031).
- **Decisão (2026-11-17):** implantar o `nasnet-panel` em
  `stacks/management/nasnet-panel/compose.yaml`, imagem `1.4.1` fixada por
  digest, acesso `https://nasnet.home.arpa` via Traefik com allowlist
  (`192.168.18.0/24`, `10.87.66.0/24`, `172.18.0.1/32`), sem portas
  publicadas e sem WAN. Para preservar `api-ssl` como única API nos RBs, cada
  RB tem um proxy `alpine/socat` na rede isolada `nasnet-routers`
  (`172.31.0.0/24`) que aceita `8728` no Docker e abre TLS para `8729`
  (`snihost=mikrodash-api`, `verify=0` por certificado autoassinado).
  Credenciais: grupo `nasnet-read` (`read,api,test`) e usuário `nasnet`,
  restrito à origem NAT de cada enlace; senhas em
  `secrets/nasnet/readonly.txt` (600). Hardening do painel: `read_only`,
  `cap_drop: ALL`, `no-new-privileges`, non-root `65534:65534`, `/tmp` tmpfs,
  sem `docker.sock`/host network. O SQLite por RB é cache regenerável e o
  banco ativo é excluído do restic.
- **Alternativas:** (a) apontar o Nasnet direto para `8728` — rejeitado por
  reabrir API sem TLS; (b) usar conta `full`/admin — rejeitado por permitir
  escrita; (c) manter só o MikroDash — rejeitado porque o Nasnet agrega uma
  visão operacional útil; (d) fork/patch do Nasnet para TLS nativo — custo de
  manutenção desproporcional para o ganho.
- **Consequências:** +4 containers (18/18 no total), +~50 MiB RAM; nova rede
  Docker `nasnet-routers`; mais uma UI sem login própria (protegida apenas por
  allowlist) e com telemetria Sentry padrão; os RBs continuam sem `8728` e
  sem `write`. A expansão para mais RBs exige um proxy/entrada nova e medição
  de CPU/RAM do host.
- **Validação:** 4 containers `healthy`; `/health` 200 (`v1.4.1`);
  `https://nasnet.home.arpa/` 200; leitura de identidade/recursos/interfaces/
  rede 200 nos três RBs; `PUT /api/system/identity` rejeitado com
  `not enough permissions` e nome do RB inalterado. DNS, Homepage, Uptime Kuma
  id 15 e `health-check.sh` integrados.
- **Rollback:** `docker compose -f
  stacks/management/nasnet-panel/compose.yaml down`; remover DNS/Homepage/Kuma
  e, opcionalmente, `nasnet`/`nasnet-read` dos RBs. O MikroDash e a API-SSL
  `8729` não são afetados. Detalhes em
  `stacks/management/nasnet-panel/README.md`.

## ADR-033 — Cloudreve (armazenamento em nuvem pessoal) com SQLite, sem portas publicadas

- **Contexto:** havia demanda por armazenamento/compartilhamento de arquivos
  próprio (`drive.home.arpa`). O host é um i3 com 8 GB e load alto; o SSD raiz
  tinha ~58 G livres. O HD USB de 1 TB é **exclusivo do LightNVR** (não pode ser
  usado). O Compose oficial do Cloudreve publica `5212/6888`, usa
  `POSTGRES_HOST_AUTH_METHOD=trust` e `redis:latest` — incompatível com as
  regras de ouro.
- **Decisão (2026-12-08):** implantar `cloudreve` em `stacks/cloudreve/` com:
  imagem `cloudreve/cloudreve:4.19.1` fixada por digest
  (`sha256:5c6c5baf…ea2`); **SQLite embutido** e **sem Redis** (baixa
  concorrência, zero RAM extra, sem `trust`); rede `proxy` e **nenhuma porta
  publicada** (acesso só via Traefik, `Host(\`drive.home.arpa\`)`, `websecure`,
  TLS do CA local); middlewares `secure-headers@file,default-headers@file`
  **sem** `basicAuth` (a auth é a do Cloudreve, necessária a
  compartilhamentos/WebDAV); bind `/opt/docker/data/cloudreve` (700) →
  `/cloudreve/data`; `no-new-privileges` + `cap_drop: ALL`; cota inicial
  sugerida **10 GB**. DNS: `host-record=drive.home.arpa,192.168.18.254`
  (exige entrada explícita — sem wildcard). Backup: snapshot SQLite consistente
  (`scripts/cloudreve-db-snapshot.sh`, timer 05:35, retenção 7) consumido pelo
  restic (05:37), com `uploads/` também no restic. Firewall, `fstab`/LUKS/LVM e
  o HD do NVR **intocados**.
- **Alternativas:** (a) Compose oficial — rejeitado (trust, `redis:latest`,
  portas publicadas); (b) reusar `dooria-postgres` — rejeitado (quebra de
  isolamento/credenciais); (c) Postgres/Redis dedicados — rejeitado por ora
  (RAM apertada; migrar só se a concorrência exigir); (d) usar o HD de 1 TB —
  proibido (reservado ao LightNVR); (e) `basicAuth` no Traefik — rejeitado
  (quebraria compartilhamentos/WebDAV).
- **Consequências:** +1 container (**19/19** no total: 15 base + 4 DoorIA);
  ~135 MiB RAM em repouso; nova entrada DNS e novo timer de snapshot; dados no
  SSD sob cota. A imagem oficial roda como **root** no container — mitigado por
  `cap_drop: ALL`, `no-new-privileges` e ausência de portas de host.
- **Validação:** `compose config` OK; container `healthy`; `docker port` vazio;
  HTTPS `drive.home.arpa` 200 (via `--resolve`), HTTP→301, HSTS; `dig` via
  Pi-hole → `192.168.18.254`; snapshot SQLite `quick/integrity=ok`; timer
  `enabled/active`; `health-check` integrado (container WARN + HTTP).
- **Rollback:** `docker compose -f stacks/cloudreve/compose.yaml down`
  (preserva `data/cloudreve/`); remover `host-record` do Pi-hole e as entradas
  de inventário/Homepage/monitoramento. Detalhes em
  `docs/services/cloudreve/`.

## ADR-034 — Exposição pública do web do DoorIA (`sevilla.ai.slz.br`) via `.70`

- **Contexto:** o DoorIA (ADR-027) está em produção LAN-only por ADR-028. O
  proprietário requisitou acesso público **somente ao web** do DoorIA pelo IP
  público `200.80.127.70` (DNS `sevilla.ai.slz.br`), mantendo o painel NOC no
  `200.80.127.91` (`noc.ai.slz.br`). O ingress público do site SFO é o Traefik
  do host `noc` (`10.10.0.185`); o **RB-SFO-Enlace** (`10.0.18.1`) faz DNAT
  `200.80.127.70:443 → 10.10.0.185:443` (regra `NOC HTTPS WAN`). O Traefik do
  homelab (`192.168.18.254:443`) já serve `Host(sevilla.ai.slz.br) →
  dooria-app:3000` (inicialmente com cert autoassinado; agora Let's Encrypt via
  ACME TLS-ALPN-01 — decisão 4). A regra de ouro do `AGENTS.md` e o ADR-028
  proíbem WAN; este ADR é a autorização explícita exigida.
- **Decisão (2026-12-10):** autorizar **apenas o web (tcp/443)** do DoorIA:
  1. **RB-SFO** `dst-nat` `*17` (`NOC HTTPS WAN`): `200.80.127.70:443` →
     `192.168.18.254:443` (nosso Traefik). O `.91`/`noc` permanece intacto.
     Como a regra de `filter`/`forward` existente (`NOC HTTPS WAN forward`) só
     aceitava `dst-address=10.10.0.185`, adicionou-se `*12`
     (`connection-nat-state=dstnat`, `dst-address=192.168.18.254`,
     `in-interface=bridge65-LinkSFO`, `tcp/443`, `action=accept`) antes do
     `FWD-default-deny`; sem isso o pacote DNAT'd caía no drop padrão.
  2. **Firewall do host** (`scripts/firewall.sh`): liberar **somente**
     `10.0.18.1/32` (RB-SFO, que mascara o tráfego vindo do `.70`) para
     `tcp/443` no `HOMELAB-INPUT` e no `DOCKER-USER`. Nenhuma outra porta ou
     origem muda; INPUT continua `drop` por padrão.
  3. **SIP/RTP/WSS/WebRTC** (`5060/udp`, `8089/tcp`, `8555`, `10000-10100/udp`)
     continuam **LAN-only**; softphone remoto só via VPN (segmento do ADR-028
     inalterado).
  4. **TLS confiável:** o router `sevilla` usa `certResolver: letsencrypt`
     (Let's Encrypt, validação **TLS-ALPN-01** na 443 — sem token de DNS e sem
     abrir `:80`), com `acme.json` (600) em `data/traefik`. Substitui o cert
     autoassinado do sevilla; `*.home.arpa` continua autoassinado (ADR-013) e
     o quiosque ancora por SPKI apenas `home.arpa`.
- **Alternativas:** (a) reverse-proxy no Traefik do NOC com cert válido —
  preferível para TLS, porém sem acesso de gestão ao `10.10.0.185` no momento;
  (b) tunnel Cloudflare — rejeitado (ADR-028/A3); (c) VPN ZeroTier — suportado,
  mas não atende ao pedido de URL pública. **Escolhido:** (0) direto via `.70`
  para o Traefik do homelab.
- **Consequências/riscos:** o Traefik do host fica alcançável na 443 pública;
  com `sniStrict` só são servidos SNIs com certificado (`sevilla.ai.slz.br` e
  `home.arpa`). O cert do `sevilla` é **Let's Encrypt válido**
  (`Verification: OK`), então não há aviso e o ServiceWorker funciona;
  renovação automática. Expor o web do DoorIA à
  internet agrega risco (UI/auth): mitigado pela autenticação da aplicação e
  pelo fail2ban do Asterisk; monitorar. Fechaduras, CFTV e SIP seguem sem WAN.
- **Validação (2026-12-10):** externamente (check-host.net) HTTP **3/3 nós
  `200`** via `200.80.127.70` e TCP 2/3 conectando em 0.35–0.54 s (nó `ro1`
  com timeout transitório); o leitor externo Jina retornou
  `Title: Enlace-DoorIA - Portaria Autônoma Inteligente`; fetch do RB-SFO a
  `https://192.168.18.254/` estabelece TLS. Handshake via `.70` retorna
  `issuer=Let's Encrypt (CN=YR2)` e `Verify return code 0 (ok)`; `/`,
  `/sw.js` (`application/javascript`) e `/api/v1/health` dão `200`. O quiosque
  passou a ancorar por SPKI **apenas** `*.home.arpa`. `iptables -S` mostra
  apenas `10.0.18.1 → tcp/443`; `noc.ai.slz.br` (`.91`) permanece 302.
- **Rollback:** RB-SFO `*17` de volta para `10.10.0.185`; remover a regra
  `10.0.18.1→443` de `scripts/firewall.sh` e rodar `firewall.sh apply`;
  reverter este ADR e a exceção na regra de ouro do `AGENTS.md`. Para o TLS:
  remover `certificatesResolvers` e o `certResolver` do router, restaurando o
  cert autoassinado (backup em `/root/traefik-acme-20261210-003616/`).

- **Nota (2026-12-23):** o ADR-036 autorizou o Cloudflare Tunnel
  exclusivamente para `home.ai.slz.br` (Homepage/LightNVR/AdGuard); a exposição
  direta do DoorIA em `sevilla.ai.slz.br` e o escopo SIP/RTP/WebRTC deste ADR
  permanecem inalterados.

## ADR-035 — Migração do Pi-hole para o AdGuard Home

- **Contexto (2026-12-15):** o Pi-hole v6 (Core 6.5/Web 6.6.1/FTL 6.8)
  atendia DNS/ad-block em `192.168.18.254:53`, com 29 registros locais,
  blocklist StevenBlack e upstreams `94.140.14.14`, `94.140.15.15`,
  `1.1.1.1`, `8.8.8.8`. A migração foi solicitada mantendo IP, porta,
  nomes e perfil de bloqueio.
- **Decisão:** substituir o Pi-hole pelo **AdGuard Home v1.0.2** (imagem
  fixada por digest) no mesmo IP/porta; UI/API em `adguard.home.arpa`
  (BasicAuth própria), alias de rede `pihole` e aliases web
  `pihole.home.arpa`/`pihole.homelab.local`. RouterOS, DHCP e firewall
  permanecem inalterados. Pi-hole parado e dados preservados para rollback.
- **Alternativas:** (a) manter Pi-hole — rejeitado pelo pedido de migração;
  (b) IP/porta novos — rejeitado (exigiria mudar RouterOS/DHCP e quebraria
  clientes); (c) rodar ambos na 53 — inviável.
- **Consequências:** 29 rewrites recriados; StevenBlack com 90.768 regras;
  filtro padrão do AdGuard e AdAway desativados; DNSSEC desligado (mesmo
  perfil); DHCP continua no RouterOS; health-check, scripts pre/post e
  Uptime Kuma passam a usar `adguard`; `/etc/hosts` do host ganhou
  `adguard.home.arpa`. PTR de `.254` deixa de ser sintetizado (cosmético).
- **Validação:** 19/19 containers healthy; DNS externo/local/bloqueio e TCP
  em `.254`; UI `adguard`/`pihole` 302 e API autenticada 200. `health-check`
  segue CRIT por load de CPU e WARN por SMART do HD do NVR (não regressão).
- **Rollback:** parar `adguard`, restaurar
  `configs/traefik/dynamic/pihole-redirect.yml` a partir de
  `/root/pihole-adguard-migration-20261215/` e subir `stacks/pihole`.

## ADR-036 — Acesso remoto autenticado via Cloudflare Tunnel (`home.ai.slz.br`)

- **Contexto (2026-12-23):** o proprietário requisitou acessar o dashboard e
  sistemas selecionados do homelab fora da LAN por
  `https://home.ai.slz.br/`, incluindo LightNVR e AdGuard Home em subcaminho.
  O ADR-028/ADR-034 e a regra de ouro original só admitiam WAN para o web do
  DoorIA via `.70`; o ADR-034 rejeitava tunnel Cloudflare naquele escopo. O
  tunnel foi implantado como autorização explícita posterior do proprietário e
  precisava deste ADR para não contradizer a política documentada.
- **Decisão (2026-12-23):** autorizar **exclusivamente** o Cloudflare Tunnel
  de saída para `home.ai.slz.br`:
  1. `cloudflared` **2026.12.2** (`/usr/bin/cloudflared`), unidade
     `cloudflared.service` enabled/active com
     `--no-autoupdate tunnel run --token-file /etc/cloudflared/token`; token
     `0600 root:root`.
  2. Public Hostname remoto `home.ai.slz.br` →
     `http://localhost:8082`, com
     `originRequest.httpHostHeader: 192.168.18.254`; WARP routing desabilitado.
     A configuração do túnel é remota (painel Cloudflare); não há sessão/API
     Cloudflare local para criar outros hostnames.
  3. Entrypoint Traefik `homelan:8082`; somente rotas atrás de
     `homepage-auth@file` (Homepage `/`, LightNVR `/nvr/`, AdGuard
     `/adguard/`). O Homepage é o gateway; NVR e AdGuard usam strip/reescrita
     de prefixo sem publicar novas portas. O Nginx do `painel-traefik` remove
     o header `Authorization` do Homepage antes do AdGuard, que mantém login
     próprio por cookie de sessão. Para o WebSocket público do NVR
     (`/go2rtc/api/ws`), cujo `Origin` público precisa casar com o `Host`, o
     nginx interno `:8082` restaura `Host: home.ai.slz.br`, mantém o cookie
     `session` e também remove o `Authorization` do Homepage.
  4. Nenhuma porta publicada, regra `DOCKER-USER`, NAT/port-forward ou rota do
     host foi adicionada; o túnel é outbound. `sevilla.ai.slz.br` continua no
     caminho direto `.70` do ADR-034, sem alteração; `nvr.ai.slz.br` não é
     usado (aponta para o NOC).
  5. Permanecem **LAN-only**: SIP/RTP/WebRTC e fechaduras do DoorIA;
     administração de Traefik, MikroDash, Nasnet, Home Assistant, ESPHome,
     Cloudreve e demais serviços. Qualquer novo hostname público exige novo
     ADR e autenticação na borda (no mínimo `homepage-auth@file`).
- **Alternativas:** (a) VPN ZeroTier já suportada — atende ao acesso técnico,
  mas não entrega a URL HTTPS pública solicitada; (b) DNAT/direto na 443 como
  o DoorIA — exigiria nova regra no firewall/roteador e ampliaria a superfície,
  evitado; (c) VPN no dispositivo/navegador — mesma limitação de UX.
  **Escolhido:** Cloudflare Tunnel de saída com autenticação na borda.
- **Consequências/riscos:** a Cloudflare termina TLS e atua como intermediária
  confiável; credenciais BasicAuth do Homepage e tráfego administrativo passam
  pelo edge. Não há Cloudflare Access/2FA nesta rodada; a proteção é o BasicAuth
  do Homepage somado aos logins próprios de AdGuard/NVR. O header
  `Authorization` do Homepage não é repassado ao AdGuard nem ao handshake
  WebSocket do NVR; AdGuard e NVR usam cookie de sessão próprio. O token do
  túnel permite alterar hostnames/configuração e deve permanecer `0600`;
  rotação exige atualizar `/etc/cloudflared/token` e reiniciar o serviço. O
  túnel não dá acesso à LAN além do entrypoint `homelan` e das rotas
  autenticadas.
- **Validação (2026-12-23):** `cloudflared` active/enabled, versão 2026.12.2,
  token `0600`; `https://home.ai.slz.br/` sem auth `401` e com auth `200`;
  NVR `/nvr/` e AdGuard `/adguard/` atrás de `homepage-auth@file`;
  `/adguard` → `308 /adguard/` e `/adguard/` sem sessão AdGuard →
  `302 /adguard/login.html`; containers healthy. **Atualização
  (2026-12-24):** o Nginx passou a remover o header `Authorization` herdado do
  Homepage antes do AdGuard (o envio da credencial errada ao AdGuard causava
  falhas e rate-limit); a senha `admin` foi rotacionada com segredo `0600`.
  Validados: login público `200`, `/adguard/` e `/adguard/control/status` com
  cookie `200`, sem cookie `401`, e BasicAuth direta na LAN `200`. Também em
  2026-12-24 a senha administrativa do LightNVR foi rotacionada no DB,
  sincronizada com o segredo e o seed do INI; o WebSocket público passou a
  retornar `101` e entregar MSE real (`avc1.4D0029`, frames binários) com o
  nginx interno `:8082`; sem auth/sessão `401`, chave/versão inválida `400` e
  `Origin` cruzado `403`. Sessões de teste foram revogadas; permaneceu apenas
  a sessão pré-existente. Também em 2026-12-24: `public-http-to-https`
  (`public-https-redirect.yml`) passou a redirecionar `CF-Visitor` HTTP para
  `https://home.ai.slz.br/...` com `308`, preservando path/query, e
  `lan-plain-headers` envia HSTS de 1 ano nas respostas HTTPS públicas, sem
  afetar a LAN direta; validados `/` e `/nvr/?x=1&y=2` com `Location` correta,
  LAN direta `200` sem redirect e HSTS em `/`, `/nvr/` e `/adguard/`.
  Ainda em 2026-12-24, `nvr-locales-public` foi ampliada para
  `^/locales/[^/]+\.(json|png)$` após os 18 PNGs de bandeiras do login
  (`/locales/<idioma>.png`) retornarem `404`; todos passaram a `200 image/png`,
  sem auth `401`, mantendo JSON e LAN direta. Para impedir a injeção do beacon
  Cloudflare Web Analytics em HTML público sem API/token Cloudflare, as rotas
  HTML de Homepage/NVR e o Nginx do AdGuard enviam
  `Cache-Control: private, no-store, no-transform`; assets preservam cache.
  Validado em Chromium headless: login NVR completo, zero requisições ao beacon
  e somente sessão `id=28` após logout.
- **Rollback:** `systemctl disable --now cloudflared`; remover
  `/etc/cloudflared/token`, `/etc/systemd/system/cloudflared.service` e
  `/usr/bin/cloudflared`; apagar o Public Hostname `home.ai.slz.br` no painel
  Cloudflare; opcionalmente remover as rotas públicas NVR/AdGuard e os links
  públicos do Homepage. Para reverter só o redirecionamento HTTPS/HSTS, remover
  `configs/traefik/dynamic/public-https-redirect.yml` e restaurar `homelan.yml`
  do backup `/root/backups/home-https-redirect-20261224-004657`. Nenhum
  firewall/porta do host precisa ser revertido.

## Pendências estruturais herdadas

- **A1** — backup off-site ausente (3-2-1 incompleto).
- **A2** — SSH apenas com senha; host preparado (`~/.ssh`), falta a chave
  pública do cliente para então desativar a senha.
- **M1** — RESOLVIDO: dashboard do Traefik com BasicAuth (`traefik-auth`).
- **M2/cap_drop** — RESOLVIDOS: imagens do AdGuard Home/LightNVR por digest e
  `cap_drop: ALL` em todos os containers (2026-10-03).

## ADR-037 — Exceção temporária: `PermitRootLogin yes` (2026-12-28)
- **Contexto:** acesso administrativo via `andreljp` + `su -` exigia duas
  etapas; foi solicitado acesso SSH direto como `root` por senha ao host
  `homelab` (`192.168.18.254`). A Auditoria 2026-12-28 (F-01) registrou que
  a senha é compartilhada entre `root`, `andreljp` e `su`, e que
  `/home/andreljp/.ssh/authorized_keys` está vazio.
- **Decisão:** alterar `/etc/ssh/sshd_config.d/99-hardening.conf` de
  `PermitRootLogin no` para `PermitRootLogin yes`, mantendo
  `PasswordAuthentication yes`, `MaxAuthTries 4`, `LoginGraceTime 30` e
  `fail2ban` `sshd`. Backup do arquivo anterior preservado em
  `/root/backups/auditoria-20261228-*/sshd/`; validado com `sshd -t`,
  `systemctl reload ssh` e login root direto.
- **Consequências:** revoga a intenção documentada na Etapa 16 e eleva a
  exposição de root na LAN/ZeroTier; o comentário do próprio arquivo e o
  `docs/network/current-network.md` passam a declarar a exceção.
- **Critério de revogação (obrigatório):** (1) provisionar chave Ed25519 em
  `/home/andreljp/.ssh/authorized_keys` e validar login sem senha;
  (2) separar/rotacionar as senhas de `root` e `andreljp`; (3) voltar
  `PermitRootLogin prohibit-password` e, depois, `PasswordAuthentication no`.
  Até lá, tratar a credencial compartilhada como segredo de máximo risco.
- **Alternativas rejeitadas:** `AllowUsers root` sem senha (bloqueia o acesso
  solicitado); abrir porta alternativa (aumenta superfície sem benefício).

### Atualização 2026-12-28 (progresso da revogação)
- Chave Ed25519 provisionada para `andreljp` em `/home/andreljp/.ssh/authorized_keys`
  (600, 700 no diretório), gerada localmente fora do host; login por chave
  validado com `BatchMode=yes` (`KEY_AUTH_OK`). Chave privada **não** reside no
  `homelab`.
- Permanece pendente, antes de revogar `PermitRootLogin yes`: separar/rotacionar
  as senhas de `root` e `andreljp` (hoje compartilhadas) e confirmar com o
  administrador a janela de desativação da senha de root.

### Encerramento da exceção (2026-12-28, mesmo dia)
- Confirmado via `grep -rlF '<SENHA_ANTIGA>'` que **nenhum** arquivo/script/automação
  dependia da senha compartilhada.
- Chave Ed25519 instalada em `/root/.ssh/authorized_keys` (2 chaves, 600) e em
  `/home/andreljp/.ssh/authorized_keys` (1 chave, 600); a chave privada foi
  gerada fora do host e **não** reside no `homelab`.
- Senhas de `root` e `andreljp` rotacionadas e separadas via `chpasswd`;
  `chage -M 90 -W 14` aplicado a ambas (expiração em 2027-03-28).
- `PermitRootLogin` revertido para `prohibit-password` com `sshd -t` e
  `systemctl reload ssh`; `sshd -T` → `permitrootlogin without-password`.
- Validação pós-mudança: root por chave → `uid=0`; root por senha →
  `Permission denied`; `andreljp` por chave → `uid=1000`;
  `andreljp` + `su -` com a nova senha de root → `uid=0`.
- **Resultado:** login SSH direto como root permanece disponível (por chave),
  sem credencial compartilhada e sem senha de root na rede. Critérios de
  revogação da ADR-037 integralmente satisfeitos.


### Reversão solicitada (2026-12-29)
- A pedido do administrador ("redefina a senha do acesso via ssh"), as senhas
  de `root` e `andreljp` foram redefinidas para a credencial compartilhada
  original e `PermitRootLogin` foi reabilitado para `yes`. O valor literal da
  credencial foi redigido deste documento em 2026-12-29 (auditoria).
- Validação: login SSH por senha confirmado para `root` (uid=0) e `andreljp`
  (uid=1000); `sshd -t`/reload OK; chaves Ed25519 preservadas.
- **Consequência:** a ADR-037 (encerramento da exceção) foi revertida; F-01
  volta a ficar ABERTO. Para fechar novamente: separar senhas, manter chave
  de andreljp, voltar `PermitRootLogin prohibit-password` e aplicar `chage -M 90`.
- **Nota de segurança (auditoria 2026-12-29):** a credencial compartilhada
  também é usada em `secrets/dooria/app.env` (`XPE_RTSP_PASSWORD`) e aparece no
  histórico público do GitHub; deve ser tratada como **comprometida** e
  rotacionada. Ver `/opt/reports/auditoria-20261229-senior.md` (P0).


### Decisão 2026-12-29 (17h) — reabilitação de senha SSH
- Após o endurecimento de 15:26 (`PasswordAuthentication no`,
  `PermitRootLogin prohibit-password`) aplicado como mitigação do incidente
  P0-01, o administrador relatou falha de acesso root por senha e optou
  explicitamente por **reabilitar `PermitRootLogin yes` e
  `PasswordAuthentication yes` mantendo a credencial compartilhada original**
  em `root` e `andreljp`, aceitando o risco P0-01 documentado na auditoria
  2026-12-29.
- Validação: `sshd -t` OK, reload OK, login SSH por senha confirmado para
  `root` (uid=0) e `andreljp` (uid=1000). Chaves Ed25519 preservadas;
  `chage -M 90 -W 14` do endurecimento de 15:26 mantido (expira 2027-03-29).
- Risco aceito: credencial compartilhada e já exposta publicamente permite
  acesso root direto por senha na LAN/ZeroTier. Reendurecer assim que a
  rotação de credenciais for concluída.
