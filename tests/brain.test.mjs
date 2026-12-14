// Unit tests for the brain (68_brain.js): facts, search, proposals, the test-then-promote lifecycle, as-of use.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const src = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', 'src', f), 'utf8');
const stubs = `
  const Persist = { ok: false, schedule() {}, saveNow() {} };
  const state = { todayKey: '20270101', histMeta: { processed: {} } };
  const LOG_CACHE_KEY = 'x';
  function goldDayDiff(a, b) { const d = (k) => Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8)); return Math.round((d(a) - d(b)) / 86400000); }
`;
const code = [src('20_utils.js'), stubs, src('68_brain.js')].join('\n');
const names = ['brain', 'brainFeatures', 'brainEncodeRows', 'brainDecodeRows', 'brainSearch', 'brainPropose', 'brainObserve', 'brainAdjust', 'brainIdeaText', 'brainSummary',
  'BRAIN_FEATS', 'BRAIN_MARKETS', 'BF', 'BRAIN_TARGET_N', 'BRAIN_CAP_TOTAL', 'addDaysToKey', 'BRAIN_LOOK_FIRST', 'BRAIN_MAX_N', 'BRAIN_Z_SEQ'];
const fresh = () => new Function(code + `\nreturn { ${names.join(', ')} };`)();

let passed = 0;
const t = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n ', e.message); process.exitCode = 1; } };
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }

t('facts: each context lights the right bits', () => {
  const M = fresh(), F = M.BF;
  const m = M.brainFeatures({ market: 'REB', home: false, restDays: 0, spread: -8, oppAdjD: 110, lgAdjD: 114, gamePace: 102, lgPace: 99.5, usgSpike: true, minL7: 34, minSzn: 30,
    l10Rate: 0.8, seasonRate: 0.4, tmOut: true, sznUsg: 29, ingr: 3, modelGrade: 'A+', p: 0.62, line: 10.5 });
  const on = (k) => !!(m & (1 << F[k]));
  ['road', 'b2b', 'fav', 'toughD', 'fast', 'usg', 'minUp', 'hot', 'lineHigh', 'tmOut', 'star', 'steady', 'insul', 'gA1', 'sure', 'bigLine'].forEach(k => assert.ok(on(k), k));
  ['home', 'rested', 'dog', 'close', 'softD', 'slow', 'minDown', 'cold', 'lineLow', 'role', 'gA2', 'gA', 'gB', 'toss'].forEach(k => assert.ok(!on(k), `not ${k}`));
  assert.equal(M.brainFeatures({}), 0, 'unknowns set nothing');
});
t('observations survive the compact format', () => {
  const M = fresh();
  const rows = [{ mask: 123456789, m: 6, p: 0.573, y: 1 }, { mask: 1, m: 0, p: 0.004, y: 0 }];
  const back = M.brainDecodeRows(M.brainEncodeRows(rows));
  assert.deepEqual(back, [{ mask: 123456789, m: 6, p: 0.57, y: 1 }, { mask: 1, m: 0, p: 0.01, y: 0 }]);
});

