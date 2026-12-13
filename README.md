<div align="center">

# 🏡 Enlace-DoorIA & Home Lab Infrastructure
### *Plataforma Autônoma de Portaria IP, CFTV e Inteligência Operacional (Local-First)*

![Status](https://img.shields.io/badge/Status-Homologacao-orange?style=for-the-badge)
![Debian](https://img.shields.io/badge/OS-Debian%2013%20Trixie-blue?style=for-the-badge)
![Docker](https://img.shields.io/badge/Containerization-Docker-2496ED?style=for-the-badge)
![AI Gateway](https://img.shields.io/badge/MaIA_Gateway-Test-orange?style=for-the-badge)

</div>

---

## 🔍 Visão Geral do Projeto

O **Enlace-DoorIA** é um sistema avançado de controle de acesso, interfonia IP via Asterisk, monitoramento CFTV (go2rtc) e automação residencial, projetado sob a estrita filosofia **Local-First** e governado por um **Policy Engine** para máxima segurança física e digital.

---

## 🛠️ Stack Tecnológica & Arquitetura

```
               [ Debian 13 Host (192.168.18.254) ]
                              │
         ┌────────────────────┴────────────────────┐
         ▼                                         ▼
  [ Docker Engine ]                        [ Serviços de Borda ]
   ├── Traefik (TLS / Proxy)                ├── Fail2Ban (Intrusão)
   ├── AdGuard Home (DNS / AdBlock)              ├── Asterisk 20 (VoIP/SIP)
   ├── LightNVR (CFTV 13 Câmeras)           └── go2rtc (WebRTC <50ms)
   └── DoorIA Core (PostgreSQL + Drizzle)
```

### Principais Módulos:
1. **MaIA (Módulo de Automação e Inteligência Autônoma):** Gateway com integração opcional ao NineRouter. O servidor da raiz não implementa fallback Gemini.
2. **Fail2Ban Security Dashboard:** [Painel web de leitura](stacks/FAIL2BAN.md) em `/fail2ban/`, com coleta a cada 30 segundos.
3. **Policy Engine:** Motor de validação que impede acessos diretos desautorizados a relés, fechaduras e banco de dados.

---

## Como executar o gateway independente

Use Node.js 24 na raiz deste repositório. O gateway de homologação roda em
127.0.0.1 na porta 3000 por padrão. Configure uma conta antes de entrar.

```bash
npm ci --ignore-scripts
npm test
node --env-file=/caminho/privado/gateway.env server.js
```

Crie o arquivo privado fora do Git com permissão 600 seguindo o modelo
[.env.example](.env.example). Defina GATEWAY_ADMIN_PASSWORD para admin ou
GATEWAY_OPERATOR_PASSWORD para operator com senhas fortes e distintas.
Uma conta sem senha configurada fica desabilitada. Use HOST e PORT apenas
quando necessário. O comando npm start espera as variáveis já exportadas.

As sessões ficam na memória de um processo e expiram em uma hora ou ao reiniciar.
O logout revoga a sessão atual. Este gateway é para homologação local.

- GET /api/v1/health e /api/v1/health/live indicam que o processo responde.
- GET /api/v1/health/ready exige pelo menos uma conta configurada.
  A prontidão não certifica PostgreSQL, IA nem equipamentos externos.
- POST /api/v1/ai/maia exige uma sessão e configuração do NineRouter.
  Configure somente um destino aprovado para receber perguntas e resultados
  das consultas. Sem configuração a API retorna 503. Falhas do provedor
  retornam 502 e o limite de 15 segundos retorna 504.
- npm run test:painel executa o teste externo do Traefik separadamente.

## Infraestrutura do Home Lab

A árvore dos stacks pertence a /opt/docker. A aplicação completa do Compose
usa outra árvore em /opt/dooria, incluindo Dockerfile e src/db/init.sql.
Este repositório isolado não contém essa base. Consulte o
[procedimento do DoorIA](stacks/dooria/README.md) e confirme o clone externo
e os patches antes de planejar a implantação. Não substitua a aplicação
completa pelo gateway da raiz.

Veja [o registro de validação](VALIDACAO.md) e o [histórico](CHANGELOG.md).

[Configuração e migração do AdGuard Home](stacks/adguardhome/README.md)
