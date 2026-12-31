import { TAG, pickList, tagsOf } from '../../engine/core/lists.mjs';
import { reasons } from '../../engine/core/matchup.mjs';
import { isOn, isOver, isPre, minutesOld, nowOf, refresh, winOf } from './data.js';
import { S, go, view } from './store.js';
import { addDays } from '../../engine/core/util.mjs';
import { AddBtn, Btn, Chip, Empty, Flag, Icon, Prog, Rank, Ruler, Score, Seg, Surf, Who, legFrom, openMatch } from './ui.jsx';
import { SURFACE, ago, dayShort, keyDate, localDay, pc, plural, roundOf, seed, sky, time, when } from './fmt.js';

export function Top({ title, sub, right }) { return <header class="top"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{right}</header>; }
export function Fresh() { const m = minutesOld(S.live?.at); return <button class={`fresh ${S.busy ? 'busy' : ''}`} onClick={() => refresh(true)} aria-label="Refresh the schedule and prices"><Icon n="refresh" size={17} /><span>{S.busy || !Number.isFinite(m) ? 'Updating' : ago(m)}</span></button>; }
export const Why = ({ list }) => <ul class="why">{list.map((r, i) => <li key={i} class={r.s > 0 ? 'up' : r.s < 0 ? 'down' : ''}><Icon n={r.s > 0 ? 'up' : r.s < 0 ? 'down' : 'flat'} size={15} w={2.2} /><span>{r.t}</span></li>)}</ul>;
export const whyFor = (s) => (s._why = s._why || reasons(s));

// ---------------------------------------------------------------- one player to win
export function WinRow({ s, main = false }) { const on = !isPre(s.m), ask = s.ask != null && s.k != null; return <div class={`line ${main ? 'main' : ''}`}><span class="line-what">To win{ask ? <em>Kalshi asks {Math.round(s.ask)}¢</em> : <em>No price yet</em>}</span><span class="line-p">{pc(s.p)}</span><span class="line-max">{!on && s.max > 0 ? `up to ${s.max}¢` : ''}</span>{on ? <span class="add off" /> : <AddBtn leg={legFrom(s)} />}</div>; }
export function PickCard({ s, tag = null }) {
  const m = s.m, all = whyFor(s), ups = all.filter(x => x.s > 0), down = all.find(x => x.s < 0), show = [...ups.slice(0, 2), ...(down ? [down] : [])], pts = s.gap == null ? 0 : Math.round(100 * s.p) - Math.round(100 * s.k), on = !isPre(m);
  return <article class="card play">
    <button class="play-hit" onClick={() => openMatch(s.id)} aria-label={`Open ${s.pl.n} against ${s.foe.n}`} />
    <div class="play-head"><Flag c={s.pl.c} size={40} /><div class="who"><h3>{s.pl.n}{seed(s.pl) ? <span class="seed">{s.pl.rk}</span> : null}{tag && <span class="gold">{tag}</span>}</h3><p>to beat <Who pid={s.oid} n={s.foe.n} />{seed(s.foe) ? ` (${s.foe.rk})` : ''}</p><p>{m.ev}, {on ? (isOver(m) ? 'played' : 'on now') : when(m)}</p></div></div>
    {s.soft && <div class="play-rank"><Rank r={s.soft.all} long /><Ruler r={s.soft.all} /></div>}
    {show.length ? <Why list={show} /> : <p class="note">Nothing stands out about this matchup.</p>}
    <div class="lines"><WinRow s={s} main />{s.k != null && m.lv >= 2 && <p class="gapline">{pts >= 1 ? <>The price says {pc(s.k)}. The facts add <strong class="soft">{pts} {pts === 1 ? 'point' : 'points'}</strong>.</> : pts <= -1 ? <>The price says {pc(s.k)}. The facts take off <strong class="tough">{-pts} {pts === -1 ? 'point' : 'points'}</strong>.</> : `The price says ${pc(s.k)}, and the facts agree.`}</p>}</div>
    {on && <Prog s={s} />}
  </article>;
}

