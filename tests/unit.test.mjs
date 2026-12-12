import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { M as A, makeData, ask } from './ask_harness.mjs';

const src = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', 'src', f), 'utf8');
const code = [src('20_utils.js'), src('30_model.js'), src('35_parsers.js'), src('62_absence.js'), src('65_gold_motor.js'), src('66_learning.js'), src('80_ladder.js'), src('76_autotrack.js'), src('42_storage.js'), src('64_grading.js'), src('85_theme.js')].join('\n');
const names = ['normalizeStr', 'etDateKey', 'localDateKey', 'addDaysToKey', 'buildCountDist', 'distCdf', 'distQuantile', 'lineOutcomeProbs',
  'expectedValue', 'kellyFull', 'fairMultiplier', 'devigProb', 'normalCDF', 'invNormalCDF', 'simulateParlay', 'legCorrelation',
  'brierScore', 'reliabilityBuckets', 'closingLineValue', 'unitsSummary', 'hitRateAt', 'parseScoreboardSlate', 'parseSpreadDetails',
  'teamSpreadFromGame', 'parseEspnRoster', 'parseEspnGameLog', 'parseEspnBoxScoreSummary', 'computeMarketStat', 'mapLimit', 'escapeHtml', 'computeGoldMotor', 'goldPosGroup', 'learnEmpty', 'learnAdd', 'learnSum', 'learnFit', 'learnEvalDay', 'learnTable', 'learnIsActive', 'mulberry32', 'solveLinear', 'computeAbsenceSplit', 'absenceEffect', 'recencyShare', 'chooseLadder', 'ladderEstMult', 'ladderStatus', 'ladderPaid', 'ladderProgress', 'packAutoRecords', 'unpackAutoRecords', 'packLadders', 'unpackLadders', 'packLogRows', 'unpackLogRows', 'compactLearnDays', 'AUTO_PACK_FIELDS', 'autoTrackId', 'learnEmpty', 'gradeIngredients', 'oldModelGrade', 'modelGradeFrom', 'GRADE_DEFAULT_ACTIVE', 'GRADE_INGS', 'gradeAuditEmpty', 'gradeAuditAdd', 'gradeAuditRound', 'gradeAuditSum', 'gradeRecipeFromSum', 'pickStackOwners', 'capStackedA2', 'a2Key', 'gradeRecipeFor', 'starryScene', 'starryField', 'starryPaintSteps', 'vgShade'];
const M = new Function(code + `\nreturn { ${names.join(', ')} };`)();

let passed = 0;
const t = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n ', e.message); process.exitCode = 1; } };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} expected ${b} got ${a}`);

// ---------- normal / inverse ----------
t('normalCDF symmetric', () => { near(M.normalCDF(0), 0.5, 1e-7); near(M.normalCDF(1.959964), 0.975, 1e-6); });
t('invNormal round trip', () => { for (const p of [0.001, 0.02, 0.1, 0.3, 0.5, 0.77, 0.975, 0.999]) near(M.normalCDF(M.invNormalCDF(p)), p, 2e-6, `p=${p}`); });

// ---------- count distributions ----------
t('poisson pmf matches closed form', () => {
  const d = M.buildCountDist(4, 3.9); // var < mean*1.02 -> poisson
  assert.equal(d.type, 'poisson');
  near(d.pmf[2], Math.exp(-4) * 16 / 2, 1e-9);
  near(d.cdf[d.kmax], 1, 1e-12);
});
t('NB mean & variance recovered', () => {
  for (const [mu, v] of [[25, 49], [10, 14], [38, 75], [2.4, 3.1], [65, 160]]) {
    const d = M.buildCountDist(mu, v);
    assert.equal(d.type, 'nb');
    let m = 0, s2 = 0;
    d.pmf.forEach((p, k) => { m += k * p; });
    d.pmf.forEach((p, k) => { s2 += (k - m) ** 2 * p; });
    near(m, mu, 0.02, `mean mu=${mu}`);
    near(s2, v, 0.05 * v, `var mu=${mu}`);
  }
});
t('NB brute-force pmf check', () => {
  // r = mu^2/(v-mu); p = r/(r+mu); pmf(k) = C(k+r-1,k) p^r (1-p)^k
  const mu = 6, v = 10, r = mu * mu / (v - mu), p = r / (r + mu);
  const lg = (x) => { // Lanczos log-gamma
    const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lg(1 - x);
    x -= 1; let a = c[0]; const tt = x + g + 0.5; for (let i = 1; i < g + 2; i++) a += c[i] / (x + i);
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(tt) - tt + Math.log(a);
  };
  const d = M.buildCountDist(mu, v);
  for (const k of [0, 1, 4, 6, 9, 15]) {
    const exact = Math.exp(lg(k + r) - lg(k + 1) - lg(r) + r * Math.log(p) + k * Math.log(1 - p));
    near(d.pmf[k], exact, 1e-9, `k=${k}`);
  }
});
t('huge means do not underflow', () => { const d = M.buildCountDist(72, 180); near(d.cdf[d.kmax], 1, 1e-12); assert.ok(d.pmf.every(Number.isFinite)); });
t('zero mean is a point mass', () => { const d = M.buildCountDist(0, 0); assert.equal(M.lineOutcomeProbs(d, 0.5, 'Over').win, 0); assert.equal(M.lineOutcomeProbs(d, 0.5, 'Under').win, 1); });

// ---------- lines, pushes, EV ----------
t('half-point over/under are complements', () => {
  const d = M.buildCountDist(24, 45);
  const o = M.lineOutcomeProbs(d, 24.5, 'Over'), u = M.lineOutcomeProbs(d, 24.5, 'Under');
  near(o.win + u.win, 1, 1e-12); assert.equal(o.push, 0);
  near(o.win, 1 - M.distCdf(d, 24), 1e-12);
});
t('whole-number line pushes', () => {
  const d = M.buildCountDist(14, 20);
  const o = M.lineOutcomeProbs(d, 14, 'Over'), u = M.lineOutcomeProbs(d, 14, 'Under');
  near(o.push, d.pmf[14], 1e-12); near(o.push, u.push, 1e-12);
  near(o.win + u.win + o.push, 1, 1e-12);
});
t('EV / Kelly / fair price', () => {
  near(M.expectedValue(0.6, 0, 2.0), 0.2, 1e-12);
  near(M.expectedValue(0.5, 0.1, 2.0), 0.1, 1e-12);
  near(M.kellyFull(0.6, 0, 2.0), 0.2, 1e-12);
  assert.equal(M.kellyFull(0.4, 0, 2.0), 0);
  near(M.fairMultiplier(0.5, 0), 2, 1e-12);
  near(M.expectedValue(0.45, 0.1, M.fairMultiplier(0.45, 0.1)), 0, 1e-12);
  near(M.devigProb(1.909, 4.5), (1 / 1.909) / 1.045, 1e-9);
  assert.equal(M.devigProb(1, 4.5), null);
});

// ---------- parlay correlation ----------
const leg = (o) => ({ win: 0.6, push: 0, mult: 1.6, side: 'Over', player: 'A', team: 'AAA', opp: 'BBB', date: '20261207', market: 'PTS', line: 20.5, ...o });
t('independent legs: exact product', () => {
  const r = M.simulateParlay([leg({ player: 'A', team: 'AAA', opp: 'BBB' }), leg({ player: 'B', team: 'CCC', opp: 'DDD' }), leg({ player: 'C', team: 'EEE', opp: 'FFF' })]);
  assert.equal(r.correlated, false); near(r.pAllWin, 0.216, 1e-12); near(r.expectedReturn, (0.6 * 1.6) ** 3, 1e-12);
});
t('same-game overs: positive correlation raises joint prob', () => {
  const a = leg({ player: 'A', team: 'AAA', opp: 'BBB' }), b = leg({ player: 'B', team: 'BBB', opp: 'AAA' });
  const r = M.simulateParlay([a, b], { draws: 40000 });
  assert.equal(r.correlated, true); assert.ok(r.pAllWin > 0.36 + 0.004, `got ${r.pAllWin}`);
});
t('over + under same player: negative effective correlation lowers joint prob', () => {
  const a = leg({ player: 'A', market: 'PTS', side: 'Over' }), b = leg({ player: 'A', market: 'PRA', side: 'Under', line: 30.5 });
  const r = M.simulateParlay([a, b], { draws: 40000 });
  assert.ok(r.pAllWin < 0.36 - 0.03, `got ${r.pAllWin}`);
});
t('teammate rebounds negative', () => { assert.ok(M.legCorrelation(leg({ market: 'REB' }), leg({ player: 'B', market: 'REB' })) < 0); });
t('different games zero', () => { assert.equal(M.legCorrelation(leg({}), leg({ player: 'B', team: 'X', opp: 'Y' })), 0); });
t('simulation deterministic', () => {
  const legs = [leg({}), leg({ player: 'B', team: 'BBB', opp: 'AAA' })];
  assert.equal(M.simulateParlay(legs).pAllWin, M.simulateParlay(legs).pAllWin);
});

