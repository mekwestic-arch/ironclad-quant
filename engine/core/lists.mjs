// The lists on the site. One play per player, softest matchups first, never more than 40% of one stat, never more than half combos
// (points + assists and the like), nothing on tiny lines.
//
// THE RULES IN THIS FILE ARE FROZEN from the games of Jan 1, 2027. On Dec 31, 2026 it turned out that 49 versions tried on the same nights had
// found no more than luck finds. A rule changes to fix a bug, or after it has beaten this one on nights that came after the idea.
// tests/engine.test.mjs holds a fingerprint of the rules.
import { chanceAll } from './slips.mjs';
import { chanceAt } from './price.mjs';
import { novigAt } from './novig.mjs';
import { isOut } from './espn.mjs';
import { KINDS, LADDER_MIN, likelyRung, scoreOf } from './slate.mjs';
import { etTime } from './util.mjs';

export const MATCH_MIN_RANK = 19, LIKELY_MIN_RANK = 15, MIN_MINUTES = 22, MIN_TONIGHT = 20;   // his recent average, and what he is expected to play tonight
const SHARE = 0.4;
// Players the owner can't rely on (from Dec 31, 2026). OFF: his own call, on no list at all. Matchups also skips everyone whose points swing as
// much as theirs from game to game (over 36% of his average; Shai is at 22%, Derrick White at 38%). A Likely number has to be one he really
// reaches: in 65% of his games this season if he is steady, 75% if his points swing that much, at a chance of 74% or better (base.mjs, "sure"). Both need 8 games to go by; before that nothing is held against him.
export const SURE_FROM = '20270101', OFF = new Set([3078576, 4432639]), MAX_SWING = 0.36, SURE_LOW = 0.74, STEADY_NEED = 0.65, STREAKY_NEED = 0.75;   // Derrick White, Jabari Smith Jr.
const sure = (S) => String(S.day) >= SURE_FROM;
const steady = (S, p) => !sure(S) || (S.players.get(p.pid)?.pl.swing ?? 0) < MAX_SWING;
export const onLists = (S, p) => !sure(S) || (!OFF.has(+p.pid) && steady(S, p));   // for the longer list of soft matchups too
const reached = (S, p, k) => { const v = S.players.get(p.pid)?.pl.sure?.[p.s]; return !sure(S) || v == null || k <= v; };
const ok = (S, p) => { const w = S.players.get(p.pid); return w && !(sure(S) && OFF.has(+p.pid)) && !w.status && (w.pl.u?.[0] ?? 0) >= MIN_MINUTES && (w.mn?.[0] ?? MIN_TONIGHT) >= MIN_TONIGHT; };

function mixed(cands, n, S, { perTeam = 2 } = {}) {        // cands: best first; takes turns so no stat, team or game takes over
  const out = [], stat = {}, team = {}, game = {}, used = new Set(), half = Math.ceil(n / 2), isCombo = (s) => s.includes('+') || s === 'PRA'; let combos = 0; const games = new Set(cands.map(c => c.gid)).size || 1, cap = Math.max(2, Math.ceil(n * SHARE)), perGame = Math.max(3, Math.ceil(1.6 * n / games));
  for (const c of cands) { if (out.length >= n) break; const t = S.players.get(c.pid).team; if (used.has(c.pid) || (stat[c.s] || 0) >= cap || (isCombo(c.s) && combos >= half) || (team[t] || 0) >= perTeam + (games <= 3 ? 1 : 0) || (game[c.gid] || 0) >= perGame) continue; out.push(c); used.add(c.pid); stat[c.s] = (stat[c.s] || 0) + 1; if (isCombo(c.s)) combos++; team[t] = (team[t] || 0) + 1; game[c.gid] = (game[c.gid] || 0) + 1; }
  return out;
}
const sizeFor = (S, per, lo, hi) => Math.max(lo, Math.min(hi, Math.round(per * new Set(S.plays.map(p => p.gid)).size)));

