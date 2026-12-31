import { useRef, useState } from 'preact/hooks';
import { isOut } from '../../engine/core/espn.mjs';
import { linesAt, minutesOld, refresh } from './data.js';
import { S, VERSION, go, openSheet, toast, view } from './store.js';
import { backupFile, restore, setting } from './user.js';
import { Btn, Empty, Icon, Section, Seg, openPlayer } from './ui.jsx';
import { Top } from './tonight.jsx';
import { ask } from './ask.js';
import { ago, plural, shortDate, teamName } from './fmt.js';

const TRY = ['Best matchups for forwards', 'Worst defense against guards', "Who's out tonight?", 'Who gets extra minutes?', 'Safest legs', 'How did last night go?'];
function Ask() {
  const v = S.view, go = (text) => { const q = text.trim(); if (!q) return; view({ ask: '', askLog: [{ q, a: ask(q) }, ...v.askLog].slice(0, 6) }); };
  return <Section title="Ask"><form class="check" onSubmit={(e) => { e.preventDefault(); go(v.ask); }}><input class="grow" value={v.ask} onInput={(e) => view({ ask: e.currentTarget.value })} placeholder="A player, a team, or a question" aria-label="Your question" enterkeyhint="search" /><Btn kind="fill">Ask</Btn></form>
    {v.askLog.length === 0 ? <div class="chips wrap">{TRY.map(t => <button class="chip" key={t} onClick={() => go(t)}>{t}</button>)}</div> : <ul class="answers" aria-live="polite">{v.askLog.map((x, i) => <li key={v.askLog.length - i}><strong>{x.q}</strong><p>{x.a.t}</p>{x.a.links?.length > 0 && <div class="chips wrap">{x.a.links.map(l => <button class="chip" key={l.k + l.id} onClick={() => openSheet(l.k, l.id)}>{l.t}</button>)}</div>}</li>)}</ul>}</Section>;
}
function Injuries() {
  const [all, setAll] = useState(false), l = [...(S.live?.inj || [])].filter(x => all || (S.base?.players[x.pid]?.avg[0] ?? 0) >= 18).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, all ? 999 : 6), n = S.live?.inj.length || 0;
  return <Section title="Injury report" note={n ? `Teams playing next, newest first. Updated ${ago(minutesOld(S.live?.injAt))}.` : null}>{l.length ? <ul class="inj long">{l.map(x => <li key={x.pid}><button class="link plain" onClick={() => openPlayer(x.pid)}><strong>{x.name}</strong></button> <span>{teamName(S.base?.players[x.pid]?.t || x.team)}</span> <span class={isOut(x.status) ? 'tough' : ''}>{x.status}{x.what ? `, ${x.what.toLowerCase()}` : ''}</span><p class="note">{x.note}{x.back ? ` Expected back ${new Date(`${x.back}T12:00`).toLocaleDateString([], { month: 'short', day: 'numeric' })}.` : ''}</p></li>)}</ul> : <Empty title="Nobody listed" />}{!all && n > l.length && <Btn onClick={() => setAll(true)}>Show all {n}</Btn>}</Section>;
}
const WORDS = [
  ['The matchup rank', 'All 30 defenses, ranked for one player and one stat. 1st is the toughest for him, 30th the softest. It mixes how the team defends his position, players with his style, its overall defense and its pace.'],
  ['The chance', 'How often this should hit. Kalshi’s middle price comes first because it was the best guide all season. DraftKings, with its margin taken out, fills the gaps.'],
['Good price, too high', 'Good price: Novig asks no more than “up to”, its fee included. Too high: more than 2¢ over the real chance. In between it says nothing.'],   ['Not on Novig', 'Nobody is selling this number on Novig right now. If Kalshi has it, the label says so. A number neither has comes from DraftKings, and the site only shows it when you ask for all lines.'],
  ['Up to 43¢', 'The most to pay on Novig or Kalshi: 2¢ under the real chance, 3¢ if Kalshi’s number is estimated between two lines, 4¢ if only DraftKings has a price. Their small fee comes on top. Sellers nearly always ask more than this. Be careful with leaving an order and waiting: over five nights, orders mostly filled when the news had turned against them and were about 1.5¢ behind by tip. If you leave one, check it often and cancel it when news breaks.'],
  ['20+', 'Twenty or more. The same bet as Over 19.5.'],
  ['Likely', 'The biggest number he has a 74 to 90% chance to reach, in a decent matchup. It also has to be a number he really reaches: in about 2 of every 3 games this season, or 3 of every 4 if his scoring swings a lot.'],
  ['Price counts too', 'Likely picks favor numbers Novig sells for no more than 2¢ over the real chance, fee included. A dear number gives way to a fairly priced one he is at least as likely to reach.'],
  ['Frozen rules', 'From January 1, 2027 the way picks are chosen stays put, so the record means something. It only changes to fix a mistake, or after a new idea has won on nights that came after it.'],
  ['Who gets left out', 'Matchups skip players whose scoring swings a lot from game to game. Derrick White and Jabari Smith Jr. are kept off every list. You can still find anyone under All props and Players.'],
  ['Players with his style', 'Players whose shots come from the same spots in the same ways, with similar volume, passing and rebounding. The rank is how they did against that team, next to their usual.'],
  ['Likely defenders', 'Who took that kind of assignment the last two seasons. The first name is right about 4 times in 10, so use a tough one as a reason to pass, not a weak one as a reason to bet.'],
  ['Starter, bench', 'The five on the floor at tip-off are the starters; everyone else comes off the bench. Teams name them about 30 minutes before a game, so until then the site goes by recent games and who is out. “Starter” is right 98 times in 100, “Likely starter” about 6 in 10. Sixth man: the bench player with the most minutes.'],
  ['All in, expect about', 'The site’s own best guess for tonight: his usual, the defense, who is out or back, and his expected minutes. It is a guide to how he should play. The chance next to a number still comes from the betting prices, which are better.'],
  ['Expected minutes', 'How long he should be on the floor tonight, overtime aside. Learned from five past seasons: his recent games, his role, who is out or back, rest and the spread. It listens most to the nights that looked like tonight, with the same teammates missing. On average it is off by about 4 minutes, because fouls, blowouts and injuries can’t be known before a game. It assumes he plays, and the last men on the bench often don’t, so a team’s numbers add up to more than 240. It doesn’t change the chances. A player expected to get under 20 minutes is left out of Matchups, Likely and Long shots.'],
  ['Hustle', 'A score from 0 to 100 for the last week: steals and blocks, rebounds, free throws and scoring per minute.'],
  ['The trained version', 'A second version of every number, learned from past seasons. It runs in the background until it proves itself. The Idea Lab shows how it is doing.'],
  ['On trial', 'The idea was written down first, and only games after that day count for or against it.'],
  ['Practice money', 'Play-money bets on Novig’s paper exchange. No real money moves.'],
  ['On paper', 'Practice bets the site keeps score of. No money moves.'],
  ['Does this beat the books?', 'Not yet. At closing prices Matchups and Likely are a little behind this season, and Long shots are ahead on a handful of big hits, which can be luck. Soft matchups really do change how players perform, but the prices already know it. The way to come out ahead is paying less than the real chance, which is what “up to” and the Novig check are for.']
];
const LOOKS = [['apple', 'Standard'], ['courtside', 'Courtside'], ['terminal', 'Terminal'], ['night', 'Starry night']];
function Data() {
  const b = S.base, l = S.live, nv = l?.games.filter(g => Object.keys(g.nov || {}).length).map(g => g.novAt).sort().at(-1), k = l?.games.map(g => g.kalAt).filter(Boolean).sort().at(-1), rows = [['Season stats', b ? `through ${shortDate(b.through)}, ${plural(b.games, 'game')}` : 'not loaded', minutesOld(b?.at) < 2200], ['Lines from DraftKings', l ? ago(minutesOld(linesAt())) + (l.self ? ', read directly' : '') : 'not loaded', minutesOld(linesAt()) < 120], ['Prices from Kalshi', k ? ago(minutesOld(k)) : 'none posted', !k || minutesOld(k) < 120], ['Prices from Novig', nv ? ago(minutesOld(nv)) : 'none posted', !nv || minutesOld(nv) < 120], ['Injuries', l?.injAt ? ago(minutesOld(l.injAt)) : 'not loaded', minutesOld(l?.injAt) < 180]];
  return <Section title="Is everything up to date?"><ul class="status">{rows.map(([t, x, ok]) => <li key={t}><Icon n={ok ? 'check' : 'warn'} size={17} w={2.2} class={ok ? 'soft' : 'amber'} /><span>{t}</span><span class="note">{x}</span></li>)}</ul><Btn onClick={() => refresh(true)} disabled={S.busy}>{S.busy ? 'Updating' : 'Update now'}</Btn></Section>;
}
function Backup() {
  const file = useRef(null), u = S.user, n = (u?.slips.length || 0) + (u?.reads.length || 0) + (u?.checks.length || 0) + (u?.trials?.length || 0);
  const out = async () => { const f = backupFile(); try { if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: 'Ironclad backup' }); return; } } catch (e) { if (e.name === 'AbortError') return; } const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const read = async (e) => { const el = e.currentTarget, f = el.files?.[0]; if (!f) return; const err = restore(await f.text()); toast(err || 'Added to what was here.'); el.value = ''; };
  return <Section title="Your phone and your PC" note={`Slips, reads, price checks and practice bets and your own ideas stay on the device you made them on (${plural(n, 'item')} here). To move them, save a backup and open it on the other one.`}><div class="btns"><Btn onClick={out}>Save a backup</Btn><Btn onClick={() => file.current.click()}>Open a backup</Btn><input ref={file} type="file" accept="application/json,.json" hidden onChange={read} /></div></Section>;
}
export function More() {
  const s = S.user?.set || {};
  return <><Top title="More" /><Ask /><Injuries /><Data /><Section title="Look"><Seg items={[['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']]} value={s.mode} onPick={(mode) => setting({ mode })} label="Light or dark" small /><Seg items={LOOKS} value={s.look} onPick={(look) => setting({ look })} label="Theme" small fit /></Section><Backup />
    <Section title="What the words mean"><dl class="words">{WORDS.map(([t, x]) => <div key={t}><dt>{t}</dt><dd>{x}</dd></div>)}</dl></Section>
    <Section title="Other pages"><div class="links"><a href="#ideas" onClick={(e) => { e.preventDefault(); go('ideas'); }}>Idea Lab <Icon n="chev" size={16} /></a><a href="../nfl/" data-rel="nfl/">NFL edition <Icon n="chev" size={16} /></a><a href="../tennis/" data-rel="tennis/">Tennis edition <Icon n="chev" size={16} /></a><a href="../classic/" data-rel="classic/">Classic site (v3.11) <Icon n="chev" size={16} /></a></div><p class="note">Ironclad Quant {VERSION}. For private use. Lines from DraftKings through ESPN, prices from Kalshi and Novig, tracking data from shufinskiy/nba_data.</p></Section></>;
}