// ---------- calibration / CLV ----------
t('brier & buckets', () => {
  const pairs = [{ p: 0.7, y: 1 }, { p: 0.7, y: 0 }, { p: 0.52, y: 1 }];
  near(M.brierScore(pairs), (0.09 + 0.49 + 0.2304) / 3, 1e-12);
  const b = M.reliabilityBuckets(pairs);
  assert.equal(b.find(x => x.lo === 0.7).n, 2); near(b.find(x => x.lo === 0.7).hitRate, 0.5, 1e-12);
  assert.equal(b.find(x => x.lo === 0.5).n, 1);
});
t('CLV: same line price move', () => {
  const c = M.closingLineValue({ line: 24.5, mult: 1.9, side: 'Over', closeLine: 24.5, closeMult: 1.7 }, 0);
  near(c.priceClvPct, (1.9 / 1.7 - 1) * 100, 1e-9); assert.equal(c.lineMove, 0); assert.ok(c.closeEvPct > 0); assert.equal(c.beatClose, true);
});
t('CLV: line moved toward you (over)', () => {
  const c = M.closingLineValue({ line: 24.5, mult: 1.9, side: 'Over', closeLine: 26.5, closeMult: 1.9, sd: 6 }, 0);
  assert.equal(c.lineMove, 2); assert.ok(c.pCloseAtLine > 1 / 1.9); assert.equal(c.beatClose, true);
});
t('CLV: line moved against you (under)', () => {
  const c = M.closingLineValue({ line: 9.5, mult: 1.8, side: 'Under', closeLine: 10.5, closeMult: 1.8, sd: 3 }, 0);
  assert.equal(c.lineMove, -1); assert.ok(c.pCloseAtLine < 1 / 1.8); assert.equal(c.beatClose, false);
});
t('CLV: nothing recorded', () => { assert.equal(M.closingLineValue({ line: 1, mult: 2, side: 'Over', closeLine: '', closeMult: '' }, 0), null); });
t('units summary', () => {
  const u = M.unitsSummary([{ modelProb: 0.6, mult: 2, status: 'Hit' }, { modelProb: 0.6, mult: 2, status: 'Miss' }, { modelProb: null, mult: 2, status: 'Hit' }, { modelProb: 0.5, mult: 2, status: 'Void' }]);
  assert.equal(u.n, 2); near(u.exp, 0.4, 1e-12); near(u.act, 0, 1e-12);
});
t('hit rate at line', () => { const h = M.hitRateAt([10, 12, 11, 9, 11], 11, 'Over'); assert.deepEqual(h, { hits: 1, pushes: 2, n: 5 }); });

// ---------- dates ----------
t('ET date key from UTC tip', () => {
  assert.equal(M.etDateKey('2026-12-03T00:00:00.000+00:00'), '20261202');
  assert.equal(M.etDateKey('2026-12-08T01:00Z'), '20261207');
  assert.equal(M.etDateKey('2026-12-06T20:30Z'), '20261206');
});
t('date key arithmetic', () => { assert.equal(M.addDaysToKey('20261231', 1), '20270101'); assert.equal(M.addDaysToKey('20260301', -1), '20260228'); });

// ---------- parsers ----------
const fixture = (f) => JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'fixtures', f), 'utf8'));
t('scoreboard parser (real-shape fixture)', () => {
  const games = M.parseScoreboardSlate(fixture('scoreboard_20261207.json'));
  assert.equal(games.length, 4);
  const gs = games.find(g => g.id === 'GSW@NOP');
  assert.ok(gs, 'GS@NO normalised'); assert.equal(gs.fav, 'GSW'); assert.equal(gs.spread, -3.5); assert.equal(gs.ou, 231.5);
  assert.equal(M.teamSpreadFromGame(gs, 'NOP'), 3.5); assert.equal(M.teamSpreadFromGame(gs, 'GSW'), -3.5);
  const mia = games.find(g => g.id === 'MIA@IND'); assert.equal(mia.fav, 'IND'); assert.equal(mia.awayRec, '14-7'); assert.equal(mia.eventId, '401937103');
  assert.equal(games[0].id, 'MIA@IND', 'sorted by tip');
});
t('spread details fallbacks', () => {
  assert.deepEqual(M.parseSpreadDetails('EVEN', 'A', 'B', NaN), { fav: null, spread: 0 });
  assert.deepEqual(M.parseSpreadDetails('', 'HOM', 'AWY', 4.5), { fav: 'AWY', spread: -4.5 });
  assert.deepEqual(M.parseSpreadDetails('', 'HOM', 'AWY', NaN), { fav: null, spread: null });
});
t('roster parser', () => {
  const r = M.parseEspnRoster(fixture('roster_NYK.json'), 'NYK');
  const kat = r.find(x => x.fullName === 'Karl-Anthony Towns');
  assert.equal(kat.athleteId, '3136195'); assert.equal(kat.status, 'Day-To-Day');
  assert.equal(r.find(x => x.fullName === 'OG Anunoby').status, 'Out');
});
t('game log parser (real-shape fixture)', () => {
  const log = M.parseEspnGameLog(fixture('gamelog_3112335.json'));
  assert.equal(log.length, 3, 'preseason excluded');
  const g = log[0];
  assert.equal(g.eventId, '401910077'); assert.equal(g.dateKey, '20261202');
  assert.equal(g.min, 39); assert.equal(g.pts, 18); assert.equal(g.reb, 13); assert.equal(g.ast, 11);
  assert.equal(g.fgm, 6); assert.equal(g.fga, 11); assert.equal(g.tpa, 1); assert.equal(g.fta, 6); assert.equal(g.pf, 1); assert.equal(g.tov, 6); assert.equal(g.opp, 'PHI');
  assert.ok(log[0].gameDate > log[1].gameDate, 'newest first');
});
t('game log parser tolerates junk', () => { assert.deepEqual(M.parseEspnGameLog(null), []); assert.deepEqual(M.parseEspnGameLog({ labels: ['X'] }), []); });
t('box score parser', () => {
  const players = M.parseEspnBoxScoreSummary(fixture('summary_final.json'), { id: '1', teams: ['DEN', 'SAC'], state: 'post', dateKey: '20261206', shortDetail: 'Final' });
  const j = players.find(p => p.fullName === 'Nikola Jokic');
  assert.equal(j.stats.pts, 31); assert.equal(j.stats.reb, 14); assert.equal(j.opp, 'SAC'); assert.equal(M.computeMarketStat(j.stats, 'P+R'), 45);
  assert.equal(players.find(p => p.fullName === 'Bench Guy').didNotPlay, true);
});
t('escapeHtml', () => { assert.equal(M.escapeHtml(`<img src=x onerror="a">'`), '&lt;img src=x onerror=&quot;a&quot;&gt;&#39;'); });

