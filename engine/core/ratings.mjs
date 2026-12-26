// How good every defense is, as of a day: against each position and stat, per throw, per run and in twelve parts of the field.
// Each game is compared with what those same players usually do, or with what that offense usually does, so nobody is blamed for his schedule.
import { B, NR, O, X, statOf } from './box.mjs';
import { INSIDE, KINDS_R, RT_CPD, kindOf, zVol } from './roles.mjs';
import { before } from './season.mjs';
import { ABBRS } from './teams.mjs';
import { seasonOf, sum } from './util.mjs';

const HALF = 0.5 ** (1 / 8), CARRY = 0.35, CARRY_R = 0.6;   // a game counts half as much eight games later; last season's a third as much (routes: 60%, its routes were charted by hand)
const VS_SURE = { no1: [22, 280], slot: [15, 190], wide: [30, 380] };   // catches and yards it takes to be sure, about four games' worth
// stat, positions, how many of that stat it takes to be sure (about four games' worth)
export const ALLOW = { 'Q.PASS': ['PASS', 'Q', 900], 'Q.ATT': ['ATT', 'Q', 130], 'Q.CMP': ['CMP', 'Q', 85], 'Q.PTD': ['PTD', 'Q', 8], 'Q.INT': ['INT', 'Q', 5], 'Q.RUSH': ['RUSH', 'Q', 90], 'R.RUSH': ['RUSH', 'R', 350], 'R.CAR': ['CAR', 'R', 90], 'R.RECY': ['RECY', 'R', 156], 'R.REC': ['REC', 'R', 13.5], 'R.TD': ['TD', 'R', 2.1], 'W.RECY': ['RECY', 'W', 520], 'W.REC': ['REC', 'W', 45], 'W.TD': ['TD', 'W', 7], 'T.RECY': ['RECY', 'T', 182], 'T.REC': ['REC', 'T', 15.75], 'T.TD': ['TD', 'T', 2.45], 'A.RUSH': ['RUSH', 'QRW', 420] };
const cell = (g, side, stat, pos) => { let a = 0, e = 0; g.box.forEach(x => { if (x[B.side] !== side || !pos.includes(x[B.pos])) return; const u = g.us?.get(x[B.pid]); if (u == null) return; a += statOf(x, stat); e += u[stat] * (g.ps?.get(x[B.pid]) ?? 1); }); return [a, e]; };   // a quarterback is only expected to do his share of the game he played
// What receivers did to one defense in one game: catches on each route, and how it went for the team's top receiver, slot receivers and outside
// ones, next to their own usual. vol holds the sums behind "does this defense struggle more with the receivers who are thrown to most?"
export const VS = ['no1', 'slot', 'wide'];
function recCell(g, side) {
  const c = { route: null, vol: [0, 0, 0], y: 0, u: 0, vs: { no1: [0, 0, 0, 0], slot: [0, 0, 0, 0], wide: [0, 0, 0, 0] } }; let top = null;
  if (g.rx) { const r = new Array(NR).fill(0); let any = false; g.box.forEach(x => { const v = x[B.side] === side ? g.rx[x[B.pid]] : null; if (v) { any = true; for (let i = 0; i < NR; i++) r[i] += v[X.rc + i]; } }); if (any) c.route = r.map((v, i) => v / RT_CPD[i]); }
  g.box.forEach(x => { if (x[B.side] !== side || x[B.pos] !== 'W') return; const u = g.us?.get(x[B.pid]); if (!u) return; const sl = g.sl?.get(x[B.pid]) ?? null, a = [x[B.rec], u.REC, x[B.cyd], u.RECY], put = (k) => a.forEach((v, i) => { c.vs[k][i] += v; }); const z = zVol(u.TGT); c.vol[0] += x[B.rec] * z; c.vol[1] += u.REC * z; c.vol[2] += u.REC * z * z; c.y += x[B.rec]; c.u += u.REC; if (sl != null) put(sl >= INSIDE ? 'slot' : 'wide'); if (u.TGT >= 4 && (!top || u.TGT > top[0])) top = [u.TGT, a]; });
  if (top) top[1].forEach((v, i) => { c.vs.no1[i] += v; }); return c;
}
function prepare(S) { if (S.prepared) return; S.prepared = true; S.byPlayer.forEach((rows, pid) => rows.forEach(r => { if (r.u) (r.game.us = r.game.us || new Map()).set(pid, r.u); if (r.ps != null) (r.game.ps = r.game.ps || new Map()).set(pid, r.ps); if (r.sl != null) (r.game.sl = r.game.sl || new Map()).set(pid, r.sl); })); S.games.forEach(g => { g.cells = Object.fromEntries(Object.entries(ALLOW).map(([k, [s, p]]) => [k, [cell(g, 1, s, p), cell(g, 0, s, p)]])); g.rec = [recCell(g, 1), recCell(g, 0)]; }); }   // [against home defense, against away defense]

