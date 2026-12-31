// Loading and refreshing. The heavy work is done by jobs on GitHub; if one of them is late, the site reads the free pages itself.
import { SITE, calledOff, nextWeek, oddsUrl, parseInjuries, parseLines, parseScoreboard, parseSummary, weekUrl } from '../../engine/core/espn.mjs';
import { B, statOf } from '../../engine/core/box.mjs';
import { L, attach, logStat } from '../../engine/core/base.mjs';
import { buildLive, pickWeek, started } from '../../engine/core/feed.mjs';
import { buildSlate } from '../../engine/core/slate.mjs';
import { kalshiAt } from '../../engine/core/price.mjs';
import { readWeather, weatherUrl } from '../../engine/core/weather.mjs';
import { etDay } from '../../engine/core/util.mjs';
import { TEAMS } from '../../engine/core/teams.mjs';
import { S, VERSION, ping, set } from './store.js';
import { save } from './user.js';
import { readNovig } from './novig.js';

const REPO = 'mekwestic-arch/ironclad-quant', RAW = `https://raw.githubusercontent.com/${REPO}/nfl-live/`, PAGES = 'https://mekwestic-arch.github.io/ironclad-quant/nfl/', MIN = 60e3, H = 60 * MIN;
const web = /^https?:$/.test(location.protocol), HERE = web ? new URL(/\/classic\//.test(location.pathname) ? '../' : './', location.href).href : PAGES;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
export async function getJson(url, { tries = 2, timeout = 15000, headers } = {}) {
  let last; for (let i = 0; i < tries; i++) { if (i) await sleep(500 * i); const c = new AbortController(), t = setTimeout(() => c.abort(), timeout); try { const r = await fetch(url, { signal: c.signal, cache: 'no-cache', headers }); if (r.ok) return await r.json(); last = r.status; if (r.status === 404) break; } catch (e) { last = e.message; } finally { clearTimeout(t); } }
  throw new Error(`${last} ${url}`);
}
// GitHub serves the same files from two addresses. The second is asked only if the first fails or stalls.
const RAW_MAIN = `https://raw.githubusercontent.com/${REPO}/main/nfl/data/site/`, LIVE_2 = `https://api.github.com/repos/${REPO}/contents/live.json?ref=nfl-live`;
async function either(first, second, ok, wait) {
  const good = (p) => p.then(v => { if (!ok(v)) throw new Error('unreadable file'); return v; }), a = good(first()); let asked = false;
  const b = new Promise((yes, no) => { const go = () => { if (asked) return; asked = true; clearTimeout(t); good(second()).then(yes, no); }, t = setTimeout(go, wait); a.then(() => clearTimeout(t), go); });
  try { return await Promise.any([a, b]); } catch (e) { throw e.errors?.[0] || e; }
}
const file = (f, every = 60) => `${HERE}data/site/${f}.json?t=${Math.floor(Date.now() / (every * MIN))}`;
const getFile = (f, ok = Boolean) => either(() => getJson(file(f)), () => getJson(`${RAW_MAIN}${f}.json`), ok, 9000);
const getLive = () => either(() => getJson(`${RAW}live.json?t=${Math.floor(Date.now() / MIN)}`), () => getJson(LIVE_2, { tries: 1, headers: { Accept: 'application/vnd.github.raw+json' } }), okLive, 2500);
// The last good copy of each file, so the site opens instantly and still opens with a bad connection.
const CACHE = 'ironclad-nfl4';
async function keep(name, value) { try { const c = await caches.open(CACHE); await c.put(new Request(`https://ironclad.local/nfl/${name}`), new Response(JSON.stringify(value))); } catch { /* optional */ } }
async function kept(name) { try { const c = await caches.open(CACHE), r = await c.match(`https://ironclad.local/nfl/${name}`); return r ? await r.json() : null; } catch { return null; } }
const okBase = (b) => b && b.players && b.teams && Object.keys(b.teams).length === 32, okLive = (l) => l && l.v === 4 && Array.isArray(l.games) && l.wk;

// When the DraftKings lines of the games still to come were really read (the file can be newer than the lines in it).
export const linesAt = () => { const l = S.live, a = (l?.games || []).filter(g => !g.lock && Date.parse(g.start) > Date.now() && (g.main || []).length && g.linesAt).map(g => g.linesAt).sort(); return a[0] || l?.at; };
export const minutesOld = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? Math.max(0, (Date.now() - t) / MIN) : Infinity; };
const nextStart = () => Math.min(Infinity, ...(S.live?.games || []).map(g => Date.parse(g.start)).filter(t => t > Date.now()));
export function rebuild() {
  if (!okBase(S.base) || !okLive(S.live)) return; const now = Date.now(), near = nextStart() - now < 12 * H, old = near ? 45 * MIN : 3 * H;
  const live = { ...S.live, games: S.live.games.map(g => (!g.lock && !started({ state: 'pre', ...g }, now) && g.kalAt && now - Date.parse(g.kalAt) > old ? { ...g, kal: {} } : g)) };   // an old Kalshi price is worse than none
  S.slate = buildSlate(S.base, live); S.note = ''; if (S.view.game && !S.slate.games.some(g => g.id === S.view.game)) S.view = { ...S.view, game: null }; ping();
}
// ESPN directly: schedule, DraftKings lines, injuries; and the wind. Same code as the GitHub job. Kalshi can't be read from a web page.
async function selfRefresh() {
  const now = Date.now(), cur = parseScoreboard(await getJson(`${SITE}/scoreboard`, { tries: 3 })), wk0 = cur[0]?.wk; if (!wk0) return null; const boards = { [wk0]: cur }, nx = nextWeek(wk0); if (nx) try { boards[nx] = parseScoreboard(await getJson(weekUrl(nx))); } catch { /* the current week is enough */ }
  const wk = pickWeek(boards, now); if (!wk) return null; const pre = boards[wk].filter(g => !g.off && TEAMS[g.home] && TEAMS[g.away] && !started(g, now)), props = {}, q = [...pre];
  await Promise.all(Array.from({ length: 4 }, async () => { while (q.length) { const g = q.shift(); try { const items = []; let p = 1, n = 1; do { const j = await getJson(oddsUrl(g.id, p), { tries: 3 }); items.push(...(j.items || [])); n = j.pageCount || 1; p++; } while (p <= n && p < 6); props[g.id] = parseLines(items); } catch { /* keep the older lines */ } } }));
  let injuries = null, wx = {}; try { injuries = parseInjuries(await getJson(`${SITE}/injuries`, { tries: 3 })); } catch { /* keep */ } const wet = pre.filter(g => !g.indoor && !g.neutral); if (wet.length && minutesOld(S.live?.wxAt) > 180) try { wx = readWeather(await getJson(weatherUrl(wet.map(g => g.home)), { tries: 1 }), wet); } catch { /* keep */ }
  return { ...buildLive({ base: S.base, boards, props, injuries: injuries?.length ? injuries : null, kal: null, wx, prev: S.live, now }), slips: S.live?.wk === wk ? S.live.slips : {}, picks: S.live?.wk === wk ? S.live.picks : undefined, sched: S.live?.sched, self: true };
}
let loading = null;
export function refresh(force = false) { if (loading) return loading; set({ busy: true }); loading = doRefresh(force).finally(() => { loading = null; set({ busy: false, now: Date.now() }); }); return loading; }
const direct = (force = false) => readNovig(force).then(got => { if (got) ping(); });
async function doRefresh(force) {
  if (force) direct(true);
  let got = null, err = null; try { got = await getLive(); } catch (e) { err = e; }
  const cur = S.live, better = got && (!cur || got.wk > cur.wk || (got.wk === cur.wk && got.at >= cur.at)); if (better) S.live = got;
  const l = S.live, gap = nextStart() - Date.now(), over = l && l.games.every(g => Date.parse(g.start) < Date.now() - 5 * H), age = minutesOld(l?.at);   // the job reads every 5 to 15 minutes near games and about once an hour otherwise
  if (!l || age > (force ? 6 : gap < 4 * H ? 40 : gap < 12 * H ? 80 : 240) || (over && age > 60)) { try { const mine = await selfRefresh(); if (mine && okLive(mine) && (!S.live || mine.wk >= S.live.wk)) S.live = mine; } catch (e) { err = e; } }
  if (S.live) { rebuild(); keep('live', S.live); } set({ phase: S.slate ? 'ok' : okBase(S.base) ? (S.live ? 'ok' : 'nolive') : 'error', note: S.slate ? '' : String(err?.message || '') });
}
async function loadBase() {
  try { const b = await getFile('base', okBase); if (okBase(b) && (!S.base || b.at >= S.base.at)) { keep('base', b); S.base = attach(b); S.baseLoaded = Date.now(); rebuild(); } } catch (e) { if (!S.base) throw e; }
}
export async function boot() {
  const [b, l] = await Promise.all([kept('base'), kept('live')]); if (okBase(b) && minutesOld(b.at) < 9 * 1440) { S.base = attach(b); if (okLive(l) && minutesOld(l.at) < 3 * 1440) { S.live = l; rebuild(); set({ phase: 'ok' }); } }
  try { await loadBase(); } catch { set({ phase: 'error', note: "The site's data didn't load. Check your connection and try again." }); return; }
  await refresh(); direct(); lazy('record'); tick(); setInterval(tick, 20e3); document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); checkVersion(); } });
}
const lazyBusy = {};
export async function lazy(name) { if (S[name] || lazyBusy[name]) return S[name]; lazyBusy[name] = true; const old = await kept(name); if (old && !S[name]) set({ [name]: old }); try { const j = await getFile(name); set({ [name]: j }); keep(name, j); } catch { /* the page says so */ } lazyBusy[name] = false; return S[name]; }

