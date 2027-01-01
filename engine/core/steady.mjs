// Steady rotation, added on Jan 1, 2027 because the owner wants to go with it. Some coaches give their regulars nearly the same minutes every
// night, others don't. It missed its pass mark on earlier seasons, so it changes no pick: the players of steady coaches get a label, come first on
// Surest, and every list's picks are counted in two groups from the first night on. One verdict, written down before the first game.
import { B } from './espn.mjs';
import { mean, nameKey } from './util.mjs';

// games: how many readings a coach needs. top: the steadiest third. judge: graded steady picks on Surest and Likely before the verdict.
// before: Surest picks replayed, [picks, hits], steady coaches and the others, the three earlier seasons and this one until Dec 31.
export const STEADY = { since: '20270101', games: 40, top: 1 / 3, judge: 300, z: 2, before: { past: { on: [505, 441], off: [909, 788] }, now: { on: [98, 91], off: [135, 112] } } };
// One reading a game: how much his regulars' minutes moved around over the 20 games before it (average standard deviation, in minutes). Only
// games before it count, and a coach gets his first reading after 20 games with the team. A regular: 15 minutes or more, in 60% of the games.
export function readings(S, stints) {
  const by = new Map(), out = []; S.rows.forEach(r => { const k = `${r.gid}|${r.t}`; (by.get(k) || by.set(k, []).get(k)).push([r.pid, r.x[B.min]]); });
  S.byTeam.forEach((g, t) => { const st = stints[t]; if (!st?.length) return; let from = 0, now = -1;
    g.forEach((x, i) => {
      let j = 0; st.forEach((s, q) => { if (q && s[1] && x.d >= s[1]) j = q; }); if (j !== now) { now = j; from = i; } if (i - from < 20) return;
      const M = new Map(), L = g.slice(i - 20, i); L.forEach(q => (by.get(`${q.gid}|${t}`) || []).forEach(([p, m]) => (M.get(p) || M.set(p, []).get(p)).push(m)));
      const reg = [...M.values()].filter(a => a.length >= 0.6 * L.length && mean(a) >= 15); if (reg.length) out.push([st[j][0], mean(reg.map(a => { const m = mean(a); return Math.sqrt(mean(a.map(v => (v - m) ** 2))); }))]);
    }); });
  return out;
}
// "J.B. Bickerstaff" and "JB Bickerstaff" are the same man: first letter and last name.
export const coachKey = (n) => { const a = nameKey(n).split(' '); return `${a[0]?.[0] || ''} ${a.at(-1) || ''}`; };
// doc: { year, past: { name: [readings, their sum] }, teams: { BOS: [[name, his first day or null], ...] } }. The totals of this season come from its games.
export function rankCoaches(S, doc) {
  const tot = new Map(), add = (n, c, v) => { const k = coachKey(n), a = tot.get(k) || [0, 0]; tot.set(k, [a[0] + c, a[1] + v]); }; Object.entries(doc.past || {}).forEach(([n, [c, v]]) => add(n, c, v)); readings(S, doc.teams).forEach(([n, v]) => add(n, 1, v));
  const list = Object.entries(doc.teams).map(([t, st]) => { const n = st.at(-1)?.[0], a = tot.get(coachKey(n || '')); return { t, n, c: a?.[0] || 0, v: a?.[0] ? a[1] / a[0] : null }; }).filter(x => x.n), known = list.filter(x => x.c >= STEADY.games).sort((a, b) => a.v - b.v || a.t.localeCompare(b.t));
  return Object.fromEntries(list.map(x => { const i = known.indexOf(x), of = known.length; return [x.t, i < 0 ? [x.n, 0, of, 0] : [x.n, i + 1, of, i < Math.ceil(of * STEADY.top) ? 1 : 0]]; }));   // [coach, place, of how many, steady]
}
// What ESPN's roster pages say tonight. A name we had for the team earlier this season is an old page, not a comeback.
export function noteCoaches(doc, seen, day) {
  const next = structuredClone(doc); let n = 0; Object.entries(seen).forEach(([t, name]) => { const st = next.teams[t] = next.teams[t] || []; if (!name || !nameKey(name) || st.some(x => coachKey(x[0]) === coachKey(name))) return; st.push([name, st.length ? day : null]); n++; }); return n ? next : doc;
}
// A new season: last season's readings join the totals, and every team starts with the coach it has now.
export function newSeason(doc, before, year, seen) { const past = structuredClone(doc.past || {}), at = new Map(Object.keys(past).map(n => [coachKey(n), n])); readings(before, doc.teams).forEach(([n, v]) => { const k = at.get(coachKey(n)) || n; at.set(coachKey(n), k); const a = past[k] || [0, 0]; past[k] = [a[0] + 1, Math.round(1000 * (a[1] + v)) / 1000]; }); return { v: 1, year, past, teams: Object.fromEntries(Object.entries(doc.teams).map(([t, st]) => [t, [[seen[t] || st.at(-1)[0], null]]])) }; }

