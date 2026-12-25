// Which tournament a name means. ESPN has a number for each one; Kalshi and the results files write "Monte Carlo", "Adelaide 1", "French Open"
// or "World Tour". A name can fit more than one (men's and women's Hamburg, the two Paris events), so the answer is a list.
import { CITY, EVENTS } from './events.mjs';
import { words } from './names.mjs';
const ALSO = { 'french open': 172, 'world tour': 339, 'atp world tour': 339, 'atp finals': 339, 'nitto atp finals': 339, finals: 382, 'wta finals': 382, 'finals b': 382, 'paris masters': 13, 'rolex paris masters': 13, toronto: 421, montreal: 421, 'national bank open': 421, 'canada': 421, 'next gen atp': 865, 'next gen atp finals': 865, 'les sables d olonne': 1059, 'la bisbal d emporda': 949, 'queens': 129 };
const index = new Map(), put = (sex, name, tid, lv) => { const k = `${sex}|${words(name).join(' ')}`; if (!index.has(k)) index.set(k, []); if (!index.get(k).some(x => x[0] === tid)) index.get(k).push([tid, lv]); };
Object.entries(EVENTS).forEach(([tid, [name, city, , m, w]]) => [['m', m], ['w', w]].forEach(([sex, lv]) => { if (!lv) return; put(sex, name, tid, lv); if (city !== name) put(sex, city, tid, lv); })); Object.entries(ALSO).forEach(([n, tid]) => ['m', 'w'].forEach(sex => { const lv = EVENTS[tid][sex === 'm' ? 3 : 4]; if (lv) put(sex, n, String(tid), lv); }));
// -> ESPN's numbers, best guess first. second: a Challenger or WTA 125
export function tidsOf(sex, ev, second = false) {
  if (/ - /.test(ev)) { const l = String(ev).split(' - '), a = tidsOf(sex, l[0], second); return a.length ? a : tidsOf(sex, l.at(-1), second); }                       // "Wuhan Open - Wuhan"
  const k = words(ev).join(' '), l = index.get(`${sex}|${k}`) || []; if (!k) return []; const exact = (t) => words(EVENTS[t][0]).join(' ') === k || ALSO[k] === +t;       // "London" isn't Wimbledon, and "Indian Wells" isn't the WTA Finals
  return l.filter(([t, lv]) => (second ? lv === 1 : lv === 4 ? exact(t) : lv >= 2)).sort((a, b) => exact(b[0]) - exact(a[0]) || b[1] - a[1]).map(x => x[0]);
}
export const cityOf = (tid) => EVENTS[tid]?.[1] || null, landOf = (city) => CITY[city]?.[3] || null, zoneOf = (city) => CITY[city]?.[2] || null;
