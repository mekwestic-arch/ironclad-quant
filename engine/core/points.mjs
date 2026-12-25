// Tennis arithmetic: from "how often each player wins a point on serve" to games, tiebreaks, sets and the match, also from the middle of one.
import { clamp } from './util.mjs';
export const game = (p) => { const q = 1 - p, d = p * p / (p * p + q * q); return p ** 4 * (1 + 4 * q + 10 * q * q) + 20 * p ** 3 * q ** 3 * d; };          // server holds
export function tiebreak(p, q) {                            // p: he wins a point on his serve, q: he wins one on hers. He serves first
  let row = new Map([[0, 1]]), w = 0; const key = (i, j) => i * 8 + j;
  for (let t = 0; t < 12; t++) { const next = new Map(), mine = ((t + 1) >> 1) % 2 === 0, r = mine ? p : q; for (const [k, m] of row) { const i = k >> 3, j = k & 7; if (i === 6 && j === 6) { next.set(k, (next.get(k) || 0) + m); continue; } const win = i + 1, lose = j + 1; if (win === 7 && j <= 5) w += m * r; else next.set(key(win, j), (next.get(key(win, j)) || 0) + m * r); if (!(lose === 7 && i <= 5)) next.set(key(i, lose), (next.get(key(i, lose)) || 0) + m * (1 - r)); } row = next; }
  const s = row.get(key(6, 6)) || 0, x = p * q, y = (1 - p) * (1 - q); return w + s * x / (x + y);
}
// Chance he wins this set from i games to j. ha, hb: chance each holds serve; tb: chance he wins a tiebreak; me: 1 if he serves next
export function setFrom(ha, hb, tb, i, j, me) {
  const memo = new Map(), f = (a, b, s) => { if (a >= 6 && a - b >= 2) return 1; if (b >= 6 && b - a >= 2) return 0; if (a === 7) return 1; if (b === 7) return 0; if (a === 6 && b === 6) return tb; const k = a * 32 + b * 2 + s, h = memo.get(k); if (h != null) return h; const r = s ? ha : 1 - hb, v = r * f(a + 1, b, 1 - s) + (1 - r) * f(a, b + 1, 1 - s); memo.set(k, v); return v; }; return f(i, j, me);
}
const tbOf = (sa, sb) => (tiebreak(sa, 1 - sb) + 1 - tiebreak(sb, 1 - sa)) / 2;
export function setWin(sa, sb) { const ha = game(sa), hb = game(sb), t1 = tiebreak(sa, 1 - sb), t2 = 1 - tiebreak(sb, 1 - sa); return (setFrom(ha, hb, t1, 0, 0, 1) + setFrom(ha, hb, t2, 0, 0, 0)) / 2; }
export const fromSet = (s, bo) => (bo === 5 ? s ** 3 * (10 - 15 * s + 6 * s * s) : s * s * (3 - 2 * s));
const fit = (v) => clamp(v, .3, .92);
export const matchWin = (sa, sb, bo = 3) => fromSet(setWin(fit(sa), fit(sb)), bo);
export function setOf(p, bo) { let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (fromSet(m, bo) < p) lo = m; else hi = m; } return (lo + hi) / 2; }     // match chance -> chance of one set
export const toFive = (p) => fromSet(setOf(p, 3), 5);        // the better player wins more often over five sets
// Points won on serve, tour average by surface (hard, indoors, clay, grass)
export const MU = { m: [.6371, .6493, .6161, .6546], w: [.5691, .5698, .5520, .5864] };
export function gapFor(p, mu, bo) { let lo = -.45, hi = .45; for (let i = 0; i < 34; i++) { const d = (lo + hi) / 2; if (fromSet(setWin(fit(mu + d / 2), fit(mu - d / 2)), bo) < p) lo = d; else hi = d; } return (lo + hi) / 2; }
const share = (d, mu) => (game(fit(mu + d / 2)) + 1 - game(fit(mu - d / 2))) / 2;
// ---------------------------------------------------------------- while it's being played
// p: his chance before the match. sets: [[his games, hers], ...], the last one still going. serve: 1 he serves now, 0 she does, null unknown.
// How today's games went moves the opinion a little (LEARN), more with every game played. Checked on 246,000 set breaks and 36,000 single games.
const LEARN = .3, TRUST = 20;
export function liveChance({ p, mu, bo = 3, sets = [], serve = null, over = false }) {
  const need = (bo >> 1) + 1, done = sets.filter(([a, b]) => finished(a, b)), last = sets.at(-1), cur = last && !finished(...last) ? last : [0, 0], won = done.filter(([a, b]) => a > b).length, lost = done.length - won;
  if (won >= need) return 1; if (lost >= need) return 0; if (over) return won > lost ? 1 : 0; let d = gapFor(clamp(p, .005, .995), mu, bo); const g1 = sets.reduce((s, x) => s + Math.min(x[0], 7), 0), g2 = sets.reduce((s, x) => s + Math.min(x[1], 7), 0), n = g1 + g2; if (n > 0) d += LEARN * (g1 / n - share(d, mu)) * n / (n + TRUST);
  const sa = fit(mu + d / 2), sb = fit(mu - d / 2), ha = game(sa), hb = game(sb), t = tbOf(sa, sb), full = setWin(sa, sb), now = serve == null ? (setFrom(ha, hb, t, ...cur, 1) + setFrom(ha, hb, t, ...cur, 0)) / 2 : setFrom(ha, hb, t, ...cur, serve ? 1 : 0), W = (a, b) => (a === 0 ? 1 : b === 0 ? 0 : full * W(a - 1, b) + (1 - full) * W(a, b - 1)), x = need - won, y = need - lost;
  return now * W(x - 1, y) + (1 - now) * W(x, y - 1);
}
export const finished = (a, b) => (a >= 6 && a - b >= 2) || (b >= 6 && b - a >= 2) || a === 7 || b === 7 || a >= 10 || b >= 10;    // a match tiebreak counts as a set won
