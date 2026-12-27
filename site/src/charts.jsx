// Charts. Each one reads out the point you touch in a line above it, and has its numbers available as a table or list.
import { useRef, useState } from 'preact/hooks';
import { useWidth } from './ui.jsx';
import { ordinal } from './fmt.js';

const clampI = (i, n) => Math.max(0, Math.min(n - 1, i));
function scrub(n, setI, pad = 0) { const at = (e) => { const r = e.currentTarget.getBoundingClientRect(), x = (e.touches?.[0]?.clientX ?? e.clientX) - r.left - pad, w = r.width - 2 * pad; setI(clampI(Math.floor(x / w * n), n)); }; return { onPointerMove: at, onPointerDown: at, onPointerLeave: (e) => { if (e.pointerType !== 'touch') setI(null); } }; }   // a finger lifts, so its reading stays

// His last games against tonight's number.
export function Bars({ rows, line, unit }) {          // rows oldest first: [{ v, top, sub, tip }]
  const ref = useRef(null), w = useWidth(ref), [i, setI] = useState(null), h = 150, foot = 20, head = 14, n = rows.length, max = Math.max(line * 1.25, ...rows.map(r => r.v)) || 1, y = (v) => head + (h - head - foot) * (1 - v / max), slot = w / n, bw = Math.min(24, slot - 6);
  const cur = i == null ? null : rows[i], over = rows.filter(r => r.v > line).length;
  return <div class="chart" ref={ref}><p class="readout">{cur ? <><strong>{cur.v}</strong> {unit} {cur.tip}</> : <><strong>{over} of {n}</strong> over {line} {unit}</>}</p>
    <svg width={w} height={h} role="img" aria-label={`Last ${n} games: ${rows.map(r => r.v).join(', ')}. Over ${line} in ${over} of ${n}.`} {...scrub(n, setI)}>
      {rows.map((r, k) => { const x = k * slot + (slot - bw) / 2, t = y(r.v), b = h - foot, hh = Math.max(2, b - t), rad = Math.min(4, hh); return <g key={k} class={i != null && i !== k ? 'dim' : ''}><path d={`M${x} ${b}V${b - hh + rad}q0 ${-rad} ${rad} ${-rad}H${x + bw - rad}q${rad} 0 ${rad} ${rad}V${b}z`} class={r.v > line ? 'bar on' : 'bar'} /><text x={x + bw / 2} y={hh < 22 ? t - 5 : b - 7} class={hh >= 22 && r.v > line ? 'barv on' : 'barv'} text-anchor="middle">{r.v}</text><text x={x + bw / 2} y={h - 5} class="tick" text-anchor="middle">{r.top}</text></g>; })}
      <line x1="0" x2={w} y1={y(line)} y2={y(line)} class="refline" /><text x={w} y={y(line) - 5} text-anchor="end" class="reflabel">{line}</text>
    </svg></div>;
}
// Five parts of the floor, colored by how much this defense gives up there.
const ZN = ['At the rim', 'Rest of the paint', 'Mid-range', 'Corner threes', 'Other threes'];
export function Court({ ranks, shares = null, note }) {
  const cls = (k) => { const r = ranks[k]; return `zone ${r >= 28 ? 'z-soft2' : r >= 22 ? 'z-soft' : r <= 3 ? 'z-tough2' : r <= 9 ? 'z-tough' : ''}`; }, label = (k) => (shares ? `${shares[k]}%` : ordinal(ranks[k]));
  return <div class="court"><svg viewBox="0 0 500 372" role="img" aria-label={ZN.map((z, k) => `${z}: ${shares ? `${shares[k]}% of his shots, ` : ''}${ordinal(ranks[k])} of 30`).join('. ')}>
    <rect x="2" y="2" width="496" height="368" rx="10" class={cls(4)} />
    <path d="M2 370V230H31V370z" class={cls(3)} /><path d="M498 370V230H469V370z" class={cls(3)} />
    <path d="M31 370V230A237 237 0 0 1 469 230V370z" class={cls(2)} /><rect x="170" y="180" width="160" height="190" class={cls(1)} /><circle cx="250" cy="318" r="46" class={cls(0)} />
    <text x="250" y="60" class="ztext">{label(4)}</text><text x="100" y="275" class="ztext">{label(2)}</text><text x="250" y="232" class="ztext">{label(1)}</text><text x="250" y="327" class="ztext">{label(0)}</text>
  </svg><ul class="court-key">{ZN.map((z, k) => <li key={z}><span>{z}{shares && <em>{shares[k]}% of his shots</em>}</span><b class={`rank ${ranks[k] >= 24 ? 'soft' : ranks[k] >= 19 ? 'good' : ranks[k] <= 7 ? 'tough' : 'mid'}`}>{ordinal(ranks[k])}</b></li>)}</ul>{note && <p class="note">{note}</p>}</div>;
}
const path = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
// Hits above or below what the prices implied, with the range plain luck would cover.
export function LuckChart({ pts }) {                  // [{ label, x: hits - implied, sd }]
  const ref = useRef(null), w = useWidth(ref), [i, setI] = useState(null), h = 190, foot = 22, right = 40, n = pts.length, lim = Math.max(4, ...pts.map(p => Math.max(Math.abs(p.x), 2 * p.sd))) * 1.08, X = (k) => (n < 2 ? 0 : k / (n - 1) * (w - right)), Y = (v) => (h - foot) / 2 * (1 - v / lim), cur = pts[i ?? n - 1], step = lim > 24 ? 20 : lim > 12 ? 10 : lim > 6 ? 5 : 2;
  const band = `${path(pts.map((p, k) => [X(k), Y(2 * p.sd)]))}${path([...pts].reverse().map((p, k) => [X(n - 1 - k), Y(-2 * p.sd)])).replace('M', 'L')}z`;
  return <div class="chart" ref={ref}><p class="readout"><strong>{cur.x >= 0 ? '+' : '−'}{Math.abs(cur.x).toFixed(1)}</strong> hits against the prices through {cur.label}. Luck alone covers ±{(2 * cur.sd).toFixed(0)}.</p>
    <svg width={w} height={h} role="img" aria-label={`Hits above what prices implied, ending at ${cur.x.toFixed(1)}; luck range plus or minus ${(2 * cur.sd).toFixed(1)}`} {...scrub(n, setI)}>
      <path d={band} class="band" />{[-step, 0, step].filter(v => Math.abs(v) < lim).map(v => <g key={v}><line x1="0" x2={w - right} y1={Y(v)} y2={Y(v)} class={v === 0 ? 'axis' : 'grid'} /><text x={w} y={Y(v) + 4} text-anchor="end" class="tick">{v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0'}</text></g>)}
      <path d={path(pts.map((p, k) => [X(k), Y(p.x)]))} class="line" /><circle cx={X(i ?? n - 1)} cy={Y(cur.x)} r="4.5" class="mark" /><text x="0" y={h - 5} class="tick">{pts[0].label}</text><text x={w - right} y={h - 5} text-anchor="end" class="tick">{pts[n - 1].label}</text>
    </svg></div>;
}
// Said against happened. Dots on the diagonal mean the chances can be taken at face value.
export function HonestChart({ bins }) {               // [{ said, hit, n }]
  const ref = useRef(null), w = Math.min(360, useWidth(ref)), [i, setI] = useState(null), h = Math.round(w * 0.82), l = 42, b = 24, X = (v) => l + v * (w - l - 8), Y = (v) => 8 + (1 - v) * (h - b - 8), cur = i == null ? null : bins[i];
  const near = (e) => { const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left - l) / (w - l - 8); let best = 0; bins.forEach((p, k) => { if (Math.abs(p.said - x) < Math.abs(bins[best].said - x)) best = k; }); setI(best); };
  return <div class="chart" ref={ref}><p class="readout">{cur ? <>When it says <strong>{(100 * cur.said).toFixed(0)}%</strong>, it happens <strong>{(100 * cur.hit).toFixed(0)}%</strong> of the time ({cur.n.toLocaleString()} lines).</> : <>{bins.reduce((s, x) => s + x.n, 0).toLocaleString()} lines this season. Touch a dot.</>}</p>
    <svg width={w} height={h} role="img" aria-label={bins.map(p => `said ${(100 * p.said).toFixed(0)}, hit ${(100 * p.hit).toFixed(0)}`).join('; ')} onPointerMove={near} onPointerDown={near} onPointerLeave={(e) => { if (e.pointerType !== 'touch') setI(null); }}>
      {[0, 0.25, 0.5, 0.75, 1].map(v => <g key={v}><line x1={l} x2={w - 8} y1={Y(v)} y2={Y(v)} class="grid" /><text x={l - 6} y={Y(v) + 4} text-anchor="end" class="tick">{100 * v}%</text><text x={X(v)} y={h - 5} text-anchor={v === 1 ? 'end' : 'middle'} class="tick">{100 * v}%</text></g>)}
      <line x1={X(0)} y1={Y(0)} x2={X(1)} y2={Y(1)} class="refline" />{bins.map((p, k) => <circle key={k} cx={X(p.said)} cy={Y(p.hit)} r={i === k ? 6.5 : 4.5} class="mark" />)}
    </svg></div>;
}
// Where a bankroll could end up: the middle run, and the range eight runs in ten land in.
export function Fan({ days, lo, mid, hi, start }) {
  const ref = useRef(null), w = useWidth(ref), [i, setI] = useState(null), h = 180, foot = 22, right = 48, n = mid.length, top = Math.max(...hi, start) * 1.08, X = (k) => k / (n - 1) * (w - right), Y = (v) => (h - foot) * (1 - v / top) + 4, k = i ?? n - 1, money = (v) => `$${Math.round(v).toLocaleString()}`;
  const band = `${path(hi.map((v, q) => [X(q), Y(v)]))}${path([...lo].reverse().map((v, q) => [X(n - 1 - q), Y(v)])).replace('M', 'L')}z`, tick = top > 2000 ? 1000 : top > 800 ? 400 : top > 300 ? 100 : top > 120 ? 50 : 25;
  return <div class="chart" ref={ref}><p class="readout">After {k === 0 ? 'day 0' : `${k} day${k === 1 ? '' : 's'}`}: usually around <strong>{money(mid[k])}</strong>, anywhere from {money(lo[k])} to {money(hi[k])}.</p>
    <svg width={w} height={h} role="img" aria-label={`After ${days} days: middle ${money(mid[n - 1])}, low ${money(lo[n - 1])}, high ${money(hi[n - 1])}`} {...scrub(n, setI)}>
      <path d={band} class="band blue" />{Array.from({ length: Math.floor(top / tick) + 1 }, (_, q) => q * tick).filter((v, q, a) => a.length < 7 || q % 2 === 0).map(v => <g key={v}><line x1="0" x2={w - right} y1={Y(v)} y2={Y(v)} class="grid" /><text x={w} y={Y(v) + 4} text-anchor="end" class="tick">{money(v)}</text></g>)}
      <line x1="0" x2={w - right} y1={Y(start)} y2={Y(start)} class="refline" /><path d={path(mid.map((v, q) => [X(q), Y(v)]))} class="line" /><circle cx={X(k)} cy={Y(mid[k])} r="4.5" class="mark" />
    </svg></div>;
}