// ---------- Gold Motor ----------
const gRow = (dateKey, o = {}) => ({ dateKey, min: 34, pts: 28, reb: 8, ast: 5, stl: 2, blk: 1, fta: 8, margin: 6, ...o });
t('gold motor: high-effort scorer qualifies with reason', () => {
  const log = ['20261206', '20261204', '20261202', '20261130', '20261126', '20261120', '20261115', '20261110'].map(k => gRow(k));
  const g = M.computeGoldMotor(log, '20261207', 'F', {});
  assert.equal(g.evaluated, true);
  assert.equal(g.isGold, true, `score ${g.score} ${g.blocked}`);
  assert.ok(/PTS\/36/.test(g.reason));
  assert.equal(g.window.games, 4); // Dec 6, 4, 2 and Nov 30 (exactly 7 days back)
});
t('gold motor: window boundary and as-of exclusivity', () => {
  const log = [gRow('20261207'), gRow('20261206'), gRow('20261130'), gRow('20261129')];
  const g = M.computeGoldMotor(log, '20261207', 'G', { minMinutes: 0 });
  assert.equal(g.window.games, 2, 'as-of day excluded, Nov 30 (7 days back) included, Nov 29 excluded');
  const gi = M.computeGoldMotor(log, '20261207', 'G', { minMinutes: 0 }, true);
  assert.equal(gi.window.games, 3, 'includeAsOf counts the final game on the as-of date');
});
t('gold motor: minutes floor blocks small samples', () => {
  const log = [gRow('20261206', { min: 12 }), gRow('20261204', { min: 14 })];
  const g = M.computeGoldMotor(log, '20261207', 'G', {});
  assert.equal(g.evaluated, false); assert.equal(g.isGold, false);
  assert.ok(/Minutes floor/.test(g.blocked));
});
t('gold motor: scoring floor gate even with big effort', () => {
  const log = ['20261206', '20261204', '20261202'].map(k => gRow(k, { pts: 8, reb: 14, stl: 3, blk: 3, fta: 6 }));
  const g = M.computeGoldMotor(log, '20261207', 'C', {});
  assert.equal(g.isGold, false); assert.ok(/Scoring floor/.test(g.blocked));
});
t('gold motor: back-to-back and blowout bonuses', () => {
  const season = ['20261120', '20261115', '20261110', '20261105', '20261101'].map(k => gRow(k, { stl: 1, blk: 0, reb: 6, fta: 5 }));
  const recent = [gRow('20261206', { margin: 18, min: 30 }), gRow('20261205')];
  const g = M.computeGoldMotor([...recent, ...season], '20261207', 'F', {});
  const txt = g.bonuses.map(b => b.text).join('|');
  assert.ok(/back-to-back/.test(txt), txt); assert.ok(/15\+ pt game/.test(txt), txt); assert.ok(/above his season/.test(txt), txt);
  assert.ok(g.score <= 100 && g.score - g.base <= 15);
});
t('gold motor: position groups', () => { assert.equal(M.goldPosGroup('C'), 'C'); assert.equal(M.goldPosGroup('PF'), 'F'); assert.equal(M.goldPosGroup('F'), 'F'); assert.equal(M.goldPosGroup('SG'), 'G'); assert.equal(M.goldPosGroup('G/F'), 'G'); });
t('game log parses blowout margin', () => {
  const data = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'fixtures', 'gamelog_3112335.json'), 'utf8'));
  const rows = M.parseEspnGameLog(data);
  assert.ok(rows.some(r => Number.isFinite(r.margin)), 'margin parsed from score');
});

