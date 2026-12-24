// The chance that every leg of a slip hits. Different players barely move together (measured on 320,000 same-game pairs), but two
// stats from the same player do, so same-game legs are simulated together instead of multiplied.
import { clamp } from './util.mjs';
const ORDER = ['PTS', 'REB', 'AST', '3PM', 'P+A', 'P+R', 'PRA'];
const SAME = [[1, .27, .16, .66, .96, .95, .92], [.27, 1, .19, .11, .31, .55, .56], [.16, .19, 1, .09, .41, .20, .41], [.66, .11, .09, 1, .63, .61, .58], [.96, .31, .41, .63, 1, .93, .96], [.95, .55, .20, .61, .93, 1, .97], [.92, .56, .41, .58, .96, .97, 1]];
export function rho(a, b, team = () => null) {
  if (a.gid !== b.gid) return 0; const i = ORDER.indexOf(a.s), j = ORDER.indexOf(b.s);
  if (a.pid === b.pid) return i < 0 || j < 0 ? 0.3 : i === j ? 0.98 : SAME[i][j];
  const ta = team(a.pid), tb = team(b.pid), pts = (s) => s === 'PTS' || s === '3PM' || s === 'P+A' || s === 'P+R' || s === 'PRA'; if (ta && ta === tb) return (a.s === 'AST' && pts(b.s)) || (b.s === 'AST' && pts(a.s)) ? 0.06 : 0; return 0.02;
}
// Inverse of the normal curve (Acklam), good to 1e-9.
export function invNorm(p) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572], c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  if (p < 0.02425) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 0.97575) return -invNorm(1 - p); const q = p - 0.5, r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
function gauss(r) { let u = 0; while (u < 1e-12) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }
export function chanceGroup(legs, team) {                   // legs from one game
  if (legs.length === 1) return legs[0].p; const n = legs.length, R = legs.map((a, i) => legs.map((b, j) => (i === j ? 1 : rho(a, b, team)))), flat = legs.reduce((s, l) => s * l.p, 1);
  if (R.every((row, i) => row.every((v, j) => i === j || Math.abs(v) < 0.001))) return flat;
  const L = Array.from({ length: n }, () => new Array(n).fill(0)); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = R[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]; L[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-6)) : s / L[j][j]; }
  const cut = legs.map(l => invNorm(clamp(1 - l.p, 1e-6, 1 - 1e-6))), r = rng(hash(legs.map(l => l.id).sort().join())), N = 24000, z = new Array(n); let hit = 0;
  for (let t = 0; t < N; t++) { for (let i = 0; i < n; i++) z[i] = gauss(r); let ok = true; for (let i = 0; i < n && ok; i++) { let v = 0; for (let j = 0; j <= i; j++) v += L[i][j] * z[j]; ok = v > cut[i]; } if (ok) hit++; }
  return hit / N;
}
export function chanceAll(legs, S = null) {
  const team = (pid) => S?.players?.get?.(pid)?.team ?? null, by = new Map(); legs.forEach(l => { const a = by.get(l.gid); if (a) a.push(l); else by.set(l.gid, [l]); });
  let p = 1; by.forEach(g => { p *= chanceGroup(g, team); }); return p;
}
// Chance of exactly 0..n hits when legs are close to independent; used for "split it in two" and progress.
export function splitTwo(legs, S) {                          // the fairest halves: as close in chance as possible, same-game legs kept together
  const n = legs.length; if (n < 4) return null; let best = null;
  for (let m = 1; m < (1 << (n - 1)); m++) { const a = [], b = []; legs.forEach((l, i) => ((m >> i) & 1 ? a : b).push(l)); if (Math.abs(a.length - b.length) > 1) continue; const same = a.some(x => b.some(y => y.gid === x.gid)) ? 1 : 0, pa = chanceAll(a, S), pb = chanceAll(b, S), d = Math.abs(Math.log(pa / pb)) + same * 3; if (!best || d < best.d) best = { a, b, pa, pb, d }; }
  return best && { a: best.a, b: best.b, pa: best.pa, pb: best.pb, any: 1 - (1 - best.pa) * (1 - best.pb), both: best.pa * best.pb };
}
