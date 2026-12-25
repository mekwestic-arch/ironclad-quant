// How a receiver is used: how often he lines up in the slot, which routes his throws come on, how often he is the first read, and his hands.
// Free public data has no lineup spots during a season, so the slot share is an estimate: from how deep and how central his throws are, his
// size, and which kind of defender ends up on them. Checked against the real shares of 139 receivers (each left out in turn) it was off by about ten points.
import { B, NR, X } from './box.mjs';
import { clamp, seasonOf, sum } from './util.mjs';

// ---------------------------------------------------------------- routes. League numbers from 2023 to 2026, 13 routes in the order of box.mjs
export const RT_SHARE = { W: [.1217, .098, .1745, .0843, .0694, .1216, .1121, .0646, .0485, .0797, .0136, .0093, .0026], T: [.2876, .0504, .2032, .0503, .0851, .0832, .0537, .0418, .0501, .0644, .0122, .0141, .0038], R: [.273, .0066, .1542, .012, .0377, .0134, .0121, .0048, .0069, .2215, .1974, .0171, .0432] };
export const RT_CATCH = [.77, .557, .75, .667, .706, .592, .346, .539, .453, .878, .824, .486, .765], RT_CPD = [.12129, .03295, .11201, .0357, .04024, .04625, .02363, .0219, .01576, .0756, .03252, .00489, .0066];   // catches per throw on it, and catches per pass play
// As shown: quick and deep outs are one kind, and so are the routes backs run.
export const KINDS_R = [['out', 'Outs', [0, 1]], ['hitch', 'Hitches and curls', [2]], ['slant', 'Slants', [3]], ['cross', 'Shallow crossers', [4]], ['dig', 'Digs', [5]], ['go', 'Go balls', [6]], ['post', 'Posts', [7]], ['corner', 'Corner routes', [8]], ['screen', 'Screens', [9]], ['back', 'Swings, wheels and angles', [10, 11, 12]]];
export const part = (mix, k) => sum(KINDS_R[k][2].map(i => mix[i]));
// One number for a kind of route: its routes' ratings, weighed by how many catches the league makes on each.
export const kindOf = (f, k) => { const l = KINDS_R[k][2], w = l.map(i => RT_CPD[i]); return sum(l.map((i, j) => f[i] * w[j])) / sum(w); };
const REMEMBER = [.97, .6, 15];                             // a throw counts 3% less every game later, last season's 60%, and he starts with 15 average ones
export function routeMix(rows, pos, yr) {
  let v = new Array(NR).fill(0), y = null; rows.forEach(r => { const s = seasonOf(r.d); if (y != null && s !== y) v = v.map(q => q * REMEMBER[1] ** (s - y)); y = s; v = v.map((q, i) => q * REMEMBER[0] + (r.rx ? r.rx[X.t + i] : 0)); });
  if (y != null && yr !== y) v = v.map(q => q * REMEMBER[1] ** (yr - y)); const n = sum(v); return { n, mix: v.map((q, i) => (q + REMEMBER[2] * RT_SHARE[pos][i]) / (n + REMEMBER[2])) };
}

