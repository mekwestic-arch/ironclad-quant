import { useEffect, useMemo, useState } from 'preact/hooks';
import { isOut } from '../../engine/core/espn.mjs';
import { likelyRung } from '../../engine/core/slate.mjs';
import { longShots, readySlips } from '../../engine/core/lists.mjs';
import { slipsNow } from '../../engine/core/night.mjs';
import { chanceAll, splitTwo } from '../../engine/core/slips.mjs';
import { MARGIN, centsToAm, chanceAt, readPay } from '../../engine/core/price.mjs';
import { liveChance, meanFor, SPREAD } from '../../engine/core/live.mjs';
import { liveStat } from './data.js';
import { S, closeSheet, go, openSheet, toast } from './store.js';
import { save, uid } from './user.js';
import { Btn, Empty, Icon, Jersey, Section, Sheet, legFrom, openPlayer, toggleLeg, AddBtn } from './ui.jsx';
import { Fresh, Nov, Prog, Top, isOn, novigFor, pickLists, progress, stateOf } from './tonight.jsx';
import { SHORT, legShort, legText, multi, pc, plural, shortDate, signed, teamName, time } from './fmt.js';

const legMax = (l) => Math.max(1, l.max ?? Math.floor(100 * l.p - (MARGIN[l.src] ?? 4)));
// The slip you're building follows the prices until each game starts. A line nobody posts any more keeps its last price and says so.
export function fresh(l) { const w = S.slate?.players.get(l.pid), p = w?.gid === l.gid ? w.plays.find(x => x.s === l.s) : null, r = p ? chanceAt(p.rungs, l.k) : null; return r ? { ...l, p: +r.p.toFixed(4), src: r.src, max: r.max } : S.slate ? { ...l, stale: true } : l; }
export const draftNow = () => (S.user?.draft || []).map(fresh);
// chance: all legs together (same-game legs move together). limit: the most to pay for the whole slip, each leg a little under its chance.
export function slipMath(legs) { const p = chanceAll(legs, S.slate), limit = p * legs.reduce((s, l) => s * Math.min(1, legMax(l) / 100 / l.p), 1); return { p, limit, weak: [...legs].sort((a, b) => a.p - b.p)[0], same: new Set(legs.map(l => l.gid)).size < legs.length }; }
const openGames = () => new Set((S.slate?.games || []).filter(g => !isOn(g) && !g.lock).map(g => g.id));
export function openSlate() { const sl = S.slate, on = openGames(); return !sl ? null : { ...sl, games: sl.games.filter(g => on.has(g.id)), plays: sl.plays.filter(p => on.has(p.gid)) }; }
// The slips and long shots that get saved and graded. When the night's lists run out of games, new ones from the games that are left.
const SLIP_ORDER = ['ladder', 'four', 'match'];
export function readyNow() { const left = openSlate(); if (!left?.plays.length) return []; const { lk, mt } = pickLists(), a = slipsNow(S.slate, openGames(), { lk, mt }), b = a.length < SLIP_ORDER.length ? readySlips(left) : []; return SLIP_ORDER.map(k => a.find(s => s.key === k) || b.find(s => s.key === k)).filter(Boolean); }
export function longNow() { const left = openSlate(); if (!left?.plays.length) return []; const on = openGames(), a = longShots(S.slate).filter(p => on.has(p.gid)), have = new Set(a.map(p => p.pid)), b = on.size < S.slate.games.length ? longShots(left).filter(p => !have.has(p.pid)).map(p => ({ ...p, extra: true })) : [], by = (x, y) => y.leg.p - x.leg.p; return [...a.sort(by), ...b.sort(by)].slice(0, 8); }
// The slips saved before the night's first games: the ones that get graded.
export function savedReady() {
  const sl = S.slate; if (!sl) return []; const m = S.saved?.day === sl.day ? S.saved.slips || {} : {}; const name = (pid) => S.base?.players[pid]?.n || 'Player';
  return SLIP_ORDER.filter(k => m[k]).map(k => ({ key: k, ...m[k], legs: m[k].legs.map(([pid, st, q, p, src, gid]) => { const g = sl.games.find(x => x.id === gid), l = { id: `${gid}|${pid}|${st}|${q}`, gid, pid, s: st, k: q, p, src, n: name(pid), t: S.base?.players[pid]?.t, start: g?.start || null, day: sl.day }, now = progress(l); return !g ? { ...l, void: true } : now?.out ? { ...l, void: true } : now?.hit != null ? { ...l, hit: now.hit, v: now.v } : l; }) }));
}

