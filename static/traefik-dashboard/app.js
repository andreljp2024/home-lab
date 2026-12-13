/* Painel do Traefik — Home Server homelab
   Lê a API interna do Traefik e renderiza uma interface em pt-BR.
   Sem framework, sem CDN, sem dependências externas. */

'use strict';

const API = 'api/';
const REFRESH_MS = 30000;

const estado = {
  vista: 'visao-geral',
  busca: '',
  auto: false,
  timer: null,
  dados: null,
  erro: null,
};

/* ---------- utilidades ---------- */

const el = (tag, props, filhos) => {
  const n = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'texto') n.textContent = v;              // sempre texto: evita XSS
      else if (k === 'classe') n.className = v;
      else if (k === 'html') n.innerHTML = v;            // só para ícones fixos
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v === true) n.setAttribute(k, '');
      else n.setAttribute(k, v);
    }
  }
  for (const f of [].concat(filhos || [])) {
    if (f === null || f === undefined || f === false) continue;
    n.appendChild(typeof f === 'string' ? document.createTextNode(f) : f);
  }
  return n;
};

const txt = (v, padrao = '—') => (v === null || v === undefined || v === '' ? padrao : String(v));

const dataBR = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return txt(iso);
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'medium' });
};

const duracao = (iso) => {
  if (!iso) return '—';
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 0 || Number.isNaN(s)) return '—';
  const d = Math.floor(s / 86400);
  const hh = Math.floor((s % 86400) / 3600);
  const mm = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d} d ${hh} h`;
  if (hh > 0) return `${hh} h ${mm} min`;
  return `${mm} min`;
};

const sobe = (s) => String(s || '').toLowerCase();

/** Rótulo e cor de um status do Traefik. */
function etStatus(status, { quandoDesativado = 'Desativado' } = {}) {
  const s = sobe(status);
  if (['enabled', 'up', 'active'].includes(s)) return ['ok', 'Ativo'];
  if (['disabled', 'inactive'].includes(s)) return ['off', quandoDesativado];
  if (['error', 'failed', 'down'].includes(s)) return ['erro', 'Erro'];
  if (s) return ['aviso', status];
  return ['off', '—'];
}

const et = (status, opts) => {
  const [cl, rot] = etStatus(status, opts);
  return el('span', { classe: `et ${cl}`, texto: rot });
};

const pilulas = (lista, selo = false) => {
  const itens = (Array.isArray(lista) ? lista : [lista]).filter(Boolean);
  if (!itens.length) return el('span', { classe: 'mono', texto: '—' });
  return el('span', null, itens.map((i) => el('span', { classe: 'pilula' + (selo ? ' selo' : ''), texto: i })));
};

/** Remove o sufixo @provedor para exibição: "adguardhome@docker" -> "adguardhome". */
const nomeLimpo = (n) => String(n || '').split('@')[0];

/* ---------- acesso à API ---------- */

async function pega(caminho) {
  const hdrs = { Accept: 'application/json' };
  const base = window.location.origin;
  const url = base.replace(/\/\/$/, '') + '/api/' + caminho.replace(/^api\//, '');
  const resp = await fetch(url, { headers: hdrs, cache: 'no-store' });
  if (resp.status === 401 || resp.status === 403) {
    const e = new Error('Não autorizado');
    e.semAuth = true;
    throw e;
  }
  if (!resp.ok) {
    const e = new Error(`A API respondeu ${resp.status}`);
    e.http = resp.status;
    throw e;
  }
  return resp.json();
}

async function carregaTudo() {
  const [versao, resumo, hr, hs, hm, tr, ts, ur, us, entradas] = await Promise.all([
    pega('version'),
    pega('overview'),
    pega('http/routers'),
    pega('http/services'),
    pega('http/middlewares'),
    pega('tcp/routers'),
    pega('tcp/services'),
    pega('udp/routers'),
    pega('udp/services'),
    pega('entrypoints'),
  ]);
  return {
    versao, resumo,
    roteadores: { http: hr, tcp: tr, udp: ur },
    servicos: { http: hs, tcp: ts, udp: us },
    middlewares: hm,
    entradas,
  };
}

/* ---------- blocos reutilizáveis ---------- */

function cartao(rotulo, valor, det, tom) {
  return el('div', { classe: 'cartao' + (tom ? ' ' + tom : '') }, [
    el('div', { classe: 'rot', texto: rotulo }),
    el('div', { classe: 'num', texto: txt(valor, '—') }),
    det ? el('div', { classe: 'det', texto: det }) : null,
  ]);
}

function tabela(colunas, linhas, { vazio = 'Nada por aqui.', rotulos = true } = {}) {
  if (!linhas.length) return el('div', { classe: 'vazio', texto: vazio });
  const thead = el('thead', null, el('tr', null, colunas.map((c) => el('th', { texto: c, scope: 'col' }))));
  const tbody = el('tbody', null, linhas.map((celulas) =>
    el('tr', null, celulas.map((cel, i) => {
      const td = el('td', { classe: cel.classe || (i === 0 ? 'nome' : '') });
      if (rotulos) td.setAttribute('data-rot', colunas[i]);
      [].concat(cel.conteudo !== undefined ? cel.conteudo : cel).forEach((f) => {
        if (f === null || f === undefined) return;
        if (typeof f === 'string' || typeof f === 'number') td.appendChild(document.createTextNode(String(f)));
        else td.appendChild(f);
      });
      return td;
    }))
  ));
  return el('div', { classe: 'tabela-scroll' }, el('table', null, [thead, tbody]));
}

function bloco(titulo, corpo, extra) {
  return el('section', { classe: 'bloco' }, [
    el('header', null, [
      el('h2', { texto: titulo }),
      extra ? el('span', { classe: 'contagem-fantasma', texto: extra }) : null,
    ]),
    el('div', { classe: 'corpo sem-pad' }, corpo),
  ]);
}

/** Filtra uma lista por um conjunto de campos e pelo termo de busca. */
const filtra = (lista, campos) => {
  const q = estado.busca.trim().toLowerCase();
  if (!q) return lista;
  return lista.filter((item) => campos(item).join(' ').toLowerCase().includes(q));
};

/* ---------- vistas ---------- */

const VISTAS = {
  'visao-geral': {
    titulo: 'Visão geral',
    sub: 'Estado geral do proxy reverso',
    busca: false,
  },
  'roteadores': {
    titulo: 'Roteadores',
    sub: 'Regras que encaminham as requisições para os serviços',
    busca: true,
  },
  'servicos': {
    titulo: 'Serviços',
    sub: 'Destinos reais por trás dos roteadores',
    busca: true,
  },
  'middlewares': {
    titulo: 'Middlewares',
    sub: 'Autenticação, cabeçalhos e redirecionamentos aplicados no caminho',
    busca: true,
  },
  'entrypoints': {
    titulo: 'Entradas',
    sub: 'Portas e pontos de entrada publicados',
    busca: true,
  },
  'api': {
    titulo: 'Endpoints da API',
    sub: 'A mesma API que alimenta este painel, para consultas diretas',
    busca: false,
  },
};

function desenhaVisaoGeral(d) {
  const { resumo: r, versao: v } = d;
  const erros = ['http', 'tcp', 'udp'].reduce((t, p) =>
    t + ((r[p] && r[p].routers ? r[p].routers.errors + r[p].routers.warnings : 0) +
         (r[p] && r[p].services ? r[p].services.errors + r[p].services.warnings : 0) +
         (r[p] && r[p].middlewares ? r[p].middlewares.errors + r[p].middlewares.warnings : 0)), 0);
  const certs = (r.certificates && r.certificates.errors) ? 0 : ((r.certificates && r.certificates.total) || 0);

  const fr = [];
  fr.push(el('div', { classe: 'grade' }, [
    cartao('Roteadores', r.http.routers.total, `${r.http.routers.errors} erro(s)`, r.http.routers.errors ? 'erro' : null),
    cartao('Serviços', r.http.services.total, `${r.http.services.errors} erro(s)`, r.http.services.errors ? 'erro' : null),
    cartao('Middlewares', r.http.middlewares.total, `${r.http.middlewares.errors} erro(s)`, r.http.middlewares.errors ? 'erro' : null),
    cartao('Entradas', d.entradas.length, d.entradas.map((e) => e.name).join(' · ')),
    cartao('Certificados TLS', certs, 'armazenados'),
    cartao('Versão', v.Version, `${v.Codename} · no ar há ${duracao(v.startDate)}`),
  ]));

  const saudeOk = erros === 0;
  fr.push(el('section', { classe: 'bloco' }, [
    el('div', { classe: 'saude' }, [
      et(saudeOk ? 'enabled' : 'error'),
      el('div', null, [
        el('div', { classe: 'txt', texto: saudeOk ? 'Tudo certo' : 'Há problemas na configuração' }),
        el('div', { classe: 'sub', texto: saudeOk
          ? 'Nenhum erro ou aviso em roteadores, serviços, middlewares e certificados.'
          : `${erros} erro(s) ou aviso(s) acumulado(s) nos provedores.` }),
      ]),
      el('div', { classe: 'dir', estilo: 'margin-left:auto' }, el('span', { classe: 'mono', texto: `provedores: ${(r.providers || []).join(', ')}` })),
    ]),
  ]));

  const linhas = d.roteadores.http.map((rt) => [
    { conteudo: nomeLimpo(rt.name) },
    { conteudo: el('span', { classe: 'mono', texto: rt.rule || '—' }), classe: 'regra' },
    { conteudo: el('span', { classe: 'mono', texto: nomeLimpo(rt.service) }) },
    { conteudo: pilulas(rt.entryPoints, true) },
    { conteudo: et(rt.status) },
  ]);
  fr.push(bloco('Roteadores HTTP', tabela(
    ['Nome', 'Regra', 'Serviço', 'Entradas', 'Situação'], linhas,
    { vazio: 'Nenhum roteador HTTP.' }
  ), `${d.roteadores.http.length} no total`));

  fr.push(bloco('Detalhes do processo', el('dl', { classe: 'lista' }, [
    el('dt', { texto: 'Versão' }), el('dd', { classe: 'mono', texto: v.Version }),
    el('dt', { texto: 'Codinome' }), el('dd', { texto: v.Codename || '—' }),
    el('dt', { texto: 'Iniciado em' }), el('dd', { texto: dataBR(v.startDate) }),
    el('dt', { texto: 'No ar há' }), el('dd', { texto: duracao(v.startDate) }),
    el('dt', { texto: 'Provedores' }), el('dd', { texto: (r.providers || []).join(', ') || '—' }),
    el('dt', { texto: 'Log de acesso' }), el('dd', { texto: r.features && r.features.accessLog ? 'ativo' : 'desativado' }),
    el('dt', { texto: 'Métricas' }), el('dd', { texto: (r.features && r.features.metrics) || 'desativadas' }),
  ])));

  return fr;
}

function desenhaRoteadores(d) {
  const fr = [];
  const colunas = ['Nome', 'Regra', 'Serviço', 'Entradas', 'Middlewares', 'Prioridade', 'Origem', 'Situação'];

  const linhaMid = (rt) => {
    const m = rt.middlewares || [];
    return m.length ? pilulas(m.map(nomeLimpo), true) : el('span', { classe: 'mono', texto: 'nenhum' });
  };

  const linhas = (lista, rotulo) => {
    if (!lista.length) return null;
    const it = filtra(lista, (rt) => [rt.name, rt.rule, rt.service,
      (rt.entryPoints || []).join(' '), (rt.middlewares || []).join(' ')]);
    return bloco(rotulo, tabela(colunas, it.map((rt) => [
      { conteudo: nomeLimpo(rt.name) },
      { conteudo: el('span', { classe: 'mono', texto: rt.rule || '—' }), classe: 'regra' },
      { conteudo: el('span', { classe: 'mono', texto: nomeLimpo(rt.service) }) },
      { conteudo: pilulas(rt.entryPoints, true) },
      { conteudo: linhaMid(rt) },
      { conteudo: el('span', { classe: 'mono', texto: txt(rt.priority) }) },
      { conteudo: el('span', { classe: 'pilula selo', texto: nomeLimpo(rt.provider) }) },
      { conteudo: et(rt.status) },
    ]), { vazio: `Nenhum roteador corresponde a “${estado.busca}”.` }), `${it.length} de ${lista.length}`);
  };

  fr.push(linhas(d.roteadores.http, 'Roteadores HTTP'));
  fr.push(linhas(d.roteadores.tcp, 'Roteadores TCP'));
  fr.push(linhas(d.roteadores.udp, 'Roteadores UDP'));
  fr.push(el('div', { classe: 'vazio', texto: 'Nenhum roteador encontrado.' }));
  return fr.filter(Boolean);
}

function desenhaServicos(d) {
  const colunas = ['Nome', 'Tipo', 'Destinos', 'Situação', 'Usado por'];

  const linhas = (lista, rotulo) => {
    if (!lista.length) return null;
    const it = filtra(lista, (s) => [s.name, s.type, s.provider,
      ...((s.loadBalancer && s.loadBalancer.servers || []).map((x) => x.url))]);

    // Situação por serviço: serviços internos (api@internal) não têm
    // loadBalancer; os demais são julgados pelos serverStatus.
    const situacaoDe = (s) => {
      if (!s.loadBalancer) return el('span', { classe: 'pilula selo', texto: 'interno' });
      const ss = s.loadBalancer.serverStatus;
      if (!ss) return et(s.status);
      const urls = Object.keys(ss);
      const fora = urls.filter((u) => sobe(ss[u]) !== 'up');
      return fora.length
        ? el('span', { classe: 'et erro', texto: `${fora.length} fora do ar` })
        : el('span', { classe: 'et ok', texto: 'No ar' });
    };

    return bloco(rotulo, tabela(colunas, it.map((s) => [
      { conteudo: nomeLimpo(s.name) },
      { conteudo: el('span', { classe: 'pilula selo', texto: txt(s.type) }) },
      { conteudo: pilulas((s.loadBalancer && s.loadBalancer.servers || []).map((x) => x.url)) },
      { conteudo: situacaoDe(s) },
      { conteudo: el('span', { classe: 'mono', texto: (s.usedBy || []).map(nomeLimpo).join(', ') || '—' }) },
    ]), { vazio: `Nenhum serviço corresponde a “${estado.busca}”.` }), `${it.length} de ${lista.length}`);
  };

  const fr = [
    linhas(d.servicos.http, 'Serviços HTTP'),
    linhas(d.servicos.tcp, 'Serviços TCP'),
    linhas(d.servicos.udp, 'Serviços UDP'),
  ].filter(Boolean);
  fr.push(el('div', { classe: 'vazio', texto: 'Nenhum serviço encontrado.' }));
  return fr;
}

function desenhaMiddlewares(d) {
  const colunas = ['Nome', 'Tipo', 'Origem', 'Situação', 'Usado por'];
  const it = filtra(d.middlewares, (m) => [m.name, m.type, m.provider, (m.usedBy || []).join(' ')]);
  return [
    bloco('Middlewares', tabela(colunas, it.map((m) => [
      { conteudo: nomeLimpo(m.name) },
      { conteudo: el('span', { classe: 'pilula selo', texto: txt(m.type) }) },
      { conteudo: el('span', { classe: 'pilula selo', texto: nomeLimpo(m.provider) }) },
      { conteudo: et(m.status) },
      { conteudo: el('span', { classe: 'mono', texto: (m.usedBy || []).map(nomeLimpo).join(', ') || '—' }) },
    ]), { vazio: `Nenhum middleware corresponde a “${estado.busca}”.` }), `${it.length} de ${d.middlewares.length}`),
  ];
}

function desenhaEntradas(d) {
  const colunas = ['Nome', 'Endereço', 'Redirecionamento', 'Tempo de espera ocioso', 'Exposta por padrão'];
  const it = filtra(d.entradas, (e) => [e.name, e.address]);
  return [
    bloco('Entradas', tabela(colunas, it.map((e) => {
      const red = e.http && e.http.redirections && e.http.redirections.entryPoint;
      const ocioso = e.transport && e.transport.respondingTimeouts && e.transport.respondingTimeouts.idleTimeout;
      return [
        { conteudo: e.name },
        { conteudo: el('span', { classe: 'mono', texto: e.address }) },
        { conteudo: red ? el('span', { classe: 'mono', texto: `→ ${red.to} (${red.scheme})` }) : el('span', { classe: 'mono', texto: '—' }) },
        { conteudo: el('span', { classe: 'mono', texto: txt(ocioso) }) },
        { conteudo: el('span', { classe: 'pilula selo', texto: e.exposedByDefault === false ? 'não' : txt(e.exposedByDefault, 'sim') }) },
      ];
    }), { vazio: `Nenhuma entrada corresponde a “${estado.busca}”.` }), `${it.length} de ${d.entradas.length}`),
  ];
}

function desenhaApi(d) {
  const endpoints = [
    ['version', 'Versão e hora de início'],
    ['overview', 'Resumo com totais, erros e avisos'],
    ['http/routers', 'Roteadores HTTP'],
    ['http/services', 'Serviços HTTP'],
    ['http/middlewares', 'Middlewares HTTP'],
    ['tcp/routers', 'Roteadores TCP'],
    ['tcp/services', 'Serviços TCP'],
    ['udp/routers', 'Roteadores UDP'],
    ['udp/services', 'Serviços UDP'],
    ['entrypoints', 'Entradas'],
    ['rawdata', 'Tudo junto, em JSON'],
  ];
  return [
    el('div', { classe: 'aviso-vazio', texto: 'As consultas usam a mesma autenticação desta página. Os links abaixo abrem no mesmo navegador, já autenticado.' }),
    bloco('Endpoints disponíveis', tabela(
      ['Endpoint', 'Descrição'],
      endpoints.map(([c, desc]) => [
        { conteudo: el('a', { href: API + c, texto: '/api/' + c, target: '_blank', rel: 'noopener' }), classe: 'nome' },
        { conteudo: desc },
      ])
    )),
    bloco('Limites conhecidos da API', el('dl', { classe: 'lista' }, [
      el('dt', { texto: 'Certificados' }),
      el('dd', { texto: 'A API do Traefik 3.7 não expõe os detalhes dos certificados TLS; a contagem vem do resumo.' }),
      el('dt', { texto: 'Edição' }),
      el('dd', { texto: 'A API é somente leitura por definição — este painel não altera a configuração.' }),
      el('dt', { texto: 'Segurança' }),
      el('dd', { texto: 'A API só responde por dentro do roteador, que exige autenticação básica e TLS.' }),
    ])),
  ];
}

/* ---------- render ---------- */

function render() {
  const principal = document.getElementById('conteudo-principal');
  const meta = VISTAS[estado.vista] || VISTAS['visao-geral'];

  document.getElementById('titulo').textContent = meta.titulo;
  document.getElementById('subtitulo').textContent = meta.sub;
  document.title = `${meta.titulo} · Traefik — Home Server`;

  for (const a of document.querySelectorAll('.nav a[data-vista]')) {
    if (a.dataset.vista === estado.vista) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }

  const campo = document.getElementById('busca');
  campo.hidden = !meta.busca;
  campo.placeholder = 'Filtrar nesta seção…';
  if (campo.value !== estado.busca) campo.value = estado.busca;

  if (estado.erro) {
    const semAuth = estado.erro.semAuth;
    principal.replaceChildren(el('div', { classe: 'caixa-erro' }, [
      el('strong', { texto: semAuth ? 'Acesso negado.' : 'Não foi possível carregar os dados.' }),
      el('div', { texto: semAuth
        ? 'Esta página exige autenticação. Recarregue (F5) para que o navegador envie as credenciais novamente.'
        : `${estado.erro.message}. Verifique se o serviço do Traefik está no ar.` }),
    ]));
    return;
  }

  if (!estado.dados) {
    principal.replaceChildren(el('div', { classe: 'carregando' }, [
      el('span', { classe: 'girando' }), ' Carregando dados da API do Traefik…',
    ]));
    return;
  }

  let corpo;
  switch (estado.vista) {
    case 'roteadores': corpo = desenhaRoteadores(estado.dados); break;
    case 'servicos': corpo = desenhaServicos(estado.dados); break;
    case 'middlewares': corpo = desenhaMiddlewares(estado.dados); break;
    case 'entrypoints': corpo = desenhaEntradas(estado.dados); break;
    case 'api': corpo = desenhaApi(estado.dados); break;
    default: corpo = desenhaVisaoGeral(estado.dados);
  }
  principal.replaceChildren(...corpo.filter(Boolean));

  if (estado.dados) {
    document.getElementById('c-rot').textContent = estado.dados.roteadores.http.length;
    document.getElementById('c-srv').textContent = estado.dados.servicos.http.length;
    document.getElementById('c-mid').textContent = estado.dados.middlewares.length;
  }
}

async function atualizar({ silencioso = false } = {}) {
  if (!silencioso) { estado.dados = null; estado.erro = null; render(); }
  try {
    estado.dados = await carregaTudo();
    estado.erro = null;
  } catch (e) {
    estado.erro = e;
  }
  render();
}

/* ---------- navegação, tema e controles ---------- */

function irPara(vista) {
  estado.vista = VISTAS[vista] ? vista : 'visao-geral';
  estado.busca = '';
  if (location.hash !== '#/' + estado.vista) location.hash = '#/' + estado.vista;
  document.body.classList.remove('menu-aberto');
  document.getElementById('btn-menu').setAttribute('aria-expanded', 'false');
  render();
  window.scrollTo(0, 0);
}

function aplicaTema(t) {
  document.documentElement.setAttribute('data-tema', t);
  try { localStorage.setItem('trf-tema', t); } catch (e) { /* modo restrito */ }
}

function ligaAuto(on) {
  estado.auto = on;
  const b = document.getElementById('btn-auto');
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
  clearInterval(estado.timer);
  if (on) estado.timer = setInterval(() => atualizar({ silencioso: true }), REFRESH_MS);
}

function inicia() {
  let tema = 'escuro';
  try { tema = localStorage.getItem('trf-tema') || 'escuro'; } catch (e) { /* ignora */ }
  aplicaTema(tema);

  const inicial = (location.hash || '').replace('#/', '');
  estado.vista = VISTAS[inicial] ? inicial : 'visao-geral';

  window.addEventListener('hashchange', () => {
    const v = (location.hash || '').replace('#/', '');
    if (VISTAS[v] && v !== estado.vista) irPara(v);
  });

  for (const a of document.querySelectorAll('.nav a[data-vista]')) {
    a.addEventListener('click', (ev) => { ev.preventDefault(); irPara(a.dataset.vista); });
  }

  document.getElementById('btn-tema').addEventListener('click', () => {
    aplicaTema(document.documentElement.getAttribute('data-tema') === 'escuro' ? 'claro' : 'escuro');
  });
  document.getElementById('btn-atualizar').addEventListener('click', () => atualizar());
  document.getElementById('btn-auto').addEventListener('click', () => ligaAuto(!estado.auto));
  document.getElementById('btn-menu').addEventListener('click', () => {
    const aberto = document.body.classList.toggle('menu-aberto');
    document.getElementById('btn-menu').setAttribute('aria-expanded', aberto ? 'true' : 'false');
  });

  const campo = document.getElementById('busca');
  campo.addEventListener('input', () => { estado.busca = campo.value; render(); });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && estado.auto) atualizar({ silencioso: true });
  });

  render();
  atualizar();
}

document.addEventListener('DOMContentLoaded', inicia);
