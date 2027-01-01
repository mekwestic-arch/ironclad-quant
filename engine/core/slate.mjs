// Tonight, put together: what we know about every player (base) plus tonight's lines, prices and absences (live).
// live = { at, day, games: [{ id, start, home, away, spread, total, tv, rec, main: [[pid, stat, line, over, under, openLine, openOver, openUnder]],
//          miles: { 'pid|PTS': [[k, price]] }, kal: { 'pid|PTS': [[k, bid, ask]] }, mn: predicted minutes (minutes.mjs) }], inj: [{ pid, status, ... }] }
import { isOut, isQuestionable } from './espn.mjs';
import { logStat } from './base.mjs';
import { PARTS, defenders, lift, matchRank, outLift, usual } from './matchup.mjs';
import { ladder } from './price.mjs';
import { steadyTeams } from './steady.mjs';
import { clamp } from './util.mjs';

export const KINDS = { G: ['PTS', 'AST', 'P+A'], F: ['PTS', 'REB', 'P+R'], C: ['PTS', 'REB', 'P+R'] };   // what he likes to play, by position
export const FLOOR = { PTS: 10.5, REB: 5.5, AST: 4.5, 'P+A': 14.5, 'P+R': 14.5 };                          // no tiny lines
export const LADDER_MIN = { PTS: 10, REB: 6, AST: 4, 'P+A': 15, 'P+R': 15 };
export const STAT_NAME = { PTS: 'points', REB: 'rebounds', AST: 'assists', '3PM': 'threes', 'P+A': 'points + assists', 'P+R': 'points + rebounds', 'R+A': 'rebounds + assists', PRA: 'points + rebounds + assists', STL: 'steals', BLK: 'blocks', 'S+B': 'steals + blocks' };
const TOUGH_COST = 0.7;                             // points; half of what the toughest defenders cost scorers, since team defense already counts

export function hitsOf(pl, s, k, n = 10) { const l = (pl?.log || []).slice(0, n); return { hits: l.filter(r => logStat(r, s) >= k).length, n: l.length }; }

export function buildSlate(base, live) {
  const inj = new Map((live.inj || []).map(x => [x.pid, x])), outBy = {};
  (live.inj || []).forEach(x => { const t = base.players[x.pid]?.t || x.team; if (t && isOut(x.status)) (outBy[t] = outBy[t] || []).push(x.pid); });
  const players = new Map(), plays = [];
  const games = [...(live.games || [])].sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id).map(g => { const split = (t) => (g.lock && g.outs ? g.outs.filter(q => base.players[q]?.t === t) : outBy[t] || []); return { ...g, day: live.day, out: { [g.home]: split(g.home), [g.away]: split(g.away) } }; });   // once a game starts, who was out is settled
  games.forEach(g => {
    const lines = new Map(); (g.main || []).forEach(m => { const a = lines.get(m[0]); if (a) a.push(m); else lines.set(m[0], [m]); });
    lines.forEach((list, pid) => {
      const pl = base.players[pid]; if (!pl) return; const team = pl.t === g.home || pl.t === g.away ? pl.t : null; if (!team) return;
      const opp = team === g.home ? g.away : g.home, x = inj.get(pid), status = !g.lock && x && isQuestionable(x.status) ? x.status : null, outs = g.out[team], oppOuts = g.out[opp]; if (g.lock ? outs.includes(pid) : x && isOut(x.status)) return;
      const who = { pid, pl, team, opp, gid: g.id, game: g, home: team === g.home, status, outs, oppOuts, def: defenders(base, pid, pl, opp, oppOuts), mn: g.mn?.p?.[pid] || null, plays: [] };
      list.forEach(([, s, line, over, under, ol, oo, ou]) => {
        const rungs = ladder(s, { main: [line, over, under], miles: g.miles?.[`${pid}|${s}`] || [], kal: g.kal?.[`${pid}|${s}`] || null, day: live.day }), k = Math.floor(line) + 1, me = rungs.find(r => r.k === k); if (!me) return;
        const u = usual(pl, s), li = lift(base, pl, s, opp), o = outLift(base, pid, pl, s, outs), pts = (PARTS[s] || []).includes('PTS');
        const cost = who.def?.tough && pts ? TOUGH_COST / Math.sqrt(u) : 0, zf = u && li != null ? (li + o.v) * Math.sqrt(u) - cost : null, tr = g.tr?.[`${pid}|${s}`] ?? null, zt = zf != null && tr != null ? (tr / u - 1) * Math.sqrt(u) - cost : null, z = base.use?.picks && zt != null ? zt : zf;   // by the formula, or by the trained version once it has earned it
        const p = { id: `${g.id}|${pid}|${s}`, pid, gid: g.id, s, line, k, over, under, open: [ol, oo, ou], p: me.p, src: me.src, max: me.max, bid: me.bid, ask: me.ask, rungs, u, lift: li, out: o, z, zf, zt, tr, rank: matchRank(base, pl, s, opp), kind: KINDS[pl.p].includes(s), big: line >= (FLOOR[s] ?? 0), ...hitsOf(pl, s, k) };
        who.plays.push(p); plays.push(p);
      });
      if (who.plays.length) players.set(pid, who);
    });
  });
  return { at: live.at, day: live.day, games, players, plays, inj, hold: live.hold || null, steady: steadyTeams(base) };
}

// The likelier rung: the biggest number he still has a strong chance to reach.
export function likelyRung(p, lo = 0.72, hi = 0.9) { return p.rungs.filter(r => r.p >= lo && r.p <= hi && r.k >= (LADDER_MIN[p.s] ?? 1) && r.k < p.k + 0.5).sort((a, b) => b.k - a.k)[0] || null; }
export const scoreOf = (p) => clamp(p.z ?? -9, -9, 9);
