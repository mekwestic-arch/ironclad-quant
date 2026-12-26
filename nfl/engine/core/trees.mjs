// Learning from past games. Many small decision trees, each one correcting what the ones before it still get wrong (gradient boosting).
// Plain code, no packages, the same result every time. Used by the weekly training job; the live job only adds the trees up.
// A tree is [question, cut, yes, no, question, cut, yes, no, ...]: "is fact number <question> at or below <cut>?" A negative next step
// is a leaf: leaf 0 is -1, leaf 1 is -2, and so on; the leaf values follow in a second list.
import { rng } from './slips.mjs';

export function add(model, x) {
  let s = model.b || 0; for (const [n, v] of model.t) { let i = 0; if (n.length) do { i = x[n[4 * i]] <= n[4 * i + 1] ? n[4 * i + 2] : n[4 * i + 3]; } while (i >= 0); else i = -1; s += v[-1 - i]; } return s;
}

// X: one Float32Array per fact. y: what to learn. w: how much each row counts. from: where the sum starts (to go on from an earlier model).
export function learn(X, y, { w = null, from = null, trees = 200, rate = 0.05, leaves = 15, least = 200, calm = 20, facts = 0.6, rows = 0.7, bins = 128, seed = 1 } = {}) {
  const n = y.length, F = X.length, R = rng(seed), W = w || new Float32Array(n).fill(1), now = new Float64Array(n), cuts = [], B = []; let sw = 0, sy = 0; for (let i = 0; i < n; i++) { sw += W[i]; sy += W[i] * (y[i] - (from ? from[i] : 0)); } const b = from ? 0 : sy / sw; for (let i = 0; i < n; i++) now[i] = from ? from[i] : b;
  // every fact cut into at most `bins` groups of about the same size
  for (let f = 0; f < F; f++) {
    const step = Math.max(1, Math.floor(n / 40000)), s = []; for (let i = 0; i < n; i += step) s.push(X[f][i]); s.sort((a, c) => a - c); const c = []; const u = [...new Set(s)]; if (u.length <= bins) for (let i = 0; i + 1 < u.length; i++) c.push((u[i] + u[i + 1]) / 2); else for (let k = 1; k < bins; k++) { const v = s[Math.floor(k * s.length / bins)], t = s[Math.max(0, Math.floor(k * s.length / bins) - 1)], m = v === t ? v : (v + t) / 2; if (!c.length || m > c.at(-1)) c.push(m); }
    const cs = [...new Set(c.map(v => +v.toPrecision(6)))].sort((p, q) => p - q); c.length = 0; c.push(...cs);   // short numbers, and exactly the ones that get saved
    const g = new Uint8Array(n), x = X[f]; for (let i = 0; i < n; i++) { let lo = 0, hi = c.length; while (lo < hi) { const m = (lo + hi) >> 1; if (x[i] <= c[m]) hi = m; else lo = m + 1; } g[i] = lo; } cuts.push(c); B.push(g);
  }
  const out = [], idx = new Int32Array(n), tmp = new Int32Array(n), g = new Float64Array(n);
  for (let t = 0; t < trees; t++) {
    let m = 0; for (let i = 0; i < n; i++) { g[i] = W[i] * (y[i] - now[i]); if (R() < rows) idx[m++] = i; }
    const use = []; for (let f = 0; f < F; f++) if (cuts[f].length && R() < facts) use.push(f); if (!use.length) use.push(Math.floor(R() * F));
    const count = (a, z) => { const h = use.map(() => new Float64Array(3 * bins)); use.forEach((f, j) => { const q = B[f], k = h[j]; for (let i = a; i < z; i++) { const r = idx[i], c = 3 * q[r]; k[c] += g[r]; k[c + 1] += W[r]; k[c + 2]++; } }); return h; };
    const best = (h, G, H, N) => { let o = null; const base = G * G / (H + calm); use.forEach((f, j) => { const k = h[j], c = cuts[f].length; let a = 0, d = 0, e = 0; for (let v = 0; v < c; v++) { a += k[3 * v]; d += k[3 * v + 1]; e += k[3 * v + 2]; if (e < least) continue; if (N - e < least) break; const gain = a * a / (d + calm) + (G - a) * (G - a) / (H - d + calm) - base; if (gain > (o ? o.gain : 1e-9)) o = { gain, f, j, v, a, d, e }; } }); return o; };
    const sumOf = (a, z) => { let G = 0, H = 0; for (let i = a; i < z; i++) { G += g[idx[i]]; H += W[idx[i]]; } return [G, H]; };
    const [G0, H0] = sumOf(0, m), root = { a: 0, z: m, G: G0, H: H0, h: count(0, m) }; root.s = best(root.h, G0, H0, m); const open = [root], nodes = [];
    while (open.length < leaves) {
      let k = -1; open.forEach((l, i) => { if (l.s && (k < 0 || l.s.gain > open[k].s.gain)) k = i; }); if (k < 0) break; const l = open[k], q = B[l.s.f]; let a = l.a, e = 0; for (let i = l.a; i < l.z; i++) { const r = idx[i]; if (q[r] <= l.s.v) idx[a++] = r; else tmp[e++] = r; } for (let i = 0; i < e; i++) idx[a + i] = tmp[i];
      const L = { a: l.a, z: a, G: l.s.a, H: l.s.d }, Q = { a, z: l.z, G: l.G - l.s.a, H: l.H - l.s.d }, small = L.z - L.a <= Q.z - Q.a ? L : Q, large = small === L ? Q : L; small.h = count(small.a, small.z); large.h = l.h; use.forEach((_, j) => { const x = large.h[j], y2 = small.h[j]; for (let i = 0; i < x.length; i++) x[i] -= y2[i]; }); [L, Q].forEach(c => { c.s = best(c.h, c.G, c.H, c.z - c.a); });
      const id = nodes.length; nodes.push([l.s.f, cuts[l.s.f][l.s.v], L, Q]); if (l.up) l.up[0][l.up[1]] = id; L.up = [nodes[id], 2]; Q.up = [nodes[id], 3]; open.splice(k, 1, L, Q); l.h = null;
    }
    const v = open.map((l, i) => { if (l.up) l.up[0][l.up[1]] = -1 - i; return +(rate * l.G / (l.H + calm)).toFixed(6); }), tree = [nodes.flat(), v]; out.push(tree);
    for (let i = 0; i < n; i++) { let k = 0; if (nodes.length) do { const q = nodes[k]; k = X[q[0]][i] <= q[1] ? q[2] : q[3]; } while (k >= 0); else k = -1; now[i] += v[-1 - k]; }
  }
  return { b, t: out, now };
}
