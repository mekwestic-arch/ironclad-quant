// How long will he play tonight? Learned from five past seasons and this one: every player, every game, only with what was known before tip.
// It reads his own games (the last ones count most), his role, who on his team is out and who is back, rest, and how lopsided the game
// should be. The idea that helped most comes from language models ("attention"): of all his past games it listens most to the nights that
// looked like tonight, the ones with the same teammates missing.
//   book    what is known so far: every player's games, every team's games, in order. Games only go in once they are over.
//   facts   one row of numbers per player, from the book and tonight's game
//   model   { time, start, wide, z, last }: trees for his minutes, for "does he start" and for how unsure it is, plus last season's minutes
import { B } from './espn.mjs';
import { posGroup } from './season.mjs';
import { add } from './trees.mjs';
import { clamp } from './util.mjs';

const dayNo = (d) => Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)) / 864e5, SPOT = { G: 0, F: 1, C: 2 };
const avg = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0), sdev = (a) => { const m = avg(a); return Math.sqrt(avg(a.map(v => (v - m) ** 2))); }, mid = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
// newest first: the last one counts 1, the one before `k`, then `k` times `k` ...
const fade = (a, k, n = a.length) => { let s = 0, w = 0, q = 1; for (let i = 0; i < Math.min(n, a.length); i++) { s += q * a[i]; w += q; q *= k; } return w ? s / w : 0; };

// ---------------------------------------------------------------- the book
// Minutes are kept as in a game without overtime (a team's minutes add up to 240).
export const openBook = (last = {}) => ({ players: new Map(), teams: new Map(), rate: new Map(), last, pos: new Map(), n: 0 });
const DAY = 0, TEAM = 1, NO = 2, MIN = 3, ST = 4, MAR = 5, PF = 6, PTS = 7, PM = 8;
export function addGame(b, g, day = g.d) {
  const at = dayNo(day), sides = [g.home, g.away], edge = g.neutral ? 0 : 2.2;
  sides.forEach((t, s) => {
    const box = g.box.filter(r => r[B.side] === s), k = 240 / Math.max(200, box.reduce((q, r) => q + r[B.min], 0)), mar = g.score[s] - g.score[1 - s], list = b.teams.get(t) || [], no = list.length;
    list.push({ at, mins: new Map(box.map(r => [r[B.pid], r[B.min] * k])), sat: new Set((g.dnp || []).filter(d => d[1] === s && /coach/i.test(d[2])).map(d => d[0])) }); b.teams.set(t, list);
    box.forEach(r => { const row = [at, t, no, r[B.min] * k, r[B.start] ? 1 : 0, mar, r[B.pf], r[B.pts], r[B.pm]], h = b.players.get(r[B.pid]); if (h) h.push(row); else b.players.set(r[B.pid], [row]); });
  });
  const [x, y] = sides, rx = b.rate.get(x) || [0, 0], ry = b.rate.get(y) || [0, 0], m = clamp(g.score[0] - g.score[1], -25, 25) - edge;
  [[x, rx, ry[0], m], [y, ry, rx[0], -m]].forEach(([t, [v, n], o, d]) => { const w = Math.max(0.06, 1 / (n + 4)); b.rate.set(t, [v + w * (d + o - v), n + 1]); }); b.n++;
}
// Everything a season has shown before date D.
export function bookOf(S, D = null, last = {}) { const b = openBook(last); S.names.forEach((v, pid) => b.pos.set(pid, posGroup(v.pos))); for (const g of S.games) { if (D && g.d >= D) break; addGame(b, g); } return b; }
// What next season wants to know about this one: { pid: [minutes a game, games, share started] }
export const lastSeason = (b) => Object.fromEntries([...b.players].map(([pid, h]) => [pid, [+avg(h.map(r => r[MIN])).toFixed(1), h.length, +avg(h.map(r => r[ST])).toFixed(2)]]));

