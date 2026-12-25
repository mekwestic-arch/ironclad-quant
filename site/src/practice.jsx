// Practice bets on Novig's paper exchange, and what they say about each kind of pick.
import { useEffect, useRef, useState } from 'preact/hooks';
import { IDEAS } from '../../engine/core/trial.mjs';
import { score, won } from '../../engine/core/paper.mjs';
import { novigAt } from '../../engine/core/novig.mjs';
import { judge } from '../../engine/core/price.mjs';
import { LADDER_MIN } from '../../engine/core/slate.mjs';
import { START, addMoney, betOn, connect, disconnect, practice, refreshPaper } from './paper.js';
import { S, go, toast } from './store.js';
import { save, setting } from './user.js';
import { Btn, Fold, Icon, Section, Seg, legFrom, openPlayer } from './ui.jsx';
import { fitsOf, pickLists } from './tonight.jsx';
import { STAT_NAME, legText, pc, plural, shortDate } from './fmt.js';

const money = (v) => `${v < 0 ? '−' : ''}$${Math.abs(v).toFixed(2)}`, plusMoney = (v) => `${v < 0 ? '−' : '+'}$${Math.abs(v).toFixed(2)}`;
export const nameOf = (id) => ({ match: 'Matchups list', likely: 'Likely list', own: 'Your own picks' })[id] || [...IDEAS, ...(S.user?.trials || [])].find(x => x.id === id)?.tag || [...(S.user?.trials || [])].find(x => x.id === id)?.t || 'Removed idea';
export function whyBet(p, k) { const out = k === p.k ? [...(fitsOf(p) || [])] : [], ls = pickLists(); if (ls.mt.some(x => x.id === p.id) && k === p.k) out.push('match'); if (ls.lk.some(x => x.id === p.id && x.leg.k === k)) out.push('likely'); return out.length ? out : ['own']; }
export const STAKES = [[5, '$5'], [10, '$10'], [25, '$25'], [50, '$50']], stakeOf = () => S.user?.set.stake || 10;
export async function place(p, r) { const l = legFrom(p, r), q = novigAt(S.slate.players.get(p.pid).game.nov, p.pid, p.s, r.k); return practice(l, { stake: stakeOf(), why: whyBet(p, r.k), real: q?.cost ?? null }); }
const say = ({ err, bet }) => (err || (bet.state === 'filled' ? `Practice bet on: ${money(bet.paid)} to get back ${money(bet.qty / 100)}.` : bet.state === 'missed' ? 'The price was gone. Nothing was bet.' : 'Sent. Waiting for Novig to fill it.'));

