// Small shared helpers. Everything in engine/core is pure: the website, the GitHub jobs and the season replay all run the same code.
export const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const sum = (a) => a.reduce((s, v) => s + v, 0);
export const mean = (a) => (a.length ? sum(a) / a.length : null);
export const round = (v, d = 1) => (isNum(v) ? Math.round(v * 10 ** d) / 10 ** d : null);
export const logit = (p) => Math.log(p / (1 - p));
export const expit = (x) => 1 / (1 + Math.exp(-x));
export const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const sdOf = (a) => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(sum(a.map(v => (v - m) ** 2)) / (a.length - 1)); };

// Dates are 'YYYYMMDD' in US Eastern time: the league's own calendar day.
const ET = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
export const etDay = (t) => ET.format(new Date(t)).replaceAll('-', '');
const HR = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' });
export const etHour = (t) => +HR.format(new Date(t));
export const addDays = (k, n) => new Date(Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8) + n)).toISOString().slice(0, 10).replaceAll('-', '');
export const dayGap = (a, b) => Math.round((Date.UTC(+a.slice(0, 4), +a.slice(4, 6) - 1, +a.slice(6, 8)) - Date.UTC(+b.slice(0, 4), +b.slice(4, 6) - 1, +b.slice(6, 8))) / 864e5);
export const seasonOf = (k) => (+k.slice(4) >= 601 ? +k.slice(0, 4) : +k.slice(0, 4) - 1);   // 20270103 -> 2026 (the 2026 season)
// Weeks are numbers like 202616: season, then week. Playoffs carry on from the last regular week: 19 wild card, 20, 21, 22 the final.
export const wkOf = (season, type, week) => season * 100 + (type === 3 ? 18 + Math.min(4, week === 5 ? 4 : week) : week);
export const weekName = (wk) => { const w = wk % 100; return w <= 18 ? `Week ${w}` : { 19: 'Wild Card', 20: 'Divisional Round', 21: 'Conference Championships', 22: 'Super Bowl' }[w] || `Week ${w}`; };

export const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
// The same person is spelled differently by ESPN, Kalshi and the tracking archive.
export const nameKey = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.'’`]/g, '').replace(/-/g, ' ').replace(/\s+(jr|sr|ii|iii|iv|v)$/, '').replace(/\s+/g, ' ').trim();

// Chance of k or more for things you count (catches, carries, touchdowns): a negative binomial, a Poisson with extra spread.
export function countAtLeast(k, mu, varr) {
  if (!(mu > 0)) return k <= 0 ? 1 : 0;
  if (k <= 0) return 1;
  const v = Math.max(varr, mu * 1.02), p = mu / v, r = mu * p / (1 - p);
  let q = Math.exp(r * Math.log(p)), acc = q;
  for (let i = 1; i < k; i++) { q *= (r + i - 1) / i * (1 - p); acc += q; }
  return clamp(1 - acc, 0, 1);
}
// The same for yards, which are skewed and lumpy: a gamma curve with this average and spread.
const lnGamma = (z) => { const g = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]; let x = 0.99999999999980993; z -= 1; g.forEach((c, i) => { x += c / (z + i + 1); }); const t = z + 7.5; return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x); };
export function gammaAbove(x, mean, sd) {
  if (x <= 0) return 1; if (!(mean > 0)) return 0; const a = (mean / sd) ** 2, v = x * a / mean; if (a < 0.02) return 0; const front = Math.exp(a * Math.log(v) - v - lnGamma(a));
  if (v < a + 1) { let sum = 1 / a, term = sum; for (let n = 1; n < 300; n++) { term *= v / (a + n); sum += term; if (term < sum * 1e-10) break; } return clamp(1 - sum * front, 0, 1); }
  let b = v + 1 - a, c = 1e300, d = 1 / b, h = d; for (let i = 1; i < 300; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-10) break; } return clamp(front * h, 0, 1);
}
export const thisWeek = (at, now) => { const d = new Date(now), w = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - (d.getUTCDay() + 4) % 7); return Date.parse(at) >= w; };   // did it already practice since this week's Wednesday?
