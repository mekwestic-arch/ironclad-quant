// Two versions of every number run side by side: the formula's and the trained one. Both are written down at every kickoff and measured
// against what then happened. The trained one takes over only by these rules, set on Dec 25, 2026, before its first game counted.
//   the number: 3 weeks and 1,500 lines, closer in 6 weeks out of 10, and closer overall by 2.5 times normal luck. If it is behind over
//               its last 4 weeks it steps back and starts again. (Tried on this season: it passes after 3 to 7 weeks; by luck alone 3 in 100.)
//   the lists:  looked at once per 100 graded picks. Its own Matchups list has to beat the site's by 2.5 times normal luck.
import { B, statOf } from './box.mjs';
import { meanFor } from './live.mjs';
import { spreadOf } from './slate.mjs';

export const RULE = { weeks: 3, lines: 1500, share: 0.6, z: 2.5, back: 4, picks: 100 }, SINCE = Date.parse('2026-12-26T12:00Z');
// What it showed before it started counting, for the page: it learned from 2020 to 2025, then was tried on this season's first 15 weeks.
// Share of the way from a player's recent average to the price at kickoff.
export const BEFORE = { weeks: 15, better: 15, formula: 10, trained: 50 };

// One week: [games, each [lines, miss of the formula, of the trained number, then on the lines that had a price: miss of his usual, of the
// formula, of the trained number, of the price]] (squared misses, in the usual spread of that stat)
export function measure(games, box) {
  return Object.entries(games || {}).map(([gid, g]) => { const t = [0, 0, 0, 0, 0, 0, 0]; (g.tr || []).forEach(([pid, s, k, p, u, f, x]) => { const r = box.get(`${gid}|${pid}`); if (!r) return; const pos = r[B.pos], sd = spreadOf(s, pos, u), v = statOf(r, s), e = (q) => ((v - q) / sd) ** 2; t[0]++; t[1] += e(f); t[2] += e(x); const m = p != null && p > 0.05 && p < 0.95 ? meanFor(s, pos, k, p) : null; if (m != null) [u, f, x, m].forEach((q, i) => { t[3 + i] += e(q); }); }); return t.map((v, i) => (i ? +v.toFixed(2) : v)); }).filter(t => t[0] > 0);
}
const sum = (a) => a.reduce((s, v) => s + v, 0);
// weeks: [{ wk, num: [[n, formula, trained, usual, formula, trained, price], ...], own: { n, hits, exp }, alt: { n, hits, exp } }] -> where it stands
export function standing(all) {
  const weeks = (all || []).filter(x => x.num?.length).sort((a, b) => a.wk - b.wk); let on = false, from = 0, flips = [];
  const gains = weeks.map(x => x.num.map(g => g[1] - g[2])), look = (a, z) => { const g = gains.slice(a, z), f = g.flat(), v = sum(f.map(q => q * q)); return { weeks: z - a, lines: sum(weeks.slice(a, z).map(x => sum(x.num.map(q => q[0])))), better: g.filter(q => sum(q) > 0).length, z: v > 0 ? sum(f) / Math.sqrt(v) : 0 }; };
  for (let i = 1; i <= weeks.length; i++) { const t = look(from, i); if (!on && t.weeks >= RULE.weeks && t.lines >= RULE.lines && t.better >= RULE.share * t.weeks && t.z >= RULE.z) { on = true; flips.push([weeks[i - 1].wk, 1]); } else if (on && i - from >= RULE.back && sum(gains.slice(i - RULE.back, i).flat()) < 0) { on = false; from = i; flips.push([weeks[i - 1].wk, 0]); } }
  const now = look(from, weeks.length), tot = [3, 4, 5, 6].map(k => sum(weeks.map(x => sum(x.num.map(g => g[k]))))), way = (k) => (tot[0] - tot[3] > 0 ? Math.round(100 * (tot[0] - tot[k]) / (tot[0] - tot[3])) : null);
  // the lists, only looked at when another 100 picks are in
  let picks = false, a = { n: 0, hits: 0, exp: 0 }, b = { ...a }, v = 0, next = RULE.picks, pf = null; weeks.forEach(x => { const p = x.own, q = x.alt; if (!p || !q) return; [[a, p], [b, q]].forEach(([t, y]) => { t.n += y.n; t.hits += y.hits; t.exp += y.exp; }); v += (q.hits - q.exp - (p.hits - p.exp)) ** 2; if (Math.min(a.n, b.n) >= next) { const z = (b.hits - b.exp - (a.hits - a.exp)) / Math.sqrt(Math.max(v, 0.1 * a.n)); if (!picks && z >= RULE.z) { picks = true; pf = x.wk; } else if (picks && z < 0) { picks = false; pf = x.wk; } next += RULE.picks; } });
  const r1 = (t) => ({ ...t, exp: +t.exp.toFixed(1) }); return { ...now, total: weeks.length, on, since: flips.at(-1)?.[0] || null, way: { formula: way(1), trained: way(2) }, picks: { on: picks, since: pf, site: r1(a), trained: r1(b), next } };
}
