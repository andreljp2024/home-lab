# DoorIA — Checklist de validação em campo

Gerado em **2026-11-04**. Use este roteiro no totem e no portão, depois de
concluir as validações de software (`preflight`, `smoke`, `restore-test`).

## Segurança

- [ ] Isolar a área do portão: **nenhuma pessoa, veículo ou animal** no raio de
      movimento.
- [ ] Duas pessoas: uma no totem/portão e outra acompanhando o painel/softphone.
- [ ] Ter à mão a liberação manual/Chave do portão antes de testar `*07`/`*08`.
- [ ] Não testar abertura em horário de fluxo intenso.
- [ ] Nunca colar senhas em comandos, prints ou mensagens. Valores ficam em
      `/opt/docker/secrets/dooria/app.env` (modo `600`).

## Pré-requisitos

- [ ] Perfil atual de produção web: `NODE_ENV=production`, `DEPLOY_TARGET=production`,
      `HARDWARE_MODE=simulated`, `TRIGGER_METHOD=ami` (o go-live físico muda
      `HARDWARE_MODE=real`).
- [ ] Totem XPE 3115-IP em `192.168.18.98` registrado como ramal `100`.
- [ ] Softphone SIP real disponível (Linphone, Zoiper ou similar). **Não use o
      modal “WebPhone” do painel para o teste de áudio**: ele é demonstrativo e
      não registra SIP nem transporta áudio real.
- [ ] Credenciais do ramal de teste `101` (ou `102`/`201`) em `SIP_PASS_101`,
      `SIP_PASS_102`/`SIP_PASS_201` no `app.env`.
- [ ] Acesso ao painel web e à UI do XPE.

### Registrar o softphone de teste

No softphone, criar conta SIP:

| Campo | Valor |
|---|---|
| Servidor/proxy | `192.168.18.254` |
| Porta | `5060` |
| Transporte | `UDP` |
| Usuário/autenticação | `101` (ou `102`/`201`) |
| Senha | valor de `SIP_PASS_101` (ou `SIP_PASS_102`/`201`) |
| Codecs | `PCMA` e `PCMU` |
| DTMF | `RFC2833` (preferencial) ou `SIP INFO` |

Valide o registro:

```bash
cd /opt/docker/stacks/dooria
docker exec dooria-asterisk asterisk -rx 'pjsip show contacts'
# Esperado: 100/... Avail e 101/... Avail (além do 100 do XPE)
```

## 1. Pré-voo de software

Executar em `/opt/docker/stacks/dooria`:

```bash
bash scripts/check-totem-sip.sh
bash scripts/smoke-test.sh
bash scripts/preflight.sh
bash scripts/restore-test.sh
```

- [ ] `check-totem-sip.sh`: “Tudo OK — totem registrado”.
- [ ] `smoke-test.sh`: **26 OK / 0 FAIL / 1 SKIP**.
- [ ] `preflight.sh`: **24 OK / 0 WARN / 0 FAIL**.
- [ ] `restore-test.sh`: Fase 1 e Fase 2 OK.
- [ ] `pjsip show contacts`: ramal `100` `Avail`.

## 2. Chamada totem → ramal e áudio

Com `HARDWARE_MODE=simulated` (sem risco de abrir o portão):

- [ ] No totem, chamar o ramal `101` (ou `102`/`201`) cadastrado no softphone.
- [ ] O softphone toca e a chamada pode ser atendida.
- [ ] Áudio do totem → softphone audível.
- [ ] Áudio do softphone → totem audível.
- [ ] Conversar por **30 s** sem queda, eco insuportável ou áudio unidirecional.
- [ ] Desligar pelo softphone e pelo totem; chamada encerra nos dois lados.
- [ ] `docker exec dooria-asterisk asterisk -rx 'core show channels'` volta a
      **0 canais ativos**.
- [ ] Registrar o evento no audit/painel (horário, ramal, duração).

Se houver falha de áudio: confirmar codecs `alaw/ulaw`, `direct_media=no`,
NAT/rota LAN e se o softphone está na mesma LAN. Não seguir para o teste real.

## 3. DTMF sem abrir o portão (simulado)

Ainda com `HARDWARE_MODE=simulated`:

- [ ] Durante uma chamada ativa, enviar `*07`.
- [ ] O painel/audit registra a intenção de abertura de pedestre.
- [ ] O relé físico **não** abre (modo simulado).
- [ ] Repetir com `*08` (garagem) e confirmar que também não abre.
- [ ] Logs do `dooria-app` mostram o callback DTMF autenticado, sem erro de
      segredo compartilhado.

