// Loading and refreshing. The heavy work is done by jobs on GitHub; if one of them is late, the site reads ESPN's free pages itself.
import { boardUrl, eventUrl, parseBoard } from '../../engine/core/espn.mjs';
import { SPAN, boardDays, buildLive, keyOf } from '../../engine/core/feed.mjs';
import { buildSlate } from '../../engine/core/slate.mjs';
import { allOn, place, returnOn, serveOn, yardstick } from '../../engine/core/matchup.mjs';
import { shardOf } from '../../engine/core/shards.mjs';
import { liveChance, matchWin, MU } from '../../engine/core/points.mjs';
import { SRV } from '../../engine/core/tuned.mjs';
import { SF, addDays } from '../../engine/core/util.mjs';
import { S, VERSION, ping, set } from './store.js';
import { save } from './user.js';

const REPO = 'mekwestic-arch/ironclad-quant', RAW = `https://raw.githubusercontent.com/${REPO}/tennis-live/`, PAGES = 'https://mekwestic-arch.github.io/ironclad-quant/tennis/', MIN = 60e3, H = 60 * MIN;
const web = /^https?:$/.test(location.protocol), HERE = web ? new URL('./', location.href).href : PAGES;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
export async function getJson(url, { tries = 2, timeout = 15000, headers } = {}) {
  let last; for (let i = 0; i < tries; i++) { if (i) await sleep(500 * i); const c = new AbortController(), t = setTimeout(() => c.abort(), timeout); try { const r = await fetch(url, { signal: c.signal, cache: 'no-cache', headers }); if (r.ok) return await r.json(); last = r.status; if (r.status === 404) break; } catch (e) { last = e.message; } finally { clearTimeout(t); } }
  throw new Error(`${last} ${url}`);
}
// GitHub serves the same files from two addresses. The second is asked only if the first fails or stalls.
const RAW_MAIN = `https://raw.githubusercontent.com/${REPO}/main/tennis/data/site/`, LIVE_2 = `https://api.github.com/repos/${REPO}/contents/live.json?ref=tennis-live`;
async function either(first, second, ok, wait) {
  const good = (p) => p.then(v => { if (!ok(v)) throw new Error('unreadable file'); return v; }), a = good(first()); let asked = false;
  const b = new Promise((yes, no) => { const go = () => { if (asked) return; asked = true; clearTimeout(t); good(second()).then(yes, no); }, t = setTimeout(go, wait); a.then(() => clearTimeout(t), go); });
  try { return await Promise.any([a, b]); } catch (e) { throw e.errors?.[0] || e; }
}
const file = (f, every = 60) => `${HERE}data/site/${f}.json?t=${Math.floor(Date.now() / (every * MIN))}`;
const getFile = (f, ok = Boolean) => either(() => getJson(file(f)), () => getJson(`${RAW_MAIN}${f}.json`), ok, 9000);
const getLive = () => either(() => getJson(`${RAW}live.json?t=${Math.floor(Date.now() / MIN)}`), () => getJson(LIVE_2, { tries: 1, headers: { Accept: 'application/vnd.github.raw+json' } }), okLive, 2500);
// The last good copy of each file, so the site opens instantly and still opens with a bad connection.
const CACHE = 'ironclad-tennis';
async function keep(name, value) { try { const c = await caches.open(CACHE); await c.put(new Request(`https://ironclad.local/tennis/${name}`), new Response(JSON.stringify(value))); } catch { /* optional */ } }
async function kept(name) { try { const c = await caches.open(CACHE), r = await c.match(`https://ironclad.local/tennis/${name}`); return r ? await r.json() : null; } catch { return null; } }
const okBase = (b) => b && b.v === 1 && b.players && b.eid && Object.keys(b.players).length > 500, okLive = (l) => l && l.v === 1 && Array.isArray(l.matches);

