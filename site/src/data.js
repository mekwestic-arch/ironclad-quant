// Loading and refreshing. The heavy work is done by jobs on GitHub; if one of them is late, the site reads the free ESPN pages itself.
import { SITE, calledOff, oddsUrl, parseInjuries, parseProps, parseScoreboard, parseSummary, statOf, B } from '../../engine/core/espn.mjs';
import { buildLive, carry, pickDay, started } from '../../engine/core/feed.mjs';
import { savedPicks, savedSlips } from '../../engine/core/night.mjs';
import { buildSlate } from '../../engine/core/slate.mjs';
import { kalshiAt } from '../../engine/core/price.mjs';
import { addDays, etDay } from '../../engine/core/util.mjs';
import { TEAMS } from '../../engine/core/teams.mjs';
import { S, VERSION, ping, set } from './store.js';
import { save } from './user.js';
import { loadPaper, readNovig, refreshPaper } from './paper.js';

const REPO = 'mekwestic-arch/ironclad-quant', RAW = `https://raw.githubusercontent.com/${REPO}/kalshi-live/`, PAGES = 'https://mekwestic-arch.github.io/ironclad-quant/', MIN = 60e3;
const web = /^https?:$/.test(location.protocol), HERE = web ? new URL(/\/(next|classic)\//.test(location.pathname) ? '../' : './', location.href).href : PAGES;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
export async function getJson(url, { tries = 2, timeout = 15000, headers } = {}) {
  let last; for (let i = 0; i < tries; i++) { if (i) await sleep(500 * i); const c = new AbortController(), t = setTimeout(() => c.abort(), timeout); try { const r = await fetch(url, { signal: c.signal, cache: 'no-cache', headers }); if (r.ok) return await r.json(); last = r.status; if (r.status === 404) break; } catch (e) { last = e.message; } finally { clearTimeout(t); } }
  throw new Error(`${last} ${url}`);
}
// GitHub serves the same files from two addresses. The second is asked only if the first fails or stalls.
const RAW_MAIN = `https://raw.githubusercontent.com/${REPO}/main/data/site/`, LIVE_2 = `https://api.github.com/repos/${REPO}/contents/live.json?ref=kalshi-live`;
async function either(first, second, ok, wait) {
  const good = (p) => p.then(v => { if (!ok(v)) throw new Error('unreadable file'); return v; }), a = good(first()); let asked = false;
  const b = new Promise((yes, no) => { const go = () => { if (asked) return; asked = true; clearTimeout(t); good(second()).then(yes, no); }, t = setTimeout(go, wait); a.then(() => clearTimeout(t), go); });
  try { return await Promise.any([a, b]); } catch (e) { throw e.errors?.[0] || e; }
}
const getFile = (f, ok = Boolean) => either(() => getJson(file(f)), () => getJson(`${RAW_MAIN}${f}.json`), ok, 9000);
const getLive = () => either(() => getJson(`${RAW}live.json?t=${Math.floor(Date.now() / MIN)}`), () => getJson(LIVE_2, { tries: 1, headers: { Accept: 'application/vnd.github.raw+json' } }), okLive, 2500);
// The last good copy of each file, so the site opens instantly and still opens with a bad connection.
const CACHE = 'ironclad-v4';
async function keep(name, value) { try { const c = await caches.open(CACHE); await c.put(new Request(`https://ironclad.local/${name}`), new Response(JSON.stringify(value))); } catch { /* optional */ } }
async function kept(name) { try { const c = await caches.open(CACHE), r = await c.match(`https://ironclad.local/${name}`); return r ? await r.json() : null; } catch { return null; } }
const file = (f, every = 60) => `${HERE}data/site/${f}.json?t=${Math.floor(Date.now() / (every * MIN))}`;
const okBase = (b) => b && b.players && b.teams && Object.keys(b.teams).length === 30, okLive = (l) => l && l.v === 4 && Array.isArray(l.games) && l.day;

// When the DraftKings lines of the games still to come were really read (the file can be newer than the lines in it).
export const linesAt = () => { const l = S.live, a = (l?.games || []).filter(g => !g.lock && Date.parse(g.start) > Date.now() && (g.main || []).length && g.linesAt).map(g => g.linesAt).sort(); return a[0] || l?.at; };
// The same for Novig's prices as they are on the screen: from the job, or read by this browser since.
export const novigReadAt = () => (S.slate?.games || []).filter(g => !g.lock && Date.parse(g.start) > Date.now() && Object.keys(g.nov || {}).length).map(g => g.novAt).filter(Boolean).sort().at(-1);
export const minutesOld = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? Math.max(0, (Date.now() - t) / MIN) : Infinity; };
// Novig's prices come from the job, or from this browser when that is newer. An old one is worse than none.
function fresh(g, now) { const mine = S.novig?.by[g.id], t = Date.parse(g.novAt) || 0, m = Date.parse(S.novig?.at) || 0; if (mine && m > t && now - m < 45 * MIN) return { nov: mine, novAt: S.novig.at }; return now - t < 45 * MIN ? {} : { nov: {} }; }
export function rebuild() {
  if (!okBase(S.base) || !okLive(S.live)) return; const now = Date.now(); if (S.saved?.day !== S.live.day) S.saved = { day: S.live.day, by: {}, slips: {}, tries: {} }; Object.assign(S.saved.by, S.live.picks); Object.assign(S.saved.slips, S.live.slips);
  const live = { ...S.live, games: S.live.games.map(g => (!started({ state: 'pre', ...g }, now) && g.kalAt && now - Date.parse(g.kalAt) > 45 * MIN ? { ...g, kal: {} } : g)).map(g => ({ ...g, ...fresh(g, now) })) };   // an old Kalshi price is worse than none
  S.slate = buildSlate(S.base, live); S.note = ''; if (S.view.game && !S.slate.games.some(g => g.id === S.view.game)) S.view = { ...S.view, game: null }; ping();
}
// ESPN directly: schedule, DraftKings lines, injuries. Same code as the GitHub job.
async function selfRefresh() {
  const now = Date.now(), t = etDay(now), boards = {}; await Promise.all([-1, 0, 1, 2, 3].map(async n => { const d = addDays(t, n); boards[d] = parseScoreboard(await getJson(`${SITE}/scoreboard?dates=${d}`, { tries: 3 })); }));
  const day = pickDay(boards, now); if (!day) return null; const pre = boards[day].filter(g => !g.off && TEAMS[g.home] && TEAMS[g.away] && !started(g, now)), props = {}, q = [...pre];
  await Promise.all(Array.from({ length: 4 }, async () => { while (q.length) { const g = q.shift(); try { const items = []; let p = 1, n = 1; do { const j = await getJson(oddsUrl(g.id, p), { tries: 3 }); items.push(...(j.items || [])); n = j.pageCount || 1; p++; } while (p <= n && p < 6); props[g.id] = parseProps(items); } catch { /* keep the older lines */ } } }));
  let injuries = null; try { injuries = parseInjuries(await getJson(`${SITE}/injuries`, { tries: 3 })); } catch { /* keep */ }
  return carry(S.live, { ...buildLive({ base: S.base, boards, props, injuries: injuries?.length ? injuries : null, prev: S.live, now }), self: true });
}
// From tip-off on, a game keeps the picks that were saved for it. They come with the live file. If one is missing, the night's own file has it.
async function fillPicks() {
  const { day, by, tries } = S.saved || {}, on = (S.live?.day === day ? S.live.games : []).filter(g => started({ state: 'pre', ...g }, Date.now())), old = on.length && !S.live.slips && !Object.keys(S.saved.slips).length && (tries.slips || 0) < 4; if (old) tries.slips = (tries.slips || 0) + 1; const need = (S.live?.day === day ? S.live.games : []).filter(g => started({ state: 'pre', ...g }, Date.now()) && !by[g.id] && (tries[g.id] || 0) < 4); if (!need.length && !old) return; need.forEach(g => { tries[g.id] = (tries[g.id] || 0) + 1; });
  try { const night = await getJson(`${RAW}nights/${day}.json?t=${Math.floor(Date.now() / MIN)}`, { tries: 1 }), got = savedPicks(night, need), sl = savedSlips(night, on); if ((Object.keys(got).length || Object.keys(sl).length) && S.saved.day === day) { Object.assign(by, got); Object.assign(S.saved.slips, sl); rebuild(); } } catch { /* the lists stay as they are now */ }
}
let loading = null;
export function refresh(force = false) { if (loading) return loading; set({ busy: true }); loading = doRefresh(force).finally(() => { loading = null; set({ busy: false, now: Date.now() }); }); return loading; }
async function doRefresh(force) {
  let got = null, err = null; try { got = await getLive(); } catch (e) { err = e; }
  const cur = S.live, better = got && (!cur || got.day > cur.day || (got.day === cur.day && got.at >= cur.at)); if (better) S.live = got;
  const l = S.live, today = etDay(Date.now()), soon = l && l.games.some(g => { const t = Date.parse(g.start) - Date.now(); return t > 0 && t < 4 * 60 * MIN; }), over = l && l.games.every(g => Date.parse(g.start) < Date.now() - 3.2 * 60 * MIN), age = minutesOld(l?.at);
  if (!l || l.day < today || over || age > (force ? 6 : soon ? 40 : 100)) { try { const mine = await selfRefresh(); if (mine && okLive(mine) && (!S.live || mine.day >= S.live.day)) S.live = mine; } catch (e) { err = e; } }
  if (force) direct(true); if (S.live) { rebuild(); keep('live', S.live); fillPicks(); } set({ phase: S.slate ? 'ok' : okBase(S.base) ? (S.live ? 'ok' : 'nolive') : 'error', note: S.slate ? '' : String(err?.message || '') });
}
async function loadBase() {
  try { const b = await getFile('base', okBase); if (okBase(b) && (!S.base || b.at >= S.base.at)) { S.base = b; S.baseLoaded = Date.now(); keep('base', b); rebuild(); } } catch (e) { if (!S.base) throw e; }
}
export async function boot() {
  const [b, l] = await Promise.all([kept('base'), kept('live')]); if (okBase(b) && minutesOld(b.at) < 6 * 1440) { S.base = b; if (okLive(l) && l.day >= addDays(etDay(Date.now()), -1)) { S.live = l; rebuild(); set({ phase: 'ok' }); } }
  try { await loadBase(); } catch { set({ phase: 'error', note: "The site's data didn't load. Check your connection and try again." }); return; }
  await refresh(); loadPaper(); direct(); lazy('record'); tick(); setInterval(tick, 20e3); document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); checkVersion(); } });
}
const lazyBusy = {};
export async function lazy(name) { if (S[name] || lazyBusy[name]) return S[name]; lazyBusy[name] = true; const old = await kept(name); if (old && !S[name]) set({ [name]: old }); try { const j = await getFile(name); set({ [name]: j }); keep(name, j); } catch { /* the page says so */ } lazyBusy[name] = false; return S[name]; }

