// What a win is worth and the most to pay for it. Kalshi sells every tour match a cent or two apart, and over 24,000 matches its price was as
// sharp as the sharpest bookmaker's. So the price comes first, and what it tends to miss is added on top.
import { isNum } from './util.mjs';
export const MARGIN = { kal: 2, own: 6 };                   // cents to keep for yourself under the real chance. More when nobody has priced the match yet
export const MAX_SPREAD = 8;
export const implied = (am) => (am == null ? null : am > 0 ? 100 / (am + 100) : -am / (100 - am));
export const centsToAm = (c) => (c > 0 && c < 100 ? (c <= 50 ? `+${Math.round((100 - c) / c * 100)}` : `-${Math.round(c / (100 - c) * 100)}`) : '');
export const fee = (ask) => 7 * (ask / 100) * (1 - ask / 100);  // Kalshi's fee, in cents a contract
export const costOf = (ask) => ask + fee(ask);                // what a win really costs there, in cents
export const maxCents = (p, src = 'kal') => (isNum(p) ? Math.max(0, Math.floor(100 * p - MARGIN[src] + 1e-9)) : null);
// The price from one player's side, from both markets of a match: { a: [bid, ask], b: [bid, ask] } in cents
export function quote(a, b) { const ok = (q) => q && q[0] > 0 && q[1] < 100 && q[1] > q[0], x = ok(a) ? a : null, y = ok(b) ? [100 - b[1], 100 - b[0]] : null; if (!x && !y) return null; const q = x && y ? [Math.max(x[0], y[0]), Math.min(x[1], y[1])] : x || y, r = q[1] > q[0] ? q : x; return r[1] - r[0] <= MAX_SPREAD ? [+r[0].toFixed(1), +r[1].toFixed(1)] : null; }
// A price typed by hand, in cents: 52, 52¢, 0.52, -108 or +120. Null when it can't be a price.
export function readPrice(raw) {
  const s = String(raw ?? '').trim().replace(/\s|¢|\$|%|c$/gi, '').replace(/^[−–]/, '-'); if (/^even$/i.test(s)) return 50; if (!/^[+-]?\d*\.?\d+$/.test(s)) return null;
  const n = parseFloat(s); if (Math.abs(n) >= 100) return +(n > 0 ? 10000 / (n + 100) : -n * 100 / (100 - n)).toFixed(1); if (/^[+-]/.test(s)) return null; const c = n < 1 ? n * 100 : n; return c >= 1 && c <= 99 ? +c.toFixed(1) : null;
}
export function judge(cents, p, src = 'kal') { const gap = +(100 * p - cents).toFixed(1), need = MARGIN[src]; return { good: gap >= need - 1e-9, gap, need }; }

// A payout typed by hand -> how many times the stake comes back: 3.2, 3.2x, +150, -110, 40¢. A bare number of 100 or more can be odds or a
// multiple; the one nearer to the fair payout wins. Null when it can't be a payout.
export function readPay(raw, fair = 3) {
  const s = String(raw ?? '').trim().replace(/[\s,$]/g, '').replace(/^[−–]/, '-'); if (!s) return null; const am = (v) => (v >= 100 ? 1 + v / 100 : v <= -100 ? 1 + 100 / -v : null);
  if (/^[+-]\d+(\.\d+)?$/.test(s)) return am(+s); const c = /^(\d+(?:\.\d+)?)(¢|c)$/i.exec(s); if (c) return +c[1] > 0 && +c[1] < 100 ? 100 / +c[1] : null;
  const m = /^(\d*\.?\d+)(x?)$/i.exec(s); if (!m) return null; const v = +m[1]; if (!(v > 1) || v > 1e5) return null; if (m[2] || v < 100) return v; const o = am(v), far = (q) => Math.abs(Math.log(q / fair)); return far(o) < far(v) ? o : v;
}
