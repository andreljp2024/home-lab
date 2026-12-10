# ROADMAP — Home Lab

Referência oficial da evolução do projeto a partir da **Etapa 30.1**.

> Regra: somente etapas cujo histórico foi **confirmado** no projeto/CHANGELOG
> são listadas em "Etapas concluídas". Lacunas são marcadas como
> "Histórico não recuperado nesta etapa." — nada é preenchido por suposição.

---

## Etapas concluídas

O histórico das etapas 02–30 está registrado em `CHANGELOG.md` e nos
relatórios em `/opt/reports/` (`etapa-NN-*.txt`).

| Etapa | Título | Fonte de confirmação |
|---|---|---|
| 01 | Fundação / levantamento inicial | Histórico não recuperado nesta etapa. |
| 02 | Debian 13 (trixie) | `CHANGELOG.md`; `reports/etapa-02-debian13.txt` |
| 03 | Docker | `CHANGELOG.md`; `reports/etapa-03-docker.txt` |
| 04 | Estrutura Docker | `CHANGELOG.md`; `reports/etapa-04-docker-estrutura.txt` |
| 05 | Traefik | `CHANGELOG.md`; `reports/etapa-05-traefik.txt` |
| 06 | Pi-hole | `CHANGELOG.md`; `reports/etapa-06-pihole.txt` |
| 07 | RouterOS (MikroTik) | `CHANGELOG.md`; `reports/etapa-07-routeros-pihole.txt` |
| 08 | VPN (ZeroTier, ADR-030) | `CHANGELOG.md`; `reports/etapa-08-vpn.txt` |
| 09 | LightNVR e armazenamento | `CHANGELOG.md`; `reports/etapa-09-lightnvr-storage.txt` |
| 10 | Autorização + preparação LightNVR | `CHANGELOG.md`; `reports/etapa-10-*.txt` |
| 11 | Câmeras | `CHANGELOG.md`; `reports/etapa-11-*.txt` |
| 12 | Capacidade do LightNVR | `CHANGELOG.md`; `reports/etapa-12-*.txt` |
| 13 | Home Assistant | `CHANGELOG.md`; `reports/etapa-13-homeassistant.txt` |
| 14 | MQTT (Mosquitto) | `CHANGELOG.md`; `reports/etapa-14-mqtt.txt` |
| 15 | ESPHome | `CHANGELOG.md`; `reports/etapa-15-esphome.txt` |
| 16 | Hardening (firewall/SSH/kernel) | `CHANGELOG.md`; `reports/etapa-16-hardening.txt` |
| 17 | Backup e recuperação | `CHANGELOG.md`; `reports/etapa-17-backup-recuperacao.txt` |
| 18 | Monitoramento | `CHANGELOG.md`; `reports/etapa-18-monitoramento.txt` |
| 19 | Manutenção | `CHANGELOG.md`; `reports/etapa-19-manutencao.txt` |
| 20 | Alertas | `CHANGELOG.md`; `reports/etapa-20-alertas.txt` |
| 21 | Auditoria completa | `CHANGELOG.md`; `reports/etapa-21-auditoria-completa.txt` |
| 22 | Home Assistant (automações) | `CHANGELOG.md`; `reports/etapa-22-homeassistant-automacoes.txt` |
| 23 | Consolidação do LightNVR | `CHANGELOG.md`; `reports/etapa-23-lightnvr-consolidacao.txt` |
| 24 | Recuperação e resiliência | `CHANGELOG.md`; `reports/etapa-24-*.txt` |
| 25 | Documentação completa | `CHANGELOG.md`; `reports/etapa-25-documentacao.txt` |
| 26 | Segurança M1–M5 / aceite | `CHANGELOG.md`; `reports/ETAPA-26-ACEITE-FINAL.md` |
| 27 | Homepage (painel central) | `CHANGELOG.md`; `reports/etapa-27-homepage.txt` |
| 28 | Uptime Kuma | `CHANGELOG.md`; `reports/etapa-28-uptime-kuma.txt` |
| 29 | Console local (Fluxbox + Chromium) | `CHANGELOG.md`; `reports/etapa-29-console-local.txt` |
| 30 | Display, rotação e HDMI | `CHANGELOG.md`; `reports/etapa-30-display-hdmi.txt`; `docs/stages/030-display-hdmi.md` |
  | 30.1 | **Versionamento Git + GitHub** | Este repositório |
  | 31 | **Backup cifrado local (restic) + restauração local validada — off-site NUNCA ativado (ver A1)** | `CHANGELOG.md`; `docs/stages/031-backup-offsite.md` (**PARCIAL** — entregues backup local cifrado, snapshot consistente do LightNVR e restore **local** validados (31.1–31.7.1); **o destino off-site nunca existiu**, apesar do título original da etapa; ativação = A1 🔴 BLOQUEADA) |
  | 31.1 | **Preparação/hardening da ativação do backup off-site (restauração remota ainda NÃO validada)** | `docs/stages/031-backup-offsite.md` §12 (**NÃO CONCLUÍDA**: sem destino off-site real — entregues units systemd declarativas em `systemd/` + hardening §11/§12/§13) |
  | 31.2 | **Fechamento do off-site + recuperação independente + auditoria final** | `docs/stages/031-backup-offsite.md` §12.5 (**BLOQUEADA/PARCIAL**: sem destino off-site real — entregue recomendação de destino, nível de comprovação em REBUILD, distinção local/remoto) |
  | 31.3 | **Correção do runbook + auditoria das fontes de backup + preparação do off-site** | `docs/stages/031-backup-offsite.md` §12.6 (**CONCLUÍDA** — matriz Git×restic×legado, restore corrigido, lacunas kiosk/`/usr/local/sbin`/lightnvr.db documentadas; off-site **continua bloqueado**) |
  | 31.4 | **Fechamento das lacunas de recuperação: kiosk, scripts de host e consistência do runbook** | `docs/stages/031-backup-offsite.md` §12.7 (**CONCLUÍDA** — estado do host versionado em `host/` (kiosk + `/usr/local/sbin`), matriz final e classificação em REBUILD, diagnóstico LightNVR sem implementação; off-site **continua bloqueado**) |
  | 31.5 | **Backup consistente e recuperação do LightNVR DB** | `docs/stages/031.5-lightnvr-db-backup.md` (§1–§12) (**CONCLUÍDA** — snapshot via SQLite Online Backup API + timer 05:29 + health-check; restic passa a usar `/var/backups/lightnvr` e foi **projetado (na 31.5) para abortar sem snapshot recente** — comportamento vigente **desde a 31.6** é **sem snapshot válido → self-heal → aborta só se não conseguir gerar**, ver 31.6; restore via restic **ENSAIADO** com `integrity_check=ok`; off-site **continua bloqueado**) |
  | 31.6 | **Hardening da orquestração do backup LightNVR** | `docs/stages/031.5-lightnvr-db-backup.md` §13–§15 (**CONCLUÍDA** — **self-heal** no `backup-restic.sh` (Opção C), erro explícito `if ! cmd; exit 1` no snapshooter, stamp só após sucesso, espaço ≥200 MiB; `ReadWritePaths` no `backup-restic.service`; health-check CRIT p/ snapshot inválido (magic header/<1 MiB); restore corrigido p/ `docker stop lightnvr` (não existe `lightnvr.service`); permissões verificadas root:root/755; RPO 26 h documentado; restore funcional do container 🟡 NÃO TESTADO; off-site **continua bloqueado**) |
  | 31.7 | **Endurecimento da validação do snapshot LightNVR + correção documental** | `docs/stages/031.5-lightnvr-db-backup.md` §16 (**CONCLUÍDA** — `SNAP_FRESH` agora associa **deterministicamente stamp → snapshot**: o snapshot mais recente (por nome `lightnvr-YYYYMMDD-HHMMSS.db`) deve estar a ≤600 s do stamp, ter **≥1 MiB** e **magic header SQLite** — um stamp ou arquivo "qualquer" nunca vale por snapshot; self-heal mantido; ROADMAP 31.5 corrigido (histórico preservado); off-site **continua bloqueado**) |

