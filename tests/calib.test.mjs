// Unit tests for the calibration layer (src/67_calib.js) and fold-safe storage of replayed days (v3.2).
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const src = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', 'src', f), 'utf8');
const shim = `const state = { todayKey: '20261213', settings: {}, learn: { v: 3, rev: 1, days: {} } };
const Persist = { ok: false, schedule() {} }; const LOG_CACHE_KEY = 'x';
function showToast() {}\n`;
const code = [src('20_utils.js'), src('30_model.js'), src('42_storage.js'), src('66_learning.js'), shim, src('67_calib.js')].join('\n');
const names = ['buildCountDist', 'distCdf', 'lineOutcomeProbs', 'calibStore', 'calibMemo', 'calibBand', 'calibEmpty', 'calibAddObs', 'calibCollectDay', 'calibMarkEmpty',
  'calibDayDone', 'calibPav', 'calibMapFrom', 'calibApply', 'calibMapsFor', 'calibrateDist', 'calibSummary', 'compactCalibDays', 'CALIB_CFG', 'CALIB_EDGES',
  'CALIB_TARGETS', 'weekEndKey', 'addDaysToKey', 'state', 'learnStoreDay', 'learnFoldCutoff', 'compactLearnDays', 'calibWalkForward', 'CALIB_VERSION'];
const fresh = () => new Function(code + `\nreturn { ${names.join(', ')} };`)();

let passed = 0;
const t = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n ', e.stack || e.message); process.exitCode = 1; } };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} expected ${b} got ${a}`);
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
const surv = (d, k) => 1 - (k <= 0 ? 0 : d.cdf[Math.min(d.kmax, k - 1)]);
const logit = (p) => Math.log(p / (1 - p)), expit = (x) => 1 / (1 + Math.exp(-x));

// A season of synthetic player-stats whose true chance at every line is truth(raw chance).
// Draw y by inverting the true survival curve, so every line's hit rate follows truth(raw).
function simulateDay(M, r, nPlayers, truth, { market = 'PTS', games = 20 } = {}) {
  const obs = [];
  for (let i = 0; i < nPlayers; i++) {
    const mu = 4 + r() * 22, d = M.buildCountDist(mu, mu * (1.2 + r()));
    const u = r();
    let y = 0;
    while (y < d.kmax && truth(surv(d, y + 1)) > u) y++;
    obs.push({ market, games, dist: d, y });
  }
  return obs;
}
function season(M, { days = 40, start = '20261020', perDay = 160, truth = (s) => s, market = 'PTS', games = 20, seed = 5 } = {}) {
  const r = rng(seed);
  let D = start;
  for (let i = 0; i < days; i++, D = M.addDaysToKey(D, 1)) M.calibCollectDay(D, simulateDay(M, r, perDay, truth, { market, games }));
  return D;
}

