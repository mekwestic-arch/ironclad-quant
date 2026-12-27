// Turning prices into chances, and chances into the most a play is worth paying for.
// Kalshi sells almost every football stat, with prices a cent or two apart, and over this season they were honest to within about two
// points at every level. So they come first. DraftKings' football lines reach us without prices: they tell us the number everyone is using.
import { clamp, expit, isNum, logit } from './util.mjs';

export const implied = (am) => (am == null ? null : am > 0 ? 100 / (am + 100) : -am / (100 - am));
export const centsToAm = (c) => (c > 0 && c < 100 ? (c <= 50 ? `+${Math.round((100 - c) / c * 100)}` : `-${Math.round(c / (100 - c) * 100)}`) : '');
const safe = (p) => clamp(p, 0.004, 0.996);
// How often the Over hits at DraftKings' main line, by stat (2024 to 2026). Only used while Kalshi has nothing posted.
export const LINE_P = { PASS: .495, PTD: .47, CMP: .49, ATT: .49, INT: .5, 'P+R': .5, RUSH: .475, CAR: .47, 'R+R': .485, RECY: .495, REC: .482, LREC: .49, LRSH: .475, KP: .48 };
export const MARGIN = { kal: 2, est: 3, line: 6 };          // cents under the fair chance before a Novig price counts as good
export const MAX_SPREAD = 8; const STEP = { PASS: 50, PTD: 1, CMP: 5, ATT: 5, INT: 1, RUSH: 20, CAR: 6, 'R+R': 30, RECY: 20, REC: 1, TD: 1 };
// Kalshi rows: [[k, bid, ask], ...] in cents. Exact number, or read off a straight line (log-odds) between the two next to it; on this
// season's prices that was within a cent.
export function kalshiAt(rows, k, stat) {
  if (!rows?.length) return null; const r = rows.find(x => x[0] === k); if (r && r[2] - r[1] <= MAX_SPREAD) return { p: (r[1] + r[2]) / 200, src: 'kal', bid: r[1], ask: r[2] };
  const good = rows.filter(x => x[2] - x[1] <= MAX_SPREAD), a = good.filter(x => x[0] < k).pop(), b = good.find(x => x[0] > k); if (!a || !b || b[0] - a[0] > (STEP[stat] || 0)) return null;
  const m = (x) => logit(safe((x[1] + x[2]) / 200)), w = (k - a[0]) / (b[0] - a[0]); return { p: expit(m(a) * (1 - w) + m(b) * w), src: 'est', from: [a[0], b[0]] };
}
export const maxCents = (q) => (q ? Math.floor(100 * q.p - MARGIN[q.src] + 1e-9) : null);

// All the "k or more" prices for one player and stat, lowest first. line = DraftKings' number, or null.
export function ladder(stat, { line = null, kal = null } = {}) {
  const out = new Map(), put = (k, q) => { if (q && isNum(q.p) && q.p > 0.012 && q.p < 0.985 && k > 0 && !out.has(k)) out.set(k, { k, ...q }); };
  (kal || []).forEach(r => { const q = kalshiAt(kal, r[0], stat); if (q?.src === 'kal') put(r[0], q); });
  if (line != null && line % 1 === 0.5) { const k = line + 0.5, q = kalshiAt(kal, k, stat); put(k, q || (out.size ? null : { p: LINE_P[stat] ?? .485, src: 'line' })); }
  const a = [...out.values()].sort((x, y) => x.k - y.k); for (let i = 1; i < a.length; i++) if (a[i].p > a[i - 1].p) a[i].p = a[i - 1].p;   // more can never be likelier than less
  a.forEach(q => { q.max = maxCents(q); }); return a;
}
// The chance at any number, also one nobody has posted.
export function chanceAt(rungs, k, stat) {
  const r = rungs.find(x => x.k === k); if (r) return r; const a = rungs.filter(x => x.k < k).pop(), b = rungs.find(x => x.k > k); if (!a || !b || b.k - a.k > (STEP[stat] || 0)) return null;
  const w = (k - a.k) / (b.k - a.k), q = { k, p: expit(logit(safe(a.p)) * (1 - w) + logit(safe(b.p)) * w), src: 'est', made: true }; q.max = maxCents(q); return q;
}
// A price typed by hand, in cents: 52, 52¢, 0.52, -108 or +120. Null when it can't be a price.
export function readPrice(raw) {
  const s = String(raw ?? '').trim().replace(/\s|¢|\$|%|c$/gi, '').replace(/^[−–]/, '-'); if (/^even$/i.test(s)) return 50; if (!/^[+-]?\d*\.?\d+$/.test(s)) return null;
  const n = parseFloat(s); if (Math.abs(n) >= 100) return +(n > 0 ? 10000 / (n + 100) : -n * 100 / (100 - n)).toFixed(1); if (/^[+-]/.test(s)) return null; const c = n < 1 ? n * 100 : n; return c >= 1 && c <= 99 ? +c.toFixed(1) : null;
}
export function judge(cents, q) { const gap = +(100 * q.p - cents).toFixed(1), need = MARGIN[q.src]; return { good: gap >= need - 1e-9, gap, need }; }

// A payout typed by hand -> how many times the stake comes back: 3.2, 3.2x, +150, -110, 40¢. A bare number of 100 or more can be odds or a
// multiple; the one nearer to the fair payout wins. Null when it can't be a payout.
export function readPay(raw, fair = 3) {
  const s = String(raw ?? '').trim().replace(/[\s,$]/g, '').replace(/^[−–]/, '-'); if (!s) return null; const am = (v) => (v >= 100 ? 1 + v / 100 : v <= -100 ? 1 + 100 / -v : null);
  if (/^[+-]\d+(\.\d+)?$/.test(s)) return am(+s); const c = /^(\d+(?:\.\d+)?)(¢|c)$/i.exec(s); if (c) return +c[1] > 0 && +c[1] < 100 ? 100 / +c[1] : null;
  const m = /^(\d*\.?\d+)(x?)$/i.exec(s); if (!m) return null; const v = +m[1]; if (!(v > 1) || v > 1e5) return null; if (m[2] || v < 100) return v; const o = am(v), far = (q) => Math.abs(Math.log(q / fair)); return far(o) < far(v) ? o : v;
}
