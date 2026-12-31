// Puts one "live" file together from fresh pages: this week's games, lines and prices, the weather, who is out.
// The GitHub job does this through the week; the website does the same by itself if that file is late.
import { etDay, nameKey } from './util.mjs';
import { isOut } from './espn.mjs';
import { KALSHI, TEAMS } from './teams.mjs';

export const started = (g, now) => g.state !== 'pre' || Date.parse(g.start) <= now;
// The week to show: the first one that still has a game to play or running. A game that was stopped halfway and never got finished doesn't keep
// the site on that week: a day after its kickoff it no longer counts.
export function pickWeek(boards, now) { for (const w of Object.keys(boards).sort()) if (boards[w].some(g => !g.done && !g.off && TEAMS[g.home] && TEAMS[g.away] && now - Date.parse(g.start) < 24 * 3600e3)) return +w; return null; }
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'], spell = (t) => KALSHI[t] || [t];
export const kalshiCodes = (start, away, home) => { const d = etDay(start), h = `${d.slice(2, 4)}${MON[+d.slice(4, 6) - 1]}${d.slice(6)}`; return spell(away).flatMap(a => spell(home).map(b => h + a + b)); };
// Kalshi's stats, and one market -> { game, team, num, name, stat, row: [k, bid, ask] }. Both sides must be quoted and not too far apart.
export const SERIES = { KXNFLPASSYDS: 'PASS', KXNFLPASSTDS: 'PTD', KXNFLPASSCOMP: 'CMP', KXNFLPASSATT: 'ATT', KXNFLPASSINT: 'INT', KXNFLRSHYDS: 'RUSH', KXNFLRSHATT: 'CAR', KXNFLRECYDS: 'RECY', KXNFLREC: 'REC', KXNFLRRYDS: 'R+R', KXNFLTD: 'TD', KXNFLLONGREC: 'LREC', KXNFLLONGRSH: 'LRSH' };
const cents = (v) => (v === '' || v == null || !Number.isFinite(+v) ? null : Math.round(+v * 1000) / 10);
export function quoteOf(m) {
  const [ser, game, tag = ''] = String(m.ticker || '').split('-'), stat = SERIES[ser], hit = String(m.yes_sub_title || '').match(/^(.+?):\s*(?:over\s+)?([\d.]+)/i); if (!stat || !hit || m.floor_strike == null) return null;
  const bid = cents(m.yes_bid_dollars), ask = cents(m.yes_ask_dollars), k = Math.floor(+m.floor_strike) + 1; if (!(bid > 0) || !(ask > bid) || !(ask < 100) || ask - bid > 14 || ask + bid < 3 || ask + bid > 197) return null; const n = tag.match(/^([A-Z]+?)(\d{1,2})$/) || [];
  return { game, tag: n[1] || tag.replace(/\d+$/, ''), num: n[2] ? String(+n[2]) : '', name: hit[1], stat, row: [k, bid, ask] };
}
// Whose market is it? By name; if Kalshi uses a nickname, by team, jersey number and last name.
export function finder(base, teams) {
  const list = Object.entries(base?.players || {}).filter(([, p]) => teams.includes(p.t)).map(([id, p]) => ({ id: +id, t: p.t, num: String(p.num), key: nameKey(p.n), last: nameKey(p.n).split(' ').at(-1), busy: (p.u?.TGT || 0) + (p.u?.CAR || 0) + (p.u?.ATT || 0) })).sort((a, b) => b.busy - a.busy), memo = new Map();
  return (name, tag = '', num = '') => { const m = `${name}|${tag}|${num}`; if (memo.has(m)) return memo.get(m); const key = nameKey(name), last = key.split(' ').at(-1), side = (p) => !tag || spell(p.t).some(a => tag.startsWith(a)); const r = list.find(p => p.key === key && side(p)) || list.find(p => p.key === key) || (num ? list.find(p => p.num === num && p.last === last && side(p)) : null) || list.find(p => p.last === last && p.key[0] === key[0] && side(p)) || null; memo.set(m, r?.id ?? null); return r?.id ?? null; };
}
const ROOF = { DET: 'dome', LV: 'dome', LAC: 'dome', LAR: 'dome', MIN: 'dome', NO: 'dome', ARI: 'closed', ATL: 'closed', DAL: 'closed', HOU: 'closed', IND: 'closed' };

