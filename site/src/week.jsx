import { likely, matchups, scorers } from '../../engine/core/lists.mjs';
import { SOFT, lift, matchRank, reasons, usual } from '../../engine/core/matchup.mjs';
import { FLOOR, KINDS, likelyRung, regular, scoreOf, spreadOf } from '../../engine/core/slate.mjs';
import { isOut } from '../../engine/core/espn.mjs';
import { liveChance, meanFor } from '../../engine/core/live.mjs';
import { missing, novigFor, novigMain, novigNear } from './novig.js';
import { linesAt, minutesOld, liveStat, refresh } from './data.js';
import { S, view } from './store.js';
import { AddBtn, Btn, Chip, Empty, Icon, Jersey, Rank, Ruler, Seg, TeamLink, legFrom, openPlayer } from './ui.jsx';
import { Tags, seesMost } from './roles.jsx';
import { POS, POSS, SHORT, STAT_TAB, ago, dayName, findName, keyDate, kick, lineText, localDay, pc, plural, sideOf, sky, teamName, time, wday, weekName } from './fmt.js';

export function Top({ title, sub, right }) { return <header class="top"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>{right}</header>; }
export function Fresh() { const f = minutesOld(S.live?.at), l = minutesOld(linesAt()), m = l > f + 45 ? l : f; return <button class={`fresh ${S.busy ? 'busy' : ''}`} onClick={() => refresh(true)} aria-label="Refresh lines and prices"><Icon n="refresh" size={17} /><span>{S.busy || !Number.isFinite(m) ? 'Updating' : ago(m)}</span></button>; }
export const isOn = (g) => Date.parse(g.start) <= Date.now(), stateOf = (g) => S.scores.get(g.id) || null, isOver = (g) => stateOf(g)?.state === 'post' || Date.parse(g.start) < Date.now() - 5 * 3600e3;

// ---------------------------------------------------------------- where a leg stands once its game is on
export function progress(l, play = null) {
  if (l.hit != null) return { v: l.v, p: l.hit ? 1 : 0, done: true, hit: l.hit }; const g = S.live?.games.find(x => x.id === l.gid), sc = g && stateOf(g), box = S.boxes.get(l.gid), st = liveStat(l.gid, l.pid, l.s); if (!sc || sc.state === 'pre') return null;
  const done = sc.state === 'post' && !!box?.done; if (!st) return { v: null, p: null, done, wait: true, over: sc.state === 'post' }; if (done) return st.seen ? { v: st.v, p: st.v >= l.k ? 1 : 0, done, hit: st.v >= l.k } : { v: 0, p: 0, done, none: true, hit: null };
  const pos = l.ps || S.base?.players[l.pid]?.p || 'W', mean = play?.mean ?? meanFor(l.s, pos, l.k, Math.min(0.97, Math.max(0.03, l.p || 0.5))), home = g.home === l.t, w = sc.wp ?? box?.wp ?? null, r = liveChance({ stat: l.s, k: l.k, mean, has: st.v, period: sc.period, seconds: sc.clock, wp: w == null ? null : home ? w : 1 - w });
  return { v: st.v, p: r.p, exp: r.exp, done: false, hit: st.v >= l.k ? true : null };
}
export function Prog({ l }) { const g = progress(l); if (!g) return null; const f = g.v == null ? 0 : Math.min(1, Math.max(0, g.v) / l.k), td = l.s === 'TD'; return <div class={`prog ${g.hit === true ? 'hit' : g.hit === false ? 'miss' : ''}`}><div class="prog-bar"><i style={{ width: `${100 * f}%` }} /></div><span>{g.v == null ? (g.over ? 'Final' : 'On now') : g.none ? "No stats: he had none, or didn't play" : g.hit === true ? (td && l.k === 1 ? 'Scored' : `${g.v}, hit`) : g.hit === false ? (td && l.k === 1 ? "Didn't score" : `${g.v}, missed`) : `${g.v} of ${l.k}, ${pc(Math.min(0.99, Math.max(0.01, g.p)))} to get there`}</span></div>; }

