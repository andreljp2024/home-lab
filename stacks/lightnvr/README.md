# LightNVR — stack de gravação de câmeras

Consolidação operacional da Etapa 23. Sem senhas neste documento (as credenciais
de câmera ficam no banco do LightNVR e no `go2rtc.yaml`, ambos com acesso
restrito: `600`, UID `10001`).

## Container

- Compose: `/opt/docker/stacks/lightnvr/docker-compose.yml`
- Imagem: `ghcr.io/opensensor/lightnvr:0.51.0@sha256:7745513b230025122168305b5993b308281a85b6dd5b74d5df82d155fc7c0caf`
- Versão de homologação: [0.51.0](https://github.com/opensensor/lightNVR/releases/tag/v0.51.0). Implantação no host pendente.
- Rede: `proxy` (externa). Porta publicada: `8556/tcp+udp` (WebRTC). `8080`
  (web), `8554` (RTSP) e `8555` (go2rtc) são internas; `1984` é loopback.
- `security_opt: no-new-privileges:true`; bridge (não host); sem socket Docker.
- Healthcheck: `curl -fsS http://127.0.0.1:8080/api/health`.
- TZ: `America/Fortaleza`.

## Atualização de 0.48.2 para 0.51.0

Apenas a referência da imagem mudou no Compose. A nova versão inclui
alterações em go2rtc e SQLite. Não habilitar a saída externa opcional.
Antes da janela de manutenção, validar o Compose e baixar a imagem no
diretório do stack com `docker compose config --quiet` e `docker compose pull lightnvr`.
Confirmar a montagem de /opt/lightnvr-recordings e guardar uma cópia privada
da configuração, da imagem em uso e do Compose anterior. Executar
`/opt/docker/scripts/lightnvr-db-snapshot.sh` e verificar se existe um novo
snapshot íntegro em /var/backups/lightnvr. Preservá-lo fora da retenção.

Na janela, com a gravação temporariamente interrompida, atualizar apenas o
serviço com `docker compose up -d --no-deps --wait --wait-timeout 240 lightnvr`.
Conferir saúde, versão, 13 câmeras, gravações novas e anteriores, RTSP,
WebRTC e consumo de CPU e memória. Não considerar a saúde HTTP suficiente.

Em caso de falha, parar o serviço e preservar o estado novo para análise.
Restaurar a configuração e o Compose anterior com `ghcr.io/opensensor/lightnvr@sha256:67c5e589e0d061701afd249c8be83a2726d2eb0d08ce41629e66a19d6f165cbf`.
Se o banco mudou, restaurar o snapshot anterior com o serviço parado,
sem misturar WAL/SHM de outra versão. Preservar os arquivos de vídeo.
A restauração do banco pode perder índices e alterações posteriores ao
snapshot. Recriar apenas o LightNVR e repetir as verificações.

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

Se o HD cair, o mountpoint continua existindo no SSD e o LightNVR gravaria no SSD.
O `lightnvr-storage-guard.timer` (2 min) **mantém o container rodando** nesse caso
(para preservar o live view/imagem ao vivo) e grava um alerta crítico; as
gravações recentes iriam para o SSD, então o container só é parado como
EMERGÊNCIA de last-resort quando o filesystem raiz ultrapassa
`ROOTFS_USAGE_EMERGENCY` (padrão 90%, ajustável via variável de ambiente).
Quando o HD volta, o guard reinicia o container automaticamente.
Detecção também em `nvr_mount` (CRIT). Nada é apagado ou formatado automaticamente.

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
| cam-108 | .108 | 1920x1080 | h264 | 20 | sim | sim | ativo (Mibo; RTSP direto) |

- Gravando: **12 streams** contínuas — 9 Hikvision + `cam-98` (XPE) +
  `cam-99` (BVR) + `cam-108` (Mibo). `streams.name` é a chave em
  `.../mp4/<stream>/`. No tile ao vivo: `cam-99`; total **11 tiles**.
- **`cam-16` desabilitada (2026-11-03):** sem resposta em 80/443/554/8000,
  `recv=0` e nenhum `.mp4`; foi marcada `enabled=0`, `streaming_enabled=0`,
  `record=0` para remover o tile preto e o loop de recuperação. Reabilitar só
  após probe RTSP `200 OK`.
- **`cam-99` recuperada (2026-11-03):** estava offline desde 2026-11-01 e sem
  segmentos novos; voltou à LAN e o `docker restart lightnvr` reiniciou o
  `MP4Writer`. Validado com frame JPEG `200` e segmentos de 30 s.
- **`cam-108` (Mibo, 2026-11-26):** Intelbras `iM3B-C` em
  `192.168.18.108` (serial `DHA0006599845`, firmware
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
- Labels em `/opt/docker/stacks/lightnvr/docker-compose.yml` (não em arquivo
  dinâmico).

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
  `start_onvif_discovery` também loga erro/deprecated, mas o módulo inicializa
  e o inventário tem 12 dispositivos.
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
  Verificado 2026-10-05: o `logrotate.service` roda diario às 00:20; como o
  `size` **ignora** o intervalo, a rotação só ocorre quando o arquivo passa de
  20 MB na execução (~12 MB/dia ⇒ a cada ~1,5–2 dias). teto ≈ 7 × 20 MB.
- Backup: `/opt/scripts/backup-home-server.sh`.

## Verificação do armazenamento e das cópias

Implante juntos scripts/validar_lightnvr.py, scripts/lightnvr-db-snapshot.sh,
scripts/backup-restic.sh e monitoring/{lib,health-check}.sh. Sincronize
host/scripts/lightnvr-storage-guard.sh e postboot-validate.sh com /opt/scripts.
O teste de escrita e a recuperação automática exigem o UUID da montagem
esperada. A divergência gera alerta crítico. O monitor não interrompe um
container já ativo só por divergência de UUID. Confira a montagem antes
de iniciar ou recriar o serviço.

Antes da ativação, teste uma cópia SQLite autônoma em diretório privado com
`python3 scripts/validar_lightnvr.py /caminho/snapshot.db`. Não aponte esse
comando para o banco ativo. A cópia deve conter streams e recordings e ao
menos uma câmera com nome e URL preenchidos. O script de publicação exige
também 1 MiB e integridade SQLite. Uma queda na contagem é anotada no log.
Defina LNS_MIN_STREAMS conforme o inventário confirmado nos serviços de
snapshot, backup e monitoramento para rejeitar contagens abaixo do mínimo.
Essa validação não verifica a existência dos vídeos nem a conectividade.
