// The nightly book -> the files the website loads. Pure computing; no network.
import { EVENTS } from '../core/events.mjs';
import { LIST_KEYS } from '../core/lists.mjs';
import { words } from '../core/names.mjs';
import { addUp, gradeDay, summary } from '../core/record.mjs';
import { SHARDS, shardOf } from '../core/shards.mjs';
import { DAY, iso, round } from '../core/util.mjs';
const r = (v, d) => (v == null || !Number.isFinite(v) ? null : +v.toFixed(d)), share = (a, b) => (b > 0 ? r(100 * a / b, 1) : null);
// The last 52 weeks of serve and return, from tour, qualifying and Challenger matches with full stats. rows: tour files, already read
export function yearNumbers(rows, ids, now) {
  const by = new Map(), blank = () => ({ n: 0, w: 0, l: 0, me: new Array(9).fill(0), op: new Array(9).fill(0), sf: { H: [0, 0, 0, 0, 0, 0], I: [0, 0, 0, 0, 0, 0], C: [0, 0, 0, 0, 0, 0], G: [0, 0, 0, 0, 0, 0] } }), seen = new Set();
  rows.forEach(x => { if (x.t < now - 365 * DAY || x.t > now || x.wo) return; const key = `${x.sex}${x.ta}|${x.tb}|${x.ev}|${x.rn}|${Math.round(x.t / DAY / 7)}`; if (seen.has(key)) return; seen.add(key); [[x.ta, x.sa, x.sb, 1], [x.tb, x.sb, x.sa, 0]].forEach(([tid, me, op, won]) => { const id = ids.t[x.sex + tid]; if (!id) return; const k = x.sex + id; let p = by.get(k); if (!p) by.set(k, p = blank()); const s = p.sf[x.sf]; if (won) { p.w++; s[0]++; } else { p.l++; s[1]++; } if (!me || !op || me[0] < 15 || op[0] < 15) return; p.n++; for (let i = 0; i < 9; i++) { p.me[i] += me[i]; p.op[i] += op[i]; } s[2] += me[2] + me[3]; s[3] += me[0]; s[4] += op[0] - op[2] - op[3]; s[5] += op[0]; }); });
  const out = new Map(); by.forEach((p, k) => { const [sv, in1, w1, w2, ace, df, sg, bs, bf] = p.me, [ov, oi, o1, o2, , , og, os, of] = p.op; out.set(k, { wl: [p.w, p.l], n: p.n, ...(p.n >= 3 ? { sv: [share(w1 + w2, sv), share(in1, sv), share(w1, in1), share(w2, sv - in1), r(ace / p.n, 1), r(df / p.n, 1), share(sg - (bf - bs), sg), share(bs, bf)], rt: [share(ov - o1 - o2, ov), share(oi - o1, oi), share(ov - oi - o2, ov - oi), share(of - os, og), share(of - os, of)] } : {}), sf: Object.fromEntries(Object.entries(p.sf).filter(([, s]) => s[0] + s[1] > 0).map(([f, s]) => [f, [s[0], s[1], share(s[2], s[3]), share(s[4], s[5])]])) }); }); return out;
}
// Who is on the site: everybody who played a tour match in the last 13 months or a men's Challenger lately, and the top 500
export function siteIds(book, ids, now) { const e = new Set(Object.values(ids.e)), day = now / DAY, out = []; book.P.forEach((p, id) => { const w = book.people.get(id), l = book.logs.get(id) || []; if (day - p.last > 400) return; if (l.some(q => q[2] >= 2 || (q[2] === 1 && id[0] === 'm' && day - q[0] / 1440 < 200)) || (w?.rk && w.rk <= 500 && day - w.ra / DAY < 300) || e.has(id)) out.push(id); }); return out.sort(); }
export function buildBase(book, ids, nums, { now, rankings = null } = {}) {
  const list = siteIds(book, ids, now), players = {}, shards = Array.from({ length: SHARDS }, () => ({})), day = now / DAY;
  list.forEach(id => { const p = book.P.get(id), w = book.people.get(id) || {}, rk = rankings?.[id], x = nums.get(id), fresh = w.ra && day - w.ra / DAY < 200;
    players[id] = { n: w.n, c: w.c || '', ...(w.h ? { h: w.h } : {}), ...(w.ht ? { ht: w.ht } : {}), ...(w.b != null ? { b: w.b } : {}), rk: rk ? rk[0] : fresh && w.rk ? (rankings ? Math.max(w.rk, 151) : w.rk) : 0, ...(!rk && fresh && w.rk && w.rk < 151 && rankings ? { ro: 1 } : {}), ...(rk ? { pts: rk[1] } : {}), R: r(p.R, 1), O: p.O.map(v => r(v, 1)), C: p.C, S: r(p.S, 4), V: r(p.V, 4), OS: p.OS.map(v => r(v, 4)), OV: p.OV.map(v => r(v, 4)), K: p.K, last: r(p.last, 2), L: r(p.L, 3), W: r(p.W, 3), ld: r(p.ld, 1), st: p.st, ...(p.lr && day - p.lr < 60 ? { lr: r(p.lr, 1) } : {}), rec: p.rec.filter(q => day - q[0] < 16).map(q => [r(q[0], 2), q[1]]), ...(x ? { wl: x.wl, ...(x.sv ? { sv: x.sv, rt: x.rt } : {}), sf: x.sf } : {}) };
    shards[shardOf(id)][id] = { l: (book.logs.get(id) || []).slice(-12), h: {} }; });
  const on = new Set(list); book.h2h.forEach((l, k) => { const [a, b] = k.split('|'); if (!on.has(a) || !on.has(b)) return; const w = l.filter(x => x[1] === 1).length; shards[shardOf(a)][a].h[b] = [w, l.length - w]; shards[shardOf(b)][b].h[a] = [l.length - w, w]; });
  return { base: { v: 1, at: iso(now), through: iso(book.through), players, eid: Object.fromEntries(Object.entries(ids.e).filter(([, id]) => players[id])) }, shards };
}
// Surfaces and city names of second-tier events, from what was played there last: { "m|blumenau": ["C", "Blumenau"] }
export function placesOf(matches) { const out = {}; matches.forEach(x => { if (x.lv < 1 || x.cup) return; const name = x.ev.replace(/ Challenger$/, '').replace(/ \d+$/, ''), k = `${x.sex}|${words(name).join(' ')}`; if (k.length > 3) out[k] = [x.sf, name]; }); return out; }
// The record in two files: day totals (small, always loaded) and every single pick (loaded when somebody looks)
export function buildRecord(docs, live, { replayDays = null } = {}) {
  const old = replayDays || docs.map(d => gradeDay(d)), now = live.map(d => gradeDay(d, { live: true })), days = [...old, ...now], names = [], at = new Map(), ix = (id, n) => { if (!at.has(id)) { at.set(id, names.length); names.push([id, n]); } return at.get(id); }, evs = [], ex = new Map(), ei = (e) => { if (!ex.has(e)) { ex.set(e, evs.length); evs.push(e); } return ex.get(e); }, picks = {};
  days.forEach(d => { const o = {}; LIST_KEYS.forEach(k => { if (d.picks[k].length) o[k] = d.picks[k].map(([pid, n, on, p, q, c, hit, ev]) => [ix(pid, n), on, p, q, c, hit, ei(ev)]); }); o.slips = d.slips.map(s => [s.key, s.legs.map(l => [ix(l[0], l[1]), l[2], ...l.slice(3)])]); picks[d.d] = o; });
  const slim = days.map(({ picks: _, slips, ...d }) => ({ ...d, slips: slips.map(s => [s.key, round(s.p, 3), s.cost, s.hit]) })); return { record: { v: 1, from: days[0]?.d || null, days: slim, sum: { replay: summary(old), live: summary(now) } }, picks: { v: 1, names, evs, days: picks } };
}
// Did the chances come true? Every tour player, by our chance and by the price, in steps of 5 points
export function honesty(docs) { const b = Array.from({ length: 20 }, () => [0, 0, 0, 0, 0]); docs.forEach(d => Object.values(d.m).forEach(x => { if (!x.q || x.lv < 2 || !(x.w === 1 || x.w === 2) || x.p == null) return; [0, 1].forEach(i => { const p = i ? 1 - x.p : x.p, k = (i ? 200 - x.q[0] - x.q[1] : x.q[0] + x.q[1]) / 200, y = (x.w === 1) === (i === 0) ? 1 : 0, q = b[Math.min(19, Math.floor(p * 20))]; q[0]++; q[1] += p; q[2] += y; void k; }); })); return b.map((q, i) => [i * 5, q[0], q[0] ? r(q[1] / q[0], 3) : null, q[0] ? r(q[2] / q[0], 3) : null]); }
export const eventName = (tid) => EVENTS[tid]?.[0] || null;
void addUp;
