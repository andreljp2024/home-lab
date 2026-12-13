'use strict';
const el = id => document.getElementById(id);
const labels = ['Serviço', 'Coleta', 'Falhas atuais', 'Bloqueios ativos', 'Total de bloqueios'];
let token = '', dados, timer, validade, sequencia = 0;
const numero = n => n == null ? '—' : n.toLocaleString('pt-BR');
function linha(valores, classe = '') {
  const row = document.createElement('div');
  row.className = 'line ' + classe;
  valores.forEach((v, i) => {
    const cell = document.createElement('span');
    cell.textContent = v;
    cell.dataset.label = labels[i];
    if (!classe && i === 1) cell.className = v === 'Completa' ? 'badge ok' : 'badge';
    row.append(cell);
  });
  el('rows').append(row);
}
function listar() {
  el('rows').replaceChildren();
  const lista = dados?.jails.filter(j => j.name.toLowerCase().includes(el('search').value.toLowerCase().trim())) || [];
  el('empty').hidden = lista.length > 0;
  el('empty').textContent = !dados ? 'Não foi possível confirmar os dados. Verifique o coletor no Debian.' :
    dados.jails.length ? 'Nenhum serviço encontrado.' : 'Nenhuma jail ativa no Fail2Ban.';
  if (lista.length) linha(labels, 'head');
  for (const j of lista) linha([j.name, Object.values(j).includes(null) ? 'Parcial' : 'Completa',
    numero(j.failed), numero(j.banned), numero(j.totalBanned)]);
}
function render(d) {
  clearTimeout(validade);
  dados = d;
  el('status').textContent = !d ? 'Indisponível' : !d.jails.length ? 'Sem jails' : d.status === 'partial' ? 'Coleta parcial' : 'Ativo';
  el('status').className = d?.status === 'active' && d.jails.length ? 'ok' : '';
  el('updated').textContent = d ? 'Última coleta em ' + new Date(d.collectedAt).toLocaleString('pt-BR') : 'Sem coleta válida nos últimos 90 segundos.';
  el('count').textContent = numero(d?.jails.length);
  el('active').textContent = numero(d?.activeBans);
  el('failed').textContent = numero(d && d.jails.every(j => j.failed !== null) ? d.jails.reduce((n,j) => n+j.failed,0) : null);
  listar();
  if (d) validade = setTimeout(() => render(null), d.validForMs);
}
function sair(msg = '') {
  clearInterval(timer);
  sequencia++;
  if (token) fetch('/api/v1/auth/logout', {method:'POST',headers:{Authorization:'Bearer '+token}}).catch(()=>{});
  token = '';
  el('monitor').hidden = el('exit').hidden = true;
  el('login').hidden = false;
  el('error').textContent = msg;
  el('search').value = '';
  render(null);
}
async function atualizar() {
  const id = ++sequencia;
  el('refresh').disabled = true;
  try {
    const r = await fetch('/api/v1/fail2ban/status',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)});
    const d = await r.json();
    if (id !== sequencia) return;
    if (r.status === 401 || r.status === 403) return sair(d.error);
    render(r.ok ? d : null);
  } catch { if (id === sequencia) render(null); }
  finally { if (id === sequencia) el('refresh').disabled = false; }
}
el('login').onsubmit = async event => {
  event.preventDefault();
  const botao = event.target.querySelector('button');
  botao.disabled = true;
  el('error').textContent = '';
  try {
    const body = JSON.stringify({username:el('user').value.trim(), password:el('pass').value});
    el('pass').value = '';
    const r = await fetch('/api/v1/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body,signal:AbortSignal.timeout(8000)});
    const d = await r.json();
    if (!r.ok) return sair(d.error);
    token = d.token;
    await atualizar();
    if (!token) return;
    el('login').hidden = true;
    el('monitor').hidden = el('exit').hidden = false;
    timer = setInterval(atualizar,30000);
  } catch { sair('Não foi possível acessar o gateway.'); }
  finally { botao.disabled = false; }
};
el('search').oninput = listar;
el('refresh').onclick = atualizar;
el('exit').onclick = () => sair();
