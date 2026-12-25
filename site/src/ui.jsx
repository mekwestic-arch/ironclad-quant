import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { closeSheet, openSheet, S, set, toast } from './store.js';
import { save } from './user.js';
import { SOFT, GOOD, TOUGH, word } from '../../engine/core/matchup.mjs';
import { colors, legText, ordinal, teamName } from './fmt.js';

// ---------------------------------------------------------------- icons (drawn for this site)
const P = {
  week: <><path d="M4.4 19.6C3.3 13.4 5.5 9 8.4 6.3 11.4 3.5 15.4 3.2 19.6 4.4c1.1 6.2-1.1 10.6-4 13.3-3 2.8-7 3.1-11.2 1.9z" /><path d="M9 15l6-6M9.9 11.7l2.4 2.4M12 9.6l2.4 2.4" /></>,
  players: <><circle cx="12" cy="7.7" r="3.7" /><path d="M4.6 20.2c.5-4.2 3.6-6.6 7.4-6.6s6.9 2.4 7.4 6.6" /></>,
  defense: <path d="M12 3.3l7.3 2.6v5.4c0 4.4-2.9 7.6-7.3 9.4-4.4-1.8-7.3-5-7.3-9.4V5.9z" />,
  slips: <><path d="M4 7.2c0-.9.7-1.6 1.6-1.6h12.8c.9 0 1.6.7 1.6 1.6v2.5a2.3 2.3 0 0 0 0 4.6v2.5c0 .9-.7 1.6-1.6 1.6H5.6c-.9 0-1.6-.7-1.6-1.6v-2.5a2.3 2.3 0 0 0 0-4.6z" /><path d="M14.2 8.6v1.5M14.2 13.9v1.5" /></>,
  record: <path d="M4.5 19.5V13M9.5 19.5V8.5M14.5 19.5v-5M19.5 19.5V4.5" />,
  more: <><circle cx="5.5" cy="12" r="1.4" class="dot" /><circle cx="12" cy="12" r="1.4" class="dot" /><circle cx="18.5" cy="12" r="1.4" class="dot" /></>,
  plus: <path d="M12 5.5v13M5.5 12h13" />, check: <path d="M5.5 12.5l4.3 4.3 8.7-9.3" />, close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />, chev: <path d="M9.5 6l6 6-6 6" />, search: <><circle cx="10.8" cy="10.8" r="6.3" /><path d="M15.6 15.6l4.4 4.4" /></>,
  refresh: <path d="M19 12a7 7 0 1 1-2.2-5.1M19.3 3.8v4h-4" />, up: <path d="M12 18.5V6M6.5 11.2L12 5.7l5.5 5.5" />, down: <path d="M12 5.5V18M6.5 12.8l5.5 5.5 5.5-5.5" />, flat: <path d="M6 12h12" />, trash: <path d="M5 7h14M9.5 7V4.8h5V7M7 7l.8 12.2h8.4L17 7" />, warn: <path d="M12 4.5l8.3 14.5H3.7zM12 10v4M12 16.6v.1" />, share: <path d="M12 14.5V4M8 7.5L12 3.7l4 3.8M7 10.5H5.5v9.7h13v-9.7H17" />
};
export const Icon = ({ n, size = 22, w = 1.7, class: c = '' }) => <svg class={`icon ${c}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={w} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{P[n]}</svg>;

// ---------------------------------------------------------------- the jersey: who it is, at a glance
export function Jersey({ t, num, size = 44 }) {
  const [a, b] = colors(t), label = num || t || '';
  return <svg class="jersey" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
    <path class="jersey-body" d="M16.5 3.2c2 2.7 4.4 3.9 7.5 3.9s5.5-1.2 7.5-3.9l9.3 3.9c2.3 1 3.7 2.7 4.2 5.100l1.8 9.3-9.9 2.7v18.9a2.6 2.6 0 0 1-2.6 2.6H13.7a2.6 2.6 0 0 1-2.6-2.6V24.2l-9.9-2.7L3 12.2c.5-2.400 1.9-4.100 4.2-5.100z" fill={a} />
    <path d="M16.5 3.2c2 2.7 4.400 3.9 7.5 3.9s5.5-1.2 7.5-3.9M2.100 17.3l9.6 2.6M45.9 17.3l-9.6 2.6" fill="none" stroke={b} stroke-width="2.4" stroke-linecap="round" />
    <text x="24" y={label.length > 2 ? 32 : 34.5} text-anchor="middle" font-size={label.length > 2 ? 12.5 : 19} font-weight="800" fill="#fff">{label}</text>
  </svg>;
}

// ---------------------------------------------------------------- the ruler: this week's defense among all 32, seen from this player
export const tone = (rk) => (rk == null ? 'mid' : rk >= SOFT ? 'soft' : rk >= GOOD ? 'good' : rk <= TOUGH ? 'tough' : 'mid');
export const Ruler = ({ rk, thin = false }) => rk == null ? null : <div class={`ruler ${thin ? 'thin' : ''}`} role="img" aria-label={`${ordinal(rk)} of 32 defenses for him, where 32nd is the softest. ${word(rk)}.`}><i /><b class={tone(rk)} style={{ left: `${(rk - 0.5) / 32 * 100}%` }} /></div>;
export const Rank = ({ rk, long = false }) => rk == null ? null : <span class={`rank ${tone(rk)}`}>{long ? `${word(rk)} matchup, ` : ''}{ordinal(rk)}{long ? ' of 32' : ''}</span>;

// ---------------------------------------------------------------- controls
export function Seg({ items, value, onPick, label, small = false, fit = false }) {
  return <div class={`seg ${small ? 'small' : ''} ${fit ? 'fit' : ''}`} role="tablist" aria-label={label}>{items.map(([k, t]) => <button key={k} role="tab" aria-selected={value === k} class={value === k ? 'on' : ''} onClick={() => onPick(k)}>{t}</button>)}</div>;
}
export const Chip = ({ on, onClick, children, ...p }) => <button class={`chip ${on ? 'on' : ''}`} aria-pressed={!!on} onClick={onClick} {...p}>{children}</button>;
export const Btn = ({ kind = '', children, ...p }) => <button class={`btn ${kind}`} {...p}>{children}</button>;
export const Section = ({ title, note, right, children, id }) => <section class="section" id={id}><div class="section-head"><h2>{title}</h2>{right}</div>{note && <p class="note">{note}</p>}{children}</section>;
export const Empty = ({ title, children }) => <div class="empty"><strong>{title}</strong>{children && <p>{children}</p>}</div>;
export const Fold = ({ title, children, open = false, onOpen = null }) => <details class="fold" open={open} onToggle={(e) => { if (e.currentTarget.open) onOpen?.(); }}><summary>{title}<Icon n="chev" size={16} /></summary><div class="fold-in">{children}</div></details>;

// ---------------------------------------------------------------- slip building
export const inSlip = (id) => (S.user?.draft || []).some(l => l.id === id);
export function toggleLeg(leg) {
  const d = S.user.draft; if (d.some(l => l.id === leg.id)) { save({ draft: d.filter(l => l.id !== leg.id) }); return; }
  if (Date.parse(leg.start) <= Date.now()) { toast('That game has already started.'); return; }
  const same = d.find(l => l.gid === leg.gid && l.pid === leg.pid && l.s === leg.s); if (same) { save({ draft: d.map(l => (l === same ? leg : l)) }); toast(`Changed ${leg.n} to ${legText(leg)}.`); return; }
  if (d.length >= 10) { toast('Ten legs is the most one slip can hold.'); return; } save({ draft: [...d, leg] });
}
export function legFrom(p, rung) { const w = S.slate.players.get(p.pid), r = rung || p; return { id: `${p.gid}|${p.pid}|${p.s}|${r.k}`, gid: p.gid, pid: p.pid, s: p.s, k: r.k, p: +r.p.toFixed(4), src: r.src, max: r.max, n: w.pl.n, t: w.team, o: w.opp, ps: w.pl.p, num: w.pl.num, start: w.game.start, wk: S.slate.wk }; }
export function AddBtn({ leg }) { const on = inSlip(leg.id); return <button class={`add ${on ? 'on' : ''}`} aria-pressed={on} aria-label={on ? `Remove ${leg.n} ${legText(leg)} from your slip` : `Add ${leg.n} ${legText(leg)} to your slip`} onClick={(e) => { e.stopPropagation(); toggleLeg(leg); }}><Icon n={on ? 'check' : 'plus'} size={18} w={2.2} /></button>; }

// ---------------------------------------------------------------- sheets
export function Sheet({ title, children, head }) {
  const box = useRef(null), last = useRef(null), [past, setPast] = useState(false);
  useEffect(() => {
    last.current = document.activeElement; document.documentElement.classList.add('has-sheet'); box.current?.focus({ preventScroll: true }); const key = (e) => { if (e.key === 'Escape') closeSheet(); if (e.key === 'Tab' && box.current) { const f = [...box.current.querySelectorAll('button,a[href],input,select,summary')].filter(x => x.offsetParent); if (!f.length) return; if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); } } };
    document.addEventListener('keydown', key); return () => { document.removeEventListener('keydown', key); document.documentElement.classList.remove('has-sheet'); last.current?.focus?.({ preventScroll: true }); };
  }, []);
  return <div class="sheet-wrap"><div class="sheet-back" onClick={closeSheet} /><div class="sheet" role="dialog" aria-modal="true" aria-label={title} tabindex="-1" ref={box} onScroll={(e) => setPast(e.currentTarget.scrollTop > 48)}><div class={`sheet-bar ${past ? 'on' : ''}`}><strong aria-hidden="true">{title}</strong><button class="sheet-close" onClick={closeSheet} aria-label="Close"><Icon n="close" size={18} w={2.2} /></button></div>{head || <div class="sheet-head"><h2>{title}</h2></div>}<div class="sheet-body">{children}</div></div></div>;
}
export const openPlayer = (pid) => openSheet('p', pid), openTeam = (t) => openSheet('t', t);
export const TeamLink = ({ t, children }) => <button class="link" onClick={(e) => { e.stopPropagation(); openTeam(t); }}>{children || teamName(t)}</button>;
export function Toast() { const t = S.toast; return <div class="toast-zone" aria-live="polite">{t && <div class="toast" key={t.id}><span>{t.text}</span>{t.undo && <button onClick={() => { t.undo(); set({ toast: null }); }}>Undo</button>}</div>}</div>; }
export function useWidth(ref, dflt = 260) { const [w, setW] = useState(dflt); useLayoutEffect(() => { const el = ref.current; if (!el) return; const f = () => { const c = getComputedStyle(el); setW(Math.max(220, Math.floor(el.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight)))); }; f(); const o = new ResizeObserver(f); o.observe(el); return () => o.disconnect(); }, []); return w; }
