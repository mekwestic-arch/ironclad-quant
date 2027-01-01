// Finished games -> data/season/{year}/{YYYYMMDD}.json (one file per day, never rewritten once complete), plus tonight's rosters.
// Free ESPN pages, no key. The first run of a season fills in every earlier day by itself.
import path from 'node:path';
import { TEAMS } from '../core/teams.mjs';
import { SITE, oddsUrl, parseProps, parseRoster, parseScoreboard, parseSummary } from '../core/espn.mjs';
import { addDays, etDay, seasonOf } from '../core/util.mjs';
import { buildSeason } from '../core/season.mjs';
import { newSeason, noteCoaches } from '../core/steady.mjs';
import { getJson, listDays, pool, readJson, writeJson } from './net.mjs';

const LATER = 8;                       // days
const OK_TYPES = new Set([2, 3, 5]);   // regular season, playoffs, play-in
export async function fetchProps(id) { const items = []; let page = 1, pages = 1; do { const j = await getJson(oddsUrl(id, page), { optional: true }); if (!j) return null; items.push(...(j.items || [])); pages = j.pageCount || 1; page++; } while (page <= pages && page < 6); return items; }

export async function fetchSeason(root, now = Date.now(), { from = null, log = console.log } = {}) {
  const today = etDay(now), year = seasonOf(today), dir = path.join(root, 'data', 'season', String(year)), have = listDays(dir), first = `${year}1015`;
  const start = from || (have.length ? addDays(have.at(-1), -3) : first), days = []; for (let d = start; d < today; d = addDays(d, 1)) if (d >= first) days.push(d);   // a night joins once it is over, together with its saved picks
  const again = new Set([-2, -1, -LATER].map(n => addDays(today, n))); if (!days.includes(addDays(today, -LATER)) && have.includes(addDays(today, -LATER))) days.unshift(addDays(today, -LATER));
  let added = 0, failed = 0;
  await pool(days, 4, async (d) => {
    const file = path.join(dir, `${d}.json`), day = readJson(file) || { v: 1, date: d, games: [], names: {} }, got = new Set(day.games.map(g => g.id));
    const done = parseScoreboard(await getJson(`${SITE}/scoreboard?dates=${d}`)).filter(g => g.done && !g.off && OK_TYPES.has(g.season) && TEAMS[g.home] && TEAMS[g.away]), list = done.filter(g => !got.has(g.id)); let n = 0, fixed = 0;
    // The league corrects a stat now and then in the days after a game, so the last two days are read once more, and each night a last
    // time eight days later (four numbers of Dec 23, 2026 had changed after that). Lines and prices stay.
    if (again.has(d)) await pool(done.filter(g => got.has(g.id)), 3, async (g) => { try { const s = parseSummary(await getJson(`${SITE}/summary?event=${g.id}`)), i = day.games.findIndex(x => x.id === g.id), old = day.games[i]; if (!s?.done || s.box.length < old.box.length) return; const { names, state, done: over, detail, ...keep } = s, next = { ...old, ...keep }; if (JSON.stringify(next) !== JSON.stringify(old)) { day.games[i] = next; fixed++; } } catch { /* the first reading stays */ } });
    if (fixed) { writeJson(file, day); log(`${d}: ${fixed} box scores corrected`); } if (!list.length) return;
    await pool(list, 3, async (g) => {
      try {
        const s = parseSummary(await getJson(`${SITE}/summary?event=${g.id}`)); if (!s || !s.done || s.box.length < 14) { failed++; log(`incomplete page ${d} ${g.id} ${g.away}@${g.home}`); return; }
        const items = await fetchProps(g.id), { main } = parseProps(items || []); const { names, state, done, detail, ...keep } = s;
        day.games.push({ ...keep, props: main }); Object.assign(day.names, names); n++;
      } catch (e) { failed++; log(`failed ${d} ${g.id}: ${e.message}`); }
    });
    if (n) { day.games.sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id); writeJson(file, day); added += n; log(`${d}: ${n} games saved (${day.games.length} total)`); }
  });
  return { year, today, added, failed };
}
// Who coaches each team, from the same pages. A change is written down with its day.
export function saveCoaches(root, heads, log = console.log, now = Date.now()) {
  const f = path.join(root, 'data', 'site', 'coaches.json'), day = etDay(now), year = seasonOf(day); let doc = readJson(f); if (!doc) return; const was = JSON.stringify(doc);
  if (doc.year < year && listDays(path.join(root, 'data/season', String(year))).length) { const dir = path.join(root, 'data/season', String(doc.year)), days = listDays(dir).map(d => readJson(path.join(dir, `${d}.json`))); if (days.length) doc = newSeason(doc, buildSeason(days), year, heads); }
  doc = noteCoaches(doc, heads, day); if (JSON.stringify(doc) !== was) { writeJson(f, doc); log('coaches: a change saved'); }
}
export async function fetchRosters(root, log = console.log) {
  const file = path.join(root, 'data', 'site', 'rosters.json'), old = readJson(file, { teams: {} }), teams = {}, heads = {}; let miss = 0;
  await pool(Object.keys(TEAMS), 5, async (t) => { const j = await getJson(`${SITE}/teams/${TEAMS[t][0]}/roster`, { optional: true }), r = parseRoster(j), c = j?.coach?.[0]; if (c?.lastName) heads[t] = `${c.firstName || ''} ${c.lastName}`.trim(); if (r.length >= 10) teams[t] = r.map(p => [p.pid, p.name, p.num, p.pos, p.htIn, p.wt, p.age]); else { miss++; if (old.teams[t]) teams[t] = old.teams[t]; } });
  const next = Object.fromEntries(Object.keys(teams).sort().map(t => [t, teams[t]])); if (Object.keys(teams).length === 30 && JSON.stringify(old.teams) !== JSON.stringify(next)) writeJson(file, { v: 1, at: new Date().toISOString(), teams: next });
  try { saveCoaches(root, heads, log); } catch (e) { log(`note: coaches ${e.message}`); }
  log(`rosters: ${Object.keys(teams).length} teams, ${miss} not refreshed`); return Object.keys(teams).length;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), r = await fetchSeason(root, Date.now(), { from: process.env.FROM || null }); console.log(JSON.stringify(r)); await fetchRosters(root); if (r.failed > 8 && r.failed > r.added / 4) process.exit(1);
}
