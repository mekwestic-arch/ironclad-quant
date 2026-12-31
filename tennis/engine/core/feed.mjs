// Puts one "live" file together from fresh pages: the schedule and scores (ESPN), prices (Kalshi), the weather and past meetings.
// The GitHub job does this through the day; the website does the same by itself if that file is late (without Kalshi, which a page can't read).
import { CITY, EVENTS } from './events.mjs';
import { known } from './espn.mjs';
import { startGuess } from './kalshi.mjs';
import { alikeScore, pairScore, words } from './names.mjs';
import { skyAt } from './weather.mjs';
import { cityOf, landOf, tidsOf, zoneOf } from './where.mjs';
import { DAY, HOUR, addDays, dayAt, iso } from './util.mjs';
export const AHEAD = 5 * DAY, BACK = 40 * HOUR, SPAN = 6 * DAY;      // two players don't meet twice within six days, except in different tournaments or in group events
const add = (m, k, v) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); }, at = (m) => Date.parse(m.start);
export const keyOf = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
// Whose name is this? A player on the site, by ESPN's number or by name. Only a clear match counts.
export function finder(base) {
  const by = new Map(); Object.entries(base.players).forEach(([id, p]) => { const w = words(p.n); w.forEach(q => add(by, id[0] + q, [id, w, p])); }); const memo = new Map();
  return (sex, name, eid = null, land = null) => { if (eid && base.eid[eid]) return base.eid[eid]; const m = `${sex}${name}`; if (memo.has(m)) return memo.get(m); const w = words(name), seen = new Set(), c = []; w.forEach(q => (by.get(sex + q) || []).forEach(([id, x, p]) => { if (seen.has(id)) return; seen.add(id); const s = alikeScore(w, x); if (s >= .7) c.push([s + (land && p.c === land ? .04 : 0) + (p.rk ? .02 / Math.sqrt(p.rk) : 0), id, s]); })); c.sort((a, b) => b[0] - a[0]); const r = c.length && (c[0][2] >= .85 || (c.length === 1 && c[0][2] >= .7)) && (c.length === 1 || c[0][0] - c[1][0] >= .01) ? c[0][1] : null; memo.set(m, r); return r; };
}
// The surface of a second-tier event, from the last time it was played there
export function placeOf(places, sex, ev) { if (!places) return null; const w = words(ev), k = `${sex}|${w.join(' ')}`; if (places[k]) return places[k]; let best = null; for (const q of Object.keys(places)) { if (q[0] !== sex) continue; const v = q.slice(2).split(' '); if (v.every(x => w.includes(x)) && (!best || v.length > best[0])) best = [v.length, places[q]]; } return best ? (/indoor/i.test(ev) ? ['I', best[1][1]] : best[1]) : null; }
// The same match seen from the other player's side
const flipQ = (q) => (q ? [+(100 - q[1]).toFixed(1), +(100 - q[0]).toFixed(1)] : q);
const turned = (m) => ({ ...m, a: m.b, b: m.a, q: flipQ(m.q), ...(m.open ? { open: [...flipQ(m.open), m.open[2]] } : {}), ...(m.fz ? { fz: [1 - m.fz[0], m.fz[2], m.fz[1]] } : {}), ...(m.h2h ? { h2h: [m.h2h[1], m.h2h[0]], met: (m.met || []).map(x => [x[0], 3 - x[1], ...x.slice(2)]) } : {}) });