// props: { gameId: [[pid, stat, line, open]] } fresh ones only. kal: [quotes] or null. wx: { gameId: { wind, temp, rain } }. prev: the last live file.
export function buildLive({ base, boards, props = {}, injuries = null, kal = null, kalAt = null, wx = {}, prev = null, now = Date.now() }) {
  const wk = pickWeek(boards, now); if (!wk) return null; const old = new Map((prev?.wk === wk ? prev.games : []).map(g => [g.id, g])), iso = new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z'), P = base?.players || {};
  const backs = new Map(); Object.entries(base?.teams || {}).forEach(([t, v]) => [...(v.cb || []), ...(v.saf || [])].forEach(c => { if (c[0]) backs.set(c[0], t); })); const teamOf = (x) => P[x.pid]?.t || backs.get(x.pid) || null, matters = (x) => !!P[x.pid] || backs.has(x.pid);
  const inj0 = injuries ? injuries.filter(matters).map(x => ({ ...x, team: teamOf(x) || x.team })) : prev?.inj || [], outNow = (teams) => inj0.filter(x => isOut(x.status) && teams.includes(x.team)).map(x => x.pid).sort((a, b) => a - b);
  const byCode = new Map(); (kal || []).forEach(q => { const a = byCode.get(q.game); if (a) a.push(q); else byCode.set(q.game, [q]); });
  const games = boards[wk].filter(g => !g.off && TEAMS[g.home] && TEAMS[g.away]).sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id).map(g => {
    const was = old.get(g.id), live = started(g, now), w = wx[g.id] || {}, roof = g.indoor ? (g.neutral ? 'dome' : ROOF[g.home] || 'closed') : 'outdoors', o = { id: g.id, wk, d: etDay(g.start), start: g.start, ...(g.tbd ? { tbd: 1 } : {}), home: g.home, away: g.away, neutral: g.neutral, tv: g.tv, rec: g.rec, spread: g.spread ?? was?.spread ?? null, total: g.total ?? was?.total ?? null, roof, wind: w.wind ?? was?.wind ?? null, temp: roof === 'outdoors' ? w.temp ?? g.temp ?? was?.temp ?? null : null, sky: roof === 'outdoors' ? g.sky || was?.sky || '' : '', rain: roof === 'outdoors' ? w.rain ?? (g.wet ? (/snow|flurr|sleet|ice/i.test(g.sky) ? 'Snow' : 'Rain') : null) : null };
    o.open = was?.open || (o.spread != null ? [o.spread, o.total] : null);
    if (live && was) return { ...o, spread: was.spread ?? o.spread, total: was.total ?? o.total, wind: was.wind, rain: was.rain ?? null, main: was.main, kal: was.kal, linesAt: was.linesAt, kalAt: was.kalAt, outs: was.outs || outNow([g.home, g.away]), ...(was.tr ? { tr: was.tr } : {}), lock: 1 };   // after kickoff the pregame lines stay as they were
    if (live) return { ...o, main: [], kal: {}, linesAt: null, kalAt: null, outs: outNow([g.home, g.away]), lock: 1 };      // never saw it before kickoff: prices read during a game aren't pregame prices
    o.outs = outNow([g.home, g.away]); const got = props[g.id], f = got && !got.length && was?.main?.length && now - Date.parse(was.linesAt) < 2 * 3600e3 ? null : got; if (f) { o.main = f.filter(m => P[m[0]]); o.linesAt = iso; } else { o.main = was?.main || []; o.linesAt = was?.linesAt || null; }
    const q = kal ? kalshiCodes(g.start, g.away, g.home).flatMap(c => byCode.get(c) || []) : null;
    if (q?.length) { const find = finder(base, [g.home, g.away]), out = {}; q.forEach(x => { const pid = find(x.name, x.tag, x.num); if (pid) (out[`${pid}|${x.stat}`] = out[`${pid}|${x.stat}`] || []).push(x.row); }); o.kal = Object.fromEntries(Object.keys(out).sort().map(k => [k, out[k].sort((a, b) => a[0] - b[0])])); o.kalAt = kalAt || iso; } else { const ok = was?.kalAt && now - Date.parse(was.kalAt) < (Date.parse(g.start) - now < 12 * 3600e3 ? 45 * 60e3 : 3 * 3600e3); o.kal = ok ? was.kal : {}; o.kalAt = ok ? was.kalAt : null; }   // an old Kalshi price is worse than none, here and on the page
    if (was?.tr) o.tr = was.tr;                       // the trained numbers; the job works them out again right after this
    return o;
  });
  const teams = new Set(games.flatMap(g => [g.home, g.away])), inj = injuries ? inj0.filter(x => teams.has(x.team)).map(({ pid, name, team, status, note, what, at, pos }) => ({ pid, name, team, status, note, what, at, pos })).sort((a, b) => a.pid - b.pid) : prev?.inj || [];
  return { v: 4, at: iso, wk, games, inj, injAt: injuries ? iso : prev?.injAt || null };
}
