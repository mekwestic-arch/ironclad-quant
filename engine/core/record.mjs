// Season record: every week replayed with the site's own lists, plus the file behind "Test an idea".
import { boxOf, gradeLeg, gradeSlip, tally, weekLists, weekSlate } from './replay.mjs';
import { statOf } from './box.mjs';
import { built, wind } from './matchup.mjs';
import { STAT_NAME } from './slate.mjs';
import { etHour, sum } from './util.mjs';
import { SINCE, measure, standing } from './handover.mjs';

export const RECORD_FROM = (year) => year * 100 + 3;         // the first two weeks have too little history to rank anyone
export const LIVE_FROM = Date.parse('2026-12-25T02:50:00Z');   // the site's first reading. A game already on by then can't have saved picks, so it isn't held against that week
export const LISTS = ['match', 'likely', 'td', 'long'];
export const packLeg = (l) => [l.pid, l.s, l.k, +l.p.toFixed(3), l.src, l.v, l.gid];
export const unpackLeg = (a) => ({ pid: a[0], s: a[1], k: a[2], p: a[3], src: a[4], v: a[5], gid: a[6], hit: a[5] == null ? null : a[5] >= a[2] });

// The weekly checklist, the same five as on the NBA side and fixed before looking at any results. Good week = 4 of 5.
export function checklist({ saved, games, lists, board, clv }) {
  const t = lists.reduce((a, l) => ({ n: a.n + l.n, hits: a.hits + l.hits, exp: a.exp + l.exp, units: a.units + l.units, v: a.v + l.sd ** 2 }), { n: 0, hits: 0, exp: 0, units: 0, v: 0 }), roi = t.n ? t.units / t.n : null, all = board.n ? board.units / board.n : null;
  return [saved == null ? null : saved === games, t.n ? t.units > 0 : null, clv == null ? null : clv > 0, t.n ? Math.abs(t.hits - t.exp) <= 2 * Math.sqrt(t.v) : null, roi == null || all == null ? null : roi > all];
}
export function gradeWeek(L, box, boardLegs) {
  const lists = {}, picks = {}; for (const k of LISTS) { const g = (L[k] || []).map(l => gradeLeg(l, box)); lists[k] = tally(g); picks[k] = g.map(packLeg); }
  const slips = (L.slips || []).map(s => { const g = gradeSlip(s, box); return { key: s.key, p: +s.p.toFixed(3), hit: g.hit, legs: g.legs.map(packLeg) }; }), board = tally(boardLegs.map(l => gradeLeg(l, box))); return { lists, picks, slips, board };
}

export const LAB_STATS = ['PASS', 'PTD', 'CMP', 'ATT', 'RUSH', 'CAR', 'R+R', 'RECY', 'REC', 'TD'];
export const LAB_COLS = [['wk', 1], ['pid', 2], ['stat', 1], ['pos', 1], ['line', 2], ['p', 2], ['val', 2], ['rank', 1], ['posRk', 1], ['effRk', 1], ['tdRk', 1], ['flags', 2], ['hits', 1], ['ratio', 1], ['snap', 1], ['spread', 1], ['total', 1], ['opp', 1], ['role', 1], ['rtRk', 1]];
export const FLAG = { home: 1, night: 2, out: 4, cbout: 8, dome: 16, windy: 32, kal: 64, his: 128, gold: 256, back: 512, big: 1024 }, ROLE_BIT = { slot: 1, wide: 2, short: 4, deep: 8, hands: 16, first: 32 };
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return typeof btoa === 'function' ? btoa(s) : Buffer.from(u8).toString('base64'); }, byte = (v) => Math.max(0, Math.min(255, Math.round(v)));
const POSKEY = { 'R+R': 'RUSH', LREC: 'RECY', LRSH: 'RUSH' };

