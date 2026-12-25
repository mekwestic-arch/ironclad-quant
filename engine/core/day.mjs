// The site's official picks, one file per day (the date at the tournament). Until a match starts, its row follows the price. From the start
// on it can't change. Results are filled in when they are known.
import { LIST_KEYS, TAG, readySlips, tagsOf } from './lists.mjs';
import { started } from './slate.mjs';
import { DAY, dayAt, iso, mean, round } from './util.mjs';
export const dayOf = (m) => m.d || dayAt(Date.parse(m.start), m.tz);
const FACTS = ['points', 'luck', 'surface', 'young', 'idle'];
export const slimLeg = (l) => [l.mid, l.i, round(l.p, 4), round(l.k, 4), round(l.cost, 2)];
const pair = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
// Rows whose match isn't where it was: moved to another day before it began, gone from the schedule, or listed under a new number (a match that
// came from Kalshi alone gets ESPN's number later). Nothing that has begun is ever thrown away.
function tidyDays(docs, get, slate, now) {
  const ids = new Map(slate.matches.map(M => [M.id, M])), pairs = new Map(); slate.matches.forEach(M => { if (M.a && M.b) { const k = pair(M.a, M.b); pairs.set(k, [...(pairs.get(k) || []), M]); } });
  Object.values(docs).forEach(({ d, m }) => Object.entries(m).forEach(([id, r]) => {
    if (r.w != null) return; const M = ids.get(id), t = Date.parse(r.t); if (M ? dayOf(M) === d || started(M, now) : false) return; const N = M ? null : (pairs.get(pair(r.a, r.b)) || []).find(x => Math.abs(Date.parse(x.start) - t) < 6 * DAY && (id[0] === 'k' || x.id[0] === 'k') && !docs[dayOf(x)]?.m[x.id]);
    if (!M && !(N && started(N, now) && dayOf(N) === d) && !(N && !started(N, now)) && t <= now) return; const doc = get(d); delete doc.m[id];                   // begun and not listed any more: the results files will tell
    if (N && started(N, now)) { const f = r.a !== N.a, side = (i) => (f ? 1 - i : i), two = (l) => (l && f ? [l[1], l[0]] : l); doc.m[N.id] = f ? { ...r, a: r.b, b: r.a, na: r.nb, nb: r.na, ca: r.cb, cb: r.ca, q: r.q && [+(100 - r.q[1]).toFixed(1), +(100 - r.q[0]).toFixed(1)], p: round(1 - r.p, 4), own: r.own == null ? null : round(1 - r.own, 4), so: two(r.so), tg: two(r.tg), f: r.f && Object.fromEntries(Object.entries(r.f).map(([k, v]) => [k, v ? -v : 0])), x: r.x && [r.x[1], r.x[0], r.x[3], r.x[2], r.x[5], r.x[4], r.x[7], r.x[6], r.x[9], r.x[8], -r.x[10]] } : r;
      Object.keys(doc.first).forEach(k => { const [list, s] = k.split('|'); if (s.slice(0, s.lastIndexOf('.')) !== id) return; doc.first[`${list}|${N.id}.${side(+s.slice(s.lastIndexOf('.') + 1))}`] = doc.first[k]; delete doc.first[k]; }); Object.values(doc.slips).forEach(s => s.legs.forEach(l => { if (l[0] === id) { l[0] = N.id; l[1] = side(l[1]); } })); return; }
    Object.keys(doc.first).forEach(k => { if (k.slice(k.indexOf('|') + 1, k.lastIndexOf('.')) === id) delete doc.first[k]; }); Object.entries(doc.slips).forEach(([k, s]) => { if (s.legs.some(l => l[0] === id) && s.legs.every(l => { const x = ids.get(l[0]); return l[0] === id || !doc.m[l[0]] || (x && !started(x, now)); })) delete doc.slips[k]; }); }));
}
// -> the changed day files: { "20270101": doc }
export function updateDays(docs, slate, now) {
  const out = {}, get = (d) => (out[d] = out[d] || (docs[d] ? structuredClone(docs[d]) : { v: 1, d, m: {}, first: {}, slips: {} })), at = iso(now), days = new Map(); tidyDays(docs, get, slate, now);
  slate.matches.forEach(M => { const d = dayOf(M), doc = get(d), was = doc.m[M.id]; (days.get(d) || days.set(d, []).get(d)).push(M);
    if (!started(M, now) && !M.off && M.a && M.b) { const tg = M.sides.map(tagsOf); doc.m[M.id] = { t: M.start, at, sex: M.sex, lv: M.lv, ev: M.ev, sf: M.sf, rd: M.rd, a: M.a, b: M.b, na: M.na, nb: M.nb, ca: M.ca || '', cb: M.cb || '', q: M.q || null, p: round(M.p, 4), own: round(M.own, 4), src: M.src, so: M.sides.map(s => (s.soft ? [s.soft.all, s.soft.serve, s.soft.ret] : null)), tg, f: M.f ? Object.fromEntries(FACTS.map(k => [k, round(M.f[k], 3)])) : null, x: M.f ? [round(M.f.aa, 1), round(M.f.ab, 1), Math.round(M.f.ra), Math.round(M.f.rb), M.sides[0].pl.rk || 0, M.sides[1].pl.rk || 0, M.sides[0].pl.st || 0, M.sides[1].pl.st || 0, M.h2h?.[0] || 0, M.h2h?.[1] || 0, M.home || 0] : null, ...(M.tick ? { tick: M.tick } : {}) };
      M.sides.forEach((s, i) => LIST_KEYS.forEach(k => { if (!(tg[i] & TAG[k])) return; const key = `${k}|${s.id}`; if (!doc.first[key]) doc.first[key] = [round(s.k, 4), at]; })); }
    const r = doc.m[M.id]; if (r && r.w == null && M.win != null) { r.w = M.win; if (M.ret) r.ret = 1; if (M.sets?.length) r.sets = M.sets; } else if (r && r.w == null && M.off && M.off !== 'later') r.w = 0; if (r) return; if (was) doc.m[M.id] = was; else if (M.lv >= 2 && M.a && M.b && started(M, now) && !M.off && !(doc.miss || []).includes(M.id)) (doc.miss = doc.miss || []).push(M.id); });       // nobody was watching when it began
  days.forEach((ms, d) => { const doc = out[d], open = ms.filter(M => !started(M, now) && !M.off), ready = readySlips(open.flatMap(M => M.sides)); ready.forEach(s => { const was = doc.slips[s.key], locked = was && was.legs.some(l => { const M = ms.find(x => x.id === l[0]); return !M || started(M, now); }); if (!locked) doc.slips[s.key] = { name: s.name, p: round(s.p, 4), at, legs: s.legs.map(slimLeg) }; });
    Object.keys(doc.slips).forEach(k => { const s = doc.slips[k], live = s.legs.every(l => { const M = ms.find(x => x.id === l[0]); return M && !started(M, now); }); if (live && !ready.some(r => r.key === k)) delete doc.slips[k]; }); });
  Object.keys(out).forEach(d => { if (docs[d] && JSON.stringify({ ...docs[d], m: strip(docs[d].m) }) === JSON.stringify({ ...out[d], m: strip(out[d].m) })) delete out[d]; else if (!docs[d] && !Object.keys(out[d].m).length && !out[d].miss) delete out[d]; }); return out;
}
const strip = (m) => Object.fromEntries(Object.entries(m).map(([k, r]) => [k, { ...r, at: 0 }]));
// Did prices move the picks' way between when they first showed up and the start?
export function moveOf(doc) { const l = []; Object.entries(doc.first || {}).forEach(([key, [k0]]) => { const [list, id] = key.split('|'), cut = id.lastIndexOf('.'), r = doc.m[id.slice(0, cut)], i = +id.slice(cut + 1); if (!r?.q || !(r.tg[i] & TAG[list]) || k0 == null) return; const mid = (r.q[0] + r.q[1]) / 200; l.push(100 * ((i ? 1 - mid : mid) - k0)); }); return l.length ? round(mean(l), 2) : null; }
