// Unit tests for Dancing in the Dark (src/81_dark.js): tail math, odds, live blend, clock, calibration, storage.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const src = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', 'src', f), 'utf8');
const shim = `const state = { todayKey: '20261207' }; function marketValue(g, m) { return computeMarketStat(g, m); }\n`;
const code = [src('20_utils.js'), src('30_model.js'), src('35_parsers.js'), src('42_storage.js'), shim, src('81_dark.js')].join('\n');
const names = ['buildCountDist', 'distCdf', 'darkTail', 'darkKL', 'darkAmerican', 'fmtAmerican', 'darkFair', 'parseBookOdds', 'darkLastName', 'darkBand', 'darkUsual', 'darkBoom',
  'darkLiveProject', 'darkLiveChance', 'darkLiveAdj', 'darkClockAt', 'darkParseDetail', 'darkGameClock', 'darkPick', 'darkPlaysFrom', 'darkTopList', 'darkRank', 'darkRecord', 'darkGrade',
  'darkCalibEmpty', 'darkCalibAdd', 'darkCalibRound', 'darkCalibSum', 'packDarkLog', 'unpackDarkLog', 'darkContainers', 'darkStore', 'parseScoreboardSlate', 'DARK_CFG', 'DARK_RUNGS', 'DARK_BANDS', 'DARK_LIVE',
  'darkCheckWith', 'darkCheckParams', 'darkFitAdd', 'darkTailCheck', 'darkLogit', 'DARK_CHECK', 'DARK_VERSION'];
const M = new Function(code + `\nreturn { ${names.join(', ')} };`)();

let passed = 0;
const t = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n ', e.message); process.exitCode = 1; } };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} expected ${b} got ${a}`);

// ---------- tails & odds
t('tail = 1 - cdf(k-1)', () => {
  const d = M.buildCountDist(25, 49);
  for (const k of [20, 30, 35, 40]) near(M.darkTail(d, k), 1 - M.distCdf(d, k - 1), 1e-12, `k=${k}`);
  assert.equal(M.darkTail(d, 0), 1);
  assert.ok(M.darkTail(d, 30) > M.darkTail(d, 35) && M.darkTail(d, 35) > M.darkTail(d, 40), 'decreasing in k');
});
t('Kelly growth vs a price fair to his usual night', () => {
  assert.equal(M.darkKL(0.1, 0.2), 0);
  assert.equal(M.darkKL(0.2, 0.2), 0);
  const p = 0.2, q = 0.12;
  near(M.darkKL(p, q), p * Math.log(p / q) + (1 - p) * Math.log((1 - p) / (1 - q)), 1e-12);
  assert.ok(M.darkKL(0.2, 0.12) > M.darkKL(0.3, 0.22), '20% vs 12% beats 30% vs 22%');
});
t('American odds from a payout', () => {
  assert.equal(M.darkAmerican(1 / 0.18), 456); assert.equal(M.fmtAmerican(1 / 0.18), '+455');
  assert.equal(M.fmtAmerican(1.5), '-200'); assert.equal(M.fmtAmerican(2), '+100');
  assert.equal(M.fmtAmerican(12), '+1100'); assert.equal(M.fmtAmerican(26.4), '+2540');
  assert.equal(M.darkFair(0.25), '+300'); assert.equal(M.darkFair(0), '—');
});
t('book odds parser: American or decimal', () => {
  near(M.parseBookOdds('+450'), 5.5, 1e-12); near(M.parseBookOdds('450'), 5.5, 1e-12); near(M.parseBookOdds(' +1200 '), 13, 1e-12);
  near(M.parseBookOdds('-120'), 1 + 100 / 120, 1e-12); near(M.parseBookOdds('−110'), 1 + 100 / 110, 1e-12);
  near(M.parseBookOdds('5.5'), 5.5, 1e-12);
  for (const bad of ['', 'abc', '+50', '1.0', '0.8', '-99', '4,5']) assert.equal(M.parseBookOdds(bad), null, bad);
});
t('last names drop Jr./III', () => { assert.equal(M.darkLastName('Jaren Jackson Jr.'), 'Jackson'); assert.equal(M.darkLastName('Franz Wagner'), 'Wagner'); });
t('chance bands', () => { assert.equal(M.darkBand(0.04), 0); assert.equal(M.darkBand(0.069), 0); assert.equal(M.darkBand(0.07), 1); assert.equal(M.darkBand(0.30), 5); assert.equal(M.darkBand(0.31), -1); assert.equal(M.darkBand(0.03), -1); });

