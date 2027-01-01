// Runs on GitHub through the day. Every 5 to 15 minutes: which games are on, DraftKings' lines (free, through ESPN), Kalshi's prices
// (public, no key), who is out. Saves to the kalshi-live branch (which never rebuilds the website):
//   live.json           everything the new site needs for tonight
//   nights/{date}.json  the site's own picks, frozen at each game's tip
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { SITE, isOut, isQuestionable, parseInjuries, parseProps, parseScoreboard } from '../core/espn.mjs';
import { addDays, etDay, seasonOf } from '../core/util.mjs';
import { TEAMS } from '../core/teams.mjs';
import { buildLive, kalshiCode, pickDay, started } from '../core/feed.mjs';
import { buildSlate } from '../core/slate.mjs';
import { savedPicks, savedSlips, updateNight } from '../core/night.mjs';
import { trainedNumbers } from '../core/trained.mjs';
import { bookOf, gameMinutes, lastSeason, usable } from '../core/minutes.mjs';
import { buildSeason } from '../core/season.mjs';
import { fetchProps } from './fetch_season.mjs';
import { getJson, listDays, otherVersion, pool, readJson, sleep, writeJson } from './net.mjs';
import { NOVIG_STAT, NOVIG_URL } from '../core/novig.mjs';
import { SERIES, UNOPENED, buildDoc } from '../../scripts/kalshi_live.mjs';

const KAPI = 'https://external-api.kalshi.com/trade-api/v2', MIN = 60e3, H = 3600e3, MAX_RUN = +(process.env.MAX_RUN_MIN || 335) * MIN, HEARTBEAT = 14 * MIN, AHEAD = 14 * H;
export async function kalshiMarkets(get = getJson) { const all = []; for (const t of Object.keys(SERIES)) { let cur = ''; for (let p = 0; p < 15; p++) { const j = await get(`${KAPI}/markets?series_ticker=${t}&status=open&limit=1000${cur ? `&cursor=${encodeURIComponent(cur)}` : ''}`, UNOPENED.has(t) ? { optional: true, tries: 2 } : {}); if (!j) break; all.push(...(j.markets || [])); cur = j.cursor; if (!cur) break; } } return all; }
// Novig's public list (no key). A page holds up to 5,000 markets; one call a page, a few calls every 5 to 15 minutes.
export async function novigMarkets(now, get = getJson) { const all = []; let cur = ''; for (let p = 0; p < 8; p++) { const j = await get(`${NOVIG_URL}?league=NBA&eventStatus=OPEN_PREGAME&marketType=${Object.keys(NOVIG_STAT).join(',')}&startsBefore=${now + 40 * H}&limit=5000${cur ? `&after=${encodeURIComponent(cur)}` : ''}`, { tries: 2 }); all.push(...(j.items || [])); cur = j.next; if (!cur) break; } return all; }
export async function schedule(now, days = 4) { const t = etDay(now), keys = [addDays(t, -1), ...Array.from({ length: days }, (_, i) => addDays(t, i))], out = {}; await pool(keys, 5, async (d) => { out[d] = parseScoreboard(await getJson(`${SITE}/scoreboard?dates=${d}`)); }); return out; }

