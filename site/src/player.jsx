import { feeOf } from '../../engine/core/paper.mjs';
import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import { KINDS, LADDER_MIN } from '../../engine/core/slate.mjs';
import { PARTS, defenders, lift, matchRank, outLift, styleRank, usual, word } from '../../engine/core/matchup.mjs';
import { numberParts } from '../../engine/core/trained.mjs';
import { chanceAt, judge, readPrice } from '../../engine/core/price.mjs';
import { logStat } from '../../engine/core/base.mjs';
import { isOut, isQuestionable } from '../../engine/core/espn.mjs';
import { S, toast } from './store.js';
import { lazy } from './data.js';
import { save, uid } from './user.js';
import { AddBtn, Btn, Chip, Fold, Jersey, Rank, Ruler, Section, Seg, Sheet, TeamLink, legFrom } from './ui.jsx';
import { PracticeBet } from './practice.jsx';
import { Bars, Court } from './charts.jsx';
import { Nov, novigFor, onKalshi, Prog, Why, isOn, stateOf, whyFor } from './tonight.jsx';
import { Minutes, Role, roleText } from './roles.jsx';
import { POS, POSS, SHORT, STAT_NAME, STAT_TAB, centsToAm, height, legText, ordinal, pc, plural, shortDate, signed, teamName, time } from './fmt.js';

export const WHY = [['matchup', 'The matchup'], ['defender', 'A weak defender'], ['minutes', 'More minutes'], ['revenge', 'Extra motivation'], ['other', 'Something else']];
const ORDER = ['PTS', 'REB', 'AST', '3PM', 'P+A', 'P+R', 'PRA', 'R+A', 'STL', 'BLK', 'S+B'], NOUN = { PTS: 'points', REB: 'rebounds', AST: 'assists', '3PM': 'threes' };
const statusOf = (pid) => { const x = S.slate?.inj.get(pid) || (S.live?.inj || []).find(i => i.pid === pid); return x || null; };

