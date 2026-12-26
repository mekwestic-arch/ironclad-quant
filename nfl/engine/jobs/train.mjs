// Once a week on GitHub: the trained version practices again, on every season since 2020 and on this one so far. The last week is kept out
// as its test. The new version is only kept if it comes closer on that week than the version in use, which hasn't seen those games either.
//   nfl/data/train/model.json   the version in use        nfl/data/train/log.json   every weekly test, passed or not
import path from 'node:path'; import fs from 'node:fs'; import zlib from 'node:zlib';
import { B, statOf } from '../core/box.mjs'; import { buildBase } from '../core/base.mjs'; import { indexSeason } from '../core/season.mjs'; import { boxOf, weekLive, weekSlate } from '../core/replay.mjs'; import { buildSlate } from '../core/slate.mjs'; import { usual } from '../core/matchup.mjs'; import { meanFor } from '../core/live.mjs';
import { FACTS, factsOf, formulaNumber, lesson, numberFrom, spreadAt } from '../core/trained.mjs'; import { learn } from '../core/trees.mjs'; import { addDays, etDay, seasonOf } from '../core/util.mjs'; import { readJson, writeJson } from './net.mjs'; import { readSeason } from './season.mjs';

export const HOW = { trees: 350, rate: 0.03, leaves: 15, least: 400, calm: 50, facts: 0.5, rows: 0.7, bins: 64 };
// Who it learns from: everybody whose usual number is big enough to have a line. Past seasons have no saved lines, so these stand in for them.
const LEAST = { Q: { PASS: 120, ATT: 15, CMP: 10, PTD: .5, INT: .3, RUSH: 4, CAR: 1.5, TD: .05, 'P+R': 120 }, R: { RUSH: 10, CAR: 3, RECY: 5, REC: .8, TD: .08, 'R+R': 14, LREC: 3, LRSH: 4 }, W: { RECY: 10, REC: 1.1, TD: .05, LREC: 6 }, T: { RECY: 8, REC: 1, TD: .05, LREC: 5 }, K: { KP: 4 } };
// The quarterbacks who were going to start: from the league schedule in past seasons, this season the ones with a passing line, or else whoever played most.
export function starters(g) { if (g.st) return g.st; const lined = new Set([...(g.main || []).filter(m => m[1] === 'PASS').map(m => m[0]), ...Object.keys(g.kal || {}).filter(k => k.endsWith('|PASS')).map(k => +k.split('|')[0])]), qb = g.box.filter(r => r[B.pos] === 'Q'), out = []; for (const side of [0, 1]) { const mine = qb.filter(r => r[B.side] === side), known = mine.filter(r => lined.has(r[B.pid])); out.push((known.length ? known : mine).sort((a, b) => (b[B.att] || 0) - (a[B.att] || 0))[0]?.[B.pid] ?? null); } return out; }
// Every regular of one season with what was known before each game, and what he did.
export function rowsOf(before, weeks, { rosters = null, prices = false } = {}) {
  const S = indexSeason([...before, ...weeks], rosters), mine = new Set(weeks.map(w => w.wk)), X = [], M = [];
  for (const wk of [...new Set(S.games.map(g => g.wk))].filter(w => mine.has(w))) {
    const games = S.games.filter(g => g.wk === wk), base = buildBase(S, games[0].d, { at: '', wk }); if (!base) continue; const box = boxOf(S, wk), real = new Map(); if (prices) weekSlate(S, wk)?.slate.plays.forEach(p => { if (p.src !== 'line' && p.p > 0.05 && p.p < 0.95) real.set(p.id, p); }); const keep = games.map(g => [g.main, g.kal]);
    games.forEach(g => { const m = [], st = starters(g); [g.home, g.away].forEach(t => (base.byTeam[t] || []).forEach(([id, p]) => { if (!box.has(`${g.id}|${id}`) || (p.p === 'Q' && !st.includes(id))) return; Object.entries(LEAST[p.p] || {}).forEach(([s, lo]) => { const u = usual(p, s); if (u >= lo) m.push([id, s, Math.max(0.5, Math.floor(u) + 0.5), null]); }); })); Object.entries(base.players).filter(([id, p]) => p.p === 'K' && box.has(`${g.id}|${id}`) && (p.t === g.home || p.t === g.away) && usual(p, 'KP') >= 4).forEach(([id]) => m.push([+id, 'KP', 6.5, null])); g.main = m; g.kal = {}; });
    const live = weekLive(S, wk, base); games.forEach((g, i) => { [g.main, g.kal] = keep[i]; }); if (!live) continue; const slate = buildSlate(base, live);
    slate.plays.forEach(p => { const r = box.get(`${p.gid}|${p.pid}`); if (!r || !(p.u > 0)) return; const pos = slate.players.get(p.pid).pl.p, x = factsOf(base, slate, p); if (!x || x.some(v => !Number.isFinite(v))) return; const v = statOf(r, p.s), q = real.get(p.id); X.push(x); M.push({ wk, v, u: p.u, f: formulaNumber(p), sd: spreadAt(p, pos), y: lesson(p, pos, v), l: q ? meanFor(p.s, pos, q.k, q.p) : null }); });
  }
  return { X, M };
}
export const join = (l) => ({ X: l.flatMap(r => r.X), M: l.flatMap(r => r.M) }), only = (r, f) => { const i = r.M.map((m, k) => (f(m) ? k : -1)).filter(k => k >= 0); return { X: i.map(k => r.X[k]), M: i.map(k => r.M[k]) }; };
// One version learns from everybody, and a specialist for each position only from its own. Averaged, they beat the general one alone on both
// seasons they were tried on (2025: closer in 16 of 22 weeks; 2026: 13 of 15). Specialists by themselves: less sure.
export function practice(r, how = HOW) {
  const go = (q, h) => { const { b, t } = learn(FACTS.map((_, f) => Float32Array.from(q.X, x => x[f])), Float32Array.from(q.M, m => m.y), h); return { b: +b.toFixed(6), t }; }, at = FACTS.indexOf('pos'), own = {}, stat = go(r, how);
  for (const c of new Set(r.X.map(x => x[at]))) { const i = r.X.map((x, k) => (x[at] === c ? k : -1)).filter(k => k >= 0); if (i.length < 3000) continue; own[c] = go({ X: i.map(k => r.X[k]), M: i.map(k => r.M[k]) }, { ...how, least: Math.max(80, Math.round(2 * how.least * i.length / r.X.length)) }); }
  return { v: 2, facts: FACTS, stat, own };
}
// miss: on everybody. way, on the lines that had a price: 0 = as close as his usual number, 100 = as close as the price at kickoff
export function test(r, models) { const e = (f, keep) => { let s = 0, n = 0; r.M.forEach((m, i) => { if (keep && m.l == null) return; s += ((m.v - f(m, r.X[i])) / m.sd) ** 2; n++; }); return s / Math.max(1, n); }, U = e(m => m.u, true), L = e(m => m.l, true), out = {}; Object.entries(models).forEach(([k, f]) => { out[k] = { miss: +e(f).toFixed(5), way: U > L ? Math.round(100 * (U - e(f, true)) / (U - L)) : null }; }); return out; }
export const pastSeasons = (dir) => (fs.existsSync(dir) ? Object.fromEntries(fs.readdirSync(dir).filter(f => /^\d{4}\.json\.gz$/.test(f)).sort().map(f => [+f.slice(0, 4), JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, f))))])) : {});