// His recent minutes in one number. Someone new starts from last season, or from very little.
export const lately = (b, pid) => { const h = b.players.get(pid); if (!h) return b.last[pid] ? 0.75 * b.last[pid][0] : 6; let s = 0, w = 0, q = 1; for (let i = h.length - 1; i >= Math.max(0, h.length - 15); i--) { s += q * h[i][MIN]; w += q; q *= 0.8; } return s / w; };
// Who is around tonight: played or sat on the bench in one of the last three games, a regular who isn't listed as out any more, or a new arrival.
export function around(b, t, roster, outs) {
  const out = new Set(outs), games = (b.teams.get(t) || []).slice(-3), at = b.teams.get(t)?.at(-1)?.at ?? null, ids = new Set(roster); b.players.forEach((h, pid) => { if (h.at(-1)[TEAM] === t && !roster.length) ids.add(pid); });
  return [...ids].filter(pid => { if (out.has(pid)) return false; if (!games.length) return !!b.last[pid]; if (games.some(g => g.mins.has(pid) || g.sat.has(pid))) return true; const h = b.players.get(pid); return h ? (at - h.at(-1)[DAY] < 75 && lately(b, pid) >= 12) || h.at(-1)[TEAM] !== t && lately(b, pid) >= 6 : (b.last[pid]?.[0] || 0) >= 18; });
}

