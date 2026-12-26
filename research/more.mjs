// One-off pull for learning minutes: finished games from ESPN's free pages, in the same format as the site's own season files. No keys.
import fs from 'node:fs'; import zlib from 'node:zlib';
import { TEAMS } from '../engine/core/teams.mjs'; import { CORE, SITE, parseProps, parseScoreboard, parseSummary } from '../engine/core/espn.mjs'; import { addDays } from '../engine/core/util.mjs'; import { getJson, pool } from '../engine/jobs/net.mjs';
const JOBS = JSON.parse(fs.readFileSync(new URL('./jobs.json', import.meta.url))), only = process.argv[2], t0 = Date.now(), say = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', ...a);
const props = async (id, prov) => { const items = []; let page = 1, pages = 1; do { const j = await getJson(`${CORE}/${id}/competitions/${id}/odds/${prov}/propBets?limit=1000&page=${page}`, { optional: true, tries: 3 }); if (!j) break; items.push(...(j.items || [])); pages = j.pageCount || 1; page++; } while (page <= pages && page < 6); return items; };
for (const [name, ranges] of Object.entries(JOBS)) {
  if (only && only !== name) continue; const days = new Map(), list = [], bad = []; const ds = ranges.flatMap(([a, b, prov]) => { const o = []; for (let d = a; d <= b; d = addDays(d, 1)) o.push([d, prov]); return o; });
  await pool(ds, 8, async ([d, prov]) => { try { parseScoreboard(await getJson(`${SITE}/scoreboard?dates=${d}`)).filter(g => g.done && !g.off && [2, 3, 5].includes(g.season) && TEAMS[g.home] && TEAMS[g.away]).forEach(g => list.push({ ...g, d, prov })); } catch (e) { bad.push(d); } });
  say(name, 'days', ds.length, 'games', list.length, 'bad days', bad.join()); let n = 0, withProps = 0; const seen = new Set();
  await pool(list.filter(g => !seen.has(g.id) && seen.add(g.id)), 8, async (g) => {
    try {
      const s = parseSummary(await getJson(`${SITE}/summary?event=${g.id}`)); if (!s || !s.done || s.box.length < 14) { bad.push(g.id); return; }
      let main = []; if (g.prov) { main = parseProps(await props(g.id, g.prov)).main; if (main.length) withProps++; }
      const { names, state, done, detail, ...keep } = s, day = days.get(g.d) || { v: 1, date: g.d, games: [], names: {} }; day.games.push({ ...keep, spread: keep.spread ?? g.spread, total: keep.total ?? g.total, type: g.season, props: main }); Object.assign(day.names, names); days.set(g.d, day); if (++n % 200 === 0) say(name, n, 'games', withProps, 'with lines');
    } catch (e) { bad.push(g.id + ' ' + e.message.slice(0, 80)); }
  });
  const out = [...days.values()].sort((a, b) => a.date.localeCompare(b.date)); out.forEach(d => d.games.sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id)); fs.writeFileSync(`research/${name}.json.gz`, zlib.gzipSync(JSON.stringify(out), { level: 9 })); say(name, 'saved', n, 'games', withProps, 'with lines', fs.statSync(`research/${name}.json.gz`).size, 'bytes; bad:', bad.length, bad.slice(0, 12).join(' | '));
}
