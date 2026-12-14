// Unit tests for learned leg correlations (src/69_corr.js) and their use in the slip math (v3.2).
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const src = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', 'src', f), 'utf8');
const shim = `const state = { todayKey: '20261213', settings: {} };
const gameLogState = { byAthlete: new Map() };
function marketValue(g, m) { return computeMarketStat(g, m); }\n`;
const code = [src('20_utils.js'), src('30_model.js'), shim, src('69_corr.js')].join('\n');
const names = ['legCorrelation', 'legCorrelationInfo', 'legCorrelationRule', 'learnedLegCorrelation', 'simulateParlay', 'corrNoteFor', 'gameLogState', 'corrMemo', 'CORR_CFG', 'addDaysToKey'];
const fresh = () => new Function(code + `\nreturn { ${names.join(', ')} };`)();

let passed = 0;
const t = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n ', e.stack || e.message); process.exitCode = 1; } };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} expected ${b} got ${a}`);
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
const gauss = (r) => Math.sqrt(-2 * Math.log(r() || 1e-12)) * Math.cos(2 * Math.PI * r());

// Two teammates' logs over n shared games (newest first), with a planted link between A's and B's rebounds.
function teamLogs(n, link, seed = 1, { newest = '20261211' } = {}) {
  const r = rng(seed), a = [], b = [];
  let D = newest;
  for (let i = 0; i < n; i++, D = addDays(D, -2)) {
    const z1 = gauss(r), z2 = link * z1 + Math.sqrt(1 - link * link) * gauss(r);
    const ev = `e${i}`;
    a.push({ eventId: ev, dateKey: D, min: 30, pts: Math.max(0, Math.round(20 + 6 * gauss(r))), reb: Math.max(0, Math.round(8 + 3 * z1)), ast: Math.max(0, Math.round(4 + 2 * gauss(r))) });
    b.push({ eventId: ev, dateKey: D, min: 28, pts: Math.max(0, Math.round(15 + 5 * gauss(r))), reb: Math.max(0, Math.round(7 + 3 * z2)), ast: Math.max(0, Math.round(3 + 2 * gauss(r))) });
  }
  return { a, b };   // newest first, like ESPN's game logs
}
function addDays(k, d) { const t = Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8)) + d * 86400000; const x = new Date(t); return `${x.getUTCFullYear()}${String(x.getUTCMonth() + 1).padStart(2, '0')}${String(x.getUTCDate()).padStart(2, '0')}`; }
const leg = (o) => ({ win: 0.55, push: 0, mult: 1.8, side: 'Over', player: 'A', athleteId: 1, team: 'AAA', opp: 'BBB', date: '20261213', market: 'REB', line: 7.5, ...o });
function load(M, id, log) { M.gameLogState.byAthlete.set(String(id), { status: 'ok', log, fetchedAt: 1 }); }

t('no logs loaded: the rule is used unchanged', () => {
  const M = fresh();
  const a = leg({}), b = leg({ player: 'B', athleteId: 2 });
  assert.equal(M.legCorrelation(a, b), M.legCorrelationRule(a, b));
  assert.equal(M.legCorrelation(a, b), -0.15);
  assert.equal(M.legCorrelationInfo(a, b).source, 'rule');
});
t('teammates: a planted link is measured from shared games and shrunk toward the rule', () => {
  const M = fresh();
  const { a, b } = teamLogs(50, -0.55, 3);
  load(M, 1, a); load(M, 2, b);
  const info = M.legCorrelationInfo(leg({}), leg({ player: 'B', athleteId: 2 }));
  assert.equal(info.source, 'learned');
  assert.equal(info.n, 50);
  near(info.rho, (50 * info.r + 20 * -0.15) / 70, 1e-12, 'shrinkage formula');
  assert.ok(info.r < -0.35, `raw ${info.r}`);
  assert.ok(info.rho < -0.25 && info.rho > info.r, `shrunk ${info.rho}`);
});
t('too few shared games: the rule stands', () => {
  const M = fresh();
  const { a, b } = teamLogs(6, -0.8, 5);
  load(M, 1, a); load(M, 2, b);
  const info = M.legCorrelationInfo(leg({}), leg({ player: 'B', athleteId: 2 }));
  assert.equal(info.source, 'rule'); assert.equal(info.rho, -0.15);
});
t('walk-forward: games on or after the slip date are not used', () => {
  const M = fresh();
  const { a, b } = teamLogs(40, 0.6, 7);
  load(M, 1, a); load(M, 2, b);
  const mid = a[20].dateKey;   // a[21..39] are the 19 games before it
  const early = M.legCorrelationInfo(leg({ date: mid }), leg({ player: 'B', athleteId: 2, date: mid }));
  assert.equal(early.n, 19);
  const late = M.legCorrelationInfo(leg({}), leg({ player: 'B', athleteId: 2 }));
  assert.equal(late.n, 40);
  assert.notEqual(early.rho, late.rho);
});
t('same player: his own stats move together (PTS vs PRA strongly, the same stat almost perfectly)', () => {
  const M = fresh();
  const { a } = teamLogs(60, 0, 9);
  load(M, 1, a);
  const pra = M.legCorrelationInfo(leg({ market: 'PTS' }), leg({ market: 'PRA' }));
  assert.equal(pra.source, 'learned');
  assert.ok(pra.r > 0.75 && pra.rho > 0.65, `PTS~PRA r ${pra.r} rho ${pra.rho}`);
  const indep = M.legCorrelationInfo(leg({ market: 'PTS' }), leg({ market: 'AST' }));
  assert.ok(Math.abs(indep.r) < 0.3 && indep.rho < 0.3, `PTS~AST r ${indep.r} rho ${indep.rho} (rule 0.30)`);
  assert.equal(M.legCorrelation(leg({ market: 'PTS' }), leg({ market: 'PTS', line: 24.5 })), 0.95);
});
t('opponents keep the rule; different games are independent', () => {
  const M = fresh();
  const { a, b } = teamLogs(50, 0.7, 11);
  load(M, 1, a); load(M, 2, b);
  assert.equal(M.legCorrelation(leg({}), leg({ player: 'B', athleteId: 2, team: 'BBB', opp: 'AAA' })), 0.08);
  assert.equal(M.legCorrelation(leg({}), leg({ player: 'B', athleteId: 2, team: 'CCC', opp: 'DDD' })), 0);
});
t('the slip simulation uses the measured link', () => {
  const M = fresh();
  const { a, b } = teamLogs(60, 0.85, 13);
  load(M, 1, a); load(M, 2, b);
  const legs = [leg({}), leg({ player: 'B', athleteId: 2 })];
  const sim = M.simulateParlay(legs, { draws: 40000, seed: 5 });
  assert.ok(sim.correlated && sim.matrix[0][1] > 0.5, `matrix ${sim.matrix[0][1]}`);
  assert.ok(sim.pAllWin > sim.indepWin + 0.05, `positive link raises the joint chance: ${sim.pAllWin} vs ${sim.indepWin}`);
  assert.match(M.corrNoteFor(legs), /measured from 60 shared games/);
  const M2 = fresh();
  assert.match(M2.corrNoteFor(legs), /standard rules/);
  assert.equal(M2.corrNoteFor([leg({}), leg({ player: 'B', athleteId: 2, team: 'CCC', opp: 'DDD' })]), '');
});

console.log(`${passed} leg-correlation unit tests passed`);
