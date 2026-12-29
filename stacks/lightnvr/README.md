# LightNVR — stack de gravação de câmeras

Consolidação operacional da Etapa 23. Sem senhas neste documento (as credenciais
de câmera ficam no banco do LightNVR e no `go2rtc.yaml`, ambos com acesso
restrito: `600`, UID `10001`).

## Container

- Compose: `/opt/docker/stacks/lightnvr/docker-compose.yml`
- Imagem: `ghcr.io/opensensor/lightnvr@sha256:427a7d21…` (oficial; **digest fixado**)
- Versão: `0.52.0` (build 2026-12-25; commit `81a8f0a`; upgrade de `0.48.2` em 2026-12-26)
- Rede: `proxy` (externa). Porta publicada: `8556/tcp+udp` (WebRTC). `8080`
  (web), `8554` (RTSP) e `8555` (go2rtc) são internas; `1984` é loopback.
- `security_opt: no-new-privileges:true`; bridge (não host); sem socket Docker.
- Healthcheck: `curl -fsS http://127.0.0.1:8080/api/health`.
- TZ: `America/Fortaleza`.

## Persistência (bind mounts)

| Container | Host |
|---|---|
| `/etc/lightnvr` | `/opt/docker/data/lightnvr/etc-lightnvr` (750) |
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
- Capacidade: 916 GB; uso medido em **2026-11-13: 184 GB (22%)**, `du` de
  `mp4/` = 184 GB. Gravações em `.../mp4/<stream>/`.

### Proteção contra HD desmontado (§7)

Se o HD cair, o mountpoint continua existindo no SSD (e pode ser recriado como
`root:root`, causando crash-loop do container). O `lightnvr-storage-guard.timer`
(2 min) atua em **modo monitor-only**:

- ajusta o ownership de `/opt/lightnvr-recordings` para `10001:10001` no SSD,
  permitindo o container iniciar e permanecer saudável;
- salva as flags `record` atuais em
  `/opt/docker/data/monitoring/lightnvr-record-state.txt` e grava `record=0` em
  todos os streams, **sem gravar no SSD**;
- mantém o `lightnvr` rodando (live view/API) e **não para** o container por uso
  do filesystem raiz;
- quando o HD volta (UUID `204f585b-…` montado), restaura as flags salvas,
  reinicia o container e volta a gravar.

O `nvr_mount` fica **WARN** quando o modo monitor-only está confirmado
(`record=0` + arquivo de estado) e **CRIT** se o HD sumir sem esse estado.
`postboot-validate.sh` e `audit-pos-reboot.sh` também aceitam o monitor-only
confirmado (não falham por HD ausente nem pela falta de segmentos novos).
Nada é apagado ou formatado automaticamente. Em **2026-12-16** o HD estava
ausente: o container foi recuperado do crash-loop, ficou `healthy` em
monitor-only (12 câmeras com `record=0`; `cam-16` já desabilitada) e sem novos
arquivos MP4 no SSD; o live view foi validado via `go2rtc` (`cam-18` 1080p15).

O guard também cobre o **bind obsoleto** (2026-10-14): se o disco USB
**re-enumerar** (ex.: `sdb`→`sdc`) o mount do *host* continua OK, mas o namespace
de mount do container fica preso ao device antigo e o I/O em
`/var/lib/lightnvr/data/recordings` falha com `-EIO` — as câmeras param de gravar
**em silêncio**. O guard compara o `st_dev` do path no host vs. dentro do
container (mesmo filesystem ⇒ mesmo `st_dev`) e **reinicia** o container quando
divergem; um `docker restart` refaz o bind a partir do mount atual do host.

## Câmeras

Cadastro atual (2026-11-26) usa nomes por IP (`cam-<último octeto>`), não mais
`cam-01-192.168…`. Padrão de URL:
`rtsp://admin:<SENHA_URLENCODED>@<IP>:554/Streaming/Channels/101` (a senha contém
`@`, que **precisa** ser codificado como `%40`).

| Stream | IP | Resolução | Codec | FPS | Grava | Áudio | Estado |
|---|---|---|---|---|---|---|---|
| cam-12 | .12 | 1920x1080 | h264 | 15 | sim | não | ativo |
| cam-13 | .13 | 1920x1080 | h264 | 15 | sim | não | ativo |
| cam-14 | .14 | 1920x1080 | h264 | 15 | sim | não | ativo |
| cam-15 | .15 | 1920x1080 | h264 | 15 | sim | não | ativo |
| cam-16 | .16 | 0x0 | — | 0 | não | não | **desabilitado** |
| cam-17 | .17 | 1920x1080 | h264 | 15 | sim | não | ativo |
| cam-18 | .18 | 1920x1080 | h264 | 15 | sim | não | ativo |
| cam-19 | .19 | 1920x1080 | h264 | 15 | sim | não | ativo |
| cam-22 | .22 | 1920x1080 | h264 | 15 | sim | não | ativo |
| cam-26 | .26 | 1920x1080 | h264 | 15 | sim | não | ativo |
| cam-98 | .98 | 640x480 | h264 | 20 | sim | não | ativo (XPE) |
| cam-99 | .99 | 1920x1080 | h264 | 30 | sim | não | ativo (BVR; grava, sem tile ao vivo) |
| cam-108 | .119 | 1920x1080 | h264 | 20 | sim | sim | ativo (Mibo; RTSP direto; era .108) |

