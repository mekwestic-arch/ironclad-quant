// The night's official picks. Each game's picks are whatever the lists showed at the last reading before its tip; after that they
// can't change. Also remembers the first price shown for each pick, so we can see whether prices moved our way.
import { chanceAt } from './price.mjs';
import { holdLikely, legOf, likely, longShots, matchups, otherMatchups, readySlips } from './lists.mjs';
import { formulaNumber } from './trained.mjs';
import { noteEarly } from './early.mjs';
import { noteMix } from './mix.mjs';
import { noteSurest } from './surest.mjs';
import { noteUnders } from './unders.mjs';
import { noteSteady } from './steady.mjs';
import { isOut } from './espn.mjs';
import { mean } from './util.mjs';

const slim = (l) => [l.pid, l.s, l.k, +l.p.toFixed(3), l.src, l.gid];
export const unslim = (a) => ({ pid: a[0], s: a[1], k: a[2], p: a[3], src: a[4], gid: a[5], id: `${a[5]}|${a[0]}|${a[1]}|${a[2]}` });
// Slips are built from the night's two lists, leaving out games that have begun. The job saves these and the page shows these, so what is
// offered is what gets graded. Before the first tip nothing is left out.
export function slipsNow(slate, open, { lk = likely(slate), mt = matchups(slate) } = {}) { const on = (p) => open.has(p.gid); return readySlips(slate, { lk: lk.filter(on), mt: mt.filter(on) }); }
// use: which version runs the lists (base.use). Both versions' numbers are written down with the picks, so they can be compared afterwards.
const both = (slate, gid) => slate.plays.filter(p => p.gid === gid && p.tr != null && p.u != null).map(p => [p.pid, p.s, p.k, +p.p.toFixed(3), +p.u.toFixed(2), +formulaNumber(p, slate.players.get(p.pid).mn).toFixed(2), p.tr]);
export function updateNight(doc, slate, now, use = null) {
  const n = doc?.d === slate.day ? structuredClone(doc) : { v: 1, d: slate.day, games: {}, first: {}, slips: {} }, iso = new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const open = new Set(slate.games.filter(g => Date.parse(g.start) > now && !g.lock).map(g => g.id)), begun = new Set(slate.games.filter(g => !open.has(g.id)).map(g => g.id)), hold = holdLikely(n.hold, slate, now, open); if (hold) n.hold = hold; slate.hold = hold; const mt = matchups(slate), lk = likely(slate), lg = longShots(slate), alt = otherMatchups(slate, !!use?.picks), rung = new Map(slate.plays.map(p => [`${p.gid}|${p.pid}|${p.s}`, p]));
  slate.games.forEach(g => {
    if (!open.has(g.id)) return; if (!(g.main || []).length) return;
    // kept: his line is gone for a moment, so the pick stays as it was
    const take = (list) => list.filter(p => p.gid === g.id).map(p => slim(legOf(p))), have = take(lk), kept = hold ? (n.games[g.id]?.likely || []).filter(l => !have.some(x => x[0] === l[0]) && now - (hold.gone[l[0]] || 0) < 45 * 60e3 && !isOut(slate.inj.get(l[0])?.status) && hold.picks.some(x => x[1] === l[0])) : []; n.games[g.id] = { start: g.start, at: iso, match: take(mt), likely: [...have, ...kept], long: take(lg), ...(alt ? { alt: take(alt), by: use?.picks ? 't' : 'f', tr: both(slate, g.id) } : {}), ...(g.mn ? { mn: Object.fromEntries(Object.entries(g.mn.p).map(([pid, v]) => [pid, v.slice(0, 5)])) } : {}), kal: g.kal || {}, nov: g.novAt && now - Date.parse(g.novAt) < 45 * 60e3 ? g.nov || {} : {} };   // an old Novig price is worse than none
  });
  [['m', mt], ['l', lk]].forEach(([tag, list]) => list.forEach(p => { if (!open.has(p.gid)) return; const key = `${tag}|${p.gid}|${p.pid}|${p.s}`, l = legOf(p); if (!n.first[key]) n.first[key] = [l.k, +l.p.toFixed(3), iso, null]; }));
  Object.entries(n.first).forEach(([key, f]) => { const id = key.slice(2), p = rung.get(id); if (p && open.has(p.gid)) { const r = chanceAt(p.rungs, f[0]); f[3] = r ? +r.p.toFixed(3) : f[3]; } });
  noteEarly(n, slate, now, chanceAt); noteMix(n, slate, open, (g) => n.games[g.id]?.nov, mt); noteSurest(n, slate, now, open); noteUnders(n, slate, open, (g) => n.games[g.id]?.nov, mt); noteSteady(n, slate, open);
  slipsNow(slate, open, { lk, mt }).forEach(s => { const was = n.slips[s.key], locked = was && was.legs.some(l => begun.has(l[5]));   // a postponed game is in neither set: it doesn't count as begun
    if (!locked) n.slips[s.key] = { name: s.name, p: +s.p.toFixed(3), at: iso, legs: s.legs.map(slim) }; });
  return n;
}
// What the site shows for games that have begun: the picks as they were saved at the tip.
export const savedPicks = (n, games) => Object.fromEntries(games.filter(g => n?.games?.[g.id]).map(g => { const { match, likely } = n.games[g.id]; return [g.id, { match, likely }]; }));
// The ready-made slips that can't change any more, because one of their games has begun. These are the ones that get graded.
export const savedSlips = (n, games) => { const on = new Set(games.map(g => g.id)); return Object.fromEntries(Object.entries(n?.slips || {}).filter(([, s]) => s.legs.some(l => on.has(l[5])))); };
// -> what the record builder expects for a night that really ran
export function closeNight(n) {
  const g = Object.values(n.games || {}); if (!g.length) return null;
  const all = (k) => g.flatMap(x => (x[k] || []).map(unslim)), final = new Set([...all('match').map(l => `m|${l.gid}|${l.pid}|${l.s}`), ...all('likely').map(l => `l|${l.gid}|${l.pid}|${l.s}`)]), moves = Object.entries(n.first || {}).filter(([k, f]) => final.has(k) && f[3] != null).map(([, f]) => 100 * (f[3] - f[1]));
  return { early: n.early || null, mix: n.mix || null, surest: n.surest || null, unders: n.unders || null, steady: n.steady || null, lists: { match: all('match'), likely: all('likely'), long: all('long'), slips: Object.entries(n.slips || {}).map(([key, s]) => ({ key, name: s.name, p: s.p, legs: s.legs.map(unslim) })) }, saved: g.length, clv: moves.length ? +mean(moves).toFixed(2) : null, alt: all('alt'), by: g.at(-1).by || null, tr: Object.fromEntries(Object.entries(n.games).filter(([, x]) => x.tr).map(([id, x]) => [id, { tr: x.tr }])), mn: Object.fromEntries(Object.entries(n.games).filter(([, x]) => x.mn).map(([id, x]) => [id, x.mn])), kal: Object.fromEntries(Object.entries(n.games).map(([id, x]) => [id, x.kal])), nov: Object.fromEntries(Object.entries(n.games).map(([id, x]) => [id, x.nov || {}])) };
}
