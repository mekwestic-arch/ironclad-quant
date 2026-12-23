// Real-line study (first run Dec 22, 2026): does the model know anything DraftKings' price doesn't?
// Paste into the live site's console after opening a day whose slate covers the teams you need (that loads the game logs).
// Every logged DraftKings Over is priced by the site's own model as of that morning and graded from the ESPN game log.
// Fills window.__st.rows: D day, m stat, y result, cl close, md price >= 3 h before tip, mc/mm model Over chance at each,
// kc/km the book's no-vig chance. Fit y ~ logit(book) + w * (model lean minus that night's median lean for the stat):
// w is what BOOK_MODEL_WEIGHT (src/69b_book.js) should be. Known limits: current rosters; "out" = a recent regular with no line in
// the box score, so a late scratch counts as known.
window.__studyDays = window.__studyDays || { 20261217: [401910130, 401910132], 20261218: [401910133, 401910144], 20261219: [401910145, 401910148], 20261220: [401910149, 401910158], 20261221: [401910159, 401910168] };
window.__st = { rows: [], done: false, err: null };
(async () => { const ST = window.__st, I = window.__ironclad; try {
  const NAME = { 'Total Points': 'PTS', 'Total Rebounds': 'REB', 'Total Assists': 'AST', 'Total 3-Point Field Goals': '3PM', 'Total Points and Rebounds': 'P+R', 'Total Points and Assists': 'P+A', 'Total Assists and Rebounds': 'R+A', 'Total Points, Rebounds, and Assists': 'PRA' };
  const F = { PTS: g => g.pts, REB: g => g.reb, AST: g => g.ast, '3PM': g => g.tpm, 'P+R': g => g.pts + g.reb, 'P+A': g => g.pts + g.ast, 'R+A': g => g.reb + g.ast, PRA: g => g.pts + g.reb + g.ast };
  const AB = { GS: 'GSW', NO: 'NOP', NY: 'NYK', SA: 'SAS', UTAH: 'UTA', WSH: 'WAS' };
  const byTeam = {}; I.espnRosterState.byAthlete.forEach(p => (byTeam[p.team] = byTeam[p.team] || []).push(p));
  const log = id => { const r = I.gameLogState.byAthlete.get(String(id)); return r && r.status === 'ok' ? r.log : null; };
  const quote = x => { const o = I.bookAmToDec(x[2]), u = I.bookAmToDec(x[3]); return o && u ? { line: +x[1], o, u } : null; };
  const noVig = q => (1 / q.o) / (1 / q.o + 1 / q.u);
  for (const [D, [a, b]] of Object.entries(window.__studyDays)) for (let n = a; n <= b; n++) {
    const id = String(n), res = await fetch(`data/snapshots/nba/${D}/${id}.json`); if (!res.ok) continue;
    const d = await res.json(), sp = (d.game.spread || []).filter(x => x[0] < d.start).pop();
    const fav = sp ? String(sp[1]).split(' ')[0] : '', favT = AB[fav] || fav, mag = sp ? Math.abs(sp[2]) : 0, memo = {};
    const outs = t => memo[t] || (memo[t] = (() => { const ps = byTeam[t] || [];
      const last = [...new Set(ps.flatMap(p => (log(p.athleteId) || []).filter(g => g.min > 0 && g.dateKey < D).map(g => g.dateKey)))].sort().slice(-3);
      return ps.filter(p => { const l = log(p.athleteId); return l && l.some(g => g.min > 0 && last.includes(g.dateKey)) && !l.some(g => g.eventId === id && g.min > 0); }).map(p => String(p.athleteId)); })());
    for (const [k, hist] of Object.entries(d.props)) {
      const [aid, type] = k.split('|'), m = NAME[type], h = hist.filter(x => x[0] < d.start), L = log(aid), P = I.espnRosterState.byAthlete.get(aid);
      const g = L && L.find(x => x.eventId === id && x.min > 0);
      if (!m || !h.length || !P || !g) continue;
      const early = h.filter(x => Date.parse(d.start) - Date.parse(x[0]) >= 3 * 3600e3).pop(), cl = quote(h[h.length - 1]), md = quote(early || h[0]);
      if (!cl || !md) continue;
      const base = { id: `st_${aid}_${m}`, player: P.fullName, athleteId: aid, team: P.team, opp: g.opp, gameId: 'x' + id, eventId: 'x' + id, tipISO: d.start, date: D, market: m, side: 'Over', newsAdj: 0, l7: {}, pos: P.pos,
        status: 'Active', gradeByChance: true, noMarket: true, spread: favT === P.team ? -mag : mag, teammatesOut: outs(P.team).filter(x => x !== aid) };
      const price = q => { const e = I.evaluateQuantProp({ ...base, line: q.line, mult: q.o }); return e.dist && e.profile && e.profile.n >= 5 && e.profile.ewMin.avgMin >= 15 ? { p: e.hitProb / Math.max(1e-6, 1 - (e.pushProb || 0)), red: e.flags.filter(f => f.sev === 'red').length } : null; };
      const pc = price(cl), pm = price(md); if (!pc || !pm) continue;
      ST.rows.push({ D, id, aid, player: P.fullName, pos: P.pos, m, y: F[m](g), cl, md, mc: pc.p, mm: pm.p, red: pm.red, kc: noVig(cl), km: noVig(md) });
    }
  }
  ST.done = true; } catch (e) { ST.err = e.stack; } })();
