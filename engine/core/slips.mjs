// The chance that every leg of a slip hits. Football legs from the same game move together, sometimes a lot: a quarterback and his
// receiver help each other, two running backs in the same game get in each other's way. Measured on 30,000 real lines, 2024 to 2026.
import { clamp } from './util.mjs';
// same player
const SAME = { 'PASS|PTD': .44, 'CMP|PASS': .74, 'ATT|PASS': .62, 'P+R|PASS': .97, 'INT|PASS': -.09, 'PASS|RUSH': -.07, 'ATT|CMP': .82, 'CMP|PTD': .21, 'CMP|P+R': .7, 'ATT|P+R': .6, 'ATT|PTD': .08, 'ATT|INT': .16, 'P+R|PTD': .41, 'INT|PTD': -.11, 'P+R|RUSH': .17, 'CAR|P+R': .2, 'CAR|RUSH': .77, 'R+R|RUSH': .89, 'R+R|RECY': .48, 'REC|RECY': .8, 'R+R|REC': .26, 'CAR|R+R': .7, 'REC|RUSH': -.06, 'CAR|RECY': .05, 'RUSH|TD': .39, 'R+R|TD': .41, 'CAR|TD': .35, 'RECY|TD': .4, 'REC|TD': .33, 'LREC|RECY': .72, 'LREC|REC': .35, 'LREC|TD': .3, 'LRSH|RUSH': .72, 'CAR|LRSH': .3, 'LRSH|TD': .25, 'LRSH|R+R': .64, 'LREC|R+R': .42, 'LRSH|P+R': .2, 'INT|TD': -.1, 'PTD|TD': -.07, 'ATT|TD': -.04, 'CMP|TD': .02 };
// teammates (position.stat) and opponents
const MATES = { 'Q.PASS': { 'W.RECY': .37, 'W.REC': .29, 'W.TD': .2, 'T.RECY': .31, 'T.REC': .25, 'T.TD': .14, 'R.RECY': .26, 'R.REC': .21, 'R.RUSH': -.12, 'R.CAR': -.07, 'R.TD': .06, 'W.LREC': .28, 'T.LREC': .22, 'R.LREC': .18 }, 'Q.PTD': { 'W.TD': .45, 'T.TD': .4, 'W.RECY': .15, 'W.REC': .14, 'T.RECY': .12, 'T.REC': .08, 'R.REC': -.06, 'W.LREC': .14 }, 'Q.CMP': { 'T.REC': .36, 'R.REC': .35, 'W.REC': .33, 'T.RECY': .32, 'W.RECY': .27, 'R.RECY': .25, 'W.TD': .07, 'T.TD': .08, 'R.RUSH': -.12, 'R.CAR': -.11, 'R.R+R': -.02 }, 'Q.ATT': { 'R.REC': .34, 'T.REC': .34, 'T.RECY': .31, 'W.REC': .26, 'R.RECY': .26, 'W.RECY': .21, 'R.RUSH': -.15, 'R.CAR': -.1, 'R.R+R': -.07, 'R.TD': -.06 }, 'Q.INT': { 'R.REC': .15, 'R.RECY': .08, 'W.TD': -.06, 'T.TD': -.1 },
  'R.TD': { 'R.TD': -.19, 'W.TD': -.05, 'T.TD': -.03, 'R.REC': -.05 }, 'R.REC': { 'R.CAR': -.17, 'R.RUSH': -.15, 'R.R+R': -.15, 'T.REC': .09, 'W.REC': -.04 }, 'R.RUSH': { 'W.REC': -.07, 'W.RECY': -.05, 'T.RECY': -.06, 'T.REC': -.05 }, 'R.R+R': { 'W.REC': -.08, 'W.RECY': -.07, 'R.R+R': -.05 }, 'W.TD': { 'W.TD': -.05, 'T.TD': -.05 } };