Etapas **anteriores à 01** e eventuais lacunas em 01:

> Histórico não recuperado nesta etapa.

Mudanças incrementais após a Etapa 30 (2026-10-03 → 06) — ver `CHANGELOG.md`:
IP fixo `.254`, auto-login do console, grade do NVR ordenada por IP, retenção
do NVR, tema do Homepage, kiosk no monitor externo (perfil `extend`), etc.

---

## Próximas etapas

Prioridade sugerida (a confirmar antes de abrir cada etapa):

1. **A1 — Implementar backup off-site real / completar a estratégia 3-2-1**
   (pendência A1; a Etapa 31.1 teve execução **parcial**: só as units
   `backup-restic` versionadas em `systemd/` + hardening — foi
   **preparação/hardening**, não ativação; o destino off-site **não** foi
   entregue). Motivo: hoje só existe backup local (cifrado com restic); queda
   física do host = perda total.
   _Estado (2026-10-07, Etapa A1 — specs `/tmp/contiinua11.txt` a
   `/tmp/contiinua14.txt`): **A1 BLOQUEADA (implementação)** — inspeção
   reiterada sem destino/credencial (sem NFS/SMB/SSHFS, sem rclone, sem
   S3/B2/R2/Wasabi/VPS, sem chave de backup; `secrets/` sem credencial).
   Entregues **recomendação + desenho técnico (Opção B restic, retenção
   7/4/3 igual, proteção contra exclusão, units off-site previstas,
   monitoramento e checklist de ativação)**; **revisão 2** (contiinua12)
   acrescentou **benchmark Estratégia A×B → decisão: backup direto ao 2º
   repo independente**, **auditoria `/opt/reports` (12 credenciais RTSP vivas
   redigidas → 0; rotação = M4)** e correção da nomenclatura 31.1, em
   `backups/PLANO-EVOLUCAO.md` e `docs/stages/031-backup-offsite.md`
   §12.8/§12.9. **Revisão 3** (contiinua13) acrescentou: **preços atuais
   pesquisados com fontes** (decisão 1) B2 $6,95/TB, 2) R2, 3) VPS;
   **Wasabi rejeitado** — mínimo 1 TB + 90 dias), **delete×prune×imutabilidade
   resolvido** (host só grava; prune só do operador fora do host), **design
   SFTP append-only (NÃO COMPROVADO)**, **config comum implementado e
   testado** (`scripts/restic-backup-common.sh`, paridade provada),
   rename `backup_restic`→`backup_restic_local` e refs "8/8"→9/9, em
   `backups/PLANO-EVOLUCAO.md` e `docs/stages/031-backup-offsite.md`
    §12.8–§12.10. **Ativação** (contiinua14): verificação §5 exaustiva sem
    destino → implementação **PARADA** (sem script/units/condição falsa);
    §22 verde + segredos OK; housekeeping (`backup_restic.state` órfão
    removido), doc §12.11. Nada ativado (sem inventar credenciais). A1 só
    fecha com **destino real + restore remoto comprovado**; 3-2-1 **não** é
    declarada antes disso._
    Procedimento em `docs/stages/031-backup-offsite.md` §10/§12.8–§12.11.
  2. **Etapa 32 — SSH por chave pública (pendência A2)** —
   desativar `PasswordAuthentication`. Motivo: reduzir superfície de ataque
   em acesso administrativo.
