// The Unders section on Matchups (Jan 1, 2027, the owner's wish): the Over rules turned around. His kinds of plays against the toughest defenses, so
// the same size floor, minutes, steadiness and turns, with a list size of its own. It never touches the Over list: matchups() doesn't know it exists,
// and a test holds that. Somebody who is on tonight's Over list is left out here, so the page never argues with itself about one player.
// The Unders trial in the Idea Lab (mix.mjs) is a different question, one mixed list, and carries on as it was.
import { chanceAt, MARGIN } from './price.mjs';
import { matchups } from './lists.mjs';
import { fits, sideCost, turns } from './mix.mjs';
import { scoreOf } from './slate.mjs';
import { sum } from './util.mjs';

// before: [picks, hits, expected], replayed with this code at the closing line: this season to Dec 31, 2026, and the three seasons before it.
export const UNDERS = { since: '20270101', rank: 12, wider: 17, before: { now: [484, 259, 247.9], past: [2306, 1203, 1183] } };
const most = (q) => Math.max(0, Math.floor(100 * (1 - q.p) - (MARGIN[q.src] ?? 4) + 1e-9));
// The Under of a play: k stays the Over's number, so "under k - 0.5". p and max are the Under's own.
export const underOf = (p, q = p) => ({ ...p, side: 'U', k: q.k, p: 1 - q.p, src: q.src, max: most(q) });
// Toughest matchup first, as strong as on the Over side.
export function unders(S, mt = matchups(S)) {
  const n = Math.max(6, Math.min(15, Math.round(1.6 * new Set(S.plays.map(p => p.gid)).size))), skip = new Set(mt.map(p => p.pid)), all = S.plays.filter(p => p.rank != null && !skip.has(p.pid) && fits(S, p)), pool = (max) => all.filter(p => p.rank <= max).sort((a, b) => scoreOf(a) - scoreOf(b) || a.id.localeCompare(b.id));
  const first = turns(pool(UNDERS.rank), n, S), have = new Set(first.map(p => p.pid)), list = first.length >= Math.min(6, n) ? first : [...first, ...turns(pool(UNDERS.wider).filter(p => !have.has(p.pid)), Math.min(6, n) - first.length, S)];
  return list.map(p => underOf(p)).sort((a, b) => a.rank - b.rank || scoreOf(a) - scoreOf(b) || a.id.localeCompare(b.id));
}
// doc.unders: { game: [[player, stat, number, the Under's chance, where it is from, Novig's price with fee or null], ...] }, as the page showed it at the last reading before that game's tip.
export function noteUnders(doc, S, open, nov, mt = matchups(S)) { if (S.day < UNDERS.since) return; const l = unders(S, mt); doc.unders = doc.unders || {}; S.games.forEach(g => { if (open.has(g.id) && (g.main || []).length) doc.unders[g.id] = l.filter(p => p.gid === g.id).map(p => [p.pid, p.s, p.k, +p.p.toFixed(3), p.src, sideCost(nov(g), p.pid, p.s, p.k, 'U')]); }); }
// A game that has begun shows what was saved for it.
export function undersShown(S, saved, begun, mt = matchups(S)) {
  const at = new Map(S.plays.map(p => [`${p.gid}|${p.pid}|${p.s}`, p])), on = new Set([...begun].filter(g => saved?.[g]));
  return [...unders(S, mt).filter(p => !on.has(p.gid)), ...[...on].flatMap(g => saved[g].map(([pid, s, k, pr, src]) => { const p = at.get(`${g}|${pid}|${s}`); return p ? underOf(p, chanceAt(p.rungs, k) || { k, p: 1 - pr, src }) : null; }).filter(Boolean))];
}
export const gradeUnders = (saved, value) => Object.entries(saved || {}).flatMap(([gid, rows]) => rows.map(([pid, s, k, p, , cost]) => { const v = value(gid, pid, s); return { gid, pid, s, k, p, cost, v, hit: v == null ? null : v < k }; }));
export function undersStanding(nights) {
  const g = nights.flatMap(x => x.legs).filter(l => l.hit != null), hits = g.filter(l => l.hit).length, v = sum(g.map(l => l.p * (1 - l.p))), exp = sum(g.map(l => l.p));
  return { nights: nights.filter(x => x.legs.some(l => l.hit != null)).length, n: g.length, hits, exp: +exp.toFixed(1), sd: +Math.sqrt(v).toFixed(1), units: +sum(g.map(l => (l.hit ? 1 / Math.min(0.99, l.p + 0.02) - 1 : -1))).toFixed(1), by: Object.fromEntries(nights.map(x => [x.d, x.legs.map(l => [l.pid, l.s, l.k, +l.p.toFixed(3), '', l.v, l.gid])])) };
}
