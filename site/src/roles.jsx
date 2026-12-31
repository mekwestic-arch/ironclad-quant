import { isOut, isQuestionable } from '../../engine/core/espn.mjs';
import { ROLE, isStart, lately, lineup } from '../../engine/core/roles.mjs';
import { S } from './store.js';
import { Icon, Section, openPlayer } from './ui.jsx';
import { plural, teamName } from './fmt.js';
export { ROLE, isStart };
const realOf = (g, t) => { const b = g && S.boxes.get(g.id); if (!b || b.state === 'pre') return null; const side = t === g.home ? 0 : 1, ids = [...b.by.values()].filter(r => r[1] === side && r[2]).map(r => r[0]); return ids.length === 5 ? new Set(ids) : null; }, gameOf = (t) => S.slate?.games.find(x => x.home === t || x.away === t) || null;
let key = [], memo = new Map();
export function teamRoles(t) {
  const k = [S.base, S.slate, S.live?.inj]; if (k.some((x, i) => x !== key[i])) { key = k; memo = new Map(); }
  const g = gameOf(t), real = realOf(g, t), id = t + (real ? [...real].join() : ''); if (memo.has(id)) return memo.get(id);
  const outs = g?.out[t] || (S.live?.inj || []).filter(x => (S.base.players[x.pid]?.t || x.team) === t && isOut(x.status)).map(x => x.pid), here = new Set([...(S.slate?.players.values() || [])].filter(w => w.team === t).map(w => w.pid)), v = { by: lineup(S.base, t, { outs, here, real, said: g?.mn?.p || null }), sure: !!real, outs }; memo.set(id, v); return v;
}
// Someone who is out keeps the role he had.
export function roleOf(pid) { const pl = S.base?.players[pid]; if (!pl) return null; const r = teamRoles(pl.t), k = r.by.get(+pid); if (k) return k; const v = lately(pl); return !v ? null : v.s >= 0.5 ? 'start' : v.m >= 12 ? 'bench' : 'deep'; }

