// The Idea Lab: ideas judged only on games played after they were written down, and tonight's plays at the price Novig is really asking.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { openLab } from '../../engine/core/lab.mjs';
import { IDEAS, PASS_Z, trial, trialWords } from '../../engine/core/trial.mjs';
import { EARLY } from '../../engine/core/early.mjs';
import { BEFORE, RULE } from '../../engine/core/handover.mjs';
import { LADDER_MIN } from '../../engine/core/slate.mjs';
import { judge } from '../../engine/core/price.mjs';
import { novigAt } from '../../engine/core/novig.mjs';
import { lazy, minutesOld, novigReadAt } from './data.js';
import { S, toast } from './store.js';
import { save } from './user.js';
import { AddBtn, Empty, Fold, Rank, Section, Seg, legFrom, openPlayer } from './ui.jsx';
import { Top, fitsMap, isOn, offLists, onTrial } from './tonight.jsx';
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
    {r.state !== 'failed' && <Fits id={x.id} />}{mine && <button class="link" onClick={drop}>Remove this idea</button>}</article>;
}
// Tonight's plays that belong to this idea: the link back to the Tonight page.
function Fits({ id }) { const m = S.slate ? fitsMap() : null, l = m ? S.slate.plays.filter(p => p.big && upNext(p) && m.get(p.id)?.includes(id)).sort((a, b) => b.rank - a.rank || b.line - a.line) : [], [all, setAll] = useState(false); if (!l.length) return <p class="note">Nothing tonight fits.</p>; return <><p class="note">Tonight ({l.length})</p><div class="chips wrap">{(all ? l : l.slice(0, 4)).map(p => <button class="chip" key={p.id} onClick={() => openPlayer(`${p.pid}.${p.s}`)}>{S.slate.players.get(p.pid).pl.n} {legShort({ s: p.s, k: p.k })}</button>)}{!all && l.length > 4 && <button class="chip" onClick={() => setAll(true)}>{l.length - 4} more</button>}</div><PracticeAll plays={l} /></>; }
function Trials() {
  useEffect(() => { lazy('lab'); }, []); const mine = S.user?.trials || [], L = useMemo(() => (S.lab ? openLab(S.lab) : null), [S.lab]), all = useMemo(() => (L ? [...mine.map(x => ({ x, mine: true })), ...IDEAS.map(x => ({ x }))].map(q => ({ ...q, r: trial(L, q.x) })) : null), [L, mine]);
  return <Section title="Ideas on trial" note="Games already played can only suggest an idea. The verdict comes from games after it was written down.">{all ? <div class="cards two">{all.map(q => <Trial key={q.x.id} {...q} />)}</div> : <Empty title="Loading the season" />}
    <div class="group folds"><Fold title="How an idea passes"><p>It needs its full number of plays, set before the first one. Then it has to beat what the prices implied by {PASS_Z} times normal luck, and make money at the price Novig asked just before tip.</p><p>The verdict is made once. Checking every night and stopping on a good one would let lucky ideas through.</p><p>With this many ideas running, the usual “95% sure” isn't enough, because one would pass by luck about 1 time in 6. This bar cuts that to about 1 in 20.</p><p>Gap is hits per 100 plays above or below what the prices implied. It turns green or red only when it's bigger than normal luck.</p></Fold></div></Section>;
}

