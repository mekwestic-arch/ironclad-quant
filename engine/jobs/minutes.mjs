// Predicted minutes, the practice part. Once a week on GitHub: practice on the past seasons and on this one so far. The last seven days are
// kept out as its test. The new version is only kept if it misses by less on that week than the version in use.
//   data/train/minutes.json          the version in use          data/train/minutes_log.json   every weekly test, passed or not
//   data/train/minutes_before.json   this season before it went live, called by a version that had only seen past seasons
import path from 'node:path'; import fs from 'node:fs';
import { B } from '../core/espn.mjs'; import { buildSeason, posGroup } from '../core/season.mjs'; import { MIN_FACTS, REGULAR, addGame, lastSeason, minuteFacts, minutesOf, openBook, usable, wideOf, zOf } from '../core/minutes.mjs';
import { add, learn } from '../core/trees.mjs'; import { addDays, etDay, seasonOf } from '../core/util.mjs'; import { listDays, readJson, writeJson } from './net.mjs'; import { pastSeasons } from './train.mjs';

export const HOW = { rate: 0.05, leaves: 31, least: 200, calm: 20, facts: 0.5, rows: 0.6, bins: 64 }, TREES = { time: 300, start: 160, wide: 80 }, OLDER = 0.85;   // each season back counts 15% less
// Every player who was dressed for every game, with what was known before it, and what he then played.
export function seasonRows(S, last = {}) {
  const b = openBook(last), X = [], M = [], byDay = new Map(); S.names.forEach((v, pid) => b.pos.set(pid, posGroup(v.pos))); S.games.forEach(g => { const a = byDay.get(g.d); if (a) a.push(g); else byDay.set(g.d, [g]); });
  byDay.forEach((games, d) => {
    games.forEach(g => [0, 1].forEach(s => { const box = new Map(g.box.filter(r => r[B.side] === s).map(r => [r[B.pid], r])), here = [...new Set([...box.keys(), ...(g.dnp || []).filter(x => x[1] === s && /coach/i.test(x[2])).map(x => x[0])])];
      minuteFacts(b, { t: s ? g.away : g.home, o: s ? g.home : g.away, day: d, home: g.neutral ? 0 : s ? -1 : 1, spread: g.spread == null ? null : s ? -g.spread : g.spread, total: g.total, here }).forEach((x, pid) => { if (!x.every(Number.isFinite)) return; const r = box.get(pid); X.push(x); M.push({ d, v: r ? r[B.min] : 0, st: r?.[B.start] ? 1 : 0, on: !!r, u: x[5], g: x[0] }); }); }));
    games.forEach(g => addGame(b, g)); });
  return { X, M, last: lastSeason(b) };
}
const pick = (r, f) => { const i = r.M.map((m, k) => (f(m) ? k : -1)).filter(k => k >= 0); return { X: i.map(k => r.X[k]), M: i.map(k => r.M[k]) }; };
function fit(parts, y, keep, trees, how = {}) { const X = [], Y = [], W = []; parts.forEach(({ rows, w }) => rows.M.forEach((m, i) => { if (keep(m)) { X.push(rows.X[i]); Y.push(y(m, rows.X[i])); W.push(w); } })); const { b, t } = learn(MIN_FACTS.map((_, f) => Float32Array.from(X, x => x[f])), Float32Array.from(Y), { ...HOW, w: Float32Array.from(W), trees, ...how }); return { b: +b.toFixed(5), t }; }
// parts: [{ y, rows }] oldest first. How unsure it is comes from honest misses: a first version practices without the newest full season and calls that one.
export function teach(parts, { trees = TREES, how = {} } = {}) {
  const top = Math.max(...parts.map(p => p.y)), all = parts.map(p => ({ ...p, w: OLDER ** (top - p.y) })), full = [...all].reverse().find(p => p.rows.X.length > 20000) || all.at(-1), on = (m) => m.on, part = { ...how, leaves: Math.min(15, how.leaves || 15) };
  const first = fit(all.filter(p => p !== full), m => m.v, on, trees.time, how), miss = pick(full.rows, m => m.on && m.u >= 8), off = miss.X.map(x => add(first, x)), wide = fit([{ rows: { X: miss.X, M: miss.M.map((m, i) => ({ ...m, e: Math.min(16, Math.abs(m.v - off[i])) })) }, w: 1 }], m => m.e, () => true, trees.wide, { ...part, least: 400 });
  const z = zOf(miss.M.map((m, i) => [off[i], (m.v - off[i]) / wideOf({ wide }, miss.X[i])])); return { v: 1, facts: MIN_FACTS, time: fit(all, m => m.v, on, trees.time, how), start: fit(all, m => m.st, () => true, trees.start, part), wide, z };
}
// How far off, on regulars who played. usual: what his recent average misses by on the same players.
export function exam(rows, models) { const r = pick(rows, m => m.on && m.u >= REGULAR && m.g >= 3), n = r.M.length, out = { n, usual: +(r.M.reduce((s, m) => s + Math.abs(m.v - m.u), 0) / Math.max(1, n)).toFixed(3) }; Object.entries(models).forEach(([k, m]) => { let e = 0, i = 0; r.M.forEach((q, j) => { const [v, lo, hi] = minutesOf(m, r.X[j]); e += Math.abs(q.v - v); i += q.v >= lo && q.v <= hi ? 1 : 0; }); out[k] = +(e / Math.max(1, n)).toFixed(3); out[`${k}In`] = +(i / Math.max(1, n)).toFixed(3); }); return out; }

