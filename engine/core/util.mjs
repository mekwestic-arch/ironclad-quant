// Small shared helpers. Everything in engine/core is pure: the website, the GitHub jobs and the season replay all run the same code.
export const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const sum = (a) => a.reduce((s, v) => s + v, 0);
// The normal curve and its inverse (Acklam), good to 1e-7 and 1e-9.
export function normal(z) { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return z > 0 ? 1 - d : d; }
export function invNorm(p) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572], c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  if (p < 0.02425) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 0.97575) return -invNorm(1 - p); const q = p - 0.5, r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
export const mean = (a) => (a.length ? sum(a) / a.length : null);
export const round = (v, d = 1) => (isNum(v) ? Math.round(v * 10 ** d) / 10 ** d : null);
export const logit = (p) => Math.log(p / (1 - p));
export const expit = (x) => 1 / (1 + Math.exp(-x));
export const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const sdOf = (a) => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(sum(a.map(v => (v - m) ** 2)) / (a.length - 1)); };

// Dates are 'YYYYMMDD' in US Eastern time: the NBA's own calendar day.
const ET = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
export const etDay = (t) => ET.format(new Date(t)).replaceAll('-', '');
// A clock time in New York on that day, right in summer time too.
const ETH = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' });
export const etTime = (k, hour) => { const t = Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8), hour + 5); return t - (+ETH.format(t) - hour) * 3600e3; };
export const addDays = (k, n) => new Date(Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8) + n)).toISOString().slice(0, 10).replaceAll('-', '');
export const dayGap = (a, b) => Math.round((Date.UTC(+a.slice(0, 4), +a.slice(4, 6) - 1, +a.slice(6, 8)) - Date.UTC(+b.slice(0, 4), +b.slice(4, 6) - 1, +b.slice(6, 8))) / 864e5);
export const seasonOf = (k) => (+k.slice(4) >= 901 ? +k.slice(0, 4) : +k.slice(0, 4) - 1);   // 20261224 -> 2026 (the 2026-27 season)

export const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
// The same person is spelled differently by ESPN, Kalshi and the tracking archive.
export const nameKey = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.'’`]/g, '').replace(/-/g, ' ').replace(/\s+(jr|sr|ii|iii|iv|v)$/, '').replace(/\s+/g, ' ').trim();

// Chance that a player with this average and spread finishes with k or more. Counting stats are lumpy and skewed to the right,
// so this uses a negative binomial (a Poisson with extra spread), not a bell curve.
export function countAtLeast(k, mu, varr) {
  if (!(mu > 0)) return k <= 0 ? 1 : 0;
  if (k <= 0) return 1;
  const v = Math.max(varr, mu * 1.02), p = mu / v, r = mu * p / (1 - p);
  let q = Math.exp(r * Math.log(p)), acc = q;
  for (let i = 1; i < k; i++) { q *= (r + i - 1) / i * (1 - p); acc += q; }
  return clamp(1 - acc, 0, 1);
}

export const thisWeek = (at, now) => { const d = new Date(now), w = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - (d.getUTCDay() + 4) % 7); return Date.parse(at) >= w; };   // did it already practice since this week's Wednesday?
