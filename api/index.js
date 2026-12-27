// Vercel entry point. `npm start` (local, Render, Docker) still uses src/server.js.
import express from 'express';
import { build } from '../src/server.js';

// Vercel only allows writes under /tmp. This database belongs to one running instance:
// it is re-seeded on a cold start and is NOT shared between instances.
const ctx = build({ dbFile: '/tmp/twiggy.db' });

// Genie is an MCP client. It must reach the MCP server in THIS instance (same database),
// so the app also listens on a private loopback port instead of calling the public URL.
const loopback = await new Promise((resolve) => { const s = ctx.app.listen(0, '127.0.0.1', () => resolve(s)); });
loopback.unref();
ctx.ctx.mcpUrl = `http://127.0.0.1:${loopback.address().port}/mcp`;

const handler = express();
// No background timers on serverless, so order statuses advance when requests arrive.
handler.use((_req, _res, next) => { for (const c of ctx.core.tickAll()) ctx.hub.order(c.user_id, c.view); next(); });
handler.use(ctx.app);
export default handler;