## 4. Abertura real do portão (somente após 1–3 OK)

Editar `/opt/docker/secrets/dooria/app.env`:

```dotenv
HARDWARE_MODE=real
TRIGGER_METHOD=ami
```

Aplicar:

```bash
cd /opt/docker/stacks/dooria
docker compose up -d --force-recreate dooria-app
docker exec dooria-app wget -qO- http://127.0.0.1:3000/api/v1/health/ready
```

Com a área isolada, repetir a chamada:

- [ ] Com a chamada ativa, enviar `*07`.
- [ ] O relé de **pedestre** abre, com clique/feedback e fechamento automático.
- [ ] O audit registra `door_pedestre` e o horário.
- [ ] Repetir com `*08`: abre **somente** a garagem.
- [ ] Confirmar que `*07` não abre a garagem e `*08` não abre o pedestre.
- [ ] Testar abertura manual/Chave física e confirmar que continua funcional.
- [ ] Após o teste, confirmar que ambos os portões estão fechados e seguros.

Se qualquer abertura ocorrer no portão errado, **parar imediatamente**, voltar
para `HARDWARE_MODE=simulated` e revisar o mapeamento do relé no XPE.

## 5. Sensor/reed switch

- [ ] Abrir o portão manualmente: estado deve ir para **aberto**.
- [ ] Fechar o portão: estado deve voltar para **fechado**.
- [ ] Não deve ficar preso em `desconhecido` ou `sem_sensor`.
- [ ] Se não houver sensor físico instalado, registrar **N/A** e manter a
      pendência de hardware.

## 6. Câmera e WebRTC

- [ ] No painel, abrir **Câmeras IP ONVIF**.
- [ ] Câmera da portaria exibe vídeo ao vivo (640×480, sem tela preta).
- [ ] Vídeo permanece estável após 1 minuto e após F5.
- [ ] As 4 câmeras sem RTSP aparecem como offline, sem quebrar a tela.

## 7. Cutover para produção

Somente depois de **todos** os itens acima OK:

```dotenv
NODE_ENV=production
DEPLOY_TARGET=guarita
HARDWARE_MODE=real
TRIGGER_METHOD=ami
```

```bash
cd /opt/docker/stacks/dooria
docker compose up -d --force-recreate dooria-app
bash scripts/smoke-test.sh
bash scripts/preflight.sh
```

- [ ] `GET /api/v1/auth/options` → `demoLoginEnabled:false`.
- [ ] Botões demo ausentes no login; seletor de papel demo ausente.
- [ ] `POST /api/v1/auth/switch-role` → **403**.
- [ ] Login por credenciais admin funciona; logout revoga a sessão.
- [ ] Repetir uma chamada real e uma abertura `*07`/`*08` em produção.
- [ ] `smoke-test.sh` e `preflight.sh` sem FAIL.
- [ ] Confirmar `HARDWARE_MODE=real` e `TRIGGER_METHOD=ami` no container:
      `docker exec dooria-app printenv HARDWARE_MODE TRIGGER_METHOD`.

## 8. Rollback

Se qualquer item falhar, interromper o go-live:

```dotenv
NODE_ENV=production
DEPLOY_TARGET=production
HARDWARE_MODE=simulated
TRIGGER_METHOD=ami
```

```bash
cd /opt/docker/stacks/dooria
docker compose up -d --force-recreate dooria-app
```

- [ ] Portões fechados e área segura.
- [ ] Painel volta ao modo homologação.
- [ ] Registrar o FAIL, horário, ramal e trecho de log (sem segredos).

## 9. Evidências

| Hora | Teste | Esperado | Obtido | OK? | Responsável |
|---|---|---|---|---|---|
|  | `check-totem-sip` | contact 100 Avail |  |  |  |
|  | Chamada 100→101 | áudio bidirecional |  |  |  |
|  | DTMF `*07` simulado | audit, sem relé |  |  |  |
|  | DTMF `*08` simulado | audit, sem relé |  |  |  |
|  | DTMF `*07` real | abre pedestre |  |  |  |
|  | DTMF `*08` real | abre garagem |  |  |  |
|  | Reed switch | aberto/fechado |  |  |  |
|  | Câmera WebRTC | 640×480 estável |  |  |  |
|  | Cutover produção | demo off/403 |  |  |  |

## Resultado final

- [ ] **GO** — todos os testes essenciais OK; produção liberada.
- [ ] **NO-GO** — algum teste falhou; rollback aplicado e pendência registrada.

Observações:

```text

```
