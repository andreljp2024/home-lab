# PLANO DE EVOLUÇÃO DO BACKUP — pendências da Etapa 17

Este documento trata as pendências deixadas abertas ao final da Etapa 17
sem violar as regras da etapa (§25/§36/§40): **não comprar mídia, não
improvisar, não usar o HD do NVR como destino principal, não criar
timers automaticamente**. Aqui está o *como fazer* para cada item.

Resumo do estado atual: existe **1 backup local** (mesmo SSD), validado
e com restauração testada. Faltam **segunda mídia**, **cópia externa** e
**automação**.

---

## Pendência 1 — Mídia externa dedicada

**Situação:** BACKUP EXTERNO AINDA NÃO CONFIGURADO.
O único dispositivo externo é o HD USB do LightNVR (UUID `204f585b-…`),
reservado às gravações.

**Critérios de escolha da mídia:**
- capacidade ≥ 128 GB (hoje o backup tem ~7 MB; sobra folga para anos);
- conexão USB 3.0 ou rede (NAS);
- permitir cifragem do conteúdo (o backup contém secrets/tokens).

**Opções aceitáveis (quando o operador decidir adquirir/instalar):**
1. SSD/HD externo USB dedicado a backup (não o do NVR).
2. NAS da rede local com pasta de backup + snapshot.
3. Servidor de destino na LAN acessível por SSH/SFTP.

**Procedimento de ativação (quando houver a mídia):**
```bash
# 1. montar a mídia por UUID (nunca /dev/sdX) em /mnt/backup-usb
# 2. cifrar o arquivo antes de sair do SSD (ex.: age ou gpg)
age -R /root/.age-recipient.pub \
    /opt/docker/backups/system/home-server-<stamp>.tar.gz \
    > /mnt/backup-usb/home-server-<stamp>.tar.gz.age
# 3. gerar e copiar o checksum
sha256sum /mnt/backup-usb/home-server-<stamp>.tar.gz.age \
    > /mnt/backup-usb/home-server-<stamp>.tar.gz.age.sha256
# 4. validar a copia
sha256sum -c /mnt/backup-usb/home-server-<stamp>.tar.gz.age.sha256
```
> A chave privada de decifragem (`age`/`gpg`) **não** fica no servidor;
> guarde-a fora dele, senão a cópia externa é inútil.

**Retenção sugerida na mídia externa:** 8 a 12 semanas.

---

## Pendência 2 — Cópia off-site (fora do equipamento)

**Situação:** não existe. A regra 3-2-1 continua não atendida.
**Linha de base 2026-10-07 (medido na A1):** backup **local** cifrado com
restic operacional (`/var/backups/restic`, retenção 7/4/3, `restic check`,
restore local validado). Repositório local: **257 MiB em disco** (4 snapshots;
último snapshot processa ~493 MiB; **+~17,5 MiB compactados/dia** de dados
novos). Falta o **destino off-site real** (Etapas 31.1/31.2 e **A1** — spec
`/tmp/contiinua11.txt`).

### Recomendação objetiva (Etapa 31.2, §4)

Dado o volume estrutural do repositório restic (**257 MiB em disco, 2026-10-07**;
~493 MiB de dados processados no último snapshot; cresce **~17,5 MiB/dia**
compactados — dedup) e o hardware limitado, a recomendação é o
**destino externo mais simples compatível com restic**, nesta ordem de
preferência:

| Opção | Característica | Aproximação de custo (2026-10) | Observação |
|---|---|---|---|
| **SFTP em VPS existente/virtual** (KVM/OpenVZ mínimo) | 1 repositório restic via SFTP; banda dedicada; recuperação simples | US$ 3–6/mês (VPS 1 vCPU/1 GB/25 GB), sem custo de egress na maioria | Maior controle; precisa de 2 GB livres no disco |
| **Backblaze B2** | object storage compatível com restic nativo; ~127 MiB | ~US$ 0,006/GB/mês (~US$ 0,00–0,01/mês no volume atual) + egress | Barato; recuperação via restic B2; API key configuração |
| **S3 compatível** (Wasabi, Hetzner OSS, MinIO/Cloudflare R2) | object storage | R2: sem egress; Wasabi: US$ 6,99/TB/mês (~US$ 0,01/mês atual) | Restore em outra máquina idêntico ao restic |
| **WebDAV** (oVH/IBM/etc.) | restic suporta WebDAV | variável | Menos testado pelo projeto; exigir HTTPS |

