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
**Linha de base 2026-10-07:** backup **local** cifrado com restic operacional
(`/var/backups/restic`, retenção 7/4/3, `restic check`, restore local validado).
Falta o **destino off-site real** (Etapa 31.1/31.2).

### Recomendação objetiva (Etapa 31.2, §4)

Dado o volume estrutural do repositório restic (`~127 MiB`, ~240 MiB de dados
brutos, cresce ~poucos MiB/dia) e o hardware limitado, a recomendação é o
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
| **Custo estimado / premissas** | Repo actual ~127 MiB (~240 MiB bruto): VPS US$ 3–6/mês; B2/R2 ≈ US$ 0,01/mês + egress. Premissa: tráfego diário pequeno (dedup; ~MiB/dia) |
| **Capacidade necessária** | ≥ 2 GB livres no destino hoje; prever espaço para 7/4/3 futuros (repo cresce com `lightnvr.db`/HA ~dezenas de MiB/dia) |
| **Autenticação** | Chave SSH dedicada (SFTP) ou access/secret key mínimo (B2/S3) — guardada fora do Git |
| **Proteção contra exclusão acidental** | SFTP: snapshot/backup do vindouro VPS + permissões `append-only` do restic no servidor; B2: **Object Lock / versionamento**; S3: **versionamento** (retenção) — decidir na ativação, sem simular |
| **Recuperação em máquina nova** | Critérios/fases do teste definidos em `REBUILD.md` §"Critérios do teste de recuperação independente" (13 itens, **PENDENTES**) |
| **Informações que o operador precisa fornecer/autorizar** | Qual destino manter; quem autoriza custo mensal; credenciais reais do destino; decisão sobre senha do repo remoto (mesma distinta); habilitar/negar imutabilidade |

> Estado: **recomendação APENAS** — nenhum endereço, bucket, conta ou chave
> foi criado. O off-site permanece **BLOQUEADO** até o operador fornecer o
> destino real (Etapa 31.1/31.2/31.3 não concluídas).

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