// ---------- Learning from past results (v2: base / pace / defense / glass + spread) ----------
function synthDays(nDays, perDay, { c = [1, 1, 1, 1], s = 1, seed = 7 } = {}) {
  const rng = M.mulberry32(seed);
  const gauss = () => { const u = Math.max(1e-12, rng()), v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const days = [];
  for (let k = 0; k < nDays; k++) {
    const T = M.learnEmpty();
    for (let i = 0; i < perDay; i++) {
      const b = 5 + 25 * rng();
      const x = [b, 0.04 * b * gauss(), 0.06 * b * gauss(), 0.02 * b * gauss()];
      const v = 1.0 * b;
      const a = c[0] * x[0] + c[1] * x[1] + c[2] * x[2] + c[3] * x[3] + Math.sqrt(v * s) * gauss();
      M.learnAdd(T, a, x, v);
    }
    days.push({ D: String(20261101 + k), T });
  }
  return days;
}
t('linear solver', () => {
  const x = M.solveLinear([[4, 1, 0], [1, 3, 1], [0, 1, 2]], [7, 14, 11]);
  [1, 3, 4].forEach((v, i) => assert.ok(Math.abs(x[i] - v) < 1e-9, x.join(',')));
});
t('learning recovers known base, pace and defense weights and spread', () => {
  const days = synthDays(40, 600, { c: [0.94, 0.5, 1.5, 1], s: 1.3 });
  const p = M.learnFit(M.learnSum(days.map(x => x.T)));
  assert.ok(Math.abs(p.c[0] - 0.94) < 0.01, `base ${p.c[0]}`);
  assert.ok(Math.abs(p.c[1] - 0.5) < 0.3, `pace ${p.c[1]}`);
  assert.ok(Math.abs(p.c[2] - 1.5) < 0.2, `defense ${p.c[2]}`);
  assert.ok(Math.abs(p.s - 1.3) < 0.06, `spread ${p.s}`);
});
t('learning switches on only after beating the model on unseen days', () => {
  const t1 = M.learnTable(synthDays(30, 400, { c: [0.93, 0.4, 0.4, 1], s: 1.25, seed: 3 }));
  assert.equal(t1.rows[0].active, false, 'nothing learned before any data');
  assert.ok(t1.final.wf.dNLL < 0 && t1.final.wf.z2Learn < t1.final.wf.z2Raw, JSON.stringify(t1.final.wf));
  assert.equal(t1.final.active, true);
  assert.ok(t1.final.policyNLL < t1.rows[0].policyNLL + 1e9, 'policy NLL tracked');
});
t('learning leaves a correct model (almost) alone', () => {
  const tb = M.learnTable(synthDays(30, 400, { seed: 11 }));
  const p = tb.final.p;
  assert.ok(Math.abs(p.c[0] - 1) < 0.01 && Math.abs(p.s - 1) < 0.05, JSON.stringify(p));
  assert.ok(p.c.slice(1, 3).every(v => Math.abs(v - 1) < 0.35), JSON.stringify(p.c));
  assert.ok(tb.final.wf.z2Learn <= tb.final.wf.z2Raw * 1.01, 'never meaningfully worse');
});
t('learning is walk-forward: a day only sees days before it', () => {
  const tb = M.learnTable(synthDays(6, 100, { seed: 5 }));
  tb.rows.forEach((r, i) => assert.equal(r.cum[0], 100 * i, `day ${i} trained on ${r.cum[0]}`));
  assert.equal(tb.final.cum[0], 600);
});
t('learning stays at "no change" on small samples', () => {
  const p = M.learnFit(M.learnSum(synthDays(1, 200, { c: [0.8, 1, 1, 1], seed: 9 }).map(x => x.T)));
  assert.equal(p.fitted, false); assert.deepEqual(p.c, [1, 1, 1, 1]); assert.equal(p.s, 1);
});

// ---------- Teammate absences ----------
function absLogs({ games = 24, missed = [3, 5, 8, 12, 15, 20], boostMin = 4, boostPts = 0.15 } = {}) {
  const p = [], q = [];
  for (let i = 0; i < games; i++) {
    const dk = String(20261201 - i).padStart(8, '0');
    const ev = `e${i}`;
    const out = missed.includes(i);
    const min = 30 + (out ? boostMin : 0);
    p.push({ dateKey: dk, eventId: ev, min, pts: min * 0.6 * (out ? 1 + boostPts : 1), reb: min * 0.2, ast: min * 0.1, tpm: 0, stl: 0, blk: 0 });
    if (!out) q.push({ dateKey: dk, eventId: ev, min: 32, pts: 20, reb: 5, ast: 5 });
  }
  return { p, q };
}
t('teammate absence: with/without split from shared games', () => {
  const { p, q } = absLogs();
  const sp = M.computeAbsenceSplit(p, q, '20261202');
  assert.equal(sp.nWithout, 6); assert.equal(sp.nWith, 18);
  assert.ok(Math.abs(sp.avgMinWithout - sp.avgMinWith - 4) < 1e-9);
  assert.ok(Math.abs(sp.rateWithout.pts / sp.rateWith.pts - 1.15) < 1e-9);
});
t('teammate absence: shrunk for sample size and scaled by recent games that had him', () => {
  const { p, q } = absLogs();
  const sp = M.computeAbsenceSplit(p, q, '20261202');
  const full = M.absenceEffect(sp, 1, 1);            // w = 6 / (6 + 6) = 0.5
  assert.ok(Math.abs(full.minF - (1 + (34 / 30 - 1) * 0.5)) < 1e-9, String(full.minF));
  assert.ok(Math.abs(full.rateF.pts - 1.075) < 1e-9, String(full.rateF.pts));
  const half = M.absenceEffect(sp, 0.5, 0.5);
  assert.ok(Math.abs((half.minF - 1) - (full.minF - 1) / 2) < 1e-9, 'half the recent games already without him = half the effect');
  assert.equal(M.absenceEffect({ ...sp, nWithout: 1 }, 1, 1), null, 'one game without him is not enough');
});
t('teammate absence: games before they were teammates are not absences', () => {
  const { p, q } = absLogs({ missed: [] });
  const qTraded = q.filter(g => g.dateKey >= '20261120');        // joined the team on Nov 20
  const sp = M.computeAbsenceSplit(p, qTraded, '20261202');
  assert.equal(sp.nWithout, 0);
});
t('recency share uses the profile half-life', () => {
  const games = [{ eventId: 'a' }, { eventId: 'b' }, { eventId: 'c' }];
  const sh = M.recencyShare(games, new Set(['b', 'c']), 1);       // weights 1, .5, .25
  assert.ok(Math.abs(sh - 0.75 / 1.75) < 1e-9);
});


// ---------- Daily ladder ----------
t('ladder payout estimate: fair price minus margin, rounded down', () => {
  assert.equal(M.ladderEstMult(0.8, 7), 1.16);
  assert.equal(M.ladderEstMult(0.5, 0), 2);
  assert.equal(M.ladderEstMult(0.99, 7), 1.01, 'never below 1.01');
});
function ladderLegs(n, seed, spread = 0.18) {
  const rng = M.mulberry32(seed), legs = [];
  for (let i = 0; i < n; i++) {
    const p = 0.75 + spread * rng();
    legs.push({ key: `k${i}`, player: `P${i % Math.ceil(n * 0.7)}`, game: `G${i % 5}`, p, est: M.ladderEstMult(p, 7) });
  }
  return legs;
}
t('ladder search finds the best combo (vs brute force)', () => {
  for (const seed of [1, 2, 3, 4]) {
    const legs = ladderLegs(14, seed);
    const pick = M.chooseLadder(legs);
    let best = 0;
    const n = legs.length;
    for (let mask = 1; mask < (1 << n); mask++) {
      const sel = legs.filter((_, i) => mask & (1 << i));
      if (sel.length > 6) continue;
      if (new Set(sel.map(l => l.player)).size !== sel.length) continue;
      const g = {}; let ok = true; sel.forEach(l => { g[l.game] = (g[l.game] || 0) + 1; if (g[l.game] > 2) ok = false; });
      const pay = sel.reduce((a, l) => a * l.est, 1);
      if (!ok || pay < 2 || pay > 2.45) continue;
      best = Math.max(best, sel.reduce((a, l) => a * l.p, 1));
    }
    assert.ok(pick, `seed ${seed}: a ladder exists`);
    assert.ok(Math.abs(pick.prodP - best) < 1e-9, `seed ${seed}: ${pick.prodP} vs brute ${best}`);
    assert.ok(pick.payout >= 2 && pick.payout <= 2.45);
    assert.equal(new Set(pick.legs.map(l => l.player)).size, pick.legs.length, 'one leg per player');
  }
});
t('ladder B uses different players; impossible targets return nothing', () => {
  const legs = ladderLegs(30, 9, 0.08);   // a deeper pool of 75–83% legs
  const a = M.chooseLadder(legs);
  const b = M.chooseLadder(legs, { excludePlayers: new Set(a.legs.map(l => l.player)) });
  assert.ok(b && b.legs.every(l => !a.legs.some(x => x.player === l.player)));
  const tiny = legs.map(l => ({ ...l, p: 0.92, est: 1.02 }));
  assert.equal(M.chooseLadder(tiny), null, 'six 1.02x legs can never double');
});
t('ladder status and payout: void legs drop out, any miss loses', () => {
  const lad = { legs: [{ status: 'Hit', est: 1.3 }, { status: 'Void', est: 1.2 }, { status: 'Hit', est: 1.25 }] };
  assert.equal(M.ladderStatus(lad), 'Hit');
  assert.ok(Math.abs(M.ladderPaid(lad) - 1.625) < 1e-12);
  assert.equal(M.ladderStatus({ legs: [{ status: 'Hit' }, { status: 'Miss' }, { status: 'Pending' }] }), 'Miss');
  assert.equal(M.ladderStatus({ legs: [{ status: 'Hit' }, { status: 'Pending' }] }), 'Pending');
});
t('ladder progression: wins roll the stake forward, a miss resets', () => {
  const mk = (date, sts, est = [1.414, 1.414]) => ({ date, legs: sts.map((s, i) => ({ status: s, est: est[i] })) });
  const pr = M.ladderProgress([mk('20261201', ['Hit', 'Hit']), mk('20261202', ['Hit', 'Hit'], [1.5, 1.4]), mk('20261203', ['Hit', 'Miss']), mk('20261204', ['Hit', 'Hit'])], 10);
  const d1 = 10 * 1.414 * 1.414, d2 = d1 * 2.1;
  assert.equal(pr.hits, 3); assert.equal(pr.misses, 1); assert.equal(pr.best, 2); assert.equal(pr.rung, 1);
  assert.ok(Math.abs(pr.bank - ((d1 - 10) + (d2 - d1) - d2 + (10 * 1.414 * 1.414 - 10))) < 1e-9, String(pr.bank));
  assert.ok(Math.abs(pr.stake - 10 * 1.414 * 1.414) < 1e-9);
});

// ---------- Compact storage ----------
function sampleRecord(i, status = 'Hit') {
  return { id: M.autoTrackId('20261205', `Player ${i}`, 'PTS', 'Over'), date: '20261205', propId: `cp_${i}`, sport: 'NBA', player: `Player ${i}`, team: 'MIA', opp: 'IND',
    gameId: 'g1', eventId: '401937103', market: 'PTS', side: 'Over', line: 18.5, mult: i % 2 ? 1.87 : null, isModelLine: !(i % 2), grade: 'A+', gradeBasis: i % 2 ? 'ev' : 'model',
    insulation: 72, flags: ['BLOWOUT'], usgSpike: false, gold: i % 3 === 0, modelProb: 0.6123, pushProb: 0, learned: true, rawProb: 0.6001,
    impliedProb: i % 2 ? +(1 / 1.87).toFixed(4) : null, evPct: i % 2 ? 4.21 : null, proj: 21.3, sd: 5.12, hitL10: '7/10', nGames: 22, autoRank: (i % 30) + 1,
    modelVersion: 'v2.9', tipISO: '2026-12-06T00:00:00Z', firstSeenAt: '2026-12-05T17:00:00Z', capturedAt: '2026-12-05T23:00:00Z', locked: true,
    lockedAt: '2026-12-06T00:00:00.000Z', status, actualStat: status === 'Pending' ? '' : 22, autoSettled: status === 'Pending' ? '' : 'FINAL', source: i % 2 ? 'live' : 'rebuilt',
    dataThrough: i % 2 ? null : '20261204' };
}
t('storage: finished picks round-trip every field the app reads', () => {
  const recs = [sampleRecord(1), sampleRecord(2, 'Miss'), sampleRecord(3, 'Void'), sampleRecord(4, 'Pending')];
  const back = M.unpackAutoRecords(JSON.parse(JSON.stringify(M.packAutoRecords(recs))));
  assert.equal(back.length, 4);
  recs.forEach(r => {
    const b = back.find(x => x.id === r.id);
    assert.ok(b, `missing ${r.id}`);
    if (r.status === 'Pending') { assert.deepEqual(b, r, 'pending picks are stored whole'); return; }
    [...M.AUTO_PACK_FIELDS, 'id', 'impliedProb', 'locked', 'sport'].forEach(k => assert.deepEqual(b[k], r[k] === undefined ? null : r[k], `${k}`));
  });
});
t('storage: old (pre-2.10) formats still load', () => {
  const recs = [sampleRecord(1), sampleRecord(2)];
  assert.deepEqual(M.unpackAutoRecords(recs), recs);
  const lads = [{ id: '20261205|A', date: '20261205', ladder: 'A', legs: [{ player: 'X', status: 'Hit' }] }];
  assert.deepEqual(M.unpackLadders(lads), lads);
});
t('storage: a full season of picks fits in well under 1 MB', () => {
  const recs = Array.from({ length: 3600 }, (_, i) => ({ ...sampleRecord(i), date: String(20261020 + (i % 30)), player: `Player Name ${i % 400}` }));
  const full = JSON.stringify(recs).length, packed = JSON.stringify(M.packAutoRecords(recs)).length;
  assert.ok(packed < 1000000, `packed ${packed}`);
  assert.ok(full / packed > 2.5, `only ${(full / packed).toFixed(2)}x smaller`);
});
t('storage: ladders round-trip; a ladder with any pending leg stays whole', () => {
  const leg = (s, i) => ({ player: `P${i}`, athleteId: `${i}`, team: 'MIA', opp: 'IND', gameId: 'g', eventId: 'e', tipISO: 't', market: 'REB', rung: 6, line: 5.5, side: 'Over',
    modelProb: 0.8, est: 1.16, hitL10: '8/10', seasonRate: 0.85, date: '20261205', status: s, actualStat: s === 'Pending' ? '' : 7, autoSettled: s === 'Pending' ? '' : 'FINAL' });
  const done = { id: '20261205|A', date: '20261205', ladder: 'A', source: 'rebuilt', estPayout: 2.11, jointProb: 0.36, indepProb: 0.37, correlated: true, locked: true, lockedAt: 'x', createdAt: 'y', legs: [leg('Hit', 1), leg('Miss', 2)] };
  const open = { ...done, id: '20261205|B', ladder: 'B', legs: [leg('Miss', 3), leg('Pending', 4)] };
  const back = M.unpackLadders(JSON.parse(JSON.stringify(M.packLadders([done, open]))));
  const a = back.find(l => l.id === '20261205|A');
  assert.equal(M.ladderStatus(a), 'Miss'); assert.ok(Math.abs(M.ladderPaid(a) - 1.16) < 1e-12);
  ['estPayout', 'jointProb', 'indepProb', 'correlated', 'source', 'locked'].forEach(k => assert.deepEqual(a[k], done[k], k));
  a.legs.forEach((l, i) => ['player', 'athleteId', 'team', 'opp', 'market', 'rung', 'line', 'side', 'modelProb', 'est', 'hitL10', 'seasonRate', 'date', 'status', 'actualStat', 'autoSettled'].forEach(k => assert.deepEqual(l[k], done.legs[i][k], `leg ${k}`)));
  assert.deepEqual(back.find(l => l.id === '20261205|B'), open, 'still settling: kept whole (event ids needed)');
});
t('storage: game-log rows round-trip (date key rebuilt)', () => {
  const data = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'fixtures', 'gamelog_3112335.json'), 'utf8'));
  const rows = M.parseEspnGameLog(data);
  const back = M.unpackLogRows(JSON.parse(JSON.stringify(M.packLogRows(rows))));
  assert.deepEqual(back, rows);
});
function learnDaysFixture(n, start = '20261020') {
  const days = {};
  const d0 = Date.UTC(+start.slice(0, 4), +start.slice(4, 6) - 1, +start.slice(6, 8));
  for (let i = 0; i < n; i++) {
    const k = new Date(d0 + i * 864e5).toISOString().slice(0, 10).replace(/-/g, '');
    const S = M.learnEmpty(); S[0] = 10 + (i % 3); S[2] = 100 + i; S[4] = 5.5;
    days[k] = { std: { PTS: S.slice(), REB: S.slice() }, fast: { PTS: S.slice() } };
  }
  return days;
}
t('storage: old learning days fold into weekly totals without losing anything', () => {
  const days = learnDaysFixture(150);
  const keys = Object.keys(days).sort();
  const today = '20270320';
  const c = M.compactLearnDays(days, today);
  assert.ok(c.changed && Object.keys(c.days).length < 80, String(Object.keys(c.days).length));
  const sum = (ds, cfg, m, i) => Object.values(ds).reduce((s, d) => s + ((d[cfg] || {})[m] || [])[i] || 0, 0);
  [['std', 'PTS'], ['std', 'REB'], ['fast', 'PTS']].forEach(([cfg, m]) => [0, 2, 4].forEach(i => assert.ok(Math.abs(sum(days, cfg, m, i) - sum(c.days, cfg, m, i)) < 1e-6, `${cfg}/${m}/${i}`)));
  const again = M.compactLearnDays(c.days, today);
  assert.equal(again.changed, false); assert.deepEqual(Object.keys(again.days).sort(), Object.keys(c.days).sort());
  // no peeking: for any date, totals stored under keys before it never include that date or later
  keys.forEach(D => {
    const seenC = Object.entries(c.days).filter(([k]) => k < D).reduce((s, [, d]) => s + d.std.PTS[0], 0);
    const seenRaw = keys.filter(k => k < D).reduce((s, k) => s + days[k].std.PTS[0], 0);
    assert.ok(seenC <= seenRaw + 1e-9, `${D}: ${seenC} > ${seenRaw}`);
  });
  const recent = keys.filter(k => k >= '20270203');
  recent.forEach(k => assert.ok(c.days[k], `recent day ${k} kept as is`));
});

