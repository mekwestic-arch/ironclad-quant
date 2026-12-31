// Words and numbers, the same everywhere.
import { centsToAm } from '../../engine/core/price.mjs';
import { SURFACE, ordinal } from '../../engine/core/util.mjs';
import { lastName } from '../../engine/core/matchup.mjs';
export { SURFACE, centsToAm, lastName, ordinal };
// Whole percents are rounded away from 50, so the two players of a match always add up to 100.
const whole = (p) => (p >= .5 ? Math.round(100 * p + 1e-7) : 100 - Math.round(100 * (1 - p) + 1e-7));
export const pc = (p, d = 0) => (p == null ? '' : d ? `${(100 * p).toFixed(d)}%` : `${whole(p)}%`);
// The official ranking, when we have the real number (a few players just outside the top 150 only have an old one)
export const seed = (p) => (p?.rk && !p.ro ? p.rk : null);
export const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const keyDate = (k) => new Date(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8));
export const shortDate = (k) => keyDate(k).toLocaleDateString([], { month: 'short', day: 'numeric' });
export const fullDate = (k) => keyDate(k).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', ...(k.slice(0, 4) !== String(new Date().getFullYear()) ? { year: 'numeric' } : {}) });
// Times are shown on your own clock, wherever the tournament is.
export const localDay = (t) => { const d = new Date(t); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
export const wday = (iso) => new Date(iso).toLocaleDateString([], { weekday: 'short' });
const next = () => localDay(Date.now() + 864e5);
export const dayWord = (k) => (k === localDay(Date.now()) ? 'Today' : k === next() ? 'Tomorrow' : keyDate(k).toLocaleDateString([], { weekday: 'long' }));
export const dayShort = (k) => (k === localDay(Date.now()) ? 'Today' : keyDate(k).toLocaleDateString([], { weekday: 'short' }));
// "today, about 4:00 PM". Start times in tennis are estimates: a match waits for the one before it on the same court.
export const when = (m, about = true) => { const iso = m.start || m, k = localDay(iso), far = Date.parse(iso) - Date.now() > 6 * 864e5, t = m.sure === 0 && m.rough !== false ? (about ? `about ${time(iso)}` : time(iso)) : time(iso); return far ? new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' }) : k === localDay(Date.now()) ? `${new Date(iso).getHours() >= 18 ? 'tonight' : 'today'}, ${t}` : k === next() ? `tomorrow, ${t}` : `${wday(iso)}, ${t}`; };
export const ago = (min) => (!Number.isFinite(min) ? 'never' : min < 1.5 ? 'just now' : min < 60 ? `${Math.round(min)} min ago` : min < 60 * 36 ? `${Math.round(min / 60)} hour${Math.round(min / 60) === 1 ? '' : 's'} ago` : `${Math.round(min / 1440)} days ago`);
export const plural = (n, w, ws = `${w}s`) => `${n} ${n === 1 ? w : ws}`;
export const signed = (v, d = 1) => { const t = Math.abs(v).toFixed(d); return +t === 0 ? t : `${v > 0 ? '+' : '−'}${t}`; };
export const multi = (p) => (p > 0 ? `${(1 / p).toFixed(1 / p < 10 ? 2 : 1)}x` : '');
export const ROUND = { 1: 'Qualifying, round 1', 2: 'Qualifying, round 2', 3: 'Final qualifying round', 4: 'First round', 5: 'Second round', 6: 'Third round', 7: 'Fourth round', 8: 'Group stage', 9: 'Quarterfinal', 10: 'Semifinal', 11: 'Third-place match', 12: 'Final' };
// Kalshi names rounds by how many players are left, everybody else by number
const LEFT = { 4: 'Round of 128', 5: 'Round of 64', 6: 'Round of 32', 7: 'Round of 16' };
export const roundOf = (m) => m.rn || (m.id?.[0] === 'k' ? LEFT[m.rd] : null) || ROUND[m.rd] || '';
export const onSurf = (sf) => ({ H: 'hard courts', I: 'indoor courts', C: 'clay', G: 'grass' })[sf];
export const TIER = { 0: 'Futures', 1: 'Second tier', 2: 'Tour', 3: 'Masters or 1000', 4: 'Grand Slam' };
export const hisOf = (sex) => (sex === 'w' ? { he: 'she', his: 'her', him: 'her', He: 'She', His: 'Her' } : { he: 'he', his: 'his', him: 'him', He: 'He', His: 'His' });
export const legText = (l) => `to beat ${l.o}`, legShort = (l) => `beats ${lastName(l.o)}`;
export const hours = (min) => (min < 60 ? `${Math.round(min / 5) * 5} min` : `${(min / 60).toFixed(min < 600 ? 1 : 0)} h`);
export const height = (cm) => { if (!cm) return ''; const i = Math.round(cm / 2.54); return `${Math.floor(i / 12)}'${i % 12}"`; };
// "6-4 3-6 5-2" from one player's side
export const setText = (sets, flip = false) => (sets || []).map(([a, b, t]) => { const [x, y] = flip ? [b, a] : [a, b]; return `${x}-${y}${t != null ? `(${t})` : ''}`; }).join(' ');
export const sky = (m) => { if (m.sf === 'I') return 'Indoors'; const w = m.wx; if (!w) return ''; return [w[0] != null ? `${w[0]}°` : '', w[1] >= 15 ? `${w[1]} mph wind` : '', w[2] >= 50 ? 'rain likely' : ''].filter(Boolean).join(', '); };
