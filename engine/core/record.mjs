// Season record: every night replayed with the site's own lists, plus the file behind "Test an idea".
import { boxOf, gradeLeg, gradeSlip, nightLists, nightSlate, tally } from './replay.mjs';
import { B, statOf } from './espn.mjs';
import { posOf } from './season.mjs';
import { sum } from './util.mjs';
import { novigAt } from './novig.mjs';
import { measure, standing } from './handover.mjs';
import { formulaNumber } from './trained.mjs';
import { earlyStanding, gradeEarly } from './early.mjs';
import { gradeMix, mixStanding } from './mix.mjs';
import { addUp, gradeMinutes } from './minutes.mjs';
import { gradeSurest, surestStanding } from './surest.mjs';
import { gradeUnders, undersStanding } from './unders.mjs';
import { steadyStanding } from './steady.mjs';

export const RECORD_FROM = (year) => `${year}1101`;          // the first ten days have too little history to rank anyone
export const packLeg = (l) => [l.pid, l.s, l.k, +l.p.toFixed(3), l.src, l.v, l.gid];
export const unpackLeg = (a) => ({ pid: a[0], s: a[1], k: a[2], p: a[3], src: a[4], v: a[5], gid: a[6], hit: a[5] == null ? null : a[5] >= a[2] });

// The nightly checklist, fixed on Dec 24 before looking at any results. Good night = 4 of 5.
export function checklist({ saved, games, lists, board, clv }) {
  const t = lists.reduce((a, l) => ({ n: a.n + l.n, hits: a.hits + l.hits, exp: a.exp + l.exp, units: a.units + l.units, v: a.v + l.sd ** 2 }), { n: 0, hits: 0, exp: 0, units: 0, v: 0 }), roi = t.n ? t.units / t.n : null, all = board.n ? board.units / board.n : null;
  return [saved == null ? null : saved >= games, t.n ? t.units > 0 : null, clv == null ? null : clv > 0, t.n ? Math.abs(t.hits - t.exp) <= 2 * Math.sqrt(t.v) : null, roi == null || all == null ? null : roi > all];
}
export function gradeNight(L, box, boardLegs) {
  const lists = {}, picks = {}; for (const k of ['match', 'likely', 'long']) { const g = (L[k] || []).map(l => gradeLeg(l, box)); lists[k] = tally(g); picks[k] = g.map(packLeg); }
  const slips = (L.slips || []).map(s => { const g = gradeSlip(s, box); return { key: s.key, p: +g.p.toFixed(3), hit: g.hit, legs: g.legs.map(packLeg) }; }), board = tally(boardLegs.map(l => gradeLeg(l, box))); return { lists, picks, slips, board };
}

const LAB_STATS = ['PTS', 'REB', 'AST', '3PM', 'P+A', 'P+R', 'PRA'], b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return typeof btoa === 'function' ? btoa(s) : Buffer.from(u8).toString('base64'); };
export const LAB_COLS = [['day', 1], ['pid', 2], ['stat', 1], ['pos', 1], ['line', 2], ['p', 2], ['val', 1], ['rank', 1], ['posRk', 1], ['styRk', 1], ['defRk', 1], ['paceRk', 1], ['flags', 1], ['hits', 1], ['ratio', 1], ['min', 1], ['spread', 1], ['opp', 1], ['cost', 2], ['share', 1], ['extra', 1]];   // extra: predicted minutes against his recent average, in quarters of a minute + 120 (0 = not known); cost: Novig's price at tip with its fee, in hundredths of a cent; share: waiting money on the Over + 1 (0 = not known)
export const FLAG = { home: 1, b2b: 2, fav: 4, out: 8, tough: 16, start: 32, kal: 64, his: 128 };

