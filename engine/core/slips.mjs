// The chance that every leg of a slip wins. Different matches have nothing to do with each other, so the chances simply multiply.
import { costOf } from './price.mjs';
import { rng } from './util.mjs';
export { rng };
export function chanceAll(legs) { const by = new Map(); for (const l of legs) { const h = by.get(l.mid); if (h && h.i !== l.i) return 0; by.set(l.mid, l); } let p = 1; by.forEach(l => { p *= l.p; }); return p; }
export function splitTwo(legs) {                             // the fairest halves: as close in chance as possible
  const n = legs.length; if (n < 4) return null; let best = null;
  for (let m = 1; m < (1 << (n - 1)); m++) { const a = [], b = []; legs.forEach((l, i) => ((m >> i) & 1 ? a : b).push(l)); if (Math.abs(a.length - b.length) > 1) continue; const pa = chanceAll(a), pb = chanceAll(b), d = Math.abs(Math.log(pa / pb)); if (!best || d < best.d) best = { a, b, pa, pb, d }; }
  return best && { a: best.a, b: best.b, pa: best.pa, pb: best.pb, any: 1 - (1 - best.pa) * (1 - best.pb), both: best.pa * best.pb };
}
// What a slip pays when every leg is bought at Kalshi's asking price, fee included. A leg nobody has priced counts 2 cents over its chance.
export const legCost = (l) => Math.min(.99, (l.cost != null ? l.cost : 100 * l.p + 2) / 100);
export const slipPay = (legs) => 1 / Math.min(.99, legs.reduce((s, l) => s * legCost(l), 1));
void costOf;
