// What you save: slips, reads, Novig price checks and settings. Kept in this browser only (two copies, so a full or cleared one
// doesn't lose anything). Nothing is ever sent anywhere.
import { S, ping, set, toast } from './store.js';
const KEY = 'ironclad.nfl4.user', DB = 'ironclad-nfl4';
const blank = () => ({ v: 1, savedAt: 0, slips: [], reads: [], checks: [], draft: [], set: { mode: 'auto', look: 'apple' }, imported: false, bank: { roll: 100, stake: 5, per: 1, days: 17 } });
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
  stamp = S.user.savedAt || 1; seen = idsOf(S.user); watchTabs(); if (!S.user.imported) await importClassic(); try { navigator.storage?.persist?.(); } catch { /* fine without */ }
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
  try { put(); } catch { try { ['ironclad.nfl.v1.box', 'ironclad.nfl.v1.rosters'].forEach(k => localStorage.removeItem(k)); put(); } catch { /* full or blocked; the second copy still works */ } }   // those two are only the classic site's download caches
  const ok2 = await idbPut('user', JSON.parse(text)); if (!ok && !ok2 && !warned) { warned = true; toast('This browser is blocking storage, so slips will be lost when you close the page.'); }
}
export const setting = (patch) => { save({ set: { ...S.user.set, ...patch } }); applyLook(); };
export function applyLook() {
  const { mode, look } = S.user?.set || {}, r = document.documentElement, dark = mode === 'dark' || (mode !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches); r.dataset.mode = dark ? 'dark' : 'light'; r.dataset.look = look || 'apple';
  const bar = document.querySelector('meta[name=theme-color]'); if (bar) bar.content = getComputedStyle(r).getPropertyValue('--bg').trim() || '#f2f2f7'; try { localStorage.setItem('ironclad.nfl4.look', JSON.stringify([mode, look])); } catch { /* fine */ }
}