// ---------------------------------------------------------------- the clock: what needs refreshing right now
let lastLive = Date.now(), lastScores = 0, lastGrade = 0, lastVersion = Date.now();
const begun = () => (S.live?.games || []).filter(g => Date.parse(g.start) <= Date.now() + MIN), running = () => begun().filter(g => S.scores.get(g.id)?.state !== 'post');
// Opening a tab, a game or a player that shows live numbers asks for them at once instead of waiting for the next round.
const asked = new Map();
export function lookNow() { const l = begun(); if (!l.length) return; const need = lookedAt(), now = Date.now(); l.filter(g => need.has(g.id) && !S.boxes.has(g.id) && now - (asked.get(g.id) || 0) > 15e3).slice(0, 8).forEach(g => { asked.set(g.id, now); loadBox(g.id); }); }
function tick() {
  if (document.hidden) return; const now = Date.now(); set({ now });
  if (now - (S.baseLoaded || 0) > 60 * MIN) { S.baseLoaded = now; loadBase().catch(() => {}); if (S.record) { S.record = null; lazy('record'); } }
  if (now - lastLive > 150e3) { lastLive = now; refresh(); direct(); }
  if (running().length && now - lastScores > 38e3) { lastScores = now; pollScores(); }
  if (now - lastGrade > 5 * MIN) { lastGrade = now; settle(); }
  if (now - lastVersion > 30 * MIN) checkVersion();
}
const direct = (force = false) => readNovig(force).then(got => { if (got) rebuild(); });
export async function update() { try { await fetch(`${location.pathname}`, { cache: 'reload' }); } catch { /* reload anyway */ } location.reload(); }
async function checkVersion() { if (!web || Date.now() - lastVersion < 10 * MIN) return; lastVersion = Date.now(); try { const v = await getJson(`${HERE}app.json?t=${Date.now()}`); if (v?.v && v.v !== VERSION && !/\/next\//.test(location.pathname)) set({ newVersion: v.v }); } catch { /* later */ } }

// ---------------------------------------------------------------- scores and live stat lines
export async function pollScores(all = false) {
  const day = S.live?.day; if (!day) return; try { parseScoreboard(await getJson(`${SITE}/scoreboard?dates=${day}`)).forEach(g => S.scores.set(g.id, { state: g.done ? 'post' : g.state, period: g.period, clock: g.clock, score: g.score, detail: g.detail })); ping(); } catch { return; }
  const need = all ? new Set(S.live.games.map(g => g.id)) : lookedAt();
  const run = S.live.games.filter(g => { const s = S.scores.get(g.id); return need.has(g.id) && s && (s.state === 'in' ? Date.now() - (S.boxes.get(g.id)?.at || 0) > 55e3 || S.tab === 'slips' : s.state === 'post' && !S.boxes.get(g.id)?.done); });
  await Promise.all(run.slice(0, 8).map(g => loadBox(g.id))); settle();
}
// The games whose live numbers are on the screen, or on your slips
function lookedAt() {
  const need = new Set(), u = S.user || {}; (u.slips || []).filter(s => !s.done).forEach(s => s.legs.forEach(l => need.add(l.gid))); (u.draft || []).forEach(l => need.add(l.gid));
  if (S.tab === 'slips' || S.sheet) S.live.games.forEach(g => need.add(g.id)); else if (S.tab === 'tonight') { (S.slate?._lists ? [...S.slate._lists.mt, ...S.slate._lists.lk, ...S.slate._lists.sr, ...S.slate._lists.un] : []).forEach(p => need.add(p.gid)); if (S.view.game) need.add(S.view.game); }
  return need;
}
export async function loadBox(gid) {
  try { const s = parseSummary(await getJson(`${SITE}/summary?event=${gid}`, { timeout: 20000 })); if (!s) return null; const box = { at: Date.now(), done: s.done, state: s.state, start: s.start, detail: s.detail, home: s.home, away: s.away, score: s.score, by: new Map(s.box.map(r => [r[B.pid], r])), out: new Set(s.dnp.map(d => d[0])) }; S.boxes.set(gid, box); ping(); return box; } catch { return null; }
}
export const liveStat = (gid, pid, s) => { const r = S.boxes.get(gid)?.by.get(pid); return r ? { v: statOf(r, s), min: r[B.min], pf: r[B.pf], side: r[B.side] } : null; };

// ---------------------------------------------------------------- settling what you saved, from the final box score
let settling = false;
export async function settle() {
  const u = S.user; if (!u || settling) return; const now = Date.now(), due = (x) => x.start && now - Date.parse(x.start) > 1.9 * 3600e3 && x.gid && x.pid, items = [...u.slips.filter(s => !s.done && !s.old).flatMap(s => s.legs.filter(l => l.hit == null && !l.void && due(l))), ...u.reads.filter(r => r.hit == null && !r.void && due(r)), ...u.checks.filter(r => r.hit == null && !r.void && due(r)), ...u.paper.filter(b => b.state === 'filled' && b.hit == null && !b.void && due(b))];
  const gids = [...new Set(items.map(l => l.gid))].slice(0, 12); if (!gids.length && !needClose(u).length) return; settling = true; let hit = false;
  try {
    for (const gid of gids) {
      let b = S.boxes.get(gid); if (!b?.done) b = await loadBox(gid); if (!b) continue;
      items.filter(l => l.gid === gid).forEach(l => { if (!b.done) { if (calledOff(b, l.start, now)) { l.void = true; hit = true; } return; } const r = b.by.get(l.pid); hit = true; if (!r) { l.void = true; return; } l.v = statOf(r, l.s); l.hit = l.side === 'U' ? l.v < l.k : l.v >= l.k; });
    }
    for (const day of [...new Set(needClose(u).map(r => r.day))].slice(0, 3)) { let n = null; try { n = await getJson(`${RAW}nights/${day}.json`); } catch { /* maybe tomorrow */ } needClose(u).filter(r => r.day === day).forEach(r => { r.tried = (r.tried || 0) + 1; const q = kalshiAt(n?.games?.[r.gid]?.kal?.[`${r.pid}|${r.s}`], r.k, r.s); if (q) r.close = +q.p.toFixed(4); hit = true; }); }
    u.slips.forEach(s => { if (s.done) return; const L = s.legs; if (L.every(l => l.hit != null || l.void)) { const real = L.filter(l => !l.void); s.done = true; s.hit = real.length ? real.every(l => l.hit) : null; hit = true; } else if (s.hit == null && L.some(l => l.hit === false)) { s.hit = false; hit = true; } });
    if (hit) { const c = S.user; save({ slips: [...c.slips], reads: [...c.reads], checks: [...c.checks], paper: c.paper.map(b => ({ ...b })) }); refreshPaper(); }   // the lists as they are now: you may have added something while the scores loaded
  } finally { settling = false; }
}
const needClose = (u) => [...u.reads, ...u.checks].filter(r => !r.old && r.close == null && (r.tried || 0) < 4 && Date.now() - Date.parse(r.start) > 10 * MIN && ['PTS', 'REB', 'AST', '3PM', 'PRA'].includes(r.s));
