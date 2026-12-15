# Etapa 31 — Backup off-site cifrado + restauração validada

Documentação da **Etapa 31** do Home Lab. Spec: `/tmp/etapa31.txt`.
A **Etapa 31.1** (spec: `/tmp/contiinua.txt` — ativação do off-site) é
rastreada na seção §12.

- **Status (Etapa 31):** CONCLUÍDA COM PENDÊNCIAS (backup local cifrado
  implementado e validado; destino **off-site ainda não existe** — pendência
  documentada).
- **Status (Etapa 31.1):** **NÃO CONCLUÍDA** — sem destino off-site real
  (declarado, não inventado); entregue a melhoria arquitetural das **units
  systemd versionadas** (`systemd/`, ver §12).
- **Data de execução:** 2026-10-07.
- **Tags:** `backup`, `restic`, `criptografia`, `RPO`, `RTO`, `retention`.

---

## 1. Estado anterior (diagnóstico)

Antes da Etapa 31:

- Existia **1 backup local** (mesmo SSD), via `/opt/scripts/backup-home-server.sh`:
  `tar.gz + SHA-256`, retenção de 2, inclui `secrets/`, para
  `/opt/docker/backups/system/` (cron 04:53).
- Existiam snapshots por serviço: HA (04:23), Mosquitto (04:23), ESPHome (04:33),
  Uptime Kuma (04:43) em `/opt/docker/backups/`.
- **Não existia** destino off-site (nenhuma montagem NFS/SMB, rclone, bucket).
- O backup local era **legível** (tar.gz sem cifragem) — risco para os secrets
  que contém.
- O HDD do NVR (`/opt/lightnvr-recordings`, 557 GiB livres) é **dedicado às
  gravações**; usá-lo como destino de backup traria competição de I/O e risco
  de perda simultânea — decisão de **não usar** (mantida).

## 2. Fontes de verdade e dados protegidos

### Classificação

| Categoria | Conteúdo | Decisão |
|---|---|---|
| **A — Reproduzível pelo Git** | `stacks/`, docs, `config/` (app), scripts, `.env.example`, não-sensíveis | **Não** duplicados no restic sem ganho (o repo Git é a cópia) |
| **B — Críticos (protegidos agora)** | `secrets/`, `.envs/`, `certs/`, `backups/` (tars consistentes), `data/lightnvr/etc-lightnvr` (ini + go2rtc.yaml), `data/management/uptime-kuma`, `data/management/mikrodash`, `/var/backups/mikrodash` (snapshot do SQLite), `/var/backups/lightnvr`, `/var/backups/dooria`, `data/pihole/config`, `data/traefik`, config legada de sistema (`/etc/cron.d`, units systemd), `/opt/scripts`, `/opt/reports` | **Backup restic cifrado** |
| **C — Grandes/descartáveis** | `/opt/lightnvr-recordings/` (312 GiB!), `data/lightnvr/var-log`, `www/`, `error.log` do kuma (146 MiB), `gravity*/pihole-FTL*` (regeneráveis), `*.bak-*`, `*.log`, `__pycache__` | **Excluídos** (justificativa abaixo) |

### Exclusões e justificativa

| Exclusão | Justificativa |
|---|---|
| `/opt/lightnvr-recordings/` | 312 GiB; não cabe em off-site; retenção local (3→2 dias) é política deliberada; requer decisão própria (não é backup de estado crítico) |
| `var-log/`, `*.log`, `*.log.?` | Logs regeneráveis, sem valor de reconstrução |
| `kuma error.log` (146 MiB) | Log de aplicação descartável |
| `gravity.db`, `pihole-FTL.db*`, `listsCache`, `*backups` | DBs regeneráveis pelo Pi-hole (`gravity`); estadística do FTL dispensa backup |
| `data/management/mikrodash/mikrodash.db*` ativo | O banco em voo (e `-wal`/`-shm`) não é consistente; usar o snapshot de `/var/backups/mikrodash` (ADR-031) |
| `*.bak-*`, `*.backups` | Cópias internas do próprio LightNVR (o banco ativo é que importa) |
| `lightnvr www/`, `models/` | Artefatos da imagem/instalação, regeneráveis |
| `__pycache__/`, `*.pyc`, `.git/` | Caches / histórico interno de repositórios aninhados |

## 3. RPO e RTO (documentados)

| Métrica | Valor | Fundamento |
|---|---|---|
| **RPO** | **24 h** | Timer diário às 05:37; em desastre perde-se no máximo o último dia de alterações dos dados críticos. |
| **RTO (serviço/estado)** | **~10 min** | Restore medido de 610 arquivos (241 MiB) em **8 s**; + subir container e validar. |
| **RTO (máquina completa)** | **1 dia útil** (estimativa conservadora) | Instalar Debian 13 + Docker + restaurar Git/secrets/restic + subir os 18 containers (14 base + 4 DoorIA) + validar — ver `REBUILD.md`. Hardware antigo, sem colaboração de banda prometida. |

