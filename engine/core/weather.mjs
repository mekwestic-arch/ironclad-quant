// Temperature, wind and rain at the tournament around the start, from Open-Meteo (free, no key). For information: over 35,000 matches the
// weather never told us who wins.
import { CITY } from './events.mjs';
import { HOUR } from './util.mjs';
export const weatherUrl = (cities) => `https://api.open-meteo.com/v1/forecast?latitude=${cities.map(c => CITY[c][0]).join()}&longitude=${cities.map(c => CITY[c][1]).join()}&hourly=temperature_2m,precipitation_probability,wind_speed_10m&temperature_unit=fahrenheit&wind_speed_unit=mph&timeformat=unixtime&forecast_days=6&past_days=1`;
export function readWeather(j, cities) { const l = Array.isArray(j) ? j : [j], out = {}; cities.forEach((c, i) => { const h = l[i]?.hourly; if (h?.time?.length) out[c] = h; }); return out; }
// The two hours from the start: [°F, mph, chance of rain in %]
export function skyAt(h, start) { if (!h) return null; const t0 = Date.parse(start) / 1000, at = h.time.map((t, i) => [t, i]).filter(([t]) => t >= t0 - 1800 && t <= t0 + 2 * HOUR / 1000).map(x => x[1]); if (!at.length) return null; const avg = (k) => { const v = at.map(i => h[k]?.[i]).filter(Number.isFinite); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; }; return [avg('temperature_2m'), avg('wind_speed_10m'), Math.max(0, ...at.map(i => h.precipitation_probability?.[i] || 0))]; }
