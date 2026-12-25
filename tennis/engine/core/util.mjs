// Small shared helpers. Everything in engine/core is pure: the website, the GitHub jobs and the season replay all run the same code.
export const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const sum = (a) => a.reduce((s, v) => s + v, 0);
export const mean = (a) => (a.length ? sum(a) / a.length : null);
export const round = (v, d = 1) => (isNum(v) ? Math.round(v * 10 ** d) / 10 ** d : null);
export const logit = (p) => Math.log(p / (1 - p));
export const expit = (x) => 1 / (1 + Math.exp(-x));
export const MIN = 60e3, HOUR = 3600e3, DAY = 864e5;
export const ordinal = (n) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
// A match belongs to the date at the tournament. 'YYYYMMDD'
const FMT = new Map(), fmt = (tz) => { let f = FMT.get(tz); if (!f) { try { f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }); } catch { f = fmt('UTC'); } FMT.set(tz, f); } return f; };
export const dayAt = (t, tz = 'UTC') => fmt(tz || 'UTC').format(new Date(t)).replaceAll('-', '');
export const addDays = (k, n) => new Date(Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8) + n)).toISOString().slice(0, 10).replaceAll('-', '');
export const dayGap = (a, b) => Math.round((Date.UTC(+a.slice(0, 4), +a.slice(4, 6) - 1, +a.slice(6, 8)) - Date.UTC(+b.slice(0, 4), +b.slice(4, 6) - 1, +b.slice(6, 8))) / DAY);
export const iso = (t) => new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z');
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// Surfaces: H hard outdoors, I indoors, C clay, G grass
export const SF = { H: 0, I: 1, C: 2, G: 3 }, SFS = ['H', 'I', 'C', 'G'], SURFACE = { H: 'Hard', I: 'Indoor hard', C: 'Clay', G: 'Grass' };
