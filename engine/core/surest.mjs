// The Surest list, written down on Jan 1, 2027, before its first game. The owner's goal is a pick that hits, nothing else. Of about 25 traits tried
// on this season's easier numbers, two made them hit more often than their chance in both halves, and again on three earlier seasons that had no
// part in finding them: a soft defense for that player and stat (24th to 30th), and a number he reached in at least 9 of his last 10 games.
// Together about 3 points above the chance on the earlier seasons (2,591 numbers, 4.3 times normal luck). The Likely and Matchups rules are not touched.
import { chanceAt } from './price.mjs';
import { isOut } from './espn.mjs';
import { HOLD_HOUR, MIN_MINUTES, MIN_TONIGHT, OFF } from './lists.mjs';
import { LADDER_MIN, hitsOf } from './slate.mjs';
import { etTime, sum } from './util.mjs';

// need: graded picks before the one verdict. before: this season's replay, where the rule was found, so it flatters the list: [picks, hits, expected].
export const SUREST = { since: '20270101', rank: 24, form: 0.9, games: 8, low: 0.72, high: 0.95, need: 400, z: 2, before: [338, 304, 289.7] };
// Numbers Novig sells whenever its prices for the game are in; otherwise every number with a price.
const sold = (S, p) => { const nov = S.players.get(p.pid).game.nov; return !nov || !Object.keys(nov).length ? p.rungs : (nov[`${p.pid}|${p.s}`] || []).map(r => chanceAt(p.rungs, r[0])).filter(Boolean); };
// One a player, at the number he is most likely to reach. Best chance first.
export function surest(S) {
  const best = new Map();
  S.plays.forEach(p => {
    const w = S.players.get(p.pid); if (!p.kind || !p.big || !(p.rank >= SUREST.rank) || !w || w.status || OFF.has(+p.pid) || (w.pl.u?.[0] ?? 0) < MIN_MINUTES || (w.mn?.[0] ?? MIN_TONIGHT) < MIN_TONIGHT) return;
    sold(S, p).forEach(r => { if (r.p < SUREST.low || r.p > SUREST.high || r.k < (LADDER_MIN[p.s] ?? 1) || r.k >= p.k) return; const h = hitsOf(w.pl, p.s, r.k); if (h.n < SUREST.games || h.hits < SUREST.form * h.n) return; const was = best.get(p.pid); if (!was || r.p > was.leg.p + 1e-9) best.set(p.pid, { ...p, leg: r }); });
  });
  return [...best.values()].sort((a, b) => b.leg.p - a.leg.p || a.id.localeCompare(b.id));
}
const row = (p) => [p.pid, p.s, p.leg.k, +p.leg.p.toFixed(3), p.leg.src];
// doc.surest: { game: [[player, stat, number, chance, where the chance is from], ...] }. Until 5 AM Pacific on game day it follows the prices. From then
// on a pick stays at its number until his game is over, unless he is ruled out; others can still join as lines are posted. Left alone from the tip on.
export function noteSurest(doc, S, now, open) {
  if (S.day < SUREST.since) return; const D = doc.surest = doc.surest || {}, fresh = surest(S), held = now >= etTime(S.day, HOLD_HOUR), at = new Map(S.plays.map(p => [`${p.gid}|${p.pid}|${p.s}`, p]));
  S.games.forEach(g => {
    if (!open.has(g.id)) return; const mine = fresh.filter(p => p.gid === g.id).map(row); if (!held) { D[g.id] = mine; return; }
    const kept = (D[g.id] || []).filter(r => !isOut(S.inj.get(r[0])?.status)).map(r => { const q = at.get(`${g.id}|${r[0]}|${r[1]}`), c = q && chanceAt(q.rungs, r[2]); return c ? [r[0], r[1], r[2], +c.p.toFixed(3), c.src] : r; }), have = new Set(kept.map(r => r[0]));   // a line that is gone for a moment changes nothing
    D[g.id] = [...kept, ...mine.filter(r => !have.has(r[0]))];
  });
}
// The saved rows as plays again, for the page. A pick whose line is down right now is in `off`.
export function surestShown(S, saved) {
  if (!saved) return { list: surest(S), off: [] }; const at = new Map(S.plays.map(p => [`${p.gid}|${p.pid}|${p.s}`, p])), list = [], off = [], on = new Set(S.games.map(g => g.id));
  Object.entries(saved).forEach(([gid, rows]) => { if (on.has(gid)) rows.forEach(([pid, s, k, pr, src]) => { const p = at.get(`${gid}|${pid}|${s}`); if (p) list.push({ ...p, leg: chanceAt(p.rungs, k) || { k, p: pr, src, max: 0 } }); else off.push({ gid, pid, s, k }); }); }); return { list: list.sort((a, b) => b.leg.p - a.leg.p || a.id.localeCompare(b.id)), off };
}
// One night, graded. v null = he didn't play, so it doesn't count.
export const gradeSurest = (saved, value) => Object.entries(saved || {}).flatMap(([gid, rows]) => rows.map(([pid, s, k, p]) => { const v = value(gid, pid, s); return { gid, pid, s, k, p, v, hit: v == null ? null : v >= k }; }));
// nights: [{ d, legs, likely: { n, hits } }], oldest first. One verdict, on the night it reaches its number: hits above its chances by twice normal luck,
// and a better hit rate than Likely on the same nights.
export function surestStanding(nights) {
  let n = 0, hits = 0, exp = 0, v = 0, units = 0, ln = 0, lh = 0, used = 0; for (const x of nights) { if (n >= SUREST.need) break; const g = x.legs.filter(l => l.hit != null); if (!g.length) continue; used++; n += g.length; hits += g.filter(l => l.hit).length; exp += sum(g.map(l => l.p)); v += sum(g.map(l => l.p * (1 - l.p))); units += sum(g.map(l => (l.hit ? 1 / Math.min(0.99, l.p + 0.02) - 1 : -1))); ln += x.likely.n; lh += x.likely.hits; }
  const z = v ? (hits - exp) / Math.sqrt(v) : 0; return { nights: used, n, hits, exp: +exp.toFixed(1), z: +z.toFixed(2), units: +units.toFixed(1), likely: { n: ln, hits: lh }, state: n < SUREST.need ? 'open' : z >= SUREST.z && hits / n > lh / Math.max(1, ln) ? 'passed' : 'failed', by: Object.fromEntries(nights.map(x => [x.d, x.legs.map(l => [l.pid, l.s, l.k, +l.p.toFixed(3), '', l.v, l.gid])])) };
}
