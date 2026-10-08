# Etapa 30 — Display, rotação e HDMI

Documentação consolidada da **Etapa 30** no formato da Etapa 30.1. Origem:
`/opt/reports/etapa-30-display-hdmi.txt` e outras fontes do projeto.

- **Status:** CONCLUÍDA COM PENDÊNCIA (teste de reboot físico não executado).
- **Data de execução:** 2026-10-03.
- **Tags:** `console-local`, `X11`, `Fluxbox`, `Chromium`, `RandR`, `HDMI`.

## Objetivo

Tornar o console local (da Etapa 29) uma estação visual flexível: girar a tela
(90/180/270°), conectar monitor externo por HDMI, espelhar/estender, e escolher
onde exibir o Homepage — de forma **reversível** e sem tocar nos serviços.

## Contexto (entrou a Etapa 30) — o que já existia (Etapa 29)

- Console local: Fluidador de janelas **Fluxbox** sobre **X.Org X Server**
  (sessão X11, não Wayland) + **Chromium** em quiosque do Homepage
  (`home.home.arpa`).
- Autenticação automática no TTY1; perfil de vídeo do Chrome com `--disable-gpu`
  (software rendering — sem EGL/ANGLE no hardware).
- O kiosk abria `home.home.arpa` (painel Homepage).

## Hardware gráfico

- GPU: Intel **Ironlake/Arrandale** (`[8086:0046]`, rev 02) — placa Samsung
  `[144d:c551]`.
- Driver kernel: **i915**; driver X: `xserver-xorg-video-intel`
  (2.2.99.917+git20210115-1).
- Kernel: `6.12.111+deb13-amd64`. Sem Wayland — X11.

## Displays

- **Interno** `LVDS-1`: connected/primary, 309×174 mm, resolução preferida
  **1366×768 @ 60 Hz**; suporta rotação normal, left, inverted e right (RandR).
  Drivers do painel suportam rotação por RandR (funcional).
- **HDMI** `HDMI-1` (kernel `HDMI-A-1`): no fim da etapa, monitor externo
  conectado → estado `connected`. `VGA-1` e `DP-1` existem e permanecem
  desconectados.

## O que foi entregue

- Rotação reversível da tela interna via RandR (90/180/270).
- Suporte à conecção de monitor externo por **HDMI** com kiosk reexibido.
- Escolha de destino da exibição — notebook e/ou monitor — incluindo uso físico
  invertido.

> Detalhes executáveis (comandos Xrandr, scripts, validação) no relatório de
> origem: `/opt/reports/etapa-30-display-hdmi.txt`.

## Pós-Etapa 30 — evolução observada (2026-10-05/06)

Após a Etapa 30, o console passou por ajustes registrados no `CHANGELOG.md`:

- **Kiosk no monitor externo**: perfil de vídeo `extend` (2026-10-05).
- **Tema do Homepage** preto/verde ("matrix") + rota local para o quiosque
  (2026-10-05/06).
- **Grade do NVR ordenada por IP** (todas as 10 câmeras validadas) e
  **quiosque sobe sozinho no boot** (autologin TTY1) (2026-10-06).
- **Correção de persistência da ordem da grade**: o valor de
  `lightnvr-camera-order` no localStorage do Chromium do kiosk era perdido no
  restart porque o diretório `Local Storage/leveldb` do perfil do kiosk estava
  com permissão `root:root 775` (o Chromium roda como `andreljp` e não podia
  gravar no disco). Corrigido com `chown -R andreljp:andreljp` +
  `chmod 700` no diretório `~/.config/chromium-kiosk/Default/Local Storage` —
  ver `CHANGELOG.md` (2026-10-06).
- **Kiosk na Homepage (Etapa 35, ADR-025, 2026-10-08)**: o kiosk deixou de
  exibir a grade ao vivo e passou a abrir a **Homepage** (`kiosk.home.arpa`,
  sem vídeo), baixando a CPU do Chromium. O launcher também passou a **zerar a
  sessão** do Chromium antes de cada start (não restaurar a última aba).
  Ver `CHANGELOG.md` e `ARCHITECTURE-DECISIONS.md` (ADR-025).
- **Etapa 35 (2026-10-08)**: o kiosk passou a exibir a **Homepage**
  (`kiosk.home.arpa`) em vez da grade ao vivo do NVR (CPU ~126% → ~45%;
  ADR-025). Em seguida, o launcher passou a **apagar a sessão do Chromium**
  antes de cada start (não restaurar a aba anterior após desligamento sujo) —
  ver `CHANGELOG.md`.

## Ferramentas auxiliares

- `/opt/scripts/cdp-eval.py` — helper CDP (websocket puro, sem dependências)
  usado para injetar a ordem do grid via `localStorage` no kiosk.
  Uso: `cdp-eval.py <webSocketDebuggerUrl> <expr>`.

## Pendências (desta etapa)

- Teste de reboot físico do host com o estado HDMI final (não executado na
  própria etapa).
- Refinar mapeamento de monitores em perfis (hot-swap HDMI) se necessário.