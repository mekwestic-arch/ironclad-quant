// The trained version: his number for tonight, learned from past seasons instead of worked out by a formula. It sees what the site knows
// before the game and nothing else: his last ten games, his minutes and shots, who is missing and who is back, the defense, the spread.
// It learned from two teachers, what players then did and where the closing line ended up. A weekly job lets it practice on this season.
import { logStat } from './base.mjs';
import { meanFor, SPREAD } from './live.mjs';
import { PARTS, W, outLift } from './matchup.mjs';
import { add } from './trees.mjs';
import { clamp, dayGap } from './util.mjs';

const U = { PTS: 1, REB: 2, AST: 3, '3PM': 4 }, AV = { PTS: 1, REB: 2, AST: 3, '3PM': 4 }, SPOT = { G: 0, F: 1, C: 2 }, OPEN = { spread: 0, total: 226 };
const fade = (a, d) => { let s = 0, w = 0, k = 1; for (const v of a) { s += k * v; w += k; k *= d; } return w ? s / w : 0; }, avg = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0), mid = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const FACTS = ['u', 'e80', 'e60', 'last', 'last3', 'mid10', 'ten', 'season', 'rate', 'rate2', 'sd', 'isP', 'isR', 'isA', 'is3', 'pos', 'games', 'um', 'm80', 'm60', 'mlast', 'm3', 'mseason', 'mrange', 'shots80', 'shotsLast', 'usg', 'usgWeek', 'starts5', 'started', 'startShare', 'since', 'marginLast', 'rebRate', 'astRate', 'threeShare', 'rs', 'home', 'spread', 'gap', 'total', 'side', 'rest', 'oppRest', 'posDef', 'def', 'pace', 'ownPace', 'ownOff', 'up', 'down', 'missP', 'missR', 'missA', 'hereP', 'hereR', 'hereA', 'outN', 'missMin', 'missSpot', 'backSpot', 'left', 'share', 'rank', 'oppMissP', 'oppMissR', 'oppMissSpot', 'teamGames', 'minTonight', 'minExtra'];

