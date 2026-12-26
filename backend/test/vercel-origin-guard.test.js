import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { hashPassword } from '../src/security.js';

const root = resolve(import.meta.dirname, '..');
async function freePort() {
  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

test('production backend rejects requests that bypass the Vercel origin proxy', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'akenmed-vercel-guard-'));
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const secret = 'test-origin-secret-' + 'a'.repeat(48);
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      APP_ORIGIN: 'https://akenmed-example.vercel.app',
      DATA_DIR: dataDir,
      DATA_ENCRYPTION_KEY: 'cd'.repeat(32),
      ADMIN_EMAIL: 'admin@akenmed.test',
      ADMIN_PASSWORD_HASH: hashPassword('Akenmed-Production-Test-Password!'),
      VERCEL_ORIGIN_SECRET: secret,
      RESEND_API_KEY: 'test-resend-key-not-used',
      EMAIL_FROM: 'Akenmed Test <verified@example.test>',
      DEV_OTP_MODE: 'false',
      TRUST_PROXY: 'true',
      MSG91_AUTH_KEY: '',
      MSG91_TEMPLATE_ID: ''
    },
    stdio: ['ignore', 'ignore', 'pipe']
  });
  let logs = '';
  child.stderr.on('data', chunk => { logs += chunk.toString(); });
  t.after(async () => {
    child.kill('SIGTERM');
    await new Promise(resolve => {
      if (child.exitCode !== null) return resolve();
      child.once('exit', resolve);
      setTimeout(() => { child.kill('SIGKILL'); resolve(); }, 4000).unref();
    });
    rmSync(dataDir, { recursive: true, force: true });
  });

  let ready = false;
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw new Error(`Production test backend exited: ${child.exitCode}\n${logs}`);
    try {
      const response = await fetch(`${origin}/api/health`);
      if (response.status === 403) { ready = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(ready, true, `Backend did not start with proxy guard enabled. ${logs}`);

  const bypass = await fetch(`${origin}/api/health`);
  assert.equal(bypass.status, 403);
  const wrongSecret = await fetch(`${origin}/api/health`, { headers: { 'x-akenmed-origin-secret': 'wrong-secret' } });
  assert.equal(wrongSecret.status, 403);
  const throughProxy = await fetch(`${origin}/api/health`, { headers: { 'x-akenmed-origin-secret': secret, 'x-forwarded-for': '203.0.113.10' } });
  assert.equal(throughProxy.status, 200);
  assert.deepEqual(await throughProxy.json(), { status: 'ok', database: 'connected' });
  const rootBypass = await fetch(origin);
  assert.equal(rootBypass.status, 403, 'the backend hostname is not a second public website entry point');
  assert.equal(logs.includes('Unhandled request error:'), false, logs);
});
