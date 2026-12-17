    // =========================================================================
    // TEAMMATE ABSENCES — measured, not guessed.
    // From the game logs: how did this player's minutes and per-minute production
    // change in games a teammate missed? When that teammate is out tonight, the
    // projection moves by that measured change, shrunk toward "no change" for small
    // samples, and only for the share of his recent games that still had the
    // teammate (if the teammate has been out for weeks, the recent numbers already
    // reflect it, so it isn't counted twice).
    // =========================================================================
    const ABS_K = 6;                      // shrinkage: games-without needed to trust half the measured change
    const ABS_MIN_ROLE = 18;              // teammate must average 18+ minutes to matter
    const ABS_COMPS = ['pts', 'reb', 'ast', 'tpm', 'stl', 'blk'];

    // Pure: with/without split for player P vs teammate Q, using games before beforeKey.
    function computeAbsenceSplit(pLog, qLog, beforeKey, maxGames = 60) {
      const pRows = (pLog || []).filter(g => g.min > 0 && g.dateKey < beforeKey && g.eventId).slice(0, maxGames);
      assertNoLeak(ledgerMaxDate(pRows, 'dateKey'), beforeKey, 'absence split');
      const qPlayed = new Set((qLog || []).filter(g => g.min > 0 && g.eventId).map(g => String(g.eventId)));
      const shared = pRows.filter(g => qPlayed.has(String(g.eventId)));
      if (!shared.length) return null;
      // Only games since they were first teammates count as "without" (a trade isn't an absence)
      const firstShared = shared.reduce((m, g) => (g.dateKey < m ? g.dateKey : m), shared[0].dateKey);
      const withRows = shared;
      const withoutRows = pRows.filter(g => g.dateKey >= firstShared && !qPlayed.has(String(g.eventId)));
      const sumOf = (rows, k) => rows.reduce((s, g) => s + (+g[k] || 0), 0);
      const minWith = sumOf(withRows, 'min'), minWithout = sumOf(withoutRows, 'min');
      const rate = (rows, mins) => Object.fromEntries(ABS_COMPS.map(c => [c, mins > 0 ? sumOf(rows, c) / mins : 0]));
      return {
        nWith: withRows.length, nWithout: withoutRows.length,
        avgMinWith: withRows.length ? minWith / withRows.length : 0,
        avgMinWithout: withoutRows.length ? minWithout / withoutRows.length : 0,
        rateWith: rate(withRows, minWith), rateWithout: rate(withoutRows, minWithout),
        withEvents: new Set(withRows.map(g => String(g.eventId)))
      };
    }
    // Pure: turn a split into multipliers. shareWith = recency weight of his recent games that had the teammate.
    function absenceEffect(split, shareWithMin, shareWithRate) {
      if (!split || split.nWithout < 2 || split.nWith < 3) return null;
      const w = split.nWithout / (split.nWithout + ABS_K);
      const minRaw = split.avgMinWith > 0 ? split.avgMinWithout / split.avgMinWith : 1;
      const minF = 1 + (clamp(1 + (minRaw - 1) * w, 0.85, 1.3) - 1) * shareWithMin;
      const rateF = {};
      ABS_COMPS.forEach(c => {
        const rw = split.rateWith[c], ro = split.rateWithout[c];
        const raw = rw > 0 ? ro / rw : 1;
        rateF[c] = 1 + (clamp(1 + (raw - 1) * w, 0.85, 1.35) - 1) * shareWithRate;
      });
      return { minF, rateF, w };
    }
    // Recency weight (same half-life the profile uses) of his recent games that had the teammate.
    function recencyShare(games, withEvents, halfLife) {
      let tot = 0, withW = 0;
      games.forEach((g, i) => { const w = Math.pow(0.5, i / halfLife); tot += w; if (withEvents.has(String(g.eventId))) withW += w; });
      return tot > 0 ? withW / tot : 0;
    }

    // ---------------------------------------------------------------- app glue
    const absMemo = new Map();
    // Teammates listed Out/Doubtful on ESPN's roster right now (only meaningful for today's props).
    function rosterOuts(team, athleteId) {
      return (espnRosterState.byTeam.get(team) || [])
        .filter(r => r.athleteId && String(r.athleteId) !== String(athleteId) && /^(out|doubtful)\b/i.test(r.status || r.injuryNote || ''))
        .map(r => String(r.athleteId));
    }
    function absenceFor(prop, athleteId, profile, hl) {
      if (!athleteId || !profile) return null;
      const outs = Array.isArray(prop.teammatesOut) ? prop.teammatesOut.map(String)
        : (prop.date === state.todayKey ? rosterOuts(prop.team, athleteId) : []);
      if (!outs.length) return null;
      const pRec = gameLogState.byAthlete.get(String(athleteId));
      if (!pRec || pRec.status !== 'ok') return null;
      const key = `${athleteId}|${prop.date}|${outs.join(',')}|${hl.min}|${hl.rate}|${pRec.fetchedAt}`;
      if (absMemo.has(key)) return absMemo.get(key);
      let minF = 1;
      const rateF = Object.fromEntries(ABS_COMPS.map(c => [c, 1]));
      const details = [];
      outs.forEach(qId => {
        const qRec = gameLogState.byAthlete.get(String(qId));
        const qName = espnRosterState.byAthlete.get(String(qId))?.fullName || 'Teammate';
        if (!qRec || qRec.status !== 'ok') { details.push({ name: qName, note: 'game log not loaded' }); return; }
        const qProf = getProfile(qId, prop.date);
        if (!qProf || qProf.season.avgMin < ABS_MIN_ROLE) return;   // bench teammates don't move the needle
        const split = computeAbsenceSplit(pRec.log, qRec.log, prop.date);
        const shareMin = split ? recencyShare(profile.games, split.withEvents, hl.min) : 0;
        const shareRate = split ? recencyShare(profile.games, split.withEvents, hl.rate) : 0;
        const eff = absenceEffect(split, shareMin, shareRate);
        if (!eff) { details.push({ name: qName, note: split ? `only ${split.nWithout} game${split.nWithout === 1 ? '' : 's'} without him so far — not enough to measure` : 'no shared games to compare' }); return; }
        minF *= eff.minF;
        ABS_COMPS.forEach(c => { rateF[c] *= eff.rateF[c]; });
        details.push({ name: qName, nWithout: split.nWithout, minDelta: split.avgMinWithout - split.avgMinWith, minF: eff.minF, rateF: eff.rateF, shareMin });
      });
      minF = clamp(minF, 0.8, 1.35);
      ABS_COMPS.forEach(c => { rateF[c] = clamp(rateF[c], 0.8, 1.4); });
      const out = details.length ? { minF, rateF, details, outs } : null;
      absMemo.set(key, out);
      if (absMemo.size > 4000) absMemo.clear();
      return out;
    }
