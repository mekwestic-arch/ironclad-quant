// Unit tests for the forward ledger (src/69c_ledger.js, 69d_ledger_nba.js) and the leak guard (v3.4).
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const src = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', 'src', f), 'utf8');
const code = [src('20_utils.js'), src('69c_ledger.js')].join('\n');
const M = new Function(code + '\nreturn { ledger, ledgerInit, ledgerDecide, ledgerDevig, devigMultiplicative, devigPower, ledgerCloseFrom, ledgerApplyClose, ledgerGradeFrom, ledgerRun, ledgerExport, ledgerImport, ledgerSafe, assertNoLeak, ledgerMaxDate, ledgerAmToDec, ledgerScan };')();
let passed = 0;
const t = async (name, fn) => { try { await fn(); passed++; } catch (e) { console.error('FAIL', name, '\n ', e.stack || e.message); process.exitCode = 1; } };
const near = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

await M.ledgerInit({ sport: 'nba', autoRun: false, typesFor: (m) => ({ PTS: ['Total Points'], REB: ['Total Rebounds'] })[m] || [] });

// ---------------------------------------------------------------- devig
await t('multiplicative devig on a fair -110 / -110 market is 50 / 50 at 2.00', () => {
  const d = M.ledgerDevig('-110', '-110');
  near(d.mult.over, 0.5); near(d.power.over, 0.5); near(d.fairDec.mult.over, 2); near(d.fairDec.power.under, 2);
  near(d.overround, 1.0476);
});
await t('multiplicative and power devig on -200 / +170', () => {
  const d = M.ledgerDevig('-200', '+170');
  const q1 = 2 / 3, q2 = 1 / 2.7;
  near(d.mult.over, q1 / (q1 + q2)); near(d.mult.over + d.mult.under, 1);
  near(d.power.over + d.power.under, 1);
  near(Math.pow(q1, d.power.k) + Math.pow(q2, d.power.k), 1);
  assert.ok(d.power.over > d.mult.over, 'power method gives the favorite more than multiplicative');
  near(d.fairDec.power.over, 1 / d.power.over, 2e-3); near(d.fairDec.mult.under, 1 / d.mult.under, 2e-3);
});
await t('devig needs both sides priced', () => {
  assert.equal(M.ledgerDevig('-110', null), null); assert.equal(M.ledgerDevig(null, null), null);
});

// ---------------------------------------------------------------- leak guard
await t('the leak guard throws on the game date and later, passes on earlier days', () => {
  assert.equal(M.assertNoLeak(['20261215', '20261216'], '20261217', 'x'), true);
  assert.throws(() => M.assertNoLeak(['20261216', '20261217'], '20261217', 'player profile'), (e) => e.name === 'LeakError' && /player profile.*20261217/.test(e.message));
  assert.throws(() => M.assertNoLeak('20261218', '20261217', 'x'), { name: 'LeakError' });
  assert.throws(() => M.assertNoLeak([202615], 202615, 'NFL week ordinals'), { name: 'LeakError' });
  assert.equal(M.assertNoLeak([null, ''], '20261217', 'x'), true);
  assert.equal(M.ledgerMaxDate([{ d: '20261201' }, { d: '20261210' }, { d: null }], 'd'), '20261210');
});
// Pull one function out of a source file (brace-matched), so a real builder can be tested on its own.
function extract(file, name) {
  const s = src(file);
  const i = s.indexOf(`function ${name}(`);
  assert.ok(i >= 0, `${name} in ${file}`);
  let j = i + s.slice(i).search(/\)\s*\{/), depth = 0;
  j = s.indexOf('{', j);
  for (; j < s.length; j++) { if (s[j] === '{') depth++; else if (s[j] === '}' && --depth === 0) break; }
  return s.slice(i, j + 1);
}
const utils = src('20_utils.js');
const build = (file, name, breakFrom, breakTo) => {
  const fn = extract(file, name);
  if (breakFrom) assert.ok(fn.includes(breakFrom), `the filter to break is in ${name}`);
  return new Function(`${utils}\n${breakFrom ? fn.replace(breakFrom, breakTo) : fn}\nreturn ${name};`)();
};
const logRow = (dateKey, min = 30) => ({ dateKey, min, pts: 20, reb: 5, ast: 4, stl: 1, blk: 0, tpm: 2, tpa: 6, fgm: 8, fga: 16, ftm: 2, fta: 3, pf: 2, tov: 2, eventId: dateKey });
const log = [logRow('20261217'), logRow('20261215'), logRow('20261213'), logRow('20261211'), logRow('20261209')];
await t('player profile: the real builder passes, and the guard fires when its date filter is broken', () => {
  const ok = build('60_engine.js', 'buildProfile');
  const p = ok(log, '20261217');
  assert.equal(p.n, 4); assert.equal(p.lastDateKey, '20261215');
  const broken = build('60_engine.js', 'buildProfile', 'g.dateKey < beforeKey', 'g.dateKey <= beforeKey');
  assert.throws(() => broken(log, '20261217'), { name: 'LeakError' });
});
await t('absence split: the guard fires when its date filter is broken', () => {
  const broken = build('62_absence.js', 'computeAbsenceSplit', 'g.dateKey < beforeKey', 'g.dateKey <= beforeKey');
  assert.throws(() => broken(log, log, '20261217'), { name: 'LeakError' });
});
// Team ratings: the same proof is in teamdata.test.mjs (it needs the whole team-data module).
await t('every feature builder is wired to the guard', () => {
  [['60_engine.js', 'buildProfile'], ['62_absence.js', 'computeAbsenceSplit'], ['63_teamdata.js', 'tdUsageFor'], ['63_teamdata.js', 'tdRatings'], ['66_learning.js', 'learnedFor'], ['67_calib.js', 'calibMapsFor']]
    .forEach(([f, n]) => assert.ok(extract(f, n).includes('assertNoLeak('), `${n} calls assertNoLeak`));
});