// ---------------------------------------------------------------- the slot
const SLOT = { b: .944, adot: -.0042, mid: -.0691, sh: .38, m1: -.7433, m2: .3825, ht: -.0078, wt: -.0009, nb: .0098, cb: -.3332, sf: -.0022, lb: -.0333 }, AVG_W = [10.8291, .2189, .4606, .0361, .0621], ON = [.161, .399, .243, .197];
// Running totals: throws, air yards, middle, left, under 10 yards, middle under 5, middle 5 to 9, then who was on him.
export const slotStart = () => new Array(11).fill(0);
export function slotAdd(v, r) { if (!r.z || !r.rx) return v; const z = r.z, n = sum(z.slice(0, 12)); if (!n) return v; const mid = z[1] + z[4] + z[7] + z[10], g = [n, r.x[B.air], mid, z[0] + z[3] + z[6] + z[9], z[3] + z[4] + z[5], r.rx[X.m1], z[4] - r.rx[X.m1], r.rx[X.nb], r.rx[X.cb], r.rx[X.sf], r.rx[X.lb]]; return v.map((q, i) => q * .95 + g[i]); }
export function slotShare(v, ht, wt) {
  const k = 10, n = v[0], a = (q, i) => (q + k * AVG_W[i]) / (n + k), nd = v[7] + v[8] + v[9] + v[10], on = (i) => Math.log((v[7 + i] + 6 * ON[i]) / ((nd + 6) * ON[i]));
  return clamp(SLOT.b + SLOT.adot * a(v[1], 0) + SLOT.mid * a(v[2], 1) + SLOT.sh * a(v[4], 2) + SLOT.m1 * a(v[5], 3) + SLOT.m2 * a(v[6], 4) + SLOT.ht * (ht || 72.5) + SLOT.wt * (wt || 202) + SLOT.nb * on(0) + SLOT.cb * on(1) + SLOT.sf * on(2) + SLOT.lb * on(3), .03, .92);
}
export const leftShare = (v) => (v[3] + 3) / (v[0] - v[2] + 6);
// How much more he is thrown to than other receivers; and which kind he counts as against a defense's slot and outside numbers: 0 outside, 1 slot.
export const zVol = (tgt) => clamp((tgt - 6.0341) / 2.1117, -2.5, 2.5), INSIDE = .38, inside = (s) => clamp((s - .3) / .16, 0, 1);

// ---------------------------------------------------------------- first look and hands: this season, plus last season at half weight
export function hands(rows, yr, old = .5) { const v = new Array(X.t).fill(0); rows.forEach(r => { const w = r.rx ? old ** (yr - seasonOf(r.d)) : 0; if (w) for (let i = 0; i < X.t; i++) v[i] += w * r.rx[i]; }); return v; }
// Catches above what an average receiver makes on the same throws, per throw. Pulled toward zero, because it swings a lot from month to month.
const EXTRA = { W: 0, T: .02, R: 0 }; export const sure = (h, pos) => (h[X.c] - h[X.xc] - EXTRA[pos] * h[X.xt]) / (h[X.xt] + 60);

// ---------------------------------------------------------------- what kind of receiver he is, in a few plain labels
const SPREAD = [.03, .025, .018, .015, .022, .035, .015, .012, .055, .02], FIRST = { W: .78, T: .7 }, SHORT_ = { W: .66, T: .84 }, DEEP_ = { W: .23, T: .12 };
export const ROLE = { slot: 'Slot', wide: 'Outside', short: 'Short routes', deep: 'Deep threat', hands: 'Catch magnet', first: 'First look', out: 'Out routes', hitch: 'Hitches', slant: 'Slants', cross: 'Crossers', dig: 'Digs', go: 'Go balls', post: 'Posts', corner: 'Corner routes', screen: 'Screens' };
// mix: his 13 route shares, zs: his 12 parts of the field, slot: share or null, h: hands and looks with last season in it -> list of keys, most telling first
export function rolesOf({ pos, mix, n, zs, slot, h }) {
  if (pos !== 'W' && pos !== 'T') return []; const out = [], short = sum(zs.slice(0, 6)), deep = sum(zs.slice(9)); if (n < 12) return out;
  if (slot != null) { if (slot >= .42) out.push('slot'); else if (slot <= .25) out.push('wide'); }
  if (short >= SHORT_[pos]) out.push('short'); else if (deep >= DEEP_[pos]) out.push('deep');
  if (h[X.xt] >= 45 && sure(h, pos) >= .028) out.push('hands');
  if (n >= 25) { const best = KINDS_R.slice(0, 9).map(([k], i) => { const s = part(mix, i), u = part(RT_SHARE[pos], i); return { k, s, u, z: (s - u) / SPREAD[i] }; }).filter(x => x.s >= (x.u < .075 ? .075 : .1) && x.z >= 1.5).sort((a, b) => b.z - a.z)[0]; if (best) out.push(best.k); }
  if (h[X.n] >= 40 && h[X.r1] / h[X.n] >= FIRST[pos]) out.push('first'); return out;
}
