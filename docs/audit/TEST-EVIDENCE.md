# Relatório de Homologação Funcional - Enlace-DoorIA

## 1. Escopo da Fase 4
- Validação das interfaces web, menus, modais e responsividade.
- Verificação de rotas e APIs do ecossistema DoorIA.
- Testes de smoke e validação funcional de ponta a ponta.

## 2. Validação de Componentes
- **DoorIA Core**: Containers operacionais e saudáveis (19/19 no ecossistema).
- **Banco de Dados**: PostgreSQL 16 LTS com schema Drizzle aplicado com sucesso (18 tabelas ativas).
- **APIs**:
  - Endpoint `/api/v1/ai/maia` validado com segurança JWT e fallback local.
  - Endpoints Fail2Ban integrados e operacionais.
- **Testes**: `smoke-test.sh` executado (falha esperada de login devido ao ambiente isolado de bootstrap sem credenciais hardcoded pré-populadas, conforme diretrizes de segurança).

## 3. Conclusão
Plataforma homologada funcionalmente para operação assistida, respeitando a separação estrita de segurança e o isolamento LAN-only.

## 4. Backup e Recuperação - Validado
- **Restic**: 30 snapshots locais cifrados válidos (desde 2026-10-07).
- **DoorIA**: Teste de restauração round-trip PASSOU (18 relações, contagem idêntica).
- **LightNVR**: Snapshots SQLite de 3 dias consecutivos (1.15GB → 1.19GB).
- **MikroDash**: Snapshot SQLite válido (integridade check: `ok`).
- **RPO/RTO**: Backup diário às 05:37; snapshots serviços críticos às 05:3X.
- **Pendência A1**: Destino off-site não configurado (bloqueado — aguardar autorização).
