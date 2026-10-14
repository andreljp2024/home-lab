# LightNVR — stack de gravação de câmeras

Consolidação operacional da Etapa 23. Sem senhas neste documento (as credenciais
de câmera ficam no banco do LightNVR e no `go2rtc.yaml`, ambos com acesso root).

## Container

- Compose: `/opt/docker/stacks/lightnvr/docker-compose.yml`
- Imagem: `ghcr.io/opensensor/lightnvr@sha256:8e0df8cb…` (oficial; **digest fixado**)
- Versão: `0.42.9` (upgrade de `caubequay00/lightnvr` `0.34.5` em 2026-10-03)
- Rede: `proxy` (externa). **Nenhuma porta publicada no host.**
- `security_opt: no-new-privileges:true`; bridge (não host); sem socket Docker.
- Healthcheck: `curl -fsS http://127.0.0.1:8080/api/health`.
- TZ: `America/Fortaleza`.

## Persistência (bind mounts)

| Container | Host |
|---|---|
| `/etc/lightnvr` | `/opt/docker/data/lightnvr/etc-lightnvr` (700) |
| `/var/log/lightnvr` | `/opt/docker/data/lightnvr/var-log` |
| `/var/lib/lightnvr/data` | `/opt/docker/data/lightnvr/var-lib/lightnvr/data` |
| `.../data/recordings` | `/opt/lightnvr-recordings` (**HD 1 TB**) |

> A UI (`/var/lib/lightnvr/www`) **não** é mais montada: desde a 0.42.9 os assets
> vêm embutidos na imagem. O compose define `SKIP_PERMISSIONS_CHECK=true` para o
> entrypoint não rodar `chmod -R 755 /etc/lightnvr` (preserva `lightnvr.ini` 600).

## Armazenamento

- Dispositivo: HD USB WDC WD10SPZX-35Z10T0, 1 TB, SMR (a letra `/dev/sdX` pode
  mudar entre boots; identificar pelo UUID / by-id).
- UUID: `204f585b-3f1d-4a77-b7fc-796ca8b1792c`; LABEL `LIGHTNVR-REC`; ext4.
- fstab: `UUID=204f585b-… /opt/lightnvr-recordings ext4 defaults,nofail 0 2`
  → unidade systemd `opt-lightnvr-recordings.mount`.
- Capacidade: 916 GB; uso típico ~5%. Gravações em `.../mp4/<stream>/`.

### Proteção contra HD desmontado (§7)

Se o HD cair, o mountpoint continua existindo no SSD e o LightNVR gravaria no SSD.
O `lightnvr-storage-guard.timer` (2 min) **para o container** nesse caso e o
reinicia quando o HD volta. Detecção também em `nvr_mount` (CRIT). Nada é apagado
ou formatado automaticamente.

O guard também cobre o **bind obsoleto** (2026-10-14): se o disco USB
**re-enumerar** (ex.: `sdb`→`sdc`) o mount do *host* continua OK, mas o namespace
de mount do container fica preso ao device antigo e o I/O em
`/var/lib/lightnvr/data/recordings` falha com `-EIO` — as câmeras param de gravar
**em silêncio**. O guard compara o `st_dev` do path no host vs. dentro do
container (mesmo filesystem ⇒ mesmo `st_dev`) e **reinicia** o container quando
divergem; um `docker restart` refaz o bind a partir do mount atual do host.

## Câmeras

Padrão de URL: `rtsp://admin:<SENHA_URLENCODED>@<IP>:554/Streaming/Channels/101`
(a senha contém `@`, que **precisa** ser codificado como `%40`).

