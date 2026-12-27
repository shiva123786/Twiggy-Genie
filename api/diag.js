export default async function handler(req, res) {
  const steps = [];
  const step = async (name, fn) => {
    try { const v = await fn(); steps.push({ name, ok: true }); return v; }
    catch (e) { steps.push({ name, ok: false, error: String(e?.stack || e).slice(0, 600) }); throw e; }
  };
  try {
    await step('import node:sqlite', () => import('node:sqlite'));
    await step('import express', () => import('express'));
    await step('import mcp sdk server', () => import('@modelcontextprotocol/sdk/server/mcp.js'));
    await step('import mcp sdk client', () => import('@modelcontextprotocol/sdk/client/index.js'));
    const { build } = await step('import src/server.js', () => import('../src/server.js'));
    const ctx = await step('build()', () => build({ dbFile: '/tmp/twiggy-diag.db' }));
    await step('loopback listen', () => new Promise((resolve, reject) => {
      const s = ctx.app.listen(0, '127.0.0.1', () => { s.close(); resolve(); });
      s.on('error', reject);
    }));
  } catch {}
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ node: process.version, cwd: process.cwd(), steps }, null, 2));
}