**Não recomendado aqui:** NAS local na mesma LAN (não é off-site — não
protege contra perda física do imóvel/notebook), e mídia USB rotacionada
apenas (não atende automaticamente, embora seja válido como 3ª cópia).

**Critérios usados** (spec §4): custo mensal, capacidade, confiabilidade,
velocidade de upload/restauração, compatibilidade restic, segurança de
autenticação, isolamento de credenciais, risco de exclusão, recuperação em
máquina nova, lock-in. A opção **SFTP/VPS** é a mais simples de operar para
um administrador único e a recuperação (teste exigido §6) é direta; B2/R2 são
as mais baratas. A decisão final é do operador — **nenhuma credencial será
inventada ou criada sem o destino real autorizado.**

**Pré-requisitos concretos que faltam (para destravar a Etapa 31.2):**
1. Escolha do fornecedor por quem autoriza o custo (VPS/SFTP ou S3/B2/WebDAV);
2. As **credenciais reais** do destino (chave SSH, access/secret key, usuário/
   senha, endpoint/bucket), armazenadas fora do Git em `secrets/` (ou
   equivalente) com permissões mínimas;
3. A **senha do repositório restic remoto** — pode ser a mesma da local
   (cópia em papel/gestor) ou independente; documentar na ativação.

**Pré-requisito de cifragem:** nunca enviar o `.tar.gz` cru, pois contém
segredos. O destino remoto recebe somente **dados cifrados pelo restic**
(AES-256) + transporte seguro (SSH/SFTP ou HTTPS), autenticação mínima.

### Recomendação curta (Etapa 31.3 §6) — para decisão do operador

| Critério | Resposta |
|---|---|
| **Destino recomendado** | SFTP em VPS pequena autorizada (mais controlável) OU B2/S3-compat (mais barato). **Recomendação separada da configuração**; nada foi ativado |
| **Compatibilidade restic** | Versão instalada **0.18.0** suporta nativamente: **SFTP**, **B2**, **S3** (qualquer compatível), Swift, Azure, GCS, WebDAV e REST server — todas as opções da tabela são suportadas pela versão atual |
| **Custo estimado / premissas** | Repo local medido 2026-10-07: **257 MiB** em disco; ~17,5 MiB/dia compactados → ~0,5–0,75 GB/mês → ~6–9 GB/ano. VPS US$ 3–6/mês; B2 ≈ US$ 0,01/mês; R2/Wasabi ≈ US$ 0,06–0,15/mês + (R2 sem egress) |
| **Capacidade necessária** | **≥ 2 GB hoje** (repo + snapshot `lightnvr.db` ~100 MiB); recomendar **≥ 10 GB** para as janelas 7/4/3 de ~1 ano |
| **Autenticação** | Chave SSH dedicada (SFTP) ou access/secret key mínimo (B2/S3) — guardada fora do Git |
| **Proteção contra exclusão acidental** | SFTP: usuário dedicado sem `rm` + modo `append-only` do restic no servidor; B2: **Object Lock / versionamento**; S3: **versionamento** — decidir e **testar na ativação** (sem simular) |
| **Recuperação em máquina nova** | Critérios/fases do teste definidos em `REBUILD.md` §"Critérios do teste de recuperação independente" (13 itens, **PENDENTES**) |
| **Informações que o operador precisa fornecer/autorizar** | Qual destino manter; quem autoriza custo mensal; credenciais reais do destino; decisão sobre senha do repo remoto (mesma distinta); habilitar/negar imutabilidade |

> Estado: **recomendação + desenho técnico** (A1, 2026-10-07) — nenhum endereço,
> bucket, conta ou chave foi criado. O off-site permanece **BLOQUEADO** até o
> operador fornecer o **destino real + credenciais de escopo mínimo** (Etapas
> 31.1/31.2/31.3 e A1 não concluídas). Não declarar 3-2-1 enquanto não existir
> cópia independente do host **e** restore remoto comprovado.

### Desenho técnico da A1 (spec `/tmp/contiinua11.txt`, 2026-10-07)

Preparo seguro (não exige credenciais) — **nada foi ativado**. A implementação
só avança quando o operador autorizar/destino real existir.

