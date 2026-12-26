// The trained version: his number for this week, learned from past seasons instead of worked out by a formula. It sees what the site knows
// before kickoff and nothing else: his last ten games, his snaps and share of the ball, who is missing and who is back, the defense, the
// spread, the total and the weather. It learned from what players then did, 2020 on. A weekly job lets it practice on this season.
import { A, L, logStat } from './base.mjs';
import { PARTS, absent, wind } from './matchup.mjs';
import { spreadOf } from './slate.mjs';
import { add } from './trees.mjs';
import { clamp, dayGap } from './util.mjs';

const SPOT = { Q: 0, R: 1, W: 2, T: 3, K: 4 }, fade = (a, d) => { let s = 0, w = 0, k = 1; for (const v of a) { s += k * v; w += k; k *= d; } return w ? s / w : 0; }, avg = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0), mid = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
//               pass rush catch yards count score long
const KIND = { PASS: [1, 0, 0, 1, 0, 0, 0], CMP: [1, 0, 0, 0, 1, 0, 0], ATT: [1, 0, 0, 0, 2, 0, 0], PTD: [1, 0, 0, 0, 0, 1, 0], INT: [1, 0, 0, 0, 0, 2, 0], RUSH: [0, 1, 0, 1, 0, 0, 0], CAR: [0, 1, 0, 0, 1, 0, 0], RECY: [0, 0, 1, 1, 0, 0, 0], REC: [0, 0, 1, 0, 1, 0, 0], TD: [0, 0, 0, 0, 0, 1, 0], LREC: [0, 0, 1, 1, 0, 0, 1], LRSH: [0, 1, 0, 1, 0, 0, 1], KP: [0, 0, 0, 0, 0, 3, 0], 'R+R': [0, 1, 1, 1, 0, 0, 0], 'P+R': [1, 1, 0, 1, 0, 0, 0] };
export const FACTS = ['u', 'e80', 'last', 'last3', 'mid10', 'ten', 'season', 'high', 'low', 'pass', 'rush', 'catch', 'yards', 'count', 'score', 'long', 'pos', 'games', 'snap3', 'snap', 'snapLast', 'ts3', 'ts', 'cs3', 'cs', 'rzT', 'rzC', 'adot', 'uTGT', 'uCAR', 'uATT', 'uREC', 'uRECY', 'uRUSH', 'perT', 'perC', 'rs', 'since', 'marginLast', 'age', 'home', 'fav', 'gap', 'total', 'side', 'dome', 'wind', 'rest', 'oppRest', 'week', 'posDef', 'lift', 'dYpd', 'dPsuc', 'dSack', 'dYpc', 'dRsuc', 'oYpd', 'pf', 'pa', 'out', 'vt', 'vc', 'bt', 'bc', 'shareT', 'shareC', 'rankT', 'rankC', 'qb', 'ypa', 'env', 'cbOut', 'backOut'];