// ---------------------------------------------------------------- the clock: what needs refreshing right now
let lastLive = Date.now(), lastScores = 0, lastGrade = 0, lastVersion = Date.now();
const begun = () => (S.live?.games || []).filter(g => Date.parse(g.start) <= Date.now() + MIN); export const running = () => begun().filter(g => S.scores.get(g.id)?.state !== 'post');
function tick() {
  if (document.hidden) return; const now = Date.now(); set({ now });
  if (now - (S.baseLoaded || 0) > 60 * MIN) { S.baseLoaded = now; loadBase().catch(() => {}); if (S.record) { S.record = null; lazy('record'); } }
  if (now - lastLive > (nextStart() - now < 12 * H || running().length ? 150e3 : 10 * MIN)) { lastLive = now; refresh(); direct(); }
  if (running().length && now - lastScores > 38e3) { lastScores = now; pollScores(); }
  if (now - lastGrade > 5 * MIN) { lastGrade = now; settle(); }
  if (now - lastVersion > 30 * MIN) checkVersion();
}
export async function update() { try { await fetch(`${location.pathname}`, { cache: 'reload' }); } catch { /* reload anyway */ } location.reload(); }
async function checkVersion() { if (!web || Date.now() - lastVersion < 10 * MIN) return; lastVersion = Date.now(); try { const v = await getJson(`${HERE}app.json?t=${Date.now()}`); if (v?.v && v.v !== VERSION) set({ newVersion: v.v }); } catch { /* later */ } }