- Gravando: **12 streams** contínuas — 9 Hikvision + `cam-98` (XPE) +
  `cam-99` (BVR) + `cam-108` (Mibo). `streams.name` é a chave em
  `.../mp4/<stream>/`. No tile ao vivo: `cam-99`; total **11 tiles**.
- **`cam-16` desabilitada (2026-11-03):** sem resposta em 80/443/554/8000,
  `recv=0` e nenhum `.mp4`; foi marcada `enabled=0`, `streaming_enabled=0`,
  `record=0` para remover o tile preto e o loop de recuperação. Reabilitar só
  após probe RTSP `200 OK`.
- **`cam-17` — fallback UDP real (2026-12-15):** o `go2rtc_source_override`
  fixava `#transport=tcp` (todas as 13 câmeras têm override com TCP embutido;
  mudar só a coluna `protocol` não alterava o `go2rtc.yaml`). Em TCP:
  8/29 segmentos vazios de 48 B (**28%**) em 25 min. Alterado apenas na
  `cam-17` o override para `#transport=udp` e `protocol=1`, com
  `docker restart lightnvr`: **29/29 segmentos válidos em 15,2 min (0% falha)**
  (1,4–2,7 MB; `ffprobe` H.264 1920x1080, 30,13 s); outras 12 câmeras
  126/126 válidos. Rollback: trocar `udp`→`tcp` no override e `protocol=0`,
  restaurar o DB de `/root/cam17-udp-test-20261215/` (700) se preciso, e
  reiniciar o container.
- **`cam-17` — workaround substream TCP (2026-12-16):** o reboot via ISAPI não
  resolveu a perda física (~9% ociosa, link 10 half). Até a troca de
  cabo/porta, `protocol=0` e `go2rtc_source_override`=
  `/Streaming/Channels/102#transport=tcp#timeout=30` fazem grade e fullscreen
  usarem o substream TCP (640×360), validado via go2rtc com 0 erros; o main
  1080p segue degradado. Rollback: `protocol=1` e override na URL principal
  com `#transport=udp#timeout=30`.
- **`cam-99` recuperada (2026-11-03):** estava offline desde 2026-11-01 e sem
  segmentos novos; voltou à LAN e o `docker restart lightnvr` reiniciou o
  `MP4Writer`. Validado com frame JPEG `200` e segmentos de 30 s.
- **`cam-108` (Mibo, 2026-11-26; IP atualizado em 2026-12-26):** Intelbras
  `iM3B-C` em `192.168.18.119` (era `192.168.18.108`; serial
  `DHA0006599845`, firmware
  `2.800.00IB007.0.R`, MAC `54:ba:d9:29:85:a4`). RTSP direto
  `/cam/realmonitor?channel=1&subtype=0` (1080p20 H.264 + AAC) e
  `subtype=1` (640x48015) para preview; `enabled=1`, `record=1`,
  `streaming_enabled=1`, `record_audio=1`, `is_onvif=0`. Áudio AAC-LC
  16 kHz mono é gravado nos segmentos; no Live View o player inicia mudo por
  tile e o áudio é ativado pelo menu do tile. ONVIF SOAP
  `GetDeviceInformation`/`GetProfiles` retorna `400` e não é usado; a
  credencial fica em `/opt/docker/secrets/mibo/` (600).
- **`cam-99` reabilitada (2026-11-13):** estava `enabled=0`, `record=0` e o
  último segmento era de **2026-11-08 15:01** — parada havia 5 dias sem alarme.
  Causa: `streams.url` ficou como `rtsp://<user>:<senha>@192.168.18.99:554/`,
  **sem o caminho do canal** (não abre stream). Corrigido para
  `…:554/cam/realmonitor?channel=1&subtype=0` (validado por `ffprobe`:
  h264 1920x1080 30 fps) e religado `enabled=1`, `record=1`,
  `streaming_enabled=0`.
  **Por que `streaming_enabled=0`:** com o tile ao vivo o renderer do kiosk
  subia de 81% para **121%** de um core (1080p30 sem substream); com o tile
  desligado a gravação continua (o stream permanece no `go2rtc.yaml` e o
  `MP4Writer` lê de `rtsp://localhost:8554/cam-99`) e o renderer volta a 81%.
  Confirmado com segmentos fechados de 30 s (`recording_20261113_203904.mp4`:
  h264 1920x1080, 30,8 s).
