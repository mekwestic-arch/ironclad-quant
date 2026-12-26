// "Test an idea": any set of conditions, on every line of the season, at once.
import { FLAG, LAB_COLS } from './record.mjs';
export function openLab(j) {
  const cols = {}; for (const [name, size] of LAB_COLS) { if (!j.cols[name]) { cols[name] = new Uint8Array(j.n); continue; } const s = atob(j.cols[name]), n = s.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = s.charCodeAt(i); cols[name] = size === 1 ? u : Uint16Array.from({ length: n / 2 }, (_, i) => u[2 * i] | (u[2 * i + 1] << 8)); }
  return { ...j, cols };
}
export const COMBO = { PTS: 0, REB: 1, AST: 2, '3PM': 3, 'P+A': 4, 'P+R': 5, PRA: 6 };
// f: { stats:[...], pos, rank:[lo,hi], posRk, styRk, defRk, pace:[lo,hi], home, b2b, out, tough, fav, hits:[lo,hi], ratio:[lo,hi], line:[lo,hi], min, share:[lo,hi], extra:[lo,hi] }
// share = how much of the money waiting on Novig wanted the Over at tip. Novig's prices were first saved in late December 2026, so older lines have none.
// extra = predicted minutes tonight minus his recent average.
// Does line i meet every condition? The season file and tonight's plays go through the same test.
export function filterOf(f) {
  const st = new Set((f.stats || []).map(s => COMBO[s])), pos = f.pos ? 'GFC'.indexOf(f.pos) : -1, rng = [['rank', f.rank], ['posRk', f.posRk], ['styRk', f.styRk], ['defRk', f.defRk], ['paceRk', f.pace], ['hits', f.hits], ['ratio', f.ratio]].filter(x => x[1]);
  return (c, i) => { if (st.size && !st.has(c.stat[i])) return false; if (pos >= 0 && c.pos[i] !== pos) return false; let ok = true; for (const [k, [lo, hi]] of rng) { const v = c[k][i]; if (v < lo || v > hi || (v === 0 && k === 'styRk')) { ok = false; break; } } if (!ok) return false; const fl = c.flags[i], line = c.line[i] / 2, sp = (c.spread[i] - 100) / 2; if (f.line && (line < f.line[0] || line > f.line[1])) return false; if (f.home != null && !!(fl & FLAG.home) !== f.home) return false; if (f.b2b != null && !!(fl & FLAG.b2b) !== f.b2b) return false; if (f.out != null && !!(fl & FLAG.out) !== f.out) return false; if (f.tough != null && !!(fl & FLAG.tough) !== f.tough) return false; if (f.fav === 'fav' && !(sp < 0)) return false; if (f.fav === 'dog' && !(sp > 0)) return false; if (f.fav === 'close' && Math.abs(sp) > 5) return false; if (f.fav === 'big' && !(sp <= -9)) return false; if (f.min && c.min[i] / 4 < f.min) return false; if (f.share && (!c.share[i] || c.share[i] - 1 < f.share[0] || c.share[i] - 1 > f.share[1])) return false; if (f.extra && (!c.extra[i] || (c.extra[i] - 120) / 4 < f.extra[0] || (c.extra[i] - 120) / 4 > f.extra[1])) return false; return true; };
}
export function runIdea(L, f) {
  const c = L.cols, fits = filterOf(f), half = L.days.length / 2, t = [0, 1].map(() => ({ n: 0, hits: 0, exp: 0, v: 0, units: 0 })), recent = [], byDay = new Map();
  for (let i = 0; i < L.n; i++) {
    if (!fits(c, i)) continue;
    const p = c.p[i] / 1000, k = Math.floor(c.line[i] / 2) + 1, hit = c.val[i] >= k, h = t[c.day[i] < half ? 0 : 1]; h.n++; h.exp += p; h.v += p * (1 - p); if (hit) { h.hits++; h.units += 1 / Math.min(0.99, p + 0.02) - 1; } else h.units--;
    const d = byDay.get(c.day[i]) || { day: L.days[c.day[i]], n: 0, hits: 0, exp: 0, v: 0, nov: { n: 0, hits: 0, cost: 0, units: 0 } }, ask = c.cost[i] / 100; d.n++; d.hits += hit ? 1 : 0; d.exp += p; d.v += p * (1 - p); if (ask) { d.nov.n++; d.nov.cost += ask / 100; if (hit) { d.nov.hits++; d.nov.units += 100 / ask - 1; } else d.nov.units--; } byDay.set(c.day[i], d); recent.push(i);
  }
  const a = { n: t[0].n + t[1].n, hits: t[0].hits + t[1].hits, exp: t[0].exp + t[1].exp, v: t[0].v + t[1].v, units: t[0].units + t[1].units };
  // Lines from one night (and one player) rise and fall together, so the error bar is measured by night, never below plain luck.
  const nights = [...byDay.values()].sort((x, y) => x.day.localeCompare(y.day)), sd = Math.sqrt(Math.max(a.v, nights.reduce((s, d) => s + (d.hits - d.exp) ** 2, 0)));
  return { ...a, sd, nights: nights.length, byDay: nights, halves: t, z: sd > 0 ? (a.hits - a.exp) / sd : 0, last: recent.slice(-12).reverse().map(i => ({ day: L.days[c.day[i]], pid: L.pids[c.pid[i]], s: L.stats[c.stat[i]], line: c.line[i] / 2, v: c.val[i], opp: L.order?.[c.opp[i]] })) };
}
// The result in words. Kept cautious on purpose: with this many ideas to try, a few always look good by luck.
export function verdict(r) {
  if (r.n < 60) return { tone: 'mid', t: `Only ${r.n} lines fit, too few to say anything. Loosen a condition.` }; const d = 100 * (r.hits - r.exp) / r.n, e = 200 * r.sd / r.n, both = r.halves.every(h => h.n >= 20 && h.hits > h.exp), none = r.halves.every(h => h.n >= 20 && h.hits < h.exp);
  if (r.z >= 3 && both) return { tone: 'soft', t: `Hit ${d.toFixed(1)} points more often than the prices implied, in both halves of the season. That is beyond normal luck, so it's worth tracking on paper. If you tried many ideas to find it, expect it to shrink.` };
  if (r.z >= 2) return { tone: 'mid', t: `Hit ${d.toFixed(1)} points more often than implied. That is at the edge of luck (±${e.toFixed(1)})${both ? '' : ', and one half of the season was below the prices'}. Don't bet on it yet.` };
  if (r.z <= -2) return { tone: 'tough', t: `Hit ${Math.abs(d).toFixed(1)} points less often than the prices implied${none ? ', in both halves' : ''}. Stay away.` };
  return { tone: 'mid', t: `No edge here. It hit ${Math.abs(d).toFixed(1)} points ${d >= 0 ? 'more' : 'less'} than implied, which is normal luck (±${e.toFixed(1)}). The prices already know this.` };
}
