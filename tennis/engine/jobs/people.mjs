// Who they are: name, country, hand, height, birth date, latest official ranking. From the tour files (TennisMyLife), by our own player number.
import { DAY } from '../core/util.mjs';
const IOC = { LVA: 'LAT', PRI: 'PUR', PRT: 'POR', PRY: 'PAR', SVN: 'SLO', TWN: 'TPE', URY: 'URU', VNM: 'VIE', UNK: '', POC: '' };
export const country = (c) => (c in IOC ? IOC[c] : c || '');
// rows: fromTml() output, oldest first. A name or country that is already known stays (ESPN's are the current ones). ids.t: { "m" + tour id: our number }. people: Map "m123" -> {...}
export function learnPeople(rows, ids, people = new Map()) {
  rows.forEach(r => [[r.ta, r.na, r.ha, r.hta, r.ca, r.aa, r.ra, r.pa], [r.tb, r.nb, r.hb, r.htb, r.cb, r.ab, r.rb, r.pb]].forEach(([tid, n, h, ht, c, age, rk, pts]) => { const id = ids.t[r.sex + tid]; if (!id) return; const k = r.sex + id; let p = people.get(k); if (!p) people.set(k, p = {}); if (n && !p.n) p.n = n; if (h === 'R' || h === 'L') p.h = h; if (ht > 150 && ht < 225) p.ht = ht; if (!p.c && country(c)) p.c = country(c); if (age > 13 && !p.b) p.b = Math.round((r.t - age * 365.25 * DAY) / DAY) * DAY; if (rk) { p.rk = rk; p.pts = pts || null; p.ra = r.t; } })); return people;
}
