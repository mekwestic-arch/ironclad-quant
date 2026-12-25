// How much tonight's opponent (and who is missing) moves a player off his usual numbers.
// Weights fitted on 127,000 player stat lines, Oct 2023 to Dec 2026: opponent's defense, pace, defense against his position and teammates
// out all matter (t = 5 to 23). They describe how he will play. They are not a promise that the betting line is wrong.
import { ordinal } from './util.mjs';
import { teamName } from './teams.mjs';

export const W = { PTS: { pos: 0.15, def: 0.74, pace: 0.78, out: 0.112, sty: 0.3 }, REB: { pos: 0.47, def: 0.21, pace: 0.43, out: 0.101 }, AST: { pos: 0.66, def: 0.65, pace: 0.25, out: 0.125 }, '3PM': { pos: 0.5, def: 0.58, pace: 0, out: 0.104 } };
export const PARTS = { PTS: ['PTS'], REB: ['REB'], AST: ['AST'], '3PM': ['3PM'], 'P+A': ['PTS', 'AST'], 'P+R': ['PTS', 'REB'], 'R+A': ['REB', 'AST'], PRA: ['PTS', 'REB', 'AST'] };
const U = { PTS: 1, REB: 2, AST: 3, '3PM': 4 };                 // where each stat sits in player.u
const OUT_BY = { PTS: [1, 20], REB: [2, 8], AST: [3, 5], '3PM': [1, 20] };
export const SOFT = 24, GOOD = 19, TOUGH = 7;

export const usual = (pl, s) => (pl?.u ? PARTS[s]?.reduce((t, k) => t + pl.u[U[k]], 0) ?? null : null);
function liftOne(base, pl, s, opp) {
  const t = base.teams[opp], w = W[s]; if (!t) return 0;
  let v = w.pos * (t.pos[pl.p][s][0] - 1) + w.def * (t.def[0] / base.lg.rtg - 1) + w.pace * (t.pace[0] / base.lg.pace - 1);
  if (w.sty && pl.sty) v += w.sty * (pl.sty[base.order.indexOf(opp)] / 100) / Math.sqrt(Math.max(pl.u[U[s]], 4));
  return v;
}
// Share added to (or taken off) his usual by this opponent: 0.04 = 4% more than usual.
export function lift(base, pl, s, opp) { if (!pl?.u || !PARTS[s]) return null; const p = PARTS[s], tot = p.reduce((t, k) => t + pl.u[U[k]], 0); return tot > 0 ? p.reduce((t, k) => t + pl.u[U[k]] * liftOne(base, pl, k, opp), 0) / tot : null; }
// Tonight's opponent among all 30 defenses, seen from this player and stat: 1 = toughest, 30 = softest.
export function matchRank(base, pl, s, opp) { const mine = lift(base, pl, s, opp); if (mine == null) return null; let r = 1; for (const t of base.order) { if (t !== opp && lift(base, pl, s, t) < mine) r++; } return r; }
export const word = (rk) => (rk == null ? '' : rk >= 28 ? 'Very soft' : rk >= SOFT ? 'Soft' : rk >= GOOD ? 'Good' : rk <= 3 ? 'Very tough' : rk <= TOUGH ? 'Tough' : 'Average');
// Teammates ruled out who were still playing lately (someone gone for weeks is already in his usual numbers).
export function outLift(base, pid, pl, s, outs) {
  if (!pl?.u || !PARTS[s] || !outs?.length) return { v: 0, who: [] };
  const who = outs.filter(q => q !== pid && base.players[q]?.u?.[0] >= 15 && base.players[q].t === pl.t && base.players[q].rs > 0); if (!who.length) return { v: 0, who: [] };
  const p = PARTS[s], tot = p.reduce((t, k) => t + pl.u[U[k]], 0), v = tot > 0 ? p.reduce((t, k) => t + pl.u[U[k]] * W[k].out * who.reduce((a, q) => a + base.players[q].u[OUT_BY[k][0]] * base.players[q].rs, 0) / OUT_BY[k][1], 0) / tot : 0;
  return { v, who: who.sort((a, b) => base.players[b].u[1] - base.players[a].u[1]) };
}