// ---------------------------------------------------------------- days, tours and tournaments across the top
export const inView = (m) => { const v = S.view; return (!v.day || localDay(m.start) === v.day) && (v.sex === 'any' || m.sex === v.sex) && (!v.ev || m.ev === v.ev); };
const dayList = () => { const c = new Map(); (S.slate?.matches || []).filter(m => S.view.sex === 'any' || m.sex === S.view.sex).forEach(m => { const k = localDay(m.start); if (k >= localDay(Date.now() - 6 * 36e5)) c.set(k, (c.get(k) || 0) + (isOver(m) ? 0 : 1)); }); return [...c.entries()].filter(([k, n]) => n > 0 || k === localDay(Date.now())).sort((a, b) => a[0].localeCompare(b[0])); };
function Scope() {
  const v = S.view, days = dayList(); return <div class="chips days" role="group" aria-label="Day and tour"><Chip on={!v.day} onClick={() => view({ day: null, ev: null, more: 1 })}>All days</Chip>{days.map(([d, n]) => <Chip key={d} on={v.day === d} onClick={() => view({ day: v.day === d ? null : d, ev: null, more: 1 })}>{dayShort(d)} <span class="count">{n}</span></Chip>)}<span class="split" /><Chip on={v.sex === 'm'} onClick={() => view({ sex: v.sex === 'm' ? 'any' : 'm', ev: null, more: 1 })}>Men</Chip><Chip on={v.sex === 'w'} onClick={() => view({ sex: v.sex === 'w' ? 'any' : 'w', ev: null, more: 1 })}>Women</Chip></div>;
}
function Events() {
  const v = S.view, by = new Map(); S.slate.matches.filter(m => (!v.day || localDay(m.start) === v.day) && (v.sex === 'any' || m.sex === v.sex)).forEach(m => { const e = by.get(m.ev) || { ev: m.ev, sf: m.sf, lv: 0, left: 0, on: 0, m, first: null }; e.lv = Math.max(e.lv, m.lv); if (isOn(m)) e.on++; else if (isPre(m)) { e.left++; if (!e.first || m.start < e.first.start) e.first = m; } by.set(m.ev, e); }); const l = [...by.values()].filter(e => e.left + e.on > 0 || v.ev === e.ev).sort((a, b) => b.lv - a.lv || b.left + b.on - a.left - a.on || a.ev.localeCompare(b.ev)); if (!l.length) return null;
  return <div class="games" role="group" aria-label="Tournaments">{l.map(e => { const w = sky(e.first || e.m); return <button key={e.ev} class={`game ${v.ev === e.ev ? 'on' : ''}`} aria-pressed={v.ev === e.ev} onClick={() => view({ ev: v.ev === e.ev ? null : e.ev, more: 1 })}><strong>{e.ev}</strong><span><Surf sf={e.sf}>{SURFACE[e.sf]}</Surf></span><span>{e.on ? `${e.on} on now` : ''}{e.on && e.left ? ', ' : ''}{e.left ? `${e.left} to come` : e.on ? '' : 'done for today'}</span><span class={/rain|wind/.test(w) ? 'wet' : ''}>{e.sf === 'I' ? '' : w}</span></button>; })}</div>;
}