export function PlayerSheet({ id }) {
  const [a, b] = String(id).split('.'), pid = +a, pl = S.base?.players[pid], w = S.slate?.players.get(pid) || null, [pick, setPick] = useState(b || null);
  if (!pl) return <Sheet title="Player"><p class="note">He isn't in this season's data yet.</p></Sheet>;
  const kinds = KINDS[pl.p], mineFirst = [...kinds, ...ORDER.filter(s => !kinds.includes(s))], stats = w ? mineFirst.filter(s => w.plays.some(p => p.s === s)) : ['PTS', 'REB', 'AST', '3PM'], s = stats.includes(pick) ? pick : stats.find(k => kinds.includes(k)) || stats[0], play = w?.plays.find(p => p.s === s) || null, inj = statusOf(pid), hw = [height(pl.ht), pl.wt ? `${pl.wt} lb` : ''].filter(Boolean).join(', ');
  const next = w ? null : (S.base.sched || []).find(g => g.home === pl.t || g.away === pl.t), opp = w?.opp || (next ? (next.home === pl.t ? next.away : next.home) : null);
  return <Sheet title={pl.n} head={<div class="sheet-head"><Jersey t={pl.t} num={pl.num} size={56} /><div><h2>{pl.n}</h2><p><Role pid={pid} mins={false} />{POS[pl.p]}, <TeamLink t={pl.t} />{hw ? `. ${hw}` : ''}</p>{w && <p>{w.home ? 'Home against' : 'Away at'} the <TeamLink t={w.opp} />, {isOn(w.game) ? stateOf(w.game)?.detail || 'on now' : time(w.game.start)}</p>}</div></div>}>
    {inj && <p class={`banner ${isOut(inj.status) ? 'bad' : 'warn'}`}><strong>{inj.status}{inj.what ? `, ${inj.what.toLowerCase()}` : ''}.</strong> {inj.note}</p>}
    <p class="note role-text">{roleText(pid)}</p>
    <div class="chips tight" role="group" aria-label="Stat">{stats.map(k => <Chip key={k} on={k === s} onClick={() => setPick(k)}>{STAT_TAB[k]}</Chip>)}</div>
    {opp && pl.u && <Matchup pid={pid} pl={pl} s={s} opp={opp} w={w} play={play} next={next} />}
    <Minutes pid={pid} pl={pl} />
    {play && <Lines p={play} w={w} />}
    {play && !isOn(w.game) && <PracticeBet key={`n${play.id}`} p={play} />}
    {play && !isOn(w.game) && <PriceCheck key={play.id} p={play} />}
    {play && !isOn(w.game) && <Call p={play} />}
    <Recent pid={pid} pl={pl} s={s} line={play?.line ?? null} />
    {opp && pl.z && ['PTS', 'P+A', 'P+R', 'PRA', '3PM'].includes(s) && <Section title="Where he shoots" note={`Green spots are where the ${teamName(opp)} give up the most points. 30th is the softest.`}><Court ranks={S.base.teams[opp].zone.map(z => z[3])} shares={pl.z.map(z => z[0])} /></Section>}
    <Without pl={pl} s={s} /><Season pl={pl} />
  </Sheet>;
}
function Matchup({ pid, pl, s, opp, w, play, next }) {
  const base = S.base, T = base.teams[opp], rk = matchRank(base, pl, s, opp), parts = { PTS: ['PTS'], REB: ['REB'], AST: ['AST'], '3PM': ['3PM'], 'P+A': ['PTS', 'AST'], 'P+R': ['PTS', 'REB'], PRA: ['PTS', 'REB', 'AST'], 'R+A': ['REB', 'AST'] }[s]; if (!parts || rk == null) return null;
  const u = usual(pl, s), o = w ? outLift(base, pid, pl, s, w.outs) : { up: 0, down: 0, who: [], back: [] }, part = numberParts({ u, lift: lift(base, pl, s, opp), out: o }, w?.mn), add = part.opp, moves = [[part.up, o.who, 'out'], [part.down, o.back, 'back']].filter(([v, l]) => Math.abs(v) >= 0.2 && l.length), sty = parts.includes('PTS') ? styleRank(base, pl, opp) : null, d = parts.includes('PTS') ? defenders(base, pid, pl, opp, w?.oppOuts || []) : null, list = play ? whyFor(play) : [];
  const rows = [...parts.map(k => [`${POSS[pl.p]}, ${NOUN[k]}`, T.pos[pl.p][k][1], null]), ...(sty ? [['Players with his style', sty, null]] : []), ['Overall defense', T.def[1], null], ['Pace', 31 - T.pace[1], T.pace[1] === 1 ? 'Fastest' : T.pace[1] === 30 ? 'Slowest' : `${ordinal(T.pace[1])} fastest`]];
  return <Section title={next ? `Next: the ${teamName(opp)}, ${shortDate(next.d)}` : `Against the ${teamName(opp)}`}>
    <div class="big-rank"><Rank rk={rk} long /><Ruler rk={rk} /><div class="ends"><span>Toughest</span><span>Softest</span></div></div>
    <p class="lead">He usually gets <strong>{u.toFixed(1)}</strong> {STAT_NAME[s]}. This defense is worth about <strong>{Math.abs(add) < 0.05 ? '0' : signed(add)}</strong>{moves.map(([v, l, word], i) => <Fragment key={word}>{i || moves.length < 2 ? ', and ' : ', '}{word === 'back' ? 'sharing the floor with ' : ''}{l.slice(0, 2).map(q => base.players[q].n).join(' and ')}{word === 'out' ? ' being out' : ''} about <strong>{signed(v)}</strong></Fragment>)}.{Math.abs(part.min) >= 0.2 ? <> {part.min > 0 ? 'More' : 'Fewer'} minutes than lately: about <strong>{signed(part.min)}</strong>.</> : null}{base.use?.num && play?.tr != null ? <> All in, the trained version expects about <strong>{play.tr.toFixed(1)}</strong>.</> : w ? <> All in, expect about <strong>{part.all.toFixed(1)}</strong>.</> : null}</p>
    {list.length > 0 && <Why list={list.slice(0, 7)} />}
    <Fold title="How the rank is built"><table class="mini"><tbody>{rows.map(([t, r, tx]) => <tr key={t}><th scope="row">{t}</th><td class="wide"><Ruler rk={r} thin /></td><td>{tx || ordinal(r)}</td></tr>)}</tbody></table><p class="note">Each part is weighed by how much it changed results across 127,000 stat lines since 2023. 30th is always the softest.</p>{parts.includes('PTS') && pl.sim?.[opp]?.length > 0 && <p class="defs"><strong>Closest to his style against the {teamName(opp)}:</strong> {pl.sim[opp].map(([q, pts, us]) => `${base.players[q]?.n || 'A player since traded'} ${pts} points (usually ${us.toFixed(0)})`).join(', ')}.</p>}</Fold>
    {d && <p class="defs"><strong>Likely defenders:</strong> {d.top.map(x => x.n).join(', ').replace(/\.$/, '')}. <span class="note">From who took these assignments the last two seasons. The first name is right about 4 times in 10{d.fresh.length ? `; no history yet for ${d.fresh.slice(0, 3).map(x => x.n).join(', ')}` : ''}.</span></p>}
  </Section>;
}
function Lines({ p, w }) {
  const on = isOn(w.game), min = Math.min(LADDER_MIN[p.s] ?? 1, p.k), rows = p.rungs.filter(r => r.k >= min && r.p >= 0.04), from = (r) => (on ? '' : r.src === 'kal' ? `Kalshi asks ${Math.round(r.ask)}¢` : r.src === 'est' ? 'DraftKings sells it' : r.src === 'dk' ? `DraftKings ${p.over > 0 ? '+' : '−'}${Math.abs(p.over)}` : 'DraftKings'), [all, setAll] = useState(false), near = rows.findIndex(r => r.k === p.k), buy = (r) => r.k === p.k || onKalshi(p.gid, p.pid, p.s, r.k) || novigFor(p.gid, p.pid, p.s, r.k)?.on, some = !on && rows.some(r => r.k !== p.k && buy(r)), show = all ? rows : some ? rows.filter(buy) : rows.filter((r, i) => Math.abs(i - near) <= 3 || r.p >= 0.7);
  const moved = p.open?.[0] != null && p.open[0] !== p.line ? `The line opened at ${p.open[0]} and moved to ${p.line}.` : null;
  return <Section title="Lines and chances" note={moved}>
    <div class="ladder" role="table"><div class="ladder-head" role="row"><span>{STAT_TAB[p.s]}</span><span>{on ? 'Before tip' : 'Chance'}</span><span>{on ? '' : 'Pay up to'}</span><span /></div>{show.map(r => <div key={r.k} role="row" class={`rung ${r.k === p.k ? 'main' : ''}`}><span><strong>{r.k === p.k ? `Over ${p.line}` : `${r.k}+`}</strong><em>{from(r)}</em><Nov gid={p.gid} pid={p.pid} s={p.s} k={r.k} p={r.p} max={r.max} /></span><span class="rung-p"><i style={{ width: `${100 * r.p}%` }} /><b>{pc(r.p)}</b></span><span>{!on && r.max > 0 ? <><strong>{r.max}¢</strong><em>{centsToAm(r.max)}</em></> : ''}</span>{on ? <span class="add off" /> : <AddBtn leg={legFrom(p, r)} />}</div>)}</div>
    {rows.length > show.length && <Btn kind="text" onClick={() => setAll(true)}>Show all {rows.length} lines{some ? ', DraftKings too' : ''}</Btn>}{on && <Prog l={legFrom(p)} />}
    <p class="note">“20+” is the same bet as Over 19.5. {p.rungs.some(r => r.src === 'kal' || r.src === 'est') ? 'Kalshi comes first because its prices were the best guide to the real chance all season.' : `Kalshi doesn't sell ${STAT_NAME[p.s]}, so these come from DraftKings with its margin taken out.`}</p></Section>;
}
const NOVIG_RATE = 0.03;                             // Novig's usual fee, used when its own number isn't in tonight's prices
function PriceCheck({ p }) {
  const rows = p.rungs.filter(r => r.k >= Math.min(LADDER_MIN[p.s] ?? 1, p.k) && r.p >= 0.08), [k, setK] = useState(String(p.k)), [own, setOwn] = useState(''), [text, setText] = useState(''), [msg, setMsg] = useState(null), any = k === 'own', want = any ? Math.floor(+own) + 1 : +k, r = any && !(+own > 0) ? null : chanceAt(p.rungs, want), clear = () => setMsg(null);
  const go = (e) => {
    e.preventDefault(); if (!r) { setMsg({ bad: true, t: any && !(+own > 0) ? 'Type the line first, like 22.5.' : "That line is too far from any posted price to judge." }); return; } const c = readPrice(text); if (c == null) { setMsg({ bad: true, t: 'Type a price like 52, -108 or +120.' }); return; }
    const fee = +feeOf(c, S.slate.players.get(p.pid)?.game.nov?.[`${p.pid}|${p.s}`]?.[0]?.[4] ?? NOVIG_RATE).toFixed(2), j = judge(c + fee, r), l = legFrom(p, r), abs = Math.abs(j.gap), it = `The real chance is about ${pc(r.p)}, and Novig's fee makes that price ${(c + fee).toFixed(1)}¢.`; setMsg({ good: j.good, leg: l, t: j.good ? `Good price: ${abs}¢ under. ${it}` : j.gap > 0 ? `Skip: only ${abs}¢ under, and it needs ${j.need}¢. ${it}` : j.gap === 0 ? `Skip: no room at all. ${it}` : `Skip: ${abs}¢ too expensive. ${it}` });
    const same = (x) => x.gid === l.gid && x.pid === l.pid && x.s === l.s && x.k === l.k, last = S.user.checks.find(same), redo = last && Date.now() - Date.parse(last.at) < 10 * 60e3; if (!last || last.cents !== c) save({ checks: [{ id: uid(), at: new Date().toISOString(), gid: l.gid, pid: l.pid, n: l.n, t: l.t, o: l.o, s: l.s, k: l.k, p: l.p, src: l.src, cents: c, fee, good: j.good, start: l.start, day: l.day, v: null, hit: null, close: null }, ...S.user.checks.filter(x => !(redo && x === last))] });   // typed again within ten minutes: a correction, not a second price
  };
  return <Section title="Check another price" note="Type what Novig is asking for the same bet. Its fee is added for you. Check bad ones too, so you learn how often Novig is cheaper."><form class="check" onSubmit={go}><select value={k} onChange={(e) => { setK(e.currentTarget.value); clear(); }} aria-label="Which line">{rows.map(x => <option key={x.k} value={x.k}>{x.k === p.k ? `Over ${p.line}` : `${x.k}+`} {STAT_NAME[p.s]}</option>)}<option value="own">Another line</option></select>{any && <input value={own} onInput={(e) => { setOwn(e.currentTarget.value.replace(/[^\d.]/g, '')); clear(); }} inputmode="decimal" placeholder="Over 22.5" aria-label="The line" />}<input value={text} onInput={(e) => { setText(e.currentTarget.value); clear(); }} autocomplete="off" autocapitalize="off" placeholder="52, -108 or +120" aria-label="Novig's price" /><Btn kind="fill">Check</Btn></form>{msg && <div class={`verdict ${msg.good ? 'good' : msg.bad ? 'warn' : 'bad'}`} role="status"><span>{msg.t}</span>{msg.leg && <AddBtn leg={msg.leg} />}</div>}</Section>;
}
function Call({ p }) {
  const l = legFrom(p), have = S.user?.reads.find(r => r.gid === l.gid && r.pid === l.pid && r.s === l.s && r.hit == null), [open, setOpen] = useState(false);
  const add = (why) => { save({ reads: [{ id: uid(), at: new Date().toISOString(), gid: l.gid, pid: l.pid, n: l.n, t: l.t, o: l.o, s: l.s, k: l.k, p: l.p, src: l.src, why, rank: p.rank, start: l.start, day: l.day, v: null, hit: null, close: null }, ...S.user.reads] }); setOpen(false); toast('Saved. It gets graded after the game.'); }, undo = () => save({ reads: S.user.reads.filter(r => r !== have) });
  return <Section title="Your read" note={have ? null : 'When you see something, call it here. The Record tab shows which kinds of reads you win.'}>{have ? <p class="verdict good">You like {legText(have)}: {(WHY.find(x => x[0] === have.why) || WHY[4])[1].toLowerCase()}. <button class="link" onClick={undo}>Undo</button></p> : open ? <div class="chips wrap">{WHY.map(([k, t]) => <Chip key={k} onClick={() => add(k)}>{t}</Chip>)}</div> : <Btn onClick={() => setOpen(true)}>I like {legText(l)}</Btn>}</Section>;
}
function Recent({ pid, pl, s, line }) {
  const rows = [...(pl.log || [])].reverse(); if (rows.length < 2) return null; const vals = rows.map(r => logStat(r, s)), avg = vals.reduce((x, y) => x + y, 0) / vals.length, at = line ?? Math.floor(avg) + 0.5;
  return <Section title={`Last ${rows.length} games`} note={line == null ? 'No line right now, so the dashed line is his average.' : null}><Bars line={at} unit={STAT_NAME[s]} rows={rows.map((r, i) => ({ v: vals[i], top: r[1], tip: `${r[2] ? 'vs' : 'at'} ${teamName(r[1])}, ${shortDate(r[0])}, ${r[3]} minutes` }))} />
    <Fold title="Every game this season" onOpen={() => lazy('logs')}><div class="scroll"><table class="data"><thead><tr><th scope="col">Date</th><th scope="col">Opp</th><th scope="col">Min</th><th scope="col">Pts</th><th scope="col">Reb</th><th scope="col">Ast</th><th scope="col">3s</th><th scope="col">Shots</th></tr></thead><tbody>{(S.logs?.logs?.[pid] || pl.log || []).map(r => <tr key={r[15]}><td>{shortDate(r[0])}</td><td>{r[2] ? 'vs' : 'at'} {r[1]}</td><td>{r[3]}</td><td>{r[4]}</td><td>{r[5]}</td><td>{r[6]}</td><td>{r[7]}</td><td>{r[11]}</td></tr>)}</tbody></table></div></Fold></Section>;
}
const WO = { PTS: 3, REB: 4, AST: 5 };
function Without({ pl, s }) {          // each row: [who, games without him, min, pts, reb, ast, games with him, min, pts, reb, ast]
  const list = (pl.wo || []).filter(x => x[1] >= 2).sort((a, b) => b[1] - a[1]).slice(0, 4); if (!list.length) return null;
  const has = (PARTS[s] || []).every(k => WO[k]) && PARTS[s], ix = (has || ['PTS']).map(k => WO[k]), sum = (x, d) => ix.reduce((t, i) => t + x[i + d], 0), cell = (a, b) => <td>{a.toFixed(1)}<em class={a - b >= 0 ? 'soft' : 'tough'}>{signed(a - b)}</em></td>;
  return <Section title="Without a teammate"><table class="data"><thead><tr><th scope="col">Missing</th><th scope="col">Games</th><th scope="col">Minutes</th><th scope="col">{STAT_TAB[has ? s : 'PTS']}</th></tr></thead><tbody>{list.map(x => <tr key={x[0]}><td class="wrap">{S.base.players[x[0]]?.n || 'Teammate'}</td><td>{x[1]}</td>{cell(x[2], x[7])}{cell(sum(x, 0), sum(x, 5))}</tr>)}</tbody></table><p class="note">The small number is the change from games they both played.</p></Section>;
}
function Season({ pl }) { const [min, pts, reb, ast, tpm, stl, blk, tov] = pl.avg, t = [['Minutes', min], ['Points', pts], ['Rebounds', reb], ['Assists', ast], ['Threes', tpm], ['Steals', stl], ['Blocks', blk], ['Turnovers', tov]]; return <Section title="This season" note={`${plural(pl.g, 'game')}, ${pl.gs} started.${pl.usg?.[0] ? ` Uses ${pl.usg[0].toFixed(0)}% of his team's plays while on the floor${pl.usg[1] && pl.usg[2] >= 2 && Math.abs(pl.usg[1] - pl.usg[0]) >= 2 ? ` (${pl.usg[1].toFixed(0)}% this week)` : ''}.` : ''}`}><dl class="tiles">{t.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>{pl.hus && <p class="note">Hustle score {pl.hus[0]} of 100 this week: {pl.hus[2]} steals and blocks, {pl.hus[3]} rebounds, {pl.hus[4]} free throws and {pl.hus[5]} points per 36 minutes.</p>}</Section>; }
export { isQuestionable, word, Seg };
