import { outLift, usual } from '../../engine/core/matchup.mjs';
import { isOut } from '../../engine/core/espn.mjs';
import { S, view } from './store.js';
import { Btn, Chip, Empty, Icon, Jersey, Section, TeamLink, openPlayer } from './ui.jsx';
import { Fresh, Top, isOver } from './week.jsx';
import { Roles, Tags } from './roles.jsx';
import { findName, POS, POSS, hurt, plural, signed, teamName } from './fmt.js';

const MODES = [['next', 'Playing this week'], ['role', 'Receivers by role'], ['all', 'Everyone'], ['up', 'Role going up'], ['motor', 'Motor'], ['out', 'Out, and who gains']];
export const busy = (p) => { const u = p.u || {}; return p.p === 'Q' ? .5 * (u.ATT || 0) + (u.CAR || 0) : p.p === 'K' ? 1 : (u.CAR || 0) + 1.7 * (u.TGT || 0); };
export const bestPlay = (pid) => { const w = S.slate?.players.get(pid); return w ? w.plays.filter(p => p.kind).sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0))[0] || w.plays[0] : null; };
export function PRow({ pid, pl, side, text }) { const p = bestPlay(pid); return <div class="row"><button class="row-main" onClick={() => openPlayer(p ? `${pid}.${p.s}` : pid)}><Jersey t={pl.t} num={pl.num} size={34} /><span class="row-text"><strong>{pl.n}</strong><span class="sub">{text || `${POS[pl.p]}, ${teamName(pl.t)}`}{pl.mot?.[1] ? <span class="gold">Motor</span> : null}{!text && <Tags pl={pl} n={2} />}</span></span><span class="row-side">{side}</span></button></div>; }
// Two numbers that matter for his position, per game this season.
const NUM = { Q: ['pyd', 'yds', 0, 'ptd', 'TD', 1], R: ['ryd', 'rush', 0, 'cyd', 'rec', 0], W: ['cyd', 'yds', 0, 'rec', 'rec', 1], T: ['cyd', 'yds', 0, 'rec', 'rec', 1], K: ['kpt', 'pts', 1] }, AVG = ['snap', 'cmp', 'att', 'pyd', 'ptd', 'int', 'car', 'ryd', 'rtd', 'tgt', 'rec', 'cyd', 'ctd', 'kpt', 'xtd'];
export const Duo = ({ pl }) => { const [a, an, ad, b, bn, bd] = NUM[pl.p], v = (k) => pl.avg[AVG.indexOf(k)]; return <span class="duo"><span><b>{v(a).toFixed(ad)}</b> {an}</span>{b && <span><b>{v(b).toFixed(bd)}</b> {bn}</span>}</span>; };
const rise = (p) => Math.max(p.snap ? (p.snap[0] - p.snap[1]) / 12 : 0, p.ts?.[0] != null ? (p.ts[0] - p.ts[1]) / 6 : 0, p.cs?.[0] != null && p.p === 'R' ? (p.cs[0] - p.cs[1]) / 12 : 0);

