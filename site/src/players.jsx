import { outLift, usual } from '../../engine/core/matchup.mjs';
import { isOut } from '../../engine/core/espn.mjs';
import { S, view } from './store.js';
import { Btn, Chip, Empty, Icon, Jersey, Rank, Section, TeamLink, openPlayer } from './ui.jsx';
import { Fresh, Top } from './tonight.jsx';
import { Role, isStart, roleOf } from './roles.jsx';
import { POS, dayTitle, plural, signed, teamName } from './fmt.js';

const MODES = [['tonight', 'Playing next'], ['all', 'Everyone'], ['up', 'Role going up'], ['hustle', 'Hustle'], ['out', 'Out, and who gains']];
export const bestPlay = (pid) => { const w = S.slate?.players.get(pid); return w ? w.plays.filter(p => p.kind).sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0))[0] || w.plays[0] : null; };
function PRow({ pid, pl, side, text }) { const p = bestPlay(pid); return <div class="row"><button class="row-main" onClick={() => openPlayer(p ? `${pid}.${p.s}` : pid)}><Jersey t={pl.t} num={pl.num} size={34} /><span class="row-text"><strong class="named">{pl.n}<Role pid={pid} /></strong><span class="sub">{text || `${POS[pl.p]}, ${teamName(pl.t)}`}{pl.hus?.[1] ? <span class="gold">Hustle</span> : null}</span></span><span class="row-side">{side}</span></button></div>; }
const Trio = ({ pl }) => <span class="trio"><b>{pl.avg[1].toFixed(1)}</b><b>{pl.avg[2].toFixed(1)}</b><b>{pl.avg[3].toFixed(1)}</b></span>;

