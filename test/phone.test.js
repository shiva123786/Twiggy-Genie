import test from 'node:test';
import assert from 'node:assert';
import { cleanPhone } from '../src/phone.js';
import { start } from '../src/server.js';

test('phone numbers are optional and checked per country', async () => {
  assert.equal(cleanPhone('+91 98765 43210'), '+919876543210');
  assert.equal(cleanPhone('+6581234567'), '+6581234567');
  assert.equal(cleanPhone(''), '');
  assert.equal(cleanPhone('+9112345'), null);
  const s = await start({ port: 0, dbFile: ':memory:' });
  try {
    const { token, user } = s.core.signup({ email: 'a@b.co', password: 'password123', phone: '+919876543210' });
    assert.equal(user.phone, '+919876543210');
    const u = s.core.authenticate(token);
    assert.throws(() => s.core.updateProfile(u, { phone: '123' }), /valid phone/);
    assert.equal(s.core.updateProfile(u, { budget: 700 }).phone, '+919876543210');
  } finally { await s.close(); }
});
