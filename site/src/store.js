// One small store. Everything on screen is drawn from S; change it with set() and the page redraws.
import { useEffect, useState } from 'preact/hooks';
export const VERSION = '4.17.0';
export const S = {
  base: null, live: null, slate: null, scores: new Map(), boxes: new Map(), record: null, lab: null, logs: null, night: null, reg: null, novig: null, paper: null,
  phase: 'loading', note: '', busy: false, now: Date.now(),
  tab: 'tonight', sheet: null, toast: null,
  view: { list: 'matchups', game: null, allStat: 'mine', allPos: 'any', role: 'any', allSort: 'match', q: '', more: 1, defPos: 'G', defStat: 'PTS', defAll: false, plSort: 'tonight', plRole: 'any', plQ: '', plMore: 1, night: null, ask: '', askLog: [] },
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
const PAGES = [...TABS, 'ideas'];          // the Idea Lab has its own page, opened from Record and More
// A link that got cut or mangled on the way opens the page without the sheet, not a blank screen.
const plain = (s) => { try { const v = decodeURIComponent(s || ''); return v in {} ? '' : v; } catch { return ''; } };
const readHash = () => { const [t, k, x] = location.hash.replace(/^#/, '').split('/'), id = plain(x); return { tab: PAGES.includes(t) ? t : 'tonight', sheet: k && id ? { k, id } : null }; };
const hashOf = (tab, sheet) => `#${tab}${sheet ? `/${sheet.k}/${encodeURIComponent(sheet.id)}` : ''}`;
// The screen changes at once. The browser's own history follows one step at a time, because its Back takes a moment, so a quick tap after closing something is never undone.
let under = [], back = 0; const scroll = {}, steps = [];
function follow() { while (!back && steps.length) { const s = steps.shift(); if (!s) { back = setTimeout(landed, 1500); history.back(); } else try { history[s.r ? 'replaceState' : 'pushState']({ u: s.u }, '', s.h); } catch { /* the address can lag behind; the screen doesn't */ } } }
function landed() { clearTimeout(back); back = 0; follow(); }
const step = (s) => { steps.push(s); follow(); };
export function go(tab) { scroll[S.tab] = window.scrollY; const same = tab === S.tab && !S.sheet; under = []; step({ u: [], h: hashOf(tab) }); set({ tab, sheet: null }); requestAnimationFrame(() => window.scrollTo(0, same ? 0 : scroll[tab] || 0)); }
export function openSheet(k, id) { const sheet = { k, id: String(id) }; under = [...under, S.sheet]; step({ u: under, h: hashOf(S.tab, sheet) }); set({ sheet }); }
export function closeSheet() { if (!S.sheet) return; if (!under.length) { step({ r: true, u: [], h: hashOf(S.tab) }); set({ sheet: null }); return; } const below = under.at(-1); under = under.slice(0, -1); set({ sheet: below }); step(null); }
export function bootRoute() { Object.assign(S, readHash()); window.addEventListener('popstate', () => { if (back) { landed(); return; } under = history.state?.u || []; set(readHash()); }); }
