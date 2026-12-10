import test from 'node:test';
import assert from 'node:assert';
import { spawn } from 'child_process';

test('DoorIA API Health and Auth Integration Test', async () => {
  const serverProcess = spawn('node', ['server.js'], { cwd: '/opt/dooria' });
  await new Promise(resolve => setTimeout(resolve, 1500));

  try {
    // Test Health
    const healthRes = await fetch('http://127.0.0.1:3000/api/v1/health');
    assert.strictEqual(healthRes.status, 200);
    const healthData = await healthRes.json() as any;
    assert.strictEqual(healthData.status, 'healthy');

    // Test Login
    const loginRes = await fetch('http://127.0.0.1:3000/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'admin123' })
    });
    assert.strictEqual(loginRes.status, 200);
    const loginData = await loginRes.json() as any;
    assert.ok(loginData.token);

    // Test MaIA with Tool
    const maiaRes = await fetch('http://127.0.0.1:3000/api/v1/ai/maia', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${loginData.token}`
      },
      body: JSON.stringify({ prompt: 'Test', toolsRequested: ['system.health'] })
    });
    assert.strictEqual(maiaRes.status, 200);
    const maiaData = await maiaRes.json() as any;
    assert.deepStrictEqual(maiaData.toolCallsExecuted, ['system.health']);

  } finally {
    serverProcess.kill();
  }
});
