import test from 'node:test';
import assert from 'node:assert';
import { start } from '../src/server.js';

test('Google sign-in checks the audience and never takes over a password account', async () => {
  process.env.GOOGLE_CLIENT_ID = 'me';
  const real = globalThis.fetch;
  let claims = { aud: 'me', iss: 'accounts.google.com', email_verified: 'true', email: 'g@x.com', exp: Date.now() / 1000 + 60 };
  globalThis.fetch = (u, o) => (String(u).startsWith('https://oauth2.googleapis.com') ? Promise.resolve(new Response(JSON.stringify(claims))) : real(u, o));
  const s = await start({ port: 0, dbFile: ':memory:' });
  try {
    const go = () => fetch(`${s.url}/api/auth/google`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"credential":"c"}' });
    assert.equal((await (await go()).json()).isNew, true);
    assert.equal((await (await go()).json()).isNew, false);
    claims = { ...claims, aud: 'someone-else' };
    assert.equal((await go()).status, 401);
    s.core.signup({ email: 'p@x.com', password: 'password123' });
    claims = { ...claims, aud: 'me', email: 'p@x.com' };
    assert.equal((await go()).status, 409);
  } finally { globalThis.fetch = real; delete process.env.GOOGLE_CLIENT_ID; await s.close(); }
});

test('adding an allergy blocks ordering a cart that now conflicts', async () => {
  const s = await start({ port: 0, dbFile: ':memory:' });
  try {
    const { token } = s.core.createEvalUser({ diet: 'nonveg', city: 'Bengaluru', budget: 2000 });
    const u = s.core.authenticate(token);
    const d = s.db.prepare("SELECT d.id FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE r.city='Bengaluru' AND r.force_closed=0 AND d.allergens LIKE '%dairy%' LIMIT 1").get();
    s.core.addToCart(u, { dish_id: d.id });
    s.core.updateProfile(u, { allergens: ['dairy'] });
    assert.throws(() => s.core.previewOrder(s.core.authenticate(token), {}));
  } finally { await s.close(); }
});
