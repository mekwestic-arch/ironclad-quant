import { useMemo, useState } from 'preact/hooks';
import { isOut } from '../../engine/core/espn.mjs';
import { longShots, readySlips } from '../../engine/core/lists.mjs';
import { slipsNow } from '../../engine/core/week.mjs';
import { chanceAll, links, rng, splitTwo } from '../../engine/core/slips.mjs';
import { MARGIN, centsToAm } from '../../engine/core/price.mjs';
import { liveChance, meanFor } from '../../engine/core/live.mjs';
import { liveStat } from './data.js';
import { S, closeSheet, openSheet, toast } from './store.js';
import { save, uid } from './user.js';
import { Btn, Empty, Icon, Jersey, Section, Sheet, legFrom, openPlayer, toggleLeg, AddBtn } from './ui.jsx';
import { Fan } from './charts.jsx';
import { Fresh, Prog, Top, inView, isOn, pickLists, stateOf } from './week.jsx';
import { SHORT, legShort, legText, multi, pc, plural, sideOf, signed, teamName, weekName, when } from './fmt.js';

const legMax = (l) => Math.max(1, l.max ?? Math.floor(100 * l.p - (MARGIN[l.src] ?? 6)));
export function slipMath(legs) { const p = chanceAll(legs, S.slate), limit = legs.reduce((s, l) => s * legMax(l) / 100, 1), flat = legs.reduce((s, l) => s * l.p, 1); return { p, limit, flat, weak: [...legs].sort((a, b) => a.p - b.p)[0], same: new Set(legs.map(l => l.gid)).size < legs.length, link: links(legs, S.slate) }; }
const openGames = () => new Set((S.slate?.games || []).filter(g => !isOn(g) && !g.lock).map(g => g.id));
function openSlate() { const sl = S.slate, on = openGames(); return !sl ? null : { ...sl, games: sl.games.filter(g => on.has(g.id)), plays: sl.plays.filter(p => on.has(p.gid)) }; }
// The slips and long shots that get saved and graded. When the week's lists run out of games, new ones from the games that are left.
export function readyNow() { const left = openSlate(); if (!left?.plays.length) return []; const { lk, mt, td } = pickLists(), order = Object.keys(SLIP_NAME), a = slipsNow(S.slate, openGames(), { lk, mt, td }), b = a.length < order.length ? readySlips(left) : []; return order.map(k => a.find(s => s.key === k) || b.find(s => s.key === k)).filter(Boolean); }
export function longNow() { const left = openSlate(); if (!left?.plays.length) return []; const on = openGames(), a = longShots(S.slate).filter(p => on.has(p.gid)), have = new Set(a.map(p => p.pid)), b = on.size < S.slate.games.length ? longShots(left).filter(p => !have.has(p.pid)) : []; return [...a, ...b].slice(0, 8).sort((x, y) => y.leg.p - x.leg.p); }

export const gone = (l) => { const x = S.slate?.inj.get(l.pid); return !!x && isOut(x.status) && Date.parse(l.start) > Date.now(); };
export function Leg({ l, remove = null, prog = false }) { return <li class="leg"><button class="leg-main" onClick={() => l.pid && openPlayer(`${l.pid}.${l.s}`)}><Jersey t={l.t} num={l.num || S.base?.players[l.pid]?.num} size={32} /><span class="row-text"><strong>{l.n}</strong><span>{legText(l)}{l.start && !prog ? `, ${when(l.start)}` : ''}</span>{gone(l) && <span class="tough">Ruled out</span>}</span></button>{l.void ? <span class="note">Void</span> : prog && l.hit != null ? <strong class={l.hit ? 'soft' : 'tough'}>{l.hit ? 'Hit' : 'Missed'}{l.v != null ? `, ${l.v}` : ''}</strong> : <strong>{l.p != null ? pc(l.p) : ''}</strong>}{remove && <button class="icon-btn" aria-label={`Remove ${l.n}`} onClick={remove}><Icon n="close" size={17} w={2.2} /></button>}{prog && l.hit == null && !l.void && <Prog l={l} />}</li>; }

