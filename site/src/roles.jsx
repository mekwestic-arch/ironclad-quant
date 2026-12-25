// How receivers are used: the labels on a card, where he lines up and who he'll see, his routes against theirs, and the lists by role.
import { useState } from 'preact/hooks';
import { KINDS_R, ROLE, RT_SHARE, part } from '../../engine/core/roles.mjs';
import { sees, topTarget, useRank } from '../../engine/core/matchup.mjs';
import { isOut } from '../../engine/core/espn.mjs';
import { S, view } from './store.js';
import { Btn, Chip, Empty, Fold, Jersey, Rank, Section, openPlayer } from './ui.jsx';
import { isOver } from './week.jsx';
import { POS, ordinal, sideOf, signed, teamName } from './fmt.js';

export const Tags = ({ pl, n = 9 }) => (pl?.tg?.length ? <span class="tags">{pl.tg.slice(0, n).map(k => <i key={k}>{ROLE[k]}</i>)}</span> : null);
// Lineup shares are estimates, so they are shown in steps of five.
const five = (v) => Math.max(5, Math.min(95, 5 * Math.round(20 * v))), pct = (v) => `${Math.round(100 * v)}%`, USUAL = { W: { first: .68, won: .43 }, T: { first: .57, won: .49 } };
export const slotOf = (pl) => (pl.sl ? five(pl.sl[0]) : null);
const where = (c) => (c.in ? 'in the slot' : c.left >= .65 ? 'outside left' : c.left <= .35 ? 'outside right' : 'both sides');

