# Validação da homologação

Para validar a instalação em etapas, siga [Instalação limpa](INSTALACAO.md). Os testes do gerador e dos perfis Compose não comprovam uma implantação física completa.

Com Node 24, rode `npm ci --ignore-scripts`, `npm test` e
`node -r ts-node/register tests/dev.cjs`. O último inicia o gateway TypeScript
em porta local temporária e consulta a rota de saúde.

O CI executa `bash tests/validar-compose.sh` com arquivos de ambiente vazios
e credencial fictícia para validar a configuração das 14 stacks.
O teste cruza os nomes dos containers com os grupos CRIT e WARN, detecta
sobreposição de portas publicadas por protocolo e endereço e exige conteúdo
versionado não vazio nas montagens de stacks, static e configs. Endereços
coringa são tratados de forma conservadora. O teste não consulta as portas
ocupadas no Debian, as credenciais reais nem os volumes externos.

O CI também executa a suíte Python com o AdGuard Home, o painel em Chromium
e restauração em laboratório. A aplicação DoorIA depende da base externa
68c155a para validar os patches e a imagem.

## Reproduzir a suíte Python

Na raiz do clone, use um ambiente virtual e um binário oficial do AdGuard
Home v1.0.2 compatível com sua arquitetura. O [workflow](.github/workflows/gateway.yml)
registra o SHA-256 do pacote Linux amd64 usado pelo CI.

```bash
python3 -m venv .venv
. .venv/bin/activate
python -m pip install bcrypt PyYAML
export AGH_BIN=/caminho/absoluto/AdGuardHome
test -x "$AGH_BIN" && python -m unittest discover -s tests
```

Sem o binário, o teste de DNS real pode ser ignorado. Confira o resumo
de testes antes de registrar o resultado. As tarefas de restauração
PostgreSQL e Docker e o navegador usam ambientes separados no CI.
Execute esses testes em laboratório isolado.

## Backups e limites dos testes

O backup manual do Home Assistant requer Python 3 com sqlite3, GNU tar,
gzip e espaço para a cópia SQLite, o tar e sua versão compactada.
Cloudreve e MikroDash exigem ao menos uma tabela de aplicação. Esse teste
não confirma se os registros esperados estão presentes.

A política de permissões foi preservada. As consultas de MikroDash,
LightNVR e Asterisk continuam restritas pela política atual. Não interpretar
a presença do arquivo do MikroDash como contagem de roteadores. A contagem
do Fail2Ban soma registros por jail e não representa IPs únicos.

Antes de produção, validar o clone externo, o Compose, as dependências
reais, o painel, a disponibilidade dos equipamentos e a restauração de
backups. Os testes locais não comprovam esses itens. Revisar a gestão de
identidades antes de disponibilizar o gateway fora do ambiente local.
Substituir quaisquer credenciais já publicadas que tenham sido reutilizadas.

Para desfazer a homologação, encerre o processo local e restaure a cópia
anterior em diretório separado. Não reative contas de demonstração.
Nenhum volume, serviço do host ou banco de dados foi alterado.

## Validar o DoorIA com o clone ou um Git bundle

A suíte Python testa o fluxo com um repositório sintético e verifica o formato
dos patches reais. A compatibilidade com a aplicação exige o commit externo
`68c155a`. Execute a partir da raiz do Home Lab.

```bash
# Reconstrução temporária da revisão e aplicação dos dois patches
bash stacks/dooria/scripts/validar-base.sh /opt/dooria

# Após aplicar os patches no clone, antes do build
bash stacks/dooria/scripts/validar-base.sh --conferir /opt/dooria
```

O segundo comando também exige HEAD na revisão correta e compara o conteúdo
dos arquivos regulares esperados. Arquivos extras, links e permissões
precisam de revisão separada. Nenhum comando faz build ou altera o clone.

Para validar offline, em um clone autorizado com HEAD em 68c155a, gere um
bundle completo em diretório privado. Ele inclui o histórico até HEAD e
deve permanecer fora do repositório e de qualquer link público.

```bash
(umask 077 && git -C /opt/dooria bundle create "$HOME/dooria.bundle" HEAD)
bash stacks/dooria/scripts/validar-base.sh "$HOME/dooria.bundle"
```

O bundle não inclui mudanças locais. Use `--conferir` somente no clone.

## Revisão de 13/12/2026 após a atualização do LightNVR

A suíte Python cobre restauração de cópia SQLite sintética com WAL,
rejeição de arquivos inválidos, preservação da última cópia, UUID simulado,
contador de falhas e retomada simulada do DNS. Ative AGH_BIN apontando
para o binário oficial para incluir DNS real em loopback. Os testes Node
verificam também GET /api/v1/ai/maia/tools com autenticação. Esse catálogo
indica permissão de consulta, não disponibilidade de serviços no host.
As restrições existentes de Asterisk, câmeras e MikroTik permanecem.

A branch feat/dooria-integration contém o Compose, mas não fornece
Dockerfile nem src/db/init.sql da base 68c155a. Ainda é necessário
o clone original para validar a aplicação completa. O gateway local
não substitui essa base.