// ---------------------------------------------------------------- decisions
const base = { kind: 'auto', ref: '20261217|naji marshall|R+A', date: '20261217', eventId: '401910131', start: '2026-12-18T00:30:00Z', athleteId: '4278594', player: 'Naji Marshall',
  market: 'REB', side: 'Under', line: 6.5, takenAm: '-132', book: { src: 'DK', line: 6.5, overAm: '+105', underAm: '-132' }, modelProb: 0.66, features: { proj: 5.1 }, dataThrough: '20261215' };
await t('a decision is frozen on first sight: later calls do not rewrite it', () => {
  const a = M.ledgerDecide(base);
  assert.equal(a.line, 6.5); assert.equal(a.takenDec, M.ledgerAmToDec('-132')); assert.ok(a.book.devig.mult.under > 0.5); assert.ok(a.decidedAt);
  const b = M.ledgerDecide({ ...base, modelProb: 0.9, features: { proj: 1 } });
  assert.equal(b, a); assert.equal(b.modelProb, 0.66); assert.equal(b.features.proj, 5.1);
});
await t('a new number or side is a new decision; the older one is marked superseded', () => {
  const c = M.ledgerDecide({ ...base, line: 7.5 });
  assert.notEqual(c.id, M.ledger.decisions.get(`auto|${base.ref}|Under|6.5`).id);
  assert.ok(M.ledger.decisions.get(`auto|${base.ref}|Under|6.5`).supersededAt);
  assert.equal(c.supersededAt, null);
});
await t('a decision whose features read the game date is refused (LeakError), logged to the audit, and the site keeps going', () => {
  assert.throws(() => M.ledgerDecide({ ...base, ref: 'leak|1', dataThrough: '20261217' }), { name: 'LeakError' });
  const r = M.ledgerSafe(() => M.ledgerDecide({ ...base, ref: 'leak|2', dataThrough: '20261217' }));
  assert.equal(r, null);
  assert.ok([...M.ledger.audit.values()].some(a => a.kind === 'leak'));
  assert.ok(![...M.ledger.decisions.keys()].some(k => k.includes('leak|')));
});

