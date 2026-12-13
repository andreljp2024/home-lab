const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { randomUUID } = require('node:crypto');
for (const key of ['GATEWAY_ADMIN_PASSWORD','GATEWAY_OPERATOR_PASSWORD','NINEROUTER_API_KEY','NINEROUTER_BASE_URL']) delete process.env[key];
const { server } = require('../server.js');
const senha = randomUUID();
let base, resposta, token;
const ia = http.createServer((req, res) => {
  req.resume();
  res.writeHead(resposta.status, {'Content-Type':'application/json'});
  res.end(JSON.stringify(resposta.body));
});
async function iniciar(srv) {
  await new Promise(resolve => srv.listen(0,'127.0.0.1',resolve));
  return 'http://127.0.0.1:' + srv.address().port;
}
before(async () => {
  base = await iniciar(server) + '/api/v1/';
  process.env.NINEROUTER_BASE_URL = await iniciar(ia);
});
after(() => { server.close(); ia.close(); });
function post(path, body, bearer = '') {
  return fetch(base+path,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+bearer},body:JSON.stringify(body)});
}
async function login() {
  const res = await post('auth/login',{username:'admin',password:senha});
  assert.equal(res.status,200);
  return (await res.json()).token;
}
beforeEach(async () => {
  process.env.GATEWAY_ADMIN_PASSWORD = senha;
  delete process.env.NINEROUTER_API_KEY;
  token = await login();
});
test('processo vivo, prontidão e login indisponíveis sem configuração', async () => {
  delete process.env.GATEWAY_ADMIN_PASSWORD;
  for (const path of ['health','health/live']) assert.equal((await fetch(base+path)).status,200);
  assert.equal((await fetch(base+'health/ready')).status,503);
  assert.equal((await post('auth/login',{})).status,503);
});
test('prontidão e autenticação configuradas', async () => {
  process.env.GATEWAY_ADMIN_PASSWORD = senha;
  assert.equal((await fetch(base+'health/ready')).status,200);
  assert.equal((await post('auth/login',{username:'admin',password:randomUUID()})).status,401);
  token = await login();
  assert.ok(token);
});
test('logout revoga apenas a sessão encerrada', async () => {
  const outro = await login();
  assert.notEqual(outro,token);
  assert.equal((await post('auth/logout',{},outro)).status,200);
  assert.equal((await post('ai/maia',{prompt:'teste'},outro)).status,401);
});
test('entrada inválida e ferramenta desconhecida', async () => {
  for (const body of [{prompt:1},{prompt:'  '},{prompt:'teste',toolsRequested:['inexistente']}])
    assert.equal((await post('ai/maia',body,token)).status,400);
});
test('IA opcional sem chave', async () => {
  assert.equal((await post('ai/maia',{prompt:'teste'},token)).status,503);
});
for (const [nome,status,body] of [['erro externo',500,{}],['resposta vazia',200,{}]]) {
  test(nome+' não gera sucesso', async () => {
    process.env.NINEROUTER_API_KEY = randomUUID();
    resposta = {status,body};
    const res = await post('ai/maia',{prompt:'teste'},token);
    assert.equal(res.status,502);
    assert.equal((await res.json()).reply,undefined);
  });
}
test('consulta local e resposta válida', async () => {
  process.env.NINEROUTER_API_KEY = randomUUID();
  resposta = {status:200,body:{choices:[{message:{content:'OK'}}]}};
  const res = await post('ai/maia',{prompt:'teste',toolsRequested:['system.health']},token);
  assert.equal(res.status,200);
  assert.deepEqual(await res.json(),{reply:'OK',toolCallsExecuted:['system.health']});
});
test('catálogo reflete a política e mantém consultas restritas', async () => {
  const url = base + 'ai/maia/tools';
  assert.equal((await fetch(url)).status, 401);
  const res = await fetch(url, {headers:{authorization:'Bearer '+token}});
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).tools.map(t => t.name).sort(), ['fail2ban.status','system.health']);
  for (const nome of ['lightnvr.cameras', 'asterisk.status', 'mikrotik.health']) {
    assert.equal((await post('ai/maia',{prompt:'teste',toolsRequested:[nome]},token)).status,403);
  }
});