export const gone = (l) => { const x = S.slate?.inj.get(l.pid); return !!x && isOut(x.status) && Date.parse(l.start) > Date.now(); };
export function Leg({ l, remove = null, prog = false }) { return <li class="leg"><button class="leg-main" onClick={() => l.pid && openPlayer(`${l.pid}.${l.s}`)}><Jersey t={l.t} num={l.num || S.base?.players[l.pid]?.num} size={32} /><span class="row-text"><strong>{l.n}</strong><span>{legText(l)}{l.start && !prog ? `, ${time(l.start)}` : ''}</span>{gone(l) && <span class="tough">Ruled out</span>}{!prog && !l.void && <Nov gid={l.gid} pid={l.pid} s={l.s} k={l.k} p={l.p} max={l.max} />}</span></button>{l.void ? <span class="note">Void</span> : prog && l.hit != null ? <strong class={l.hit ? 'soft' : 'tough'}>{l.hit ? 'Hit' : 'Missed'}{l.v != null ? `, ${l.v}` : ''}</strong> : <strong>{l.p != null ? pc(l.p) : ''}</strong>}{remove && <button class="icon-btn" aria-label={`Remove ${l.n}`} onClick={remove}><Icon n="close" size={17} w={2.2} /></button>}{prog && l.hit == null && !l.void && <Prog l={l} />}</li>; }

