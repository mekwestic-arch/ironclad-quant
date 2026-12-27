// The lists on the site. One play per player, softest matchups first, never more than 40% of one stat, only a few combos and only a few
// quarterbacks, nothing on tiny lines.
import { chanceAll, rho } from './slips.mjs';
import { KINDS, LADDER_MIN, likelyRung, regular, scoreOf } from './slate.mjs';

export const MATCH_MIN_RANK = 21, LIKELY_MIN_RANK = 17;
const SHARE = 0.4, combo = (s) => s.includes('+'), ok = (S, p) => { const w = S.players.get(p.pid); return w && !w.status && regular(w.pl); };
function mixed(cands, n, S, { perTeam = 2, share = SHARE } = {}) {          // cands: best first; takes turns so no stat, team or game takes over
  const out = [], stat = {}, team = {}, game = {}, used = new Set(); let combos = 0, qbs = 0; const games = S.games.length || 1, cap = Math.max(2, Math.ceil(n * share)), perGame = Math.max(3, Math.ceil(1.6 * n / games)), few = Math.max(2, Math.ceil(n / 4));
  for (const c of cands) { if (out.length >= n) break; const w = S.players.get(c.pid), t = w.team, q = w.pl.p === 'Q'; if (used.has(c.pid) || (stat[c.s] || 0) >= cap || (combo(c.s) && combos >= few) || (q && qbs >= few) || (team[t] || 0) >= perTeam + (games <= 3 ? 1 : 0) || (game[c.gid] || 0) >= perGame) continue; out.push(c); used.add(c.pid); stat[c.s] = (stat[c.s] || 0) + 1; if (combo(c.s)) combos++; if (q) qbs++; team[t] = (team[t] || 0) + 1; game[c.gid] = (game[c.gid] || 0) + 1; }
  return out;
}
const sizeFor = (S, per, lo, hi) => Math.max(lo, Math.min(hi, Math.round(per * S.games.length)));

// Best matchups: his kinds of plays against defenses that are soft for that exact player.
export function matchups(S, n = sizeFor(S, 1.25, 6, 20)) {
  const base = S.plays.filter(p => p.kind && p.big && p.z != null && ok(S, p) && p.p >= .3 && p.p <= .7), rank = (min) => base.filter(p => p.rank >= min).sort((a, b) => scoreOf(b) - scoreOf(a) || a.id.localeCompare(b.id)), shown = (a) => [...a].sort((x, y) => y.rank - x.rank || scoreOf(y) - scoreOf(x) || x.id.localeCompare(y.id)), first = mixed(rank(MATCH_MIN_RANK), n, S); if (first.length >= Math.min(6, n)) return shown(first);
  const have = new Set(first.map(p => p.pid)); return shown([...first, ...mixed(rank(15).filter(p => !have.has(p.pid)), Math.min(6, n) - first.length, S)]);   // a short week can lack soft spots
}
// Likely legs: the same idea with a number he usually clears.
// From Week 17 on without completions: Novig sells only a quarterback's main number there, never a smaller one.
export const NO_STEPS_FROM = 202617;
export function likely(S, n = sizeFor(S, 1.25, 6, 20)) {
  const c = S.plays.filter(p => !(p.s === 'CMP' && S.wk >= NO_STEPS_FROM) && p.kind && p.z != null && p.rank >= LIKELY_MIN_RANK && ok(S, p) && (p.big || p.s === 'PTD')).map(p => ({ p, r: likelyRung(p) })).filter(x => x.r).sort((a, b) => scoreOf(b.p) + (b.r.src === 'kal' ? 0.03 : 0) - scoreOf(a.p) - (a.r.src === 'kal' ? 0.03 : 0) || a.p.id.localeCompare(b.p.id));   // small nod to legs Kalshi really sells
  return mixed(c.map(x => ({ ...x.p, leg: x.r })), n, S).sort((a, b) => b.leg.p - a.leg.p);
}
// Touchdown scorers: the likeliest ones whose opponent is soft on touchdowns to his position.
export function scorers(S, n = sizeFor(S, .75, 5, 12)) { const c = S.plays.filter(p => p.s === 'TD' && p.k === 1 && p.p >= .28 && p.rank >= LIKELY_MIN_RANK && 'RWTQ'.includes(S.players.get(p.pid)?.pl.p) && !S.players.get(p.pid).status).sort((a, b) => b.p + .004 * b.rank - a.p - .004 * a.rank || a.id.localeCompare(b.id)); return mixed(c, n, S, { share: 1 }).sort((a, b) => b.p - a.p); }
// Long shots: big days that good matchups make a little less unlikely. He has to have done it this season.
export function longShots(S, n = 8) {
  const c = S.plays.filter(p => ['PASS', 'PTD', 'RUSH', 'RECY', 'REC', 'R+R', 'TD'].includes(p.s) && p.z != null && p.rank >= MATCH_MIN_RANK && ok(S, p)).flatMap(p => { const top = S.players.get(p.pid).pl.top?.[p.s] || [], r = p.rungs.filter(q => q.p >= 0.05 && q.p <= 0.2 && top.some(v => v >= q.k)).sort((a, b) => a.k - b.k)[0]; return r ? [{ ...p, leg: r, did: top.filter(v => v >= r.k).length }] : []; });
  return mixed(c.sort((a, b) => scoreOf(b) - scoreOf(a) || a.id.localeCompare(b.id)), n, S, { perTeam: 1 }).sort((a, b) => b.leg.p - a.leg.p);
}

