// Every player's level, match by match. Two ratings side by side:
//   results   how much he wins, by share of games, against whom, with a part for each surface
//   points    how many points he wins on his own serve and on the other player's serve, each adjusted for the opponent and the surface
// Where the two disagree is the most useful thing on the site: winning more points than your results show tends to even out.
import { matchWin } from './points.mjs';
import { ELO, LAM, RULE, SRK, SRV } from './tuned.mjs';
import { DAY, SF, clamp, expit, logit } from './util.mjs';
const Q10 = Math.log(10) / 400, H = 12, DECAY = 1 - 1 / H, KEEP = 24;
export const fresh = () => ({ R: null, O: [0, 0, 0, 0], C: 0, S: null, V: null, OS: [0, 0, 0, 0], OV: [0, 0, 0, 0], K: 0, last: 0, L: 0, W: 0, ld: 0, fm: 0, st: 0, lr: 0, rec: [] });
const seen = (p, l, sex) => { const f = Math.min(l, 2); if (p.R == null) p.R = ELO[sex].F[f]; if (p.S == null) { p.S = SRV[sex].F[f] / 2; p.V = SRV[sex].F[f] / 2; } };
const games = (x) => { let a = 0, b = 0; x.sets.forEach(q => { a += q[0] < 20 ? Math.min(q[0], 7) : 7; b += q[1] < 20 ? Math.min(q[1], 7) : 7; }); return [a, b]; };
export const bestOf = (x) => x.bo || (x.sex === 'm' && x.lv === 4 && x.rd >= 4 ? 5 : 3);
export const playedFor = (x) => { const [a, b] = games(x); return clamp(x.min || (a + b) * 4.3, 0, 330); };
// Two players' numbers as they stand before a match
export function gaps(A, B, sex, s, day) {
  const mu = SRV[sex].mu[s], ze = (A.R + A.O[s] - B.R - B.O[s]) * Q10, ea = mu + A.S + A.OS[s] - B.V - B.OV[s], eb = mu + B.S + B.OS[s] - A.V - A.OV[s]; return { ze, ea, eb, oe: (A.O[s] - B.O[s]) * Q10, day };
}
// How much more (or less) he has won lately than the points he won deserved. null = too few matches with stats
export function luckOf(p, day) { if (!p.ld) return null; const k = .5 ** ((day - p.ld) / 365); return p.W * k >= 2.5 ? p.L * k / (p.W * k + 4) : null; }
export const restOf = (p, day) => (p.last ? Math.min(400, Math.max(0, day - p.last)) : 400);
export const minutesIn = (p, day, days) => (p.rec || []).reduce((s, r) => (day - r[0] >= 0 && day - r[0] <= days + .4 ? s + r[1] : s), 0);   // rec: [[day, minutes], ...]
export const ageAt = (p, t) => (p?.b ? (t - p.b) / (365.25 * DAY) : null);
// Everything the site knows about A against B on this surface at time t. Positive is good for A. (p.b: born, p.rk: official ranking)
export function facts(A, B, sex, sf, t) {
  const s = SF[sf], day = t / DAY, g = gaps(A, B, sex, s, day), aa = ageAt(A, t), ab = ageAt(B, t), la = luckOf(A, day), lb = luckOf(B, day), ra = restOf(A, day), rb = restOf(B, day), yes = (v) => (v ? 1 : 0), idle = (r) => yes(r >= 21 && r <= 60), away = (r) => yes(r > 60), yo = (a) => clamp(25 - (a ?? 25), 0, 6), old = (a) => clamp((a ?? 26) - 31, 0, 7), rk = (w) => clamp(w?.rk || 600, 1, 1200);
  const z3 = logit(clamp(matchWin(g.ea, g.eb, 3), 1e-5, 1 - 1e-5)), elo = g.ze * LAM[sex], sr = z3 * SRK[sex], m14 = (p) => clamp(minutesIn(p, day, 14), 0, 600) / 200;
  const rusty = ra >= 21 && rb >= 21;                        // both back from a break (every January): nothing in the tests says the longer one is better or worse off
  return { ...g, elo, sr, points: sr - elo, luck: la == null || lb == null ? 0 : la - lb, la, lb, surface: g.oe * LAM[sex], young: yo(aa) - yo(ab), old: old(ab) - old(aa), idle: rusty ? 0 : idle(ra) - idle(rb), away: away(ra) - away(rb), rhythm: m14(A) - m14(B), newer: yes(A.K < 60) - yes(B.K < 60), rank: Math.log(rk(B) / rk(A)), aa, ab, ra, rb };
}
export const nudge = (f, rule = RULE) => rule.points * f.points + rule.luck * f.luck + rule.surface * f.surface + rule.young * f.young + rule.idle * f.idle;
// ---------------------------------------------------------------- one finished match goes in (walkovers don't count)
export function step(P, x, note = null) {
  const sex = x.sex, get = (id) => { let p = P.get(id); if (!p) P.set(id, p = fresh()); return p; }, A = get(sex + x.a), B = get(sex + x.b), s = SF[x.sf], l = x.lv, day = x.t / DAY, E = ELO[sex], V = SRV[sex]; seen(A, l, sex); seen(B, l, sex);
  const y = x.win === 1 ? 1 : 0, [g1, g2] = games(x), n = g1 + g2, gs = n >= 10 && !x.ret ? g1 / n : -1, g = gaps(A, B, sex, s, day), ga = A.last ? day - A.last : 0, gb = B.last ? day - B.last : 0, st = x.st, full = st?.[0] && st?.[1] && st[0][0] >= 20 && st[1][0] >= 20;
  // results
  { const w = (l === 0 ? E.KL[0] : l === 1 ? E.KL[1] : 1) * (x.ret ? E.RT : 1), k = (p, gap) => E.K0 / (p.C + E.N0) ** E.PW * w * (1 + E.GB * clamp(gap - E.GAP, 0, 200) / 100), ka = k(A, ga), kb = k(B, gb), e = expit(g.ze), t = gs >= 0 ? (1 - E.MG) * y + E.MG * expit(E.SL * (gs - .5)) : y, d = t - e;
    A.R += ka * d; B.R -= kb * d; for (let i = 0; i < 4; i++) { A.O[i] *= 1 - E.DS; B.O[i] *= 1 - E.DS; } A.O[s] += E.KS * ka * d; B.O[s] -= E.KS * kb * d; A.C++; B.C++; }
  // points
  { const w = (l === 0 ? V.KL[0] : l === 1 ? V.KL[1] : 1) * (x.ret ? V.RT : 1), k = (p, gap) => V.K0 / (p.K + V.N0) ** V.PW * w * (1 + V.GB * clamp(gap - V.GAP, 0, 200) / 100), ka = k(A, ga), kb = k(B, gb); for (let i = 0; i < 4; i++) { A.OS[i] *= 1 - V.DS; A.OV[i] *= 1 - V.DS; B.OS[i] *= 1 - V.DS; B.OV[i] *= 1 - V.DS; }
    if (full) { const na = st[0][0], nb = st[1][0], oa = (st[0][2] + st[0][3]) / na, ob = (st[1][2] + st[1][3]) / nb, da = (oa - g.ea) * na / (na + V.CN), db = (ob - g.eb) * nb / (nb + V.CN); A.S += ka * da; B.V -= kb * da; B.S += kb * db; A.V -= ka * db; A.OS[s] += V.KS * ka * da; B.OV[s] -= V.KS * kb * da; B.OS[s] += V.KS * kb * db; A.OV[s] -= V.KS * ka * db; A.K++; B.K++; }
    else if (gs >= 0) { const d = (V.GK * (gs - .5) - (g.ea - g.eb)) / 2 * V.KG; A.S += ka * d; A.V += ka * d; B.S -= kb * d; B.V -= kb * d; A.OS[s] += V.KS * ka * d; A.OV[s] += V.KS * ka * d; B.OS[s] -= V.KS * kb * d; B.OV[s] -= V.KS * kb * d; A.K++; B.K++; } }
  // won more, or less, than his points deserved
  if (full && !x.ret) { const due = matchWin((st[0][2] + st[0][3]) / st[0][0], (st[1][2] + st[1][3]) / st[1][0], bestOf(x)); [[A, y - due], [B, due - y]].forEach(([p, r]) => { const k = p.ld ? .5 ** ((day - p.ld) / 365) : 0; p.L = p.L * k * DECAY + r; p.W = p.W * k * DECAY + 1; p.ld = day; }); }
  // form, streaks, workload
  const min = playedFor(x), r = gs >= 0 ? gs - .5 - .1 * Math.tanh(g.ze) : 0; [[A, y === 1, r, x.b, x.nb, 0], [B, y === 0, -r, x.a, x.na, 1]].forEach(([p, won, f, o, on, side]) => { p.fm = p.fm * .75 + f * .25; p.st = won ? (p.st > 0 ? p.st + 1 : 1) : p.st < 0 ? p.st - 1 : -1; if (x.ret && !won) p.lr = day; p.last = day; p.rec.push([day, Math.round(min)]); if (p.rec.length > KEEP) p.rec.shift(); note?.(p, x, side, won, o, on, min); });
  return g;
}
// What has been played since the nightly numbers were made: only days off and minutes on court change, the ratings wait for the night.
// done: [[playerId, time, minutes], ...]
export function onto(players, done) {
  const P = players instanceof Map ? new Map(players) : new Map(Object.entries(players)); done.forEach(([id, t, min]) => { const p = P.get(id), day = t / DAY; if (!p || day <= p.last + .02) return; P.set(id, { ...p, last: day, rec: [...(p.rec || []), [day, min]] }); }); return P;
}
