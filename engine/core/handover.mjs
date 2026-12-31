// Two versions of tonight's number run side by side: the formula's and the trained one. Both are written down at every tip and measured
// against what then happened. The trained one takes over only by these rules, set on Dec 25, 2026, before its first night counted.
//   the number: 10 nights and 3,000 lines, closer on 6 nights in 10, and closer overall by 2.5 times normal luck. If it is behind over its
//               last 14 nights it steps back and starts again. (Tried on this season: it passes after about 10 nights; by luck alone 3 in 100.)
//   the lists:  looked at once per 200 graded picks. Its own Matchups list has to beat the site's by 2.5 times normal luck.
import { statOf } from './espn.mjs';
import { lineMean } from './trained.mjs';

export const RULE = { nights: 10, lines: 3000, share: 0.6, z: 2.5, back: 14, picks: 200 }, SINCE = '20261226';
// What it showed before it started counting, for the page: it learned from the three seasons before this one, then was tried on this season's
// nights to Dec 27, 2026 (tried again on Dec 28, when it got the predicted minutes). Share of the way from his recent average to the closing line.
// formula: 27 until Dec 31, 2026, when it got the predicted minutes as well. better: against the older formula.
export const BEFORE = { nights: 53, better: 43, formula: 42, trained: 60 };

// One night: [games, each [lines, miss of his usual, of the formula, of the trained number, of the closing line]] (squared misses, next to the size of the number)
export function measure(games, box) {
  return Object.entries(games || {}).map(([gid, g]) => { const t = [0, 0, 0, 0, 0]; (g.tr || []).forEach(([pid, s, k, p, u, f, x]) => { const r = box.get(`${gid}|${pid}`); if (!r) return; const v = statOf(r, s), m = Math.max(0.3, lineMean({ s, k, p })); t[0]++; [u, f, x, m].forEach((q, i) => { t[i + 1] += (v - q) ** 2 / m; }); }); return t.map((v, i) => (i ? +v.toFixed(2) : v)); }).filter(t => t[0] > 0);
}
const sum = (a) => a.reduce((s, v) => s + v, 0);
// nights: [{ d, num: [[n, usual, formula, trained, line], ...], own: { n, hits, exp }, alt: { n, hits, exp } }], oldest first -> where it stands
export function standing(all) {
  const nights = (all || []).filter(x => x.d >= SINCE && x.num?.length).sort((a, b) => a.d.localeCompare(b.d)); let on = false, from = 0, flips = [];
  const gains = nights.map(x => x.num.map(g => g[2] - g[3])), look = (a, z) => { const g = gains.slice(a, z), f = g.flat(), v = sum(f.map(q => q * q)); return { nights: z - a, lines: sum(nights.slice(a, z).map(x => sum(x.num.map(q => q[0])))), better: g.filter(q => sum(q) > 0).length, z: v > 0 ? sum(f) / Math.sqrt(v) : 0 }; };
  for (let i = 1; i <= nights.length; i++) { const t = look(from, i); if (!on && t.nights >= RULE.nights && t.lines >= RULE.lines && t.better >= RULE.share * t.nights && t.z >= RULE.z) { on = true; flips.push([nights[i - 1].d, 1]); } else if (on && i - from >= RULE.back && sum(gains.slice(i - RULE.back, i).flat()) < 0) { on = false; from = i; flips.push([nights[i - 1].d, 0]); } }
  const now = look(from, nights.length), tot = [1, 2, 3, 4].map(k => sum(nights.map(x => sum(x.num.map(g => g[k]))))), way = (k) => (tot[0] - tot[3] > 0 ? Math.round(100 * (tot[0] - tot[k]) / (tot[0] - tot[3])) : null);
  // the lists, only looked at when another 200 picks are in
  let picks = false, a = { n: 0, hits: 0, exp: 0 }, b = { ...a }, v = 0, next = RULE.picks, pf = null; nights.forEach(x => { const p = x.own, q = x.alt; if (!p || !q) return; [[a, p], [b, q]].forEach(([t, y]) => { t.n += y.n; t.hits += y.hits; t.exp += y.exp; }); v += (q.hits - q.exp - (p.hits - p.exp)) ** 2; if (Math.min(a.n, b.n) >= next) { const z = (b.hits - b.exp - (a.hits - a.exp)) / Math.sqrt(Math.max(v, 0.1 * a.n)); if (!picks && z >= RULE.z) { picks = true; pf = x.d; } else if (picks && z < 0) { picks = false; pf = x.d; } next += RULE.picks; } });
  const r1 = (t) => ({ ...t, exp: +t.exp.toFixed(1) }); return { ...now, total: nights.length, on, since: flips.at(-1)?.[0] || null, way: { formula: way(1), trained: way(2) }, picks: { on: picks, since: pf, site: r1(a), trained: r1(b), next } };
}