// ---------- his usual night & boom history
const games = (vals) => vals.map((v, i) => ({ pts: v, reb: 5, ast: 3, tpm: 2, stl: 1, blk: 0, min: 34, dateKey: `202612${String(30 - i).padStart(2, '0')}` }));
t('his usual: NB from his season games', () => {
  const vals = [22, 18, 31, 25, 19, 27, 24, 20, 35, 21];
  const u = M.darkUsual({ games: games(vals) }, 'PTS');
  const mu = vals.reduce((a, b) => a + b, 0) / vals.length;
  near(u.mu, mu, 1e-12); assert.equal(u.n, 10);
  near(u.dist.mean, mu, 1e-9);
  assert.equal(M.darkUsual({ games: games([10, 12, 14]) }, 'PTS'), null, 'needs 5 games');
});
t('boom history: hits, last 10, best and when', () => {
  const b = M.darkBoom({ games: games([22, 36, 31, 25, 19, 27, 24, 20, 41, 21, 33]) }, 'PTS', 30);
  assert.equal(b.hits, 4); assert.equal(b.n, 11); assert.equal(b.l10, 3); assert.equal(b.n10, 10); assert.equal(b.best, 41);
  assert.equal(b.last, '20261229'); assert.equal(b.bestDate, '20261222');
});

// ---------- live blend (the tick rate done right)
const franz = { mean: 22, var: 49, minutes: 34 };
t('raw pace vs honest projection (18 pts in a 12-minute 1st quarter)', () => {
  const L = M.darkLiveProject(franz, 18, 10, 12, 36, 'PTS', 1);
  near(L.rawPace, 72, 1e-9, 'raw pace');
  const K = 2 * 34, r0 = 22 / 34, rate = (r0 * K + 18) / (K + 10);
  const share = (34 / 48 * 24 + 10) / 36;
  near(L.rate, rate, 1e-12); near(L.share, share, 1e-12);
  near(L.proj, 18 + rate * share * 36, 1e-9);
  assert.ok(L.proj > 36 && L.proj < 43, `honest ${L.proj}`);
  const p35 = M.darkLiveChance(L, 18, 35), p45 = M.darkLiveChance(L, 18, 45);
  assert.ok(p35 > 0.5 && p35 < 0.9 && p45 < p35, `35+ ${p35} 45+ ${p45}`);
});
t('no evidence yet = the pregame projection', () => {
  const L = M.darkLiveProject(franz, 0, 0, 0, 48, 'PTS', 1);
  near(L.proj, 22, 1e-9); assert.equal(L.rawPace, null);
});
t('at the final buzzer the chance is 0 or 1', () => {
  const L = M.darkLiveProject(franz, 37, 36, 48, 0, 'PTS', 0);
  assert.equal(L.proj, 37); assert.equal(M.darkLiveChance(L, 37, 35), 1); assert.equal(M.darkLiveChance(L, 37, 40), 0);
});
t('a cold start pulls the projection down, but not to zero', () => {
  const L = M.darkLiveProject(franz, 2, 16, 24, 24, 'PTS', 1);
  assert.ok(L.proj < 22 && L.proj > 10, String(L.proj));
});
t('threes lean harder on the pregame read than points', () => {
  const pre = { mean: 2.5, var: 3.2, minutes: 34 };
  const a = M.darkLiveProject(pre, 5, 12, 14, 34, '3PM', 1), b = M.darkLiveProject({ ...pre }, 5, 12, 14, 34, 'PTS', 1);
  assert.ok(a.rate < b.rate, `${a.rate} vs ${b.rate}`);
});
t('blowouts sit starters, foul trouble cuts minutes', () => {
  assert.equal(M.darkLiveAdj(34, 5, 30, 2, 18), 1);
  assert.equal(M.darkLiveAdj(34, 22, 10, 2, 38), 0.35);
  assert.equal(M.darkLiveAdj(18, 22, 10, 2, 38), 1.2);
  near(M.darkLiveAdj(34, 5, 30, 5, 18), 0.6, 1e-12);
  near(M.darkLiveAdj(34, 5, 30, 4, 18), 0.85, 1e-12);
  assert.equal(M.darkLiveAdj(34, 5, 10, 4, 38), 1, '4 fouls late is fine');
});

