// node scripts/kalshi_live.test.mjs
import assert from 'node:assert/strict';
import { quoteOf, buildDoc } from './kalshi_live.mjs';
const m = (t, s, k, b, a, x = {}) => ({ ticker: `${t}-26DEC25SASNYK-X-${k}`, event_ticker: `${t}-26DEC25SASNYK`, yes_sub_title: `${s}: ${k}+`, strike_type: 'greater', floor_strike: k - 0.5, yes_bid_dollars: b, yes_ask_dollars: a, ...x });
assert.deepEqual(quoteOf(m('KXNBAPTS', 'Karl-Anthony Towns', 20, '0.5300', '0.5550')), { game: '26DEC25SASNYK', key: 'karl anthony towns|PTS', row: [20, 53, 55.5] });
assert.equal(quoteOf(m('KXNBAPTS', 'A', 20, '0.0000', '0.5')), null); assert.equal(quoteOf(m('KXNBAPTS', 'A', 20, '0.4', '1.0')), null);
assert.equal(quoteOf(m('KXNBAPTS', 'A', 20, '0.40', '0.53')), null, 'too wide'); assert.equal(quoteOf(m('KXNBASPREAD', 'A', 20, '0.4', '0.5')), null);
assert.equal(quoteOf(m('KXNBAPTS', 'A', 20, '0.4', '0.5', { floor_strike: 20 })), null, 'strike must be k or more');
const now = Date.parse('2026-12-25T12:00:00Z'), d = buildDoc([m('KXNBAPTS', 'Al Horford', 15, '0.2', '0.25'), m('KXNBAPTS', 'Al Horford', 10, '0.6', '0.65'), m('KXNBAPRA', 'Al Horford', 20, '0.5', '0.52'), { ...m('KXNBAPTS', 'Z', 5, '0.5', '0.52'), event_ticker: 'KXNBAPTS-26DEC25MIABOS' }],
  [{ code: '26DEC25SASNYK', start: '2026-12-25T17:00Z' }, { code: '26DEC25MIABOS', start: '2026-12-25T11:00Z' }], now);
assert.deepEqual(Object.keys(d.games), ['26DEC25SASNYK'], 'started games are dropped');
assert.deepEqual(d.games['26DEC25SASNYK'].q, { 'al horford|PRA': [[20, 50, 52]], 'al horford|PTS': [[10, 60, 65], [15, 20, 25]] });
console.log('kalshi live tests passed');
