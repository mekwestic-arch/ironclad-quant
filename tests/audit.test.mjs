// Skeptical-auditor tests (v3.4.4): synthetic markets with known answers, run end to end through the real pipeline
// (snapshot file -> closing line -> devig -> ledger records -> walk-forward backtest), plus the leak guard and the
// fixes found in the audit.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const src = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', 'src', f), 'utf8');
const L = new Function([src('20_utils.js'), src('69c_ledger.js')].join('\n') + '\nreturn { ledger, ledgerInit, ledgerScan, ledgerDecide, ledgerCloseFrom, ledgerAmToDec, ledgerDevig, assertNoLeak };')();
const B = new Function(src('69e_backtest.js') + '\nreturn { runBacktest, btRowsFromLedger, btRng };')();
let passed = 0;
const t = async (name, fn) => { try { await fn(); passed++; } catch (e) { console.error('FAIL', name, '\n ', e.stack || e.message); process.exitCode = 1; } };
const near = (a, b, eps, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} vs ${b} (±${eps})`);
await L.ledgerInit({ sport: 'nba', autoRun: false, typesFor: (m) => (m === 'PTS' ? ['Total Points'] : []) });

// One synthetic market: n lines over `days` days, priced overAm/underAm at decision, closing closeOver/closeUnder,
// with the Over hitting at pTrue. pick: 'random' picks a random side (model 50/50 with a hair of noise), 'over' always Over.
function market({ n, days = 50, overAm, underAm, closeOver, closeUnder, pTrue, pick, seed }) {
  const R = B.btRng(seed);
  const scans = [];
  for (let i = 0; i < n; i++) {
    const d = 1 + (i % days);
    const date = `202611${String(d).padStart(2, '0')}`.slice(0, 8);
    const day = new Date(Date.UTC(2026, 10, d));
    const start = new Date(day.getTime() + 24 * 3600e3).toISOString();
    const startMs = Date.parse(start);
    const aid = String(1000 + i), line = 20.5;
    const hitOver = R.u ? R.u() < pTrue : R() < pTrue;
    const noise = pick === 'random' ? (R() - 0.5) * 1e-6 : 0.05;
    const rec = {
      id: `scan|${date}|${aid}|PTS|${line}`, kind: 'scan', side: 'Over', sport: 'nba', date, start, eventId: `e${i}`, athleteId: aid, player: `P${i}`, pos: 'G', market: 'PTS', line,
      overAm, underAm, overDec: L.ledgerAmToDec(overAm), underDec: L.ledgerAmToDec(underAm), pOver: 0.5 + noise, pUnder: 0.5 - noise, decidedAt: new Date(startMs - 6 * 3600e3).toISOString(), flags: [],
      outcome: { dnp: false, actual: hitOver ? 25 : 15 }
    };
    const doc = { start, polls: [new Date(startMs - 30 * 60e3).toISOString()], props: { [`${aid}|Total Points`]: [[new Date(startMs - 3 * 3600e3).toISOString(), line, closeOver, closeUnder]] } };
    rec.close = L.ledgerCloseFrom(rec, doc);
    scans.push(rec);
  }
  return [{ sport: 'nba', scans }];
}
const run = (sets, cfg = {}) => B.runBacktest(B.btRowsFromLedger(sets, cfg), { minEv: -1, sides: 'both', ...cfg });

await t('a. random 50/50 picks at −110, close −110/−110: ROI ≈ −4.55%, CLV = −4.55%, beat-close 0%', () => {
  const R = run(market({ n: 20000, overAm: '-110', underAm: '-110', closeOver: '-110', closeUnder: '-110', pTrue: 0.5, pick: 'random', seed: 1 }));
  const f = R.tracks[0];
  const want = 0.5 * (1 + 100 / 110) - 1;   // −4.545%
  assert.equal(f.bets, 20000);
  assert.ok(Math.abs(f.roi - want) < 3 * f.roiSE, `ROI ${f.roi} ± ${f.roiSE}`);
  near(f.clvAvg, (1 + 100 / 110) / 2 - 1, 1e-9, 'CLV'); assert.equal(f.beatClose, 0); assert.equal(f.clvN, 20000);
  const sides = new Set(); R.raw.tracks[0].bets.forEach(b => sides.add(b.side)); assert.equal(sides.size, 2, 'picks are random on both sides');
});
await t('b. random picks at +100, close +100/+100: ROI ≈ 0%, CLV = 0%', () => {
  const R = run(market({ n: 20000, overAm: '+100', underAm: '+100', closeOver: '+100', closeUnder: '+100', pTrue: 0.5, pick: 'random', seed: 2 }));
  const f = R.tracks[0];
  assert.ok(Math.abs(f.roi) < 3 * f.roiSE, `ROI ${f.roi} ± ${f.roiSE}`);
  near(f.clvAvg, 0, 1e-12); assert.equal(f.beatClose, 0);
});
await t('c. picks at +100 where the fair close is 55%: CLV ≈ +10%, ROI ≈ +10% (and CLV-expected ≈ actual profit)', () => {
  const R = run(market({ n: 20000, overAm: '+100', underAm: '+100', closeOver: '-122', closeUnder: '+122', pTrue: 0.55, pick: 'over', seed: 3 }));
  const f = R.tracks[0];
  const dv = L.ledgerDevig('-122', '+122');                       // fair Over ≈ 55% both ways
  near(dv.power.over, 0.55, 0.002); near(dv.mult.over, 0.55, 0.002);
  near(f.clvAvg, 2 * dv.power.over - 1, 1e-3, 'CLV (power devig, the default)'); near(f.clvAvg, 0.10, 0.003); assert.equal(f.beatClose, 1);
  near(run(market({ n: 2000, overAm: '+100', underAm: '+100', closeOver: '-122', closeUnder: '+122', pTrue: 0.55, pick: 'over', seed: 3 }), { devig: 'mult' }).tracks[0].clvAvg, 2 * dv.mult.over - 1, 1e-3, 'CLV (multiplicative)');
  assert.ok(Math.abs(f.roi - 0.10) < 3 * f.roiSE, `ROI ${f.roi} ± ${f.roiSE}`);
  assert.ok(Math.abs(f.clvActProfit - f.clvExpProfit) < 3 * f.roiSE * f.staked, `${f.clvActProfit} vs ${f.clvExpProfit}`);
});
await t('d. a feature computed with same-day data: the anti-leakage check throws (scan, decision, guard)', () => {
  const sd = { date: '20261217', eventId: 'e', start: '2026-12-18T00:00:00Z', athleteId: '1', player: 'Leak', market: 'PTS', line: 20.5, overAm: '-110', underAm: '-110', pOver: 0.5, pUnder: 0.5 };
  assert.throws(() => L.ledgerScan({ ...sd, dataThrough: '20261217' }), { name: 'LeakError' });
  assert.throws(() => L.ledgerScan({ ...sd, line: 21.5, dataThrough: '20261218' }), { name: 'LeakError' });
  assert.throws(() => L.ledgerDecide({ kind: 'auto', ref: 'x', side: 'Over', line: 20.5, date: '20261217', player: 'Leak', market: 'PTS', dataThrough: '20261217' }), { name: 'LeakError' });
  assert.ok(L.ledgerScan({ ...sd, line: 22.5, dataThrough: '20261216' }));
  assert.throws(() => L.assertNoLeak(['20261210', '20261217'], '20261217', 'usage'), /LEAK GUARD: usage uses data from 20261217/);
});

// ---------------------------------------------------------------- fixes found in the audit
await t('fix: pushes are refunded, so they are not turnover (ROI and its SE use action bets only)', () => {
  const sets = market({ n: 200, overAm: '+100', underAm: '+100', closeOver: '+100', closeUnder: '+100', pTrue: 0.5, pick: 'over', seed: 4 });
  sets[0].scans.slice(0, 100).forEach(s => { s.outcome = { dnp: false, actual: 20.5 }; });   // half of them push
  const f = run(sets).tracks[0];
  assert.equal(f.pushes, 100); assert.equal(f.bets, 100); near(f.staked, 100, 1e-9);
});
await t('fix: tracked picks use the first decision per pick (the price you would have bet), not the last refresh', () => {
  const d = (o) => ({ kind: 'auto', ref: '20261201|a|PTS', date: '20261201', start: '2026-12-02T00:00:00Z', market: 'PTS', side: 'Over', player: 'A', modelProb: 0.6, flags: [], grade: { result: 'win', actual: 25 }, ...o });
  const sets = [{ sport: 'nba', decisions: [d({ id: 'd1', line: 20.5, takenDec: 1.95, decidedAt: '2026-12-01T15:00:00Z', supersededAt: '2026-12-01T22:00:00Z' }), d({ id: 'd2', line: 21.5, takenDec: 1.80, decidedAt: '2026-12-01T22:00:00Z' })] }];
  const rows = B.btRowsFromLedger(sets, { universe: 'picks' });
  assert.equal(rows.length, 1); assert.equal(rows[0].id, 'd1'); assert.equal(rows[0].line, 20.5);
});
await t('fix: a row with no usable start time is dropped (it could have been decided after the game)', () => {
  const sets = market({ n: 10, overAm: '+100', underAm: '+100', closeOver: '+100', closeUnder: '+100', pTrue: 0.5, pick: 'over', seed: 5 });
  sets[0].scans.slice(0, 4).forEach(s => { s.start = ''; });
  const R = run(sets);
  assert.equal(R.counts.noStart, 4); assert.equal(R.tracks[0].bets + R.tracks[0].pushes, 6);
});
await t('fix: quarantined bets are checked for bias; "grade" mode keeps them in ROI but never in CLV', () => {
  const sets = market({ n: 400, overAm: '+100', underAm: '+100', closeOver: '+100', closeUnder: '+100', pTrue: 0.5, pick: 'over', seed: 6 });
  // Quarantine only losers: the exact bias an auditor looks for.
  let q = 0;
  sets[0].scans.forEach(s => { if (s.outcome.actual < 20.5 && q < 60) { s.flags = ['spike']; q++; } });
  const R = run(sets);
  assert.equal(R.quarantine.bets, 60); near(R.quarantine.roi, -1, 1e-9);
  assert.equal(R.quarantine.bias, true);
  const G = run(sets, { quarantine: 'grade' });
  assert.equal(G.tracks[0].bets, 400); assert.equal(G.tracks[0].clvN, 340);
  assert.ok(G.tracks[0].roi < R.tracks[0].roi);
});

await t('v3.5: Overs only is the default bet rule; "both" brings Unders back; EVEN prices read as +100', () => {
  const sets = market({ n: 400, overAm: '+100', underAm: '+100', closeOver: '+100', closeUnder: '+100', pTrue: 0.5, pick: 'random', seed: 8 });
  const D = B.runBacktest(B.btRowsFromLedger(sets, {}), { minEv: -1 });
  assert.ok(D.raw.tracks[0].bets.length === 400 && D.raw.tracks[0].bets.every(b => b.side === 'Over'));
  assert.ok(run(sets).raw.tracks[0].bets.some(b => b.side === 'Under'));
  assert.equal(L.ledgerAmToDec('EVEN'), 2); assert.equal(L.ledgerAmToDec('even'), 2);
});

console.log(`audit: ${passed} passed`);
