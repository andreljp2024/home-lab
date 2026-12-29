# Automações, Cenas e Rotinas — Home Assistant

Documento criado na **Etapa 22** (2026-10-02).
Estado desta etapa: **PREPARAÇÃO / DOCUMENTAÇÃO** — nenhuma automação, cena,
script ou helper ativo foi criado.

## Por que esta etapa não criou automações ativas

Dois motivos objetivos e independentes:

1. **Gate da Etapa 22, §1.** A Etapa 21 (auditoria completa) registrou riscos
   **ALTOS não resolvidos**:
   - **A1** — inexistência de backup fora do SSD (regra 3-2-1);
   - **A2** — SSH apenas por senha (`PasswordAuthentication yes`, sem chave pública).
     *(Atualização 2026-12-29: chaves Ed25519 de `root` e `andreljp` instaladas em
     2026-12-28, mas a senha SSH voltou a ser aceita e compartilhada em
     2026-12-29 — A2/F-01 reaberta; ver auditoria 2026-12-29.)*
   Enquanto houver risco ALTO pendente, a própria etapa determina: *"não iniciar
   novas automações importantes. Primeiro registrar a condição e limitar esta
   etapa à preparação/documentação."*

2. **Ausência de dispositivos reais.** O inventário (§4) mostra que o Home
   Assistant **não possui nenhum dispositivo controlável conectado** — sem Tuya,
   sem ESPHome, sem luzes, tomadas, sensores de temperatura/presença, portas ou
   câmeras. A §3 proíbe inventar `entity_id`. Sem entidades reais, automações de
   ação seriam fictícias.

> Quando A1 e A2 forem resolvidos **e** houver hardware real, este documento
> deve ser evoluído para a implementação das automações planejadas abaixo.

## Ambiente verificado

| Item | Valor |
|---|---|
| Home Assistant | `2026.9.4` (imagem `homeassistant/home-assistant:2026.9.4`) |
| Container | `homeassistant` — healthy, bridge na rede Docker `automation` |
| Timezone (host e HA) | `America/Fortaleza` (-03), NTP sincronizado |
| Acesso | via Traefik (rede `proxy`); sem exposição WAN; sem portas novas |
| Banco | SQLite padrão (`home-assistant_v2.db`), sem `recorder` custom |

## Inventário de integrações (core.config_entries)

| Integração | Origem | Dispositivos | Entidades | Estado | Observação |
|---|---|---|---|---|---|
| `sun` | import | 1 (Sun) | 9 | OK | Sensores solares (nascer/pôr/meio-dia/elevação). |
| `backup` | system | 1 (Backup) | 5 | OK | Backup nativo do HA; agenda + estado. |
| `go2rtc` | system | 0 | 0 | OK | Integração interna do HA (streaming). Sem câmera configurada. |
| `analytics` | system | 0 | 0 | OK | Telemetria de uso. |
| `mqtt` | user | 0 | 0 | OK | Broker `mosquitto:1883` (rede `automation`). Conectado. |
| `person` | — | 0 | 2 | OK | `person.administrador`, `person.administrador_2` (sem rastreamento de localização). |

**Não existem** integrações Tuya, ESPHome, câmera, Zigbee/Z-Wave/Matter/Thread.

## Inventário de entidades

Total: **16 entidades** — todas virtuais/sistema, nenhuma de dispositivo físico.

| Domínio | Qtde | Origem |
|---|---|---|
| `sensor` | 12 | `sun` (7 habilitados) + `backup` (5) |
| `person` | 2 | `person` |
| `binary_sensor` | 1 | `sun` (desabilitado pela integração) |
| `event` | 1 | `backup` |

Sem `light`, `switch`, `cover`, `climate`, `camera`, `lock`, `media_player`,
`fan`, `vacuum`, `sensor` de temperatura/umidade/presença.

## Áreas

Existem 3 áreas **sem dispositivos atribuídos** (criadas em etapa anterior):
`Sala de estar`, `Cozinha`, `Quarto`. Não foram criadas nem renomeadas áreas na
Etapa 22 (§6).

## Automações / Cenas / Scripts / Helpers

| Categoria | Quantidade | Observação |
|---|---|---|
| Automações (`automations.yaml`) | 0 | arquivo contém `[]` |
| Scripts (`scripts.yaml`) | 0 | vazio |
| Cenas (`scenes.yaml`) | 0 | vazio |
| Helpers (input_boolean/number/select/timer/schedule/counter) | 0 | nenhum criado |

## Equipamentos protegidos contra desligamento automático (§15/§16)

Regra permanente: **a automação residencial nunca pode derrubar a própria
infraestrutura.** Nenhuma automação pode desligar (direta ou indiretamente):

- Home Server `homelab` (este host);
- Roteador RouterOS / gateway `192.168.18.1`;
- switch principal da rede;
- HD do LightNVR (UUID `204f585b-3f1d-4a77-b7fc-796ca8b1792c`) e o LightNVR;
- Pi-hole e o broker MQTT quando outros dispositivos dependerem deles.

Esta lista deve ser implementada como condição/`alias` explícito em qualquer
automação futura que controle tomadas.

## Estrutura de modos planejada (não criada nesta etapa)

Quando houver dispositivos reais, avaliar helpers `input_select`:

```
Modos: Casa | Ausente | Noite | Férias
```

- **Casa** — operação normal.
- **Ausente** — reduz iluminação, arma notificações de eventos relevantes.
- **Noite** — redução de iluminação; silencia notificações não críticas.
- **Férias** — comportamento de ausência prolongada.

Não criar modos sem dispositivos que justifiquem ações (§9).

## Automações planejadas (aguardando hardware)

| # | Automação | Trigger | Condição | Ação | Dependência |
|---|---|---|---|---|---|
| 01 | HA iniciado | evento de start do HA | cooldown (evitar spam em reinícios) | notificação local discreta | canal de notificação |
| 02 | Serviço indisponível | entidade crítica `unavailable` por `for:` | lista curta de dispositivos críticos | notificação | dispositivos reais |
| 03 | Temperatura | limiar + `for:` | faixas normal/warning/critical | notificação/ação | sensor de temperatura |
| 04 | Presença | presença local | período | modo Casa/Ausente | sensor de presença |
| 05 | Iluminação | presença + noite | luz disponível | acionar luz | dispositivo de luz |
| 06 | Tomadas | evento | respeitar lista de protegidos | ligar/desligar | tomada inteligente |

Nenhuma será ativada sem entidade real correspondente e sem teste (§30).

## Notificações (§24)

Não existe canal de notificação configurado (sem Companion, Telegram, e-mail ou
webhook). A Etapa 20 já cobre alertas de infraestrutura **fora** do Home
Assistant, por decisão de arquitetura (evitar dependência circular — §18).
Nenhum canal novo foi instalado e nenhuma notificação foi duplicada.

## Segurança (§34)

- Nenhuma porta nova aberta; nenhum port forwarding; sem exposição WAN.
- Nenhuma credencial/token em automações ou documentação.
- HACS **não** instalado. Alexa **não** implementada (§35); arquitetura compatível
  para futura integração (Alexa → HA → dispositivos).

## Rastreabilidade

- Instruções: `/tmp/etapa22.txt`
- Relatório: `/opt/reports/etapa-22-homeassistant-automacoes.txt`
- Auditoria base (gate): `/opt/reports/etapa-21-auditoria-completa.txt`
- Backup pré-alteração: `/opt/docker/backups/homeassistant/`