// The trained version's numbers for every line, next to the formula's. It runs in the background: if anything goes wrong here, the rest still saves.
export function addTrained(model, base, live, log = console.log) {
  const slate = buildSlate(base, live); if (!model) return slate; try {
    const all = trainedNumbers(model, base, slate), by = {}; slate.plays.forEach(p => { const v = all[`${p.pid}|${p.s}`]; if (v != null) (by[p.gid] = by[p.gid] || {})[`${p.pid}|${p.s}`] = v; });
    live.games.forEach(g => { if (g.lock) return; if (by[g.id]) g.tr = by[g.id]; else delete g.tr; }); return buildSlate(base, live);
  } catch (e) { log('  note: trained numbers', e.message); live.games.forEach(g => { if (!g.lock) delete g.tr; }); return buildSlate(base, live); }
}
// Predicted minutes for everybody on both teams of every game still to come. In the background too: if it fails, the rest still saves.
export function addMinutes(kit, base, live, log = console.log) {
  if (!kit) return; try {
    const rosters = {}, team = (pid, t) => base.players[pid]?.t || t; Object.entries(base.players).forEach(([pid, p]) => { (rosters[p.t] = rosters[p.t] || []).push(+pid); });
    const outs = {}, maybe = []; live.inj.forEach(x => { if (isOut(x.status)) (outs[team(x.pid, x.team)] = outs[team(x.pid, x.team)] || []).push(x.pid); else if (isQuestionable(x.status)) maybe.push(x.pid); });
    live.games.forEach(g => { if (g.lock) return; const r = gameMinutes(kit.model, kit.book, g, live.day, rosters, outs, maybe); if (Object.keys(r.p).length) g.mn = r; else delete g.mn; });
  } catch (e) { log('  note: minutes', e.message); live.games.forEach(g => { if (!g.lock) delete g.mn; }); }
}
// The season so far, for the minutes: the files that came with this run, plus the days the nightly job has saved since.
export async function minutesKit(root, now, { get = getJson, log = console.log } = {}) {
  const model = readJson(path.join(root, 'data/train/minutes.json')); if (!usable(model)) return null; const year = seasonOf(etDay(now)), dir = path.join(root, 'data/season', String(year)), repo = process.env.GITHUB_REPOSITORY, have = listDays(dir);
  try { if (repo) for (let d = have.at(-1) || addDays(etDay(now), -3), n = 0; d < etDay(now) && n < 12; d = addDays(d, 1), n++) { const j = await get(`https://raw.githubusercontent.com/${repo}/main/data/season/${year}/${d}.json?t=${Math.floor(now / (10 * MIN))}`, { optional: true, tries: 2 }); if (j?.games?.length) writeJson(path.join(dir, `${d}.json`), j); } } catch (e) { log('  note: newer days', e.message); }
  const read = (y) => listDays(path.join(root, 'data/season', String(y))).map(d => readJson(path.join(root, 'data/season', String(y), `${d}.json`))), before = read(year - 1), S = buildSeason(read(year)); return { model, book: bookOf(S, null, before.length ? lastSeason(bookOf(buildSeason(before))) : model.last), through: S.through };
}
// prevNight: the night as saved so far, or a function that reads it for a given day.
export async function reading({ base, prev, prevNight, model = null, kit = null, now = Date.now(), log = console.log }) {
  const boards = await schedule(now), day = pickDay(boards, now), last = prev?.games?.length ? Math.max(...prev.games.map(g => Date.parse(g.start))) : 0;
  if (prev?.day && boards[prev.day] && !boards[prev.day].length && now - last < 5 * H) throw new Error(`ESPN shows no games on ${prev.day}, which had ${prev.games.length}; trying again`);   // one empty answer must not end the night
  if (!day) return { none: true }; const saved = typeof prevNight === 'function' ? prevNight(day) : prevNight;
  const list = boards[day].filter(g => !g.off && TEAMS[g.home] && TEAMS[g.away]), pre = list.filter(g => !started(g, now)), warn = [];
  const props = {}; await pool(pre, 4, async (g) => { const items = await fetchProps(g.id); if (items) props[g.id] = parseProps(items); else warn.push(`no props page ${g.id}`); });
  const injuries = parseInjuries(await getJson(`${SITE}/injuries`, { optional: true }) || { injuries: null }), markets = await kalshiMarkets().catch(e => { warn.push(`kalshi ${e.message}`); return null; });
  const novig = await novigMarkets(now).catch(e => { warn.push(`novig ${e.message}`); return null; });   // if Novig is down, everything else still saves
  const soon = Object.entries(boards).flatMap(([d, gs]) => gs.filter(g => !started(g, now) && Date.parse(g.start) - now < 30 * H && TEAMS[g.home] && TEAMS[g.away]).map(g => ({ code: kalshiCode(d, g.away, g.home), start: g.start }))), kal = markets ? buildDoc(markets, soon, now) : null;
  const live = buildLive({ base, boards, props, injuries: injuries.length ? injuries : null, kal: kal?.games || null, kalAt: kal?.at || null, nov: novig, prev, now }); addMinutes(kit, base, live, log); const slate = addTrained(model, base, live, log), night = updateNight(saved, slate, now, base.use), next = Math.min(Infinity, ...Object.values(boards).flat().filter(g => !started(g, now) && !g.off).map(g => Date.parse(g.start)));
  const begun = live.games.filter(g => g.lock); live.picks = savedPicks(night, begun); live.slips = savedSlips(night, begun); if (Object.keys(night.early || {}).length) live.early = night.early; else delete live.early; if (night.mix) live.mix = night.mix; else delete live.mix; if (night.surest) live.surest = night.surest; else delete live.surest; if (night.unders) live.unders = night.unders; else delete live.unders; if (night.hold) live.hold = night.hold; else delete live.hold;   // from tip-off on, the site shows the picks and slips as they were saved
  live.sched = Object.entries(boards).flatMap(([d, gs]) => gs.filter(g => d > live.day && TEAMS[g.home] && TEAMS[g.away]).map(g => [d, g.start, g.away, g.home]));
  warn.forEach(w => log('  note:', w)); return { live, night, kal, next, plays: slate.plays.length, pre: pre.length };
}
async function freshBase(root, have) {                       // the nightly job may finish while this one is running
  const repo = process.env.GITHUB_REPOSITORY; if (!repo) return have || readJson(path.join(root, 'data/site/base.json'));
  const j = await getJson(`https://raw.githubusercontent.com/${repo}/main/data/site/base.json?t=${Math.floor(Date.now() / (10 * MIN))}`, { optional: true, tries: 2 }); return j?.players ? j : have || readJson(path.join(root, 'data/site/base.json'));
}
// Somebody else may have written to the branch since we last looked: put our files on top of theirs and try once more.
export function push(git, branch, at) { try { git('push', '-q', 'origin', `HEAD:${branch}`); } catch { git('fetch', '-q', '--depth=1', 'origin', branch); git('reset', '-q', '--soft', 'FETCH_HEAD'); git('commit', '-q', '--allow-empty', '-m', `Tonight's lines ${at}`); git('push', '-q', 'origin', `HEAD:${branch}`); } }
async function main() {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), dir = path.resolve(process.env.LIVE_DIR || 'live'), at = (f) => path.join(dir, f), git = (...a) => execFileSync('git', a, { cwd: dir, stdio: ['ignore', 'pipe', 'inherit'] }).toString(), t0 = Date.now(), branch = process.env.LIVE_BRANCH || 'kalshi-live';
  let base = null, kit = null, baseAt = 0, saved = 0, sig = '', fails = 0; const model = readJson(path.join(root, 'data/train/model.json'));
  while (Date.now() - t0 < MAX_RUN) {
    let wait = 15 * MIN;
    try {
      const now = Date.now(); if (now - baseAt > 50 * MIN) { base = await freshBase(root, base); kit = await minutesKit(root, now).catch(e => { console.log('  note: minutes', e.message); return kit; }); baseAt = now; }
      const prev = readJson(at('live.json')), r = await reading({ base, prev, prevNight: (day) => readJson(at(`nights/${day}.json`)), model, kit, now });
      if (r.none) { console.log('no games in the next few days; stopping'); break; }
      const s = JSON.stringify([r.live.games, r.live.inj, r.live.day]);
      if (s !== sig || now - saved > HEARTBEAT) {
        writeJson(at('live.json'), r.live); if (Object.keys(r.night.games).length) writeJson(at(`nights/${r.night.d}.json`), r.night); fs.rmSync(at('now.json'), { force: true });   // the retired classic site read that one
        const old = fs.existsSync(at('nights')) ? fs.readdirSync(at('nights')).filter(f => f < `${addDays(r.live.day, -40)}.json`) : []; old.forEach(f => fs.rmSync(at(`nights/${f}`)));
        git('add', '-A'); if (git('status', '--porcelain').trim()) { git('commit', '-q', '-m', `Tonight's lines ${r.live.at}`); push(git, branch, r.live.at); } sig = s; saved = now;
      }
      fails = 0; const gap = r.next - now; console.log(`${r.live.at} ${r.live.day}: ${r.live.games.length} games (${r.pre} to come), ${r.plays} lines, ${r.live.inj.length} injuries, minutes for ${r.live.games.reduce((a, g) => a + Object.keys(g.mn?.p || {}).length, 0)}${kit ? ` (games through ${kit.through})` : ''}, Novig ${r.live.games.reduce((a, g) => a + Object.values(g.nov || {}).reduce((b, x) => b + x.length, 0), 0)}, Kalshi ${r.kal ? Object.values(r.kal.games).reduce((a, g) => a + Object.keys(g.q).length, 0) : 'failed'}, next tip in ${(gap / H).toFixed(1)} h`);
      if (!(gap < AHEAD)) { console.log('next game is more than 14 hours away; one reading is enough'); break; }
      wait = gap < 3 * H ? 5 * MIN : 15 * MIN;
    } catch (e) { fails++; console.log('failed:', e.message); wait = (fails < 4 ? 2 : 5) * MIN; }   // an outage passes; giving up would leave nobody watching
    if (process.env.ONCE) break; const v = otherVersion(root); if (v) { console.log(`version ${v} is out; the next run carries on with it`); break; } await sleep(Math.min(wait, Math.max(0, MAX_RUN - (Date.now() - t0)) + 1000));
  }
  if (fails >= 6) throw new Error(`the last ${fails} readings failed`);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1); });