3. **Etapa 33 — Rotação/gestão de credenciais RTSP (pendência M4)** —
   `cam-02` (.14) está em lockout por tentativas. Motivo: restaurar o
   monitoramento CFTV completo.
4. **Etapa 34 — Exposição da credencial do painel Traefik** — **Concluída
   (ADR-026, 2026-10-08)**: removido o arquivo em claro
   `secrets/traefik/traefik_pass.txt`; a autenticação do painel passou a
   existir só como hash bcrypt (`traefik-auth.htpasswd`) e o harness
   `test-render.js` lê a senha do ambiente (`TRF_USER`/`TRF_PASS`).
5. **Etapa 35 — Carga de CPU do console (kiosk)** — o grid 4×4 com 10
   câmeras em software rendering + `go2rtc` mantém `load5 > 8` recorrente
   (CRIT no health-check/alert-engine, 2026-10-06). **Concluída
   (ADR-025, 2026-10-08)**: VA-API indisponível (Ironlake, sem `libva`);
   transporte já é MSE/WS; ISAPI bloqueado em 9/10 câmeras; grade menor
   não alivia (mantém as 10 câmeras visíveis). Decisão: o kiosk passa a
   exibir a **Homepage** (`kiosk.home.arpa`, estática, sem vídeo), saindo
   da grade ao vivo — Chromium **~126% → ~45%**, `load5` ~9,9 → ~5,9. A
   grade do NVR segue via `HOMELAB_KIOSK_URL`. Vídeo na TV fica limitado
   pelo hardware.
   - **Follow-ups (2026-10-08)**: (a) o launcher do kiosk passou a **zerar a
     sessão do Chromium** antes de cada start, para um desligamento sujo não
     restaurar o Live View em vez da Homepage; (b) o **WebRTC do LightNVR foi
     desabilitado** (`webrtc_disabled=true`) — no Live View o WebRTC não tem
     caminho de mídia na LAN (UDP 8555 não publicado; candidato `*:8555` = IP
     Docker), então a UI usava MSE/HLS via Traefik. **Superado em 2026-11-09**:
     WebRTC reabilitado na LAN (host 8556→8555, candidato
     `192.168.18.254:8556`, grade com substreams); ver ADR-029, `CHANGELOG.md`
     e `stacks/lightnvr/README.md`.
6. (Futuras) — VLAN, GenieACS, WA-AKG, Home Assistant (novas integrações),
   novas capacidades de IA/experimentação. Nenhuma será iniciada enquanto a
   base Git desta etapa não estiver consolidada.

---

## Política de etapas

A partir da Etapa 30.1, toda etapa segue o ciclo:

```text
INSPECIONAR → PLANEJAR → IMPLEMENTAR → TESTAR → DOCUMENTAR → AUDITAR → COMMIT → PUSH
```

Uma etapa somente é **concluída** após: implementação + testes + documentação
+ auditoria + commit.