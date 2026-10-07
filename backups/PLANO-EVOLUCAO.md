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

**Opções:**
- levar fisicamente a mídia externa (rotação quinzenal/mensal) para
  outro local;
- enviar as cópias cifradas para armazenamento em nuvem (S3/B2/etc.)
  usando credenciais só de escrita/append.

**Pré-requisito:** cifragem (Pendência 1). Nunca enviar o `.tar.gz`
cru, pois contém segredos.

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

Crons existentes: 04:23 (HA/Mosquitto) e 04:33 (ESPHome).
O backup consolidado (`backup-home-server.sh`) **inclui** esses dados no
arquivo principal, então é possível reduzir a frequência dos backups por
serviço — avaliar quando a automação principal for criada. Não remover
os scripts: servem de restauração rápida por serviço.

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