## 4. Tecnologia escolhida — restic (justificativa)

| Critério | **restic 0.18** | borg 1.4 | rsync+tar (antes) |
|---|---|---|---|
| Criptografia nativa AES-256 | ✔ | ✔ | ✗ (ficava em claro) |
| Deduplicação (blocos) | ✔ | ✔ | ✗ |
| Compressão | zstd (padrão) | zstd | gzip por arquivo |
| Integridade | `restic check` (packs, snapshots, blobs) | `borg check` | sha256 do tar |
| Retenção granular | `forget --keep-daily/weekly/monthly --prune` | eu `prune` | manual (keep 2) |
| Restore testado | ✔ (feito, `--include` por serviço) | ✔ | ✔ (Etapa 17) |
| Suporte a remoto | SFTP/S3/B2/rclone **nativo** (ativação futura) | via `borg serve` | via rclone manual |

**Decisão:** restic — deduplicação + compressão + criptografia + integridade +
retenção + suporte nativo a futuros destinos off-site, com custo baixíssimo
(~120 MiB repo, CPU pouco usada). Instalado via apt (Debian 13), sem novos
serviços, sem exposição à WAN.

## 5. Arquitetura implementada

```
[cron local 04:23–04:53]  → snapshots por serviço (existente, legado "tar")
[backup-restic.timer 05:37] → backup-restic.service
        │  nice=10, ionice=idle, CPUQuota=50%, MemoryMax=512M
        ▼
   backup-restic.sh
        │
        ├─ restic backup /opt/docker /opt/scripts /opt/reports /etc/cron.d + units systemd  (exclusões §2)
        ├─ restic forget --group-by host --keep-daily 7 --keep-weekly 4 --keep-monthly 3 --prune
        ├─ restic check (integridade a cada execução)
        └─ grava timestamp em data/monitoring/state/backup-restic-last
                     ▼
        health-check.sh lê o timestamp → condição backup_restic (OK/WARN/CRIT)
```

- **Repositório:** `/var/backups/restic` (root:root `700`; senha
  `/var/backups/restic/.repo-password`, mode `600`).
- **Criptografia:** AES-256 do restic; a senha nunca sai deste servidor em
  claro e **não** está no Git.
- **Recuperação da chave:** a senha do repositório é guardada fora do Git
  (cópia de papel/gestor de senhas do operador — ver §8). Se ambas forem
  perdidas, os dados são irrecuperáveis: **guardar a senha em cofre físico**.
- **Automação:** systemd timer diário às **05:37** (`Persistent=true`, atraso
  0–180 s), após o último cron de backup (04:53). Service `oneshot` com
  `flock`, nice/ionice/cpu quota — não sobrecarrega o notebook.
- **Concorrência:** `flock /run/lock/backup-restic.lock` impede dupla execução.

## 6. Testes realizados (evidência)

### Backup
- 1ª execução: 467 arquivos, **252,8 MiB → 115,0 MiB** compactado, 28 s.
- 2ª execução (dedup): **1 arquivo novo, 8 s, 9 MiB** compactados.
- `restic check` em cada execução: **no errors were found** (2 snapshots).
- Repo: 2 snapshots (`6ef82418`, `92c78b6a`), 120 MiB em disco.
- Service via systemd: **exit 0, 2.27 s CPU, pico 43.6 MiB RAM**.

### Restore (obrigatório)
1. **Restore completo** para `/tmp/restic-restore-test`: 610 arquivos
   (241 MiB) em **8 s**. Permissões/ownership preservados
   (`traefik_pass.txt` → `600 root:root`; `mosquitto/passwd` → `640 0:1883`).
   *(Nota: `traefik_pass.txt` foi removido depois, na Etapa 34; restaurar
   snapshots anteriores ainda o traz de volta.)*
2. **Serviço específico** (mosquitto) via `--include`: 3 arquivos em **1 s**,
   perms `640 0:1883`.
3. **Integridade SQLite** do kuma.db restaurado:
   `PRAGMA integrity_check` = OK (tabelas `user`, `monitor`, …).
4. **Hashes comparados** produção × restaurado (7 arquivos críticos:
   secrets, mosquitto passwd, lightnvr.ini, go2rtc.yaml, esphome secrets,
   tar do sistema): **todos idênticos** (sha256).
5. Exclusões respeitadas: `var-log`, `kuma error.log`, `lightnvr-recordings`
   **ausentes** no snapshot — confirmado via `restic ls`.

