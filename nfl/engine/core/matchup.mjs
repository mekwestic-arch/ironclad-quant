// How much this week's opponent, and everything else known before kickoff, moves a player off his usual numbers.
// Weights fitted on 100,000 player stat lines from 2020 to 2025, then checked on 2026 games they had never seen (they held up).
// They describe how he will play. They are not a promise that the betting line is wrong.
// Receivers, December 2026: which routes he gets, how much he is thrown to and how often he lines up inside were tested on seven seasons.
// Each season was predicted from the other six. Together they order a receiver's catches against this week's defense clearly better than the
// parts of the field did, in every one of the three periods tried. For yards the routes help only a little, so they count for less there.
import { ordinal } from './util.mjs';
import { teamName } from './teams.mjs';
import { ZONE_SHARE, ZONE_YPT } from './ratings.mjs';
import { INSIDE, KINDS_R, RT_CATCH, RT_SHARE, inside, part, zVol } from './roles.mjs';

// pos: this defense against his position; the rest: per throw or per run, adjusted for schedule; zone: the parts of the field he works;
// rt: the routes he gets; vol: whether they struggle more with receivers who are thrown to a lot; side: with slot or outside receivers.
export const W = {
  RECY: { W: { pos: .28, ypd: .1, zone: .35, rt: .6 }, T: { pos: .27, ypd: .74 }, R: { pos: .25, ypd: .32 } }, REC: { W: { pos: .33, psuc: .26, rt: 1.5, vol: .3, side: .15 }, T: { pos: .26, psuc: 1.26 }, R: { pos: .32, psuc: .96 } },
  RUSH: { R: { all: .22, ypc: .77, rsuc: .92 }, Q: { pos: .1, rsuc: .8 }, W: { all: .22, ypc: .77 } }, CAR: { R: { pos: .4, rsuc: .79 }, Q: { rsuc: .5 } },
  PASS: { Q: { pos: .28, ypd: .19, sack: -1.45 } }, PTD: { Q: { pepa: .65, pos: .1 } }, CMP: { Q: { pos: .33, psuc: .51 } }, ATT: { Q: { pos: .22 } }, INT: { Q: { pos: .35 } },
  TD: { R: { pos: .2, repa: .57 }, W: { pos: .16, ypd: .26 }, T: { pos: .11, ypd: .97 }, Q: { rsuc: .8 } }, LREC: { W: { pos: .16, ypd: .13, zone: .52 }, T: { pos: .16, ypd: .3 }, R: { pos: .16, ypd: .3 } }, LRSH: { R: { all: .12, ypc: 1.0 }, Q: { rsuc: .5 } }, KP: { K: { pepa: .3, repa: .3 } }
};
export const PARTS = { PASS: ['PASS'], PTD: ['PTD'], CMP: ['CMP'], ATT: ['ATT'], INT: ['INT'], RUSH: ['RUSH'], CAR: ['CAR'], RECY: ['RECY'], REC: ['REC'], TD: ['TD'], LREC: ['LREC'], LRSH: ['LRSH'], KP: ['KP'], 'R+R': ['RUSH', 'RECY'], 'P+R': ['PASS', 'RUSH'] };
export const SOFT = 26, GOOD = 21, TOUGH = 7, TEAMS_N = 32;
const POSKEY = { LREC: 'RECY' }, LG = { ypd: 6.3026, ypc: 4.1078 }, CAP = .1;   // CAP: past 10% the top-receiver effect stopped growing in the tests