// ---------------------------------------------------------------- scores and live stat lines
export async function pollScores(all = false) {
  const wk = S.live?.wk; if (!wk) return; try { parseScoreboard(await getJson(weekUrl(wk))).forEach(g => S.scores.set(g.id, { state: g.done ? 'post' : g.state, period: g.period, clock: g.clock, score: g.score, detail: g.detail, wp: g.wp, sit: g.sit })); ping(); } catch { return; }
  const wait = all ? () => 0 : howOften(), run = S.live.games.filter(g => { const s = S.scores.get(g.id), b = S.boxes.get(g.id), w = wait(g.id); return s && Number.isFinite(w) && (s.state === 'in' ? Date.now() - (b?.at || 0) > w : s.state === 'post' && !b?.done); });
  await Promise.all(run.slice(0, 12).map(g => loadBox(g.id))); settle();
}
// Box scores are the heavy part (about 70 KB each), so only the games you're looking at, and your own slips first.
function howOften() {
  const u = S.user || {}, mine = new Set([...(u.slips || []).filter(s => !s.done).flatMap(s => s.legs), ...(u.draft || [])].map(l => l.gid)), seen = new Set(), l = S.slate?._lists, v = S.view;
  if (S.tab === 'week' && l) ({ matchups: l.mt, likely: l.lk, td: l.td }[v.list] || []).forEach(p => seen.add(p.gid)); if (v.game) seen.add(v.game); const at = S.sheet?.k === 'p' && S.slate?.players.get(+String(S.sheet.id).split('.')[0]); if (at) seen.add(at.gid);
  return (id) => (mine.has(id) ? 36e3 : seen.has(id) ? 70e3 : S.tab === 'slips' ? 120e3 : Infinity);
}
// Opening a tab, a game or a player that shows live numbers asks for them at once instead of waiting for the next round.
const asked = new Map();
export function lookNow() { const l = begun(); if (!l.length) return; const wait = howOften(), now = Date.now(); l.filter(g => Number.isFinite(wait(g.id)) && !S.boxes.has(g.id) && now - (asked.get(g.id) || 0) > 15e3).slice(0, 12).forEach(g => { asked.set(g.id, now); loadBox(g.id); }); }
export async function loadBox(gid) {
  try { const s = parseSummary(await getJson(`${SITE}/summary?event=${gid}`, { timeout: 20000 })); if (!s) return null; const box = { at: Date.now(), done: s.done, state: s.state, detail: s.detail, home: s.home, away: s.away, score: s.score, wp: s.wp, by: new Map(s.box.map(r => [r[B.pid], r])) }; S.boxes.set(gid, box); ping(); return box; } catch { return null; }
}
// What he has so far. ESPN lists a player only once he has done something, so nobody listed simply means zero.
export const liveStat = (gid, pid, s) => { const b = S.boxes.get(gid); if (!b) return null; const r = b.by.get(pid); return { v: r ? statOf(r, s) : 0, seen: !!r }; };