// -> one row of facts for one line, or null when there is too little to go on
export function factsOf(base, slate, p) {
  const w = slate.players.get(p.pid), pl = w.pl, parts = PARTS[p.s], T = base.teams[w.opp], O = base.teams[w.team], kind = KIND[p.s]; if (!parts || !kind || !pl.log?.length || !(p.u > 0.02)) return null;
  const g = w.game, log = pl.p === 'Q' ? pl.log.filter(l => l[L.snap] >= 50) : pl.log, l = log.length ? log : pl.log, y = l.map(r => logStat(r, p.s)), u = p.u, has = pl.u, q = (k) => has[k] ?? 0, day = g.d, last = pl.log[0], gone = new Set(w.outs), a = absent(base, w.team, w.outs.filter(x => x !== p.pid)), mates = (base.byTeam[w.team] || []).filter(([id, m]) => id !== p.pid && !gone.has(id) && !m.old), team = (k, f = () => true) => mates.filter(([, m]) => f(m)).map(([, m]) => m.u[k] ?? 0), sum = (x) => x.reduce((s, v) => s + v, 0);
  const tg = team('TGT', m => m.p !== 'Q'), cr = team('CAR', m => m.p === 'R'), tot = g.total || 45, fav = w.fav, dome = g.roof === 'dome' || g.roof === 'closed' ? 1 : 0, cb = (T.cb || []).filter(c => w.oppOuts.includes(c[0]) && c[2] >= 60).length, saf = (T.saf || []).filter(c => w.oppOuts.includes(c[0])).length, wt = parts.reduce((t, k) => { const c = T.pos[`${pl.p}.${k === 'LREC' ? 'RECY' : k === 'LRSH' ? 'RUSH' : k}`]; return t + (has[k] || 0) * (c ? c[0] : 0); }, 0) / u;
  return Float32Array.of(u, fade(y, 0.8) / u, y[0] / u, avg(y.slice(0, 3)) / u, mid(y) / u, avg(y) / u, avg(pl.log.map(r => logStat(r, p.s))) / u, Math.max(...y) / u, Math.min(...y) / u, ...kind, SPOT[pl.p], pl.g, pl.snap?.[0] ?? 0, pl.snap?.[1] ?? 0, last[L.snap] || 0, pl.ts?.[0] ?? 0, pl.ts?.[1] ?? 0, pl.cs?.[0] ?? 0, pl.cs?.[1] ?? 0, pl.rz?.[0] ?? 0, pl.rz?.[1] ?? 0, pl.adot ?? 8,
    q('TGT'), q('CAR'), q('ATT'), q('REC'), q('RECY'), q('RUSH'), q('RECY') / Math.max(0.5, q('TGT')), q('RUSH') / Math.max(0.5, q('CAR')), pl.rs, Math.min(60, dayGap(day, last[L.d])), Math.abs(last[L.margin]), pl.age || 26, w.home ? 1 : 0, fav, Math.abs(fav), tot, tot / 2 + fav / 2, dome, wind(g), O.last ? Math.min(21, dayGap(day, O.last)) : 7, T.last ? Math.min(21, dayGap(day, T.last)) : 7, g.wk % 100,
    wt, p.lift || 0, T.eff.ypd, T.eff.psuc, T.eff.sack, T.eff.ypc, T.eff.rsuc, O.qb?.[1] ?? 6.5, O.pf ?? 22, T.pa ?? 22, p.out.v, a.vt, a.vc, a.bt, a.bc, q('TGT') / Math.max(1, q('TGT') + sum(tg)), q('CAR') / Math.max(1, q('CAR') + sum(cr)), 1 + tg.filter(v => v > q('TGT')).length, 1 + cr.filter(v => v > q('CAR')).length, w.qb?.v ?? 0, pl.p === 'Q' ? pl.ypa ?? 6.2 : 0, p.env || 0, cb, saf);
}
void A;
// What it learns: how far from his usual, in the usual spread of that stat, so a yard and a catch can be compared.
export const spreadAt = (p, pos) => spreadOf(p.s, pos, p.u);
export const lesson = (p, pos, v) => clamp((v - p.u) / spreadAt(p, pos), -3, 4);
// Everybody's trees and the ones that only studied his position (model.own, by the 'pos' fact), averaged.
const AT = FACTS.indexOf('pos'), nudge = (model, x) => { const all = add(model.stat, x), own = model.own?.[x[AT]]; return own ? (all + add(own, x)) / 2 : all; };
export const numberFrom = (model, x, sd) => Math.max(0.01, x[0] + sd * nudge(model, x));
// -> { 'pid|RECY': 61.3, ... } for every line of the week
export function trainedNumbers(model, base, slate) { const out = {}; if (!model?.stat || model.facts?.join() !== FACTS.join()) return out; slate.plays.forEach(p => { const x = p.u ? factsOf(base, slate, p) : null; if (x) out[`${p.pid}|${p.s}`] = +numberFrom(model, x, spreadAt(p, slate.players.get(p.pid).pl.p)).toFixed(2); }); return out; }
// The formula's number for this week, for comparison: his usual, the defense, who is missing or back, and the game itself.
export const formulaNumber = (p) => Math.max(0.01, p.u * (1 + (p.lift || 0) + p.out.v + (p.env || 0)));