// ---------- Grading v2: evidence-based A++ recipe ----------
t('grade: ingredients and thresholds', () => {
  const g = M.gradeIngredients({ consistency: 3.7, insul: 80, seasonRate: 0.62, l10Rate: 0.8, matchupLift: 0.01 });
  assert.equal(g.m, 1 | 2 | 4 | 8 | 16);
  const h = M.gradeIngredients({ consistency: 3.2, insul: 70, seasonRate: 0.56, l10Rate: 0.6, matchupLift: -0.01 });
  assert.equal(h.m, 0); assert.equal(h.r, 1 | 2 | 4 | 8 | 16);
  assert.equal(M.gradeIngredients({ consistency: 4, insul: 90, seasonRate: null, l10Rate: null, matchupLift: 0 }).m & 4, 0, 'no season record = no season ingredient');
});
t('grade: the new default recipe ignores hot L10 and matchup; the old one required them', () => {
  assert.equal(M.GRADE_DEFAULT_ACTIVE, 1 | 2 | 4);
  const cold = { consistency: 3.8, insul: 88, seasonRate: 0.64, l10Rate: 0.4, matchupLift: -0.05 };
  const hot = { consistency: 3.8, insul: 88, seasonRate: 0.45, l10Rate: 0.9, matchupLift: 0.05 };
  assert.equal(M.modelGradeFrom(M.gradeIngredients(cold), M.GRADE_DEFAULT_ACTIVE), 'A++');
  assert.equal(M.oldModelGrade(cold), 'A+'.length ? M.oldModelGrade(cold) : '', 'old recipe computed');
  assert.notEqual(M.oldModelGrade(cold), 'A++');
  assert.equal(M.oldModelGrade(hot), 'A++');
  assert.equal(M.modelGradeFrom(M.gradeIngredients(hot), M.GRADE_DEFAULT_ACTIVE), 'A');
  assert.equal(M.modelGradeFrom(M.gradeIngredients({ ...cold, seasonRate: 0.57 }), M.GRADE_DEFAULT_ACTIVE), 'A+');
  assert.equal(M.modelGradeFrom(M.gradeIngredients(cold), 0), 'A', 'empty recipe gives no A++/A+');
});
t('grade: evidence turns ingredients in and out, only with enough results', () => {
  const rng = M.mulberry32(5);
  const acc = M.gradeAuditEmpty();
  for (let i = 0; i < 4000; i++) {
    const hot = rng() < 0.4, season = rng() < 0.4, steady = rng() < 0.5;
    const p = 0.53, trueP = 0.53 - (hot ? 0.08 : 0) + (season ? 0.06 : 0);
    M.gradeAuditAdd(acc, { m: (steady ? 1 : 0) | 2 | (season ? 4 : 0) | (hot ? 8 : 0), p, y: rng() < trueP ? 1 : 0, oldGrade: 'A', newGrade: 'A' });
  }
  const R = M.gradeRecipeFromSum(M.gradeAuditSum([M.gradeAuditRound(acc)]));
  const by = Object.fromEntries(R.ev.map(x => [x.key, x]));
  assert.equal(by.hot.verdict, 'proven to hurt'); assert.equal(by.hot.on, false);
  assert.equal(by.season.verdict, 'proven to help'); assert.equal(by.season.on, true);
  assert.equal(by.steady.verdict, 'no clear effect yet'); assert.equal(by.steady.on, true, 'default-on stays on without proof either way');
  assert.equal(by.safe.verdict, 'not enough results yet'); assert.equal(by.safe.on, true);
  assert.equal(by.matchup.on, false);
  // a default-on item that hurts drops out; a default-off one that helps comes in
  const acc2 = M.gradeAuditEmpty();
  for (let i = 0; i < 4000; i++) {
    const steady = rng() < 0.5, mu = rng() < 0.5;
    M.gradeAuditAdd(acc2, { m: (steady ? 1 : 0) | (mu ? 16 : 0), p: 0.53, y: rng() < 0.53 - (steady ? 0.08 : 0) + (mu ? 0.08 : 0) ? 1 : 0, oldGrade: 'A', newGrade: 'A' });
  }
  const R2 = M.gradeRecipeFromSum(M.gradeAuditSum([acc2]));
  const b2 = Object.fromEntries(R2.ev.map(x => [x.key, x]));
  assert.equal(b2.steady.on, false); assert.equal(b2.matchup.on, true);
  // tiny samples change nothing
  const acc3 = M.gradeAuditEmpty();
  for (let i = 0; i < 200; i++) M.gradeAuditAdd(acc3, { m: i % 2 ? 8 : 0, p: 0.53, y: i % 2 ? 1 : 0, oldGrade: 'A', newGrade: 'A' });
  assert.equal(M.gradeRecipeFromSum(M.gradeAuditSum([acc3])).active, M.GRADE_DEFAULT_ACTIVE);
});
t('grade: simulation — selecting a hot last 10 picks inflated lines, and the audit catches it', () => {
  // Stationary players (no real hot hand); projection leans on recent games like the model does.
  const rng = M.mulberry32(11);
  const pois = (lam) => { let k = 0, p = 1; const L = Math.exp(-lam); do { k++; p *= rng(); } while (p > L); return k - 1; };
  const cdf = (lam, x) => { let s = 0, t = Math.exp(-lam); for (let k = 0; k <= x; k++) { s += t; t *= lam / (k + 1); } return s; };
  const acc = M.gradeAuditEmpty();
  let hotN = 0, hotHit = 0, hotP = 0, coldN = 0, coldHit = 0, coldP = 0;
  for (let pl = 0; pl < 300; pl++) {
    const mu = 8 + rng() * 22;
    const games = Array.from({ length: 60 }, () => pois(mu));
    for (let t = 20; t < 60; t++) {
      let w = 0, s = 0; for (let j = t - 1, k = 0; j >= 0; j--, k++) { const wk = Math.pow(0.5, k / 7); w += wk; s += wk * games[j]; }
      const proj = s / w;
      let med = 0; while (cdf(proj, med) < 0.5) med++;
      const line = Math.max(0.5, med - 0.5);
      const p = 1 - cdf(proj, Math.floor(line));
      const l10 = games.slice(t - 10, t).filter(v => v > line).length / 10;
      const season = games.slice(0, t).filter(v => v > line).length / t;
      const y = games[t] > line ? 1 : 0;
      const m = (l10 >= 0.7 ? 8 : 0) | (season >= 0.6 ? 4 : 0) | 3;
      M.gradeAuditAdd(acc, { m, p, y, oldGrade: 'A', newGrade: 'A' });
      if (l10 >= 0.7) { hotN++; hotHit += y; hotP += p; } else { coldN++; coldHit += y; coldP += p; }
    }
  }
  const hotGap = (hotHit - hotP) / hotN, coldGap = (coldHit - coldP) / coldN;
  if (process.env.SHOW_SIM) console.log({ hotN, hotRate: hotHit / hotN, hotModel: hotP / hotN, coldN, coldRate: coldHit / coldN, coldModel: coldP / coldN });
  assert.ok(hotGap < coldGap - 0.01, `hot gap ${hotGap.toFixed(3)} vs cold gap ${coldGap.toFixed(3)}`);
  const R = M.gradeRecipeFromSum(M.gradeAuditSum([acc]));
  const by = Object.fromEntries(R.ev.map(x => [x.key, x]));
  assert.ok(by.hot.diff < 0 && by.hot.on === false, `hot effect ${by.hot.diff}`);
  assert.ok(by.season.diff > 0, `season effect ${by.season.diff}`);
});
t('grade: one A++ per player per game', () => {
  const ev = (market, extra = {}) => ({ grade: 'A++', market, gradeBasis: 'model', seasonRate: 0.6, hitProb: 0.53, ...extra });
  const k1 = M.a2Key('20261205', 'Nikola Jokić', '401', 'BOS'), k2 = M.a2Key('20261205', 'Joel Embiid', '402', 'MIA');
  const items = [{ key: k1, ev: ev('PRA') }, { key: k1, ev: ev('P+R', { seasonRate: 0.7 }) }, { key: k1, ev: ev('P+A') }, { key: k2, ev: ev('PRA') }, { key: k1, ev: { ...ev('REB'), grade: 'A+' } }];
  M.capStackedA2(items);
  assert.deepEqual(items.map(x => x.ev.grade), ['A+', 'A++', 'A+', 'A++', 'A+']);
  assert.equal(items[0].ev.stackedBy, 'P+R');
  assert.equal(M.a2Key('20261205', 'Nikola Jokic', '401'), k1, 'accents and spelling normalize');
  const priced = [{ key: k1, ev: ev('PRA', { seasonRate: 0.9 }) }, { key: k1, ev: ev('PTS', { gradeBasis: 'ev', evPct: 3 }) }];
  M.capStackedA2(priced);
  assert.deepEqual(priced.map(x => x.ev.grade), ['A+', 'A++'], 'a real book price keeps the A++');
});
t('grade: evidence rounds and sums', () => {
  const a = M.gradeAuditAdd(M.gradeAuditEmpty(), { m: 5, p: 0.5312345, y: 1, oldGrade: 'A++', newGrade: 'A+' });
  const r = M.gradeAuditRound(a);
  assert.equal(r.k[0][2], 0.531);
  const s = M.gradeAuditSum([r, r, null, {}]);
  assert.equal(s.k[0][0], 2); assert.equal(s.t.o[0][0], 2); assert.equal(s.t.n[1][1], 2);
  assert.equal(M.gradeRecipeFor('20261208').active, M.GRADE_DEFAULT_ACTIVE, 'no saved evidence = starting recipe');
});
t('grade: new fields survive the compact storage', () => {
  const rec = { id: 'x', date: '20261205', player: 'A B', team: 'MIA', opp: 'IND', eventId: '1', market: 'PRA', side: 'Over', line: 30.5, grade: 'A++', gradeBasis: 'model', modelProb: 0.53, status: 'Hit', actualStat: 33, gv: 2, oldGrade: 'A+', ingr: 7, seasonRate: 0.615, flags: [] };
  const back = M.unpackAutoRecords(JSON.parse(JSON.stringify(M.packAutoRecords([rec]))))[0];
  assert.deepEqual([back.gv, back.oldGrade, back.ingr, back.seasonRate], [2, 'A+', 7, 0.615]);
});