**1. Arquitetura restic — Opção B (segundo repositório independente no destino
remoto).** Reafirma a decisão da 31.2 (§12.4). Motivos: isolamento entre meios
(corrupção/erro operacional não propagam), recuperação independente e
simplicidade operacional. Opção A ("um repo, dois destinos") não existe como
operação atômica no restic — equivaleria a dois backups; Opção C (`restic copy`
local→remoto) preserva o histórico exato, mas adiciona passos e é igualmente
segura — reservada como alternativa se o destino exigir.

**2. Mesmas fontes e exclusões do local.** O off-site replica o MESMO padrão do
`backup-restic.sh` local: paths críticos (`/etc/cron.d`,
`/etc/systemd/system/…`, `/opt/docker`, `/opt/reports`, `/opt/scripts`,
`/var/backups/lightnvr/lightnvr-*.db` [snapshot **consistente**]) com os mesmos
`--exclude` (incl. `/opt/docker/data/lightnvr/var-lib/lightnvr/data/database/`
ativa). **Nunca** o `lightnvr.db` ativo em voo; gravações do NVR continuam
excluídas. O snapshot válido é garantido pela orquestração 31.5/31.6/31.7
(self-heal + validações) — o off-site **não** introduce fonte nova.

**3. Credenciais (fora do Git).** Chave SSH dedicada (SFTP) ou access/secret
key de escopo mínimo (B2/S3). Guardadas fora do Git (a definir: `secrets/` com
permissão mínima ou equivalente), nunca em logs/args/README/CHANGELOG.
**Senha do repo remoto**: optar por **independente da local**; recuperação
documentada (papel/gestor) — sem isso, o repo remoto é inútil.

**4. Retenção remota — igual à local (7 diários + 4 semanais + 3 mensais).**
Custo desprezível neste volume (~6–9 GB/ano) e mantém janelas de restore
equivalentes. `forget --prune` diário. Reavaliar apenas se o destino cobrar
por operação/exclusão.

**5. Proteção contra exclusão.** Preferir **credencial sem permissão de
delete** entre host e destino (origem apenas grava/append + leitura para
restore; chave destrutiva fora do host). Complementos por fornecedor na
ativação e **testados** (não simulados): SFTP → usuário dedicado + modo
`append-only` do restic; B2 → Object Lock/versionamento; S3 → versionamento.
Não habilitar lock incompatível com `forget --prune` sem comprovar o fluxo.

**6. Orquestração prevista (systemd, NÃO ativado).**
```text
05:29 snapshot LightNVR (consistente) → validação (31.5/31.6/31.7)
05:37 restic LOCAL (backup-restic.service) → validação (restic check)
05:47 restic OFF-SITE (backup-restic-offsite.service) → stamp de sucesso
```
O off-site **não substitui** o local. Units espelham o hardening do
`backup-restic.service` (`NoNewPrivileges=yes`, `ProtectSystem=strict`,
`ReadOnlyPaths` nas fontes, `ReadWritePaths` somente `log`/cache do repo
remoto, `Nice=10`+`IOSchedulingClass=idle`+`CPUQuota`+`MemoryMax`,
`Persistent=true` no timer). Esqueleto só será criado **na ativação**, com os
paths reais (não copiar cegamente).

**7. Comportamento em falha.**
- Destino/Internet indisponível → local continua; off-site registra falha (nunca
  mascara o local);
- local falha → off-site **não** esconde (métricas separadas);
- snapshot inválido → nenhum banco ativo é enviado (fail-safe do local já
  protege o off-site);
- credencial inválida → `exit != 0`, sem degradação silenciosa;
- reboot / máquina desligada na janela → `Persistent=true` recupera a execução.

**8. Monitoramento.** Na ativação, adicionar ao `health-check.sh` a condição
`backup_restic_offsite` com stamp próprio (`backup-restic-offsite-last`),
estados OK/WARN/CRIT por frescor (análogo ao local). **Não** criar condição
falsa agora (não existe implementação); **não** rodar `restic check` pesado a
cada 5 min (usar o check da própria execução).

**9. RPO/RTO off-site: NÃO COMPROVADO.** RPO lógico será 24–26 h (mesmo do
local) quando ativo; RTO de máquina completa ~1 dia útil (estimativa
conservadora) — somente declarados após ensaio real de restore remoto (§17/§18
do spec). Não inventar valores.

