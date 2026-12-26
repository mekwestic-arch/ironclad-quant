// Any past night, exactly as the site would have shown it at tip: the file it would have had that morning, the closing lines, and the
// players who were out. Then graded from the box score.
import { B, statOf } from './espn.mjs';
import { buildBase } from './base.mjs';
import { buildSlate } from './slate.mjs';
import { legOf, likely, longShots, matchups, readySlips } from './lists.mjs';
import { sum } from './util.mjs';

export function nightLive(S, D) {
  const games = S.games.filter(g => g.d === D), inj = [];
  games.forEach(g => g.dnp.forEach(([pid, side, why]) => { if (!/coach/i.test(why)) inj.push({ pid, team: side ? g.away : g.home, status: 'Out', note: why }); }));
  return { at: null, day: D, inj, games: games.map(g => ({ id: g.id, start: g.start, home: g.home, away: g.away, neutral: g.neutral, spread: g.spread, total: g.total, tv: [], rec: ['', ''], main: g.props.map(p => [p[0], p[1], p[5], p[6], p[7], p[2], p[3], p[4]]), miles: {}, kal: g.kal || {} })) };
}
// ESPN's box score leaves most injured players out altogether. A regular who isn't in it at all was out, and everybody knew by tip-off.
export function whoWasOut(S, D, base) {
  return S.games.filter(g => g.d === D).flatMap(g => { const seen = new Set([...g.box.map(r => r[B.pid]), ...g.dnp.map(x => x[0])]); return [g.home, g.away].flatMap(t => (base.teams[t]?.rot || []).filter(q => !seen.has(q)).map(pid => ({ pid, team: t, status: 'Out', note: 'Not in the box score' }))); });
}
export function nightSlate(S, D, defenders) {
  const live = nightLive(S, D); if (!live.games.length) return null;
  const base = buildBase(S, D, { defenders, only: new Set(live.games.flatMap(g => [g.home, g.away])), at: '' }); if (!base) return null; live.inj.push(...whoWasOut(S, D, base)); return { base, slate: buildSlate(base, live) };
}
export const boxOf = (S, D) => { const m = new Map(); S.games.filter(g => g.d === D).forEach(g => g.box.forEach(r => m.set(`${g.id}|${r[B.pid]}`, r))); return m; };
// null = he didn't play (void)
export function gradeLeg(l, box) { const r = box.get(`${l.gid}|${l.pid}`); if (!r) return { ...l, v: null, hit: null }; const v = statOf(r, l.s); return { ...l, v, hit: v >= l.k }; }
export function gradeSlip(s, box) { const legs = s.legs.map(l => gradeLeg(l, box)), live = legs.filter(l => l.hit != null); return { ...s, legs, hit: !live.length ? null : live.every(l => l.hit) }; }

export const COST = 0.02;                                    // paper price = the fair chance plus 2 cents, about what crossing the spread costs
export const pay = (p) => 1 / Math.min(0.99, p + COST);      // paid back per 1 risked, stake included
export function tally(legs) {
  const g = legs.filter(l => l.hit != null), n = g.length, hits = g.filter(l => l.hit).length, exp = sum(g.map(l => l.p)), units = sum(g.map(l => (l.hit ? pay(l.p) - 1 : -1)));
  return { n, hits, exp: +exp.toFixed(2), units: +units.toFixed(2), sd: +Math.sqrt(sum(g.map(l => l.p * (1 - l.p)))).toFixed(2) };
}
export function nightLists(slate) {
  const mt = matchups(slate), lk = likely(slate), lg = longShots(slate); return { match: mt.map(legOf), likely: lk.map(legOf), long: lg.map(legOf), slips: readySlips(slate, { lk, mt }).map(({ key, name, legs, p }) => ({ key, name, legs, p })) };
}
