// One small store. Everything on screen is drawn from S; change it with set() and the page redraws.
import { useEffect, useState } from 'preact/hooks';
export const VERSION = '4.0.3';
export const S = {
  base: null, live: null, slate: null, scores: new Map(), boxes: new Map(), record: null, lab: null, logs: null, night: null, reg: null,
  phase: 'loading', note: '', busy: false, now: Date.now(),
  tab: 'tonight', sheet: null, toast: null,
  view: { list: 'matchups', game: null, allStat: 'mine', allPos: 'any', allSort: 'match', q: '', more: 1, defPos: 'G', defStat: 'PTS', defAll: false, plSort: 'tonight', plQ: '', plMore: 1, night: null, ask: '', askLog: [] },
  user: null
};
const subs = new Set(); let queued = false;
export function set(patch) { Object.assign(S, typeof patch === 'function' ? patch(S) : patch); ping(); }
export function view(patch) { S.view = { ...S.view, ...patch }; ping(); }
export function ping() { if (queued) return; queued = true; const run = () => { if (!queued) return; queued = false; subs.forEach(f => f()); }; if (!document.hidden) requestAnimationFrame(run); setTimeout(run, document.hidden ? 0 : 90); }   // some browsers pause frames without saying so
export function useStore() { const [, f] = useState(0); useEffect(() => { const g = () => f(n => n + 1); subs.add(g); return () => subs.delete(g); }, []); return S; }
let toastTimer = null;
export function toast(text, undo = null) { clearTimeout(toastTimer); set({ toast: { text, undo, id: Date.now() } }); toastTimer = setTimeout(() => set({ toast: null }), undo ? 6500 : 3800); }

// ---------------------------------------------------------------- where you are (Back closes an open sheet, like any app)
export const TABS = ['tonight', 'players', 'defense', 'slips', 'record', 'more'];
const readHash = () => { const [t, k, id] = location.hash.replace(/^#/, '').split('/'); return { tab: TABS.includes(t) ? t : 'tonight', sheet: k && id ? { k, id: decodeURIComponent(id) } : null }; };
const hashOf = (tab, sheet) => `#${tab}${sheet ? `/${sheet.k}/${encodeURIComponent(sheet.id)}` : ''}`;
let depth = 0; const scroll = {};
export function go(tab) { scroll[S.tab] = window.scrollY; const same = tab === S.tab && !S.sheet; if (S.sheet) depth = 0; history.pushState({}, '', hashOf(tab)); set({ tab, sheet: null }); requestAnimationFrame(() => window.scrollTo(0, same ? 0 : scroll[tab] || 0)); }
export function openSheet(k, id) { depth++; history.pushState({ d: depth }, '', hashOf(S.tab, { k, id: String(id) })); set({ sheet: { k, id: String(id) } }); }
export function closeSheet() { if (!S.sheet) return; if (depth > 0) { history.back(); return; } history.replaceState({}, '', hashOf(S.tab)); set({ sheet: null }); }
export function bootRoute() { const r = readHash(); Object.assign(S, r); window.addEventListener('popstate', () => { depth = Math.max(0, depth - 1); const n = readHash(); set(n); }); }