// One line as a row of numbers, in the order of LAB_COLS. Used for the season file and, the same way, for tonight's plays.
export function labRow(slate, base, p, { d, day = 0, pid = () => 0, v = 0, nov = null }) {
  if (!LAB_STATS.includes(p.s) || p.u == null) return null; const nv = novigAt(nov, p.pid, p.s, p.k), w = slate.players.get(p.pid), T = base.teams[w.opp], pl = w.pl, i = base.order.indexOf(w.opp), sp = w.game.spread == null ? 0 : w.home ? w.game.spread : -w.game.spread;
  const main = p.s === 'P+A' || p.s === 'P+R' || p.s === 'PRA' ? 'PTS' : p.s, sty = pl.sty ? 1 + pl.sty.filter((x, j) => j !== i && x < pl.sty[i]).length : 0;
  return [day, pid(), LAB_STATS.indexOf(p.s), 'GFC'.indexOf(pl.p), Math.round(p.line * 2), Math.round(p.p * 1000), Math.min(255, v), p.rank, T.pos[pl.p][main][1], sty, T.def[1], T.pace[1],
    (w.home ? 1 : 0) | (base.teams[w.team].last === prev(d) ? 2 : 0) | (sp < 0 ? 4 : 0) | (p.out.up >= 0.03 ? 8 : 0) | (w.def?.tough ? 16 : 0) | (pl.log[0]?.[13] ? 32 : 0) | (p.src !== 'dk' ? 64 : 0) | (p.kind && p.big ? 128 : 0), p.hits, Math.max(0, Math.min(255, Math.round(100 * p.u / p.line))), Math.min(255, Math.round(pl.u[0] * 4)), Math.max(0, Math.min(255, Math.round(sp * 2) + 100)), i, nv ? Math.round(nv.cost * 100) : 0, nv ? nv.share + 1 : 0, w.mn ? Math.max(1, Math.min(239, Math.round(4 * (w.mn[0] - w.mn[4])) + 120)) : 0];
}
// The formula got the expected minutes on Dec 31, 2026. The nights before are measured with the better formula too, worked out from the minutes
// saved at the tip, so the trained version is always up against the best one.
const NEW_FORMULA = '20270101';
const withNew = (L, slate) => { const at = new Map(slate.plays.map(p => [`${p.gid}|${p.pid}|${p.s}`, p])); return Object.fromEntries(Object.entries(L.tr).map(([gid, g]) => [gid, { ...g, tr: (g.tr || []).map(r => { const p = at.get(`${gid}|${r[0]}|${r[1]}`); return p?.u == null ? r : [...r.slice(0, 5), +formulaNumber({ ...p, u: r[4] }, L.mn?.[gid]?.[r[0]]).toFixed(2), ...r.slice(6)]; }) }])); };
// before: { day: { game: { pid: [minutes, recent average] } } }, the nights before minutes went live, called by a version that had only seen past seasons
export function buildRecord(S, defenders, { from, live = {}, before = {}, log = () => {} } = {}) {
  const days = [...new Set(S.games.map(g => g.d))].filter(d => d >= from), nights = [], early = [], mix = [], sure = [], und = [], calm = [], rows = [], pids = [], duel = [], mins = [], pidIx = new Map(), cal = Array.from({ length: 19 }, () => [0, 0, 0]), names = {};
  const pix = (p) => { if (!pidIx.has(p)) { pidIx.set(p, pids.length); pids.push(p); } return pidIx.get(p); };
  days.forEach((d, di) => {
    const n = nightSlate(S, d, defenders); if (!n) return; const box = boxOf(S, d), L = live[d]?.lists ? live[d] : null, seen = before?.[d]; if (seen && !L?.mn) n.slate.players.forEach((w, pid) => { const b = seen[w.gid]?.[pid]; if (b) w.mn = [b[0], 0, 0, 0, b[1]]; });
    const lists = L ? L.lists : nightLists(n.slate);
    const boardLegs = n.slate.plays.filter(p => LAB_STATS.includes(p.s)).map(p => ({ gid: p.gid, pid: p.pid, s: p.s, k: p.k, p: p.p, src: p.src })), g = gradeNight(lists, box, boardLegs), games = n.slate.games.length;
    if (L?.mix) mix.push(gradeMix(L.mix, (gid, pid, s) => { const r = box.get(`${gid}|${pid}`); return r ? statOf(r, s) : null; }));
    if (L?.surest) { const legs = gradeSurest(L.surest, (gid, pid, s) => { const r = box.get(`${gid}|${pid}`); return r ? statOf(r, s) : null; }); sure.push({ d, legs, likely: g.lists.likely }); legs.forEach(l => { names[l.pid] = S.names.get(l.pid)?.name || String(l.pid); }); }
    if (L?.steady) { const on = (l) => { const r = box.get(`${l.gid}|${l.pid}`), q = r && S.games.find(x => x.id === l.gid); return { ...l, on: !!q && (L.steady[l.gid] || []).includes(r[B.side] ? q.away : q.home) }; }, known = (l) => !!L.steady[l.gid], take = (k) => g.picks[k].map(unpackLeg).filter(known).map(on); calm.push({ d, match: take('match'), likely: take('likely'), surest: L.surest ? gradeSurest(L.surest, (gid, pid, s) => { const r = box.get(`${gid}|${pid}`); return r ? statOf(r, s) : null; }).filter(known).map(on) : [] }); }
    if (L?.unders) { const legs = gradeUnders(L.unders, (gid, pid, s) => { const r = box.get(`${gid}|${pid}`); return r ? statOf(r, s) : null; }); und.push({ d, legs }); legs.forEach(l => { names[l.pid] = S.names.get(l.pid)?.name || String(l.pid); }); }
    if (L?.early) early.push(...gradeEarly(L.early, (gid, pid, s) => { const r = box.get(`${gid}|${pid}`); return r ? statOf(r, s) : null; })); const num = L?.tr ? measure(d < NEW_FORMULA ? withNew(L, n.slate) : L.tr, box) : [], other = num.length ? tally(L.alt.map(l => gradeLeg(l, box))) : null; if (num.length) duel.push({ d, num, ...(L.by === 't' ? { own: other, alt: g.lists.match } : { own: g.lists.match, alt: other }) });   // own: the formula's list, alt: the trained one's
    if (L?.mn && Object.keys(L.mn).length) mins.push({ d, t: S.games.filter(q => q.d === d && L.mn[q.id]).map(q => gradeMinutes(L.mn[q.id], q)) }); n.slate.players.forEach((w, pid) => { const m = L?.mn?.[w.gid]?.[pid], b = before?.[d]?.[w.gid]?.[pid]; w.mn = m || (b ? [b[0], 0, 0, 0, b[1]] : null); });
    nights.push({ d, src: L ? 'live' : 'replay', games, ...(L ? { saved: L.saved, clv: L.clv } : {}), ...g, check: checklist({ saved: L ? L.saved : null, games, lists: [g.lists.match, g.lists.likely], board: g.board, clv: L ? L.clv : null }) });
    [...g.picks.match, ...g.picks.likely, ...g.picks.long, ...g.slips.flatMap(s => s.legs)].forEach(a => { names[a[0]] = S.names.get(a[0])?.name || String(a[0]); });
    n.slate.plays.forEach(p => {
      const r = box.get(`${p.gid}|${p.pid}`); if (!r) return; const v = statOf(r, p.s);
      p.rungs.forEach(q => { if (q.src === 'kal' || q.k === p.k) { const b = Math.min(18, Math.floor(q.p * 20)); if (b >= 0 && cal[b]) { cal[b][0]++; cal[b][1] += q.p; cal[b][2] += v >= q.k ? 1 : 0; } } });
      const row = labRow(n.slate, n.base, p, { d, day: di, pid: () => pix(p.pid), v, nov: live[d]?.nov?.[p.gid] }); if (row) rows.push(row);
    });
    log(`${d} ${games} games, matchups ${g.lists.match.hits}/${g.lists.match.n}, likely ${g.lists.likely.hits}/${g.lists.likely.n}`);
  });
  const N = rows.length, cols = {}; LAB_COLS.forEach(([name, size], c) => { const a = new Uint8Array(N * size); rows.forEach((r, i) => { a[i * size] = r[c] & 255; if (size === 2) a[i * size + 1] = (r[c] >> 8) & 255; }); cols[name] = b64(a); });
  const total = (k) => { const a = nights.map(n => n.lists[k]); return { n: sum(a.map(x => x.n)), hits: sum(a.map(x => x.hits)), exp: +sum(a.map(x => x.exp)).toFixed(1), units: +sum(a.map(x => x.units)).toFixed(1), sd: +Math.sqrt(sum(a.map(x => x.sd ** 2))).toFixed(1) }; };
  const sl = (key) => { const a = nights.flatMap(n => n.slips.filter(s => s.key === key && s.hit != null)); return { n: a.length, hits: a.filter(s => s.hit).length, exp: +sum(a.map(s => s.p)).toFixed(1), units: +sum(a.map(s => (s.hit ? 1 / (s.p + 0.02) - 1 : -1))).toFixed(1) }; };
  return { record: { v: 1, from, nights, names, rival: standing(duel), early: earlyStanding(early), mix: mixStanding(mix), surest: surestStanding(sure), unders: undersStanding(und), steady: steadyStanding(calm), minutes: { nights: mins.length, ...addUp(mins.flatMap(x => x.t)), last: mins.length ? { d: mins.at(-1).d, ...addUp(mins.at(-1).t) } : null }, sum: { match: total('match'), likely: total('likely'), long: total('long'), ladder: sl('ladder'), four: sl('four'), trio: sl('match'), board: { n: sum(nights.map(n => n.board.n)), hits: sum(nights.map(n => n.board.hits)), exp: +sum(nights.map(n => n.board.exp)).toFixed(1), units: +sum(nights.map(n => n.board.units)).toFixed(1) } }, cal: cal.map((c, i) => [i * 5, c[0], c[0] ? +(c[1] / c[0]).toFixed(3) : null, c[0] ? +(c[2] / c[0]).toFixed(3) : null]) },
    lab: { v: 1, n: N, days, pids, names: Object.fromEntries(pids.map(p => [p, S.names.get(p)?.name || ''])), stats: LAB_STATS, order: null, cols } };
}
const prev = (k) => new Date(Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8) - 1)).toISOString().slice(0, 10).replaceAll('-', '');
