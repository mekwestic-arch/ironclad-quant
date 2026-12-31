// Once a week on GitHub: the trained version practices again, on every past season and on this one so far. The last seven days are kept out
// as its test. The new version is only kept if it comes closer on that week than the version in use, which hasn't seen those games either.
//   data/train/model.json   the version in use        data/train/log.json   every weekly test, passed or not
import path from 'node:path'; import fs from 'node:fs'; import zlib from 'node:zlib';
import { boxOf, nightSlate } from '../core/replay.mjs'; import { buildSeason } from '../core/season.mjs'; import { statOf } from '../core/espn.mjs';
import { FACTS, factsOf, formulaNumber, lessons, lineMean, numberFrom } from '../core/trained.mjs'; import { learn } from '../core/trees.mjs'; import { addDays, etDay, seasonOf, thisWeek } from '../core/util.mjs'; import { listDays, readJson, writeJson } from './net.mjs';

export const HOW = { rate: 0.05, leaves: 31, least: 300, calm: 20, facts: 0.6, rows: 0.7, bins: 64 }, TREES = { line: 300, stat: 120 };
// Every line of a season with what was known before that game, and what he did.
// called: { game: { pid: [predicted minutes, recent average] } }, each called before the game by a version that hadn't seen it.
export function rowsOf(days, { rosters = null, defenders = null, from = '0', called = null } = {}) {
  const S = buildSeason(days, rosters), X = [], M = []; for (const d of [...new Set(S.games.filter(g => g.props?.length && g.d >= from).map(g => g.d))]) { const n = nightSlate(S, d, defenders); if (!n) continue; if (called) n.slate.players.forEach((w, pid) => { const c = called[w.gid]?.[pid]; if (c) w.mn = [c[0], 0, 0, 0, c.at(-1)]; }); const box = boxOf(S, d); n.slate.plays.forEach(p => { const r = box.get(`${p.gid}|${p.pid}`); if (!r || p.u == null) return; const x = factsOf(n.base, n.slate, p); if (!x || x.some(v => !Number.isFinite(v))) return; const v = statOf(r, p.s), [a, b] = lessons(p, v); X.push(x); M.push({ d, v, u: p.u, f: formulaNumber(p, n.slate.players.get(p.pid).mn), l: lineMean(p), a, b }); }); }
  return { X, M };
}
export const join = (l) => ({ X: l.flatMap(r => r.X), M: l.flatMap(r => r.M) }), only = (r, f) => { const i = r.M.map((m, k) => (f(m) ? k : -1)).filter(k => k >= 0); return { X: i.map(k => r.X[k]), M: i.map(k => r.M[k]) }; };
export function practice(r, how = HOW, trees = TREES) { const X = FACTS.map((_, f) => Float32Array.from(r.X, x => x[f])), go = (k, n) => { const { b, t } = learn(X, Float32Array.from(r.M, m => m[k]), { ...how, trees: n }); return { b: +b.toFixed(6), t }; }; return { v: 1, facts: FACTS, line: go('a', trees.line), stat: go('b', trees.stat) }; }
// 0 = as close as his usual number, 100 = as close as the closing line
export function test(r, models) { const e = (f) => r.M.reduce((s, m, i) => s + (m.v - f(m, r.X[i])) ** 2 / Math.max(0.3, m.l), 0) / r.M.length, U = e(m => m.u), L = e(m => m.l), out = {}; Object.entries(models).forEach(([k, f]) => { const x = e(f); out[k] = { miss: +x.toFixed(4), way: Math.round(100 * (U - x) / (U - L)) }; }); return out; }
// The past-season files have the opening line first and the closing line last; everything else here is the other way round, so they are turned on the way in.
export const pastSeasons = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /^\d{4}\.json\.gz$/.test(f)).sort().map(f => ({ y: +f.slice(0, 4), days: JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, f)))).map(d => ({ ...d, games: d.games.map(g => ({ ...g, props: (g.props || []).map(p => [p[0], p[1], p[5], p[6], p[7], p[2], p[3], p[4]]) })) })) })) : []);