| Stream | IP | Resolução | Codec | FPS | Bitrate | Grava | Áudio | Estado |
|---|---|---|---|---|---|---|---|---|
| cam-01-192.168.18.13 | .13 | 1920x1080 | h264 | 15 | ~2 Mbps | sim | não | ativo |
| cam-02-192.168.18.14 | .14 | 1920x1080 | h264 | 15 | ~2 Mbps | sim | não | ativo |
| cam-03-192.168.18.15 | .15 | 1920x1080 | h264 | 15 | ~2 Mbps | sim | não | ativo |
| cam-04-192.168.18.17 | .17 | 1920x1080 | h264 | 15 | ~2 Mbps | sim | não | ativo |
| cam-05-192.168.18.18 | .18 | 1920x1080 | h264 | 15 | ~2 Mbps | sim | não | ativo |
| cam-06-192.168.18.19 | .19 | 1920x1080 | h264 | 15 | ~2 Mbps | sim | não | ativo |
| cam-07-192.168.18.12 | .12 | 1920x1080 | h264 | 15 | ~2 Mbps | sim | não | ativo |
| cam-08-192.168.18.22 | .22 | 1920x1080 | h264 | 15 | ~2 Mbps | sim | não | ativo |
| cam-09-192.168.18.26 | .26 | 1920x1080 | h264 | 15 | ~2 Mbps | sim | não | ativo |
| cam-10-192.168.18.10 | .10 | 1920x1080 | h264 | 21 | ~2,9 Mbps | sim | não | ativo |

- Gravando: **10 câmeras** simultâneas (1080p, H.264, contínuo) —
  `cam-01..09` Hikvision (`.13 .14 .15 .17 .18 .19 .12 .22 .26`) + `cam-10`
  Axis (`.10`).
- **Modo:** gravação contínua (`detection_based_recording=0`). Sem detecção/IA.
- Segmentos de 900 s (`mp4_segment_duration`); o writer fecha no
  keyframe/limite efetivo.
- `cam-10` (Axis, `.10`) cadastrada desde a Etapa 11 (`homelab` full).
- **Bitrate/fps reduzidos (2026-10-08)**: as 9 Hikvision foram ajustadas no
  **canal 101** por ISAPI `PUT` para **CBR 2048 kbps / 15 fps**, mantendo
  **1920x1080 / H.264 Main** (todas `statusCode=1 OK`). A cam-08 (`.22`) exigiu
  autenticação **digest**; cam-01/08/19/26 só aceitam via **HTTPS**. A **cam-10**
  (Axis) **não** foi alterada: a API (`param.cgi`) não expõe bitrate/fps do H.264
  (ABR), e já é a mais leve. Rollback: XMLs do canal 101 em
  `/root/cameras-bitrate-20261008/ch101_<ip>.xml`.
- **Estabilidade / SVC / áudio (2026-10-08)**: `SVC` desabilitado nos canais
  **101 e 102** de cam-01 (`.13`), cam-05 (`.18`) e cam-08 (`.22`) — as três
  `DS-2CD2142FWD-IS`, as únicas com SVC ativo; `SmartCodec` desabilitado na
  cam-08 (exigiu **reboot**). `record_audio` → **0** em **todas** as 10 câmeras
  (nenhuma tem áudio real); com `record_audio=1` (cam-08/09/10) o go2rtc
  mantinha uma fonte ffmpeg de áudio que falhava em loop
  (`codecs not matched ... audio:ANY`) e instabilizava essas streams.
  Rollback: `/root/cameras-svc-20261008/`; áudio: `/root/lightnvr-audio-20261008/`. A cam-04 (`.17`) não tinha anomalia
  de config (idêntica à boa cam-03/`.15`) — intermitência não reproduzida em
  monitor de 100 s.

## Capacidade e retenção

- **Taxa real medida**: **~16 GB/h ≈ 380–400 GB/dia** em 1080p/30 fps com 10
  câmeras (2026-10-06, validado por `ffprobe`/mp4; a estimativa antiga de
  ~39 GB/dia/câmera superestimava para 6 cams). Após o ajuste de bitrate/fps
  (2026-10-08, 15 fps / 2 Mbps nas Hikvision): **~8 GB/h ≈ ~190 GB/dia**.
- Disco 916 GB → ~4,5 dias no máximo físico após o ajuste (era ~2,2 em 1080p/30).
- **Retenção configurada: 1 dia** (global e `mp4_retention_days=1`) desde
  2026-10-06, com `auto_delete_oldest=true`. Uso em ~216–230 GB (~27%).
