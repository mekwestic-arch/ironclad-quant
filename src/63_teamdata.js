    // =========================================================================
    // 6c. TEAM RATINGS & USAGE FROM ESPN BOX SCORES (v2.17)
    //     Replaces the copy-paste importer (BBRef ratings, NBA.com L7 usage). Every finished game the
    //     history replay downloads leaves one compact line per team: box-score totals and what each
    //     position produced. From those, "as of" any date (games before it only):
    //       pace, offensive / defensive rating (plus a defensive rating adjusted for the offenses faced),
    //       the defensive four factors, W-L and defense vs position;
    //     and, joined to each player's ESPN game log, USG% / AST% / REB% / PIE for his last 7 games and
    //     the season. Early in the season every number is pulled toward league norms until a team has
    //     played enough games, so October days never borrow December's numbers.
    // =========================================================================
    const TEAM_DATA_KEY = 'ironclad.v2.teamdata';
    const TEAM_DATA_VERSION = 1;
    const TD_STATS = ['min', 'pts', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'oreb', 'dreb', 'ast', 'stl', 'blk', 'tov', 'pf'];
    const TDI = Object.fromEntries(TD_STATS.map((k, i) => [k, i]));
    const TD_POS = ['PG', 'SG', 'SF', 'PF', 'C'];
    // ESPN lists some players as G / F / G-F …: their production is split evenly between the two spots.
    const TD_POS_SPLIT = { PG: { PG: 1 }, SG: { SG: 1 }, SF: { SF: 1 }, PF: { PF: 1 }, C: { C: 1 }, G: { PG: 0.5, SG: 0.5 }, F: { SF: 0.5, PF: 0.5 },
      'G-F': { SG: 0.5, SF: 0.5 }, 'F-G': { SG: 0.5, SF: 0.5 }, 'G/F': { SG: 0.5, SF: 0.5 }, 'F-C': { PF: 0.5, C: 0.5 }, 'C-F': { PF: 0.5, C: 0.5 }, 'F/C': { PF: 0.5, C: 0.5 } };
    // Where every team starts before it has games: typical modern-NBA values, not this season's.
    const TD_PRIOR = { pace: 99.5, rtg: 114.5, oppEfg: 54.0, oppFtr: 26.0, oppOrb: 26.5, forcedTov: 13.5 };
    // Games' worth of "league average" each number starts with (bigger = slower to move).
    const TD_K = { pace: 5, rtg: 10, ff: 10, dvp: 12, league: 30 };
    const TD_MIN_TEAM_MIN = 200;   // a full game is 240+ player-minutes a side; less means a partial box score
    const teamData = { v: TEAM_DATA_VERSION, games: {}, days: {}, rev: 1, idx: null };
    const teamAuto = { on: false, through: '', games: 0 };   // what today's board is using
    const tdMemo = new Map(), tdUseMemo = new Map();

    // ---------------------------------------------------------------- collecting (pure core + state)
    // One finished day's box scores -> team lines [eventId, home, away, homeTotals, awayTotals, homeByPos, awayByPos].
    // Totals follow TD_STATS; byPos is [min, pts, reb, ast] for PG, SG, SF, PF, C. Partial box scores are skipped.
    function tdLinesFromSummaries(summaries, posOf) {
      const out = [];
      (summaries || []).forEach(x => {
        const g = x && x.g, rows = x && x.rows;
        if (!g || !Array.isArray(rows)) return;
        const side = (abbr) => {
          const tot = new Array(TD_STATS.length).fill(0), pos = new Array(TD_POS.length * 4).fill(0);
          rows.forEach(r => {
            if (r.team !== abbr || r.didNotPlay || !(r.min > 0)) return;
            const b = r.box || {}, s = r.stats || {};
            const v = { min: r.min, pts: s.pts, fgm: b.fgm, fga: b.fga, tpm: s.tpm, tpa: b.tpa, ftm: b.ftm, fta: b.fta, oreb: b.oreb, dreb: b.dreb, ast: s.ast, stl: s.stl, blk: s.blk, tov: b.tov, pf: s.pf };
            TD_STATS.forEach((k, i) => { tot[i] += +v[k] || 0; });
            const split = TD_POS_SPLIT[String(r.pos || (posOf ? posOf(r) : '') || '').toUpperCase()];
            if (split) Object.entries(split).forEach(([p, w]) => {
              const j = TD_POS.indexOf(p) * 4;
              pos[j] += w * r.min; pos[j + 1] += w * (+s.pts || 0); pos[j + 2] += w * (+s.reb || 0); pos[j + 3] += w * (+s.ast || 0);
            });
          });
          return { tot, pos: pos.map(v => Math.round(v * 10) / 10) };
        };
        const H = side(g.home), A = side(g.away);
        if (H.tot[TDI.min] < TD_MIN_TEAM_MIN || A.tot[TDI.min] < TD_MIN_TEAM_MIN || !(H.tot[TDI.fga] > 0) || !(A.tot[TDI.fga] > 0)) return;
        out.push([String(g.eventId), g.home, g.away, H.tot, A.tot, H.pos, A.pos]);
      });
      return out;
    }
    // Called by the history replay for every finished day it downloads (scheduled = games on the scoreboard).
    function tdCollect(D, summaries, scheduled) {
      const lines = tdLinesFromSummaries(summaries, (r) => espnRosterState.byAthlete.get(String(r.athleteId))?.pos || '');
      lines.forEach(([eid, h, a, Hs, As, Hp, Ap]) => { teamData.games[eid] = [D, h, a, Hs, As, Hp, Ap]; });
      teamData.days[D] = [lines.length, scheduled || 0];
      tdChanged();
      return lines.length;
    }
    function tdChanged() { teamData.rev++; teamData.idx = null; tdMemo.clear(); tdUseMemo.clear(); saveTeamData(); }

    // ---------------------------------------------------------------- ratings (pure)
    const tdShrink = (x, n, k, center) => (isNum(x) && n > 0 ? (n * x + k * center) / (n + k) : center);
    // Team ratings from team lines dated before D. abbrs: the teams to rate (all 30).
    function tdRatings(lines, D, abbrs, prior = TD_PRIOR, K = TD_K) {
      let lastUsed = null;   // leak guard: the latest game date these ratings read
      const blank = () => ({ n: 0, w: 0, l: 0, min: 0, poss: 0, pts: 0, oppPts: 0, ofgm: 0, otpm: 0, ofga: 0, ofta: 0, ooreb: 0, dreb: 0, otov: 0, games: [], allowed: new Array(TD_POS.length * 4).fill(0) });
      const T = {};
      (abbrs || []).forEach(a => { T[a] = blank(); });
      const lg = { poss: 0, min: 0, pts: 0, oreb: 0, dreb: 0, fgm: 0, tpm: 0, fga: 0, fta: 0, tov: 0, games: 0, pos: new Array(TD_POS.length * 4).fill(0) };
      const possOf = (S) => S[TDI.fga] - S[TDI.oreb] + S[TDI.tov] + 0.44 * S[TDI.fta];
      (lines || []).forEach(line => {
        const [d, h, a, Hs, As, Hp, Ap] = line;
        if (!(d < D)) return;
        if (D && (lastUsed === null || d > lastUsed)) lastUsed = d;
        const poss = (possOf(Hs) + possOf(As)) / 2;
        if (!(poss > 0)) return;
        const side = (abbr, S, O, OP, opp) => {
          const t = T[abbr] || (T[abbr] = blank());
          t.n++; t.min += S[TDI.min]; t.poss += poss; t.pts += S[TDI.pts]; t.oppPts += O[TDI.pts];
          if (S[TDI.pts] > O[TDI.pts]) t.w++; else if (S[TDI.pts] < O[TDI.pts]) t.l++;
          t.ofgm += O[TDI.fgm]; t.otpm += O[TDI.tpm]; t.ofga += O[TDI.fga]; t.ofta += O[TDI.fta]; t.ooreb += O[TDI.oreb]; t.dreb += S[TDI.dreb]; t.otov += O[TDI.tov];
          t.games.push({ opp, poss });
          (OP || []).forEach((v, i) => { t.allowed[i] += +v || 0; });   // what the other side's positions produced
        };
        side(h, Hs, As, Ap, a); side(a, As, Hs, Hp, h);
        lg.games++;
        [Hs, As].forEach(S => { lg.min += S[TDI.min]; lg.pts += S[TDI.pts]; lg.oreb += S[TDI.oreb]; lg.dreb += S[TDI.dreb]; lg.fgm += S[TDI.fgm]; lg.tpm += S[TDI.tpm]; lg.fga += S[TDI.fga]; lg.fta += S[TDI.fta]; lg.tov += S[TDI.tov]; });
        lg.poss += 2 * poss;
        [Hp, Ap].forEach(P => (P || []).forEach((v, i) => { lg.pos[i] += +v || 0; }));
      });
      // League norms: what's been played so far, blended with typical values while the sample is small.
      const wL = (2 * lg.games) / (2 * lg.games + K.league);
      const mix = (obs, pr) => (isNum(obs) ? wL * obs + (1 - wL) * pr : pr);
      const L = {
        pace: mix(lg.min > 0 ? 48 * lg.poss / (lg.min / 5) : null, prior.pace),
        rtg: mix(lg.poss > 0 ? 100 * lg.pts / lg.poss : null, prior.rtg),
        oppEfg: mix(lg.fga > 0 ? 100 * (lg.fgm + 0.5 * lg.tpm) / lg.fga : null, prior.oppEfg),
        oppFtr: mix(lg.fga > 0 ? 100 * lg.fta / lg.fga : null, prior.oppFtr),
        oppOrb: mix(lg.oreb + lg.dreb > 0 ? 100 * lg.oreb / (lg.oreb + lg.dreb) : null, prior.oppOrb),
        forcedTov: mix(lg.poss > 0 ? 100 * lg.tov / lg.poss : null, prior.forcedTov)
      };
      // Offense / defense adjusted for who each team played (a few passes until it settles).
      const ab = Object.keys(T);
      const raw = {};
      ab.forEach(a => { const t = T[a]; raw[a] = t.n ? { o: 100 * t.pts / t.poss, d: 100 * t.oppPts / t.poss } : { o: L.rtg, d: L.rtg }; });
      let adjO = Object.fromEntries(ab.map(a => [a, tdShrink(raw[a].o, T[a].n, K.rtg, L.rtg)]));
      let adjD = Object.fromEntries(ab.map(a => [a, tdShrink(raw[a].d, T[a].n, K.rtg, L.rtg)]));
      for (let it = 0; it < 8; it++) {
        const nO = {}, nD = {};
        ab.forEach(a => {
          const t = T[a];
          if (!t.n) { nO[a] = L.rtg; nD[a] = L.rtg; return; }
          let wp = 0, oppD = 0, oppO = 0;
          t.games.forEach(g => { wp += g.poss; oppD += g.poss * ((adjD[g.opp] ?? L.rtg) - L.rtg); oppO += g.poss * ((adjO[g.opp] ?? L.rtg) - L.rtg); });
          nO[a] = tdShrink(raw[a].o - oppD / wp, t.n, K.rtg, L.rtg);   // scored more against good defenses -> better offense
          nD[a] = tdShrink(raw[a].d - oppO / wp, t.n, K.rtg, L.rtg);   // allowed more against good offenses -> not as bad a defense
        });
        adjO = nO; adjD = nD;
      }
      // Defense vs position: what each position produced (PTS+REB+AST per 36) against this team, vs the league.
      const lgPos = TD_POS.map((p, i) => { const m = lg.pos[i * 4]; return m > 0 ? 36 * (lg.pos[i * 4 + 1] + lg.pos[i * 4 + 2] + lg.pos[i * 4 + 3]) / m : null; });
      const posThin = TD_POS.map((p, i) => !(lg.pos[i * 4] >= 500));   // too few minutes logged at this spot to rank
      const idx = {};
      ab.forEach(a => {
        const t = T[a];
        idx[a] = TD_POS.map((p, i) => {
          const m = t.allowed[i * 4];
          const per36 = m > 0 ? 36 * (t.allowed[i * 4 + 1] + t.allowed[i * 4 + 2] + t.allowed[i * 4 + 3]) / m : null;
          return tdShrink(isNum(per36) && isNum(lgPos[i]) && lgPos[i] > 0 ? per36 / lgPos[i] : null, t.n, K.dvp, 1);
        });
      });
      const dvpRanks = {};
      ab.forEach(a => { dvpRanks[a] = {}; });
      TD_POS.forEach((p, i) => {
        if (posThin[i]) { ab.forEach(a => { dvpRanks[a][p] = 15; }); return; }
        [...ab].sort((x, y) => idx[x][i] - idx[y][i] || (x < y ? -1 : 1)).forEach((a, r) => { dvpRanks[a][p] = r + 1; });   // 1 = allows the least
      });
      // v3.5.1: the same, stat by stat (points, rebounds, assists allowed per 36 to each position), for the card badges.
      const DVP_STATS = ['PTS', 'REB', 'AST'];
      const dvpStat = {};
      ab.forEach(a => { dvpStat[a] = {}; TD_POS.forEach(p => { dvpStat[a][p] = {}; }); });
      TD_POS.forEach((p, i) => DVP_STATS.forEach((st, j) => {
        const lgv = lg.pos[i * 4] > 0 ? 36 * lg.pos[i * 4 + 1 + j] / lg.pos[i * 4] : null;
        if (posThin[i] || !(lgv > 0)) { ab.forEach(a => { dvpStat[a][p][st] = 15; }); return; }
        const v = {};
        ab.forEach(a => { const t = T[a], m = t.allowed[i * 4]; v[a] = tdShrink(m > 0 ? 36 * t.allowed[i * 4 + 1 + j] / m / lgv : null, t.n, K.dvp, 1); });
        [...ab].sort((x, y) => v[x] - v[y] || (x < y ? -1 : 1)).forEach((a, r) => { dvpStat[a][p][st] = r + 1; });   // 1 = allows the least
      }));
      if (D) assertNoLeak(lastUsed, D, 'team ratings / matchup ranks');
      const r1 = (v) => Math.round(v * 10) / 10;
      const teams = {};
      ab.forEach(a => {
        const t = T[a];
        const pace = t.n && t.min > 0 ? 48 * t.poss / (t.min / 5) : null;
        teams[a] = {
          n: t.n, w: t.w, l: t.l,
          pace: r1(tdShrink(pace, t.n, K.pace, L.pace)),
          ortg: r1(tdShrink(t.n ? raw[a].o : null, t.n, K.rtg, L.rtg)),
          drtg: r1(tdShrink(t.n ? raw[a].d : null, t.n, K.rtg, L.rtg)),
          adjOrtg: r1(adjO[a]), adjDrtg: r1(adjD[a]),
          pa: t.n ? r1(t.oppPts / t.n) : r1(L.rtg * L.pace / 100),
          oppEfg: r1(tdShrink(t.ofga > 0 ? 100 * (t.ofgm + 0.5 * t.otpm) / t.ofga : null, t.n, K.ff, L.oppEfg)),
          oppFtr: r1(tdShrink(t.ofga > 0 ? 100 * t.ofta / t.ofga : null, t.n, K.ff, L.oppFtr)),
          oppOrb: r1(tdShrink(t.ooreb + t.dreb > 0 ? 100 * t.ooreb / (t.ooreb + t.dreb) : null, t.n, K.ff, L.oppOrb)),
          forcedTov: r1(tdShrink(t.poss > 0 ? 100 * t.otov / t.poss : null, t.n, K.ff, L.forcedTov)),
          dvp: dvpRanks[a], dvpStat: dvpStat[a], dvpIndex: idx[a].map(v => Math.round(v * 1000) / 1000)
        };
      });
      return { lg: { pace: r1(L.pace), rtg: r1(L.rtg), adjDrtg: r1(L.rtg), oppOrb: r1(L.oppOrb), oppEfg: r1(L.oppEfg), oppFtr: r1(L.oppFtr), forcedTov: r1(L.forcedTov) }, teams, games: lg.games };
    }

    // ---------------------------------------------------------------- usage (pure)
    // rows (newest first): game-log rows joined to their game, each with T = his team's totals, O = the opponent's.
    function tdUsageCalc(rows) {
      const s = { n: 0, min: 0, uN: 0, uD: 0, aN: 0, aD: 0, rN: 0, rD: 0, pN: 0, pD: 0, pts: 0, tsa: 0, fgm: 0, tpm: 0, fga: 0 };
      const gameScore = (S) => S[TDI.pts] + S[TDI.fgm] + S[TDI.ftm] - S[TDI.fga] - S[TDI.fta] + S[TDI.dreb] + 0.5 * S[TDI.oreb] + S[TDI.ast] + S[TDI.stl] + 0.5 * S[TDI.blk] - S[TDI.pf] - S[TDI.tov];
      (rows || []).forEach(r => {
        const T = r.T, O = r.O;
        if (!T || !O || !(r.min > 0)) return;
        const tMin5 = T[TDI.min] / 5;
        if (!(tMin5 > 0)) return;
        const v = (k) => +r[k] || 0;
        s.n++; s.min += r.min;
        s.uN += v('fga') + 0.44 * v('fta') + v('tov');                                   // USG%: his share of team plays while on the floor
        s.uD += r.min * (T[TDI.fga] + 0.44 * T[TDI.fta] + T[TDI.tov]) / tMin5;
        s.aN += v('ast');                                                                 // AST%: teammate baskets he assisted
        s.aD += Math.max(0, (r.min / tMin5) * T[TDI.fgm] - v('fgm'));
        s.rN += v('reb') * tMin5;                                                          // REB%: available rebounds he grabbed
        s.rD += r.min * (T[TDI.oreb] + T[TDI.dreb] + O[TDI.oreb] + O[TDI.dreb]);
        const orb = T[TDI.oreb] + T[TDI.dreb] > 0 ? T[TDI.oreb] / (T[TDI.oreb] + T[TDI.dreb]) : 0.23;   // logs give total rebounds only
        s.pN += v('pts') + v('fgm') + v('ftm') - v('fga') - v('fta') + v('reb') * (1 - 0.5 * orb) + v('ast') + v('stl') + 0.5 * v('blk') - v('pf') - v('tov');
        s.pD += gameScore(T) + gameScore(O);                                               // PIE: his share of everything in the game
        s.pts += v('pts'); s.tsa += v('fga') + 0.44 * v('fta'); s.fgm += v('fgm'); s.tpm += v('tpm'); s.fga += v('fga');
      });
      const pct = (a, b) => (b > 0 ? 100 * a / b : null);
      return { n: s.n, min: s.n ? s.min / s.n : null, usg: pct(s.uN, s.uD), astPct: pct(s.aN, s.aD), rebPct: pct(s.rN, s.rD), pie: pct(s.pN, s.pD),
        ts: s.tsa > 0 ? 100 * s.pts / (2 * s.tsa) : null, efg: s.fga > 0 ? 100 * (s.fgm + 0.5 * s.tpm) / s.fga : null };
    }

    // ---------------------------------------------------------------- as of a date (state)
    // Enough box scores to rate teams as of D? Every day from the season start to D−1 collected
    // (a couple of failed days are tolerated) and most scheduled games stored in full.
    function tdStatusAsOf(D) {
      const start = typeof seasonStartKey === 'function' ? seasonStartKey() : null;
      const key = `st|${D}|${start}|${teamData.rev}`;
      if (tdMemo.has(key)) return tdMemo.get(key);
      let days = 0, missing = 0, stored = 0, scheduled = 0, through = '';
      if (start) for (let d = start; d < D && days < 300; d = addDaysToKey(d, 1)) {
        days++;
        const x = teamData.days[d];
        if (!x) { missing++; continue; }
        stored += x[0]; scheduled += x[1];
        if (x[1] > 0) through = d;
      }
      const st = { ok: !!start && days > 0 && missing <= 2 && scheduled > 0 && stored >= 0.8 * scheduled, days, missing, stored, scheduled, through };
      tdMemo.set(key, st);
      return st;
    }
    let tdSnap = null;   // the Dec 6 snapshot as shipped (play-type ranks still come from it)
    function tdSnapshot() {
      if (!tdSnap) tdSnap = new Map(TEAMS_DATA.map(t => [t.abbr, { ...t, dvp: { ...t.dvp } }]));
      return tdSnap;
    }
    let tdSnapLg = null;
    function tdSnapshotLeague() {
      if (tdSnapLg) return tdSnapLg;
      const s = [...tdSnapshot().values()];
      const avg = (k) => s.reduce((a, t) => a + (+t[k] || 0), 0) / (s.length || 1);
      return (tdSnapLg = { adjDrtg: avg('adjDrtg'), pace: avg('pace'), oppOrb: avg('oppOrb') });
    }
    // Ratings as of D (games before D), or null when the box scores aren't in yet.
    function tdTeamsAsOf(D) {
      if (!D || !tdStatusAsOf(D).ok) return null;
      const key = `r|${D}|${teamData.rev}`;
      if (tdMemo.has(key)) return tdMemo.get(key);
      const snap = tdSnapshot();
      const R = tdRatings(Object.values(teamData.games).map(g => g), D, TEAMS_DATA.map(t => t.abbr));
      const byAbbr = new Map();
      Object.entries(R.teams).forEach(([abbr, r]) => {
        const base = snap.get(abbr) || neutralTeam(abbr);
        byAbbr.set(abbr, { ...base, ...r, onSlate: false, lg: R.lg, auto: true, asOf: D });
      });
      const out = { byAbbr, lg: R.lg, games: R.games, through: tdStatusAsOf(D).through };
      if (tdMemo.size > 400) tdMemo.clear();
      tdMemo.set(key, out);
      return out;
    }
    const TD_APPLY_FIELDS = ['ortg', 'drtg', 'adjDrtg', 'pa', 'pace', 'oppEfg', 'oppFtr', 'oppOrb', 'forcedTov'];
    // Today's board, Tabs 2–3 and the deep-dive read TEAMS_DATA: once the box scores through yesterday
    // are in, it carries those ratings; until then it keeps the Dec 6 snapshot. Returns true if anything changed.
    function tdApplyToday() {
      const snap = tdSnapshot();
      const S = tdTeamsAsOf(state.todayKey);
      let changed = !!S !== teamAuto.on;
      TEAMS_DATA.forEach(t => {
        const src = S ? S.byAbbr.get(t.abbr) : snap.get(t.abbr);
        if (!src) return;
        TD_APPLY_FIELDS.forEach(k => { if (isNum(src[k]) && t[k] !== src[k]) { t[k] = src[k]; changed = true; } });
        if (JSON.stringify(src.dvp) !== JSON.stringify(t.dvp)) { t.dvp = { ...src.dvp }; changed = true; }
        const ds = src.dvpStat || null;
        if (JSON.stringify(ds) !== JSON.stringify(t.dvpStat || null)) { t.dvpStat = ds ? JSON.parse(JSON.stringify(ds)) : null; changed = true; }
        if (!t.onSlate) { t.w = src.w; t.l = src.l; }   // today's teams get their record live from the scoreboard
        t.autoN = S ? src.n : 0;
      });
      const lg = S ? S.lg : tdSnapshotLeague();
      LEAGUE.adjDrtg = lg.adjDrtg; LEAGUE.pace = lg.pace; LEAGUE.oppOrb = lg.oppOrb;
      teamAuto.on = !!S; teamAuto.through = S ? S.through : ''; teamAuto.games = S ? S.games : 0;
      return changed;
    }
    // "Slow pace" and "Elite D" flags: the original cut-offs (96.5 pace, 110.5 Adj DRtg), kept the same distance from the league average.
    function tdFlagCuts(L) {
      const s = tdSnapshotLeague();
      return { slowPace: (L.pace ?? s.pace) + (96.5 - s.pace), eliteD: (L.adjDrtg ?? s.adjDrtg) + (110.5 - s.adjDrtg) };
    }

    // ---------------------------------------------------------------- player usage as of a date (state)
    function tdIndex() {
      if (teamData.idx) return teamData.idx;
      const m = new Map();
      Object.entries(teamData.games).forEach(([eid, g]) => { m.set(`${g[0]}|${g[1]}`, eid); m.set(`${g[0]}|${g[2]}`, eid); });
      return (teamData.idx = m);
    }
    // A game-log row's game: by ESPN event id, else by date + opponent. T = his team's totals, O = the opponent's.
    function tdJoin(r) {
      let g = teamData.games[r.eventId];
      if (!g) { const eid = tdIndex().get(`${r.dateKey}|${r.opp}`); g = eid ? teamData.games[eid] : null; }
      if (!g || g[0] !== r.dateKey) return null;
      if (r.opp === g[1]) return { T: g[4], O: g[3] };
      if (r.opp === g[2]) return { T: g[3], O: g[4] };
      return null;
    }
    // L7 and season USG% / AST% / REB% / PIE (+ L7 TS% / eFG% / minutes) from games before asOf.
    function tdUsageFor(athleteId, asOf) {
      const rec = athleteId ? gameLogState.byAthlete.get(String(athleteId)) : null;
      if (!rec || rec.status !== 'ok' || !Array.isArray(rec.log)) return null;
      const D = asOf || state.todayKey;
      if (!tdStatusAsOf(D).ok) return null;
      const key = `${athleteId}|${D}|${teamData.rev}|${rec.fetchedAt || ''}`;
      if (tdUseMemo.has(key)) return tdUseMemo.get(key);
      const rows = [];
      rec.log.forEach(r => {   // newest first
        if (!(r.dateKey < D) || !(r.min > 0)) return;
        const j = tdJoin(r);
        if (j) rows.push({ ...r, T: j.T, O: j.O });
      });
      assertNoLeak(ledgerMaxDate(rows, 'dateKey'), D, 'usage (L7 / season)');
      let out = null;
      if (rows.length >= 3) {
        const L7 = tdUsageCalc(rows.slice(0, 7)), S = tdUsageCalc(rows);
        const r1 = (v) => (isNum(v) ? Math.round(v * 10) / 10 : null);
        out = { usg: r1(L7.usg), sznUsg: S.n >= 5 ? r1(S.usg) : null, astPct: r1(L7.astPct), rebPct: r1(L7.rebPct), pie: r1(L7.pie),
          ts: r1(L7.ts), efg: r1(L7.efg), min: r1(L7.min), sznMin: S.n >= 5 ? r1(S.min) : null, n7: L7.n, nS: S.n, auto: true };
      }
      if (tdUseMemo.size > 8000) tdUseMemo.clear();
      tdUseMemo.set(key, out);
      return out;
    }

    // ---------------------------------------------------------------- storage (own key, like learning)
    function loadTeamData() {
      try {
        const raw = Persist.ok ? localStorage.getItem(TEAM_DATA_KEY) : null;
        const saved = raw ? JSON.parse(raw) : null;
        if (saved && saved.v === TEAM_DATA_VERSION && saved.games && typeof saved.games === 'object' && saved.days && typeof saved.days === 'object') {
          const cutoff = addDaysToKey(localDateKey(), -330);   // older seasons fall away
          teamData.games = Object.fromEntries(Object.entries(saved.games).filter(([, g]) => Array.isArray(g) && g[0] >= cutoff));
          teamData.days = Object.fromEntries(Object.entries(saved.days).filter(([d, x]) => d >= cutoff && Array.isArray(x)));
        }
      } catch (e) { /* start fresh: past days collect themselves again */ }
      teamData.rev++; teamData.idx = null; tdMemo.clear(); tdUseMemo.clear();
    }
    let tdSaveTimer = null;
    function tdWrite() {
      if (!Persist.ok) return;
      const body = JSON.stringify({ v: TEAM_DATA_VERSION, savedAt: new Date().toISOString(), games: teamData.games, days: teamData.days });
      try { localStorage.setItem(TEAM_DATA_KEY, body); }
      catch (e) {
        try { localStorage.removeItem(LOG_CACHE_KEY); localStorage.setItem(TEAM_DATA_KEY, body); }
        catch (e2) { console.warn('Team data not saved (storage full); it is collected again from ESPN next time:', e2); }
      }
    }
    function saveTeamData() { clearTimeout(tdSaveTimer); tdSaveTimer = setTimeout(tdWrite, 800); }
    function tdFlush() { if (tdSaveTimer) { clearTimeout(tdSaveTimer); tdSaveTimer = null; tdWrite(); } }

    // ---------------------------------------------------------------- labels
    const tdDay = (k) => (k ? formatDateKey(k, { month: 'short', day: 'numeric' }) : '');
    // Where a team's numbers come from, for the board footer, the deep-dive and Tabs 2–3.
    function tdRatingsLabel(team) {
      if (team && team.auto && team.asOf) return `from ESPN box scores before ${tdDay(team.asOf)}`;
      if (teamAuto.on) return `from ESPN box scores through ${tdDay(teamAuto.through)}`;
      return `snapshot ${RATINGS_SNAPSHOT_LABEL} (box scores still loading)`;
    }
