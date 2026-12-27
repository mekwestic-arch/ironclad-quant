// Charts. Each one reads out the point you touch in a line above it, and has its numbers available as a table or list.
import { useRef, useState } from 'preact/hooks';
import { useWidth } from './ui.jsx';
import { ordinal } from './fmt.js';

const clampI = (i, n) => Math.max(0, Math.min(n - 1, i));
function scrub(n, setI, pad = 0) { const at = (e) => { const r = e.currentTarget.getBoundingClientRect(), x = (e.touches?.[0]?.clientX ?? e.clientX) - r.left - pad, w = r.width - 2 * pad; setI(clampI(Math.floor(x / w * n), n)); }; return { onPointerMove: at, onPointerDown: at, onPointerLeave: (e) => { if (e.pointerType !== 'touch') setI(null); } }; }

// His last games against this week's number.
export function Bars({ rows, line, unit, said = null }) {          // rows oldest first: [{ v, top, sub, tip }]
  const ref = useRef(null), w = useWidth(ref), [i, setI] = useState(null), h = 150, foot = 20, head = 14, n = rows.length, max = Math.max(line * 1.25, ...rows.map(r => r.v)) || 1, y = (v) => head + (h - head - foot) * (1 - v / max), slot = w / n, bw = Math.min(24, slot - 6);
  const cur = i == null ? null : rows[i], over = rows.filter(r => r.v > line).length;
  return <div class="chart" ref={ref}><p class="readout">{cur ? <><strong>{cur.v}</strong> {unit} {cur.tip}</> : <><strong>{over} of {n}</strong> {said || <>over {line} {unit}</>}</>}</p>
    <svg width={w} height={h} role="img" aria-label={`Last ${n} games: ${rows.map(r => r.v).join(', ')}. Over ${line} in ${over} of ${n}.`} {...scrub(n, setI)}>
      {rows.map((r, k) => { const x = k * slot + (slot - bw) / 2, t = y(r.v), b = h - foot, hh = Math.max(2, b - t), rad = Math.min(4, hh); return <g key={k} class={i != null && i !== k ? 'dim' : ''}><path d={`M${x} ${b}V${b - hh + rad}q0 ${-rad} ${rad} ${-rad}H${x + bw - rad}q${rad} 0 ${rad} ${rad}V${b}z`} class={r.v > line ? 'bar on' : 'bar'} /><text x={x + bw / 2} y={hh < 22 ? t - 5 : b - 7} class={hh >= 22 && r.v > line ? 'barv on' : 'barv'} text-anchor="middle">{r.v}</text><text x={x + bw / 2} y={h - 5} class="tick" text-anchor="middle">{r.top}</text></g>; })}
      <line x1="0" x2={w} y1={y(line)} y2={y(line)} class="refline" /><text x={w} y={y(line) - 5} text-anchor="end" class="reflabel">{line}</text>
    </svg></div>;
}
// The field as the quarterback sees it: four depths, each left, middle and right, colored by how much this defense gives up there.
const DEEP = ['Behind the line', 'Short, under 10', '10 to 19 yards', '20 yards or more'], WHERE = ['left', 'middle', 'right'], ROWS = [[3, 6, 74], [2, 82, 66], [1, 150, 66], [0, 224, 44]];
const zcls = (r) => (r == null ? '' : r >= 30 ? 'z-soft2' : r >= 24 ? 'z-soft' : r <= 3 ? 'z-tough2' : r <= 9 ? 'z-tough' : '');
export function Field({ ranks, depth, shares = null, note, what = 'his targets' }) {   // ranks: 12 (behind left, middle, right, short left ...); depth: 4 ranks; shares: 12 percentages or null
  const label = (z) => (shares ? `${shares[z]}%` : ordinal(ranks[z])), row = (d) => [0, 1, 2].reduce((s, k) => s + (shares ? shares[d * 3 + k] : 0), 0);
  return <div class="field"><svg viewBox="0 0 336 274" role="img" aria-label={ROWS.flatMap(([d]) => WHERE.map((w, k) => `${DEEP[d]}, ${w}: ${shares ? `${shares[d * 3 + k]}% of ${what}, ` : ''}${ordinal(ranks[d * 3 + k])} of 32`)).join('. ')}>
    {ROWS.map(([d, y, h]) => WHERE.map((w, k) => <g key={`${d}${k}`}><rect x={3 + k * 110} y={y} width="107" height={h} rx="7" class={`zone ${zcls(ranks[d * 3 + k])}`} /><text x={56.5 + k * 110} y={y + h / 2 + 7} class="ztext small">{label(d * 3 + k)}</text></g>))}
    {[24, 44, 64, 98, 114, 130, 166, 182, 198].map(y => <g key={y} class="hash"><path d={`M108 ${y}h7M218 ${y}h7`} /></g>)}<path d="M0 220H336" class="scrim-line" />
  </svg><ul class="court-key">{ROWS.map(([d]) => <li key={d}><span>{DEEP[d]}{shares && <em>{row(d)}% of {what}</em>}</span><b class={`rank ${depth[d] >= 26 ? 'soft' : depth[d] >= 21 ? 'good' : depth[d] <= 7 ? 'tough' : 'mid'}`}>{ordinal(depth[d])}</b></li>)}</ul>{note && <p class="note">{note}</p>}</div>;
}
// Shares that add up to exactly 100.
export function whole(z) { const t = z.reduce((s, v) => s + v, 0) || 1, raw = z.map(v => 100 * v / t), out = raw.map(Math.floor); let left = 100 - out.reduce((s, v) => s + v, 0); raw.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => out[i]++); return out; }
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
  return <div class="chart" ref={ref}><p class="readout">After {k === 0 ? 'week 0' : `${k} week${k === 1 ? '' : 's'}`}: usually around <strong>{money(mid[k])}</strong>, anywhere from {money(lo[k])} to {money(hi[k])}.</p>
    <svg width={w} height={h} role="img" aria-label={`After ${days} weeks: middle ${money(mid[n - 1])}, low ${money(lo[n - 1])}, high ${money(hi[n - 1])}`} {...scrub(n, setI)}>
      <path d={band} class="band blue" />{Array.from({ length: Math.floor(top / tick) + 1 }, (_, q) => q * tick).filter((v, q, a) => a.length < 7 || q % 2 === 0).map(v => <g key={v}><line x1="0" x2={w - right} y1={Y(v)} y2={Y(v)} class="grid" /><text x={w} y={Y(v) + 4} text-anchor="end" class="tick">{money(v)}</text></g>)}
      <line x1="0" x2={w - right} y1={Y(start)} y2={Y(start)} class="refline" /><path d={path(mid.map((v, q) => [X(q), Y(v)]))} class="line" /><circle cx={X(k)} cy={Y(mid[k])} r="4.5" class="mark" />
    </svg></div>;
}