export function buildRecord(S, { from, labFrom = from, live = {}, left = {}, liveFrom = LIVE_FROM, log = () => {} } = {}) {
  const weeks = [...new Set(S.games.map(g => g.wk))].filter(w => w >= Math.min(from, labFrom)), out = [], rows = [], pids = [], pidIx = new Map(), cal = Array.from({ length: 20 }, () => [0, 0, 0]), names = {}, used = [], duel = [];
  const pix = (p) => { if (!pidIx.has(p)) { pidIx.set(p, pids.length); pids.push(p); } return pidIx.get(p); };
  const memo = new Map(), rtOf = (base, pid, pl, opp) => { if (pl.p !== 'W') return 0; const k = `${base.wk}|${pid}`; if (!memo.has(k)) memo.set(k, built(base, pl, 'REC', opp).find(x => x.k === 'rt')?.rk || 0); return memo.get(k); };   // how soft they are on the routes he gets
  weeks.forEach(wk => {
    const n = weekSlate(S, wk); if (!n) return; const box = boxOf(S, wk), wi = used.push(wk) - 1;
    const L = live[wk]?.lists ? live[wk] : null; if (wk >= from && (L || !left[wk])) {      // a week that has begun shows up once one of its games with saved picks is graded
      const lists = L ? L.lists : weekLists(n.slate), boardLegs = n.slate.plays.filter(p => LAB_STATS.includes(p.s)).map(p => ({ gid: p.gid, pid: p.pid, s: p.s, k: p.k, p: p.p, src: p.src })), g = gradeWeek(lists, box, boardLegs), games = n.slate.games.length; const later = L?.tr ? Object.fromEntries(Object.entries(L.tr).filter(([id]) => Date.parse(n.slate.games.find(x => String(x.id) === id)?.start || 0) >= SINCE)) : {}, num = measure(later, box); if (num.length) { const side = (f) => tally(Object.values(later).flatMap(f).map(l => gradeLeg(l, box))); duel.push({ wk, num, own: side(x => (x.by === 't' ? x.alt : x.mine)), alt: side(x => (x.by === 't' ? x.mine : x.alt)) }); }   // own: the formula's list, alt: the trained one's
      const must = L ? n.slate.games.filter(x => Date.parse(x.start) >= liveFrom || (L.ids || []).includes(x.id)).length : games;
      out.push({ wk, src: L ? 'live' : 'replay', games, ...(left[wk] ? { left: left[wk] } : {}), ...(L ? { saved: L.saved, must, clv: L.clv } : {}), ...g, check: checklist({ saved: L ? L.saved : null, games: must, lists: [g.lists.match, g.lists.likely], board: g.board, clv: L ? L.clv : null }) });
      [...LISTS.flatMap(k => g.picks[k]), ...g.slips.flatMap(s => s.legs)].forEach(a => { names[a[0]] = S.names.get(a[0])?.name || String(a[0]); }); log(`${wk} ${games} games, matchups ${g.lists.match.hits}/${g.lists.match.n} (${g.lists.match.exp}), likely ${g.lists.likely.hits}/${g.lists.likely.n} (${g.lists.likely.exp}), touchdowns ${g.lists.td.hits}/${g.lists.td.n} (${g.lists.td.exp})`);
    }
    n.slate.plays.forEach(p => {
      const r = box.get(`${p.gid}|${p.pid}`); if (!r) return; const v = statOf(r, p.s); if (wk >= from) p.rungs.forEach(q => { if (q.src !== 'kal') return; const b = Math.min(19, Math.floor(q.p * 20)); cal[b][0]++; cal[b][1] += q.p; cal[b][2] += v >= q.k ? 1 : 0; });
      if (!LAB_STATS.includes(p.s) || p.u == null) return; const w = n.slate.players.get(p.pid), T = n.base.teams[w.opp], pl = w.pl, g = w.game, run = p.s === 'RUSH' || p.s === 'CAR' || (p.s === 'R+R' && pl.p === 'R') || (p.s === 'TD' && (pl.p === 'R' || pl.p === 'Q')), sp = g.spread == null ? 0 : w.home ? g.spread : -g.spread, cb = (T.cb || []).some(c => c[2] >= 60 && w.oppOuts.includes(c[0])), gone = pl.p === 'Q' ? -p.out.v : p.out.v;   // a missing receiver helps the others and costs the passer
      rows.push([wi, pix(p.pid), LAB_STATS.indexOf(p.s), 'QRWT'.indexOf(pl.p), Math.round(p.line * 2), Math.round(p.p * 1000), Math.max(0, v), p.rank, T.pos[`${pl.p}.${POSKEY[p.s] || p.s}`]?.[1] || 0, run ? T.rk.ypc : T.rk.ypd, run ? T.rk['per.rtd'] : T.rk['per.ptd'],
        (w.home ? FLAG.home : 0) | (etHour(g.start) >= 19 ? FLAG.night : 0) | (gone >= 0.03 ? FLAG.out : 0) | (cb ? FLAG.cbout : 0) | (g.roof === 'dome' || g.roof === 'closed' ? FLAG.dome : 0) | (wind(g) >= 0.4 ? FLAG.windy : 0) | (p.src !== 'line' ? FLAG.kal : 0) | (p.kind && p.big ? FLAG.his : 0) | (pl.mot?.[1] ? FLAG.gold : 0) | (gone <= -0.03 ? FLAG.back : 0) | (p.big ? FLAG.big : 0), p.hits, byte(100 * p.u / p.line), byte(pl.snap?.[0] || 0), byte(sp * 2 + 100), byte((g.total || 44) * 2), n.base.order.indexOf(w.opp), (pl.tg || []).reduce((t, k) => t | (ROLE_BIT[k] || 0), 0), rtOf(n.base, p.pid, pl, w.opp)]);
    });
  });
  const N = rows.length, cols = {}; LAB_COLS.forEach(([name, size], c) => { const a = new Uint8Array(N * size); rows.forEach((r, i) => { a[i * size] = r[c] & 255; if (size === 2) a[i * size + 1] = (r[c] >> 8) & 255; }); cols[name] = b64(a); });
  const total = (k) => { const a = out.map(n => n.lists[k]); return { n: sum(a.map(x => x.n)), hits: sum(a.map(x => x.hits)), exp: +sum(a.map(x => x.exp)).toFixed(1), units: +sum(a.map(x => x.units)).toFixed(1), sd: +Math.sqrt(sum(a.map(x => x.sd ** 2))).toFixed(1) }; };
  const sl = (key) => { const a = out.flatMap(n => n.slips.filter(s => s.key === key && s.hit != null)); return { n: a.length, hits: a.filter(s => s.hit).length, exp: +sum(a.map(s => s.p)).toFixed(1), units: +sum(a.map(s => (s.hit ? 1 / (s.p + 0.02) - 1 : -1))).toFixed(1) }; };
  return { record: { v: 1, from, weeks: out, names, rival: standing(duel), sum: { ...Object.fromEntries(LISTS.map(k => [k, total(k)])), slips: Object.fromEntries(['ladder', 'stack', 'four', 'td', 'match'].map(k => [k, sl(k)])), board: { n: sum(out.map(n => n.board.n)), hits: sum(out.map(n => n.board.hits)), exp: +sum(out.map(n => n.board.exp)).toFixed(1), units: +sum(out.map(n => n.board.units)).toFixed(1) } }, cal: cal.map((c, i) => [i * 5, c[0], c[0] ? +(c[1] / c[0]).toFixed(3) : null, c[0] ? +(c[2] / c[0]).toFixed(3) : null]) },
    lab: { v: 1, n: N, weeks: used, pids, names: Object.fromEntries(pids.map(p => [p, S.names.get(p)?.name || ''])), stats: LAB_STATS, order: null, cols } };
}
void STAT_NAME;