// On the page and in the job: the teams of steady coaches. Null while nobody is ranked.
export const steadyTeams = (base) => { const l = Object.entries(base?.teams || {}).filter(([, t]) => t.coach?.[2]); return l.length ? new Set(l.filter(([, t]) => t.coach[3]).map(([k]) => k)) : null; };
export const isSteady = (slate, p) => !!slate.steady?.has(slate.players.get(p.pid)?.team);
// doc.steady: { game: [steady teams in it] }, as it stood at the tip.
export function noteSteady(doc, S, open) { if (S.day < STEADY.since || !S.steady) return; const D = doc.steady = doc.steady || {}; S.games.forEach(g => { if (open.has(g.id)) D[g.id] = [g.away, g.home].filter(t => S.steady.has(t)); }); }

// nights: [{ d, match, likely, surest }], each a list of graded legs { gid, pid, p, hit, on }. The verdict: the steady picks on Surest and Likely (one a player)
// beat their chances by more than the others do, by twice normal luck, on the night the steady ones reach their number.
export function steadyStanding(nights) {
  const zero = () => ({ n: 0, hits: 0, exp: 0 }), put = (a, l) => { a.n++; a.hits += l.hit ? 1 : 0; a.exp += l.p; }, lists = Object.fromEntries(['match', 'likely', 'surest'].map(k => [k, { on: zero(), off: zero() }])), sides = { on: { ...zero(), v: 0 }, off: { ...zero(), v: 0 } }; let state = 'open', z = 0;
  nights.forEach(x => {
    Object.keys(lists).forEach(k => (x[k] || []).forEach(l => { if (l.hit != null) put(lists[k][l.on ? 'on' : 'off'], l); })); if (state !== 'open') return;
    const one = new Map(); [...(x.surest || []), ...(x.likely || [])].forEach(l => { const k = `${l.gid}|${l.pid}`; if (l.hit != null && !one.has(k)) one.set(k, l); }); one.forEach(l => { const a = sides[l.on ? 'on' : 'off']; put(a, l); a.v += l.p * (1 - l.p); });
    const { on, off } = sides; if (on.n && off.n) z = ((on.hits - on.exp) / on.n - (off.hits - off.exp) / off.n) / Math.sqrt(on.v / on.n ** 2 + off.v / off.n ** 2); if (on.n >= STEADY.judge && off.n) state = z >= STEADY.z ? 'passed' : 'failed';
  });
  const r = (a) => ({ n: a.n, hits: a.hits, exp: +a.exp.toFixed(1) }); return { nights: nights.length, judged: sides.on.n, z: +z.toFixed(2), state, lists: Object.fromEntries(Object.entries(lists).map(([k, x]) => [k, { on: r(x.on), off: r(x.off) }])) };
}
