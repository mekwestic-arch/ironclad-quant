// Everything the nightly job needs to carry on from a given moment: every player's ratings, who he is, his last matches and past meetings.
// Numbers made from the source files, never the files themselves.
import zlib from 'node:zlib';
import { step } from '../core/rate.mjs';
import { country } from './people.mjs';
import { DAY } from '../core/util.mjs';
const r = (v, d) => (v == null ? null : +(+v).toFixed(d)), LOG = 14;
export const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
// The score as text. Matches that only TennisMyLife has (v is 0) are counted, but their scores are not passed on
export const scoreText = (sets, ret) => sets.map(([a, b, t]) => `${a}-${b}${t != null ? `(${t})` : ''}`).join(' ') + (ret ? ' ret.' : '');
// One meeting: the pair, and [day, winner (1: the first of the pair), surface, level, event, score from the winner's side]
export function meeting(x) { const a = x.sex + x.a, b = x.sex + x.b; return [pairKey(a, b), [Math.floor(x.t / DAY), (x.win === 1) === (a < b) ? 1 : 2, x.sf, x.lv, x.ev, x.v ? scoreText(x.win === 1 ? x.sets : x.sets.map(([p1, p2, t]) => (t == null ? [p2, p1] : [p2, p1, t])), x.ret) : '']]; }
// Past meetings: those in the starting point, plus the ones since then (h2h.json). -> (pair) => [meeting, ...] or null
export const meetings = (start, since) => (k) => { const l = start.h2h[k], n = since?.from === start.through ? since.m[k] : null; return l && n ? [...l, ...n] : l || n || null; };
export class Book {
  constructor() { this.P = new Map(); this.people = new Map(); this.logs = new Map(); this.h2h = new Map(); this.through = 0; }
  // One match. Ratings, his log and the past meetings all move together.
  add(x) {
    if (!x.win || x.wo) return; const a = x.sex + x.a, b = x.sex + x.b; [[a, x.na], [b, x.nb]].forEach(([id, n]) => { const p = this.people.get(id); if (!p) this.people.set(id, { n }); else if (!p.n) p.n = n; }); if (x.rk) [[a, x.rk[0], x.pts?.[0]], [b, x.rk[1], x.pts?.[1]]].forEach(([id, rk, pts]) => { if (rk) Object.assign(this.people.get(id), { rk, pts: pts || null, ra: x.t }); });
    step(this.P, x, (p, y, side, won, o, on, min) => { const id = side ? b : a, l = this.logs.get(id) || []; l.push([Math.round(y.t / 6e4), y.ev, y.lv, y.sf, y.rd, x.sex + o, on, won ? 1 : 0, y.v ? scoreText(side ? y.sets.map(([p1, p2, t]) => (t == null ? [p2, p1] : [p2, p1, t])) : y.sets, y.ret) : '', y.min ? Math.round(min) : 0]); if (l.length > LOG) l.shift(); this.logs.set(id, l); });
    if (x.lv >= 1) { const [k, v] = meeting(x), l = this.h2h.get(k) || []; l.push(v); this.h2h.set(k, l); } if (x.t > this.through) this.through = x.t;
  }
  // Players as the site and the engine see them: ratings plus who they are
  player(id) { const p = this.P.get(id), w = this.people.get(id) || {}; return p ? { ...p, ...w } : null; }
  all() { const m = new Map(); for (const id of this.P.keys()) m.set(id, this.player(id)); return m; }
  matters(id) { const w = this.people.get(id), l = this.logs.get(id) || []; return (w?.rk && w.rk <= 700) || l.some(q => q[2] >= (id[0] === 'm' ? 1 : 2)); }
  save(keepDays = 700) {
    const cut = this.through / DAY - keepDays, keep = [...this.P.entries()].filter(([, p]) => p.last >= cut), have = new Set(keep.map(([id]) => id).filter(id => this.matters(id)));        // ratings for everybody, logs and past meetings only for players who could show up on the site
    return { v: 1, through: this.through, P: Object.fromEntries(keep.map(([id, p]) => [id, [r(p.R, 2), p.O.map(v => r(v, 2)), p.C, r(p.S, 6), r(p.V, 6), p.OS.map(v => r(v, 6)), p.OV.map(v => r(v, 6)), p.K, r(p.last, 4), r(p.L, 5), r(p.W, 5), r(p.ld, 4), r(p.fm, 5), p.st, r(p.lr, 3), p.rec.filter(q => q[0] >= this.through / DAY - 40).map(q => [r(q[0], 3), q[1]])]])), people: Object.fromEntries(keep.map(([id]) => { const w = this.people.get(id) || {}; return [id, [w.n || '', w.c || '', w.h || '', w.ht || 0, w.b ?? null, w.rk || 0, w.pts || 0, w.ra || 0]]; })), logs: Object.fromEntries(keep.filter(([id, p]) => have.has(id) && p.last >= this.through / DAY - 420).map(([id]) => [id, this.logs.get(id) || []])), h2h: Object.fromEntries([...this.h2h.entries()].filter(([k]) => k.split('|').every(id => have.has(id)))) };
  }
  static load(s) {
    const b = new Book(); b.through = s.through; Object.entries(s.P).forEach(([id, q]) => b.P.set(id, { R: q[0], O: q[1], C: q[2], S: q[3], V: q[4], OS: q[5], OV: q[6], K: q[7], last: q[8], L: q[9], W: q[10], ld: q[11], fm: q[12], st: q[13], lr: q[14], rec: q[15] })); Object.entries(s.people).forEach(([id, q]) => b.people.set(id, { n: q[0], c: country(q[1]), ...(q[2] ? { h: q[2] } : {}), ...(q[3] ? { ht: q[3] } : {}), ...(q[4] != null ? { b: q[4] } : {}), ...(q[5] ? { rk: q[5], pts: q[6] || null, ra: q[7] } : {}) })); Object.entries(s.logs).forEach(([id, l]) => b.logs.set(id, l)); Object.entries(s.h2h).forEach(([k, l]) => b.h2h.set(k, l)); return b;
  }
}
export const zip = (o) => zlib.gzipSync(JSON.stringify(o), { level: 9 }), unzip = (b) => JSON.parse(zlib.gunzipSync(b));