- **`cam-99` — override do go2rtc corrigido (2026-12-26):** `streams.url`
  estava correto desde 2026-11-13, mas `go2rtc_source_override` permanecia com
  `rtsp://<user>:<senha>@192.168.18.99:554/#transport=tcp#timeout=30` (sem
  `/cam/realmonitor?channel=1&subtype=0`), rota usada para gerar o
  `go2rtc.yaml`; o watchdog registrava `Stream cam-99: appears STUCK` mesmo
  com `streaming_enabled=0`. Override atualizado para
  `…:554/cam/realmonitor?channel=1&subtype=0#transport=tcp#timeout=30` (mesma
  credencial/URL base), backup em
  `/root/backups/lightnvr-cam99-override-20261226-152745` (`700`/`600`:
  `cam-99-row-before.json` e `go2rtc.yaml`), LightNVR reiniciado e
  `go2rtc.yaml` regenerado com o caminho correto. Validação: frame JPEG `200`
  (~102 KB), `0` novos `STUCK` da `cam-99`, `quick_check=ok`,
  `foreign_key_check` vazio, 11 streams ativos, 2 sessões preservadas,
  flags `enabled=1, streaming_enabled=0, record=0` intactas.
- **`cam-99` — `appears STUCK` no modo monitor-only (2026-12-29):** o RTSP
  da câmera responde normalmente (`ffprobe`: h264 1920x1080 30 fps, TCP).
  O `no data flow`/`appears STUCK` a cada 30 s é **falso positivo do
  watchdog** enquanto o HD está ausente: a câmera está `enabled=1`, porém
  `streaming_enabled=0` (sem tile) e `record=0` (guard monitor-only), ou
  seja, sem consumidor. O aviso volta a desaparecer quando a gravação
  for restaurada com o HD montado. Restart do container `lightnvr` pelo
  compose deu alívio de ~3 min e reduziu CPU (~68% → ~42%), memória
  (~218 → ~109 MiB) e temperatura (76 → 72 °C), sem alterar config/DB.

- **`cam-10` Axis (.10):** responde em 80/443/554 na LAN, mas **não está
  cadastrada** no `lightnvr.db` atual; não grava nem aparece no painel. Reinserir
  exige decisão/credenciais — não alterado em 2026-11-03.
- **Modo:** gravação contínua (`detection_based_recording=0`), sem detecção/IA.
- **Segmentos:** 30 s por stream (`streams.segment_duration=30`). O
  `mp4_segment_duration=900` do INI **não** prevalece sobre o valor por stream;
  o writer fecha no keyframe/limite efetivo.
- **Retenção efetiva:** 1 dia. `streams.retention_days=-1` significa herdar o
  global (`[storage] retention_days=1`, `mp4_retention_days=1`).
- **Substream:** **configurado** desde 2026-11-09 e revalidado em 2026-11-26
  no SQLite (`data/database/lightnvr.db`, tabela `streams`): as **11** câmeras
  com tile têm substream (`Channels/102` nas Hikvision e
  `/cam/realmonitor?…subtype=1` na `cam-108`); fullscreen e gravação continuam
  na stream principal. `cam-16` (desabilitada) e `cam-99` (sem rota) estão sem
  substream — esperado. **Atenção:** o `sub_stream_url` do DB é a fonte da
  verdade; ele gera `cam-NN_sub` no `etc-lightnvr/go2rtc/go2rtc.yaml` (11
  entradas conferidas).
- **Histórico 2026-10-08:** as 9 Hikvision foram ajustadas no canal 101 via
  ISAPI para CBR 2048 kbps / 15 fps / 1080p H.264 Main; `SVC` desabilitado em
  `.13/.18/.22`; `record_audio=0` em todas. Rollbacks em
  `/root/cameras-bitrate-20261008/`, `/root/cameras-svc-20261008/` e
  `/root/lightnvr-audio-20261008/`.
- O diretório `mp4/cam-02-192_168_18_14/` é resíduo da nomenclatura antiga;
  gravações novas usam `mp4/cam-<ip>/`.

## Capacidade e retenção

- **Taxa real medida**: **~16 GB/h ≈ 380–400 GB/dia** em 1080p/30 fps com as 10
  câmeras de então (2026-10-06, validado por `ffprobe`/mp4; hoje são 11 streams;
  a estimativa antiga de ~39 GB/dia/câmera superestimava para 6 cams). Após o ajuste de bitrate/fps
  (2026-10-08, 15 fps / 2 Mbps nas Hikvision): **~8 GB/h ≈ ~190 GB/dia**.
