// "Sign in with Google". Google returns a signed ID token; the server has Google verify it
// and checks it was issued for OUR client id before creating a session.
import crypto from 'node:crypto';
import express from 'express';

export function attachGoogle(app, core, db) {
  const clientId = () => process.env.GOOGLE_CLIENT_ID || '';
  app.get('/api/auth/google/config', (_req, res) => res.json({ clientId: clientId() }));
  app.post('/api/auth/google', express.json({ limit: '20kb' }), async (req, res) => {
    const fail = (status, message) => res.status(status).json({ error: { message } });
    try {
      if (!clientId()) return fail(400, 'Google sign-in is not set up');
      const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(String(req.body?.credential || ''))}`, { signal: AbortSignal.timeout(10000) });
      const t = r.ok ? await r.json() : null;
      if (!t || t.aud !== clientId() || !['accounts.google.com', 'https://accounts.google.com'].includes(t.iss) || String(t.email_verified) !== 'true' || Number(t.exp) * 1000 < Date.now()) return fail(401, 'Google sign-in failed');
      const email = String(t.email).toLowerCase();
      const found = db.prepare('SELECT id, salt FROM users WHERE email=?').get(email);
      // Password sign-up doesn't verify email ownership, so never merge into such an account.
      if (found && !found.salt.startsWith('google:')) return fail(409, 'This email already has a password account. Log in with your password.');
      if (found) return res.json({ token: core.issueToken(found.id), isNew: false });
      const out = core.signup({ email, password: crypto.randomBytes(32).toString('hex'), name: t.name || '' });
      db.prepare("UPDATE users SET salt='google:' || salt WHERE id=?").run(out.user.id);
      res.json({ token: out.token, isNew: true });
    } catch (e) {
      console.error('Google sign-in:', e.message);
      fail(502, 'Could not reach Google. Try again.');
    }
  });
}
