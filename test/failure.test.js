import test from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import { start } from '../src/server.js';

test('if the model dies after adding to the cart, the user gets a preview, not a dead end', async () => {
  let dishId, step = 0;
  const mock = http.createServer((req, res) => {
    if (step++) { res.writeHead(429, { 'retry-after': '99' }); return res.end('limit'); }
    const delta = { tool_calls: [{ index: 0, id: 'c1', function: { name: 'add_to_cart', arguments: JSON.stringify({ dish_id: dishId }) } }] };
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(`data: ${JSON.stringify({ choices: [{ delta }] })}\n\ndata: [DONE]\n\n`);
  });
  await new Promise((r) => mock.listen(0, r));
  Object.assign(process.env, { GENIE_LLM_API_KEY: 'test', GENIE_LLM_BASE_URL: `http://127.0.0.1:${mock.address().port}` });
  const s = await start({ port: 0, dbFile: ':memory:' });
  try {
    dishId = s.db.prepare("SELECT d.id FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE r.city='Bengaluru' AND r.force_closed=0 LIMIT 1").get().id;
    const { token } = s.core.createEvalUser({ diet: 'nonveg', city: 'Bengaluru', budget: 2000 });
    const out = await s.genie.chat({ user: s.core.authenticate(token), token, sessionId: 'f', message: 'add that dish', emit: () => {}, streamTokens: false });
    assert.match(out.text, /usage limit.*cart is ready/);
  } finally { await s.close(); mock.close(); delete process.env.GENIE_LLM_API_KEY; }
});
