import { OFF, SURE_FROM, matchups, likely, onLists } from '../../engine/core/lists.mjs';
import { SOFT, reasons } from '../../engine/core/matchup.mjs';
import { hitsOf, likelyRung, scoreOf } from '../../engine/core/slate.mjs';
import { liveChance, meanFor, SPREAD } from '../../engine/core/live.mjs';
import { tonightFits, IDEAS } from '../../engine/core/trial.mjs';
import { NOVIG_STAT, novigAt } from '../../engine/core/novig.mjs';
import { chanceAt, judge } from '../../engine/core/price.mjs';
import { linesAt, minutesOld, liveStat, refresh } from './data.js';
import { S, go, toast, view } from './store.js';
import { save } from './user.js';
import { isOut } from '../../engine/core/espn.mjs';
import { SUREST, surestShown } from '../../engine/core/surest.mjs';
import { isSteady } from '../../engine/core/steady.mjs';
import { undersShown } from '../../engine/core/unders.mjs';
import { sideCost } from '../../engine/core/mix.mjs';
import { AddBtn, Btn, Chip, Empty, Icon, Jersey, Rank, Ruler, Seg, TeamLink, legFrom, openPlayer } from './ui.jsx';
import { Role, isStart, minsOf, roleOf } from './roles.jsx';
import { POS, POSS, SHORT, STAT_TAB, ago, dayTitle, findName, legShort, longDate, midDate, ordinal, pc, plural, shortDate, signed, teamName, time, tip } from './fmt.js';

export function Top({ title, sub, right }) { return <header class="top"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{right}</header>; }
export function Fresh() { const f = minutesOld(S.live?.at), l = minutesOld(linesAt()), m = l > f + 45 ? l : f; return <button class={`fresh ${S.busy ? 'busy' : ''}`} onClick={() => refresh(true)} aria-label="Refresh lines and prices"><Icon n="refresh" size={17} /><span>{S.busy || !Number.isFinite(m) ? 'Updating' : ago(m)}</span></button>; }
export const isOn = (g) => Date.parse(g.start) <= Date.now(), stateOf = (g) => S.scores.get(g.id) || null;

// ---------------------------------------------------------------- where a leg stands once its game is on
export function progress(l, play = null) {
  const g = S.live?.games.find(x => x.id === l.gid), sc = g && stateOf(g), st = liveStat(l.gid, l.pid, l.s), box = S.boxes.get(l.gid); if (l.hit != null) return { v: l.v, p: l.hit ? 1 : 0, done: true, hit: l.hit }; if (!sc || sc.state === 'pre') return null;
  const done = sc.state === 'post'; if (!st) return { v: null, p: null, done, wait: !box, out: !!box && done };
  const pl = S.base?.players[l.pid], mean = play?.mean ?? meanFor(l.k, Math.min(0.97, Math.max(0.03, (l.side === 'U' ? 1 - (l.p ?? 0.5) : l.p) || 0.5)), SPREAD[l.s] || 1.3), margin = sc.score[0] - sc.score[1], r = liveChance({ stat: l.s, k: l.k, mean, usualMin: pl?.u?.[0] ?? 28, has: st.v, min: st.min, period: sc.period, seconds: sc.clock, margin, fouls: st.pf, done: done && box?.done });
  const un = l.side === 'U', over = st.v >= l.k ? true : done && box?.done ? false : null; return { v: st.v, min: st.min, p: un ? 1 - r.p : r.p, exp: r.exp, done: done && !!box?.done, hit: over == null ? null : un ? !over : over };
}
export function Prog({ l }) { const g = progress(l); if (!g) return null; const f = g.v == null ? 0 : Math.min(1, g.v / l.k); return <div class={`prog ${g.hit === true ? 'hit' : g.hit === false ? 'miss' : ''}`}><div class="prog-bar"><i style={{ width: `${100 * f}%` }} /></div><span>{g.v == null ? (g.out ? "Didn't play" : g.done ? 'Final' : 'On now') : g.hit === true ? `${g.v}, hit` : g.hit === false ? `${g.v}, missed` : l.side === 'U' ? `${g.v} so far, ${pc(Math.min(0.99, Math.max(0.01, g.p)))} to stay under ${l.k - 0.5}` : `${g.v} of ${l.k}, ${pc(Math.min(0.99, Math.max(0.01, g.p)))} to get there`}</span></div>; }

