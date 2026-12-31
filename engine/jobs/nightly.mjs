// Every night on GitHub: add the finished games, grade the night's picks, and rebuild the files the site loads.
import fs from 'node:fs'; import path from 'node:path';
import { SITE, parseScoreboard } from '../core/espn.mjs'; import { TEAMS } from '../core/teams.mjs'; import { addDays, etDay, seasonOf } from '../core/util.mjs'; import { closeNight } from '../core/night.mjs';
import { compile, recordsOf } from './compile.mjs'; import { fetchRosters, fetchSeason } from './fetch_season.mjs'; import { getJson, listDays, pool, readJson, writeJson } from './net.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), at = (...p) => path.join(root, ...p), now = Date.now(), today = etDay(now), year = seasonOf(today), liveDir = path.resolve(process.env.LIVE_DIR || 'live');
const got = await fetchSeason(root, now); console.log(JSON.stringify(got)); if (got.failed > 8 && got.failed > got.added / 4) throw new Error('too many game pages failed; keeping the old files');
// Picks saved live before each tip, and Kalshi's last prices, move from the price branch into the permanent files.
for (const d of listDays(path.join(liveDir, 'nights')).filter(d => d < today)) {
  const doc = readJson(path.join(liveDir, 'nights', `${d}.json`)), f = at('data/season', String(seasonOf(d)), `${d}.json`), day = readJson(f); if (!doc || !day) continue; let n = 0;
  day.games.forEach(g => { const k = doc.games?.[g.id]?.kal; if (!g.kal && k && Object.keys(k).length) { g.kal = k; n++; } }); if (n) writeJson(f, day);
  const slim = { ...doc, games: Object.fromEntries(Object.entries(doc.games || {}).map(([id, g]) => [id, { ...g, kal: undefined }])) }, keep = at('data/nights', `${d}.json`); if (JSON.stringify(readJson(keep)) !== JSON.stringify(slim)) { writeJson(keep, slim); console.log(`night ${d}: ${Object.keys(slim.games).length} games saved`); }
}
const nights = {}; listDays(at('data/nights')).filter(d => seasonOf(d) === year).forEach(d => { const c = closeNight(readJson(at('data/nights', `${d}.json`))); if (c) nights[d] = { ...c, kal: undefined }; });
await fetchRosters(root);
const pages = (await pool(Array.from({ length: 9 }, (_, i) => addDays(today, i)), 4, async (d) => parseScoreboard(await getJson(`${SITE}/scoreboard?dates=${d}`, { optional: true }) || {}).filter(g => !g.off && TEAMS[g.home] && TEAMS[g.away]).map(g => ({ ...g, d })))).flat(), sched = pages.filter(g => !g.done).map(g => ({ d: g.d, start: g.start, ...(g.tbd ? { tbd: 1 } : {}), away: g.away, home: g.home }));
const out = compile(root, { now, sched, nights, recs: recordsOf(pages) }); if (!out && !sched.length && !got.added) { console.log('the season has not started; nothing to build'); process.exit(0); } if (!out || Object.keys(out.base.teams).length !== 30 || Object.keys(out.base.players).length < (today < `${year}1105` ? 300 : 380)) throw new Error('the new files look incomplete; not saving');
// Nothing new but the time of day? Put the old file back, so the repo doesn't grow for no reason.
for (const f of ['base', 'logs', 'record', 'lab']) { const file = at('data/site', `${f}.json`), old = process.env.KEEP ? readJson(path.join(process.env.KEEP, `${f}.json`)) : null; if (!old) continue; const strip = (j) => JSON.stringify({ ...j, at: 0 }), cur = readJson(file); if (strip(old) === strip(cur) && now - Date.parse(old.at) < 20 * 3600e3) fs.copyFileSync(path.join(process.env.KEEP, `${f}.json`), file); }