// ---------------------------------------------------------------- closing line
const iso = (min) => new Date(Date.parse(base.start) + min * 60e3).toISOString().replace(/\.\d{3}Z$/, 'Z');
const doc = (props, polls) => ({ v: 1, sport: 'nba', eventId: base.eventId, start: base.start, polls, props });
const rec = (over = {}) => ({ ...M.ledger.decisions.get(`auto|${base.ref}|Under|6.5`), flags: [], close: null, grade: null, ...over });
await t('close = the last snapshot before the start, devigged both ways', () => {
  const d = doc({ '4278594|Total Rebounds': [[iso(-300), 6.5, '+105', '-132'], [iso(-50), 6.5, '+130', '-160'], [iso(10), 7.5, '-110', '-110']] }, [iso(-300), iso(-50), iso(-20), iso(10)]);
  const c = M.ledgerCloseFrom(rec(), d);
  assert.equal(c.status, 'ok'); assert.equal(c.at, iso(-20)); assert.equal(c.quotedAt, iso(-50));
  assert.equal(c.line, 6.5); assert.equal(c.underAm, '-160'); assert.equal(c.lineMove, 0);
  const dv = M.ledgerDevig('+130', '-160');
  assert.deepEqual(c.devig.mult, dv.mult); assert.deepEqual(c.devig.power, dv.power);
  near(c.fairSide.decMult, dv.fairDec.mult.under); near(c.fairSide.decPower, dv.fairDec.power.under);
  assert.ok(c.clvPct.mult > 0 && c.clvPct.power > 0, 'took -132, closed -160 / +130: beat the fair close');
  const c2 = M.ledgerCloseFrom(rec(), doc({ '4278594|Total Rebounds': [[iso(-50), 6.5, '+110', '-140']] }, [iso(-50)]));
  assert.ok(c2.clvPct.mult < 0, 'took -132, fair close of -140 / +110 is about 1.82: worse than fair');
});
await t('no snapshot in the 60 minutes before the start: close is "missing", not guessed', () => {
  const d = doc({ '4278594|Total Rebounds': [[iso(-300), 6.5, '+105', '-132']] }, [iso(-300), iso(-75)]);
  const c = M.ledgerCloseFrom(rec(), d);
  assert.equal(c.status, 'missing'); assert.match(c.reason, /75 min/);
  assert.equal(M.ledgerCloseFrom(rec(), 'none').status, 'missing');
  assert.equal(M.ledgerCloseFrom(rec(), doc({ '4278594|Total Rebounds': [[iso(-300), 6.5, '+105', '-132'], [iso(-30), null, null, null]] }, [iso(-300), iso(-30)])).status, 'missing');
});
await t('one-sided close and odds spikes are flagged, logged, and kept out of grading', () => {
  const r1 = rec({ id: 'x1' });
  M.ledgerApplyClose(r1, M.ledgerCloseFrom(r1, doc({ '4278594|Total Rebounds': [[iso(-30), 6.5, null, '-132']] }, [iso(-30)])));
  assert.equal(r1.close.status, 'one-sided'); assert.ok(r1.flags.includes('one-sided'));
  const r2 = rec({ id: 'x2' });
  M.ledgerApplyClose(r2, M.ledgerCloseFrom(r2, doc({ '4278594|Total Rebounds': [[iso(-90), 6.5, '+105', '-132'], [iso(-45), 6.5, '+400', '-600'], [iso(-15), 6.5, '+105', '-132']] }, [iso(-90), iso(-45), iso(-15)])));
  assert.ok(r2.flags.includes('spike')); assert.equal(r2.close.spikes.length, 2);
  const r3 = rec({ id: 'x3' });
  M.ledgerApplyClose(r3, M.ledgerCloseFrom(r3, doc({}, [iso(-200)])));
  assert.ok(r3.flags.includes('missing-close'));
  ['one-sided|x1', 'spike|x2', 'missing-close|x3'].forEach(id => assert.ok(M.ledger.audit.has(id), id));
  const g = M.ledgerGradeFrom(r2, { final: true, actual: 4 });
  assert.equal(g.result, 'win'); assert.equal(g.excluded, true); assert.deepEqual(g.reasons, ['spike']);
});
await t('an NFL-style close with a line but no prices is "line-only", not flagged', () => {
  const r = rec({ id: 'x4' });
  const c = M.ledgerCloseFrom(r, doc({ '4278594|Total Rebounds': [[iso(-30), 7.5, null, null]] }, [iso(-30)]));
  assert.equal(c.status, 'line-only'); assert.equal(c.lineMove, 1); assert.equal(c.devig, null);
});

