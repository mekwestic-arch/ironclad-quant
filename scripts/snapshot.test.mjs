// node scripts/snapshot.test.mjs: checks for the snapshot parser (no network).
import assert from 'node:assert/strict';
import { parseProps, cleanType, SKIP_TYPE } from './snapshot.mjs';
let n = 0;
const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error('FAIL', name, '\n ', e.message); process.exitCode = 1; } };
const it = (aid, name, line, am, open = am, openLine = line) => ({ athlete: { $ref: `http://x/athletes/${aid}?lang=en` }, type: { name },
  odds: { american: { value: am, open } }, current: { target: { value: line } }, open: { target: { value: openLine } } });

t('a pair reads Over first, Under second, with the opening number and prices', () => {
  const r = parseProps([it(1, 'Total Rebounds', 5.5, '+109', '-116', 4.5), it(1, 'Total Rebounds', 5.5, '-144', '-114', 4.5)]);
  const v = r.props.get('1|Total Rebounds');
  assert.deepEqual([v.line, v.over, v.under], [5.5, '+109', '-144']);
  assert.deepEqual(r.open.get('1|Total Rebounds'), [4.5, '-116', '-114']);
});
t('a lone price is kept Over-only (flagged one-sided later, never guessed)', () => {
  const r = parseProps([it(2, 'Total Points', 20.5, '-110'), it(3, 'Total Points', 18.5, '-110')]);
  assert.equal(r.props.get('2|Total Points').under, null);
  assert.equal(r.props.get('3|Total Points').line, 18.5);
});
t('two numbers for one player and market: the one priced nearest even is the main line', () => {
  const r = parseProps([it(4, 'Total Assists', 3.5, '-250'), it(4, 'Total Assists', 3.5, '+190'), it(4, 'Total Assists', 4.5, '-112'), it(4, 'Total Assists', 4.5, '-108')]);
  assert.equal(r.props.get('4|Total Assists').line, 4.5);
});
t('NFL props without prices keep the line', () => {
  const r = parseProps([it(5, 'Total Passing Yards (incl. overtime)', 222.5, null), it(5, 'Total Passing Yards (incl. overtime)', 222.5, null)]);
  const v = r.props.get('5|Total Passing Yards');
  assert.deepEqual([v.line, v.over, v.under], [222.5, null, null]);
});
t('milestones and partial-game markets are skipped', () => {
  const r = parseProps([it(6, 'Points Milestones', 15, '+107'), it(6, 'Receiving Yards Milestones - 1st Half', 20, '+300'), it(6, '1st Quarter Total Rushing Yards', 9.5, '-110'), it(6, '1st Quarter Total Rushing Yards', 9.5, '-110')]);
  assert.equal(r.props.size, 0);
  assert.ok(SKIP_TYPE.test('Longest Reception'));
  assert.equal(cleanType('Total Receptions (incl. overtime)'), 'Total Receptions');
});
console.log(`snapshot parser: ${n} passed`);