// ---------------------------------------------------------------- the facts
export const MIN_FACTS = ['games', 'lastMin', 'lastGames', 'lastStart', 'f90', 'f80', 'f65', 'f50', 'm1', 'm2', 'm3', 'avg3', 'avg10', 'mid7', 'season', 'sd10', 'max10', 'min10', 'close', 'since', 'missed', 'moved', 'sinceBack', 'beforeGap', 'sat5', 'st1', 'st5', 'st10', 'stSeason', 'asStarter', 'asBench', 'rankStart', 'gapStart', 'score', 'fouls', 'fouls1', 'margin1', 'pts36', 'pm1', 'pm5', 'pts1', 'trend', 'pos', 'sum', 'split', 'share', 'rank', 'gone', 'goneSpot', 'goneNear', 'goneStart', 'back', 'backSpot', 'mine', 'deep12', 'deep22', 'spot', 'rankSpot', 'above', 'like', 'likeN', 'alike', 'alikeN', 'spread', 'own', 'lopsided', 'total', 'home', 'rest', 'oppRest', 'in4', 'in7', 'gameNo', 'extra', 'depth', 'most', 'good'];
const real = (v) => (v <= 6 ? 0 : v >= 12 ? v : v * (v - 6) / 6);      // the end of the bench barely counts: nobody knows who of them is dressed
// side: { t, o, day, home: 1 / 0 (neutral) / -1, spread: this team's (negative = favored) or null, total, here: [pids] } -> Map pid -> facts
export function minuteFacts(b, { t, o, day, home, spread = null, total = null, here, even = false }) {
  const at = dayNo(day), games = b.teams.get(t) || [], past = games.slice(-25).reverse(), no = games.length, on = new Set(here), rT = b.rate.get(t) || [0, 0], rO = b.rate.get(o) || [0, 0], opp = b.teams.get(o) || [], out = new Map();
  const own = even ? 0 : (rO[0] - rT[0]) * Math.min(1, Math.min(rT[1], rO[1]) / 12) * 0.85 - 2.2 * home, sp = even ? 0 : spread ?? own, rest = Math.min(8, past.length ? at - past[0].at : 8), oppRest = Math.min(8, opp.length ? at - opp.at(-1).at : 8);
  const seen = new Set(here); past.slice(0, 12).forEach(g => g.mins.forEach((_, p) => seen.add(p)));
  const L = new Map(), spot = new Map(), hist = new Map(); seen.forEach(p => { L.set(p, lately(b, p)); spot.set(p, SPOT[b.pos.get(p)] ?? 1); hist.set(p, (b.players.get(p) || []).slice(-40).reverse()); });
  const five = past.slice(0, 5), there = (p) => (five.length ? five.filter(g => g.mins.has(p)).length / five.length : 0), T = new Map([...seen].map(p => [p, there(p)]));
  const away = [...seen].filter(p => !on.has(p) && hist.get(p)[0]?.[TEAM] === t), sumBy = (l, f) => l.reduce((s, p) => s + f(p), 0), lost = (p) => L.get(p) * T.get(p), back = (p) => real(L.get(p)) * (1 - T.get(p));
  const sum = sumBy(here, p => real(L.get(p))), order = [...here].sort((x, y) => L.get(y) - L.get(x) || x - y), rank = new Map(order.map((p, i) => [p, i])), gone = sumBy(away, lost), goneSpot = [0, 1, 2].map(k => sumBy(away.filter(p => spot.get(p) === k), lost)), backAll = sumBy(here, back), backSpot = [0, 1, 2].map(k => sumBy(here.filter(p => spot.get(p) === k), back));
  const goneStart = away.filter(p => T.get(p) > 0 && fade(hist.get(p).map(r => r[ST]), 0.8, 5) > 0.5).length;
  const score = new Map(here.map(p => { const h = hist.get(p).slice(0, 10), q = b.last[p]; return [p, h.length ? fade(h.map(r => r[ST]), 0.5 ** (1 / 1.5)) + 0.7 * fade(h.map(r => r[MIN]), 0.5 ** (1 / 1.5)) / 36 : 0.3 + 0.4 * (q?.[2] || 0)]; })), line = [...here].sort((x, y) => score.get(y) - score.get(x) || x - y), rs = new Map(line.map((p, i) => [p, i])), fifth = score.get(line[4]) ?? 0, sixth = score.get(line[5]) ?? 0;
  const big = [...seen].filter(p => L.get(p) >= 10), off = new Set(big.filter(p => !on.has(p))), deep = (v) => here.filter(p => L.get(p) >= v).length;
  const depth = past.length ? avg(past.slice(0, 8).map(g => [...g.mins.values()].filter(m => m >= 8).length)) : 9.5, most = past.length ? avg(past.slice(0, 8).map(g => Math.max(...g.mins.values()))) : 35, in4 = past.slice(0, 4).filter(g => at - g.at <= 4).length, in7 = past.slice(0, 6).filter(g => at - g.at <= 7).length;
  here.forEach(p => {
    const h = hist.get(p), n = b.players.get(p)?.length || 0, all = b.players.get(p) || [], m = h.map(r => r[MIN]), q = b.last[p] || [0, 0, 0], u = L.get(p), k = spot.get(p), st = h.map(r => r[ST]);
    let since = 60, missed = 30, gap = 30; if (n) { since = Math.min(60, at - h[0][DAY]); missed = Math.min(30, games.slice(-30).filter(g => g.at > h[0][DAY]).length); for (let i = 0; i < Math.min(h.length - 1, 12); i++) if (h[i][TEAM] === h[i + 1][TEAM] && h[i][NO] - h[i + 1][NO] > 3) { gap = i + 1; break; } } else missed = Math.min(30, no);
    const before = gap < 30 ? m.slice(gap, gap + 10) : m.slice(0, 10), tight = h.slice(0, 15).filter(r => Math.abs(r[MAR]) <= 12).map(r => r[MIN]), s1 = h.slice(0, 30).filter(r => r[ST]).slice(0, 8).map(r => r[MIN]), s0 = h.slice(0, 30).filter(r => !r[ST]).slice(0, 8).map(r => r[MIN]), h20 = h.slice(0, 20), min20 = Math.max(60, h20.reduce((s, r) => s + r[MIN], 0));
    // his minutes on nights like tonight: how different was the group of teammates? the less, the more that night counts
    let w1 = 0, v1 = 0, w2 = 0, v2 = 0, i = 0; past.slice(0, 20).forEach(g => { const got = g.mins.get(p); if (got == null) return; let d = 0; big.forEach(x => { if (x !== p && off.has(x) === g.mins.has(x)) d += L.get(x) / 36 * (spot.get(x) === k ? 1 : 0.6); }); const f = 0.9 ** i, a = f * Math.exp(-d / 0.35), c = f * Math.exp(-d); w1 += a; v1 += a * got; w2 += c; v2 += c * got; i++; });
    out.set(p, Float32Array.of(n, q[0], q[1], q[2], n ? fade(m, 0.9, 25) : u, u, n ? fade(m, 0.65, 12) : u, n ? fade(m, 0.5, 8) : u, m[0] ?? -1, m[1] ?? -1, m[2] ?? -1, n ? avg(m.slice(0, 3)) : -1, n ? avg(m.slice(0, 10)) : -1, n ? mid(m.slice(0, 7)) : -1, n ? avg(all.map(r => r[MIN])) : q[0], n > 1 ? sdev(m.slice(0, 10)) : 8, n ? Math.max(...m.slice(0, 10)) : -1, n ? Math.min(...m.slice(0, 10)) : -1, tight.length ? fade(tight, 0.85) : u,
      since, missed, n && h[0][TEAM] !== t ? 1 : 0, missed >= 3 ? 0 : gap, before.length ? avg(before) : u, five.length ? five.filter(g => g.sat.has(p)).length / five.length : 0, st[0] ?? 0, n ? fade(st, 0.8, 5) : q[2], n ? avg(st.slice(0, 10)) : q[2], n ? avg(all.map(r => r[ST])) : q[2], (s1.reduce((s, v) => s + v, 0) + 3 * Math.max(u, 24)) / (s1.length + 3), (s0.reduce((s, v) => s + v, 0) + 3 * Math.min(u, 22)) / (s0.length + 3), rs.get(p), score.get(p) - (rs.get(p) > 4 ? fifth : sixth), score.get(p),
      n ? 36 * h20.reduce((s, r) => s + r[PF], 0) / min20 : 3.5, h[0]?.[PF] ?? 2, n ? Math.abs(h[0][MAR]) : 8, n ? 36 * h20.reduce((s, r) => s + r[PTS], 0) / min20 : 14, h[0]?.[PM] ?? 0, n ? avg(h.slice(0, 5).map(r => r[PM])) : 0, h[0]?.[PTS] ?? 0, n ? fade(m, 0.5, 8) - fade(m, 0.9, 25) : 0, k,
      sum, u * 240 / Math.max(120, sum), u / Math.max(1, sum), rank.get(p), gone, goneSpot[k], k === 1 ? goneSpot[0] + goneSpot[2] : goneSpot[1], goneStart, backAll - back(p), backSpot[k] - back(p), 1 - T.get(p), deep(12), deep(22), sumBy(here.filter(x => x !== p && spot.get(x) === k), x => real(L.get(x))), here.filter(x => spot.get(x) === k && L.get(x) > u).length, here.filter(x => L.get(x) > u && Math.abs(spot.get(x) - k) <= 1).length,
      (v1 + 0.15 * u) / (w1 + 0.15), w1, (v2 + 0.15 * u) / (w2 + 0.15), w2, sp, own, Math.abs(sp), total == null ? 226 : clamp(total, 195, 260), home, rest, oppRest, in4, in7, no, no >= 82 ? 1 : 0, depth, most, rT[0]));
  }); return out;
}

