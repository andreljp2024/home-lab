# Home Lab • Enlace

**[Instalação limpa com Debian 13 e OpenCode](INSTALACAO.md)** · Comece pelo núcleo local de cinco containers. O comando do projeto é `/instalar-homelab`.

[![Validação da homologação](https://github.com/andreljp2024/home-lab/actions/workflows/gateway.yml/badge.svg?branch=fix%2Fgateway-homologacao)](https://github.com/andreljp2024/home-lab/actions/workflows/gateway.yml)
[Documentação](README-DOCUMENTATION.md) · [Operação](RUNBOOK.md) · [Validação](VALIDACAO.md) · [Histórico](CHANGELOG.md)

Infraestrutura residencial em Debian 13 para DNS, automação, câmeras, armazenamento e portaria IP.
A branch `fix/gateway-homologacao` define **14 stacks Docker Compose e 20 containers**.
O gateway MaIA e o coletor do Fail2Ban rodam no host, fora dessa contagem.

> **Homologação em 13/12/2026.** O CI testa o código e a restauração em laboratório.
> A migração de DNS, as gravações das câmeras e a aplicação DoorIA completa ainda
> exigem validação no servidor. Os nomes abaixo são internos à rede local.

## Encontre o serviço

| Área | Acesso previsto | Guia |
|---|---|---|
| Homepage e Traefik | `home.home.arpa` e `traefik.homelab.local` | [Serviços](SERVICES.md) |
| AdGuard Home v1.0.2 | `adguard.home.arpa` e DNS em `192.168.18.254:53` | [Migração do Pi-hole e reversão](stacks/adguardhome/README.md) |
| LightNVR 0.51.0 | `nvr.home.arpa` | [Armazenamento e câmeras](stacks/lightnvr/README.md) |
| Home Assistant, ESPHome e Mosquitto | `ha.home.arpa`, `esphome.home.arpa` e MQTT | [Dependências](DEPENDENCIES.md) |
| Cloudreve | `drive.home.arpa` | [Arquivos e persistência](docs/services/cloudreve/README.md) |
| MikroDash e Nasnet Panel | `mikrodash.home.arpa` e `nasnet.home.arpa` | [MikroDash](stacks/management/mikrodash/README.md) · [Nasnet](stacks/management/nasnet-panel/README.md) |
| Uptime Kuma | `uptime.home.arpa` | [Monitoramento](monitoring/README.md) |
| Epson L3110 USB | `print.home.arpa:631` e `scanner.home.arpa` | [Impressão IPP e scanner](stacks/epson/README.md) |
| Fail2Ban | `http://127.0.0.1:3000/fail2ban/` no servidor | [Ativação e túnel SSH](stacks/FAIL2BAN.md) |
| DoorIA | `portaria.home.arpa` | [Pré-requisitos e patches](stacks/dooria/README.md) |

## Comece pela validação

Use um clone de trabalho separado da instalação em produção. Os comandos abaixo
exigem Git, Node.js 24, Python 3.11 ou superior e Docker Compose com saída JSON.

```bash
git clone --branch fix/gateway-homologacao --single-branch https://github.com/andreljp2024/home-lab.git
cd home-lab
npm ci --ignore-scripts
npm test
node -r ts-node/register tests/dev.cjs
bash tests/validar-compose.sh
```

A verificação conjunta compara portas, montagens versionadas e nomes dos containers
com o monitoramento. Ela usa `git ls-files` e requer um clone Git. Para reproduzir
os testes de DNS, navegador e restauração, consulte [Validação](VALIDACAO.md).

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

## Antes de implantar

1. Confira o [inventário](INVENTORY.md), a rede Docker `proxy` e os arquivos privados exigidos pelas stacks.
2. Verifique a [recuperação dos dados](RECOVERY.md) e a montagem do disco em `/opt/lightnvr-recordings`.
3. Reserve uma janela para a troca do DNS. Mantenha o Compose e os dados anteriores para reversão.
4. Confira a revisão externa `68c155a` e os patches do DoorIA conforme o [guia de validação](VALIDACAO.md).
5. Após cada mudança, siga o [runbook](RUNBOOK.md) e registre o resultado no [histórico](CHANGELOG.md).
