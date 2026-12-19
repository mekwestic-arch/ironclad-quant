// Unit tests for 63_teamdata.js (team ratings & usage from ESPN box scores) and the parser fields it needs.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const src = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', 'src', f), 'utf8');
const code = [src('20_utils.js'), src('35_parsers.js'), src('63_teamdata.js')].join('\n');
const names = ['tdLinesFromSummaries', 'tdRatings', 'tdUsageCalc', 'tdShrink', 'TD_STATS', 'TDI', 'TD_POS', 'TD_PRIOR', 'TD_K', 'parseEspnBoxScoreSummary', 'parseEspnRoster'];
const M = new Function(code + `\nreturn { ${names.join(', ')} };`)();

let passed = 0;
const t = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n ', e.message); process.exitCode = 1; } };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} expected ${b} got ${a}`);
const ZERO_K = { pace: 0, rtg: 0, ff: 0, dvp: 0, league: 0 };   // no shrinkage: raw formulas

// totals vector in TD_STATS order: min pts fgm fga tpm tpa ftm fta oreb dreb ast stl blk tov pf
const tot = (o) => M.TD_STATS.map(k => o[k] ?? 0);
const posVec = (o = {}) => M.TD_POS.flatMap(p => o[p] || [0, 0, 0, 0]);

// ---------- parsers ----------
t('box score parser keeps attempts, rebounds split, turnovers and position', () => {
  const sum = { boxscore: { players: [{ team: { abbreviation: 'DEN' }, statistics: [{ labels: ['MIN', 'FG', '3PT', 'FT', 'OREB', 'DREB', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF', '+/-', 'PTS'],
    athletes: [{ athlete: { id: '1', displayName: 'Nikola Jokic', position: { abbreviation: 'C' } }, stats: ['36', '12-19', '1-3', '6-7', '3', '11', '14', '9', '1', '1', '3', '2', '+15', '31'] }] }] }] } };
  const r = M.parseEspnBoxScoreSummary(sum, { id: 'e1', dateKey: '20261206', state: 'post', teams: ['DEN', 'SAC'] })[0];
  assert.equal(r.pos, 'C');
  assert.deepEqual(r.box, { fgm: 12, fga: 19, tpa: 3, ftm: 6, fta: 7, oreb: 3, dreb: 11, tov: 3 });
  assert.equal(r.stats.pts, 31); assert.equal(r.stats.tpm, 1); assert.equal(r.min, 36);
});
t('roster parser keeps the injury date and ESPN comment', () => {
  const r = M.parseEspnRoster({ athletes: [{ id: '9', fullName: 'Jalen Brunson', position: { abbreviation: 'PG' },
    injuries: [{ status: 'Out', date: '2026-12-09T15:00Z', shortComment: 'Brunson (ankle) is out Wednesday.', details: { type: 'Ankle' } }] }] }, 'NYK')[0];
  assert.equal(r.status, 'Out'); assert.equal(r.injDate, '2026-12-09T15:00Z'); assert.match(r.injComment, /ankle/); assert.equal(r.injuryNote, 'Out (Ankle)');
});

// ---------- team lines ----------
const row = (team, min, s = {}, b = {}, pos = '') => ({ team, min, pos, didNotPlay: false, stats: { pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, pf: 0, tpm: 0, ...s }, box: { fgm: 0, fga: 0, tpa: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0, tov: 0, ...b } });
const fullSide = (team, extra = []) => [...extra, ...Array.from({ length: 5 }, (_, i) => row(team, 48, { pts: 20, reb: 8, ast: 5 }, { fgm: 8, fga: 17, ftm: 3, fta: 4, oreb: 2, dreb: 6, tov: 3 }, ['PG', 'SG', 'SF', 'PF', 'C'][i]))];
t('team lines sum a full box score and split G/F positions evenly', () => {
  const rows = [...fullSide('AAA'), ...fullSide('BBB'), row('AAA', 10, { pts: 6, reb: 2, ast: 2 }, { fga: 4 }, 'G'), { ...row('AAA', 0), didNotPlay: true }];
  const [line] = M.tdLinesFromSummaries([{ g: { eventId: 'e1', home: 'AAA', away: 'BBB' }, rows }]);
  const [eid, h, a, Hs, As, Hp] = line;
  assert.equal(eid, 'e1'); assert.equal(h, 'AAA'); assert.equal(a, 'BBB');
  assert.equal(Hs[M.TDI.min], 250); assert.equal(Hs[M.TDI.pts], 106); assert.equal(Hs[M.TDI.fga], 89); assert.equal(Hs[M.TDI.oreb], 10);
  assert.equal(As[M.TDI.min], 240);
  // the "G" bench player: half his minutes/points to PG, half to SG
  assert.deepEqual(Hp.slice(0, 4), [53, 23, 9, 6]); assert.deepEqual(Hp.slice(4, 8), [53, 23, 9, 6]);
});
t('partial box scores (one side, or far under 240 minutes) are skipped', () => {
  assert.equal(M.tdLinesFromSummaries([{ g: { eventId: 'e1', home: 'AAA', away: 'BBB' }, rows: fullSide('AAA') }]).length, 0);
  const thin = [...fullSide('AAA'), row('BBB', 48, { pts: 30 }, { fga: 20 }), row('BBB', 48, { pts: 30 }, { fga: 20 })];
  assert.equal(M.tdLinesFromSummaries([{ g: { eventId: 'e1', home: 'AAA', away: 'BBB' }, rows: thin }]).length, 0);
});

// ---------- ratings ----------
const game = (d, h, a, H, A, Hp = posVec(), Ap = posVec()) => [d, h, a, tot(H), tot(A), Hp, Ap];
t('pace, ratings and the defensive four factors match the formulas', () => {
  const H = { min: 240, pts: 112, fgm: 41, fga: 90, tpm: 12, tpa: 34, ftm: 18, fta: 20, oreb: 10, dreb: 33, ast: 25, stl: 8, blk: 5, tov: 14, pf: 18 };
  const A = { min: 240, pts: 104, fgm: 38, fga: 85, tpm: 10, tpa: 30, ftm: 18, fta: 25, oreb: 12, dreb: 34, ast: 22, stl: 7, blk: 4, tov: 12, pf: 21 };
  const R = M.tdRatings([game('20261101', 'AAA', 'BBB', H, A)], '20261102', ['AAA', 'BBB'], M.TD_PRIOR, ZERO_K);
  const poss = ((90 - 10 + 14 + 0.44 * 20) + (85 - 12 + 12 + 0.44 * 25)) / 2;   // 99.4
  const a = R.teams.AAA, b = R.teams.BBB;
  near(a.pace, poss, 0.051); near(b.pace, poss, 0.051);
  near(a.ortg, 100 * 112 / poss, 0.051); near(a.drtg, 100 * 104 / poss, 0.051); near(b.drtg, 100 * 112 / poss, 0.051);
  near(a.oppEfg, 100 * (38 + 5) / 85, 0.051, 'opp eFG%');
  near(a.oppFtr, 100 * 25 / 85, 0.051, 'opp FTA rate');
  near(a.oppOrb, 100 * 12 / (12 + 33), 0.051, 'opp ORB%');
  near(a.forcedTov, 100 * 12 / poss, 0.051, 'forced TOV%');
  assert.equal(a.w, 1); assert.equal(a.l, 0); assert.equal(b.l, 1); assert.equal(a.pa, 104);
  near(R.lg.pace, poss, 0.051); near(R.lg.rtg, 100 * 216 / (2 * poss), 0.051);
});
t('only games before the date count', () => {
  const H = { min: 240, pts: 130, fgm: 50, fga: 90, fta: 20, oreb: 10, dreb: 33, tov: 14 }, A = { min: 240, pts: 90, fgm: 34, fga: 90, fta: 20, oreb: 10, dreb: 33, tov: 14 };
  const lines = [game('20261101', 'AAA', 'BBB', H, A), game('20261102', 'AAA', 'BBB', A, H)];
  assert.equal(M.tdRatings(lines, '20261102', ['AAA', 'BBB']).teams.AAA.n, 1);   // its own day's game is excluded
  assert.equal(M.tdRatings(lines, '20261103', ['AAA', 'BBB']).teams.AAA.n, 2);
  assert.equal(M.tdRatings(lines, '20261101', ['AAA', 'BBB']).teams.AAA.n, 0);
});
t('leak guard (v3.4): team ratings throw LeakError if the date filter ever lets the game day in', () => {
  const H = { min: 240, pts: 130, fgm: 50, fga: 90, fta: 20, oreb: 10, dreb: 33, tov: 14 }, A = { min: 240, pts: 90, fgm: 34, fga: 90, fta: 20, oreb: 10, dreb: 33, tov: 14 };
  const lines = [game('20261101', 'AAA', 'BBB', H, A), game('20261102', 'AAA', 'BBB', A, H)];
  assert.ok(code.includes('if (!(d < D)) return;'));
  const broken = new Function(code.replace('if (!(d < D)) return;', 'if (!(d <= D)) return;') + `\nreturn { tdRatings };`)();
  assert.throws(() => broken.tdRatings(lines, '20261102', ['AAA', 'BBB']), (e) => e.name === 'LeakError' && /team ratings/.test(e.message));
  assert.doesNotThrow(() => M.tdRatings(lines, '20261102', ['AAA', 'BBB']));
});
t('a team with no games sits at the league norm; few games are pulled toward it', () => {
  const H = { min: 240, pts: 125, fgm: 48, fga: 88, fta: 22, oreb: 10, dreb: 33, tov: 13 }, A = { min: 240, pts: 100, fgm: 37, fga: 88, fta: 22, oreb: 10, dreb: 33, tov: 13 };
  const R = M.tdRatings([game('20261101', 'AAA', 'BBB', H, A)], '20261102', ['AAA', 'BBB', 'CCC']);
  const raw = M.tdRatings([game('20261101', 'AAA', 'BBB', H, A)], '20261102', ['AAA', 'BBB', 'CCC'], M.TD_PRIOR, ZERO_K);
  assert.equal(R.teams.CCC.n, 0); near(R.teams.CCC.drtg, R.lg.rtg, 0.051); near(R.teams.CCC.pace, R.lg.pace, 0.051);
  assert.ok(Math.abs(R.teams.AAA.ortg - R.lg.rtg) < Math.abs(raw.teams.AAA.ortg - raw.lg.rtg) / 3, 'one game moves a team only part of the way');
  // league norm itself leans on typical values after one night
  assert.ok(Math.abs(R.lg.pace - M.TD_PRIOR.pace) < 0.5);
});
t('defense adjusted for the offenses faced', () => {
  // A and B defend equally well; A only meets strong offenses (S1, S2), B only weak ones (W1, W2).
  const off = { A: 0, B: 0, S1: 8, S2: 8, W1: -8, W2: -8 };
  const g = (d, h, a) => {
    const side = (team, opp) => ({ min: 240, pts: 110 + off[team], fgm: 40, fga: 88, fta: 22, oreb: 10, dreb: 33, tov: 13 });   // 100 possessions a game
    return game(d, h, a, side(h, a), side(a, h));
  };
  const pairs = [['S1', 'S2'], ['W1', 'W2'], ['S1', 'W1'], ['S2', 'W2'], ['A', 'S1'], ['A', 'S2'], ['B', 'W1'], ['B', 'W2'], ['A', 'B']];
  const lines = [];
  let day = 1;
  for (let rep = 0; rep < 2; rep++) pairs.forEach(([x, y]) => { lines.push(g(`202611${String(day++).padStart(2, '0')}`, rep ? y : x, rep ? x : y)); });
  const R = M.tdRatings(lines, '20261201', Object.keys(off), M.TD_PRIOR, ZERO_K);
  const rawGap = R.teams.A.drtg - R.teams.B.drtg, adjGap = R.teams.A.adjDrtg - R.teams.B.adjDrtg;
  assert.ok(rawGap > 8, `raw gap ${rawGap}`);
  assert.ok(Math.abs(adjGap) < 0.3 * rawGap, `adjusted gap ${adjGap} vs raw ${rawGap}`);
  assert.ok(R.teams.S1.adjOrtg > R.teams.W1.adjOrtg + 10, 'offense strength recovered');
});
t('defense vs position: 1 = allows the least, 30-style ranks follow what positions produced', () => {
  const T = { min: 240, pts: 110, fgm: 40, fga: 88, fta: 22, oreb: 10, dreb: 33, tov: 13 };
  // what the visitors' centers did against each home team: 10 / 20 / 30 PRA in 48 minutes (other spots equal)
  const P = (cPra) => posVec({ PG: [600, 300, 60, 120], SG: [600, 300, 60, 60], SF: [600, 300, 120, 60], PF: [600, 300, 150, 60], C: [600, cPra, 0, 0] });
  const lines = [['20261101', 'H1', 'V1', tot(T), tot(T), P(400), P(100)], ['20261101', 'H2', 'V2', tot(T), tot(T), P(400), P(200)], ['20261101', 'H3', 'V3', tot(T), tot(T), P(400), P(300)]];
  const R = M.tdRatings(lines, '20261102', ['H1', 'H2', 'H3', 'V1', 'V2', 'V3'], M.TD_PRIOR, ZERO_K);
  assert.ok(R.teams.H1.dvp.C < R.teams.H2.dvp.C && R.teams.H2.dvp.C < R.teams.H3.dvp.C, JSON.stringify([R.teams.H1.dvp, R.teams.H3.dvp]));
  assert.equal(R.teams.H1.dvp.C, 1);
  // v3.5.1: stat by stat. Centers' points vary (100/200/300) and their rebounds/assists don't.
  assert.ok(R.teams.H1.dvpStat.C.PTS < R.teams.H2.dvpStat.C.PTS && R.teams.H2.dvpStat.C.PTS < R.teams.H3.dvpStat.C.PTS);
  assert.equal(R.teams.H1.dvpStat.C.PTS, 1);
  ['H1', 'H2', 'H3'].forEach(a => ['PTS', 'REB', 'AST'].forEach(st => assert.ok(R.teams[a].dvpStat.PG[st] >= 1 && R.teams[a].dvpStat.PG[st] <= 6)));
  // thin position data is not ranked
  const thin = M.tdRatings([['20261101', 'H1', 'V1', tot(T), tot(T), posVec(), posVec()]], '20261102', ['H1', 'V1']);
  assert.equal(thin.teams.H1.dvp.PG, 15); assert.equal(thin.teams.H1.dvpStat.PG.REB, 15);
});

// ---------- usage ----------
const T1 = (o) => tot({ min: 240, fgm: 40, fga: 88, fta: 22, ftm: 17, tov: 14, oreb: 10, dreb: 34, pts: 110, ast: 25, stl: 8, blk: 5, pf: 19, ...o });
t('USG%, AST%, REB% and TS% match the formulas', () => {
  const r = { min: 36, fga: 20, fta: 5, tov: 3, ast: 8, fgm: 9, reb: 10, pts: 30, ftm: 4, tpm: 3, stl: 1, blk: 0, pf: 2, T: T1({}), O: T1({ oreb: 11, dreb: 33 }) };
  const u = M.tdUsageCalc([r]);
  near(u.usg, 100 * (20 + 0.44 * 5 + 3) * 48 / (36 * (88 + 0.44 * 22 + 14)), 1e-9, 'USG%');
  near(u.astPct, 100 * 8 / ((36 / 48) * 40 - 9), 1e-9, 'AST%');
  near(u.rebPct, 100 * 10 * 48 / (36 * (10 + 34 + 11 + 33)), 1e-9, 'REB%');
  near(u.ts, 100 * 30 / (2 * (20 + 0.44 * 5)), 1e-9, 'TS%');
  near(u.efg, 100 * (9 + 1.5) / 20, 1e-9, 'eFG%');
  assert.ok(u.pie > 5 && u.pie < 40, `PIE ${u.pie}`);
});
t('usage over several games sums plays and opportunities (not an average of percentages)', () => {
  const g1 = { min: 30, fga: 10, fta: 0, tov: 0, fgm: 5, ast: 0, reb: 0, pts: 10, T: T1({}), O: T1({}) };
  const g2 = { min: 10, fga: 10, fta: 0, tov: 0, fgm: 5, ast: 0, reb: 0, pts: 10, T: T1({}), O: T1({}) };
  const both = M.tdUsageCalc([g1, g2]);
  const den = (m) => m * (88 + 0.44 * 22 + 14) / 48;
  near(both.usg, 100 * 20 / (den(30) + den(10)), 1e-9);
  assert.equal(both.n, 2); near(both.min, 20, 1e-9);
  assert.equal(M.tdUsageCalc([{ ...g1, min: 0 }]).n, 0);
});

console.log(`${passed} team-data unit tests passed`);
