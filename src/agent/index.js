import { connectMcp, makeTools, newSession, onUserMessage } from './gate.js';
import { runOffline } from './offline.js';
import { runLlm } from './llm.js';
import { restaurantQuestion } from './restaurants.js';
import { cancelRequest } from './cancel.js';
import { fromHinglish } from './hinglish.js';

<<<<<<< HEAD
export function createGenie({ core, mcpUrl, db, env = process.env }) {
=======
export function createGenie({ core, mcpUrl, env = process.env }) {
>>>>>>> e7df5c68af53c9e8405e0a98681f769b30d5f7fd
  const sessions = new Map();
  const cfg = env.GENIE_LLM_API_KEY ? {
    apiKey: env.GENIE_LLM_API_KEY, baseUrl: (env.GENIE_LLM_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/$/, ''),
    model: env.GENIE_LLM_MODEL || 'openai/gpt-oss-120b',
    priceIn: Number(env.GENIE_PRICE_IN_PER_M || 0), priceOut: Number(env.GENIE_PRICE_OUT_PER_M || 0),
  } : null;
  const mode = cfg ? 'llm' : 'offline';
  const streamDelay = Number(env.STREAM_DELAY_MS ?? 8);

  const sessionFor = (user, id) => {
<<<<<<< HEAD
    const sessionId = String(id || user.id).slice(0, 120);
    const k = `${user.id}:${sessionId}`;
    if (!sessions.has(k)) {
      if (sessions.size > 500) sessions.delete(sessions.keys().next().value);
      let state;
      try { state = db?.prepare('SELECT state_json FROM genie_sessions WHERE user_id=? AND session_id=?').get(user.id, sessionId); } catch {}
      let restored;
      try { restored = state ? JSON.parse(state.state_json) : null; } catch {}
      sessions.set(k, restored && typeof restored === 'object' ? restored : newSession());
    }
    return { key: k, id: sessionId, state: sessions.get(k) };
  };

  const persistSession = (userId, sessionId, state) => {
    if (!db) return;
    db.prepare(`INSERT INTO genie_sessions (user_id, session_id, state_json, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id, session_id) DO UPDATE SET state_json=excluded.state_json, updated_at=excluded.updated_at`)
      .run(userId, sessionId, JSON.stringify(state), Date.now());
  };

  async function chat({ user, token, sessionId, message, emit, streamTokens = true }) {
    const stored = sessionFor(user, sessionId);
    const session = stored.state;
=======
    const k = `${user.id}:${id}`;
    if (!sessions.has(k)) { if (sessions.size > 500) sessions.delete(sessions.keys().next().value); sessions.set(k, newSession()); }
    return sessions.get(k);
  };

  async function chat({ user, token, sessionId, message, emit, streamTokens = true }) {
    const session = sessionFor(user, sessionId);
>>>>>>> e7df5c68af53c9e8405e0a98681f769b30d5f7fd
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
          else await say('The AI service failed partway through. Please check your cart and order status before trying again.');
        }
      }
      if (useOffline) await runOffline({ user: fresh, session, message, tools, say, core });
<<<<<<< HEAD
    } finally {
      await client.close().catch(() => {});
      try { persistSession(user.id, stored.id, session); } catch (e) { console.error('[genie-session-persist]', e.message); }
    }
=======
    } finally { await client.close().catch(() => {}); }
>>>>>>> e7df5c68af53c9e8405e0a98681f769b30d5f7fd
    stats.totalMs = Date.now() - t0;
    stats.costUsd = cfg ? (stats.tokensIn * cfg.priceIn + stats.tokensOut * cfg.priceOut) / 1e6 : 0;
    emit('stats', stats);
    return { text, stats, session };
  }

<<<<<<< HEAD
  return { chat, mode, reset: (id, userId) => {
    for (const k of [...sessions.keys()]) if (k.endsWith(`:${id}`) && (userId == null || k.startsWith(`${userId}:`))) sessions.delete(k);
    if (db && userId != null) db.prepare('DELETE FROM genie_sessions WHERE user_id=? AND session_id=?').run(userId, String(id));
  }, _sessions: sessions };
=======
  return { chat, mode, reset: (id) => { for (const k of [...sessions.keys()]) if (k.endsWith(`:${id}`)) sessions.delete(k); }, _sessions: sessions };
>>>>>>> e7df5c68af53c9e8405e0a98681f769b30d5f7fd
}
