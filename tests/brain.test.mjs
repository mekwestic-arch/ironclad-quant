// Unit tests for the NFL brain (60_brain.js): facts, search, proposals, the test-then-promote lifecycle, as-of use by week.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const src = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', 'src', f), 'utf8');
const stubs = `
  const Persist = { ok: false, schedule() {}, saveNow() {} };
  const state = { currentWeek: '2026-2-14', histWeeks: {} };
  const STORE_KEYS = { rosters: 'x' };
  function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
  function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
  function parseWeekKey(k) { const m = /^(\\d{4})-(\\d)-(\\d{2})$/.exec(String(k || '')); return m ? { season: +m[1], stype: +m[2], week: +m[3] } : null; }
  function marketLabel(m) { return ({ rec: 'Receptions', rec_yds: 'Rec Yds', rush_yds: 'Rush Yds' })[m] || m; }
`;
const code = [stubs, src('60_brain.js')].join('\n');
const names = ['brain', 'brainFeatures', 'brainEncodeRows', 'brainDecodeRows', 'brainSearch', 'brainPropose', 'brainObserve', 'brainAdjust', 'brainIdeaText', 'brainSummary',
  'brainPrime', 'brainWeekGap', 'BRAIN_FEATS', 'BRAIN_MARKETS', 'BF', 'BRAIN_TARGET_N', 'BRAIN_CAP_TOTAL', 'BRAIN_CAP_IDEA'];
const fresh = () => new Function(code + `\nreturn { ${names.join(', ')} };`)();

let passed = 0;
const t = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n ', e.message); process.exitCode = 1; } };
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
const wk = (n) => `2026-2-${String(n).padStart(2, '0')}`;

t('facts: each game context lights the right bits', () => {
  const M = fresh(), F = M.BF;
  const m = M.brainFeatures({ home: false, spread: 7.5, total: 49.5, wx: 'snow', lift: 0.08, roleUp: true, tmOut: true, qbChg: true, l5Rate: 0.8, seasonRate: 0.7,
    pos: 'TE', ingr: 3, modelGrade: 'A+', p: 0.63, prime: true });
  const on = (k) => !!(m & (1 << F[k]));
  ['road', 'dog', 'hiTot', 'badWx', 'softD', 'roleUp', 'tmOut', 'qbChg', 'hot', 'lineLow', 'TE', 'steady', 'insul', 'gA1', 'sure', 'prime'].forEach(k => assert.ok(on(k), k));
  ['home', 'fav', 'close', 'loTot', 'dome', 'toughD', 'cold', 'lineHigh', 'WR', 'RB', 'QB', 'gA2', 'gA', 'gB', 'toss'].forEach(k => assert.ok(!on(k), `not ${k}`));
  assert.equal(M.brainFeatures({}), 0, 'unknowns set nothing');
  const d = M.brainFeatures({ home: true, spread: -2.5, total: 40, wx: 'dome', lift: -0.07, pos: 'WR', modelGrade: 'B', p: 0.52 });
  ['home', 'close', 'loTot', 'dome', 'toughD', 'WR', 'gB', 'toss'].forEach(k => assert.ok(d & (1 << F[k]), k));
  assert.ok(M.BRAIN_FEATS.length <= 31, 'fits a 32-bit mask');
});
t('prime time: Thursday, Sunday night and Monday games', () => {
  const M = fresh();
  assert.ok(M.brainPrime('2026-12-11T01:15:00Z'), 'Thursday 8:15 PM ET');
  assert.ok(M.brainPrime('2026-12-14T01:20:00Z'), 'Sunday 8:20 PM ET');
  assert.ok(M.brainPrime('2026-12-15T01:15:00Z'), 'Monday night');
  assert.ok(!M.brainPrime('2026-12-13T18:00:00Z'), 'Sunday 1 PM ET');
  assert.ok(!M.brainPrime('2026-12-13T21:25:00Z'), 'Sunday 4:25 PM ET');
  assert.ok(!M.brainPrime(null));
});
t('weeks count across the regular season and playoffs', () => {
  const M = fresh();
  assert.equal(M.brainWeekGap('2026-2-14', '2026-2-08'), 6);
  assert.equal(M.brainWeekGap('2026-3-01', '2026-2-18'), 1, 'wild card follows week 18');
  assert.ok(M.brainWeekGap('2027-2-01', '2026-3-05') > 12, 'a new season is far from the last');
});
t('observations survive the compact format', () => {
  const M = fresh();
  const rows = [{ mask: 1234567890, m: 8, p: 0.573, y: 1 }, { mask: 1, m: 0, p: 0.004, y: 0 }];
  const back = M.brainDecodeRows(M.brainEncodeRows(rows));
  assert.deepEqual(back, [{ mask: 1234567890, m: 8, p: 0.57, y: 1 }, { mask: 1, m: 0, p: 0.01, y: 0 }]);
});