// Every Kalshi match goes to the scheduled match it's about, by its two names and its tournament. -> { got: row id -> [market, ...], left: [...] }
function pairUp(kal, rows, find) {
  const byWord = new Map(), byPair = new Map(), got = new Map(), left = []; rows.forEach(m => { const r = { m, t: at(m), n: [[words(m.raw[0]), words(m.raw[1])], [words(m.na), words(m.nb)]] }; new Set(r.n.flat(2)).forEach(q => add(byWord, q, r)); if (m.a && m.b) add(byPair, keyOf(m.a, m.b), r); });
  kal.forEach(k => {
    const n = k.names.map(words), g = k.exp ? startGuess(k.exp) : null, seen = new Set(), ids = (k.sex ? [k.sex] : ['m', 'w']).map(s => [find(s, k.names[0]), find(s, k.names[1])]).find(([a, b]) => a && b) || null, same = ids ? byPair.get(keyOf(...ids)) || [] : [], sex = k.sex || ids?.[0][0] || null, cities = new Set(sex ? tidsOf(sex, k.ev, k.lv === 1).map(cityOf) : []); let best = null;
    [...same, ...n.flat().flatMap(q => byWord.get(q) || [])].forEach(r => {
      if (seen.has(r)) return; seen.add(r); const { m, t } = r, dt = g == null ? 0 : t - g; if ((k.sex && k.sex !== m.sex) || Math.abs(dt) > SPAN || (cities.size && m.tid && m.city && !cities.has(m.city))) return;
      if ((k.win === 1 || k.win === 2) && m.state === 'pre' && dt > 12 * HOUR) return; if (k.open && m.state === 'post' && dt < -30 * HOUR) return;                                    // settled: their last meeting, not the next one. Open: the next, not the last
      const z = same.includes(r) ? { v: 1, s: 2, flip: ids[0] !== m.a } : r.n.map(([a, b]) => pairScore(n[0], n[1], a, b)).sort((a, b) => b.s - a.s)[0]; if (z.v < .5) return; const s = z.s - .03 * Math.abs(dt) / DAY; if (!best || s > best.s) best = { s, dt: Math.abs(dt), flip: z.flip, m }; });
    if (best) add(got, best.m.id, { k, flip: best.flip, dt: best.dt }); else left.push(k); }); return { got, left };
}
// Two markets for one match (listed again after a postponement): the one that says the most
const useful = (k, over) => (over ? (k.win ? 3 : k.win === 0 ? 2 : k.q ? 1 : 0) : k.q ? 3 : k.open ? 2 : k.win === 0 ? 1 : 0);

