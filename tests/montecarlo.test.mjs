// Unit tests for the Monte Carlo engines (src/69f_montecarlo.js, src/69g_mc_nba.js, v3.4.3).
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const src = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', 'src', f), 'utf8');
const M = new Function([src('20_utils.js'), src('69f_montecarlo.js'), src('69g_mc_nba.js')].join('\n') +
  '\nreturn { mcRng, mcGamma, mcPoisson, mcNegBin, mcLgamma, mcAm, mcSimProp, mcBankroll, mcWorkerSource, mcBankrollPayload, mcPropInput, mcNbSize, mcErf };')();
let passed = 0;
const t = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n ', e.stack || e.message); process.exitCode = 1; } };
const near = (a, b, eps, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} vs ${b} (±${eps})`);
const moments = (f, n) => { let s = 0, s2 = 0; for (let i = 0; i < n; i++) { const v = f(); s += v; s2 += v * v; } const m = s / n; return { m, v: s2 / n - m * m }; };

// ---------------------------------------------------------------- RNG and samplers
t('seeded RNG: same seed, same stream; different seeds differ; uniform and normal moments', () => {
  const a = M.mcRng(42), b = M.mcRng(42), c = M.mcRng(43);
  const sa = Array.from({ length: 5 }, a.u), sb = Array.from({ length: 5 }, b.u), sc = Array.from({ length: 5 }, c.u);
  assert.deepEqual(sa, sb); assert.notDeepEqual(sa, sc);
  const R = M.mcRng(7);
  const u = moments(R.u, 200000); near(u.m, 0.5, 0.003); near(u.v, 1 / 12, 0.001);
  const z = moments(R.z, 200000); near(z.m, 0, 0.01); near(z.v, 1, 0.015);
});
t('log-gamma matches known values', () => {
  near(M.mcLgamma(1), 0, 1e-10); near(M.mcLgamma(5), Math.log(24), 1e-10); near(M.mcLgamma(0.5), Math.log(Math.sqrt(Math.PI)), 1e-10); near(M.mcLgamma(30), 71.257038967168, 1e-8); near(M.mcLgamma(30.5), 72.9534711841694, 1e-8);
});
t('gamma sampler: mean k, variance k (shapes below and above 1)', () => {
  const R = M.mcRng(3);
  [0.4, 2.5, 12].forEach(k => { const g = moments(() => M.mcGamma(R, k), 150000); near(g.m, k, 0.03 * k + 0.01, `k=${k}`); near(g.v, k, 0.06 * k + 0.02, `k=${k}`); });
});
t('Poisson sampler: mean = variance = λ for small and large λ (both methods), never negative', () => {
  const R = M.mcRng(5);
  [0.3, 4, 18, 32, 75].forEach(l => {
    let neg = 0; const g = moments(() => { const v = M.mcPoisson(R, l); if (v < 0 || v !== Math.floor(v)) neg++; return v; }, 150000);
    near(g.m, l, 0.02 * l + 0.01, `λ=${l}`); near(g.v, l, 0.05 * l + 0.02, `λ=${l}`); assert.equal(neg, 0);
  });
});
t('negative binomial: mean μ, variance μ + μ²/r, whole numbers ≥ 0', () => {
  const R = M.mcRng(9);
  [[6, 3], [22, 8], [1.5, 2]].forEach(([mu, r]) => {
    let bad = 0; const g = moments(() => { const v = M.mcNegBin(R, mu, r); if (v < 0 || v !== Math.floor(v)) bad++; return v; }, 150000);
    near(g.m, mu, 0.02 * mu + 0.02); near(g.v, mu + mu * mu / r, 0.06 * (mu + mu * mu / r)); assert.equal(bad, 0);
  });
});

// ---------------------------------------------------------------- A. prop simulator
const propIn = (o = {}) => ({ seed: 11, n: 10000, line: 6.5, minutes: { mean: 32, sd: 4.5, qExit: 0.015, qBlow: 0.15, qFoul: 0.05, blowMult: 0.7, maxMin: 48 },
  comps: [{ c: 'reb', rate: 0.2, r: 6 }], ...o });
t('at least 10,000 games; same seed = same result; a different seed differs a little', () => {
  const a = M.mcSimProp({ ...propIn(), n: 500 });
  assert.equal(a.n, 10000);
  assert.deepEqual(M.mcSimProp(propIn()), M.mcSimProp(propIn()));
  const b = M.mcSimProp({ ...propIn(), seed: 12 });
  assert.notEqual(a.pOver, b.pOver); near(a.pOver, b.pOver, 0.03);
});
t('minutes: average equals the model\'s, capped at 48, never negative, with a real left tail', () => {
  const r = M.mcSimProp(propIn());
  near(r.minutes.mean, 32, 0.4);
  assert.ok(r.minutes.pct.p10 >= 0 && r.minutes.pct.p90 <= 48);
  // A plain normal with this spread puts ~1.6% of games under 70% of his minutes; the tails make it several times that.
  const plain = M.mcSimProp(propIn({ minutes: { ...propIn().minutes, qExit: 0, qBlow: 0, qFoul: 0 } }));
  assert.ok(plain.minutes.pBelow70 < 0.025, plain.minutes.pBelow70);
  assert.ok(r.minutes.pBelow70 > 3 * plain.minutes.pBelow70 && r.minutes.pBelow70 > 0.05, r.minutes.pBelow70);
  assert.ok(r.minutes.pct.p10 < plain.minutes.pct.p10 - 1, `${r.minutes.pct.p10} vs ${plain.minutes.pct.p10}`);
  near(r.minutes.tails.blowout, 0.15 * 0.985, 0.012); near(r.minutes.tails.exit, 0.015, 0.004);
  const bench = M.mcSimProp(propIn({ minutes: { ...propIn().minutes, mean: 14, blowMult: 1.25 } }));
  near(bench.minutes.mean, 14, 0.25);
});
t('production: the average is minutes × rate, counts are whole and never negative, percentiles ordered', () => {
  const r = M.mcSimProp(propIn());
  near(r.mean, 0.2 * 32, 0.12);
  const q = r.pct; assert.ok(q.p10 <= q.p25 && q.p25 <= q.p50 && q.p50 <= q.p75 && q.p75 <= q.p90); assert.ok(q.p10 >= 0);
  Object.values(q).forEach(v => assert.equal(v, Math.floor(v)));
  near(r.pOver + r.pUnder + r.pPush, 1, 1e-12); assert.equal(r.pPush, 0);   // half-point line
});
t('fair odds: decimal and American both sides, pushes refunded on a whole-number line', () => {
  const r = M.mcSimProp(propIn());
  near(r.fair.over.dec, 1 / r.pOver, 1e-9); near(r.fair.under.dec, 1 / r.pUnder, 1e-9);
  assert.equal(r.fair.over.am, M.mcAm(r.fair.over.dec));
  assert.equal(M.mcAm(2.5), '+150'); assert.equal(M.mcAm(1.5), '-200'); assert.equal(M.mcAm(2), '+100');
  const w = M.mcSimProp(propIn({ line: 6 }));
  assert.ok(w.pPush > 0.05);
  near(w.fair.over.dec, 1 + w.pUnder / w.pOver, 1e-9);        // EV 0: pO × (d − 1) = pU
  near(w.pOver * (w.fair.over.dec - 1) - w.pUnder, 0, 1e-12);
});
t('combos sum the stats of the same simulated game (shared minutes make them move together)', () => {
  const combo = M.mcSimProp(propIn({ line: 30.5, comps: [{ c: 'pts', rate: 0.6, r: 8 }, { c: 'reb', rate: 0.2, r: 6 }, { c: 'ast', rate: 0.15, r: 5 }] }));
  near(combo.mean, 0.95 * 32, 0.4);
  // Variance with shared minutes exceeds the sum of the stats' own variances at fixed minutes.
  const fixed = (mu, r) => mu + mu * mu / r;
  assert.ok(combo.sd ** 2 > fixed(19.2, 8) + fixed(6.4, 6) + fixed(4.8, 5));
});
t('NB size from a game log: Poisson-like logs get a large size, spread-out logs a small one; too few games use the default', () => {
  const R = M.mcRng(1);
  const pois = Array.from({ length: 30 }, () => { const m = 30 + 4 * R.z(); return { min: m, reb: M.mcPoisson(R, 0.2 * m) }; });
  const wide = Array.from({ length: 30 }, () => { const m = 30 + 4 * R.z(); return { min: m, reb: M.mcNegBin(R, 0.2 * m, 2) }; });
  for (let s = 1; s <= 5; s++) {
    const R2 = M.mcRng(s);
    const p2 = Array.from({ length: 30 }, () => { const m = 30 + 4 * R2.z(); return { min: m, reb: M.mcPoisson(R2, 0.2 * m) }; });
    const w2 = Array.from({ length: 30 }, () => { const m = 30 + 4 * R2.z(); return { min: m, reb: M.mcNegBin(R2, 0.2 * m, 2) }; });
    assert.ok(M.mcNbSize(p2, 'reb', 0.2) > 9, `seed ${s}`); assert.ok(M.mcNbSize(w2, 'reb', 0.2) < 5, `seed ${s}`);
  }
  assert.equal(M.mcNbSize(pois.slice(0, 5), 'reb', 0.2), 7);
});
t('prop input from the model: rates scaled to the final projection, blowout chance from the spread', () => {
  const games = Array.from({ length: 20 }, (_, i) => ({ min: 30 + (i % 5), pts: 18, reb: 6, ast: 4, pf: 2 }));
  const ev = { id: 'x', player: 'A', market: 'P+R', line: 25.5, date: '20261217', proj: 26, spread: -12, profile: { games, pfPerGame: 3 },
    build: { source: 'espn', minutes: 32, compRows: [{ c: 'pts', rate: 0.55, factor: 1.02, proj: 18 }, { c: 'reb', rate: 0.19, factor: 0.98, proj: 6 }] } };
  const p = M.mcPropInput(ev);
  near(p.comps.reduce((a, c) => a + c.rate * 32, 0), 26 * (0.55 * 1.02 + 0.19 * 0.98) * 32 / 24, 1e-6);
  const close = M.mcPropInput({ ...ev, spread: 0 });
  assert.ok(p.minutes.qBlow > close.minutes.qBlow);
  near(close.minutes.qBlow, 2 * (1 - 0.5 * (1 + M.mcErf(18 / 12.5 / Math.SQRT2))), 1e-9);
  assert.equal(p.minutes.blowMult, 0.7); assert.ok(p.minutes.qFoul > 0.02);
  assert.equal(p.seed, M.mcPropInput(ev).seed);
  assert.equal(M.mcPropInput({ ...ev, build: { ...ev.build, source: 'manual' } }), null);
});

// ---------------------------------------------------------------- B. bankroll simulator
const flatBets = (n, p, dec, seed, pc) => { const R = M.mcRng(seed); return Array.from({ length: n }, () => { const w = R.u() < p; return { stake: 1, frac: 0.01, r: w ? dec - 1 : -1, pc: pc ?? p, dec, push: false }; }); };
t('bootstrap: final-profit range centers on the actual profit; equity curves at ~100 points, ordered by percentile', () => {
  const items = flatBets(800, 0.53, 1.91, 4);
  const actual = items.reduce((a, b) => a + b.stake * b.r, 0);
  const R = M.mcBankroll({ seed: 1, n: 10000, tracks: [{ id: 'flat', label: 'Flat', mode: 'add', items }] }).tracks[0];
  assert.equal(R.runs, 10000); near(R.actualProfit, actual, 1e-9);
  near(R.final.mean, actual, 0.05 * Math.abs(actual) + 1.5);
  const sd = Math.sqrt(items.reduce((a, b) => a + (b.r - actual / 800) ** 2, 0));     // bootstrap SD of a sum
  near(R.final.p95 - R.final.p5, 2 * 1.645 * sd, 0.08 * sd * 3.3);
  assert.equal(R.curves.x.length, 100); assert.equal(R.curves.x[99], 800);
  for (let j = 0; j < 100; j++) assert.ok(R.curves.p5[j] <= R.curves.p25[j] && R.curves.p25[j] <= R.curves.p50[j] && R.curves.p50[j] <= R.curves.p75[j] && R.curves.p75[j] <= R.curves.p95[j]);
  near(R.curves.p50[99] - 100, R.final.p50, 0.5);
});
t('shuffling never changes final profit (flat and Kelly); it only spreads the drawdowns', () => {
  const items = flatBets(300, 0.5, 2.0, 8);
  const res = M.mcBankroll({ seed: 2, tracks: [{ id: 'flat', label: 'Flat', mode: 'add', items }, { id: 'qk', label: 'Kelly', mode: 'mul', items: items.map(b => ({ ...b, frac: 0.02 })) }] });
  res.tracks.forEach(tr => assert.ok(tr.shuffleFinalSpread < 1e-6 * Math.max(1, Math.abs(tr.actualProfit) + 100), `${tr.id} ${tr.shuffleFinalSpread}`));
  assert.ok(res.tracks[0].drawdown.p95 > res.tracks[0].drawdown.p50);
});
t('drawdown risk: a losing run must hit 30% and 50%; tiny stakes almost never do', () => {
  const lose = Array.from({ length: 200 }, () => ({ stake: 1, frac: 0.03, r: -1, pc: null, dec: 2, push: false }));
  const L = M.mcBankroll({ seed: 3, tracks: [{ id: 'hk', label: 'K', mode: 'mul', items: lose }] }).tracks[0];
  assert.equal(L.drawdown.ge30, 1); assert.equal(L.drawdown.ge50, 1);
  const tiny = M.mcBankroll({ seed: 3, tracks: [{ id: 'f', label: 'F', mode: 'add', items: flatBets(500, 0.5, 2.0, 9).map(b => ({ ...b, stake: 0.2 })) }] }).tracks[0];
  assert.equal(tiny.drawdown.ge30, 0);
});
t('luck test: a profit the fair closes expect is unremarkable (p ≈ 0.5); a big one is rare (p small)', () => {
  const items = flatBets(1000, 0.5, 2.0, 10, 0.5);
  const even = items.map((b, i) => ({ ...b, r: i % 2 ? 1 : -1 }));      // exactly break-even, as the closes expect
  const P = M.mcBankroll({ seed: 4, tracks: [{ id: 'f', label: 'F', mode: 'add', items: even }] }).tracks[0].luck;
  assert.equal(P.runs, 10000); near(P.actual, 0, 1e-9); near(P.meanSim, 0, 1.5); near(P.p, 0.5, 0.04);
  const hot = items.map((b, i) => ({ ...b, r: i % 5 ? 1 : -1 }));       // 80% winners at even money
  assert.ok(M.mcBankroll({ seed: 4, tracks: [{ id: 'f', label: 'F', mode: 'add', items: hot }] }).tracks[0].luck.p < 0.001);
  const noClose = items.map(b => ({ ...b, pc: null }));
  assert.equal(M.mcBankroll({ seed: 4, tracks: [{ id: 'f', label: 'F', mode: 'add', items: noClose }] }).tracks[0].luck.bets, 0);
});
t('payload from a backtest report: flat adds units, Kelly tracks compound by stake ÷ bankroll', () => {
  const rep = { cfg: { bankroll: 100 }, raw: { tracks: [{ id: 'flat', label: 'Flat', bets: [{ stake: 1, bank: 100, profit: 0.91, dec: 1.91, res: 'win', pClose: 0.5 }] },
    { id: 'qk', label: 'Q', bets: [{ stake: 2, bank: 104, profit: -2, dec: 1.91, res: 'loss', pClose: null }] }] } };
  const p = M.mcBankrollPayload(rep);
  assert.equal(p.tracks[0].mode, 'add'); assert.equal(p.tracks[1].mode, 'mul');
  near(p.tracks[0].items[0].r, 0.91, 1e-12); near(p.tracks[1].items[0].frac, 2 / 104, 1e-12); assert.equal(p.n, 10000);
});

// ---------------------------------------------------------------- the worker script
t('the worker script is self-contained and answers both jobs', () => {
  const posted = [];
  const self = { postMessage: (m) => posted.push(m) };
  new Function('self', M.mcWorkerSource())(self);
  self.onmessage({ data: { id: 1, kind: 'prop', payload: propIn() } });
  self.onmessage({ data: { id: 2, kind: 'bankroll', payload: { seed: 1, tracks: [{ id: 'f', label: 'F', mode: 'add', items: flatBets(50, 0.5, 2, 1) }] } } });
  self.onmessage({ data: { id: 3, kind: 'nope' } });
  assert.equal(posted[0].ok, true); assert.equal(posted[0].out.inWorker, true); assert.deepEqual({ ...posted[0].out, ms: 0, inWorker: 0 }, { ...M.mcSimProp(propIn()), ms: 0, inWorker: 0 });
  assert.equal(posted[1].ok, true); assert.equal(posted[1].out.tracks[0].runs, 10000);
  assert.equal(posted[2].ok, false);
});

t('centered on a target chance: hit within half a point, minutes untouched, whole lines handled, wide range of targets', () => {
  const base = M.mcSimProp(propIn());
  for (const target of [0.2, 0.35, 0.5, 0.65, 0.8]) for (const line of [propIn().line, Math.round(propIn().line)]) {
    const r = M.mcSimProp(propIn({ target, line })), p = r.pOver / (1 - r.pPush);
    near(p, target, 0.005); near(r.minutes.mean, 32, 0.3); near(r.pOver + r.pUnder + r.pPush, 1, 1e-9);
  }
  assert.ok(M.mcSimProp(propIn({ target: 0.8 })).mean > M.mcSimProp(propIn({ target: 0.2 })).mean);
  assert.equal(M.mcSimProp(propIn({ target: null })).anchor, undefined);
});
console.log(`montecarlo: ${passed} passed`);
