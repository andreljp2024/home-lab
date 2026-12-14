// Carrega o mesmo projeto do ts-node usado em desenvolvimento.
const { server } = require('../server.ts');
const assert = require('node:assert/strict');
server.listen(0, '127.0.0.1', async () => {
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/health/live`,
      { signal: AbortSignal.timeout(5000) });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).status, 'healthy');
  } finally {
    server.close();
  }
});