- O LightNVR gerencia a remoção (tabela `recordings`, `storage_deletions`,
  disk-pressure; ciclo `StorageManager` 900 s / deep 21600 s). **Não** há script
  externo de limpeza.
- Alavanca para mais retenção: reduzir o bitrate **na câmera** — **aplicado**
  em 2026-10-08 (2 Mbps / 15 fps nas Hikvision ≈ dobra o tempo). Alternativa
  testada — gravar só o substream — **não é suportada pelo app**: por design,
  *gravação e fullscreen sempre usam a stream principal* (ver `subStreamUrlHelp`);
  o substream só alimenta o preview da grade.
- **Substream nas 10 câmeras (2026-10-06)**: `sub_stream_url` = `Channels/102`
  (Hikvision) / `resolution=640x360` (Axis). O preview da grade 3x4 do quiosque
  usa o substream (640x360); fullscreen e gravação continuam 1080p.
- Onde a retenção vive (validado no SQLite, `data/database/lightnvr.db`):
  - `streams.retention_days` = **1** por stream (atualizado via API nas 10 cams;
    a gravação/limpeza usa o valor **por stream**);
  - `storage_policies` está **vazia** (novo storage engine sem policy);
  - A retenção global é **1 dia**: `lightnvr.ini` `[storage] retention_days=1` e
    `mp4_retention_days=1` — para propagar o global é preciso **também** atualizar
    cada `streams.retention_days` (a API aceita `PUT /api/streams/<nome>` com o
    campo; `POST /api/settings` faz o global). INI sozinho **não** basta.
- **Atenção:** `storage_targets.mount_required = 0` — o LightNVR **não** exige o
  mount por conta própria; a proteção é o guard externo
  (`lightnvr-storage-guard.timer`) + o drop-in de boot do Docker. Manter os dois.

## Desempenho medido

- CPU LightNVR ~31–34% do host (i3 M380 2c/4t) com 6 câmeras; RAM ~320 MiB.
- Load ~2,6–3,6. Temperatura CPU ~63–65 °C. HD ~38 °C. Swap ~0.
- Sem transcoding de vídeo; hardware acceleration desligada (`/dev/dri` existe mas
  não é necessário). Não habilitar transcoding.

## SMART do HD

`smartctl -a -d sat /dev/disk/by-id/ata-WDC_WD10SPZX-35Z10T0_WXR2AC0N5X6V`:

- Health **PASSED**; 1263 h; 35 °C; `Reallocated=0`, `Pending=0`
  (leitura em 2026-10-03).
- `UDMA_CRC_Error_Count=48` — observar se cresce (cabo/ponte USB).
- `Start_Stop_Count=85617` e `Load_Cycle_Count=112225` — altos; indica
  estacionamento agressivo de cabeças (power management). Monitorar.

## Acesso → Traefik: duas upstreams (app + go2rtc)

- Painel: `https://nvr.home.arpa` (Traefik, TLS). Sem port forwarding/DMZ/UPnP.
- RTSP/ONVIF restritos à LAN.
- O Traefik expõe **dois** roteadores para o mesmo container (recomendação do
  `docs/REVERSE_PROXY.md` do upstream — corrigido em 2026-10-06):
  - `Host(nvr.home.arpa)`           → porta **8080** (app lightnvr);
  - `Host(nvr.home.arpa) && PathPrefix(/go2rtc)` (prioridade 100) → porta
    **1984** (go2rtc embed). O proxy interno da 8080 é HTTP-only (libcurl) e
    **não** faz upgrade WebSocket: sem essa rota, o Live View fica sem vídeo
    porque `/go2rtc/api/ws` (MSE) e `/go2rtc/api/webrtc` (SDP) retornam 404 e o
    HLS via 8080 também quebra. Com a rota direta, o frontend (que detecta
    `https:` e monta base `${origin}/go2rtc`) acha o go2rtc na mesma origem.
  - Middleware `nvr-go2rtc-origin` (`ipAllowList`) restringe `/go2rtc/*` à LAN
    (192.168.18.0/24) + host (127.0.0.1 e gateway 172.18.0.1), porque o embed
    go2rtc não tem autenticação própria (`origin '*'` no `go2rtc.yaml`).