// ---------------------------------------------------------------- one player
export function whyFor(p) { const w = S.slate.players.get(p.pid); return reasons(S.base, { pid: p.pid, pl: w.pl, stat: p.s, opp: w.opp, team: w.team, outs: w.outs, oppOuts: w.oppOuts, game: w.game, status: w.status, line: p, qb: w.qb }); }
export const Why = ({ list }) => <ul class="why">{list.map((r, i) => <li key={i} class={r.s > 0 ? 'up' : r.s < 0 ? 'down' : ''}><Icon n={r.s > 0 ? 'up' : r.s < 0 ? 'down' : 'flat'} size={15} w={2.2} /><span>{r.t}</span></li>)}</ul>;
// Next to every number: what Novig asks for it, or that Novig doesn't sell it.
export function Nov({ gid, pid, s, k }) { const q = novigFor(gid, pid, s, k); return q ? <small class={`nov ${q.on ? 'on' : ''}`}>{!q.on ? 'Not on Novig' : q.ask == null ? 'On Novig, no price' : `Novig ${+q.ask.toFixed(1)}¢`}</small> : null; }
export function LineRow({ p, r, main = false }) {
  const leg = legFrom(p, r), on = isOn(S.slate.players.get(p.pid).game), res = on ? progress(leg)?.hit ?? null : null, k = (r || p).k, what = p.s === 'TD' ? (k === 1 ? 'Any touchdown' : `${k}+ touchdowns`) : <>{r ? `${k}+` : `Over ${p.line}`} <em>{SHORT[p.s]}</em></>;
  return <div class={`line ${main ? 'main' : ''}`}><span class="line-what">{what}<Nov gid={p.gid} pid={p.pid} s={p.s} k={k} /></span><span class="line-p">{pc((r || p).p)}</span><span class="line-max">{!on && (r || p).max > 0 ? `up to ${(r || p).max}¢` : ''}</span>{on ? <span class={`add off ${res ? 'soft' : res === false ? 'tough' : ''}`}>{res != null && <Icon n={res ? 'check' : 'close'} size={18} w={2.4} />}</span> : <AddBtn leg={leg} />}</div>;
}
// The two best reasons, one of them about how he's used if there is one, and the best argument against.
const USE = ['route', 'slot', 'wide', 'no1'];
export function PlayCard({ p, leg = null }) {
  const w = S.slate.players.get(p.pid), all = whyFor(p), ups = all.filter(x => x.s > 0), down = all.find(x => x.s < 0), use = ups.findIndex(x => USE.includes(x.k)), show = [...(use > 1 ? [ups[0], ups[use]] : ups.slice(0, 2)), ...(down ? [down] : [])], who = w.pl.p === 'W' ? seesMost(w.pl, w.opp, w.oppOuts) : null, rung = leg || (p.s === 'TD' ? p.rungs.find(r => r.k === 2) : likelyRung(p)), on = isOn(w.game), l = legFrom(p, leg), sc = stateOf(w.game), theirs = missing(p, p.k) ? novigMain(p) : null, near = rung && p.s !== 'TD' ? novigNear(p, rung) : null;   // Novig's own number, when it isn't the site's
  return <article class="card play">
    <button class="play-hit" onClick={() => openPlayer(`${p.pid}.${p.s}`)} aria-label={`Open ${w.pl.n}`} />
    <div class="play-head"><Jersey t={w.team} num={w.pl.num} /><div class="who"><h3>{w.pl.n}{w.pl.mot?.[1] ? <span class="gold">Motor</span> : null}</h3><p><span class="pos">{POS[w.pl.p]}</span> {sideOf(w.game, w.team)} <TeamLink t={w.opp} />, {on ? sc?.detail || 'on now' : kick(w.game)}</p><Tags pl={w.pl} n={3} /></div></div>
    <div class="play-rank"><Rank rk={p.rank} long /><Ruler rk={p.rank} /></div>
    {show.length || who ? <Why list={who ? [...show, { s: 0, t: who }] : show} /> : <p class="note">Nothing stands out about this matchup.</p>}
    <div class="lines">{leg ? <><LineRow p={p} r={leg} main /><LineRow p={p} /></> : <><LineRow p={p} main />{rung && <LineRow p={p} r={rung} />}</>}{near && <LineRow p={p} r={near} />}{theirs && theirs.k !== rung?.k && theirs.k !== near?.k && <LineRow p={p} r={theirs} />}</div>
    {on && <Prog l={l} />}
  </article>;
}