// Where he lines up, and which corners that puts in front of him.
export function LinesUp({ pl, opp, outs }) {
  const s = slotOf(pl); if (s == null) return null; const T = S.base.teams[opp], who = sees(S.base, pl, opp, outs), gone = (T?.cb || []).filter(c => outs.includes(c[0]) && c[2] >= 60), lean = pl.sl[2] >= 30 && Math.abs(pl.sl[1] - .5) >= .1 ? (pl.sl[1] > .5 ? 'left' : 'right') : null;
  return <div class="lines-up"><h3>Where he lines up</h3><div class="lineup" role="img" aria-label={`In the slot about ${s}% of the time, outside about ${100 - s}%`}><span style={{ flexGrow: s }}><b>{s}%</b> slot</span><span style={{ flexGrow: 100 - s }}><b>{100 - s}%</b> outside</span></div>
    {who && <table class="data"><thead><tr><th scope="col">Who he'll see</th><th scope="col">How often</th><th scope="col">Thrown at</th><th scope="col">Yards each</th></tr></thead><tbody>{who.map(c => <tr key={c.n}><td class="wrap">{c.n}<span class="under">{where(c)}</span></td><td>{five(c.share)}%</td><td>{c.tgt}</td><td>{c.ypt?.toFixed(1) ?? ''}</td></tr>)}</tbody></table>}
    {gone.length > 0 && <p class="note"><span class="soft">Out:</span> {gone.map(c => c[1]).join(', ')}.{who && who.reduce((t, c) => t + c.share, 0) < .97 ? ' A backup covers the rest.' : ''}</p>}{lean && <p class="note">More of his throws go to the {lean} side.</p>}
    <Fold title="How sure is this?"><p class="note">Free data has no lineup spots during a season, so his are worked out from where his throws go, how deep they are, his size and who ends up on him. Checked against 139 receivers' real numbers, that was off by about ten points. Left and right are as the quarterback sees it. Some teams send their best corner wherever the top receiver goes, which nobody can know beforehand.</p><p class="note">Slot or outside counts in the rank for catches. The corners themselves don't: over seven seasons their own numbers added nothing once the team's defense was known. A missing starter does help a little.</p></Fold></div>;
}
// The same in one line, for a card.
export function seesMost(pl, opp, outs) {
  const l = sees(S.base, pl, opp, outs); if (!l) return null; const [a, b] = l, two = b && !a.in && !b.in && a.share - b.share < .06; return `Most often he'll see ${two ? `${a.n} or ${b.n} outside` : `${a.n} ${a.in ? 'in the slot' : 'outside'}${a.ypt != null && a.tgt >= 15 ? `, who allows ${a.ypt.toFixed(1)} yards a throw` : ''}`}.`;
}
// His routes next to what this defense gives up on them, then first looks and hands.
export function RoutesHands({ pl, opp }) {
  const [all, setAll] = useState(false); if (!pl.rt || !USUAL[pl.p] || pl.rn < 8) return null; const T = S.base.teams[opp] || null, u = USUAL[pl.p], h = pl.hd, rows = KINDS_R.map(([k, name], i) => ({ k, name, v: part(pl.rt, i), avg: part(RT_SHARE[pl.p], i), rk: T?.kd?.[i][1] })).sort((a, b) => b.v - a.v), show = all ? rows : rows.filter((r, i) => i < 4 || (i < 7 && r.v >= .08)), W = pl.p === 'W', top = rows[0].v;
  const say = h && h[0] >= 5 ? [`He's the first read on ${pct(h[1] / h[0])} of his throws (usual ${pct(u.first)})${h[2] / h[0] >= .15 ? ` and the safety valve on ${pct(h[2] / h[0])}` : ''}.`, h[9] >= 5 ? `He caught ${h[11]} of ${h[9]}; an average receiver would have caught ${Math.round(h[10])} of those.` : '', h[4] >= 4 ? `With a defender on him he won ${h[5]} of ${h[4]} (usual ${pct(u.won)}).` : '', `He dropped ${h[7] || 'none'}.`].filter(Boolean).join(' ') : '';
  return <Section title="His routes and hands"><Tags pl={pl} />
    <table class="data routes"><thead><tr><th scope="col">Route</th><th scope="col">His throws</th><th scope="col">Usual</th>{T && <th scope="col">Catches allowed</th>}</tr></thead><tbody>{show.map(r => <tr key={r.k}><td><span class="rt-name">{r.name}</span><i class="rt-bar"><b style={{ width: `${100 * r.v / top}%` }} /></i></td><td class={r.v >= 1.2 * r.avg && r.v >= .08 ? 'more' : ''}>{pct(r.v)}</td><td>{pct(r.avg)}</td>{T && <td><Rank rk={r.rk} /></td>}</tr>)}</tbody></table>
    {!all && rows.length > show.length && <Btn kind="text" onClick={() => setAll(true)}>Show every route</Btn>}{T && <p class="note">{`Catches allowed: where the ${teamName(opp)} rank on that route. 32nd gives up the most.`}</p>}
    {say && <p>{say}</p>}
    <Fold title="What counts, and how sure is it?"><p class="note">{S.base.rc ? 'Every route was charted by hand.' : "This season's routes are a careful guess from how deep each throw went, the side, the catch and the run after it, because the hand-charted ones only come out after a season. The guess gets a bit more than half of single throws exactly right, and a receiver's mix over a season comes out close. Last season's are the charted ones."}</p><p class="note">{W ? "His routes, slot or outside, and whether a defense struggles with the receivers who are thrown to most all count in the rank for catches. Tested on seven seasons, together they sorted good matchups from bad ones clearly better than before. For yards his routes count a little, because there they helped less." : "For tight ends none of this showed up in the results, so it doesn't move the rank."} Hands don't count: a receiver's catch rate in one half of a season says little about the other half.</p></Fold></Section>;
}

// ---------------------------------------------------------------- lists by role (the Players tab)
const short = (pl) => pl.zs.slice(0, 6).reduce((a, v) => a + v, 0), deep = (pl) => pl.zs.slice(9).reduce((a, v) => a + v, 0), extra = (pl) => (pl.hd ? pl.hd[11] - pl.hd[10] : 0);
const ORDER = ['slot', 'wide', 'short', 'deep', 'out', 'hitch', 'slant', 'cross', 'dig', 'go', 'post', 'corner', 'screen', 'first', 'hands'], AGAINST = { slot: 'slot receivers', wide: 'outside receivers', first: 'top receivers', short: 'short throws', deep: 'throws of 20 yards or more' };
export const roleFact = (pl, k) => (k === 'slot' ? `about ${slotOf(pl)}% in the slot` : k === 'wide' ? `about ${100 - slotOf(pl)}% outside` : k === 'short' ? `${pct(short(pl))} of his throws under 10 yards` : k === 'deep' ? `${pct(deep(pl))} of his throws 20+ yards` : k === 'first' ? (pl.hd ? `first read on ${pct(pl.hd[1] / Math.max(1, pl.hd[0]))}` : 'often the first read') : k === 'hands' ? (pl.hd ? `caught ${pl.hd[11]} where ${Math.round(pl.hd[10])} is average` : 'sure hands') : `${pct(part(pl.rt, KINDS_R.findIndex(x => x[0] === k)))} of his throws, usual ${pct(part(RT_SHARE[pl.p], KINDS_R.findIndex(x => x[0] === k)))}`);
const SIZE = { slot: pl => pl.sl?.[0] ?? 0, wide: pl => 1 - (pl.sl?.[0] ?? 1), short, deep, hands: extra, first: pl => pl.u.TGT || 0 };
// Everybody with a role, those still to play first, softest opponent for that role on top. -> [{ pid, pl, opp, g, rk }]
export function byRole(k) {
  const size = SIZE[k] || (pl => part(pl.rt, KINDS_R.findIndex(x => x[0] === k))), games = S.slate?.games || []; return Object.entries(S.base.players).filter(([, pl]) => pl.tg?.includes(k) && !pl.old && (pl.u.TGT || 0) >= 3).map(([id, pl]) => {
    const g = games.find(x => (x.home === pl.t || x.away === pl.t) && !isOver(x)) || null, opp = g && !isOut(S.slate.inj.get(+id)?.status) ? (g.home === pl.t ? g.away : g.home) : null, r = opp && k !== 'hands' ? useRank(S.base.teams[opp], k) : null; return { pid: +id, pl, g, opp, rk: r ? r[0] : null, size: size(pl) }; }).sort((a, b) => (b.opp ? 1 : 0) - (a.opp ? 1 : 0) || (b.rk ?? 0) - (a.rk ?? 0) || b.size - a.size);
}
export const against = (k) => AGAINST[k] || (ROLE[k] || '').toLowerCase();
export function Roles() {
  const k = ORDER.includes(S.view.plRole) ? S.view.plRole : 'slot', list = byRole(k), busy = list.some(x => x.opp);
  return <><div class="chips" role="group" aria-label="Role">{ORDER.map(r => <Chip key={r} on={r === k} onClick={() => view({ plRole: r })}>{ROLE[r]}</Chip>)}</div>
    <p class="note key">{k === 'hands' ? 'They catch clearly more than an average receiver would on the same throws. It swings a lot from month to month.' : `${busy ? 'Softest opponent first. ' : ''}The rank is how many ${k === 'short' || k === 'deep' ? 'yards' : 'catches'} this week's opponent gives up to ${against(k)}: 32nd is the most.`}</p>
    {list.length ? <div class="group">{list.map(x => <div class="row" key={x.pid}><button class="row-main" onClick={() => openPlayer(x.pid)}><Jersey t={x.pl.t} num={x.pl.num} size={34} /><span class="row-text"><strong>{x.pl.n}</strong><span>{POS[x.pl.p]}, {roleFact(x.pl, k)}</span></span><span class="row-side">{k === 'hands' ? <strong class="soft">{signed(extra(x.pl), 0)}</strong> : x.rk ? <Rank rk={x.rk} /> : null}{x.opp && <span class="note">{sideOf(x.g, x.pl.t)} {x.opp}</span>}</span></button></div>)}</div> : <Empty title="Nobody right now">Nobody plays that way enough to say so.</Empty>}</>;
}

// ---------------------------------------------------------------- a team's page: receivers against them
const heat = (rk) => (rk >= 30 ? 'soft2' : rk >= 24 ? 'soft1' : rk <= 3 ? 'tough2' : rk <= 9 ? 'tough1' : '');
export function Against({ t }) {
  const T = S.base.teams[t], cell = ([raw, rk]) => <td class={heat(rk)}><strong>{signed(100 * (raw - 1), 0)}%</strong><em>{ordinal(rk)}</em></td>; if (!T.vs || !T.kd) return null;
  return <Section title="Receivers against them" note="What each kind of receiver gets, next to his usual."><table class="heat"><thead><tr><th /><th scope="col">Yards</th><th scope="col">Catches</th></tr></thead><tbody>{[['Top receivers', 'no1'], ['Slot receivers', 'slot'], ['Outside receivers', 'wide']].map(([n, k]) => <tr key={k}><th scope="row">{n}</th>{cell(T.vs[k][1])}{cell(T.vs[k][0])}</tr>)}</tbody></table>
    <Fold title="By route"><table class="data"><thead><tr><th scope="col">Route</th><th scope="col">Catches allowed</th><th scope="col">Rank</th></tr></thead><tbody>{KINDS_R.map(([k, name], i) => ({ k, name, v: Math.exp(T.kd[i][0]) - 1, rk: T.kd[i][1] })).sort((a, b) => b.rk - a.rk).map(r => <tr key={r.k}><td class="wrap">{r.name}</td><td>{signed(100 * r.v, 0)}%</td><td><Rank rk={r.rk} /></td></tr>)}</tbody></table><p class="note">Against an average defense, per pass play. One route is a small sample, so read a rank as a hint.</p></Fold></Section>;
}
export { topTarget };