- Labels em `/opt/docker/stacks/lightnvr/docker-compose.yml` (não em arquivo
  dinâmico).

## Transporte de vídeo ao vivo: WebRTC desabilitado

O go2rtc anuncia `candidates: ["*:8555", "stun:..."]`, mas o UDP **8555 não é
publicado** no host (rede `proxy`, sem `ports:`) — dentro do container `*:8555`
vira o IP Docker (`172.18.0.4`), inalcançável pela LAN, e o STUN só descobre o
IP público. Por isso o **WebRTC não tem caminho de mídia na LAN** e as tiles
ficam pretas quando o LightNVR escolhe esse transporte
(`default_playback_transport = auto`).

Solução adotada (2026-10-08): `webrtc_disabled = true` no `[web]` do
`lightnvr.ini` (`data/lightnvr/etc-lightnvr/`, gitignored). A UI passa a usar
**MSE (WS) e HLS** via Traefik, que funcionam. Rollback: `webrtc_disabled = false`
+ `docker restart lightnvr` (backup em `/root/lightnvr-webrtc-fix-20261008/`).
Custo: o WebRTC deixa de ser oferecido (o `/go2rtc/*` já é restrito à LAN).
Habilitá-lo para a LAN exigiria publicar `8555/udp` e pôr o IP da LAN nos
`candidates` — mexe em firewall/exposição, portanto exige ADR.

## Layout da visualização ao vivo (grade)

A grade ao vivo é montada **100% no navegador** (estado em `localStorage`), não
no servidor. A partir da **0.31.3** o LightNVR impõe **grade quadrada** no
seletor de layout: a dimensão máxima é `ceil(√número de streams)` — hoje com
**10 câmeras ativas o teto é 4×4**, então **3×4 não é oferecido** pela UI
(3×3 = 9 células não comporta as 10 cams).

O renderizador, porém, ainda aceita retângulo via `--grid-cols`/`--grid-rows`.
Duas formas de forçar **3 colunas × 4 linhas (12 células)** (4 células sobram;
exibe só as 10 streams cadastradas):

- **URL** (vale por carregamento, sobrevive à troca de modo Auto/WebRTC/HLS, que
  preserva a query string): `https://nvr.home.arpa/?cols=3&rows=4`.
  Exige janela **≥1200px** (abaixo disso o CSS limita a 2 colunas).
- **`localStorage`** (persiste no navegador entre recarregamentos), no console
  (F12) com a página aberta:
  `localStorage.setItem('lightnvr-live-cols','3');`
  `localStorage.setItem('lightnvr-live-rows','4');` e recarregar.

Notas: `cols`/`rows` são limitados a 1–9 e o total a 36 células; a URL tem
precedência sobre o `localStorage`. **Evitar clicar em "aplicar layout"** no
seletor depois — ele regrava um layout quadrado no `localStorage`. O quiosque da
TV **não** abre a grade ao vivo: desde a Etapa 35 (ADR-025) ele exibe a
**Homepage** (`kiosk.home.arpa`), sem decodificação de vídeo, para não saturar a
CPU do notebook (Chromium ~126% → ~45%). Para voltar à grade na TV, iniciar o
launcher com `HOMELAB_KIOSK_URL="https://nvr.home.arpa/?cols=3&rows=4&controls=0"`.
A grade é "preguiçosa": só as tiles visíveis abrem stream no go2rtc.
**Importante:** o Live View só renderiza vídeo se o Traefik tiver a rota
`/go2rtc` → 1984 (ver seção "Acesso → Traefik"). Sem ela, a página abre mas as
tiles ficam brancas (404 em `/go2rtc/api/*`). Não é possível mudar o layout no
servidor sem alterar os assets embutidos na imagem (prática **não** adotada).

