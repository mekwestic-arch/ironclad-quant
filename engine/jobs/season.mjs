// Finished games -> data/season/{year}/w{week}.json. Two sources, in this order:
//   1. nflverse: everything (every throw, snaps, what each defender allowed). Updated overnight after each game day.
//   2. ESPN's box score, the same evening, until nflverse has the game.
// A saved game is only ever replaced by a fuller one, and keeps the betting lines and prices saved with it.
import fs from 'node:fs';
import path from 'node:path';
import { B, D as DF, X } from '../core/box.mjs';
import { SITE, parseRoster, parseScoreboard, parseSummary, weekUrl, POS } from '../core/espn.mjs';
import { TEAMS } from '../core/teams.mjs';
import { etDay } from '../core/util.mjs';
import { FILES, OPTIONAL, buildWeeks, pull } from './nflverse.mjs';
import { getJson, pool, readJson } from './net.mjs';

const name = (wk) => `w${String(wk % 100).padStart(2, '0')}.json`;
export function readSeason(root, year) { const dir = path.join(root, 'data/season', String(year)); return fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /^w\d\d\.json$/.test(f)).sort().map(f => readJson(path.join(dir, f))).filter(Boolean) : []; }
function writeWeek(root, year, w) {
  const f = path.join(root, 'data/season', String(year), name(w.wk)), out = { v: 1, wk: w.wk, games: [...w.games].sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id), names: Object.fromEntries(Object.keys(w.names).sort((a, b) => a - b).map(k => [k, w.names[k]])) }, s = JSON.stringify(out);
  if (fs.existsSync(f) && fs.readFileSync(f, 'utf8') === s) return false; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); return true;
}
const sane = (g) => g.box.length >= 20 && g.score?.every(v => Number.isFinite(v)) && g.box.filter(r => r[B.pos] === 'Q').length >= 2;
// Snap counts arrive a little later than the rest. Until then, his last known share, or more if he was clearly on the field a lot. Marked as a guess, and never shown.
const atLeast = (r) => (r[B.att] >= 10 ? 95 : r[B.tgt] + r[B.car] >= 12 ? 55 : r[B.tgt] + r[B.car] >= 5 ? 45 : 0);
export function fillSnaps(g, lastSnap) { if (g.box.reduce((s, r) => s + (r[B.snap] || 0), 0) > 0) return g; g.box.forEach(r => { r[B.snap] = Math.max(lastSnap.get(r[B.pid]) ?? 25, atLeast(r)); }); g.guess = 1; return g; }

// The charting and the depth charts are extras: a night when one of them doesn't load must never wipe what was already there.
const chartedIn = (g) => Object.values(g.rx || {}).reduce((t, v) => t + v[X.n], 0), spotsIn = (g) => (g.dfn || []).filter(d => d[DF.spot]).length;
export function keepExtras(g, was) { if (was?.src === 'n' && was.rx && (chartedIn(g) < .75 * chartedIn(was) || (spotsIn(was) >= 3 && spotsIn(g) < .5 * spotsIn(was)))) { g.rx = was.rx; g.rc = was.rc; g.dfn = was.dfn; } return g; }