// synthetic props: random facts, a model chance, outcomes drawn at that chance — except a planted slice
function makeRows(r, n, plant) {
  const out = [];
  for (let i = 0; i < n; i++) {
    let mask = 0;
    for (let b = 0; b < 31; b++) if (r() < 0.2) mask |= (1 << b);
    const m = Math.floor(r() * 9), p = 0.48 + r() * 0.2;
    const edge = plant && plant(mask, m) ? plant.edge : 0;
    out.push({ mask, m, p: Math.round(p * 100) / 100, y: r() < p + edge ? 1 : 0 });
  }
  return out;
}
t('search finds a planted edge and proposes it (not its redundant two-fact versions)', () => {
  const M = fresh(), F = M.BF;
  const plant = (mask) => !!(mask & (1 << F.dome)); plant.edge = 0.12;
  const rows = makeRows(rng(7), 2700, plant);
  const found = M.brainSearch(rows);
  const best = [...found].sort((a, b) => Math.abs(b.z) - Math.abs(a.z))[0];
  assert.equal(best.mk, -1); assert.equal(best.f1, F.dome); assert.equal(best.f2, -1);
  assert.ok(best.z > 2.5, `z ${best.z}`);
  const prop = M.brainPropose(found, new Set(), 24, new Set(), 6);
  assert.ok(prop.some(c => c.mk === -1 && c.f1 === F.dome && c.f2 === -1), 'planted slice proposed');
  assert.ok(prop.every(c => c.n >= 165), 'only slices common enough to judge in time');
  assert.ok(prop.length <= 24);
});
t('lifecycle: a real edge is proposed, confirmed on later weeks and goes live; noise mostly dies', () => {
  const M = fresh(), F = M.BF;
  const plant = (mask) => !!(mask & (1 << F.badWx)); plant.edge = 0.12;
  const r = rng(11);
  for (let w = 1; w <= 18; w++) M.brainObserve(wk(w), makeRows(r, 450, plant));
  const ideas = Object.values(M.brain.ideas);
  const real = ideas.find(i => i.mk === -1 && i.f1 === F.badWx && i.f2 === -1);
  assert.ok(real, 'planted idea found');
  assert.equal(real.stage, 'live', `stage ${real.stage}`);
  assert.ok(M.brainWeekGap(real.promotedAt, real.born) > 0, 'promoted only after testing on later weeks');
  assert.ok(real.oos.n >= M.BRAIN_TARGET_N);
  const eff = real.eff[real.eff.length - 1][1];
  assert.ok(eff > 0.02 && eff <= M.BRAIN_CAP_IDEA, `effect ${eff}`);
  const falseLive = ideas.filter(i => i.stage === 'live' && i !== real && !(i.f1 === F.badWx || i.f2 === F.badWx));
  assert.ok(falseLive.length <= 2, `false live ideas: ${falseLive.map(M.brainIdeaText).join('; ')}`);
  assert.ok(M.brain.log.some(e => e.t === 'live' && e.id === real.id), 'diary records it');
});
t('pure noise: nothing (or almost nothing) goes live over a season, even when a player\'s markets move together', () => {
  // each player brings 3 props (e.g. catches, yards, catches+rush) that clear or miss together
  const clustered = (r, n) => { const rows = []; while (rows.length < n) { const [base] = makeRows(r, 1); const y = base.y; for (let k = 0; k < 3; k++) rows.push({ ...base, m: (base.m + k) % 9, y }); } return rows.slice(0, n); };
  let falseLive = 0, proposed = 0;
  for (const seed of [3, 5, 9, 13]) {
    const M = fresh(), r = rng(seed);
    for (let w = 1; w <= 18; w++) M.brainObserve(wk(w), clustered(r, 450));
    falseLive += Object.values(M.brain.ideas).filter(i => i.stage === 'live').length;
    proposed += M.brainSummary().proposed;
  }
  assert.ok(falseLive <= 1, `false live ideas across 4 noise seasons: ${falseLive} (of ${proposed} tried)`);
});
t('as-of: an idea only touches weeks after it went live, and never after it retired', () => {
  const M = fresh(), F = M.BF;
  M.brain.ideas.x = { id: 'x', key: '-1|7|-1', mk: -1, f1: F.dome, f2: -1, sign: 1, born: wk(4), stage: 'live', promotedAt: wk(7), eff: [[wk(7), 0.04], [wk(10), 0.03]], oos: {}, post: {} };
  M.brain.rev++;
  const mask = 1 << F.dome;
  assert.equal(M.brainAdjust(mask, 0, wk(7)), null, 'not in the week it was decided');
  assert.equal(M.brainAdjust(mask, 0, wk(8)).adj, 0.04);
  assert.equal(M.brainAdjust(mask, 0, wk(11)).adj, 0.03, 'uses the effect as re-tuned by then');
  assert.equal(M.brainAdjust(0, 0, wk(11)), null, 'only matching props');
  M.brain.ideas.x.retiredAt = wk(12); M.brain.ideas.x.stage = 'retired'; M.brain.rev++;
  assert.equal(M.brainAdjust(mask, 0, wk(12)).adj, 0.03, 'still applied in weeks before retirement took effect');
  assert.equal(M.brainAdjust(mask, 0, wk(13)), null, 'gone after');
  M.brain.paused = true;
  assert.equal(M.brainAdjust(mask, 0, wk(11)), null, 'pause switches every idea off');
});
t('caps: one idea ±5 pts, all ideas together ±8 pts', () => {
  const M = fresh(), F = M.BF;
  ['dome', 'WR', 'hot'].forEach((k, i) => { M.brain.ideas['c' + i] = { id: 'c' + i, mk: -1, f1: F[k], f2: -1, sign: 1, born: wk(1), stage: 'live', promotedAt: wk(2), eff: [[wk(2), 0.05]], oos: {}, post: {} }; });
  M.brain.rev++;
  const all = (1 << F.dome) | (1 << F.WR) | (1 << F.hot);
  const a = M.brainAdjust(all, 3, wk(5));
  assert.equal(a.used.length, 3);
  assert.equal(a.adj, M.BRAIN_CAP_TOTAL);
  M.brain.disabled.c0 = 1;
  assert.equal(M.brainAdjust(all, 3, wk(5)).used.length, 2, 'switched-off ideas are skipped');
});
t('re-seeing a week changes nothing (replays are idempotent)', () => {
  const M = fresh(), F = M.BF;
  const plant = (mask) => !!(mask & (1 << F.dome)); plant.edge = 0.12;
  const r = rng(21);
  const weeks = Array.from({ length: 10 }, (_, i) => makeRows(r, 450, plant));
  weeks.forEach((rows, i) => M.brainObserve(wk(i + 1), rows));
  const snap = JSON.stringify(Object.values(M.brain.ideas).map(i => [i.id, i.stage, i.oos.n]));
  M.brainObserve(wk(10), weeks[9]);
  M.brainObserve(wk(9), weeks[8]);
  assert.equal(JSON.stringify(Object.values(M.brain.ideas).map(i => [i.id, i.stage, i.oos.n])), snap);
});

console.log(`brain: ${passed} passed${process.exitCode ? ', some FAILED' : ''}`);