### Cenário de desastre (conceitual)
Verificado que a documentação cobre o passo a passo completo em
`REBUILD.md` + `backups/system/recovery/RECONSTRUCTION.md`:
instalar Debian → Docker → restaurar Git (GitHub) → restaurar `secrets/`
e `/opt/docker` (do backup restic ou do tar) → restaurar `data/` →
subir containers → validar 9/9 healthy. Dependência que só existia na
máquina (units systemd, cron, `/opt/scripts`, `/opt/reports`) agora **fica
dentro do backup restic**.

## 7. Monitoramento

- `health-check.sh` ganhou a condição **`backup_restic`**:
  - OK se último snapshot ≤ 28 h;
  - WARN se > 28 h;
  - CRIT se > 52 h; CRIT se não houver registro nem repo.
- Validado: `[OK] Backup restic: ultimo ha 0h1m` no `health-current.txt`.
- Alimenta o `alert-engine.sh` automaticamente (condições ativas já consumidas).

## 8. Secrets e recuperação (estratégia)

- Guardados somente em `/opt/docker/secrets/` (600/700) e `.envs/` — fora do Git.
- A **senha do repo restic** (`/var/backups/restic/.repo-password`, 600) é o
  único segredo novo. Recuperação: **cópia em papel/gestor de senhas** guardada
  pelo operador (não é inventado mecanismo externo). Sem ela, o repositório é
  irrecuperável — aviso do próprio restic.
- O backup em si é o `secrets/` **cifrado**; ao restaurar, usam-se os arquivos
  originais (600) — nada em claro é reproduzido em relatórios.

## 9. Performance

- Backup incremental: **~8 s**, dedup evita reenviar os 240 MiB.
- Service: `Nice=10`, `IOSchedulingClass=Idle`, `CPUQuota=50%`,
  `MemoryMax=512M`; rodou com 2.27 s CPU / 43.6 MiB pico.
- `load5` registrado em ~10 durante o teste é **o baseline do kiosk Chromium**
  (conhecido, CRIT crônico) e **não** é atribuível aos 8 s do backup.
- Nenhum container impactado; 9/9 healthy ao final.

## 10. Pendências

- **PENDENTE — destino off-site real** (A1): não existe montagem NFS/SMB, rclone
  ou bucket no ambiente. A infraestrutura local **está pronta** (repo cifrado +
  restic com suporte a SFTP/S3/B2). Para ativar: definir o destino → montar por
  UUID numa pasta (`/mnt/backup-usb` ou remoto) → apontar
  `RESTIC_REPOSITORY`/`.repo-password` → rodar `restic backup` normal.
  Documentar na ativação. Procedimento pronto em `backups/PLANO-EVOLUCAO.md`.
- **Carga de CPU do console** (kiosk 4×4): não desta etapa; ver ROADMAP Etapa 35.
- Recomendação: substituir progressivamente a camada "tar legado" por restic
  (uma vez ativado o destino off-site), mantendo ambos até lá.

## 11. Veredito

> **CONCLUÍDO COM PENDÊNCIAS** — backup local **cifrado**, retenção, integridade
> e **restauro real validado** entregues. O item **off-site** permanece pendente
> por **ausência de destino real** (declarado, não inventado), com a infra
> preparada; ver §10.

## 12. Etapa 31.1 — ativação do off-site (spec `contiinua.txt`)

### 12.1 Estado oficial

> **NÃO CONCLUÍDA** (§2 do spec). Não existe destino off-site real no ambiente
> (verificado em 2026-10-07): sem montagens NFS/SMB/CIFS, sem `rclone`, sem
> credenciais S3/SFTP/WebDAV. A conectividade de saída está OK (HTTPS 200) —
> o que falta é **destino + credenciais reais**, que o spec proíbe inventar
> (§124-152). Registro 31.1 no ROADMAP.

### 12.2 Melhoria arquitetural entregue (independente do destino)

Para não depender de "a unit existe no servidor porque alguém criou
manualmente" (§12-13 do spec), as units do backup passaram a ter
**representação declarativa/versionada**:

```text
systemd/
├── README.md                  # instalação, verificação, rastreabilidade
├── backup-restic.service      # cópia fiel da unit instalada (sem secrets)
└── backup-restic.timer        # cópia fiel da unit instalada (sem secrets)
```

- Contêm **apenas** configuração não sensível (sem senha/token/chave).
- Instalação/verificação (`diff -q`, `sha256sum`) documentadas no `README.md`.
- O disaster recovery (`REBUILD.md` §2) deixa de depender "da unit que existe"
  — passou a reconstruí-las a partir do repo (passo 31.1 + tarefa antiga).

### 12.3 Pré-requisitos da ativação off-site (quando houver destino)

Documentado em §10 e em `backups/PLANO-EVOLUCAO.md`. Resumo do que será
exigido na aceitação (§22 do spec): destino off-site real → `restic backup`
remoto → `restic check` remoto → **restore remoto validado** (obrigatório) →
**teste sem o backup local** (simular `/var/backups/restic` perdido) →
documentação DR "notebook perdido" → monitoramento do estado remoto →
auditoria strings → commit → push. Prova de sucesso é a **recuperação**, não o
upload.