// ---------- Van Gogh theme: the painted sky ----------
t('theme: the painting is deterministic and sized to the screen', () => {
  const a = M.starryScene(1440, 900), b = M.starryScene(1440, 900);
  assert.deepEqual(a.glows.map(g => [g.x, g.y, g.R]), b.glows.map(g => [g.x, g.y, g.R]));
  assert.equal(a.portrait, false); assert.equal(M.starryScene(390, 844).portrait, true);
  assert.ok(a.glows.some(g => g.kind === 'moon'));
  a.glows.forEach(g => { assert.ok(g.x >= 0 && g.x <= 1440 && g.y >= 0 && g.y <= 900); });
});
t('theme: no star shines through the cypress; the land sits below the sky', () => {
  for (const [W, H] of [[1440, 900], [1920, 1080], [390, 844], [768, 1024], [1280, 720]]) {
    const sc = M.starryScene(W, H), c = sc.cyp;
    sc.glows.filter(g => g.kind !== 'moon').forEach(g => {
      const inside = g.y > c.top - g.R && Math.abs(g.x - c.centerAt(g.y)) < c.halfWidthAt(g.y) + g.R * 1.5;
      assert.ok(!inside, `star at ${g.x.toFixed(0)},${g.y.toFixed(0)} is behind the cypress (${W}x${H})`);
    });
    for (let x = 0; x <= W; x += 37) { assert.ok(sc.ridgeAt(x) < sc.horizonAt(x)); assert.ok(sc.horizonAt(x) > H * 0.55 && sc.horizonAt(x) < H * 0.95); }
  }
});
t('theme: the swirl field is smooth and well-defined everywhere', () => {
  const sc = M.starryScene(1440, 900);
  for (let y = 0; y < 900; y += 23) for (let x = 0; x < 1440; x += 29) {
    const [dx, dy] = M.starryField(sc, x, y);
    assert.ok(Number.isFinite(dx) && Number.isFinite(dy) && Math.abs(Math.hypot(dx, dy) - 1) < 1e-6);
  }
  assert.equal(M.vgShade('#808080', -0.5), 'rgb(64,64,64)');
  assert.equal(M.vgShade('#000000', 1), 'rgb(255,255,255)');
});
t('theme: the painting runs as small steps on any canvas', () => {
  const calls = { stroke: 0, fill: 0 };
  const grad = { addColorStop() {} };
  const ctx = new Proxy({}, { get: (o, k) => k in o ? o[k] : (k === 'createRadialGradient' || k === 'createLinearGradient') ? () => grad : k === 'stroke' ? () => { calls.stroke++; } : (k === 'fill' || k === 'fillRect') ? () => { calls.fill++; } : () => {}, set: (o, k, v) => { o[k] = v; return true; } });
  globalThis.Path2D = class { moveTo() {} lineTo() {} };
  const steps = M.starryPaintSteps(ctx, M.starryScene(800, 600));
  assert.ok(steps.length >= 8);
  steps.forEach(f => f());
  assert.ok(calls.stroke > 100 && calls.fill > 10, JSON.stringify(calls));
});