// boards: parseBoard() rows. partial: some of ESPN's pages didn't load, so a match that is missing may still be on. kal: parseMarkets() rows, or
// null when Kalshi didn't answer. h2h: (pair key) -> [[day, winner, surface, level, event, score], ...]
export function buildLive({ base, boards, partial = false, kal = null, h2h = null, wx = {}, prev = null, now = Date.now() }) {
  const find = finder(base), old = new Map((prev?.matches || []).map(m => [m.id, m])), stamp = iso(now), rows = [], P = base.players, inside = (t, m) => t <= now + AHEAD && (t >= now - BACK || m.state === 'in');
  boards.forEach(m => { if (!known(m) || !inside(at(m), m)) return; const [x, y] = m.p, a = find(m.sex, x.n, x.eid, x.c), b = find(m.sex, y.n, y.eid, y.c); rows.push({ ...m, a, b, na: (a && P[a]?.n) || x.n, nb: (b && P[b]?.n) || y.n, ca: x.c || P[a]?.c || '', cb: y.c || P[b]?.c || '', raw: [x.n, y.n], ...(x.seed || y.seed ? { seed: [x.seed, y.seed] } : {}) }); });
  if (partial) { const have = new Set(rows.map(r => r.id)); old.forEach((m, id) => { if (id[0] === 'e' && !have.has(id) && inside(at(m), m)) rows.push({ ...m, raw: [m.na, m.nb] }); }); }
  const { got, left } = kal ? pairUp(kal, rows, find) : { got: new Map(), left: [] }, quotes = new Map(), twins = new Map(); rows.forEach(m => { const l = got.get(m.id); if (!l) return; const over = m.state === 'post', { k, flip } = l.sort((x, y) => useful(y.k, over) - useful(x.k, over) || x.dt - y.dt)[0]; quotes.set(m.id, { q: flip ? flipQ(k.q) : k.q, tick: k.tick, win: k.win === 1 || k.win === 2 ? (flip ? 3 - k.win : k.win) : k.win }); });
  const twin = (a, b, t, city, ev) => rows.find(r => r.a && r.b && keyOf(r.a, r.b) === keyOf(a, b) && Math.abs(at(r) - t) < SPAN && (r.id[0] === 'k' ? r.ev === ev : !city || !r.city || r.city === city));
  // matches ESPN doesn't carry: men's Challengers, the United Cup, Davis Cup, and tour matches it is slow to list
  left.sort((x, y) => useful(y, false) - useful(x, false)).forEach(k => {
    if (!k.exp) return; const g = startGuess(k.exp), id = `k${k.tick}`, was = old.get(id); let t = was ? at(was) : g; if (was && (was.lock || t <= now ? g - t > 10 * HOUR : g < t || g - t > HOUR)) t = g; if (!inside(t, {})) return;                            // moved to another day
    const hit = (k.sex ? [k.sex] : ['m', 'w']).map(s => [s, find(s, k.names[0]), find(s, k.names[1])]).find(([, a, b]) => a && b); if (!hit) return; const [sex, a, b] = hit, cup = /UNITED|DAVIS|LAVER/.test(k.ser) || /\bcup\b/i.test(k.ev), united = k.ser === 'KXUNITEDCUPMATCH' || /\bunited cup\b/i.test(k.ev), tid = cup ? null : tidsOf(sex, k.ev, k.lv === 1)[0] || null, e = tid && EVENTS[tid], place = e || cup ? null : placeOf(base.places, sex, k.ev), name = united ? 'United Cup' : e?.[0] || place?.[1] || k.ev || (k.lv === 1 ? 'Challenger' : 'Tour match'), city = e ? e[1] : CITY[name] ? name : null; if (twin(a, b, g, city, name)) return;
    rows.push({ id, tid: null, ev: name, city, tz: united ? 'Australia/Sydney' : zoneOf(city) || 'UTC', land: landOf(city), sex, lv: e ? e[sex === 'm' ? 3 : 4] : k.lv, sf: (tid && base.moved?.[`${sex}${tid}`]) || e?.[2] || place?.[0] || (united ? 'H' : cup ? 'I' : 'H'), guess: e || place || united ? 0 : 1, rd: k.rd, rn: '', start: iso(t), sure: 0, court: '', bo: sex === 'm' && (e ? e[3] : k.lv) === 4 && k.rd >= 4 ? 5 : 3, state: k.win != null ? 'post' : k.open && now < t ? 'pre' : 'in', off: k.win === 0 ? 'walkover' : '', ret: 0, detail: '', sets: [], serve: null, win: k.win || null, a, b, na: P[a].n, nb: P[b].n, ca: P[a].c, cb: P[b].c, raw: k.names }); quotes.set(id, { q: k.q, tick: k.tick, win: k.win }); });
  // a match only Kalshi had: still there when Kalshi doesn't list it any more, and the same match when ESPN lists it at last
  { const have = new Set(rows.map(r => r.id)); old.forEach((m, id) => { if (id[0] !== 'k' || have.has(id) || !inside(at(m), {})) return; const r = twin(m.a, m.b, at(m), m.city, m.ev); if (r) { if (!old.has(r.id)) twins.set(r.id, r.a === m.a ? m : turned(m)); return; } rows.push({ ...m, raw: [m.na, m.nb], state: m.win || m.off ? 'post' : m.state === 'pre' && at(m) > now ? 'pre' : 'in' }); }); }
  const matches = rows.map(({ p: _, raw, ...m }) => { const was = old.get(m.id) || twins.get(m.id), k = quotes.get(m.id), begun = m.state !== 'pre' || !!(old.get(m.id)?.lock && (m.sets?.length || at(m) - at(was) < 10 * HOUR)), o = { ...m }; void raw; o.d = was?.d && begun ? was.d : dayAt(at(m), m.tz);
    // the price stands still from the first ball on. A match we first saw after it began gets none
    if (begun) { o.lock = 1; o.q = was?.q || null; o.qAt = was?.qAt || null; } else { delete o.lock; delete o.fz; if (kal) { o.q = k?.q || null; o.qAt = k?.q ? stamp : null; } else { o.q = was?.q || null; o.qAt = was?.qAt || null; } } o.tick = k?.tick || was?.tick || null; if (was?.open) o.open = was.open; else if (o.q && !begun) o.open = [...o.q, stamp];
    if (o.state === 'post' && o.win == null && k?.win) o.win = k.win; if (o.off === 'walkover' || o.off === 'canceled') o.win = 0; if (begun && was?.fz) o.fz = was.fz;
    const l = h2h && m.a && m.b ? h2h(keyOf(m.a, m.b)) : null; if (l?.length) { const first = m.a < m.b, w = l.filter(x => (x[1] === 1) === first).length; o.h2h = [w, l.length - w]; o.met = l.slice(-6).reverse().map(x => [x[0], (x[1] === 1) === first ? 1 : 2, x[2], x[4], x[5]]); } else if (was?.h2h) { o.h2h = was.h2h; o.met = was.met; }
    if (m.land) { const h = (m.ca === m.land ? 1 : 0) - (m.cb === m.land ? 1 : 0); if (h) o.home = h; } const w = m.sf !== 'I' && m.city ? skyAt(wx[m.city], m.start) : null; if (w && !begun) o.wx = w; else if (was?.wx) o.wx = was.wx; return tidy(o); });
  // who has been on court since the nightly numbers were made
  const from = Date.parse(base.through || 0), played = matches.filter(m => m.state === 'post' && m.off !== 'walkover' && m.off !== 'canceled' && (m.sets?.length || m.win === 1 || m.win === 2) && at(m) > from).flatMap(m => { const min = m.sets?.length ? Math.round(m.sets.reduce((s, x) => s + x[0] + x[1], 0) * 4.3) : 95; return [m.a, m.b].filter(Boolean).map(id => [id, at(m), min]); });
  return { v: 1, at: stamp, kalAt: kal ? stamp : prev?.kalAt || null, wxAt: prev?.wxAt || null, ...(prev?.soon ? { soon: prev.soon, soonAt: prev.soonAt } : {}), matches: matches.sort((x, y) => x.start.localeCompare(y.start) || x.id.localeCompare(y.id)), played };
}
const EMPTY = new Set(['', null, undefined]);
function tidy(o) { const r = {}; for (const [k, v] of Object.entries(o)) if (!(EMPTY.has(v) && !['a', 'b', 'q', 'win'].includes(k)) && !(Array.isArray(v) && !v.length)) r[k] = v; r.off = o.off || ''; r.state = o.state; return r; }
// ESPN's pages hold whole tournaments, so a few days cover everything from yesterday to five days ahead
export const boardDays = (now) => { const d = dayAt(now, 'UTC'); return [addDays(d, -1), d, addDays(d, 2), addDays(d, 4)]; }, soonDays = (now) => { const d = dayAt(now, 'UTC'); return [6, 11, 16, 21, 26].map(n => addDays(d, n)); };
// What's next on the calendar, from the pages of the weeks ahead: [{ ev, d: first day, sf, sex: 'm' | 'w' | 'mw', lv }]
export function buildSoon(pages, fixed, now) {
  const today = dayAt(now, 'UTC'), by = new Map(); [...fixed, ...pages.flat()].forEach(e => { if (e.d < today) return; const k = `${e.ev}|${e.d.slice(0, 6)}`, was = by.get(k); if (!was) by.set(k, { ...e }); else { was.sex = [...new Set([...was.sex, ...e.sex])].sort().join(''); was.lv = Math.max(was.lv, e.lv); if (e.d < was.d) was.d = e.d; } }); return [...by.values()].filter(e => e.lv >= 2).sort((a, b) => a.d.localeCompare(b.d) || b.lv - a.lv || a.ev.localeCompare(b.ev)).slice(0, 14);
}
