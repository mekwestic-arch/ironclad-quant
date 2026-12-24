// Ironclad Quant: Kalshi's current NBA player prices for the site (run by .github/workflows/kalshi-live.yml).
// Browsers can't read Kalshi directly, so this job reads its public feed (no key) every 5 to 15 minutes while games are coming
// up and commits one small file, now.json, to the kalshi-live branch. That branch holds nothing else and never builds the site.
//   { v, at, games: { '26DEC25SASNYK': { start, q: { 'josh hart|PTS': [[15, 9, 25], ...] } } } }   [k or more, bid, ask] in cents
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { gameCode, nameKey } from './kalshi.mjs';

const API = 'https://external-api.kalshi.com/trade-api/v2', ESPN = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard';
export const SERIES = { KXNBAPTS: 'PTS', KXNBAREB: 'REB', KXNBAAST: 'AST', KXNBA3PT: '3PM', KXNBAPRA: 'PRA' };
const HORIZON_MS = 14 * 3600e3, CLOSE_MS = 3 * 3600e3, MAX_RUN_MS = +(process.env.MAX_RUN_MIN || 335) * 60e3, HEARTBEAT_MS = 14 * 60e3;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// Both sides must be quoted, no wider than 12 cents, and not a near-certainty.
export function quoteOf(m) {
  const stat = SERIES[String(m.ticker).split('-')[0]], hit = String(m.yes_sub_title || '').match(/^(.+?):\s*(\d+)\+/);
  if (!stat || !hit || m.strike_type !== 'greater' || +m.floor_strike !== +hit[2] - 0.5) return null;
  const c = (v) => (v === '' || v == null || !Number.isFinite(+v) ? null : Math.round(+v * 1000) / 10), bid = c(m.yes_bid_dollars), ask = c(m.yes_ask_dollars);
  if (!(bid > 0) || !(ask > bid) || !(ask < 100) || ask - bid > 12 || ask + bid < 6 || ask + bid > 194) return null;
  return { game: String(m.event_ticker).split('-')[1], key: `${nameKey(hit[1])}|${stat}`, row: [+hit[2], bid, ask] };
}
export function buildDoc(markets, games, now) {
  const out = { v: 1, at: new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z'), games: {} };
  games.filter(g => Date.parse(g.start) > now).sort((a, b) => a.start.localeCompare(b.start) || a.code.localeCompare(b.code)).forEach(g => { out.games[g.code] = { start: g.start, q: {} }; });
  markets.map(quoteOf).filter(Boolean).forEach(x => { const g = out.games[x.game]; if (g) (g.q[x.key] = g.q[x.key] || []).push(x.row); });
  Object.values(out.games).forEach(g => { g.q = Object.fromEntries(Object.keys(g.q).sort().map(k => [k, g.q[k].sort((a, b) => a[0] - b[0])])); });
  return out;
}
async function getJson(url) {
  for (let i = 0; i < 4; i++) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { accept: 'application/json', 'user-agent': 'ironclad-quant-live' } }); if (r.ok) return await r.json(); } catch { /* retry */ }
    await sleep(1500 * (i + 1));
  }
  throw new Error(`fetch failed: ${url}`);
}
const etDay = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t)).replaceAll('-', '');
async function upcoming(now) {
  const out = [];
  for (const d of [etDay(now), etDay(now + 24 * 3600e3)]) for (const e of (await getJson(`${ESPN}?dates=${d}`)).events || []) {
    const code = gameCode(e.name, d), s = Date.parse(e.date); if (code && e.status?.type?.state === 'pre' && s > now && s - now < 30 * 3600e3) out.push({ code, start: e.date });
  }
  return out;
}
async function markets() {
  const all = [];
  for (const t of Object.keys(SERIES)) { let cur = ''; for (let p = 0; p < 12; p++) { const j = await getJson(`${API}/markets?series_ticker=${t}&status=open&limit=1000${cur ? `&cursor=${encodeURIComponent(cur)}` : ''}`); all.push(...(j.markets || [])); cur = j.cursor; if (!cur) break; } }
  return all;
}
async function main() {
  const dir = path.resolve(process.env.LIVE_DIR || 'live'), file = path.join(dir, 'now.json'), git = (...a) => execFileSync('git', a, { cwd: dir, stdio: ['ignore', 'pipe', 'inherit'] }).toString();
  const t0 = Date.now(); let last = '', saved = 0, commits = 0, fails = 0;
  try { last = JSON.stringify(JSON.parse(fs.readFileSync(file, 'utf8')).games); } catch { /* first run */ }
  while (Date.now() - t0 < MAX_RUN_MS) {
    let wait = 15 * 60e3;
    try {
      const now = Date.now(), games = await upcoming(now), next = Math.min(...games.map(g => Date.parse(g.start)));
      if (!games.length || next - now > HORIZON_MS) { console.log(`no game within 14 hours (${games.length} listed); stopping`); if (last !== '{}' && !games.length) { fs.writeFileSync(file, JSON.stringify({ v: 1, at: new Date(now).toISOString(), games: {} })); git('add', 'now.json'); try { git('commit', '-q', '-m', 'Kalshi prices: none'); git('push', '-q', 'origin', 'HEAD:kalshi-live'); } catch { /* unchanged */ } } break; }
      const doc = buildDoc(await markets(), games, now), sig = JSON.stringify(doc.games), n = Object.values(doc.games).reduce((s, g) => s + Object.values(g.q).reduce((q, r) => q + r.length, 0), 0);
      if (!n) throw new Error('no two-sided markets came back');
      if (sig !== last || now - saved > HEARTBEAT_MS) { fs.writeFileSync(file, JSON.stringify(doc)); git('add', 'now.json'); git('commit', '-q', '-m', `Kalshi prices ${doc.at}`); git('push', '-q', 'origin', 'HEAD:kalshi-live'); last = sig; saved = now; commits++; }
      fails = 0; console.log(doc.at, 'games', games.length, 'prices', n, 'commits', commits);
      wait = next - now < CLOSE_MS ? 5 * 60e3 : 15 * 60e3;
    } catch (e) { fails++; console.log('failed:', e.message); if (fails >= 6) throw e; wait = 3 * 60e3; }
    await sleep(Math.min(wait, Math.max(0, MAX_RUN_MS - (Date.now() - t0)) + 1000));
  }
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e.message); process.exit(1); });