// Per throw and per run, adjusted for the offenses faced. One pass through the season, remembered by day.
const EFF = { ypd: [O.py, O.db, 150], pepa: [O.pe, O.db, 150], psuc: [O.ps, O.db, 150], sack: [O.sk, O.db, 150], ypc: [O.ry, O.ru, 150], repa: [O.re, O.ru, 150], rsuc: [O.rs, O.ru, 150] };
export const LEAGUE = { ypd: 6.3026, pepa: 0.0376, psuc: 0.461, sack: 0.0636, ypc: 4.1078, repa: -0.0266, rsuc: 0.4248 };   // 2019 to 2026
function effAt(S, D) {
  const key = D || 'all'; if (S.eff.has(key)) return S.eff.get(key); const d = {}, f = {}, yr = seasonOf(D || S.through), st = (m, t, y) => { const x = (m[t] = m[t] || { y, v: Object.fromEntries(Object.keys(EFF).map(k => [k, [0, 0]])) }); if (x.y !== y) { const c = CARRY ** (y - x.y); Object.values(x.v).forEach(a => { a[0] *= c; a[1] *= c; }); x.y = y; } return x.v; };
  before(S.games, D).forEach(g => { if (!g.off) return; const y = seasonOf(g.d); [0, 1].forEach(s => { const o = g.off[s], of = s ? g.away : g.home, df = s ? g.home : g.away, F = st(f, of, y), Dv = st(d, df, y); Object.entries(EFF).forEach(([k, [v, n, pr]]) => { const a = o[v] - o[n] * LEAGUE[k], usual = F[k][0] / (F[k][1] + pr), x = Dv[k], z = F[k]; x[0] = x[0] * HALF + a - o[n] * usual; x[1] = x[1] * HALF + o[n]; z[0] = z[0] * HALF + a; z[1] = z[1] * HALF + o[n]; }); }); });
  const out = (m) => Object.fromEntries(ABBRS.map(t => { const v = m[t] ? st(m, t, yr) : null; return [t, Object.fromEntries(Object.entries(EFF).map(([k, [, , pr]]) => [k, v ? v[k][0] / (v[k][1] + pr) : 0]))]; })), r = { def: out(d), off: out(f) }; S.eff.set(key, r); return r;
}
// Yards per dropback a league-average defense gives up in each part of the field, and yards per target there.
export const ZONE_YPD = [.3249, .0491, .3137, .9205, .7003, .9938, .5804, .6132, .5923, .4799, .2614, .5195], ZONE_YPT = [5.04, 3.77, 4.77, 5.9, 6.65, 5.84, 9.52, 11.27, 9.34, 11.87, 14.49, 12.31];
export const ZONE_SHARE = { W: [.046, .01, .043, .18, .099, .184, .094, .08, .096, .069, .029, .07], T: [.042, .013, .056, .193, .166, .257, .062, .072, .069, .025, .017, .029], R: [.206, .033, .208, .18, .15, .179, .012, .003, .012, .007, .001, .008] };
const rankOf = (list, t) => 1 + list.filter(x => x !== t && x < t).length;