// ---------------------------------------------------------------- days and games across the top
export const nextGames = () => { const now = S.live?.wk || 0, l = (S.base?.sched || []).filter(g => g.wk > now); return l.filter(g => g.wk === l[0].wk).sort((a, b) => a.start.localeCompare(b.start)); };
export const gameDays = () => { const m = new Map(); (S.slate?.games || []).forEach(g => { const d = localDay(g.start); m.set(d, [...(m.get(d) || []), g]); }); return [...m.entries()]; };
export const inView = (g) => { const v = S.view; return (!v.game || g.id === v.game) && (!v.day || localDay(g.start) === v.day); };
function Days() {
  const v = S.view, days = gameDays(), nx = nextGames(); if (days.length < 2 && !nx.length) return null;
  return <div class="chips days" role="group" aria-label="Days"><Chip on={!v.day} onClick={() => view({ day: null, game: null, more: 1 })}>All week</Chip>{days.map(([d, gs]) => <Chip key={d} on={v.day === d} onClick={() => view({ day: v.day === d ? null : d, game: null, more: 1 })}>{d === localDay(Date.now()) ? 'Today' : keyDate(d).toLocaleDateString([], { weekday: 'short' })} <span class="count">{gs.length}</span></Chip>)}{nx.length > 0 && <Chip on={v.day === 'next'} onClick={() => view({ day: v.day === 'next' ? null : 'next', game: null, more: 1 })}>{weekName(nx[0].wk)}</Chip>}</div>;
}
function Games() {
  const v = S.view, gs = S.slate.games.filter(g => !v.day || localDay(g.start) === v.day), sorted = [...gs.filter(g => !isOver(g)), ...gs.filter(isOver)]; return <div class="games" role="group" aria-label="Games">{sorted.map(g => { const sc = stateOf(g), live = sc && sc.state !== 'pre', fav = g.spread == null ? null : g.spread < 0 ? g.home : g.away, wet = !live && (g.rain || g.wind >= 15); return <button key={g.id} class={`game ${v.game === g.id ? 'on' : ''}`} aria-pressed={v.game === g.id} onClick={() => view({ game: v.game === g.id ? null : g.id, more: 1 })}>
    <strong>{g.away} <i>{g.neutral ? 'vs' : 'at'}</i> {g.home}</strong><span>{live ? `${sc.score[1]} to ${sc.score[0]}` : g.tbd ? 'Time not set' : `${v.day ? '' : `${wday(g.start)} `}${time(g.start)}`}</span><span>{live ? sc.detail : fav ? `${g.spread ? `${fav} −${Math.abs(g.spread)}` : 'Even'}${g.total ? `, ${g.total}` : ''}` : 'No spread yet'}</span><span class={wet ? 'wet' : ''}>{live && sc.state === 'in' && sc.sit?.poss ? `${sc.sit.poss} ball${sc.sit.t ? `, ${sc.sit.t.split(' at ')[0]}` : ''}` : sky(g)}</span></button>; })}</div>;
}

