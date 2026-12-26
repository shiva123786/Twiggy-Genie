import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';

test('Vercel Express app starts without opening a filesystem database', async () => {
  const previous = {
    VERCEL: process.env.VERCEL,
    DB_FILE: process.env.DB_FILE,
    TMPDIR: process.env.TMPDIR,
  };
  process.env.VERCEL = '1';
  process.env.DB_FILE = '/proc/twiggy.db';
  process.env.TMPDIR = '/proc';

  const { default: handler } = await import('../src/server.js');
  assert.equal(typeof handler, 'function');
  assert.equal(typeof handler.listen, 'function');
  const server = createServer(handler);
  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).ok, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
