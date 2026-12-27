// The week's official picks. Each game's picks are whatever the lists showed at the last reading before its kickoff; after that they
// can't change. Also remembers the first price shown for each pick, so we can see whether prices moved our way.
import { legOf, likely, longShots, matchups, otherMatchups, readySlips, scorers } from './lists.mjs';
import { formulaNumber } from './trained.mjs';
import { mean } from './util.mjs';

const slim = (l) => [l.pid, l.s, l.k, +l.p.toFixed(3), l.src, l.gid];
export const unslim = (a) => ({ pid: a[0], s: a[1], k: a[2], p: a[3], src: a[4], gid: a[5], id: `${a[5]}|${a[0]}|${a[1]}|${a[2]}` });
// Slips are built from the week's own lists, leaving out games that have begun. The job saves these and the page shows these, so what is
// offered is what gets graded. Before the week's first kickoff nothing is left out.
export function slipsNow(slate, open, { lk = likely(slate), mt = matchups(slate), td = scorers(slate) } = {}) { const on = (p) => open.has(p.gid); return readySlips({ ...slate, games: slate.games.filter(g => open.has(g.id)) }, { lk: lk.filter(on), mt: mt.filter(on), td: td.filter(on) }); }
// use: which version runs the lists (base.use). Both versions' numbers are written down with the picks, so they can be compared afterwards.
const both = (slate, gid) => slate.plays.filter(p => p.gid === gid && p.tr != null && p.u != null).map(p => [p.pid, p.s, p.k, p.src === 'line' ? null : +p.p.toFixed(3), +p.u.toFixed(2), +formulaNumber(p).toFixed(2), p.tr]);
export function updateWeek(doc, slate, now, use = null) {
  const n = doc?.wk === slate.wk ? structuredClone(doc) : { v: 1, wk: slate.wk, games: {}, first: {}, slips: {} }, iso = new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const open = new Set(slate.games.filter(g => Date.parse(g.start) > now && !g.lock).map(g => g.id)), begun = new Set(slate.games.filter(g => !open.has(g.id)).map(g => g.id)), mt = matchups(slate), lk = likely(slate), td = scorers(slate), lg = longShots(slate), alt = otherMatchups(slate, !!use?.picks), plays = new Map(slate.plays.map(p => [`${p.gid}|${p.pid}|${p.s}`, p]));
  slate.games.forEach(g => { if (!open.has(g.id) || (!(g.main || []).length && !Object.keys(g.kal || {}).length)) return; const take = (list) => list.filter(p => p.gid === g.id).map(p => slim(legOf(p))); n.games[g.id] = { start: g.start, at: iso, match: take(mt), likely: take(lk), td: take(td), long: take(lg), ...(alt ? { alt: take(alt), by: use?.picks ? 't' : 'f', tr: both(slate, g.id) } : {}), main: g.main || [], kal: g.kal || {}, outs: g.outs || [] }; });
  [['m', mt], ['l', lk], ['t', td]].forEach(([tag, list]) => list.forEach(p => { if (!open.has(p.gid)) return; const key = `${tag}|${p.gid}|${p.pid}|${p.s}`, l = legOf(p); if (!n.first[key] && l.src !== 'line') n.first[key] = [l.k, +l.p.toFixed(3), iso, null]; }));
  Object.entries(n.first).forEach(([key, f]) => { const p = plays.get(key.slice(2)); if (p && open.has(p.gid)) { const r = p.rungs.find(x => x.k === f[0]); f[3] = r ? +r.p.toFixed(3) : f[3]; } });
  slipsNow(slate, open, { lk, mt, td }).forEach(s => { const was = n.slips[s.key], locked = was && was.legs.some(l => begun.has(l[5])); if (!locked) n.slips[s.key] = { name: s.name, p: +s.p.toFixed(3), at: iso, legs: s.legs.map(slim) }; });
  return n;
}
// The ready-made slips that can't change any more, because one of their games has begun. These are the ones that get graded.
export const savedSlips = (n, games) => { const on = new Set(games.map(g => g.id)); return Object.fromEntries(Object.entries(n?.slips || {}).filter(([, s]) => s.legs.some(l => on.has(l[5])))); };
// -> what the record builder expects for a week that really ran
// (over: which games have been played; the rest of the week isn't graded yet)
export function closeWeek(n, over = () => true) {
  const ids = Object.keys(n.games || {}).filter(over), g = ids.map(id => n.games[id]); if (!g.length) return null; const all = (k) => g.flatMap(x => (x[k] || []).map(unslim)), key = (t, l) => `${t}|${l.gid}|${l.pid}|${l.s}`, final = new Set([...all('match').map(l => key('m', l)), ...all('likely').map(l => key('l', l)), ...all('td').map(l => key('t', l))]), moves = Object.entries(n.first || {}).filter(([k, f]) => final.has(k) && f[3] != null).map(([, f]) => 100 * (f[3] - f[1]));
  return { lists: { match: all('match'), likely: all('likely'), td: all('td'), long: all('long'), slips: Object.entries(n.slips || {}).filter(([, s]) => s.legs.every(l => over(l[5]))).map(([k, s]) => ({ key: k, name: s.name, p: s.p, legs: s.legs.map(unslim) })) }, ids, saved: g.length, alt: all('alt'), by: g.filter(x => x.by).at(-1)?.by || null, tr: Object.fromEntries(ids.filter(id => n.games[id].tr).map(id => [id, { tr: n.games[id].tr, mine: n.games[id].match.map(unslim), alt: (n.games[id].alt || []).map(unslim), by: n.games[id].by }])), clv: moves.length ? +mean(moves).toFixed(2) : null };
}
