// Novig's public price list (no key, no account) -> what an Over costs there right now, and which side the waiting money is on.
// Novig also takes a small fee from whoever takes a waiting price, before the game too: rate x P x (1 - P). At 50 cents that is 0.75 cents.
// GET https://api.novig.com/v3/public/catalog/markets. Every outcome carries its best bid only, so an Over's price is 1 minus the best Under bid.
import { nameKey } from './util.mjs';
import { feeOf } from './paper.mjs';

export const NOVIG_URL = 'https://api.novig.com/v3/public/catalog/markets';
// The "_PROTECTED" versions are a different bet (they pay differently), so they are left out on purpose.
export const NOVIG_STAT = { POINTS: 'PTS', REBOUNDS: 'REB', ASSISTS: 'AST', THREE_POINTERS_MADE: '3PM', POINTS_ASSISTS: 'P+A', POINTS_REBOUNDS: 'P+R', POINTS_REBOUNDS_ASSISTS: 'PRA', REBOUNDS_ASSISTS: 'R+A' };
const num = (v) => (v == null || v === '' || !Number.isFinite(+v) ? null : +v), cent = (p) => Math.round(p * 1000) / 10;

// -> { name, s, k, bid, ask, share, rate, start, outcomeId } in cents, or null when the Over can't be bought.
// share: of the money waiting at the best price on both sides, how much (0 to 100) wants the Over.
export function parseNovig(m) {
  const s = NOVIG_STAT[m?.marketType], strike = num(m?.strike); if (!s || m.status !== 'OPEN' || strike == null || strike % 1 !== 0.5) return null;
  const tail = ` ${m.strike} ${m.marketType}`, d = String(m.description || ''); if (!d.endsWith(tail)) return null;
  const side = (w) => (m.outcomes || []).find(o => String(o.name || '').startsWith(w)), read = (o) => { const p = num(o?.bid?.price), q = num(o?.bid?.qty); return p > 0 && p < 1 && q > 0 ? { p, q } : null; }, over = read(side('Over')), under = read(side('Under'));
  if (!under) return null; const ask = cent(1 - under.p), bid = over ? cent(over.p) : 0; if (!(ask > bid) || ask < 1 || ask > 99) return null;
  const a = over ? over.p * over.q : 0, b = under.p * under.q; return { name: d.slice(0, -tail.length), s, k: strike + 0.5, bid, ask, share: Math.round(100 * a / (a + b)), rate: num(m.fee?.preGame ? m.fee.preGame.coefficient : m.fee?.coefficient) ?? 0, start: num(m.startsTs), outcomeId: side('Over').outcomeId };
}
// games: [{ id, start, home, away }] -> { gameId: { 'pid|PTS': [[k, bid, ask, share, fee rate], ...] } }
export function novigByGame(markets, base, games) {
  const who = new Map(), out = {}; Object.entries(base?.players || {}).forEach(([id, p]) => { const n = nameKey(p.n); who.set(n, who.has(n) ? null : { pid: +id, t: p.t }); });   // two players with one name: skip both
  (markets || []).forEach(m => {
    const x = parseNovig(m), w = x && who.get(nameKey(x.name)); if (!w) return;
    const g = games.find(q => (q.home === w.t || q.away === w.t) && Math.abs(Date.parse(q.start) - x.start) < 6 * 3600e3); if (!g) return;
    const key = `${w.pid}|${x.s}`, o = out[g.id] = out[g.id] || {}, rows = o[key] = o[key] || [], had = rows.findIndex(r => r[0] === x.k), row = [x.k, x.bid, x.ask, x.share, x.rate]; if (had < 0) rows.push(row); else if (x.ask < rows[had][2]) rows[had] = row;
  });
  Object.values(out).forEach(o => Object.values(o).forEach(r => r.sort((a, b) => a[0] - b[0]))); return out;
}
export const novigAt = (nov, pid, s, k) => { const r = nov?.[`${pid}|${s}`]?.find(x => x[0] === k); return r ? { bid: r[1], ask: r[2], share: r[3], cost: +(r[2] + feeOf(r[2], r[4] || 0)).toFixed(2) } : null; };   // cost: the price with the fee, what a play really takes
