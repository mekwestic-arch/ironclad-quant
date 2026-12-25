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
  S.user = fill(valid(a) ? a : blank()); ping(); const b = await idbGet('user'); if (valid(b) && (!valid(a) || b.savedAt > a.savedAt)) { S.user = fill(b); ping(); }
  try { navigator.storage?.persist?.(); } catch { /* fine without */ }
}
let timer = null, warned = false;
export function save(patch = null) {
  if (patch) S.user = { ...S.user, ...patch }; S.user.savedAt = Date.now(); ping(); clearTimeout(timer); timer = setTimeout(flush, 150);
}
export async function flush() {
  clearTimeout(timer); const text = JSON.stringify(S.user); let ok = false; const put = () => { localStorage.setItem(KEY, text); ok = true; };
  try { put(); } catch { /* full or blocked; the second copy still works */ }
  const ok2 = await idbPut('user', JSON.parse(text)); if (!ok && !ok2 && !warned) { warned = true; toast('This browser is blocking storage, so slips will be lost when you close the page.'); }
}
export const setting = (patch) => { save({ set: { ...S.user.set, ...patch } }); applyLook(); };
export function applyLook() {
  const { mode, look } = S.user?.set || {}, r = document.documentElement, dark = mode === 'dark' || (mode !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches); r.dataset.mode = dark ? 'dark' : 'light'; r.dataset.look = look || 'apple';
  const bar = document.querySelector('meta[name=theme-color]'); if (bar) bar.content = getComputedStyle(r).getPropertyValue('--bg').trim() || '#f2f2f7'; try { localStorage.setItem('ironclad.tennis.look', JSON.stringify([mode, look])); } catch { /* fine */ }
}

// ---------------------------------------------------------------- backup
export const backupFile = () => new File([JSON.stringify({ app: 'ironclad-tennis', at: new Date().toISOString(), user: S.user })], `ironclad-tennis-backup-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
export function restore(text) {
  let j = null; try { j = JSON.parse(text); } catch { return 'That file is not an Ironclad backup.'; } const u = j?.user; if (j?.app === 'ironclad') return 'That backup is from the NBA site. Open it there.'; if (j?.app === 'ironclad-nfl') return 'That backup is from the football site. Open it there.'; if (j?.app !== 'ironclad-tennis' || !valid(u)) return 'That file is not an Ironclad backup.';
  const merge = (a, b) => { const m = new Map(a.map(x => [x.id, x])); b.forEach(x => { const h = m.get(x.id); if (!h || (h.hit == null && x.hit != null)) m.set(x.id, x); }); return [...m.values()].sort((x, y) => String(y.at).localeCompare(String(x.at))); };
  save({ slips: merge(S.user.slips, u.slips), reads: merge(S.user.reads, u.reads), checks: merge(S.user.checks, u.checks) }); return null;
}
export { set };
