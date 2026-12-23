    // =========================================================================
    // 6. PROJECTION ENGINE — minutes x per-minute rate from real game logs,
    //    matchup adjustments, count distributions, flags, grades
    // =========================================================================
    const LEAGUE = { adjDrtg: 114.0, pace: 98.2, oppOrb: 30.0 };
    function recomputeLeagueAverages() {
      const avg = (k) => TEAMS_DATA.reduce((s, t) => s + (+t[k] || 0), 0) / TEAMS_DATA.length;
      LEAGUE.adjDrtg = avg('adjDrtg'); LEAGUE.pace = avg('pace'); LEAGUE.oppOrb = avg('oppOrb');
    }
    function neutralTeam(abbr) {
      return { abbr: abbr || '—', id: 0, name: abbr ? `${abbr} (unrated)` : 'Unknown', w: 0, l: 0, ortg: 114, drtg: LEAGUE.adjDrtg, adjDrtg: LEAGUE.adjDrtg, pa: 112, pace: LEAGUE.pace,
        oppEfg: 53, oppFtr: 26, oppOrb: LEAGUE.oppOrb, forcedTov: 14.8, raRk: 15, paintRk: 15, midRk: 15, threeRk: 15, pnrBhRk: 15, pnrRollRk: 15, postRk: 15,
        dvp: { PG: 15, SG: 15, SF: 15, PF: 15, C: 15 }, onSlate: false, isNeutral: true };
    }
    // Past dates use ratings built from ESPN box scores before that date (63_teamdata.js) once they're
    // collected; today and later use TEAMS_DATA (ratings through yesterday, or the Dec 6 snapshot until then).
    function getTeam(abbr, asOf) {
      if (asOf && state.todayKey && asOf < state.todayKey) { const t = tdTeamsAsOf(asOf)?.byAbbr.get(abbr); if (t) return t; }
      return TEAMS_DATA.find(t => t.abbr === abbr) || neutralTeam(abbr);
    }

    // ESPN rosters list generic positions (G / F / C); the DvP table is by PG/SG/SF/PF/C.
    const POS_GROUPS = { G: ['PG', 'SG'], F: ['SF', 'PF'], 'G-F': ['SG', 'SF'], 'G/F': ['SG', 'SF'], 'F-G': ['SG', 'SF'], 'F-C': ['PF', 'C'], 'F/C': ['PF', 'C'], 'C-F': ['PF', 'C'] };
    function dvpRank(team, pos) {
      const p = String(pos || '').toUpperCase();
      if (team?.dvp && isNum(team.dvp[p])) return { label: p, rank: team.dvp[p] };
      const grp = POS_GROUPS[p];
      if (team?.dvp && grp) {
        const vals = grp.map(k => team.dvp[k]).filter(isNum);
        if (vals.length) return { label: `${p} (${grp.join('/')})`, rank: Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) };
      }
      return { label: p || '—', rank: null };
    }

    // v3.5.1: defense vs position for the prop's own stat. Ranks 1–30: 1 = allows the least (tough), 30 = the most (soft).
    // Points, rebounds and assists have their own ranks; 3PM reads points allowed; combos and the rest read the combined rank.
    const DVP_MARKET_STATS = { PTS: ['PTS'], REB: ['REB'], AST: ['AST'], '3PM': ['PTS'], 'P+R': ['PTS', 'REB'], 'P+A': ['PTS', 'AST'], 'R+A': ['REB', 'AST'] };
    function dvpFor(team, pos, market) {
      const p = String(pos || '').toUpperCase();
      const keys = team?.dvp && isNum(team.dvp[p]) ? [p] : (POS_GROUPS[p] || []).filter(k => team?.dvp && isNum(team.dvp[k]));
      if (!keys.length) return { pos: p || '', rank: null, stat: '' };
      const stats = DVP_MARKET_STATS[market];
      const vals = [];
      keys.forEach(k => {
        if (stats && team.dvpStat?.[k]) stats.forEach(s => { if (isNum(team.dvpStat[k][s])) vals.push(team.dvpStat[k][s]); });
        else if (isNum(team.dvp[k])) vals.push(team.dvp[k]);
      });
      if (!vals.length) keys.forEach(k => vals.push(team.dvp[k]));
      const statLabel = stats && team.dvpStat && keys.some(k => team.dvpStat[k]) ? stats.join('+').toLowerCase() : 'pts+reb+ast';
      return { pos: p, rank: Math.round(vals.reduce((a, b) => a + b, 0) / vals.length), stat: statLabel };
    }
    // Overall defense rank 1–30 by adjusted defensive rating (1 = best defense).
    function defRankOf(team) {
      if (!team || !isNum(team.adjDrtg)) return null;
      const list = TEAMS_DATA.filter(t => isNum(t.adjDrtg)).map(t => t.adjDrtg).sort((a, b) => a - b);
      return list.length >= 20 ? list.filter(v => v < team.adjDrtg).length + 1 : null;
    }
    const DVP_SOFT = 24, DVP_TOUGH = 7, DEF_WEAK = 25, DEF_STRONG = 6;
    function posBadgeHtml(ev) {
      const p = String(ev?.pos || '').toUpperCase();
      if (!p) return '';
      return `<span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-200 border border-sky-500/30" title="Position">${escapeHtml(p)}</span>`;
    }
    // The matchup highlight: his position (for this stat) first; the defense overall when the position read is middling.
    function matchupBadgeHtml(ev) {
      const opp = ev?.oppTeam;
      if (!opp || opp.isNeutral) return '';
      const d = dvpFor(opp, ev.pos, ev.market);
      const chip = (cls, txt, tip) => `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded border ${cls}" title="${escapeHtml(tip)}">${escapeHtml(txt)}</span>`;
      const good = 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35', bad = 'bg-rose-500/15 text-rose-300 border-rose-500/35';
      if (isNum(d.rank) && d.rank >= DVP_SOFT) return chip(good, `Soft vs ${d.pos} #${d.rank}`, `${ev.opp} allow the ${31 - d.rank === 1 ? 'most' : `${ordinal(31 - d.rank)} most`} ${d.stat} to ${d.pos}s (rank ${d.rank} of 30; 30 = softest)`);
      if (isNum(d.rank) && d.rank <= DVP_TOUGH) return chip(bad, `Tough vs ${d.pos} #${d.rank}`, `${ev.opp} allow the ${d.rank === 1 ? 'fewest' : `${ordinal(d.rank)} fewest`} ${d.stat} to ${d.pos}s (rank ${d.rank} of 30; 1 = toughest)`);
      const r = defRankOf(opp);
      if (isNum(r) && r >= DEF_WEAK) return chip(good, `Bad defense #${r}`, `${ev.opp} have the ${r === 30 ? 'worst' : `${ordinal(31 - r)} worst`} adjusted defensive rating`);
      if (isNum(r) && r <= DEF_STRONG) return chip(bad, `Elite defense #${r}`, `${ev.opp} have the ${r === 1 ? 'best' : `${ordinal(r)} best`} adjusted defensive rating`);
      return '';
    }
    function ordinal(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

    function getAllProps() { return [...SAMPLE_PROPS, ...state.customProps]; }
    // Props shown on the board: the selected slate date, plus past/sample props when toggled on.
    function getBoardScopeProps() {
      const inSlip = new Set(state.slip.map(l => l.propId));
      return getAllProps().filter(p => {
        // auto picks ranked 16–30 are tracked but only shown with "Show all 30" (or when on your slip)
        if (p.isAuto && +p.autoRank > BOARD_TOP && !state.showAll30 && !inSlip.has(p.id)) return false;
        if (p.date === state.viewDateKey) return true;
        return state.showPastProps;
      });
    }

    function matchupFactor(comp, own, opp) {
      const w = COMP_WEIGHTS[comp] || COMP_WEIGHTS.pts;
      const L = opp.lg || LEAGUE;   // league averages as of the same date as the ratings
      const gamePace = (own.pace + opp.pace) / 2;
      const pace = w.pace * (gamePace / own.pace - 1);
      const def = w.def * ((opp.adjDrtg - L.adjDrtg) / L.adjDrtg);
      const glass = w.glass * ((opp.oppOrb - L.oppOrb) / L.oppOrb);
      return { total: 1 + pace + def + glass, pace, def, glass };
    }
    function blendedMatchup(comps, own, opp) {
      let wsum = 0;
      const acc = { total: 0, pace: 0, def: 0, glass: 0 };
      comps.forEach(c => {
        const f = matchupFactor(c, own, opp);
        const w = COMP_SCALE[c] || 1;
        wsum += w;
        acc.total += w * f.total; acc.pace += w * f.pace; acc.def += w * f.def; acc.glass += w * f.glass;
      });
      return wsum ? { total: acc.total / wsum, pace: acc.pace / wsum, def: acc.def / wsum, glass: acc.glass / wsum } : { total: 1, pace: 0, def: 0, glass: 0 };
    }
    // Starters lose a few minutes in expected blowouts (both sides of the spread).
    function blowoutMinutesFactor(absSpread, projMin) {
      if (!isNum(absSpread) || absSpread < 8 || !(projMin >= 24)) return 1;
      return 1 - Math.min(0.06, 0.004 * (absSpread - 6));
    }

    function marketValue(g, market) { return computeMarketStat(g, market); }

    function buildProfile(log, beforeKey, hl = { min: 7, rate: 15 }) {
      const games = (log || []).filter(g => g.min > 0 && (!beforeKey || g.dateKey < beforeKey));
      if (!games.length) return null;
      if (beforeKey) assertNoLeak(ledgerMaxDate(games, 'dateKey'), beforeKey, 'player profile');
      const keys = ['min', 'pts', 'reb', 'ast', 'stl', 'blk', 'tpm', 'tpa', 'fgm', 'fga', 'ftm', 'fta', 'pf', 'tov'];
      const agg = (arr) => {
        const s = { n: arr.length };
        keys.forEach(k => { s[k] = 0; });
        arr.forEach(g => keys.forEach(k => { s[k] += +g[k] || 0; }));
        s.avgMin = s.n ? s.min / s.n : 0;
        return s;
      };
      const season = agg(games), l5 = agg(games.slice(0, 5)), l7 = agg(games.slice(0, 7)), l10 = agg(games.slice(0, 10));
      // Recency-weighted sums: per-minute rates use a 15-game half-life (talent moves slowly),
      // minutes use a 7-game half-life (roles change faster).
      const ew = (halfLife) => {
        const s = { w: 0 };
        keys.forEach(k => { s[k] = 0; });
        games.forEach((g, i) => { const w = Math.pow(0.5, i / halfLife); s.w += w; keys.forEach(k => { s[k] += w * (+g[k] || 0); }); });
        s.avgMin = s.w ? s.min / s.w : 0;
        return s;
      };
      const ewRate = ew(hl.rate), ewMin = ew(hl.min);
      const shoot = (w) => {
        const tsa = w.fga + 0.44 * w.fta;
        return {
          ts: tsa > 0 ? 100 * w.pts / (2 * tsa) : null,
          efg: w.fga > 0 ? 100 * (w.fgm + 0.5 * w.tpm) / w.fga : null,
          ftr: w.fga > 0 ? w.fta / w.fga : null,
          threePar: w.fga > 0 ? w.tpa / w.fga : null,
          vol36: w.min > 0 ? 36 * (w.fga + 0.44 * w.fta + w.tov) / w.min : null
        };
      };
      const sh7 = shoot(l7), shS = shoot(season);
      const volDelta = isNum(sh7.vol36) && isNum(shS.vol36) && shS.vol36 > 0 && season.n >= 8 ? 100 * (sh7.vol36 / shS.vol36 - 1) : null;
      return { n: games.length, games, season, l5, l7, l10, ewRate, ewMin, sh7, shS, volDelta, pfPerGame: season.n ? season.pf / season.n : null, lastDateKey: games[0].dateKey, hl };
    }
    function rateOf(w, c) { return w.min > 0 ? w[c] / w.min : 0; }

    // cfgId picks the recency half-lives (see RECENCY_CONFIGS in 66_learning.js); 'std' = 7-game minutes / 15-game rates.
    function getProfile(athleteId, beforeKey, cfgId = 'std') {
      const rec = gameLogState.byAthlete.get(String(athleteId));
      if (!rec || rec.status !== 'ok') return null;
      const k = `${athleteId}|${beforeKey}|${rec.fetchedAt}|${cfgId}`;
      if (!profileMemo.has(k)) profileMemo.set(k, buildProfile(rec.log, beforeKey, recencyConfig(cfgId)));
      return profileMemo.get(k);
    }

    // Red flags about whether he plays at all (as opposed to matchup flags, which a book's price already includes).
    function bookHardFlags(flags) { return flags.filter(f => f.sev === 'red' && (f.code === 'OUT' || f.code === 'ROSTER')).length; }

    // Core projection. Returns null when there is neither an ESPN log nor a manual baseline.
    function projectProp(prop, ctx) {
      const comps = (MARKET_DEFS[prop.market] || MARKET_DEFS.PTS).comps;
      const news = isNum(+prop.newsAdj) ? +prop.newsAdj : 0;
      const absSpread = Math.abs(isNum(ctx.spread) ? ctx.spread : 0);
      const cv = CV_PRIOR[prop.market] || 0.3;
      if (ctx.profile && ctx.profile.n >= 3) {
        const P = ctx.profile;
        const projMinRaw = P.ewMin.avgMin;
        const blowF = blowoutMinutesFactor(absSpread, projMinRaw);
        const abs = ctx.absence;
        const minutes = projMinRaw * blowF * (abs ? abs.minF : 1);
        const compRows = comps.map(c => {
          const rate = rateOf(P.ewRate, c) * (abs && abs.rateF[c] ? abs.rateF[c] : 1);
          const base = minutes * rate;
          const f = matchupFactor(c, ctx.own, ctx.opp);
          return { c, rate, base, factor: f.total, parts: f, proj: base * f.total };
        });
        const proj = Math.max(0, compRows.reduce((s, r) => s + r.proj, 0) + news);
        const vals = P.games.slice(0, 25).map(g => marketValue(g, prop.market)).filter(isNum);
        const nV = vals.length;
        const mH = nV ? vals.reduce((a, b) => a + b, 0) / nV : 0;
        const s2 = nV > 1 ? vals.reduce((a, v) => a + (v - mH) ** 2, 0) / (nV - 1) : 0;
        const prior = (cv * proj) ** 2;
        const scaled = mH > 0 ? s2 * (proj / mH) ** 2 : prior;
        const k = 6;
        const variance = nV >= 3 ? (nV * scaled + k * prior) / (nV + k) : prior;
        return { proj, variance, source: 'espn', minutes, minutesRaw: projMinRaw, blowF, news, compRows, histMean: mH, histSd: Math.sqrt(s2), nV, absence: abs || null };
      }
      const base = +prop.baseAvg;
      if (!isNum(base) || base <= 0) return null;
      const f = blendedMatchup(comps, ctx.own, ctx.opp);
      const blowF = blowoutMinutesFactor(absSpread, 30);
      const proj = Math.max(0, base * f.total * blowF + news);
      return { proj, variance: (cv * proj) ** 2, source: 'manual', minutes: null, blowF, news, compRows: [{ c: 'manual', base, factor: f.total, parts: f, proj: base * f.total }], histMean: null, histSd: null, nV: 0 };
    }

    const GRADE_ORDER = ['FLAG', 'B', 'A', 'A+', 'A++'];
    function capGrade(g, cap) { return GRADE_ORDER.indexOf(g) > GRADE_ORDER.indexOf(cap) ? cap : g; }

    function evaluateQuantProp(prop, overrideLine = null, overrideMult = null, overrideSide = null) {
      const own = getTeam(prop.team, prop.date);
      const opp = getTeam(prop.opp, prop.date);
      const line = overrideLine !== null && overrideLine !== '' && isNum(parseFloat(overrideLine)) ? parseFloat(overrideLine) : +prop.line;
      const rawMult = overrideMult !== null && overrideMult !== '' ? parseFloat(overrideMult) : +prop.mult;
      const mult = rawMult > 1 ? rawMult : null;
      const side = overrideSide || prop.side || 'Over';
      const game = findGameForProp(prop);
      const gameSpread = teamSpreadFromGame(game, prop.team);
      const spread = isNum(gameSpread) ? gameSpread : (isNum(+prop.spread) ? +prop.spread : 0);
      const athleteId = resolveAthleteId(prop);
      const logRec = athleteId ? gameLogState.byAthlete.get(String(athleteId)) : null;
      const asOf = prop.date || state.viewDateKey;
      const rcfg = recencyFor(asOf);
      const profile = logRec?.status === 'ok' ? getProfile(athleteId, asOf, rcfg.id) : null;
      const absence = profile && !prop.noAbsence ? absenceFor(prop, athleteId, profile, rcfg) : null;
      let pr = projectProp(prop, { own, opp, spread, profile, absence });
      // Learned corrections (66_learning.js): only for ESPN-log projections, only from days before this prop's date.
      let learn = null;
      if (pr && pr.source === 'espn' && !prop.noLearn) {
        const L = learnedFor(prop.market, asOf, rcfg.id);
        const x = learnX(pr);
        learn = { ...L, x, recency: rcfg, rawProj: pr.proj, rawVar: pr.variance };
        if (L.active) {
          const proj2 = Math.max(0, L.c[0] * x[0] + L.c[1] * x[1] + L.c[2] * x[2] + L.c[3] * x[3] + (pr.news || 0));
          const ratio = pr.proj > 0 ? proj2 / pr.proj : 1;
          pr = { ...pr, proj: proj2, variance: pr.variance * L.s * ratio * ratio, learned: true };
        }
      }
      const ownL7 = prop.l7 || {};
      const l7Prop = isNum(ownL7.usg) ? ownL7 : { ...(tdUsageFor(athleteId, asOf) || {}), ...ownL7 };   // ESPN box scores, games before this date
      const usgDelta = isNum(l7Prop.usg) && isNum(l7Prop.sznUsg) ? +(l7Prop.usg - l7Prop.sznUsg).toFixed(1) : null;
      const volDelta = isNum(profile?.volDelta) ? +profile.volDelta.toFixed(1) : null;
      const isUsgSpike = (isNum(usgDelta) && usgDelta >= 2.5) || (isNum(volDelta) && volDelta >= 12);
      let dataStatus = 'manual';
      if (pr?.source === 'espn') dataStatus = 'espn';
      else if (athleteId && isLogLoading(athleteId)) dataStatus = 'loading';
      else if (!pr) dataStatus = 'none';
      const base = { ...prop, l7: l7Prop, oppTeam: opp, ownTeam: own, line, mult, side, spread, game, athleteId, usgDelta, volDelta, isUsgSpike, profile, dataStatus, gameKey: legGameKey({ ...prop }) };

      if (!pr) {
        return { ...base, proj: null, stdDev: null, dist: null, hitProb: null, pushProb: 0, p25Floor: null, p75Ceil: null, median: null, impliedProb: mult ? 1 / mult : null,
          evPct: null, fairMult: null, qKellyStake: 0, insul: null, flags: [{ code: 'NODATA', label: dataStatus === 'loading' ? 'Loading ESPN game log…' : 'No ESPN log or manual baseline', sev: 'amber' }],
          grade: '—', gradeColor: 'gray', tsSignal: '', dataSource: 'none', nGames: 0, hitL10: null, hitSeason: null, build: null, pf: null, ftr: null, threePar: null };
      }

      // The model's curve, then the calibration learned from past days (67_calib.js) for ESPN-log projections.
      const distModel = buildCountDist(pr.proj, pr.variance);
      const dist = pr.source === 'espn' && !prop.noCalib ? calibrateDist(distModel, prop.market, profile?.n, asOf) : distModel;
      // The prop's own line keeps the core model; a long shot added from Dancing in the Dark keeps that section's tail check,
      // so the board agrees with the card. Any other line (a slip leg moved to an alt line) gets the alt-line tail check,
      // the same numbers the Alt-Line Ladder shows (propLineProbs, 81_dark.js).
      const linePricing = { dist, profile, source: pr.source, market: prop.market, date: prop.date, ownLine: +prop.line, tailCheck: prop.tailCheck || null };
      const lp = propLineProbs(linePricing, line, side);
      const rawWin = learn?.active ? clamp(lineOutcomeProbs(buildCountDist(learn.rawProj, learn.rawVar), line, side).win, 0.02, 0.97) : null;
      const win0 = clamp(lp.win, 0.02, 0.97);   // the model's chance before the brain (68_brain.js)
      const push0 = Math.min(lp.push, 1 - win0);

      let hitL10 = null, hitSeason = null;
      if (profile) {
        const vals = profile.games.map(g => marketValue(g, prop.market));
        hitL10 = hitRateAt(vals.slice(0, 10), line, side);
        hitSeason = hitRateAt(vals, line, side);
      }
      const ftr = isNum(profile?.shS?.ftr) ? profile.shS.ftr : (isNum(l7Prop.ftr) ? l7Prop.ftr : 0.28);
      const threePar = isNum(profile?.shS?.threePar) ? profile.shS.threePar : (isNum(l7Prop.threePar) ? l7Prop.threePar : 0.3);
      const pfOverride = +prop.pfOverride;
      const pf = pfOverride > 0 ? pfOverride : (isNum(profile?.pfPerGame) && profile.season.n >= 5 ? +profile.pfPerGame.toFixed(1) : (isNum(+prop.pf) && +prop.pf > 0 ? +prop.pf : 2.2));

      // ---- Cold-Night Insulation (0-100) & rule flags (unchanged rules, now audited in the Report Card)
      let insul = 76;
      const flags = [];
      if (['REB', 'AST', 'R+A', 'P+R', 'P+A', 'PRA'].includes(prop.market)) insul += 12;
      if (ftr >= 0.32) insul += 8;
      if (prop.market === '3PM') { insul -= 34; flags.push({ code: '3PM', label: 'Pure 3PM Variance', sev: 'red' }); }
      else if (threePar >= 0.50) { insul -= 14; flags.push({ code: '3PAR', label: `High 3PAr (${Math.round(threePar * 100)}%)`, sev: 'amber' }); }
      if (pf >= 3.3) { insul -= 26; flags.push({ code: 'FOUL', label: `Foul Trap (${pf} PF/G)`, sev: 'red' }); }
      else if (pf >= 3.0) { insul -= 8; flags.push({ code: 'FOUL_W', label: `Foul Watch (${pf} PF)`, sev: 'amber' }); }
      const cuts = tdFlagCuts(opp.lg || LEAGUE);
      if (opp.pace <= cuts.slowPace && prop.market !== 'REB') { insul -= 18; flags.push({ code: 'PACE', label: `Slow Pace (${opp.abbr} ${opp.pace})`, sev: 'red' }); }
      if (prop.tankingVetBig) { insul -= 24; flags.push({ code: 'TANK', label: `Tanking Vet Big (${own.w}-${own.l})`, sev: 'red' }); }
      if (prop.secondaryPlaymaker && (prop.market === 'AST' || prop.market === 'P+A')) { insul -= 16; flags.push({ code: 'SIPHON', label: 'Secondary Playmaker', sev: 'amber' }); }
      if (Math.abs(spread || 0) >= 9.5) { insul -= 9; flags.push({ code: 'BLOWOUT', label: `Blowout Spread (${spread > 0 ? '+' : ''}${spread})`, sev: 'amber' }); }
      if (prop.status && prop.status !== 'Active') {
        const isOut = /^out\b/i.test(prop.status);
        insul -= isOut ? 45 : 10;
        flags.push({ code: isOut ? 'OUT' : 'INJ', label: isOut ? `ESPN: ${prop.status}` : prop.status, sev: isOut ? 'red' : 'amber' });
      }
      if (opp.adjDrtg <= cuts.eliteD && side === 'Over') { insul -= 16; flags.push({ code: 'ELITE_D', label: `Elite D (${opp.abbr} ${opp.adjDrtg})`, sev: 'red' }); }
      if (espnRosterState.loadedTeams.has(prop.team) && (!prop.date || prop.date >= state.todayKey)) {
        const m = findRosterMatch(prop.player, prop.team);
        if (!m) { insul -= 30; flags.push({ code: 'ROSTER', label: `Not on ${prop.team} ESPN Roster`, sev: 'red' }); }
        else if (m.team !== prop.team) { insul -= 30; flags.push({ code: 'ROSTER', label: `ESPN Team: ${m.team}`, sev: 'red' }); }
      }
      if (pr.source === 'manual') flags.push({ code: 'DATA', label: 'Manual baseline (unverified)', sev: 'amber' });
      let gap = false;
      if (hitSeason && hitSeason.n - hitSeason.pushes >= 10) {
        const emp = hitSeason.hits / (hitSeason.n - hitSeason.pushes);
        if (Math.abs(win0 / Math.max(1e-6, 1 - push0) - emp) > 0.18) { gap = true; flags.push({ code: 'GAP', label: `Model ${Math.round(win0 * 100)}% vs ${Math.round(emp * 100)}% season`, sev: 'amber' }); }
      }
      insul = Math.max(5, Math.min(99, Math.round(insul)));

      const redCount = flags.filter(f => f.sev === 'red').length;
      let grade = 'A', gradeColor = 'cyan';
      const gradeBasis = mult && !prop.gradeByChance ? 'ev' : 'model';   // v3.3: today's DraftKings-line picks keep chance grades (price shown, not graded on)
      // Model grade (no book price): same red-flag/insulation gates, then the A++ recipe that has earned
      // its place on past results (64_grading.js) instead of EV.
      const consistency = pr.proj / Math.max(1, Math.sqrt(dist.variance));
      const l10Rate = hitL10 && hitL10.n - hitL10.pushes >= 5 ? hitL10.hits / (hitL10.n - hitL10.pushes) : null;
      const seasonDecided = hitSeason ? hitSeason.n - hitSeason.pushes : 0;
      const seasonRate = seasonDecided >= 10 ? hitSeason.hits / seasonDecided : null;
      const matchupLift = pr.compRows.reduce((s, r) => s + r.base * (r.factor - 1), 0) / Math.max(1, pr.proj);
      const ingr = gradeIngredients({ consistency, insul, seasonRate, l10Rate, matchupLift });
      const recipe = gradeBasis === 'model' ? gradeRecipeFor(asOf) : null;

      // ---- The brain: this prop's facts, and the ideas that were live before its date
      const fGrade = redCount >= 2 || insul < 45 ? 'FLAG' : redCount === 1 || insul < 65 ? 'B' : chanceGrade(win0 / Math.max(1e-6, 1 - push0));
      const Lg = opp.lg || LEAGUE;
      const brainMask = brainFeatures({
        market: prop.market, home: game ? game.home === prop.team : null,
        restDays: profile?.lastDateKey && asOf ? goldDayDiff(asOf, profile.lastDateKey) - 1 : null,
        spread, oppAdjD: opp.adjDrtg, lgAdjD: Lg.adjDrtg, gamePace: (own.pace + opp.pace) / 2, lgPace: Lg.pace,
        usgSpike: isUsgSpike, minL7: profile?.l7?.n >= 3 ? profile.l7.avgMin : null, minSzn: profile?.season?.n >= 5 ? profile.season.avgMin : null,
        l10Rate, seasonRate, tmOut: !!(absence && absence.details && absence.details.length), sznUsg: l7Prop.sznUsg,
        ingr: ingr.m, modelGrade: fGrade, p: win0 / Math.max(1e-6, 1 - push0), line, market: prop.market
      });
      const brainCall = fGrade !== 'FLAG' ? brainAdjust(brainMask, BRAIN_MARKETS.indexOf(prop.market), asOf) : null;
      const winModel = brainCall ? clamp(win0 + (side === 'Over' ? brainCall.adj : -brainCall.adj), 0.02, 0.97) : win0;
      // v3.3.1 market check (69b_book.js): at a DraftKings line the chance starts from the book's no-vig price and moves by how
      // much more or less the model likes this prop than tonight's other lines in the stat (its overall lean removed).
      const mk = typeof bookMarketBlend === 'function' ? bookMarketBlend(prop, side, winModel, push0, line) : null;
      const win = mk ? mk.win : winModel;
      const push = Math.min(push0, 1 - win);
      const evPct = mult ? +(expectedValue(win, push, mult) * 100).toFixed(1) : null;
      const kelly = mult ? kellyFull(win, push, mult) : 0;
      const qKellyStake = +(Math.min((+state.settings.kellyCapPct || 5) / 100, kelly * (+state.settings.kellyFraction || 0.25)) * state.bankroll).toFixed(2);
      const fairMult = fairMultiplier(win, push);
      let oldGrade = null;
      // v3.6.1: at a real DraftKings line only a player who may not play caps the grade. On 3,449 real lines the props with a
      // matchup red flag cleared more often than the clean ones: the book has already priced slow pace, defense and fouls.
      const atBook = !!prop.bookSrc && line === +prop.line, gateReds = atBook ? bookHardFlags(flags) : redCount, gateInsul = atBook && !gateReds ? 99 : insul;
      if (gateReds >= 2 || gateInsul < 45) { grade = 'FLAG'; gradeColor = 'crimson'; }
      else if (gateReds === 1 || gateInsul < 65) { grade = 'B'; gradeColor = 'amber'; }
      else if (gradeBasis === 'ev' && evPct >= 6.0 && insul >= 78) { grade = 'A++'; gradeColor = 'emerald'; }
      else if (gradeBasis === 'ev' && evPct >= 1.5 && insul >= 68) { grade = 'A+'; gradeColor = 'emerald'; }
      else if (gradeBasis === 'model') {
        // v3.2: the grade is the calibrated chance (after the brain), so a higher grade means a likelier hit.
        // The old checklist recipe is kept alongside as `oldGrade` for the Report Card's comparison.
        grade = chanceGrade(win / Math.max(1e-6, 1 - push));
        oldGrade = modelGradeFrom(ingr, recipe.active);
        // v3.7: likely to hit is not enough. A pick the site itself expects to lose money at DraftKings' price never gets a top grade.
        if (atBook && isNum(evPct) && evPct < 0) grade = capGrade(grade, 'A');
        if (grade !== 'A') gradeColor = 'emerald';
      }
      // A big model-vs-history gap can't earn A++ (manual baselines are labeled, not capped).
      if (GRADE_ORDER.includes(grade)) {
        if (gap) { grade = capGrade(grade, 'A+'); if (oldGrade) oldGrade = capGrade(oldGrade, 'A+'); }
        if (grade === 'A') gradeColor = 'cyan';
      }
      if (!oldGrade && GRADE_ORDER.includes(grade)) oldGrade = grade;
      // One A++ per player per game (board props; the history rebuild caps its own list)
      const gradeUncapped = grade;
      let stackedBy = null;
      if (grade === 'A++') {
        stackedBy = a2CapFor(prop, asOf, game?.eventId, prop.market, side, line);
        if (stackedBy) grade = 'A+';
      }

      let tsSignal = '';
      if (isNum(l7Prop.usg) && isNum(l7Prop.ts)) {
        if (l7Prop.usg >= 26 && l7Prop.ts < 56.5) tsSignal = 'BUY-LOW TS%';
        else if (l7Prop.usg < 20 && l7Prop.ts >= 68.0) tsSignal = 'SELL-HIGH TS%';
      }

      return { ...base, proj: +pr.proj.toFixed(1), stdDev: +Math.sqrt(dist.variance).toFixed(2), dist, hitProb: win, pushProb: push,
        p25Floor: distQuantile(dist, 0.25), p75Ceil: distQuantile(dist, 0.75), median: distQuantile(dist, 0.5),
        impliedProb: mult ? 1 / mult : null, evPct, fairMult, qKellyStake, insul, flags, grade, gradeColor, gradeBasis, tsSignal,
        gradeUncapped, oldGrade, stackedBy, ingr: ingr.m, ingrRelaxed: ingr.r, recipeActive: recipe ? recipe.active : null, seasonRate, l10Rate, matchupLift, consistency,
        dataSource: pr.source, nGames: profile?.n || 0, hitL10, hitSeason, build: pr, pf, ftr, threePar, learn, rawWin,
        preBrainProb: win0, prePush: push0, brain: brainCall, brainMask, linePricing, distModel, modelOnlyProb: winModel, marketCheck: mk,
        tailNote: lp.kind === 'long shot' ? { model: clamp(lp.raw, 0.02, 0.97), checked: win0, pb: side === 'Under' ? 1 - +prop.tailCheck.pb : +prop.tailCheck.pb } : null,
        altNote: lp.kind === 'alt line' ? { model: clamp(lp.raw, 0.02, 0.97), checked: win0 } : null };
    }

    function passesFilters(ev) {
      const has = (code) => ev.flags.some(f => f.code === code);
      if (state.filters.hideFoulTraps && has('FOUL')) return false;
      if (state.filters.hidePaceTraps && has('PACE')) return false;
      if (state.filters.hide3pmVariance && has('3PM')) return false;
      if (state.filters.hideTankingBigs && has('TANK')) return false;
      if (state.filters.hideSecondarySiphon && has('SIPHON')) return false;
      return true;
    }

    function fmtLine(side, line, market) { return `${side === 'Under' ? 'u' : 'o'}${line} ${market}`; }
    function fmtHit(h) { return h && h.n ? `${h.hits}/${h.n - h.pushes}` : '—'; }

    // Usage rows (Tab 2): ESPN box scores + game logs, as of the board's date — no pasting.
    function usageL7For(ev) {
      const l = { min: null, sznMin: null, usg: null, sznUsg: null, ts: null, efg: null, astPct: null, rebPct: null, ftr: null, threePar: null, pie: null, ...(ev.l7 || {}) };
      const P = ev.profile;
      if (P && P.l7.n >= 3) {
        l.min = +P.l7.avgMin.toFixed(1);
        if (isNum(P.sh7.ts)) l.ts = +P.sh7.ts.toFixed(1);
        if (isNum(P.sh7.efg)) l.efg = +P.sh7.efg.toFixed(1);
        if (isNum(P.sh7.ftr)) l.ftr = +P.sh7.ftr.toFixed(2);
        if (isNum(P.sh7.threePar)) l.threePar = +P.sh7.threePar.toFixed(2);
        if (!isNum(l.sznMin) && P.season?.n >= 5) l.sznMin = +P.season.avgMin.toFixed(1);
        l.__espn = true;
      }
      l.minDelta = isNum(l.min) && isNum(l.sznMin) ? +(l.min - l.sznMin).toFixed(1) : null;
      return l;
    }
    function tsSignalFor(l7) {
      if (!isNum(l7.usg) || !isNum(l7.ts)) return '';
      if (l7.usg >= 26 && l7.ts < 56.5) return 'BUY-LOW TS%';
      if (l7.usg < 20 && l7.ts >= 68.0) return 'SELL-HIGH TS%';
      return '';
    }
    function getAllUsageRows() {
      // One row per player: the board's props first, then everyone else on the selected day's slate.
      const seen = new Set();
      const day = state.viewDateKey;
      const propRows = getBoardScopeProps()
        .filter(p => { const k = normalizeStr(p.player); if (seen.has(k)) return false; seen.add(k); return true; })
        .map(p => { const ev = evaluateQuantProp(p); return { ...ev, l7: usageL7For(ev), isProp: true }; });
      const oppOf = {};
      getSlateGames().forEach(g => { oppOf[g.away] = g.home; oppOf[g.home] = g.away; });
      const rosterRows = [];
      TEAMS_DATA.filter(t => t.onSlate).forEach(t => (espnRosterState.byTeam.get(t.abbr) || []).forEach(r => {
        const k = normalizeStr(r.fullName);
        if (!r.athleteId || seen.has(k)) return;
        const rec = gameLogState.byAthlete.get(String(r.athleteId));
        if (!rec || rec.status !== 'ok') return;
        const profile = getProfile(r.athleteId, day);
        if (!profile || profile.l7.n < 3) return;
        seen.add(k);
        const l7 = usageL7For({ l7: tdUsageFor(r.athleteId, day) || {}, profile });
        const usgDelta = isNum(l7.usg) && isNum(l7.sznUsg) ? +(l7.usg - l7.sznUsg).toFixed(1) : null;
        const volDelta = isNum(profile.volDelta) ? +profile.volDelta.toFixed(1) : null;
        rosterRows.push({ id: `u_${r.athleteId}`, player: r.fullName, team: t.abbr, pos: r.pos, athleteId: r.athleteId, status: r.status, profile,
          ownTeam: getTeam(t.abbr), oppTeam: oppOf[t.abbr] ? getTeam(oppOf[t.abbr]) : null, l7, usgDelta, volDelta,
          isUsgSpike: (isNum(usgDelta) && usgDelta >= 2.5) || (isNum(volDelta) && volDelta >= 12), tsSignal: tsSignalFor(l7), isProp: false });
      }));
      return [...propRows, ...rosterRows];
    }