export function ratings(S, D) {
  prepare(S); const yr = seasonOf(D || S.through), E = effAt(S, D), out = {}, lg = {};
  Object.keys(ALLOW).forEach(k => { let a = 0, e = 0; before(S.games, D).forEach(g => g.cells[k].forEach(c => { a += c[0]; e += c[1]; })); lg[k] = e > 0 ? a / e : 1; });
  const all = before(S.games, D).flatMap(g => g.rec), lv = Object.fromEntries(VS.map(k => [k, [0, 2].map(i => { const e = sum(all.map(c => c.vs[k][i + 1])); return e > 0 ? sum(all.map(c => c.vs[k][i])) / e : 1; })]));
  ABBRS.forEach(t => {
    const gs = before(S.byTeam.get(t), D), mine = gs.filter(g => seasonOf(g.d) === yr), pos = {}, wt = (g, i) => HALF ** (gs.length - 1 - i) * CARRY ** (yr - seasonOf(g.d));
    Object.entries(ALLOW).forEach(([k, [, , pr]]) => { let a = 0, e = 0, ra = 0, re = 0; gs.forEach((g, i) => { const c = g.game.cells[k][g.side], w = wt(g, i); a += w * c[0]; e += w * c[1]; if (seasonOf(g.d) === yr) { ra += c[0]; re += c[1]; } }); pos[k] = { v: Math.log((a + pr * lg[k]) / (lg[k] * (e + pr))), raw: re > 0 ? ra / re / lg[k] : 1 }; });
    const zy = new Array(12).fill(0), dy = [0, 0, 0], dc = [0, 0, 0]; let db = 0; gs.forEach((g, i) => { if (!g.def) return; const w = wt(g, i); for (let z = 0; z < 12; z++) zy[z] += w * g.def[O.y0 + z]; db += w * g.def[O.db]; if (seasonOf(g.d) === yr) for (let k = 0; k < 3; k++) { dy[k] += g.def[O.dyL + k]; dc[k] += g.def[O.dcL + k]; } });
    // receivers: catches on every route, the kinds of receiver they struggle with, and by how much more
    const ra = new Array(NR).fill(0), nv = [0, 0, 0], vs = Object.fromEntries(VS.map(k => [k, [0, 0, 0, 0, 0, 0, 0, 0]])); let re = 0, sy = 0, su = 0;
    gs.forEach((g, i) => { const c = g.game.rec[g.side], w = wt(g, i), y = yr - seasonOf(g.d), w2 = HALF ** (gs.length - 1 - i) * CARRY_R ** y; if (c.route && g.def) { for (let k = 0; k < NR; k++) ra[k] += w2 * c.route[k]; re += w2 * g.def[O.db]; } for (let k = 0; k < 3; k++) nv[k] += w * c.vol[k]; sy += w * c.y; su += w * c.u; VS.forEach(k => c.vs[k].forEach((v, j) => { vs[k][j] += w * v; if (!y) vs[k][4 + j] += v; })); });
    const L = lg['W.REC'], lev = (sy - L * su) / (L * su + 34), vol = (nv[0] - L * nv[1] - lev * L * nv[1]) / (L * nv[2] + 80), route = ra.map(v => Math.log((v + 150) / (re + 150)));
    const zone = zy.map((y, z) => Math.log((y + 170 * ZONE_YPD[z]) / ((db + 170) * ZONE_YPD[z]))), n = Math.max(1, mine.length), box = (f) => sum(mine.map(g => sum(g.game.box.filter(x => x[B.side] !== g.side).map(f)))) / n, def = (i) => sum(mine.map(g => g.def?.[i] || 0));
    out[t] = { w: mine.filter(g => g.pf > g.pa).length, l: mine.filter(g => g.pf < g.pa).length, tie: mine.filter(g => g.pf === g.pa).length, g: mine.length, pf: sum(mine.map(g => g.pf)) / n, pa: sum(mine.map(g => g.pa)) / n, pos, eff: E.def[t], off: E.off[t], zone, route, kinds: KINDS_R.map((_, k) => kindOf(route, k)), vol, vs: Object.fromEntries(VS.map(k => [k, [0, 2].map((j, q) => { const a = vs[k], l = lv[k][q], p = VS_SURE[k][q]; return { v: Math.log((a[j] + p * l) / (l * (a[j + 1] + p))), raw: a[5 + j] > 0 ? a[4 + j] / a[5 + j] / l : 1 }; })])), dir: dc.map((c, k) => [c ? dy[k] / c : 0, c]),
      per: { rtd: box(x => x[B.rtd]), ry: box(x => x[B.ryd]), ptd: box(x => x[B.ptd]), py: box(x => x[B.pyd]), int: box(x => x[B.int]), sk: box(x => x[B.sk]), ypc: def(O.ru) ? def(O.ry) / def(O.ru) : 0, pl: def(O.pl) / n, wr: box(x => (x[B.pos] === 'W' ? x[B.cyd] : 0)), te: box(x => (x[B.pos] === 'T' ? x[B.cyd] : 0)), rb: box(x => (x[B.pos] === 'R' ? x[B.cyd] : 0)) }, last: gs.at(-1)?.d || null };
  });
  const T = ABBRS.map(t => out[t]), rk = (get, up = true) => { const v = T.map(get); ABBRS.forEach((t, i) => { (out[t].rk = out[t].rk || {})[get.key] = up ? rankOf(v, v[i]) : 1 + v.filter(x => x > v[i]).length; }); }, g = (key, f, up) => { f.key = key; rk(f, up); };
  Object.keys(ALLOW).forEach(k => g(k, x => x.pos[k].v)); Object.keys(EFF).forEach(k => g(k, x => (k === 'sack' ? -x.eff[k] : x.eff[k]))); for (let z = 0; z < 12; z++) g(`z${z}`, x => x.zone[z]); for (let k = 0; k < 3; k++) g(`d${k}`, x => x.dir[k][0]); KINDS_R.forEach((_, k) => g(`k${k}`, x => x.kinds[k])); VS.forEach(k => [0, 1].forEach(q => g(`${k}${q}`, x => x.vs[k][q].v)));
  g('pa', x => x.pa); g('off', x => -(x.off.pepa * 0.6 + x.off.repa * 0.4)); g('pl', x => x.per.pl); Object.keys(T[0].per).forEach(k => g(`per.${k}`, x => (k === 'int' || k === 'sk' ? -x.per[k] : x.per[k]))); g('def', x => x.eff.pepa * 0.6 + x.eff.repa * 0.4);   // 32nd is always the softest
  return { D, yr, lg, teams: out };
}