// Overs bought hours before tip, when the trained version is well above the line. On trial at Novig's real price.
export function Early() {
  useEffect(() => { lazy('record'); }, []); const r = S.record?.early, list = Object.entries(S.live?.early || {}).map(([key, e]) => { const [gid, pid] = key.split('|'), w = S.slate?.players.get(+pid); return w ? { gid, pid: +pid, w, s: e[0], k: e[1], p: e[2], cost: e[3], h: e[5], now: e[7] } : null; }).filter(Boolean).sort((a, b) => a.w.game.start.localeCompare(b.w.game.start));
  const [word, tone] = STATE[r?.state || 'open'], n = r?.n || 0, [a, b] = EARLY.before;
  return <Section title="Early lines" note="Lines are softest right after they open. This tests buying then, when the trained version is well above the line."><article class="card early"><header><h3>Buy early, before the line moves</h3><strong class={`state ${tone}`}>{word}</strong></header>
    <div class={`prog ${r?.state === 'passed' ? 'hit' : r?.state === 'failed' ? 'miss' : ''}`}><div class="prog-bar"><i style={{ width: `${Math.min(100, 100 * n / EARLY.need)}%` }} /></div><span>{n} of {EARLY.need} graded</span></div>
    {n > 0 && <p class="note">{r.hits} of {n} hit, needing {pc(r.cost / n, 1)} at Novig's price then. {signed(r.units)} units.</p>}
    {list.length ? <><p class="note">Today ({list.length})</p><div class="group">{list.map(x => <div class="row" key={`${x.gid}${x.pid}`}><button class="row-main" onClick={() => openPlayer(`${x.pid}.${x.s}`)}><span class="row-text"><strong>{x.w.pl.n}</strong><span>{legShort({ s: x.s, k: x.k })}. Novig was {x.cost.toFixed(0)}¢ {Math.round(x.h)} hours before tip</span></span>{x.now != null && Math.abs(x.now - x.p) >= .015 && <span class="row-side note">{x.now > x.p ? 'Price rose' : 'Price fell'}</span>}</button></div>)}</div></> : <p class="note">None found for today's games yet.</p>}
    </article><div class="group folds"><Fold title="Where this comes from"><p>When DraftKings' lines had just opened, these Overs hit {pc(a[1], 1)} against {pc(a[2], 1)} priced last season ({a[0]} plays) and {pc(b[1], 1)} against {pc(b[2], 1)} this season ({b[0]}). The test only knew what was known at that hour.</p><p>The catch: Novig often asks several cents too much that early. So a play counts only if Novig asked at most {EARLY.over}¢ over the real chance, at least {EARLY.hours} hours before tip, and it is graded at that price.</p><p>It passes if it beats that price by {EARLY.z} times normal luck after {EARLY.need} plays. Until then it's a test, not a tip.</p></Fold></div></Section>;
}
// The second version of every number: how it is doing, and what it takes to take over.
export function Rival() {
  useEffect(() => { lazy('record'); }, []); const r = S.record?.rival; if (!r) return null; const k = r.picks, t = r.practice, left = RULE.nights - r.nights, pct = (v) => (v == null ? '' : `${v}%`), of = (x) => `${x.hits} of ${x.n} (${x.exp.toFixed(1)} implied)`;
  const say = !r.total ? `It starts counting with the next games and needs ${RULE.nights} nights before it can take over.` : r.on ? `It has worked out the expected numbers since ${shortDate(r.since)}. Closer than the formula on ${r.better} of ${plural(r.nights, 'night')}.` : `Closer than the formula on ${r.better} of ${plural(r.nights, 'night')}. ${left > 0 ? `${plural(left, 'more night')} before it can take over.` : "The lead isn't clear enough yet."}`;
  return <Section title="The trained version" note="A second version of every player's number, learned from past seasons. It runs in the background and takes over only if it keeps winning."><p class={`verdict ${r.on ? 'good' : ''}`}>{say}</p>
    <div class="scroll"><table class="data"><thead><tr><th scope="col">How close it gets</th><th scope="col">Formula</th><th scope="col">Trained</th></tr></thead><tbody>{r.total > 0 && <tr><td class="wrap">{plural(r.total, 'night')} so far</td><td>{pct(r.way.formula)}</td><td>{pct(r.way.trained)}</td></tr>}<tr><td class="wrap">Tried on {BEFORE.nights} nights before it started</td><td>{BEFORE.formula}%</td><td>{BEFORE.trained}%</td></tr></tbody></table></div><p class="note">0% is his recent average, 100% is as close as the final betting line.</p>
    <div class="group folds"><Fold title="How it takes over"><p>The expected number: after {RULE.nights} nights it has to be closer on at least 6 nights in 10, by {RULE.z} times normal luck. If it falls behind over {RULE.back} nights, it steps back.</p><p>The lists: checked once every {RULE.picks} graded picks. Its own Matchups list has to beat the one you see by {RULE.z} times normal luck.{k.site.n > 0 ? ` So far it hit ${of(k.trained)}, against ${of(k.site)}.` : ''}</p><p>Every Wednesday it practices again with the newest games. The new version is kept only if it did better on the last seven days, which it hasn't seen.{t && t.now != null ? ` Last test, ${shortDate(t.to)}: ${t.was == null ? `${t.now}% of the way, the formula ${t.formula}%` : `${t.took ? 'passed' : 'kept the old one'}, ${t.now}% against ${t.was}%`}.` : ''}</p></Fold></div></Section>;
}

const upNext = (p) => !isOn(S.slate.players.get(p.pid).game);
export function novigPlays() { return (S.slate?.plays || []).filter(p => p.kind && p.big && !offLists(p.pid) && upNext(p)).flatMap(p => p.rungs.map(r => { const w = S.slate.players.get(p.pid), q = r.p >= 0.15 && r.k >= (LADDER_MIN[p.s] ?? 1) ? novigAt(w.game.nov, p.pid, p.s, r.k) : null; return q ? { p, r, w, q, j: judge(q.cost, r) } : null; }).filter(Boolean)); }
function Tonight() {
  const [soft, setSoft] = useState('soft'), at = novigReadAt(), every = novigPlays(), pool = soft === 'soft' ? every.filter(x => x.p.rank >= 24) : every, seen = new Set(), rows = [...pool].sort((a, b) => (b.j.gap - b.j.need) - (a.j.gap - a.j.need) || a.p.id.localeCompare(b.p.id)).filter(x => !seen.has(x.p.id) && seen.add(x.p.id)), good = rows.filter(x => x.j.good), show = good.length ? good.slice(0, 12) : rows.slice(0, 5);
  if (!every.length) return <Section title="Cheapest on Novig"><Empty title="No Novig prices right now">They show up here when Novig has your kinds of plays for sale before a game.</Empty></Section>;
  return <Section title="Cheapest on Novig" note={`Your kinds of plays, at what Novig is asking, fee included. Read ${ago(minutesOld(at))}, so check the app before you buy.`}><Seg items={[['soft', 'Soft matchups'], ['all', 'All matchups']]} value={soft} onPick={setSoft} label="Which matchups" small />
    {!rows.length ? <Empty title="No soft matchups for sale" /> : <>{!good.length && <p class="verdict">Nothing is cheap enough right now. These are the closest.</p>}<div class="group">{show.map(({ p, r, w, q, j }) => <div class="row nov" key={p.id}><button class="row-main" onClick={() => openPlayer(`${p.pid}.${p.s}`)}><span class="row-text"><strong><span class="pos">{w.pl.p}</span> {w.pl.n}</strong><span>{legShort({ s: p.s, k: r.k })} · <Rank rk={p.rank} /> · {onTrial(p) && r.k === p.k ? 'on trial' : `${q.share}% of the money wants it`}</span></span><span class="row-side"><strong class={j.good ? 'soft' : ''}>{q.cost.toFixed(1)}¢</strong><span>worth {Math.max(0, r.max)}¢</span></span></button><AddBtn leg={legFrom(p, r)} /></div>)}</div></>}
    <p class="note">Worth is the most to pay: a little under the real chance. {plural(every.filter(x => x.j.good).length, 'price')} of {every.length} on the board {every.filter(x => x.j.good).length === 1 ? 'is' : 'are'} at or under it.</p></Section>;
}
export function Ideas() { return <><Top title="Idea Lab" sub="Tonight picks the plays. This page finds out which kinds of picks are worth real money." /><Practice /><Early /><Trials /><Tonight /><Idea /><Rival /></>; }
