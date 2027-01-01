// Turning prices into chances, and chances into the most a play is worth paying for.
// Kalshi's middle price was the best estimate of a prop's real chance over a full season (99,822 markets), so it comes first.
// DraftKings fills the gaps: its Overs hit about a point less often than its own no-vig price says, in every one of four seasons.
import { clamp, expit, invNorm, isNum, logit, normal } from './util.mjs';

export const implied = (am) => (am == null ? null : am > 0 ? 100 / (am + 100) : -am / (100 - am));
export const centsToAm = (c) => (c > 0 && c < 100 ? (c <= 50 ? `+${Math.round((100 - c) / c * 100)}` : `-${Math.round(c / (100 - c) * 100)}`) : '');
const safe = (p) => clamp(p, 0.004, 0.996);
// Two-sided DraftKings line: split the margin evenly, then the small Over correction.
export function dkTwoSided(over, under) { const a = implied(over), b = implied(under); return a && b ? expit(logit(safe(a / (a + b))) - 0.045) : null; }
// Alternate lines only show an Over, and the margin in them isn't the same everywhere: smallest near even money, biggest on long shots and on
// near-certainties. Measured against Kalshi's middle price on 67,196 matching numbers from Dec 25 to 31, 2026; the first four days alone give the
// same curve as the last three. The flat 0.28 from before (2,548 numbers) read up to 3 points too low between 20 and 65%, and 2 too high near 90%.
export const CURVE_FROM = '20270101';
export function dkOneSided(over, day = CURVE_FROM) { const a = implied(over); if (!a) return null; const x = logit(safe(a)); return expit(x - (String(day) >= CURVE_FROM ? 0.157 + 0.019 * x + 0.0418 * x * x : 0.28)); }

// The chance at a number k between two known ones, a = [k, p] and b = [k, p]. A straight line in log-odds reads a little high, a bell curve a
// little low; their average was on target against Kalshi's own middle steps (20,000 of them) and Novig's prices.
export function between(a, b, k) {
  const w = (k - a[0]) / (b[0] - a[0]), f = (v) => Math.sqrt(Math.max(v - 0.5, 0)), v = (f(k) - f(a[0])) / (f(b[0]) - f(a[0])), pa = safe(a[1]), pb = safe(b[1]);
  return (expit(logit(pa) * (1 - w) + logit(pb) * w) + normal(invNorm(pa) * (1 - v) + invNorm(pb) * v)) / 2;
}
export const MARGIN = { kal: 2, est: 3, dk: 4, alt: 4 };      // cents under the fair chance before a Novig price counts as good
export const MAX_SPREAD = 6; const STEP = { PTS: 5, PRA: 5, REB: 2, AST: 2 };
// Kalshi rows: [[k, bid, ask], ...] in cents. Exact strike, or worked out from the two next to it.
export function kalshiAt(rows, k, stat) {
  if (!rows?.length) return null;
  const r = rows.find(x => x[0] === k); if (r && r[2] - r[1] <= MAX_SPREAD) return { p: (r[1] + r[2]) / 200, src: 'kal', bid: r[1], ask: r[2] };
  const a = rows.filter(x => x[0] < k).pop(), b = rows.find(x => x[0] > k); if (!a || !b || b[0] - a[0] > (STEP[stat] || 0) || a[2] - a[1] > MAX_SPREAD || b[2] - b[1] > MAX_SPREAD) return null;
  const m = (x) => [x[0], (x[1] + x[2]) / 200]; return { p: between(m(a), m(b), k), src: 'est', from: [a[0], b[0]] };
}
export const maxCents = (q) => (q ? Math.floor(100 * q.p - MARGIN[q.src] + 1e-9) : null);

// All the "k or more" prices for one player and stat, lowest first. main = [line, over, under], miles = [[k, price]], day: the day of the game.
export function ladder(stat, { main = null, miles = [], kal = null, day = undefined } = {}) {
  const out = new Map(), put = (k, q) => { if (q && q.p > 0.015 && q.p < 0.985 && k > 0 && !out.has(k)) out.set(k, { k, ...q }); };
  (kal || []).forEach(r => { const q = kalshiAt(kal, r[0], stat); if (q?.src === 'kal') put(r[0], q); });
  if (main && main[0] % 1 === 0.5) { const k = main[0] + 0.5, e = kalshiAt(kal, k, stat); put(k, e?.src === 'est' ? e : { p: dkTwoSided(main[1], main[2]), src: 'dk' }); }
  miles.forEach(([k, price]) => put(k, kalshiAt(kal, k, stat) || { p: dkOneSided(price, day), src: 'alt' }));
  const a = [...out.values()].filter(q => isNum(q.p)).sort((x, y) => x.k - y.k); for (let i = 1; i < a.length; i++) if (a[i].p > a[i - 1].p) a[i].p = a[i - 1].p;   // more can never be likelier than less
  a.forEach(q => { q.max = maxCents(q); }); return a;
}

// The chance at any number, also one nobody has posted: worked out from the two nearest prices.
export function chanceAt(rungs, k) {
  const r = rungs.find(x => x.k === k); if (r) return r; const a = rungs.filter(x => x.k < k).pop(), b = rungs.find(x => x.k > k); if (!a || !b || b.k - a.k > 6) return null;
  const kal = [a, b].every(x => x.src === 'kal' || x.src === 'est'), q = { k, p: between([a.k, a.p], [b.k, b.p], k), src: kal ? 'est' : 'alt', made: true }; q.max = maxCents(q); return q;
}

// A price typed by hand, in cents: 52, 52¢, 0.52, -108 or +120. Null when it can't be a price.
export function readPrice(raw) {
  const s = String(raw ?? '').trim().replace(/\s|¢|\$|%|c$/gi, '').replace(/^[−–]/, '-'); if (/^even$/i.test(s)) return 50; if (!/^[+-]?\d*\.?\d+$/.test(s)) return null;
  const n = parseFloat(s); if (Math.abs(n) >= 100) return +(n > 0 ? 10000 / (n + 100) : -n * 100 / (100 - n)).toFixed(1);
  if (/^[+-]/.test(s)) return null; const c = n < 1 ? n * 100 : n; return c >= 1 && c <= 99 ? +c.toFixed(1) : null;
}
// good: at or under the "up to" on the screen, which is in whole cents.
export function judge(cents, q) { return { good: cents <= maxCents(q) + 1e-9, gap: +(100 * q.p - cents).toFixed(1), need: MARGIN[q.src] }; }

// A payout typed by hand -> how many times the stake comes back: 3.2, 3.2x, +150, -110, 40¢. A bare number of 100 or more can be odds or a
// multiple; the one nearer to the fair payout wins. Null when it can't be a payout.
export function readPay(raw, fair = 3) {
  const s = String(raw ?? '').trim().replace(/[\s,$]/g, '').replace(/^[−–]/, '-'); if (!s) return null; const am = (v) => (v >= 100 ? 1 + v / 100 : v <= -100 ? 1 + 100 / -v : null);
  if (/^[+-]\d+(\.\d+)?$/.test(s)) return am(+s); const c = /^(\d+(?:\.\d+)?)(¢|c)$/i.exec(s); if (c) return +c[1] > 0 && +c[1] < 100 ? 100 / +c[1] : null;
  const m = /^(\d*\.?\d+)(x?)$/i.exec(s); if (!m) return null; const v = +m[1]; if (!(v > 1) || v > 1e5) return null; if (m[2] || v < 100) return v; const o = am(v), far = (q) => Math.abs(Math.log(q / fair)); return far(o) < far(v) ? o : v;
}