// ---------------------------------------------------------------- one player
export function whyFor(p) { const w = S.slate.players.get(p.pid), m = minsOf(p.pid), l = reasons(S.base, { pid: p.pid, pl: w.pl, stat: p.s, opp: w.opp, team: w.team, outs: w.outs, oppOuts: w.oppOuts, game: w.game, status: w.status, line: p }); return m && Math.abs(m.d) >= 2.5 ? [{ s: Math.sign(m.d), t: `Expected to play ${m.n} minutes. He has been getting ${m.usual.toFixed(0)}.` }, ...l] : l; }
export const Why = ({ list }) => <ul class="why">{list.map((r, i) => <li key={i} class={r.s > 0 ? 'up' : r.s < 0 ? 'down' : ''}><Icon n={r.s > 0 ? 'up' : r.s < 0 ? 'down' : 'flat'} size={15} w={2.2} /><span>{r.t}</span></li>)}</ul>;
// Novig sells these for basketball. Null when we can't know: game begun, prices too old, or no players up yet.
const SOLD = new Set(Object.values(NOVIG_STAT));
export function novigFor(gid, pid, s, k, side = 'O') { const g = S.slate?.games.find(x => x.id === gid); if (!g || isOn(g) || !SOLD.has(s) || !Object.keys(g.nov || {}).length) return null; const r = g.nov[`${pid}|${s}`]?.find(x => x[0] === k); if (side === 'U') { const c = sideCost(g.nov, pid, s, k, 'U'); return c == null ? { on: false } : { on: true, ask: 100 - r[1], cost: c }; } return r ? { on: true, ask: r[2], cost: novigAt(g.nov, pid, s, k).cost } : { on: false }; }
// Novig's price with its fee against the real chance: at or under "up to" is good, more than 2 cents over the chance is too high.
export const verdict = (cost, p, max) => (p == null ? 0 : max > 0 && cost <= max + 1e-9 ? 1 : cost > 100 * p + 2 ? -1 : 0);
// Kalshi's own numbers for a player and stat. It sells far fewer steps than DraftKings (points: 10, 15, 20, 25).
export const onKalshi = (gid, pid, s, k) => !!S.slate?.games.find(x => x.id === gid)?.kal?.[`${pid}|${s}`]?.some(x => x[0] === k);
// The likely number for a card, only from what Novig sells, or else Kalshi. Any other app's number is just in the way.
export function rungFor(p) { const g = S.slate.players.get(p.pid).game, nov = g.nov || {}, any = Object.keys(nov).length || Object.keys(g.kal || {}).length; if (!any) return likelyRung(p); return likelyRung({ ...p, rungs: (nov[`${p.pid}|${p.s}`] || []).map(x => chanceAt(p.rungs, x[0])).filter(Boolean) }) || likelyRung({ ...p, rungs: p.rungs.filter(r => onKalshi(p.gid, p.pid, p.s, r.k)) }); }
export const missing = (p, k = (p.leg || p).k) => novigFor(p.gid, p.pid, p.s, k, p.side)?.on === false;
export function Nov({ gid, pid, s, k, p = null, max = null, side = 'O' }) { const q = novigFor(gid, pid, s, k, side); if (!q) return null; const v = q.on ? verdict(q.cost, p, max) : 0; return <small class={`nvp ${q.on ? 'on' : ''} ${v > 0 ? 'good' : v < 0 ? 'high' : ''}`}>{q.on ? `Novig ${+q.ask.toFixed(1)}¢${v > 0 ? ', good price' : v < 0 ? ', too high' : ''}` : onKalshi(gid, pid, s, k) ? 'Not on Novig, Kalshi has it' : 'Not on Novig or Kalshi'}</small>; }
// When Novig lacks this number: the nearest one it does sell that he still usually clears.
export function novigNear(p, r) { const g = S.slate.players.get(p.pid).game; if (!missing(p, r.k)) return null; return (g.nov[`${p.pid}|${p.s}`] || []).map(x => chanceAt(p.rungs, x[0])).filter(q => q && q.k !== p.k && q.p >= .6 && q.p <= .93).sort((a, b) => Math.abs(a.k - r.k) - Math.abs(b.k - r.k) || a.k - b.k)[0] || null; }
// What Novig sells comes first; the rest under its own heading.
function Cards({ list, leg = false, form = false }) { const up = list.filter(p => !missing(p)), off = list.filter(p => missing(p)), card = (p) => <PlayCard key={p.id} p={p} leg={leg ? p.leg : null} form={form} />; return <>{up.length > 0 && <div class="cards">{up.map(card)}</div>}{off.length > 0 && <><h2 class={up.length ? 'minor' : 'minor first'}>Not on Novig at this number</h2><p class="note key">Each one says whether Kalshi has it. The record still counts them. If Novig has a number close to it, it's on the card too.</p><div class="cards">{off.map(card)}</div></>}</>; }
export function LineRow({ p, r, main = false }) {
  const leg = legFrom(p, r), on = isOn(S.slate.players.get(p.pid).game), res = on ? progress(leg)?.hit ?? null : null; return <div class={`line ${main ? 'main' : ''}`}><span class="line-what">{p.side === 'U' ? `Under ${p.k - 0.5}` : r ? `${r.k}+` : `Over ${p.line}`} <em>{SHORT[p.s]}</em><Nov gid={p.gid} pid={p.pid} s={p.s} k={(r || p).k} p={(r || p).p} max={(r || p).max} side={p.side} /></span><span class="line-p">{pc((r || p).p)}</span><span class="line-max">{!on && (r || p).max > 0 ? `up to ${(r || p).max}¢` : ''}</span>{on ? <span class={`add off ${res ? 'soft' : res === false ? 'tough' : ''}`}>{res != null && <Icon n={res ? 'check' : 'close'} size={18} w={2.4} />}</span> : <AddBtn leg={leg} />}</div>;
}
// Which ideas on trial a pick belongs to, and how those have done, so a pick never stands on its own.
export function fitsMap() { const sl = S.slate, mine = S.user?.trials; if (!sl._fits || sl._fitsFor !== mine) { sl._fits = tonightFits(sl, S.base, [...IDEAS, ...(mine || [])]); sl._fitsFor = mine; } return sl._fits; }
export const fitsOf = (p) => fitsMap().get(p.id);
// Only ideas still being tested, or passed: a pick that only fits one that has failed isn't "on trial" any more.
export const onTrial = (p) => (fitsOf(p) || []).some(id => S.record?.trials?.[id]?.state !== 'failed');
export function Tie({ p }) { const id = (fitsOf(p) || []).find(x => IDEAS.some(i => i.id === x)); if (!id) return null; const t = S.record?.trials?.[id], x = IDEAS.find(i => i.id === id), [n, gap, luck] = t ? (t.now[0] >= 100 ? t.now : t.past) : [0, null, null]; return <p class="tie"><strong>{x.tag}</strong> {t?.state === 'failed' ? `failed its trial. Picks like this hit ${gap == null || Math.abs(gap) <= luck ? 'about as often as priced' : gap < 0 ? 'less often than priced' : 'more often than priced, but cost more than that on Novig'}${gap == null ? '' : ` (${signed(gap)} per 100)`}.` : t?.state === 'passed' ? 'passed its trial.' : gap == null || !n ? 'is on trial.' : Math.abs(gap) <= luck ? `picks have hit about as often as priced (${signed(gap)} per 100).` : `picks have hit ${signed(gap)} per 100 against the price. Still on trial.`}</p>; }
function OnNovig({ p, r }) { const k = (r || p).k, q = novigAt(S.slate.players.get(p.pid).game.nov, p.pid, p.s, k); if (!q || isOn(S.slate.players.get(p.pid).game)) return null; const j = judge(q.cost, r || p); return <p class="tie">Novig asks <strong class={j.good ? 'soft' : ''}>{q.cost.toFixed(1)}¢</strong> with its fee{j.good ? '. A good price' : ''}.</p>; }
const Form = ({ p, r }) => { const h = hitsOf(S.slate.players.get(p.pid).pl, p.s, r.k); return h.n ? <p class="tie">He reached {r.k}+ in <strong class="soft">{h.hits} of his last {h.n}</strong>.</p> : null; };
// His coach gives his regulars nearly the same minutes every night (steady.mjs). A label; it picks nobody.
export const Steady = ({ p }) => (isSteady(S.slate, p) ? <span class="gold calm">Steady</span> : null);
const Coach = ({ p }) => { const c = isSteady(S.slate, p) && S.base.teams[S.slate.players.get(p.pid).team].coach; return c ? <p class="tie">{c[0]} keeps his players' minutes steady, <strong class="soft">{ordinal(c[1])} of {c[2]} coaches</strong>.</p> : null; };
// An Under: what holds him back comes first, and what speaks for him is the warning.
export function UnderCard({ p }) {
  const w = S.slate.players.get(p.pid), all = whyFor(p).map(x => ({ ...x, s: -x.s })), ups = all.filter(x => x.s > 0), down = all.find(x => x.s < 0), show = [...ups.slice(0, 2), ...(down ? [down] : [])], on = isOn(w.game);
  return <article class="card play under">
    <button class="play-hit" onClick={() => openPlayer(`${p.pid}.${p.s}`)} aria-label={`Open ${w.pl.n}`} />
    <div class="play-head"><Jersey t={w.team} num={w.pl.num} /><div class="who"><h3>{w.pl.n}</h3><p><span class="pos">{POS[w.pl.p]}</span><Role pid={p.pid} /> {w.home ? 'vs' : 'at'} <TeamLink t={w.opp} />, {on ? stateOf(w.game)?.detail || 'on now' : tip(w.game)}</p></div></div>
    <div class="play-rank"><Rank rk={p.rank} long /><Ruler rk={p.rank} /></div>
    {show.length ? <Why list={show} /> : <p class="note">Nothing stands out about this matchup.</p>}
    {w.status && !on && <p class="tie"><strong class="tough">{w.status}.</strong> Check that he's playing before you bet.</p>}
    <div class="lines"><LineRow p={p} main />{p.safe && <><p class="mainline">Safer number, easier to hit</p><LineRow p={p.safe} /></>}</div>{on && <Prog l={legFrom(p)} />}
  </article>;
}
export function PlayCard({ p, leg = null, form = false }) {
  const w = S.slate.players.get(p.pid), all = whyFor(p).filter(x => !form || !/this line/.test(x.t)), ups = all.filter(x => x.s > 0), down = all.find(x => x.s < 0), show = [...ups.slice(0, 2), ...(down ? [down] : [])], rung = leg || rungFor(p), on = isOn(w.game), l = legFrom(p, leg), near = rung ? novigNear(p, rung) : null;
  return <article class="card play">
    <button class="play-hit" onClick={() => openPlayer(`${p.pid}.${p.s}`)} aria-label={`Open ${w.pl.n}`} />
    <div class="play-head"><Jersey t={w.team} num={w.pl.num} /><div class="who"><h3>{w.pl.n}{w.pl.hus?.[1] ? <span class="gold">Hustle</span> : null}<Steady p={p} /></h3><p><span class="pos">{POS[w.pl.p]}</span><Role pid={p.pid} /> {w.home ? 'vs' : 'at'} <TeamLink t={w.opp} />, {on ? stateOf(w.game)?.detail || 'on now' : tip(w.game)}</p></div></div>
    <div class="play-rank"><Rank rk={p.rank} long /><Ruler rk={p.rank} /></div>
    {show.length ? <Why list={show} /> : <p class="note">Nothing stands out about this matchup.</p>}
    {w.status && !on && <p class="tie"><strong class="tough">{w.status}.</strong> Check that he's playing before you bet.</p>}
    <div class="lines">{leg ? <><LineRow p={p} r={leg} main /><p class="mainline">Main line, much harder to hit</p><LineRow p={p} /></> : <><LineRow p={p} main />{rung && <LineRow p={p} r={rung} />}</>}{near && <LineRow p={p} r={near} />}</div>
    {!on && <div class="ties">{form && leg && <Form p={p} r={leg} />}{form && <Coach p={p} />}<OnNovig p={p} r={leg} /><Tie p={p} /></div>}{on && <Prog l={l} />}
  </article>;
}

// ---------------------------------------------------------------- games across the top
function Games() {
  const v = S.view, gs = S.slate.games; return <div class="games" role="group" aria-label="Games">{gs.map(g => { const sc = stateOf(g), live = sc && sc.state !== 'pre', fav = g.spread == null ? null : g.spread < 0 ? g.home : g.away; return <button key={g.id} class={`game ${v.game === g.id ? 'on' : ''}`} aria-pressed={v.game === g.id} onClick={() => view({ game: v.game === g.id ? null : g.id, more: 1 })}>
    <strong>{g.away} <i>at</i> {g.home}</strong><span>{live ? `${sc.score[1]} to ${sc.score[0]}` : g.tbd ? 'Time not set' : time(g.start)}</span><span>{live ? sc.detail : fav ? `${g.spread ? `${fav} −${Math.abs(g.spread)}` : 'Even'}${g.total ? `, ${g.total}` : ''}` : 'No spread yet'}</span></button>; })}</div>;
}

// ---------------------------------------------------------------- the lists
const LISTS = [['matchups', 'Matchups'], ['likely', 'Likely'], ['surest', 'Surest'], ['all', 'All props']];
// Until a game starts, Matchups follow the prices; Likely is settled in the morning (see lists.mjs). From tip-off on they are the ones saved at the tip, so the record can't drift.
export function pickLists() { const sl = S.slate; if (sl._lists) return sl._lists; const saved = S.saved?.day === sl.day ? S.saved.by : {}, begun = sl.games.filter(g => (g.lock || isOn(g)) && saved[g.id]), ids = new Set(begun.map(g => g.id)), at = new Map(sl.plays.map(p => [`${p.gid}|${p.pid}|${p.s}`, p]));
  const fix = (list, key) => (!ids.size ? list : [...list.filter(p => !ids.has(p.gid)), ...begun.flatMap(g => (saved[g.id][key] || []).map(([pid, s, k, pr, src]) => { const p = at.get(`${g.id}|${pid}|${s}`); return !p ? null : key === 'match' ? p : { ...p, leg: chanceAt(p.rungs, k) || { k, p: pr, src, max: 0 } }; }).filter(Boolean))]);
  const mt = fix(matchups(sl), 'match'), have = new Set(mt.map(p => p.pid)), best = new Map(); sl.plays.filter(p => p.kind && p.big && p.rank >= SOFT && !have.has(p.pid) && onLists(sl, p) && (sl.players.get(p.pid).pl.u?.[0] ?? 0) >= 16).forEach(p => { const h = best.get(p.pid); if (!h || scoreOf(p) > scoreOf(h)) best.set(p.pid, p); }); const live = S.live?.day === sl.day ? S.live.unders : null; return (sl._lists = { mt, un: undersShown(sl, live, new Set(sl.games.filter(g => g.lock || isOn(g)).map(g => g.id)), mt), more: [...best.values()].sort((a, b) => b.rank - a.rank || scoreOf(b) - scoreOf(a)), lk: fix(likely(sl), 'likely'), ...(({ list, off }) => ({ sr: list, srOff: off }))(surestShown(sl, S.live?.day === sl.day ? S.live.surest : null)) }); }
// The players on no list at all (lists.mjs). Wherever the page picks out players itself, they are left out too; All props and Players still have everyone.
export const offLists = (pid) => String(S.slate?.day) >= SURE_FROM && OFF.has(+pid);
function forGame(gid) { const best = new Map(); S.slate.plays.filter(p => p.gid === gid && p.kind && p.big && !offLists(p.pid) && (S.slate.players.get(p.pid).pl.u?.[0] ?? 0) >= 16).forEach(p => { const h = best.get(p.pid); if (!h || scoreOf(p) > scoreOf(h)) best.set(p.pid, p); }); return [...best.values()].sort((a, b) => scoreOf(b) - scoreOf(a)); }

// Their own section under the Overs. They take no place on the Over list.
function Unders({ game = null }) {
  const list = pickLists().un.filter(p => !game || p.gid === game), r = S.record?.unders; if (!list.length) return null; const up = list.filter(p => !missing(p)), off = list.filter(p => missing(p));
  return <section class="section" id="unders"><div class="section-head"><h2>Unders</h2></div><p class="note">Your kinds of plays against the toughest defenses.{r?.n > 0 ? ` ${r.hits} of ${r.n} hit so far, prices implied ${r.exp.toFixed(1)}.` : ''} 1st is the toughest for him.</p>{up.length > 0 && <div class="cards">{up.map(p => <UnderCard key={`${p.id}U`} p={p} />)}</div>}{off.length > 0 && <><p class="note">Not on Novig right now:</p><div class="cards">{off.map(p => <UnderCard key={`${p.id}U`} p={p} />)}</div></>}</section>;
}
const ToUnders = ({ game = null }) => { const n = pickLists().un.filter(p => !game || p.gid === game).length; return n ? <div class="allin jump"><Btn onClick={() => document.getElementById('unders')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>Go to {plural(n, 'Under')}</Btn></div> : null; };
function Matchups() {
  const v = S.view, { mt, more } = pickLists(); if (v.game) { const list = forGame(v.game); return list.length ? <><ToUnders game={v.game} /><Cards list={list} /><Unders game={v.game} /></> : S.slate.plays.some(p => p.gid === v.game) ? <Empty title="None of your kinds of plays here yet">All props has every line for this game.</Empty> : <Empty title="No lines for this game yet">DraftKings usually posts player lines the evening before.</Empty>; }
  if (!S.slate.plays.length) return <NoLines />; const extra = v.more > 1 ? more : [];
  return <><ToUnders />{mt.length ? <Cards list={mt} /> : <Nothing what="matchups worth a look" />}{more.length > 0 && (extra.length ? <><h2 class="minor">More soft matchups</h2><div class="cards">{extra.map(p => <PlayCard key={p.id} p={p} />)}</div></> : <div class="center"><Btn onClick={() => view({ more: 2 })}>Show {plural(more.length, 'more soft matchup')}</Btn></div>)}<Unders /></>;
}
// The whole list with one tap, every leg at its Likely number.
function AllIn({ list }) {
  const legs = list.filter(p => !isOn(S.slate.players.get(p.pid).game)).map(p => legFrom(p, p.leg)).slice(0, 15), was = S.user.draft; if (legs.length < 2) return null;
  const hold = S.slate.hold, off = (hold?.picks || []).filter(([gid, pid, s]) => { const g = S.slate.games.find(x => x.id === gid); return g && !isOn(g) && !S.slate.plays.some(p => p.pid === pid && p.s === s); }).map(([, pid, s, k]) => `${S.base.players[pid]?.n || 'A player'} ${legShort({ s, k })} (${isOut(S.slate.inj.get(pid)?.status) ? 'ruled out' : 'line pulled for now'})`); const done = legs.length === was.length && legs.every(l => was.some(x => x.id === l.id)), go2 = () => { save({ draft: legs }); toast(`${legs.length} likely legs are in your slip.`, () => save({ draft: was })); };
  return <div class="allin">{done ? <Btn onClick={() => go('slips')}>Open your slip</Btn> : <Btn onClick={go2}>Put all {legs.length} in a slip</Btn>}<p class="note">{S.slate.hold ? `Settled at ${time(S.slate.hold.at)}. These stay until their games are over, unless a player is ruled out. This is what gets graded.` : 'Still moving with the prices. The list settles at 5 AM Pacific on game day.'}</p>{off.length > 0 && <p class="note"><strong>Not up right now:</strong> {off.join(', ')}.</p>}</div>;
}
function Likely() { const v = S.view, list = pickLists().lk.filter(p => !v.game || p.gid === v.game); return list.length ? <><AllIn list={list} /><Cards list={list} leg /></> : v.game ? <Empty title="No likely legs in this game">Try another game, or All props.</Empty> : S.slate.plays.length ? <Nothing what="likely picks" /> : <NoLines />; }

// The Surest list: a soft defense and a number he keeps reaching. Saved by the job like the others, so what is shown is what gets graded.
function Surest() {
  const v = S.view, { sr, srOff } = pickLists(), all = sr.filter(p => !v.game || p.gid === v.game), list = [...all.filter(p => isSteady(S.slate, p)), ...all.filter(p => !isSteady(S.slate, p))], upTo = (l) => l.filter(p => !isOn(S.slate.players.get(p.pid).game)).map(p => legFrom(p, p.leg)).slice(0, 15), legs = upTo(list), calm = upTo(list.filter(p => isSteady(S.slate, p))), was = S.user.draft, inSlip = (l) => l.length === was.length && l.every(x => was.some(y => y.id === x.id)), done = inSlip(legs), r = S.record?.surest, off = srOff.filter(x => !v.game || x.gid === v.game).filter(x => { const g = S.slate.games.find(q => q.id === x.gid); return g && !isOn(g); });
  const into = (legs) => { save({ draft: legs }); toast(`${plural(legs.length, 'surest leg')} in your slip.`, () => save({ draft: was })); };
  return <><div class="allin">{legs.length > 1 && (done ? <Btn onClick={() => go('slips')}>Open your slip</Btn> : <span class="btns"><Btn onClick={() => into(legs)}>Put all {legs.length} in a slip</Btn>{calm.length > 1 && calm.length < legs.length && (inSlip(calm) ? <Btn onClick={() => go('slips')}>Open your slip</Btn> : <Btn onClick={() => into(calm)}>Just the {calm.length} steady ones</Btn>)}</span>)}<p class="note">{r?.n > 0 ? `${r.hits} of ${r.n} hit since ${shortDate(SUREST.since)}.` : 'New: the first results show the morning after.'} A soft defense for him, and a number he reached in at least 9 of his last 10. From 5 AM Pacific a pick stays unless he is ruled out; others can still join.{list.some(p => isSteady(S.slate, p)) ? ' Steady ones come first: their coach gives his players nearly the same minutes every night.' : ''}</p>{off.length > 0 && <p class="note"><strong>Line down right now:</strong> {off.map(x => `${S.base.players[x.pid]?.n || 'A player'} ${legShort(x)}`).join(', ')}.</p>}</div>
    {list.length ? <Cards list={list} leg form /> : v.game ? <Empty title="No surest picks in this game">Try another game, or Likely.</Empty> : S.slate.plays.length ? <Nothing what="surest picks" /> : <NoLines />}</>;
}

const SORTS = [['match', 'Softest matchup'], ['chance', 'Most likely'], ['line', 'Biggest line'], ['form', 'Best last 10']], KSTATS = ['mine', 'PTS', 'REB', 'AST', '3PM', 'P+A', 'P+R', 'PRA', 'R+A', 'STL', 'BLK'];
function All() {
  const v = S.view, q = v.q.trim(), begun = (p) => (isOn(S.slate.players.get(p.pid).game) ? 1 : 0), by = { match: (a, b) => (b.rank ?? 0) - (a.rank ?? 0) || scoreOf(b) - scoreOf(a), chance: (a, b) => b.p - a.p, line: (a, b) => b.line - a.line, form: (a, b) => b.hits / Math.max(1, b.n) - a.hits / Math.max(1, a.n) || scoreOf(b) - scoreOf(a) }[v.allSort];
  const list = S.slate.plays.filter(p => { const w = S.slate.players.get(p.pid); return (!v.game || p.gid === v.game) && (v.allStat === 'mine' ? p.kind && p.big : p.s === v.allStat) && (v.allPos === 'any' || w.pl.p === v.allPos) && (v.role === 'any' || isStart(roleOf(p.pid)) === (v.role === 'first')) && (!q || findName(q, w.pl.n, w.team)); }).sort((a, b) => begun(a) - begun(b) || by(a, b)), n = 40 * v.more, has = new Set(S.slate.plays.map(p => p.s));
  return <><div class="filters"><label class="search"><Icon n="search" size={17} /><input type="search" placeholder="Player or team" value={v.q} onInput={(e) => view({ q: e.currentTarget.value, more: 1 })} aria-label="Search players or teams" /></label>
    <div class="chips">{KSTATS.filter(s => s === 'mine' || has.has(s)).map(s => <Chip key={s} on={v.allStat === s} onClick={() => view({ allStat: s, more: 1 })}>{s === 'mine' ? 'My kinds' : STAT_TAB[s]}</Chip>)}</div>
    <div class="chips"><Chip on={v.allPos === 'any'} onClick={() => view({ allPos: 'any' })}>Any position</Chip>{['G', 'F', 'C'].map(p => <Chip key={p} on={v.allPos === p} onClick={() => view({ allPos: p })}>{POSS[p]}</Chip>)}{[['first', 'Starters'], ['bench', 'Bench']].map(([k, t]) => <Chip key={k} on={v.role === k} onClick={() => view({ role: v.role === k ? 'any' : k, more: 1 })}>{t}</Chip>)}<label class="pick"><span>Sort</span><select value={v.allSort} onChange={(e) => view({ allSort: e.currentTarget.value })}>{SORTS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label></div></div>
    {list.length ? <div class="group">{list.slice(0, n).map(p => <Row key={p.id} p={p} />)}</div> : <Empty title="Nothing matches">Clear a filter or the search box.</Empty>}{list.length > n && <div class="center"><Btn onClick={() => view({ more: v.more + 1 })}>Show 40 more of {list.length}</Btn></div>}</>;
}
export function Row({ p }) { const w = S.slate.players.get(p.pid), on = isOn(w.game), l = legFrom(p); return <div class="row"><button class="row-main" onClick={() => openPlayer(`${p.pid}.${p.s}`)}><Jersey t={w.team} num={w.pl.num} size={34} /><span class="row-text"><strong class="named">{w.pl.n}<Role pid={p.pid} /></strong><span>Over {p.line} {SHORT[p.s]}, {w.home ? 'vs' : 'at'} {teamName(w.opp)}{on ? `. ${stateOf(w.game)?.state === 'post' ? 'Final' : 'Started'}` : ''}</span><Nov gid={p.gid} pid={p.pid} s={p.s} k={p.k} p={p.p} max={p.max} /></span><span class="row-side"><Rank rk={p.rank} /><strong>{pc(p.p)}</strong></span></button>{on ? <span class="add off" /> : <AddBtn leg={l} />}</div>; }
// Lines are up, but nothing fits the list: a one-game night, or the evening before when only the first lines are in.
function Nothing({ what }) { const g = S.slate.games.length, up = new Set(S.slate.plays.map(p => p.gid)).size; return <Empty title={`No ${what} right now`}>{up < g ? `Lines are up for ${up} of ${plural(g, 'game')} so far, and nothing in them fits this list.` : 'None of the lines fits this list.'} All props has every one of them.</Empty>; }
export function NoLines() { const g = S.slate?.games || []; return <Empty title={g.length ? 'Lines are not posted yet' : 'No games soon'}>{g.length ? `The next games are ${longDate(S.slate.day)}. DraftKings usually posts player lines the evening before, and they show up here by themselves.` : 'The schedule is empty for the next few days.'}</Empty>; }

function Bridge() { const { mt } = pickLists(), up = mt.filter(p => !isOn(S.slate.players.get(p.pid).game)), n = up.filter(onTrial).length, open = (S.user?.paper || []).filter(b => b.state === 'filled' && b.hit == null && !b.void).length; if (!up.length && !open) return null; return <button class="bridge" onClick={() => go('ideas')}><span>{n ? `${n} of these ${up.length} ${n === 1 ? 'is' : 'are'} part of an idea on trial.` : 'See which kinds of picks are holding up.'}{open ? ` ${plural(open, 'practice bet')} in play.` : ''}</span><strong>Idea Lab</strong><Icon n="chev" size={16} /></button>; }
export function Tonight() {
  const v = S.view, sl = S.slate; if (!sl) return <><Top title="Tonight" right={<Fresh />} /><Waiting /></>; const first = sl.games[0], left = sl.games.filter(g => !isOn(g)).length, title = dayTitle(sl.day, sl.games);
  const later = Date.parse(sl.games.at(-1)?.start) < Date.now() - 6 * 3600e3 && (S.base?.sched || []).find(g => Date.parse(g.start) > Date.now());
  const sub = !first ? null : `${midDate(sl.day)}. ${left === sl.games.length ? `${plural(sl.games.length, 'game')}${first.tbd ? '' : ` from ${time(first.start)}`}` : left ? `${left} of ${plural(sl.games.length, 'game')} to come` : `All games started${later ? `. Next games: ${longDate(later.d)}` : ''}`}`;
  return <><Top title={title} sub={sub} right={<Fresh />} /><Games /><Seg items={LISTS} value={v.list} onPick={(list) => view({ list, more: 1 })} label="Which list" />
    <p class="note key">{v.list === 'all' ? 'Ranks are the matchup: 30th is the softest.' : '% is the chance, worked out from the betting prices. “Up to” is the most to pay.'}</p>
    {v.list === 'matchups' && !v.game && <Bridge />}{v.list === 'matchups' ? <Matchups /> : v.list === 'likely' ? <Likely /> : v.list === 'surest' ? <Surest /> : <All />}</>;
}
export function Waiting() { return S.phase === 'error' || (S.phase === 'nolive' && !S.busy) ? <Empty title="Tonight's lines didn't load">{S.note || 'ESPN or GitHub may be having trouble.'} <Btn onClick={() => refresh(true)}>Try again</Btn></Empty> : <div class="cards" aria-busy="true" aria-label="Loading">{[0, 1, 2, 3].map(i => <div key={i} class="card ghost" />)}</div>; }
export { legShort };