// ---------- game clock
t('ESPN short detail -> game minutes played / left', () => {
  let c = M.darkParseDetail('7:32 - 3rd'); near(c.G, 24 + 12 - (7 + 32 / 60), 1e-9); near(c.R, 48 - c.G, 1e-9); assert.equal(c.label, 'Q3 7:32');
  c = M.darkParseDetail('Halftime'); assert.equal(c.G, 24); assert.equal(c.label, 'Half');
  c = M.darkParseDetail('End of 3rd'); assert.equal(c.G, 36); assert.equal(c.label, 'End Q3');
  c = M.darkParseDetail('45.2 - 4th'); near(c.G, 48 - 45.2 / 60, 1e-9);
  c = M.darkParseDetail('2:10 - OT'); assert.equal(c.period, 5); near(c.R, 2 + 10 / 60, 1e-9); near(c.G, 48 + 5 - (2 + 10 / 60), 1e-9);
  c = M.darkParseDetail('2:00 - 2OT'); assert.equal(c.period, 6); assert.equal(c.label, '2OT 2:00');
  assert.equal(M.darkParseDetail('12/7 - 7:30 PM EST'), null);
});
t('clock from the scoreboard, then the detail, then team minutes', () => {
  let c = M.darkGameClock({ state: 'in', period: 2, clockSec: 300 }); assert.equal(c.G, 19); assert.equal(c.R, 29); assert.equal(c.src, 'clock');
  c = M.darkGameClock({ state: 'in', shortDetail: 'End of 1st' }); assert.equal(c.G, 12); assert.equal(c.src, 'detail');
  c = M.darkGameClock({ state: 'post' }); assert.equal(c.R, 0);
  const rows = [...Array(8)].map((_, i) => ({ team: 'MIA', min: 15 })).concat([...Array(8)].map(() => ({ team: 'IND', min: 15.625 })));
  c = M.darkGameClock({ state: 'in' }, rows); near(c.G, (120 / 5 + 125 / 5) / 2, 1e-9); assert.equal(c.src, 'minutes');
});
t('scoreboard parser keeps the live clock fields', () => {
  const sb = { events: [{ id: '1', date: '2026-12-08T00:00Z', status: { period: 3, clock: 452, displayClock: '7:32', type: { state: 'in', shortDetail: '7:32 - 3rd' } },
    competitions: [{ competitors: [{ homeAway: 'home', team: { abbreviation: 'IND' }, score: '70' }, { homeAway: 'away', team: { abbreviation: 'MIA' }, score: '66' }] }] }] };
  const g = M.parseScoreboardSlate(sb)[0];
  assert.equal(g.period, 3); assert.equal(g.clockSec, 452); assert.equal(g.displayClock, '7:32'); assert.equal(g.homeScore, '70');
  const pre = M.parseScoreboardSlate({ events: [{ ...sb.events[0], status: { type: { state: 'pre' } } }] })[0];
  assert.equal(pre.period, null); assert.equal(pre.clockSec, null);
});

// ---------- picking plays
const read = (id, markets) => ({ athleteId: id, player: `P${id}`, team: 'MIA', opp: 'IND', date: '20261207', markets });
const mk = (rungs) => ({ proj: 20, var: 40, minutes: 34, usualMu: 18, rungs, tags: [] });
t('the play is the milestone with the most Kelly growth, inside the zone', () => {
  const r = read('1', { PTS: mk([{ k: 25, p: 0.40, pb: 0.30 }, { k: 30, p: 0.22, pb: 0.12 }, { k: 35, p: 0.09, pb: 0.04 }, { k: 40, p: 0.03, pb: 0.01 }]) });
  const b = M.darkPick(r, 'PTS');
  assert.equal(b.k, 30, 'the 40% rung is outside the zone and 30+ beats 35+');
  near(b.lift, 0.22 / 0.12, 1e-12);
});
t('the lift used for ranking is capped (a new role alone does not top the list)', () => {
  const r = read('2', { PTS: mk([{ k: 30, p: 0.08, pb: 0.0001 }]) });
  const b = M.darkPick(r, 'PTS');
  near(b.score, M.darkKL(0.08, 0.08 / M.DARK_CFG.liftCap), 1e-12);
});
t('top list: setups only, one per player, best first, at most 12', () => {
  const reads = [...Array(20)].map((_, i) => read(String(i), {
    PTS: mk([{ k: 30, p: 0.10 + i * 0.005, pb: 0.10 }]),
    AST: mk([{ k: 10, p: 0.12, pb: i % 2 ? 0.05 : 0.2 }])
  }));
  const plays = M.darkPlaysFrom(reads);
  const top = M.darkTopList(plays);
  assert.ok(top.length <= 12);
  assert.equal(new Set(top.map(p => p.read.athleteId)).size, top.length, 'one per player');
  assert.ok(top.every(p => p.lift >= M.DARK_CFG.minLift && p.score > 0));
  assert.ok(top.every((p, i) => i === 0 || top[i - 1].score >= p.score), 'sorted');
  const likely = M.darkRank(plays, { sort: 'likely' });
  assert.ok(likely.every((p, i) => i === 0 || likely[i - 1].p >= p.p), 'most likely sorts by chance');
  const pts = M.darkRank(plays, { market: 'PTS', all: true });
  assert.ok(pts.length > 12 && pts.every(p => p.market === 'PTS'));
});
t('records grade at the milestone (hit = reached it)', () => {
  const r = read('7', { PTS: mk([{ k: 35, p: 0.12, pb: 0.06 }]) });
  const pl = M.darkPick(r, 'PTS');
  const rec = M.darkRecord({ id: `20261207|7|PTS|${pl.k}`, read: r, market: 'PTS', ...pl }, 'rebuilt');
  assert.equal(rec.line, 34.5); assert.equal(rec.locked, true);
  M.darkGrade(rec, { min: 36, didNotPlay: false, stats: { pts: 35, reb: 1, ast: 1 } }); assert.equal(rec.status, 'Hit'); assert.equal(rec.actualStat, 35);
  M.darkGrade(rec, { min: 36, didNotPlay: false, stats: { pts: 34 } }); assert.equal(rec.status, 'Miss');
  M.darkGrade(rec, { min: 0, didNotPlay: true, stats: {} }); assert.equal(rec.status, 'Void');
  M.darkGrade(rec, undefined); assert.equal(rec.status, 'Void');
});