export const minutesOld = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? Math.max(0, (Date.now() - t) / MIN) : Infinity; };
// Where a match stands right now: the last score we read, or the live file when that is newer or knows the end
export const nowOf = (m) => { const n = S.scores.get(m.id); return n && m.state !== 'post' && n.at >= Date.parse(S.live?.at || 0) - MIN ? n : m; };
export const isOver = (m) => { const n = nowOf(m); return n.state === 'post' || !!n.off && n.off !== 'later' || m.win != null; };
export const isOn = (m) => !isOver(m) && (nowOf(m).state === 'in' || (m.id[0] === 'k' && !!m.lock));
export const isPre = (m) => !isOver(m) && !isOn(m);
export const winOf = (m) => { const n = nowOf(m); return n.off && n.off !== 'later' ? 0 : n.win ?? m.win ?? null; };
const nextStart = () => Math.min(Infinity, ...(S.live?.matches || []).filter(isPre).map(m => Date.parse(m.start)).filter(t => t > Date.now() - 2 * H));
export function rebuild() {
  if (!okBase(S.base) || !okLive(S.live)) return; const now = Date.now();
  const live = { ...S.live, matches: S.live.matches.map(m => { if (m.lock || !m.q || !m.qAt) return m; const gone = (now - Date.parse(m.qAt)) / MIN; return gone > (Date.parse(m.start) - now < 12 * H ? 100 : 420) ? { ...m, q: null } : m; }) };   // an old price is worse than none
  S.slate = buildSlate(S.base, live); S.note = ''; { const d = S.user?.draft || [], moved = d.map(l => { const s = sideFor(l); return s && s.id !== l.id ? { ...l, id: s.id, mid: s.m.id, i: s.i, start: s.m.start, d: s.m.d } : l; }); if (moved.some((l, i) => l !== d[i])) save({ draft: moved }); } if (S.view.ev && !S.slate.matches.some(m => m.ev === S.view.ev)) S.view = { ...S.view, ev: null }; ping();
}
// ESPN directly: schedule and results. Same code as the GitHub job. Kalshi can't be read from a web page.
async function selfRefresh() {
  const now = Date.now(), seen = new Map(); let ok = 0; await Promise.all(['atp', 'wta'].flatMap(t => boardDays(now).slice(0, 3).map(async d => { try { parseBoard(await getJson(boardUrl(t, d), { timeout: 20000 }), S.base.places, S.base.moved).forEach(m => seen.set(m.id, m)); ok++; } catch { /* the other pages may do */ } }))); if (!ok) throw new Error("ESPN didn't answer");
  return { ...buildLive({ base: S.base, boards: [...seen.values()], partial: true, prev: S.live, now }), slips: S.live?.slips, soon: S.live?.soon, self: true };
}
let loading = null;
export function refresh(force = false) { if (loading) return loading; set({ busy: true }); loading = doRefresh(force).finally(() => { loading = null; set({ busy: false, now: Date.now() }); }); return loading; }
async function doRefresh(force) {
  let got = null, err = null; try { got = await getLive(); } catch (e) { err = e; } if (got && (!S.live || got.at >= S.live.at)) S.live = got; const l = S.live, gap = nextStart() - Date.now(), age = minutesOld(l?.at);   // the job reads every 10 to 15 minutes while there is tennis, and about once an hour otherwise
  if (okBase(S.base) && (!l || age > (force ? 10 : gap < 12 * H || running().length ? 60 : 300))) { try { const mine = await selfRefresh(); if (okLive(mine)) S.live = mine; } catch (e) { err = err || e; } }
  if (S.live) { rebuild(); keep('live', S.live); } set({ phase: S.slate ? 'ok' : okBase(S.base) ? (S.live ? 'ok' : 'nolive') : 'error', note: S.slate ? '' : String(err?.message || '') });
}
async function loadBase() { try { const b = await getFile('base', okBase); if (!S.base || b.at >= S.base.at) { keep('base', b); S.base = b; S.baseLoaded = Date.now(); S.yards = null; rebuild(); } } catch (e) { if (!S.base) throw e; } }
export async function boot() {
  const [b, l] = await Promise.all([kept('base'), kept('live')]); if (okBase(b) && minutesOld(b.at) < 20 * 1440) { S.base = b; if (okLive(l) && minutesOld(l.at) < 2 * 1440) { S.live = l; rebuild(); set({ phase: 'ok' }); } }
  try { await loadBase(); } catch { set({ phase: 'error', note: "The site's data didn't load. Check your connection and try again." }); return; }
  await refresh(); lazy('record'); tick(); setInterval(tick, 20e3); document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); checkVersion(); } });
}
const lazyBusy = {};
export async function lazy(name) { if (S[name] || lazyBusy[name]) return S[name]; lazyBusy[name] = true; const old = name === 'lab' || name === 'lab2' ? null : await kept(name); if (old && !S[name]) set({ [name]: old }); try { const j = await getFile(name); set({ [name]: j }); if (name === 'record' || name === 'picks') keep(name, j); } catch { /* the page says so */ } lazyBusy[name] = false; return S[name]; }
// A player's last matches and past meetings live in one of 48 small files, read when somebody opens him: { l: [matches], h: { opponent: [won, lost] } }
const wants = {};
function shard(k) { const s = S.shards[k]; if (s) return s; const e = S.shards[k] = { busy: true }; wants[k] = getFile(`p/${k}`, j => j && typeof j === 'object').then(data => { S.shards[k] = { at: Date.now(), data }; ping(); return S.shards[k]; }, () => { S.shards[k] = { failed: true }; ping(); setTimeout(() => { delete S.shards[k]; }, 20e3); return S.shards[k]; }); return e; }
export function logOf(pid) { const s = shard(shardOf(pid)); return s.at ? s.data[pid]?.l || [] : s.failed ? undefined : null; }      // null: on its way, undefined: didn't load
export async function entryOf(pid) { const k = shardOf(pid), s = shard(k); if (s.at) return s.data[pid] || null; const r = await wants[k]; return r?.data?.[pid] || null; }

