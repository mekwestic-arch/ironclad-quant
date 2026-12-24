// Team ratings as of a date: pace, offense and defense adjusted for schedule, what each position does against them next to its usual,
// and where on the floor they give up points.
import { statOf } from './espn.mjs';
import { mean } from './util.mjs';
import { before, CORE_STATS, posOf } from './season.mjs';
import { ABBRS } from './teams.mjs';

const K_RTG = 6, K_POS = 60;     // games / player-games of "average" mixed in, so three odd games don't make a rank
export const POS = ['G', 'F', 'C'];
export function ratings(S, D = null) {
  const T = {}, tg = Object.fromEntries(ABBRS.map(a => [a, before(S.byTeam.get(a), D)])), all = ABBRS.flatMap(a => tg[a]);
  if (!all.length) return null;
  const lgPoss = mean(all.map(g => 48 * g.poss / (g.S.min / 5))), lgRtg = 100 * all.reduce((s, g) => s + g.pf, 0) / all.reduce((s, g) => s + g.poss, 0);
  ABBRS.forEach(a => {
    const g = tg[a], n = g.length, poss = g.reduce((s, x) => s + x.poss, 0);
    T[a] = { n, w: g.filter(x => x.pf > x.pa).length, l: g.filter(x => x.pf < x.pa).length, pf: n ? mean(g.map(x => x.pf)) : lgRtg * lgPoss / 100, pa: n ? mean(g.map(x => x.pa)) : lgRtg * lgPoss / 100, poss,
      pace: n ? (n * mean(g.map(x => 48 * x.poss / (x.S.min / 5))) + K_RTG * lgPoss) / (n + K_RTG) : lgPoss, o: n ? 100 * g.reduce((s, x) => s + x.pf, 0) / poss : lgRtg, dd: n ? 100 * g.reduce((s, x) => s + x.pa, 0) / poss : lgRtg, last: g.at(-1)?.d || null };
  });
  // Offense and defense adjusted for who they played: a few passes until it settles.
  let off = Object.fromEntries(ABBRS.map(a => [a, lgRtg])), def = { ...off };
  for (let it = 0; it < 8; it++) {
    const no = {}, nd = {};
    ABBRS.forEach(a => { const g = tg[a], n = g.length; if (!n) { no[a] = nd[a] = lgRtg; return; } let wp = 0, od = 0, oo = 0; g.forEach(x => { wp += x.poss; od += x.poss * (def[x.o] - lgRtg); oo += x.poss * (off[x.o] - lgRtg); }); no[a] = (n * (T[a].o - od / wp) + K_RTG * lgRtg) / (n + K_RTG); nd[a] = (n * (T[a].dd - oo / wp) + K_RTG * lgRtg) / (n + K_RTG); });
    off = no; def = nd;
  }
  ABBRS.forEach(a => { T[a].off = off[a]; T[a].def = def[a]; });
  // Position defense: everything players at that spot did against this team, divided by what they usually do (known before each game).
  const lg = Object.fromEntries(POS.map(p => [p, Object.fromEntries(CORE_STATS.map(s => [s, [0, 0]]))]));
  ABBRS.forEach(a => {
    const c = Object.fromEntries(POS.map(p => [p, { n: 0, ...Object.fromEntries(CORE_STATS.map(s => [s, [0, 0]])) }]));
    for (const r of before(S.byOpp.get(a), D)) { if (!r.u || !(r.u.min >= 12)) continue; const p = posOf(S, r.pid), q = c[p]; q.n++; for (const s of CORE_STATS) { const y = statOf(r.x, s); q[s][0] += y; q[s][1] += r.u[s]; lg[p][s][0] += y; lg[p][s][1] += r.u[s]; } }
    T[a].posRaw = c;
  });
  ABBRS.forEach(a => { T[a].pos = Object.fromEntries(POS.map(p => [p, Object.fromEntries(CORE_STATS.map(s => { const c = T[a].posRaw[p], L = lg[p][s], k = L[1] > 0 ? L[0] / L[1] : 1, x = c[s][1] > 0 ? c[s][0] / c[s][1] / k : 1; return [s, { v: (c.n * x + K_POS * 1) / (c.n + K_POS), raw: x, n: c.n }]; }))])); delete T[a].posRaw; });
  // Floor zones: how many points per 100 possessions they give up from each spot, and the share of shots that go in.
  const zl = [0, 1, 2, 3, 4].map(k => { const A = all.reduce((s, g) => s + g.O.z[k * 2], 0), M = all.reduce((s, g) => s + g.O.z[k * 2 + 1], 0), P = all.reduce((s, g) => s + g.poss, 0), v = k < 3 ? 2 : 3; return { fg: A ? M / A : 0, per: 100 * M * v / P, att: 100 * A / P }; });
  ABBRS.forEach(a => { const g = tg[a], n = g.length; T[a].zone = zl.map((L, k) => { if (!n) return { per: L.per, fg: L.fg, att: L.att }; const A = g.reduce((s, x) => s + x.O.z[k * 2], 0), M = g.reduce((s, x) => s + x.O.z[k * 2 + 1], 0), v = k < 3 ? 2 : 3, w = n / (n + K_RTG); return { per: w * 100 * M * v / T[a].poss + (1 - w) * L.per, fg: w * (A ? M / A : L.fg) + (1 - w) * L.fg, att: w * 100 * A / T[a].poss + (1 - w) * L.att }; }); });
  // Ranks: 1 = toughest defense / fastest pace / best offense. 30 = softest.
  const rank = (get, set, up) => [...ABBRS].sort((x, y) => (up ? get(y) - get(x) : get(x) - get(y)) || x.localeCompare(y)).forEach((a, i) => set(a, i + 1));
  rank(a => T[a].pace, (a, r) => { T[a].paceRk = r; }, true); rank(a => T[a].off, (a, r) => { T[a].offRk = r; }, true); rank(a => T[a].def, (a, r) => { T[a].defRk = r; }, false);
  POS.forEach(p => CORE_STATS.forEach(s => rank(a => T[a].pos[p][s].v, (a, r) => { T[a].pos[p][s].rk = r; }, false)));
  zl.forEach((L, k) => rank(a => T[a].zone[k].per, (a, r) => { T[a].zone[k].rk = r; }, false));
  return { teams: T, lg: { pace: lgPoss, rtg: lgRtg, ppg: lgPoss * lgRtg / 100, zone: zl } };
}
