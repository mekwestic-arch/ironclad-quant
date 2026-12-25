// The Idea Lab: ideas judged only on games played after they were written down, and tonight's plays at the price Novig is really asking.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { openLab } from '../../engine/core/lab.mjs';
import { IDEAS, PASS_Z, trial, trialWords } from '../../engine/core/trial.mjs';
import { LADDER_MIN } from '../../engine/core/slate.mjs';
import { judge } from '../../engine/core/price.mjs';
import { novigAt } from '../../engine/core/novig.mjs';
import { lazy, minutesOld } from './data.js';
import { S, toast } from './store.js';
import { save } from './user.js';
import { AddBtn, Empty, Fold, Rank, Section, Seg, legFrom, openPlayer } from './ui.jsx';
import { Top, fitsMap, fitsOf, isOn } from './tonight.jsx';
import { Practice, PracticeAll } from './practice.jsx';
import { Idea } from './record.jsx';
import { ago, legShort, pc, plural, shortDate, signed } from './fmt.js';

const STATE = { open: ['On trial', ''], passed: ['Passed', 'soft'], failed: ['Failed', 'tough'], unpaid: ['Half passed', 'amber'] };
function Trial({ x, r, mine }) {
  const [word, tone] = STATE[r.state], { past: p, now: n } = r, row = (name, t) => <tr><td>{name}</td><td>{t.n.toLocaleString()}</td><td>{t.n ? pc(t.hits / t.n, 1) : ''}</td><td>{t.n ? pc(t.exp / t.n, 1) : ''}</td><td class={t.n && Math.abs(t.gap) > t.luck ? (t.gap > 0 ? 'soft' : 'tough') : ''}>{t.n ? signed(t.gap) : ''}</td></tr>;
  const drop = () => { const all = S.user.trials; save({ trials: all.filter(q => q.id !== x.id) }); toast('Removed.', () => save({ trials: all })); };
  return <article class="card trial"><header><h3>{x.t}</h3><strong class={`state ${tone}`}>{word}</strong></header>
    <div class={`prog ${r.state === 'passed' ? 'hit' : r.state === 'failed' ? 'miss' : ''}`}><div class="prog-bar"><i style={{ width: `${Math.min(100, 100 * n.n / r.need)}%` }} /></div><span>{trialWords(r)}</span></div>
    <table class="data"><thead><tr><th scope="col">Games</th><th scope="col">Plays</th><th scope="col">Hit</th><th scope="col">Implied</th><th scope="col">Gap</th></tr></thead><tbody>{row(`Up to ${shortDate(x.day)}`, p)}{row('Since then', n)}</tbody></table>
    {n.nov.n > 0 && <p class="note">At Novig's real price: {n.nov.hits} of {n.nov.n} hit, needing {pc(n.nov.cost / n.nov.n, 1)}. {signed(n.nov.units)} units.</p>}
    <Fits id={x.id} />{mine && <button class="link" onClick={drop}>Remove this idea</button>}</article>;
}
// Tonight's plays that belong to this idea: the link back to the Tonight page.
function Fits({ id }) { const m = S.slate ? fitsMap() : null, l = m ? S.slate.plays.filter(p => p.big && upNext(p) && m.get(p.id)?.includes(id)).sort((a, b) => b.rank - a.rank || b.line - a.line) : [], [all, setAll] = useState(false); if (!l.length) return <p class="note">Nothing tonight fits.</p>; return <><p class="note">Tonight ({l.length})</p><div class="chips wrap">{(all ? l : l.slice(0, 4)).map(p => <button class="chip" key={p.id} onClick={() => openPlayer(`${p.pid}.${p.s}`)}>{S.slate.players.get(p.pid).pl.n} {legShort({ s: p.s, k: p.k })}</button>)}{!all && l.length > 4 && <button class="chip" onClick={() => setAll(true)}>{l.length - 4} more</button>}</div><PracticeAll plays={l} /></>; }
function Trials() {
  useEffect(() => { lazy('lab'); }, []); const mine = S.user?.trials || [], L = useMemo(() => (S.lab ? openLab(S.lab) : null), [S.lab]), all = useMemo(() => (L ? [...mine.map(x => ({ x, mine: true })), ...IDEAS.map(x => ({ x }))].map(q => ({ ...q, r: trial(L, q.x) })) : null), [L, mine]);
  return <Section title="Ideas on trial" note="Games already played can only suggest an idea. The verdict comes from games after it was written down.">{all ? <div class="cards two">{all.map(q => <Trial key={q.x.id} {...q} />)}</div> : <Empty title="Loading the season" />}
    <div class="group folds"><Fold title="How an idea passes"><p>It needs its full number of plays, set before the first one. Then it has to beat what the prices implied by {PASS_Z} times normal luck, and make money at the price Novig asked just before tip.</p><p>The verdict is made once. Checking every night and stopping on a good one would let lucky ideas through.</p><p>With this many ideas running, the usual “95% sure” isn't enough, because one would pass by luck about 1 time in 7. This bar cuts that to about 1 in 23.</p><p>Gap is hits per 100 plays above or below what the prices implied. It turns green or red only when it's bigger than normal luck.</p></Fold></div></Section>;
}

const upNext = (p) => !isOn(S.slate.players.get(p.pid).game);
export function novigPlays() { return (S.slate?.plays || []).filter(p => p.kind && p.big && upNext(p)).flatMap(p => p.rungs.map(r => { const w = S.slate.players.get(p.pid), q = r.p >= 0.15 && r.k >= (LADDER_MIN[p.s] ?? 1) ? novigAt(w.game.nov, p.pid, p.s, r.k) : null; return q ? { p, r, w, q, j: judge(q.cost, r) } : null; }).filter(Boolean)); }
function Tonight() {
  const [soft, setSoft] = useState('soft'), at = S.live?.games.map(g => g.novAt).filter(Boolean).sort().at(-1), every = novigPlays(), pool = soft === 'soft' ? every.filter(x => x.p.rank >= 24) : every, seen = new Set(), rows = [...pool].sort((a, b) => (b.j.gap - b.j.need) - (a.j.gap - a.j.need) || a.p.id.localeCompare(b.p.id)).filter(x => !seen.has(x.p.id) && seen.add(x.p.id)), good = rows.filter(x => x.j.good), show = good.length ? good.slice(0, 12) : rows.slice(0, 5);
  if (!every.length) return <Section title="Cheapest on Novig"><Empty title="No Novig prices right now">They show up here when Novig has your kinds of plays for sale before a game.</Empty></Section>;
  return <Section title="Cheapest on Novig" note={`Your kinds of plays, at what Novig is asking, fee included. Read ${ago(minutesOld(at))}, so check the app before you buy.`}><Seg items={[['soft', 'Soft matchups'], ['all', 'All matchups']]} value={soft} onPick={setSoft} label="Which matchups" small />
    {!rows.length ? <Empty title="No soft matchups for sale" /> : <>{!good.length && <p class="verdict">Nothing is cheap enough right now. These are the closest.</p>}<div class="group">{show.map(({ p, r, w, q, j }) => <div class="row nov" key={p.id}><button class="row-main" onClick={() => openPlayer(`${p.pid}.${p.s}`)}><span class="row-text"><strong><span class="pos">{w.pl.p}</span> {w.pl.n}</strong><span>{legShort({ s: p.s, k: r.k })} · <Rank rk={p.rank} /> · {(fitsOf(p) || []).length && r.k === p.k ? 'on trial' : `${q.share}% of the money wants it`}</span></span><span class="row-side"><strong class={j.good ? 'soft' : ''}>{q.cost.toFixed(1)}¢</strong><span>worth {Math.max(0, r.max)}¢</span></span></button><AddBtn leg={legFrom(p, r)} /></div>)}</div></>}
    <p class="note">Worth is the most to pay: a little under the real chance. {plural(every.filter(x => x.j.good).length, 'price')} of {every.length} on the board {every.filter(x => x.j.good).length === 1 ? 'is' : 'are'} at or under it.</p></Section>;
}
export function Ideas() { return <><Top title="Idea Lab" sub="Tonight picks the plays. This page finds out which kinds of picks are worth real money." /><Practice /><Trials /><Tonight /><Idea /></>; }