// ---------------------------------------------------------------- who is likely to guard him
const SLOT = { G: 0, F: 1, C: 2 };
export function defenders(base, pid, pl, opp, outs = []) {
  if (!pl) return null; const gone = new Set(outs), mine = pl.u?.[1] ?? 0;
  const ahead = Object.entries(base.players).filter(([id, q]) => q.t === pl.t && +id !== pid && !gone.has(+id) && (q.u?.[1] ?? 0) > mine).length, k = 1 + SLOT[pl.p] * 4 + Math.min(ahead, 3), list = [], fresh = [];
  for (const [id, q] of Object.entries(base.players)) { if (q.t !== opp || gone.has(+id) || !(q.u?.[0] >= 15)) continue; if (q.dfn) list.push({ pid: +id, n: q.n, share: q.dfn[k], hold: q.dfn[0] }); else fresh.push({ pid: +id, n: q.n }); }
  if (list.length < 4) return null; list.sort((a, b) => b.share - a.share);
  return { top: list.slice(0, 3), tough: list[0].hold <= base.tough ? list[0] : null, fresh };
}

// ---------------------------------------------------------------- the reasons, in plain words
const SPOT = { G: 'guards', F: 'forwards', C: 'centers' }, NOUN = { PTS: 'points', REB: 'rebounds', AST: 'assists', '3PM': 'threes' };
const ZONE = ['at the rim', 'in the paint', 'from mid-range', 'from the corners', 'from deep'], MORE = { PTS: 'so there are more shots to go around', REB: 'so there are more rebounds to go around', AST: 'so more of the passing falls to him', '3PM': 'so there are more shots to go around' };
const pct = (v) => `${Math.abs(Math.round(100 * v))}%`, nthMost = (n) => (n === 1 ? 'most' : `${ordinal(n)} most`), nthFew = (n) => (n === 1 ? 'fewest' : `${ordinal(n)} fewest`);
// -> [{ k: kind, s: 1 | -1 | 0, w: weight, t: text }], strongest first
export function reasons(base, { pid, pl, stat, opp, team, outs = [], oppOuts = [], game = null, status = null, line = null }) {
  const T = base.teams[opp], out = [], The = `The ${teamName(opp)}`, the = `the ${teamName(opp)}`, parts = PARTS[stat] || []; if (!T || !pl) return out;
  const add = (k, s, w, t) => out.push({ k, s, w, t });
  parts.forEach(s => { const [, rk, raw] = T.pos[pl.p][s]; if (rk >= 22 || rk <= 8) { const up = raw >= 1; if ((rk >= 22) === up && Math.abs(raw - 1) >= 0.02) add('pos', up ? 1 : -1, 3 + Math.abs(rk - 15.5) / 15 * (0.6 + W[s].pos) * 3, up ? `${The} let ${SPOT[pl.p]} get ${pct(raw - 1)} more ${NOUN[s]} than usual (${ordinal(rk)} of 30).` : `${The} hold ${SPOT[pl.p]} to ${pct(raw - 1)} fewer ${NOUN[s]} than usual (${ordinal(rk)} of 30).`); } });
  if (parts.includes('PTS')) {
    if (pl.sty) { const rk = styleRank(base, pl, opp), pts = pl.sty[base.order.indexOf(opp)] / 100 * Math.sqrt(Math.max(pl.u[1], 4)); if (rk >= 22 && pts > 0.4) add('style', 1, 5, `Players with his style beat their usual scoring against ${the} (${ordinal(rk)} of 30).`); else if (rk <= 8 && pts < -0.4) add('style', -1, 5, `Players with his style score less than usual against ${the} (${ordinal(rk)} of 30).`); }
    if (pl.z) { const best = pl.z.map((z, k) => ({ k, share: z[0], rk: T.zone[k][3] })).filter(z => z.share >= 24 && (z.rk >= 22 || z.rk <= 6)).sort((a, b) => b.share * Math.abs(b.rk - 15.5) - a.share * Math.abs(a.rk - 15.5))[0]; if (best) add('zone', best.rk >= 22 ? 1 : -1, 3.4, `${best.share}% of his shots come ${ZONE[best.k]}, where ${the} give up the ${best.rk >= 22 ? nthMost(31 - best.rk) : nthFew(best.rk)} points.`); }
  }
  if (T.def[1] >= 25) add('def', 1, 4.2, `${The} have the ${T.def[1] === 30 ? 'worst' : `${ordinal(31 - T.def[1])} worst`} defense in the league.`); else if (T.def[1] <= 5) add('def', -1, 4.2, `${The} have the ${T.def[1] === 1 ? 'best' : `${ordinal(T.def[1])} best`} defense in the league.`);
  if (T.pace[1] <= 5) add('pace', 1, 3, `${The} play at the ${T.pace[1] === 1 ? 'fastest' : `${ordinal(T.pace[1])} fastest`} pace in the league, so everyone gets more chances.`); else if (T.pace[1] >= 27) add('pace', -1, 3, `${The} play slowly (${ordinal(T.pace[1])} in pace), so there are fewer chances.`);
  const o = outLift(base, pid, pl, stat, outs); if (o.who.length && o.v >= 0.02) { const names = o.who.slice(0, 2).map(q => base.players[q].n), w0 = (pl.wo || []).find(x => x[0] === o.who[0]), i = U[stat], more = w0 && parts.length === 1 && stat !== '3PM' && w0[1] >= 3 && w0[2 + i] > w0[7 + i] + 0.3; add('out', 1, 4 + Math.min(4, 40 * o.v), `${names.join(' and ')} ${names.length > 1 ? 'are' : 'is'} out${more ? `. He averages ${w0[2 + i]} ${NOUN[stat]} in the ${w0[1]} games ${names.length > 1 ? `without ${names[0]}` : 'without him'}` : `, ${MORE[parts[0]]}`}.`); }
  const big = oppOuts.map(q => base.players[q]).filter(q => q?.dfn && q.dfn[0] <= -3.5 && q.u?.[0] >= 22 && q.rs > 0)[0]; if (big) add('oppout', 1, 3.6, `${The} are missing ${big.n}, one of their best defenders.`);
  const d = parts.includes('PTS') ? defenders(base, pid, pl, opp, oppOuts) : null; if (d?.tough) add('defender', -1, 5.5, `Likely guarded by ${d.tough.n}. Scorers usually finish below their average against him.`);
  if (pl.wk && pl.u && pl.wk[0] - pl.avg[0] >= 4 && pl.usg?.[2] >= 2) add('min', 1, 2.6, `Playing ${Math.round(pl.wk[0])} minutes a game this week, up from ${Math.round(pl.avg[0])}.`); else if (pl.wk && pl.avg[0] - pl.wk[0] >= 5 && pl.usg?.[2] >= 2) add('min', -1, 3.2, `Down to ${Math.round(pl.wk[0])} minutes a game this week, from ${Math.round(pl.avg[0])}.`);
  if (game?.spread != null) { const sp = team === game.home ? game.spread : -game.spread; if (Math.abs(sp) >= 12) add('blow', -1, 2.4, `The ${teamName(sp < 0 ? team : opp)} are favored by ${Math.abs(sp)}. A blowout could cost him minutes.`); }
  if (game?.total && game.total >= base.lg.ppg * 2 + 9) add('total', 1, 2, `A high-scoring game is expected (total ${game.total}).`);
  if (T.last && game?.day && T.last === prevDay(game.day)) add('b2b', 1, 1.2, `${The} played last night.`);
  if (status) add('status', -1, 6, `Listed as ${status.toLowerCase()}. Make sure he's playing.`);
  if (line != null && line.n >= 8 && line.hits != null) add('form', line.hits >= 7 ? 1 : line.hits <= 3 ? -1 : 0, line.hits >= 7 || line.hits <= 3 ? 2.2 : 0.5, `He cleared this line in ${line.hits} of his last ${line.n} games.`);
  return out.sort((a, b) => b.w - a.w);
}
export function styleRank(base, pl, opp) { if (!pl?.sty) return null; const i = base.order.indexOf(opp), v = pl.sty[i]; return 1 + pl.sty.filter((x, j) => j !== i && x < v).length; }
const prevDay = (k) => new Date(Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8) - 1)).toISOString().slice(0, 10).replaceAll('-', '');