// The Matchups list the other version would have made: the trained one while the formula runs the site, and the other way round after.
export function otherMatchups(S, trained) { return S.plays.some(p => p.zt != null) ? matchups({ ...S, plays: S.plays.map(p => ({ ...p, z: trained ? p.zf : p.zt ?? p.zf })) }) : null; }

export const legOf = (p) => { const r = p.leg || p; return { id: `${p.gid}|${p.pid}|${p.s}|${r.k}`, gid: p.gid, pid: p.pid, s: p.s, k: r.k, p: r.p, src: r.src, max: r.max }; };
// Ready-made slips. Legs come from different games when the week allows it, except the stack, which is one game on purpose.
export function readySlips(S, { lk = likely(S), mt = matchups(S), td = scorers(S) } = {}) {
  const out = [], byScore = [...mt].sort((a, b) => scoreOf(b) - scoreOf(a)), pick = (list, n) => { const legs = [], used = new Set(), pid = new Set(); const spread = new Set(list.map(p => p.gid)).size >= n; for (const relax of [false, true]) for (const p of list) { if (legs.length >= n) break; if (pid.has(p.pid) || (used.has(p.gid) && !(relax && !spread))) continue; legs.push(legOf(p)); used.add(p.gid); pid.add(p.pid); } return legs.length === n ? legs : null; };
  const strong = [...lk].sort((a, b) => b.leg.p - a.leg.p), add = (key, name, note, legs) => { if (legs) out.push({ key, name, note, legs, p: chanceAll(legs, S) }); };
  add('ladder', 'Weekly ladder', 'Two or three likely legs. Together, about a coin flip.', doubleUp(strong));
  add('stack', 'Quarterback stack', 'A quarterback and his own receiver. When one gets there, the other usually does too.', stack(S));
  add('four', 'Likely four', 'Four likely legs.', pick(strong, 4));
  add('td', 'Touchdown two', 'Two likely scorers against defenses that give up touchdowns.', pick(td.filter(p => p.p >= .38), 2) || pick(td, 2));
  add('match', 'Matchup three', 'Three soft matchups at their main lines.', pick(byScore, 3));
  return out;
}
// Two or three likely legs that together hit about half the time, so a fair payout is about double. Best matchups win ties.
function doubleUp(list) {
  const c = list.slice(0, 12), games = new Set(c.map(p => p.gid)).size, fine = (a) => new Set(a.map(p => p.pid)).size === a.length && (games < a.length || new Set(a.map(p => p.gid)).size === a.length); let best = null;
  const look = (a) => { if (!fine(a)) return; const p = a.reduce((s, x) => s * x.leg.p, 1), v = -Math.max(0, Math.abs(p - 0.5) - 0.04) * 40 + a.reduce((s, x) => s + scoreOf(x), 0) / a.length; if (!best || v > best.v + 1e-9) best = { v, a, p }; };
  for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) { look([c[i], c[j]]); for (let k = j + 1; k < c.length; k++) look([c[i], c[j], c[k]]); }
  return best && best.p > 0.36 ? best.a.map(legOf) : null;
}
// The best quarterback and receiver from the same team, both on numbers they usually clear.
function stack(S) {
  const on = new Set(S.games.map(g => g.id)); let best = null; S.players.forEach(q => { if (q.pl.p !== 'Q' || !on.has(q.gid) || q.status || !regular(q.pl)) return; const a = q.plays.find(p => p.s === 'PASS' && p.z != null), ra = a && likelyRung(a, .62, .85); if (!ra) return; S.players.forEach(w => { if (w.team !== q.team || w.gid !== q.gid || !'WT'.includes(w.pl.p) || w.status || !regular(w.pl)) return; w.plays.filter(p => p.s === 'RECY' && p.big && p.z != null).forEach(b => { const rb = likelyRung(b, .62, .85); if (!rb) return; const v = scoreOf(a) + scoreOf(b) + (a.rank + b.rank) / 32; if (!best || v > best.v + 1e-9) best = { v, legs: [{ ...a, leg: ra }, { ...b, leg: rb }] }; }); }); });
  return best ? best.legs.map(legOf) : null;
}
export { KINDS, LADDER_MIN, rho };
