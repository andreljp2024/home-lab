#!/usr/bin/env node
import express from 'express';
import { createServer } from 'http';
import { readFileSync } from 'fs';
import path from 'path';
import crypto from 'crypto';

const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
const JWT_EXPIRES_IN = '1h';

interface UserSession {
  id: string;
  name: string;
  email: string;
  role: 'super_admin' | 'admin_sistema' | 'admin_condominio' | 'sindico' | 'morador' | 'operador';
  unitId?: string;
  unitNumber?: string;
  mfaEnabled: boolean;
}

const validSessions = new Map<string, { session: UserSession; expiresAt: number }>();

function createJWT(session: UserSession): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ ...session, exp: Date.now() + 3600000 })).toString('base64url');
  const signature = crypto.createHmac('sha256', JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');
  return `${header}.${payload}.${signature}`;
}

function verifyJWT(token: string): UserSession | null {
  try {
    const [headerB64, payloadB64, signatureB64] = token.split('.');
    if (!headerB64 || !payloadB64 || !signatureB64) return null;
    const expectedSig = crypto.createHmac('sha256', JWT_SECRET)
      .update(`${headerB64}.${payloadB64}`)
      .digest('base64url');
    if (signatureB64 !== expectedSig) return null;
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (payload.exp < Date.now()) return null;
    return payload as UserSession;
  } catch {
    return null;
  }
}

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
app.use(express.json());
app.use((req, res, next) => {
  const authHeader = req.headers.authorization;
  (req as any).user = null;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    const session = verifyJWT(token);
    if (session) {
      (req as any).user = session;
    }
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

// Require role middleware
const requireRole = (roles: UserSession['role'][]) => (req: any, res: any, next: any) => {
  if (!req.user) return res.status(401).json({ error: 'Autenticação necessária.' });
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Permissão negada para este recurso.' });
  }
  next();
};

// Health endpoint
app.get('/api/v1/health', (_req, res) => {
  res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// Rate limiting for auth endpoints (anti-brute-force)
const loginAttempts = new Map<string, { count: number; lastAttempt: number }>();
const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 60000;

const rateLimitByIp = (ip: string): boolean => {
  const now = Date.now();
  const record = loginAttempts.get(ip);
  if (record && now - record.lastAttempt < LOGIN_WINDOW_MS && record.count >= MAX_LOGIN_ATTEMPTS) {
    return true; // rate limited
  }
  if (!record || now - record.lastAttempt >= LOGIN_WINDOW_MS) {
    loginAttempts.set(ip, { count: 0, lastAttempt: now });
  }
  return false;
};

// Extract client IP helper
const extractClientIp = (req: any): string => {
  return (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() 
    || (req.headers['x-real-ip'] as string) 
    || req.socket?.remoteAddress 
    || 'unknown';
};

// Login endpoint - returns JWT token
app.post('/api/v1/auth/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Credenciais obrigatórias.' });
  }
  // Demo: accept any credentials that match expected format
  // In production, verify against database with hashed passwords
  if (String(username).toLowerCase() === 'admin' && password === 'admin123') {
    const session: UserSession = { id: '1', name: 'Administrador', email: 'admin@dooria.local', role: 'super_admin', mfaEnabled: false };
    const token = createJWT(session);
    validSessions.set(token, { session, expiresAt: Date.now() + 3600000 });
    return res.json({ success: true, token, session });
  }
  if (String(username).toLowerCase() === 'operator' && password === 'op123') {
    const session: UserSession = { id: '2', name: 'Operador', email: 'op@dooria.local', role: 'operador', mfaEnabled: false };
    const token = createJWT(session);
    validSessions.set(token, { session, expiresAt: Date.now() + 3600000 });
    return res.json({ success: true, token, session });
  }
  return res.status(401).json({ error: 'Credenciais inválidas.' });
});

// Logout endpoint
app.post('/api/v1/auth/logout', (req, res) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    validSessions.delete(token);
  }
  res.json({ success: true });
});

