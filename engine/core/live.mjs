// While a game is on: his chance of still getting there, from what he has, how he was expected to play, how much game is left and which
// team is winning. A plain "on pace for" number multiplies the first few drives; this blends them with the pregame expectation instead.
// Every number below was measured on 100,000 quarter-by-quarter lines from 2019 to 2025.
import { clamp, countAtLeast, gammaAbove } from './util.mjs';
import { spreadOf } from './slate.mjs';
const PASSY = [.22, .29, .23, .26], RUNNY = [.257, .242, .263, .238], Q = 900, OT = 600, SHAPE = { RUSH: RUNNY, CAR: RUNNY, LRSH: RUNNY };
const FAITH = { PASS: 5, CMP: 5, ATT: 5, PTD: 12, INT: 12, RUSH: 1.5, CAR: 1, RECY: 5, REC: 5, TD: 14, 'R+R': 2, 'P+R': 5, KP: 8, LREC: 5, LRSH: 3 };   // the expectation counts as this many games of evidence
// How much more (or less) of the ball comes his way for the rest, by his own team's chance of winning: under 5%, 5-20, 20-80, 80-95, over 95.
const AIR = { 2: [1.2, 1.2, 1.03, .75, .62], 3: [1.3, 1.42, 1.09, .68, .44] }, ARM = { 2: [1.12, 1.16, 1.03, .82, .7], 3: [1.27, 1.4, 1.11, .7, .44] }, LEGS = { 2: [.84, .9, 1.04, 1.14, .92], 3: [.72, .74, 1.16, 1.45, 1.24] };
const SCRIPT = { PASS: ARM, CMP: ARM, ATT: ARM, 'P+R': ARM, RECY: AIR, REC: AIR, LREC: AIR, RUSH: LEGS, CAR: LEGS, LRSH: LEGS };

// ESPN's period and seconds left -> how much of a normal game has been played (0 to 1), for this kind of stat
export function gone(stat, period, seconds) { const q = SHAPE[stat] || PASSY, p = Math.max(1, period || 1); if (p > 4) return 1; const f = 1 - clamp(seconds ?? Q, 0, Q) / Q; return q.slice(0, p - 1).reduce((s, v) => s + v, 0) + q[p - 1] * f; }
const band = (wp) => (wp < .05 ? 0 : wp < .2 ? 1 : wp <= .8 ? 2 : wp <= .95 ? 3 : 4);
function script(stat, wp, period, seconds) {                  // eases in through the third quarter: at half time the score matters less than after three
  const t = SCRIPT[stat]; if (!t || wp == null || period < 3) return 1; const b = band(wp), f = period === 3 ? 1 - clamp(seconds ?? Q, 0, Q) / Q : 1; return t[2][b] * (1 - f) + t[3][b] * f;
}
const REST = { RECY: [5.35, .46], REC: [1.18, .42], LREC: [6, .3], RUSH: [8.2, .32], LRSH: [6, .3], CAR: [2.2, .26], 'R+R': [8.6, .36], PASS: [12.5, .37], 'P+R': [13, .37], CMP: [1.75, .43], ATT: [2.1, .43] }, YARDS = new Set(['PASS', 'RUSH', 'RECY', 'R+R', 'P+R', 'LREC', 'LRSH']);
export const restSpread = (stat, mu) => (REST[stat] ? REST[stat][0] * Math.max(mu, .05) ** REST[stat][1] : Math.sqrt(Math.max(mu, .001)) * 1.02);
// The average that makes "k or more" come out at chance p before kickoff.
export function meanFor(stat, pos, k, p) {
  if (!(p > 0) || !(p < 1)) return null; let lo = .01, hi = Math.max(3, k * 4); const at = (m) => above(stat, k, m, spreadOf(stat, pos, m)); for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (at(m) < p) lo = m; else hi = m; } return (lo + hi) / 2;
}
const above = (stat, need, mu, sd) => (YARDS.has(stat) ? gammaAbove(need - .5, mu, sd) : countAtLeast(need, mu, Math.max(mu * 1.02, sd * sd)));
// has: what he has so far; mean: what was expected of him before the game; wp: his team's chance of winning right now (0 to 1)
export function liveChance({ stat, k, mean, has = 0, period, seconds, wp = null, done = false, left = false }) {
  if (has >= k) return { p: 1, exp: has }; if (done || left) return { p: 0, exp: has };
  const f = gone(stat, period, seconds), over = period > 4 ? clamp((seconds ?? OT) / 3600, 0, 1 / 6) : 0, faith = FAITH[stat] || 4, rate = (mean * faith + has) / (faith + Math.min(1, f)), mu = rate * (period > 4 ? over : 1 - f) * script(stat, wp, period, seconds);
  if (stat === 'LREC' || stat === 'LRSH') { const m0 = mean * (1 - f) ** .35, p = mu > .3 ? gammaAbove(k - .5, m0, spreadOf(stat, 'W', m0)) * Math.min(1, (1 - f) * 1.4) : 0; return { p: clamp(p, 0, .99), exp: Math.max(has, m0) }; }
  return { p: mu > .004 ? clamp(above(stat, k - has, mu, restSpread(stat, mu)), 0, .995) : 0, exp: has + mu };
}
