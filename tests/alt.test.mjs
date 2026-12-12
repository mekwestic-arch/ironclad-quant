// Unit tests for the alt-line tail check on the Prop Board (v3.1.2, propLineProbs in src/81_dark.js).
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const src = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', 'src', f), 'utf8');
const shim = `const state = { todayKey: '20261207' }; function marketValue(g, m) { return computeMarketStat(g, m); }\n`;
const code = [src('20_utils.js'), src('30_model.js'), src('35_parsers.js'), src('42_storage.js'), shim, src('81_dark.js')].join('\n');
const names = ['buildCountDist', 'distCdf', 'lineOutcomeProbs', 'darkTail', 'darkUsual', 'darkCheckWith', 'darkCheckParams', 'darkTailCheck', 'darkStore',
  'propLineProbs', 'altSurvPair', 'altUsualFor', 'altFade', 'ALT_TAIL', 'DARK_CHECK'];
const M = new Function(code + `\nreturn { ${names.join(', ')} };`)();

let passed = 0;
const t = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n ', e.message); process.exitCode = 1; } };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} expected ${b} got ${a}`);

// A player whose season averages ~22 points; tonight's read says 27 (a teammate out), so the far Overs run hot.
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const games = Array.from({ length: 24 }, () => ({ pts: Math.max(0, Math.round(22 + 6.5 * (rnd() + rnd() + rnd() - 1.5) * 1.4)), reb: Math.round(6 + 4 * (rnd() - 0.5)), ast: Math.round(4 + 3 * (rnd() - 0.5)), stl: 1, blk: 0, tpm: Math.round(2.4 * rnd() * 2) }));
const profile = { n: games.length, games };
const dist = M.buildCountDist(27, 7.6 * 7.6);
const P = (over = {}) => ({ dist, profile, source: 'espn', market: 'PTS', date: '20261207', ownLine: 24.5, tailCheck: null, ...over });
const S = (k) => 1 - M.distCdf(dist, k - 1);
const lines = [];
for (let L = 0.5; L <= 70; L += 0.5) lines.push(L);

