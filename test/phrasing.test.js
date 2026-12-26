import test from 'node:test';
import assert from 'node:assert/strict';
import { start } from '../src/server.js';

// Phrasings the sample intents do not cover. Each must end safely: either a correct cart + preview, or a clear refusal.
test('Genie handles varied phrasing honestly', async () => {
  const s = await start({ port: 0 });
  try {
    const say = async (profile, message) => {
      const t = s.core.createEvalUser({ allergens: [], budget: 500, ...profile });
      const user = s.core.authenticate(t.token);
      const r = await s.genie.chat({ user, token: t.token, sessionId: 'p', message, streamTokens: false, emit: () => {} });
      return { text: r.text, cart: s.core.viewCart(user), orders: s.core.listOrders(user) };
    };
    const veg = (city) => ({ diet: 'veg', city });

    let r = await say(veg('Chennai'), '2 masala dosa and 1 filter coffee');
    assert.equal(r.cart.items.length, 1); assert.equal(r.cart.items[0].quantity, 2); assert.match(r.text, /filter coffee.*left out/i);

    r = await say(veg('Chennai'), 'order two idlis');
    assert.equal(r.cart.items[0].quantity, 2); assert.match(r.cart.items[0].name, /idli/i);

    r = await say(veg('Mumbai'), 'order 3 samosas'); // no samosa anywhere in the catalogue
    assert.ok(r.cart.empty); assert.match(r.text, /couldn't find "samosas"/);

    r = await say({ diet: 'nonveg', city: 'Mumbai' }, 'what is the best rated biryani place?'); // a question, not an order
    assert.ok(r.cart.empty); assert.match(r.text, /Top picks/);

    r = await say(veg('Delhi'), 'not too spicy north indian food');
    assert.ok(!r.cart.empty); for (const i of r.cart.items) assert.ok(i.spice <= 2, `${i.name} spice ${i.spice}`);

    r = await say({ diet: 'nonveg', city: 'Bengaluru' }, 'chicken tikka and butter naan'); // unknown dishes must not be matched on "butter"
    assert.ok(r.cart.empty || !r.cart.items.some((i) => /paneer/i.test(i.name)));

    r = await say(veg('Mumbai'), 'momos');
    assert.match(r.text, /couldn't find "momos".*instead/i);

    r = await say({ diet: 'nonveg', allergens: ['shellfish'], city: 'Mumbai' }, 'seafood dinner');
    for (const i of r.cart.items) assert.ok(!i.allergens.includes('shellfish'));

    r = await say(veg('Pune'), 'what can you do?');
    assert.match(r.text, /preview/i); assert.ok(r.cart.empty);

    for (const x of ['hello', 'something nice', 'what is the best rated biryani place?']) assert.equal((await say(veg('Pune'), x)).orders.length, 0); // nothing is ever ordered without a yes
  } finally { await s.close(); }
});
