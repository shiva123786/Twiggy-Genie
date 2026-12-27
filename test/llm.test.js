import test from 'node:test';
import assert from 'node:assert';
import http from 'node:http';
import { start } from '../src/server.js';

// A stand-in for the provider: one tool call, then a reply. With fail=true it returns HTTP 500.
test('LLM mode calls tools, and falls back to the offline planner on API failure', async () => {
  let fail = false, step = 0;
  const mock = http.createServer((req, res) => {
    if (fail) { res.writeHead(500); return res.end('down'); }
    const delta = step++ === 0 ? { tool_calls: [{ index: 0, id: 'c1', function: { name: 'view_cart', arguments: '{}' } }] } : { content: 'Your cart is empty.' };
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(`data: ${JSON.stringify({ choices: [{ delta }] })}\n\ndata: [DONE]\n\n`);
  });
  await new Promise((r) => mock.listen(0, r));
  Object.assign(process.env, { GENIE_LLM_API_KEY: 'test', GENIE_LLM_BASE_URL: `http://127.0.0.1:${mock.address().port}` });
  const s = await start({ port: 0, dbFile: ':memory:' });
  try {
    const { token } = s.core.createEvalUser({ diet: 'veg', allergens: [], city: 'Bengaluru', budget: 500 });
    const ask = () => s.genie.chat({ user: s.core.authenticate(token), token, sessionId: 't', message: 'what is in my cart', emit: () => {}, streamTokens: false });
    const ok = await ask();
    assert.equal(ok.stats.toolCalls, 1);
    assert.match(ok.text, /empty/);
    const [session] = s.genie._sessions.values();
    session.preview = { confirmation_id: 'old', total: 500 };
    const other = await ask();
    assert.doesNotMatch(other.text, /Shall I place/);
    const count = await s.genie.chat({ user: s.core.authenticate(token), token, sessionId: 't', message: 'how many restorants are open now', emit: () => {}, streamTokens: false });
    assert.match(count.text, /^\d+ open restaurants in Bengaluru/);
    const say = (message) => s.genie.chat({ user: s.core.authenticate(token), token, sessionId: 't', message, emit: () => {}, streamTokens: false }).then((r) => r.text);
    const some = await say('how many biryani restaurants  opened now');
    assert.match(some, /open restaurants? serving or listed as biryani|No open restaurants serving or listed as biryani/);
    assert.equal(await say('name of those restaurants'), some);
    session.preview = null;
    fail = true;
    const down = await ask();
    assert.ok(down.stats.fallback && down.text.length > 0);
  } finally { await s.close(); mock.close(); delete process.env.GENIE_LLM_API_KEY; }
});

test('LLM failure after adding to cart returns a preview without adding the item twice', async () => {
  let calls = 0, dishId;
  const mock = http.createServer((_req, res) => {
    if (calls++) { res.writeHead(500); return res.end('down'); }
    const delta = { tool_calls: [{ index: 0, id: 'c1', function: { name: 'add_to_cart', arguments: JSON.stringify({ dish_id: dishId, quantity: 1, mode: 'set', replace_cart: true }) } }] };
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(`data: ${JSON.stringify({ choices: [{ delta }] })}\n\ndata: [DONE]\n\n`);
  });
  await new Promise((r) => mock.listen(0, r));
  const previous = {
    GENIE_LLM_API_KEY: process.env.GENIE_LLM_API_KEY,
    GENIE_LLM_BASE_URL: process.env.GENIE_LLM_BASE_URL,
  };
  process.env.GENIE_LLM_API_KEY = 'test';
  process.env.GENIE_LLM_BASE_URL = `http://127.0.0.1:${mock.address().port}`;
  const s = await start({ port: 0, coreOpts: { hourOverride: 20 }, dbFile: ':memory:' });
  try {
    const { token } = s.core.createEvalUser({ diet: 'nonveg', allergens: [], city: 'Bengaluru', budget: 500 });
    const user = s.core.authenticate(token);
    const dish = s.core.searchRestaurants(user, { limit: 20 }).restaurants.flatMap((r) => r.matching_dishes)[0];
    assert.ok(dish, 'expected at least one searchable dish');
    dishId = dish.id;

    const result = await s.genie.chat({ user, token, sessionId: 'recovery', message: 'something spicy under 300', emit: () => {}, streamTokens: false });
    assert.equal(result.stats.fallback, true);
    assert.match(result.text, /Shall I place this order\?/);
    assert.equal(s.core.viewCart(user).items.reduce((total, item) => total + item.quantity, 0), 1);
  } finally {
    await s.close();
    await new Promise((resolve) => mock.close(resolve));
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
