// How soft an opponent is on this surface, and why a player should win or lose, in plain words.
// Softness goes from 1 to 100: where this opponent would stand among the tour's top 100 on this surface, hardest first. 100 is the softest.
// At second-tier events the yardstick is players ranked 101 to 400, or everybody there would be a 100.
import { DAY, SF, SURFACE, clamp } from './util.mjs';
import { shortName } from './names.mjs';
import { SRV } from './tuned.mjs';
export const serveOn = (p, s) => p.S + p.OS[s], returnOn = (p, s) => p.V + p.OV[s], allOn = (p, s) => serveOn(p, s) + returnOn(p, s);
export const SOFT = 75, HARD = 25, VERY_SOFT = 85;
export const word = (r) => (r == null ? 'Unknown' : r >= 90 ? 'Very soft' : r >= SOFT ? 'Soft' : r > 60 ? 'Fairly soft' : r >= 40 ? 'Average' : r > HARD ? 'Fairly tough' : r > 10 ? 'Tough' : 'Very tough');
// The yardstick: { all, serve, ret } sorted from hardest to softest
export function yardstick(players, sex, s, second = false, day = null) {
  const lo = second ? 101 : 1, hi = second ? 400 : 100, l = []; for (const [id, p] of players) if (id[0] === sex && p.rk >= lo && p.rk <= hi && p.S != null && (day == null || day - p.last < 240)) l.push(p);
  const f = (g) => l.map(p => g(p, s)).sort((a, b) => b - a); return { n: l.length, all: f(allOn), serve: f(serveOn), ret: f(returnOn) };
}
export function place(list, v) { if (!list.length) return null; let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m] > v) lo = m + 1; else hi = m; } return clamp(Math.round(1 + 99 * lo / Math.max(1, list.length - 1)), 1, 100); }
export const softness = (y, foe, s) => ({ all: place(y.all, allOn(foe, s)), serve: place(y.serve, serveOn(foe, s)), ret: place(y.ret, returnOn(foe, s)) });
// Points he should win on his own serve, and on the other player's
export const onServe = (sex, s, A, B) => SRV[sex].mu[s] + serveOn(A, s) - returnOn(B, s);

