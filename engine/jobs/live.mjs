// Runs on GitHub all day while tennis is on. Every 15 minutes (every 10 when a match is about to start): the schedule and scores from ESPN,
// Kalshi's prices (public, no key) and the weather. Saves to the tennis-live branch, which never rebuilds the website:
//   live.json   everything the site needs for today       days/{date}.json   the site's own picks, frozen when each match starts
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { FIXED, boardUrl, parseBoard, parseSoon } from '../core/espn.mjs';
import { SERIES, parseMarkets } from '../core/kalshi.mjs';
import { boardDays, buildLive, buildSoon, soonDays } from '../core/feed.mjs';
import { buildSlate, started } from '../core/slate.mjs';
import { dayOf, updateDays } from '../core/day.mjs';
import { readWeather, weatherUrl } from '../core/weather.mjs';
import { CITY } from '../core/events.mjs';
import { HOUR, MIN, iso } from '../core/util.mjs';
import { getJson, otherVersion, readJson, sleep, writeJson } from './net.mjs';
import { meetings, unzip } from './state.mjs';

const KAPI = 'https://external-api.kalshi.com/trade-api/v2', MAX_RUN = +(process.env.MAX_RUN_MIN || 335) * MIN, HEARTBEAT = 29 * MIN;
export async function kalshi(now) {
  const all = []; for (const s of Object.keys(SERIES)) for (const q of ['status=open', `status=settled&min_settled_ts=${Math.floor((now - 42 * HOUR) / 1000)}`]) { let cur = ''; for (let p = 0; p < 6; p++) { const j = await getJson(`${KAPI}/markets?series_ticker=${s}&${q}&limit=1000${cur ? `&cursor=${encodeURIComponent(cur)}` : ''}`, { tries: 6 }); all.push(...(j.markets || [])); cur = j.cursor; if (!cur || !(j.markets || []).length) break; } await sleep(120); } return parseMarkets(all);
}
// -> { rows, partial }: partial when some of the pages didn't load
export async function schedule(now, base) { const out = new Map(); let ok = 0, bad = 0; for (const tour of ['atp', 'wta']) for (const d of boardDays(now)) { const j = await getJson(boardUrl(tour, d), { optional: true, timeout: 40000 }); if (!j) { bad++; continue; } ok++; parseBoard(j, base.places, base.moved).forEach(m => out.set(m.id, m)); await sleep(150); } if (!ok) throw new Error("ESPN didn't answer"); return { rows: [...out.values()], partial: bad > 0 }; }
export async function calendar(now, base) { const pages = []; for (const tour of ['atp', 'wta']) for (const d of soonDays(now)) { const j = await getJson(boardUrl(tour, d), { optional: true, timeout: 40000 }); if (j) pages.push(parseSoon(j, base.places, base.moved)); await sleep(150); } return pages; }
export async function reading({ base, h2h, prev, docs, now = Date.now(), log = console.log, sources = {} }) {
  const { rows: boards, partial } = await (sources.schedule || schedule)(now, base); let kal = null; try { kal = await (sources.kalshi || kalshi)(now); } catch (e) { log('  note: kalshi', e.message); }
  const cities = [...new Set(boards.filter(m => m.sf !== 'I' && m.state === 'pre' && CITY[m.city] && Date.parse(m.start) - now < 4 * 24 * HOUR).map(m => m.city))].slice(0, 20), old = !prev?.wxAt || now - Date.parse(prev.wxAt) > 2.5 * HOUR; let wx = {}, wxAt = prev?.wxAt || null; if (old && cities.length) { const j = await (sources.weather || ((c) => getJson(weatherUrl(c), { optional: true })))(cities); if (j) { wx = readWeather(j, cities); wxAt = iso(now); } }
  const live = buildLive({ base, boards, partial, kal, h2h, wx, prev, now }); live.wxAt = wxAt; if (!prev?.soonAt || now - Date.parse(prev.soonAt) > 8 * HOUR) { const pages = await (sources.calendar || calendar)(now, base); if (pages.length || !prev?.soon) { live.soon = buildSoon(pages, FIXED, now); live.soonAt = iso(now); } } const slate = buildSlate(base, live), changed = updateDays(docs, slate, now), all = { ...docs, ...changed };
  // from the start on, the site shows chance and lists as they were saved
  live.matches.forEach(m => { const r = m.lock && all[dayOf(m)]?.m[m.id]; if (r) m.fz = [r.p, ...r.tg]; }); live.slips = Object.fromEntries([...new Set(live.matches.map(dayOf))].filter(d => all[d] && Object.keys(all[d].slips).length).map(d => [d, all[d].slips])); const ahead = live.matches.filter(m => !started(m, now)).map(m => Date.parse(m.start)), next = ahead.length ? Math.min(...ahead) : Infinity, on = live.matches.filter(m => m.state === 'in').length;
  return { live, changed, next, on, priced: live.matches.filter(m => m.q && !m.lock).length, quotes: kal?.length ?? null };
}
const raw = (f, every) => `https://raw.githubusercontent.com/${process.env.GITHUB_REPOSITORY}/main/tennis/data/${f}?t=${Math.floor(Date.now() / every)}`;
async function fresh(root, f, have, ok) { const own = () => have || readJson(path.join(root, 'data', f)); if (!process.env.GITHUB_REPOSITORY || process.env.OWN_BASE) return own(); const j = await getJson(raw(f, 10 * MIN), { optional: true, tries: 2, timeout: 60000 }); return j && ok(j) ? j : own(); }     // the nightly job may finish while this one is running
// Past meetings come from the monthly starting point. If that moved up while this job was running, get the new one
async function startAt(root, want) { const cut = (s) => ({ through: s.through, h2h: s.h2h }); let s = null; try { s = cut(unzip(fs.readFileSync(path.join(root, 'data/state.json.gz')))); } catch { /* try the other place */ } if (process.env.GITHUB_REPOSITORY && !process.env.OWN_BASE && (!s || (want && s.through !== want))) { try { const r = await fetch(raw('state.json.gz', 10 * MIN), { signal: AbortSignal.timeout(60000) }); if (r.ok) s = cut(unzip(Buffer.from(await r.arrayBuffer()))); } catch { /* the older one will do */ } } return s || { through: 0, h2h: {} }; }
// Somebody else may have written to the branch since we last looked: put our files on top of theirs and try once more.
export function push(git, branch, at) { try { git('push', '-q', 'origin', `HEAD:${branch}`); } catch { git('fetch', '-q', '--depth=1', 'origin', branch); git('reset', '-q', '--soft', 'FETCH_HEAD'); git('commit', '-q', '--allow-empty', '-m', `Tennis ${at}`); git('push', '-q', 'origin', `HEAD:${branch}`); } }
async function main() {
  const root = path.resolve(process.env.ROOT || path.join(path.dirname(new URL(import.meta.url).pathname), '../..')), dir = path.resolve(process.env.LIVE_DIR || 'live'), at = (f) => path.join(dir, f), git = (...a) => execFileSync('git', a, { cwd: dir, stdio: ['ignore', 'pipe', 'inherit'] }).toString(), t0 = Date.now(), branch = process.env.LIVE_BRANCH || 'tennis-live';
  let base = null, past = null, since = null, h2h = null, baseAt = 0, saved = 0, sig = '', fails = 0;
  while (Date.now() - t0 < MAX_RUN) {
    let wait = 15 * MIN;
    try {
      const now = Date.now(); if (now - baseAt > 50 * MIN) { base = await fresh(root, 'site/base.json', base, j => j.players && j.eid); since = await fresh(root, 'h2h.json', since, j => j.from && j.m); if (!past || (since && since.from !== past.through)) past = await startAt(root, since?.from); h2h = meetings(past, since); baseAt = now; } const prev = readJson(at('live.json')), days = fs.existsSync(at('days')) ? fs.readdirSync(at('days')).filter(f => /^\d{8}\.json$/.test(f)).sort().slice(-9) : [], docs = Object.fromEntries(days.map(f => [f.slice(0, 8), readJson(at(`days/${f}`))]).filter(([, d]) => d));
      const r = await reading({ base, h2h, prev, docs, now }), s = JSON.stringify(r.live.matches.map(({ qAt: _, ...m }) => m));
      if (s !== sig || Object.keys(r.changed).length || now - saved > HEARTBEAT) { writeJson(at('live.json'), r.live); Object.entries(r.changed).forEach(([d, doc]) => writeJson(at(`days/${d}.json`), doc)); git('add', '-A'); if (git('status', '--porcelain').trim()) { git('commit', '-q', '-m', `Tennis ${r.live.at}`); push(git, branch, r.live.at); } sig = s; saved = now; }
      fails = 0; const gap = r.next - now; console.log(`${r.live.at}: ${r.live.matches.length} matches, ${r.on} on now, ${r.priced} priced and to come, Kalshi ${r.quotes ?? 'failed'} matches, next start in ${Number.isFinite(gap) ? `${(gap / HOUR).toFixed(1)} h` : 'more than 5 days'}`);
      if (!r.on && !(gap < 14 * HOUR)) { console.log('nothing for the next 14 hours; one reading is enough'); break; } wait = gap < HOUR ? 10 * MIN : 15 * MIN;
    } catch (e) { fails++; console.log('failed:', e.stack || e.message); wait = (fails < 4 ? 2 : 5) * MIN; }   // an outage passes; giving up would leave nobody watching
    if (process.env.ONCE) break; const v = otherVersion(root); if (v) { console.log(`version ${v} is out; the next run carries on with it`); break; } await sleep(Math.min(wait, Math.max(0, MAX_RUN - (Date.now() - t0)) + 1000));
  }
  if (fails >= 6) throw new Error(`the last ${fails} readings failed`);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1); });
