import { useRef, useState } from 'preact/hooks';
import { isOut } from '../../engine/core/espn.mjs';
import { linesAt, minutesOld, refresh } from './data.js';
import { S, VERSION, openSheet, toast, view } from './store.js';
import { backupFile, restore, setting } from './user.js';
import { Btn, Empty, Icon, Section, Seg, openPlayer } from './ui.jsx';
import { Top } from './week.jsx';
import { busy } from './players.jsx';
import { ask } from './ask.js';
import { POS, ago, hurt, plural, teamName, weekName } from './fmt.js';

const TRY = ['Best matchups for running backs', 'Slot receivers with soft matchups', 'Worst defense against slants', "Who's out this week?", 'Who is likely to score?', 'How did last week go?'];
function Ask() {
  const v = S.view, go = (text) => { const q = text.trim(); if (!q) return; view({ ask: '', askLog: [{ q, a: ask(q) }, ...v.askLog].slice(0, 6) }); };
  return <Section title="Ask"><form class="check" onSubmit={(e) => { e.preventDefault(); go(v.ask); }}><input class="grow" value={v.ask} onInput={(e) => view({ ask: e.currentTarget.value })} placeholder="A player, a team, or a question" aria-label="Your question" enterkeyhint="search" /><Btn kind="fill">Ask</Btn></form>
    {v.askLog.length === 0 ? <div class="chips wrap">{TRY.map(t => <button class="chip" key={t} onClick={() => go(t)}>{t}</button>)}</div> : <ul class="answers" aria-live="polite">{v.askLog.map((x, i) => <li key={v.askLog.length - i}><strong>{x.q}</strong><p>{x.a.t}</p>{x.a.links?.length > 0 && <div class="chips wrap">{x.a.links.map(l => <button class="chip" key={l.k + l.id} onClick={() => openSheet(l.k, l.id)}>{l.t}</button>)}</div>}</li>)}</ul>}</Section>;
}
function Injuries() {
  const [all, setAll] = useState(false), P = S.base?.players || {}, weight = (x) => (P[x.pid] ? busy(P[x.pid]) + (P[x.pid].p === 'Q' ? 10 : 0) : 0), list = (S.live?.inj || []).filter(x => P[x.pid] && P[x.pid].p !== 'K'), l = [...list].filter(x => all || weight(x) >= 6).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, all ? 999 : 6), n = list.length;
  return <Section title="Injury report" note={n ? `Players who touch the ball, newest first. Updated ${ago(minutesOld(S.live?.injAt))}.` : null}>{l.length ? <ul class="inj long">{l.map(x => <li key={x.pid}><button class="link plain" onClick={() => openPlayer(x.pid)}><strong>{x.name}</strong></button> <span>{POS[P[x.pid].p]}, {teamName(P[x.pid].t)}</span> <span class={isOut(x.status) ? 'tough' : ''}>{hurt(x)}</span><p class="note">{x.note}</p></li>)}</ul> : <Empty title="Nobody listed" />}{!all && n > l.length && <Btn onClick={() => setAll(true)}>Show all {n}</Btn>}</Section>;
}
const WORDS = [
  ['The matchup rank', 'All 32 defenses, ranked for one player and one stat. 1st is the toughest for him, 32nd the softest. It mixes how the team defends his position, how good it is per throw or per run, and, for receivers, the routes he gets, slot or outside, and the parts of the field he works.'],
  ['The chance', 'How often this should hit. It is Kalshi’s middle price, because those were right to within about two points at every level this season.'],
  ['Not on Novig', 'Novig’s public list has the player but not this number. For some stats, like completions, it only has the main line. The site reads that list in your own browser every few minutes and keeps nothing.'],
  ['Up to 43¢', 'The most to pay on Novig or Kalshi: 2¢ under the real chance, or 3¢ if the number sits between two that Kalshi sells. Their small fee comes on top. Sellers nearly always ask more than this. Be careful with leaving an order and waiting: on basketball props, orders mostly filled when the news had turned against them. If you leave one, check it often and cancel it when news breaks.'],
  ['50+', 'Fifty or more. The same bet as Over 49.5.'],
  ['Likely', 'The biggest number he still has a 72 to 90% chance to reach, in a decent matchup.'],
  ['Touchdowns', 'Any touchdown he scores himself: running, catching or returning. A quarterback’s passes count for the man who catches them.'],
  ['The field', 'Four depths, each left, middle and right, seen from behind the quarterback. The blue line is where the play starts.'],
  ['Slot and outside', 'The slot is the spot between the linemen and the outside receiver. Slot men see the slot corner and get shorter throws; outside men see the two outside corners. The shares are estimates.'],
  ['Routes', 'Out: breaks to the sideline. Hitch or curl: stops and turns back. Slant: breaks inside right away. Crosser: runs short across the field. Dig: breaks inside deeper. Go: straight upfield. Post: deep and toward the middle. Corner: deep and toward the sideline. Screen: a quick throw behind blockers.'],
  ['Catch magnet', 'Catches clearly more than an average receiver would on the same throws, counting how deep and how hard they were. This season, plus last season at half weight.'],
  ['First look', 'The receiver the quarterback looks at first on almost four of every five throws he gets.'],
  ['Motor', 'A score from 0 to 100 for the last five games: tackles broken, yards after the catch and touches.'],
  ['The trained version', 'A second version of every number, learned from past seasons. It runs in the background until it proves itself. The Record tab shows how it is doing.'],
  ['On paper', 'Practice bets the site keeps score of. No money moves.'],
  ['Does this beat the books?', 'Not yet. Soft matchups really do change how players perform, but the prices already know it. The way to come out ahead is paying less than the real chance, which is what “up to” and the Novig check are for.']
];
const LOOKS = [['apple', 'Standard'], ['gridiron', 'Gridiron'], ['terminal', 'Terminal'], ['night', 'Starry night']];
function Data() {
  const b = S.base, l = S.live, k = l?.games.filter(g => !g.lock).map(g => g.kalAt).filter(Boolean).sort().at(-1), wet = l?.games.some(g => !g.lock && g.roof === 'outdoors'), rows = [['Season stats', b ? `through ${weekName(b.throughWk)}` : 'not loaded', minutesOld(b?.at) < 2200], ['Lines from DraftKings', l ? ago(minutesOld(linesAt())) + (l.self ? ', read directly' : '') : 'not loaded', minutesOld(linesAt()) < 240], ['Prices from Kalshi', k ? ago(minutesOld(k)) : 'none posted', !k || minutesOld(k) < 240], ['Novig, in your browser', S.novig ? ago((Date.now() - S.novig.at) / 60e3) : 'not read yet', !S.novig || Date.now() - S.novig.at < 18e5], ['Injuries', l?.injAt ? ago(minutesOld(l.injAt)) : 'not loaded', minutesOld(l?.injAt) < 300], ...(wet ? [['Wind and weather', l?.wxAt ? ago(minutesOld(l.wxAt)) : 'not loaded', minutesOld(l?.wxAt) < 480]] : [])];
  return <Section title="Is everything up to date?"><ul class="status">{rows.map(([t, x, ok]) => <li key={t}><Icon n={ok ? 'check' : 'warn'} size={17} w={2.2} class={ok ? 'soft' : 'amber'} /><span>{t}</span><span class="note">{x}</span></li>)}</ul><Btn onClick={() => refresh(true)} disabled={S.busy}>{S.busy ? 'Updating' : 'Update now'}</Btn></Section>;
}
function Backup() {
  const file = useRef(null), u = S.user, n = (u?.slips.length || 0) + (u?.reads.length || 0) + (u?.checks.length || 0);
  const out = async () => { const f = backupFile(); try { if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: 'Ironclad NFL backup' }); return; } } catch (e) { if (e.name === 'AbortError') return; } const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const read = async (e) => { const el = e.currentTarget, f = el.files?.[0]; if (!f) return; const err = restore(await f.text()); toast(err || 'Added to what was here.'); el.value = ''; };
  return <Section title="Your phone and your PC" note={`Slips, reads and price checks stay on the device you made them on (${plural(n, 'item')} here). To move them, save a backup and open it on the other one.`}><div class="btns"><Btn onClick={out}>Save a backup</Btn><Btn onClick={() => file.current.click()}>Open a backup</Btn><input ref={file} type="file" accept="application/json,.json" hidden onChange={read} /></div></Section>;
}
export function More() {
  const s = S.user?.set || {};
  return <><Top title="More" /><Ask /><Injuries /><Data /><Section title="Look"><Seg items={[['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']]} value={s.mode} onPick={(mode) => setting({ mode })} label="Light or dark" small /><Seg items={LOOKS} value={s.look} onPick={(look) => setting({ look })} label="Theme" small fit /></Section><Backup />
    <Section title="What the words mean"><dl class="words">{WORDS.map(([t, x]) => <div key={t}><dt>{t}</dt><dd>{x}</dd></div>)}</dl></Section>
    <Section title="Other versions"><div class="links"><a href="../">NBA edition <Icon n="chev" size={16} /></a><a href="../tennis/">Tennis edition <Icon n="chev" size={16} /></a></div><p class="note">Ironclad Quant NFL {VERSION}. For private use. Lines from DraftKings through ESPN, prices from Kalshi, play data from nflverse (CC BY 4.0), routes, reads and hands from FTN Data via nflverse (CC BY-SA 4.0), weather from Open-Meteo.</p></Section></>;
}
