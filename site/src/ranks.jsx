import { SRV } from '../../engine/core/tuned.mjs';
import { returnOn, serveOn } from '../../engine/core/matchup.mjs';
import { SF } from '../../engine/core/util.mjs';
import { against, isOver, nextMatch, standing, yard } from './data.js';
import { S, view } from './store.js';
import { Chip, Empty, Flag, Rank, Seg, openMatch, openPlayer } from './ui.jsx';
import { Fresh, Top } from './today.jsx';
import { SURFACE, pc, when } from './fmt.js';

const PART = [['all', 'Overall'], ['serve', 'Serve'], ['ret', 'Return']];
const ABOUT = { all: 'The number is how often a player would beat a middling top-100 player on this surface.', serve: 'The number is the share of points won on serve against an average returner.', ret: 'The number is the share of points won on return against an average server.' };
export const mainSurface = () => { const c = {}; (S.slate?.matches || []).filter(m => !isOver(m) && m.lv >= 2).forEach(m => { c[m.sf] = (c[m.sf] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || 'H'; };
export function cell(id, sf, part) { const p = S.base.players[id], sex = id[0], s = SF[sf], mu = SRV[sex].mu[s], y = yard(sex, s), m = (l) => l[l.length >> 1] || 0; if (part === 'all') return against(id, sf)?.win ?? null; return part === 'serve' ? mu + serveOn(p, s) - m(y.ret) : 1 - (mu + m(y.serve) - returnOn(p, s)); }
export function Ranks() {
  const v = S.view, base = S.base; if (!base) return <><Top title="Ranks" /><Empty title="Loading" /></>; const sex = v.rkSex, sf = v.rkSf || mainSurface(), part = v.rkPart, soon = [...new Set((S.slate?.sides || []).filter(s => s.pid && s.m.sex === sex && !isOver(s.m) && s.m.sf === sf && s.m.lv >= 2 && base.players[s.pid]?.S != null).map(s => s.pid))], only = soon.length > 1 && !v.rkAll, ids = only ? soon : Object.entries(base.players).filter(([id, p]) => id[0] === sex && p.rk && p.rk <= 100 && p.S != null).map(([id]) => id), list = ids.map(id => ({ id, p: base.players[id], r: standing(id, sf, part), x: cell(id, sf, part) })).sort((a, b) => b.r - a.r || a.x - b.x), avg = part === 'all' ? .5 : (() => { const l = ids.map(id => cell(id, sf, part)); return l.reduce((a, b) => a + b, 0) / l.length; })(), max = Math.max(.02, ...list.map(q => Math.abs(q.x - avg)));
  return <><Top title="Ranks" sub="Easiest to beat first." right={<Fresh />} />
    <div class="filters"><Seg items={[['m', 'Men'], ['w', 'Women']]} value={sex} onPick={(rkSex) => view({ rkSex })} label="Tour" /><div class="chips" role="group" aria-label="Surface">{['H', 'I', 'C', 'G'].map(k => <Chip key={k} on={k === sf} onClick={() => view({ rkSf: k })}>{SURFACE[k]}</Chip>)}</div><div class="chips" role="group" aria-label="Part of the game">{PART.map(([k, t]) => <Chip key={k} on={k === part} onClick={() => view({ rkPart: k })}>{t}</Chip>)}{soon.length > 1 && <><span class="split" /><Chip on={!v.rkAll} onClick={() => view({ rkAll: false })}>Still to play</Chip><Chip on={v.rkAll} onClick={() => view({ rkAll: true })}>Top 100</Chip></>}</div></div>
    <div class="group">{list.map(({ id, p, r, x }) => { const nx = nextMatch(id); return <div class="row def-row" key={id}><button class="row-main" onClick={() => openPlayer(id)}><Flag c={p.c} /><span class="row-text"><strong>{p.n}{p.rk ? <span class="seed">{p.rk}</span> : null}</strong><span class="pm"><i class={x >= avg ? 'tough' : 'soft'} style={{ width: `${Math.min(50, 50 * Math.abs(x - avg) / max)}%`, [x >= avg ? 'left' : 'right']: '50%' }} /></span></span><span class="row-side"><strong>{pc(x)}</strong><Rank r={r} /></span></button>{nx && <p class="faces">Plays <button class="link" onClick={() => openMatch(`${nx.m.id}.${1 - nx.i}`)}>{nx.foe.n}</button>, {when(nx.m)}</p>}</div>; })}</div>
    <p class="note">{ABOUT[part]} Adjusted for opponents and surface. 100th is the easiest, 1st the hardest. The bar shows the distance from {part === 'all' ? 'an even match' : 'the average here'}.</p></>;
}