// The minutes as they were called before each game: past seasons from one file, this season from the file made before they went live and from the saved nights.
export function minutesCalled(root, past, year) {
  const out = {}, f = path.join(past, 'minutes_called.json.gz'), nights = path.join(root, 'data/nights'), put = (o) => Object.entries(o || {}).forEach(([g, m]) => { out[g] = m; }); if (fs.existsSync(f)) put(JSON.parse(zlib.gunzipSync(fs.readFileSync(f))));
  Object.values(readJson(path.join(root, 'data/train/minutes_before.json'), {})).forEach(put); listDays(nights).forEach(d => Object.entries(readJson(path.join(nights, `${d}.json`))?.games || {}).forEach(([g, x]) => { if (x.mn) out[g] = x.mn; })); return out;
}
export function weekly(root, { past, now = Date.now(), log = console.log, force = false } = {}) {
  const at = (...p) => path.join(root, ...p), year = seasonOf(etDay(now)), dir = at('data/season', String(year)), days = listDays(dir).map(d => readJson(path.join(dir, `${d}.json`))), old = readJson(at('data/train/model.json')), book = readJson(at('data/train/log.json'), []); if (!days.length) return null;
  if (!force && book.length && thisWeek(book.at(-1).at, now)) { log(`practiced on ${book.at(-1).at.slice(0, 10)}; nothing to do yet`); return { entry: book.at(-1), skipped: true }; }   // the second try of the week
  if (!force && days.at(-1).date < addDays(etDay(now), -9)) { log('no games lately'); return null; }
  const t0 = Date.now(), called = minutesCalled(root, past, year), old1 = pastSeasons(past), more = fs.readdirSync(at('data/season')).filter(f => /^\d{4}$/.test(f) && +f < year && !old1.some(s => s.y === +f)).map(f => ({ y: +f, days: listDays(at('data/season', f)).map(d => readJson(at('data/season', f, `${d}.json`))) })), before = join([...old1, ...more].filter(s => s.y < year).map(s => { const r = rowsOf(s.days, { called }); log(`${s.y}: ${r.X.length} lines (${((Date.now() - t0) / 1000).toFixed(0)}s)`); return r; })), mine = rowsOf(days, { rosters: readJson(at('data/site/rosters.json')), defenders: readJson(at('data/site/defenders_src.json')), called }), last = days.at(-1).date, cut = addDays(last, -6), exam = only(mine, m => m.d >= cut), study = join([before, only(mine, m => m.d < cut)]);
  log(`${year}: ${mine.X.length} lines, ${exam.X.length} of them in the test week ${cut} to ${last}`); if (study.X.length < 40000) throw new Error('too few past lines to practice on'); const fresh = practice(study), usable = old?.facts?.join() === FACTS.join();
  const r = exam.X.length >= 600 ? test(exam, { now: (m, x) => numberFrom(fresh, x), ...(usable ? { was: (m, x) => numberFrom(old, x) } : {}), formula: (m) => m.f }) : null, took = !usable || (r && r.now.miss < r.was.miss), entry = { at: new Date(now).toISOString(), from: cut, to: last, n: exam.X.length, now: r?.now.way ?? null, was: r?.was?.way ?? null, formula: r?.formula.way ?? null, took: !!took, lines: study.X.length };
  log(JSON.stringify(entry), JSON.stringify(r)); if (took) writeJson(at('data/train/model.json'), { ...fresh, no: (old?.no || 0) + 1, at: entry.at, through: addDays(cut, -1), lines: study.X.length }); writeJson(at('data/train/log.json'), [...book, entry].slice(-60)); return { entry, r };
}
if (import.meta.url === `file://${process.argv[1]}`) { const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), out = weekly(root, { past: path.resolve(process.env.PAST_DIR || 'past'), force: !!process.env.FORCE }); if (!out) console.log('no season files yet'); }
