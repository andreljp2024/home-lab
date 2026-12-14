# Dependências

Mapa de dependências do Home Server. Ajuda a avaliar o impacto de cada
componente e a ordem correta de recuperação/rebuild.

## Diagrama

```text
Energia / RouterOS (192.168.18.1)
        |
   Rede LAN 192.168.18.0/24
        |
   SO Debian + Docker
        |
   +----+-------------------------------------------------+
   |                                                      |
 HDD (UUID 204f...)                         rede docker proxy/automation
   |                                                      |
 LightNVR  <-- câmeras LAN                    +-----------+-----------+
                                              |           |           |
                                            Traefik     AdGuard Home    Mosquitto
                                               |                       |
                                      HA / ESPHome / AdGuard Home / NVR   Home Assistant
                                                |
                                   Homepage (painel, docker.sock:ro)
                                                |
                                Uptime Kuma (disponibilidade, monitores
                                falam direto com os containers na proxy)
                                                 |
                                MikroDash (gestão RouterOS 7; sobe sem
                                RouterOS cadastrado, SQLite local)
                                                 |
                                Nasnet Panel (consulta read-only; 3 proxies
                                socat em nasnet-routers -> API-SSL 8729)
```

## Dependências por serviço

| Serviço | Depende de | É dependência de |
|---------|-----------|------------------|
| LightNVR | HDD montado, câmeras LAN, Docker | — (crítico isolado) |
| Traefik | Docker socket, rede `proxy`, certs | acesso web a HA/ESPHome/AdGuard Home/NVR |
| AdGuard Home | Docker, rede `proxy`, upstream | DNS local (LAN) |
| Home Assistant | Mosquitto, rede `automation`, Traefik | — |
| Mosquitto | Docker, rede `automation` | Home Assistant |
| ESPHome | Docker, rede `proxy`, Traefik | — (sem dispositivo) |
| Homepage | Docker socket (ro), rede `proxy`, Traefik, AdGuard Home (DNS) | — (só o painel; não é dependência de outros) |
| Uptime Kuma | rede `proxy`, Traefik (acesso), AdGuard Home (DNS do nome) | — (só monitora; não é dependência de outros) |
| MikroDash | rede `proxy`, Traefik, AdGuard Home (DNS), SQLite local | — (só gerencia RouterOS; sobe sem eles) |
| Nasnet Panel | redes `proxy`/`nasnet-routers`, Traefik, AdGuard Home (DNS), 3 proxies socat | — (só consulta RouterOS; não é pré-requisito de nada) |
| DoorIA | Docker, rede `dooria-net` (interna), `proxy` (Traefik), Postgres próprio, Asterisk, go2rtc, AdGuard Home (DNS `portaria.home.arpa`) | — (isolado; não é dependência de outros) |

## Regras de ouro

1. **LightNVR NÃO deve depender do Home Assistant.** Se o HA cair, o NVR
   continua gravando.
2. Docker é pré-requisito de todos os containers; reiniciá-lo não destrói
   dados (Etapa 24, teste 02).
3. O HDD é pré-requisito apenas do LightNVR.
4. O stack **DoorIA** é isolado (`dooria-net` própria) e não é pré-requisito
   de nenhum outro serviço. O build do app depende do clone `/opt/dooria`
   (fora do repositório); os containers prontos, não.
4. Traefik e AdGuard Home são "de acesso"; sua queda afeta o acesso, não os
   dados.

## Ordem de inicialização (recuperação/rebuild)

1. Rede/energia (RouterOS).
2. SO e Docker.
3. HDD (montagem por UUID).
4. Mosquitto → Traefik → AdGuard Home.
5. Home Assistant / ESPHome.
6. Homepage (painel), Uptime Kuma, MikroDash e Nasnet Panel
   (monitoramento/gestão).
7. LightNVR.

## Dependências externas

| Recurso | Uso | Observação |
|---------|-----|------------|
| Upstream DNS `94.140.14.14`/`94.140.15.15` | AdGuard Home | Internet opcional |
| `1.1.1.1`, `8.8.8.8` | AdGuard Home | Upstreams adicionais |
| Câmeras IP (`192.168.18.10/.12/.13/.14/.15/.17/.18/.19/.22/.26`) | LightNVR | Dependências de hardware |
| Relógio/`America/Fortaleza` | Logs e agendamentos | Host + HA |

## Onde quebra primeiro

- Sem HDD → LightNVR não grava (guard alerta em 2 min).
- Sem Docker → tudo para.
- Sem AdGuard Home → a continuidade depende dos resolvedores configurados nos clientes.
  Um DNS público não conhece os registros internos de `.home.arpa`.
- Sem Traefik → web dos serviços internos para.
- Sem Mosquitto → HA perde MQTT; NVR segue.
- Sem Homepage → perde apenas o painel; serviços e gravações seguem.
- Sem Uptime Kuma → perde a visão de disponibilidade; **não afeta** DNS,
  serviços nem gravação (o Kuma nunca é pré-requisito de nada, §14).
- Sem MikroDash → perde inventário/métricas de RouterOS; **não afeta** a
  operação dos RBs nem o restante do HomeLab.
- Sem Nasnet Panel → perde a visão de consulta do Nasnet; **não afeta** os
  RBs, o MikroDash nem o restante do HomeLab.
- Sem o clone `/opt/dooria` → não é possível **rebuildar** o `dooria-app`
  (o container em execução segue no ar); o restante do DoorIA sobe normal.

Detalhes de recuperação: `/opt/docker/RECOVERY.md`.
