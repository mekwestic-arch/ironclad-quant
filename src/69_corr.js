    // =========================================================================
    // 12E. LEARNED LEG CORRELATIONS (v3.2) — how two legs really move together
    // =========================================================================
    // The slip and ladder math links same-game legs with a correlation. Until v3.2 those were fixed rules
    // (same player 0.65 / 0.30, teammates' rebounds −0.15, passer→scorer +0.15, …). Now, when both players'
    // ESPN game logs are loaded, the correlation is measured from the games they actually shared before the
    // slip's date (the same player: his own games), and shrunk toward the old rule by 20 games' worth of
    // weight, so a handful of shared games barely moves it. Opponents rarely share enough games, so they keep
    // the rule. Pure model code stays in 30_model.js; legCorrelation() asks this module first.
    const CORR_CFG = { n0: 20, minShared: 8, maxGames: 60, cap: 0.9 };
    const corrMemo = new Map();
    function corrPearson(pairs) {
      const n = pairs.length;
      if (n < 3) return null;
      let sx = 0, sy = 0;
      pairs.forEach(([x, y]) => { sx += x; sy += y; });
      const mx = sx / n, my = sy / n;
      let vx = 0, vy = 0, cxy = 0;
      pairs.forEach(([x, y]) => { vx += (x - mx) ** 2; vy += (y - my) ** 2; cxy += (x - mx) * (y - my); });
      return vx > 1e-9 && vy > 1e-9 ? cxy / Math.sqrt(vx * vy) : null;
    }
    // { rho, n, r, prior, source: 'learned' | 'rule' } for two legs, or null when the rule should be used as is.
    function learnedLegCorrelation(a, b, prior) {
      if (!a || !b || a.athleteId == null || b.athleteId == null || !isNum(prior)) return null;
      if (typeof gameLogState === 'undefined') return null;
      const ida = String(a.athleteId), idb = String(b.athleteId), same = ida === idb;
      if (same && a.market === b.market) return { rho: 0.95, n: 0, r: 1, prior, source: 'same stat' };
      const ra = gameLogState.byAthlete.get(ida), rb = same ? ra : gameLogState.byAthlete.get(idb);
      if (!ra || ra.status !== 'ok' || !rb || rb.status !== 'ok') return null;
      const date = a.date || b.date || state.todayKey || '99999999';
      const key = `${ida}|${a.market}|${idb}|${b.market}|${date}|${ra.fetchedAt}|${rb.fetchedAt}`;
      if (corrMemo.has(key)) return corrMemo.get(key);
      const played = (rec) => (rec.log || []).filter(g => g.min > 0 && g.dateKey < date && g.eventId).slice(0, CORR_CFG.maxGames);
      const ga = played(ra);
      let pairs;
      if (same) pairs = ga.map(g => [marketValue(g, a.market), marketValue(g, b.market)]);
      else {
        const byEvent = new Map(played(rb).map(g => [String(g.eventId), g]));
        pairs = ga.filter(g => byEvent.has(String(g.eventId))).map(g => [marketValue(g, a.market), marketValue(byEvent.get(String(g.eventId)), b.market)]);
      }
      pairs = pairs.filter(([x, y]) => isNum(x) && isNum(y));
      const r = pairs.length >= CORR_CFG.minShared ? corrPearson(pairs) : null;
      const n = pairs.length;
      const out = isNum(r)
        ? { rho: clamp((n * r + CORR_CFG.n0 * prior) / (n + CORR_CFG.n0), -CORR_CFG.cap, CORR_CFG.cap), n, r, prior, source: 'learned' }
        : null;
      if (corrMemo.size > 3000) corrMemo.clear();
      corrMemo.set(key, out);
      return out;
    }
    // For the slip: a plain-words line about how the same-game legs were linked.
    function corrNoteFor(legs) {
      let learned = 0, rule = 0, games = 0;
      for (let i = 0; i < legs.length; i++) for (let j = i + 1; j < legs.length; j++) {
        const a = legs[i], b = legs[j];
        if (normalizeStr(a.player) !== normalizeStr(b.player) && legGameKey(a) !== legGameKey(b)) continue;
        const info = legCorrelationInfo(a, b);
        if (info.source === 'learned') { learned++; games += info.n; } else rule++;
      }
      if (!learned && !rule) return '';
      return learned ? `Linked legs measured from ${Math.round(games / learned)} shared games on average${rule ? `; ${rule} pair${rule === 1 ? '' : 's'} by rule (too few shared games)` : ''}.`
        : 'Linked legs use the standard rules (not enough shared games to measure).';
    }
