// node scripts/kalshi.test.mjs (no network)
import assert from 'node:assert/strict';
import { nameKey, gameCode, parseMarket, parseDk, addRow } from './kalshi.mjs';
const m = { ticker: 'KXNBAREB-26DEC23CHAORL-ORLX-8', event_ticker: 'KXNBAREB-26DEC23CHAORL', yes_sub_title: 'Nikola Vučević: 8+', strike_type: 'greater', floor_strike: 7.5, yes_bid_dollars: '0.5000', yes_ask_dollars: '0.5100', yes_bid_size_fp: '6.00', yes_ask_size_fp: '20.00' };
assert.deepEqual(parseMarket(m), { game: '26DEC23CHAORL', player: 'nikola vucevic', stat: 'REB', k: 8, q: [0.5, 0.51, 6, 20] });
assert.equal(parseMarket({ ...m, yes_bid_dollars: '0.0000' }), null);
assert.equal(parseMarket({ ...m, floor_strike: 8.5 }), null);
assert.equal(gameCode('Portland Trail Blazers at Boston Celtics', '20261223'), '26DEC23PORBOS');
assert.equal(gameCode('Houston Rockets at Philadelphia 76ers', '20270104'), '27JAN04HOUPHI');
assert.equal(nameKey('Wendell Carter Jr.'), nameKey('Wendell Carter')); assert.equal(nameKey('Shai Gilgeous-Alexander'), 'shai gilgeous alexander'); assert.equal(nameKey("De'Aaron Fox"), 'deaaron fox');
const it = (n, v, a) => ({ athlete: { $ref: 'x/athletes/9?l' }, type: { name: n }, odds: { american: { value: a } }, current: { target: { value: v } } });
const d = parseDk([it('Rebounds Milestones', 10, '+220'), it('Total Rebounds (incl. overtime)', 7.5, '-105'), it('Total Rebounds (incl. overtime)', 7.5, '-125'), it('Total Points', 20, '-110'), it('Total Points', 20, '-110')]);
assert.deepEqual([...d], [['9|REB|10', ['+220', null]], ['9|REB|8', ['-105', '-125']]]);
const r = []; assert.equal(addRow(r, 'a', [null, null, null, null, null, null]), false);
assert.ok(addRow(r, 'a', [.5, .51, 1, 1, '-105', null])); assert.equal(addRow(r, 'b', [.51, .52, 9, 9, '-105', null]), false);
assert.ok(addRow(r, 'b', [.51, .52, 9, 9, '-105', null], true)); assert.ok(addRow(r, 'c', [.53, .54, 9, 9, '-105', null])); assert.ok(addRow(r, 'd', [.53, .54, 9, 9, '-110', null]));
assert.ok(addRow(r, 'e', [null, null, null, null, null, null])); assert.equal(addRow(r, 'f', [null, null, null, null, null, null]), false);
console.log('kalshi: all checks passed');