### 12.4 Revisão do spec `contiinua2` (2026-10-07) — itens independentes

Reinspeção do ambiente confirmou o estado anterior: **sem destino off-site**
(nada tinha mudado). O spec `contiinua2.txt` acrescentou tarefas que **não
dependem do destino** e foram executadas:

- **§4 Decisão de arquitetura (repo único vs separado).** Decidido
  **Opção B — repositórios separados** (local `/var/backups/restic` + remoto
  independente por destino), não "sync de cópia local". Motivos: isolamento
  entre meios (corrupção/erro operacional não propagam), recuperação
  independente, e `restic copy`/backup direto ao destino remoto com o mesmo
  padrão de exclusões. O repo remoto terá **a mesma retenção 7/4/3** (§14 do
  spec). Revisitar na ativação se o destino escolhido impuser outra forma
  (ex.: imutabilidade do lado do fornecedor).
- **§11 Hardening das units (executado e testado).**
  - `NoNewPrivileges=no` → **`yes`** (restic roda como root, sem setuid/caps —
    validado com execução real exit 0).
  - `ReadWritePaths` **restringido**: `/var/log` → **`/var/log/backup-restic.log`**
    (único arquivo de log do script; nada mais é escrito em `/var/log`).
  - Bug silencioso corrigido: `IOSchedulingClass=Idle` (maiúsculo) **era
    ignorado** pelo systemd → **`idle`** (minúsculo); `systemd-analyze verify`
    agora limpo.
  - Validação: `daemon-reload` + `backup-restic.service` executado —
    `Result=success`, exec 0, novo snapshot `4652d855` (475 arquivos, 16 s),
    health `backup_restic` OK.
- **§12 Retenção e `restic check`.** Medido com cache: **~2 s** com 2 snapshots.
  Custo desprezível → decido **manter `restic check` em toda execução** (nenhuma
  evidência de necessidade de separar em verificação periódica). Reavaliar se o
  custo crescer significativamente com o tempo (repo maior).
- **§13 NVR.** Reconfirmado via `restic ls`: **nenhum** `.mp4`/`.ts`,
  `var-log`/`lightnvr-recordings` no snapshot — gravações do LightNVR **não**
  são replicadas (decisão mantida; só dados estruturais).
- **tradução de espaço:** repo local estrutural = **120 MiB** (base de
  estimativa para o destino off-site).

### 12.5 Etapa 31.2 (spec `contiinua3`) — 2026-10-07

**Status: BLOQUEADA/PARCIALMENTE CONCLUÍDA** — o requisito crítico (destino
off-site real + credenciais) **não existe** (Fase 2 revalidada: sem
NFS/SMB/rclone/S3/B2/WebDAV; único host SSH `.254` é o RouterOS). Per spec
§1/§13/§14: documentado o bloqueio; avançadas apenas tarefas independentes.

Entregue nesta revisão 31.2:

- **Recomendação objetiva de destino** (`backups/PLANO-EVOLUCAO.md` §Pendência
  2): ordem de preferência **SFTP/VPS → Backblaze B2 → S3-compat → WebDAV**,
  com estimativas de custo/volume (repo ~127 MiB), critérios §4 e a lista
  exata das credenciais/autorizações que faltam.
- **REBUILD.md**: tabela "nível de comprovação" (testado vs NÃO testado) —
  restore de arquivos ✅, dados de apps ✅, off-site 🔴, serviços 🟡,
  reconstrução completa 🔴; novo fluxo "máquina nova a partir do off-site"
  (10 passos, marcado como **não comprovado** até a ativação).
- **RECOVERY.md §0**: aviso de que todos os comandos de restic usam o repo
  **local** e que backup local OK **não** implica remoto existente (§11 do
  spec).
- **Monitoramento (§11):** registrado no ROADMAP/SECURITY que a distinção
  local/remoto será adicionada ao `health-check.sh` **na ativação** (condição
  `backup_restic_remote_age`); não se cria condição falsa agora sem destino.

Pendente (bloqueado — exige destino real): backup remoto, snapshot remoto,
`restic check` remoto, restore remoto para `/tmp/restore-offsite-test/`,
teste de recuperação **sem** `/var/backups/restic`, procedimento de
recuperação comprovado em máquina nova, condição de monitoramento remoto.

### 12.6 Etapa 31.3 (spec `contiinua4`) — 2026-10-07 — auditoria corretiva + lacunas

**Status: CONCLUÍDA (correção documental + inventário; off-site segue
BLOQUEADO).** Nada de novo foi contratado/instalado. Produzida a **matriz de
fontes de recuperação** (Git × restic × legado × recriação manual) e corrigidas
sobrepromessas em `REBUILD.md` e `RECOVERY.md`.