// On a player's page
export function PracticeBet({ p }) {
  const nov = S.slate.players.get(p.pid).game.nov, sold = p.rungs.filter(r => r.k >= Math.min(LADDER_MIN[p.s] ?? 1, p.k) && novigAt(nov, p.pid, p.s, r.k)), [k, setK] = useState(p.k), [busy, setBusy] = useState(false), r = sold.find(x => x.k === +k) || sold.find(x => x.k === p.k) || sold[0], have = betOn(legFrom(p)), on = !!S.paper?.wallet;
  if (have) return <Section title="Practice bet"><p class="verdict good">{legText(have)}: {have.state === 'filled' ? `${money(have.paid)} to get back ${money(have.qty / 100)}` : 'sent, waiting for Novig'}. Counts for {have.why.map(nameOf).join(' and ')}.</p></Section>;
  if (!r) return <Section title="Novig"><p class="note">Novig isn't selling this right now.</p></Section>; const q = novigAt(nov, p.pid, p.s, r.k), j = judge(q.cost, r);
  return <Section title="Novig right now"><div class="idea"><select value={r.k} onChange={(e) => setK(+e.currentTarget.value)} aria-label="Which number">{sold.map(x => <option key={x.k} value={x.k}>{x.k === p.k ? `Over ${p.line}` : `${x.k}+`} {STAT_NAME[p.s]}</option>)}</select>
    <p class="lead"><strong class={j.good ? 'soft' : ''}>{q.cost.toFixed(1)}¢ with the fee.</strong> {j.good ? `Good: it's worth up to ${r.max}¢.` : `Too much: it's worth up to ${Math.max(0, r.max)}¢.`}</p>
    {on ? <><Seg items={STAKES} value={stakeOf()} onPick={(stake) => setting({ stake })} label="Practice amount" small /><div class="btns"><Btn kind="fill" disabled={busy} onClick={async () => { setBusy(true); toast(say(await place(p, r))); setBusy(false); }}>{busy ? 'Sending' : `Bet $${stakeOf()} of play money`}</Btn></div><p class="note">Counts for {whyBet(p, r.k).map(nameOf).join(' and ')}.</p></> : <div class="btns"><Btn onClick={() => go('ideas')}>Connect Novig's play money</Btn></div>}</div></Section>;
}
// On an idea: every play that fits tonight, in one tap
export function PracticeAll({ plays }) {
  const [n, setN] = useState(null), todo = plays.filter(p => !betOn(legFrom(p)) && novigAt(S.slate.players.get(p.pid).game.nov, p.pid, p.s, p.k)); if (!S.paper?.wallet || !todo.length) return null;
  const run = async () => { let ok = 0, last = ''; for (let i = 0; i < todo.length; i++) { setN(i + 1); const r = await place(todo[i], todo[i]); if (r.bet?.state === 'filled') ok++; else last = say(r); } setN(null); toast(`${ok} of ${plural(todo.length, 'practice bet')} on.${last ? ` ${last}` : ''}`); };
  return <Btn disabled={n != null} onClick={run}>{n != null ? `Sending ${n} of ${todo.length}` : `Bet $${stakeOf()} of play money on ${todo.length === 1 ? 'it' : `all ${todo.length}`}`}</Btn>;
}

function Connect() {
  const file = useRef(null), [pem, setPem] = useState(null), [id, setId] = useState(''), [msg, setMsg] = useState(null), [busy, setBusy] = useState(false);
  const submit = async (e) => { e.preventDefault(); if (!pem) { setMsg('Choose the key file first.'); return; } setBusy(true); setMsg(null); const err = await connect(pem.text, id); setBusy(false); if (err) { setMsg(err); if (S.paper?.wallet) toast(err); } else toast(`Connected. $${START.toLocaleString()} of play money is ready.`); };
  return <div class="idea"><ol class="steps"><li>Open <a href="https://paper.novig.com" target="_blank" rel="noreferrer">paper.novig.com</a> and sign in. New accounts start with $10,000 of play money.</li><li>Go to Profile, Settings, Novig API and press Create Key. A file downloads.</li><li>Choose that file here and paste the key ID shown next to it.</li></ol>
    <form class="check" onSubmit={submit}><Btn type="button" onClick={() => file.current.click()}>{pem ? pem.name : 'Choose the key file'}</Btn><input ref={file} type="file" accept=".pem,application/x-pem-file,text/plain" hidden aria-label="Key file" onChange={async (e) => { const f = e.currentTarget.files?.[0]; if (f) setPem({ name: f.name.length > 30 ? 'Key file chosen' : f.name, text: await f.text() }); }} /><input class="grow" value={id} onInput={(e) => setId(e.currentTarget.value)} placeholder="Key ID" aria-label="Key ID" autocomplete="off" autocapitalize="off" spellcheck={false} /><Btn kind="fill" disabled={busy}>{busy ? 'Connecting' : 'Connect'}</Btn></form>{msg && <p class="verdict bad" role="status">{msg}</p>}
    <p class="note">Play money only: this site can't reach the real exchange with a key. The key stays in this browser, isn't in your backup, and nobody else who opens the site can use it.</p></div>;
}
export function Practice() {
  const P = S.paper, bets = S.user?.paper || [], all = score(bets), [busy, setBusy] = useState(false); useEffect(() => { refreshPaper(); }, []); if (!P) return null;
  const groups = [...new Set(bets.flatMap(b => b.why))].map(id => ({ id, r: score(bets.filter(b => b.why.includes(id))) })).filter(g => g.r.n || g.r.open).sort((a, b) => b.r.n - a.r.n || b.r.open - a.r.open);
  return <Section title="Practice money" note={P.wallet ? 'Play-money bets on Novig’s paper exchange, sorted by why you made them.' : 'Bet tonight’s picks on Novig’s paper exchange, and see which kinds of picks make money before you risk any.'}>
    {!P.wallet ? <Connect /> : <><dl class="tiles"><div><dt>Balance</dt><dd>{P.balance == null ? '…' : money(P.balance)}<em>on this device</em></dd></div><div><dt>Won or lost</dt><dd class={all.n ? (all.money >= 0 ? 'soft' : 'tough') : ''}>{plusMoney(all.money)}<em>{plural(all.n, 'finished bet')}</em></dd></div><div><dt>Hit</dt><dd>{all.n ? pc(all.hits / all.n) : '0'}<em>{all.n ? `needed ${pc(all.need)}` : 'none finished'}</em></dd></div><div><dt>In play</dt><dd>{all.open}<em>waiting on games</em></dd></div></dl>
      {P.err && <p class="verdict bad" role="status">{P.err}</p>}
      <div class="btns"><Seg items={STAKES} value={stakeOf()} onPick={(stake) => setting({ stake })} label="Amount per bet" small fit /><Btn disabled={busy} onClick={async () => { setBusy(true); const e = await addMoney(1000); setBusy(false); toast(e || 'Added $1,000 of play money.'); }}>Add $1,000</Btn></div></>}
    {groups.length > 0 && <div class="scroll"><table class="data"><thead><tr><th scope="col">Why</th><th scope="col">Bets</th><th scope="col">Hit</th><th scope="col">Needed</th><th scope="col">Won</th></tr></thead><tbody>{groups.map(({ id, r }) => <tr key={id}><td class="wrap">{nameOf(id)}</td><td>{r.n}{r.open ? ` + ${r.open}` : ''}</td><td>{r.n ? pc(r.hits / r.n) : ''}</td><td>{r.n ? pc(r.need) : ''}</td><td class={r.n ? (r.money >= 0 ? 'soft' : 'tough') : ''}>{r.n ? plusMoney(r.money) : ''}</td></tr>)}</tbody></table></div>}
    {all.gap != null && <p class="note">{Math.abs(all.gap) < 0.3 ? 'The paper exchange has charged about the same as the real one.' : `The paper exchange has charged ${Math.abs(all.gap).toFixed(1)}¢ ${all.gap > 0 ? 'more' : 'less'} than the real one on average, so real money would have done a little ${all.gap > 0 ? 'better' : 'worse'}.`}</p>}
    {bets.length > 0 && <div class="group folds"><Fold title={`Each practice bet (${bets.length})`}><ul class="results">{bets.slice(0, 60).map(b => <li key={b.id} class={b.hit == null ? 'na' : b.hit ? 'yes' : 'no'}><Icon n={b.hit == null ? 'flat' : b.hit ? 'check' : 'close'} size={15} w={2.4} /><button class="link plain" onClick={() => openPlayer(`${b.pid}.${b.s}`)}>{b.n}</button><span>{shortDate(b.day)}, {legText(b)} at {b.qty ? (1e4 * b.paid / b.qty).toFixed(1) : b.ask}¢</span><strong>{b.state === 'missed' ? 'not filled' : b.state === 'sent' ? 'sending' : b.void ? "didn't play" : b.hit == null ? 'in play' : plusMoney(won(b))}</strong></li>)}</ul></Fold></div>}
    {P.wallet && <button class="link" onClick={() => { disconnect(); toast('Disconnected. Your practice bets stay listed here.'); }}>Disconnect Novig from this device</button>}</Section>;
}
export { save };