**10. Checklist de ativação (executar na ordem, quando houver destino):**
1. Destino + credenciais de escopo mínimo + autorização de custo;
2. Repo restic remoto: `restic init` (senha independente, fora do Git);
3. `restic backup` remoto (mesmas fontes/exclusões) → `restic check` remoto;
4. **Restore remoto** para `/tmp/restore-offsite-test/` → conferir arquivos +
   `quiet/igualdade`; LightNVR: `quick_check`/`integrity_check` (65 tabelas/
   191 índices) — **sem** substituir banco de produção;
5. **Teste de independência**: sem `/var/backups/restic` local, restore apenas
   via destino remoto;
6. Units `backup-restic-offsite.{service,timer}` + `Persistent=true` + hardening
   → execução real → stamp;
7. `health-check.sh` com `backup_restic_offsite` → auditoria → commit → push →
   atualizar esta seção e o ROADMAP (A1 → 🟢).

> **2026-10-07 — tentativa de ativação (spec `contiinua14`):** verificação §5
> exaustiva → **etapa 1 deste checklist ainda ausente** (sem destino +
> credencial + autorização de custo). **Nada ativado** (sem script/units/
> condição falsa); checklist segue **pendente e íntegro**.

### Revisão 2 — spec `/tmp/contiinua12.txt` (2026-10-07)

Reinspeção confirmou o bloqueio (sem destino NFS/SFTP/S3/B2/R2/Wasabi, sem
credenciais, sem VPS, sem `rclone`). Entregue nesta revisão, tudo independente
do destino:

**a) Benchmark das duas estratégias restic (§12 do spec).** Medido em `/tmp`
com repositórios temporários (removidos ao final); fonte = snapshot LightNVR
de 102 MiB / snapshot local mais recente:

| Estratégia | Operação | Volume | Tempo | Pico de RAM |
|---|---|---|---|---|
| A — backup direto (fonte → repo novo) | `restic backup` | 102 MiB | 11 s | 81 MiB |
| B — `restic copy` (local → repo novo) | `restic copy` | 416 MiB (169 MiB packed, 1.193 blobs) | 46 s | 131 MiB |

**Decisão: Estratégia A — backup remoto direto ao segundo repositório
independente** (confirma o item 1 desta seção). Motivos: (i) o custo da A é
proporcional ao volume enviado, sem ganho relevante da B neste tamanho de repo;
(ii) a B **depende do repo local íntegro antes da cópia** — se o local for
perdido/corrompido antes do ciclo, o remoto não recebe aquele ciclo, o que
fere o requisito de independência (§22 do spec); (iii) a A reusa exatamente o
padrão já validado de `backup-restic.sh` (self-heal, validações, stamps) com
um 2º repositório. `restic copy` permanece como alternativa documentada para
destinos que a exijam.

**b) Auditoria dos relatórios em `/opt/reports` (§10 do spec).** 6 arquivos da
Etapa 11 (`etapa-11-{config-ui,lightnvr-camera01,camera-teste-validacao}.txt`
+ cópias em `final/relatorios-etapas/`) continham **12 ocorrências de credencial
RTSP ao vivo** (URL de streaming com senha no formato `user:senha@`) — a
redação da Etapa 25 cobria outros
arquivos. **Ação executada:** senha redigida nos 6 arquivos (alteração no host;
12 → 0 ocorrências vivas). **Validade da credencial: NÃO TESTADA** (evitar
tentativas de login e agravar o lockout da `cam-02`); **rotação segue como
requisito de segurança (M4)**, valendo para o pool todo. Verificado também:
a credencial de runtime vive no `go2rtc.yaml` (`data/`, **gitignored** — 0
credenciais RTSP em arquivos versionados). Os relatórios **permanecem** no
backup restic (cifrado) — decisão: manter (evidência das etapas), agora sem
credencial viva.

**c) Nomenclatura 31.1 (§27 do spec):** títulos em `ROADMAP.md` e
`CHANGELOG.md` ajustados para "preparação/hardening da ativação" (histórico
preservado; nenhuma fonte dizia 31.1 "concluída" — apenas o título era
ambíguo).

### Revisão 3 — spec `/tmp/contiinua13.txt` (2026-10-07)