**Achados e correções aplicadas:**

- **REBUILD.md §2**: o restore restic agora **inclui as units systemd custom**
  (`homelab-*`, `lightnvr-storage-guard.*`, `postboot-validate`,
  `docker.service.d`) que antes ficavam fora do `--include`; config pura do
  host (`fstab`, ssh, rede, grub, sysctl, daemon.json) corretamente **fechada
  ao tar legado** (não está no restic — sobrepromessa corrigida).
- **`backup-restic` units**: origem **Git** (`systemd/`), não restic — corrigida
  a afirmação "tudo isso está no backup restic e no tar".
- **Nova tabela §2.1**: origem + instalação + permissões + `daemon-reload` +
  ativação + teste + dependências para as 11 units/timers custom.
- **Nova matriz de fontes** no `REBUILD.md` (14 linhas: componentes, caminhos,
  presença em Git/restic/legado, lacuna).
- **RECOVERY.md**: seção "Fontes por tipo de item" (restic × legado × Git ×
  recriação) + notas em §13.

**Lacunas identificadas (NÃO resolvidas — decisão de recriação manual):**

1. **Console local (kiosk)** não coberto em **nenhum** backup: unit
   `homelab-kiosk.service`, `/usr/local/sbin/homelab-kiosk-x11`,
   `getty@tty1.service.d/autologin.conf`.
2. **`/usr/local/sbin`** sem backup: `net-apply-254.sh`, `net-rollback-254.sh`,
   `homelab-keyless-root.sh`.
3. **`lightnvr.db` sem snapshot consistente** (só cópia WAL no restic); HA e
   Uptime Kuma têm tar por serviço `.backup` consistente — LightNVR não tem.
4. `homelab-health.service/.timer` **só no restic** (não no legado, não no
   Git) — cobertura suficiente, mas ponto único de meio.

**Decisões (F3):** NÃO alterados exclusões, retenção, cron, timer, caminho do
repo ou limites (sem necessidade comprovada). Proposta registrada (não
implementada): adicionar backup consistente do `lightnvr.db` via
`sqlite3 .backup`/`sqlite3_analyzer` semelhante ao dos demais serviços —
requer aprovação (toca rotina ativa) e será avaliada em etapa própria.

**Critérios do teste independente (F5):** 13 itens do spec §7 registrados em
`REBUILD.md` (pendentes até existir destino real).

- Auditoria: `check-secrets.sh` OK (92 arquivos); `git status` limpo;
  `bash -n` dos scripts, `systemd-analyze verify` e `docker compose config`
  das stacks OK; health-check: único CRIT = `cpu_load` pré-existente do kiosk.
- Commit/push: ver `CHANGELOG.md` Etapa 31.3.

### 12.7 Etapa 31.4 (spec `contiinua5`) — 2026-10-07 — fechamento das lacunas de recuperação

**Status: CONCLUÍDA** (fechamento das lacunas kiosk + `/usr/local/sbin` via
versionamento declarativo; diagnóstico do `lightnvr.db`; **off-site segue
BLOQUEADO/NÃO IMPLEMENTADO**). Nenhum destino/credencial criado; nenhuma
alteração operacional ao LightNVR, rede, SSH ou firewall.

**O que fechou (Etapa 31.4):**

- **`host/` versionado no Git** — representação byte-a-byte (`cmp`) do estado
  do host que na 31.3 era **NENHUMA**: kiosk (unit `homelab-kiosk.service`,
  autologin `getty@tty1…`, `homelab-kiosk-x11`, `~/.xinitrc`, `~/.bash_profile`,
  `.fluxbox/*`, `homelab-kiosk`, `homelab-display` + links) e `/usr/local/sbin`
  (`net-apply-254.sh`, `net-rollback-254.sh`, `homelab-keyless-root.sh`).
  Sem secrets; perfil `~/.config/chromium-kiosk/` e CA do host ficam como
  **recriação manual** (nunca versionar). Instalação documentada em
  `host/README.md` (**NÃO TESTADA** de ponta a ponta → 🟡).
- **`REBUILD.md`**: respostas às 7 perguntas "Em uma máquina nova" + **matriz
  final de recuperação** (23 linhas com Git×restic×legado×tar×recriação×testado)
  + **classificação de recuperação** 🟢/🟡/🟠/🔴.
- **`RECOVERY.md`**: "Fontes por tipo" e §13 atualizados (kiosk/scripts agora
  Git; perfil/CA manual; LightNVR NÃO TESTADO; off-site BLOQUEADO).
- **`stacks/lightnvr/README.md`**: seção "Banco de dados" (diagnóstico).
- **`README-DOCUMENTATION.md`**, **CHANGELOG.md**, **ROADMAP.md**: atualizados.

