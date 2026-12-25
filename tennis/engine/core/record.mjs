// How the lists did, day by day, at Kalshi's asking price with its fee. The same code grades the replayed days and the live ones.
import { LIST_KEYS, SLIPS, TAG } from './lists.mjs';
import { moveOf } from './day.mjs';
import { costOf } from './price.mjs';
import { round, sum } from './util.mjs';
export const RULE_FROM = '20250601';                         // the rule was learned on matches before this day
const sideOf = (r, i) => { const mid = (r.q[0] + r.q[1]) / 200, p = i ? 1 - r.p : r.p, ask = i ? 100 - r.q[0] : r.q[1]; return { i, p, k: i ? 1 - mid : mid, cost: costOf(ask) / 100, hit: r.w === 1 || r.w === 2 ? (r.w === 1) === (i === 0) : null }; };
export function tally(l) { const g = l.filter(x => x.hit != null), n = g.length; return { n, hits: g.filter(x => x.hit).length, exp: round(sum(g.map(x => x.k)), 4) || 0, ours: round(sum(g.map(x => x.p)), 4) || 0, units: round(sum(g.map(x => (x.hit ? 1 / x.cost - 1 : -1))), 3) || 0, v: round(sum(g.map(x => x.k * (1 - x.k))), 4) || 0 }; }
export const addUp = (a) => ({ n: sum(a.map(x => x.n)), hits: sum(a.map(x => x.hits)), exp: round(sum(a.map(x => x.exp)), 1), ours: round(sum(a.map(x => x.ours)), 1), units: round(sum(a.map(x => x.units)), 1), v: round(sum(a.map(x => x.v)), 1) });
// Fixed before the season: a good day passes 4 of 5.
export function checklist({ saved, must, main, board, move }) { const t = addUp(main), roi = t.n ? t.units / t.n : null, all = board.n ? board.units / board.n : null; return [saved == null ? null : saved >= must, t.n ? t.units > 0 : null, move == null ? null : move > 0, t.n ? Math.abs(t.hits - t.ours) <= 2 * Math.sqrt(t.v) : null, roi == null || all == null ? null : roi > all]; }
// doc: one day file. -> one line of the record
export function gradeDay(doc, { live = false } = {}) {
  const lists = {}, picks = {}, all = Object.entries(doc.m).filter(([, r]) => r.q), tour = all.filter(([, r]) => r.lv >= 2);
  LIST_KEYS.forEach(k => { const l = []; all.forEach(([id, r]) => [0, 1].forEach(i => { if (r.tg?.[i] & TAG[k]) l.push({ id, r, ...sideOf(r, i) }); })); lists[k] = tally(l); picks[k] = l.sort((a, b) => b.p - a.p).map(x => [x.i ? x.r.b : x.r.a, x.i ? x.r.nb : x.r.na, x.i ? x.r.na : x.r.nb, round(x.p, 3), round(x.k, 3), round(x.cost, 3), x.hit == null ? (x.r.w === 0 ? -1 : null) : x.hit ? 1 : 0, x.r.ev]); });
  const board = tally(tour.map(([, r]) => { const mid = r.q[0] + r.q[1]; return sideOf(r, mid >= 100 ? 0 : 1); })), slips = Object.entries(doc.slips || {}).map(([key, s]) => { const legs = s.legs.map(([mid, i, p, k, cost]) => { const r = doc.m[mid], w = r?.w; return [i ? r?.b : r?.a, i ? r?.nb : r?.na, i ? r?.na : r?.nb, round(p, 3), round(k, 3), round(cost / 100, 3), w === 1 || w === 2 ? ((w === 1) === (i === 0) ? 1 : 0) : w === 0 || !r ? -1 : null]; }), on = legs.filter(l => l[6] !== -1); return { key, p: s.p, cost: round(on.reduce((a, l) => a * l[5], 1), 4), hit: !on.length ? -1 : on.some(l => l[6] === 0) ? 0 : on.every(l => l[6] === 1) ? 1 : null, legs }; });
  const wait = all.filter(([, r]) => r.w == null).length, main = ['under', 'match', 'likely'].map(k => lists[k]), saved = live ? tour.length : null, must = tour.length + (live ? (doc.miss || []).length : 0), move = live ? moveOf(doc) : null;
  return { d: doc.d, src: live ? 'live' : 'replay', n: tour.length, ...(wait ? { left: wait } : {}), ...(must > tour.length ? { miss: must - tour.length } : {}), lists, picks, slips, board, ...(live ? { move } : {}), check: checklist({ saved, must, main, board, move }) };
}
export function summary(days) {
  const s = Object.fromEntries(LIST_KEYS.map(k => [k, addUp(days.map(d => d.lists[k]))])), slips = Object.fromEntries(SLIPS.map(([key]) => { const l = days.flatMap(d => d.slips.filter(x => x.key === key && (x.hit === 1 || x.hit === 0))); return [key, { n: l.length, hits: l.filter(x => x.hit === 1).length, exp: round(sum(l.map(x => x.legs.filter(q => q[6] !== -1).reduce((a, q) => a * q[4], 1))), 1), units: round(sum(l.map(x => (x.hit === 1 ? 1 / x.cost - 1 : -1))), 1) }]; })); return { ...s, slips, board: addUp(days.map(d => d.board)) };
}