Reinspeção mantém o bloqueio: **sem destino/credencial real** (nada foi
ativado; §34 do spec proíbe inventar fornecedor/bucket/preço). Executado o
que não exige credenciais:

**a) §6 — Preços atuais pesquisados (não inventados; acesso 2026-10-07):**

| Opção | Preço atual | Egress | Observações críticas | Fonte |
|---|---|---|---|---|
| Backblaze B2 | **$6,95/TB/30d** (≈ $0,00695/GB-mês); 10 GB grátis sempre | grátis até 3× o estoque médio (depois $0,01/GB) | **API calls grátis desde 01/05/2026**; upload grátis; **sem mínimo de duração**; S3-compatível (restic `s3:`); Object Lock disponível | backblaze.com/cloud-storage/pricing; anúncio 17/03/2026 |
| Cloudflare R2 | $0,015/GB-mês (standard); **free tier 10 GB-mês** | **grátis** | Class A $4,50/M · Class B $0,36/M; S3-compatível; versionamento; Object Lock a confirmar na ativação | developers.cloudflare.com/r2/pricing (atual. 01/10/2026) |
| Wasabi | $7,99/TB-mês (vigente desde 01/07/2026) | grátis (uso justo) | **mínimo cobrado = 1 TB → $7,99/mês fixos**; **duração mínima 90 dias** (objeto apagado antes é cobrado) | wasabi.com/pricing/faq; docs.wasabi.com "May 2026" |
| VPS/SFTP | Netcup pico **€2,21/mês** (1 vCPU/1 GB/30 GB); Hetzner CX23 €5,49/mês; Contabo $6,20/mês | tráfego incluso | exige construir proteção contra delete (§9) + manutenção/segurança do VPS | netcup.com/vps-lite; selfhostlife (31/08/2026); kuraberu (07/10/2026) |

**Custo projetado para este cenário** (repo 257 MiB; +6–9 GB/ano): B2 ≈
**$0/mês** por ~1 ano (dentro dos 10 GB grátis) → ~$0,07/mês; R2 ≈ **$0/mês**
no free tier → ~$0,15/mês aos 10 GB; Wasabi **$7,99/mês fixos**; VPS
**€2,21–5,49/mês**. Preços datados — revalidar na ativação.

**b) §7 — Decisão justificada:** 1º **B2** (mais barato por GB em escala,
sem mínimo de duração — compatível com `restic prune` —, API S3 nativa do
restic, Object Lock); 2º **R2** (free tier cobre ~1 ano, egress zero);
3º **VPS/SFTP** (controle, mas custo operacional real). **Rejeitado: Wasabi**
— mínimo de 1 TB cobra $7,99/mês para 0,26 GB guardados e os 90 dias de
duração mínima conflitam com `prune`. **Rejeitada a ordem por preço só**: B2
lidera por equilíbrio custo+imutabilidade+operação.

**c) §8 — Delete × prune × imutabilidade (resposta técnica):** para a
arquitetura-alvo (B2/R2, credencial operacional no host):

| Quem | Poder |
|---|---|
| Grava (backup) | **host** — credencial **sem delete** (só criação: Put/List/Read) |
| Lê / restaura | host (necessário p/ testes de restore) + operador |
| Apaga | **só operador** — credencial destrutiva **fora do host** |
| Executa `forget`/`prune` | **operador, fora do host**, periodicamente (ex.: mensal) |
| Altera retenção | operador (7/4/3, documentada abaixo) |

Coerência: `restic backup` **não apaga nada** (só cria objetos) → funciona
com credencial sem delete. `restic forget` apaga snapshots e `restic prune`
apaga blobs — **ambos exigem delete** e por isso **não rodam no host**.
Alternativa ainda mais simples (documentada): nunca dar delete ao host e
deixar o remoto crescer (6–9 GB/ano ≈ 45 GB em 5 anos ≈ $3/mês em B2).
Complementos de provedor a **testar na ativação** (não assumir): Object Lock
(governance) e/ou versionamento. **Risco aceito:** credencial sem delete
ainda permite **flood de gravação** (custo) — mitigar com alerta de
uso/cota do provedor.

