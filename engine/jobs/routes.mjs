// Which route was it? Every throw's route is charted by hand, but the free public files only get it after a season ends. Until then this makes
// a careful guess from what is known the next day: how deep and where the throw went, whether it was caught, how far he ran with it, the
// down, his position, and FTN's charting (screens, play action, whether he was the first read). Learned on 53,000 charted throws from 2023
// to 2025; on a season it hadn't seen it gets the exact route right a little over half the time, and a receiver's mix over a season is close.
import fs from 'node:fs';
import { NR, ROUTES } from '../core/box.mjs';

const M = JSON.parse(fs.readFileSync(new URL('./routes.json', import.meta.url), 'utf8')); if (M.routes.join() !== ROUTES.join()) throw new Error('route lists differ');
const AIR = [-6, -3, -1, 1, 3, 5, 7, 9, 11, 13, 16, 19, 23, 28, 35], YAC = [0, 2, 4, 7, 12], STICKS = [-10, -5, -2, 1, 4, 9], DEEP = [4, 8, 12], bin = (v, b) => { let i = 0; while (i < b.length && v >= b[i]) i++; return i; };
export const READS = { 1: 1, 2: 2, CHK: 3, DES: 4, SD: 5 };
// t: { air, mid, pos: 0 receiver, 1 tight end, 2 back, c: caught, yac, down, dist, yl, wt, f: { screen, pa, rpo, con, ctb, read } or null } -> 13 chances
export function guessRoute(t) {
  const a = bin(t.air, AIR), m = t.mid ? 1 : 0, z = bin(a, DEEP), y = t.c ? 1 + bin(t.yac ?? 3, YAC) : 0, f = t.f || {}, r = t.f ? READS[f.read] || 0 : 0, s = bin(t.air - (t.dist ?? 10), STICKS), on = (v) => (v ? 1 : 0), nf = t.f ? 0 : 1, scr = on(f.screen), pa = on(f.pa), con = on(f.con);
  const one = [a * 2 + m, 32 + a * 3 + t.pos, 80 + y * 4 + z, 108 + r * 4 + z, 132 + s * 2 + m], more = [scr, pa, on(f.rpo), con, on(f.ctb), nf, ((t.wt || 205) - 205) / 20, pa * m, con * on(z >= 2), on((t.down || 1) >= 3), on((t.yl ?? 50) <= 15), scr * on(t.pos === 2), nf * on(z === 0), nf * on(z === 1)];
  const v = M.w.map((w, k) => one.reduce((x, i) => x + w[i], M.b[k]) + more.reduce((x, q, i) => x + q * w[146 + i], 0)), top = Math.max(...v), e = v.map(x => Math.exp(x - top)), sum = e.reduce((x, q) => x + q, 0); return e.map(x => x / sum);
}
// The charted names, once a season's file is out.
const NAMES = { 'QUICK OUT': 0, 'DEEP OUT': 1, 'HITCH/CURL': 2, SLANT: 3, 'SHALLOW CROSS/DRAG': 4, 'IN/DIG': 5, GO: 6, POST: 7, CORNER: 8, SCREEN: 9, SWING: 10, WHEEL: 11, 'TEXAS/ANGLE': 12 };
export const charted = (name) => { const k = NAMES[name]; return k == null ? null : Array.from({ length: NR }, (_, i) => (i === k ? 1 : 0)); };