- Disco 916 GB → ~4,5 dias no máximo físico após o ajuste (era ~2,2 em 1080p/30).
- **Retenção configurada: 1 dia** (global e `mp4_retention_days=1`) desde
  2026-10-06, com `auto_delete_oldest=true`. Uso medido em 2026-11-13:
  **184 GB (22%)** de 916 GB — abaixo da faixa de 216–230 GB registrada antes
  (rotatividade normal de 1 dia).
- O LightNVR gerencia a remoção (tabela `recordings`, `storage_deletions`,
  disk-pressure; ciclo `StorageManager` 900 s / deep 21600 s). **Não** há script
  externo de limpeza.
- Alavanca para mais retenção: reduzir o bitrate **na câmera** — **aplicado**
  em 2026-10-08 (2 Mbps / 15 fps nas Hikvision ≈ dobra o tempo). Alternativa
  testada — gravar só o substream — **não é suportada pelo app**: por design,
  *gravação e fullscreen sempre usam a stream principal* (ver `subStreamUrlHelp`);
  o substream só alimenta o preview da grade.
- **Substream (histórico 2026-10-06 → estado atual):** `sub_stream_url` =
  `Channels/102` (Hikvision) alimenta o preview da grade; **preenchido nas 10
  câmeras habilitadas de 2026-11-09 em diante** (revalidado em 2026-11-13).
  Fullscreen e gravação sempre usam a stream principal — por design.
- Onde a retenção vive (validado no SQLite, `data/database/lightnvr.db`):
  - `streams.retention_days` = **-1** por stream (herda o global; a
    gravação/limpeza usa o valor efetivo por stream);
  - `storage_policies` está **vazia** (novo storage engine sem policy);
  - A retenção global é **1 dia**: `lightnvr.ini` `[storage] retention_days=1` e
    `mp4_retention_days=1`. Com `-1`, mudar o global propaga para as streams sem
    `PUT` individual.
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

## Acesso → Traefik: uma upstream (8080)

- Painel: `https://nvr.home.arpa` (Traefik, TLS). Sem port forwarding/DMZ/UPnP.
- RTSP/ONVIF restritos à LAN.
- O Traefik expõe **um** roteador para o container:
  - `Host(nvr.home.arpa)` → porta **8080** (app LightNVR).
- Desde a 0.48.2 o go2rtc API (`1984`) e RTSP (`8554`) escutam apenas em
  **loopback** dentro do container. O LightNVR faz o proxy autenticado de MSE
  (WebSocket), WebRTC, HLS e snapshots na própria porta 8080, com permissão por
  câmera. O Traefik não acessa 1984 e não há porta 1984 publicada.
- A rota antiga `PathPrefix(/go2rtc) → 1984` e o middleware
  `nvr-go2rtc-origin` foram **removidos** no upgrade para 0.48.2. O prefixo
  público continua `/go2rtc`, mas agora é servido pela 8080.
- Verificação sem sessão: `/go2rtc/api/streams` e `/go2rtc/api/webrtc` → `401`;
  `/go2rtc/api/config` → `404`; WebSocket sem login → `401`.
- **Acesso público (ADR-036, validado em 2026-12-24):**
  `https://home.ai.slz.br/nvr/` e APIs na raiz passam pelo Cloudflare
  Tunnel/Traefik com `homepage-auth@file`. O player usa
  `wss://home.ai.slz.br/go2rtc/api/ws?src=<camera>` com o cookie `session` do
  NVR. O LightNVR exige `Origin == Host`; como o túnel entrega
  `Host: 192.168.18.254`, o Traefik (`nvr-ws-public`) encaminha apenas o
  handshake com `Origin: https://home.ai.slz.br` ao nginx interno
  `painel-traefik:8082` (`stacks/traefik/painel/nginx.conf`), que restaura
  `Host: home.ai.slz.br`, preserva o cookie e remove o `Authorization` do
  Homepage. Clientes sem `Origin` e a LAN seguem direto ao LightNVR.
  Validação: login `/api/auth/login` `200`, `/api/auth/verify` autenticado,
  `/api/streams` e `/go2rtc/api/streams` `200`, handshake público `101` com
  MSE real (`video/mp4; codecs="avc1.4D0029"` e frames binários) e HLS
  (playlists mestre/mídia e segmento TS `200`); sem auth/sessão `401`;
  chave/versão inválida `400`; `Origin` cruzado `403`.
  Sessões de teste revogadas via API; restou apenas a sessão pré-existente.
- Labels em `/opt/docker/stacks/lightnvr/docker-compose.yml` (não em arquivo
  dinâmico).