// Best matchups: his kinds of plays against defenses that are soft for that exact player.
export function matchups(S, n = sizeFor(S, 1.6, 6, 15)) {
  const base = S.plays.filter(p => p.kind && p.big && p.z != null && ok(S, p) && steady(S, p)), rank = (min) => base.filter(p => p.rank >= min).sort((a, b) => scoreOf(b) - scoreOf(a) || a.id.localeCompare(b.id));
  const shown = (a) => [...a].sort((x, y) => y.rank - x.rank || scoreOf(y) - scoreOf(x) || x.id.localeCompare(y.id)), first = mixed(rank(MATCH_MIN_RANK), n, S); if (first.length >= Math.min(6, n)) return shown(first);
  const have = new Set(first.map(p => p.pid)); return shown([...first, ...mixed(rank(14).filter(p => !have.has(p.pid)), Math.min(6, n) - first.length, S)]);   // a one- or two-game night can lack soft spots
}
// Likely legs: the same idea with a number he usually clears.
// From Dec 28 on the number itself is one Novig sells at that moment, whenever Novig's prices for the game are in. Its steps are often not
// Kalshi's or DraftKings'. Without Novig's prices the list works as before.
export const NOVIG_FROM = '20261228';
const sold = (S, p, from = NOVIG_FROM) => { const nov = S.players.get(p.pid).game.nov; return String(S.day) < from || !nov || !Object.keys(nov).length ? p : { ...p, rungs: (nov[`${p.pid}|${p.s}`] || []).map(r => chanceAt(p.rungs, r[0])).filter(Boolean) }; };
// From Dec 29 on the Likely list is settled in the morning. A pick that has been shown keeps its place, its stat and its number until his game
// is over, so what you saw is what gets graded. Only a player who is ruled out or doubtful, or whose line has been gone
// for 45 minutes (a game that is called off counts), gives up his place; the next best takes the free spot. A questionable player stays and is marked. Games that have begun never take spots from the others.
export const HOLD_FROM = '20261229', HOLD_HOUR = 8;            // 8 AM Eastern, 5 AM Pacific, summer and winter
export function likely(S, n = sizeFor(S, 1.6, 6, 15)) { return S.hold?.d === S.day ? heldPicks(S, S.hold).sort((a, b) => b.leg.p - a.leg.p) : freshLikely(S, n); }
const heldPicks = (S, hold) => { const at = new Map(S.plays.map(p => [`${p.gid}|${p.pid}|${p.s}`, p])); return hold.picks.map(([gid, pid, s, k]) => { const p = at.get(`${gid}|${pid}|${s}`), leg = p && chanceAt(p.rungs, k); return leg ? { ...p, leg } : null; }).filter(Boolean); };
// open: the games that haven't begun. Returns the list to keep: { d, at, games, picks: [[game, player, stat, number], ...] }.
export function holdLikely(was, S, now, open) {
  const old = was?.d === S.day ? was : null, d = S.day; if (d < HOLD_FROM || (!old && now < etTime(d, HOLD_HOUR))) return null;
  const lined = [...new Set(S.plays.map(p => p.gid))], size = sizeFor(S, 1.6, 6, 15), only = (ids) => ({ ...S, hold: null, plays: S.plays.filter(p => open.has(p.gid) && ids.has(p.gid)) }), h = old ? { ...old, games: [...old.games], picks: [...old.picks], gone: { ...old.gone } } : { gone: {}, d, at: new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z'), games: [], picks: [] };
  const add = (list, max) => { const team = {}; heldPicks(S, h).forEach(p => { const t = S.players.get(p.pid).team; team[t] = (team[t] || 0) + 1; }); for (const p of list) { if (max <= 0) break; const t = S.players.get(p.pid).team; if (h.picks.some(x => x[1] === p.pid) || (team[t] || 0) >= 3) continue; h.picks.push([p.gid, p.pid, p.s, p.leg.k]); team[t] = (team[t] || 0) + 1; max--; } };
  const fresh = lined.filter(g => !h.games.includes(g) && open.has(g)), first = !h.games.length; if (fresh.length) { add(freshLikely(only(new Set(fresh)), size), first ? size : Math.max(1, Math.round(size * fresh.length / lined.length))); h.games.push(...fresh); }   // a game whose lines come later brings its own share
  const here = new Set(heldPicks(S, h).map(p => p.pid)), on = new Set(S.games.map(g => g.id)); let taken = 0; h.picks.forEach(([gid, pid]) => { if (here.has(pid) || (on.has(gid) && !open.has(gid))) { delete h.gone[pid]; taken++; return; } h.gone[pid] = h.gone[pid] || now; const hurt = isOut(S.inj.get(pid)?.status); if (!hurt && now - h.gone[pid] < 45 * 60e3) taken++; });
  const free = size - taken; if (free > 0) add(freshLikely(only(new Set(lined)), size + h.picks.length), free); return h;
}
// Price is part of the pick (also from Jan 1): a number Novig asks more than 2 cents over the chance for, fee included, gives way to his next one
// down that is fairly priced, and a player with only dear numbers comes after everyone else. Among the rest every cent counts a little, the
// matchup still counts most. Chosen on cost alone, never on results: 1.6% given up per leg instead of 2.0% on the first six nights with Novig's prices.
export const DEAR = 2, PER_CENT = 0.3, USUAL = 2, FAR = 5;   // USUAL: what a leg costs over its chance on an ordinary day, in cents
// Only a number Kalshi sells itself can prove a bargain. Where the chance comes from DraftKings or is worked out between two prices, a cheap
// Novig price mostly means that chance is too high (those "bargains" hit 4 to 8 points under it on six nights), so it counts as an ordinary
// price, unless Novig asks far more.
const over = (S, p, r) => { const q = r && novigAt(S.players.get(p.pid).game.nov, p.pid, p.s, r.k); if (!q) return USUAL; const v = q.cost - 100 * r.p; return r.src === 'kal' || v > FAR ? v : USUAL; }, dear = (S, p, r) => over(S, p, r) > DEAR;   // cents over the chance
function reachable(S, p) { if (!sure(S)) return likelyRung(p); const rungs = p.rungs.filter(r => reached(S, p, r.k)); return likelyRung({ ...p, rungs: rungs.filter(r => !dear(S, p, r)) }, SURE_LOW) || likelyRung({ ...p, rungs }, SURE_LOW); }
function freshLikely(S, n) {
  const rate = (x) => scoreOf(x.p) + (x.r.src === 'kal' ? 0.03 : 0) - (sure(S) ? PER_CENT * Math.max(-1, over(S, x.p, x.r)) : 0);
  const c = S.plays.filter(p => p.kind && p.big && p.z != null && p.rank >= LIKELY_MIN_RANK && ok(S, p) && !(S.players.get(p.pid).def?.tough && p.s !== 'REB' && p.s !== 'AST')).map(p => ({ p, r: reachable(S, sold(S, p)) })).filter(x => x.r).sort((a, b) => (sure(S) ? dear(S, a.p, a.r) - dear(S, b.p, b.r) : 0) || rate(b) - rate(a) || a.p.id.localeCompare(b.p.id));   // small nod to legs Kalshi really sells
  return mixed(c.map(x => ({ ...x.p, leg: x.r })), n, S).sort((a, b) => b.leg.p - a.leg.p);
}
// Long shots: big nights that good matchups make a little less unlikely. He has to have done it this season.
export const LONG_FROM = '20261229';                          // long shots follow the same rule a day later
export function longShots(S, n = 8) {
  const c = S.plays.filter(p => ['PTS', 'REB', 'AST', '3PM', 'P+A', 'P+R', 'PRA'].includes(p.s) && p.z != null && p.rank >= MATCH_MIN_RANK && ok(S, p)).flatMap(p => { const top = S.players.get(p.pid).pl.top?.[p.s] || [], r = sold(S, p, LONG_FROM).rungs.filter(q => q.p >= 0.05 && q.p <= 0.2 && top.some(v => v >= q.k)).sort((a, b) => a.k - b.k)[0]; return r ? [{ ...p, leg: r, did: top.filter(v => v >= r.k).length }] : []; });
  return mixed(c.sort((a, b) => scoreOf(b) - scoreOf(a) || a.id.localeCompare(b.id)), n, S, { perTeam: 1 }).sort((a, b) => b.leg.p - a.leg.p);
}

// The Matchups list the other version would have made: the trained one while the formula runs the site, and the other way round after.
export function otherMatchups(S, trained) { return S.plays.some(p => p.zt != null) ? matchups({ ...S, plays: S.plays.map(p => ({ ...p, z: trained ? p.zf : p.zt ?? p.zf })) }) : null; }

export const legOf = (p) => { const r = p.leg || p; return { id: `${p.gid}|${p.pid}|${p.s}|${r.k}`, gid: p.gid, pid: p.pid, s: p.s, k: r.k, p: r.p, src: r.src, max: r.max }; };
// Ready-made slips. Every leg comes from the two lists above, all from different games when the night allows it.
export function readySlips(S, { lk = likely(S), mt = matchups(S) } = {}) {
  const out = [];
  const byScore = [...mt].sort((a, b) => scoreOf(b) - scoreOf(a)), pick = (list, n) => { const legs = [], used = new Set(), pid = new Set(); const spread = new Set(list.map(p => p.gid)).size >= n; for (const relax of [false, true]) for (const p of list) { if (legs.length >= n) break; if (pid.has(p.pid) || (used.has(p.gid) && !(relax && !spread))) continue; legs.push(legOf(p)); used.add(p.gid); pid.add(p.pid); } return legs.length === n ? legs : null; };
  const strong = [...lk].sort((a, b) => b.leg.p - a.leg.p), add = (key, name, note, legs) => { if (legs) out.push({ key, name, note, legs, p: chanceAll(legs, S) }); };
  add('ladder', 'Daily ladder', 'Two or three likely legs. Together, about a coin flip.', doubleUp(strong, S));
  add('four', 'Likely four', 'Four likely legs.', pick(strong, 4));
  add('match', 'Matchup three', 'Three soft matchups at their main lines.', pick(byScore, 3));
  return out;
}
// Two or three likely legs that together hit about half the time, so a fair payout is about double. Best matchups win ties.
function doubleUp(list, S) {
  const c = list.slice(0, 12), games = new Set(c.map(p => p.gid)).size, ok = (a) => new Set(a.map(p => p.pid)).size === a.length && (games < a.length || new Set(a.map(p => p.gid)).size === a.length); let best = null;
  const look = (a) => { if (!ok(a)) return; const p = a.reduce((s, x) => s * x.leg.p, 1), v = -Math.max(0, Math.abs(p - 0.5) - 0.04) * 40 + a.reduce((s, x) => s + scoreOf(x), 0) / a.length; if (!best || v > best.v + 1e-9) best = { v, a, p }; };
  for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) { look([c[i], c[j]]); for (let k = j + 1; k < c.length; k++) look([c[i], c[j], c[k]]); }
  return best && best.p > 0.36 ? best.a.map(legOf) : null;
}
export { KINDS, LADDER_MIN };