export const usual = (pl, s) => (pl?.u && PARTS[s] ? PARTS[s].reduce((t, k) => t + (pl.u[k] || 0), 0) : null);
const zoneLift = (z, share, pos) => { const w = share.map((s, i) => s * ZONE_YPT[i]), b = ZONE_SHARE[pos].map((s, i) => s * ZONE_YPT[i]), tw = w.reduce((a, v) => a + v, 0) || 1, tb = b.reduce((a, v) => a + v, 0); return z.reduce((t, v, i) => t + v[0] * (w[i] / tw - b[i] / tb), 0); };
// The same for the routes he gets: catches this defense gives up on each, against an average receiver's mix.
const routeLift = (f, share, pos) => { const w = share.map((s, i) => s * RT_CATCH[i]), b = RT_SHARE[pos].map((s, i) => s * RT_CATCH[i]), tw = w.reduce((a, v) => a + v, 0) || 1, tb = b.reduce((a, v) => a + v, 0); return f.reduce((t, v, i) => t + v * (w[i] / tw - b[i] / tb), 0); };
// What this defense adds or takes away, piece by piece: [[piece, share of his usual], ...]. The rank is their sum against all 32.
function pieces(base, pl, s, opp) {
  const T = base.teams[opp], w = W[s]?.[pl.p], out = []; if (!T || !w) return null;
  if (w.pos) out.push(['pos', w.pos * (T.pos[`${pl.p}.${POSKEY[s] || s}`]?.[0] ?? 0)]); if (w.all) out.push(['all', w.all * (T.pos['A.RUSH']?.[0] ?? 0)]);
  if (w.ypd) out.push(['ypd', w.ypd * Math.log1p(T.eff.ypd / LG.ypd)]); if (w.ypc) out.push(['ypc', w.ypc * Math.log1p(T.eff.ypc / LG.ypc)]); for (const k of ['psuc', 'pepa', 'rsuc', 'repa', 'sack']) if (w[k]) out.push([k, w[k] * T.eff[k]]);
  if (w.zone && pl.zs) out.push(['zone', w.zone * zoneLift(T.zone, pl.zs, pl.p)]); if (w.rt && pl.rt && T.rt) out.push(['rt', w.rt * routeLift(T.rt, pl.rt, pl.p)]);
  if (w.vol && T.vol != null) out.push(['vol', w.vol * CAP * Math.tanh(T.vol * zVol(pl.u.TGT ?? 0) / CAP)]); if (w.side && T.vs && pl.sl) { const q = inside(pl.sl[0]); out.push(['side', w.side * (q * T.vs.slot[0][2] + (1 - q) * T.vs.wide[0][2] - (T.pos['W.REC']?.[0] ?? 0))]); } return out;
}
const liftOne = (base, pl, s, opp) => { const l = pieces(base, pl, s, opp); return l && l.reduce((t, x) => t + x[1], 0); };
const blend = (pl, s, f) => { const p = PARTS[s]; if (!p) return null; if (p.length === 1) return f(p[0]); const vs = p.map(f), tot = p.reduce((t, k) => t + (pl.u[k] || 0), 0); return tot > 0 ? p.reduce((t, k, i) => t + (pl.u[k] || 0) * (vs[i] ?? 0), 0) / tot : null; };
// Share added to (or taken off) his usual by this defense: 0.06 = 6% more than usual.
export const lift = (base, pl, s, opp) => (pl?.u ? blend(pl, s, k => liftOne(base, pl, k, opp)) : null);
// This opponent among all 32 defenses, seen from this player and stat: 1 = toughest, 32 = softest.
export function matchRank(base, pl, s, opp) { const mine = lift(base, pl, s, opp); if (mine == null) return null; let r = 1; for (const t of base.order) if (t !== opp && lift(base, pl, s, t) < mine) r++; return r; }
// The same, for showing: every piece with its rank among the 32 (seen from him) and what it is worth to him in yards, catches and so on.
export function built(base, pl, s, opp) {
  if (!pl?.u || !PARTS[s]) return []; return PARTS[s].flatMap(k => { const mine = pieces(base, pl, k, opp); if (!mine) return []; const u = pl.u[k] || 0, all = base.order.map(t => pieces(base, pl, k, t)); return mine.map(([p, v], i) => ({ s: k, k: p, v: v * u, rk: 1 + all.filter(l => l[i][1] < v - 1e-12).length })); });
}
export const word = (rk) => (rk == null ? '' : rk >= 30 ? 'Very soft' : rk >= SOFT ? 'Soft' : rk >= GOOD ? 'Good' : rk <= 3 ? 'Very tough' : rk <= TOUGH ? 'Tough' : 'Average');

