// Unit tests for reading DraftKings props from ESPN's odds feed (src/69b_book.js, v3.3).
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const src = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', 'src', f), 'utf8');
const shim = `const state = { settings: {}, slate: { source: 'espn', games: [] } }; function getSlateGames() { return state.slate.games; }\n`;
const code = [src('20_utils.js'), shim, src('69b_book.js')].join('\n');
const M = new Function(code + '\nreturn { parseBookProps, bookAmToDec, bookAmText, bookState, bookLineFor, bookMilestoneFor, bookHasEvent };')();
let passed = 0;
const t = (name, fn) => { try { fn(); passed++; } catch (e) { console.error('FAIL', name, '\n ', e.stack || e.message); process.exitCode = 1; } };
const it = (aid, name, line, am, open = am, openLine = line) => ({ athlete: { $ref: `http://x/v2/sports/basketball/leagues/nba/seasons/2027/athletes/${aid}?lang=en` }, type: { name },
  odds: { american: { value: am, open } }, current: { target: { value: line } }, open: { target: { value: openLine } } });

t('American odds convert to decimal', () => {
  assert.equal(M.bookAmToDec('+150'), 2.5); assert.equal(M.bookAmToDec('-200'), 1.5); assert.equal(M.bookAmToDec('-110'), 1.9091);
  assert.equal(M.bookAmToDec(''), null); assert.equal(M.bookAmToDec('EVEN'), null); assert.equal(M.bookAmToDec('+50'), null);
  assert.equal(M.bookAmText('150'), '+150'); assert.equal(M.bookAmText('-120'), '-120');
});
t('pairs read Over first, Under second; opening line and prices kept', () => {
  const r = M.parseBookProps([it(1, 'Total Rebounds', 5.5, '+109', '-116', 4.5), it(1, 'Total Rebounds', 5.5, '-144', '-114', 4.5)]);
  const b = r.lines.get('1|REB');
  assert.equal(b.line, 5.5); assert.equal(b.openLine, 4.5);
  assert.equal(b.over.am, '+109'); assert.equal(b.under.am, '-144'); assert.equal(b.over.openAm, '-116'); assert.equal(b.under.dec, M.bookAmToDec('-144'));
});
t('every main market maps to the site\'s stat', () => {
  const names = { 'Total Points': 'PTS', 'Total Assists': 'AST', 'Total 3-Point Field Goals': '3PM', 'Total Points and Rebounds': 'P+R', 'Total Points and Assists': 'P+A', 'Total Assists and Rebounds': 'R+A', 'Total Points, Rebounds, and Assists': 'PRA' };
  const items = Object.keys(names).flatMap((n, i) => [it(i + 10, n, 10.5, '-115'), it(i + 10, n, 10.5, '-105')]);
  const r = M.parseBookProps(items);
  Object.entries(names).forEach(([n, m], i) => assert.ok(r.lines.get(`${i + 10}|${m}`), n));
});
t('a lone price (no partner) or a mismatched pair is skipped, not guessed', () => {
  const r = M.parseBookProps([it(2, 'Total Points', 20.5, '-110'), it(3, 'Total Points', 18.5, '-110'), it(3, 'Total Points', 19.5, '-110'), it(4, 'Total Points', 12.5, '-110'), it(5, 'Total Points', 12.5, '-110')]);
  assert.equal(r.lines.size, 0);
});
t('milestones are kept per number; game and team markets are ignored', () => {
  const r = M.parseBookProps([it(7, 'Points Milestones', 15, '+107'), it(7, 'Points Milestones', 20, '+300'), it(7, 'Steals Milestones', 2, '+250'), { type: { name: '1st Half Total' }, current: { target: { value: 110.5 } }, odds: { american: { value: '-110' } } }]);
  assert.equal(r.miles.get('7|PTS').get(15).am, '+107'); assert.equal(r.miles.get('7|PTS').get(20).dec, 4); assert.equal(r.miles.get('7|STL').get(2).am, '+250');
  assert.equal(r.lines.size, 0);
});
t('lookups by event, player and stat', () => {
  const rec = { at: Date.now(), ok: true, ...M.parseBookProps([it(9, 'Total Assists', 6.5, '-120'), it(9, 'Total Assists', 6.5, '-110'), it(9, 'Assists Milestones', 8, '+200')]) };
  M.bookState.byEvent.set('401', rec);
  assert.equal(M.bookLineFor(401, 9, 'AST').line, 6.5); assert.equal(M.bookLineFor('401', '9', 'REB'), null); assert.equal(M.bookLineFor('999', 9, 'AST'), null);
  assert.equal(M.bookMilestoneFor('401', 9, 'AST', 8).am, '+200'); assert.equal(M.bookMilestoneFor('401', 9, 'AST', 9), null);
  assert.ok(M.bookHasEvent(401)); assert.ok(!M.bookHasEvent(402));
});
console.log(`${passed} book-line unit tests passed`);
