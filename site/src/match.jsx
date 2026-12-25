import { useState } from 'preact/hooks';
import { MARGIN, centsToAm, judge, readPrice } from '../../engine/core/price.mjs';
import { RULE } from '../../engine/core/tuned.mjs';
import { minutesIn } from '../../engine/core/rate.mjs';
import { isOn, isOver, isPre, matchOf, nowOf, sideOf, winOf } from './data.js';
import { S, toast, turnSheet } from './store.js';
import { save, uid } from './user.js';
import { AddBtn, Btn, Chip, Flag, Fold, Prog, Rank, Ruler, Score, Section, Seg, Sheet, Surf, Who, legFrom } from './ui.jsx';
import { Duel } from './charts.jsx';
import { Why, whyFor } from './today.jsx';
import { Numbers, RecentMatches } from './player.jsx';
import { SURFACE, onSurf, hisOf, hours, lastName, ordinal, pc, plural, roundOf, seed, setText, sky, when } from './fmt.js';

export const WHY = [['matchup', 'The matchup'], ['surface', 'The surface'], ['form', "How they're playing"], ['tired', 'Tired or hurt opponent'], ['other', 'Something else']];
export function MatchSheet({ id }) {
  const s = sideOf(id); if (!s) return <Sheet title="Match"><p class="note">This match isn't on the schedule any more. The Record tab keeps every pick.</p></Sheet>; const m = s.m, n = nowOf(m), over = isOver(m), on = isOn(m), w = winOf(m), o = m.sides[1 - s.i], where = [m.court, SURFACE[m.sf] === 'Indoor hard' ? '' : sky(m)].filter(Boolean).join('. ');
  return <Sheet title={`${lastName(m.na)} v ${lastName(m.nb)}`} head={<div class="match-head"><h2>{m.sides.map(x => <span key={x.id} class={over && w && (w === 1) !== (x.i === 0) ? 'out' : ''}><Flag c={x.pl.c} size={34} /><Who pid={x.pid} n={x.pl.n} />{seed(x.pl) ? <em>{x.pl.rk}</em> : null}{(on || over) && n.sets?.length ? <Score m={m} i={x.i} /> : <b>{pc(x.p)}</b>}</span>)}</h2><p>{m.ev}, {roundOf(m).toLowerCase()}. <Surf sf={m.sf}>{SURFACE[m.sf]}</Surf>. {over ? (w === 0 ? 'Not played' : 'Played') : on ? 'On now' : `${when(m)[0].toUpperCase()}${when(m).slice(1)}`}{where ? `. ${where}` : ''}{m.bo === 5 ? '. Best of five sets' : ''}</p></div>}>
    <Seg items={m.sides.map(x => [String(x.i), lastName(x.pl.n)])} value={String(s.i)} onPick={(i) => turnSheet(`${m.id}.${i}`)} label="Whose side" />
    {!isPre(m) && <Prog s={s} />}
    <Chance s={s} />
    {s.f && <Matchup s={s} />}
    {isPre(m) && s.p != null && <Prices m={m} />}
    {isPre(m) && s.k != null && <PriceCheck key={s.id} s={s} />}
    {isPre(m) && s.p != null && <Call s={s} />}
    {m.met?.length > 0 && <Met s={s} />}
    {s.f && <Court s={s} o={o} />}
    <RecentMatches pid={s.pid} name={s.pl.n} />
    <Section title="Last 12 months"><Numbers ids={[s.pid, s.oid]} /></Section>
  </Sheet>;
}
const LABEL = { points: 'Points against results', luck: 'Luck lately', surface: 'This surface', young: 'Youth', idle: 'Weeks off' };
// The price, and what each fact adds to it, in points that sum to the change
export function parts(s) { if (!s.f || s.k == null || s.m.lv < 2 || s.m.fz) return null; const raw = Object.keys(LABEL).map(k => [k, RULE[k] * s.f[k]]), sum = raw.reduce((t, [, v]) => t + v, 0), move = 100 * (s.p - s.k); return raw.map(([k, v]) => [k, sum ? v / sum * move : 0]).filter(([, v]) => Math.abs(v) >= .05).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])); }
function Chance({ s }) {
  const m = s.m, h = hisOf(m.sex), list = whyFor(s), ps = parts(s), gap = s.gap == null ? null : 100 * s.gap, over = isOver(m); if (s.p == null) return <Section title="Chance"><p class="lead">Nobody has priced this match, and not enough is known about {s.pl.S == null ? h.him : 'the other player'} to say.</p></Section>;
  return <Section title={isPre(m) ? 'Will it happen?' : 'Before the match'}><p class="hero"><strong>{pc(s.p)}</strong> <span>chance to win</span></p>
    <p class="lead">{s.src === 'own' ? <>Nobody has priced this match yet, so this is the site's own number, from ratings alone. Expect it to move once Kalshi opens.</> : m.lv < 2 ? <>That's Kalshi's price. At second-tier events nothing we know adds to it.</> : Math.abs(gap) < .5 ? <>The price says {pc(s.k, 1)}, and the facts agree.</> : <>The price says <strong>{pc(s.k, 1)}</strong>. What prices tend to miss {gap > 0 ? 'adds' : 'takes off'} <strong class={gap > 0 ? 'soft' : 'tough'}>{Math.abs(gap).toFixed(1)} points</strong>{gap >= 3 && !over ? `, enough to call ${h.him} underrated` : ''}.</>}</p>
    {list.length > 0 && <Why list={list.slice(0, 7)} />}
    {ps?.length > 0 && <Fold title="How the number is built"><table class="mini"><tbody><tr><th scope="row">Kalshi's price</th><td>{pc(s.k, 1)}</td></tr>{ps.map(([k, v]) => <tr key={k}><th scope="row">{LABEL[k]}</th><td class={v > 0 ? 'soft' : 'tough'}>{v > 0 ? '+' : '−'}{Math.abs(v).toFixed(1)}</td></tr>)}<tr><th scope="row"><strong>Our chance</strong></th><td>{pc(s.p, 1)}</td></tr></tbody></table><p class="note">Learned on matches before June 2025, tested on 9,360 tour matches since at Kalshi's real prices, then refreshed for 2027. Everything else we tried, from past meetings to home crowds, added nothing.</p></Fold>}</Section>;
}
function Matchup({ s }) {
  const m = s.m, h = hisOf(m.sex), opp = lastName(s.foe.n), [sv, rt] = s.sv, mu = s.f ? { m: [.637, .649, .616, .655], w: [.569, .570, .552, .586] }[m.sex]['HICG'.indexOf(m.sf)] : .6, pool = m.lv === 1 ? 'players ranked 101 to 400' : 'the top 100';
  return <Section title={`Against ${s.foe.n}`}>{s.soft && <><div class="big-rank"><Rank r={s.soft.all} long /><Ruler r={s.soft.all} /><div class="ends"><span>Hardest</span><span>Easiest</span></div></div>
    <p class="lead">On {onSurf(m.sf)}, {opp} serves like {ordinal(s.soft.serve)} and returns like {ordinal(s.soft.ret)} of 100. The yardstick is {pool}.</p></>}
    <Duel rows={[{ t: `Points ${h.he} should win on ${h.his} serve`, v: sv, avg: mu, lo: .4, hi: .8, note: `against ${opp}'s return` }, { t: `Points ${h.he} should win on ${opp}'s serve`, v: rt, avg: 1 - mu, lo: .2, hi: .6, note: `with ${h.his} return` }]} /></Section>;
}
function Prices({ m }) {
  return <Section title="Price and chance" note={m.q ? null : 'Kalshi opens most matches the day before.'}><div class="ladder" role="table"><div class="ladder-head" role="row"><span>To win</span><span>Chance</span><span>Pay up to</span><span /></div>{m.sides.map(s => <div key={s.id} role="row" class="rung"><span><strong>{lastName(s.pl.n)}</strong><em>{s.ask != null ? `Kalshi asks ${Math.round(s.ask)}¢` : 'No price yet'}</em></span><span class="rung-p"><i style={{ width: `${100 * s.p}%` }} /><b>{pc(s.p)}</b></span><span>{s.max > 0 ? <><strong>{s.max}¢</strong><em>{centsToAm(s.max)}</em></> : ''}</span><AddBtn leg={legFrom(s)} /></div>)}</div>
    <p class="note">“Pay up to” is the sticker price that leaves you {MARGIN[m.q ? 'kal' : 'own']}¢. Kalshi adds a fee of up to 1.75¢ on top. If a player stops injured after the first ball, the other one wins the bet. Other places can have their own rules.</p></Section>;
}
function PriceCheck({ s }) {
  const [text, setText] = useState(''), [msg, setMsg] = useState(null), h = hisOf(s.m.sex);
  const go = (e) => { e.preventDefault(); const c = readPrice(text); if (c == null) { setMsg({ bad: true, t: 'Type a price like 52, -108 or +120.' }); return; } const j = judge(c, s.p, s.src), abs = Math.abs(j.gap), it = `${h.His} real chance is about ${pc(s.p)}.`, l = legFrom(s); setMsg({ good: j.good, leg: l, t: j.good ? `Good price: ${abs}¢ under. ${it}` : j.gap > 0 ? `Skip: only ${abs}¢ under, and it needs ${j.need}¢. ${it}` : j.gap === 0 ? `Skip: no room at all. ${it}` : `Skip: ${abs}¢ too expensive. ${it}` });
    const last = S.user.checks.find(x => x.id0 === l.id); if (!last || last.cents !== c) save({ checks: [{ id: uid(), id0: l.id, at: new Date().toISOString(), mid: l.mid, i: l.i, pid: l.pid, oid: l.oid, n: l.n, o: l.o, c: l.c, ev: l.ev, p: l.p, k: l.k, src: l.src, cents: c, good: j.good, start: l.start, d: l.d, hit: null, close: null }, ...S.user.checks] }); };
  return <Section title="Check a Novig price" note={`Type what Novig is asking for ${lastName(s.pl.n)} to win. Check bad ones too, so you learn how often Novig is cheaper.`}><form class="check" onSubmit={go}><input value={text} onInput={(e) => { setText(e.currentTarget.value); setMsg(null); }} autocomplete="off" autocapitalize="off" placeholder="52, -108 or +120" aria-label="Novig's price" /><Btn kind="fill">Check</Btn></form>{msg && <div class={`verdict ${msg.good ? 'good' : msg.bad ? 'warn' : 'bad'}`} role="status"><span>{msg.t}</span>{msg.leg && <AddBtn leg={msg.leg} />}</div>}</Section>;
}
function Call({ s }) {
  const l = legFrom(s), have = S.user?.reads.find(r => (r.mid === l.mid || matchOf(r)?.id === l.mid) && r.hit == null && !r.void), [open, setOpen] = useState(false);
  const add = (why) => { save({ reads: [{ id: uid(), at: new Date().toISOString(), mid: l.mid, i: l.i, pid: l.pid, oid: l.oid, n: l.n, o: l.o, c: l.c, ev: l.ev, p: l.p, k: l.k, src: l.src, why, start: l.start, d: l.d, hit: null, close: null }, ...S.user.reads] }); setOpen(false); toast('Saved. It gets graded after the match.'); };
  return <Section title="Your read" note={have ? null : 'When you see something, call it here. The Record tab shows which kinds of reads you win.'}>{have ? <p class="verdict good">You like {have.n}: {(WHY.find(x => x[0] === have.why) || WHY[4])[1].toLowerCase()}. <button class="link" onClick={() => save({ reads: S.user.reads.filter(r => r !== have) })}>Undo</button></p> : open ? <div class="chips wrap">{WHY.map(([k, t]) => <Chip key={k} onClick={() => add(k)}>{t}</Chip>)}</div> : <Btn onClick={() => setOpen(true)}>I like {lastName(s.pl.n)}</Btn>}</Section>;
}
function Met({ s }) { const m = s.m, mine = s.i ? 2 : 1, [a, b] = s.h2h || [0, 0]; return <Section title="Past meetings" note={a === b ? `They have split ${plural(a + b, 'match', 'matches')}.` : `${lastName(a > b ? s.pl.n : s.foe.n)} leads ${Math.max(a, b)} to ${Math.min(a, b)}. Interesting, but once you know both levels it says almost nothing about the next one.`}><ul class="form long">{m.met.map(([d, w, sf, ev, score], i) => <li key={i}><span>{new Date(d * 864e5).toLocaleDateString([], { month: 'short', year: '2-digit', timeZone: 'UTC' })}</span><span>{ev.split(' - ')[0]}, {SURFACE[sf].toLowerCase()}</span><strong class={w === mine ? 'soft' : 'tough'}>{w === mine ? 'Won' : 'Lost'}</strong>{score ? <em>{w === mine ? score : `${lastName(s.foe.n)} ${score}`}</em> : null}</li>)}</ul></Section>; }
function Court({ s, o }) { const day = Date.parse(s.m.start) / 864e5, row = (x) => { const r = (x.pl.rec || []).filter(q => day - q[0] >= 0 && day - q[0] <= 14.4), off = x.pl.last ? day - x.pl.last : null; return [lastName(x.pl.n), r.length, minutesIn(x.pl, day, 14), off]; }; return <Section title="Time on court"><table class="data"><thead><tr><th scope="col">Last two weeks</th><th scope="col">Matches</th><th scope="col">On court</th><th scope="col">Rest</th></tr></thead><tbody>{[s, o].map(x => { const [n, c, min, off] = row(x); return <tr key={x.id}><td class="wrap">{n}</td><td>{c}</td><td>{c ? hours(min) : 'none'}</td><td>{off == null ? '' : off > 399 ? 'over a year' : off < 1.5 ? '1 day' : `${Math.round(off)} days`}</td></tr>; })}</tbody></table><p class="note">Hours are worked out from the games played. Tired legs cost less than people think: over 35,000 matches, long days before a match were already in the price. Three weeks or more without a match is what prices miss.</p></Section>; }
export { setText };
