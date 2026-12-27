// What you save: slips, reads, Novig price checks and settings. Kept in this browser only (two copies, so a full or cleared one
// doesn't lose anything). Nothing is ever sent anywhere.
import { S, ping, set, toast } from './store.js';
const KEY = 'ironclad.tennis.user', DB = 'ironclad-tennis';
const blank = () => ({ v: 1, savedAt: 0, slips: [], reads: [], checks: [], draft: [], set: { mode: 'auto', look: 'apple' }, bank: { roll: 100, stake: 5, per: 1, days: 30 } });
export const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

function idb() { return new Promise((ok) => { try { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); } }); }
let dbp = null; const db = () => (dbp = dbp || idb());
async function idbGet(k) { const d = await db(); if (!d) return null; return new Promise(ok => { try { const r = d.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result ?? null); r.onerror = () => ok(null); } catch { ok(null); } }); }
async function idbPut(k, v) { const d = await db(); if (!d) return false; return new Promise(ok => { try { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => ok(true); t.onerror = () => ok(false); } catch { ok(false); } }); }
const valid = (u) => u && u.v === 1 && Array.isArray(u.slips) && Array.isArray(u.reads) && Array.isArray(u.checks);
const fill = (u) => { const b = blank(); return { ...b, ...u, set: { ...b.set, ...(u.set || {}) }, bank: { ...b.bank, ...(u.bank || {}) }, draft: Array.isArray(u.draft) ? u.draft : [] }; };

export async function loadUser() {
  let a = null; try { a = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* blocked or damaged */ }
  S.user = fill(valid(a) ? a : blank()); ping(); const b = await idbGet('user'); if (valid(b) && (!valid(a) || b.savedAt > a.savedAt)) { S.user = fill(b); ping(); } stamp = S.user.savedAt || 1; seen = idsOf(S.user); watchTabs();
  try { navigator.storage?.persist?.(); } catch { /* fine without */ }
}
// Two open tabs share one saved copy. Before writing, take in what the other tab added, graded or deleted since we last looked.
const LISTS = ['slips', 'reads', 'checks', 'trials', 'paper']; let seen = new Set(), stamp = 0;
const idsOf = (u) => new Set(LISTS.flatMap(k => (u[k] || []).map(x => `${k}|${x.id}`)));
export function mergeTabs(mine, theirs, known) {
  const out = { ...mine }; LISTS.forEach(k => { if (!Array.isArray(mine[k])) return; const th = new Map((theirs[k] || []).map(x => [x.id, x])), have = new Set(mine[k].map(x => x.id)), done = (x) => x.hit != null || x.done || x.void;
    const keep = mine[k].filter(x => th.has(x.id) || !known.has(`${k}|${x.id}`)).map(x => { const t = th.get(x.id); return t && done(t) && !done(x) ? t : x; }), add = (theirs[k] || []).filter(x => !have.has(x.id) && !known.has(`${k}|${x.id}`)); out[k] = add.length ? [...add, ...keep].sort((x, y) => String(y.at || '').localeCompare(String(x.at || ''))) : keep; }); return out;
}
const stored = () => { try { const u = JSON.parse(localStorage.getItem(KEY) || 'null'); return valid(u) ? fill(u) : null; } catch { return null; } };
const sync = () => { const u = stored(); if (u && stamp && u.savedAt > stamp) { S.user = { ...mergeTabs(S.user, u, seen), savedAt: S.user.savedAt }; seen = idsOf(u); stamp = u.savedAt; return u; } return null; };
export function watchTabs() { window.addEventListener('storage', (e) => { if (e.key !== KEY) return; const u = sync(); if (u) { S.user.draft = u.draft; S.user.set = u.set; ping(); applyLook(); } }); }
let timer = null, warned = false;
export function save(patch = null) {
  if (patch) S.user = { ...S.user, ...patch }; S.user.savedAt = Date.now(); ping(); clearTimeout(timer); timer = setTimeout(flush, 150);
}
export async function flush() {
  clearTimeout(timer); if (sync()) ping(); S.user.savedAt = Math.max(Date.now(), stamp + 1); stamp = S.user.savedAt; seen = idsOf(S.user); const text = JSON.stringify(S.user); let ok = false; const put = () => { localStorage.setItem(KEY, text); ok = true; };
  try { put(); } catch { /* full or blocked; the second copy still works */ }
  const ok2 = await idbPut('user', JSON.parse(text)); if (!ok && !ok2 && !warned) { warned = true; toast('This browser is blocking storage, so slips will be lost when you close the page.'); }
}
export const setting = (patch) => { save({ set: { ...S.user.set, ...patch } }); applyLook(); };
export function applyLook() {
  const { mode, look } = S.user?.set || {}, r = document.documentElement, dark = mode === 'dark' || (mode !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches); r.dataset.mode = dark ? 'dark' : 'light'; r.dataset.look = look || 'apple';
  const bar = document.querySelector('meta[name=theme-color]'); if (bar) bar.content = getComputedStyle(r).getPropertyValue('--bg').trim() || '#f2f2f7'; try { localStorage.setItem('ironclad.tennis.look', JSON.stringify([mode, look])); } catch { /* fine */ }
}

// ---------------------------------------------------------------- backup
export const backupFile = () => new File([JSON.stringify({ app: 'ironclad-tennis', at: new Date().toISOString(), user: S.user })], `ironclad-tennis-backup-${new Date().toLocaleDateString('en-CA')}.json`, { type: 'application/json' });
export function restore(text) {
  let j = null; try { j = JSON.parse(text); } catch { return 'That file is not an Ironclad backup.'; } const u = j?.user; if (j?.app === 'ironclad') return 'That backup is from the NBA site. Open it there.'; if (j?.app === 'ironclad-nfl') return 'That backup is from the football site. Open it there.'; if (j?.app !== 'ironclad-tennis' || !valid(u)) return 'That file is not an Ironclad backup.';
  const merge = (a, b) => { const m = new Map(a.map(x => [x.id, x])); b.forEach(x => { const h = m.get(x.id); if (!h || (h.hit == null && x.hit != null)) m.set(x.id, x); }); return [...m.values()].sort((x, y) => String(y.at).localeCompare(String(x.at))); };
  u.slips = u.slips.filter(x => x?.id && Array.isArray(x.legs)); save({ slips: merge(S.user.slips, u.slips), reads: merge(S.user.reads, u.reads), checks: merge(S.user.checks, u.checks) }); return null;
}
export { set };