// ---------------------------------------------------------------- grading
await t('grading: DNP = void, exactly the line = push, else win / loss by side', () => {
  const r = rec({ line: 6 });
  assert.equal(M.ledgerGradeFrom(r, { final: true, dnp: true }).result, 'void');
  assert.equal(M.ledgerGradeFrom(r, { final: true, actual: 6 }).result, 'push');
  assert.equal(M.ledgerGradeFrom(r, { final: true, actual: 5 }).result, 'win');
  assert.equal(M.ledgerGradeFrom({ ...r, side: 'Over' }, { final: true, actual: 5 }).result, 'loss');
  assert.equal(M.ledgerGradeFrom(r, { final: false }), null);
  assert.equal(M.ledgerGradeFrom(r, { final: true, actual: 5 }).excluded, false);
});
await t('ledgerRun closes and grades a finished pick from a snapshot file', async () => {
  const L = M.ledger;
  const id = 'auto|run|REB|Under|6.5';
  L.decisions.set(id, { ...rec(), id, ref: 'run|REB', start: new Date(Date.now() - 3 * 3600e3).toISOString(), close: null, grade: null, flags: [] });
  const r = L.decisions.get(id);
  const startMs = Date.parse(r.start);
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ start: r.start, polls: [new Date(startMs - 10 * 60e3).toISOString()], props: { [`${r.athleteId}|Total Rebounds`]: [[new Date(startMs - 5 * 3600e3).toISOString(), 6.5, '+100', '-120']] } }) });
  L.adapter.outcomeFor = (x) => (x.id === id ? { final: true, actual: 3 } : null);
  await M.ledgerRun();
  assert.equal(r.close.status, 'ok'); assert.equal(r.grade.result, 'win'); assert.equal(r.grade.excluded, false);
});

// ---------------------------------------------------------------- scan records (v3.4.1)
await t('scan records: both sides frozen on first sight; a new number is a new record; leaks refused', () => {
  const sd = { date: '20261217', eventId: 'e9', start: new Date(Date.now() - 4 * 3600e3).toISOString(), athleteId: '55', player: 'Scan Guy', pos: 'C', market: 'REB', line: 9.5,
    overAm: '-120', underAm: '+100', pOver: 0.58, pUnder: 0.42, pushP: 0, pOverModel: 0.5, pUnderModel: 0.5, dataThrough: '20261215' };
  const a = M.ledgerScan(sd);
  assert.equal(a.id, 'scan|20261217|55|REB|9.5'); near(a.overDec, M.ledgerAmToDec('-120'), 1e-4); assert.equal(a.underDec, 2); assert.equal(a.pOver, 0.58);
  assert.equal(M.ledgerScan({ ...sd, pOver: 0.9 }).pOver, 0.58);
  assert.notEqual(M.ledgerScan({ ...sd, line: 10.5 }).id, a.id);
  assert.throws(() => M.ledgerScan({ ...sd, line: 11.5, dataThrough: '20261217' }), { name: 'LeakError' });
});
await t('ledgerRun closes scan records from the snapshot file and grades them from the box score', async () => {
  const r = M.ledger.scans.get('scan|20261217|55|REB|9.5');
  const startMs = Date.parse(r.start);
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ start: r.start, polls: [new Date(startMs - 15 * 60e3).toISOString()],
    props: { '55|Total Rebounds': [[new Date(startMs - 3600e3).toISOString(), 9.5, '-125', '+105']] } }) });
  M.ledger.files.clear();
  M.ledger.adapter.scanOutcome = async (x) => (x.athleteId === '55' ? { final: true, dnp: false, actual: 12 } : null);
  await M.ledgerRun();
  assert.equal(r.close.status, 'ok'); assert.ok(r.close.fairDec.power.over > 1); assert.equal(r.close.line, 9.5);
  assert.equal(r.close.overAm, undefined);   // v3.5: a finished record keeps only what the backtest reads
  assert.deepEqual([r.outcome.dnp, r.outcome.actual], [false, 12]);
  const x = JSON.parse(JSON.stringify(M.ledgerExport()));
  assert.ok(x.scans.some(s => s.id === r.id && s.outcome.actual === 12));
});

// ---------------------------------------------------------------- backup
await t('export / import round-trip; frozen records are never overwritten by a backup', () => {
  const x = JSON.parse(JSON.stringify(M.ledgerExport()));
  assert.ok(x.decisions.length >= 3 && x.audit.length >= 3);
  const id = `auto|${base.ref}|Under|6.5`;
  const tampered = x.decisions.find(d => d.id === id); tampered.modelProb = 0.01;
  x.decisions.push({ ...tampered, id: 'auto|new|PTS|Over|20.5', modelProb: 0.6 });
  const n = M.ledgerImport(x);
  assert.ok(n >= 1);
  assert.equal(M.ledger.decisions.get(id).modelProb, 0.66);
  assert.equal(M.ledger.decisions.get('auto|new|PTS|Over|20.5').modelProb, 0.6);
  assert.equal(M.ledgerImport({ sport: 'nfl', decisions: [{ id: 'z' }] }), 0);
});

console.log(`ledger: ${passed} passed`);
