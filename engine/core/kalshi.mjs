// Kalshi's match markets. Every match has two, one for each player to win. If nobody plays a ball it's settled at a fair price;
// a player who stops injured after the start has lost.
import { quote } from './price.mjs';
import { HOUR } from './util.mjs';
export const SERIES = { KXATPMATCH: ['m', 2], KXWTAMATCH: ['w', 2], KXATPCHALLENGERMATCH: ['m', 1], KXWTACHALLENGERMATCH: ['w', 1], KXUNITEDCUPMATCH: [null, 2], KXDAVISCUPMATCH: ['m', 2], KXLAVERCUPMATCH: ['m', 2] };
const cents = (v) => (v === '' || v == null || !Number.isFinite(+v) ? null : Math.round(+v * 1000) / 10);
const RND = [[/qualif\w* round 1/i, 1], [/qualif\w* round 2/i, 2], [/qualif/i, 3], [/round of (128|96)/i, 4], [/round of 64/i, 5], [/round of 32/i, 6], [/round of 16|1\/8/i, 7], [/1\/16/i, 6], [/1\/32/i, 5], [/1\/64/i, 4], [/group|round robin/i, 8], [/quarter/i, 9], [/semi/i, 10], [/\bfinals?\b/i, 12]];
// markets -> one row per match: { tick, ser, sex, lv, names: [a, b], q: [bid, ask] for the first, exp, ev, rd, open, win }
export function parseMarkets(list) {
  const by = new Map(); list.forEach(m => { const k = m.event_ticker || String(m.ticker).split('-').slice(0, 2).join('-'); if (!by.has(k)) by.set(k, []); by.get(k).push(m); }); const out = [];
  by.forEach((ms, tick) => { const ser = tick.split('-')[0], s = SERIES[ser]; if (!s || ms.length < 2) return; const two = [...ms].sort((a, b) => a.ticker.localeCompare(b.ticker)).slice(0, 2), names = two.map(m => String(m.yes_sub_title || '').trim()); if (names.some(n => !n)) return; const g = (m) => [cents(m.yes_bid_dollars), cents(m.yes_ask_dollars)], done = two.some(m => /settled|finalized|determined|closed/i.test(m.status || '') || m.result), rule = two[0].rules_primary || '', where = (rule.match(/ in the (\d{4} )?(.+?)(?: after a ball| ?, then the market)/i) || [])[2] || '', rd = (RND.find(([rx]) => rx.test(where)) || [null, 4])[1], res = two.map(m => m.result);
    const ev = where.replace(/\b(men|women)'?s? singles\b/gi, '').replace(/^(ATP|WTA)( Challenger| 125K?)? /i, '').replace(/ ?professional tennis tournament.*$/i, '').replace(/ (qualif\w*( round)?( \d)?|round of \d+|1\/\d+ finals?|quarter ?-?finals?|semi ?-?finals?|finals?|group \w+|round robin|round \d|round)( |$).*$/i, '').replace(/\(.*\)/, '').trim();
    out.push({ tick, ser, sex: s[0], lv: s[1], names, q: done ? null : quote(g(two[0]), g(two[1])), exp: two[0].expected_expiration_time || two[0].occurrence_datetime || null, ev, rd, open: !done, win: res[0] === 'yes' || res[1] === 'no' ? 1 : res[1] === 'yes' || res[0] === 'no' ? 2 : done && res.some(r => r === 'scalar') ? 0 : null }); }); return out;
}
// Kalshi doesn't say when a match starts, only when it expects it to be over. Ninety-five of a hundred started later than three hours before that.
export const startGuess = (exp) => Date.parse(exp) - 3 * HOUR;