export function Players() {
  const v = S.view, base = S.base; if (!base) return <><Top title="Players" /><Empty title="Loading" /></>; const all = Object.entries(base.players).map(([id, pl]) => [+id, pl]), q = v.plQ.trim().toLowerCase(), hit = ([, pl]) => !q || pl.n.toLowerCase().includes(q) || teamName(pl.t).toLowerCase().includes(q) || pl.t.toLowerCase() === q, mode = q ? 'all' : v.plSort, n = 50 * v.plMore;
  let list = [], head = null, body = null;
  if (mode === 'tonight') { list = all.filter(([id]) => S.slate?.players.has(id)).sort((a, b) => b[1].avg[1] - a[1].avg[1]); head = 'pts'; }
  if (mode === 'all') { list = all.filter(hit).sort((a, b) => b[1].avg[1] - a[1].avg[1]); head = 'pts'; }
  if (mode === 'up') list = all.filter(([, p]) => p.wk && p.usg?.[2] >= 2 && p.wk[0] >= 18 && (p.wk[0] - p.avg[0] >= 4 || (p.usg[1] != null && p.usg[1] - p.usg[0] >= 4 && p.wk[0] >= p.avg[0] - 1))).sort((a, b) => (b[1].wk[0] - b[1].avg[0]) + (b[1].wk[2] - b[1].avg[8]) - (a[1].wk[0] - a[1].avg[0]) - (a[1].wk[2] - a[1].avg[8]));
  if (mode === 'hustle') list = all.filter(([, p]) => p.hus && p.wk?.[0] >= 20).sort((a, b) => b[1].hus[0] - a[1].hus[0]).slice(0, 40);
  if (mode === 'out') body = <Outs />; if (!body && v.plRole !== 'any') list = list.filter(([id]) => isStart(roleOf(id)) === (v.plRole === 'first'));
  return <><Top title="Players" sub={mode === 'tonight' && S.slate ? `${plural(list.length, 'player')} with lines for ${dayTitle(S.slate.day, S.slate.games).toLowerCase() === 'tonight' ? 'tonight' : dayTitle(S.slate.day, S.slate.games)}.` : null} right={<Fresh />} />
    <div class="filters"><label class="search"><Icon n="search" size={17} /><input type="search" value={v.plQ} placeholder="Any player or team" aria-label="Search every player" onInput={(e) => view({ plQ: e.currentTarget.value, plMore: 1 })} /></label><div class="chips">{MODES.map(([k, t]) => <Chip key={k} on={mode === k} onClick={() => view({ plSort: k, plQ: '', plMore: 1 })}>{t}</Chip>)}</div>{!body && <div class="chips" role="group" aria-label="Role">{[['any', 'Any role'], ['first', 'Starters'], ['bench', 'Bench']].map(([k, t]) => <Chip key={k} on={v.plRole === k} onClick={() => view({ plRole: k, plMore: 1 })}>{t}</Chip>)}</div>}</div>
    {mode === 'up' && <p class="note">Playing more or shooting more this week than over the season. Lines can be slow to catch up, but usually aren't.</p>}{mode === 'hustle' && <p class="note">Effort over the last week: steals, blocks, rebounds, trips to the line and scoring per minute. “Hustle” marks the best scorers at 70 or more.</p>}
    {body || (list.length ? <div class="group">{head && <div class="row-legend"><span /><span class="trio"><b>Pts</b><b>Reb</b><b>Ast</b></span></div>}{list.slice(0, n).map(([id, pl]) => mode === 'up' ? <PRow key={id} pid={id} pl={pl} text={`${Math.round(pl.wk[0])} minutes this week, ${Math.round(pl.avg[0])} usually`} side={<strong class="soft">{signed(pl.wk[2] - pl.avg[8])} shots</strong>} /> : mode === 'hustle' ? <PRow key={id} pid={id} pl={pl} side={<strong>{pl.hus[0]}</strong>} /> : <PRow key={id} pid={id} pl={pl} side={<Trio pl={pl} />} />)}</div> : <Empty title={q ? 'No player by that name' : 'Nobody right now'}>{q ? 'Try a last name or a team.' : 'Check back after the next games.'}</Empty>)}
    {!body && list.length > n && <div class="center"><Btn onClick={() => view({ plMore: v.plMore + 1 })}>Show 50 more of {list.length}</Btn></div>}</>;
}
export function gainers(team, outs) { return Object.entries(S.base.players).filter(([id, p]) => p.t === team && p.u?.[0] >= 14 && !outs.includes(+id)).map(([id, p]) => { const f = (s) => usual(p, s) * outLift(S.base, +id, p, s, outs).v; return { pid: +id, p, pts: f('PTS'), reb: f('REB'), ast: f('AST') }; }).filter(x => x.pts >= 0.25 || x.ast >= 0.15 || x.reb >= 0.2).sort((a, b) => b.pts + b.ast + b.reb - a.pts - a.ast - a.reb); }
function Outs() {
  const games = S.slate?.games || [], inj = S.live?.inj || []; if (!games.length) return <Empty title="No games soon" />;
  return <>{games.flatMap(g => [g.away, g.home]).map(t => { const l = inj.filter(x => (S.base.players[x.pid]?.t || x.team) === t), outs = l.filter(x => isOut(x.status)), maybe = l.filter(x => !isOut(x.status)), key = outs.filter(x => (S.base.players[x.pid]?.u?.[0] ?? 0) >= 15 && S.base.players[x.pid].rs > 0), gain = key.length ? gainers(t, outs.map(x => x.pid)).slice(0, 4) : []; if (!l.length) return null;
    return <Section key={t} title={<TeamLink t={t}>{teamName(t)}</TeamLink>}><ul class="inj">{[...outs, ...maybe].sort((a, b) => (S.base.players[b.pid]?.avg[0] ?? 0) - (S.base.players[a.pid]?.avg[0] ?? 0)).map(x => <li key={x.pid} class="two"><button class="link plain" onClick={() => openPlayer(x.pid)}><strong>{x.name}</strong><Role pid={x.pid} /></button><span class="note">{S.base.players[x.pid] ? `${Math.round(S.base.players[x.pid].avg[0])} min` : ''}</span><span class={isOut(x.status) ? 'tough' : ''}>{x.status}{x.what ? `, ${x.what.toLowerCase()}` : ''}</span></li>)}</ul>
      {gain.length > 0 && <p class="gain"><strong>Who gains:</strong> {gain.map((x, i) => <span key={x.pid}>{i ? ', ' : ''}<button class="link" onClick={() => openPlayer(x.pid)}>{x.p.n}</button> ({[['pts', x.pts], ['reb', x.reb], ['ast', x.ast]].filter(y => y[1] >= 0.15).map(([k, z]) => `${signed(z)} ${k}`).join(', ')})</span>)}.</p>}{outs.length > 0 && !key.length && <p class="note">Nobody out here was playing big minutes lately, so roles stay the same.</p>}</Section>; })}</>;
}
export { Rank };
