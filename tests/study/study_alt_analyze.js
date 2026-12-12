// Analysis of window.__st2.data (see study_alt.js). Returns a compact JSON summary.
(() => {
  const S = window.__ironclad, ST = window.__st2, D = ST.data, N = ST.n;
  const MK = ['PTS', 'REB', 'AST', '3PM', 'PRA', 'P+R', 'P+A', 'R+A', 'STL', 'BLK', 'S+B'];
  const lg = (x) => { const c = Math.min(1 - 1e-6, Math.max(1e-6, x)); return Math.log(c / (1 - c)); };
  const sg = (z) => 1 / (1 + Math.exp(-z));
  const ll = (p, y) => { const c = Math.min(1 - 1e-4, Math.max(1e-4, p)); return -(y ? Math.log(c) : Math.log(1 - c)); };
  const C = new Float32Array(N);
  for (let i = 0; i < N; i++) C[i] = S.darkCheckWith(D.s[i], D.u[i], ST.cp[D.day[i]]);
  const r4 = (x) => Math.round(x * 1e4) / 1e4;
  // A. calibration by raw-survival band
  const E = [0, 0.02, 0.04, 0.07, 0.1, 0.14, 0.18, 0.22, 0.26, 0.3, 0.34, 0.38, 0.42, 0.46, 0.5, 0.54, 0.58, 0.62, 0.66, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1.0001];
  const band = (s) => { for (let b = 0; b < E.length - 1; b++) if (s >= E[b] && s < E[b + 1]) return b; return E.length - 2; };
  const B = E.slice(0, -1).map(() => ({ n: 0, s: 0, c: 0, u: 0, y: 0, lr: 0, lc: 0, lu: 0, idx: [] }));
  for (let i = 0; i < N; i++) { const b = B[band(D.s[i])]; b.n++; b.s += D.s[i]; b.c += C[i]; b.u += D.u[i]; b.y += D.y[i]; b.lr += ll(D.s[i], D.y[i]); b.lc += ll(C[i], D.y[i]); b.lu += ll(D.u[i], D.y[i]); b.idx.push(i); }
  const bestLam = (idx, logit) => {
    let best = null;
    for (let l = -0.5; l <= 1.5001; l += 0.05) {
      let t = 0;
      for (const i of idx) { const p = logit ? sg(lg(D.s[i]) + l * (lg(C[i]) - lg(D.s[i]))) : D.s[i] + l * (C[i] - D.s[i]); t += ll(p, D.y[i]); }
      if (!best || t < best.t) best = { l: Math.round(l * 100) / 100, t };
    }
    return best.l;
  };
  const bands = B.map((b, j) => b.n ? [E[j], E[j + 1] > 1 ? 1 : E[j + 1], b.n, r4(b.s / b.n), r4(b.c / b.n), r4(b.u / b.n), r4(b.y / b.n), r4(b.lr / b.n), r4(b.lc / b.n), r4(b.lu / b.n), bestLam(b.idx, false), bestLam(b.idx, true)] : null).filter(Boolean);
  // B. per market, coarse bands
  const CE = [0, 0.1, 0.3, 0.45, 0.55, 0.7, 0.9, 1.0001];
  const cb = (s) => { for (let b = 0; b < CE.length - 1; b++) if (s >= CE[b] && s < CE[b + 1]) return b; return CE.length - 2; };
  const PM = MK.map(() => CE.slice(0, -1).map(() => [0, 0, 0, 0, 0, 0]));
  for (let i = 0; i < N; i++) { const a = PM[D.mk[i]][cb(D.s[i])]; a[0]++; a[1] += D.s[i]; a[2] += C[i]; a[3] += D.y[i]; a[4] += ll(D.s[i], D.y[i]); a[5] += ll(C[i], D.y[i]); }
  const perMarket = Object.fromEntries(MK.map((m, mi) => [m, PM[mi].map(a => a[0] ? [a[0], r4(a[1] / a[0]), r4(a[2] / a[0]), r4(a[3] / a[0]), r4((a[4] - a[5]) / a[0])] : null)]));
  // C. fade grid: full check at s <= lo, none at s >= hi, smoothstep between (prob-space blend)
  const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const fadeLL = (lo, hi, sel) => { let t = 0, r = 0, n = 0; for (let i = 0; i < N; i++) { if (!sel(i)) continue; const s = D.s[i]; const lam = s >= hi ? 0 : s <= lo ? 1 : smooth((hi - s) / (hi - lo)); t += ll(s + lam * (C[i] - s), D.y[i]); r += ll(s, D.y[i]); n++; } return [r4(t / n), r4(r / n), n]; };
  const fades = [];
  for (const lo of [0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4]) for (const hi of [0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.7]) if (hi > lo) fades.push([lo, hi, ...fadeLL(lo, hi, (i) => D.s[i] < 0.7)]);
  fades.sort((a, b) => a[2] - b[2]);
  // D. near the median, by how far tonight's read sits from his usual night
  const near = [];
  for (let i = 0; i < N; i++) if (D.s[i] >= 0.35 && D.s[i] <= 0.65) near.push(i);
  near.sort((a, b) => (lg(D.s[a]) - lg(D.u[a])) - (lg(D.s[b]) - lg(D.u[b])));
  const thirds = [0, 1, 2].map(t => { const part = near.slice(Math.floor(t * near.length / 3), Math.floor((t + 1) * near.length / 3)); const m = (f) => r4(part.reduce((a, i) => a + f(i), 0) / part.length); return { n: part.length, d: m(i => lg(D.s[i]) - lg(D.u[i])), s: m(i => D.s[i]), c: m(i => C[i]), u: m(i => D.u[i]), y: m(i => D.y[i]) }; });
  // E. the check's (a, w) refitted on different regions of the raw survival, and out of sample (first half of days -> second half)
  const fitAW = (idx) => {
    let a = 0, w = 1;
    for (let it = 0; it < 30; it++) {
      let g1 = 0, g2 = 0, h11 = 1e-6, h12 = 0, h22 = 1e-6;
      for (const i of idx) { const x2 = lg(Math.min(0.998, Math.max(0.002, D.u[i]))), d = lg(Math.min(0.998, Math.max(0.002, D.s[i]))) - x2, p = sg(x2 + a + w * d), r = p - D.y[i], h = p * (1 - p); g1 += r; g2 += r * d; h11 += h; h12 += h * d; h22 += h * d * d; }
      const det = h11 * h22 - h12 * h12; if (!(det > 0)) break;
      const da = (h22 * g1 - h12 * g2) / det, dw = (h11 * g2 - h12 * g1) / det; a -= da; w -= dw;
      if (Math.abs(da) + Math.abs(dw) < 1e-7) break;
    }
    return [Math.round(a * 1000) / 1000, Math.round(w * 1000) / 1000];
  };
  const llAW = (idx, aw) => idx.reduce((t, i) => t + ll(sg(lg(Math.min(0.998, Math.max(0.002, D.u[i]))) + aw[0] + aw[1] * (lg(Math.min(0.998, Math.max(0.002, D.s[i]))) - lg(Math.min(0.998, Math.max(0.002, D.u[i]))))), D.y[i]), 0) / idx.length;
  const half = Math.floor(ST.days.length / 2);
  const regions = [[0.004, 0.04], [0.04, 0.3], [0.3, 0.45], [0.45, 0.55], [0.55, 0.7], [0.7, 0.9], [0.9, 0.995]].map(([lo, hi]) => {
    const all = [], tr = [], te = [];
    for (let i = 0; i < N; i++) if (D.s[i] >= lo && D.s[i] < hi) { all.push(i); (D.day[i] < half ? tr : te).push(i); }
    const awAll = fitAW(all), awTr = fitAW(tr);
    const rawTe = te.reduce((t, i) => t + ll(D.s[i], D.y[i]), 0) / te.length, appTe = te.reduce((t, i) => t + ll(C[i], D.y[i]), 0) / te.length;
    return { lo, hi, n: all.length, aw: awAll, test: { n: te.length, raw: r4(rawTe), appCheck: r4(appTe), refit: r4(llAW(te, awTr)), awTrain: awTr } };
  });
  return JSON.stringify({ n: N, players: ST.players, days: ST.days.length, first: ST.days[0], last: ST.days[ST.days.length - 1], cpLast: ST.cp[ST.cp.length - 1], skip: ST.skip, logs: [ST.logsFetched, ST.logsFailed],
    bandsHdr: 'lo,hi,n,raw,check,usual,happened,LLraw,LLcheck,LLusual,lamProb,lamLogit', bands, perMarketHdr: 'per coarse band [0-.1,.1-.3,.3-.45,.45-.55,.55-.7,.7-.9,.9-1]: n,raw,check,happened,LLgain', perMarket,
    fadesHdr: 'lo,hi,LLfaded,LLraw,n (rows with raw < 0.7)', fadesTop: fades.slice(0, 12), checkEverywhereBelow07: fadeLL(1, 1.0001, (i) => D.s[i] < 0.7), near: thirds, regions });
})();
