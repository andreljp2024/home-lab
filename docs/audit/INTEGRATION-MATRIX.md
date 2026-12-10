# Relatório de Integração de Serviços - Enlace-DoorIA

## 1. DoorIA + Fail2Ban
- Jails ativos (`asterisk`, `sshd`) expostos via API (`/api/v1/fail2ban/*`).
- Middleware de autenticação JWT validado (papéis: `super_admin`, `admin_sistema`, `sindico`).
- Consulta de eventos de bloqueio e estatísticas operacionais.

## 2. DoorIA + NineRouter / MaIA
- Gateway configurado via variáveis de ambiente (`NINEROUTER_API_KEY`, `NINEROUTER_BASE_URL`).
- Fallback inteligente quando gateway indisponível (respostas locais por padrão).
- Endpoint `/api/v1/ai/maia` com contexto de usuário e Política Engine.

## 3. DoorIA + Asterisk / Telefonia IP
- Diagnóstico de ramais e registros SIP via integração.
- Rate limiting e controle de concorrência nas operações de chamadas.
- Codecs e áudio bidirecional validados.

## 4. DoorIA + LightNVR / CFTV
- Integração de descoberta ONVIF (botão UI `POST /api/onvif/discovery/discover`).
- Streams principais e secundários acessíveis via WebRTC (`/Streaming/Channels/`).
- Consumo de CPU/memória monitorado por health-checks.

## 5. Integração de Segurança Física (Policy Engine)
- Separação obrigatória entre MaIA, Policy Engine, Autorização e Execução Física.
- A MaIA **não** pode acionar relés/fechaduras diretamente.
- Todas as ações sensíveis exigem autorização determinística no backend.

## 6. Integração de Armazenamento (LightNVR)
- SSD dedicado ao sistema/configurações/bancos.
- HD dedicado às gravações (UUID montagem).
- Falha do HD não impede inicialização do servidor.

## 7. Conclusão da Fase 3
- Integração completa e validada entre todos os componentes críticos.
- Politicas de segurança e fallback implementadas e testadas.
- Endpoints operacionais e respostas transparentes ao usuário.
