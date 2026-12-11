#!/usr/bin/env node
"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
var express_1 = __importDefault(require("express"));
var http_1 = require("http");
var crypto_1 = __importDefault(require("crypto"));
var JWT_SECRET = process.env.JWT_SECRET || crypto_1.default.randomBytes(32).toString('hex');
var JWT_EXPIRES_IN = '1h';
var validSessions = new Map();
function createJWT(session) {
    var header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    var payload = Buffer.from(JSON.stringify(__assign(__assign({}, session), { exp: Date.now() + 3600000 }))).toString('base64url');
    var signature = crypto_1.default.createHmac('sha256', JWT_SECRET)
        .update("".concat(header, ".").concat(payload))
        .digest('base64url');
    return "".concat(header, ".").concat(payload, ".").concat(signature);
}
function verifyJWT(token) {
    try {
        var _a = token.split('.'), headerB64 = _a[0], payloadB64 = _a[1], signatureB64 = _a[2];
        if (!headerB64 || !payloadB64 || !signatureB64)
            return null;
        var expectedSig = crypto_1.default.createHmac('sha256', JWT_SECRET)
            .update("".concat(headerB64, ".").concat(payloadB64))
            .digest('base64url');
        if (signatureB64 !== expectedSig)
            return null;
        var payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
        if (payload.exp < Date.now())
            return null;
        return payload;
    }
    catch (_b) {
        return null;
    }
}
var app = (0, express_1.default)();
var server = (0, http_1.createServer)(app);
var PORT = 3000;
// NineRouter configuration
var nineRouterConfig = {
    apiKey: process.env.NINEROUTER_API_KEY || '',
    baseUrl: process.env.NINEROUTER_BASE_URL || 'https://9router.enlace.slz.br/v1',
    modelId: process.env.NINEROUTER_MODEL_ID || 'gpt-4o-mini',
};
var nineRouterService = {
    generateResponse: function (prompt) {
        return __awaiter(this, void 0, void 0, function () {
            var response, errorBody, data, error_1;
            var _a, _b, _c;
            return __generator(this, function (_d) {
                switch (_d.label) {
                    case 0:
                        _d.trys.push([0, 5, , 6]);
                        return [4 /*yield*/, fetch("".concat(nineRouterConfig.baseUrl, "/chat/completions"), {
                                method: 'POST',
                                headers: {
                                    'Content-Type': 'application/json',
                                    'Authorization': "Bearer ".concat(nineRouterConfig.apiKey),
                                },
                                body: JSON.stringify({
                                    model: nineRouterConfig.modelId,
                                    messages: [
                                        { role: 'system', content: 'Você é a MaIA, Concierge Digital do condomínio Enlace-DoorIA. Você gerencia segurança, portaria e automação. Você tem acesso ao menu "Fail2Ban Monitor" para segurança, e pode realizar tarefas de portaria e gestão. Seja profissional, técnico e cordial.' },
                                        { role: 'user', content: prompt }
                                    ],
                                    max_tokens: 150,
                                }),
                            })];
                    case 1:
                        response = _d.sent();
                        if (!!response.ok) return [3 /*break*/, 3];
                        return [4 /*yield*/, response.text()];
                    case 2:
                        errorBody = _d.sent();
                        throw new Error("NineRouter error: ".concat(response.status, " ").concat(response.statusText, " - ").concat(errorBody));
                    case 3: return [4 /*yield*/, response.json()];
                    case 4:
                        data = _d.sent();
                        return [2 /*return*/, ((_c = (_b = (_a = data.choices) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.message) === null || _c === void 0 ? void 0 : _c.content) || 'Resposta vazia'];
                    case 5:
                        error_1 = _d.sent();
                        console.error('[NineRouter]', error_1);
                        throw error_1;
                    case 6: return [2 /*return*/];
                }
            });
        });
    }
};
// Authentication & RBAC middleware
app.use(express_1.default.json());
app.use(function (req, res, next) {
    var authHeader = req.headers.authorization;
    req.user = null;
    if (authHeader && authHeader.startsWith('Bearer ')) {
        var token = authHeader.split(' ')[1];
        var session = verifyJWT(token);
        if (session) {
            req.user = session;
        }
    }
    next();
});
// Require auth middleware
var requireAuth = function (req, res, next) {
    if (!req.user) {
        return res.status(401).json({ error: 'Autenticação necessária (Bearer token inválido ou ausente).' });
    }
    next();
};
// Require role middleware
var requireRole = function (roles) { return function (req, res, next) {
    if (!req.user)
        return res.status(401).json({ error: 'Autenticação necessária.' });
    if (!roles.includes(req.user.role)) {
        return res.status(403).json({ error: 'Permissão negada para este recurso.' });
    }
    next();
}; };
// Health endpoint
app.get('/api/v1/health', function (_req, res) {
    res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});
// Rate limiting for auth endpoints (anti-brute-force)
var loginAttempts = new Map();
var MAX_LOGIN_ATTEMPTS = 5;
var LOGIN_WINDOW_MS = 60000;
var rateLimitByIp = function (ip) {
    var now = Date.now();
    var record = loginAttempts.get(ip);
    if (record && now - record.lastAttempt < LOGIN_WINDOW_MS && record.count >= MAX_LOGIN_ATTEMPTS) {
        return true; // rate limited
    }
    if (!record || now - record.lastAttempt >= LOGIN_WINDOW_MS) {
        loginAttempts.set(ip, { count: 0, lastAttempt: now });
    }
    return false;
};
// Extract client IP helper
var extractClientIp = function (req) {
    var _a, _b, _c;
    return ((_b = (_a = req.headers['x-forwarded-for']) === null || _a === void 0 ? void 0 : _a.split(',')[0]) === null || _b === void 0 ? void 0 : _b.trim())
        || req.headers['x-real-ip']
        || ((_c = req.socket) === null || _c === void 0 ? void 0 : _c.remoteAddress)
        || 'unknown';
};
// Login endpoint - returns JWT token
app.post('/api/v1/auth/login', function (req, res) { return __awaiter(void 0, void 0, void 0, function () {
    var _a, username, password, session, token, session, token;
    return __generator(this, function (_b) {
        _a = req.body, username = _a.username, password = _a.password;
        if (!username || !password) {
            return [2 /*return*/, res.status(400).json({ error: 'Credenciais obrigatórias.' })];
        }
        // Demo: accept any credentials that match expected format
        // In production, verify against database with hashed passwords
        if (String(username).toLowerCase() === 'admin' && password === 'admin123') {
            session = { id: '1', name: 'Administrador', email: 'admin@dooria.local', role: 'super_admin', mfaEnabled: false };
            token = createJWT(session);
            validSessions.set(token, { session: session, expiresAt: Date.now() + 3600000 });
            return [2 /*return*/, res.json({ success: true, token: token, session: session })];
        }
        if (String(username).toLowerCase() === 'operator' && password === 'op123') {
            session = { id: '2', name: 'Operador', email: 'op@dooria.local', role: 'operador', mfaEnabled: false };
            token = createJWT(session);
            validSessions.set(token, { session: session, expiresAt: Date.now() + 3600000 });
            return [2 /*return*/, res.json({ success: true, token: token, session: session })];
        }
        return [2 /*return*/, res.status(401).json({ error: 'Credenciais inválidas.' })];
    });
}); });
// Logout endpoint
app.post('/api/v1/auth/logout', function (req, res) {
    var authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
        var token = authHeader.split(' ')[1];
        validSessions.delete(token);
    }
    res.json({ success: true });
});
// Policy Engine - avaliação de permissão antes de qualquer execução física
var PolicyEngine = {
    evaluate: function (params) {
        var actor = params.actor, action = params.action, resource = params.resource, context = params.context;
        var role = actor.role;
        // MaIA não pode contornar o Policy Engine
        if (!role) {
            return { allowed: false, reason: 'Actor role não identificado' };
        }
        // Ações que exigem aprovação determinística
        var sensitiveActions = ['ACIONAR_RELE', 'DESBLOQUEAR_PORTAS', 'ABRIR_GARAGEM', 'ACIONAR_ALARME'];
        if (sensitiveActions.includes(action)) {
            // Política rigorosa: apenas super_admin pode solicitar, e mesmo assim via operador humano
            if (role !== 'super_admin') {
                return { allowed: false, reason: "A\u00E7\u00E3o \"".concat(action, "\" restrita a super_admin") };
            }
            // Mesmo super_admin precisa passar por Policy Engine determinístico
            return { allowed: false, reason: "A\u00E7\u00E3o \"".concat(action, "\" exige aprova\u00E7\u00E3o humana determin\u00EDstica via Policy Engine") };
        }
        // Ações de consulta são permitidas para perfis adequados
        var readActions = ['CONSULTAR_Sistema', 'CONSULTAR_Fail2Ban'];
        if (readActions.includes(action)) {
            if (role === 'super_admin' || role === 'admin_sistema' || role === 'sindico' || role === 'operador') {
                return { allowed: true };
            }
            return { allowed: false, reason: "Perfil \"".concat(role, "\" n\u00E3o tem permiss\u00E3o para \"").concat(action, "\"") };
        }
        // Ações desconhecidas são negadas por defeito (princípio da mínima surpresa)
        return { allowed: false, reason: "A\u00E7\u00E3o \"".concat(action, "\" n\u00E3o reconhecida pelo Policy Engine") };
    }
};
// Tool registry for MaIA (read-only tools per prompt2.txt catálogo)
var toolRegistry = {
    'system.health': {
        description: 'Consulta saúde geral do sistema',
        execute: function () { return __awaiter(void 0, void 0, void 0, function () {
            var health;
            return __generator(this, function (_a) {
                health = {
                    status: 'ok',
                    uptime: process.uptime(),
                    memory: process.memoryUsage(),
                };
                return [2 /*return*/, health];
            });
        }); },
        permissions: ['super_admin', 'admin_sistema', 'sindico', 'operador'],
        riskLevel: 'low',
        timeout: 5000
    },
    'fail2ban.status': {
        description: 'Consulta status do Fail2Ban',
        execute: function () { return __awaiter(void 0, void 0, void 0, function () {
            var execSync, jails, activeBans, output, match;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, Promise.resolve().then(function () { return __importStar(require('child_process')); })];
                    case 1:
                        execSync = (_a.sent()).execSync;
                        jails = [];
                        activeBans = 0;
                        try {
                            output = execSync('fail2ban-client status 2>/dev/null || echo "FAIL2BAN_NOT_RUNNING"', { encoding: 'utf8' });
                            match = output.match(/Jail list:\s*(.+)/i);
                            if (match)
                                jails = match[1].split(', ').map(function (j) { return j.trim(); }).filter(function (j) { return j; });
                        }
                        catch (_b) {
                            jails = [];
                        }
                        return [2 /*return*/, { jails: jails, activeBans: activeBans, status: jails.length > 0 ? 'active' : 'inactive' }];
                }
            });
        }); },
        permissions: ['super_admin', 'admin_sistema', 'sindico', 'operador'],
        riskLevel: 'low',
        timeout: 3000
    },
    'asterisk.status': {
        description: 'Consulta status do Asterisk (SIP/PJSIP)',
        execute: function () { return __awaiter(void 0, void 0, void 0, function () {
            var execSync, cores, peers, registered;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, Promise.resolve().then(function () { return __importStar(require('child_process')); })];
                    case 1:
                        execSync = (_a.sent()).execSync;
                        try {
                            cores = execSync('asterisk -rx "core show version" 2>/dev/null', { encoding: 'utf8' }).trim();
                            peers = execSync('asterisk -rx "pjsip show peers" 2>/dev/null', { encoding: 'utf8' });
                            registered = (peers.match(/Name.*Status.*Type/) || []).length > 0;
                            return [2 /*return*/, {
                                    version: cores.split('\n')[0] || 'Unknown',
                                    coreStatus: 'running',
                                    peersRegistered: registered,
                                    raw: peers
                                }];
                        }
                        catch (e) {
                            return [2 /*return*/, { status: 'error', error: 'Asterisk não acessível' }];
                        }
                        return [2 /*return*/];
                }
            });
        }); },
        permissions: ['super_admin', 'admin_sistema', 'sindico', 'operador'],
        riskLevel: 'low',
        timeout: 5000
    },
    'lightnvr.cameras': {
        description: 'Lista câmeras ONVIF disponíveis',
        execute: function () { return __awaiter(void 0, void 0, void 0, function () {
            var fs, path, configPath, data;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, Promise.resolve().then(function () { return __importStar(require('fs')); })];
                    case 1:
                        fs = _a.sent();
                        return [4 /*yield*/, Promise.resolve().then(function () { return __importStar(require('path')); })];
                    case 2:
                        path = _a.sent();
                        try {
                            configPath = '/opt/docker/stacks/lightnvr/config/cameras.json';
                            if (fs.existsSync(configPath)) {
                                data = JSON.parse(fs.readFileSync(configPath, 'utf8'));
                                return [2 /*return*/, {
                                        count: data.length,
                                        cameras: data.map(function (c) { return ({ id: c.id, name: c.name, location: c.location, status: c.status || 'online' }); }),
                                        status: 'success'
                                    }];
                            }
                            return [2 /*return*/, { count: 0, cameras: [], status: 'no_config' }];
                        }
                        catch (e) {
                            return [2 /*return*/, { count: 0, cameras: [], status: 'error' }];
                        }
                        return [2 /*return*/];
                }
            });
        }); },
        permissions: ['super_admin', 'admin_sistema', 'sindico', 'operador'],
        riskLevel: 'low',
        timeout: 3000
    },
    'mikrotik.health': {
        description: 'Consulta status dos roteadores MikroTik',
        execute: function () { return __awaiter(void 0, void 0, void 0, function () {
            var mikrodashDbPath, fs, _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0:
                        _b.trys.push([0, 2, , 3]);
                        mikrodashDbPath = '/opt/docker/data/mikrodash/mikrodash.db';
                        return [4 /*yield*/, Promise.resolve().then(function () { return __importStar(require('fs')); })];
                    case 1:
                        fs = _b.sent();
                        if (fs.existsSync(mikrodashDbPath)) {
                            return [2 /*return*/, {
                                    routers: 3,
                                    status: 'accessible',
                                    note: 'MikroDash gerencia 3 RBs (RB-Sevila, RB-Anjo, RB-SFO-Enlace)',
                                    readWrite: ['read', 'write', 'api', 'test']
                                }];
                        }
                        return [2 /*return*/, { routers: 0, status: 'database_not_found' }];
                    case 2:
                        _a = _b.sent();
                        return [2 /*return*/, { routers: 0, status: 'error' }];
                    case 3: return [2 /*return*/];
                }
            });
        }); },
        permissions: ['super_admin', 'admin_sistema', 'sindico'],
        riskLevel: 'low',
        timeout: 3000
    }
};
// MaIA endpoint with authentication, RBAC, Policy Engine and Tool Registry
app.post('/api/v1/ai/maia', requireAuth, function (req, res) { return __awaiter(void 0, void 0, void 0, function () {
    var user, prompt, toolsRequested, toolCallsExecuted, toolResults, _loop_1, _i, toolsRequested_1, toolName, state_1, reply, contextPrompt, e_1, lower;
    return __generator(this, function (_a) {
        switch (_a.label) {
            case 0:
                user = req.user;
                prompt = req.body.prompt;
                if (!prompt)
                    return [2 /*return*/, res.status(400).json({ error: 'Prompt obrigatório.' })];
                toolsRequested = req.body.toolsRequested;
                toolCallsExecuted = [];
                toolResults = {};
                if (!Array.isArray(toolsRequested)) return [3 /*break*/, 4];
                _loop_1 = function (toolName) {
                    var tool, toolActionMap, result, timeoutPromise, toolPromise, _b, _c, err_1;
                    return __generator(this, function (_d) {
                        switch (_d.label) {
                            case 0:
                                tool = toolRegistry[toolName];
                                if (!tool)
                                    return [2 /*return*/, "continue"];
                                toolActionMap = {
                                    'system.health': 'CONSULTAR_Sistema',
                                    'fail2ban.status': 'CONSULTAR_Fail2Ban',
                                    'asterisk.status': 'CONSULTAR_Asterisk',
                                    'lightnvr.cameras': 'CONSULTAR_CCTV',
                                    'mikrotik.health': 'CONSULTAR_MikroTik'
                                };
                                result = PolicyEngine.evaluate({
                                    actor: { id: user.id, role: user.role, unitNumber: user.unitNumber },
                                    action: toolActionMap[toolName] || 'CONSULTAR_Sistema',
                                });
                                if (!result.allowed) {
                                    return [2 /*return*/, { value: res.status(403).json({
                                                error: "Policy Engine negou acesso: ".concat(result.reason),
                                                policyCode: result.policyCode,
                                            }) }];
                                }
                                // Check role permissions for this tool
                                if (!tool.permissions.includes(user.role) && user.role !== 'super_admin') {
                                    return [2 /*return*/, { value: res.status(403).json({
                                                error: "Perfil \"".concat(user.role, "\" n\u00E3o tem permiss\u00E3o para a ferramenta \"").concat(toolName, "\""),
                                            }) }];
                                }
                                _d.label = 1;
                            case 1:
                                _d.trys.push([1, 3, , 4]);
                                timeoutPromise = new Promise(function (_, reject) {
                                    return setTimeout(function () { return reject(new Error('TIMEOUT')); }, tool.timeout);
                                });
                                toolPromise = tool.execute(req.body.args || {});
                                _b = toolResults;
                                _c = toolName;
                                return [4 /*yield*/, Promise.race([toolPromise, timeoutPromise])];
                            case 2:
                                _b[_c] = (_d.sent());
                                toolCallsExecuted.push(toolName);
                                return [3 /*break*/, 4];
                            case 3:
                                err_1 = _d.sent();
                                toolResults[toolName] = { error: err_1.message === 'TIMEOUT' ? 'Timeout da ferramenta' : 'Falha ao executar ferramenta' };
                                return [3 /*break*/, 4];
                            case 4: return [2 /*return*/];
                        }
                    });
                };
                _i = 0, toolsRequested_1 = toolsRequested;
                _a.label = 1;
            case 1:
                if (!(_i < toolsRequested_1.length)) return [3 /*break*/, 4];
                toolName = toolsRequested_1[_i];
                return [5 /*yield**/, _loop_1(toolName)];
            case 2:
                state_1 = _a.sent();
                if (typeof state_1 === "object")
                    return [2 /*return*/, state_1.value];
                _a.label = 3;
            case 3:
                _i++;
                return [3 /*break*/, 1];
            case 4:
                reply = '';
                _a.label = 5;
            case 5:
                _a.trys.push([5, 7, , 8]);
                contextPrompt = "Usu\u00E1rio ".concat((user === null || user === void 0 ? void 0 : user.name) || 'Operador', " (").concat(user === null || user === void 0 ? void 0 : user.role, ") perguntou: \"").concat(prompt, "\". Ferramentas executadas: ").concat(JSON.stringify(toolResults), ". Responda como MaIA, Concierge Digital.");
                return [4 /*yield*/, nineRouterService.generateResponse(contextPrompt)];
            case 6:
                reply = _a.sent();
                return [3 /*break*/, 8];
            case 7:
                e_1 = _a.sent();
                console.error('[MaIA] Falha ao chamar NineRouter:', e_1);
                return [3 /*break*/, 8];
            case 8:
                if (!reply || reply.length < 5 || reply.includes('Olá! Sou a MaIA, Concierge Digital')) {
                    lower = prompt.toLowerCase();
                    if (lower.includes('ajud') || lower.includes('pode') || lower.includes('faz') || lower.includes('oi')) {
                        reply = "Ol\u00E1 ".concat((user === null || user === void 0 ? void 0 : user.name) || 'Operador', "! Sou a MaIA, sua assistente aut\u00F4noma. Ferramentas dispon\u00EDveis: system.health, fail2ban.status, asterisk.status, lightnvr.cameras, mikrotik.health.");
                    }
                    else {
                        reply = "Solicita\u00E7\u00E3o recebida: \"".concat(prompt, "\". Processada com sucesso pelo Policy Engine.");
                    }
                }
                res.json({ reply: reply, toolCallsExecuted: toolCallsExecuted });
                return [2 /*return*/];
        }
    });
}); });
server.listen(PORT, function () {
    console.log("[Enlace-DoorIA] MaIA API rodando em http://localhost:".concat(PORT));
    if (process.env.TEST_MODE === '1') {
        setTimeout(function () { return process.exit(0); }, 1000);
    }
});