const FOES = { 'R.CAR': { 'R.CAR': -.26, 'R.RUSH': -.24, 'R.R+R': -.21, 'R.TD': -.1, 'Q.ATT': .09, 'Q.PASS': -.09 }, 'R.RUSH': { 'R.RUSH': -.17, 'R.R+R': -.15, 'Q.ATT': .09, 'Q.INT': .12 }, 'R.R+R': { 'R.R+R': -.13, 'Q.ATT': .07 }, 'R.TD': { 'R.TD': -.08, 'Q.CMP': .08 }, 'Q.PASS': { 'Q.PASS': .1, 'Q.PTD': .13, 'W.RECY': .07, 'W.TD': .07 }, 'Q.PTD': { 'Q.PTD': .15, 'W.RECY': .09, 'T.TD': .12, 'R.RECY': .1 }, 'Q.ATT': { 'Q.ATT': -.07, 'T.TD': .1, 'R.TD': .07 } };
const pairOf = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`), look = (T, a, b) => T[a]?.[b] ?? T[b]?.[a] ?? 0;
const norm = (pos, s) => (pos === 'Q' && s === 'P+R' ? 'PASS' : (pos === 'W' || pos === 'T') && s === 'R+R' ? 'RECY' : s);
export const who = (l, S = null) => { const w = S?.players?.get?.(l.pid); return { team: l.t || w?.team || null, pos: l.ps || w?.pl?.p || null }; };
export function rho(a, b, S = null) {
  if (a.gid !== b.gid) return 0; const x = who(a, S), y = who(b, S);
  if (a.pid === b.pid) { if (a.s === b.s) return .98; const wide = x.pos === 'W' || x.pos === 'T'; if (wide && a.s !== b.s && [a.s, b.s].includes('R+R')) { const o = a.s === 'R+R' ? b.s : a.s; return o === 'RECY' ? .98 : o === 'REC' ? .78 : o === 'LREC' ? .72 : o === 'TD' ? .42 : .3; } if (x.pos === 'R' && pairOf(a.s, b.s) === 'RECY|TD') return .1; if (x.pos === 'R' && pairOf(a.s, b.s) === 'REC|TD') return .05; return SAME[pairOf(a.s, b.s)] ?? .1; }
  if (!x.pos || !y.pos || !x.team || !y.team) return 0; const i = `${x.pos}.${norm(x.pos, a.s)}`, j = `${y.pos}.${norm(y.pos, b.s)}`; return look(x.team === y.team ? MATES : FOES, i, j);
}
// Same-game pairs worth pointing out: the ones that clearly help, and the ones that clearly fight.
export function links(legs, S = null) { const help = [], fight = []; legs.forEach((a, i) => legs.slice(i + 1).forEach(b => { if (a.pid === b.pid) return; const r = rho(a, b, S); if (r >= .14) help.push([a, b, r]); else if (r <= -.1) fight.push([a, b, r]); })); return { help: help.sort((p, q) => q[2] - p[2]), fight: fight.sort((p, q) => p[2] - q[2]) }; }
// Inverse of the normal curve (Acklam), good to 1e-9.
export function invNorm(p) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572], c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  if (p < 0.02425) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 0.97575) return -invNorm(1 - p); const q = p - 0.5, r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
function gauss(r) { let u = 0; while (u < 1e-12) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }
export function chanceGroup(list, S) {                     // legs from one game. Always in the same order, so a slip built the other way round shows the same chance
  if (list.length === 1) return list[0].p; const legs = [...list].sort((a, b) => (a.id < b.id ? -1 : 1)), n = legs.length, R = legs.map((a, i) => legs.map((b, j) => (i === j ? 1 : rho(a, b, S)))), flat = legs.reduce((s, l) => s * l.p, 1);
  if (R.every((row, i) => row.every((v, j) => i === j || Math.abs(v) < 0.001))) return flat;
  const L = Array.from({ length: n }, () => new Array(n).fill(0)); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = R[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]; L[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-6)) : s / L[j][j]; }
  const cut = legs.map(l => invNorm(clamp(1 - l.p, 1e-6, 1 - 1e-6))), r = rng(hash(legs.map(l => l.id).sort().join())), N = 24000, z = new Array(n); let hit = 0;
  for (let t = 0; t < N; t++) { for (let i = 0; i < n; i++) z[i] = gauss(r); let ok = true; for (let i = 0; i < n && ok; i++) { let v = 0; for (let j = 0; j <= i; j++) v += L[i][j] * z[j]; ok = v > cut[i]; } if (ok) hit++; }
  return hit / N;
}
export function chanceAll(legs, S = null) { const by = new Map(); legs.forEach(l => { const a = by.get(l.gid); if (a) a.push(l); else by.set(l.gid, [l]); }); let p = 1; by.forEach(g => { p *= chanceGroup(g, S); }); return p; }
export function splitTwo(legs, S) {                          // the fairest halves: as close in chance as possible, same-game legs kept together
  const n = legs.length; if (n < 4) return null; let best = null;
  for (let m = 1; m < (1 << (n - 1)); m++) { const a = [], b = []; legs.forEach((l, i) => ((m >> i) & 1 ? a : b).push(l)); if (Math.abs(a.length - b.length) > 1) continue; const same = a.some(x => b.some(y => y.gid === x.gid)) ? 1 : 0, pa = chanceAll(a, S), pb = chanceAll(b, S), d = Math.abs(Math.log(pa / pb)) + same * 3; if (!best || d < best.d) best = { a, b, pa, pb, d }; }
  return best && { a: best.a, b: best.b, pa: best.pa, pb: best.pb, any: 1 - (1 - best.pa) * (1 - best.pb), both: best.pa * best.pb };
}
