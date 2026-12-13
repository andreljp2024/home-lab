# Validação local de 13/12/2026

Base cf4f52d. O escopo é o gateway Node da raiz. Node 24, instalação
isolada com npm ci --ignore-scripts, compilação TypeScript e oito testes HTTP
com servidor em porta efêmera e provedor simulado. O teste do painel exige
o ambiente real e foi separado da suíte local. A validação bash -n verifica
somente sintaxe. O workflow ainda precisa de execução no GitHub.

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

## Segunda etapa de homologação

Execute `python3 -m unittest discover -s tests` para os sete testes
adicionais. São usados arquivos sintéticos e comandos Restic simulados.
O teste de rejeição de base incompatível do DoorIA passou. A reconstrução
com a revisão externa correta ainda depende do clone original.

Antes do build, execute `bash stacks/dooria/scripts/validar-base.sh /opt/dooria`.
A verificação usa a revisão 68c155a e aplica os dois patches em diretório
temporário. Ela não substitui nem atualiza a árvore usada pelo Compose.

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
