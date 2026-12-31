// Runs on GitHub all week. Every 5 to 15 minutes near games, once an hour otherwise: this week's games, DraftKings' lines (free, through
// ESPN), Kalshi's prices (public, no key), who is out, and the wind at each stadium. Saves to the nfl-live branch, which never rebuilds
// the website:   live.json   everything the site needs for this week       weeks/{week}.json   the site's own picks, frozen at kickoff
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { SITE, nextWeek, oddsUrl, parseInjuries, parseLines, parseScoreboard, weekUrl } from '../core/espn.mjs';
import { SERIES, buildLive, pickWeek, quoteOf, started } from '../core/feed.mjs';
import { TEAMS } from '../core/teams.mjs';
import { buildSlate } from '../core/slate.mjs';
import { savedSlips, updateWeek } from '../core/week.mjs';
import { trainedNumbers } from '../core/trained.mjs';
import { readWeather, weatherUrl } from '../core/weather.mjs';
import { etDay } from '../core/util.mjs';
import { getJson, otherVersion, pool, readJson, sleep, writeJson } from './net.mjs';

const KAPI = 'https://external-api.kalshi.com/trade-api/v2', MIN = 60e3, H = 3600e3, MAX_RUN = +(process.env.MAX_RUN_MIN || 335) * MIN, HEARTBEAT = 14 * MIN, AHEAD = 12 * H;
export async function kalshiMarkets() { const all = []; for (const t of Object.keys(SERIES)) { let cur = ''; for (let p = 0; p < 15; p++) { const j = await getJson(`${KAPI}/markets?series_ticker=${t}&status=open&limit=1000${cur ? `&cursor=${encodeURIComponent(cur)}` : ''}`); all.push(...(j.markets || [])); cur = j.cursor; if (!cur) break; } } return all; }
export async function fetchLines(id) { const items = []; let page = 1, pages = 1; do { const j = await getJson(oddsUrl(id, page), { optional: true }); if (!j) return null; items.push(...(j.items || [])); pages = j.pageCount || 1; page++; } while (page <= pages && page < 6); return parseLines(items); }
export async function schedule() { const cur = parseScoreboard(await getJson(`${SITE}/scoreboard`)), wk = cur[0]?.wk; if (!wk) return {}; const out = { [wk]: cur }, nx = nextWeek(wk); if (nx) out[nx] = parseScoreboard(await getJson(weekUrl(nx), { optional: true }) || {}); return out; }

