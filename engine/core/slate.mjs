// The matches ahead, put together: what we know about both players (base) plus today's schedule and prices (live).
import { facts, nudge, onto } from './rate.mjs';
import { onServe, softness, yardstick } from './matchup.mjs';
import { toFive } from './points.mjs';
import { costOf, maxCents } from './price.mjs';
import { OWN, RULE } from './tuned.mjs';
import { DAY, HOUR, SF, clamp, expit, logit } from './util.mjs';

export const started = (m, now) => !!m.lock || m.state !== 'pre' || Date.parse(m.start) <= now - 6 * HOUR;
// Our own chance, from ratings and facts alone
export function ownChance(f, sex, bo) { const w = OWN[sex]; let z = 0; for (const k of Object.keys(w)) z += w[k] * f[k]; const p = expit(z); return clamp(bo === 5 ? (p >= .5 ? toFive(p) : 1 - toFive(1 - p)) : p, .01, .99); }
// players: Map of id -> player. yard: a function giving the yardstick for (sex, surface, second tier)
export function buildMatch(m, players, yard, { rule = RULE } = {}) {
  const A = players.get(m.a) || null, B = players.get(m.b) || null, s = SF[m.sf], t = Date.parse(m.start), known = A?.S != null && B?.S != null, f = known ? facts(A, B, m.sex, m.sf, t) : null, k = m.q ? clamp((m.q[0] + m.q[1]) / 200, .01, .99) : null, own = f ? ownChance(f, m.sex, m.bo) : null, tour = m.lv >= 2, src = k != null ? 'kal' : own != null ? 'own' : null, base = k ?? own;
  const p = m.fz ? m.fz[0] : base == null ? null : k != null && tour && f ? expit(logit(k) + nudge(f, rule)) : base, y = known ? yard(m.sex, s, m.lv === 1) : null, M = { ...m, t, f, k, own, p, src, tour };
  const flip = (g) => (g ? { ...g, ze: -g.ze, ea: g.eb, eb: g.ea, elo: -g.elo, sr: -g.sr, points: -g.points, luck: -g.luck, la: g.lb, lb: g.la, surface: -g.surface, young: -g.young, old: -g.old, idle: -g.idle, away: -g.away, rhythm: -g.rhythm, newer: -g.newer, rank: -g.rank, aa: g.ab, ab: g.aa, ra: g.rb, rb: g.ra } : null);
  M.sides = [0, 1].map(i => { const me = i ? B : A, foe = i ? A : B, q = m.q ? (i ? [+(100 - m.q[1]).toFixed(1), +(100 - m.q[0]).toFixed(1)] : m.q) : null, c = p == null ? null : i ? 1 - p : p, kk = k == null ? null : i ? 1 - k : k, stub = (x, n, c0, id) => x || { n, c: c0, id, S: null };
    const S = { id: `${m.id}.${i}`, m: M, i, pid: i ? m.b : m.a, oid: i ? m.a : m.b, pl: stub(me, i ? m.nb : m.na, i ? m.cb : m.ca), foe: stub(foe, i ? m.na : m.nb, i ? m.ca : m.cb), p: c, k: kk, gap: c != null && kk != null ? c - kk : null, bid: q?.[0] ?? null, ask: q?.[1] ?? null, src, max: maxCents(c, src || 'own'), f: i ? flip(f) : f, soft: y?.n >= 20 ? softness(y, foe, s) : null, h2h: m.h2h ? (i ? [m.h2h[1], m.h2h[0]] : m.h2h) : null, home: m.home ? (i ? -m.home : m.home) : 0, sv: known ? [onServe(m.sex, s, me, foe), 1 - onServe(m.sex, s, foe, me)] : null };
    S.cost = S.ask != null ? costOf(S.ask) : null; return S; });
  return M;
}
export function buildSlate(base, live, opt = {}) {
  const players = onto(base.players, live.played || []), memo = new Map(), day = Date.parse(live.at || Date.now()) / DAY, yard = (sex, s, second) => { const k = `${sex}${s}${second ? 2 : 1}`; let y = memo.get(k); if (!y) memo.set(k, y = yardstick(players, sex, s, second, day)); return y; };
  const matches = [...(live.matches || [])].sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id)).map(m => buildMatch(m, players, yard, opt)); return { at: live.at, matches, sides: matches.flatMap(m => m.sides), players, yard };
}
