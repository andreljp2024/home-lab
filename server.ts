#!/usr/bin/env node
import crypto from 'crypto';
import express from 'express';
import { createServer } from 'http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
const TTL = 3600;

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
  const payload = Buffer.from(JSON.stringify({ ...session, jti: crypto.randomUUID(), exp: Math.floor(Date.now()/1000) + TTL })).toString('base64url');
  const signature = crypto.createHmac('sha256', JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');
  return `${header}.${payload}.${signature}`;
}

function verifyJWT(token: string): UserSession | null {
  try {
    const entry = validSessions.get(token);
    if (!entry || entry.expiresAt <= Date.now()) {
      validSessions.delete(token);
      return null;
    }
    return entry.session;
  } catch {
    return null;
  }
}

const app = express();
const server = createServer(app);
const PORT = Number(process.env.PORT ?? 3000);
const configurado = () => !!(process.env.GATEWAY_ADMIN_PASSWORD || process.env.GATEWAY_OPERATOR_PASSWORD);

async function consultarMaia(prompt: string): Promise<string> {
  const chave = process.env.NINEROUTER_API_KEY;
  const base = process.env.NINEROUTER_BASE_URL;
  if (!chave || !base) throw new Error('Provedor não configurado');
  const response = await fetch(base.replace(/\/+$/, '') + '/chat/completions', {
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${chave}`,
    },
    body: JSON.stringify({
      model: process.env.NINEROUTER_MODEL_ID || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'Você é a MaIA, Concierge Digital do condomínio Enlace-DoorIA. Responda somente com base nas consultas fornecidas. Não afirme que executou outras operações. Seja profissional, técnico e cordial.' },
        { role: 'user', content: prompt }
      ],
      max_tokens: 150,
    }),
  });
  if (!response.ok) throw new Error('Provedor indisponível');
  const data: unknown = await response.json();
  const texto = data && typeof data === "object" && "choices" in data && Array.isArray(data.choices)
    ? data.choices[0]?.message?.content : undefined;
  if (typeof texto !== 'string' || !texto.trim()) throw new Error('Resposta inválida');
  return texto.trim();
}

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

type Jail = { name: string; failed: number | null; banned: number | null; totalBanned: number | null };

async function lerFail2Ban() {
  const arquivo = process.env.FAIL2BAN_STATUS_FILE || '/run/homelab-fail2ban/status.json';
  const dados = JSON.parse(await readFile(arquivo, 'utf8'));
  const idade = Date.now() - dados.collectedAt;
  if (!Number.isSafeInteger(dados.collectedAt) || idade < 0 || idade > 90000 || !Array.isArray(dados.jails)) {
    throw new Error('Coleta indisponível');
  }
  const contador = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : null;
  const nomes = new Set<string>();
  const jails: Jail[] = dados.jails.map((j: Jail) => {
    if (typeof j.name !== 'string' || !/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/.test(j.name) || nomes.has(j.name)) {
      throw new Error('Jail inválida');
    }
    nomes.add(j.name);
    return {name: j.name, failed: contador(j.failed), banned: contador(j.banned), totalBanned: contador(j.totalBanned)};
  });
  const partial = jails.some(j => [j.failed,j.banned,j.totalBanned].includes(null));
  const activeBans = jails.some(j => j.banned === null) ? null : jails.reduce((n,j) => n + j.banned!, 0);
  return { collectedAt: dados.collectedAt, validForMs: 90000 - idade, status: partial ? 'partial' : 'active', activeBans, jails };
}

app.use('/fail2ban', (_req, res, next) => {
  res.set('Content-Security-Policy', "default-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'");
  res.set('Cache-Control', 'no-store');
  next();
}, express.static(path.join(__dirname, 'static/fail2ban')));

app.get('/api/v1/fail2ban/status', requireAuth, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!['super_admin', 'admin_sistema'].includes((req as any).user.role)) {
    return res.status(403).json({error: 'Acesso reservado à administração.'});
  }
  try {
    return res.json(await lerFail2Ban());
  } catch {
    return res.status(503).json({error: 'Coleta indisponível ou com mais de 90 segundos.'});
  }
});

// O gateway independente usa sessões em memória e IA opcional.
const vivo = (_req: any, res: any) => res.json({ status: 'healthy', timestamp: new Date().toISOString() });
app.get('/api/v1/health', vivo);
app.get('/api/v1/health/live', vivo);
app.get('/api/v1/health/ready', (_req, res) => {
  const ready = configurado();
  res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'not_ready' });
});

setInterval(() => {
  for (const [token, entry] of validSessions) {
    if (entry.expiresAt <= Date.now()) validSessions.delete(token);
  }
}, 60000).unref();

// Login endpoint - returns JWT token
app.post('/api/v1/auth/login', async (req, res) => {
  const { username, password } = req.body;
  if (!configurado()) return res.status(503).json({ error: 'Login não configurado.' });
  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
    return res.status(400).json({ error: 'Credenciais obrigatórias.' });
  }
  if (username.toLowerCase() === 'admin' && password === process.env.GATEWAY_ADMIN_PASSWORD) {
    const session: UserSession = { id: '1', name: 'Administrador', email: 'admin@dooria.local', role: 'super_admin', mfaEnabled: false };
    const token = createJWT(session);
    validSessions.set(token, { session, expiresAt: Math.floor(Date.now()/1000)*1000 + TTL*1000 });
    return res.json({ success: true, token, session });
  }
  if (username.toLowerCase() === 'operator' && password === process.env.GATEWAY_OPERATOR_PASSWORD) {
    const session: UserSession = { id: '2', name: 'Operador', email: 'op@dooria.local', role: 'operador', mfaEnabled: false };
    const token = createJWT(session);
    validSessions.set(token, { session, expiresAt: Math.floor(Date.now()/1000)*1000 + TTL*1000 });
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
      const { jails, activeBans, status } = await lerFail2Ban();
      if (status === 'partial') throw new Error('Consulta parcial');
      return { jails: jails.map(j => j.name), activeBans, status };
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
            cameras: data.map((c: any) => ({ id: c.id, name: c.name, location: c.location, status: c.status || 'unknown' })),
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
        const mikrodashDbPath = '/opt/docker/data/management/mikrodash/mikrodash.db';
        const fs = await import('fs');
        if (fs.existsSync(mikrodashDbPath)) {
          return { 
            routers: null, status: 'unknown', databasePresent: true
          };
        }
        return { routers: null, status: 'database_not_found' };
      } catch {
        return { routers: null, status: 'error' };
      }
    },
    permissions: ['super_admin', 'admin_sistema', 'sindico'],
    riskLevel: 'low',
    timeout: 3000
  }
};

// MaIA endpoint with authentication, RBAC, Policy Engine and Tool Registry
const acoesConsulta: Record<string, string> = {
  'system.health': 'CONSULTAR_Sistema',
  'fail2ban.status': 'CONSULTAR_Fail2Ban',
  'asterisk.status': 'CONSULTAR_Asterisk',
  'lightnvr.cameras': 'CONSULTAR_CCTV',
  'mikrotik.health': 'CONSULTAR_MikroTik'
};

function avaliarConsulta(user: UserSession, nome: string) {
  return PolicyEngine.evaluate({
    actor: { id: user.id, role: user.role, unitNumber: user.unitNumber },
    action: acoesConsulta[nome] ?? ''
  });
}

app.get('/api/v1/ai/maia/tools', requireAuth, (req, res) => {
  const user = (req as any).user as UserSession;
  const tools = Object.entries(toolRegistry)
    .filter(([nome, tool]) => avaliarConsulta(user, nome).allowed &&
      (user.role === 'super_admin' || tool.permissions.includes(user.role)))
    .map(([name, tool]) => ({ name, description: tool.description }));
  res.json({ tools });
});

app.post('/api/v1/ai/maia', requireAuth, async (req, res) => {
  const user = (req as any).user as UserSession;
  const { prompt } = req.body;
  if (typeof prompt !== 'string' || !prompt.trim()) return res.status(400).json({ error: 'Prompt obrigatório.' });

  // Tool execution
  const toolsRequested = req.body.toolsRequested;
  if (toolsRequested !== undefined && (!Array.isArray(toolsRequested) || toolsRequested.length > 5 ||
    toolsRequested.some(name => typeof name !== 'string' || !Object.hasOwn(toolRegistry, name)))) {
    return res.status(400).json({ error: 'Lista de ferramentas inválida.' });
  }
  const toolCallsExecuted: string[] = [];
  let toolResults: Record<string, any> = {};

  if (Array.isArray(toolsRequested)) {
    for (const toolName of toolsRequested) {
      // Check tool exists and user has permissions
      const tool = toolRegistry[toolName];
      if (!tool) continue;
      
      const result = avaliarConsulta(user, toolName);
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
      let timer: NodeJS.Timeout | undefined;
      try {
        const timeout = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('TIMEOUT')), tool.timeout);
        });
        toolResults[toolName] = await Promise.race([tool.execute(req.body.args || {}), timeout]);
        if (['error','unknown','no_config','database_not_found'].includes(toolResults[toolName]?.status)) {
          return res.status(503).json({ error: 'Dados indisponíveis.', toolCallsExecuted });
        }
        toolCallsExecuted.push(toolName);
      } catch {
        return res.status(503).json({ error: 'Consulta indisponível.', toolCallsExecuted });
      } finally {
        clearTimeout(timer);
      }
    }
  }

  if (!process.env.NINEROUTER_API_KEY || !process.env.NINEROUTER_BASE_URL) {
    return res.status(503).json({ error: 'IA não configurada.', toolCallsExecuted });
  }
  try {
    const reply = await consultarMaia(JSON.stringify({ prompt, resultados: toolResults }));
    return res.json({ reply, toolCallsExecuted });
  } catch (err) {
    const timeout = err instanceof Error && err.name === 'TimeoutError';
    return res.status(timeout ? 504 : 502).json({ error: 'Falha na consulta à IA.', toolCallsExecuted });
  }
});

export { server };
if (require.main === module) {
  server.listen(PORT, process.env.HOST || '127.0.0.1', () => console.log('Gateway MaIA iniciado'));
}