// The trained version's numbers for every line, next to the formula's. It runs in the background: if anything goes wrong here, the rest still saves.
export function addTrained(model, base, live, log = console.log) {
  const slate = buildSlate(base, live); if (!model) return slate; try {
    const all = trainedNumbers(model, base, slate), by = {}; slate.plays.forEach(p => { const v = all[`${p.pid}|${p.s}`]; if (v != null) (by[p.gid] = by[p.gid] || {})[`${p.pid}|${p.s}`] = v; });
    live.games.forEach(g => { if (g.lock) return; if (by[g.id]) g.tr = by[g.id]; else delete g.tr; }); return buildSlate(base, live);
  } catch (e) { log('  note: trained numbers', e.message); live.games.forEach(g => { if (!g.lock) delete g.tr; }); return buildSlate(base, live); }
}
export async function reading({ base, prev, prevWeek, model = null, now = Date.now(), log = console.log }) {
  const boards = await schedule(), wk = pickWeek(boards, now), over = new Set(Object.values(boards).flat().filter(g => g.done || g.off).map(g => g.id)); if (!wk && prev?.games?.some(g => Date.parse(g.start) > now - 5 * H && !over.has(g.id))) throw new Error('ESPN shows no games, but some are still to be played; trying again'); if (!wk) return { none: true }; const list = boards[wk].filter(g => !g.off && TEAMS[g.home] && TEAMS[g.away]), pre = list.filter(g => !started(g, now)), warn = [];
  const props = {}; await pool(pre, 4, async (g) => { const l = await fetchLines(g.id); if (l) props[g.id] = l; else warn.push(`no lines page ${g.id}`); });
  const injuries = parseInjuries(await getJson(`${SITE}/injuries`, { optional: true }) || { injuries: null }), markets = await kalshiMarkets().catch(e => { warn.push(`kalshi ${e.message}`); return null; }), kal = markets ? markets.map(quoteOf).filter(Boolean) : null;
  const wx = {}, wet = pre.filter(g => !g.indoor && !g.neutral && Date.parse(g.start) - now < 7 * 24 * H), fresh = prev?.wxAt && now - Date.parse(prev.wxAt) < 1.6 * H && prev.wk === wk; let wxAt = prev?.wk === wk ? prev.wxAt || null : null; if (!fresh && wet.length) { const j = await getJson(weatherUrl(wet.map(g => g.home)), { optional: true }); if (j) { Object.assign(wx, readWeather(j, wet)); wxAt = new Date(now).toISOString(); } else warn.push('no weather'); }
  const live = buildLive({ base, boards, props, injuries: injuries.length ? injuries : null, kal, kalAt: kal ? new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z') : null, wx, prev, now }); live.wxAt = wxAt; const slate = addTrained(model, base, live, log), week = updateWeek(typeof prevWeek === 'function' ? prevWeek(wk) : prevWeek, slate, now, base.use), next = Math.min(Infinity, ...Object.values(boards).flat().filter(g => !started(g, now) && !g.off).map(g => Date.parse(g.start)));
  live.picks = Object.fromEntries(live.games.filter(g => g.lock && week.games[g.id]).map(g => { const { match, likely, td } = week.games[g.id]; return [g.id, { match, likely, td }]; }));   // from kickoff on, the site shows the picks as they were saved
  live.slips = savedSlips(week, live.games.filter(g => g.lock)); live.sched = Object.entries(boards).filter(([w]) => +w > wk).flatMap(([w, gs]) => gs.filter(g => TEAMS[g.home] && TEAMS[g.away]).map(g => [+w, g.start, g.away, g.home])); warn.forEach(w => log('  note:', w)); return { live, week, next, plays: slate.plays.length, pre: pre.length, quotes: kal?.length ?? null, matched: live.games.reduce((s, g) => s + Object.keys(g.kal || {}).length, 0) };
}
async function freshBase(root, have) {                       // the nightly job may finish while this one is running
  const repo = process.env.GITHUB_REPOSITORY, own = () => have || readJson(path.join(root, 'data/site/base.json')); if (!repo || process.env.OWN_BASE) return own();
  const j = await getJson(`https://raw.githubusercontent.com/${repo}/main/nfl/data/site/base.json?t=${Math.floor(Date.now() / (10 * MIN))}`, { optional: true, tries: 2 }); return j?.players ? j : own();
}
// Somebody else may have written to the branch since we last looked: put our files on top of theirs and try once more.
export function push(git, branch, at) { try { git('push', '-q', 'origin', `HEAD:${branch}`); } catch { git('fetch', '-q', '--depth=1', 'origin', branch); git('reset', '-q', '--soft', 'FETCH_HEAD'); git('commit', '-q', '--allow-empty', '-m', `NFL lines ${at}`); git('push', '-q', 'origin', `HEAD:${branch}`); } }
async function main() {
  const root = path.resolve(process.env.ROOT || path.join(path.dirname(new URL(import.meta.url).pathname), '../..')), dir = path.resolve(process.env.LIVE_DIR || 'live'), at = (f) => path.join(dir, f), git = (...a) => execFileSync('git', a, { cwd: dir, stdio: ['ignore', 'pipe', 'inherit'] }).toString(), t0 = Date.now(), branch = process.env.LIVE_BRANCH || 'nfl-live';
  let base = null, baseAt = 0, saved = 0, sig = '', fails = 0; const model = readJson(path.join(root, 'data/train/model.json'));
  while (Date.now() - t0 < MAX_RUN) {
    let wait = 15 * MIN;
    try {
      const now = Date.now(); if (now - baseAt > 50 * MIN) { base = await freshBase(root, base); baseAt = now; } const prev = readJson(at('live.json')), r = await reading({ base, prev, prevWeek: (wk) => readJson(at(`weeks/${wk}.json`)), model, now });
      if (r.none) { console.log('no games on the schedule; stopping'); break; } const s = JSON.stringify([r.live.games, r.live.inj, r.live.wk]);
      if (s !== sig || now - saved > HEARTBEAT) { writeJson(at('live.json'), r.live); if (Object.keys(r.week.games).length) writeJson(at(`weeks/${r.week.wk}.json`), r.week); git('add', '-A'); if (git('status', '--porcelain').trim()) { git('commit', '-q', '-m', `NFL lines ${r.live.at}`); push(git, branch, r.live.at); } sig = s; saved = now; }
      fails = 0; const gap = r.next - now; console.log(`${r.live.at} week ${r.live.wk}: ${r.live.games.length} games (${r.pre} to come), ${r.plays} plays, ${r.live.inj.length} injuries, Kalshi ${r.quotes ?? 'failed'} quotes on ${r.matched} player stats, next kickoff in ${(gap / H).toFixed(1)} h`);
      if (!(gap < AHEAD)) { console.log('next game is more than 12 hours away; one reading is enough'); break; } wait = gap < 3 * H ? 5 * MIN : 15 * MIN;
    } catch (e) { fails++; console.log('failed:', e.stack || e.message); wait = (fails < 4 ? 2 : 5) * MIN; }   // an outage passes; giving up would leave nobody watching
    if (process.env.ONCE) break; const v = otherVersion(root); if (v) { console.log(`version ${v} is out; the next run carries on with it`); break; } await sleep(Math.min(wait, Math.max(0, MAX_RUN - (Date.now() - t0)) + 1000));
  }
  if (fails >= 6) throw new Error(`the last ${fails} readings failed`);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1); });
void etDay; void fs;
