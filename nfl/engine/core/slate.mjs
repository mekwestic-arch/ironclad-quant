// The week, put together: what we know about every player (base) plus this week's lines, prices and absences (live).
// live = { at, wk, games: [{ id, d, start, home, away, spread, total, roof, wind, temp, sky, tv, rec, main: [[pid, stat, line, openLine]],
//          kal: { 'pid|RECY': [[k, bid, ask]] } }], inj: [{ pid, status, ... }] }
import { isOut, isQuestionable } from './espn.mjs';
import { L, attach, logStat } from './base.mjs';
import { PARTS, envLift, lift, matchRank, outLift, qbChange, qbUnknown, usual } from './matchup.mjs';
import { ladder } from './price.mjs';
import { clamp } from './util.mjs';

export const KINDS = { Q: ['PASS', 'PTD', 'CMP'], R: ['RUSH', 'R+R', 'REC'], W: ['RECY', 'REC'], T: ['RECY', 'REC'], K: [] };       // the bread-and-butter plays, by position
export const FLOOR = { PASS: 174.5, PTD: 1.5, CMP: 17.5, RUSH: 39.5, 'R+R': 54.5, RECY: 39.5, REC: 3.5 };                          // no tiny lines
export const LADDER_MIN = { PASS: 175, PTD: 2, CMP: 15, ATT: 20, RUSH: 30, CAR: 8, 'R+R': 40, RECY: 30, REC: 3, 'P+R': 180 };
export const STAT_NAME = { PASS: 'passing yards', PTD: 'passing touchdowns', CMP: 'completions', ATT: 'pass attempts', INT: 'interceptions thrown', 'P+R': 'passing + rushing yards', RUSH: 'rushing yards', CAR: 'carries', 'R+R': 'rushing + receiving yards', RECY: 'receiving yards', REC: 'catches', TD: 'touchdowns', LREC: 'yards on his longest catch', LRSH: 'yards on his longest run', KP: 'kicking points' };
// How far a result usually lands from the average, so a yard and a catch can be compared.
export const spreadOf = (s, pos, u) => { const v = Math.max(u, .05); switch (s) { case 'PASS': return 78; case 'P+R': return 82; case 'PTD': return 1.02 * v ** .29; case 'CMP': return 6.5; case 'ATT': return 9; case 'INT': return .88; case 'RUSH': return pos === 'Q' ? 4.71 * v ** .46 : 8.05 * v ** .36; case 'CAR': return 3.2 * v ** .22; case 'R+R': return 10.2 * v ** .31; case 'RECY': return pos === 'T' ? 4.61 * v ** .49 : pos === 'R' ? 5.49 * v ** .42 : 7.09 * v ** .41; case 'REC': return pos === 'T' ? 1.07 * v ** .54 : 1.27 * v ** .43; case 'TD': return Math.sqrt(v); case 'LREC': return 11; case 'LRSH': return 10; case 'KP': return 3.6; default: return Math.sqrt(v); } };
// For a quarterback only games he played at least half of.
export function hitsOf(pl, s, k, n = 10) { const l = (pl?.log || []).filter(r => pl.p !== 'Q' || r[L.snap] >= 50).slice(0, n); return { hits: l.filter(r => logStat(r, s) >= k).length, n: l.length }; }
// Somebody who really plays: enough throws, carries or targets to count on.
export const regular = (pl) => { const u = pl?.u; if (!u) return false; return pl.p === 'Q' ? u.ATT >= 16 : pl.p === 'R' ? u.CAR + u.TGT >= 8 : pl.p === 'K' ? true : u.TGT >= 4 || (u.TGT >= 3 && pl.snap?.[0] >= 60); };