// Past seasons, then the newest one with last season's minutes in hand. -> { parts, mine, last }
export function gather(root, past, year, log = () => {}) {
  const at = (...p) => path.join(root, ...p), t0 = Date.now(), old = pastSeasons(past), more = (fs.existsSync(at('data/season')) ? fs.readdirSync(at('data/season')) : []).filter(f => /^\d{4}$/.test(f) && +f < year && !old.some(s => s.y === +f)).map(f => ({ y: +f, days: listDays(at('data/season', f)).map(d => readJson(at('data/season', f, `${d}.json`))) })), parts = []; let last = {};
  [...old, ...more].filter(s => s.y < year).sort((a, b) => a.y - b.y).forEach(s => { const rows = seasonRows(buildSeason(s.days), last); last = rows.last; parts.push({ y: s.y, rows }); s.days = null; log(`${s.y}: ${rows.X.length} player games (${((Date.now() - t0) / 1000).toFixed(0)}s)`); });
  const dir = at('data/season', String(year)), days = listDays(dir).map(d => readJson(path.join(dir, `${d}.json`))); return { parts, last, days, mine: days.length ? seasonRows(buildSeason(days), last) : null };
}
export function weekly(root, { past, now = Date.now(), log = console.log, force = false, how = {}, trees = TREES } = {}) {
  const at = (...p) => path.join(root, ...p), year = seasonOf(etDay(now)), old = readJson(at('data/train/minutes.json')), book = readJson(at('data/train/minutes_log.json'), []);
  if (!force && book.length && now - Date.parse(book.at(-1).at) < 5 * 864e5) { log(`practiced on ${book.at(-1).at.slice(0, 10)}; nothing to do yet`); return { entry: book.at(-1), skipped: true }; }
  const { parts, last, days, mine } = gather(root, past, year, log); if (!mine) { log('no season files yet'); return null; } const to = days.at(-1).date; if (!force && to < addDays(etDay(now), -9)) { log('no games lately'); return null; }
  const cut = addDays(to, -6), test = pick(mine, m => m.d >= cut), study = [...parts, { y: year, rows: pick(mine, m => m.d < cut) }], total = study.reduce((s, p) => s + p.rows.X.length, 0); if (total < 60000) throw new Error('too few past games to practice on');
  const fresh = { ...teach(study, { how, trees }), last }, was = usable(old) ? old : null, r = exam(test, { now: fresh, ...(was ? { was } : {}) }), took = !was || (r.n >= 150 && r.now < r.was), entry = { at: new Date(now).toISOString(), from: cut, to, n: r.n, now: r.now, was: r.was ?? null, usual: r.usual, inside: r.nowIn, took, rows: total };
  log(JSON.stringify(entry)); if (took) writeJson(at('data/train/minutes.json'), { ...fresh, no: (old?.no || 0) + 1, at: entry.at, through: addDays(cut, -1), rows: total }); writeJson(at('data/train/minutes_log.json'), [...book, entry].slice(-60)); return { entry, r };
}
if (import.meta.url === `file://${process.argv[1]}`) { const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'); weekly(root, { past: path.resolve(process.env.PAST_DIR || 'past'), force: !!process.env.FORCE }); }