// synthetic props: random facts, a model chance, outcomes drawn at that chance — except a planted slice
function makeRows(r, n, plant) {
  const out = [];
  for (let i = 0; i < n; i++) {
    let mask = 0;
    for (let b = 0; b < 30; b++) if (r() < 0.22) mask |= (1 << b);
    const m = Math.floor(r() * 7), p = 0.48 + r() * 0.2;
    const edge = plant && plant(mask, m) ? plant.edge : 0;
    out.push({ mask, m, p: Math.round(p * 100) / 100, y: r() < p + edge ? 1 : 0 });
  }
  return out;
}
t('search finds a planted edge and proposes it (not its redundant two-fact versions)', () => {
  const M = fresh(), F = M.BF;
  const plant = (mask, m) => m === 1 && (mask & (1 << F.b2b)); plant.edge = 0.14;
  const rows = makeRows(rng(7), 30000, plant);
  const found = M.brainSearch(rows);
  const best = [...found].sort((a, b) => Math.abs(b.z) - Math.abs(a.z))[0];
  assert.equal(best.mk, 1); assert.equal(best.f1, F.b2b); assert.equal(best.f2, -1);
  assert.ok(best.z > 4, `z ${best.z}`);
  const prop = M.brainPropose(found, new Set(), 24);
  assert.ok(prop.some(c => c.mk === 1 && c.f1 === F.b2b && c.f2 === -1), 'planted slice proposed');
  assert.ok(!prop.some(c => c.mk === 1 && (c.f1 === F.b2b || c.f2 === F.b2b) && c.f2 >= 0 && Math.abs(c.r - best.r) < 0.02), 'no redundant pair');
  assert.ok(prop.length <= 24);
});
t('lifecycle: a real edge is proposed, confirmed on unseen games and goes live; noise mostly dies', () => {
  const M = fresh(), F = M.BF;
  const plant = (mask, m) => m === 2 && (mask & (1 << F.fast)); plant.edge = 0.10;
  const r = rng(11);
  let D = '20261020';
  for (let day = 0; day < 140; day++, D = M.addDaysToKey(D, 1)) M.brainObserve(D, makeRows(r, 700, plant));
  const ideas = Object.values(M.brain.ideas);
  const real = ideas.find(i => i.mk === 2 && i.f1 === F.fast && i.f2 === -1) || ideas.find(i => i.mk === 2 && (i.f1 === F.fast || i.f2 === F.fast) && i.stage === 'live');
  assert.ok(real, 'planted idea found');
  assert.equal(real.stage, 'live', `stage ${real.stage}`);
  assert.ok(real.promotedAt > real.born, 'promoted only after testing on later games');
  assert.ok(real.oos.n >= M.BRAIN_TARGET_N);
  const eff = real.eff[real.eff.length - 1][1];
  assert.ok(eff > 0.02 && eff <= 0.05, `effect ${eff}`);
  const falseLive = ideas.filter(i => i.stage === 'live' && i !== real && !(i.mk === 2 && (i.f1 === F.fast || i.f2 === F.fast)));
  const S = M.brainSummary();
  assert.ok(S.proposed >= 10, `proposed ${S.proposed}`);
  assert.ok(falseLive.length <= 3, `false live ideas: ${falseLive.map(M.brainIdeaText).join('; ')}`);
  assert.ok(M.brain.log.some(e => e.t === 'retired'), 'unconfirmed ideas retired');
  assert.match(M.brainIdeaText(real), /^AST Overs in a fast-paced game/);
  // as of dates: nothing before it went live, the effect after
  const row = { mask: 1 << F.fast, m: 2 };
  assert.equal(M.brainAdjust(row.mask, 2, real.promotedAt), null, 'not on its own decision day');
  const a = M.brainAdjust(row.mask, 2, M.addDaysToKey(real.promotedAt, 1));
  assert.ok(a && a.adj > 0 && a.used.some(u => u.id === real.id));
  assert.equal(M.brainAdjust(1 << F.slow, 2, M.addDaysToKey(real.promotedAt, 1))?.used?.some(u => u.id === real.id) || false, false, 'other slices untouched');
});
t('sequential test (v3.2): a moderate real edge keeps collecting evidence past 400 props and goes live', () => {
  const M = fresh(), F = M.BF;
  const plant = (mask) => !!(mask & (1 << F.b2b)); plant.edge = 0.05;   // +5 points, every market
  const r = rng(21);
  let D = '20261020';
  for (let day = 0; day < 90; day++, D = M.addDaysToKey(D, 1)) M.brainObserve(D, makeRows(r, 700, plant));
  const real = Object.values(M.brain.ideas).find(i => i.mk === -1 && i.f1 === F.b2b && i.f2 === -1);
  assert.ok(real, 'idea found');
  assert.equal(real.stage, 'live', `stage ${real.stage}, ${real.oos.n} props`);
  const msg = M.brain.log.find(e => e.t === 'live' && e.id === real.id).msg;
  const n = +(/on ([\d,]+) new props/.exec(msg)[1].replace(/,/g, ''));
  assert.ok(n > M.BRAIN_LOOK_FIRST, `confirmed after ${n} props (a one-look test at ${M.BRAIN_LOOK_FIRST} would have dropped a 5-point edge most of the time)`);
  assert.ok(n <= M.BRAIN_MAX_N);
});
t('sequential test (v3.2): seasons of pure noise put almost nothing live despite the repeated looks', () => {
  let falseLive = 0, tested = 0;
  [31, 32, 33].forEach(seed => {
    const M = fresh(), r = rng(seed);
    let D = '20261020';
    for (let day = 0; day < 120; day++, D = M.addDaysToKey(D, 1)) M.brainObserve(D, makeRows(r, 700, null));
    const ideas = Object.values(M.brain.ideas);
    tested += ideas.length;
    falseLive += ideas.filter(i => i.stage === 'live' || i.promotedAt).length;
    ideas.filter(i => i.stage === 'test').forEach(i => assert.ok(i.oos.n < M.BRAIN_MAX_N, 'nothing tests past the cap'));
  });
  assert.ok(tested >= 10, `${tested} ideas tested`);
  assert.ok(falseLive <= 2, `${falseLive} noise ideas went live in 3 noise seasons`);
});
t('a replayed day is never counted twice', () => {
  const M = fresh(), F = M.BF;
  const plant = (mask, m) => m === 0 && (mask & (1 << F.home)); plant.edge = 0.12;
  const r = rng(3);
  let D = '20261101';
  const days = [];
  for (let i = 0; i < 25; i++, D = M.addDaysToKey(D, 1)) { const rows = makeRows(r, 500, plant); days.push([D, rows]); M.brainObserve(D, rows); }
  const snap = JSON.stringify(Object.values(M.brain.ideas).map(i => i.oos));
  M.brainObserve(days[20][0], days[20][1]);
  M.brainObserve(days[24][0], days[24][1]);
  assert.equal(JSON.stringify(Object.values(M.brain.ideas).map(i => i.oos)), snap);
});
t('retired ideas stop applying after their retirement day; caps hold; pause and veto work', () => {
  const M = fresh();
  const mk = (id, f1, e, promotedAt, retiredAt) => ({ id, key: id, mk: -1, f1, f2: -1, sign: Math.sign(e), born: '20261101', stage: retiredAt ? 'retired' : 'live', promotedAt, retiredAt, eff: [[promotedAt, e]], oos: { n: 500, h: 0, sp: 0, sv: 0 } });
  Object.assign(M.brain.ideas, { a: mk('a', 0, 0.05, '20261201', null), b: mk('b', 1, 0.05, '20261201', null), c: mk('c', 2, 0.05, '20261201', '20261210') });
  M.brain.rev++;
  const mask = (1 << 0) | (1 << 1) | (1 << 2);
  assert.ok(Math.abs(M.brainAdjust(mask, 0, '20261205').adj - M.BRAIN_CAP_TOTAL) < 1e-12, 'capped at 8 pts');
  assert.equal(M.brainAdjust(1 << 2, 0, '20261210').used.length, 1, 'live through its retirement day');
  assert.equal(M.brainAdjust(1 << 2, 0, '20261211'), null, 'gone after');
  M.brain.disabled.a = 1;
  assert.ok(!M.brainAdjust(1 << 0, 0, '20261205'), 'vetoed idea ignored');
  M.brain.paused = true;
  assert.equal(M.brainAdjust(1 << 1, 0, '20261205'), null, 'paused');
});

console.log(`${passed} brain unit tests passed`);