export function weekly(root, { past, now = Date.now(), log = console.log, force = false } = {}) {
  const at = (...p) => path.join(root, ...p), year = seasonOf(etDay(now)), cur = readSeason(root, year), old = readJson(at('data/train/model.json')), book = readJson(at('data/train/log.json'), []); if (!cur.length) { log('no season files yet'); return null; }
  if (!force && book.length && now - Date.parse(book.at(-1).at) < 5 * 864e5) { log(`practiced on ${book.at(-1).at.slice(0, 10)}; nothing to do yet`); return { entry: book.at(-1), skipped: true }; } if (!force && cur.at(-1).games.every(g => g.d < addDays(etDay(now), -9))) { log('no games lately'); return null; }
  const t0 = Date.now(), P = pastSeasons(past), before = [], dir = at('data/season'); fs.readdirSync(dir).filter(f => /^\d{4}$/.test(f) && +f < year && !P[f]).forEach(f => { P[f] = readSeason(root, +f); });   // a finished season that is still in the main files
   for (const y of Object.keys(P).map(Number).filter(y => P[y - 1] && y < year)) { const r = rowsOf(P[y - 1], P[y]); before.push(r); log(`${y}: ${r.X.length} rows (${((Date.now() - t0) / 1000).toFixed(0)}s)`); } if (P[year - 1]) for (const y of Object.keys(P)) if (+y < year - 1) delete P[y];
  const mine = rowsOf(readSeason(root, year - 1), cur, { rosters: readJson(at('data/site/rosters.json')), prices: true }), wks = [...new Set(mine.M.map(m => m.wk))].sort((a, b) => b - a); let cut = wks[0], n = 0; for (const w of wks) { cut = w; n += mine.M.filter(m => m.wk === w).length; if (n >= 900) break; }   // a week that has only begun is tested together with the one before
  const exam = only(mine, m => m.wk >= cut), study = join([...before, only(mine, m => m.wk < cut)]); log(`${year}: ${mine.X.length} rows, ${exam.X.length} of them in the test, weeks ${cut} to ${wks[0]}`); if (study.X.length < 60000) throw new Error('too few past games to practice on');
  const fresh = practice(study), usable = old?.facts?.join() === FACTS.join(), r = exam.X.length >= 300 ? test(exam, { now: (m, x) => numberFrom(fresh, x, m.sd), ...(usable ? { was: (m, x) => numberFrom(old, x, m.sd) } : {}), formula: (m) => m.f }) : null, took = !usable || !!(r && r.now.miss < r.was.miss);
  const entry = { at: new Date(now).toISOString(), from: cut, to: wks[0], n: exam.X.length, now: r?.now.way ?? null, was: r?.was?.way ?? null, formula: r?.formula.way ?? null, took, lines: study.X.length }; log(JSON.stringify(entry), JSON.stringify(r));
  if (took) writeJson(at('data/train/model.json'), { ...fresh, no: (old?.no || 0) + 1, at: entry.at, before: cut, lines: study.X.length }); writeJson(at('data/train/log.json'), [...book, entry].slice(-60)); return { entry, r };
}
if (import.meta.url === `file://${process.argv[1]}`) { const root = path.resolve(process.env.ROOT || path.join(path.dirname(new URL(import.meta.url).pathname), '../..')); weekly(root, { past: path.resolve(process.env.PAST_DIR || 'past'), force: !!process.env.FORCE }); }
