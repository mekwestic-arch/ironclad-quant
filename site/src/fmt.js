// Words and numbers, the same everywhere.
import { TEAMS, teamName } from '../../engine/core/teams.mjs';
import { STAT_NAME } from '../../engine/core/slate.mjs';
import { centsToAm } from '../../engine/core/price.mjs';
import { addDays, nameKey, ordinal } from '../../engine/core/util.mjs';
export { STAT_NAME, ordinal, teamName, centsToAm };
export const SHORT = { PTS: 'points', REB: 'rebounds', AST: 'assists', '3PM': 'threes', 'P+A': 'pts + ast', 'P+R': 'pts + reb', 'R+A': 'reb + ast', PRA: 'pts + reb + ast', STL: 'steals', BLK: 'blocks', 'S+B': 'stl + blk' };
export const STAT_TAB = { PTS: 'Points', REB: 'Rebounds', AST: 'Assists', '3PM': 'Threes', 'P+A': 'Pts + ast', 'P+R': 'Pts + reb', 'R+A': 'Reb + ast', PRA: 'Pts + reb + ast', STL: 'Steals', BLK: 'Blocks', 'S+B': 'Stl + blk' };
// Finds "PJ Washington", "Ja’Marr" with a curly apostrophe, "sixers" and "new york" as well as the exact spelling.
const flat = (s) => ` ${nameKey(s)} `, CITY = { PHI: 'sixers philly', POR: 'blazers', CLE: 'cavs', DAL: 'mavs', MIN: 'wolves', GSW: 'warriors dubs' };
export const findName = (q, name, team) => { const k = flat(q).trim(), t = TEAMS[team]; if (!k) return true; return flat(name).includes(` ${k}`) || flat(name).replace(/ /g, '').includes(k.replace(/ /g, '')) || (!!t && [team, t[1], t[2], `${t[1]} ${t[2]}`, ...(CITY[team] || '').split(' ')].filter(Boolean).some(x => (k.length < 4 ? flat(x).trim() === k : flat(x).includes(` ${k}`)))); };
export const POS = { G: 'Guard', F: 'Forward', C: 'Center' }, POSS = { G: 'Guards', F: 'Forwards', C: 'Centers' };
export const pc = (p, d = 0) => (p == null ? '' : `${(100 * p).toFixed(d)}%`);
export const cents = (c) => `${c}¢`;
export const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const tip = (g) => (g.tbd ? 'time not set yet' : time(g.start));
export const keyDate = (k) => new Date(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8));
export const shortDate = (k) => keyDate(k).toLocaleDateString([], { month: 'short', day: 'numeric' });
export const midDate = (k) => keyDate(k).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
export const longDate = (k) => keyDate(k).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
export function dayTitle(day, games = []) {
  const md = day.slice(4), local = (t) => { const d = new Date(t); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; }, today = local(Date.now()), on = games.length ? local(games[0].start) : day; if (md === '1225') return 'Christmas Day'; if (md === '0101') return "New Year's Day"; if (md === '1231') return "New Year's Eve";
  if (on === today) return games.length && games.every(g => new Date(g.start).getHours() < 16) ? 'Today' : 'Tonight'; if (on === addDays(today, 1)) return 'Tomorrow'; if (on === addDays(today, -1)) return 'Last night'; return keyDate(on).toLocaleDateString([], { weekday: 'long' });
}
export const ago = (min) => (!Number.isFinite(min) ? 'never' : min < 1.5 ? 'just now' : min < 60 ? `${Math.round(min)} min ago` : min < 60 * 36 ? `${Math.round(min / 60)} hour${Math.round(min / 60) === 1 ? '' : 's'} ago` : `${Math.round(min / 1440)} days ago`);
export const legText = (l) => (l.side === 'U' ? `Under ${l.k - 0.5} ${STAT_NAME[l.s] || l.s}` : `${l.k}+ ${STAT_NAME[l.s] || l.s}`);
export const legShort = (l) => (l.side === 'U' ? `Under ${l.k - 0.5} ${SHORT[l.s] || l.s}` : `${l.k}+ ${SHORT[l.s] || l.s}`);
export const height = (inches) => (inches ? `${Math.floor(inches / 12)}'${inches % 12}"` : '');
export const plural = (n, w, ws = `${w}s`) => `${n} ${n === 1 ? w : ws}`;
export const signed = (v, d = 1) => { const t = Math.abs(v).toFixed(d); return +t === 0 ? t : `${v > 0 ? '+' : '−'}${t}`; };
export const colors = (t) => { const x = TEAMS[t]; return x ? [`#${x[3]}`, `#${x[4]}`] : ['#8e8e93', '#ffffff']; };
export const multi = (p) => (p > 0 ? `${(1 / p).toFixed(1 / p < 10 ? 2 : 1)}x` : '');