// ---------------------------------------------------------------- the slip you're building
// What the slip gives up at Novig's prices for the single legs, fee included, and which leg is the dearest for its chance.
export function slipCost(legs) {
  const q = legs.map(l => ({ l, q: novigFor(l.gid, l.pid, l.s, l.k) })).map(({ l, q }) => (q?.on && l.p ? { l, cost: q.cost, over: q.cost / (100 * l.p) } : null)); if (!q.length || q.some(x => !x)) return null;
  const top = [...q].sort((a, b) => b.over - a.over)[0]; return { give: 1 - q.reduce((s, x) => s / x.over, 1), top };
}
const giveText = (g) => `about ${Math.round(100 * g)}¢ of every dollar`;
export function Draft({ inSheet = false }) {
  const d = draftNow(), [stake, setStake] = useState(''), [pay, setPay] = useState(''), [split, setSplit] = useState(false), key = d.map(l => l.id).join(), now = d.map(l => l.p).join(), m = useMemo(() => (d.length ? slipMath(d) : null), [key, now, S.slate]), two = useMemo(() => (split && d.length >= 4 ? splitTwo(d, S.slate) : null), [split, key, now]);
  useEffect(() => { setPay(''); setSplit(false); }, [key]);      // a payout belongs to one slip
  if (!d.length) return <Empty title="Your slip is empty">Tap + on any line to add it. The chance that every leg hits updates as you go.</Empty>; const late = d.filter(l => Date.parse(l.start) <= Date.now()), lim = Math.floor(100 * m.limit), normal = usualPay(d, m.p), typed = pay.trim() ? readPay(pay, 1 / m.p) : null, risk = stake.trim() ? +stake : 10, old = d.filter(l => l.stale && !late.includes(l));
  const track = (legs, name, money, mult) => { const p = chanceAll(legs, S.slate); return { id: uid(), at: new Date().toISOString(), name, stake: money, pay: +(mult || usualPay(legs, p)).toFixed(2), p: +p.toFixed(4), legs: legs.map(({ stale, ...l }) => ({ ...l, v: null, hit: null })), hit: null, done: false }; };
  const stop = () => { if (!S.user.draft.length) return true; const t = late.length ? `${late[0].n}'s game has started. Remove that leg first.` : !(risk > 0) || risk > 1e6 ? 'Type the stake as a number, like 10.' : pay.trim() && !typed ? 'Type the payout like 3.2x, +220 or 31¢.' : null; if (t) toast(t); return !!t; }, clear = () => { setStake(''); setPay(''); setSplit(false); };
  const keep = () => { if (stop()) return; save({ slips: [track(d, d.length === 1 ? 'Single' : `${d.length}-leg slip`, risk, typed), ...S.user.slips], draft: [] }); clear(); toast('Saved on paper. It settles itself after the games.'); if (inSheet) closeSheet(); }, half = +(risk / 2).toFixed(2), keepTwo = () => { if (stop()) return; save({ slips: [track(two.a, 'Split slip, first half', half), track(two.b, 'Split slip, second half', half), ...S.user.slips], draft: [] }); clear(); toast('Saved both halves on paper.'); };
  return <div class="slip"><ul class="legs">{d.map(l => <Leg key={l.id} l={l} remove={() => toggleLeg(l)} />)}</ul>
    <div class="slip-sum"><p class="hero"><strong>{pc(m.p, m.p < 0.1 ? 1 : 0)}</strong> <span>chance {d.length === 1 ? 'it hits' : d.length === 2 ? 'both hit' : `all ${d.length} hit`}</span></p>
      <p>A fair payout is <strong>{multi(m.p)}</strong>. {lim >= 2 ? <>Take it at <strong>{multi(m.limit)} or better</strong> ({lim}¢ or less).</> : null}</p>
      {!late.length && <SlipCost legs={d} />}
      <p class="note">{d.length > 1 ? `The weakest leg is ${m.weak.n}, ${legShort(m.weak)} (${pc(m.weak.p)}). ` : ''}{m.same ? 'Legs from the same game are already figured together. ' : ''}{late.length ? `${late.map(l => l.n).join(' and ')} already started. ` : ''}{old.length ? `${old.map(l => l.n).join(' and ')}: this line isn't posted right now, so that's its last price. ` : ''}</p>{d.some(gone) && <p class="verdict bad">{d.filter(gone).map(l => l.n).join(' and ')} {d.filter(gone).length > 1 ? 'are' : 'is'} ruled out. Remove that leg.</p>}</div>
    {d.length >= 4 && (two ? <div class="split"><h3>Split in two</h3>{[['First', two.a, two.pa], ['Second', two.b, two.pb]].map(([t, legs, p]) => <p key={t}><strong>{t} slip, {pc(p)}:</strong> {legs.map(l => `${l.n} ${legShort(l)}`).join('; ')}.</p>)}<p>At least one hits <strong>{pc(two.any)}</strong> of the time, both {pc(two.both)}. As one slip it's {pc(m.p)}. Each half gets half the stake (${half}), so if only one hits you get back about ${(half * usualPay(two.a, two.pa)).toFixed(0)} of your ${risk}.</p><div class="btns"><Btn onClick={keepTwo}>Save both on paper</Btn><Btn kind="text" onClick={() => setSplit(false)}>Keep it as one</Btn></div></div> : <Btn onClick={() => setSplit(true)}>Split it in two</Btn>)}
    <form class="save-slip" onSubmit={(e) => { e.preventDefault(); keep(); }}><label><span>Stake</span><input inputmode="decimal" value={stake} placeholder="$10" onInput={(e) => setStake(e.currentTarget.value.replace(/[^\d.]/g, ''))} /></label><label><span>Payout</span><input inputmode="decimal" value={pay} placeholder={`${normal.toFixed(2)}x`} onInput={(e) => setPay(e.currentTarget.value.replace(/[^\d.+\-−¢cx]/gi, ''))} /></label><Btn kind="fill">Save on paper</Btn></form>
    <p class="note">{typed ? `That pays ${typed.toFixed(2)}x: $${(risk * typed).toFixed(2)} back on $${risk}. ${typed * m.p >= 0.995 ? 'That is as good as fair, or better.' : `On average it gives up ${giveText(1 - typed * m.p)}.`}` : pay.trim() ? 'Type the payout like 3.2x, +220 or 31¢.' : `Leave the payout empty to use ${normal.toFixed(2)}x, about what a slip like this really pays.`}</p>
    <div class="btns"><Btn kind="text" onClick={() => { const was = S.user.draft; clear(); save({ draft: [] }); toast('Slip cleared.', () => save({ draft: [...was, ...S.user.draft.filter(l => !was.some(x => x.id === l.id))].slice(0, 15) })); }}>Clear</Btn></div></div>;
}
function SlipCost({ legs }) { const c = slipCost(legs); if (!c) return null; return <p>{c.give < 0.005 ? <>At Novig's prices right now this slip costs you <strong>next to nothing</strong>.</> : <>At Novig's prices right now it gives up <strong>{giveText(c.give)}</strong> on average.</>}{legs.length > 1 && c.top.over > 1.02 ? ` The dearest leg is ${c.top.l.n}: ${c.top.cost.toFixed(0)}¢ for a leg that hits ${pc(c.top.l.p)} of the time.` : ''}</p>; }
export const SlipSheet = () => <Sheet title="Your slip" head={<div class="sheet-head"><div><h2>Your slip</h2></div></div>}><Draft inSheet /></Sheet>;
export function SlipBar() { const d = draftNow(); if (!d.length || S.tab === 'slips' || S.sheet) return null; const p = chanceAll(d, S.slate); return <button class="slip-bar" onClick={() => openSheet('s', 'draft')}><span><strong>{plural(d.length, 'leg')}</strong> on your slip</span><strong>{pc(p, p < 0.1 ? 1 : 0)}</strong></button>; }

// ---------------------------------------------------------------- ready-made, long shots, live
const useSlip = (legs) => { const was = S.user.draft; save({ draft: legs }); window.scrollTo({ top: 0, behavior: 'smooth' }); toast('Loaded into your slip.', was.length ? () => save({ draft: was }) : undefined); };
function Ready() {
  const saved = savedReady(), list = useMemo(readyNow, [S.slate, openGames().size]); if (!list.length && !saved.length) return <Empty title={S.slate && !openGames().size ? 'All games have started' : 'Nothing to build from yet'}>Ready-made slips appear once the next lines are posted.</Empty>;
  const rec = S.record?.sum, line = { ladder: rec?.ladder, four: rec?.four, match: rec?.trio }, season = (k) => { const r = line[k]; return r?.n ? ` Hit ${r.hits} of ${r.n} nights this season, nearly all replayed; prices implied ${Math.round(r.exp)}.` : ''; };
  const Card = ({ s, extra }) => { const legs = s.legs.map(l => { const p = S.slate.plays.find(x => x.gid === l.gid && x.pid === l.pid && x.s === l.s), q = chanceAt(p.rungs, l.k); return legFrom(p, q); }).sort((a, b) => b.p - a.p); return <article class="card ready"><header><div><h3>{s.name}</h3><p class="note">{s.note}</p></div><strong class="ready-p">{pc(s.p)}</strong></header><ul class="legs">{legs.map(l => <Leg key={l.id} l={l} />)}</ul><p class="note">Fair payout {multi(s.p)}.{extra ? '' : season(s.key)}</p><Btn onClick={() => useSlip(legs)}>Use this slip</Btn></article>; };
  const Done = ({ s }) => { const v = s.legs.some(l => l.hit === false) ? false : s.legs.every(l => l.hit || l.void) && s.legs.some(l => l.hit) ? true : null; return <article class="card ready counted"><header><div><h3>{s.name}</h3><p class="note">Saved at {time(s.at)}, before its first game.</p></div><strong class={`ready-p ${v ? 'soft' : v === false ? 'tough' : ''}`}>{v ? 'Hit' : v === false ? 'Missed' : pc(s.p)}</strong></header><ul class="legs">{s.legs.map(l => <Leg key={l.id} l={l} prog />)}</ul><p class="note">This is the one the record counts.{season(s.key)}</p></article>; };
  const have = new Set(saved.map(s => s.key)), main = list.filter(s => !have.has(s.key)), more = list.filter(s => have.has(s.key));
  return <>{saved.length + main.length > 0 && <div class="cards">{saved.map(s => <Done key={s.key} s={s} />)}{main.map(s => <Card key={s.key} s={s} />)}</div>}{more.length > 0 && <><h2 class="minor">From the games still to come</h2><p class="note">Extra slips. The record doesn't count these.</p><div class="cards">{more.map(s => <Card key={s.key} s={s} extra />)}</div></>}</>;
}
function Long() {
  const list = useMemo(longNow, [S.slate, openGames().size]); if (!list.length) return <Empty title="No long shots right now" />;
  return <><div class="group">{list.map(p => { const w = S.slate.players.get(p.pid), l = legFrom(p, p.leg); return <div class="row" key={p.id}><button class="row-main" onClick={() => openPlayer(`${p.pid}.${p.s}`)}><Jersey t={w.team} num={w.pl.num} size={34} /><span class="row-text"><strong>{w.pl.n}</strong><span>{p.leg.k}+ {SHORT[p.s]} {w.home ? 'vs' : 'at'} {teamName(w.opp)}<br />{p.did >= 5 ? 'Done it 5 or more times' : `Done it ${p.did === 1 ? 'once' : p.did === 2 ? 'twice' : `${p.did} times`}`}</span></span><span class="row-side"><strong>{pc(p.leg.p)}</strong><span class="note">{p.leg.max > 0 ? `up to ${p.leg.max}¢` : centsToAm(100 * p.leg.p)}</span></span></button><AddBtn leg={l} /></div>; })}</div>{list.some(p => p.extra) && <p class="note">{list.every(p => p.extra) ? 'These are' : `The last ${list.filter(p => p.extra).length} are`} extra, built from the games still to come. The record counts only the ones picked for the whole night.</p>}</>;
}
// Players on their way to a number the prices gave them little chance of before the game.
export function hot() {
  const out = []; (S.slate?.games || []).forEach(g => { const sc = stateOf(g); if (!sc || sc.state !== 'in' || !S.boxes.get(g.id)) return; const margin = sc.score[0] - sc.score[1];
    S.slate.players.forEach(w => { if (w.gid !== g.id) return; w.plays.forEach(p => { if (!['PTS', 'REB', 'AST', '3PM', 'PRA'].includes(p.s)) return; const st = liveStat(g.id, p.pid, p.s); if (!st || st.min < 6) return; const mean = p.mean ?? (p.mean = meanFor(p.k, p.p, SPREAD[p.s] || 1.3)), up = p.rungs.filter(r => r.k > st.v && r.p <= 0.3).map(r => ({ r, live: liveChance({ stat: p.s, k: r.k, mean, usualMin: w.pl.u?.[0] ?? 28, has: st.v, min: st.min, period: sc.period, seconds: sc.clock, margin, fouls: st.pf }).p })).filter(x => x.live >= 0.35 && x.live >= 2 * x.r.p); if (up.length) { const b = up.at(-1); out.push({ p, w, sc, v: st.v, k: b.r.k, live: b.live, was: b.r.p }); } }); }); });
  const seen = new Set(); return out.sort((a, b) => b.live / b.was - a.live / a.was).filter(x => (seen.has(x.p.pid) ? false : seen.add(x.p.pid))).slice(0, 8);
}
function Fire() { const running = (S.slate?.games || []).some(g => stateOf(g)?.state === 'in'); if (!running) return null; const list = hot(); return <Section title="Catching fire" note="On now, and well on the way to a number that looked unlikely before tip. The live chance counts foul trouble and blowouts.">{list.length ? <div class="group">{list.map(x => <div class="row" key={x.p.id}><button class="row-main" onClick={() => openPlayer(`${x.p.pid}.${x.p.s}`)}><Jersey t={x.w.team} num={x.w.pl.num} size={34} /><span class="row-text"><strong>{x.w.pl.n}</strong><span>{x.v} {SHORT[x.p.s]}, {x.sc.detail}. {x.k}+ was {pc(x.was)}.</span></span><span class="row-side"><strong class="soft">{pc(x.live)}</strong><span class="note">for {x.k}+</span></span></button></div>)}</div> : <p class="note">Nobody yet. This checks every 40 seconds.</p>}</Section>; }

// ---------------------------------------------------------------- saved slips
// A leg whose player didn't play drops out, and the slip pays as a smaller one: the payout shrinks by what that leg was worth.
export const paysNow = (s) => { const off = s.pay ? s.legs.filter(l => l.void && l.p > 0 && l.p < 1) : []; return off.length && !s.old ? Math.max(1, +off.reduce((v, l) => v * l.p, s.pay).toFixed(2)) : s.pay; };
const net = (s) => (s.hit == null || !s.pay ? 0 : s.hit ? s.stake * (paysNow(s) - 1) : -s.stake);
function Saved() {
  const all = S.user?.slips || [], open = all.filter(s => !s.done), done = all.filter(s => s.done), graded = done.filter(s => s.hit != null), total = graded.reduce((s, x) => s + net(x), 0), drop = (s) => { save({ slips: S.user.slips.filter(x => x.id !== s.id) }); toast('Slip deleted.', () => save({ slips: [s, ...S.user.slips].sort((a, b) => String(b.at).localeCompare(String(a.at))) })); };
  const One = ({ s }) => <article class="card saved"><header><div><h3>{s.name}</h3><p class="note">{shortDate(s.legs[0]?.day || '20260101')}. ${s.stake} at {s.pay ? `${(+s.pay).toFixed(2)}x` : 'no payout'}{s.p ? `, ${pc(s.p)} chance` : ''}.{paysNow(s) !== s.pay ? ` A leg didn't count, so it pays ${paysNow(s).toFixed(2)}x.` : ''}</p></div>{s.done ? <strong class={s.hit ? 'soft' : s.hit === false ? 'tough' : ''}>{s.hit == null ? 'Void' : s.hit ? `Won $${net(s).toFixed(0)}` : 'Lost'}</strong> : s.hit === false ? <strong class="tough">Lost</strong> : null}<button class="icon-btn" aria-label={`Delete ${s.name}`} onClick={() => drop(s)}><Icon n="trash" size={17} /></button></header><ul class="legs">{s.legs.map(l => <Leg key={l.id} l={l} prog />)}</ul></article>;
  if (!all.length) return null; return <>{open.length > 0 && <Section title="Open slips"><div class="cards">{open.map(s => <One key={s.id} s={s} />)}</div></Section>}
    {done.length > 0 && <Section title="Finished slips" note={graded.length ? `${graded.filter(s => s.hit).length} of ${graded.length} won, ${signed(total, 0).replace(/^([+−])/, '$1$')} on paper.` : null}><div class="cards">{done.slice(0, 12).map(s => <One key={s.id} s={s} />)}</div>{done.length > 12 && <p class="note">Showing the latest 12 of {done.length}.</p>}</Section>}</>;
}

// ---------------------------------------------------------------- what could happen
// What a slip like this really pays: every leg costs a couple of cents over its chance, starting from the chance of all of them together.
export const usualPay = (legs, p = chanceAll(legs, S.slate)) => 1 / Math.min(0.98, legs.reduce((s, l) => s * Math.min(0.99, l.p + 0.02) / l.p, p));
export function Slips() {
  return <><Top title="Slips" sub="Build your own or start from a ready-made one." right={<Fresh />} />{matchMedia('(min-width: 1360px)').matches ? null : <Section title="Your slip"><Draft /></Section>}<Saved /><Fire /><Section title="Ready-made" note="Built from the likeliest legs in good matchups, from different games when possible. So far none of these has clearly beaten the prices."><Ready /></Section><Section title="Long shots" note="Big nights the prices give a 5 to 20% chance, against soft defenses."><Long /></Section></>;
}
export { go, likelyRung };