t('bands cover [0, 1] and every target lands in its band', () => {
  const M = fresh();
  assert.equal(M.calibBand(0), 0);
  assert.equal(M.calibBand(0.999), M.CALIB_EDGES.length - 2);
  M.CALIB_TARGETS.forEach(s => { const b = M.calibBand(s); assert.ok(s >= M.CALIB_EDGES[b] && s < M.CALIB_EDGES[b + 1], `s=${s} b=${b}`); });
});
t('one player-stat adds distinct lines near the targets, each scored once', () => {
  const M = fresh(), d = M.buildCountDist(18, 40), arr = M.calibEmpty(), NB = M.CALIB_EDGES.length - 1;
  const n = M.calibAddObs(arr, d, 21);
  const rows = arr.slice(0, NB).reduce((a, b) => a + b, 0), hits = arr.slice(NB, 2 * NB).reduce((a, b) => a + b, 0);
  assert.equal(rows, n); assert.ok(n >= 15, `${n} lines`);
  assert.ok(hits > 0 && hits < n, 'some lines cleared, some not');
  // the recorded chance of each band sits inside it
  for (let b = 0; b < NB; b++) if (arr[b]) { const s = arr[2 * NB + b] / arr[b]; assert.ok(s >= M.CALIB_EDGES[b] - 1e-9 && s < M.CALIB_EDGES[b + 1], `band ${b}`); }
  assert.equal(M.calibAddObs(M.calibEmpty(), null, 3), 0);
  assert.equal(M.calibAddObs(M.calibEmpty(), d, null), 0);
});
t('isotonic fit is monotone and keeps weighted means', () => {
  const M = fresh();
  const out = M.calibPav([0.1, 0.3, 0.2, 0.5, 0.4, 0.9], [1, 1, 1, 2, 2, 1]);
  for (let i = 1; i < out.length; i++) assert.ok(out[i] >= out[i - 1] - 1e-12);
  near(out[1], 0.25, 1e-12); near(out[3], 0.45, 1e-12);
  near(out.reduce((a, v, i) => a + v * [1, 1, 1, 2, 2, 1][i], 0), 0.1 + 0.3 + 0.2 + 1 + 0.8 + 0.9, 1e-9, 'weighted sum');
});
t('no data, or too little: the curve is unchanged', () => {
  const M = fresh(), d = M.buildCountDist(12, 20);
  assert.equal(M.calibrateDist(d, 'PTS', 30, '20261201'), d);
  season(M, { days: 1, perDay: 20 });
  assert.equal(M.calibMapsFor('20261201'), null, 'under the minimum rows');
  assert.equal(M.calibrateDist(d, 'PTS', 30, '20261201'), d);
});
t('a well-calibrated model is left (nearly) alone', () => {
  const M = fresh();
  const end = season(M, { truth: (s) => s, seed: 9 });
  const maps = M.calibMapsFor(end);
  assert.ok(maps && maps.rows > 20000, `rows ${maps && maps.rows}`);
  [0.1, 0.3, 0.5, 0.7, 0.9].forEach(s => near(M.calibApply(maps.byMarket.PTS, s), s, 0.03, `s=${s}`));
});
t('a planted miscalibration is learned: too-cautious chances are stretched out', () => {
  const M = fresh();
  const truth = (s) => expit(1.35 * logit(Math.min(0.999, Math.max(0.001, s))));   // real chances more extreme than the model says
  const end = season(M, { truth, seed: 11 });
  const map = M.calibMapsFor(end).byMarket.PTS;
  [0.2, 0.35, 0.65, 0.8].forEach(s => near(M.calibApply(map, s), truth(s), 0.035, `s=${s}`));
  near(M.calibApply(map, 0.5), 0.5, 0.03, 'center stays');
});
t('the calibrated curve is a proper distribution and higher lines are never likelier', () => {
  const M = fresh();
  const end = season(M, { truth: (s) => Math.min(0.99, s + 0.06 * Math.sin(Math.PI * s)), seed: 13 });
  [[3, 4], [9, 14], [24, 50], [1.2, 1.5]].forEach(([mu, v]) => {
    const raw = M.buildCountDist(mu, v), c = M.calibrateDist(raw, 'PTS', 30, end);
    assert.ok(c.calibrated && c.raw === raw);
    near(c.pmf.reduce((a, b) => a + b, 0), 1, 1e-9, 'pmf sums to 1');
    assert.ok(c.pmf.every(p => p >= 0), 'no negative mass');
    assert.equal(c.cdf[c.kmax], 1);
    for (let k = 1; k <= c.kmax; k++) assert.ok(surv(c, k + 1) <= surv(c, k) + 1e-12, `monotone at ${k}`);
    near(c.mean, c.pmf.reduce((a, p, k) => a + k * p, 0), 1e-9);
    // lineOutcomeProbs reads the new curve
    const L = Math.floor(mu) + 0.5, lp = M.lineOutcomeProbs(c, L, 'Over');
    near(lp.win, surv(c, Math.ceil(L)), 1e-9);
  });
});
t('walk-forward: a day never sees its own results or later ones', () => {
  const M = fresh();
  const end = season(M, { days: 30, seed: 17 });
  const before = M.calibMapsFor(end);
  const a = before.byMarket.PTS.ys.slice();
  // a wild day ON the date and after it changes nothing for that date
  const r = rng(3);
  M.calibCollectDay(end, simulateDay(M, r, 400, () => 0.99));
  M.calibCollectDay(M.addDaysToKey(end, 1), simulateDay(M, r, 400, () => 0.99));
  assert.deepEqual(M.calibMapsFor(end).byMarket.PTS.ys, a);
  assert.notDeepEqual(M.calibMapsFor(M.addDaysToKey(end, 2)).byMarket.PTS.ys, a, 'later dates do see it');
});
t('recent days count more (half-life)', () => {
  const M = fresh();
  let D = season(M, { days: 25, truth: (s) => Math.max(0.001, s - 0.08 * Math.sin(Math.PI * s)), seed: 19 });
  const r = rng(23);
  for (let i = 0; i < 12; i++, D = M.addDaysToKey(D, 1)) M.calibCollectDay(D, simulateDay(M, r, 160, (s) => Math.min(0.999, s + 0.08 * Math.sin(Math.PI * s))));
  const at = M.calibApply(M.calibMapsFor(D).byMarket.PTS, 0.5);
  assert.ok(at > 0.51, `recent upward miss dominates: ${at}`);
});
t('players with few games use their own shared map; other stats fall back to the pooled map', () => {
  const M = fresh();
  const r = rng(29);
  let D = '20261020';
  const thinTruth = (s) => 0.5 + (s - 0.5) * 0.7;   // too sure about thin players
  for (let i = 0; i < 40; i++, D = M.addDaysToKey(D, 1)) {
    M.calibCollectDay(D, [...simulateDay(M, r, 140, (s) => s, { market: 'PTS', games: 25 }), ...simulateDay(M, r, 140, thinTruth, { market: 'REB', games: 4 })]);
  }
  const maps = M.calibMapsFor(D);
  assert.ok(!maps.byMarket.REB, 'thin rows are not filed under their stat');
  // the shared thin map is shrunk hard (kThin): it moves toward the truth, but only part of the way on 40 days
  const t85 = M.calibApply(maps.thin, 0.85);
  assert.ok(t85 < 0.835 && t85 > thinTruth(0.85), `thin map partway: ${t85} (truth ${thinTruth(0.85)})`);
  assert.equal(M.CALIB_CFG.kThin, 4000);
  near(M.calibApply(maps.byMarket.PTS, 0.85), 0.85, 0.03, 'regular map');
  const raw = M.buildCountDist(8, 14);
  const thin = M.calibrateDist(raw, 'PTS', 4, D), reg = M.calibrateDist(raw, 'PTS', 25, D), other = M.calibrateDist(raw, 'AST', 25, D);
  assert.ok(Math.abs(surv(thin, 5) - surv(raw, 5)) > Math.abs(surv(reg, 5) - surv(raw, 5)), 'the thin map moves more');
  near(surv(other, 5), M.calibApply(maps.pooled, surv(raw, 5)), 1e-9, 'unknown stat -> pooled map');
});
t('the switch turns it off everywhere', () => {
  const M = fresh();
  const end = season(M, { days: 30, truth: (s) => Math.min(0.999, s + 0.05), seed: 31 });
  const raw = M.buildCountDist(10, 18);
  assert.notEqual(M.calibrateDist(raw, 'PTS', 30, end), raw);
  M.state.settings.calibration = 'off';
  assert.equal(M.calibrateDist(raw, 'PTS', 30, end), raw);
});
t('shrinkage: a handful of lines barely moves the map', () => {
  const M = fresh();
  const arr = M.calibEmpty(), NB = M.CALIB_EDGES.length - 1, b = M.calibBand(0.5);
  arr[b] = 20; arr[NB + b] = 20; arr[2 * NB + b] = 20 * 0.52;   // 20 lines at ~52%, all hit
  const map = M.calibMapFrom(arr, null);
  assert.ok(M.calibApply(map, 0.52) < 0.56, `${M.calibApply(map, 0.52)}`);
});
t('storage: old weeks fold into weekly totals that remember their days; nothing is counted twice', () => {
  const M = fresh();
  const r = rng(37);
  const days = ['20261020', '20261021', '20261022', '20261023'];   // weeks end on Wednesdays: 10/21 closes one week, 10/22–10/28 the next
  days.forEach(D => M.calibCollectDay(D, simulateDay(M, r, 60, (s) => s)));
  M.calibMarkEmpty('20261019');
  const total = (store) => Object.values(store).reduce((a, x) => a + (x && !x.e ? Object.values(x.m || {}).reduce((b, arr) => b + arr.slice(0, M.CALIB_EDGES.length - 1).reduce((c, v) => c + v, 0), 0) : 0), 0);
  const before = total(M.calibStore.days);
  const c = M.compactCalibDays(M.calibStore.days, '20261213');
  assert.ok(c.changed);
  assert.deepEqual(Object.keys(c.days).sort(), ['20261021', '20261028']);
  assert.equal(total(c.days), before, 'folding keeps every count');
  assert.deepEqual(c.days['20261021'].ds.sort(), ['20261019', '20261020', '20261021']);
  M.calibStore.days = c.days;
  days.forEach(D => assert.ok(M.calibDayDone(D), `${D} done`));
  assert.ok(M.calibDayDone('20261019'), 'an empty day stays done');
  assert.ok(!M.calibDayDone('20261024'), 'a day never collected is not done');
  // re-collecting a folded day (a later full replay) does not add it again, even on the week's last date
  M.calibCollectDay('20261020', simulateDay(M, r, 60, (s) => s));
  M.calibCollectDay('20261021', simulateDay(M, r, 60, (s) => s));
  assert.equal(total(M.calibStore.days), before);
  assert.ok(M.calibStore.days['20261021'].f, 'the weekly total is not overwritten by its last day');
  // a day of a folded week that was never collected is added to the total once
  const add = simulateDay(M, r, 60, (s) => s);
  const n = M.calibCollectDay('20261024', add);
  assert.ok(n > 0 && M.calibDayDone('20261024'));
  assert.equal(total(M.calibStore.days), before + n);
  M.calibCollectDay('20261024', add);
  assert.equal(total(M.calibStore.days), before + n);
  // folding again is stable
  const again = M.compactCalibDays(M.calibStore.days, '20261213');
  assert.ok(!again.changed);
  assert.equal(total(again.days), before + n);
  // recent weeks stay daily
  M.calibCollectDay('20261210', simulateDay(M, r, 30, (s) => s));
  assert.ok(M.compactCalibDays(M.calibStore.days, '20261213').days['20261210'] && !M.compactCalibDays(M.calibStore.days, '20261213').days['20261210'].f);
});
t('learning storage: a replayed day in a folded week adds to the weekly total instead of replacing it', () => {
  const M = fresh();
  const day = (v) => ({ std: { PTS: [v, 2 * v, 3 * v] } });
  M.state.learn.days = { '20261020': day(1), '20261021': day(2) };
  M.state.learn.days = M.compactLearnDays(M.state.learn.days, '20261213').days;   // one weekly total under 10/21
  assert.deepEqual(M.state.learn.days['20261021'].std.PTS, [3, 6, 9]);
  assert.ok(M.learnFoldCutoff() > '20261021');
  M.learnStoreDay('20261021', day(10));   // a never-collected day on the week's last date (e.g. re-collection after a reset)
  assert.deepEqual(M.state.learn.days['20261021'].std.PTS, [13, 26, 39], 'added, not overwritten');
  M.learnStoreDay('20261210', day(4));
  assert.deepEqual(M.state.learn.days['20261210'].std.PTS, [4, 8, 12], 'recent days are stored under their own date');
  M.learnStoreDay('20261210', day(5));
  assert.deepEqual(M.state.learn.days['20261210'].std.PTS, [5, 10, 15], 'and replaced on a replay');
});
t('the walk-forward check scores every line with the map from the days before it', () => {
  const M = fresh();
  assert.equal(M.calibWalkForward(), null, 'nothing scored yet');
  const truth = (s) => expit(1.35 * logit(Math.min(0.999, Math.max(0.001, s))));
  season(M, { days: 40, truth, seed: 43 });
  const wf = M.calibWalkForward();
  assert.ok(wf.days >= 30 && wf.n > 100000, `${wf.days} days, ${wf.n} lines`);
  assert.ok(wf.llCal < wf.llRaw, `calibrated ${wf.llCal} vs raw ${wf.llRaw}`);
  assert.equal(wf.bands.reduce((a, b) => a + b.n, 0), wf.n, 'bands add up');
  const top = wf.bands[wf.bands.length - 1];
  assert.ok(Math.abs(top.cal - top.hit) < Math.abs(top.raw - top.hit), 'the top band moves toward what happened');
  assert.equal(M.calibWalkForward(), wf, 'cached until the store changes');
  M.calibCollectDay('20261205', simulateDay(M, rng(1), 50, truth));
  assert.notEqual(M.calibWalkForward(), wf);
});
t('the summary reads the maps for the Learning panel', () => {
  const M = fresh();
  assert.equal(M.calibSummary('20261101'), null);
  const end = season(M, { days: 30, seed: 41 });
  const s = M.calibSummary(end);
  assert.ok(s.rows > 3000 && s.pooled.length === s.at.length && s.byMarket.PTS.length === s.at.length);
  for (let i = 1; i < s.pooled.length; i++) assert.ok(s.pooled[i] >= s.pooled[i - 1]);
});

console.log(`${passed} calibration unit tests passed`);