## Monitoramento e alertas (Etapas 18/20/23)

- `nvr_mount` CRIT (HD desmontado) · `nvr_uuid`, `nvr_fstype` WARN ·
  `nvr_write` CRIT · `nvr_usage` WARN/CRIT (80/90%) ·
  `nvr_cam_<nome>` WARN/CRIT (sem novo segmento >15/>30 min) ·
  `smart_ssd_*` e `smart_hdd_*`.
- Guard ativo: `lightnvr-storage-guard.timer`.

## Backup (§28)

- **Config/DB/metadados** entram no backup (`/opt/docker/data`): `lightnvr.ini`,
  `go2rtc.yaml`, `lightnvr.db`.
- **Gravações NÃO são backup** — são retenção operacional no HD. Preservação de
  evidências exigiria política específica futura. Nunca copiar 1 TB para o SSD.

## Banco de dados (`lightnvr.db`) — implementado (Etapa 31.5/31.6, §31.5/§31.6)

- **Localização real:** `/opt/docker/data/lightnvr/var-lib/lightnvr/data/database/lightnvr.db`.
- **Formato:** SQLite, **modo WAL** (`wal_autocheckpoint=1000`, `page_size=4096`,
  `synchronous=2`). Tamanho: ~95 MiB; auxiliares ativos `-wal` (~4,7 MiB) e
  `-shm` (32 KiB) com mtime mudando continuamente **apenas** por acesso do
  `lightnvr` (câmeras gravam o tempo todo). **65 tabelas**, 191 índices.
- **Consistência (RESOLVIDO):** o restic **não copia mais o `lightnvr.db` em
  voo**. A Etapa 31.5 criou o snapshot consistente via **SQLite Online Backup
  API**: `/opt/docker/scripts/lightnvr-db-snapshot.sh` produz
  `/var/backups/lightnvr/lightnvr-<ts>.db` (com `PRAGMA integrity_check=ok`,
  `journal_mode=DELETE` autônomo), o `backup-restic.sh` **exige snapshot
  recente (≤26 h)** e a fonte é `/var/backups/lightnvr`. **Etapa 31.6:** se o
  snapshot estiver ausente/velho, o backup **gera um (self-heal)** antes de
  rodar e só aborta se não conseguir. **Prova real:**
  snapshot → restic → restore → `integrity_check=ok` (65 tabelas/191 índices,
  `streams=10`, `users=1`). **Restore ENSAIADO** → 🟢 na matriz de `REBUILD.md`
  (restore **funcional do container**: 🟡 NÃO TESTADO — ver doc 031.5 §14).
- **Automação:** `lightnvr-db-snapshot.timer` diário 05:29 (antes do restic
  05:37); retenção local 3 (limpeza automática); monitorado por
  `health-check.sh` (`lightnvr_db_snapshot`, WARN >28 h / CRIT >52 h, e CRIT
  para snapshot inválido: <1 MiB ou magic header não-SQLite — Etapa 31.6).
- **Permissões (verificadas):** o `lightnvr.db` ativo é `root:root` **755**
  (dono real uid/gid 0; container roda como root) — restaurar sempre com
  `chown root:root` + `chmod 755` e remover `-wal`/`-shm` residuais.
- **Gravações NÃO são backup** (§28 acima) — apenas metadados do app entram no
  backup (ver seção Backup).
- Documentação correlata: `docs/stages/031.5-lightnvr-db-backup.md`,
  `REBUILD.md` (matriz final), `RECOVERY.md` §13.

## Validação pós-boot (drop-in do Docker)

O drop-in `/etc/systemd/system/docker.service.d/10-lightnvr-mount.conf`
(`After=` apenas) garante que o Docker só suba **depois** do mount do HDD — é o
que impede o LightNVR de gravar no SSD no início do boot. Falha de ordenação é
silenciosa, então o serviço `postboot-validate.service` roda **uma vez por boot**
(`After=docker.service`) e grava `/opt/reports/postboot-<8 do boot_id>.txt` com:

