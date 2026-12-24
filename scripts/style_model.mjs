// Ironclad Quant: play-style matchups (pure functions; no network). Used by scripts/style.mjs.
// Question it answers: how have players who score the way he does done against this team this season, next to their own usual?
// Row = [athleteId, team, opp, pos, min, pts, ast, fga, ra, paint, mid, corner3, other3, drive, cut, putback, pullup, post]
// The method was tested on the full 2025-26 season first (Project doc "beating_the_book_research").
export const F0 = 7;                       // row index of fga; the ten style counts follow it
const N_STYLE = 10, DECAY_STYLE = 0.97, DECAY_USUAL = 0.93, MIN_PRIOR = 8, BW = 0.5, SHRINK = 12, MIN_OPP_ROWS = 100;
export const MIN_MINUTES = 8;

export function shotCounts(play) {         // one ESPN field-goal attempt -> the ten style flags
  const t = String(play?.type?.text || '').toLowerCase(), c = play?.coordinate || {};
  const three = +play?.pointsAttempted === 3 || +play?.scoreValue === 3 || /three point/i.test(play?.text || '');
  const okXY = Number.isFinite(+c.x) && Number.isFinite(+c.y) && Math.abs(+c.x) < 100 && Math.abs(+c.y) < 100 && c.x != null;
  const feet = +(String(play?.text || '').match(/(\d+)-foot/) || [])[1];
  const x = +c.x - 25, y = +c.y, d = okXY ? Math.hypot(x, y) : Number.isFinite(feet) ? feet : /layup|dunk|tip/.test(t) ? 2 : 10;
  const corner = three && okXY && y <= 8 && Math.abs(x) >= 20;
  const ra = !three && d <= 4.5, paint = !three && !ra && (okXY ? Math.abs(x) <= 8 && y <= 14 : d < 12);
  const drive = /driving/.test(t);
  return [ra, paint, !three && !ra && !paint, corner, three && !corner, drive, !drive && /cutting|alley|dunk/.test(t), /putback|\btip\b/.test(t), /pull ?-?up|step ?back/.test(t), /hook|turn ?around|fade ?-?away/.test(t)].map(b => (b ? 1 : 0));
}

const mean = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
function profileOf(t) {                    // style profile from games already played, or null
  if (!t || t.n < MIN_PRIOR || !(t.min > 0)) return null;
  const f = Math.max(t.c[0], 1), usual = t.e / t.w;
  return { usual, x: [...t.c.slice(1).map(v => v / f), t.c[0] / t.min, t.a / t.min, usual / 30] };
}

// games: [{ id, date 'YYYYMMDD', rows }] in any order. upcoming: [[teamA, teamB], ...]. names: { athleteId: name }
export function buildStyle(games, upcoming = [], names = {}) {
  const st = new Map(), obs = [];
  [...games].sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id))).forEach(g => g.rows.forEach(r => {
    if (!(r[4] >= MIN_MINUTES)) return;
    const id = String(r[0]); let t = st.get(id);
    const p = profileOf(t);
    if (p) obs.push({ id, date: g.date, opp: r[2], pts: r[5], usual: p.usual, x: p.x, res: (r[5] - p.usual) / Math.sqrt(Math.max(p.usual, 4)) });
    if (!t) st.set(id, t = { c: new Array(N_STYLE + 1).fill(0), min: 0, a: 0, e: 0, w: 0, n: 0 });
    for (let k = 0; k <= N_STYLE; k++) t.c[k] = t.c[k] * DECAY_STYLE + r[F0 + k];
    t.min = t.min * DECAY_STYLE + r[4]; t.a = t.a * DECAY_STYLE + r[6];
    t.e = t.e * DECAY_USUAL + r[5]; t.w = t.w * DECAY_USUAL + 1; t.n++; t.team = r[1]; t.pos = r[3];
  }));
  if (obs.length < 300) return { players: {}, teams: [], check: null, obs: obs.length };
  const D = obs[0].x.length, mu = [], sd = [];
  for (let k = 0; k < D; k++) { const v = obs.map(o => o.x[k]); mu[k] = mean(v); sd[k] = Math.sqrt(mean(v.map(q => (q - mu[k]) ** 2))) || 1; }
  const z = (x) => x.map((v, k) => (v - mu[k]) / sd[k]);
  const m0 = mean(obs.map(o => o.res));
  obs.forEach(o => { o.z = z(o.x); o.r = o.res - m0; });
  const dist = (a, b) => { let s = 0; for (let k = 0; k < D; k++) s += (a[k] - b[k]) ** 2; return s / D; };
  const byOpp = new Map(); obs.forEach(o => { if (!byOpp.has(o.opp)) byOpp.set(o.opp, []); byOpp.get(o.opp).push(o); });
  const score = (id, zz, list) => { let sw = 0, sr = 0; list.forEach(o => { if (o.id === id) return; const w = Math.exp(-dist(o.z, zz) / BW); sw += w; sr += w * o.r; }); return sr / (sw + SHRINK); };

  // Honest check on this season: each game scored only with games from earlier dates.
  const X = [], Y = [];
  obs.forEach(o => { if (o.usual < 8) return; const past = byOpp.get(o.opp).filter(q => q.date < o.date); if (past.length < MIN_OPP_ROWS) return; X.push(score(o.id, o.z, past)); Y.push(o.r); });
  let check = null;
  if (X.length >= 200) {
    const mx = mean(X), my = mean(Y), sxx = X.reduce((s, v) => s + (v - mx) ** 2, 0), sxy = X.reduce((s, v, i) => s + (v - mx) * (Y[i] - my), 0), b = sxy / sxx;
    const sse = Y.reduce((s, v, i) => s + (v - my - b * (X[i] - mx)) ** 2, 0);
    check = { n: X.length, slope: +b.toFixed(3), t: +(b / Math.sqrt(sse / (X.length - 2) / sxx)).toFixed(2) };
  }

  const teams = [...byOpp.keys()].sort(), foes = new Map();
  upcoming.forEach(([a, b]) => { foes.set(a, (foes.get(a) || new Set()).add(b)); foes.set(b, (foes.get(b) || new Set()).add(a)); });
  const players = {};
  st.forEach((t, id) => {
    const p = profileOf(t); if (!p || p.usual < 5) return;
    const zz = z(p.x), sc = teams.map(k => score(id, zz, byOpp.get(k)));
    const order = sc.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]), rank = new Array(teams.length);
    order.forEach(([, i], k) => { rank[i] = k + 1; });     // 1 = toughest for his style, last = softest
    const out = { t: t.team, p: t.pos, u: +p.usual.toFixed(1), r: rank };
    (foes.get(t.team) || new Set()).forEach(opp => {
      const best = new Map();                              // the closest styles, latest meeting each: picked by similarity, never by result
      (byOpp.get(opp) || []).forEach(o => { if (o.id === id) return; const d = dist(o.z, zz), h = best.get(o.id); if (!h || o.date > h.date) best.set(o.id, { d, date: o.date, id: o.id, pts: o.pts, usual: o.usual }); });
      const near = [...best.values()].filter(o => o.d < 0.6).sort((a, b) => a.d - b.d).slice(0, 4);
      if (near.length) (out.s = out.s || {})[opp] = near.map(o => [names[o.id] || o.id, o.pts, +o.usual.toFixed(1), o.date]);
    });
    players[id] = out;
  });
  return { players, teams, check, obs: obs.length };
}