const last = shortName, HIS = { m: ['he', 'his', 'him', 'He'], w: ['she', 'her', 'her', 'She'] };
export const lastName = last;
const hours = (m) => `about ${(m / 60).toFixed(1)} hours`;
// x: one side of a match from slate.mjs. -> [{ s: 1 good, -1 bad, 0 just so you know, t: text, k: key }]
export function reasons(x) {
  const { m, pl, foe, f, soft } = x, [he, his, him, He] = HIS[m.sex], on = SURFACE[m.sf].toLowerCase().replace('indoor hard', 'indoor courts').replace(/^hard$/, 'hard courts'), who = last(pl.n), opp = last(foe.n), out = [], add = (s, w, t, k) => out.push({ s, w, t: t[0].toUpperCase() + t.slice(1), k }); if (!f) return [{ s: 0, w: 0, t: `Not enough is known about ${pl.S == null ? who : opp} to compare them.`, k: 'none' }];
  // what prices tend to miss: the part that has paid
  if (m.lv >= 2) {
    if (f.points >= .12 || f.luck <= -.1) add(1, 5 + 8 * Math.max(f.points, -f.luck), f.luck <= -.1 && f.la != null && f.la < -.04 ? `${who} has been unlucky: ${he} won points often enough to have better results. That tends to even out.` : f.luck <= -.1 ? `${opp} has been lucky lately, winning more than ${his === 'his' ? 'his' : 'her'} points deserved. That tends to even out.` : `${who} is better on points than ${his} results show, and prices follow results.`, 'points');
    else if (f.points <= -.12 || f.luck >= .1) add(-1, 5 + 8 * Math.max(-f.points, f.luck), f.luck >= .1 && f.la != null && f.la > .04 ? `${who} has been lucky lately, winning more than ${his} points deserved. That tends to even out.` : f.luck >= .1 ? `${opp} has been unlucky lately and is better than ${his} results.` : `${opp} is better on points than ${his} results show, and prices follow results.`, 'points');
    if (f.aa != null && f.aa < 22.5 && f.young >= 1.5) add(1, 3 + f.young / 3, `At ${Math.floor(f.aa)}, ${he} is still getting better, and prices are slow to notice.`, 'young'); else if (f.ab != null && f.ab < 22.5 && f.young <= -1.5) add(-1, 3 - f.young / 3, `${opp} is only ${Math.floor(f.ab)} and still getting better.`, 'young');
  }
  if (f.ra > 20.9 && f.ra < 400) add(-1, f.ra > 60 ? 5.5 : 4, f.ra > 60 ? `First match in ${Math.round(f.ra)} days. Players usually need one to find their feet.` : `No match in ${Math.round(f.ra)} days.`, 'idle'); if (f.rb > 20.9 && f.rb < 400) add(1, f.rb > 60 ? 5.5 : 4, `${opp} hasn't played in ${Math.round(f.rb)} days.`, 'idle');
  // the matchup itself
  if (soft) {
    const a = soft.all; if (a >= SOFT) add(1, 3 + (a - 70) / 12, `${opp} is a soft opponent on ${on}: easier than ${a >= 100 ? (m.lv === 1 ? 'anybody else' : 'anybody') : a - 1} ${m.lv === 1 ? (a >= 100 ? 'at this level' : 'of 100 players at this level') : a >= 100 ? 'in the top 100' : 'of the top 100'}.`, 'soft'); else if (a <= HARD) add(-1, 3 + (30 - a) / 10, `${opp} is one of the hardest to beat on ${on}: ${a === 1 ? `nobody ${m.lv === 1 ? 'at this level' : 'in the top 100'} is better` : `only ${a - 1} of ${m.lv === 1 ? '100 players at this level' : 'the top 100'} ${a === 2 ? 'is' : 'are'} better`}.`, 'soft');
    if (soft.ret >= 80 && soft.ret - a > -20) add(1, 2 + (soft.ret - 75) / 20, `${opp} doesn't hurt big serves: ${ordinalOf(soft.ret)} of 100 at returning.`, 'ret'); else if (soft.ret <= 15) add(-1, 2.2, `${opp} is one of the best returners (${ordinalOf(soft.ret)} of 100), so holding serve will be hard.`, 'ret');
    if (soft.serve >= 80 && soft.serve - a > -20) add(1, 2 + (soft.serve - 75) / 20, `${opp}'s serve is easy to break (${ordinalOf(soft.serve)} of 100).`, 'serve'); else if (soft.serve <= 15) add(-1, 2.2, `${opp} has one of the best serves (${ordinalOf(soft.serve)} of 100), so there will be few chances to break.`, 'serve');
  }
  const s = SF[m.sf], own = pl.O[s], op = foe.O[s]; if (f.surface >= .15) add(1, 2.4 + f.surface, own >= -op ? `${who} plays better on ${on} than elsewhere.` : `${opp} is weaker on ${on} than elsewhere.`, 'surface'); else if (f.surface <= -.15) add(-1, 2.4 - f.surface, -own >= op ? `${who} is weaker on ${on} than elsewhere.` : `${opp} plays better on ${on} than elsewhere.`, 'surface');
  // workload and health
  const day = Date.parse(m.start) / DAY, y = (p) => p.rec?.filter(r => day - r[0] <= 1.6 && day - r[0] > .2).reduce((q, r) => q + r[1], 0) || 0, h1 = y(pl), h2 = y(foe); if (h1 >= 150) add(-1, 1.6, `Long match last time out: ${hours(h1)}.`, 'tired'); if (h2 >= 150) add(1, 1.6, `${opp} is coming off ${hours(h2)} on court.`, 'tired');
  if (pl.lr && day - pl.lr <= 30) add(-1, 2.6, `${He} stopped injured ${Math.max(1, Math.round(day - pl.lr))} days ago.`, 'hurt'); if (foe.lr && day - foe.lr <= 30) add(1, 2.6, `${opp} stopped injured ${Math.max(1, Math.round(day - foe.lr))} days ago.`, 'hurt');
  if (pl.st >= 5) add(0, 1.2, `${who} has won ${pl.st} in a row.`, 'run'); else if (pl.st <= -3) add(0, 1.2, `${who} has lost ${-pl.st} in a row.`, 'run'); if (foe.st >= 5) add(0, 1.1, `${opp} has won ${foe.st} in a row.`, 'run2'); else if (foe.st <= -3) add(0, 1.1, `${opp} has lost ${-foe.st} in a row.`, 'run2');
  const h = x.h2h; if (h && h[0] + h[1] > 0) add(0, 1.4, h[0] === h[1] ? `They have split ${h[0] + h[1]} meetings.` : `${h[0] > h[1] ? who : opp} leads ${Math.max(h[0], h[1])} to ${Math.min(h[0], h[1])} in past meetings.`, 'h2h');
  if (x.home) add(0, .8, `${x.home > 0 ? who : opp} plays at home. Home players have won a little less often than their prices said.`, 'home'); void him; void clamp;
  return out.sort((a, b) => b.w - a.w);
}
const ordinalOf = (n) => { const v = n % 100, s = ['th', 'st', 'nd', 'rd']; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