- comparação dos timestamps **monotônicos** do mount vs `docker.service`
  (docker depois do mount ⇒ drop-in efetivo; antes ⇒ corrida de boot);
- HD montado, UUID presente, fstype e uso;
- **nenhum `.mp4`** gravado no SSD (`.../var-lib/lightnvr/data/recordings`);
- `lightnvr` running/healthy, guard ativo, units em falha e health-check.

O script é idempotente por `boot_id` (não repete no mesmo boot). Para forçar:
apagar o relatório e rodar `systemctl start postboot-validate.service`.

## Recuperação

### HD indisponível
1. `findmnt /opt/lightnvr-recordings` e `lsblk -f` (confirmar UUID `204f585b-…`).
2. `systemctl status opt-lightnvr-recordings.mount`; `journalctl -b -u opt-lightnvr\x2drecordings.mount`.
3. Verificar hardware/cabo USB e SMART (`smartctl -a -d sat /dev/disk/by-id/ata-WDC_WD10SPZX-35Z10T0_WXR2AC0N5X6V`).
4. Restabelecer: `mount /opt/lightnvr-recordings` (ou `systemctl start` da unit).
5. Validar: `docker ps` (lightnvr healthy) e novos `.mp4` crescendo.
6. O guard reinicia o container automaticamente se ele o parou.

### LightNVR parado
1. `docker logs --tail 100 lightnvr` e `tail -100 /opt/docker/data/lightnvr/var-log/lightnvr.log`.
2. Validar armazenamento (acima) e `lightnvr.ini`.
3. `docker restart lightnvr`; aguardar health `healthy`.
4. Validar uma câmera (novo segmento em `.../mp4/<stream>/`).

### Câmeras sem gravar mas HD montado (bind obsoleto)
Sintoma: `[MP4Writer] Failed to create directory ...: Input/output error` no log
do container e **nenhum** `.mp4` novo, mas no host o mount está OK
(`findmnt /opt/lightnvr-recordings` → UUID `204f585b-…`, `rw`, e
`ls /opt/lightnvr-recordings` funciona). Causa: o disco USB re-enumerou
(`sdb`→`sdc`, 2026-10-13 00:23) e o **bind do container** ficou preso ao device
antigo. Diagnóstico:
```bash
docker exec lightnvr sh -c 'mount | grep recordings'   # device antigo (ex.: /dev/sdb1)
findmnt -no SOURCE /opt/lightnvr-recordings            # device atual do host (ex.: /dev/sdc1)
```
Correção: `docker restart lightnvr` (o guard novo faz isso sozinho em até 2 min).
Validar: o `mount` interno passa a mostrar o device atual e surgem `.mp4` novos.

## Troubleshooting

- Painel não abre: `curl -sk -o /dev/null -w '%{http_code}' --resolve nvr.home.arpa:443:192.168.18.254 https://nvr.home.arpa/`; checar Traefik e rede `proxy`.
- Câmera sem gravar: ver `nvr_cam_<nome>`; conferir RTSP (`%40` na senha) e lockout.
- `Error reading frame -5` esporádico na rotação de segmento é benigno (arquivos
  finais válidos); acompanhar frequência.
- Disco/HD: `df -h /opt/lightnvr-recordings`; alertas `nvr_usage`.

## Manutenção

- Não alterar codec/transcoding sem medir.
- Não religar `cam-02` (.14) sem probe RTSP `200 OK`.
- Revisar `UDMA_CRC` e `Load_Cycle` periodicamente.
- Logs internos (`.../var-log/lightnvr.log`, `go2rtc.log`) rotacionados por
  `/etc/logrotate.d/lightnvr` (diário, `size 20M`, mantém 7, `copytruncate`).
  Verificado 2026-10-05: o `logrotate.service` roda diario às 00:20; como o
  `size` **ignora** o intervalo, a rotação só ocorre quando o arquivo passa de
  20 MB na execução (~12 MB/dia ⇒ a cada ~1,5–2 dias). teto ≈ 7 × 20 MB.
- Backup: `/opt/scripts/backup-home-server.sh`.