// -> one row of facts for one line, or null when there is too little to go on
export function factsOf(base, slate, p) {
  const w = slate.players.get(p.pid), pl = w.pl, parts = PARTS[p.s], T = base.teams[w.opp], O = base.teams[w.team]; if (!parts || !pl.u || !pl.log?.length || !(p.u > 0.1)) return null;
  const log = pl.log.filter(l => l[3] >= 8), L = log.length ? log : pl.log, y = L.map(l => logStat(l, p.s)), mn = L.map(l => l[3]), sh = L.map(l => l[11] + 0.44 * l[12]), u = p.u, um = pl.u[0], season = parts.reduce((t, k) => t + pl.avg[AV[k]], 0), m80 = fade(mn, 0.8), shotsAvg = Math.max(1, pl.avg[8] + 0.44 * pl.avg[9]), day = w.game.day || slate.day;
  const P = base.players, out = new Set(w.outs), oppOut = new Set(w.oppOuts), rot = (O.rot || []).map((q, i) => ({ q, m: P[q], sh: (pl.mates?.[i] ?? 100) / 100, out: out.has(q) })).filter(x => x.q !== p.pid && x.m?.u), gone = rot.filter(x => x.out), here = rot.filter(x => !x.out), tot = (l, f) => l.reduce((t, x) => t + f(x), 0), spot = SPOT[pl.p];
  const o0 = pl.own == null ? p.out : outLift(base, p.pid, { ...pl, own: undefined }, p.s, w.outs);   // the facts stay the way it learned them
  const foes = (T.rot || []).map(q => [q, P[q]]).filter(([q, m]) => oppOut.has(q) && m?.u), sp = w.game.spread == null ? OPEN.spread : w.home ? w.game.spread : -w.game.spread, total = w.game.total || OPEN.total, wt = (f) => parts.reduce((t, k) => t + pl.u[U[k]] * f(k), 0) / u, usual = pl.u[1];
  return Float32Array.of(u, fade(y, 0.8) / u, fade(y, 0.6) / u, y[0] / u, avg(y.slice(0, 3)) / u, mid(y) / u, avg(y) / u, season / u, season / Math.max(1, pl.avg[0]) * m80 / u, fade(y, 0.93) / Math.max(1, fade(mn, 0.93)) * m80 / u, (pl.sd?.[p.s] ?? Math.sqrt(u)) / Math.sqrt(u),
    parts.includes('PTS') ? 1 : 0, parts.includes('REB') ? 1 : 0, parts.includes('AST') ? 1 : 0, p.s === '3PM' ? 1 : 0, spot, pl.g, um, m80 / um, fade(mn, 0.6) / um, mn[0] / um, avg(mn.slice(0, 3)) / um, pl.avg[0] / um, (Math.max(...mn) - Math.min(...mn)) / um, fade(sh, 0.8) / shotsAvg, sh[0] / shotsAvg, pl.usg?.[0] ?? 20, pl.usg?.[1] == null ? 0 : pl.usg[1] - pl.usg[0],
    avg(pl.log.slice(0, 5).map(l => l[13])), pl.log[0][13], pl.gs / Math.max(1, pl.g), Math.min(20, dayGap(day, pl.log[0][0])), Math.abs(pl.log[0][14]), pl.avg[2] / Math.max(1, pl.avg[0]), pl.avg[3] / Math.max(1, pl.avg[0]), 3 * pl.avg[4] / Math.max(1, pl.avg[1]), pl.rs,
    w.home ? 1 : 0, sp, Math.abs(sp), total, total / 2 - sp / 2, O.last ? Math.min(7, dayGap(day, O.last)) : 7, T.last ? Math.min(7, dayGap(day, T.last)) : 7, wt(k => T.pos[pl.p][k][0] - 1), T.def[0] / base.lg.rtg - 1, T.pace[0] / base.lg.pace - 1, O.pace[0] / base.lg.pace - 1, O.off[0] / base.lg.rtg - 1,
    o0.up, o0.down, ...[1, 2, 3].map(i => tot(gone, x => x.m.u[i] * x.sh)), ...[1, 2, 3].map(i => tot(here, x => x.m.u[i] * (1 - x.sh))), gone.length, tot(gone, x => x.m.u[0] * x.sh), tot(gone.filter(x => SPOT[x.m.p] === spot), x => x.m.u[0] * x.sh), tot(here.filter(x => SPOT[x.m.p] === spot), x => x.m.u[0] * (1 - x.sh)), pl.left?.[0] || 0, usual / Math.max(1, usual + tot(here, x => x.m.u[1])), 1 + here.filter(x => x.m.u[1] > usual).length,
    tot(foes, x => x[1].u[1] * x[1].rs), tot(foes, x => x[1].u[2] * x[1].rs), tot(foes.filter(x => SPOT[x[1].p] === spot), x => x[1].u[0] * x[1].rs), O.w + O.l,
    w.mn?.[0] > 0 ? w.mn[0] / um : 1, w.mn?.[0] > 0 ? w.mn[0] - (w.mn[4] ?? um) : 0);   // tonight's predicted minutes, next to what he has been getting
}
void W;
// The two lessons, both as "how far from his usual", in square roots of his usual so a rebound and a point can be compared.
export const lineMean = (p) => meanFor(p.k, clamp(p.p, 0.03, 0.97), SPREAD[p.s] || 1.3);
export const lessons = (p, v) => { const r = Math.sqrt(p.u); return [clamp((lineMean(p) - p.u) / r, -3, 3), clamp((v - p.u) / r, -6, 8)]; };
// model = { line: trees, stat: trees }: the average of what each teacher taught it
export const numberFrom = (model, x) => { const u = x[0]; return Math.max(0.05, u + Math.sqrt(u) * (add(model.line, x) + add(model.stat, x)) / 2); };
// -> { 'pid|PTS': 24.3, ... } for every line on the slate
export function trainedNumbers(model, base, slate) { const out = {}; if (!model?.line || !model.stat || model.facts?.join() !== FACTS.join()) return out; slate.plays.forEach(p => { const x = factsOf(base, slate, p); if (x) out[`${p.pid}|${p.s}`] = +numberFrom(model, x).toFixed(2); }); return out; }
// The formula's number for tonight, and what each part of it is worth: his usual, the defense, who is missing, who is back, and (since Dec 31,
// 2026) the minutes he is expected to play against his recent ones. Sizes learned on 2023 to 2025, then tried on this season: 37% of the way
// from his usual to the closing line, against 23% before, closer on 51 of 54 nights. Part of what a missing teammate is worth is the extra
// minutes, so those parts are smaller when the minutes are known. mn: [expected, , , , recent average], or nothing.
export function numberParts(p, mn) {
  const m = mn?.[0] > 0 && mn?.[4] > 0 ? clamp(mn[0] / mn[4] - 1, -0.5, 0.6) : null, [up, down] = m == null ? [0.85, 0.65] : [0.62, 0.42];
  const t = { opp: 0.9 * (p.lift || 0) * p.u, up: up * p.out.up * p.u, down: down * p.out.down * p.u, min: m == null ? 0 : 0.63 * m * p.u }; return { ...t, all: Math.max(0.05, p.u + t.opp + t.up + t.down + t.min) };
}
export const formulaNumber = (p, mn) => numberParts(p, mn).all;
