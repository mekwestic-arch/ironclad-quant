// Everything the website needs to know about teams and players before tonight's lines arrive, as one compact file.
// Built nightly by a GitHub job, and rebuilt for every past date by the season replay (same code, only earlier games).
import { B, STATS, statOf } from './espn.mjs';
import { CORE_STATS, DECAY_USUAL, MIN_MIN, before, playerState, posGroup, posOf, possOf, shapeOf, usualOf } from './season.mjs';
import { ratings, POS } from './ratings.mjs';
import { similarFaced, styleModel, styleScore } from './style.mjs';
import { ABBRS } from './teams.mjs';
import { MAX_SWING, STEADY_NEED, STREAKY_NEED } from './lists.mjs';
import { addDays, clamp, dayGap, mean, nameKey, round, sdOf, sum } from './util.mjs';

export const LOG = ['d', 'opp', 'home', 'min', 'pts', 'reb', 'ast', 'tpm', 'stl', 'blk', 'tov', 'fga', 'fta', 'start', 'margin', 'gid'];
export const logRow = (r) => [r.d, r.o, r.h ? 1 : 0, r.x[B.min], r.x[B.pts], r.x[B.reb], r.x[B.ast], r.x[B.tpm], r.x[B.stl], r.x[B.blk], r.x[B.tov], r.x[B.fga], r.x[B.fta], r.x[B.start], r.m, r.gid];
export const logStat = (l, s) => ({ PTS: l[4], REB: l[5], AST: l[6], '3PM': l[7], STL: l[8], BLK: l[9], 'P+A': l[4] + l[6], 'P+R': l[4] + l[5], 'R+A': l[5] + l[6], PRA: l[4] + l[5] + l[6], 'S+B': l[8] + l[9] }[s]);

// ---------------------------------------------------------------- hustle ("gold" players): the last week, per 36 minutes
const GLASS = { G: [4.5, 9], F: [6.5, 12], C: [9.5, 16] };
export function hustle(rows, D, pos) {
  const from = addDays(D, -7), win = rows.filter(r => r.d >= from && r.d < D), min = sum(win.map(r => r.x[B.min])); if (min < 60) return null;
  const per = (a, f) => { const m = sum(a.map(r => r.x[B.min])); return m > 0 ? 36 * sum(a.map(f)) / m : 0; }, sc = (v, lo, hi) => clamp((v - lo) / (hi - lo), 0, 1) * 100;
  const act = per(win, r => r.x[B.stl] + r.x[B.blk]), reb = per(win, r => r.x[B.reb]), fta = per(win, r => r.x[B.fta]), pts = per(win, r => r.x[B.pts]);
  let score = 0.3 * sc(act, 1, 3.5) + 0.2 * sc(reb, ...GLASS[pos]) + 0.25 * sc(fta, 2, 8) + 0.25 * sc(pts, 15, 32);
  const eff = (r) => r.x[B.stl] + r.x[B.blk] + r.x[B.reb] + r.x[B.fta], season = per(rows, eff); let bonus = 0;
  if (rows.length >= win.length + 3 && season > 0 && per(win, eff) >= 1.1 * season) bonus += 5;
  win.forEach(r => { const i = rows.indexOf(r), p = rows[i - 1], e = r.x[B.min] > 0 ? 36 * eff(r) / r.x[B.min] : 0; if (p && dayGap(r.d, p.d) === 1 && r.x[B.min] >= 24 && e >= 0.9 * season) bonus += 5; else if (r.m >= 15 && r.x[B.min] >= 26 && e >= season) bonus += 5; });
  score = Math.round(Math.min(100, score + Math.min(15, bonus))); return { score, gold: pts >= 20 && score >= 70, v: [act, reb, fta, pts].map(v => round(v, 1)) };
}

