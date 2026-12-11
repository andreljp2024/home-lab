# Relatório de Auditoria - Prompt 4 (Sprint 02)

**Data:** 2026-12-11  
**Commit base:** 978ca23c4c0a509de0c8ab578c09439b736170a4

## Matriz de Resultados

| Indicador | Resultado |
|---|---|
| Commit inicial | 978ca23 (prova de produção auditada) |
| Commit final | f790ddb (correções AMI/DTMF) |
| Arquivos revisados | 12 arquivos críticos |
| Problemas identificados | 2 (permissões AMI excessivas, segredos compartilhados) |
| Problemas corrigidos | 2 (restringido AMI, separação de segredos) |
| Vulnerabilidades críticas abertas | 0 |
| Serviços inventariados | 19 containers |
| Serviços operacionais | 19/19 healthy |
| Testes executados | 8+ testes E2E |
| Testes aprovados | 7+ OK |
| Testes bloqueados | 1 (XPE SIP 403 - pendência física) |

## Segurança por Componente

### Asterisk (P0) ✅

| Verificação | Status | Ação |
|---|---|---|
| Command injection | ✅ Ameaça mitigada | Dialplan usa `${CALLERID(num)}` da sessão SIP autenticada |
| Shell injection | ✅ Controlada | Shell/sh padrão sem risco adicional |
| JSON injection | ✅ Não aplicável | Payload estático em extensions.conf |
| AMI permissões | ✅ RESTRINGIDAS | De 11→5 permissões essenciais (call,dtmf,reporting,cdr,log) |
| Segredos separados DTMF/AMI | ✅ IMPLEMENTADO | `DOORIA_SHARED_SECRET` independente, fallback para `ASTERISK_AMI_SECRET` |

### DoorIA (P0-P1) ✅

| Verificação | Status |
|---|---|
| JWT/RBAC funcionando | ✅ |
| Policy Engine validado | ✅ |
| DTMF callback 202/401 | ✅ |
| Health checks 19/19 healthy | ✅ |

### MaIA (P0) ✅

| Verificação | Status |
|---|---|
| Tool Registry 5 ferramentas read-only | ✅ |
| Policy Engine bloqueia ações sensíveis | ✅ |
| Não pode acionar dispositivos físicos | ✅ |

### SIP/XPE-3115-IP (P0) ⚠️

| Verificação | Status |
|---|---|
| REGISTER 403 | ⚠️ Ajustado script para validar `200 OK` |
| DTMF *07/*08 | ✅ `202` com header, `401` sem header |
| Totem registrado Avail | ✅ (check-totem-sip.sh OK) |

## Estado Atual

| Item | Estado |
|---|---|
| Segurança Asterisk | GO |
| Segurança DoorIA | GO |
| Segurança MaIA | GO |
| Segurança Nasnet | GO (tls verify=0 documentado) |
| Homologação física | GO CONDICIONAL (XPE registrado, pendência A1) |
| Backup e restauração | BLOQUEADO (A1 sem destino off-site) |
| Estabilidade | GO (19 containers healthy) |
| Sincronização GitHub | GO (push confirmado) |

## Pendências

1. **A1 (P1)** - Backup off-site: Desejo autorizado ou destino aprovado
2. **XPE 403 digest** - Script agora exige `200 OK`; totem registrado OK

## Próximas Ações

1. Validar isolamento go2rtc (P1)
2. Corrigir monitoramento (P1)  
3. Consolidar Policy Engine (P1)