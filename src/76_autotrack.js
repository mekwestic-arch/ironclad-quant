    // =========================================================================
    // AUTO-TRACK — every A / A+ / A++ prop on today's board is snapshotted,
    // kept fresh until its game tips, then frozen and settled from ESPN box
    // scores. Separate from paper slips so it never touches P&L; feeds the
    // Model Report Card so accuracy is measured on every pick, not just the
    // ones you chose to bet.
    // =========================================================================
    const AUTO_TRACK_GRADES = ['A++', 'A+', 'A'];
    const AUTO_TRACK_CAP = 8000;   // a full season fits easily in the compact storage format
    const autoTrackState = { lastRun: 0, pending: null, timer: null, clearArmed: false, viewDate: '' };

    function autoTrackEnabled() { return state.settings.autoTrack !== false; }
    function autoTrackId(date, player, market, side) { return `${date}|${normalizeStr(player)}|${market}|${side}`; }
    function autoGameStarted(game, tipISO) {
      if (game && game.state && game.state !== 'pre') return true;
      const t = Date.parse(game?.tipISO || tipISO || '');
      return Number.isFinite(t) && Date.now() >= t;
    }
    // Fields that matter for accuracy; used to avoid rewriting storage when nothing changed.
    function autoSig(r) { return [r.autoRank, r.line, r.side, r.mult, r.book, r.openLine, r.openMult, r.grade, r.gradeBasis, r.modelProb, r.rawProb, r.pushProb, r.evPct, r.proj, r.sd, r.insulation, (r.flags || []).join(','), r.gold, r.tipISO, r.eventId].join('|'); }

    function autoSnapshot(p, ev, prev) {
      const now = new Date().toISOString();
      return {
        id: autoTrackId(p.date, p.player, p.market, ev.side), date: p.date, propId: p.id, sport: 'NBA',
        player: p.player, team: ev.team || p.team, opp: ev.opp || p.opp, gameId: ev.game?.id || p.gameId || '', eventId: ev.game?.eventId || '',
        market: p.market, side: ev.side, line: +ev.line, mult: ev.mult ? +ev.mult : null, isModelLine: !!p.isAuto && !p.bookSrc,
        book: p.bookSrc || '', openLine: p.bookSrc && isNum(p.bookOpenLine) ? +p.bookOpenLine : null, openMult: p.bookSrc && isNum(p.bookOpenMult) ? +p.bookOpenMult : null,
        grade: ev.grade, gradeBasis: ev.gradeBasis || (isNum(ev.evPct) ? 'ev' : 'model'), insulation: ev.insul ?? null,
        gv: GRADE_VERSION, oldGrade: ev.oldGrade || null, ingr: isNum(ev.ingr) ? ev.ingr : null, seasonRate: isNum(ev.seasonRate) ? +ev.seasonRate.toFixed(3) : null,
        flags: (ev.flags || []).map(f => f.code), usgSpike: !!ev.isUsgSpike,
        gold: isGoldMotor({ athleteId: ev.athleteId, player: p.player, team: ev.team || p.team }),
        modelProb: +ev.hitProb.toFixed(4), pushProb: +(ev.pushProb || 0).toFixed(4),
        learned: !!ev.learn?.active, rawProb: isNum(ev.rawWin) ? +ev.rawWin.toFixed(4) : null,
        brainAdj: isNum(ev.preBrainProb) ? +(ev.hitProb - ev.preBrainProb).toFixed(4) : 0,   // how far the brain moved the chance
        impliedProb: ev.mult ? +(1 / ev.mult).toFixed(4) : null, evPct: isNum(ev.evPct) ? +ev.evPct.toFixed(2) : null,
        proj: ev.proj ?? null, sd: ev.stdDev ?? null, hitL10: ev.hitL10 ? fmtHit(ev.hitL10) : '', nGames: ev.nGames || 0,
        autoRank: p.isAuto && +p.autoRank > 0 ? +p.autoRank : null,
        modelVersion: MODEL_VERSION, tipISO: ev.game?.tipISO || prev?.tipISO || '', source: 'live',
        firstSeenAt: prev?.firstSeenAt || now, capturedAt: now, locked: false, lockedAt: null,
        status: 'Pending', actualStat: '', autoSettled: ''
      };
    }

    // Returns true when anything changed.
    function runAutoTrack() {
      autoTrackState.lastRun = Date.now();
      if (!autoTrackEnabled()) return false;
      const today = state.todayKey;
      const nowIso = new Date().toISOString();
      let changed = false, newlyLocked = 0;
      const slateIsToday = state.slate.dateKey === today && !state.slate.loading && state.slate.source !== 'error';
      const games = slateIsToday ? getSlateGames() : [];
      const gameFor = (r) => games.find(g => r.eventId && g.eventId === r.eventId) || games.find(g => [g.away, g.home].includes(r.team) && (!r.opp || [g.away, g.home].includes(r.opp)));

      // 1) Freeze every snapshot whose game has tipped (or whose day has passed).
      state.autoTracked.forEach(r => {
        if (r.locked) return;
        if (r.date < today || autoGameStarted(gameFor(r), r.tipISO)) { r.locked = true; r.lockedAt = nowIso; changed = true; newlyLocked++; }
      });

      // 2) Capture / refresh pre-tip snapshots for today's slate.
      if (slateIsToday) {
        refreshA2Owners();   // one A++ per player per game
        const byId = new Map(state.autoTracked.map(r => [r.id, r]));
        const keep = new Set();
        const best = new Map(); // id -> { p, ev } (a book-priced prop beats a model-line auto prop for the same player/market/side)
        getAllProps().forEach(p => {
          if (p.date !== today || p.isSample) return;
          const ev = evaluateQuantProp(p);
          const id = autoTrackId(p.date, p.player, p.market, ev.side);
          const prev = byId.get(id);
          if (prev?.locked) { keep.add(id); return; }
          if (!ev.game) return;                                   // not on today's slate
          if (autoGameStarted(ev.game, ev.game.tipISO)) return;   // never capture after tip
          if (!ev.dist || !isNum(ev.hitProb)) { if (prev) keep.add(id); return; } // log still loading: keep the last snapshot
          if (!AUTO_TRACK_GRADES.includes(ev.grade)) return;
          const cur = best.get(id);
          const better = !cur || (!!ev.mult && !cur.ev.mult) || (!!ev.mult === !!cur.ev.mult && ev.hitProb > cur.ev.hitProb);
          if (better) best.set(id, { p, ev });
        });
        best.forEach(({ p, ev }, id) => {
          keep.add(id);
          const prev = byId.get(id);
          const snap = autoSnapshot(p, ev, prev);
          ledgerSafe(() => ledgerDecideAuto(snap, p, ev));   // forward ledger: freeze the decision the first time it's made
          if (!prev) { state.autoTracked.unshift(snap); changed = true; }
          else if (autoSig(prev) !== autoSig(snap) || prev.propId !== snap.propId) { Object.assign(prev, snap); changed = true; }
        });
        // 3) Unlocked snapshots for today that fell below A (or whose prop was removed) before tip are dropped.
        const before = state.autoTracked.length;
        state.autoTracked = state.autoTracked.filter(r => r.locked || r.date !== today || keep.has(r.id));
        if (state.autoTracked.length !== before) changed = true;
      }

      if (state.autoTracked.length > AUTO_TRACK_CAP) {
        state.autoTracked.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
        state.autoTracked = state.autoTracked.slice(0, AUTO_TRACK_CAP);
        changed = true;
      }
      if (changed) {
        Persist.schedule();
        renderAutoTrackPanel();
        if (newlyLocked) { renderReportCard(); syncEspnPaperHistory(false); }
      }
      return changed;
    }

    // Throttled entry point called after every repaint and once a minute.
    function scheduleAutoTrack() {
      const wait = Math.max(0, 4000 - (Date.now() - autoTrackState.lastRun));
      if (autoTrackState.pending) return;
      autoTrackState.pending = setTimeout(() => {
        autoTrackState.pending = null;
        try { runAutoTrack(); } catch (e) { console.error('Auto-track error:', e); }
        try { runLadders(); } catch (e) { console.error('Ladder error:', e); }
        try { runDark(); } catch (e) { console.error('Long-shot error:', e); }
      }, wait);
    }
    function startAutoTrackTimer() {
      if (autoTrackState.timer) clearInterval(autoTrackState.timer);
      autoTrackState.timer = setInterval(scheduleAutoTrack, 60000);
    }

    // Pending auto-tracked props as slip-shaped containers so the ESPN box-score settler can grade them.
    function autoTrackContainers() {
      const byDate = new Map();
      state.autoTracked.forEach(r => {
        if (r.status !== 'Pending' || !r.locked) return; // only frozen (tipped) snapshots are settled
        if (!byDate.has(r.date)) byDate.set(r.date, []);
        byDate.get(r.date).push(r);
      });
      return [...byDate.entries()].map(([date, legs]) => ({
        id: `auto_${date}`, isAutoTrack: true, gameDate: date,
        createdAt: `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}T18:00:00Z`, legs
      })).concat(ladderContainers(), darkContainers());
    }