// ---------------------------------------------------------------- the file
const LEFT = 0.45;                                  // how much a traded teammate counts as missing
// A player who was traded brings numbers made with other teammates. Until the last night of 2026 those games counted as games "without" his
// new ones, so he looked 20% worse off than he was (four seasons: the formula said 10% under his average, he finished 0.3% under it).
// own: how much of his usual was made with this team, in percent. Only written for someone who moved. From the games of this day on.
export const OWN_FROM = '20270101';
export function playerFloor(pts) {
  const m = mean(pts), swing = m > 0 ? round(Math.sqrt(mean(pts.map(v => (v - m) ** 2))) / m, 3) : 9, miss = 1 - (swing < MAX_SWING ? STEADY_NEED : STREAKY_NEED);
  return { swing, at: (v) => [...v].sort((a, b) => a - b)[Math.floor(miss * v.length + 1e-9)] };
}
export function buildBase(S, D, { defenders = null, upcoming = [], logN = 10, only = null, at = null } = {}) {
  const R = ratings(S, D); if (!R) return null;
  const M = styleModel(S, D), hold = new Map(Object.entries(defenders?.players || {}).map(([n, v]) => [nameKey(n), v])), teams = {}, players = {};
  const last4 = {}, foes = new Map(); ABBRS.forEach(t => { last4[t] = before(S.byTeam.get(t), D).slice(-4).map(g => g.gid); });
  upcoming.forEach(([a, b]) => { foes.set(a, [...(foes.get(a) || []), b]); foes.set(b, [...(foes.get(b) || []), a]); });
  ABBRS.forEach(t => {
    const x = R.teams[t], g = before(S.byTeam.get(t), D);
    teams[t] = { w: x.w, l: x.l, pf: round(x.pf), pa: round(x.pa), pace: [round(x.pace), x.paceRk], off: [round(x.off), x.offRk], def: [round(x.def), x.defRk], last: x.last,
      pos: Object.fromEntries(POS.map(p => [p, Object.fromEntries(CORE_STATS.map(s => [s, [round(x.pos[p][s].v, 3), x.pos[p][s].rk, round(x.pos[p][s].raw, 3)]]))])),
      zone: x.zone.map(z => [round(z.per), round(100 * z.fg), round(z.att), z.rk]), form: g.slice(-8).map(q => [q.d, q.o, q.h ? 1 : 0, q.pf, q.pa]) };
  });
  const teamTot = new Map(); S.byTeam.forEach((list, t) => list.forEach(g => teamTot.set(g.gid + t, g)));
  const usage = (rows) => { let a = 0, b = 0; rows.forEach(r => { const g = teamTot.get(r.gid + r.t), T = g?.S; if (!T) return; a += (r.x[B.fga] + 0.44 * r.x[B.fta] + r.x[B.tov]) * (T.min / 5); b += r.x[B.min] * (T.fga + 0.44 * T.fta + T.tov); }); return b > 0 ? 100 * a / b : null; };
  const week = D ? addDays(D, -7) : null, recentTeams = new Map();
  S.byPlayer.forEach((all, pid) => {
    const rows = before(all, D); if (!rows.length) return;
    const nm = S.names.get(pid) || {}, team = (!D || D > S.through ? S.rosterOf.get(pid) : null) || (S.rosterOf.size && (!D || D > S.through) ? null : rows.at(-1).t); if (!team || (only && !only.has(team))) return;
    const st = playerState(S, pid, D), u = usualOf(st), sh = shapeOf(st), p = posGroup(nm.pos), avg = (f) => round(mean(rows.map(f)), 1), mine = rows.filter(r => r.t === team);
    const o = { n: nm.name || String(pid), t: team, p, num: nm.num || '', ht: nm.ht || null, wt: nm.wt || null, age: nm.age || null, g: rows.length, gs: sum(rows.map(r => r.x[B.start])),
      avg: [r => r.x[B.min], r => r.x[B.pts], r => r.x[B.reb], r => r.x[B.ast], r => r.x[B.tpm], r => r.x[B.stl], r => r.x[B.blk], r => r.x[B.tov], r => r.x[B.fga], r => r.x[B.fta]].map(avg),
      log: rows.slice(-logN).reverse().map(logRow), rs: round(last4[team].filter(id => mine.some(r => r.gid === id)).length / Math.max(1, last4[team].length), 2) };
    o.top = Object.fromEntries(['PTS', 'REB', 'AST', '3PM', 'P+A', 'P+R', 'PRA'].map(s => [s, rows.map(r => statOf(r.x, s)).sort((a, b) => b - a).slice(0, 5)]));
    const real = rows.filter(r => r.x[B.min] >= MIN_MIN); if (real.length >= 8) {   // swing: how much his points jump around, as a share of his average. sure: the most he reached often enough to trust, 65% of his games if he is steady, 75% if he is streaky
      const vals = (s) => real.map(r => statOf(r.x, s)), f = playerFloor(vals('PTS')); o.swing = f.swing; o.sure = Object.fromEntries(['PTS', 'REB', 'AST', 'P+A', 'P+R'].map(s => [s, f.at(vals(s))]));
    }
    if (u) { o.u = [u.min, u.PTS, u.REB, u.AST, u['3PM']].map(v => round(v, 2)); o.sd = Object.fromEntries(['PTS', 'REB', 'AST', '3PM', 'P+A', 'P+R', 'R+A', 'PRA'].map(s => [s, round(sdOf(rows.slice(-25).map(r => statOf(r.x, s))), 2)])); }
    const wk = rows.filter(r => r.d >= week); o.usg = [round(usage(rows)), wk.length >= 2 ? round(usage(wk)) : null, wk.length]; o.wk = wk.length ? [r => r.x[B.min], r => r.x[B.pts], r => r.x[B.fga]].map(f => round(mean(wk.map(f)), 1)) : null;
    if (sh) {
      const z = [0, 1, 2, 3, 4].map(k => [sum(rows.map(r => r.x[B.raA + k * 2])), sum(rows.map(r => r.x[B.raM + k * 2]))]), tot = sum(z.map(v => v[0])) || 1; o.z = z.map(([a, m]) => [Math.round(100 * a / tot), a ? Math.round(100 * m / a) : 0]);
      if (M) { const sc = ABBRS.map(t => styleScore(M, pid, sh, t)); o.sty = sc.map(v => Math.round(100 * v.PTS)); if (foes.get(team)) o.sim = Object.fromEntries(foes.get(team).map(t => [t, similarFaced(M, pid, sh, t).map(r => [r.pid, r.x[B.pts], round(r.u.PTS), r.d])]).filter(v => v[1].length)); }
    }
    const h = hold.get(nameKey(nm.name)); if (h) o.dfn = h;
    if (D) { const g = hustle(rows, D, p); if (g && g.score >= 45) o.hus = [g.score, g.gold ? 1 : 0, ...g.v]; }
    players[pid] = o; const a = recentTeams.get(team) || []; a.push(pid); recentTeams.set(team, a);
  });
  // Whose company his usual numbers were made in. For every rotation teammate: how much of his own recent games (counted with the same fading
  // memory) that teammate played in, in percent. 100 = always there, 0 = never. Someone who was traded away counts about half as missing,
  // because the team got somebody back for him.
  const been = new Map(); S.byPlayer.forEach((all, pid) => { for (const r of all) { if (D && r.d >= D) break; const m = been.get(r.t) || new Map(), g = m.get(pid) || new Set(); g.add(r.gid); m.set(pid, g); been.set(r.t, m); } });
  recentTeams.forEach((ids, t) => {
    const here = been.get(t) || new Map(), big = (u) => u && u.min >= 15, rot = ids.filter(id => players[id].u?.[0] >= 15).sort((a, b) => players[b].u[0] - players[a].u[0] || a - b), on = new Set(ids), gone = [...here.keys()].filter(q => !on.has(q)).map(q => [q, usualOf(playerState(S, q, D))]).filter(([, u]) => big(u)); teams[t].rot = rot;
    ids.filter(id => players[id].u).forEach(id => {
      const mine = before(S.byPlayer.get(id), D).filter(r => r.x[B.min] >= MIN_MIN).reverse(), w = mine.map((_, i) => DECAY_USUAL ** i), tot = sum(w), share = (q) => { const g = here.get(q); return g ? sum(mine.map((r, i) => (r.t === t && g.has(r.gid) ? w[i] : 0))) / tot : 0; };
      players[id].mates = rot.map(q => (q === id ? 100 : Math.round(100 * share(q)))); const own = sum(mine.map((r, i) => (r.t === t ? w[i] : 0))) / tot; if (own < 0.995 && (D || S.through) >= OWN_FROM) players[id].own = Math.round(100 * own); const left = [0, 0, 0]; gone.forEach(([q, u]) => { const s = LEFT * share(q); if (s > 0.02) ['PTS', 'REB', 'AST'].forEach((k, i) => { left[i] += s * u[k]; }); }); if (left[0] >= 0.5) players[id].left = left.map(v => round(v, 1));
    });
  });
  // Regulars who are healthy but whom the coach left on the bench in each of the team's last two games. Nobody should be told they are "back".
  const lastTwo = {}; before(S.games, D).forEach(g => [g.home, g.away].forEach((t, s) => { (lastTwo[t] = [...(lastTwo[t] || []), [g, s]].slice(-2)); }));
  recentTeams.forEach((ids, t) => { const l = lastTwo[t] || []; if (l.length < 2) return; const sat = (teams[t].rot || []).filter(q => l.every(([g, s]) => (g.dnp || []).some(([p, side, why]) => p === q && side === s && /coach/i.test(why)))); if (sat.length) teams[t].sat = sat; });
  // With and without: what he did in games a big-minutes teammate missed.
  recentTeams.forEach((ids, t) => {
    const stars = ids.filter(id => players[id].u?.[0] >= 24), tg = new Set(before(S.byTeam.get(t), D).map(g => g.gid));
    ids.filter(id => players[id].u?.[0] >= 16).forEach(id => {
      const mine = before(S.byPlayer.get(id), D).filter(r => r.t === t && tg.has(r.gid)), out = [];
      stars.filter(q => q !== id).forEach(q => { const his = before(S.byPlayer.get(q), D).filter(r => r.t === t), had = new Set(his.map(r => r.gid)); if (!his.length) return; const span = mine.filter(r => r.d >= his[0].d), wo = span.filter(r => !had.has(r.gid)), wi = span.filter(r => had.has(r.gid)); if (wo.length >= 2 && wi.length >= 3) { const f = (a) => ['min', 'pts', 'reb', 'ast'].map(k => round(mean(a.map(r => r.x[B[k]])), 1)); out.push([q, wo.length, ...f(wo), wi.length, ...f(wi)]); } });
      if (out.length) players[id].wo = out;
    });
  });
  return { v: 1, at: at || new Date().toISOString(), day: D, through: before(S.games, D).at(-1)?.d || '', games: before(S.games, D).length, lg: { pace: round(R.lg.pace), rtg: round(R.lg.rtg), ppg: round(R.lg.ppg), zone: R.lg.zone.map(z => [round(z.per), round(100 * z.fg), round(z.att)]) }, tough: defenders?.tough ?? -4.3, order: ABBRS, teams, players };
}
