// "Test an idea": any set of conditions, on every line of the season, at once.
import { FLAG, LAB_COLS, ROLE_BIT } from './record.mjs';
export function openLab(j) {
  const cols = {}; for (const [name, size] of LAB_COLS) { if (!j.cols[name]) { cols[name] = new Uint8Array(j.n); continue; } const s = atob(j.cols[name]), n = s.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = s.charCodeAt(i); cols[name] = size === 1 ? u : Uint16Array.from({ length: n / 2 }, (_, i) => u[2 * i] | (u[2 * i + 1] << 8)); }
  return { ...j, cols };
}
const FLAGS = { home: FLAG.home, night: FLAG.night, out: FLAG.out, back: FLAG.back, cbout: FLAG.cbout, dome: FLAG.dome, windy: FLAG.windy, his: FLAG.his, gold: FLAG.gold, big: FLAG.big };
// f: { stats:[...], pos, rank:[lo,hi], posRk, effRk, tdRk, rtRk, role: 'slot', hits:[lo,hi], ratio:[lo,hi], line:[lo,hi], total:[lo,hi], snap, fav, and any of FLAGS as true/false }
export function runIdea(L, f) {
  const c = L.cols, at = Object.fromEntries(L.stats.map((s, i) => [s, i])), st = new Set((f.stats || []).map(s => at[s])), pos = f.pos ? 'QRWT'.indexOf(f.pos) : -1, rng = [['rank', f.rank], ['posRk', f.posRk], ['effRk', f.effRk], ['tdRk', f.tdRk], ['hits', f.hits], ['ratio', f.ratio], ['rtRk', f.rtRk]].filter(x => x[1]), role = ROLE_BIT[f.role] || 0, want = Object.entries(FLAGS).filter(([k]) => f[k] != null).map(([k, bit]) => [bit, f[k]]), half = L.weeks.length / 2, t = [0, 1].map(() => ({ n: 0, hits: 0, exp: 0, v: 0, units: 0 })), recent = [], byGame = new Map();
  for (let i = 0; i < L.n; i++) {
    if (st.size && !st.has(c.stat[i])) continue; if (pos >= 0 && c.pos[i] !== pos) continue; if (role && !(c.role[i] & role)) continue; let ok = true; for (const [k, [lo, hi]] of rng) { const v = c[k][i]; if (v < lo || v > hi || v === 0) { if (k === 'hits' && v >= lo && v <= hi) continue; ok = false; break; } } if (!ok) continue;
    const fl = c.flags[i]; for (const [bit, on] of want) if (!!(fl & bit) !== on) { ok = false; break; } if (!ok) continue; const line = c.line[i] / 2, sp = (c.spread[i] - 100) / 2, tot = c.total[i] / 2;
    if (f.line && (line < f.line[0] || line > f.line[1])) continue; if (f.total && (tot < f.total[0] || tot > f.total[1])) continue; if (f.fav === 'fav' && !(sp < 0)) continue; if (f.fav === 'dog' && !(sp > 0)) continue; if (f.fav === 'close' && Math.abs(sp) > 3) continue; if (f.fav === 'big' && !(sp <= -7)) continue; if (f.snap && c.snap[i] < f.snap) continue;
    const p = c.p[i] / 1000, k = Math.floor(line) + 1, hit = c.val[i] >= k, h = t[c.wk[i] < half ? 0 : 1]; h.n++; h.exp += p; h.v += p * (1 - p); if (hit) { h.hits++; h.units += 1 / Math.min(0.99, p + 0.02) - 1; } else h.units--;
    const g = c.wk[i] * 64 + c.opp[i], d = byGame.get(g) || [0]; d[0] += (hit ? 1 : 0) - p; byGame.set(g, d); recent.push(i);
  }
  const a = { n: t[0].n + t[1].n, hits: t[0].hits + t[1].hits, exp: t[0].exp + t[1].exp, v: t[0].v + t[1].v, units: t[0].units + t[1].units };
  // Lines on one offense rise and fall together, so the error bar is measured game by game, never below plain luck.
  const g = [...byGame.values()], sd = Math.sqrt(Math.max(a.v, g.reduce((s, d) => s + d[0] ** 2, 0)));
  return { ...a, sd, groups: g.length, halves: t, z: sd > 0 ? (a.hits - a.exp) / sd : 0, last: recent.slice(-12).reverse().map(i => ({ wk: L.weeks[c.wk[i]], pid: L.pids[c.pid[i]], s: L.stats[c.stat[i]], line: c.line[i] / 2, v: c.val[i], opp: L.order?.[c.opp[i]] })) };
}
// The result in words. Kept cautious on purpose: with this many ideas to try, a few always look good by luck.
export function verdict(r) {
  if (r.n < 60) return { tone: 'mid', t: `Only ${r.n} line${r.n === 1 ? ' fits' : 's fit'}, too few to say anything. Loosen a condition.` }; const d = 100 * (r.hits - r.exp) / r.n, e = 200 * r.sd / r.n, both = r.halves.every(h => h.n >= 20 && h.hits > h.exp), none = r.halves.every(h => h.n >= 20 && h.hits < h.exp);
  if (r.z >= 3 && both) return { tone: 'soft', t: `Hit ${d.toFixed(1)} points more often than the prices implied, in both halves of the season. That is beyond normal luck, so it's worth tracking on paper. If you tried many ideas to find it, expect it to shrink.` };
  if (r.z >= 2) return { tone: 'mid', t: `Hit ${d.toFixed(1)} points more often than implied. That is at the edge of luck (±${e.toFixed(1)})${both ? '' : ', and one half of the season was below the prices'}. Don't bet on it yet.` };
  if (r.z <= -2) return { tone: 'tough', t: `Hit ${Math.abs(d).toFixed(1)} points less often than the prices implied${none ? ', in both halves' : ''}. Stay away.` };
  return { tone: 'mid', t: `No edge here. It hit ${Math.abs(d).toFixed(1)} points ${d >= 0 ? 'more' : 'less'} than implied, which is normal luck (±${e.toFixed(1)}). The prices already know this.` };
}
