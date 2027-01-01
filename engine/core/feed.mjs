// Puts one "live" file together from fresh pages: which games are on, tonight's lines and prices, who is out.
// The GitHub job does this every 5 to 15 minutes; the website does the same by itself if that file is late.
import { nameKey } from './util.mjs';
import { isOut } from './espn.mjs';
import { TEAMS } from './teams.mjs';
import { implied } from './price.mjs';
import { novigByGame } from './novig.mjs';

const KEEP_MILES = new Set(['PTS', 'REB', 'AST', '3PM', 'P+A', 'P+R', 'PRA']);
export const started = (g, now) => g.state !== 'pre' || Date.parse(g.start) <= now;
// The night to show: the first day that still has a game to play or running. Games count as over once ESPN says so. One that was stopped halfway
// and never got finished doesn't keep the site on yesterday: nine hours after its tip it no longer counts.
export function pickDay(boards, now) { for (const d of Object.keys(boards).sort()) { if (boards[d].some(g => !g.done && !g.off && TEAMS[g.home] && TEAMS[g.away] && now - Date.parse(g.start) < 9 * 3600e3)) return d; } return null; }
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
export const kalshiCode = (day, away, home) => `${day.slice(2, 4)}${MON[+day.slice(4, 6) - 1]}${day.slice(6)}${away}${home}`;
export function pidByName(base, teams) { const m = new Map(), set = new Set(teams); Object.entries(base?.players || {}).forEach(([id, p]) => { if (set.has(p.t)) m.set(nameKey(p.n), +id); }); return m; }

// props: { gameId: { main, miles } } fresh ones only. kal: { code: { q: { 'name|PTS': [[k, bid, ask]] } } }. prev: the last live file.
export function buildLive({ base, boards, props = {}, injuries = null, kal = null, kalAt = null, nov = null, novAt = null, prev = null, now = Date.now() }) {
  const day = pickDay(boards, now); if (!day) return null; const old = new Map((prev?.day === day ? prev.games : []).map(g => [g.id, g])), iso = new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const outNow = (teams) => (injuries || prev?.inj || []).filter(x => isOut(x.status) && teams.includes(base?.players?.[x.pid]?.t || x.team)).map(x => x.pid).sort((a, b) => a - b);
  const onNovig = nov ? novigByGame(nov, base, boards[day]) : null;   // nov: Novig's markets as they come
  const games = boards[day].filter(g => !g.off && TEAMS[g.home] && TEAMS[g.away]).sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id).map(g => {
    const was = old.get(g.id), live = started(g, now), o = { id: g.id, start: g.start, ...(g.tbd ? { tbd: 1 } : {}), home: g.home, away: g.away, neutral: g.neutral, tv: g.tv, rec: g.rec, spread: g.spread ?? was?.spread ?? null, total: g.total ?? was?.total ?? null };
    if (live && was) return { ...o, spread: was.spread ?? o.spread, total: was.total ?? o.total, main: was.main, miles: was.miles, kal: was.kal, nov: was.nov, linesAt: was.linesAt, kalAt: was.kalAt, novAt: was.novAt, outs: was.outs || outNow([g.home, g.away]), ...(was.tr ? { tr: was.tr } : {}), ...(was.mn ? { mn: was.mn } : {}), lock: 1 };   // after tip the pregame lines stay as they were
    o.outs = outNow([g.home, g.away]); const got = props[g.id], f = got && !got.main.length && was?.main?.length && now - Date.parse(was.linesAt) < 2 * 3600e3 ? null : got;   // a page that comes back empty for a moment doesn't wipe the lines
    if (f) { const miles = {}; f.miles.forEach(([pid, s, k, am]) => { const p = implied(am); if (KEEP_MILES.has(s) && p >= 0.045 && p <= 0.965) (miles[`${pid}|${s}`] = miles[`${pid}|${s}`] || []).push([k, am]); }); o.main = f.main.slice().sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1])); o.miles = Object.fromEntries(Object.keys(miles).sort().map(k => [k, miles[k].sort((a, b) => a[0] - b[0])])); o.linesAt = iso; }
    else { o.main = was?.main || []; o.miles = was?.miles || {}; o.linesAt = was?.linesAt || null; }
    const q = kal?.[kalshiCode(day, g.away, g.home)]?.q;
    if (q) { const ids = pidByName(base, [g.home, g.away]), out = {}; Object.entries(q).forEach(([key, rows]) => { const [n, s] = key.split('|'), pid = ids.get(n); if (pid) out[`${pid}|${s}`] = rows; }); o.kal = Object.fromEntries(Object.keys(out).sort().map(k => [k, out[k]])); o.kalAt = kalAt || iso; }
    else { const ok = was?.kalAt && now - Date.parse(was.kalAt) < 45 * 60e3; o.kal = ok ? was.kal : {}; o.kalAt = ok ? was.kalAt : null; }   // an old Kalshi price is worse than none, here and on the page
    if (onNovig) { o.nov = onNovig[g.id] || {}; o.novAt = novAt || iso; } else { o.nov = was?.nov || {}; o.novAt = was?.novAt || null; }
    if (was?.tr) o.tr = was.tr; if (was?.mn) o.mn = was.mn;   // the trained numbers and the minutes; the job works them out again right after this
    return o;
  });
  const teams = new Set(games.flatMap(g => [g.home, g.away])), inj = injuries ? injuries.map(x => ({ ...x, team: base?.players?.[x.pid]?.t || x.team })).filter(x => teams.has(x.team)).map(({ pid, name, team, status, note, what, back, at }) => ({ pid, name, team, status, note, what, back, at })).sort((a, b) => a.pid - b.pid) : prev?.inj || [];
  return { v: 4, at: iso, day, games, inj, injAt: injuries ? iso : prev?.injAt || null };
}

// What the job alone works out and a page can't: the settled Likely list, the picks and slips saved at the tips, the coming schedule. A page that
// reads ESPN itself keeps them from the last file of the same day, so tapping Refresh never changes a settled list.
export const carry = (was, now) => { if (was && now && was.day === now.day) ['hold', 'picks', 'slips', 'early', 'mix', 'surest', 'unders', 'sched'].forEach(k => { if (was[k] !== undefined && now[k] === undefined) now[k] = was[k]; }); return now; };