// ---------------------------------------------------------------- teammates out or back, the quarterback, the weather, the game itself
const OUTW = { RECY: { W: ['vt', .66], T: ['vt', .45], R: ['vt', .43] }, REC: { W: ['vt', .62], T: ['vt', .31], R: ['vt', .44] }, LREC: { W: ['vt', .3], T: ['vt', .3], R: ['vt', .3] }, RUSH: { R: ['vc', 1.12] }, CAR: { R: ['vc', 1.13] }, LRSH: { R: ['vc', .6] }, TD: { R: ['vc', .95], W: ['vt', .55], T: ['vt', .15] }, PASS: { Q: ['vt', -.32] }, PTD: { Q: ['vt', -.37] }, CMP: { Q: ['vt', -.22] }, ATT: { Q: ['vt', -.25] } };
const BACK = { vt: .8, vc: .83 };                           // a returning man takes back about as much as his absence gave (and gives a quarterback back about as much as it cost him)
// roles: who on this team usually gets the ball. rs = how many of the last three games he played (gone for weeks = already in everyone's usual).
// outs.unsure: men who missed games lately and whom nobody expects yet (listed as questionable, or no line while his team has them). They are not "back".
export function absent(base, team, outs = []) {
  const gone = new Set(outs); let T = 0, C = 0, vt = 0, vc = 0, bt = 0, bc = 0; const who = [], back = [];
  for (const [id, q] of base.byTeam[team] || []) { const tg = q.u?.TGT || 0, cr = q.p === 'R' ? q.u?.CAR || 0 : 0; if (q.old) continue; T += tg; C += cr; if (gone.has(id)) { vt += tg * q.rs; vc += cr * q.rs; if (q.rs > 0 && (tg >= 2 || cr >= 4)) who.push(id); } else if (q.rs < 1 && !outs?.unsure?.has(id)) { bt += tg * (1 - q.rs); bc += cr * (1 - q.rs); if (tg >= 3 || cr >= 5) back.push(id); } }
  return { vt: T > 0 ? vt / T : 0, vc: C > 0 ? vc / C : 0, bt: T > 0 ? bt / T : 0, bc: C > 0 ? bc / C : 0, who, back };
}
export function outLift(base, pid, pl, s, outs) {
  if (!pl?.u || !PARTS[s]) return { v: 0, who: [], back: [] }; const list = (outs || []).filter(q => q !== pid); list.unsure = outs?.unsure; const a = absent(base, pl.t, list), f = (k) => { const w = OUTW[k]?.[pl.p]; if (!w) return 0; const [key, c] = w, b = key === 'vt' ? a.bt : a.bc, mine = pl.rs < 1 ? 0 : 1; return c * (a[key] - BACK[key] * b * mine); }, v = blend(pl, s, f) || 0;
  const P = base.players, run = PARTS[s].every(k => k === 'RUSH' || k === 'CAR' || k === 'LRSH') || (s === 'TD' && pl.p === 'R') || (s === 'R+R' && pl.p === 'R'), pick = (l) => l.filter(q => q !== pid && (run ? P[q].p === 'R' && P[q].u.CAR >= 4 : P[q].u.TGT >= 2)).sort((x, y) => (run ? P[y].u.CAR * P[y].rs - P[x].u.CAR * P[x].rs : P[y].u.TGT * P[y].rs - P[x].u.TGT * P[x].rs));
  return { v, who: pick(a.who), back: pick(a.back), run };
}
// Quarterback change: today's passer against whoever threw most of this team's recent passes, per attempt.
export function qbChange(base, team, qb) { const T = base.teams[team], q = base.players[qb]; if (!T?.qb || !q || !T.qb[0] || T.qb[0] === qb || q.p !== 'Q') return null; const mine = q.ypa ?? 6.2, was = T.qb[1]; return { from: T.qb[0], to: qb, v: Math.max(-.35, Math.min(.2, Math.log(mine / was))) }; }
// His team's usual passer is out and nobody has a passing line yet: count on an ordinary backup.
export function qbUnknown(base, team, outs = []) { const q = base.teams[team]?.qb; return q?.[0] && outs.includes(q[0]) ? { from: q[0], to: null, v: Math.max(-.35, Math.min(0, Math.log(6.2 / q[1]))) } : null; }
// Yards a carry as they really happened (the rank below uses runs capped at 25 yards, because one long run says little about the next).
export const perCarry = (T) => { const n = (T.dir || []).reduce((s, d) => s + d[1], 0); return n > 0 ? T.dir.reduce((s, d) => s + d[0] * d[1], 0) / n : T.per.ypc[0]; };
export const wind = (g) => (!g || g.roof === 'dome' || g.roof === 'closed' ? 0 : Math.max(0, Math.min(15, (g.wind ?? 0) - 10)) / 10);
const DOME = { RECY: { W: .055, T: 0, R: 0 }, REC: { W: .035, T: 0, R: 0 }, LREC: { W: .04, T: .04, R: 0 }, TD: { W: .12, T: .02, R: .04 } }, WINDY = { RECY: { W: -.13, T: -.17, R: 0 }, REC: { W: -.06, T: -.16, R: -.02 }, LREC: { W: -.11, T: -.11, R: 0 }, PASS: { Q: -.13 }, CMP: { Q: -.1 }, ATT: { Q: -.06 }, PTD: { Q: -.25 }, TD: { W: -.08, T: -.08, R: 0 } }, QB = { RECY: { W: .37, T: .18 }, REC: { W: .1, T: .04 }, LREC: { W: .3, T: .2 } }, FAV = { RUSH: { R: .03 }, CAR: { R: .012 }, TD: { R: .05 }, RECY: { W: .01, T: .015 }, INT: { Q: -.06 } }, TOT = { RECY: { W: .025, T: .02, R: .08 }, REC: { W: .03, T: .01, R: .05 }, RUSH: { R: -.035 }, CAR: { R: -.03 }, ATT: { Q: .025 }, CMP: { Q: .02 } }, IMP = { TD: { R: .55, W: .6, T: .7, Q: .5 }, PTD: { Q: .26 }, KP: { K: .35 } };
export function envLift(pl, s, { game, fav = 0, qb = null } = {}) {
  if (!pl?.u || !PARTS[s] || !game) return 0; const dome = game.roof === 'dome' || game.roof === 'closed', w = wind(game), tot = game.total ? (game.total - 44) / 7 : 0, imp = game.total ? Math.log(Math.max(8, Math.min(40, game.total / 2 + fav / 2)) / 22.5) : 0, p = pl.p;
  return blend(pl, s, k => (dome ? DOME[k]?.[p] || 0 : 0) + w * (WINDY[k]?.[p] || 0) + (qb ? qb.v * (QB[k]?.[p] || 0) : 0) + fav / 7 * (FAV[k]?.[p] || 0) + tot * (TOT[k]?.[p] || 0) + imp * (IMP[k]?.[p] || 0)) || 0;
}