// ---------------------------------------------------------------- how good somebody is
export function yard(sex, s, second = false) { S.yards = S.yards || {}; const k = `${sex}${s}${second ? 2 : 1}`; return S.yards[k] || (S.yards[k] = yardstick(new Map(Object.entries(S.base.players)), sex, s, second, Date.now() / 864e5)); }
export const FN = { all: allOn, serve: serveOn, ret: returnOn };
export const standing = (pid, sf, part = 'all') => { const p = S.base.players[pid]; return p?.S == null ? null : place(yard(pid[0], SF[sf])[part], FN[part](p, SF[sf])); };
const mid = (l) => l[l.length >> 1] || 0;
// Against a middle-of-the-pack top-100 player on this surface: points won on serve, on return, and the chance to win
export function against(pid, sf) { const p = S.base.players[pid], sex = pid[0], s = SF[sf], y = yard(sex, s), mu = SRV[sex].mu[s]; if (p?.S == null || !y.n) return null; const sv = mu + serveOn(p, s) - mid(y.ret), rt = 1 - (mu + mid(y.serve) - returnOn(p, s)), gap = (allOn(p, s) - mid(y.all)) / 2; return { sv, rt, win: matchWin(mu + gap, mu - gap, 3), mu, sv0: mu + mid(y.serve) - mid(y.ret) }; }
// His chance right now, from the score and what was thought before
export function liveOf(s) { const m = s.m, n = nowOf(m); if (s.p == null) return null; const sets = (n.sets || []).map(([a, b]) => (s.i ? [b, a] : [a, b])), srv = n.serve == null ? null : s.i ? 1 - n.serve : n.serve; return liveChance({ p: s.p, mu: MU[m.sex][SF[m.sf]], bo: m.bo || 3, sets, serve: srv }); }
// The match behind something you saved. It can have a new number by now (first only Kalshi had it, then ESPN), so the two players count too
const same = (x, l, id = x.id) => (l.mid[0] === 'k' || id[0] === 'k') && l.pid && l.oid && x.a && x.b && keyOf(x.a, x.b) === keyOf(l.pid, l.oid) && Math.abs(Date.parse(x.start || x.t) - Date.parse(l.start)) < SPAN;
export const matchOf = (l, list = S.live?.matches || []) => list.find(x => x.id === l.mid) || list.find(x => same(x, l)) || null;
export const sideFor = (l) => { const m = matchOf(l, S.slate?.matches || []); return m ? m.sides[m.id === l.mid ? l.i : m.a === l.pid ? 0 : 1] : null; };
export const sideOf = (id) => { const at = String(id).lastIndexOf('.'), m = S.slate?.matches.find(x => x.id === String(id).slice(0, at)); return m?.sides[+String(id).slice(at + 1)] || null; };
export const nextMatch = (pid) => S.slate?.sides.filter(s => s.pid === pid && !isOver(s.m))[0] || null;