// ---------------------------------------------------------------- how long he should play tonight, worked out by the live job before each tip
export function minsOf(pid) {
  const pl = S.base?.players[pid], g = pl && gameOf(pl.t), m = g?.mn?.p?.[pid]; if (!m || g.out[pl.t]?.includes(+pid)) return null; const box = S.boxes.get(g.id), sc = S.scores.get(g.id), on = !!sc && sc.state !== 'pre', r = on ? box?.by.get(+pid) : null;
  return { v: m[0], n: Math.round(m[0]), lo: m[1], hi: m[2], usual: m[4], d: m[0] - m[4], byOut: m[5] || 0, byBack: m[6] || 0, byGame: m[7] || 0, g, t: pl.t, on, done: on && sc.state === 'post' && !!box?.done, real: r ? r[3] : null };
}
export const change = (d) => { const n = Math.round(Math.abs(d)); return n < 2 ? 'about the same as lately' : `${n} ${d > 0 ? 'more' : 'fewer'} than lately`; };
export const Role = ({ pid, mins = true }) => { const k = roleOf(pid), m = mins ? minsOf(pid) : null, t = !m ? '' : m.on ? (m.real == null ? '' : m.done ? `, played ${m.real} min` : `, ${m.real} min so far`) : m.n >= 8 ? `, ${m.n} min` : ''; return k ? <span class={`role ${isStart(k) ? 'first' : ''}`}>{ROLE[k]}{t}</span> : null; };
export function roleText(pid) {
  const pl = S.base.players[pid], r = teamRoles(pl.t), k = roleOf(pid), n = `Started ${pl.gs} of ${pl.g} ${pl.g === 1 ? 'game' : 'games'} this season`; if (!k) return `${n}.`; if (!r.by.has(+pid)) return `${n}.`;
  if (r.sure) return isStart(k) ? `He started this one. ${n}.` : `He came off the bench in this one. ${n}.`; const m = minsOf(pid), about = m && m.n >= 8 ? ` About ${m.n} minutes, ${change(m.d)}.` : '';
  return `${n}. ${{ start: 'Expected to start.', likely: 'Expected to start, but not certain.', six: 'First man off the bench, by minutes.', bench: 'Comes off the bench.', deep: 'Plays little lately.' }[k]}${about}`;
}
// Why the number isn't his usual one, in his own words: only what moved it by most of a minute.
const names = (l, n = 2) => { const a = l.map(p => S.base.players[p]?.n).filter(Boolean), s = a.slice(0, n); if (a.length > n) s.push(`${a.length - n} more`); return s.length < 2 ? s.join('') : `${s.slice(0, -1).join(', ')} and ${s.at(-1)}`; };
export function minuteReasons(pid, m = minsOf(pid)) {
  if (!m) return []; const out = (m.g.mn.out?.[m.t] || []).filter(p => p !== +pid), back = (m.g.mn.back?.[m.t] || []).filter(p => p !== +pid), l = [], amt = (v) => { const n = Math.max(1, Math.round(Math.abs(v))); return v > 0 ? `That gives him about ${plural(n, 'more minute')}.` : `That takes about ${plural(n, 'minute')} from him.`; };
  if (out.length && Math.abs(m.byOut) >= 0.7) l.push({ s: Math.sign(m.byOut), t: `${names(out)} ${out.length > 1 ? 'are' : 'is'} out. ${amt(m.byOut)}` });
  if (back.length && Math.abs(m.byBack) >= 0.7) l.push({ s: Math.sign(m.byBack), t: `${names(back)} ${back.length > 1 ? 'are' : 'is'} back. ${amt(m.byBack)}` });
  if (Math.abs(m.byGame) >= 0.7) l.push({ s: Math.sign(m.byGame), t: `A lopsided game is expected. ${amt(m.byGame)}` });
  const pl = S.base.players[pid], games = S.base.teams[pl.t].form || [], last = pl.log?.[0]?.[0], missed = last ? games.filter(q => q[0] > last).length : 0; if (missed >= 2) l.push({ s: m.d < -1 ? -1 : 0, t: `He missed the last ${plural(missed, 'game')}. Players often come back to fewer minutes.` }); return l;
}
// The strip: 0 to 48 minutes. Shaded: where he lands eight nights in ten. Marks: his last games. The pin: tonight.
export function MinStrip({ m, log }) {
  const x = (v) => `${Math.max(0, Math.min(100, 100 * v / 48))}%`, last = (log || []).map(r => r[3]); return <div class="strip" role="img" aria-label={`Expected ${m.n} minutes, most nights ${m.lo} to ${m.hi}. His last ${last.length} games: ${last.join(', ')}.`}><i class="strip-band" style={{ left: x(m.lo), width: `${100 * (m.hi - m.lo) / 48}%` }} />{last.map((v, i) => <i key={i} class="strip-dot" style={{ left: x(v) }} />)}<b style={{ left: x(m.v) }} />{[0, 12, 24, 36, 48].map(v => <span key={v} style={{ left: x(v) }} class={v === 0 ? 'l' : v === 48 ? 'r' : ''}>{v}</span>)}</div>;
}
export function Minutes({ pid, pl }) {
  const m = minsOf(pid); if (!m || m.n < 5) return null; const why = minuteReasons(pid, m), sit = Object.entries(m.g.mn.sit || {}).filter(([q, w]) => +q !== +pid && w[pid] != null && isQuestionable(S.slate.inj.get(+q)?.status)).map(([q, w]) => ({ q: +q, v: w[pid] }));
  return <Section title={m.on ? 'Minutes' : 'Minutes tonight'}><p class="lead"><strong>{m.n}</strong> expected{!m.on && isQuestionable(S.slate.inj.get(+pid)?.status) ? ' if he plays' : ''}, {change(m.d)}{Math.abs(m.d) >= 1.5 ? ` (${m.usual.toFixed(0)})` : ''}.{m.real != null ? <> {m.done ? 'He played ' : 'So far '}<strong>{m.real}</strong>.</> : null}</p><MinStrip m={m} log={pl.log} />
    {why.length > 0 && <ul class="why">{why.map((r, i) => <li key={i} class={r.s > 0 ? 'up' : r.s < 0 ? 'down' : ''}><Icon n={r.s > 0 ? 'up' : r.s < 0 ? 'down' : 'flat'} size={15} w={2.2} /><span>{r.t}</span></li>)}</ul>}
    {!m.on && sit.map(x => <p key={x.q}>If <button class="link" onClick={() => openPlayer(x.q)}>{S.base.players[x.q].n}</button> sits: about <strong>{Math.round(x.v)}</strong>.</p>)}
    <p class="note">Shaded: where he lands about 8 nights in 10, {m.lo} to {m.hi}. Small marks: his last {pl.log.length === 1 ? 'game' : `${pl.log.length} games`}.</p></Section>;
}
export { teamName };
