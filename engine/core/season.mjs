// The season so far, indexed. Every row also carries what was known about that player BEFORE that game (his usual numbers and his
// shot profile), so anything "as of" a date only has to skip rows on or after that date. Nothing here can look ahead.
import { B, statOf } from './espn.mjs';
import { mean } from './util.mjs';

export const CORE_STATS = ['PTS', 'REB', 'AST', '3PM'];
export const posGroup = (p) => { const u = String(p || '').toUpperCase(); return /^(PG|SG|G)/.test(u) ? 'G' : /^C/.test(u) ? 'C' : 'F'; };
export const DECAY_USUAL = 0.93, MIN_MIN = 8; const DECAY_SHAPE = 0.97, MIN_GAMES = 5, MIN_SHAPE = 8;
export const possOf = (S) => S.fga - S.oreb + S.tov + 0.44 * S.fta;

function newState() { return { n: 0, w: 0, e: { PTS: 0, REB: 0, AST: 0, '3PM': 0, min: 0 }, c: new Array(11).fill(0), sm: 0, sa: 0, sr: 0 }; }
function push(st, x) {
  st.n++; st.w = st.w * DECAY_USUAL + 1; CORE_STATS.forEach(s => { st.e[s] = st.e[s] * DECAY_USUAL + statOf(x, s); }); st.e.min = st.e.min * DECAY_USUAL + x[B.min];
  const z = [x[B.raA] + x[B.ptA] + x[B.mdA] + x[B.c3A] + x[B.a3A], x[B.raA], x[B.ptA], x[B.mdA], x[B.c3A], x[B.a3A], x[B.drive], x[B.cut], x[B.putback], x[B.pullup], x[B.post]];
  for (let k = 0; k < 11; k++) st.c[k] = st.c[k] * DECAY_SHAPE + z[k];
  st.sm = st.sm * DECAY_SHAPE + x[B.min]; st.sa = st.sa * DECAY_SHAPE + x[B.ast]; st.sr = st.sr * DECAY_SHAPE + x[B.reb];
}
export function usualOf(st) { if (!st || st.n < MIN_GAMES) return null; const o = {}; for (const s of CORE_STATS) o[s] = st.e[s] / st.w; o.min = st.e.min / st.w; o.n = st.n; return o; }
export function shapeOf(st) {        // how he plays: where his shots come from, how he gets them, how often, plus passing and rebounding
  if (!st || st.n < MIN_SHAPE || !(st.sm > 0)) return null;
  const f = Math.max(st.c[0], 1); return [...st.c.slice(1).map(v => v / f), st.c[0] / st.sm, st.sa / st.sm, st.e.PTS / st.w / 30, st.sr / st.sm];
}

export function buildSeason(days, rosters = null) {
  const names = new Map(), rosterOf = new Map();
  days.forEach(d => Object.entries(d.names || {}).forEach(([id, v]) => names.set(+id, { name: v[0], pos: v[1], num: v[2] || '' })));
  Object.entries(rosters?.teams || {}).forEach(([t, list]) => list.forEach(([pid, name, num, pos, ht, wt, age]) => { names.set(pid, { ...(names.get(pid) || {}), name, num: num || names.get(pid)?.num || '', pos: pos || names.get(pid)?.pos || '', ht, wt, age }); rosterOf.set(pid, t); }));
  const games = days.flatMap(d => d.games.map(g => ({ ...g, d: d.date }))).sort((a, b) => a.d.localeCompare(b.d) || a.start.localeCompare(b.start) || a.id - b.id);
  const rows = [], byPlayer = new Map(), byOpp = new Map(), byTeam = new Map(), state = new Map(), put = (m, k, v) => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); };
  let day = '', pending = [];
  const flush = () => { pending.forEach(([pid, x]) => { let s = state.get(pid); if (!s) state.set(pid, s = newState()); push(s, x); }); pending = []; };
  games.forEach(g => {
    if (g.d !== day) { flush(); day = g.d; }
    const T = [0, 1].map(() => ({ min: 0, pts: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 0, reb: 0, ast: 0, tov: 0, stl: 0, blk: 0, z: new Array(10).fill(0) }));
    g.box.forEach(x => { const s = T[x[B.side]]; for (const k of ['min', 'pts', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'oreb', 'reb', 'ast', 'tov', 'stl', 'blk']) s[k] += x[B[k]]; for (let k = 0; k < 10; k++) s.z[k] += x[B.raA + k]; });
    const poss = (possOf(T[0]) + possOf(T[1])) / 2, side = [g.home, g.away];
    [0, 1].forEach(i => put(byTeam, side[i], { d: g.d, gid: g.id, t: side[i], o: side[1 - i], h: i === 0 && !g.neutral, pf: g.score[i], pa: g.score[1 - i], S: T[i], O: T[1 - i], poss, spread: g.spread == null ? null : i === 0 ? g.spread : -g.spread, total: g.total }));
    g.box.forEach(x => {
      const pid = x[B.pid], i = x[B.side], st = state.get(pid), r = { pid, d: g.d, gid: g.id, t: side[i], o: side[1 - i], h: i === 0 && !g.neutral, m: g.score[i] - g.score[1 - i], x, u: usualOf(st), sh: shapeOf(st) };
      rows.push(r); put(byPlayer, pid, r); put(byOpp, r.o, r); if (x[B.min] >= MIN_MIN) pending.push([pid, x]);
    });
  });
  flush();
  return { games, rows, byPlayer, byOpp, byTeam, names, rosterOf, through: games.at(-1)?.d || '', state };
}
// What is known about one player going into date D.
export function playerState(S, pid, D) { if (!D || D > S.through) return S.state.get(pid) || null; const st = newState(); for (const r of S.byPlayer.get(pid) || []) { if (r.d >= D) break; if (r.x[B.min] >= MIN_MIN) push(st, r.x); } return st.n ? st : null; }
export const posOf = (S, pid) => posGroup(S.names.get(pid)?.pos);
export const before = (list, D) => { if (!D || !list?.length || list.at(-1).d < D) return list || []; let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].d < D) lo = m + 1; else hi = m; } return list.slice(0, lo); };
export const seasonAvg = (rows, s) => mean(rows.map(r => statOf(r.x, s)));