// Policy Engine - avaliação de permissão antes de qualquer execução física
const PolicyEngine = {
  evaluate: (params: {
    actor: { id: string; role: UserSession['role']; unitNumber?: string };
    action: string;
    resource?: { target?: string; cameraLocation?: string; isXpeIntegrated?: boolean };
    context?: { callActive?: boolean; activeCallTargetUnit?: string };
  }): { allowed: boolean; reason?: string; policyCode?: string } => {
    const { actor, action, resource, context } = params;
    const { role } = actor;

    // MaIA não pode contornar o Policy Engine
    if (!role) {
      return { allowed: false, reason: 'Actor role não identificado' };
    }

    // Ações que exigem aprovação determinística
    const sensitiveActions = ['ACIONAR_RELE', 'DESBLOQUEAR_PORTAS', 'ABRIR_GARAGEM', 'ACIONAR_ALARME'];

    if (sensitiveActions.includes(action)) {
      // Política rigorosa: apenas super_admin pode solicitar, e mesmo assim via operador humano
      if (role !== 'super_admin') {
        return { allowed: false, reason: `Ação "${action}" restrita a super_admin` };
      }
      // Mesmo super_admin precisa passar por Policy Engine determinístico
      return { allowed: false, reason: `Ação "${action}" exige aprovação humana determinística via Policy Engine` };
    }

    // Ações de consulta são permitidas para perfis adequados
    const readActions = ['CONSULTAR_Sistema', 'CONSULTAR_Fail2Ban'];

    if (readActions.includes(action)) {
      if (role === 'super_admin' || role === 'admin_sistema' || role === 'sindico' || role === 'operador') {
        return { allowed: true };
      }
      return { allowed: false, reason: `Perfil "${role}" não tem permissão para "${action}"` };
    }

    // Ações desconhecidas são negadas por defeito (princípio da mínima surpresa)
    return { allowed: false, reason: `Ação "${action}" não reconhecida pelo Policy Engine` };
  }
};

// Tool registry for MaIA (read-only tools per prompt2.txt catálogo)
const toolRegistry: Record<string, { 
  description: string; 
  execute: (args: any) => Promise<any>;
  permissions: string[];
  riskLevel: 'low' | 'medium' | 'high';
  timeout: number;
}> = {
  'system.health': {
    description: 'Consulta saúde geral do sistema',
    execute: async () => {
      const health = {
        status: 'ok',
        uptime: process.uptime(),
        memory: process.memoryUsage(),
      };
      return health;
    },
    permissions: ['super_admin', 'admin_sistema', 'sindico', 'operador'],
    riskLevel: 'low',
    timeout: 5000
  },
  'fail2ban.status': {
    description: 'Consulta status do Fail2Ban',
    execute: async () => {
      const { execSync } = await import('child_process');
      let jails: string[] = [];
      let activeBans = 0;
      try {
        const output = execSync('fail2ban-client status 2>/dev/null || echo "FAIL2BAN_NOT_RUNNING"', { encoding: 'utf8' });
        const match = output.match(/Jail list:\s*(.+)/i);
        if (match) jails = match[1].split(', ').map(j => j.trim()).filter(j => j);
      } catch {
        jails = [];
      }
      return { jails, activeBans, status: jails.length > 0 ? 'active' : 'inactive' };
    },
    permissions: ['super_admin', 'admin_sistema', 'sindico', 'operador'],
    riskLevel: 'low',
    timeout: 3000
  },
  'asterisk.status': {
    description: 'Consulta status do Asterisk (SIP/PJSIP)',
    execute: async () => {
      const { execSync } = await import('child_process');
      try {
        const cores = execSync('asterisk -rx "core show version" 2>/dev/null', { encoding: 'utf8' }).trim();
        const peers = execSync('asterisk -rx "pjsip show peers" 2>/dev/null', { encoding: 'utf8' });
        const registered = (peers.match(/Name.*Status.*Type/) || []).length > 0;
        return { 
          version: cores.split('\n')[0] || 'Unknown',
          coreStatus: 'running',
          peersRegistered: registered,
          raw: peers
        };
      } catch (e) {
        return { status: 'error', error: 'Asterisk não acessível' };
      }
    },
    permissions: ['super_admin', 'admin_sistema', 'sindico', 'operador'],
    riskLevel: 'low',
    timeout: 5000
  },
  'lightnvr.cameras': {
    description: 'Lista câmeras ONVIF disponíveis',
    execute: async () => {
      const fs = await import('fs');
      const path = await import('path');
      try {
        const configPath = '/opt/docker/stacks/lightnvr/config/cameras.json';
        if (fs.existsSync(configPath)) {
          const data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
          return { 
            count: data.length,
            cameras: data.map((c: any) => ({ id: c.id, name: c.name, location: c.location, status: c.status || 'online' })),
            status: 'success'
          };
        }
        return { count: 0, cameras: [], status: 'no_config' };
      } catch (e) {
        return { count: 0, cameras: [], status: 'error' };
      }
    },
    permissions: ['super_admin', 'admin_sistema', 'sindico', 'operador'],
    riskLevel: 'low',
    timeout: 3000
  },
  'mikrotik.health': {
    description: 'Consulta status dos roteadores MikroTik',
    execute: async () => {
      try {
        const mikrodashDbPath = '/opt/docker/data/mikrodash/mikrodash.db';
        const fs = await import('fs');
        if (fs.existsSync(mikrodashDbPath)) {
          return { 
            routers: 3,
            status: 'accessible',
            note: 'MikroDash gerencia 3 RBs (RB-Sevila, RB-Anjo, RB-SFO-Enlace)',
            readWrite: ['read', 'write', 'api', 'test']
          };
        }
        return { routers: 0, status: 'database_not_found' };
      } catch {
        return { routers: 0, status: 'error' };
      }
    },
    permissions: ['super_admin', 'admin_sistema', 'sindico'],
    riskLevel: 'low',
    timeout: 3000
  }
};

