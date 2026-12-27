import { pathToFileURL } from 'node:url';
import express from 'express';
import { openDb, seedIfEmpty } from './db.js';
import { createCore } from './core.js';
import { createApp, createHub } from './api.js';
import { attachGoogle } from './google.js';
import { attachGroup } from './group.js';
import { createGenie } from './agent/index.js';

export function build({ dbFile = process.env.DB_FILE || ':memory:', coreOpts = {}, port } = {}) {
  const db = openDb(dbFile);
  const seed = seedIfEmpty(db);
  const core = createCore(db, coreOpts);
  const hub = createHub();
  const root = express();
  attachGroup(root, core, db, hub);
  attachGoogle(root, core, db);
  core.listOpen = (city) => db.prepare(`SELECT r.name, r.cuisine, r.rating, group_concat(d.name, '|') AS dishes FROM restaurants r
    JOIN dishes d ON d.restaurant_id=r.id WHERE r.city=? AND r.force_closed=0 GROUP BY r.id ORDER BY r.rating DESC, r.name`).all(city);
  const ctx = { mcpUrl: process.env.MCP_URL || `http://127.0.0.1:${port ?? process.env.PORT ?? 3000}/mcp` };
  const genie = createGenie({ core, db, mcpUrl: () => ctx.mcpUrl });
  root.use(createApp(core, { genie, hub }));
  const app = root;
  return { app, core, db, hub, genie, seed, ctx };
}

export async function start({ port = Number(process.env.PORT || 3000), ...opts } = {}) {
  const ctx = build({ ...opts, port });
  let server;
  try {
    server = await new Promise((resolve, reject) => {
      const s = ctx.app.listen(port, (err) => err ? reject(err) : resolve(s));
    });
  } catch (err) {
    ctx.db.close();
    throw err;
  }
  const actual = server.address().port;
  const timer = setInterval(() => { for (const c of ctx.core.tickAll()) ctx.hub.order(c.user_id, c.view); }, 1000);
  if (!process.env.MCP_URL) ctx.ctx.mcpUrl = `http://127.0.0.1:${actual}/mcp`;
  return { ...ctx, server, port: actual, url: `http://127.0.0.1:${actual}`, close: () => { clearInterval(timer); return new Promise((r) => server.close(r)); } };
}

// No top-level await here: any TLA makes this module async, and Vercel require()s the
// api/index.js graph, which then fails with ERR_REQUIRE_ASYNC_MODULE.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  start({ dbFile: process.env.DB_FILE || 'data/twiggy.db' }).then((s) => {
    console.log(`Twiggy up on :${s.port}  (seed: ${JSON.stringify(s.seed)})`);
    console.log(`  Genie UI  http://localhost:${s.port}/`);
    console.log(`  MCP       http://localhost:${s.port}/mcp`);
    console.log(`  Test token: curl -X POST localhost:${s.port}/api/eval/token -H 'content-type: application/json' -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'`);
  }, (err) => { console.error(err); process.exit(1); });
}

const deploymentApp = express();
let importedApp;
deploymentApp.use((req, res, next) => {
  if (!importedApp) {
    const dbFile = process.env.VERCEL ? ':memory:' : (process.env.DB_FILE || ':memory:');
    importedApp = build({ dbFile }).app;
  }
  return importedApp(req, res, next);
});

export default deploymentApp;