export async function updateSeason(root, year, { log = console.log, now = Date.now(), skip = false } = {}) {
  const have = new Map(readSeason(root, year).map(w => [w.wk, w])), sum = { new: 0, better: 0, espn: 0, files: 0, failed: 0 }, lastSnap = new Map(), who = new Map(); [...have.values()].forEach(w => { Object.entries(w.names).forEach(([id, n]) => who.set(+id, n)); w.games.forEach(g => g.box.forEach(r => { if (r[B.snap] > 0) lastSnap.set(r[B.pid], r[B.snap]); })); });
  const week = (wk) => { let w = have.get(wk); if (!w) have.set(wk, w = { v: 1, wk, games: [], names: {} }); return w; }, put = (wk, g, names) => { const w = week(wk), i = w.games.findIndex(x => x.id === g.id), was = i < 0 ? null : w.games[i]; if (was?.src === 'n' && !was.guess && g.guess) return was;   /* the snap counts didn't load tonight: the real ones stay */ if (was) { keepExtras(g, was); if (was.main) g.main = was.main; if (was.kal) g.kal = was.kal; w.games[i] = g; } else w.games.push(g); g.box.forEach(r => { const n = names[r[B.pid]]; if (n) w.names[r[B.pid]] = n; }); return was; };
  if (!skip) try {
    const F = FILES(year), T = {}; await pool(Object.keys(F), 3, async (k) => { T[k] = await pull(F[k], { optional: OPTIONAL.includes(k) }); });
    buildWeeks(T, year, { log }).forEach((w, wk) => w.games.forEach(g => { if (!sane(g)) return; const was = put(wk, fillSnaps(g, lastSnap), w.names); if (!was) sum.new++; else if (was.src === 'e') sum.better++; }));
  } catch (e) { log(`nflverse didn't answer (${e.message}); using ESPN's box scores for anything new`); }
  try {
    const cur = parseScoreboard(await getJson(`${SITE}/scoreboard`)), wk = cur[0]?.wk; if (wk) for (const w of [wk - 1, wk]) { if (w % 100 < 1 || Math.floor(w / 100) !== year) continue; const list = w === wk ? cur : parseScoreboard(await getJson(weekUrl(w)));
      await pool(list.filter(g => g.done && !g.off && TEAMS[g.home] && TEAMS[g.away] && !(have.get(w)?.games || []).some(x => x.id === g.id)), 3, async (g) => {
        try {
          const s = parseSummary(await getJson(`${SITE}/summary?event=${g.id}`)); if (!s?.done) { sum.failed++; return; } const names = {};
          s.box.forEach(r => { const n = who.get(r[B.pid]), e = s.names[r[B.pid]]; r[B.pos] = n?.[1] || (r[B.kpt] || r[B.fgm] || r[B.xpm] ? 'K' : r[B.att] > 2 ? 'Q' : r[B.car] > r[B.tgt] ? 'R' : r[B.tgt] ? 'W' : null); names[r[B.pid]] = n || [e[0], r[B.pos], e[2], null, null, null]; });
          const o = { id: g.id, wk: w, d: etDay(g.start), start: new Date(g.start).toISOString().replace(':00.000Z', 'Z'), home: g.home, away: g.away, neutral: g.neutral, score: s.score, spread: s.spread, total: s.total, roof: g.indoor ? 'dome' : 'outdoors', temp: g.temp, wind: null, src: 'e', off: null, box: s.box.filter(r => r[B.pos]), dfn: [], z: {}, dir: {}, qz: {}, rx: {} };
          if (!sane(o)) { sum.failed++; log(`incomplete page ${g.id}`); return; } put(w, fillSnaps(o, lastSnap), names); sum.espn++;
        } catch (e) { sum.failed++; log(`failed ${g.id}: ${e.message}`); }
      }); }
  } catch (e) { log(`ESPN schedule: ${e.message}`); }
  have.forEach(w => { if (w.games.length && writeWeek(root, year, w)) sum.files++; }); return sum;
}
// Lines and prices the site itself saved before each kickoff -> into the permanent files.
export function attachPrices(root, year, docs) { let n = 0; const files = new Map(readSeason(root, year).map(w => [w.wk, w])); docs.forEach(d => { const w = files.get(d.wk); if (!w) return; let hit = false; w.games.forEach(g => { const x = d.games?.[g.id]; if (!x) return; if (!g.main?.length && x.main?.length) { g.main = x.main; hit = true; } if (!Object.keys(g.kal || {}).length && Object.keys(x.kal || {}).length) { g.kal = x.kal; hit = true; } }); if (hit && writeWeek(root, year, w)) n++; }); return n; }

export async function fetchRosters(root, log = console.log) {
  const file = path.join(root, 'data/site/rosters.json'), old = readJson(file, { teams: {} }), teams = {}; let miss = 0;
  await pool(Object.keys(TEAMS), 5, async (t) => { const r = parseRoster(await getJson(`${SITE}/teams/${TEAMS[t][0]}/roster`, { optional: true })).filter(p => 'QRWTK'.includes(p.pos) && p.pos); if (r.length >= 12) teams[t] = r.map(p => [p.pid, p.name, p.num, p.pos, p.htIn, p.wt, p.age]); else { miss++; if (old.teams[t]) teams[t] = old.teams[t]; } });
  const next = Object.fromEntries(Object.keys(teams).sort().map(t => [t, teams[t]])); if (Object.keys(teams).length === 32 && JSON.stringify(old.teams) !== JSON.stringify(next)) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify({ v: 1, at: new Date().toISOString(), teams: next })); }
  log(`rosters: ${Object.keys(teams).length} teams, ${miss} not refreshed`); return Object.keys(teams).length;
}
void POS;