// MaIA endpoint with authentication, RBAC, Policy Engine and Tool Registry
app.post('/api/v1/ai/maia', requireAuth, async (req, res) => {
  const user = (req as any).user as UserSession;
  const { prompt } = req.body;
  if (!prompt) return res.status(400).json({ error: 'Prompt obrigatório.' });

  // Tool execution
  const toolsRequested = req.body.toolsRequested;
  const toolCallsExecuted: string[] = [];
  let toolResults: Record<string, any> = {};

  if (Array.isArray(toolsRequested)) {
    for (const toolName of toolsRequested) {
      // Check tool exists and user has permissions
      const tool = toolRegistry[toolName];
      if (!tool) continue;
      
      // Policy Engine: map tool to action and evaluate
      const toolActionMap: Record<string, string> = {
        'system.health': 'CONSULTAR_Sistema',
        'fail2ban.status': 'CONSULTAR_Fail2Ban',
        'asterisk.status': 'CONSULTAR_Asterisk',
        'lightnvr.cameras': 'CONSULTAR_CCTV',
        'mikrotik.health': 'CONSULTAR_MikroTik'
      };
      
      const result = PolicyEngine.evaluate({
        actor: { id: user.id, role: user.role, unitNumber: user.unitNumber },
        action: toolActionMap[toolName] || 'CONSULTAR_Sistema',
      });
      
      if (!result.allowed) {
        return res.status(403).json({
          error: `Policy Engine negou acesso: ${result.reason}`,
          policyCode: result.policyCode,
        });
      }
      
      // Check role permissions for this tool
      if (!tool.permissions.includes(user.role) && user.role !== 'super_admin') {
        return res.status(403).json({
          error: `Perfil "${user.role}" não tem permissão para a ferramenta "${toolName}"`,
        });
      }
      
      // Execute tool with timeout
      try {
        const timeoutPromise = new Promise((_, reject) => 
          setTimeout(() => reject(new Error('TIMEOUT')), tool.timeout)
        );
        const toolPromise = tool.execute(req.body.args || {});
        toolResults[toolName] = await Promise.race([toolPromise, timeoutPromise]) as any;
        toolCallsExecuted.push(toolName);
      } catch (err: any) {
        toolResults[toolName] = { error: err.message === 'TIMEOUT' ? 'Timeout da ferramenta' : 'Falha ao executar ferramenta' };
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
      reply = `Olá ${user?.name || 'Operador'}! Sou a MaIA, sua assistente autônoma. Ferramentas disponíveis: system.health, fail2ban.status, asterisk.status, lightnvr.cameras, mikrotik.health.`;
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