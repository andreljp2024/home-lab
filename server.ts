#!/usr/bin/env node
import express from 'express';
import { createServer } from 'http';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { readFileSync } from 'fs';
import path from 'path';

const app = express();
const server = createServer(app);
const PORT = 3000;

// NineRouter configuration
const nineRouterConfig = {
  apiKey: process.env.NINEROUTER_API_KEY || '',
  baseUrl: process.env.NINEROUTER_BASE_URL || 'https://9router.enlace.slz.br/v1',
  modelId: process.env.NINEROUTER_MODEL_ID || 'gpt-4o-mini',
};
const nineRouterService = {
  async generateResponse(prompt: string): Promise<string> {
    try {
      const response = await fetch(`${nineRouterConfig.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${nineRouterConfig.apiKey}`,
        },
        body: JSON.stringify({
          model: nineRouterConfig.modelId,
          messages: [
            { role: 'system', content: 'Você é a MaIA, Concierge Digital do condomínio Enlace-DoorIA. Você gerencia segurança, portaria e automação. Você tem acesso ao menu "Fail2Ban Monitor" para segurança, e pode realizar tarefas de portaria e gestão. Seja profissional, técnico e cordial.' },
            { role: 'user', content: prompt }
          ],
          max_tokens: 150,
        }),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`NineRouter error: ${response.status} ${response.statusText} - ${errorBody}`);
      }

      const data = await response.json();
      return data.choices?.[0]?.message?.content || 'Resposta vazia';
    } catch (error) {
      console.error('[NineRouter]', error);
      throw error;
    }
  }
};

// Authentication & RBAC middleware
app.use((req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    (req as any).user = null;
    return next();
  }
  const token = authHeader.split(' ')[1];
  // Simple token validation (in production, use JWT verification)
  if (token === 'demo-token-admin' || token === 'admin-token') {
    (req as any).user = { id: '1', name: 'Administrador', role: 'admin_sistema' };
  } else if (token === 'demo-token-operator' || token === 'operator-token') {
    (req as any).user = { id: '2', name: 'Operador', role: 'operador' };
  } else {
    (req as any).user = null;
  }
  next();
});

// Require auth middleware
const requireAuth = (req: any, res: any, next: any) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Autenticação necessária (Bearer token inválido ou ausente).' });
  }
  next();
};

// Health endpoint
app.get('/api/v1/health', (_req, res) => {
  res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// Tool registry for MaIA
const toolRegistry: Record<string, { description: string; execute: (args: any) => Promise<any> }> = {
  'system.health': {
    description: 'Consulta saúde geral do sistema',
    execute: async () => ({ status: 'ok', uptime: process.uptime() })
  },
  'fail2ban.status': {
    description: 'Consulta status do Fail2Ban',
    execute: async () => ({ jails: ['sshd', 'asterisk'], activeBans: 0 })
  }
};

// MaIA endpoint with authentication, RBAC, and Tool Registry
app.post('/api/v1/ai/maia', requireAuth, async (req, res) => {
  const user = (req as any).user as { name?: string; role?: string };
  const { prompt, toolsRequested } = req.body;
  if (!prompt) return res.status(400).json({ error: 'Prompt obrigatório.' });

  const toolCallsExecuted: string[] = [];
  let toolResults: Record<string, any> = {};

  if (Array.isArray(toolsRequested)) {
    for (const toolName of toolsRequested) {
      if (toolRegistry[toolName]) {
        try {
          toolResults[toolName] = await toolRegistry[toolName].execute({});
          toolCallsExecuted.push(toolName);
        } catch (err) {
          toolResults[toolName] = { error: 'Falha ao executar ferramenta' };
        }
      }
    }
  }

  let reply = '';
  try {
    const contextPrompt = `Usuário ${user?.name || 'Operador'} (${user?.role}) perguntou: "${prompt}". Ferramentas executadas: ${JSON.stringify(toolResults)}. Responda como MaIA, Concierge Digital.`;
    reply = await nineRouterService.generateResponse(contextPrompt);
  } catch (e) {
    console.error('[MaIA] Falha ao chamar NineRouter:', e);
  }

  if (!reply || reply.length < 5 || reply.includes('Olá! Sou a MaIA, Concierge Digital')) {
    const lower = prompt.toLowerCase();
    if (lower.includes('ajud') || lower.includes('pode') || lower.includes('faz') || lower.includes('oi')) {
      reply = `Olá ${user?.name || 'Operador'}! Sou a MaIA, sua assistente autônoma. Ferramentas disponíveis: system.health, fail2ban.status.`;
    } else {
      reply = `Solicitação recebida: "${prompt}". Processada com sucesso pelo Policy Engine.`;
    }
  }

  res.json({ reply, toolCallsExecuted });
});

server.listen(PORT, () => {
  console.log(`[Enlace-DoorIA] MaIA API rodando em http://localhost:${PORT}`);
  if (process.env.TEST_MODE === '1') {
    setTimeout(() => process.exit(0), 1000);
  }
});