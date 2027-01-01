// Kalshi's public NBA player markets (no key) -> prices per game and player. The live job (engine/jobs/live.mjs) does the asking; browsers can't
// read Kalshi themselves.
//   { v, at, games: { '26DEC25SASNYK': { start, q: { 'josh hart|PTS': [[15, 9, 25], ...] } } } }   [k or more, bid, ask] in cents
import { nameKey } from '../engine/core/util.mjs';

// The last three are set up at Kalshi, but on Dec 31, 2026 not one market had ever opened there. Read all the same, so they count from their first day.
export const SERIES = { KXNBAPTS: 'PTS', KXNBAREB: 'REB', KXNBAAST: 'AST', KXNBA3PT: '3PM', KXNBAPRA: 'PRA', KXNBAPA: 'P+A', KXNBAPR: 'P+R', KXNBARA: 'R+A' };
export const UNOPENED = new Set(['KXNBAPA', 'KXNBAPR', 'KXNBARA']);   // no answer for one of these must not cost us the others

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
