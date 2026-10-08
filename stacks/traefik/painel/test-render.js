/* Executa o app.js do painel contra a API real do Traefik, com um DOM mínimo,
   para confirmar que render() não estoura em nenhuma das vistas.

   Credencial (Etapa 34): recebida SÓ do ambiente — não há leitura de arquivo
   de segredo nem caminho fixo. A autenticação do painel é feita pelo hash
   bcrypt em configs/traefik/dynamic/traefik-auth.htpasswd; este harness só
   precisa do valor em claro para falar com a API. Exemplo:
     TRF_USER=admin TRF_PASS='<senha>' NODE_TLS_REJECT_UNAUTHORIZED=0 \
       node stacks/traefik/painel/test-render.js
*/
'use strict';
const fs = require('fs');

const API = 'https://traefik.homelab.local/api/';
const TRF_USER = process.env.TRF_USER || 'admin';
const PASS = process.env.TRF_PASS;
if (!PASS) {
  console.error('Falta TRF_PASS no ambiente (senha do painel Traefik).');
  console.error("Ex.: TRF_USER=admin TRF_PASS='...' NODE_TLS_REJECT_UNAUTHORIZED=0 node " + __filename);
  process.exit(2);
}
const AUTH = 'Basic ' + Buffer.from(TRF_USER + ':' + PASS).toString('base64');

// ---- DOM mínimo ----------------------------------------------------------
class No {
  constructor(t) { this.tagName = t; this.children = []; this.attrs = {}; this._text = ''; this.listeners = {}; }
  set className(v) { this.attrs.class = v; }
  get className() { return this.attrs.class || ''; }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  set innerHTML(v) { this._text = ''; this._html = v; }
  appendChild(c) { this.children.push(c); return c; }
  replaceChildren(...c) { this.children = c; }
  setAttribute(k, v) { this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k]; }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); }
  get elements() { return this.children.flatMap((c) => [c, ...(c.elements || [])]); }
}
const porId = new Map();
global.document = {
  createElement: (t) => new No(t),
  createTextNode: (t) => ({ _text: String(t), textContent: String(t) }),
  documentElement: new No('html'),
  getElementById: (id) => {
    if (!porId.has(id)) porId.set(id, new No('div'));
    return porId.get(id);
  },
  querySelectorAll: () => [],
  addEventListener: () => {},
  title: '',
};
// app.js usa window.location.origin; o mock precisa ter window.location.
const LOC = { hash: '', origin: 'https://traefik.homelab.local' };
global.window = { addEventListener: () => {}, scrollTo: () => {}, location: LOC };
global.location = LOC;
// app.js monta a URL com window.location.origin; o mock precisa ter origin.
// 'origin' tambem aponta para o mesmo host do API, para o harness poder
// resolver tanto URL absoluta quanto relativa.
global.localStorage = { getItem: () => null, setItem: () => {} };
const fetchNativo = globalThis.fetch;
global.fetch = async (url) => {
  // aceita "api/x", "/api/x" e a URL absoluta montada por app.js
  const u = new URL(String(url), 'https://traefik.homelab.local');
  const rel = decodeURIComponent(u.pathname).replace(/^\/api\//, '');
  const r = await fetchNativo(API + rel, { headers: { Authorization: AUTH }, cache: 'no-store' });
  return { ok: r.ok, status: r.status, json: () => r.json() };
};

// ---- carga ---------------------------------------------------------------
(async () => {
  const src = fs.readFileSync('/opt/docker/static/traefik-dashboard/app.js', 'utf8')
    .replace(/^'use strict';$/m, '');
  // expõe o módulo para o harness
  const mod = new Function(src + '\nreturn { estado, render, VISTAS, atualizar };')();

  let falhas = 0;
  await mod.atualizar();
  if (mod.estado.erro) { console.log('FALHA ao carregar:', mod.estado.erro.message); falhas++; }
  else console.log('dados carregados: roteadores=%d servicos=%d middlewares=%d entradas=%d',
    mod.estado.dados.roteadores.http.length, mod.estado.dados.servicos.http.length,
    mod.estado.dados.middlewares.length, mod.estado.dados.entradas.length);

  for (const vista of Object.keys(mod.VISTAS)) {
    mod.estado.vista = vista;
    mod.estado.busca = '';
    try {
      mod.render();
      console.log('  %-14s render OK', vista);
    } catch (e) {
      console.log('  %-14s ERRO: %s', vista, e.message);
      falhas++;
    }
    // com termo de busca, para exercitar os caminhos de "nada encontrado"
    mod.estado.busca = 'zzz-inexistente';
    try { mod.render(); } catch (e) { console.log('  %-14s ERRO (busca): %s', vista, e.message); falhas++; }
  }

  // confere que a visão geral traz números reais, não "undefined"
  mod.estado.vista = 'visao-geral';
  mod.estado.busca = '';
  mod.render();
  const r = mod.estado.dados.resumo;
  for (const [chave, esperado] of [['routers', r.http.routers.total], ['services', r.http.services.total]]) {
    const ok = Number.isInteger(esperado);
    console.log('  contagem %-9s %s (%s)', chave, ok ? 'inteira' : 'INVÁLIDA', esperado);
    if (!ok) falhas++;
  }
  // dump do texto realmente renderizado, para conferir o português e os valores
  const alvo = porId.get('conteudo-principal');
  console.log('\n=== texto renderizado (visão geral) ===');
  const linhas = alvo.textContent.split('\n').map((s) => s.trim()).filter(Boolean);
  console.log(linhas.join(' | ').slice(0, 1400));

  console.log(falhas === 0 ? '\nRESULTADO: app.js OK em todas as vistas' : `\nRESULTADO: ${falhas} falha(s)`);
  process.exit(falhas === 0 ? 0 : 1);
})();
