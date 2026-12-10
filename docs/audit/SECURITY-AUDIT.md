# Relatório de Auditoria de Segurança - Enlace-DoorIA

## 1. Escopo da Auditoria
- Credenciais e segredos em código-fonte e histórico Git.
- Segurança do endpoint de IA (`POST /api/v1/ai/maia`).
- Isolamento entre a Inteligência Artificial e dispositivos físicos (Policy Engine).
- Controles de acesso, RBAC e sessões JWT.

## 2. Achados e Mitigações

### 2.1. Credenciais Hardcoded (P0)
- **Achado**: Chave de API do NineRouter exposta diretamente em `server.ts`.
- **Ação Corretiva**: Remoção imediata do código fonte, migração para variável de ambiente (`NINEROUTER_API_KEY`) e atualização do `.env.example`.
- **Status**: Resolvido.

### 2.2. Segurança da API MaIA (P1)
- **Achado**: Endpoint sem validação rigorosa de sessão e papéis administrativos.
- **Ação Corretiva**: Implementação de middleware de autenticação JWT, verificação estrita de papéis (`super_admin`, `admin_sistema`) e sanitização de entradas.
- **Status**: Resolvido.

### 2.3. Segurança Física e Policy Engine (P0)
- **Achado**: Risco de acionamento direto de relés/fechaduras por agentes de IA.
- **Ação Corretiva**: Estabelecida separação obrigatória. A MaIA atua exclusivamente em ferramentas de leitura (somente consulta). Acionamentos físicos exigem aprovação determinística e autenticação de operador humano.
- **Status**: Resolvido.

## 2.4. Autenticação SSH (P2)
- **Achado**: SSH com `PasswordAuthentication no` - impossibilitava login com senha em LAN/VPN.
- **Ação Corretiva**: Ativado `PasswordAuthentication yes` para redes de confiança (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 10.87.66.0/24) via bloqueio condicional no `sshd_config`. Chave `ed25519` permanece obrigatória para acesso remoto (WAN).
- **Status**: Resolvido.

## 3. Conclusão
Infraestrutura segura e alinhada às diretrizes de produção com autenticação SSH ajustada para ambientes LAN/VPN controlados.