// ---------------------------------------------------------------- the clock: what needs refreshing right now
let lastLive = Date.now(), lastScores = 0, lastGrade = 0, lastVersion = Date.now();
export const running = () => (S.live?.matches || []).filter(m => m.id[0] === 'e' && !isOver(m) && (nowOf(m).state === 'in' || Date.parse(m.start) <= Date.now() + MIN));
function tick() {
  if (document.hidden) return; const now = Date.now(); set({ now });
  if (now - (S.baseLoaded || 0) > 60 * MIN) { S.baseLoaded = now; S.shards = {}; loadBase().catch(() => {}); if (S.record) { S.record = null; S.picks = null; lazy('record'); } }
  if (now - lastLive > (nextStart() - now < 12 * H || running().length ? 3 * MIN : 10 * MIN)) { lastLive = now; refresh(); }
  const on = running(); if (on.length && now - lastScores > (on.some(m => m.lv === 4) ? 90e3 : 45e3)) { lastScores = now; pollScores(); }
  if (now - lastGrade > 5 * MIN) { lastGrade = now; settle(); }
  if (now - lastVersion > 30 * MIN) checkVersion();
}
export async function update() { try { await fetch(`${location.pathname}`, { cache: 'reload' }); } catch { /* reload anyway */ } location.reload(); }
async function checkVersion() { if (!web || Date.now() - lastVersion < 10 * MIN) return; lastVersion = Date.now(); try { const v = await getJson(`${HERE}app.json?t=${Date.now()}`); if (v?.v && v.v !== VERSION) set({ newVersion: v.v }); } catch { /* later */ } }
// Scores of the tournaments with matches on: one page each
export async function pollScores() {
  const by = new Map(); running().forEach(m => { if (m.te) by.set(m.te, m.sex === 'm' || by.get(m.te) === 'atp' ? 'atp' : 'wta'); }); if (!by.size) return;
  await Promise.all([...by].slice(0, 8).map(async ([te, tour]) => { try { parseBoard(await getJson(eventUrl(tour, te), { timeout: 20000 }), S.base?.places, S.base?.moved).forEach(m => { if (m.state !== 'pre' || S.scores.has(m.id) || m.off) S.scores.set(m.id, { at: Date.now(), state: m.state, sets: m.sets, serve: m.serve, win: m.win, off: m.off, ret: m.ret, detail: m.detail }); }); } catch { /* next time */ } })); ping(); settle();
}

