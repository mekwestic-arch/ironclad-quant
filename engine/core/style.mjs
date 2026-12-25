// "Players like him": how have players who play the way he does done against this defense, next to their own usual?
// Tested on the full 2025-26 season first, then on this one (Project doc "beating_the_book_research").
import { statOf } from './espn.mjs';
import { mean } from './util.mjs';
import { before } from './season.mjs';

const BW = 0.5, SHRINK = 12; export const STYLE_MIN_OBS = 300;
const res = (r, s) => (statOf(r.x, s) - r.u[s]) / Math.sqrt(Math.max(r.u[s], s === 'PTS' ? 4 : 1.5));
// Everything the comparison needs, as of date D.
export function styleModel(S, D = null, stats = ['PTS', 'REB', 'AST']) {
  const obs = before(S.rows, D).filter(r => r.sh && r.u); if (obs.length < STYLE_MIN_OBS) return null;
  const K = obs[0].sh.length, mu = [], sd = []; for (let k = 0; k < K; k++) { let m = 0; for (const o of obs) m += o.sh[k]; m /= obs.length; let v = 0; for (const o of obs) v += (o.sh[k] - m) ** 2; mu[k] = m; sd[k] = Math.sqrt(v / obs.length) || 1; }
  const z = (sh) => Float64Array.from(sh, (v, k) => (v - mu[k]) / sd[k]), base = Object.fromEntries(stats.map(s => [s, mean(obs.map(o => res(o, s)))])), byOpp = new Map();
  obs.forEach(o => { const e = { pid: o.pid, d: o.d, z: z(o.sh), r: stats.map(s => res(o, s) - base[s]), row: o }; const a = byOpp.get(o.o); if (a) a.push(e); else byOpp.set(o.o, [e]); });
  return { z, stats, byOpp, K };
}
const dist = (a, b, K) => { let s = 0; for (let k = 0; k < K; k++) { const d = a[k] - b[k]; s += d * d; } return s / K; };
// -> { PTS: score, ... } in units of sqrt(his usual); positive = players like him beat their usual against this team
export function styleScore(M, pid, sh, team) {
  const list = M.byOpp.get(team) || [], zz = M.z(sh), acc = new Array(M.stats.length).fill(0); let sw = 0;
  for (const o of list) { if (o.pid === pid) continue; const w = Math.exp(-dist(o.z, zz, M.K) / BW); sw += w; for (let i = 0; i < acc.length; i++) acc[i] += w * o.r[i]; }
  return Object.fromEntries(M.stats.map((s, i) => [s, acc[i] / (sw + SHRINK)]));
}
// The closest matches who already faced this team (latest meeting each). Chosen by how alike they play, never by how they did.
export function similarFaced(M, pid, sh, team, n = 4) {
  const zz = M.z(sh), best = new Map();
  for (const o of M.byOpp.get(team) || []) { if (o.pid === pid) continue; const d = dist(o.z, zz, M.K), h = best.get(o.pid); if (!h || o.d > h.d) best.set(o.pid, { d: o.d, far: d, row: o.row }); }
  return [...best.values()].filter(o => o.far < 0.6).sort((a, b) => a.far - b.far).slice(0, n).map(o => o.row);
}