// ---------- calibration & storage
t('calibration: bands by the checked chance; log loss and fit sums on the raw-or-usual long-shot set', () => {
  const acc = M.darkCalibEmpty();
  M.darkCalibAdd(acc, 'PTS', 0.05, 0.03, 0, 0.06);
  M.darkCalibAdd(acc, 'PTS', 0.20, 0.10, 1, 0.26);
  M.darkCalibAdd(acc, 'AST', 0.02, 0.25, 1, 0.02);   // checked chance outside the zone, his usual inside: log loss / fit only
  M.darkCalibAdd(acc, 'AST', 0.33, 0.35, 0, 0.36);   // nobody in the zone: ignored
  assert.equal(acc.n, 2); assert.equal(acc.b[0][0], 1); assert.equal(acc.b[4][3], 1);
  assert.deepEqual(acc.m.PTS.map(x => +x.toFixed(4)), [2, 0.25, 1]);
  assert.equal(acc.ll.length, 4); assert.equal(acc.ll[0], 3); assert.equal(acc.t[0], 3);
  near(acc.ll[1], -Math.log(0.95) - Math.log(0.20) - Math.log(0.02), 1e-9);
  near(acc.ll[2], -Math.log(0.97) - Math.log(0.10) - Math.log(0.25), 1e-9);
  near(acc.ll[3], -Math.log(0.94) - Math.log(0.26) - Math.log(0.02), 1e-9);
  const r = M.darkCalibRound(acc);
  M.darkStore.days = { '20261205': r, '20261206': r, '20261201': { v: M.DARK_VERSION, n: 0 }, '20261130': { ...r, v: 1 } };
  const s = M.darkCalibSum();
  assert.equal(s.n, 4, 'old-version days are left out'); assert.equal(s.days, 2); assert.equal(s.b[4][0], 2); assert.equal(s.t[0], 6);
  assert.equal(M.darkCalibSum('20261206').n, 2);
  M.darkStore.days = {};
});
// ---------- tail check
t('tail check: w = 1 is the model, w = 0 is his usual night, a shifts the level', () => {
  near(M.darkCheckWith(0.12, 0.05, { w: 1, a: 0 }), 0.12, 1e-12);
  near(M.darkCheckWith(0.12, 0.05, { w: 0, a: 0 }), 0.05, 1e-12);
  const half = M.darkCheckWith(0.12, 0.05, { w: 0.5, a: 0 });
  assert.ok(half > 0.05 && half < 0.12);
  assert.ok(M.darkCheckWith(0.12, 0.05, { w: 0.5, a: -0.2 }) < half);
  assert.ok(M.darkCheckWith(0.20, 0.05, { w: 0.4, a: 0 }) > M.darkCheckWith(0.12, 0.05, { w: 0.4, a: 0 }), 'still rises with the model');
});
t('tail check starts at the values fitted on this season\'s real games', () => {
  M.darkStore.days = {}; M.darkStore.rev++;
  const cp = M.darkCheckParams('20261210');
  assert.equal(cp.w, M.DARK_CHECK.w0); assert.equal(cp.a, M.DARK_CHECK.a0); assert.equal(cp.n, 0);
});
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const simDays = (wTrue, aTrue, days, perDay, startKey = 20261101) => {
  const out = {};
  for (let d = 0; d < days; d++) {
    const t = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < perDay; i++) {
      const pb = 0.02 + rnd() * 0.25, pm = Math.min(0.6, pb * (0.7 + rnd() * 3));
      const z = M.darkLogit(pb) + aTrue + wTrue * (M.darkLogit(pm) - M.darkLogit(pb));
      M.darkFitAdd(t, pm, pb, rnd() < 1 / (1 + Math.exp(-z)) ? 1 : 0);
    }
    out[String(startKey + d)] = { v: M.DARK_VERSION, n: perDay, t };
  }
  return out;
};
t('tail check recovers a known blend from simulated outcomes (one Newton step)', () => {
  M.darkStore.days = simDays(0.65, -0.25, 25, 1200); M.darkStore.rev++;
  const cp = M.darkCheckParams('20261201');
  near(cp.w, 0.65, 0.08, 'w'); near(cp.a, -0.25, 0.08, 'a');
  assert.equal(cp.n, 25 * 1200);
});
t('tail check: a day only learns from the days before it', () => {
  M.darkStore.days = simDays(0.4, -0.08, 10, 1000, 20261101); M.darkStore.rev++;
  const before = M.darkCheckParams('20261111');
  Object.assign(M.darkStore.days, simDays(1.0, 0.4, 10, 3000, 20261111)); M.darkStore.rev++;
  const same = M.darkCheckParams('20261111'), later = M.darkCheckParams('20261130');
  assert.deepEqual(same, before, 'days on/after the date are ignored');
  assert.ok(later.w > before.w + 0.2, `later days move it: ${later.w} vs ${before.w}`);
});
t('tail check: thin data stays near the start; extreme data stays in bounds', () => {
  M.darkStore.days = simDays(1.0, 0.4, 1, 40); M.darkStore.rev++;
  const cp = M.darkCheckParams('20261130');
  assert.ok(Math.abs(cp.w - M.DARK_CHECK.w0) < 0.15 && Math.abs(cp.a - M.DARK_CHECK.a0) < 0.15, JSON.stringify(cp));
  M.darkStore.days = simDays(3.0, 2.0, 30, 3000); M.darkStore.rev++;
  const ex = M.darkCheckParams('20261231');
  assert.ok(ex.w <= M.DARK_CHECK.wMax && ex.w >= M.DARK_CHECK.wMin && ex.a <= M.DARK_CHECK.aMax && ex.a >= M.DARK_CHECK.aMin, JSON.stringify(ex));
  assert.equal(M.darkTailCheck(0.12, 0.05, '20261231'), M.darkCheckWith(0.12, 0.05, ex));
  M.darkStore.days = {}; M.darkStore.rev++;
});
t('record storage round-trips (settled packed, pending whole)', () => {
  const settled = { id: '20261206|42|PTS|35', date: '20261206', player: 'Franz Wagner', athleteId: '42', team: 'ORL', opp: 'NYK', market: 'PTS', k: 35, p: 0.11, pb: 0.05, proj: 24.1, src: 'live', status: 'Hit', actualStat: 37, lockedAt: '2026-12-07T00:10:00Z', line: 34.5, side: 'Over', locked: true };
  const pending = { id: '20261207|43|AST|10', date: '20261207', player: 'Jalen Suggs', athleteId: '43', team: 'ORL', opp: 'NYK', market: 'AST', k: 10, p: 0.09, pb: 0.04, src: 'live', status: 'Pending', locked: false, eventId: '9', tipISO: 'x' };
  const back = M.unpackDarkLog(JSON.parse(JSON.stringify(M.packDarkLog([settled, pending]))));
  const a = back.find(r => r.status === 'Hit');
  for (const k of ['id', 'date', 'player', 'athleteId', 'team', 'opp', 'market', 'k', 'p', 'pb', 'proj', 'src', 'actualStat', 'lockedAt', 'line', 'side', 'locked']) assert.deepEqual(a[k], settled[k], k);
  assert.deepEqual(back.find(r => r.status === 'Pending'), pending);
  assert.deepEqual(M.unpackDarkLog(null), []);
});
t('only locked, pending plays go to the box-score settler', () => {
  M.darkStore.log = [{ date: '20261207', status: 'Pending', locked: true }, { date: '20261207', status: 'Pending', locked: false }, { date: '20261206', status: 'Hit', locked: true }, { date: '20261206', status: 'Pending', locked: true }];
  const c = M.darkContainers();
  assert.equal(c.length, 2); assert.ok(c.every(x => x.isAutoTrack && x.isDark && x.legs.every(l => l.locked && l.status === 'Pending')));
  M.darkStore.log = [];
});

console.log(`${passed} long-shot unit tests passed`);
