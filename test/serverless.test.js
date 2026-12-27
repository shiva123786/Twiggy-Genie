import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';

test('Vercel entry (api/index.js) loads without top-level await and serves requests', async () => {
  const previous = { VERCEL: process.env.VERCEL };
  process.env.VERCEL = '1';

  const { default: handler } = await import('../api/index.js');
  assert.equal(typeof handler, 'function');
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