// ---------------------------------------------------------------- the corners he'll see
// Kept as information only: across eight seasons, a corner's past numbers added nothing you could measure once the team's defense was known.
export function corners(base, opp, oppOuts = []) {
  const T = base.teams[opp]; if (!T?.cb?.length) return null; const gone = new Set(oppOuts), list = T.cb.filter(c => !gone.has(c[0])), out = T.cb.filter(c => gone.has(c[0]) && c[2] >= 60);
  return { top: list.slice(0, 3).map(c => ({ pid: c[0], n: c[1], snap: c[2], tgt: c[3], ypt: c[4], td: c[5] })), out: out.map(c => ({ pid: c[0], n: c[1], snap: c[2] })) };
}

// Which of them, and about how often: the slot corner whenever he lines up inside; outside, the two others by the side each one keeps to.
// Corners do keep to a side (their first and second half of a season agree); receivers mostly work both. -> [{ ...corner, in, left, share }], most often first
export function sees(base, pl, opp, oppOuts = []) {
  const T = base.teams[opp]; if (!T?.cb?.length || !pl?.sl) return null; const gone = new Set(oppOuts), on = T.cb.filter(c => !gone.has(c[0])), nk = on.find(c => c[7] === 'N') || null, two = on.filter(c => c !== nk && c[7] !== 'N').slice(0, 2), [s, left] = pl.sl, row = (c, share, more) => ({ pid: c[0], n: c[1], snap: c[2], tgt: c[3], ypt: c[4], td: c[5], cmp: c[9] ?? null, share, ...more }), out = [];
  if (nk) out.push(row(nk, s, { in: true, left: null })); if (two.length === 2) { const [a, b] = two.map(c => c[8] ?? .5), l = a * (1 - b) / (a * (1 - b) + b * (1 - a)); [l, 1 - l].forEach((pl2, i) => out.push(row(two[i], (1 - s) * (left * pl2 + (1 - left) * (1 - pl2)), { in: false, left: pl2 }))); } else if (two.length) out.push(row(two[0], (1 - s) / 2, { in: false, left: two[0][8] ?? .5 }));
  return out.length ? out.sort((x, y) => y.share - x.share) : null;
}
// The receiver this team throws to most, among those who are playing.
export function topTarget(base, team, outs = []) { const l = (base.byTeam?.[team] || []).filter(([id, p]) => p.p === 'W' && !p.old && !outs.includes(id) && (p.u.TGT || 0) >= 4).sort((a, b) => b[1].u.TGT - a[1].u.TGT)[0]; return l ? l[0] : null; }
// How soft this defense is on one kind of use, in catches: -> [rank, how much more or less than usual (or null)]. 32nd is the softest.
export function useRank(T, k) { if (!T?.kd || !T.vs) return null; const c = k === 'first' ? 'no1' : k; if (T.vs[c]) return [T.vs[c][0][1], Math.exp(T.vs[c][0][2]) - 1]; if (k === 'short') return [T.depth[1], null]; if (k === 'deep') return [T.depth[3], null]; const i = KINDS_R.findIndex(x => x[0] === k); return i < 0 ? null : [T.kd[i][1], Math.exp(T.kd[i][0]) - 1]; }