## Upgrade 0.52.0 (2026-12-26)

- **De/para:** `0.48.2` (`67c5e589…`) → `0.52.0`
  (`ghcr.io/opensensor/lightnvr@sha256:427a7d21…`; manifest amd64
  `3cd7b89b…`; build 2026-12-25; commit `81a8f0a`).
- **Backup/rollback:** `/root/backups/lightnvr-upgrade-v0.52.0-20261226-134905`
  (`700`) com compose, `etc-lightnvr`, DB consistente
  `lightnvr-pre-upgrade.db` (1,3 GB, `quick_check=ok`) e baselines
  (96 migrações, 13 streams/12 habilitados/0 gravando, 12 gravações, 1 usuário).
  Rollback: parar o container, restaurar compose/`etc-lightnvr` e o DB do
  backup (remover `-wal`/`-shm`), ajustar owner `10001:10001` e subir com a
  imagem `67c5e589…`.
- **Mudanças:** migrações `0097`–`0103` aplicadas (total 103; `0103` é a mais
  recente); FFmpeg `9.1`; go2rtc `1.11.0+dev`; supervisor em foreground;
  LiteRT/detecção e correção de autorização em exclusão em lote da 0.51.3.
- **Validação:** `LightNVR v0.52.0`; health `200`; `quick_check=ok`;
  `/api/auth/login`/`verify`/`logout` públicos `200`; `/api/streams` `200`
  (13 streams), sem sessão `401`; `/go2rtc/api/streams` `200` com sessão;
  porta 1984 continua loopback e não exposta no host; só `8556/8555` publicada;
  `override.yaml` preservado e configs `600`/`10001:10001`; Chromium público
  com login abriu `/nvr/?cols=4&rows=4` e 10/10 vídeos em `readyState=4`
  após aquecimento (~18 s), sem erros HTTP/rede/console; páginas
  `recordings.html`, `streams.html`, `timeline.html`, `plates.html`,
  `investigation.html`, `hls.html`, `settings.html`, `system.html`,
  `users.html` e `api-docs.html` carregaram sem erros HTTP/console.
- **Observações pré-existentes:** `camera_observations` tinha 1 órfão de FK
  (`camera_uuid` `4e1cf3a9…`, ausente em `streams`) também presente no backup;
  removido em 2026-12-26 (`quick_check=ok` e `foreign_key_check` vazio após a
  limpeza; backup `/root/backups/lightnvr-orphan-observation-20261226-141011`).
  `cam-108` sem rota e `cam-98`/`cam-99` com `STUCK` já apareciam antes do
  upgrade; nenhuma configuração de câmera foi alterada. A API de recordings
  retorna lista vazia (sem arquivos de mídia no diretório montado, igual ao
  baseline); páginas de gravação carregam, mas reprodução de mídia não foi
  validada nesta rodada.

## Upgrade 0.48.2 (2026-11-26)

- **De/para:** `0.44.3` (`72e308a7…`) → `0.48.2` (`67c5e589…`).
- **Backup:** `/root/lightnvr-upgrade-20261126/` (700) com compose,
  `etc-lightnvr`, DB consistente `lightnvr-pre-upgrade.db` (768 MB;
  `quick_check=ok`) e digest anterior.
- **Mudanças:** `pid_file = /var/run/lightnvr/lightnvr.pid`; rota
  `/go2rtc → 1984` removida; go2rtc API/RTSP em loopback; mídia via 8080.
- **Migrações:** 0090–0096 aplicadas; 96/96.
- **Validação:** `v0.48.2`; 18/18 containers `healthy`; 11 câmeras gravando;
  `/api/health` 200; `/go2rtc/api/streams` e `webrtc` 401 sem sessão;
  `/go2rtc/api/config` 404; Traefik e host não alcançam 1984; `health-check`
  só com CRIT crônico de CPU.
- **Observação:** no boot a geração inicial do go2rtc ocorreu antes das
  migrações e logou `no such column: observation_evidence_enabled`; após as
  migrações o config foi refeito e as streams subiram. O
  `start_onvif_discovery` também loga erro/deprecated; em 2026-12-16 a
  descoberta automática foi desabilitada (`discovery_enabled = false`) e as
  13 streams estáticas (`is_onvif=0`) seguem sem impacto no live view.
- **Rollback:** restaurar compose/`lightnvr.ini` do backup, parar o container,
  restaurar `lightnvr-pre-upgrade.db` sobre `database/lightnvr.db` (remover
  `-wal`/`-shm`), ajustar owner `10001:10001` e subir com a imagem
  `72e308a7…`.

## Transporte de vídeo ao vivo: WebRTC (2026-11-09)

