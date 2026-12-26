import { isOut } from '../../engine/core/espn.mjs';
import { ROLE, isStart, lately, lineup } from '../../engine/core/roles.mjs';
import { S } from './store.js';
export { ROLE, isStart };
const realOf = (g, t) => { const b = g && S.boxes.get(g.id); if (!b || b.state === 'pre') return null; const side = t === g.home ? 0 : 1, ids = [...b.by.values()].filter(r => r[1] === side && r[2]).map(r => r[0]); return ids.length === 5 ? new Set(ids) : null; };
let key = [], memo = new Map();
export function teamRoles(t) {
  const k = [S.base, S.slate, S.live?.inj]; if (k.some((x, i) => x !== key[i])) { key = k; memo = new Map(); }
  const g = S.slate?.games.find(x => x.home === t || x.away === t) || null, real = realOf(g, t), id = t + (real ? [...real].join() : ''); if (memo.has(id)) return memo.get(id);
  const outs = g?.out[t] || (S.live?.inj || []).filter(x => (S.base.players[x.pid]?.t || x.team) === t && isOut(x.status)).map(x => x.pid), here = new Set([...(S.slate?.players.values() || [])].filter(w => w.team === t).map(w => w.pid)), v = { by: lineup(S.base, t, { outs, here, real }), sure: !!real, outs }; memo.set(id, v); return v;
}
// Someone who is out keeps the role he had.
export function roleOf(pid) { const pl = S.base?.players[pid]; if (!pl) return null; const r = teamRoles(pl.t), k = r.by.get(+pid); if (k) return k; const v = lately(pl); return !v ? null : v.s >= 0.5 ? 'start' : v.m >= 12 ? 'bench' : 'deep'; }
export const Role = ({ pid }) => { const k = roleOf(pid); return k ? <span class={`role ${isStart(k) ? 'first' : ''}`}>{ROLE[k]}</span> : null; };
export function roleText(pid) {
  const pl = S.base.players[pid], r = teamRoles(pl.t), k = roleOf(pid), n = `Started ${pl.gs} of ${pl.g} ${pl.g === 1 ? 'game' : 'games'} this season`; if (!k) return `${n}.`; if (!r.by.has(+pid)) return `${n}.`;
  if (r.sure) return isStart(k) ? `He started this one. ${n}.` : `He came off the bench in this one. ${n}.`;
  return `${n}. ${{ start: 'Expected to start.', likely: 'Expected to start, but not certain.', six: 'First man off the bench, by minutes.', bench: 'Comes off the bench.', deep: 'Plays little lately.' }[k]}`;
}