// ---------------------------------------------------------------- the reasons, in plain words
const SPOT = { Q: 'quarterbacks', R: 'running backs', W: 'receivers', T: 'tight ends' }, NOUN = { PASS: 'passing yards', PTD: 'passing touchdowns', CMP: 'completions', ATT: 'attempts', INT: 'interceptions', RUSH: 'rushing yards', CAR: 'carries', RECY: 'receiving yards', REC: 'catches', TD: 'touchdowns' };
const DEEP = ['behind the line', 'on short throws', '10 to 19 yards downfield', 'on throws of 20+ yards'], pct = (v) => `${Math.abs(Math.round(100 * v))}%`, nthMost = (n) => (n === 1 ? 'most' : `${ordinal(n)} most`), nthFew = (n) => (n === 1 ? 'fewest' : `${ordinal(n)} fewest`), and = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0]);
// -> [{ k: kind, s: 1 | -1 | 0, w: weight, t: text }], strongest first
export function reasons(base, { pid, pl, stat, opp, team, outs = [], oppOuts = [], game = null, status = null, line = null, qb = null }) {
  const T = base.teams[opp], out = [], The = `The ${teamName(opp)}`, the = `the ${teamName(opp)}`, parts = PARTS[stat] || []; if (!T || !pl) return out; const add = (k, s, w, t) => out.push({ k, s, w, t }), N = TEAMS_N, P = base.players, throws = parts.some(k => ['PASS', 'PTD', 'CMP', 'RECY', 'REC', 'LREC'].includes(k)), runs = parts.some(k => k === 'RUSH' || k === 'CAR' || k === 'LRSH') || (stat === 'TD' && pl.p === 'R');
  parts.forEach(s0 => { const s = POSKEY[s0] || s0, c = T.pos[`${pl.p}.${s}`]; if (!c || !SPOT[pl.p]) return; const [, rk, raw] = c; if (rk >= 24 || rk <= 9) { const up = raw >= 1; if ((rk >= 24) === up && Math.abs(raw - 1) >= 0.03) add('pos', up ? 1 : -1, 4 + Math.abs(rk - 16.5) / 16 * 4, up ? `${The} let ${SPOT[pl.p]} get ${pct(raw - 1)} more ${NOUN[s]} than usual (${ordinal(rk)} of ${N}).` : `${The} hold ${SPOT[pl.p]} to ${pct(raw - 1)} fewer ${NOUN[s]} than usual (${ordinal(rk)} of ${N}).`); } });
  if (runs && pl.p !== 'Q') { const rk = T.rk.ypc, v = perCarry(T); if (rk >= 25) add('run', 1, 5.4, `${The} give up ${v.toFixed(1)} yards a carry (${ordinal(rk)} of ${N} once you adjust for who they've played).`); else if (rk <= 7) add('run', -1, 5.4, `${The} give up just ${v.toFixed(1)} yards a carry (${ordinal(rk)} of ${N}).`); }
  if (throws) {
    const rk = T.rk.ypd; if (rk >= 26) add('pass', 1, 4.4, `${The} have the ${rk === N ? 'worst' : `${ordinal(N + 1 - rk)} worst`} pass defense per throw.`); else if (rk <= 6) add('pass', -1, 4.4, `${The} have the ${rk === 1 ? 'best' : `${ordinal(rk)} best`} pass defense per throw.`);
    if (pl.zs && pl.p !== 'Q' && !(pl.p === 'W' && stat === 'REC')) { const d = [0, 1, 2, 3].map(k => ({ k, share: Math.round(100 * (pl.zs[k * 3] + pl.zs[k * 3 + 1] + pl.zs[k * 3 + 2])), rk: T.depth[k] })).filter(z => z.share >= (z.k === 3 ? 18 : z.k === 0 ? 25 : 30) && (z.rk >= 25 || z.rk <= 7)).sort((a, b) => b.share * Math.abs(b.rk - 16.5) - a.share * Math.abs(a.rk - 16.5))[0]; if (d) add('zone', d.rk >= 25 ? 1 : -1, 4.6, `${d.share}% of his targets come ${DEEP[d.k]}, where ${the} give up the ${d.rk >= 25 ? nthMost(N + 1 - d.rk) : nthFew(d.rk)} yards.`); }
    if (parts.some(k => k === 'REC' || k === 'RECY' || k === 'LREC') && pl.rt && T.kd && pl.p === 'W') {   // how he is used, against what they give up to it
      const r = KINDS_R.slice(0, 9).map(([, name], i) => ({ name, share: part(pl.rt, i), more: part(pl.rt, i) - part(RT_SHARE[pl.p], i), v: T.kd[i][0], rk: T.kd[i][1] })).filter(z => z.share >= .09 && z.more >= .012 && (z.rk >= 25 || z.rk <= 7)).sort((a, b) => Math.abs(b.v * b.more) - Math.abs(a.v * a.more))[0]; if (r) add('route', r.rk >= 25 ? 1 : -1, 4.9, `${r.name} are ${pct(r.share)} of his throws, more than most, and ${the} give up the ${r.rk >= 25 ? nthMost(N + 1 - r.rk) : nthFew(r.rk)} catches on them.`);
      const q = stat === 'RECY' ? 1 : 0, noun = q ? 'yards' : 'catches', say = (k, w, text) => { const [raw, rk] = T.vs[k][q], up = raw >= 1; if ((rk >= 25 || rk <= 8) && (rk >= 25) === up && Math.abs(raw - 1) >= .05) add(k, up ? 1 : -1, w, text(`get ${pct(raw - 1)} ${up ? 'more' : 'fewer'} ${noun} than usual against ${the} (${ordinal(rk)} of ${N}).`)); };
      if (pl.sl) { if (pl.sl[0] >= .42) say('slot', 5, t => `He works mostly from the slot, and slot receivers ${t}`); else if (pl.sl[0] >= INSIDE) say('slot', 4.5, t => `He lines up in the slot a lot, and slot receivers ${t}`); else if (pl.sl[0] <= .28) say('wide', 4.5, t => `He plays outside, and outside receivers ${t}`); const star = topTarget(base, team || pl.t, outs) === pid, x = (T.vol ?? 0) * zVol(pl.u.TGT ?? 0), n = out.length; if (star && T.vs.no1[q][0] >= 1 === x >= 0) say('no1', 4.8, t => `Top receivers ${t}`); if (!q && out.length === n && Math.abs(x) >= .05 && zVol(pl.u.TGT ?? 0) >= .5) add('no1', x > 0 ? 1 : -1, 4.6, x > 0 ? `${The} have more trouble with the receivers who are thrown to most than with the rest.` : `The receivers who are thrown to most do worse against ${the} than the rest do.`); }
    }
    if (pl.p === 'Q' && T.rk.sack <= 5) add('rush', -1, 4, `${The} sack the quarterback more than almost anyone (${T.rk.sack === 1 ? 'most' : `${ordinal(T.rk.sack)} most`} per dropback).`); else if (pl.p === 'Q' && T.rk.sack >= 28) add('rush', 1, 3.4, `${The} rarely get to the quarterback (${nthFew(N + 1 - T.rk.sack)} sacks per dropback).`);
  }
  if (stat === 'TD') { const run = pl.p === 'R' || pl.p === 'Q', rk = run ? T.rk['per.rtd'] : T.rk['per.ptd'], v = run ? T.per.rtd[0] : T.per.ptd[0]; if (rk >= 25) add('td', 1, 5.6, `${The} allow ${v.toFixed(1)} ${run ? 'rushing' : 'passing'} touchdowns a game (${rk === N ? 'most' : `${ordinal(N + 1 - rk)} most`}).`); else if (rk <= 6) add('td', -1, 5.2, `${The} allow only ${v.toFixed(1)} ${run ? 'rushing' : 'passing'} touchdowns a game.`); if (pl.rz && pl.rz[0] + pl.rz[1] >= 2) add('rz', 1, 3.6, `He gets ${pl.rz[0] >= pl.rz[1] ? `${pl.rz[0].toFixed(1)} targets inside the 20` : `${pl.rz[1].toFixed(1)} carries inside the 10`} a game.`); }
  const o = outLift(base, pid, pl, stat, outs), passer = pl.p === 'Q'; if (!passer && o.v >= 0.015 && o.who.length) { const l = o.who.slice(0, 2), names = l.map(q => P[q].n), a = absent(base, team, outs), sh = Math.round(100 * (o.run ? a.vc : a.vt)); add('out', 1, 5 + Math.min(4, 25 * o.v), `${and(names)} ${names.length > 1 ? 'are' : 'is'} out${sh >= 8 ? `, which frees up about ${sh}% of the ${o.run ? 'carries' : 'targets'}` : ''}.`); } else if (passer && o.v <= -0.025 && o.who.length) add('out', -1, 5, `He's missing ${and(o.who.slice(0, 2).map(q => P[q].n))}.`); else if (passer && o.v >= 0.02 && o.back.length) add('back', 1, 4.4, `He has ${and(o.back.slice(0, 2).map(q => P[q].n))} back.`);
  if (o.back.length && o.v <= -0.015 && !passer) add('back', -1, 4.6, `${P[o.back[0]].n} is back, so there are fewer ${o.run ? 'carries' : 'targets'} to go around.`);
  const c = throws || (stat === 'TD' && pl.p !== 'R') ? corners(base, opp, oppOuts) : null; if (c?.out.length) add('cbout', 1, 4.8, `${The} are missing ${and(c.out.slice(0, 2).map(x => x.n))}${c.out.length > 1 ? ', both starters' : ', a starter'} in the secondary.`);
  if (qb && throws && pl.p !== 'Q') { const a = P[qb.to]?.n, b = P[qb.from]?.n; if (!qb.to && b) add('qb', qb.v < -0.04 ? -1 : 0, 5.2, `${b} is out and nobody has been named at quarterback yet.${qb.v < -0.04 ? ' Receivers usually lose a few yards with a backup.' : ''}`); if (a) add('qb', qb.v < -0.04 ? -1 : qb.v > 0.04 ? 1 : 0, 5.2, `${a} is at quarterback${b ? ` instead of ${b}` : ''}${qb.v < -0.04 ? '. Receivers usually lose yards with a change like this' : ''}.`); }
  if (pl.p === 'Q') { /* a starter plays every snap; a change here only means he missed time */ } else if (pl.snap && pl.snap[2] >= 4 && pl.snap[0] - pl.snap[1] >= 12) add('role', 1, 3.4, `Up to ${pl.snap[0]}% of the snaps in his last three games, from ${pl.snap[1]}%.`); else if (pl.snap && pl.snap[2] >= 4 && pl.snap[1] - pl.snap[0] >= 15) add('role', -1, 3.8, `Down to ${pl.snap[0]}% of the snaps in his last three games, from ${pl.snap[1]}%.`);
  if (game) {
    const w = wind(game), fav = game.spread == null ? 0 : team === game.home ? -game.spread : game.spread; if (throws && w >= 0.4) add('wind', -1, 4.4, `Wind around ${Math.round(game.wind)} mph, which hurts the passing game.`); if (throws && pl.p === 'W' && (game.roof === 'dome' || game.roof === 'closed')) add('dome', 1, 1.8, 'Played indoors, where receivers do a little better.'); if (game.rain && throws && !w) add('rain', -1, 2, `${game.rain} in the forecast.`);
    if (runs && fav >= 6.5) add('fav', 1, 3, `The ${teamName(team)} are favored by ${fav}, and teams that lead run more.`); else if (runs && fav <= -6.5) add('dog', -1, 3.4, `The ${teamName(team)} are ${-fav}-point underdogs, and teams that trail stop running.`);
    if (game.total) { const imp = game.total / 2 + fav / 2; if ((stat === 'TD' || stat === 'PTD' || stat === 'KP') && imp >= 26) add('imp', 1, 4.2, `The ${teamName(team)} are expected to score about ${Math.round(imp)}.`); else if ((stat === 'TD' || stat === 'PTD') && imp <= 18) add('imp', -1, 4.2, `The ${teamName(team)} are expected to score only about ${Math.round(imp)}.`); else if (game.total >= 49.5 && !runs) add('total', 1, 2, `A high-scoring game is expected (total ${game.total}).`); else if (game.total <= 38.5 && !runs) add('total', -1, 2, `A low-scoring game is expected (total ${game.total}).`); }
  }
  if (status) add('status', -1, 7, `Listed as ${status.toLowerCase()}. Make sure he's playing.`);
  if (line != null && line.n >= 6 && line.hits != null) { const r = line.hits / line.n; add('form', r >= .7 ? 1 : r <= .3 ? -1 : 0, r >= .7 || r <= .3 ? 2.2 : .5, stat === 'TD' ? `He scored in ${line.hits} of his last ${line.n} games.` : pl.p === 'Q' ? `He cleared this line in ${line.hits} of the last ${line.n} games he played most of.` : `He cleared this line in ${line.hits} of his last ${line.n} games.`); }
  return out.sort((a, b) => b.w - a.w);
}
