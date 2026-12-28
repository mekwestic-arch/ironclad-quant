// The early-line trial, written down on Dec 28, 2026, before its first bet. When DraftKings' lines had just opened, Overs the trained version
// liked a lot hit about 5 points more often than priced in both seasons it had never seen (his kinds of plays, one a player: 563 in 1,000
// against 502, and 552 against 502), using only what was known then. By tip the line has caught up. Whether anyone can really buy at that
// price is the open question, so a bet only counts at what Novig was asking at that moment, fee included.
import { lineMean } from './trained.mjs';
import { novigAt } from './novig.mjs';
import { sum } from './util.mjs';

export const EARLY = { since: '20261228', lead: 0.4, hours: 3, over: 3, need: 200, z: 2, before: [[727, 0.563, 0.502], [854, 0.552, 0.502]] };
export const leadOf = (p) => { if (p.tr == null) return null; const m = lineMean(p); return (p.tr - m) / Math.sqrt(m); };
// doc.early: { 'game|player': [stat, k, chance, Novig's cost in cents, lead, hours to tip, time, our chance for the same number at the last reading] }
export function noteEarly(doc, slate, now, chance) {
  if (slate.day < EARLY.since) return; const E = doc.early = doc.early || {}, iso = new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const c = slate.plays.map(p => { const w = slate.players.get(p.pid), g = w.game, h = (Date.parse(g.start) - now) / 36e5; if (g.lock || h < EARLY.hours || !p.kind || !p.big || w.status || E[`${p.gid}|${p.pid}`]) return null; if (!g.novAt || now - Date.parse(g.novAt) > 45 * 60e3) return null; const lead = leadOf(p), q = novigAt(g.nov, p.pid, p.s, p.k); return lead != null && lead >= EARLY.lead && q && q.cost <= 100 * p.p + EARLY.over ? { p, lead, q, h } : null; }).filter(Boolean).sort((a, b) => b.lead - a.lead);
  c.forEach(({ p, lead, q, h }) => { const key = `${p.gid}|${p.pid}`; if (!E[key]) E[key] = [p.s, p.k, +p.p.toFixed(3), +q.cost.toFixed(1), +lead.toFixed(2), +h.toFixed(1), iso, null]; });
  Object.entries(E).forEach(([key, e]) => { const [gid, pid] = key.split('|'), p = slate.plays.find(x => String(x.gid) === gid && String(x.pid) === pid && x.s === e[0]); if (p && !slate.players.get(p.pid).game.lock && Date.parse(slate.players.get(p.pid).game.start) > now) { const r = chance(p.rungs, e[1]); if (r) e[7] = +r.p.toFixed(3); } });
}
// One night's bets with what he did (null = he didn't play, so the bet is off).
export const gradeEarly = (early, value) => Object.entries(early || {}).map(([key, e]) => { const [gid, pid] = key.split('|'); return { gid, pid: +pid, s: e[0], k: e[1], p: e[2], cost: e[3], now: e[7], v: value(gid, +pid, e[0]) }; });
export function earlyStanding(list) {
  const g = list.filter(x => x.v != null), n = g.length, hits = g.filter(x => x.v >= x.k).length, cost = sum(g.map(x => x.cost / 100)), v = sum(g.map(x => x.cost / 100 * (1 - x.cost / 100))), z = v ? (hits - cost) / Math.sqrt(v) : 0, m = g.filter(x => x.now != null);
  return { n, hits, implied: +sum(g.map(x => x.p)).toFixed(1), cost: +cost.toFixed(1), units: +sum(g.map(x => (x.v >= x.k ? 100 / x.cost - 1 : -1))).toFixed(1), moved: m.length ? +(100 * sum(m.map(x => x.now - x.p)) / m.length).toFixed(1) : null, state: n < EARLY.need ? 'open' : z >= EARLY.z ? 'passed' : 'failed' };
}
