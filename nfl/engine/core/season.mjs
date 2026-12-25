// All the finished games, indexed so that any past week can be rebuilt with only what was known before it.
import { B, O, statOf } from './box.mjs';
import { seasonOf } from './util.mjs';

// How far back "what he usually gets" looks: half as much weight every H games, and last season's games count C times as much.
export const MEMORY = { PASS: [5, .4], PTD: [12, .8], CMP: [5, .4], ATT: [5, .4], INT: [12, .8], RUSH: [5, .4], CAR: [3.5, .4], RECY: [10, .5], REC: [8, .4], TGT: [6, .4], TD: [14, .8], LREC: [12, .5], LRSH: [12, .5], KP: [12, .8], SNAP: [3, .4] };
export const USUAL = Object.keys(MEMORY);
const val = (x, k) => (k === 'TGT' ? x[B.tgt] : k === 'SNAP' ? x[B.snap] : statOf(x, k));

// files: [{ wk, games, names }] in any order; rosters: { teams: { KC: [[pid, name, num, pos, htIn, wt, age], ...] } }
export function indexSeason(files, rosters = null) {
  const names = new Map(), games = files.flatMap(f => { Object.entries(f.names || {}).forEach(([id, n]) => names.set(+id, { name: n[0], pos: n[1], num: n[2], ht: n[3], wt: n[4], born: n[5] })); return f.games; }).sort((a, b) => a.d.localeCompare(b.d) || a.start.localeCompare(b.start) || a.id - b.id), byTeam = new Map(), byPlayer = new Map(), rosterOf = new Map();
  Object.entries(rosters?.teams || {}).forEach(([t, l]) => l.forEach(([pid, name, num, pos, ht, wt, age]) => { rosterOf.set(pid, t); const old = names.get(pid); names.set(pid, { ...old, name: name || old?.name, pos: old?.pos || pos, num: num || old?.num || '', ht: ht || old?.ht, wt: wt || old?.wt, age }); }));
  const put = (m, k, v) => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); };
  games.forEach(g => {
    [0, 1].forEach(s => put(byTeam, s ? g.away : g.home, { gid: g.id, wk: g.wk, d: g.d, o: s ? g.home : g.away, h: !s, side: s, pf: g.score[s], pa: g.score[1 - s], off: g.off?.[s] || null, def: g.off?.[1 - s] || null, fav: g.spread == null ? 0 : s ? g.spread : -g.spread, total: g.total, roof: g.roof, wind: g.wind, game: g }));
    g.box.forEach(x => put(byPlayer, x[B.pid], { gid: g.id, wk: g.wk, d: g.d, t: x[B.side] ? g.away : g.home, o: x[B.side] ? g.home : g.away, h: !x[B.side], side: x[B.side], x, z: g.z?.[x[B.pid]] || null, qz: g.qz?.[x[B.pid]] || null, dir: g.dir?.[x[B.pid]] || null, m: g.score[x[B.side]] - g.score[1 - x[B.side]], game: g }));
  });
  const dec = Object.fromEntries(USUAL.map(k => [k, 0.5 ** (1 / MEMORY[k][0])]));
  byPlayer.forEach(rows => { let st = null; rows.forEach(r => { const y = seasonOf(r.d); if (st) st = carry(st, y); r.u = st ? usualOf(st) : null; r.n = st ? st.n : null; const n = st ? { y, n: { ...st.n }, s: { ...st.s } } : { y, n: Object.fromEntries(USUAL.map(k => [k, 0])), s: Object.fromEntries(USUAL.map(k => [k, 0])) }; USUAL.forEach(k => { n.n[k] = n.n[k] * dec[k] + 1; n.s[k] = n.s[k] * dec[k] + val(r.x, k); }); r.after = st = n; }); });
  return { games, names, byTeam, byPlayer, rosterOf, through: games.at(-1)?.d || '', eff: new Map() };
}
function carry(st, y) { if (st.y === y) return st; const f = (k) => MEMORY[k][1] ** (y - st.y); return { y, n: Object.fromEntries(USUAL.map(k => [k, st.n[k] * f(k)])), s: Object.fromEntries(USUAL.map(k => [k, st.s[k] * f(k)])) }; }
export const usualOf = (st) => Object.fromEntries(USUAL.map(k => [k, st.n[k] > 0 ? st.s[k] / st.n[k] : 0]));
// Rows of a sorted list from before day D (D null = everything).
export function before(list, D) { if (!list) return []; if (!D) return list; let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].d < D) lo = m + 1; else hi = m; } return list.slice(0, lo); }
// What he usually gets, as of day D -> { u, n } or null
export function stateAt(S, pid, D) { const r = before(S.byPlayer.get(pid), D).at(-1); if (!r) return null; const st = carry(r.after, seasonOf(D || r.d)); return { u: usualOf(st), n: st.n }; }
void O;
