// Vercel entry point. `npm start` (local, Render, Docker) still uses src/server.js.
// This module must not use top-level await: Vercel's launcher require()s it, and Node throws
// ERR_REQUIRE_ASYNC_MODULE for async ESM graphs, which crashes the function before any log.
import express from 'express';
import { build } from '../src/server.js';

// Vercel only allows writes under /tmp. This database belongs to one running instance:
// it is re-seeded on a cold start and is NOT shared between instances.
const ctx = build({ dbFile: '/tmp/twiggy.db' });

// Genie is an MCP client. It must reach the MCP server in THIS instance (same database),
// so the app also listens on a private loopback port instead of calling the public URL.
let loopbackReady;
function ensureLoopback() {
  loopbackReady ??= new Promise((resolve, reject) => {
    const server = ctx.app.listen(0, '127.0.0.1', () => {
      server.unref();
      ctx.ctx.mcpUrl = `http://127.0.0.1:${server.address().port}/mcp`;
      resolve();
    });
    server.on('error', (err) => { loopbackReady = undefined; reject(err); });
  });
  return loopbackReady;
}

const app = express();
// No background timers on serverless, so order statuses advance when requests arrive.
app.use((_req, _res, next) => { for (const c of ctx.core.tickAll()) ctx.hub.order(c.user_id, c.view); next(); });
app.use(ctx.app);

export default async function handler(req, res) {
  await ensureLoopback();
  return app(req, res);
}