// ---------------------------------------------------------------- settling what you saved
const dayFiles = new Map();
async function dayFile(d) { const h = dayFiles.get(d); if (h && Date.now() - h.at < 25 * MIN) return h.doc; let doc = null; try { doc = await getJson(`${RAW}days/${d}.json`, { tries: 1 }); } catch { /* maybe later */ } dayFiles.set(d, { at: Date.now(), doc }); return doc; }
// His row in a day file, or in today's matches, turned so that he is on the same side as when you saved it: { w, sets, q }
const turnQ = (q) => (q ? [100 - q[1], 100 - q[0]] : q), turnSets = (l) => l?.map(([a, b, t]) => (t == null ? [b, a] : [b, a, t]));
function rowOf(l, doc = null) {
  const m = matchOf(l), r = doc?.m?.[l.mid] || (doc ? Object.entries(doc.m).find(([id, x]) => same(x, l, id))?.[1] : null), turn = (x, id) => id !== l.mid && x.a !== (l.i ? l.oid : l.pid), out = [];
  if (m) { const n = S.scores.get(m.id), over = n && (n.state === 'post' || (n.off && n.off !== 'later')), w = over ? (n.off && n.off !== 'later' ? 0 : n.win) : m.win ?? null; out.push([{ w, sets: over ? n.sets : m.sets }, turn(m, m.id)]); } if (r) out.push([{ w: r.w ?? null, sets: r.sets, q: r.q }, turn(r, doc.m[l.mid] === r ? l.mid : null)]);
  const all = out.map(([x, t]) => (t ? { w: x.w === 1 || x.w === 2 ? 3 - x.w : x.w, sets: turnSets(x.sets), q: turnQ(x.q) } : x)), done = all.find(x => x.w != null); return { w: done?.w ?? null, sets: done?.sets || null, q: all.find(x => x.q)?.q || null, found: !!r };
}
// -> 1 his win, 0 his loss, -1 never played, null not known yet
export function resultOf(l, doc = null) { const { w } = rowOf(l, doc); return w == null ? null : w === 0 ? -1 : (w === 1) === (l.i === 0) ? 1 : 0; }
// The day file that has his match. One that was put off is a day or two later
async function docFor(l) { for (let k = 0; k < 4; k++) { const d = addDays(l.d, k); if (Date.parse(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`) > Date.now() + 864e5) break; const doc = await dayFile(d); if (doc && rowOf(l, doc).found) return doc; } return null; }
let settling = false;
export async function settle() {
  const u = S.user; if (!u || settling) return; const now = Date.now(), due = (x) => x.mid && x.hit == null && !x.void && now - Date.parse(x.start) > .6 * H, items = [...u.slips.filter(s => !s.done).flatMap(s => s.legs.filter(due)), ...u.reads.filter(due), ...u.checks.filter(due)], need = [...u.reads, ...u.checks].filter(r => r.close == null && r.d && (r.tried || 0) < 4 && now - Date.parse(r.start) > 3 * H); if (!items.length && !need.length) return; settling = true; let hit = false;
  try {
    const open = items.filter(l => resultOf(l) == null && now - Date.parse(l.start) > 3 * H), docs = new Map(); for (const l of [...open, ...need].filter(x => x.d).slice(0, 40)) docs.set(l, await docFor(l));
    items.forEach(l => { const doc = docs.get(l) || null, r = resultOf(l, doc); if (r != null) { hit = true; if (r < 0) l.void = true; else l.hit = r === 1; const { sets } = rowOf(l, doc); if (sets?.length) l.sets = sets; } else if (now - Date.parse(l.start) > 7 * 24 * H) { l.void = true; hit = true; } });
    need.forEach(r => { const doc = docs.get(r); if (!doc) return; const { q } = rowOf(r, doc); r.tried = (r.tried || 0) + 1; if (q) { const k = (q[0] + q[1]) / 200; r.close = +(r.i ? 1 - k : k).toFixed(4); } hit = true; });
    u.slips.forEach(s => { if (s.done) return; const l = s.legs; if (l.every(x => x.hit != null || x.void)) { const real = l.filter(x => !x.void); s.done = true; s.hit = real.length ? real.every(x => x.hit) : null; hit = true; } else if (s.hit == null && l.some(x => x.hit === false)) { s.hit = false; hit = true; } });
    if (hit) { const c = S.user; save({ slips: [...c.slips], reads: [...c.reads], checks: [...c.checks] }); }   // the lists as they are now: you may have added something while the results loaded
  } finally { settling = false; }
}