**d) §9 — SFTP ≠ append-only (design — NÃO COMPROVADO):** no POSIX, criar e
deslink no mesmo diretório exigem o mesmo `write` no diretório-pai →
**SFTP puro com usuário dedicado não é append-only** (e o restic ainda
gerencia locks removendo arquivos). Caminhos viáveis, todos **NÃO
COMPROVADOS** até existir VPS: (1) **`rest-server --append-only`** no VPS
(modo nativo do restic que recusa DELETE; prune então roda em endpoint admin
separado) — recomendado; (2) SFTP puro + **snapshot no lado do VPS**
(ZFS/btrfs) — proteção por backup-do-backup; (3) **ir direto para B2/R2**
com credencial sem delete (preferido — ver §7/b). Respostas experimentais do
spec (gravar/restaurar/apagar/prune/atacante): **NÃO COMPROVADO** — sem VPS
para testar.

**e) §13 — Config comum implementado e testado:** novo
`scripts/restic-backup-common.sh` (fontes, exclusões, tag, retenção 7/4/3) +
`backup-restic.sh` refatorado para consumi-lo. Paridade comprovada com
**dois backups reais consecutivos**: `restic ls latest` idêntico **exceto**
`+ scripts/restic-backup-common.sh`; 12 fontes e 23 exclusões idênticas;
rc=0; retenção/check/stamp OK. O futuro `backup-restic-offsite.sh`
sourceará o mesmo arquivo — alteração de fonte/exclusão passa a ser **uma
única definição** para local e remoto (benefício > complexidade: decisão
justificada, §13).

**f) §17 — Monitoramento sem mentira:** condição local renomeada
`backup_restic` → **`backup_restic_local`** (`health-check.sh` +
`RECOVERY.md`); `backup_restic_offsite` continua **não criada** (sem
implementação → condição falsa proibida). Rename seguro: o `alert-engine`
consome `code\tkey\tmsg` genérico (dedup por chave); health-check rc=0 com
`backup_restic_local` 🟢.

**g) §18 — `restic check` observável:** já roda **diariamente** no job local
(após retenção, ~2 s com cache) e o **stamp só é escrito após check OK** —
o frescor do stamp observa backup **e** check no mesmo ciclo; check remoto
terá stamp próprio na ativação. **§15 — sequência proposta:** 05:29
snapshot → 05:37 local → **05:47 off-site** (`RandomizedDelaySec`,
`Persistent=true`, `IOSchedulingClass=idle`) — falha remota nunca mascara o
local (§16).

**i) §10 — reconfirmação:** **0 credenciais RTSP vivas** em `/opt/reports`
(placeholder do relatório rev.2 corrigido). Remoção de relatório **não**
substitui rotação — **M4 segue obrigatória**.

**Status: 🔴 BLOQUEADA** — destino/credenciais inexistentes; checklist de
ativação (10 passos acima) intacto.

---

## Pendência 3 — Gravações do LightNVR

**Situação medida em 2026-10-02:**
- `/opt/lightnvr-recordings`: **34 GB** em 1.365 arquivos `.mp4`;
- taxa de crescimento observada: **~33 GiB/dia**;
- retenção configurada: `retention_days = 30`, `mp4_retention_days = 30`,
  `max_size = 0` (ilimitado);
- HD: **916 GB**.

**Conclusão (risco):** a ~33 GiB/dia, 30 dias exigem ~1 TB > 916 GB.
Há risco de o disco **encher antes dos 30 dias**. NÃO alterei a
configuração nesta etapa (§6/§12 proíbem mexer na retenção). Decisões
recomendadas para o operador:
1. **Definir política**: ou reduzir `retention_days` (ex.: 14–21), ou
   definir `max_size` (ex.: 800 GB) para descarte automático por espaço.
2. **Não duplicar** no SSD (§6/§30): se as gravações forem consideradas
   importantes, o destino de cópia deve ser uma mídia **separada** do
   próprio HD de gravação (senão não protege contra falha dele).
3. Opção de cópia (quando existir esse destino): exportar apenas os
   eventos marcados/preservados, não o fluxo contínuo inteiro.

`CONFIGURAÇÃO DO NVR = backup` / `GRAVAÇÕES = armazenamento separado`.

---

## Pendência 4 — Automação (adiada propositalmente, §36)

Só criar o agendamento **depois** de existirem mídia externa e política
de retenção definitiva. Quando isso ocorrer, usar um destes (NÃO
instalar ainda):

