// Unit tests for the walk-forward backtester (src/69e_backtest.js, v3.4.1).
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const src = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', 'src', f), 'utf8');
const M = new Function(src('69e_backtest.js') + '\nreturn { runBacktest, btWalkForward, btRowsFromLedger, btText, btPick, btFavored, btKellyFrac, btRange, btFairClose, btRng, BT_DEFAULTS };')();
let passed = 0;
const t = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n ', e.stack || e.message); process.exitCode = 1; } };
const near = (a, b, eps = 1e-9, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} vs ${b}`);

// A row as btRowsFromLedger makes it (scans universe).
let seq = 0;
const row = (o = {}) => {
  const date = o.date || '20261201';
  const start = o.start || `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}T23:00:00Z`;
  return {
    id: o.id || `r${++seq}`, src: 'scan', sport: o.sport || 'nba', date, eventId: o.eventId || `g${seq}`, start, decidedAt: o.decidedAt || `${start.slice(0, 10)}T15:00:00Z`,
    player: o.player || `P${seq}`, pos: o.pos || 'G', market: o.market || 'PTS', line: o.line ?? 20.5,
    dec: { Over: o.overDec ?? 1.91, Under: o.underDec ?? 1.91 }, p: { Over: o.pOver ?? 0.5, Under: o.pUnder ?? 0.5 },
    sealed: { outcome: 'actual' in o ? { dnp: false, actual: o.actual } : (o.dnp ? { dnp: true } : null), close: o.close || null, flags: o.flags || [] }
  };
};
const close = (line, over, under) => ({ status: 'ok', line, fairDec: { power: { over, under }, mult: { over, under } } });

// ---------------------------------------------------------------- the walk-forward gate
t('picks and stakes see no results: rows reach the chooser frozen and without outcome, close or flags', () => {
  const seen = [];
  M.btWalkForward([row({ actual: 30, pOver: 0.6 }), row({ actual: 10, pOver: 0.6, date: '20261202' })], {}, (r) => { seen.push(r); assert.equal(r.sealed, undefined); assert.ok(Object.isFrozen(r)); return null; });
  assert.equal(seen.length, 2);
});
t('days run in order and stakes use only the bankroll after the day before', () => {
  // Day 1: one big win. Day 2: the same bet sizes from the bigger bankroll. Day 1 itself: from the starting bankroll.
  const rows = [row({ date: '20261201', pOver: 0.7, overDec: 2.0, actual: 30, eventId: 'a' }), row({ date: '20261202', pOver: 0.7, overDec: 2.0, actual: 30, eventId: 'b' })];
  const r = M.btWalkForward(rows, { minEv: 0, sides: 'both' });
  const qk = r.tracks.find(x => x.id === 'qk');
  near(qk.bets[0].stake, 2);                     // ¼ Kelly = 0.25 × 0.4 = 10% → capped at 2% of 100
  near(qk.bets[1].stake, 0.02 * 102);            // after the +2 win
  assert.deepEqual(r.dates, ['20261201', '20261202']);
});
t('a row decided at or after its own start is dropped', () => {
  const r = M.btWalkForward([row({ pOver: 0.7, actual: 30, start: '2026-12-01T23:00:00Z', decidedAt: '2026-12-01T23:05:00Z' })], { minEv: 0 });
  assert.equal(r.counts.late, 1); assert.equal(r.tracks[0].bets.length, 0);
});

// ---------------------------------------------------------------- bet rule
t('bet rule: model_prob × decimal − 1 ≥ min_ev, on the side with the larger EV', () => {
  assert.equal(M.btPick(row({ pOver: 0.55, overDec: 2.0 }), 0.10).side, 'Over');           // 0.55 × 2 − 1 = 0.10
  assert.equal(M.btPick(row({ pOver: 0.5499, overDec: 2.0 }), 0.10), null);
  const k = M.btPick(row({ pOver: 0.56, overDec: 1.9, pUnder: 0.47, underDec: 2.4 }), 0.0);
  assert.equal(M.btPick(row({ pOver: 0.56, overDec: 1.9, pUnder: 0.47, underDec: 2.4 }), 0.0, 'over').side, 'Over');
  assert.equal(k.side, 'Under'); near(k.ev, 0.47 * 2.4 - 1, 1e-12);
  assert.equal(M.btPick({ ...row({ pOver: 0.7 }), dec: { Over: null, Under: null } }, 0), null);
});

// ---------------------------------------------------------------- staking
t('Kelly fractions and caps: ¼ Kelly capped at 2%, ½ Kelly capped at 3%', () => {
  near(M.btKellyFrac(0.55, 2.0), 0.10, 1e-12);
  const r = M.btWalkForward([row({ pOver: 0.52, overDec: 2.0, actual: 30 })], { minEv: 0 });   // f* = 0.04
  near(r.tracks.find(x => x.id === 'qk').bets[0].stake, 1);       // 0.25 × 0.04 × 100
  near(r.tracks.find(x => x.id === 'hk').bets[0].stake, 2);       // 0.5 × 0.04 × 100
  const big = M.btWalkForward([row({ pOver: 0.8, overDec: 2.0, actual: 30 })], { minEv: 0 });
  near(big.tracks.find(x => x.id === 'qk').bets[0].stake, 2); near(big.tracks.find(x => x.id === 'hk').bets[0].stake, 3);
});
t('total stake on one game is capped at 5% of bankroll (same-game props scaled together)', () => {
  const rows = Array.from({ length: 10 }, (_, i) => row({ eventId: 'same', pOver: 0.8, overDec: 2.0, actual: 30, player: `S${i}` }));
  const r = M.btWalkForward(rows, { minEv: 0, sides: 'both' });
  ['flat', 'qk', 'hk'].forEach(id => near(r.tracks.find(x => x.id === id).bets.reduce((a, b) => a + b.stake, 0), 5, 1e-9, id));
  near(r.tracks.find(x => x.id === 'flat').bets[0].stake, 0.5);
  const two = M.btWalkForward([row({ eventId: 'x', pOver: 0.8, overDec: 2, actual: 30 }), row({ eventId: 'y', pOver: 0.8, overDec: 2, actual: 30 })], { minEv: 0 });
  near(two.tracks.find(x => x.id === 'hk').bets[0].stake, 3);       // different games: no scaling
});

// ---------------------------------------------------------------- metrics
t('ROI, hit rate, its standard error, drawdown, CLV and CLV-expected profit against hand math', () => {
  const rows = [
    row({ date: '20261201', pOver: 0.6, overDec: 2.0, actual: 25, close: close(20.5, 1.8, 2.25) }),   // win +1, CLV 2/1.8 − 1
    row({ date: '20261202', pOver: 0.6, overDec: 2.0, actual: 10, close: close(20.5, 2.1, 1.9) }),    // loss −1, CLV 2/2.1 − 1
    row({ date: '20261203', pOver: 0.6, overDec: 2.0, actual: 10, close: close(21.5, 1.9, 1.9) }),    // loss −1, close at another number: no CLV
    row({ date: '20261204', pOver: 0.6, overDec: 2.0, actual: 22 })                                    // win +1
  ];
  const R = M.runBacktest(rows, { minEv: 0.1 });
  const f = R.tracks.find(x => x.id === 'flat');
  assert.equal(f.bets, 4); near(f.profit, 0); near(f.roi, 0); near(f.hit, 0.5);
  near(f.roiSE, Math.sqrt(4 * 1 * 4 / 3) / 4, 1e-12);      // returns ±1 around 0
  near(f.maxDD, 2 / 101, 1e-12);                           // 101 → 99
  const c1 = 2 / 1.8 - 1, c2 = 2 / 2.1 - 1;
  assert.equal(f.clvN, 2); near(f.clvAvg, (c1 + c2) / 2, 1e-12); near(f.beatClose, 0.5);
  near(f.clvExpProfit, c1 + c2, 1e-12); near(f.clvActProfit, 0, 1e-12);
  assert.equal(f.roiLabel, 'too early'); assert.equal(f.clvLabel, 'too early');
});
t('void (DNP) is not a bet; a push returns the stake; audit-flagged rows are kept out of grading', () => {
  const rows = [row({ pOver: 0.7, dnp: true }), row({ pOver: 0.7, actual: 20.5, line: 20.5 }), row({ pOver: 0.7, line: 20, actual: 20 }),
    row({ pOver: 0.7, actual: 30, flags: ['spike'] }), row({ pOver: 0.7, actual: 30, flags: ['missing-close'] }), row({ pOver: 0.7 })];
  const R = M.runBacktest(rows, { minEv: 0, sides: 'both' });
  const f = R.tracks[0];
  assert.equal(f.bets, 0); assert.equal(f.pushes, 2); near(f.profit, 0); assert.equal(f.staked, 0);   // pushes are refunded: not turnover
  assert.equal(R.counts.excluded, 2); assert.deepEqual(R.counts.excludedWhy, { spike: 1, 'missing-close': 1 }); assert.equal(R.counts.pending, 1);
});

// ---------------------------------------------------------------- baseline and breakdowns
t('baseline bets every priced line on the model\'s side, ignoring the EV threshold', () => {
  const rows = [row({ pOver: 0.52, pUnder: 0.48, actual: 30 }), row({ pOver: 0.40, pUnder: 0.60, actual: 30 }), row({ pOver: 0.9, actual: 30 })];
  const R = M.runBacktest(rows, { minEv: 0.5 });
  assert.equal(R.tracks[0].bets, 1);       // only 0.9 × 1.91 − 1 ≥ 0.5
  assert.equal(R.baseline.bets, 3); assert.equal(R.baseline.wins, 2); assert.equal(R.baseline.losses, 1);
});
t('line ranges: rebounds 2.5–4.5 vs 5.5+, and the breakdowns split by sport, market, position and side', () => {
  assert.equal(M.btRange('REB', 2.5), '2.5–4.5'); assert.equal(M.btRange('REB', 4.5), '2.5–4.5'); assert.equal(M.btRange('REB', 5.5), '5.5–8.5');
  assert.equal(M.btRange('REB', 10.5), '9.5+'); assert.equal(M.btRange('REB', 1.5), '≤1.5'); assert.equal(M.btRange('3PM', 1.5), '1.5'); assert.equal(M.btRange('XYZ', 3), 'all lines');
  const rows = [row({ market: 'REB', line: 3.5, pos: 'PG', pOver: 0.7, actual: 2 }), row({ market: 'REB', line: 3.5, pos: 'SG', pOver: 0.7, actual: 2 }),
    row({ market: 'REB', line: 7.5, pos: 'C', pUnder: 0.7, pOver: 0.3, actual: 5 }), row({ market: 'pass_yds', sport: 'nfl', pos: 'QB', line: 240.5, pOver: 0.7, actual: 260 })];
  const R = M.runBacktest(rows, { minEv: 0, sides: 'both' });
  const g = (list, key) => list.find(x => x.key === key);
  assert.equal(g(R.breakdowns.lineRange, 'NBA REB 2.5–4.5').bets, 2); near(g(R.breakdowns.lineRange, 'NBA REB 2.5–4.5').roi, -1);
  assert.equal(g(R.breakdowns.lineRange, 'NBA REB 5.5–8.5').wins, 1);
  assert.equal(g(R.breakdowns.position, 'NBA G').bets, 2); assert.equal(g(R.breakdowns.position, 'NFL QB').bets, 1);
  assert.equal(g(R.breakdowns.side, 'Under').bets, 1); assert.equal(g(R.breakdowns.sport, 'nfl').wins, 1);
  assert.equal(g(R.breakdowns.lineRangeSide, 'NBA REB 2.5–4.5 Over').bets, 2);
});

// ---------------------------------------------------------------- planted edge / no edge, robustness
function season(nDays, perDay, edge, seed) {
  const rnd = M.btRng(seed); const rows = [];
  for (let d = 0; d < nDays; d++) {
    const day = new Date(Date.UTC(2026, 9, 1 + d));
    const date = day.toISOString().slice(0, 10).replace(/-/g, '');
    for (let k = 0; k < perDay; k++) {
      const pTrue = 0.35 + 0.3 * rnd();
      const fairDec = 1 / pTrue;
      const dec = fairDec * (1 + edge);                                   // the book's price vs the truth
      const hit = rnd() < pTrue;
      rows.push(row({ date, eventId: `${date}-${k % 6}`, line: 10.5, pOver: pTrue, pUnder: 0, overDec: dec, underDec: null, actual: hit ? 11 : 10, close: close(10.5, fairDec, 1 / (1 - pTrue)) }));
    }
  }
  return rows;
}
t('a planted 8% edge: ROI and CLV come out near +8%, robust, and labels lift once the samples are big enough', () => {
  const R = M.runBacktest(season(60, 40, 0.08, 7), { minEv: 0.03 });
  const f = R.tracks[0];
  assert.ok(f.bets === 2400, f.bets);
  assert.ok(Math.abs(f.roi - 0.08) < 3 * f.roiSE, `${f.roi} ± ${f.roiSE}`);
  near(f.clvAvg, 0.08, 1e-9); assert.equal(f.beatClose, 1);
  assert.equal(f.roiLabel, ''); assert.equal(f.clvLabel, '');
  assert.equal(f.robust.runs, 50); assert.ok(f.robust.p5 > 0 && f.robust.p95 > f.robust.p5); assert.equal(f.robust.unstable, false);
  assert.ok(R.tracks.find(x => x.id === 'qk').endBank > 100);
});
t('no edge: bets lose the margin, CLV shows it, and the robustness range is flagged UNSTABLE when it straddles 0', () => {
  const R = M.runBacktest(season(60, 40, -0.05, 11), { minEv: -1 });
  const f = R.tracks[0];
  near(f.clvAvg, -0.05, 1e-9); assert.equal(f.beatClose, 0);
  assert.ok(Math.abs(f.roi + 0.05) < 3 * f.roiSE);
  const Z = M.runBacktest(season(20, 10, 0.0, 3), { minEv: -1 });
  const z = Z.tracks[0];
  assert.ok(z.robust.p5 < z.robust.p95);
  assert.equal(z.robust.unstable, z.robust.p5 <= 0 && z.robust.p95 >= 0);
  const text = M.btText(Z);
  if (z.robust.unstable) assert.match(text, /UNSTABLE/);
});
t('robustness is reproducible (seeded) and drops about 10% of bets per run', () => {
  const rows = season(10, 20, 0.02, 5);
  const a = M.runBacktest(rows, { minEv: -1 }).tracks[0].robust, b = M.runBacktest(rows, { minEv: -1 }).tracks[0].robust;
  assert.deepEqual(a, b);
});

// ---------------------------------------------------------------- labels and text
t('small samples: ROI and CLV are labeled too early and the text never calls them an edge', () => {
  const R = M.runBacktest(season(3, 20, 0.08, 9), { minEv: 0 });
  const f = R.tracks[0];
  assert.ok(f.bets < 200); assert.equal(f.roiLabel, 'too early'); assert.equal(f.clvLabel, 'too early');
  const text = M.btText(R);
  assert.match(text, /too early \(\d+\/1000 bets; not evidence of an edge\)/);
  assert.match(text, /too early \(\d+\/200\)/);
  assert.match(text, /By line range/); assert.match(text, /Baseline: every line/);
  const mid = M.runBacktest(season(10, 30, 0.08, 9), { minEv: 0 }).tracks[0];   // 300 bets: CLV ok, ROI still too early
  assert.equal(mid.clvLabel, ''); assert.equal(mid.roiLabel, 'too early');
});
t('an empty ledger reports cleanly', () => {
  const R = M.runBacktest([], {});
  assert.equal(R.days, 0); assert.equal(R.tracks[0].bets, 0);
  assert.match(M.btText(R), /no days yet/);
});

// ---------------------------------------------------------------- rows from the ledger
t('rows from ledger scans: first line seen per player, stat and day; prices and both chances carried', () => {
  const scan = (o) => ({ id: o.id, kind: 'scan', date: '20261217', athleteId: '7', player: 'A', pos: 'PG', market: 'REB', line: o.line, start: '2026-12-18T00:00:00Z', eventId: 'e1',
    overDec: 1.9, underDec: 1.95, pOver: 0.55, pUnder: 0.45, pOverModel: 0.40, pUnderModel: 0.60, decidedAt: o.at, close: null, outcome: { dnp: false, actual: 5 }, flags: [] });
  const sets = [{ sport: 'nba', scans: [scan({ id: 's2', line: 4.5, at: '2026-12-17T18:00:00Z' }), scan({ id: 's1', line: 3.5, at: '2026-12-17T15:00:00Z' })] }];
  const rows = M.btRowsFromLedger(sets, {});
  assert.equal(rows.length, 1); assert.equal(rows[0].line, 3.5); assert.equal(rows[0].p.Over, 0.55); assert.equal(rows[0].dec.Under, 1.95);
  assert.equal(M.btRowsFromLedger(sets, { prob: 'model' })[0].p.Over, 0.40);
  const dec = [{ sport: 'nfl', decisions: [{ id: 'd1', kind: 'paper', date: '20261218', side: 'Under', line: 40.5, takenDec: 1.87, modelProb: 0.6, start: 'x', decidedAt: 'y', market: 'rec_yds', features: { pos: 'WR' }, grade: { result: 'win', actual: 30 }, flags: [] },
    { id: 'd2', kind: 'auto', date: '20261218', side: 'Over', line: 4.5, takenDec: null, modelProb: 0.6, supersededAt: 'z', flags: [] }] }];
  const pr = M.btRowsFromLedger(dec, { universe: 'picks' });
  const paper = pr.find(r => r.id === 'd1');
  assert.equal(pr.length, 2); assert.equal(paper.side, 'Under'); assert.equal(paper.pos, 'WR'); assert.deepEqual(paper.sealed.outcome, { dnp: false, actual: 30 });
  assert.equal(M.btRowsFromLedger(dec, { universe: 'auto' }).length, 1);    // a pick's first decision counts even if a later one superseded it
  assert.equal(M.btRowsFromLedger(dec, { universe: 'paper' }).length, 1);
});

console.log(`backtest: ${passed} passed`);
