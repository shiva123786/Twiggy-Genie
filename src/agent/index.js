import { connectMcp, makeTools, newSession, onUserMessage } from './gate.js';
import { runOffline } from './offline.js';
import { runLlm } from './llm.js';
import { restaurantQuestion } from './restaurants.js';
import { cancelRequest } from './cancel.js';
import { fromHinglish } from './hinglish.js';

export function createGenie({ core, mcpUrl, env = process.env }) {
  const sessions = new Map();
  const cfg = env.GENIE_LLM_API_KEY ? {
    apiKey: env.GENIE_LLM_API_KEY, baseUrl: (env.GENIE_LLM_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/$/, ''),
    model: env.GENIE_LLM_MODEL || 'openai/gpt-oss-120b',
    priceIn: Number(env.GENIE_PRICE_IN_PER_M || 0), priceOut: Number(env.GENIE_PRICE_OUT_PER_M || 0),
  } : null;
  const mode = cfg ? 'llm' : 'offline';
  const streamDelay = Number(env.STREAM_DELAY_MS ?? 8);

  const sessionFor = (user, id) => {
    const k = `${user.id}:${id}`;
    if (!sessions.has(k)) { if (sessions.size > 500) sessions.delete(sessions.keys().next().value); sessions.set(k, newSession()); }
    return sessions.get(k);
  };

  async function chat({ user, token, sessionId, message, emit, streamTokens = true }) {
    const session = sessionFor(user, sessionId);
    const stats = { toolCalls: 0, toolMs: 0, llmCalls: 0, llmMs: 0, tokensIn: 0, tokensOut: 0 };
    const t0 = Date.now();
    emit('mode', { mode, model: cfg?.model || 'rule-based' });
    if (mode === 'offline') message = fromHinglish(message);
    onUserMessage(session, fromHinglish(message)); // so "haan" also counts as yes
    const client = await connectMcp(typeof mcpUrl === 'function' ? mcpUrl() : mcpUrl, token);
    const tools = makeTools({ client, session, emit, stats });
    let text = '';
    // Offline planner produces whole replies; stream them word-group by word-group for the UI.
    const say = async (t) => {
      text = t;
      if (streamTokens) for (const part of t.match(/\S+\s*/g) || []) { emit('token', { text: part }); if (streamDelay) await new Promise((r) => setTimeout(r, streamDelay)); }
      session.history.push({ role: 'user', content: message }, { role: 'assistant', content: t });
      return t;
    };
    try {
      const fresh = core.publicUser(user.id); // always plan against the current profile
      const fact = await cancelRequest(message, core.listOrders(fresh), tools)
        || restaurantQuestion(message, fresh.city, session, core.listOpen);
      if (fact) {
        await say(fact);
        session.history?.push({ role: 'user', content: message }, { role: 'assistant', content: fact });
      }
      let useOffline = !fact && mode !== 'llm';
      if (!fact && mode === 'llm') {
        try { text = await runLlm({ user: fresh, session, message, tools, client, emit, cfg, stats, usuals: core.usuals(user) }); }
        catch (e) {
          console.error('LLM failed:', e.message);
          stats.fallback = true;
          // Replay only if nothing changed: searching and viewing are safe to repeat.
          if (!stats.changed) { useOffline = true; message = fromHinglish(message); }
          else await say(await afterFailure(e, stats, tools));
        }
      }
      if (useOffline) await runOffline({ user: fresh, session, message, tools, say, core });
    } finally { await client.close().catch(() => {}); }
    stats.totalMs = Date.now() - t0;
    stats.costUsd = cfg ? (stats.tokensIn * cfg.priceIn + stats.tokensOut * cfg.priceOut) / 1e6 : 0;
    emit('stats', stats);
    return { text, stats, session };
  }

  return { chat, mode, reset: (id) => { for (const k of [...sessions.keys()]) if (k.endsWith(`:${id}`)) sessions.delete(k); }, _sessions: sessions };
}

// The model stopped after changing something: show what is really in the cart instead of repeating the change.
async function afterFailure(e, stats, tools) {
  const why = /LLM 429/.test(e.message) ? 'The AI service hit its usage limit.' : 'The AI service stopped early.';
  if (stats.ordered) return `${why} An order was placed or cancelled just before that, so check All orders.`;
  const p = await tools.call('preview_order');
  if (!p.ok) return `${why} Please check your cart before trying again.`;
  return `${why} Your cart is ready, total **₹${p.data.total}**. Check it in Your cart, then type yes to order or tell me what to change.`;
}
