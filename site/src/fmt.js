// Words and numbers, the same everywhere.
import { TEAMS, teamName } from '../../engine/core/teams.mjs';
import { STAT_NAME } from '../../engine/core/slate.mjs';
import { centsToAm } from '../../engine/core/price.mjs';
import { nameKey, ordinal, weekName } from '../../engine/core/util.mjs';
export { STAT_NAME, ordinal, teamName, centsToAm, weekName };
export const SHORT = { PASS: 'pass yards', PTD: 'pass TDs', CMP: 'completions', ATT: 'pass attempts', INT: 'interceptions', 'P+R': 'pass + rush yds', RUSH: 'rush yards', CAR: 'carries', 'R+R': 'rush + rec yards', RECY: 'rec yards', REC: 'catches', TD: 'touchdowns', LREC: 'longest catch', LRSH: 'longest run', KP: 'kicking points' };
export const STAT_TAB = { PASS: 'Pass yards', PTD: 'Pass TDs', CMP: 'Completions', ATT: 'Attempts', INT: 'Interceptions', 'P+R': 'Pass + rush', RUSH: 'Rush yards', CAR: 'Carries', 'R+R': 'Rush + rec', RECY: 'Rec yards', REC: 'Catches', TD: 'Touchdowns', LREC: 'Longest catch', LRSH: 'Longest run', KP: 'Kicking pts' };
// Finds "AJ Brown", "Ja’Marr" with a curly apostrophe, "st brown", "bucs" and "kansas city" as well as the exact spelling.
const flat = (s) => ` ${nameKey(s)} `, MORE = { SF: 'niners 9ers', TB: 'bucs', NE: 'pats', JAX: 'jags', PHI: 'philly', MIA: 'fins', MIN: 'vikes', ARI: 'cards' };
export const findName = (q, name, team) => { const k = flat(q).trim(), t = TEAMS[team]; if (!k) return true; return flat(name).includes(` ${k}`) || flat(name).replace(/ /g, '').includes(k.replace(/ /g, '')) || (!!t && [team, t[1], t[2], `${t[1]} ${t[2]}`, ...(MORE[team] || '').split(' ')].filter(Boolean).some(x => (k.length < 4 ? flat(x).trim() === k : flat(x).includes(` ${k}`)))); };
export const POS = { Q: 'QB', R: 'RB', W: 'WR', T: 'TE', K: 'K' }, POSS = { Q: 'Quarterbacks', R: 'Running backs', W: 'Receivers', T: 'Tight ends', K: 'Kickers' };
export const pc = (p, d = 0) => (p == null ? '' : `${(100 * p).toFixed(d)}%`);
export const cents = (c) => `${c}¢`;
export const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const keyDate = (k) => new Date(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8));
export const shortDate = (k) => keyDate(k).toLocaleDateString([], { month: 'short', day: 'numeric' });
// Game days are shown on your own clock, so a late game never lands on the wrong day.
export const localDay = (t) => { const d = new Date(t); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
export const wday = (iso) => new Date(iso).toLocaleDateString([], { weekday: 'short' });
export const when = (iso) => (localDay(iso) === localDay(Date.now()) ? `today, ${time(iso)}` : `${wday(iso)} ${time(iso)}`);
export const kick = (g) => (g.tbd ? 'time not set yet' : when(g.start));
export function dayName(day) { const today = localDay(Date.now()); return day === today ? 'Today' : keyDate(day).toLocaleDateString([], { weekday: 'long' }); }
export const wkShort = (wk) => { const w = wk % 100; return w <= 18 ? `Wk ${w}` : { 19: 'WC', 20: 'Div', 21: 'Conf', 22: 'SB' }[w]; };
export const ago = (min) => (!Number.isFinite(min) ? 'never' : min < 1.5 ? 'just now' : min < 60 ? `${Math.round(min)} min ago` : min < 60 * 36 ? `${Math.round(min / 60)} hour${Math.round(min / 60) === 1 ? '' : 's'} ago` : `${Math.round(min / 1440)} days ago`);
export const legText = (l) => (l.side === 'U' ? `Under ${l.k - 0.5} ${STAT_NAME[l.s] || l.s}` : l.s === 'TD' ? (l.k === 1 ? 'Scores a touchdown' : `${l.k}+ touchdowns`) : `${l.k}+ ${STAT_NAME[l.s] || l.s}`);
export const legShort = (l) => (l.side === 'U' ? `Under ${l.k - 0.5} ${SHORT[l.s] || l.s}` : l.s === 'TD' ? (l.k === 1 ? 'to score' : `${l.k}+ TDs`) : `${l.k}+ ${SHORT[l.s] || l.s}`);
// The same thing inside a sentence: "his line, Over 73.5 receiving yards".
export const lineText = (s, k) => (s === 'TD' ? (k === 1 ? 'Any touchdown' : `${k}+ touchdowns`) : `Over ${k - 0.5}`);
export const height = (inches) => (inches ? `${Math.floor(inches / 12)}'${inches % 12}"` : '');
export const plural = (n, w, ws = `${w}s`) => `${n} ${n === 1 ? w : ws}`;
export const signed = (v, d = 1) => { const t = Math.abs(v).toFixed(d); return +t === 0 ? t : `${v > 0 ? '+' : '−'}${t}`; };
export const colors = (t) => { const x = TEAMS[t]; return x ? [`#${x[3]}`, `#${x[4]}`] : ['#8e8e93', '#ffffff']; };
export const multi = (p) => (p > 0 ? `${(1 / p).toFixed(1 / p < 10 ? 2 : 1)}x` : '');
// The sky over the game, in a few words.
export function sky(g) { if (!g) return ''; if (g.roof === 'dome' || g.roof === 'closed') return 'Indoors'; const w = g.wind != null && g.wind >= 12 ? `${g.wind} mph wind` : '', r = g.rain ? g.rain.toLowerCase() : ''; return [g.temp != null ? `${Math.round(g.temp)}°` : '', w || (r ? '' : g.wind != null ? `${g.wind} mph` : ''), r].filter(Boolean).join(', '); }
export const sideOf = (g, t) => (g.neutral ? 'vs' : g.home === t ? 'vs' : 'at');
// "Injured Reserve, left knee - mcl" -> "Injured reserve, left knee"
export const hurt = (x) => `${x.status.replace('Injured Reserve', 'Injured reserve')}${x.what ? `, ${x.what.toLowerCase().replace(/ - .*$/, '')}` : ''}`;