**Diagnóstico LightNVR (sem implementar rotina — per spec §7/§16):**

- `lightnvr.db`: SQLite, 94 654 464 B (~94 MiB), **WAL ativo** (`-wal` ~4,7 MiB
  e `-shm` ao lado; mtime mudando continuamente — metadados de gravação).
- Ausência de `sqlite3` no host; o LightNVR **não** expõe API de backup
  consistente conhecida (o dir `lightnvr.db.backups/*.sqlite3` parou de receber
  arquivos em 2026-10-03 04:55 — não depender dele).
- **Estado**: o restic captura uma **cópia de arquivo em voo** (WAL), não um
  **backup consistente**; restore **jamais ensaiado**. Diferença explícita
  "arquivo copiado" × "backup consistente" registrada.
- **Proposta (não implementada — requer aprovação):** rotina de snapshot
  consistente do `lightnvr.db`:
  - **A — sem parada:** solução online via imagem Docker com `sqlite3`
    (ou instalação do pacote no host) executando `.backup`/`VACUUM INTO`
    contra o db em WAL (leitura apenas).
  - **B — com parada (janela segura confirmada):** `docker stop lightnvr` →
    cópia fria (`cp`; WAL já checkpointeado no close) → `docker start`.
    Impacto: gravação de vídeo pausa ~segundos; risco: nenhum ao db.
  - Critério de sucesso: marcador `PRAGMA integrity_check` = ok **e**
    `.backup` limpo (sem `-wal` residual); teste de restore em `/tmp` com o
    container parado. Rollback: rotina nova só *copia*; nunca altera o db ativo.
  - **NÃO EXECUTADO nesta etapa** (permitido apenas diagnóstico/spec §16).
- Registrado em `REBUILD.md` (matriz 🔴), `RECOVERY.md` (§13 NÃO TESTADO) e
  `stacks/lightnvr/README.md`.

**Achado de consistência (F8):** `net-apply-254.sh` referencia um
`net-rollback.timer` que **não existe** no host (`systemctl` → not-found; o
rollback atual é a chamada direta a `net-rollback-254.sh`). Registrado em
`host/README.md` — sem alteração de rede nesta etapa (proibida pelo spec).

**Validações (F15):** `check-secrets.sh` OK; `bash -n`; `cmp` byte-a-byte dos
16 arquivos `host/` × host; `systemd-analyze verify`; `docker compose config -q`.
Único CRIT de saúde: `cpu_load` pré-existente (Etapa 35). Commit/push:
`CHANGELOG.md` Etapa 31.4.

**Pendência que permanece (fora do escopo):** **off-site** (A1) — BLOQUEADO;
a próxima etapa será definida a partir desta auditoria (não iniciar aqui).

### 12.8 Etapa A1 — backup off-site real / estratégia 3-2-1 (spec `contiinua11`) — 2026-10-07

**Status: 🔴 BLOQUEADA (implementação)** — sem destino/credencial real. A
inspeção (Fase 1) revalidou: **não existe** montagem NFS/SMB/CIFS/SSHFS,
`rclone`, conta S3/B2/R2/Wasabi, VPS nem chave SSH de backup (a única chave do
host é a do RouterOS `.254`); `secrets/` não possui credencial de backup; fstab
é 100% local. Sem destino, o spec (§3/§25/§28) **proíbe inventar** credencial/
implementação — nada foi ativado.

Entregue nesta revisão A1 (independente do destino, sem credenciais):

- **Estimativas atualizadas** (repo local **257 MiB**, ~17,5 MiB/dia
  compactados → ~6–9 GB/ano) e tabela de destinos revisada em
  `backups/PLANO-EVOLUCAO.md`.
- **Desenho técnico consolidado** no `PLANO-EVOLUCAO.md` (Pendência 2):
  **Opção B — segundo repositório restic independente** (reafirma o §12.4:
  isolamento + restore independente); mesmas fontes/exclusões do local
  (snapshot **consistente** do `lightnvr.db`, nunca banco ativo em voo);
  retenção remota **igual à local 7/4/3**; credenciais de escopo mínimo fora
  do Git e senha de repo **independente**; proteção contra exclusão
  (credencial sem delete + Object Lock/versionamento/`append-only`, a testar
  na ativação); orquestração prevista `backup-restic-offsite.{service,timer}`
  espelhando o hardening local (**não ativada**); comportamento em falha
  (off-site nunca mascara o local); monitoramento `backup_restic_offsite`
  (**só na ativação**, sem condição falsa); **RPO/RTO off-site NÃO COMPROVADO**;
  **checklist de ativação em 8 passos** (init → backup → check → restore remoto
  `/tmp` → independência → units → health → commit).
- **RPO/RTO**: ver §3 — RPO local 24 h / RTO serviço ~10 min (comprovados);
  RTO máquina completa **1 dia útil (estimativa, não comprovado)**; **restore
  remoto NÃO COMPROVADO** até existir destino.