// ---------------------------------------------------------------- the lists
const LISTS = [['under', 'Underrated'], ['match', 'Matchups'], ['likely', 'Likely'], ['all', 'All']];
const NOTE = { under: 'Players who should win more often than their price says. This list came out ahead after costs in 18 months of replayed matches, mostly on underdogs. Live results decide.', match: 'Soft opponents on this surface, 55 to 80% to win, with the facts on their side.', likely: '80% or better to win, and nothing against it. % is the real chance, “up to” the most to pay.', all: 'Every match, with the chance of each player. Ranks are the opponent: 100th is the easiest.' };
export function pickLists() { const sl = S.slate; if (sl._lists) return sl._lists; return (sl._lists = Object.fromEntries(['under', 'match', 'likely', 'second'].map(k => [k, pickList(sl.sides, k)]))); }
function Done({ s }) { const w = winOf(s.m), hit = w == null || w === 0 ? null : (w === 1) === (s.i === 0); return <div class="row"><button class="row-main" onClick={() => openMatch(s.id)}><Flag c={s.pl.c} size={30} /><span class="row-text"><strong>{s.pl.n}</strong><span>{pc(s.p)} to beat {s.foe.n}</span></span><span class="row-side"><strong class={hit ? 'soft' : hit === false ? 'tough' : ''}>{w === 0 ? 'Off' : hit == null ? 'Waiting' : hit ? 'Won' : 'Lost'}</strong><span class="note"><Score m={s.m} i={s.i} /></span></span></button></div>; }
function Cards({ list, split = false }) {
  const up = list.filter(s => isPre(s.m)), now = list.filter(s => isOn(s.m)), fin = list.filter(s => isOver(s.m)), card = (s) => <PickCard key={s.id} s={s} />, fav = up.filter(s => s.p >= .5), dog = up.filter(s => s.p < .5), heads = split && fav.length > 0 && dog.length > 0;
  return <>{now.length > 0 && <><h2 class="minor first">On now</h2><div class="cards">{now.map(card)}</div></>}
    {heads ? <><h2 class={now.length ? 'minor' : 'minor first'}>Favorites</h2><div class="cards">{fav.map(card)}</div><h2 class="minor">Underdogs</h2><div class="cards">{dog.map(card)}</div></> : up.length > 0 && <>{now.length > 0 && <h2 class="minor">To come</h2>}<div class="cards">{up.map(card)}</div></>}
    {fin.length > 0 && <><h2 class={up.length || now.length ? 'minor' : 'minor first'}>Played</h2><div class="group">{fin.map(s => <Done key={s.id} s={s} />)}</div></>}</>;
}
const scoped = () => !!(S.view.day || S.view.ev || S.view.sex !== 'any');
function Pool({ k, split = false, extra = null, empty }) {
  const list = pickLists()[k].filter(s => inView(s.m)), more = extra ? extra.filter(s => inView(s.m) && !list.includes(s)) : [], any = S.slate.matches.some(m => inView(m) && isPre(m)), priced = S.slate.matches.some(m => inView(m) && isPre(m) && m.q);
  return <>{list.length > 0 && <Cards list={list} split={split} />}{!list.length && <Empty title={!any ? 'Nothing left to play here' : !priced ? 'No prices yet' : scoped() ? 'None here right now' : 'None right now'}>{!any ? 'Try another day or tournament.' : !priced ? 'Kalshi opens most matches the day before. Picks show up here by themselves.' : empty}</Empty>}{more.length > 0 && <><h2 class="minor">Second tier</h2><p class="note key">Challenger events. The price is the whole story there, so these are only the likeliest winners.</p><Cards list={more} /></>}</>;
}
const SORTS = [['time', 'Start time'], ['likely', 'Most likely'], ['close', 'Closest'], ['gap', 'Facts against price'], ['soft', 'Softest opponent']];
export function MatchRow({ m }) {
  const w = winOf(m), over = isOver(m), on = isOn(m), n = nowOf(m); return <div class="row match"><button class="row-main" onClick={() => openMatch(m.sides[(m.p ?? .5) >= .5 ? 0 : 1].id)} aria-label={`Open ${m.na} against ${m.nb}`}><span class="duo-names">{m.sides.map(s => <span key={s.id} class={over && w && (w === 1) !== (s.i === 0) ? 'out' : ''}><Flag c={s.pl.c} size={22} /><strong>{s.pl.n}</strong>{seed(s.pl) ? <em>{s.pl.rk}</em> : null}{(over || on) && n.sets?.length ? <Score m={m} i={s.i} /> : <b>{pc(s.p)}</b>}</span>)}<span class="note">{over ? (w === 0 ? 'Not played' : 'Played') : on ? (n.sets?.length ? `On now${n.detail ? `, ${n.detail.toLowerCase()}` : ''}` : 'On now') : when(m)}, {roundOf(m).toLowerCase() || m.ev}</span></span></button>{over || on ? <span class="add-two" /> : <span class="add-two">{m.sides.map(s => <AddBtn key={s.id} leg={legFrom(s)} />)}</span>}</div>;
}
function All() {
  const v = S.view, q = v.q.trim().toLowerCase(), best = (m, g) => Math.max(...m.sides.map(g)), by = { time: (a, b) => (isOn(a) && isOn(b) ? (b.lv > 1) - (a.lv > 1) : 0) || a.start.localeCompare(b.start), likely: (a, b) => best(b, s => s.p ?? 0) - best(a, s => s.p ?? 0), close: (a, b) => Math.abs((a.p ?? 0) - .5) - Math.abs((b.p ?? 0) - .5), gap: (a, b) => best(b, s => s.gap ?? -1) - best(a, s => s.gap ?? -1), soft: (a, b) => best(b, s => s.soft?.all ?? 0) - best(a, s => s.soft?.all ?? 0) }[v.allSort];
  const list = S.slate.matches.filter(m => inView(m) && (!q || `${m.na} ${m.nb} ${m.ev}`.toLowerCase().includes(q))).sort((a, b) => (isOver(a) ? 2 : isOn(a) ? 0 : 1) - (isOver(b) ? 2 : isOn(b) ? 0 : 1) || by(a, b)), n = 40 * v.more, show = list.slice(0, n), group = v.allSort === 'time' && !q ? show.reduce((g, m) => { const k = isOver(m) ? 'Played' : isOn(m) ? 'On now' : m.lv < 2 ? 'Second tier' : m.ev; (g.get(k) || g.set(k, []).get(k)).push(m); return g; }, new Map()) : new Map([['', show]]), order = [...group.entries()].sort((a, b) => (r => r(a[0]) - r(b[0]))(k => (k === 'On now' ? 0 : k === 'Second tier' ? 2 : k === 'Played' ? 3 : 1)));
  return <><div class="filters"><label class="search"><Icon n="search" size={17} /><input type="search" placeholder="Player or tournament" value={v.q} onInput={(e) => view({ q: e.currentTarget.value, more: 1 })} aria-label="Search players or tournaments" /></label><label class="pick"><span>Sort</span><select value={v.allSort} onChange={(e) => view({ allSort: e.currentTarget.value })}>{SORTS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label></div>
    {list.length ? order.map(([k, l], i) => <div key={k}>{k && <h2 class={i ? 'minor' : 'minor first'}>{k}</h2>}<div class="group">{l.map(m => <MatchRow key={m.id} m={m} />)}</div></div>) : <Empty title={q ? 'Nothing matches' : 'No matches here'}>{q ? 'Clear the search box.' : 'Try another day or tournament.'}</Empty>}{list.length > n && <div class="center"><Btn onClick={() => view({ more: v.more + 1 })}>Show 40 more of {list.length}</Btn></div>}</>;
}
// Nothing on for days: say when it starts again, and give him something to look at.
export function Off() {
  const soon = (S.live?.soon || []).filter(e => e.d >= localDay(Date.now())), dayOf = (e, o) => keyDate(e.d).toLocaleDateString([], o), early = (e) => (e.ev === 'United Cup' && new Date().getTimezoneOffset() >= 180 ? ` (in Australia, so ${keyDate(addDays(e.d, -1)).toLocaleDateString([], { weekday: 'long' })} evening here)` : ''), un = Object.entries(S.base.players).filter(([, p]) => p.rk && p.rk <= 60).map(([id, p]) => ({ id, p, l: p.W >= 2.5 ? p.L / (p.W + 4) : 0 })).sort((a, b) => a.l - b.l).slice(0, 6), first = soon[0];
  return <><Empty title="No matches in the next few days">{first ? `Next up: ${first.ev}, from ${dayOf(first, { weekday: 'long', month: 'long', day: 'numeric' })}${early(first)}. ` : ''}Picks show up here by themselves once Kalshi opens the first matches, usually the day before. Until then, the Record tab shows the picks these rules would have made over the past 18 months.<br /><Btn onClick={() => go('record')}>Look at past days</Btn></Empty>
    {soon.length > 0 && <><h2 class="minor">Coming up</h2><div class="group">{soon.slice(0, 8).map(e => <div class="row plain" key={e.ev + e.d}><span class="row-text"><strong>{e.ev}</strong><span><Surf sf={e.sf}>{SURFACE[e.sf]}</Surf>, {e.sex === 'mw' ? 'men and women' : e.sex === 'm' ? 'men' : 'women'}</span></span><span class="row-side"><strong>{dayOf(e, { month: 'short', day: 'numeric' })}</strong></span></div>)}</div></>}
    <h2 class="minor">Better than their results</h2><p class="note key">Top-60 players who finished the season unlucky: they won more points than their wins show. That tends to even out.</p><div class="group">{un.map(({ id, p }) => <div class="row" key={id}><button class="row-main" onClick={() => openP(id)}><Flag c={p.c} /><span class="row-text"><strong>{p.n}</strong><span>Ranked {p.rk}, {p.wl ? `${plural(p.wl[0], 'win')} and ${plural(p.wl[1], 'loss', 'losses')} in a year` : ''}</span></span></button></div>)}</div></>;
}
let openP = () => {}; export const setOpenPlayer = (f) => { openP = f; };

export function Today() {
  const v = S.view, sl = S.slate; if (!sl) return <><Top title="Today" right={<Fresh />} /><Waiting /></>; const pre = sl.matches.filter(isPre), on = sl.matches.filter(isOn).length, day = pre.filter(m => Date.parse(m.start) < Date.now() + 24 * 36e5), next = pre[0], sub = on || day.length ? [on ? `${on} on now` : '', day.length ? `${plural(day.length, 'match', 'matches')} in the next 24 hours` : '', !on && next ? `first one ${when(next)}` : ''].filter(Boolean).join(', ') : next ? `Next match ${when(next)}` : null;
  if (!sl.matches.some(m => !isOver(m)) && !(sl.matches.some(m => minutesOld(m.start) < 1440))) return <><Top title="Today" right={<Fresh />} /><Off /></>;
  return <><Top title="Today" sub={sub} right={<Fresh />} /><Scope /><Events /><Seg items={LISTS} value={v.list} onPick={(list) => view({ list, more: 1 })} label="Which list" fit /><p class="note key">{NOTE[v.list]}</p>
    {v.list === 'under' ? <Pool k="under" split empty="The facts and the prices agree for now. That's normal on quiet days, and betting anyway is how the edge goes away." /> : v.list === 'match' ? <Pool k="match" empty="No soft opponent with the facts on the player's side right now." /> : v.list === 'likely' ? <Pool k="likely" extra={pickLists().second} empty="Nobody is 80% or better without something against it." /> : <All />}</>;
}
export function Waiting() { return S.phase === 'error' || (S.phase === 'nolive' && !S.busy) ? <Empty title="Today's matches didn't load">{S.note || 'ESPN or GitHub may be having trouble.'} <Btn onClick={() => refresh(true)}>Try again</Btn></Empty> : <div class="cards" aria-busy="true" aria-label="Loading">{[0, 1, 2, 3].map(i => <div key={i} class="card ghost" />)}</div>; }
export { TAG, tagsOf, time };
