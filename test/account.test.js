import test from 'node:test';
import assert from 'node:assert';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { start } from '../src/server.js';
import { openDb } from '../src/db.js';

test('opening an existing database adds the optional phone profile field', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'twiggy-phone-migration-'));
  const file = path.join(dir, 'legacy.db');
  const legacy = new DatabaseSync(file);
  legacy.exec(`CREATE TABLE users (
    id INTEGER PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL, salt TEXT NOT NULL, diet TEXT NOT NULL DEFAULT 'nonveg',
    allergens TEXT NOT NULL DEFAULT '[]', city TEXT NOT NULL DEFAULT 'Bengaluru',
    address TEXT NOT NULL DEFAULT '', lat REAL NOT NULL, lng REAL NOT NULL,
    budget INTEGER NOT NULL DEFAULT 500, is_eval INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
  );
  INSERT INTO users (email, password_hash, salt, lat, lng, created_at)
  VALUES ('legacy@x.co', 'hash', 'salt', 12.9, 77.5, 0);`);
  legacy.close();

  const db = openDb(file);
  try {
    assert.equal(db.prepare('SELECT phone FROM users WHERE email=?').get('legacy@x.co').phone, '');
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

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
