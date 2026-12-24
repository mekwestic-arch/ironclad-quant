// Ironclad Quant: nightly play-style matchup data (run by .github/workflows/style.yml). Reads ESPN's free game pages (no key),
// keeps one small row per player per game in data/style/log/{YYYYMM}.json, and rewrites data/style/nba.json for the site.
import fs from 'node:fs';
import path from 'node:path';
import { buildStyle, shotCounts } from './style_model.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIR = path.join(ROOT, 'data', 'style'), LOG = path.join(DIR, 'log');
const API = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const ABBR = { GS: 'GSW', NO: 'NOP', NY: 'NYK', SA: 'SAS', UTAH: 'UTA', WSH: 'WAS', PHO: 'PHX', BRK: 'BKN' };
const ab = (a) => ABBR[String(a || '').toUpperCase()] || String(a || '').toUpperCase();
const NOW = new Date();

async function getJson(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(25000), headers: { accept: 'application/json', 'user-agent': 'ironclad-quant-style' } });
      if (r.ok) return await r.json();
      if (r.status === 404) return null;
    } catch { /* retry */ }
    await new Promise(ok => setTimeout(ok, 900 * (i + 1)));
  }
  throw new Error(`fetch failed: ${url}`);
}
async function pool(list, n, fn) { const q = [...list]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()); })); }
const ymd = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).replaceAll('-', '');
const addDays = (k, n) => new Date(Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8) + n)).toISOString().slice(0, 10).replaceAll('-', '');

export function rowsFrom(sum) {            // one finished game -> { rows, names }
  const shots = new Map(), rows = [], names = {};
  (sum.plays || []).forEach(p => {
    if (!p.shootingPlay || /free throw/i.test(p.type?.text || '')) return;
    const id = String(p.participants?.[0]?.athlete?.id || ''); if (!id) return;
    const a = shots.get(id) || new Array(11).fill(0); a[0]++; shotCounts(p).forEach((v, k) => { a[k + 1] += v; }); shots.set(id, a);
  });
  const sides = sum.boxscore?.players || [];
  sides.forEach((side, i) => {
    const team = ab(side.team?.abbreviation), opp = ab(sides[1 - i]?.team?.abbreviation), st = side.statistics?.[0]; if (!st) return;
    const at = (k) => st.names.indexOf(k), mi = at('MIN'), pi = at('PTS'), ai = at('AST');
    (st.athletes || []).forEach(x => {
      const min = +x.stats?.[mi]; if (x.didNotPlay || !(min > 0)) return;
      const id = String(x.athlete.id); names[id] = x.athlete.displayName;
      rows.push([+id, team, opp, x.athlete.position?.abbreviation || '', min, +x.stats[pi] || 0, +x.stats[ai] || 0, ...(shots.get(id) || new Array(11).fill(0))]);
    });
  });
  return { rows, names, plays: shots.size };
}

async function main() {
  fs.mkdirSync(LOG, { recursive: true });
  const today = ymd(NOW), y0 = +today.slice(4) >= 901 ? +today.slice(0, 4) : +today.slice(0, 4) - 1, first = `${y0}1015`;
  const months = new Map();
  fs.readdirSync(LOG).filter(f => f >= first.slice(0, 6)).forEach(f => months.set(f.slice(0, 6), JSON.parse(fs.readFileSync(path.join(LOG, f), 'utf8'))));
  const month = (k) => { if (!months.has(k)) months.set(k, { v: 1, through: '', games: {}, names: {} }); return months.get(k); };
  const have = new Set([...months.values()].flatMap(m => Object.keys(m.games)));
  const last = [...months.values()].map(m => m.through).sort().pop() || '';
  const days = []; for (let d = last ? addDays(last, -3) : first; d <= today; d = addDays(d, 1)) if (d >= first) days.push(d);
  const todo = [], upcoming = [];
  const read = async (d, ahead) => {
    const sb = await getJson(`${API}/scoreboard?dates=${d}`);
    (sb?.events || []).forEach(e => {
      const c = e.competitions?.[0], s = e.status?.type?.state;
      if (s === 'pre') { if (ahead) upcoming.push(c.competitors.map(t => ab(t.team.abbreviation))); return; }
      if (s === 'post' && e.status.type.completed && +e.season?.type === 2 && !have.has(e.id)) todo.push({ id: e.id, d });
    });
  };
  await pool(days.filter(d => d < today), 5, d => read(d, false));
  await pool([0, 1, 2, 3].map(n => addDays(today, n)), 4, d => read(d, true));
  const touched = new Set(); let failed = 0;
  await pool(todo, 5, async ({ id, d }) => {
    try {
      const g = rowsFrom(await getJson(`${API}/summary?event=${id}`));
      if (g.rows.length < 14 || g.plays < 10) { failed++; console.log('incomplete game page', id, d, g.rows.length, g.plays); return; }
      const m = month(d.slice(0, 6)); m.games[id] = [d, g.rows]; Object.assign(m.names, g.names); touched.add(d.slice(0, 6));
    } catch (e) { failed++; console.log(e.message); }
  });
  if (failed > 10 && failed > todo.length / 4) throw new Error(`${failed} of ${todo.length} games failed; nothing saved`);
  touched.forEach(k => { const m = month(k); m.through = Object.values(m.games).map(g => g[0]).sort().pop(); fs.writeFileSync(path.join(LOG, `${k}.json`), JSON.stringify(m)); });
  const games = [...months.values()].flatMap(m => Object.entries(m.games).map(([id, [date, rows]]) => ({ id, date, rows })));
  const names = Object.assign({}, ...[...months.entries()].sort().map(([, m]) => m.names));
  const out = buildStyle(games, upcoming, names);
  console.log(`${games.length} games (${touched.size ? todo.length - failed : 0} new, ${failed} failed), ${Object.keys(out.players).length} players, ${out.teams.length} teams, upcoming ${upcoming.length}, season check ${JSON.stringify(out.check)}`);
  if (!out.teams.length) { console.log('not enough games yet'); return; }
  if (out.teams.length !== 30) throw new Error(`expected 30 teams, got ${out.teams.join(' ')}`);
  fs.writeFileSync(path.join(DIR, 'nba.json'), JSON.stringify({ v: 1, at: NOW.toISOString(), through: games.map(g => g.date).sort().pop(), games: games.length, check: out.check, teams: out.teams, players: out.players }));
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e.message); process.exit(1); });