**A1 não é declarada concluída.** 3-2-1 só será declarada com cópia independente
do host **e** restore remoto comprovado (§17/§18 do spec).

---

### 12.9 Revisão 2 da A1 (spec `contiinua12`) — 2026-10-07

**Status: 🔴 BLOQUEADA (mantido)** — reinspeção confirmou: nenhum destino
NFS/SFTP/S3/B2/R2/Wasabi, sem credenciais de backup, sem VPS, sem `rclone`;
repo local 257 MiB / 4 snapshots íntegros; timers ativos. Sem destino, o spec
(§1/§36) proíbe simular/declarar — **nada foi ativado**.

Entregue nesta revisão (independente do destino):

- **Benchmark das estratégias restic (§12)** — medido com repos temporários em
  `/tmp` (removidos): **A — backup direto** 102 MiB → 11 s / 81 MiB pico;
  **B — `restic copy`** 416 MiB (169 MiB packed) → 46 s / 131 MiB pico.
  **Decisão: Estratégia A (backup remoto direto ao 2º repo independente)** —
  custo equivalente, B depende do repo local íntegro antes da cópia (fere a
  independência §22) e A reusa o padrão validado de `backup-restic.sh`.
  Detalhe em `backups/PLANO-EVOLUCAO.md` (Revisão 2).
- **Auditoria `/opt/reports` (§10)** — 6 relatórios da Etapa 11 com **12
  credenciais RTSP vivas** → redigidas no host (12 → 0); validade **NÃO
  TESTADA** (lockout `cam-02`); **rotação = requisito M4**; `go2rtc.yaml` de
  runtime está em `data/` (gitignored) — 0 credenciais RTSP em arquivos
  versionados; relatórios permanecem no restic cifrado, agora sem credencial.
- **Nomenclatura 31.1 (§27)** — títulos corrigidos para "preparação/hardening
  da ativação" em `ROADMAP.md`/`CHANGELOG.md` (histórico preservado).

**Pendências que seguem bloqueando (§30/§31 do spec):** destino remoto real +
credenciais + autorização de custo; depois backup remoto → `restic check`
remoto → restore remoto real → teste de independência. **Restore remoto,
independência e 3-2-1: NÃO COMPROVADOS.** Rebuild completo continua 🔴
(NÃO TESTADO).

---

### 12.10 Revisão 3 da A1 (spec `contiinua13`) — 2026-10-07

**Status: 🔴 BLOQUEADA (mantido)** — reinspeção confirmou nenhum
destino/credencial (nada ativado; §34 proíbe inventar fornecedor/bucket/preço).
Executado o que não exige credenciais:

- **§6/§7 — preços atuais pesquisados** (fontes datadas, `PLANO-EVOLUCAO.md`
  Revisão 3): B2 **$6,95/TB** (10 GB grátis, API grátis desde 05/2026, sem
  duração mínima) · R2 **$0,015/GB** + free tier 10 GB, egress grátis ·
  Wasabi **$7,99/TB com mínimo de 1 TB e 90 dias de duração** · VPS
  **€2,21–5,49/mês**. **Decisão: 1) B2, 2) R2, 3) VPS/SFTP; Wasabi
  rejeitado** (mínimo de 1 TB + 90 dias conflitam com prune e com 0,26 GB).
- **§8 — delete × prune × imutabilidade resolvido:** host com credencial
  **sem delete** só cria (backup não apaga nada); `forget`/`prune` rodam
  **fora do host** com credencial destrutiva do operador; Object Lock/
  versionamento a **testar na ativação**; risco aceito: flood de gravação.
- **§9 — SFTP puro NÃO é append-only** (POSIX não separa criar × deslink;
  restic gerencia locks) — design documentado (`rest-server --append-only`,
  snapshot no VPS, ou B2/R2 direto): **NÃO COMPROVADO** sem VPS.
- **§13 — config comum implementado:** `scripts/restic-backup-common.sh`
  (fontes/exclusões/tag/retenção) + `backup-restic.sh` refatorado;
  **paridade comprovada** com dois backups reais (`ls` idêntico exceto o
  novo arquivo; 12 fontes/23 exclusões iguais; rc=0; check/stamp OK). Fonte
  única p/ local + futuro remoto.
- **§17 — `backup_restic` → `backup_restic_local`** (health-check +
  RECOVERY; rc=0 🟢); `backup_restic_offsite` continua não criada (sem
  implementação → condição falsa proibida). **§18:** `restic check` diário já
  é observável pelo stamp (só escrito após check OK).