// ---------------------------------------------------------------- settling what you saved
// Listed in the final box score: done. Not listed: he had none, or he never played. The nightly file knows which, because it has the
// number of snaps, so those wait until the morning.
export function verdictOf(l, box, base) {
  const r = box?.done ? box.by.get(l.pid) : null; if (r) return { v: statOf(r, l.s) }; if (!base || base.done?.[l.gid] !== 1) return calledOff(box, l.start, Date.now()) ? { void: true } : null; const row = base.players[l.pid]?.log.find(x => x[L.gid] === l.gid); return row ? { v: logStat(row, l.s) } : { void: true };
}
let settling = false;
export async function settle() {
  const u = S.user; if (!u || settling) return; const now = Date.now(), due = (x) => x.start && now - Date.parse(x.start) > 2.6 * H && x.gid && x.pid, items = [...u.slips.filter(s => !s.done && !s.old).flatMap(s => s.legs.filter(l => l.hit == null && !l.void && due(l))), ...u.reads.filter(r => r.hit == null && !r.void && due(r)), ...u.checks.filter(r => r.hit == null && !r.void && due(r))];
  const gids = [...new Set(items.map(l => l.gid))].slice(0, 16); if (!gids.length && !needClose(u).length) return; settling = true; let hit = false;
  try {
    for (const gid of gids) {
      let b = S.boxes.get(gid); if (!b?.done && S.base?.done?.[gid] !== 1) b = await loadBox(gid);
      items.filter(l => l.gid === gid).forEach(l => { const r = verdictOf(l, b, S.base); if (!r) return; hit = true; if (r.void) { l.void = true; return; } l.v = r.v; l.hit = l.side === 'U' ? l.v < l.k : l.v >= l.k; });
    }
    for (const wk of [...new Set(needClose(u).map(r => r.wk))].slice(0, 2)) { let n = null; try { n = await getJson(`${RAW}weeks/${wk}.json`); } catch { /* maybe tomorrow */ } needClose(u).filter(r => r.wk === wk).forEach(r => { r.tried = (r.tried || 0) + 1; const q = kalshiAt(n?.games?.[r.gid]?.kal?.[`${r.pid}|${r.s}`], r.k, r.s); if (q) r.close = +q.p.toFixed(4); hit = true; }); }
    u.slips.forEach(s => { if (s.done) return; const l = s.legs; if (l.every(x => x.hit != null || x.void)) { const real = l.filter(x => !x.void); s.done = true; s.hit = real.length ? real.every(x => x.hit) : null; hit = true; } else if (s.hit == null && l.some(x => x.hit === false)) { s.hit = false; hit = true; } });
    if (hit) { const c = S.user; save({ slips: [...c.slips], reads: [...c.reads], checks: [...c.checks] }); }   // the lists as they are now: you may have added something while the scores loaded
  } finally { settling = false; }
}
const needClose = (u) => [...u.reads, ...u.checks].filter(r => !r.old && r.wk && r.close == null && (r.tried || 0) < 4 && Date.now() - Date.parse(r.start) > 10 * MIN);
void etDay;