Histórico: em 2026-10-08 o WebRTC foi desabilitado (`webrtc_disabled=true`)
porque o go2rtc anunciava `candidates: ["*:8555", "stun:..."]`, o UDP 8555 não
era publicado e o `*:8555` caía no IP Docker, inalcançável pela LAN. A UI passou
a usar HLS (2026-11-03), com atraso perceptível. Em 2026-11-09 o WebRTC foi
habilitado com candidato LAN explícito e porta publicada; HLS/MSE continuam
disponíveis como fallback.

### Mudanças aplicadas

- **Porta:** o host 8555 já é do `dooria-go2rtc`; o LightNVR publica
  `8556:8555/udp` e `8556:8555/tcp` no `docker-compose.yml`. O go2rtc interno
  continua em `:8555`.
- **`lightnvr.ini`:** `webrtc_disabled = false` (seção `[web]`) e
  `webrtc_enabled = true` / `webrtc_listen_port = 8555` (`[go2rtc]`).
- **Candidato persistente:** NÃO editar `override.yaml` (o LightNVR o reescreve
  no start a partir do DB). O override guarda apenas o WebRTC:

  ```yaml
  webrtc:
    listen: ":8555"
    ice_servers: []
    candidates:
      - "192.168.18.254:8556"
  ```

  O `ice_servers: []` remove STUN/srflx (LAN-only, sem IP público no SDP). O SDP
  answer anuncia apenas `192.168.18.254:8556` TCP/UDP. O DB ainda contém um
  `api.listen: 0.0.0.0:1984` legado; a política gerenciada da 0.48.2 é aplicada
  **depois** do override e força `127.0.0.1:1984` e `127.0.0.1:8554`
  (validado em 2026-11-26). Não remover essa política.
- **Transporte:** `UPDATE streams SET playback_transport='webrtc_only' WHERE
  enabled=1 AND streaming_enabled=1` (11 linhas; `cam-99` permanece sem rota,
  `cam-108` incluída).
- **Substreams na grade:** para as 10 câmeras alcançáveis,
  `sub_stream_url = <url principal>/Streaming/Channels/102` (640×360 ou
  640×480). O LightNVR gera `cam-NN_sub` no `go2rtc.yaml`; a grade usa o
  substream e o fullscreen usa a stream principal. Sem isso, 10 WebRTC 1080p
  simultâneos estouram o decoder por software do Chromium (só ~5 tiles
  tocavam).
- **Kiosk:** grade **4×3** (11 tiles, sem paginação; `cam-99` sem tile),
  `controls=0`; o launcher
  `/usr/local/bin/homelab-kiosk` e a unit `homelab-kiosk.service` foram
  ajustados para `?cols=4&rows=3&controls=0`. Apenas um Chromium (o launcher
  reabre se cair), evitando consumers duplicados. **Atenção:** o launcher real
  em uso é o do Fluxbox (`/home/andreljp/.fluxbox/startup` →
  `/usr/local/bin/homelab-kiosk`), não a unit systemd (inativa).

### Validação (2026-11-09)

- SDP de `cam-12`/`cam-12_sub` contém somente `192.168.18.254:8556` (TCP/UDP),
  sem `*:8555` nem srflx.
- 10/10 câmeras na grade 4×3 com 1 consumer `webrtc/whep` cada; 0 duplicados.
- Kiosk real (Chromium 154, `--disable-gpu`): 10 tiles com imagem e OSD
  avançando; `cam-99` segue sem tile e, na época, sem rota (health-check CRIT).
- CPU do renderer segue alta (~135% no total, ~10 streams; sem VA-API no
  Ironlake), como antes; o `health-check` pode seguir CRIT por CPU.
- Gravação permanece na stream principal (sem mudança).
- **Revalidado em 2026-11-26 (0.48.2):** 12 streams gravando e 11 com tile,
  proxy de mídia autenticado na 8080 (`401` sem sessão), go2rtc em loopback e
  0 restarts; `cam-108` validada em `cam-108`/`cam-108_sub`.

### Medição de CPU do kiosk (2026-11-13)

Amostra de 60 s com o kiosk na grade 4×3 (10 tiles): **70% de 4 threads**
(≈ 2,8 cores). Divisão por processo: `chromium` (gpu-process) 75%, `chromium`
(renderer) 81%, `go2rtc` 43%, `Xorg` 13%, `lightnvr` 9% — o restante era o
processo do agente em uso na janela. O health-check marcou `WARN` por
`load5 > 6` durante a sessão de trabalho; a medição sem agente fica na faixa
4,5–5,0.

Teste A/B com `cam-99` (2026-11-13): tile ao vivo 1080p30 → renderer **121%**,
total **81%** de 4 threads; `streaming_enabled=0` (gravando, sem tile) →
renderer **81%**, total **71%**, `load5` de volta a 4–5 e `health-check` sem
alertas. É a configuração mantida.