// ---------------------------------------------------------------- the lists
const LISTS = [['matchups', 'Matchups'], ['likely', 'Likely'], ['td', 'Touchdowns'], ['all', 'All props']];
// Until a game starts, its picks follow the prices. From kickoff on they are the ones saved at kickoff, so the record can't drift.
export function pickLists() {
  const sl = S.slate; if (sl._lists) return sl._lists; const saved = S.live?.picks || {}, at = new Map(sl.plays.map(p => [`${p.gid}|${p.pid}|${p.s}`, p])), locked = new Set(sl.games.filter(g => g.lock || isOn(g)).map(g => g.id));
  const fix = (list, key) => { const back = sl.games.filter(g => locked.has(g.id) && saved[g.id]?.[key]); if (!back.length) return list; const ids = new Set(back.map(g => g.id)); return [...list.filter(p => !ids.has(p.gid)), ...back.flatMap(g => saved[g.id][key].map(([pid, s, k, pr, src]) => { const p = at.get(`${g.id}|${pid}|${s}`); return p ? (key === 'match' ? p : { ...p, leg: p.rungs.find(r => r.k === k) || { k, p: pr, src, max: 0 } }) : null; }).filter(Boolean))]; };
  const mt = fix(matchups(sl), 'match'), have = new Set(mt.map(p => p.pid)); return (sl._lists = { mt, more: bestEach(p => p.rank >= SOFT && !have.has(p.pid)), lk: fix(likely(sl), 'likely'), td: fix(scorers(sl), 'td') });
}
// The best play for each regular that passes a test, best matchup first.
export function bestEach(test) { const best = new Map(); S.slate.plays.filter(p => p.kind && p.big && test(p) && regular(S.slate.players.get(p.pid).pl)).forEach(p => { const h = best.get(p.pid); if (!h || scoreOf(p) > scoreOf(h)) best.set(p.pid, p); }); return [...best.values()].sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0) || scoreOf(b) - scoreOf(a)); }
const gameOf = (p) => S.slate.players.get(p.pid).game;
function Cards({ list }) {
  const next = list.filter(p => !isOn(gameOf(p))), up = next.filter(p => !missing(p)), off = next.filter(p => missing(p)), now = list.filter(p => isOn(gameOf(p)) && !isOver(gameOf(p))), fin = list.filter(p => isOver(gameOf(p))), card = (p) => <PlayCard key={p.id} p={p} leg={p.leg || null} />;
  return <>{now.length > 0 && <><h2 class="minor first">On now</h2><p class="note key">Picks saved before kickoff, kept here so the record can grade them. {list.some(p => p.leg) ? "Some of these numbers were only on Kalshi, never on Novig." : "You can't bet these any more."}</p><div class="cards">{now.map(card)}</div></>}{up.length > 0 && <>{now.length > 0 && <h2 class="minor">To come</h2>}<div class="cards">{up.map(card)}</div></>}{off.length > 0 && <><h2 class={up.length || now.length ? 'minor' : 'minor first'}>Not on Novig at this number</h2><p class="note key">Kalshi sells these, and the record counts them. If Novig has a number close to it, it's on the card too.</p><div class="cards">{off.map(card)}</div></>}{fin.length > 0 && <><h2 class={next.length || now.length ? 'minor' : 'minor first'}>Played</h2><div class="group">{fin.map(p => <Done key={p.id} p={p} />)}</div></>}</>;
}
function Done({ p }) { const w = S.slate.players.get(p.pid), l = legFrom(p, p.leg), g = progress(l), t = !g || g.v == null ? 'Waiting' : g.none ? 'No stats' : g.hit ? 'Hit' : 'Missed'; return <div class="row"><button class="row-main" onClick={() => openPlayer(`${p.pid}.${p.s}`)}><Jersey t={w.team} num={w.pl.num} size={34} /><span class="row-text"><strong>{w.pl.n}</strong><span>{lineRow(p, l.k)}, {sideOf(w.game, w.team)} {teamName(w.opp)}</span></span><span class="row-side"><strong class={g?.hit ? 'soft' : g?.hit === false ? 'tough' : ''}>{t}</strong>{g?.v != null && !g.none && <span class="note">{g.v}</span>}</span></button></div>; }
const lineRow = (p, k = p.k) => (p.s === 'TD' ? lineText('TD', k) : k === p.k ? `Over ${p.line} ${SHORT[p.s]}` : `${k}+ ${SHORT[p.s]}`);
const scopeName = () => { const v = S.view, g = v.game && S.slate.games.find(x => x.id === v.game); return g ? 'in this game' : v.day ? (v.day === localDay(Date.now()) ? 'today' : `on ${dayName(v.day)}`) : null; };
// Nothing to show for a day or a game: say so differently once it has started.
function Quiet({ children }) {
  const gs = S.slate.games.filter(inView), many = gs.length > 1; if (!gs.length || !gs.every(isOn)) return children;
  return gs.every(isOver) ? <Empty title={many ? 'These games are over' : 'This game is over'}>None of the site's picks were here. Every pick is graded in the Record tab the next morning.</Empty> : <Empty title={many ? 'These games have started' : 'This game has started'}>None of the site's picks are here, and no new ones are made once a game is on.</Empty>;
}
function Scoped({ list, extra, empty }) {
  const scope = scopeName(), mine = list.filter(p => inView(gameOf(p))); if (!scope) return list.length ? <Cards list={list} /> : <NoLines />; const have = new Set(mine.map(p => p.pid)), more = extra(p => inView(gameOf(p)) && !isOver(gameOf(p)) && !have.has(p.pid)).slice(0, 12 * S.view.more);
  if (!mine.length && !more.length) return <Quiet><Empty title={`Nothing ${scope} yet`}>{empty}</Empty></Quiet>;
  return <>{mine.length > 0 && <Cards list={mine} />}{more.length > 0 && <><h2 class={`minor ${mine.length ? '' : 'first'}`}>{mine.length ? `More ${scope}` : `Closest ${scope}`}</h2><p class="note key">{mine.length ? "Not among this week's picks." : `None of this week's picks are ${scope}. These come nearest.`}</p><div class="cards">{more.map(p => <PlayCard key={p.id} p={p} leg={p.leg || null} />)}</div></>}</>;
}
function Matchups() {
  const v = S.view, { mt, more } = pickLists(); if (v.game || v.day) return <Scoped list={mt} extra={bestEach} empty="DraftKings posts most player lines a few days before a game." />; if (!mt.length) return <NoLines />; const left = more.filter(p => !isOn(gameOf(p)));
  return <><Cards list={mt} />{left.length > 0 && (v.more > 1 ? <><h2 class="minor">More soft matchups</h2><div class="cards">{left.map(p => <PlayCard key={p.id} p={p} />)}</div></> : <div class="center"><Btn onClick={() => view({ more: 2 })}>Show {plural(left.length, 'more soft matchup')}</Btn></div>)}</>;
}
const moreLikely = (test) => { const best = new Map(); S.slate.plays.filter(p => p.kind && p.z != null && test(p) && regular(S.slate.players.get(p.pid).pl)).forEach(p => { const leg = likelyRung(p), h = best.get(p.pid); if (leg && (!h || scoreOf(p) > scoreOf(h))) best.set(p.pid, { ...p, leg }); }); return [...best.values()].sort((a, b) => scoreOf(b) - scoreOf(a)); };
const moreScorers = (test) => S.slate.plays.filter(p => p.s === 'TD' && p.k === 1 && p.p >= .15 && test(p)).sort((a, b) => b.p - a.p);

const SORTS = [['match', 'Softest matchup'], ['chance', 'Most likely'], ['line', 'Biggest line'], ['form', 'Best last 10']], KSTATS = ['mine', 'RECY', 'REC', 'RUSH', 'CAR', 'R+R', 'PASS', 'PTD', 'CMP', 'ATT', 'INT', 'P+R', 'TD', 'LREC', 'LRSH', 'KP'];
function All() {
  const v = S.view, q = v.q.trim(), by = { match: (a, b) => (b.rank ?? 0) - (a.rank ?? 0) || scoreOf(b) - scoreOf(a), chance: (a, b) => b.p - a.p, line: (a, b) => b.line - a.line, form: (a, b) => b.hits / Math.max(1, b.n) - a.hits / Math.max(1, a.n) || scoreOf(b) - scoreOf(a) }[v.allSort];
  const list = S.slate.plays.filter(p => { const w = S.slate.players.get(p.pid); return inView(w.game) && (v.allStat === 'mine' ? p.kind && p.big : p.s === v.allStat) && (v.allPos === 'any' || w.pl.p === v.allPos) && (!q || findName(q, w.pl.n, w.team)); }).sort((a, b) => isOver(gameOf(a)) - isOver(gameOf(b)) || isOn(gameOf(a)) - isOn(gameOf(b)) || by(a, b)), n = 40 * v.more, has = new Set(S.slate.plays.map(p => p.s));
  return <><div class="filters"><label class="search"><Icon n="search" size={17} /><input type="search" placeholder="Player or team" value={v.q} onInput={(e) => view({ q: e.currentTarget.value, more: 1 })} aria-label="Search players or teams" /></label>
    <div class="chips">{KSTATS.filter(s => s === 'mine' || has.has(s)).map(s => <Chip key={s} on={v.allStat === s} onClick={() => view({ allStat: s, more: 1 })}>{s === 'mine' ? 'My kinds' : STAT_TAB[s]}</Chip>)}</div>
    <div class="chips"><Chip on={v.allPos === 'any'} onClick={() => view({ allPos: 'any' })}>Any position</Chip>{['Q', 'R', 'W', 'T'].map(p => <Chip key={p} on={v.allPos === p} onClick={() => view({ allPos: p })}>{POSS[p]}</Chip>)}<label class="pick"><span>Sort</span><select value={v.allSort} onChange={(e) => view({ allSort: e.currentTarget.value })}>{SORTS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label></div></div>
    {list.length ? <div class="group">{list.slice(0, n).map(p => <Row key={p.id} p={p} />)}</div> : S.slate.plays.some(p => inView(gameOf(p))) ? <Empty title="Nothing matches">Clear a filter or the search box.</Empty> : <Quiet><Empty title="No lines here yet">DraftKings posts most player lines a few days before a game.</Empty></Quiet>}{list.length > n && <div class="center"><Btn onClick={() => view({ more: v.more + 1 })}>Show 40 more of {list.length}</Btn></div>}</>;
}
export function Row({ p }) { const w = S.slate.players.get(p.pid), on = isOn(w.game), l = legFrom(p); return <div class="row"><button class="row-main" onClick={() => openPlayer(`${p.pid}.${p.s}`)}><Jersey t={w.team} num={w.pl.num} size={34} /><span class="row-text"><strong>{w.pl.n}</strong><span>{lineRow(p)}, {sideOf(w.game, w.team)} {teamName(w.opp)}{on ? `. ${isOver(w.game) ? 'Played' : 'Started'}` : ''}</span><Nov gid={p.gid} pid={p.pid} s={p.s} k={p.k} /></span><span class="row-side"><Rank rk={p.rank} /><strong>{pc(p.p)}</strong></span></button>{on ? <span class="add off" /> : <AddBtn leg={l} />}</div>; }
// Early in the week, before anyone posts a line: the softest spots by matchup alone.
// No small stuff here either: he has to usually clear the smallest line the site would show.
export function spots(games, min = 24, one = null) {
  const S0 = S.slate, base = S.base, best = []; games.filter(g => !isOn(g)).forEach(g => [g.home, g.away].forEach(t => { const opp = t === g.home ? g.away : g.home; (base.byTeam[t] || []).forEach(([pid, pl]) => { if (one ? pid !== one : pl.old || !regular(pl) || !KINDS[pl.p]?.length || isOut(S0?.inj.get(pid)?.status)) return; const c = (KINDS[pl.p] || []).map(s => { const u = usual(pl, s), l = lift(base, pl, s, opp); return u > 0 && l != null && (one || u >= (s === 'PTD' ? 1.2 : FLOOR[s])) ? { s, u, rank: matchRank(base, pl, s, opp), z: l * u / spreadOf(s, pl.p, u) } : null; }).filter(x => x && x.rank >= min).sort((a, b) => b.z - a.z)[0]; if (c) best.push({ pid, pl, g, opp, t, ...c }); }); })); return best.sort((a, b) => b.z - a.z);
}
export function earlyLook(n = 16, games = S.slate.games) {
  const cnt = {}, out = []; spots(games).forEach(x => { if (out.length < n && (cnt[x.s] || 0) < Math.ceil(n * .4) && (cnt[x.t] || 0) < 2) { cnt[x.s] = (cnt[x.s] || 0) + 1; cnt[x.t] = (cnt[x.t] || 0) + 1; out.push(x); } }); return out.sort((a, b) => b.rank - a.rank || b.z - a.z);
}
const Early = ({ list, tail = '' }) => list.length ? <><h2 class="minor">Early look</h2><p class="note key">The softest matchups so far, by defense alone.</p><div class="group">{list.map(x => <div class="row" key={x.pid}><button class="row-main" onClick={() => openPlayer(`${x.pid}.${x.s}${tail}`)}><Jersey t={x.t} num={x.pl.num} size={34} /><span class="row-text"><strong>{x.pl.n}</strong><span>Usually {x.u.toFixed(x.u < 10 ? 1 : 0)} {SHORT[x.s]}, {sideOf(x.g, x.t)} {teamName(x.opp)}</span></span><span class="row-side"><Rank rk={x.rank} /></span></button></div>)}</div></> : null;
// The week after this one: who plays whom, and where the soft spots are, before any lines exist.
function Ahead() { const g = nextGames(); return <><div class="games" role="group" aria-label={`${weekName(g[0].wk)} games`}>{g.map(x => <div class="game" key={x.id || x.start + x.home}><strong>{x.away} <i>at</i> {x.home}</strong><span>{x.tbd ? 'Time not set' : `${wday(x.start)} ${time(x.start)}`}</span></div>)}</div><Early list={earlyLook(20, g)} tail=".n" /></>; }
export function NoLines() {
  const g = S.slate?.games || [], list = g.length ? earlyLook() : [];
  return <><Empty title={g.length ? 'Lines are not posted yet' : 'No games soon'}>{g.length ? 'DraftKings and Kalshi post most player lines a few days before a game. They show up here by themselves.' : 'The schedule is empty for now.'}</Empty>
    <Early list={list} /></>;
}

export function Week() {
  const v = S.view, sl = S.slate; if (!sl) return <><Top title="This week" right={<Fresh />} /><Waiting /></>; const left = sl.games.filter(g => !isOn(g)), on = sl.games.filter(g => isOn(g) && !isOver(g)).length;
  const sub = left.length && left.length === sl.games.length ? `${plural(sl.games.length, 'game')}, first one ${kick(left[0])}` : left.length ? `${on ? `${on} on now, ` : ''}${left.length} of ${plural(sl.games.length, 'game')} to come${on ? '' : `, next ${kick(left[0])}`}` : on ? `${plural(on, 'game')} on now` : 'All games played';
  const nx = v.day === 'next' ? nextGames() : []; if (v.day && (v.day === 'next' ? !nx.length : !sl.games.some(g => localDay(g.start) === v.day))) v.day = null;   // a new week began: that day is gone
  return <><Top title={weekName(nx.length ? nx[0].wk : sl.wk)} sub={nx.length ? `${plural(nx.length, 'game')}, ${nx.some(g => g.tbd) ? `${nx.every(g => g.tbd) ? '' : 'some '}days and times not set yet` : `first one ${new Date(nx[0].start).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}`}` : sub} right={<Fresh />} /><Days />{v.day === 'next' ? <Ahead /> : <><Games /><Seg items={LISTS} value={v.list} onPick={(list) => view({ list, more: 1 })} label="Which list" fit />
    {sl.plays.length > 0 && <p class="note key">{v.list === 'all' ? 'Ranks are the matchup: 32nd is the softest.' : v.list === 'td' ? 'Any rushing, receiving or return touchdown counts.' : '% is the real chance, “up to” the most to pay.'}</p>}
    {v.list === 'matchups' ? <Matchups /> : v.list === 'likely' ? <Scoped list={pickLists().lk} extra={moreLikely} empty="Try another game, or All props." /> : v.list === 'td' ? <Scoped list={pickLists().td} extra={moreScorers} empty="Touchdown prices come from Kalshi, usually a few days before a game." /> : <All />}</>}</>;
}
export function Waiting() { return S.phase === 'error' || (S.phase === 'nolive' && !S.busy) ? <Empty title="This week's lines didn't load">{S.note || 'ESPN or GitHub may be having trouble.'} <Btn onClick={() => refresh(true)}>Try again</Btn></Empty> : <div class="cards" aria-busy="true" aria-label="Loading">{[0, 1, 2, 3].map(i => <div key={i} class="card ghost" />)}</div>; }
export { lineRow };
