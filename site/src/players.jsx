import { nameKey, words } from '../../engine/core/names.mjs';
import { isOver, nextMatch } from './data.js';
import { S, view } from './store.js';
import { Btn, Chip, Empty, Flag, Icon, openPlayer } from './ui.jsx';
import { Fresh, Top, setOpenPlayer } from './today.jsx';
import { ageOf, luckNow } from './player.jsx';
import { lastName, pc, plural, seed, when } from './fmt.js';
setOpenPlayer(openPlayer);

const MODES = [['next', 'Playing soon'], ['all', 'Everyone'], ['under', 'Unlucky lately'], ['young', 'Under 22'], ['back', 'Coming back'], ['hurt', 'Stopped injured']];
const NOTE = { under: 'Better on points than on results over the last months, among the top 150. The most useful thing on this site: it tends to even out, and prices are slow to see it.', young: 'Players still getting better, ranked in the top 200.', back: 'Three weeks to six months without a match, ranked in the top 150. They win a little less than their price says at first.', hurt: 'Left a match before the end in the last 30 days.' };
const day = () => Date.now() / 864e5, rank = (p) => p.rk || 9999;
export function PRow({ id, p, side, text }) { return <div class="row"><button class="row-main" onClick={() => openPlayer(id)}><Flag c={p.c} /><span class="row-text"><strong>{p.n}</strong><span>{text}</span></span><span class="row-side">{side}</span></button></div>; }
const about = (p) => [seed(p) ? `Ranked ${p.rk}` : 'Outside the top 150', ageOf(p) ? `${ageOf(p)} years old` : ''].filter(Boolean).join(', ');
export function searchPlayers(text) { const q = nameKey(text), w = words(text); if (!q) return []; return Object.entries(S.base.players).filter(([, p]) => { const n = words(p.n), all = n.join(' '); return w.every(x => n.some(y => y.startsWith(x))) || all.includes(w.join(' ')); }).sort((a, b) => rank(a[1]) - rank(b[1]) || b[1].R - a[1].R); }
export function Players() {
  const v = S.view, base = S.base; if (!base) return <><Top title="Players" /><Empty title="Loading" /></>; const q = v.plQ.trim(), mode = q ? 'all' : v.plSort || (S.slate?.sides.some(s => s.pid && !isOver(s.m)) ? 'next' : 'all'), sx = ([id]) => v.plSex === 'any' || id[0] === v.plSex, all = Object.entries(base.players).filter(sx), n = 50 * v.plMore, d = day(); let list = [];
  if (q) list = searchPlayers(q).filter(sx);
  else if (mode === 'next') list = [...new Map((S.slate?.sides || []).filter(s => s.pid && !isOver(s.m) && base.players[s.pid]).map(s => [s.pid, base.players[s.pid]])).entries()].filter(sx).sort((a, b) => rank(a[1]) - rank(b[1]));
  else if (mode === 'all') list = all.filter(([, p]) => p.rk).sort((a, b) => a[1].rk - b[1].rk || a[0].localeCompare(b[0]));
  else if (mode === 'under') list = all.filter(([, p]) => p.rk && p.rk <= 150 && d - p.last < 70 && luckNow(p) != null && luckNow(p) <= -.03).sort((a, b) => luckNow(a[1]) - luckNow(b[1])).slice(0, 40);
  else if (mode === 'young') list = all.filter(([, p]) => p.rk && p.rk <= 200 && ageOf(p) != null && ageOf(p) < 22).sort((a, b) => rank(a[1]) - rank(b[1]));
  else if (mode === 'back') list = all.filter(([, p]) => p.rk && p.rk <= 150 && d - p.last > 21 && d - p.last < 185).sort((a, b) => rank(a[1]) - rank(b[1]));
  else if (mode === 'hurt') list = all.filter(([, p]) => p.lr && d - p.lr <= 30).sort((a, b) => rank(a[1]) - rank(b[1])).slice(0, 60);
  const row = ([id, p]) => { const nx = nextMatch(id), l = luckNow(p); if (mode === 'under') return <PRow key={id} id={id} p={p} text={about(p)} side={<><strong class="soft">{(-100 * l).toFixed(0)}</strong><span class="note">wins owed in 100</span></>} />; if (mode === 'back') return <PRow key={id} id={id} p={p} text={about(p)} side={<><strong>{Math.round(d - p.last)}</strong><span class="note">days off</span></>} />; if (mode === 'hurt') return <PRow key={id} id={id} p={p} text={about(p)} side={<><strong>{Math.max(1, Math.round(d - p.lr))}</strong><span class="note">days ago</span></>} />; return <PRow key={id} id={id} p={p} text={nx ? `Plays ${lastName(nx.foe.n)}, ${when(nx.m)}` : about(p)} side={nx && nx.p != null ? <><strong>{pc(nx.p)}</strong><span class="note">to win</span></> : p.wl ? <><strong>{p.wl[0]}–{p.wl[1]}</strong><span class="note">12 months</span></> : null} />; };
  return <><Top title="Players" sub={mode === 'next' && S.slate ? (list.length ? `${plural(list.length, 'player')} with a match coming up.` : null) : null} right={<Fresh />} />
    <div class="filters"><label class="search"><Icon n="search" size={17} /><input type="search" value={v.plQ} placeholder="Any player" aria-label="Search every player" onInput={(e) => view({ plQ: e.currentTarget.value, plMore: 1 })} /></label><div class="chips">{MODES.map(([k, t]) => <Chip key={k} on={mode === k && !q} onClick={() => view({ plSort: k, plQ: '', plMore: 1 })}>{t}</Chip>)}</div><div class="chips"><Chip on={v.plSex === 'any'} onClick={() => view({ plSex: 'any', plMore: 1 })}>Men and women</Chip><Chip on={v.plSex === 'm'} onClick={() => view({ plSex: 'm', plMore: 1 })}>Men</Chip><Chip on={v.plSex === 'w'} onClick={() => view({ plSex: 'w', plMore: 1 })}>Women</Chip></div></div>
    {NOTE[mode] && !q && <p class="note key">{NOTE[mode]}</p>}
    {list.length ? <div class="group">{list.slice(0, n).map(row)}</div> : <Empty title={q ? 'No player by that name' : mode === 'next' ? 'Nobody has a match coming up' : 'Nobody right now'}>{q ? 'Try a last name.' : mode === 'next' ? <>Matches show up here once the draws are out.<br /><Btn onClick={() => view({ plSort: 'all' })}>See everyone</Btn></> : 'Check back after the next matches.'}</Empty>}{list.length > n && <div class="center"><Btn onClick={() => view({ plMore: v.plMore + 1 })}>Show 50 more of {list.length}</Btn></div>}</>;
}
