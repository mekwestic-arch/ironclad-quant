// The Unders trial, written down on Dec 31, 2026, before its first bet. The site's lists are Overs only, because that is what the owner wants.
// Replayed over four seasons, a Matchups list that could also take Unders (the same rules turned around: his kinds of plays against the toughest
// defenses) came out at -7 units on 3,883 picks, Overs only at -85 on 3,807. That is inside normal luck, and Unders cost more on Novig. So both
// lists run side by side: saved at the tip, graded at what Novig asked then, fee included. Nothing here changes a list on the site.
import { MATCH_MIN_RANK, MIN_MINUTES, MIN_TONIGHT, matchups, onLists } from './lists.mjs';
import { scoreOf } from './slate.mjs';
import { feeOf } from './paper.mjs';
import { sum } from './util.mjs';

// need: picks of the mixed list with a Novig price. z: times normal luck. before: [picks, hits, units] over four seasons, at 2 cents over the chance.
export const MIX = { since: '20270101', need: 1000, z: 2, before: { mix: [3883, 2016, -6.8], over: [3807, 1886, -84.7] } };
const SHARE = 0.4, flip = (r) => 31 - r;                       // 30th is the softest defense, 1st the toughest
export const fits = (S, p) => { const w = S.players.get(p.pid); return p.kind && p.big && p.z != null && w && onLists(S, p) && !w.status && (w.pl.u?.[0] ?? 0) >= MIN_MINUTES && (w.mn?.[0] ?? MIN_TONIGHT) >= MIN_TONIGHT; };
export function turns(cands, n, S) {                                   // the same turns as on the site's list: no stat, team or game takes over
  const out = [], stat = {}, team = {}, game = {}, used = new Set(), half = Math.ceil(n / 2), combo = (s) => s.includes('+') || s === 'PRA', games = new Set(cands.map(c => c.gid)).size || 1, cap = Math.max(2, Math.ceil(n * SHARE)), perGame = Math.max(3, Math.ceil(1.6 * n / games)); let combos = 0;
  for (const c of cands) { if (out.length >= n) break; const t = S.players.get(c.pid).team; if (used.has(c.pid) || (stat[c.s] || 0) >= cap || (combo(c.s) && combos >= half) || (team[t] || 0) >= 2 + (games <= 3 ? 1 : 0) || (game[c.gid] || 0) >= perGame) continue; out.push(c); used.add(c.pid); stat[c.s] = (stat[c.s] || 0) + 1; if (combo(c.s)) combos++; team[t] = (team[t] || 0) + 1; game[c.gid] = (game[c.gid] || 0) + 1; }
  return out;
}
// -> plays with side 'O' or 'U', strongest matchup first. unders: false gives the site's own list back (a test holds the two together).
export function mixList(S, { unders = true } = {}) {
  const n = Math.max(6, Math.min(15, Math.round(1.6 * new Set(S.plays.map(p => p.gid)).size))), all = S.plays.filter(p => fits(S, p)), size = (p) => (p.side === 'U' ? -1 : 1) * scoreOf(p);
  const pool = (min) => [...all.filter(p => p.rank >= min).map(p => ({ ...p, side: 'O' })), ...(unders ? all.filter(p => flip(p.rank) >= min).map(p => ({ ...p, side: 'U' })) : [])].sort((a, b) => size(b) - size(a) || a.id.localeCompare(b.id));
  const first = turns(pool(MATCH_MIN_RANK), n, S); if (first.length >= Math.min(6, n)) return first;
  const have = new Set(first.map(p => p.pid)); return [...first, ...turns(pool(14).filter(p => !have.has(p.pid)), Math.min(6, n) - first.length, S)];
}
// What it takes to buy a side on Novig, in cents with the fee. An Under's price is 100 minus the best waiting Over.
export function sideCost(nov, pid, s, k, side) { const r = nov?.[`${pid}|${s}`]?.find(x => x[0] === k); if (!r) return null; const c = side === 'U' ? 100 - r[1] : r[2]; return (side === 'U' ? r[1] : r[2]) > 0 && c > 0 && c < 100 ? +(c + feeOf(c, r[4] || 0)).toFixed(2) : null; }
// The rows for one game: [player, stat, number, side, chance, Novig's cost or null]
const row = (nov) => (p) => { const side = p.side || 'O', k = p.leg?.k ?? p.k, c = p.leg?.p ?? p.p; return [p.pid, p.s, k, side, +(side === 'U' ? 1 - c : c).toFixed(3), sideCost(nov, p.pid, p.s, k, side)]; };
// doc.mix: { game: { mix: rows, over: rows } }, whatever both lists were at the last reading before that game's tip. nov: game -> Novig's prices if they are fresh.
export function noteMix(doc, S, open, nov, mt = matchups(S)) { if (S.day < MIX.since) return; const list = mixList(S); doc.mix = doc.mix || {}; S.games.forEach(g => { if (!open.has(g.id) || !(g.main || []).length) return; const at = (l) => l.filter(p => p.gid === g.id).map(row(nov(g))); doc.mix[g.id] = { mix: at(list), over: at(mt) }; }); }
// One night: both lists with what happened. Left out: he didn't play, or Novig didn't sell it.
export const gradeMix = (mix, value) => { const grade = (key) => Object.entries(mix || {}).flatMap(([gid, g]) => (g[key] || []).map(([pid, s, k, side, p, cost]) => ({ gid, pid, s, k, side, p, cost, v: value(gid, pid, s) }))).filter(x => x.v != null && x.cost != null).map(x => ({ ...x, hit: side(x) })), side = (x) => (x.side === 'U' ? x.v < x.k : x.v >= x.k); return { mix: grade('mix'), over: grade('over') }; };
// nights: [{ mix, over }], oldest first -> where it stands. One verdict, on the night the mixed list reaches its number; later nights don't count any more.
export function mixStanding(nights) {
  const add = () => ({ n: 0, hits: 0, cost: 0, units: 0 }), a = add(), o = add(), u = add(); let used = 0, d2 = 0, gap = 0, own = 0, own2 = 0;
  for (const x of nights) { if (a.n >= MIX.need) break; if (!x.mix.length && !x.over.length) continue; used++;
    const put = (t, l) => l.forEach(q => { t.n++; t.hits += q.hit ? 1 : 0; t.cost += q.cost / 100; t.units += q.hit ? 100 / q.cost - 1 : -1; }), won = (l) => sum(l.map(q => (q.hit ? 1 : 0) - q.cost / 100)); put(a, x.mix); put(o, x.over); put(u, x.mix.filter(q => q.side === 'U'));
    const m = won(x.mix), d = m - won(x.over); gap += d; d2 += d * d; own += m; own2 += m * m; }
  const z = d2 > 0 ? gap / Math.sqrt(d2) : 0, pays = a.units > 0 && own2 > 0 && own / Math.sqrt(own2) >= MIX.z, r = (t) => ({ n: t.n, hits: t.hits, cost: +t.cost.toFixed(1), units: +t.units.toFixed(1) });
  return { nights: used, mix: r(a), over: r(o), under: r(u), z: +z.toFixed(2), state: a.n < MIX.need ? 'open' : z < MIX.z ? 'failed' : pays ? 'passed' : 'unpaid' };
}
