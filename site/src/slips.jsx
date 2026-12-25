import { useMemo, useState } from 'preact/hooks';
import { SLIPS, readySlips } from '../../engine/core/lists.mjs';
import { dayOf } from '../../engine/core/day.mjs';
import { chanceAll, rng, slipPay, splitTwo } from '../../engine/core/slips.mjs';
import { MARGIN } from '../../engine/core/price.mjs';
import { isOn, isOver, isPre, liveOf, nowOf, resultOf, sideFor } from './data.js';
import { S, closeSheet, openSheet, toast } from './store.js';
import { save, uid } from './user.js';
import { AddBtn, Btn, Empty, Flag, Icon, Score, Section, Sheet, legFrom, openMatch, toggleLeg } from './ui.jsx';
import { Fan } from './charts.jsx';
import { Fresh, Top } from './today.jsx';
import { fullDate, lastName, legShort, legText, multi, pc, plural, setText, signed, when } from './fmt.js';

const legMax = (l) => Math.max(1, l.max ?? Math.floor(100 * l.p - (MARGIN[l.src] ?? 6)));
export function slipMath(legs) { const p = chanceAll(legs), limit = legs.reduce((s, l) => s * legMax(l) / 100, 1); return { p, limit, weak: [...legs].sort((a, b) => a.p - b.p)[0] }; }
// The latest price for a leg while its match is still to come
export const freshLeg = (l) => { const s = sideFor(l); return s && s.p != null && isPre(s.m) ? { ...l, ...legFrom(s) } : l; };
const begun = (l) => { const s = sideFor(l); return s ? !isPre(s.m) : Date.parse(l.start) < Date.now() - 6 * 36e5; };
export const openSides = () => (S.slate?.sides || []).filter(s => isPre(s.m) && s.p != null);
function LegProg({ l }) { const s = sideFor(l); if (!s || isPre(s.m)) return null; if (isOver(s.m)) return null; const p = liveOf(s), n = nowOf(s.m); return <div class="prog"><div class="prog-bar"><i style={{ width: `${100 * (p ?? .5)}%` }} /></div><span>{n.sets?.length ? <><Score m={s.m} i={s.i} /> {p != null ? `${Math.round(100 * p)}% to win from here` : ''}</> : 'On now'}</span></div>; }
export function Leg({ l, remove = null, prog = false }) { const r = l.void ? -1 : l.hit != null ? (l.hit ? 1 : 0) : prog ? resultOf(l) : null, sets = l.sets?.length ? setText(l.sets, l.i === 1) : ''; return <li class="leg"><button class="leg-main" onClick={() => (sideFor(l) ? openMatch(sideFor(l).id) : l.pid && openSheet('p', l.pid))}><Flag c={l.c} size={28} /><span class="row-text"><strong>{l.n}</strong><span>{legText(l)}{l.start && !prog && r == null ? `, ${when({ start: l.start, sure: 0 }, false)}` : ''}{r != null && sets ? `, ${sets}` : ''}</span></span></button>{r === -1 ? <span class="note">Off</span> : r != null ? <strong class={r ? 'soft' : 'tough'}>{r ? 'Won' : 'Lost'}</strong> : <strong>{l.p != null ? pc(l.p) : ''}</strong>}{remove && <button class="icon-btn" aria-label={`Remove ${l.n}`} onClick={remove}><Icon n="close" size={17} w={2.2} /></button>}{prog && r == null && <LegProg l={l} />}</li>; }

