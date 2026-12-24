// The lists on the site. One play per player, softest matchups first, never more than 40% of one stat, nothing on tiny lines.
import { chanceAll } from './slips.mjs';
import { KINDS, LADDER_MIN, likelyRung, scoreOf } from './slate.mjs';

export const MATCH_MIN_RANK = 19, LIKELY_MIN_RANK = 15, MIN_MINUTES = 20;
const SHARE = 0.4;
const ok = (S, p) => { const w = S.players.get(p.pid); return w && !w.status && (w.pl.u?.[0] ?? 0) >= MIN_MINUTES; };

function mixed(cands, n, S, { perTeam = 2 } = {}) {        // cands: best first; takes turns so no stat, team or game takes over
  const out = [], stat = {}, team = {}, game = {}, used = new Set(), games = new Set(cands.map(c => c.gid)).size || 1, cap = Math.max(2, Math.ceil(n * SHARE)), perGame = Math.max(3, Math.ceil(1.6 * n / games));
  for (const c of cands) { if (out.length >= n) break; const t = S.players.get(c.pid).team; if (used.has(c.pid) || (stat[c.s] || 0) >= cap || (team[t] || 0) >= perTeam + (games <= 3 ? 1 : 0) || (game[c.gid] || 0) >= perGame) continue; out.push(c); used.add(c.pid); stat[c.s] = (stat[c.s] || 0) + 1; team[t] = (team[t] || 0) + 1; game[c.gid] = (game[c.gid] || 0) + 1; }
  return out;
}
const sizeFor = (S, per, lo, hi) => Math.max(lo, Math.min(hi, Math.round(per * new Set(S.plays.map(p => p.gid)).size)));

// Best matchups: his kinds of plays against defenses that are soft for that exact player.
export function matchups(S, n = sizeFor(S, 1.6, 6, 15)) {
  const base = S.plays.filter(p => p.kind && p.big && p.z != null && ok(S, p)), rank = (min) => base.filter(p => p.rank >= min).sort((a, b) => scoreOf(b) - scoreOf(a) || a.id.localeCompare(b.id));
  const first = mixed(rank(MATCH_MIN_RANK), n, S); if (first.length >= Math.min(6, n)) return first;
  const have = new Set(first.map(p => p.pid)); return [...first, ...mixed(rank(14).filter(p => !have.has(p.pid)), Math.min(6, n) - first.length, S)];   // a one- or two-game night can lack soft spots
}
// Likely legs: the same idea with a number he usually clears.
export function likely(S, n = sizeFor(S, 1.6, 6, 15)) {
  const c = S.plays.filter(p => p.kind && p.z != null && p.rank >= LIKELY_MIN_RANK && ok(S, p) && !(S.players.get(p.pid).def?.tough && p.s !== 'REB' && p.s !== 'AST')).map(p => ({ p, r: likelyRung(p) })).filter(x => x.r).sort((a, b) => scoreOf(b.p) - scoreOf(a.p) || a.p.id.localeCompare(b.p.id));
  return mixed(c.map(x => ({ ...x.p, leg: x.r })), n, S).sort((a, b) => b.leg.p - a.leg.p);
}
// Long shots: big nights that good matchups make a little less unlikely. He has to have done it this season.
export function longShots(S, n = 8) {
  const c = S.plays.filter(p => ['PTS', 'REB', 'AST', '3PM', 'P+A', 'P+R', 'PRA'].includes(p.s) && p.z != null && p.rank >= MATCH_MIN_RANK && ok(S, p)).flatMap(p => { const top = S.players.get(p.pid).pl.top?.[p.s] || [], r = p.rungs.filter(q => q.p >= 0.05 && q.p <= 0.2 && top.some(v => v >= q.k)).sort((a, b) => a.k - b.k)[0]; return r ? [{ ...p, leg: r, did: top.filter(v => v >= r.k).length }] : []; });
  return mixed(c.sort((a, b) => scoreOf(b) - scoreOf(a) || a.id.localeCompare(b.id)), n, S, { perTeam: 1 }).sort((a, b) => b.leg.p - a.leg.p);
}

export const legOf = (p) => { const r = p.leg || p; return { id: `${p.gid}|${p.pid}|${p.s}|${r.k}`, gid: p.gid, pid: p.pid, s: p.s, k: r.k, p: r.p, src: r.src, max: r.max }; };
// Ready-made slips. Every leg comes from the two lists above, all from different games when the night allows it.
export function readySlips(S, { lk = likely(S), mt = matchups(S) } = {}) {
  const out = [], games = new Set(S.plays.map(p => p.gid)).size;
  const pick = (list, n) => { const legs = [], used = new Set(), pid = new Set(); for (const relax of [false, true]) for (const p of list) { if (legs.length >= n) break; if (pid.has(p.pid) || (used.has(p.gid) && !(relax && games < n))) continue; legs.push(legOf(p)); used.add(p.gid); pid.add(p.pid); } return legs.length === n ? legs : null; };
  const strong = [...lk].sort((a, b) => b.leg.p - a.leg.p), add = (key, name, note, legs) => { if (legs) out.push({ key, name, note, legs, p: chanceAll(legs, S) }); };
  const two = pick(strong, 2), three = pick(strong, 3), p2 = two && chanceAll(two, S), p3 = three && chanceAll(three, S);
  add('ladder', 'Daily ladder', 'Aims to about double. If it hits, roll it into tomorrow.', p2 == null ? null : p3 != null && Math.abs(p3 - 0.5) < Math.abs(p2 - 0.5) ? three : two);
  add('four', 'Likely four', 'Four likely legs.', pick(strong, 4));
  add('match', 'Matchup three', 'The three softest matchups at their main lines.', pick(mt, 3));
  return out;
}
export { KINDS, LADDER_MIN };
