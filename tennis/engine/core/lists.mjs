// The lists on the site. Every match is judged on its own, so a pick never changes because of what else is on that day. Set before 2027
// began, on 23,000 matches at Kalshi's real prices since June 2025. Three rules, all for tour events:
//   Underrated   our chance is 3 or more points above the price
//   Matchups     a soft opponent on this surface, 55 to 80% to win, and the facts lean his way (1 point or more)
//   Likely       80 to 97% to win, and the facts don't argue against it
// At second-tier events the facts added nothing to the price, so the only list there is likely winners against soft opponents.
import { chanceAll } from './slips.mjs';
import { SOFT } from './matchup.mjs';
export const TAG = { under: 1, match: 2, likely: 4, second: 8 }, LIST_KEYS = ['under', 'match', 'likely', 'second'];
export const LIMIT = { under: .03, match: .01, likely: 0 }, near = 1e-9;
export function tagsOf(s) {                                  // s: one side of a match from slate.mjs
  if (s.m.fz) return s.m.fz[1 + s.i] || 0;                   // it has begun: what was saved at the start stands
  if (s.k == null || s.p == null) return 0; const p = s.p, g = s.gap + near, soft = s.soft?.all ?? 0; if (s.m.lv === 1) return p >= .8 && p <= .97 && soft >= SOFT ? TAG.second : 0; if (s.m.lv < 2 || !s.f) return 0;
  return (g >= LIMIT.under && p >= .05 && p <= .97 ? TAG.under : 0) | (soft >= SOFT && p >= .55 && p < .8 && g >= LIMIT.match ? TAG.match : 0) | (p >= .8 && p <= .97 && g >= LIMIT.likely ? TAG.likely : 0);
}
const ORDER = { under: (a, b) => b.gap - a.gap || b.p - a.p, match: (a, b) => (b.soft?.all ?? 0) - (a.soft?.all ?? 0) || b.gap - a.gap, likely: (a, b) => b.p - a.p, second: (a, b) => b.p - a.p };
export const pickList = (sides, key) => sides.filter(s => tagsOf(s) & TAG[key]).sort((a, b) => ORDER[key](a, b) || a.id.localeCompare(b.id));
export const legOf = (s) => ({ id: s.id, mid: s.m.id, i: s.i, pid: s.pid, oid: s.oid, p: s.p, k: s.k, cost: s.cost, src: s.src, max: s.max });
// ---------------------------------------------------------------- ready-made slips, one leg a match
export const SLIPS = [['double', 'Daily double', 'About a coin flip that should pay about double. If it hits, roll it into the next one.'], ['four', 'Likely four', 'Four likely winners.'], ['under', 'Underrated two', 'The two players the price is furthest off on.'], ['upset', 'Upset two', 'Two underdogs who should win more often than their price says.']];
export function readySlips(sides) {
  const once = (l) => { const seen = new Set(); return l.filter(s => (seen.has(s.m.id) ? false : seen.add(s.m.id))); }, un = pickList(sides, 'under'), mt = pickList(sides, 'match'), lk = pickList(sides, 'likely'), se = pickList(sides, 'second'), out = [], add = (key, legs) => { if (!legs) return; const [, name, note] = SLIPS.find(x => x[0] === key); const l = legs.map(legOf); out.push({ key, name, note, legs: l, p: chanceAll(l) }); }, first = (l, n) => { const a = once(l).slice(0, n); return a.length === n ? a : null; };
  add('double', double(once([...un, ...mt, ...lk].filter(s => s.p >= .55).sort((a, b) => b.gap - a.gap || a.id.localeCompare(b.id))))); add('four', first([...lk, ...se], 4)); add('under', first(un, 2)); add('upset', first(un.filter(s => s.p < .5), 2)); return out;
}
// Two or three winners that together come in about half the time, with the most on their side
function double(c) { const l = c.slice(0, 16); let best = null; const look = (a) => { const p = a.reduce((s, x) => s * x.p, 1); if (p < .45 || p > .6) return; const v = a.reduce((s, x) => s + x.gap, 0) / a.length; if (!best || v > best.v + near) best = { v, a }; }; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { look([l[i], l[j]]); for (let k = j + 1; k < l.length; k++) look([l[i], l[j], l[k]]); } return best ? best.a : null; }