Conclusão: **não há ganho pendente na grade** — ela já consome os substreams
640×360 e o fullscreen/gravação usam a principal por design. O custo é
intrínseco: `--disable-gpu` no launcher + Ironlake sem VA-API H.264 no Chromium
obrigam decodificação por software. Reduzir carga exigiria trocar o hardware
do kiosk, baixar resolução/fps **na câmera** ou exibir menos tiles — decisão de
produto, não de configuração. O `WARN` de CPU do health-check deve ser lido
como esperado nesse cenário (ver `stacks/dooria/README.md`).

### Rollback

1. `docker compose stop lightnvr`.
2. Rollback **completo** (volta a HLS, sem WebRTC): restaurar
   `/root/lightnvr-webrtc-fix-20261109/lightnvr.db` (pré-WebRTC) e os arquivos
   `docker-compose.yml`, `lightnvr.ini` e `override.yaml` do mesmo diretório.
   Rollback **só dos substreams**: restaurar
   `/root/lightnvr-webrtc-fix-20261109/db-before-substreams.db`.
3. `docker compose up -d` e recarregar o Chromium do kiosk.

## Layout da visualização ao vivo (grade)

A grade ao vivo é montada **100% no navegador** (estado em `localStorage`), não
no servidor. A partir da **0.31.3** o LightNVR impõe **grade quadrada** no
seletor de layout: a dimensão máxima é `ceil(√número de streams)` — hoje com
**11 câmeras ativas o teto é 4×4**, então **3×4 não é oferecido** pela UI
(3×3 = 9 células não comporta as 11 cams).

O renderizador aceita retângulo via `cols`/`rows` na URL. O kiosk usa **4
colunas × 3 linhas (12 células; 11 streams ativas visíveis; `cam-99` sem tile)**:
`https://nvr.home.arpa/?cols=4&rows=3&controls=0`. Exige janela **≥1200px**
(abaixo disso o CSS limita a 2 colunas).

Notas: `cols`/`rows` são limitados a 1–9 e o total a 36 células; a URL tem
precedência sobre o `localStorage`. **Evitar clicar em "aplicar layout"** no
seletor — ele regrava um layout quadrado no `localStorage`. O launcher
`/usr/local/bin/homelab-kiosk` (usado pelo Fluxbox; a unit systemd está
inativa) e a unit foram ajustados para a URL 4×3 em 2026-11-09. A **Homepage**
(ADR-025) segue como alternativa de baixo CPU (Chromium ~45% vs ~135% em Live
View). Desde 2026-11-09 o kiosk usa **WebRTC** com `sub_stream_url` (640×360 ou
640×480) nos tiles e apenas 1 consumer por câmera; a stream principal (1080p)
fica para fullscreen/gravação. `cam-99` está na LAN e grava, mas com
`streaming_enabled=0` (sem tile ao vivo).
**Importante:** o Live View usa o proxy autenticado do LightNVR na 8080; não
existe mais rota direta `/go2rtc` → 1984. A página exige sessão autenticada. Não
é possível mudar o layout no servidor sem alterar os assets embutidos na imagem
(prática **não** adotada).

## Monitoramento e alertas (Etapas 18/20/23)

- `nvr_mount` WARN (HD desmontado em monitor-only confirmado) / CRIT (HD ausente
  sem monitor-only) · `nvr_uuid`, `nvr_fstype` WARN ·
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
  `streams=12` em 2026-11-03: 11 ativas + `cam-16` desabilitada; `users=1`). **Restore ENSAIADO** → 🟢 na matriz de `REBUILD.md`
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
6. O guard reinicia o container automaticamente apenas se ele o tiver parado por
   emergência de SSD (raiz ≥ 90%); caso contrário ele já está rodando.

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

## Auditoria (2026-12-17)

- **Rede/segurança:** imagem fixada por digest (`0.52.0`); `8555` (DoorIA) e
  `8556` (LightNVR WebRTC) publicados apenas para a LAN via `DOCKER-USER`;
  `1984/8554` do go2rtc só em loopback do container; `/api/streams` retorna
  401 sem sessão; `admin/admin` retorna 401.
- **Systemd:** removido `Wants=opt-lightnvr-recordings.mount` do
  `lightnvr-storage-guard.service` (sem HD, criava jobs presos de
  device/fsck/mount); mantidos `After=` e `Wants=docker.service`.
- **Permissões:** `var-run` 750; `var-log` 750; `lightnvr.log` 640;
  `go2rtc.log*` 600; `/opt/lightnvr-recordings` 750 (guarda também aplica 750
  no HD ao montar). `var-log`/logs são rotacionados por
  `/etc/logrotate.d/lightnvr`.
