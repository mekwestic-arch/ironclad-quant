// While a game is on: his chance of still getting there, from what he has, how he was expected to play and how much game is left.
// A plain "on pace for" number multiplies the first few minutes; this blends tonight with the pregame expectation instead.
import { clamp, countAtLeast } from './util.mjs';
const LEN = 48, SHARE_W = 24, FAITH = { '3PM': 3 };         // the expectation counts as this many times his usual minutes of evidence

// ESPN's period and seconds left -> minutes played and minutes to go
export function clockOf(period, secondsLeft) { const p = Math.max(1, period || 1), len = p <= 4 ? 12 : 5, left = clamp((secondsLeft || 0) / 60, 0, len), before = p <= 4 ? (p - 1) * 12 : LEN + (p - 5) * 5, played = before + len - left; return { played, togo: p <= 4 ? LEN - played : left }; }
// The average that makes "k or more" come out at chance p.
export function meanFor(k, p, spread = 1.35) { let lo = 0.05, hi = Math.max(4, k * 3); for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (countAtLeast(k, m, m * spread * spread) < p) lo = m; else hi = m; } return (lo + hi) / 2; }
export const SPREAD = { PTS: 1.45, REB: 1.12, AST: 1.1, '3PM': 1.05, 'P+A': 1.4, 'P+R': 1.42, PRA: 1.42, 'R+A': 1.15 };   // spread of a result, in square roots of the average
function blowout(usualMin, margin, togo, fouls, played) {     // starters sit in blowouts, foul trouble costs minutes
  let f = 1; const starter = usualMin >= 26; if (togo <= 12) { if (margin >= 20) f = starter ? 0.35 : 1.2; else if (margin >= 15) f = starter ? 0.65 : 1.1; } else if (togo <= 18 && margin >= 25) f = starter ? 0.55 : 1.15;
  if (fouls >= 5) f *= 0.6; else if (fouls === 4 && played < 30) f *= 0.85; return f;
}
export function liveChance({ stat, k, mean, usualMin, has, min, period, seconds, margin = 0, fouls = 0, done = false }) {
  if (has >= k) return { p: 1, exp: has }; if (done) return { p: 0, exp: has };
  const { played, togo } = clockOf(period, seconds), um = Math.max(8, usualMin || 24), r0 = mean / um, faith = (FAITH[stat] || 2) * um, rate = (r0 * faith + has) / (faith + min), s0 = clamp(um / LEN, 0.05, 0.92), share = clamp((s0 * SHARE_W + min) / (SHARE_W + played), 0, 0.95), left = Math.max(0, share * togo * blowout(um, Math.abs(margin), togo, fouls, played)), mu = rate * left, sp = SPREAD[stat] || 1.3;
  return { p: mu > 0.01 ? countAtLeast(k - has, mu, mu * sp * sp) : 0, exp: has + mu };
}