export function buildSlate(base, live) {
  if (!base.byTeam) attach(base);   // fresh from the file: without this nobody would count as missing
  const inj = new Map((live.inj || []).map(x => [x.pid, x])), outBy = {}, P = base.players;
  (live.inj || []).forEach(x => { const t = P[x.pid]?.t || x.team; if (t && isOut(x.status)) (outBy[t] = outBy[t] || []).push(x.pid); });
  const cbs = {}, backs = (t) => cbs[t] || (cbs[t] = new Set([...(base.teams[t]?.cb || []), ...(base.teams[t]?.saf || [])].map(c => c[0])));
  const players = new Map(), plays = [], games = [...(live.games || [])].sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id).map(g => { const split = (t) => (g.lock && g.outs ? g.outs.filter(q => (P[q] ? P[q].t === t : backs(t).has(q))) : outBy[t] || []); return { ...g, out: { [g.home]: split(g.home), [g.away]: split(g.away) } }; });   // once a game starts, who was out is settled
  games.forEach(g => {
    const lines = new Map(), put = (pid, s, v) => { let m = lines.get(pid); if (!m) lines.set(pid, m = new Map()); if (!m.has(s)) m.set(s, v); }; (g.main || []).forEach(([pid, s, line, open]) => put(pid, s, [line, open])); Object.keys(g.kal || {}).forEach(k => { const i = k.indexOf('|'); put(+k.slice(0, i), k.slice(i + 1), [null, null]); });
    const passer = (t) => { const c = [...lines.keys()].filter(id => P[id]?.t === t && P[id].p === 'Q' && lines.get(id).has('PASS') && !g.out[t].includes(id)); return c.sort((a, b) => (P[b].u?.ATT || 0) - (P[a].u?.ATT || 0))[0] ?? null; }, qb = { [g.home]: passer(g.home), [g.away]: passer(g.away) }, change = Object.fromEntries([g.home, g.away].map(t => [t, qb[t] ? qbChange(base, t, qb[t]) : qbUnknown(base, t, g.out[t])]));
    const posted = (t) => [...lines.keys()].some(id => P[id]?.t === t); [g.home, g.away].forEach(t => { g.out[t].unsure = new Set((base.byTeam[t] || []).filter(([id, q]) => q.rs < 1 && !lines.has(+id) && (isQuestionable(inj.get(+id)?.status) || (q.rs === 0 && posted(t)))).map(([id]) => +id)); });
    lines.forEach((stats, pid) => {
      const pl = P[pid]; if (!pl) return; const team = pl.t === g.home || pl.t === g.away ? pl.t : null; if (!team) return; const opp = team === g.home ? g.away : g.home, x = inj.get(pid), outs = g.out[team], oppOuts = g.out[opp]; if (g.lock ? outs.includes(pid) : x && isOut(x.status)) return;
      const fav = g.spread == null ? 0 : team === g.home ? -g.spread : g.spread, who = { pid, pl, team, opp, gid: g.id, game: g, home: team === g.home, status: !g.lock && x && isQuestionable(x.status) ? x.status : null, outs, oppOuts, qb: pl.p === 'Q' ? null : change[team], fav, plays: [] };
      stats.forEach(([line, open], s) => {
        if (!PARTS[s]) return; const kal = g.kal?.[`${pid}|${s}`] || null, rungs = ladder(s, { line, kal }); if (!rungs.length) return; let k = line != null ? Math.floor(line) + 1 : s === 'TD' ? 1 : [...rungs].sort((a, b) => Math.abs(a.p - .5) - Math.abs(b.p - .5))[0].k, me = rungs.find(r => r.k === k), own = line == null; if (!me) { me = [...rungs].sort((a, b) => Math.abs(a.p - .5) - Math.abs(b.p - .5))[0]; k = me.k; own = true; }   // DraftKings' number is off Kalshi's ladder: use the closest one it sells
        const u = usual(pl, s), li = lift(base, pl, s, opp), o = outLift(base, pid, pl, s, outs), e = envLift(pl, s, { game: g, fav, qb: who.qb }), sd = u ? spreadOf(s, pl.p, u) : 1, zf = u && li != null ? (li + o.v + e) * u / sd : null, tr = g.tr?.[`${pid}|${s}`] ?? null, zt = zf != null && tr != null ? (tr - u) / sd : null, z = base.use?.picks && zt != null ? zt : zf;   // by the formula, or by the trained version once it has earned it
        const p = { id: `${g.id}|${pid}|${s}`, pid, gid: g.id, s, line: k - 0.5, k, dk: line, own, open, p: me.p, src: me.src, max: me.max, bid: me.bid, ask: me.ask, rungs, u, lift: li, out: o, env: e, z, zf, zt, tr, rank: matchRank(base, pl, s, opp), kind: KINDS[pl.p].includes(s), big: k - 0.5 >= (FLOOR[s] ?? 0), ...hitsOf(pl, s, k) };
        who.plays.push(p); plays.push(p);
      });
      if (who.plays.length) players.set(pid, who);
    });
  });
  return { at: live.at, wk: live.wk, games, players, plays, inj };
}
// The likelier rung: the biggest number he still has a strong chance to reach.
export function likelyRung(p, lo = 0.72, hi = 0.9) { return p.rungs.filter(r => r.p >= lo && r.p <= hi && r.k >= (LADDER_MIN[p.s] ?? 1) && r.k < p.k + 0.5).sort((a, b) => b.k - a.k)[0] || null; }
export const scoreOf = (p) => clamp(p.z ?? -9, -9, 9);
