// Any past week, exactly as the site would have shown it at kickoff: the file it would have had that morning, the closing lines and
// prices, and only the absences that were announced (the inactive lists come out 90 minutes before a game). Then graded from the box score.
import { B, D as DF, statOf } from './box.mjs';
import { buildBase } from './base.mjs';
import { buildSlate } from './slate.mjs';
import { legOf, likely, longShots, matchups, readySlips, scorers } from './lists.mjs';
import { sum } from './util.mjs';

export function weekLive(S, wk, base) {
  const games = S.games.filter(g => g.wk === wk && (g.main?.length || Object.keys(g.kal || {}).length)); if (!games.length) return null;
  return { at: null, wk, inj: [], games: games.map(g => {
    const on = new Set(g.box.map(r => r[B.pid])), def = new Set((g.dfn || []).map(r => r[DF.pid])), outs = [g.home, g.away].flatMap(t => [...(base.byTeam[t] || []).filter(([id, p]) => !p.old && !on.has(id)).map(([id]) => id), ...(g.dfn?.length ? [...(base.teams[t].cb || []), ...(base.teams[t].saf || [])].map(c => c[0]).filter(id => id && !def.has(id)) : [])]);
    return { id: g.id, wk, d: g.d, start: g.start, home: g.home, away: g.away, neutral: g.neutral, spread: g.spread, total: g.total, roof: g.roof, wind: g.wind, temp: g.temp, rain: null, tv: [], rec: ['', ''], main: g.main || [], kal: g.kal || {}, outs, lock: 1 };
  }) };
}
export function weekSlate(S, wk) {
  const D = S.games.find(g => g.wk === wk)?.d; if (!D) return null; const base = buildBase(S, D, { at: '', wk }); if (!base) return null; const live = weekLive(S, wk, base); return live && { base, slate: buildSlate(base, live), live };
}
export const boxOf = (S, wk) => { const m = new Map(); S.games.filter(g => g.wk === wk).forEach(g => g.box.forEach(r => m.set(`${g.id}|${r[B.pid]}`, r))); return m; };
// null = he didn't play (void)
export function gradeLeg(l, box) { const r = box.get(`${l.gid}|${l.pid}`); if (!r) return { ...l, v: null, hit: null }; const v = statOf(r, l.s); return { ...l, v, hit: v >= l.k }; }
// A leg whose player didn't play drops out, and the slip then pays as a smaller one. p: its chance without the dropped legs.
export const withoutVoid = (p, legs) => Math.min(0.99, legs.filter(l => l.hit == null).reduce((s, l) => s / l.p, p));
export function gradeSlip(s, box) { const legs = s.legs.map(l => gradeLeg(l, box)), live = legs.filter(l => l.hit != null); return { ...s, legs, p: live.length ? withoutVoid(s.p, legs) : s.p, hit: !live.length ? null : live.every(l => l.hit) }; }

export const COST = 0.02;                                    // paper price = the fair chance plus 2 cents, about what crossing the spread costs
export const pay = (p) => 1 / Math.min(0.99, p + COST);      // paid back per 1 risked, stake included
export function tally(legs) {
  const g = legs.filter(l => l.hit != null), n = g.length, hits = g.filter(l => l.hit).length, exp = sum(g.map(l => l.p)), units = sum(g.map(l => (l.hit ? pay(l.p) - 1 : -1)));
  return { n, hits, exp: +exp.toFixed(2), units: +units.toFixed(2), sd: +Math.sqrt(sum(g.map(l => l.p * (1 - l.p)))).toFixed(2) };
}
export function weekLists(slate) {
  const mt = matchups(slate), lk = likely(slate), td = scorers(slate), lg = longShots(slate); return { match: mt.map(legOf), likely: lk.map(legOf), td: td.map(legOf), long: lg.map(legOf), slips: readySlips(slate, { lk, mt, td }).map(({ key, name, legs, p }) => ({ key, name, legs, p })) };
}