**systemd timer (recomendado):**
```ini
# /etc/systemd/system/backup-home-server.service
[Unit]
Description=Backup do Home Server
After=docker.service

[Service]
Type=oneshot
ExecStart=/opt/scripts/backup-home-server.sh
```
```ini
# /etc/systemd/system/backup-home-server.timer
[Unit]
Description=Backup diario do Home Server

[Timer]
OnCalendar=*-*-* 04:40:00
Persistent=true

[Install]
WantedBy=timers.target
```
> 04:40 evita colidir com os backups das 04:23 (HA/Mosquitto) e 04:33
> (ESPHome).

**Alternativa cron:**
```cron
40 4 * * * root /opt/scripts/backup-home-server.sh >>/var/log/backup-home-server.log 2>&1
```

**Envio à mídia externa:** adicionar um segundo passo (rsync/age) ao
script ou um wrapper, com verificação de checksum e alerta em falha.

---

## Pendência 5 — Retenção definitiva

- Local (SSD): hoje `2` (atual + anterior) — manter enquanto o espaço
  for folgado (90 GB livres).
- Mídia externa: 8–12 semanas (quando existir).
- Gravações: definir em conjunto com a Pendência 3.

---

## Pendência 6 — Padronização dos backups por serviço

Já existem e foram **validados nesta revisão** (todos geram tar íntegro,
modo `600`, com retenção de 5):

| Serviço     | Script | Diretório |
|-------------|--------|-----------|
| Home Assistant | `/opt/docker/scripts/backup-homeassistant.sh` | `/opt/docker/backups/homeassistant/` |
| Mosquitto      | `/opt/docker/scripts/backup-mosquitto.sh`      | `/opt/docker/backups/mosquitto/` |
| ESPHome        | `/opt/docker/scripts/backup-esphome.sh`        | `/opt/docker/backups/esphome/` |
| Uptime Kuma    | `/opt/docker/scripts/backup-uptime-kuma.sh`    | `/opt/docker/backups/uptime-kuma/` |
| Homepage       | (backup interno do app)                        | `/opt/docker/backups/homepage/` |

Crons existentes: 04:23 (HA/Mosquitto), 04:33 (ESPHome), 04:43 (Uptime Kuma)
e 04:53 (sistema).
O backup consolidado (`backup-home-server.sh`) **inclui** esses dados no
arquivo principal, então é possível reduzir a frequência dos backups por
serviço — avaliar quando a automação principal for criada. Não remover
os scripts: servem de restauração rápida por serviço.

> **Lacuna FECHADA (Etapa 31.5):** o LightNVR passou a ter **snapshot
> consistente** do `lightnvr.db` via **SQLite Online Backup API**
> (`/var/backups/lightnvr/lightnvr-*.db`, retenção local 3, timer diário
> 05:29) — o restic usa essa fonte (desde a **31.6** com **self-heal**: se o
> snapshot estiver ausente/velho, o próprio backup o gera e revalida; **só
> aborta se não conseguir** — banco ativo nunca é copiado); restore
> via restic **ENSAIADO** (`integrity_check=ok`). O `database/` ativo está fora
> do source do restic. Ao padronizar os backups por serviço, manter o padrão
> `backups/lightnvr/` acima (a localização é `/var/backups/lightnvr/`).
> Detalhes em `docs/stages/031.5-lightnvr-db-backup.md`.

---

## Pendência 7 — Teste de reconstrução completo

Proibido pela Etapa 17 executar reinstalação real. O procedimento está em
`recovery/RECONSTRUCTION.md`. Quando houver uma máquina de teste/VM,
executar um ensaio de ponta a ponta **sem tocar na produção**.

---

## Checklist para fechar as pendências

1. [ ] Adquirir/conectar mídia externa dedicada (Pendência 1).
2. [ ] Cifrar e copiar o primeiro backup para a mídia externa + validar.
3. [ ] Guardar a chave privada de decifragem FORA do servidor.
4. [ ] Definir a cópia off-site (Pendência 2).
5. [ ] Definir retenção do LightNVR para não encher o HD (Pendência 3).
6. [ ] Ativar automação (timer/cron) após 1–4 estarem prontos.
7. [ ] Registrar novo ensaio de restauração no relatório da etapa
       seguinte.

> Enquanto os itens 1–4 não existirem, o backup continua sendo **local,
> de mídia única** e não protege contra falha do SSD.
