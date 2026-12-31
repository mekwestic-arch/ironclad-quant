import { useState } from 'preact/hooks';
import { luckOf } from '../../engine/core/rate.mjs';
import { against, logOf, nextMatch, standing } from './data.js';
import { S } from './store.js';
import { Btn, Chip, Flag, Fold, Rank, Ruler, Section, Sheet, Surf, openMatch, openPlayer } from './ui.jsx';
import { Duel } from './charts.jsx';
import { SURFACE, onSurf, height, hisOf, lastName, ordinal, pc, plural, seed, when } from './fmt.js';

export const ageOf = (p) => (p.b != null ? Math.floor((Date.now() - p.b) / (365.25 * 864e5)) : null);
export const luckNow = (p) => luckOf(p, Date.now() / 864e5);
export function PlayerSheet({ id }) {
  const p = S.base?.players[id], [sf, setSf] = useState(null); if (!p) return <Sheet title="Player"><p class="note">This player isn't in the site's data yet. Everybody who plays tour matches gets added the night after.</p></Sheet>;
  const nx = nextMatch(id), h = hisOf(id[0]), age = ageOf(p), l = luckNow(p), cur = sf || nx?.m.sf || Object.entries(p.sf || {}).sort((a, b) => b[1][0] + b[1][1] - a[1][0] - a[1][1])[0]?.[0] || 'H', bits = [seed(p) ? `Ranked ${p.rk}` : 'Outside the top 150', age ? `${age} years old` : '', p.h === 'L' ? 'left-handed' : '', p.ht ? height(p.ht) : ''].filter(Boolean).join(', '), day = Date.now() / 864e5;
  return <Sheet title={p.n} head={<div class="sheet-head"><Flag c={p.c} size={52} /><div><h2>{p.n}</h2><p>{bits}</p>{nx && <p>Next: <button class="link" onClick={() => openMatch(nx.id)}>{nx.foe.n}</button>, {when(nx.m)}</p>}</div></div>}>
    {p.lr && day - p.lr <= 30 && <p class="banner warn"><strong>Stopped injured {Math.max(1, Math.round(day - p.lr))} days ago.</strong> {h.He} left a match before the end.</p>}
    {p.last && day - p.last > 21 && <p class="banner"><strong>No match in {Math.round(day - p.last)} days.</strong> Players coming back after three weeks or more win a little less than their prices say.</p>}
    {p.S != null && <Level id={id} p={p} sf={cur} pick={setSf} />}
    {l != null && Math.abs(l) >= .03 && <Section title={l < 0 ? 'Better than the results' : 'Luckier than the points'}><p class="lead">{l < 0 ? `Lately ${h.he} has won enough points to deserve about ${Math.abs(100 * l).toFixed(0)} more wins in every 100 matches than ${h.he} got. That tends to even out, and prices are slow to see it.` : `Lately ${h.he} has won about ${(100 * l).toFixed(0)} more matches in every 100 than ${h.his} points deserved. That tends to even out the other way.`}</p></Section>}
    <Section title="Last 12 months" note={p.wl ? `${plural(p.wl[0], 'win')} and ${plural(p.wl[1], 'loss', 'losses')} in tour${id[0] === 'm' ? ', qualifying and Challenger' : ''} matches.` : null}><Numbers ids={[id]} /></Section>
    {p.sf && <Surfaces p={p} id={id} />}
    <RecentMatches pid={id} name={p.n} all />
  </Sheet>;
}
function Level({ id, p, sf, pick }) {
  const a = against(id, sf), h = hisOf(id[0]), all = standing(id, sf), sv = standing(id, sf, 'serve'), rt = standing(id, sf, 'ret'); if (!a) return null;
  return <Section title="How good, on which surface"><div class="chips tight in">{['H', 'I', 'C', 'G'].map(k => <Chip key={k} on={k === sf} onClick={() => pick(k)}>{SURFACE[k]}</Chip>)}</div>
    <div class="big-rank"><span class="rank mid">{all >= 100 ? 'Outside the top 100' : `${ordinal(all)} of the top 100`} on {onSurf(sf)}</span><Ruler r={all} best /><div class="ends"><span>Best</span><span>100th</span></div></div>
    <p class="lead">{h.He} would beat a middling top-100 player <strong>{pc(a.win)}</strong> of the time here. {sv != null && rt != null ? `The serve is ${ordinal(sv)}, the return ${ordinal(rt)}.` : ''}</p>
    <Duel rows={[{ t: 'Points won on serve', v: a.sv, avg: a.sv0, lo: .4, hi: .8, note: 'against a middling top-100 player' }, { t: 'Points won on return', v: a.rt, avg: 1 - a.sv0, lo: .2, hi: .6, note: 'against the same player' }]} /></Section>;
}
const ROWS = [['First serves in', 'sv', 1], ['Points won, first serve', 'sv', 2], ['Points won, second serve', 'sv', 3], ['Aces a match', 'sv', 4, 1], ['Double faults a match', 'sv', 5, 1], ['Service games held', 'sv', 6], ['Break points saved', 'sv', 7], ['Return points won', 'rt', 0], ['Games broken', 'rt', 3], ['Break points won', 'rt', 4]];
export function Numbers({ ids }) {
  const ps = ids.map(id => S.base?.players[id]); if (!ps.some(p => p?.sv)) return <p class="note">Not enough matches with full stats.</p>; const low = new Set(['Double faults a match']);
  return <table class="data numbers"><thead>{ids.length > 1 && <tr><th scope="col" /><th scope="col">{ps[0] ? lastName(ps[0].n) : ''}</th><th scope="col">{ps[1] ? lastName(ps[1].n) : ''}</th></tr>}</thead><tbody>{ROWS.map(([t, k, i, plain]) => { const v = ps.map(p => p?.[k]?.[i] ?? null), best = v.length > 1 && v[0] != null && v[1] != null && v[0] !== v[1] ? ((v[0] > v[1]) !== low.has(t) ? 0 : 1) : -1; return <tr key={t}><td class="wrap">{t}</td>{v.map((x, j) => <td key={j} class={best === j ? 'best' : ''}>{x == null ? '' : plain ? x.toFixed(1) : `${x.toFixed(0)}%`}</td>)}</tr>; })}</tbody></table>;
}
function Surfaces({ p, id }) { return <Section title="By surface"><table class="data"><thead><tr><th scope="col">Surface</th><th scope="col">Won</th><th scope="col">Serve</th><th scope="col">Return</th><th scope="col">Place</th></tr></thead><tbody>{['H', 'I', 'C', 'G'].filter(k => p.sf[k]).map(k => { const [w, l, s, r] = p.sf[k]; return <tr key={k}><td><Surf sf={k}>{SURFACE[k]}</Surf></td><td>{w} of {w + l}</td><td>{s != null ? `${s.toFixed(0)}%` : ''}</td><td>{r != null ? `${r.toFixed(0)}%` : ''}</td><td>{(q => (q == null ? '' : q >= 100 ? '100+' : ordinal(q)))(standing(id, k))}</td></tr>; })}</tbody></table><p class="note">Serve and return: points won. Place: where {hisOf(id[0]).he} would stand among the top 100 on that surface, adjusted for opponents.</p></Section>; }
export function RecentMatches({ pid, name, all = false }) {
  const log = pid ? logOf(pid) : [], [more, setMore] = useState(false); if (log === null) return <Section title="Last matches"><p class="note">Loading.</p></Section>; if (log === undefined) return <Section title="Last matches"><p class="note">These didn't load. They will be tried again when you open the page.</p></Section>; const l = [...log].reverse(), show = l.slice(0, more ? 12 : all ? 10 : 6); if (!l.length) return null; const w = l.slice(0, 10).filter(x => x[7]).length, n = Math.min(10, l.length);
  return <Section title={all ? 'Last matches' : `${lastName(name)}'s last matches`} note={`Won ${w} of the last ${n}.`}><ul class="form long">{show.map(([t, ev, lv, sf, , opp, on, won, score, min], i) => <li key={i}><span>{new Date(t * 6e4).toLocaleDateString([], { month: 'short', day: 'numeric' })}</span><span>{S.base.players[opp] ? <button class="link plain" onClick={() => openPlayer(opp)}>{S.base.players[opp].n}</button> : on}</span><strong class={won ? 'soft' : 'tough'}>{won ? 'Won' : 'Lost'}</strong><em>{score}{min ? (min < 60 ? `, ${min} min` : `, ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`) : ''}{score ? (score.endsWith('.') && !min ? ' ' : '. ') : ''}{ev.split(' - ')[0].replace(/ Challenger$/, lv === 1 ? ' Challenger' : '')}, {SURFACE[sf].toLowerCase()}</em></li>)}</ul>{l.length > show.length && <Btn kind="text" onClick={() => setMore(true)}>Show {plural(l.length - show.length, 'more match', 'more matches')}</Btn>}</Section>;
}
void Fold; void Rank;
