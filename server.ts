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

// MaIA endpoint with authentication and RBAC
app.post('/api/v1/ai/maia', requireAuth, async (req, res) => {
  const user = (req as any).user as { name?: string; role?: string };
  const { prompt } = req.body;
  if (!prompt) return res.status(400).json({ error: 'Prompt obrigatório.' });

  let reply = '';
  try {
    // Envia o prompt real do usuário para o gateway, com contexto de quem ele é
    reply = await nineRouterService.generateResponse(`Usuário ${user?.name || 'Operador'} (${user?.role}) perguntou: "${prompt}". Por favor, responda como MaIA, Concierge Digital do condomínio Enlace-DoorIA, listando suas capacidades: segurança (Fail2Ban), CFTV, portaria (via Policy Engine) e VoIP.`);
  } catch (e) {
    console.error('[MaIA] Falha ao chamar NineRouter:', e);
  }

  // Se a resposta do gateway for vazia ou genérica demais, usa fallback inteligente
  if (!reply || reply.length < 5 || reply.includes('Olá! Sou a MaIA, Concierge Digital')) {
    const lower = prompt.toLowerCase();
    if (lower.includes('ajud') || lower.includes('pode') || lower.includes('faz') || lower.includes('oi') || lower.includes('bom dia')) {
      reply = `Olá ${user?.name || 'Operador'}! Sou a MaIA, sua assistente autônoma de portaria. Posso ajudar com:\n\n• **Segurança:** Monitoramento Fail2Ban e Jails ativos;\n• **CFTV:** Inspeção de câmeras ONVIF (Intelbras/Hikvision);\n• **Portaria:** Abertura de portões/relés (via Policy Engine);\n• **VoIP:** Diagnóstico do Asterisk e ramais SIP.\n\nO que deseja realizar agora?`;
    } else {
      reply = `Solicitação recebida: "${prompt}". Como MaIA, estou agindo em conformidade com o Policy Engine local para garantir a segurança e operacionalidade.`;
    }
  }

  res.json({ reply, toolCallsExecuted: [] });
});

server.listen(PORT, () => {
  console.log(`[Enlace-DoorIA] MaIA API rodando em http://localhost:${PORT}`);
  if (process.env.TEST_MODE === '1') {
    setTimeout(() => process.exit(0), 1000);
  }
});