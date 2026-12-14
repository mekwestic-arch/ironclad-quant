// Walk-forward evaluation of full-curve calibration variants on window.__st3 (study_cal.js). Returns compact JSON.
window.__cal = (() => {
  const ST = window.__st3, D = ST.data, N = ST.n, P = ST.pit, NP = ST.np, ND = ST.days.length, NM = 11, START = 12;
  const E = [0, .01, .02, .04, .07, .1, .15, .2, .3, .4, .5, .6, .7, .8, .85, .9, .93, .96, .98, .99, 1], NB = E.length - 1;
  const binOf = (u) => { let b = 0; while (b < NB - 1 && u >= E[b + 1]) b++; return b; };
  const H = new Float64Array(ND * NM * 2 * NB), hb = (d, m, t) => ((d * NM + m) * 2 + t) * NB;
  const pitByDay = Array.from({ length: ND }, () => []), rowByDay = Array.from({ length: ND }, () => []);
  for (let j = 0; j < NP; j++) {
    const lo = P.lo[j], hi = Math.max(P.hi[j], lo), base = hb(P.day[j], P.mk[j], P.n[j] < 10 ? 1 : 0);
    pitByDay[P.day[j]].push(j);
    if (hi - lo < 1e-9) { H[base + binOf(lo)] += 1; continue; }
    for (let b = 0; b < NB; b++) { const ov = Math.min(hi, E[b + 1]) - Math.max(lo, E[b]); if (ov > 0) H[base + b] += ov / (hi - lo); }
  }
  for (let i = 0; i < N; i++) rowByDay[D.day[i]].push(i);
  const mapFrom = (cm, prior, tau, alpha) => {
    const np = prior.reduce((a, b) => a + b, 0) || 1, c = cm.map((x, b) => x + (tau > 0 ? tau * prior[b] / np : 0) + alpha * (E[b + 1] - E[b]));
    const tot = c.reduce((a, b) => a + b, 0), G = [0]; let acc = 0; for (let b = 0; b < NB; b++) { acc += c[b]; G.push(acc / tot); } G[NB] = 1; return G;
  };
  const applyG = (G, u) => { if (u <= 0) return 0; if (u >= 1) return 1; const b = binOf(u); return G[b] + (G[b + 1] - G[b]) * (u - E[b]) / (E[b + 1] - E[b]); };
  const ll = (p, y) => { const c = Math.min(1 - 1e-4, Math.max(1e-4, p)); return -(y ? Math.log(c) : Math.log(1 - c)); };
  const run = (v) => {
    const A = Array.from({ length: NM }, () => [new Float64Array(NB), new Float64Array(NB)]), dec = v.hl ? Math.pow(0.5, 1 / v.hl) : 1;
    const out = { rowsLL: 0, rowsRaw: 0, nRows: 0, tailLL: 0, tailRaw: 0, nTail: 0, ls: 0, lsRaw: 0, nLs: 0, lsThin: 0, lsThinRaw: 0, nThin: 0, mk: Array.from({ length: NM }, () => [0, 0, 0]), bands: Array.from({ length: 10 }, () => [0, 0, 0, 0]) };
    for (let d = 0; d < ND; d++) {
      if (d >= START) {
        const all = [new Float64Array(NB), new Float64Array(NB)];
        for (let m = 0; m < NM; m++) for (let t = 0; t < 2; t++) for (let b = 0; b < NB; b++) all[t][b] += A[m][t][b];
        const allBoth = all[0].map((x, b) => x + all[1][b]);
        const maps = A.map((am) => {
          if (v.identity) return [null, null];
          const normal = v.perMarket ? mapFrom(v.thin ? am[0] : am[0].map((x, b) => x + am[1][b]), v.thin ? all[0] : allBoth, v.tau, v.alpha) : mapFrom(v.thin ? all[0] : allBoth, [1], 0, v.alpha);
          const thin = !v.thin ? normal : mapFrom(all[1], v.thin && v.perMarket ? all[0] : all[0], v.tauThin, v.alpha);
          return [normal, thin];
        });
        const G = (m, n) => maps[m][n < 10 ? 1 : 0];
        for (const i of rowByDay[d]) {
          const s = D.s[i], g = G(D.mk[i], D.n[i]), sc = g ? 1 - applyG(g, 1 - s) : s, y = D.y[i];
          out.rowsLL += ll(sc, y); out.rowsRaw += ll(s, y); out.nRows++;
          if (s < 0.6) { out.tailLL += ll(sc, y); out.tailRaw += ll(s, y); out.nTail++; }
          const mk = out.mk[D.mk[i]]; mk[0] += ll(sc, y); mk[1] += ll(s, y); mk[2]++;
          const bb = Math.min(9, Math.floor(s * 10)), bnd = out.bands[bb]; bnd[0]++; bnd[1] += s; bnd[2] += sc; bnd[3] += y;
        }
        for (const j of pitByDay[d]) {
          const lo = P.lo[j], hi = Math.max(P.hi[j], lo), g = G(P.mk[j], P.n[j]);
          const pr = Math.max(1e-6, hi - lo), pc = g ? Math.max(1e-6, applyG(g, hi) - applyG(g, lo)) : pr;
          out.ls -= Math.log(pc); out.lsRaw -= Math.log(pr); out.nLs++;
          if (P.n[j] < 10) { out.lsThin -= Math.log(pc); out.lsThinRaw -= Math.log(pr); out.nThin++; }
        }
      }
      for (let m = 0; m < NM; m++) for (let t = 0; t < 2; t++) { const a = A[m][t], base = hb(d, m, t); for (let b = 0; b < NB; b++) a[b] = a[b] * dec + H[base + b]; }
    }
    const f = (x) => +x.toFixed(5);
    return { name: v.name, rows: [f(out.rowsLL / out.nRows), f(out.rowsRaw / out.nRows), out.nRows], under60: [f(out.tailLL / out.nTail), f(out.tailRaw / out.nTail)], logScore: [f(out.ls / out.nLs), f(out.lsRaw / out.nLs), out.nLs], thin: [f(out.lsThin / Math.max(1, out.nThin)), f(out.lsThinRaw / Math.max(1, out.nThin)), out.nThin],
      mk: out.mk.map(a => f((a[0] - a[1]) / Math.max(1, a[2]))), bands: out.bands.map(a => a[0] ? [a[0], +(a[1] / a[0] * 100).toFixed(1), +(a[2] / a[0] * 100).toFixed(1), +(a[3] / a[0] * 100).toFixed(1)] : null) };
  };
  const V = [
    { name: 'pooled a300', alpha: 300 },
    { name: 'market t1000 a300', perMarket: true, tau: 1000, alpha: 300 },
    { name: 'market t1000 a300 +thin', perMarket: true, tau: 1000, alpha: 300, thin: true, tauThin: 1000 },
    { name: 'market t3000 a300 +thin', perMarket: true, tau: 3000, alpha: 300, thin: true, tauThin: 1000 },
    { name: 'market t1000 a300 +thin hl20', perMarket: true, tau: 1000, alpha: 300, thin: true, tauThin: 1000, hl: 20 },
    { name: 'market t300 a100 +thin', perMarket: true, tau: 300, alpha: 100, thin: true, tauThin: 500 }
  ];
  return { days: ND, first: ST.days[0], last: ST.days[ND - 1], evalFrom: ST.days[START], nPit: NP, nRows: N, res: V.map(run) };
})();
JSON.stringify(window.__cal.res.map(r => [r.name, r.rows, r.under60, r.logScore, r.thin]))