- **§25 — correções históricas:** "8/8/8 containers" → **9/9** em
  `FAILURE-SCENARIOS.md`/`SECURITY.md` (9/9 `no-new-privileges`+
  `cap_drop:ALL` verificados por `docker inspect`); linha histórica do
  `RESILIENCE.md` anotada com contexto (sem apagar histórico). **§10:**
  reconfirmação — **0** credenciais RTSP vivas em `/opt/reports`; **M4
  (rotação) segue obrigatória**.
- **§14/§15:** units `backup-restic-offsite.{service,timer}` **não criadas**
  (só após infra definida); sequência 05:29 → 05:37 → 05:47 proposta.

**Critério §1/§32 não atendido:** sem destino remoto real, restore remoto e
independência, **3-2-1 segue NÃO COMPROVADA**. Rebuild 🔴 NÃO TESTADO.

---

### 12.11 Ativação — verificação de destino (spec `contiinua14`) — 2026-10-07

Spec de **ativação real** (§5/§29: sem destino, **PARE**). Verificação
exaustiva do host → **destino/credencial/autorização de custo INEXISTENTES**
→ nada foi implementado: **sem** `scripts/backup-restic-offsite.sh`, **sem**
units `backup-restic-offsite.*`, **sem** condição falsa
`backup_restic_offsite=OK`, **sem** declaração de 3-2-1.

- **§5 varredura (todas as rotas de destino)**: `secrets/` só
  alerting/esphome/mosquitto/pihole/traefik (nenhuma credencial de backup);
  sem NFS/CIFS/SSHFS (`findmnt`/`fstab`), sem `rclone`/`s3cmd`/`mc`/`b2`,
  sem env `AWS_*`/S3, sem chave SSH de backup (só RouterOS), sem cron restic,
  sem units/condição off-site; `git status` limpo (`cc58557`).
- **§12 segredos**: `check-secrets.sh` **OK (114 arquivos)**; RTSP re-auditado
  — **0 credenciais reais** em `/opt/reports` (só placeholders
  `<redacted>`/`<host>`); varredura ampla (`AKIA…`/`ghp_…`/`sk-…`/`BEGIN …
  PRIVATE`) em `docs/`, `host/`, `systemd/`, `scripts/`, `backups/` = **0**.
  **M4 (rotação da credencial RTSP) segue pendente.**
- **§22 validação verde**: `bash -n` ×4 · `systemd-analyze verify` OK ·
  `docker compose config -q` **todas as stacks** · `restic check
  --read-data-subset=2%` local **no errors** (4 snapshots, retenção 7/4/3) ·
  health-check **rc=0** (`backup_restic_local` 🟢) · **9/9** containers
  `healthy` · timers OK (05:29/05:37) · stamp `backup-restic-last` atual ·
  journal/logs sem erros reais. CRIT único = CPU `load5` (**pré-existente**).
- **Housekeeping do monitoramento**: `data/monitoring/state/backup_restic.state`
  (chave antiga pós-rename) era re-normalizado a `0 … condicao normalizada`
  pelo loop de recuperação do `alert-engine.sh:136-148` (por design) — órfão
  **removido**; o pipeline segue apenas com `backup_restic_local`
  (`active-conditions.tsv`).

**§25 (16 questões): sem backup remoto, restore remoto, independência,
imutabilidade, RPO/RTO remoto e 3-2-1 — todos NÃO COMPROVADOS; rebuild 🔴
NÃO TESTADO.** Próximo passo: checklist de ativação (`§10` de
`backups/PLANO-EVOLUCAO.md`) quando existir destino autorizado.

---

### Transição 31.4 → 31.5 (2026-10-07)

A proposta A (snapshot online, sem parada) foi **implementada e comprovada na
Etapa 31.5** (`docs/stages/031.5-lightnvr-db-backup.md`): snapshot consistente
via **SQLite Online Backup API** (python3 do host, leitura só) →
`/var/backups/lightnvr/lightnvr-*.db` (na 31.5 o restic **abortava sem snapshot
recente**; desde a **31.6** o comportamento vigente é **self-heal** — sem
snapshot válido o próprio restic gera e só aborta se não conseguir, ver bloco
abaixo); restore via restic **ENSAIADO** (`integrity_check=ok`,
65 tabelas/191 índices). A opção B (frio, com parada) ficou como **fallback
documentado** apenas. `REBUILD.md` (matriz LightNVR 🔴→🟢) e `RECOVERY.md` §13
atualizados. Off-site (A1) **continua o único 🔴**.

> **Etapa 31.6 (2026-10-07):** orquestração endurecida — `backup-restic.sh`
> ganhou **self-heal** (gera o snapshot se ausente/velho e só aborta se não
> conseguir), tratamento de erro explícito no snapshooter, stamp só após
> sucesso, espaço ≥ 200 MiB, health-check CRIT para snapshot inválido e
> correção do restore (`docker stop lightnvr` — não existe `lightnvr.service`).
> Ver §13–§15 do doc 031.5. RPO 24–26 h e o **off-site seguem inalterados**.