// ---------------------------------------------------------------- one-time move from the classic football site (it keeps its own copy)
const K = (line) => Math.floor(+line) + 1, OLD = { pass_yds: 'PASS', pass_att: 'ATT', pass_cmp: 'CMP', pass_td: 'PTD', pass_int: 'INT', pass_rush_yds: 'P+R', rush_yds: 'RUSH', rush_att: 'CAR', rec: 'REC', rec_yds: 'RECY', rush_rec_yds: 'R+R', any_td: 'TD', td: 'TD', k_pts: 'KP' };
const oldWeek = (k) => { const m = /^(\d{4})-(\d)-(\d{2})$/.exec(String(k || '')); return m ? +m[1] * 100 + (+m[2] === 3 ? 18 : 0) + +m[3] : null; }, yes = (s) => (/^(hit|won|win)$/i.test(s) ? true : /^(miss|missed|lost|loss)$/i.test(s) ? false : null);
export function convertClassic(slips = [], decisions = []) {
  const out = { slips: [], reads: [], checks: [] };
  slips.filter(s => s && Array.isArray(s.legs) && s.legs.length).forEach(s => {
    const legs = s.legs.map((l, i) => ({ id: `c${s.id}-${i}`, gid: String(l.eventId || ''), pid: +l.athleteId || null, n: l.player, t: l.team, o: l.opp, s: OLD[l.market] || l.market, k: K(l.line), side: l.side === 'Under' ? 'U' : 'O', p: typeof l.modelProb === 'number' ? l.modelProb : null, src: 'line', start: l.kickoff || null, wk: oldWeek(l.weekKey), v: l.actual == null || l.actual === '' ? null : +l.actual, hit: yes(l.status), void: /void|dnp|push/i.test(l.status || '') })), known = legs.filter(l => l.hit != null), age = Date.now() - Date.parse(s.createdAt || 0);
    out.slips.push({ id: `c${s.id}`, at: s.createdAt, name: s.tag || 'From the classic site', stake: +s.stake || 0, pay: +s.totalMult || null, p: s.modelAll ?? null, legs, hit: !known.length ? null : known.some(l => !l.hit) ? false : legs.every(l => l.hit) ? true : null, done: s.status !== 'Pending' || age > 9 * 864e5, old: true });
  });
  decisions.forEach(r => {
    const g = r.grade?.result, base = { id: `c${r.id}`, at: r.decidedAt, gid: String(r.eventId || ''), pid: +r.athleteId || null, n: r.player, t: r.team, o: r.opp, s: OLD[r.market] || r.market, k: K(r.line), side: r.side === 'Under' ? 'U' : 'O', start: r.start, wk: oldWeek(r.features?.weekKey), v: r.grade?.actual ?? null, hit: g === 'win' ? true : g === 'loss' ? false : null, void: g === 'void' || g === 'push', old: true };
    if (r.kind === 'read' && !r.supersededAt) out.reads.push({ ...base, why: r.features?.reason || 'other', p: r.takenDec > 1 ? 1 / r.takenDec : r.modelProb ?? null, close: null });
    if (r.kind === 'novig' && typeof r.features?.novig === 'number') out.checks.push({ ...base, cents: r.features.novig, p: r.features.kalshi / 100, src: r.features.est ? 'est' : 'kal', good: !!r.features.good, close: typeof r.features.closeMid === 'number' ? r.features.closeMid / 100 : null });
  });
  return out;
}
async function importClassic() {
  let slips = [], dec = []; try { slips = JSON.parse(localStorage.getItem('ironclad.nfl.v1.state') || 'null')?.trackedSlips || []; } catch { /* none */ }
  try {
    const known = indexedDB.databases ? await indexedDB.databases() : [{ name: 'ironclad-ledger-nfl' }];
    if (known.some(d => d.name === 'ironclad-ledger-nfl')) dec = await new Promise(ok => { const r = indexedDB.open('ironclad-ledger-nfl'); r.onupgradeneeded = () => { r.transaction.abort(); }; r.onerror = () => ok([]); r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains('decisions')) { d.close(); return ok([]); } const q = d.transaction('decisions').objectStore('decisions').getAll(); q.onsuccess = () => { ok(q.result || []); d.close(); }; q.onerror = () => { ok([]); d.close(); }; }; });
  } catch { /* none */ }
  const c = convertClassic(slips, dec.filter(r => r.kind === 'read' || r.kind === 'novig')), n = c.slips.length + c.reads.length + c.checks.length, have = new Set([...S.user.slips, ...S.user.reads, ...S.user.checks].map(x => x.id)), add = (a, b) => [...b.filter(x => !have.has(x.id)), ...a];
  save({ imported: true, slips: add(S.user.slips, c.slips), reads: add(S.user.reads, c.reads), checks: add(S.user.checks, c.checks) }); if (n) toast(`Brought over ${n} saved item${n === 1 ? '' : 's'} from the classic site.`);
}

// ---------------------------------------------------------------- backup
export const backupFile = () => new File([JSON.stringify({ app: 'ironclad-nfl', at: new Date().toISOString(), user: S.user })], `ironclad-nfl-backup-${new Date().toLocaleDateString('en-CA')}.json`, { type: 'application/json' });
export function restore(text) {
  let j = null; try { j = JSON.parse(text); } catch { return 'That file is not an Ironclad backup.'; } const u = j?.user; if (j?.app === 'ironclad') return 'That backup is from the NBA site. Open it there.'; if (j?.app !== 'ironclad-nfl' || !valid(u)) return 'That file is not an Ironclad backup.';
  const merge = (a, b) => { const m = new Map(a.map(x => [x.id, x])); b.forEach(x => { const h = m.get(x.id); if (!h || (h.hit == null && x.hit != null)) m.set(x.id, x); }); return [...m.values()].sort((x, y) => String(y.at).localeCompare(String(x.at))); };
  u.slips = u.slips.filter(x => x?.id && Array.isArray(x.legs)); save({ slips: merge(S.user.slips, u.slips), reads: merge(S.user.reads, u.reads), checks: merge(S.user.checks, u.checks) }); return null;
}
export { set };
