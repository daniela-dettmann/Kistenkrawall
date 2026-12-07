// Kistenkrawall: gives the game short-lived TURN credentials from Cloudflare Realtime.
// The secret TURN key stays here (Worker secrets TURN_KEY_ID and TURN_KEY_API_TOKEN), never in the game.
// A daily limit keeps the costs safe: Cloudflare has no spending limit for TURN itself. The count of handed-out
// credentials per day is kept in a KV namespace bound as COUNTER; without it the Worker hands out nothing.
const ALLOWED = ['https://daniela-dettmann.github.io']; // where the game runs; add the AWS address later
const TTL = 2 * 3600;      // credentials stay valid for 2 hours, enough for a round
const DAILY_LIMIT = 200;   // at most this many credentials per day (UTC); after that the game plays without TURN

async function iceServers(env) {
  const r = await fetch('https://rtc.live.cloudflare.com/v1/turn/keys/' + env.TURN_KEY_ID + '/credentials/generate-ice-servers', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.TURN_KEY_API_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ttl: TTL })
  });
  if (!r.ok) throw new Error('Cloudflare antwortet mit ' + r.status);
  const data = await r.json();
  // browsers block port 53: drop those addresses, they would only time out
  return (data.iceServers || []).map(s => ({ ...s, urls: [].concat(s.urls).filter(u => !/:53(\?|$)/.test(u)) })).filter(s => s.urls.length);
}

const today = () => 'count-' + new Date().toISOString().slice(0, 10);
async function usedToday(env) { return +(await env.COUNTER.get(today())) || 0; }

export default {
  async fetch(request, env) {
    const url = new URL(request.url), origin = request.headers.get('Origin') || '';
    const cors = { 'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0], 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Vary': 'Origin', 'Cache-Control': 'no-store', 'Content-Type': 'application/json' };
    const json = (body, status) => new Response(JSON.stringify(body), { status: status || 200, headers: cors });
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (url.pathname === '/check') { // for setting up: shows whether it works, without any credentials
      if (!env.COUNTER) return json({ ok: false, error: 'KV-Speicher COUNTER fehlt (Schritt 4 der Anleitung)' }, 500);
      try { const s = await iceServers(env); return json({ ok: true, servers: s.length, today: await usedToday(env), limit: DAILY_LIMIT }); }
      catch (e) { return json({ ok: false, error: String(e.message || e) }, 500); }
    }
    if (!ALLOWED.includes(origin)) return json({ error: 'not allowed' }, 403);
    if (!env.COUNTER) return json({ error: 'turn unavailable' }, 503);
    try {
      const used = await usedToday(env);
      if (used >= DAILY_LIMIT) return json({ error: 'daily limit' }, 429);
      await env.COUNTER.put(today(), String(used + 1), { expirationTtl: 3 * 86400 });
      return json({ iceServers: await iceServers(env) });
    } catch (e) { return json({ error: 'turn unavailable' }, 502); }
  }
};