// ---------------------------------------------------------------- the slip you're building
export function Draft({ inSheet = false }) {
  const raw = S.user?.draft || [], d = raw.map(freshLeg), [stake, setStake] = useState(''), [pay, setPay] = useState(''), [split, setSplit] = useState(false), key = d.map(l => `${l.id}${l.p}`).join(), m = useMemo(() => (d.length ? slipMath(d) : null), [key]), two = useMemo(() => (split && d.length >= 4 ? splitTwo(d) : null), [split, key]);
  if (!d.length) return <Empty title="Your slip is empty">Tap + next to any player to add him or her. The chance that every leg wins updates as you go.</Empty>; const late = d.filter(begun), lim = Math.floor(100 * m.limit);
  const track = (legs, name) => { const p = chanceAll(legs), mult = legs === d && +pay > 1 ? +pay : +(1 / legs.reduce((s, l) => s * legMax(l) / 100, 1)).toFixed(2); return { id: uid(), at: new Date().toISOString(), name, stake: +stake > 0 ? +stake : 10, pay: mult, p: +p.toFixed(4), legs: legs.map(l => ({ ...l, hit: null })), hit: null, done: false }; };
  const stop = () => { if (!late.length) return false; toast(`${late[0].n}'s match has started. Remove that leg first.`); return true; }, keep = () => { if (stop()) return; save({ slips: [track(d, d.length === 1 ? 'Single' : `${d.length}-leg slip`), ...S.user.slips], draft: [] }); toast('Saved on paper. It settles itself after the matches.'); if (inSheet) closeSheet(); }, keepTwo = () => { if (stop()) return; save({ slips: [track(two.a, 'Split slip, first half'), track(two.b, 'Split slip, second half'), ...S.user.slips], draft: [] }); setSplit(false); toast('Saved both halves on paper.'); };
  return <div class="slip"><ul class="legs">{d.map(l => <Leg key={l.id} l={l} remove={() => toggleLeg(raw.find(x => x.id === l.id))} />)}</ul>
    <div class="slip-sum"><p class="hero"><strong>{pc(m.p, m.p < 0.1 ? 1 : 0)}</strong> <span>chance {d.length === 1 ? 'it wins' : d.length === 2 ? 'both win' : `all ${d.length} win`}</span></p>
      <p>A fair payout is <strong>{multi(m.p)}</strong>. {lim >= 2 ? <>Take it at <strong>{multi(m.limit)} or better</strong> ({lim}¢ or less).</> : null}</p>
      {(d.length > 1 || late.length > 0) && <p class="note">{d.length > 1 ? `The weakest leg is ${m.weak.n} (${pc(m.weak.p)}). ` : ''}{late.length ? `${late.map(l => l.n).join(' and ')} already started.` : ''}</p>}</div>
    {d.length >= 4 && (two ? <div class="split-box"><h3>Split in two</h3>{[['First', two.a, two.pa], ['Second', two.b, two.pb]].map(([t, legs, p]) => <p key={t}><strong>{t} slip, {pc(p)}:</strong> {legs.map(l => `${lastName(l.n)} ${legShort(l)}`).join('; ')}.</p>)}<p>At least one hits <strong>{pc(two.any)}</strong> of the time, both {pc(two.both)}. As one slip it's {pc(m.p)}.</p><div class="btns"><Btn onClick={keepTwo}>Save both on paper</Btn><Btn kind="text" onClick={() => setSplit(false)}>Keep it as one</Btn></div></div> : <Btn onClick={() => setSplit(true)}>Split it in two</Btn>)}
    <form class="save-slip" onSubmit={(e) => { e.preventDefault(); keep(); }}><label><span>Stake</span><input inputmode="decimal" value={stake} placeholder="$10" onInput={(e) => setStake(e.currentTarget.value.replace(/[^\d.]/g, ''))} /></label><label><span>Payout</span><input inputmode="decimal" value={pay} placeholder={multi(m.limit)} onInput={(e) => setPay(e.currentTarget.value.replace(/[^\d.]/g, ''))} /></label><Btn kind="fill">Save on paper</Btn></form>
    <div class="btns"><Btn kind="text" onClick={() => { const was = d; save({ draft: [] }); toast('Slip cleared.', () => save({ draft: was })); }}>Clear</Btn></div></div>;
}
export const SlipSheet = () => <Sheet title="Your slip" head={<div class="sheet-head"><div><h2>Your slip</h2></div></div>}><Draft inSheet /></Sheet>;
export function SlipBar() { const d = S.user?.draft || []; if (!d.length || S.tab === 'slips' || S.sheet) return null; const p = chanceAll(d.map(freshLeg)); return <button class="slip-bar" onClick={() => openSheet('s', 'draft')}><span><strong>{plural(d.length, 'leg')}</strong> on your slip</span><strong>{pc(p, p < 0.1 ? 1 : 0)}</strong></button>; }

// ---------------------------------------------------------------- ready-made, long shots, live
export const SLIP_NAME = Object.fromEntries(SLIPS.map(([k, n]) => [k, n]));
const recordOf = () => { const r = S.record?.sum; return r ? (r.live && Object.values(r.live.slips || {}).some(x => x.n >= 20) ? [r.live.slips, 'this season'] : [r.replay.slips, 'in 18 months of replayed days']) : [{}, '']; };
// One set a day, by the date at the tournament, from every match of that day still to come. These are the ones the job saves and grades.
// Shows the days that start within 30 hours. -> [[day, slips], ...]
export function readyDays() {
  const by = new Map(), near = new Set(), end = Date.now() + 30 * 36e5; openSides().filter(s => !s.m.off).forEach(s => { const d = dayOf(s.m); by.set(d, [...(by.get(d) || []), s]); if (Date.parse(s.m.start) < end) near.add(d); });
  return [...near].sort().map(d => [d, readySlips(by.get(d))]).filter(([, l]) => l.length);
}
function Ready() {
  const sides = openSides(), days = useMemo(readyDays, [S.slate, sides.length]); if (!days.length) return <Empty title="Nothing to build from yet">Ready-made slips appear once tomorrow's matches have prices. Quiet days don't always have enough good legs, and then none is offered.</Empty>; const [rec, span] = recordOf();
  return <>{days.map(([d, list], i) => <div key={d}><h2 class={`minor ${i ? '' : 'first'}`}>{fullDate(d)}</h2><div class="cards">{list.map(s => { const r = rec[s.key], legs = s.legs.map(l => legFrom(sides.find(x => x.id === l.id))).sort((a, b) => b.p - a.p); return <article class="card ready" key={s.key}><header><div><h3>{s.name}</h3><p class="note">{s.note}</p></div><strong class="ready-p">{pc(s.p)}</strong></header><ul class="legs">{legs.map(l => <Leg key={l.id} l={l} />)}</ul><p class="note">Fair payout {multi(s.p)}. At Kalshi's prices about {slipPay(legs).toFixed(2)}x.{r?.n ? ` Won ${r.hits} of ${r.n} ${span}; prices said ${Math.round(r.exp)}.` : ''}</p><Btn onClick={() => { save({ draft: legs }); window.scrollTo({ top: 0, behavior: 'smooth' }); toast('Loaded into your slip.'); }}>Use this slip</Btn></article>; })}</div></div>)}</>;
}
// Big underdogs with something going for them
function Long() {
  const list = openSides().filter(s => s.m.lv >= 2 && s.k != null && s.p >= .08 && s.p <= .33 && s.gap >= .01).sort((a, b) => b.gap / b.k - a.gap / a.k).slice(0, 8); if (!list.length) return <Empty title="No long shots right now" />;
  return <div class="group">{list.map(s => <div class="row" key={s.id}><button class="row-main" onClick={() => openMatch(s.id)}><Flag c={s.pl.c} /><span class="row-text"><strong>{s.pl.n}</strong><span>{legText({ o: s.foe.n })}, {when(s.m)}</span></span><span class="row-side"><strong>{pc(s.p)}</strong><span class="note">{s.max > 0 ? `up to ${s.max}¢` : ''}</span></span></button><AddBtn leg={legFrom(s)} /></div>)}</div>;
}
// Underdogs who are turning it around right now.
export function hot() { return (S.slate?.sides || []).filter(s => isOn(s.m) && s.p != null && s.p <= .45 && nowOf(s.m).sets?.length).map(s => ({ s, live: liveOf(s) })).filter(x => x.live >= .5 && x.live - x.s.p >= .15).sort((a, b) => b.live - b.s.p - a.live + a.s.p).slice(0, 8); }
function Fire() { const on = (S.slate?.matches || []).some(isOn); if (!on) return null; const list = hot(); return <Section title="Catching fire" note="On now: players who were underdogs before the match and are favorites at this score.">{list.length ? <div class="group">{list.map(({ s, live }) => <div class="row" key={s.id}><button class="row-main" onClick={() => openMatch(s.id)}><Flag c={s.pl.c} /><span class="row-text"><strong>{s.pl.n}</strong><span><Score m={s.m} i={s.i} /> against {lastName(s.foe.n)}. Was {pc(s.p)}.</span></span><span class="row-side"><strong class="soft">{pc(live)}</strong><span class="note">to win now</span></span></button></div>)}</div> : <p class="note">Nobody yet. This checks every minute.</p>}</Section>; }

// ---------------------------------------------------------------- saved slips
const net = (s) => (s.hit == null || !s.pay ? 0 : s.hit ? s.stake * (s.pay - 1) : -s.stake);
function Saved() {
  const all = S.user?.slips || [], open = all.filter(s => !s.done), done = all.filter(s => s.done), graded = done.filter(s => s.hit != null), total = graded.reduce((s, x) => s + net(x), 0), drop = (s) => { save({ slips: S.user.slips.filter(x => x.id !== s.id) }); toast('Slip deleted.', () => save({ slips: [s, ...S.user.slips].sort((a, b) => String(b.at).localeCompare(String(a.at))) })); };
  const One = ({ s }) => <article class="card saved"><header><div><h3>{s.name}</h3><p class="note">{new Date(s.at).toLocaleDateString([], { month: 'short', day: 'numeric' })}. ${s.stake} at {s.pay ? `${(+s.pay).toFixed(2)}x` : 'no payout'}{s.p ? `, ${pc(s.p)} chance` : ''}.</p></div>{s.done ? <strong class={s.hit ? 'soft' : s.hit === false ? 'tough' : ''}>{s.hit == null ? 'Void' : s.hit ? `Won $${net(s).toFixed(0)}` : 'Lost'}</strong> : s.hit === false ? <strong class="tough">Lost</strong> : null}<button class="icon-btn" aria-label={`Delete ${s.name}`} onClick={() => drop(s)}><Icon n="trash" size={17} /></button></header><ul class="legs">{s.legs.map(l => <Leg key={l.id} l={l} prog />)}</ul></article>;
  if (!all.length) return null; return <>{open.length > 0 && <Section title="Open slips"><div class="cards">{open.map(s => <One key={s.id} s={s} />)}</div></Section>}
    {done.length > 0 && <Section title="Finished slips" note={graded.length ? `${graded.filter(s => s.hit).length} of ${graded.length} won, ${signed(total, 0).replace(/^([+−])/, '$1$')} on paper.` : null}><div class="cards">{done.slice(0, 12).map(s => <One key={s.id} s={s} />)}</div>{done.length > 12 && <p class="note">Showing the latest 12 of {done.length}.</p>}</Section>}</>;
}

// ---------------------------------------------------------------- what could happen
export function simulate({ roll, stake, per, days, p, pay, runs = 4000, seed = 7 }) {
  const r = rng(seed), N = Math.max(1, Math.min(60, Math.round(days))), end = Array.from({ length: N + 1 }, () => new Float64Array(runs)); let broke = 0;
  for (let i = 0; i < runs; i++) { let b = roll; end[0][i] = b; for (let d = 1; d <= N; d++) { for (let k = 0; k < per; k++) { if (b < stake) break; b += r() < p ? stake * (pay - 1) : -stake; } end[d][i] = b; } if (b < stake) broke++; }
  const at = (d, q) => { const a = end[d]; return a[Math.min(runs - 1, Math.floor(q * runs))]; }; end.forEach(a => a.sort()); const line = (q) => end.map((_, d) => at(d, q)); return { lo: line(0.1), mid: line(0.5), hi: line(0.9), broke: broke / runs, up: end[N].filter(v => v > roll).length / runs, days: N, mean: roll + N * per * stake * (p * pay - 1) };
}
// What a slip like this really pays: every leg at Kalshi's asking price, fee included.
export const usualPay = slipPay;
function What() {
  const b = S.user?.bank || {}, d = S.user?.draft || [], lad = useMemo(() => readyDays().flatMap(([, l]) => l).find(s => s.key === 'double'), [S.slate]), legs = d.length ? d.map(freshLeg) : lad?.legs, p = legs ? chanceAll(legs) : 0.5, normal = legs ? usualPay(legs) : 1.95, num = (k, lo, hi) => Math.max(lo, Math.min(hi, +b[k] || lo)), pay = +b.pay > 1 ? +b.pay : normal;
  const args = { roll: num('roll', 1, 1e6), stake: num('stake', 0.1, 1e5), per: num('per', 1, 20), days: num('days', 3, 60), p, pay }, r = useMemo(() => simulate(args), [JSON.stringify(args)]), F = (k, t, ph = '') => <label key={k}><span>{t}</span><input inputmode="decimal" value={b[k] ?? ''} placeholder={ph} onInput={(e) => save({ bank: { ...S.user.bank, [k]: e.currentTarget.value.replace(/[^\d.]/g, '') } })} /></label>, diff = Math.abs(r.mean - args.roll);
  return <Section title="What could happen" note={`Bets ${d.length ? 'the slip you are building' : 'a slip like the Daily double'} (${pc(p)} to hit) again and again, 4,000 times over. It shows how far luck can swing, not what will happen.`}><div class="fields">{F('roll', 'Bankroll, $')}{F('stake', 'Each slip, $')}{F('per', 'Slips a day')}{F('days', 'Days')}{F('pay', 'It pays', `${normal.toFixed(2)}x`)}</div><Fan days={r.days} lo={r.lo} mid={r.mid} hi={r.hi} start={args.roll} />
    <p>{pc(r.up)} of runs finish ahead. {r.broke >= 0.005 ? `${pc(r.broke)} run out of money.` : 'Almost none run out of money.'} On average you {r.mean >= args.roll ? 'gain' : 'lose'} ${diff < 1 ? diff.toFixed(2) : Math.round(diff)}, because {pay * p >= 1 ? `${pay.toFixed(2)}x is more than the fair ${multi(p)}` : `a usual payout (${pay.toFixed(2)}x) is under the fair ${multi(p)}`}.</p></Section>;
}
export function Slips() {
  return <><Top title="Slips" sub="Build your own or start from a ready-made one." right={<Fresh />} />{matchMedia('(min-width: 1360px)').matches ? null : <Section title="Your slip"><Draft /></Section>}<Saved /><Fire /><Section title="Ready-made" note="One set a day, by the date at the tournament. Built from matches still to come, one leg a match."><Ready /></Section><Section title="Long shots" note="Underdogs with an 8 to 33% chance and the facts on their side."><Long /></Section><What /></>;
}