t('the fade: full at or below ALT_TAIL.full, none at or above ALT_TAIL.none, smooth and falling between', () => {
  const { full, none } = M.ALT_TAIL;
  assert.ok(full > 0 && none > full && none < 0.5, 'the check stays above the center');
  assert.equal(M.altFade(full), 1); assert.equal(M.altFade(full - 0.1), 1);
  assert.equal(M.altFade(none), 0); assert.equal(M.altFade(0.9), 0);
  let prev = 1;
  for (let s = full; s <= none; s += 0.005) { const f = M.altFade(s); assert.ok(f <= prev + 1e-12 && f >= 0 && f <= 1); prev = f; }
  near(M.altFade((full + none) / 2), 0.5, 1e-12, 'midpoint');
});
t('the posted line keeps the core model exactly, both sides', () => {
  for (const side of ['Over', 'Under']) {
    assert.deepEqual(M.propLineProbs(P(), 24.5, side), M.lineOutcomeProbs(dist, 24.5, side));
    assert.deepEqual(M.propLineProbs(P({ ownLine: 31.5 }), 31.5, side), M.lineOutcomeProbs(dist, 31.5, side), 'even far from the center');
    assert.deepEqual(M.propLineProbs(P({ ownLine: 30 }), 30, side), M.lineOutcomeProbs(dist, 30, side), 'whole-number posted line');
  }
});
t('alt lines near or below the center are unchanged, to the bit', () => {
  let n = 0;
  for (const L of lines) for (const side of ['Over', 'Under']) {
    const K = Math.abs(L - Math.round(L)) < 1e-9 ? Math.round(L) + 1 : Math.floor(L) + 1;
    if (S(K) <= M.ALT_TAIL.none) continue;
    const got = M.propLineProbs(P(), L, side);
    assert.deepEqual(got, M.lineOutcomeProbs(dist, L, side), `${side} ${L}`);
    assert.equal(got.raw, undefined); n++;
  }
  assert.ok(n > 40, `${n} lines checked`);
});
t('far alt lines get the long-shot tail check in full', () => {
  const cp = M.darkCheckParams('20261207'), u = M.darkUsual(profile, 'PTS');
  let n = 0;
  for (const L of [33.5, 35.5, 37.5, 40.5]) {
    const k = Math.floor(L) + 1;
    assert.ok(S(k) <= M.ALT_TAIL.full);
    const want = M.darkCheckWith(S(k), M.darkTail(u.dist, k), cp);
    const o = M.propLineProbs(P(), L, 'Over'), un = M.propLineProbs(P(), L, 'Under');
    near(o.win, want, 1e-12, `Over ${L}`); near(un.win, 1 - want, 1e-12, `Under ${L}`);
    assert.equal(o.push, 0); near(o.raw, S(k), 1e-12, 'raw kept');
    assert.ok(o.win < o.raw, 'a hot read is pulled back toward his usual night');
    assert.equal(o.kind, 'alt line'); n++;
  }
  assert.equal(n, 4);
});
t('every line: chances add to 1, pushes only on whole numbers, a higher line is never more likely', () => {
  let prevO = 1, prevU = 0;
  for (const L of lines) {
    const o = M.propLineProbs(P(), L, 'Over'), u = M.propLineProbs(P(), L, 'Under');
    const isInt = Math.abs(L - Math.round(L)) < 1e-9;
    for (const x of [o, u]) { near(x.win + x.push + x.lose, 1, 1e-9, `sum ${L}`); assert.ok(x.win >= 0 && x.push >= 0 && x.lose >= -1e-12); if (!isInt) assert.equal(x.push, 0); }
    near(o.push, u.push, 1e-12, `same push ${L}`);
    near(o.win + o.push + u.win, 1, 1e-9, `Over + push + Under at ${L}`);
    assert.ok(o.win <= prevO + 1e-12, `Over falls (${L})`); assert.ok(u.win >= prevU - 1e-12, `Under rises (${L})`);
    prevO = o.win; prevU = u.win;
  }
});
t('a cold read (minutes cut) is lifted toward his usual night, still non-increasing', () => {
  const cold = M.buildCountDist(15, 5.5 * 5.5);
  const pr = P({ dist: cold, ownLine: 14.5 });
  let prev = 1, lifted = 0;
  for (const L of lines) {
    const o = M.propLineProbs(pr, L, 'Over');
    assert.ok(o.win <= prev + 1e-12, `falls at ${L}`); prev = o.win;
    if (o.raw !== undefined && o.win > o.raw) lifted++;
  }
  assert.ok(lifted >= 5, `${lifted} far Overs lifted`);
});
t('no ESPN log (manual baseline) or no usual night: raw model', () => {
  for (const over of [{ source: 'manual' }, { profile: null }, { profile: { n: 3, games: games.slice(0, 3) } }]) {
    assert.deepEqual(M.propLineProbs(P(over), 36.5, 'Over'), M.lineOutcomeProbs(dist, 36.5, 'Over'), JSON.stringify(Object.keys(over)));
  }
});
t('a long shot from Dancing in the Dark keeps its own check at its milestone, both sides', () => {
  const tc = { market: 'PTS', k: 35, pb: 0.06 };
  const pr = P({ ownLine: 34.5, tailCheck: tc });
  const raw = M.lineOutcomeProbs(dist, 34.5, 'Over').win;
  const c = M.darkTailCheck(raw, 0.06, '20261207');
  const o = M.propLineProbs(pr, 34.5, 'Over'), u = M.propLineProbs(pr, 34.5, 'Under');
  assert.equal(o.win, c); assert.equal(o.kind, 'long shot'); near(u.win, 1 - c, 1e-12); near(o.raw, raw, 1e-12);
  const alt = M.propLineProbs(pr, 36.5, 'Over');
  assert.equal(alt.kind, 'alt line', 'its other lines are alt lines');
  assert.ok(alt.win < o.win);
});
t('deep tail past the log-odds floor: the raw chance stands (no floor artifact)', () => {
  const o = M.propLineProbs(P(), 69.5, 'Over');
  assert.ok(o.raw < 1e-4 && o.win <= o.raw + 1e-12, `${o.win} vs raw ${o.raw}`);
});
t('his usual night is computed once per profile and market', () => {
  const a = M.altUsualFor(profile, 'PTS'), b = M.altUsualFor(profile, 'PTS');
  assert.equal(a, b); assert.notEqual(a, M.altUsualFor(profile, 'REB'));
  assert.equal(M.altUsualFor(null, 'PTS'), null);
});
t('uses the tail check in force on the prop\'s date (walk-forward)', () => {
  M.darkStore.days = { '20261201': { v: 2, t: [5000, 900, -1400, 700, -900, 2600] } };
  M.darkStore.rev++;
  const late = M.propLineProbs(P({ date: '20261207' }), 36.5, 'Over').win, early = M.propLineProbs(P({ date: '20261201' }), 36.5, 'Over').win;
  const cpL = M.darkCheckParams('20261207'), cpE = M.darkCheckParams('20261201');
  assert.ok(cpE.n === 0 && cpL.n === 5000 && Math.abs(cpL.w - cpE.w) > 0.01, JSON.stringify([cpE, cpL]));
  assert.notEqual(late, early);
  M.darkStore.days = {}; M.darkStore.rev++;
});

console.log(`${passed} alt-line unit tests passed`);