// ---------------------------------------------------------------- the answer
const GROUP = (v) => (v < 18 ? 0 : v < 28 ? 1 : 2), r1 = (q) => +q.toFixed(1) + 0;   // the + 0 turns -0 into 0
export const usable = (m) => !!m?.time && m.facts?.join() === MIN_FACTS.join();
export const wideOf = (m, x) => clamp(add(m.wide, x), 2, 9);
// -> [minutes, low, high, chance he starts, his recent average]: eight nights in ten land between low and high
export function minutesOf(m, x) {
  const v = clamp(add(m.time, x), 1, 44), w = wideOf(m, x), [lo, md, hi] = m.z[GROUP(v)];
  return [r1(clamp(v + md * w, 1, 44)), Math.round(clamp(v + lo * w, 0, 44)), Math.round(clamp(v + hi * w, 2, 48)), +clamp(add(m.start, x), 0, 1).toFixed(2), r1(x[5])];
}
export const zOf = (rows) => [0, 1, 2].map(k => { const a = rows.filter(r => GROUP(r[0]) === k).map(r => r[1]).sort((x, y) => x - y), q = (p) => (a.length ? +a[Math.min(a.length - 1, Math.floor(p * a.length))].toFixed(3) : { 0.1: -1.6, 0.5: 0, 0.9: 1.6 }[p]); return [q(0.1), q(0.5), q(0.9)]; });   // rows: [said, miss / how unsure it was]