// ---------------------------------------------------------------- the slip you're building
const last = (n) => n.split(' ').slice(1).join(' ') || n, pairText = ([a, b]) => `${last(a.n)} (${legShort(a)}) and ${last(b.n)} (${legShort(b)})`;
export function Draft({ inSheet = false }) {
  const d = S.user?.draft || [], [stake, setStake] = useState(''), [pay, setPay] = useState(''), [split, setSplit] = useState(false), key = d.map(l => l.id).join(), m = useMemo(() => (d.length ? slipMath(d) : null), [key, S.slate]), two = useMemo(() => (split && d.length >= 4 ? splitTwo(d, S.slate) : null), [split, key]);
  if (!d.length) return <Empty title="Your slip is empty">Tap + on any line to add it. The chance that every leg hits updates as you go.</Empty>; const late = d.filter(l => Date.parse(l.start) <= Date.now()), lim = Math.floor(100 * m.limit), help = m.link.help[0], fight = m.link.fight[0];
  const track = (legs, name) => { const p = chanceAll(legs, S.slate), mult = legs === d && +pay > 1 ? +pay : +(1 / legs.reduce((s, l) => s * legMax(l) / 100, 1)).toFixed(2); return { id: uid(), at: new Date().toISOString(), name, stake: +stake > 0 ? +stake : 10, pay: mult, p: +p.toFixed(4), legs: legs.map(l => ({ ...l, v: null, hit: null })), hit: null, done: false }; };
  const stop = () => { if (!late.length) return false; toast(`${late[0].n}'s game has started. Remove that leg first.`); return true; }, keep = () => { if (stop()) return; save({ slips: [track(d, d.length === 1 ? 'Single' : `${d.length}-leg slip`), ...S.user.slips], draft: [] }); toast('Saved on paper. It settles itself after the games.'); if (inSheet) closeSheet(); }, keepTwo = () => { if (stop()) return; save({ slips: [track(two.a, 'Split slip, first half'), track(two.b, 'Split slip, second half'), ...S.user.slips], draft: [] }); setSplit(false); toast('Saved both halves on paper.'); };
  return <div class="slip"><ul class="legs">{d.map(l => <Leg key={l.id} l={l} remove={() => toggleLeg(l)} />)}</ul>
    <div class="slip-sum"><p class="hero"><strong>{pc(m.p, m.p < 0.1 ? 1 : 0)}</strong> <span>chance {d.length === 1 ? 'it hits' : d.length === 2 ? 'both hit' : `all ${d.length} hit`}</span></p>
      <p>A fair payout is <strong>{multi(m.p)}</strong>. {lim >= 2 ? <>Take it at <strong>{multi(m.limit)} or better</strong> ({lim}¢ or less).</> : null}</p>
      {help && <p class="tie good"><Icon n="up" size={15} w={2.2} /><span>{pairText(help)} help each other.</span></p>}{fight && <p class="tie bad"><Icon n="down" size={15} w={2.2} /><span>{pairText(fight)} get in each other's way.</span></p>}
      <p class="note">{d.length > 1 ? `The weakest leg is ${m.weak.n}, ${legShort(m.weak)} (${pc(m.weak.p)}). ` : ''}{m.same && Math.abs(m.p - m.flat) >= 0.01 ? `Legs from the same game are figured together: apart they'd be ${pc(m.flat)}. ` : ''}{late.length ? `${late.map(l => l.n).join(' and ')} already started. ` : ''}</p>{d.some(gone) && <p class="verdict bad">{d.filter(gone).map(l => l.n).join(' and ')} {d.filter(gone).length > 1 ? 'are' : 'is'} ruled out. Remove that leg.</p>}</div>
    {d.length >= 4 && (two ? <div class="split"><h3>Split in two</h3>{[['First', two.a, two.pa], ['Second', two.b, two.pb]].map(([t, legs, p]) => <p key={t}><strong>{t} slip, {pc(p)}:</strong> {legs.map(l => `${l.n} ${legShort(l)}`).join('; ')}.</p>)}<p>At least one hits <strong>{pc(two.any)}</strong> of the time, both {pc(two.both)}. As one slip it's {pc(m.p)}.</p><div class="btns"><Btn onClick={keepTwo}>Save both on paper</Btn><Btn kind="text" onClick={() => setSplit(false)}>Keep it as one</Btn></div></div> : <Btn onClick={() => setSplit(true)}>Split it in two</Btn>)}
    <form class="save-slip" onSubmit={(e) => { e.preventDefault(); keep(); }}><label><span>Stake</span><input inputmode="decimal" value={stake} placeholder="$10" onInput={(e) => setStake(e.currentTarget.value.replace(/[^\d.]/g, ''))} /></label><label><span>Payout</span><input inputmode="decimal" value={pay} placeholder={multi(m.limit)} onInput={(e) => setPay(e.currentTarget.value.replace(/[^\d.]/g, ''))} /></label><Btn kind="fill">Save on paper</Btn></form>
    <div class="btns"><Btn kind="text" onClick={() => { const was = d; save({ draft: [] }); toast('Slip cleared.', () => save({ draft: was })); }}>Clear</Btn></div></div>;
}
export const SlipSheet = () => <Sheet title="Your slip" head={<div class="sheet-head"><div><h2>Your slip</h2></div></div>}><Draft inSheet /></Sheet>;
export function SlipBar() { const d = S.user?.draft || []; if (!d.length || S.tab === 'slips' || S.sheet) return null; const p = chanceAll(d, S.slate); return <button class="slip-bar" onClick={() => openSheet('s', 'draft')}><span><strong>{plural(d.length, 'leg')}</strong> on your slip</span><strong>{pc(p, p < 0.1 ? 1 : 0)}</strong></button>; }

// ---------------------------------------------------------------- ready-made, long shots, live
export const SLIP_NAME = { ladder: 'Weekly ladder', stack: 'Quarterback stack', four: 'Likely four', td: 'Touchdown two', match: 'Matchup three' };
function Ready() {
  const list = useMemo(readyNow, [S.slate, openGames().size]); if (!list.length) return <Empty title="Nothing to build from yet">Ready-made slips appear once this week's prices are posted.</Empty>;
  const rec = S.record?.sum.slips || {}, runs = (S.record?.weeks || []).map(n => n.slips.find(s => s.key === 'ladder')?.hit).filter(h => h != null).reverse(), streak = runs.findIndex(h => !h) < 0 ? runs.length : runs.findIndex(h => !h);
  return <div class="cards">{list.map(s => { const r = rec[s.key], legs = s.legs.map(l => { const p = S.slate.plays.find(x => x.gid === l.gid && x.pid === l.pid && x.s === l.s), q = p.rungs.find(x => x.k === l.k); return legFrom(p, q); }).sort((a, b) => b.p - a.p); return <article class="card ready" key={s.key}><header><div><h3>{s.name}</h3><p class="note">{s.note}</p></div><strong class="ready-p">{pc(s.p)}</strong></header><ul class="legs">{legs.map(l => <Leg key={l.id} l={l} />)}</ul><p class="note">Fair payout {multi(s.p)}.{r?.n ? ` Hit ${r.hits} of ${plural(r.n, 'week')} this season; prices implied ${Math.round(r.exp)}.` : ''}{s.key === 'ladder' && streak >= 2 ? ` It has hit ${streak} weeks in a row.` : ''}</p><Btn onClick={() => { save({ draft: legs }); window.scrollTo({ top: 0, behavior: 'smooth' }); toast('Loaded into your slip.'); }}>Use this slip</Btn></article>; })}</div>;
}
function Long() {
  const list = useMemo(longNow, [S.slate, openGames().size]); if (!list.length) return <Empty title="No long shots right now" />;
  return <div class="group">{list.map(p => { const w = S.slate.players.get(p.pid), l = legFrom(p, p.leg); return <div class="row" key={p.id}><button class="row-main" onClick={() => openPlayer(`${p.pid}.${p.s}`)}><Jersey t={w.team} num={w.pl.num} size={34} /><span class="row-text"><strong>{w.pl.n}</strong><span>{legShort(l)}, {sideOf(w.game, w.team)} {teamName(w.opp)}<br />{p.did >= 5 ? 'Done it 5 or more times' : `Done it ${p.did === 1 ? 'once' : p.did === 2 ? 'twice' : `${p.did} times`} this season`}</span></span><span class="row-side"><strong>{pc(p.leg.p)}</strong><span class="note">{p.leg.max > 0 ? `up to ${p.leg.max}¢` : centsToAm(100 * p.leg.p)}</span></span></button><AddBtn leg={l} /></div>; })}</div>;
}
// Players on their way to a number the prices gave them little chance of before the game.
export function hot() {
  const out = []; (S.slate?.games || []).forEach(g => { const sc = stateOf(g), box = S.boxes.get(g.id); if (!sc || sc.state !== 'in' || !box) return; const wp = sc.wp ?? box.wp;
    S.slate.players.forEach(w => { if (w.gid !== g.id) return; w.plays.forEach(p => { if (!['PASS', 'RUSH', 'CAR', 'RECY', 'REC', 'R+R', 'PTD', 'CMP'].includes(p.s)) return; const st = liveStat(g.id, p.pid, p.s); if (!st?.seen || !(st.v > 0)) return; const mean = p.mean ?? (p.mean = meanFor(p.s, w.pl.p, p.k, p.p)), up = p.rungs.filter(r => r.k > st.v && r.p <= 0.3).map(r => ({ r, live: liveChance({ stat: p.s, k: r.k, mean, has: st.v, period: sc.period, seconds: sc.clock, wp: wp == null ? null : w.home ? wp : 1 - wp }).p })).filter(x => x.live >= 0.35 && x.live >= 2 * x.r.p); if (up.length) { const b = up.at(-1); out.push({ p, w, sc, v: st.v, k: b.r.k, live: b.live, was: b.r.p }); } }); }); });
  const seen = new Set(); return out.sort((a, b) => b.live / b.was - a.live / a.was).filter(x => (seen.has(x.p.pid) ? false : seen.add(x.p.pid))).slice(0, 8);
}
function Fire() { const running = (S.slate?.games || []).some(g => stateOf(g)?.state === 'in'); if (!running) return null; const list = hot(); return <Section title="Catching fire" note="On now, and well on the way to a number that looked unlikely before kickoff. The live chance counts the time left and who's winning.">{list.length ? <div class="group">{list.map(x => <div class="row" key={x.p.id}><button class="row-main" onClick={() => openPlayer(`${x.p.pid}.${x.p.s}`)}><Jersey t={x.w.team} num={x.w.pl.num} size={34} /><span class="row-text"><strong>{x.w.pl.n}</strong><span>{x.v} {SHORT[x.p.s]}, {x.sc.detail}. {x.k}+ was {pc(x.was)}.</span></span><span class="row-side"><strong class="soft">{pc(x.live)}</strong><span class="note">for {x.k}+</span></span></button></div>)}</div> : <p class="note">Nobody yet. This checks every 40 seconds.</p>}</Section>; }

// ---------------------------------------------------------------- saved slips
const net = (s) => (s.hit == null || !s.pay ? 0 : s.hit ? s.stake * (s.pay - 1) : -s.stake);
function Saved() {
  const all = S.user?.slips || [], open = all.filter(s => !s.done), done = all.filter(s => s.done), graded = done.filter(s => s.hit != null), total = graded.reduce((s, x) => s + net(x), 0), drop = (s) => { save({ slips: S.user.slips.filter(x => x.id !== s.id) }); toast('Slip deleted.', () => save({ slips: [s, ...S.user.slips].sort((a, b) => String(b.at).localeCompare(String(a.at))) })); };
  const One = ({ s }) => <article class="card saved"><header><div><h3>{s.name}</h3><p class="note">{s.legs[0]?.wk ? `${weekName(s.legs[0].wk)}. ` : ''}${s.stake} at {s.pay ? `${(+s.pay).toFixed(2)}x` : 'no payout'}{s.p ? `, ${pc(s.p)} chance` : ''}.</p></div>{s.done ? <strong class={s.hit ? 'soft' : s.hit === false ? 'tough' : ''}>{s.hit == null ? 'Void' : s.hit ? `Won $${net(s).toFixed(0)}` : 'Lost'}</strong> : s.hit === false ? <strong class="tough">Lost</strong> : null}<button class="icon-btn" aria-label={`Delete ${s.name}`} onClick={() => drop(s)}><Icon n="trash" size={17} /></button></header><ul class="legs">{s.legs.map(l => <Leg key={l.id} l={l} prog />)}</ul></article>;
  if (!all.length) return null; return <>{open.length > 0 && <Section title="Open slips"><div class="cards">{open.map(s => <One key={s.id} s={s} />)}</div></Section>}
    {done.length > 0 && <Section title="Finished slips" note={graded.length ? `${graded.filter(s => s.hit).length} of ${graded.length} won, ${signed(total, 0).replace(/^([+−])/, '$1$')} on paper.` : null}><div class="cards">{done.slice(0, 12).map(s => <One key={s.id} s={s} />)}</div>{done.length > 12 && <p class="note">Showing the latest 12 of {done.length}.</p>}</Section>}</>;
}

// ---------------------------------------------------------------- what could happen
export function simulate({ roll, stake, per, days, p, pay, runs = 4000, seed = 7 }) {
  const r = rng(seed), N = Math.max(1, Math.min(60, Math.round(days))), end = Array.from({ length: N + 1 }, () => new Float64Array(runs)); let broke = 0;
  for (let i = 0; i < runs; i++) { let b = roll; end[0][i] = b; for (let d = 1; d <= N; d++) { for (let k = 0; k < per; k++) { if (b < stake) break; b += r() < p ? stake * (pay - 1) : -stake; } end[d][i] = b; } if (b < stake) broke++; }
  const at = (d, q) => { const a = end[d]; return a[Math.min(runs - 1, Math.floor(q * runs))]; }; end.forEach(a => a.sort()); const line = (q) => end.map((_, d) => at(d, q)); return { lo: line(0.1), mid: line(0.5), hi: line(0.9), broke: broke / runs, up: end[N].filter(v => v > roll).length / runs, days: N, mean: roll + N * per * stake * (p * pay - 1) };
}
// What a slip like this really costs: a couple of cents over the real chance on every leg.
export const usualPay = (legs) => 1 / Math.min(0.98, legs.reduce((s, l) => s * Math.min(0.99, l.p + 0.02), 1));
function What() {
  const b = S.user?.bank || {}, d = S.user?.draft || [], lad = useMemo(() => readyNow().find(s => s.key === 'ladder'), [S.slate, openGames().size]), legs = d.length ? d : lad?.legs, p = legs ? chanceAll(legs, S.slate) : 0.5, normal = legs ? usualPay(legs) : 1.92, num = (k, lo, hi) => Math.max(lo, Math.min(hi, +b[k] || lo)), pay = +b.pay > 1 ? +b.pay : normal;
  const args = { roll: num('roll', 1, 1e6), stake: num('stake', 0.1, 1e5), per: num('per', 1, 20), days: num('days', 3, 60), p, pay }, r = useMemo(() => simulate(args), [JSON.stringify(args)]), F = (k, t, ph = '') => <label key={k}><span>{t}</span><input inputmode="decimal" value={b[k] ?? ''} placeholder={ph} onInput={(e) => save({ bank: { ...S.user.bank, [k]: e.currentTarget.value.replace(/[^\d.]/g, '') } })} /></label>, diff = Math.abs(r.mean - args.roll);
  return <Section title="What could happen" note={`Bets ${d.length ? 'the slip you are building' : 'a slip like the Weekly ladder'} (${pc(p)} to hit) again and again, 4,000 times over. It shows how far luck can swing, not what will happen.`}><div class="fields">{F('roll', 'Bankroll, $')}{F('stake', 'Each slip, $')}{F('per', 'Slips a week')}{F('days', 'Weeks')}{F('pay', 'It pays', `${normal.toFixed(2)}x`)}</div><Fan days={r.days} lo={r.lo} mid={r.mid} hi={r.hi} start={args.roll} />
    <p>{pc(r.up)} of runs finish ahead. {r.broke >= 0.005 ? `${pc(r.broke)} run out of money.` : 'Almost none run out of money.'} On average you {r.mean >= args.roll ? 'gain' : 'lose'} ${diff < 1 ? diff.toFixed(2) : Math.round(diff)}, because {pay * p >= 1 ? `${pay.toFixed(2)}x is more than the fair ${multi(p)}` : `a usual payout (${pay.toFixed(2)}x) is under the fair ${multi(p)}`}.</p></Section>;
}
export function Slips() {
  return <><Top title="Slips" sub="Build your own or start from a ready-made one." right={<Fresh />} />{matchMedia('(min-width: 1360px)').matches ? null : <Section title="Your slip"><Draft /></Section>}<Saved /><Fire /><Section title="Ready-made" note="Built from games still to come. Past weeks are replayed, and extra hits can be luck."><Ready /></Section><Section title="Long shots" note="Big days the prices give a 5 to 20% chance, against soft defenses."><Long /></Section><What /></>;
}
void inView;
