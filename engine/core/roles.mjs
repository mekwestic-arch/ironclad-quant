// Who starts and who comes off the bench. The five most likely to start, from who started and played most lately (the last game counts most) among
// the players who aren't out. On 299 games of 2026-27, each called from earlier games only: 92 in 100 starting spots right. "Starter" (he has been
// starting) was right 98 in 100, "likely starter" (a fill-in, or back after sitting) about 6 in 10. Once a game is on, the box score settles it.
export const ROLE = { start: 'Starter', likely: 'Likely starter', six: 'Sixth man', bench: 'Bench', deep: 'Deep bench' };
export const isStart = (k) => k === 'start' || k === 'likely';
const L = { min: 3, start: 13 };
export function lately(pl) { let w = 1, n = 0, s = 0, m = 0; (pl?.log || []).forEach(g => { n += w; s += w * g[L.start]; m += w * g[L.min]; w *= 0.5 ** (1 / 1.5); }); return n ? { s: s / n, m: m / n } : null; }
// ids of everybody on the team -> role. `outs`: ruled out. `here`: known to be available even if he hasn't played lately. `real`: the starters, once the game is on.
export function lineup(base, team, { outs = [], here = null, real = null } = {}) {
  const out = new Set(outs), all = []; for (const [id, pl] of Object.entries(base.players)) { if (pl.t !== team || out.has(+id)) continue; const v = lately(pl); if (v && (pl.rs > 0 || here?.has(+id) || real?.has(+id))) all.push({ id: +id, ...v }); }
  all.sort((a, b) => b.s + 0.7 * b.m / 36 - a.s - 0.7 * a.m / 36 || a.id - b.id); const five = real?.size === 5 ? all.filter(x => real.has(x.id)) : all.slice(0, 5), ids = new Set(five.map(x => x.id)), rest = all.filter(x => !ids.has(x.id)).sort((a, b) => b.m - a.m), by = new Map();
  five.forEach(x => by.set(x.id, real?.size === 5 || x.s >= 0.8 ? 'start' : 'likely')); rest.forEach((x, i) => by.set(x.id, i === 0 && x.m >= 15 ? 'six' : x.m >= 12 ? 'bench' : 'deep')); by.mins = new Map(all.map(x => [x.id, x.m])); return by;
}