export function Players() {
  const v = S.view, base = S.base; if (!base) return <><Top title="Players" /><Empty title="Loading" /></>; const all = Object.entries(base.players).map(([id, pl]) => [+id, pl]).filter(([, p]) => v.plPos === 'any' || p.p === v.plPos), q = v.plQ.trim(), hit = ([, pl]) => !q || findName(q, pl.n, pl.t), mode = q ? 'all' : v.plSort, n = 50 * v.plMore;
  let list = [], body = null; const by = (a, b) => busy(b[1]) - busy(a[1]);
  if (mode === 'next') list = all.filter(([id, p]) => S.slate?.players.has(id) && !isOver(S.slate.players.get(id).game) && p.p !== 'K').sort(by);
  if (mode === 'all') list = all.filter(hit).sort(by);
  if (mode === 'up') list = all.filter(([id, p]) => !isOut(S.slate?.inj.get(id)?.status) && p.snap?.[2] >= 4 && 'RWT'.includes(p.p) && !p.old && p.rs > .6 && busy(p) >= 5 && rise(p) >= 1).sort((a, b) => rise(b[1]) - rise(a[1]));
  if (mode === 'motor') list = all.filter(([, p]) => p.mot && !p.old).sort((a, b) => b[1].mot[0] - a[1].mot[0]).slice(0, 40);
  if (mode === 'out') body = <Outs />; if (mode === 'role') body = <Roles />;
  const grew = (p) => (p.p === 'R' ? [p.cs, 'carries'] : [p.ts, 'targets']);
  return <><Top title="Players" sub={mode === 'next' && S.slate ? `${plural(list.length, 'player')} with lines still to play.` : null} right={<Fresh />} />
    <div class="filters"><label class="search"><Icon n="search" size={17} /><input type="search" value={v.plQ} placeholder="Any player or team" aria-label="Search every player" onInput={(e) => view({ plQ: e.currentTarget.value, plMore: 1 })} /></label><div class="chips">{MODES.map(([k, t]) => <Chip key={k} on={mode === k} onClick={() => view({ plSort: k, plQ: '', plMore: 1 })}>{t}</Chip>)}</div>
      {mode !== 'out' && mode !== 'role' && <div class="chips"><Chip on={v.plPos === 'any'} onClick={() => view({ plPos: 'any', plMore: 1 })}>Any position</Chip>{['Q', 'R', 'W', 'T', ...(mode === 'all' ? ['K'] : [])].map(p => <Chip key={p} on={v.plPos === p} onClick={() => view({ plPos: p, plMore: 1 })}>{POSS[p]}</Chip>)}</div>}</div>
    {mode === 'up' && <p class="note">On the field more, or getting more of the ball, over the last three games than over the season. Lines can be slow to catch up, but usually aren't.</p>}{mode === 'motor' && <p class="note">Broken tackles, yards after the catch and touches over the last five games, from 0 to 100. “Motor” marks 68 or more.</p>}
    {body || (list.length ? <div class="group">{list.slice(0, n).map(([id, pl]) => mode === 'up' ? <PRow key={id} pid={id} pl={pl} text={`${POS[pl.p]}, ${teamName(pl.t)}. Snaps ${pl.snap[0]}%, was ${pl.snap[1]}%`} side={(([x, w]) => (x?.[0] != null ? <><strong class={x[0] >= x[1] ? 'soft' : ''}>{x[0]}%</strong><span class="note">of {w}, was {x[1]}%</span></> : null))(grew(pl))} /> : mode === 'motor' ? <PRow key={id} pid={id} pl={pl} side={<><strong>{pl.mot[0]}</strong><span class="note">{pl.mot[2]} broken a game</span></>} /> : <PRow key={id} pid={id} pl={pl} side={<Duo pl={pl} />} />)}</div> : <Empty title={q ? 'No player by that name' : 'Nobody right now'}>{q ? 'Try a last name or a team.' : mode === 'next' ? 'Lines for the next games are not posted yet.' : 'Check back after the next games.'}</Empty>)}
    {!body && list.length > n && <div class="center"><Btn onClick={() => view({ plMore: v.plMore + 1 })}>Show 50 more of {list.length}</Btn></div>}</>;
}
export function gainers(team, outs) { return Object.entries(S.base.players).filter(([id, p]) => p.t === team && 'RWT'.includes(p.p) && busy(p) >= 4 && !p.old && !outs.includes(+id)).map(([id, p]) => { const f = (s) => (usual(p, s) || 0) * outLift(S.base, +id, p, s, outs).v; return { pid: +id, p, rush: p.p === 'R' ? f('RUSH') : 0, rec: f('RECY') }; }).filter(x => x.rush >= 2 || x.rec >= 1.5).sort((a, b) => b.rush + b.rec - a.rush - a.rec); }
export const starter = (t) => { const w = [...(S.slate?.players.values() || [])].find(x => x.team === t && x.qb); return w ? w.qb : null; };
const big = (p) => p && (p.p === 'Q' ? p.u.ATT >= 14 : busy(p) >= 5);
function Outs() {
  const games = (S.slate?.games || []).filter(g => !isOver(g)), inj = S.live?.inj || []; if (!games.length) return <Empty title="No games soon" />;
  return <>{games.flatMap(g => [g.away, g.home]).map(t => { const l = inj.filter(x => (S.base.players[x.pid]?.t || x.team) === t), off = l.filter(x => S.base.players[x.pid]), outs = off.filter(x => isOut(x.status)), maybe = off.filter(x => !isOut(x.status) && busy(S.base.players[x.pid]) >= 2), backs = l.filter(x => !S.base.players[x.pid] && isOut(x.status) && S.base.teams[t].cb.some(c => c[0] === x.pid && c[2] >= 50)), key = outs.filter(x => big(S.base.players[x.pid]) && S.base.players[x.pid].rs > 0 && !S.base.players[x.pid].old), gain = key.length ? gainers(t, outs.map(x => x.pid)).slice(0, 4) : [], qb = starter(t), show = [...outs.filter(x => busy(S.base.players[x.pid]) >= 2 || S.base.players[x.pid].p === 'Q'), ...maybe]; if (!show.length && !backs.length) return null;
    return <Section key={t} title={<TeamLink t={t}>{teamName(t)}</TeamLink>}>{show.length > 0 && <ul class="inj">{show.sort((a, b) => isOut(b.status) - isOut(a.status) || busy(S.base.players[b.pid]) - busy(S.base.players[a.pid])).map(x => <li key={x.pid} class="two"><button class="link plain" onClick={() => openPlayer(x.pid)}><strong>{x.name}</strong> <span class="note">{POS[S.base.players[x.pid].p]}</span></button><span class={isOut(x.status) ? 'tough' : ''}>{hurt(x)}</span></li>)}</ul>}
      {qb && (S.base.players[qb.to] ? <p class="gain"><button class="link" onClick={() => openPlayer(qb.to)}>{S.base.players[qb.to].n}</button> is at quarterback{S.base.players[qb.from] ? ` instead of ${S.base.players[qb.from].n}` : ''}.</p> : <p class="gain">Nobody has been named at quarterback yet.</p>)}
      {gain.length > 0 && <p class="gain"><strong>Who gains:</strong> {gain.map((x, i) => <span key={x.pid}>{i ? ', ' : ''}<button class="link" onClick={() => openPlayer(x.pid)}>{x.p.n}</button> ({[['rush', x.rush], ['rec', x.rec]].filter(y => y[1] >= 1.5).map(([k, z]) => `${signed(z, 0)} ${k} yards`).join(', ')})</span>)}.</p>}{backs.length > 0 && <p class="note">On defense: {backs.map(x => `${x.name} (${x.status.toLowerCase()})`).join(', ')}.</p>}</Section>; })}</>;
}