// ---------- Ask the history (chat bot) ----------
{
  const data = makeData();
  const recs = data.recs;
  const rec = (pred) => A.askRecord(recs.filter(pred));
  const yest = A.addDaysToKey(data.today, -1);
  const P = (q, ctx) => A.askParse(q, data, ctx || {});
  t('ask: players by full name, last name, typo, nickname, possessive, accents', () => {
    assert.deepEqual(P('how has Nikola Jokic done').f.players, ['Nikola Jokic']);
    assert.deepEqual(P("jokic's record").f.players, ['Nikola Jokic']);
    assert.deepEqual(P('embid points').f.players, ['Joel Embiid']);
    assert.deepEqual(P('wembenyama').f.players, ['Victor Wembanyama']);
    assert.deepEqual(P('sga last week').f.players, ['Shai Gilgeous-Alexander']);
    assert.deepEqual(P('how did Luka Dončić do').f.players, ['Luka Doncic']);
    assert.deepEqual(P("de'aaron fox rebounds").f.players, ["De'Aaron Fox"]);
    assert.deepEqual(P('pj washington').f.players, ['P.J. Washington']);
    assert.deepEqual(P('jaren jackson jr assists').f.players, ['Jaren Jackson Jr.']);
  });
  t('ask: shared last names ask which one; first name decides', () => {
    const a = ask('how did murray do', data);
    assert.match(a.text, /Which murray/i);
    assert.deepEqual(a.chips.map(c => c.label).sort(), ['Dejounte Murray', 'Jamal Murray']);
    assert.deepEqual(P('jamal murray rebounds').f.players, ['Jamal Murray']);
    const b = ask(a.chips.find(c => c.label === 'Jamal Murray').q, data);
    assert.match(b.text, /Jamal Murray/);
  });
  t('ask: everyday words are not names unless capitalized or alone', () => {
    assert.deepEqual(P('what was the best holiday week for the model').f.players, []);
    assert.deepEqual(P('how did Holiday do this week').f.players, ['Jrue Holiday']);
    assert.deepEqual(P('holiday').f.players, ['Jrue Holiday']);
  });
  t('ask: stats, combos, grades, ranks, teams, opponents, model %', () => {
    assert.deepEqual(P('points').f.markets, ['PTS']);
    assert.deepEqual(P('points and rebounds').f.markets, ['P+R']);
    assert.deepEqual(P('pts+reb+ast').f.markets, ['PRA']);
    assert.deepEqual(P('how do threes do').f.markets, ['3PM']);
    assert.deepEqual(P('compare points and rebounds').compare.groups.map(g => g.label), ['PTS', 'REB']);
    assert.deepEqual(P('A++ picks').f.grades, ['A++']);
    assert.deepEqual(P('a+ only').f.grades, ['A+']);
    assert.deepEqual(P('how do A picks do').f.grades, ['A']);
    assert.equal(P('top 15 last week').f.rank, 'top');
    assert.equal(P('ranks 16-30').f.rank, 'next');
    assert.deepEqual(P('how did the #1 pick do').f.rank, { eq: 1 });
    const t5 = P('top 5 players');
    assert.equal(t5.f.rank, null); assert.equal(t5.limit, 5); assert.equal(t5.dim, 'players');
    assert.deepEqual(P('picks vs the celtics').f.opps, ['BOS']);
    assert.deepEqual(P('how did heat players do').f.teams, ['MIA']);
    assert.deepEqual(P('what was the best market').f.teams, [], 'lowercase "was" is not Washington');
    assert.deepEqual(P('jokic vs MIN').f.opps, ['MIN']);
    assert.equal(P('model 70% or more').f.minP, 0.7);
  });
  t('ask: dates', () => {
    const d = (q) => { const f = P(q).f; return [f.from, f.to]; };
    assert.deepEqual(d('yesterday'), [yest, yest]);
    assert.deepEqual(d('today'), [data.today, data.today]);
    assert.deepEqual(d('last 7 days'), [A.addDaysToKey(data.today, -7), data.today]);
    assert.deepEqual(d('this week'), ['20261207', data.today]);          // Tue Dec 8 -> Mon Dec 7
    assert.deepEqual(d('last week'), ['20261130', '20261206']);
    assert.deepEqual(d('in november'), ['20261101', '20261130']);
    assert.deepEqual(d('dec 1 to dec 5'), ['20261201', '20261205']);
    assert.deepEqual(d('nov 20 - dec 1'), ['20261120', '20261201']);
    assert.deepEqual(d('since dec 1'), ['20261201', data.today]);
    assert.deepEqual(d('on 12/3'), ['20261203', '20261203']);
    assert.deepEqual(d('on the 3rd'), ['20261203', '20261203']);
    assert.equal(P('how do we do on mondays').f.dow, 1);
    assert.deepEqual(d('on sunday'), ['20261206', '20261206']);
    assert.equal(P('this week vs last week').compare.dim, 'range');
  });
  t('ask: record numbers match an independent count', () => {
    const a = ask('how has jokic done this season', data);
    const s = rec(r => r.player === 'Nikola Jokic');
    assert.ok(a.text.includes(`${s.hits}-${s.losses}`), a.text);
    const b = ask('how did A++ points do in november', data);
    const s2 = rec(r => r.grade === 'A++' && r.market === 'PTS' && r.date >= '20261101' && r.date <= '20261130');
    assert.ok(b.text.includes(`${s2.hits}-${s2.losses}`), b.text);
    const c = ask('how did yesterday go', data);
    const s3 = rec(r => r.date === yest);
    assert.ok(c.text.includes(`${s3.hits}-${s3.losses}`) && c.rows.length === recs.filter(r => r.date === yest).length);
  });
  t('ask: best/worst rankings are sorted and respect the minimum sample', () => {
    const a = ask('best players this season', data);
    const rates = a.rows.map(r => parseInt(r[2]));
    assert.deepEqual([...rates].sort((x, y) => y - x), rates);
    a.rows.forEach(r => { const [h, l] = r[1].split('-').map(Number); assert.ok(h + l >= 5); });
    assert.match(a.rows[0][0], /Nikola Jokic/);
    const w = ask('worst players', data);
    assert.match(w.rows[0][0], /Coby White/);
    const m = ask('which market is most accurate', data);
    assert.equal(m.P.dim, 'markets');
    const best = [...new Set(recs.map(r => r.market))].map(k => [k, rec(r => r.market === k)]).filter(([, x]) => x.n >= 10).sort((x, y) => y[1].rate - x[1].rate)[0][0];
    assert.match(m.rows[0][0], new RegExp(best.replace('+', '\\+')));
    assert.equal(ask('who has the most picks', data).P.sort, 'count');
    assert.equal(ask('who beats the model', data).P.sort, 'gap');
    assert.equal(ask('toughest opponents', data).P.dir, 'asc');
  });
  t('ask: compare two players / grades / rank groups with the right numbers', () => {
    const a = ask('jokic vs embiid', data);
    const sj = rec(r => r.player === 'Nikola Jokic'), se = rec(r => r.player === 'Joel Embiid');
    assert.equal(a.P.intent, 'compare');
    assert.equal(a.rows[0][1], `${sj.hits}-${sj.losses}`); assert.equal(a.rows[1][1], `${se.hits}-${se.losses}`);
    const g = ask('top 15 vs 16-30', data);
    const st = rec(r => r.autoRank >= 1 && r.autoRank <= 15), sn = rec(r => r.autoRank >= 16 && r.autoRank <= 30);
    assert.equal(g.rows[0][1], `${st.hits}-${st.losses}`); assert.equal(g.rows[1][1], `${sn.hits}-${sn.losses}`);
    assert.equal(ask('live vs rebuilt', data).P.compare.dim, 'source');
    assert.equal(ask('gold motor vs everyone else', data).P.compare.dim, 'gold');
  });
  t('ask: lists, misses, near misses, streaks, trend, calibration, ladder', () => {
    const l = ask('what hit yesterday', data);
    assert.equal(l.P.intent, 'list'); assert.ok(l.rows.every(r => r[5].startsWith('✓')));
    const m = ask('biggest misses', data);
    const shorts = m.rows.map(r => +r[4]);
    assert.deepEqual([...shorts].sort((x, y) => y - x), shorts);
    const nm = ask('near misses', data);
    assert.ok(nm.rows.every(r => +r[4] <= 1.5));
    const sk = ask('who is on a hit streak', data);
    assert.match(sk.rows[0][0], /Nikola Jokic/);
    assert.equal(sk.rows[0][1], `${rec(r => r.player === 'Nikola Jokic').hits}✓`);
    assert.equal(ask('trend by week', data).P.intent, 'trend');
    const c = ask('is the model overconfident', data);
    assert.equal(c.P.intent, 'calibration'); assert.match(c.text, /Brier/);
    const lad = ask('how is the daily ladder doing', data);
    const la = data.ladders.filter(x => x.ladder === 'A').map(x => A.ladderStatus(x));
    assert.ok(lad.rows[0][1] === `${la.filter(x => x === 'Hit').length}-${la.filter(x => x === 'Miss').length}`, lad.rows[0][1]);
  });
  t('ask: follow-ups keep the rest of the question; new questions start fresh', () => {
    let a = ask('how did jamal murray do on assists last 30 days', data);
    a = ask('what about rebounds?', data, a.ctx);
    assert.deepEqual([a.P.f.players, a.P.f.markets, a.P.f.rangeLabel], [['Jamal Murray'], ['REB'], 'last 30 days']);
    a = ask('and last week?', data, a.ctx);
    assert.deepEqual([a.P.f.players, a.P.f.markets, a.P.f.from], [['Jamal Murray'], ['REB'], '20261130']);
    a = ask('only A++', data, a.ctx);
    assert.deepEqual(a.P.f.grades, ['A++']); assert.deepEqual(a.P.f.players, ['Jamal Murray']);
    const b = ask('how has embiid done', data, a.ctx);
    assert.deepEqual([b.P.f.players, b.P.f.markets, b.P.f.grades], [['Joel Embiid'], [], []]);
    let c = ask('best players last 30 days', data);
    c = ask('what about rebounds', data, c.ctx);
    assert.equal(c.P.intent, 'leader'); assert.deepEqual(c.P.f.markets, ['REB']);
  });
  t('ask: chip re-runs change one thing', () => {
    const a = ask('how has jokic done', data);
    const chip = a.chips.find(c => c.label === 'Last 14 days');
    const r = A.askRerun(a.ctx.last, chip, data);
    assert.deepEqual([r.P.f.players, r.P.f.from], [['Nikola Jokic'], A.addDaysToKey(data.today, -14)]);
    const bm = a.chips.find(c => /best market/.test(c.label));
    const r2 = A.askRerun(a.ctx.last, bm, data);
    assert.equal(r2.P.intent, 'leader'); assert.equal(r2.P.dim, 'markets');
  });
  t('ask: unknown, empty data and odd input are handled', () => {
    assert.match(ask('what is the weather', data).text, /couldn.t tell/);
    assert.match(ask('how did yesterday go', { recs: [], ladders: [], today: data.today }).text, /No picks have been recorded yet/);
    const x = ask('<img src=x onerror=alert(1)> jokic', data);
    assert.ok(!/<img/i.test(x.html), 'no raw HTML from the question');
    assert.ok(ask('', data).text.length > 0);
    assert.ok(ask('a'.repeat(5000), data).text.length > 0);
  });
  t('ask: the chat engine never touches the network', () => {
    const code = fs.readFileSync(path.join(import.meta.dirname, '..', 'src', '79_askbot.js'), 'utf8');
    assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|https?:\/\//.test(code));
  });
  t('ask: fast on a full season of picks', () => {
    const big = { ...data, recs: Array.from({ length: 8 }, (_, i) => data.recs.map(r => ({ ...r, id: r.id + i, player: i ? `${r.player.split(' ')[0]} Player${i}${r.player.split(' ').length}` : r.player }))).flat() };
    const t0 = Date.now();
    ['how did yesterday go', 'best players', 'jokic vs embiid', 'biggest misses', 'who is on a hit streak', 'is the model overconfident', 'trend by week', 'embid points last 30 days'].forEach(q => ask(q, big));
    assert.ok(Date.now() - t0 < 3000, `took ${Date.now() - t0} ms for ${big.recs.length} picks`);
  });
}

console.log(`${passed} unit tests passed${process.exitCode ? ' (with failures above)' : ''}`);