// Tonight, both teams of one game. rosters, outs: { TEAM: [pids] }. maybe: pids listed as questionable.
// -> { p: { pid: [minutes, low, high, chance he starts, recent average, from who is out, from who is back, from a lopsided game] },
//      out: { TEAM: [pids] }, back: { TEAM: [pids] }, sit: { pid: { teammate: minutes if he sits } } }
export function gameMinutes(m, b, g, day, rosters, outs, maybe = []) {
  const res = { p: {}, out: {}, back: {}, sit: {} }; if (!usable(m)) return res; const time = (x) => clamp(add(m.time, x), 1, 44);
  [[g.home, g.away, 1], [g.away, g.home, -1]].forEach(([t, o, s]) => {
    const roster = rosters[t] || [], out = outs[t] || [], here = around(b, t, roster, out); if (here.length < 8) return;
    const side = { t, o, day, home: g.neutral ? 0 : s, spread: g.spread == null ? null : s * g.spread, total: g.total }, look = (who, more = {}) => minuteFacts(b, { ...side, ...more, here: who }), now = look(here);
    const five = (b.teams.get(t) || []).slice(-5), lateGames = (p) => five.filter(q => q.mins.has(p)).length, played = (p) => five.length ? lateGames(p) / five.length : 0, benched = (p) => { const no = five.filter(q => !q.mins.has(p)); return no.filter(q => q.sat.has(p)).length > no.length / 2; };   // benched: the games he missed were mostly the coach's decision
    // who changed the picture: regulars who are out but played lately, and regulars who are back after missing games
    const gone = out.filter(p => lately(b, p) >= 12 && lateGames(p) > 0 && b.players.get(p)?.at(-1)[TEAM] === t).sort((x, y) => lately(b, y) - lately(b, x)), back = here.filter(p => lately(b, p) >= 12 && played(p) <= 0.6 && b.players.has(p) && !benched(p)).sort((x, y) => lately(b, y) - lately(b, x));
    const full = gone.length ? look([...here, ...gone]) : null, without = back.length && here.length - back.length >= 8 ? back.map(q => [q, look(here.filter(p => p === q || !back.includes(p)))]) : null, rest = without ? look(here.filter(p => !back.includes(p))) : null, even = look(here, { even: true });
    if (gone.length) res.out[t] = gone; if (without) res.back[t] = back;
    now.forEach((x, pid) => {
      if (!x.every(Number.isFinite)) return; const v = time(x), a = minutesOf(m, x), y = without ? (rest.get(pid) || without.find(q => q[0] === pid)?.[1].get(pid)) : null;
      res.p[pid] = [...a, full ? r1(v - time(full.get(pid))) : 0, y && !(back.length === 1 && back[0] === pid) ? r1(v - time(y)) : 0, r1(v - time(even.get(pid)))];
    });
    maybe.filter(q => here.includes(q) && lately(b, q) >= 14).forEach(q => { const w = {}; look(here.filter(p => p !== q)).forEach((x, pid) => { const v = minutesOf(m, x)[0]; if (Math.abs(v - res.p[pid][0]) >= 0.8) w[pid] = v; }); if (Object.keys(w).length) res.sit[q] = w; });
  }); return res;
}

// ---------------------------------------------------------------- how it did
export const REGULAR = 15;             // graded on everyone who has been playing 15 minutes or more
// Before it went live, for the page: it learned from the five seasons before this one, then called this season's games from Nov 1 to Dec 25, 2026.
// miss: minutes it was off by, usual: what his recent average was off by. up: when it expected 3 or more extra minutes [players, lately, expected, played]. down: 3 or more fewer.
export const MIN_BEFORE = { nights: 51, n: 5991, miss: 4.07, usual: 4.42, inside: 84, starts: 93, up: [546, 22.2, 26.6, 26.5], down: [324, 23.0, 18.8, 18.3] };
// p: { pid: [minutes, low, high, chance he starts, recent average] } as saved before tip. g: the finished game.
// -> [players, minutes it missed by, what the recent average missed by, inside the range, starters it named right, starters]
export function gradeMinutes(p, g) {
  const t = [0, 0, 0, 0, 0, 0], row = new Map(g.box.map(r => [r[B.pid], r])), side = new Map(); (g.dnp || []).forEach(d => side.set(d[0], d[1])); g.box.forEach(r => side.set(r[B.pid], r[B.side]));
  Object.entries(p || {}).forEach(([pid, [v, lo, hi, , u]]) => { const r = row.get(+pid); if (!r || u < REGULAR) return; const m = r[B.min]; t[0]++; t[1] += Math.abs(v - m); t[2] += Math.abs(u - m); t[3] += m >= lo && m <= hi ? 1 : 0; });
  [0, 1].forEach(s => { const real = new Set(g.box.filter(r => r[B.side] === s && r[B.start]).map(r => r[B.pid])), said = Object.entries(p || {}).filter(([pid]) => side.get(+pid) === s).sort((x, y) => y[1][3] - x[1][3]).slice(0, 5); if (real.size !== 5 || said.length < 5) return; t[4] += said.filter(([pid]) => real.has(+pid)).length; t[5] += 5; });
  return t.map(v => +v.toFixed(1));
}
export const addUp = (list) => { const t = list.reduce((a, x) => a.map((v, i) => v + x[i]), [0, 0, 0, 0, 0, 0]); return { n: t[0], miss: t[0] ? +(t[1] / t[0]).toFixed(2) : null, usual: t[0] ? +(t[2] / t[0]).toFixed(2) : null, inside: t[0] ? +(t[3] / t[0]).toFixed(3) : null, starts: [t[4], t[5]] }; };
