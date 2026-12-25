import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { closeSheet, openSheet, S, set, toast } from './store.js';
import { save } from './user.js';
import { HARD, SOFT, word } from '../../engine/core/matchup.mjs';
import { isOn, isOver, isPre, liveOf, nowOf, winOf } from './data.js';
import { COLS, FLAGS, ROWS } from './flags.js';
import { legText, ordinal } from './fmt.js';

// ---------------------------------------------------------------- icons (drawn for this site)
const P = {
  today: <><circle cx="12" cy="12" r="8.3" /><path d="M6.4 5.9c2.9 2.700 2.9 9.500 0 12.200M17.600 5.900c-2.900 2.700-2.900 9.500 0 12.200" /></>,
  players: <><circle cx="12" cy="7.7" r="3.7" /><path d="M4.6 20.2c.5-4.2 3.6-6.6 7.4-6.6s6.9 2.4 7.4 6.6" /></>,
  ranks: <path d="M5 6.200h14M5 12h9.500M5 17.800h5.500" />,
  slips: <><path d="M4 7.2c0-.9.7-1.6 1.6-1.6h12.8c.9 0 1.6.7 1.6 1.6v2.5a2.3 2.3 0 0 0 0 4.6v2.5c0 .9-.7 1.6-1.6 1.6H5.6c-.9 0-1.6-.7-1.6-1.6v-2.5a2.3 2.3 0 0 0 0-4.6z" /><path d="M14.2 8.6v1.5M14.2 13.9v1.5" /></>,
  record: <path d="M4.5 19.5V13M9.5 19.5V8.5M14.5 19.5v-5M19.5 19.5V4.5" />,
  more: <><circle cx="5.5" cy="12" r="1.4" class="dot" /><circle cx="12" cy="12" r="1.4" class="dot" /><circle cx="18.5" cy="12" r="1.4" class="dot" /></>,
  plus: <path d="M12 5.5v13M5.5 12h13" />, check: <path d="M5.5 12.5l4.3 4.3 8.7-9.3" />, close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />, chev: <path d="M9.5 6l6 6-6 6" />, search: <><circle cx="10.8" cy="10.8" r="6.3" /><path d="M15.6 15.6l4.4 4.4" /></>,
  refresh: <path d="M19 12a7 7 0 1 1-2.2-5.1M19.3 3.8v4h-4" />, up: <path d="M12 18.5V6M6.5 11.2L12 5.7l5.5 5.5" />, down: <path d="M12 5.5V18M6.5 12.8l5.5 5.5 5.5-5.5" />, flat: <path d="M6 12h12" />, trash: <path d="M5 7h14M9.5 7V4.8h5V7M7 7l.8 12.2h8.4L17 7" />, warn: <path d="M12 4.5l8.3 14.5H3.7zM12 10v4M12 16.6v.1" />, share: <path d="M12 14.5V4M8 7.5L12 3.7l4 3.8M7 10.5H5.5v9.7h13v-9.7H17" />
};
export const Icon = ({ n, size = 22, w = 1.7, class: c = '' }) => <svg class={`icon ${c}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={w} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{P[n]}</svg>;

// ---------------------------------------------------------------- flags: who it is, at a glance
export function Flag({ c, size = 30 }) { const i = FLAGS[c], w = size, h = Math.round(size * .75); return i == null ? <span class="flag none" style={{ width: `${w}px`, height: `${h}px` }} aria-hidden="true">{c || ''}</span> : <span class="flag" role="img" aria-label={c} style={{ width: `${w}px`, height: `${h}px`, backgroundSize: `${COLS * w}px ${ROWS * h}px`, backgroundPosition: `-${(i % COLS) * w}px -${Math.floor(i / COLS) * h}px` }} />; }

// ---------------------------------------------------------------- the ruler: this opponent among the top 100 on this surface
export const tone = (r) => (r == null ? 'mid' : r >= SOFT ? 'soft' : r > 60 ? 'good' : r <= HARD ? 'tough' : 'mid');
export const Ruler = ({ r, thin = false, best = false }) => r == null ? null : <div class={`ruler ${thin ? 'thin' : ''}`} role="img" aria-label={best ? `${ordinal(r)} of the top 100.` : `${ordinal(r)} of 100, where 100th is the easiest opponent. ${word(r)}.`}><i /><b class={tone(r)} style={{ left: `${r - .5}%` }} /></div>;
export const Rank = ({ r, long = false }) => r == null ? null : <span class={`rank ${tone(r)}`}>{long ? `${word(r)} opponent, ` : ''}{ordinal(r)}{long ? ' of 100' : ''}</span>;
export const Surf = ({ sf, children }) => <span class={`surf s-${sf}`}>{children}</span>;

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
  const m = S.slate?.matches.find(x => x.id === leg.mid); if (m && !isPre(m)) { toast('That match has already started.'); return; }
  const same = d.find(l => l.mid === leg.mid); if (same) { save({ draft: d.map(l => (l === same ? leg : l)) }); toast(`Changed ${same.n} to ${leg.n}.`); return; }
  if (d.length >= 10) { toast('Ten legs is the most one slip can hold.'); return; } save({ draft: [...d, leg] });
}
export const legFrom = (s) => ({ id: s.id, mid: s.m.id, i: s.i, pid: s.pid, oid: s.oid, p: s.p == null ? null : +s.p.toFixed(4), k: s.k == null ? null : +s.k.toFixed(4), cost: s.cost == null ? null : +s.cost.toFixed(2), src: s.src, max: s.max, n: s.pl.n, o: s.foe.n, c: s.pl.c || '', ev: s.m.ev, sf: s.m.sf, sex: s.m.sex, start: s.m.start, d: s.m.d });
export function AddBtn({ leg }) { if (leg.p == null) return <span class="add off" />; const on = inSlip(leg.id); return <button class={`add ${on ? 'on' : ''}`} aria-pressed={on} aria-label={on ? `Remove ${leg.n} ${legText(leg)} from your slip` : `Add ${leg.n} ${legText(leg)} to your slip`} onClick={(e) => { e.stopPropagation(); toggleLeg(leg); }}><Icon n={on ? 'check' : 'plus'} size={18} w={2.2} /></button>; }
// The score from one player's side, and how it's going
export function Score({ m, i = 0 }) { const n = nowOf(m); return <span class="score">{(n.sets || []).map((q, k) => { const [a, b] = i ? [q[1], q[0]] : [q[0], q[1]]; return <b key={k} class={a > b ? 'won' : ''}>{a}<i>-{b}</i></b>; })}</span>; }
export function Prog({ s }) {
  const m = s.m, n = nowOf(m), w = winOf(m); if (isPre(m)) return null; if (isOver(m)) { const hit = w === 0 ? null : w == null ? null : (w === 1) === (s.i === 0); return <div class={`prog ${hit ? 'hit' : hit === false ? 'miss' : ''}`}><div class="prog-bar"><i style={{ width: '100%' }} /></div><span>{w === 0 ? 'Not played, so the bet is off' : hit == null ? 'Over, result on its way' : <>{hit ? 'Won' : 'Lost'} <Score m={m} i={s.i} />{n.ret || m.ret ? (hit ? ', the other player stopped' : ', stopped injured') : ''}</>}</span></div>; }
  if (!isOn(m)) return null; const p = liveOf(s), quiet = m.id[0] === 'k' || !n.sets?.length; return <div class="prog"><div class="prog-bar"><i style={{ width: `${100 * (p ?? .5)}%` }} /></div><span>{quiet ? 'On now' : <><Score m={m} i={s.i} />{p != null ? ` ${Math.round(100 * p)}% to win from here` : ''}</>}{m.id[0] === 'k' ? '. No live score for this one' : ''}</span></div>;
}

// ---------------------------------------------------------------- sheets
export function Sheet({ title, children, head }) {
  const box = useRef(null), last = useRef(null), [past, setPast] = useState(false);
  useEffect(() => {
    last.current = document.activeElement; document.documentElement.classList.add('has-sheet'); box.current?.focus({ preventScroll: true }); const key = (e) => { if (e.key === 'Escape') closeSheet(); if (e.key === 'Tab' && box.current) { const f = [...box.current.querySelectorAll('button,a[href],input,select,summary')].filter(x => x.offsetParent); if (!f.length) return; if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); } } };
    document.addEventListener('keydown', key); return () => { document.removeEventListener('keydown', key); document.documentElement.classList.remove('has-sheet'); last.current?.focus?.({ preventScroll: true }); };
  }, []);
  return <div class="sheet-wrap"><div class="sheet-back" onClick={closeSheet} /><div class="sheet" role="dialog" aria-modal="true" aria-label={title} tabindex="-1" ref={box} onScroll={(e) => setPast(e.currentTarget.scrollTop > 48)}><div class={`sheet-bar ${past ? 'on' : ''}`}><strong aria-hidden="true">{title}</strong><button class="sheet-close" onClick={closeSheet} aria-label="Close"><Icon n="close" size={18} w={2.2} /></button></div>{head || <div class="sheet-head"><h2>{title}</h2></div>}<div class="sheet-body">{children}</div></div></div>;
}
export const openPlayer = (pid) => openSheet('p', pid), openMatch = (sid) => openSheet('x', sid);
export const Who = ({ pid, n, children }) => (pid && S.base?.players[pid] ? <button class="link" onClick={(e) => { e.stopPropagation(); openPlayer(pid); }}>{children || n}</button> : <span>{children || n}</span>);
export function Toast() { const t = S.toast; return <div class="toast-zone" aria-live="polite">{t && <div class="toast" key={t.id}><span>{t.text}</span>{t.undo && <button onClick={() => { t.undo(); set({ toast: null }); }}>Undo</button>}</div>}</div>; }
export function useWidth(ref, dflt = 260) { const [w, setW] = useState(dflt); useLayoutEffect(() => { const el = ref.current; if (!el) return; const f = () => { const c = getComputedStyle(el); setW(Math.max(220, Math.floor(el.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight)))); }; f(); const o = new ResizeObserver(f); o.observe(el); return () => o.disconnect(); }, []); return w; }