- **Snapshots:** `lightnvr-db-snapshot.sh` exige `2× tamanho do DB + 200 MiB`
  livres (antes 200 MiB fixos), além de `quick_check`/`integrity_check`.
- **Credencial administrativa (rotacionada em 2026-12-24 e em 2026-12-26):**
  o hash PBKDF2-HMAC-SHA256 do usuário `admin` na tabela `users` está
  sincronizado com `/opt/docker/secrets/lightnvr/admin_pass.txt` (`600`) e com
  o seed `[admin] password` do INI (senha não é exibida em docs/logs).
  Backups: `/root/backups/password-reset-20261226-134020` (último reset),
  `/root/backups/lightnvr-admin-reset-20261224-002834` e
  `/root/backups/nvr-ws-origin-20261224-003238` (`700`/`600`).
- **Pendências conhecidas:** perda física da `cam-17` (workaround substream
  TCP ativo, precisa trocar cabo/porta PoE); MP4 antigos (~1,4 GiB) no SSD
  sob o mountpoint, ocultos quando o HD estiver montado.
  Em 2026-12-26 o HD de 1 TB (`204f585b-…`) não aparece em `lsblk`/`lsusb`
  (mount unit inativa desde o boot; sem evidência de USB storage conectado);
  exige verificação física.
- **`cam-108` mudou de IP por DHCP (2026-12-26):** a Mibo (MAC
  `54:ba:d9:29:85:a4`) ficou inalcançável em `192.168.18.108` (ARP
  `INCOMPLETE`), mas foi localizada por ARP em `192.168.18.119` (hostname
  `iM3B-C-9845`, lease dinâmico de 12 h no pool `.100`–`.200` do `dhcp-lan`).
  LightNVR (DB: `url`, `sub_stream_url`, `go2rtc_source_override`) e DoorIA
  (`app.env` e `go2rtc.yaml`) foram apontados para `.119`, com backup em
  `/root/backups/lightnvr-cam108-ip-20261226-145926`. Em seguida, a reserva
  DHCP foi convertida para estática no `RB-Sevila` via terminal do MikroDash
  (`make-static` + `comment="cam-108 Mibo"`; `dynamic=false`, `address=.119`,
  `server=dhcp-lan`), com snapshots `routeros-dhcp-before.json` e
  `routeros-dhcp-after.json` no mesmo backup; o IP fica fixo mesmo após
  expiração do lease.
- **CPU do kiosk:** a grade 4×3 com `--disable-gpu` decodifica em software
  (~130–140% de CPU; go2rtc ~35–45%); com o `opencode` da sessão de auditoria
  (~120%) o `load5` passou de 8 e o `health-check` marcou CRIT de CPU. Sem a
  sessão de auditoria tende a voltar a WARN (limiar acima de 6); se incomodar, reduzir
  FPS/tiles ou avaliar aceleração de vídeo.

## Troubleshooting

- Painel não abre: `curl -sk -o /dev/null -w '%{http_code}' --resolve nvr.home.arpa:443:192.168.18.254 https://nvr.home.arpa/`; checar Traefik e rede `proxy`.
- Câmera sem gravar: ver `nvr_cam_<nome>`; conferir RTSP (`%40` na senha) e lockout.
- `Error reading frame -5` esporádico na rotação de segmento é benigno (arquivos
  finais válidos); acompanhar frequência.
- Disco/HD: `df -h /opt/lightnvr-recordings`; alertas `nvr_usage`.

## Manutenção

- Não alterar codec/transcoding sem medir.
- Não reabilitar `cam-16` (.16) sem probe RTSP `200 OK`; hoje está desabilitada.
- Revisar `UDMA_CRC` e `Load_Cycle` periodicamente.
- Logs internos (`.../var-log/lightnvr.log`, `go2rtc.log`) rotacionados por
  `/etc/logrotate.d/lightnvr` (diário, `size 20M`, mantém 7, `copytruncate`).
  Verificado 2026-10-05: o `logrotate.service` roda diariamente às 00:20; como
  o `size` **ignora** o intervalo, a rotação só ocorre na execução quando o
  arquivo passa de 20 MB. Em 2026-12-15 o `log_level` foi reduzido de `2`
  (INFO; ~100 MB/dia, ~97% `[INFO]`/`MP4Writer`) para `1` (WARN): o arquivo
  caiu para ~4 MB/dia e o stdout de ~33 mil para ~0,8 mil linhas/h, mantendo
  WARN/ERROR de gravação e `cam-17`. Backup do ini anterior em
  `/root/lightnvr-log-level-20261215/`.
- Backup: `/opt/scripts/backup-home-server.sh`.
