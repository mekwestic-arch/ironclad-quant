// What Novig sells right now, read by your own browser from Novig's public list (no key, no account). It is only shown here:
// nothing is saved, sent on or used by the record. If Novig can't be reached, the site simply says nothing about it.
import { nameKey } from '../../engine/core/util.mjs';
import { chanceAt } from '../../engine/core/price.mjs';
import { S } from './store.js';

const URL_ = 'https://api.novig.com/v3/public/catalog/markets', MIN = 60e3, H = 60 * MIN;
// The "_PROTECTED" versions are a different bet, so they are left out on purpose.
export const NOVIG_STAT = { RECEPTIONS: 'REC', RECEIVING_YARDS: 'RECY', RUSHING_YARDS: 'RUSH', RUSHING_AND_RECEIVING_YARDS: 'R+R', PASSING_YARDS: 'PASS', PASSING_COMPLETIONS: 'CMP', PASSING_ATTEMPTS: 'ATT', PASSING_TOUCHDOWNS: 'PTD', RUSHING_ATTEMPTS: 'CAR', TOUCHDOWNS: 'TD', LONGEST_RECEPTION: 'LREC', INTERCEPTIONS_THROWN: 'INT' };
const SOLD = new Set(Object.values(NOVIG_STAT));
// -> { games: Set of game ids Novig has players for, by: Map 'game|player|stat' -> [[k, asking price in cents or null], ...] }
export function parseNovig(items, base, games) {
  const who = new Map(), by = new Map(), have = new Set(), P = base.players; Object.keys(P).forEach(id => { const n = nameKey(P[id].n); (who.get(n) || who.set(n, []).get(n)).push(+id); });
  (items || []).forEach(m => {
    const s = NOVIG_STAT[m?.marketType], strike = +m?.strike, tail = ` ${m?.strike} ${m?.marketType}`, d = String(m?.description || ''); if (!s || m.status !== 'OPEN' || strike % 1 !== 0.5 || !d.endsWith(tail)) return;
    const hits = (who.get(nameKey(d.slice(0, -tail.length))) || []).map(pid => ({ pid, g: games.find(g => (g.home === P[pid].t || g.away === P[pid].t) && Math.abs(Date.parse(g.start) - +m.startsTs) < 6 * H) })).filter(x => x.g); if (hits.length !== 1) return;   // two players with one name in the same window: say nothing
    const under = (m.outcomes || []).find(o => o.side === 'UNDER' || /^Under/.test(o.name || '')), b = +under?.bid?.price, ask = b > 0 && b < 1 && +under.bid.qty > 0 ? Math.round(1000 * (1 - b)) / 10 : null, key = `${hits[0].g.id}|${hits[0].pid}|${s}`, rows = by.get(key) || by.set(key, []).get(key), k = strike + 0.5, old = rows.find(r => r[0] === k);
    have.add(hits[0].g.id); if (!old) rows.push([k, ask]); else if (ask != null && (old[1] == null || ask < old[1])) old[1] = ask;
  });
  by.forEach(r => r.sort((a, b) => a[0] - b[0])); return { games: have, by };
}
let reading = false, readAt = 0;
export async function readNovig(force = false) {
  const now = Date.now(), soon = (S.live?.games || []).filter(g => Date.parse(g.start) > now); if (reading || !S.base || !soon.length || now - readAt < (force ? 20e3 : 8 * MIN)) return false; reading = true; readAt = now;
  try {
    const all = []; let cur = ''; for (let p = 0; p < 6; p++) { const r = await fetch(`${URL_}?league=NFL&eventStatus=OPEN_PREGAME&marketType=${Object.keys(NOVIG_STAT).join(',')}&limit=5000${cur ? `&after=${encodeURIComponent(cur)}` : ''}`, { signal: AbortSignal.timeout?.(25000) }); if (!r.ok) throw new Error(`Novig ${r.status}`); const j = await r.json(); all.push(...(j.items || [])); cur = j.next; if (!cur) break; }
    const got = parseNovig(all, S.base, soon); if (got.by.size) { S.novig = { at: Date.now(), ...got }; return true; }
  } catch { /* the page works without it */ } finally { reading = false; } return false;
}
// What Novig has for one number: { on: true, ask } or { on: false }. Null when we can't know: not read lately, game begun, or no players up yet.
export function novigFor(gid, pid, s, k) {
  const n = S.novig; if (!n || Date.now() - n.at > 30 * MIN || !n.games.has(gid) || !SOLD.has(s)) return null; const g = S.live?.games.find(x => x.id === gid); if (!g || Date.parse(g.start) <= Date.now()) return null;
  const r = n.by.get(`${gid}|${pid}|${s}`)?.find(x => x[0] === k); return r ? { on: true, ask: r[1] } : { on: false };
}
export const missing = (p, k = (p.leg || p).k) => novigFor(p.gid, p.pid, p.s, k)?.on === false;
// When Novig lacks this number: the nearest one it does sell that he still usually clears.
export function novigNear(p, r) { if (!missing(p, r.k)) return null; return (S.novig.by.get(`${p.gid}|${p.pid}|${p.s}`) || []).filter(x => x[1] != null).map(x => chanceAt(p.rungs, x[0], p.s)).filter(q => q && q.k !== p.k && q.p >= .6 && q.p <= .93).sort((a, b) => Math.abs(a.k - r.k) - Math.abs(b.k - r.k) || a.k - b.k)[0] || null; }
// Novig's own main number for a player and stat, the one priced nearest to a coin flip, with our chance for it.
export function novigMain(p) {
  if (!novigFor(p.gid, p.pid, p.s, p.k)) return null; const rows = (S.novig.by.get(`${p.gid}|${p.pid}|${p.s}`) || []).filter(r => r[1] != null); if (!rows.length) return null;
  const [k] = [...rows].sort((a, b) => Math.abs(a[1] - 50) - Math.abs(b[1] - 50) || Math.abs(a[0] - p.k) - Math.abs(b[0] - p.k))[0]; return chanceAt(p.rungs, k, p.s);
}
