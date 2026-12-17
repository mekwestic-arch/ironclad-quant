    // =========================================================================
    // FORWARD LEDGER, NFL side (v2.1.1): what the generic ledger (88_ledger.js) needs from this site.
    // Decisions come from live auto-tracking (autoTrackLive) and paper slips (trackPaperSlip); closes from
    // data/snapshots/nfl/ (the repo's GitHub Action); grades from the site's own box-score settlement.
    // ESPN's free feed posts NFL player-prop LINES but no prices, so NFL closes are "line-only" (line movement, no devig);
    // prices exist only where you typed them on a paper slip.
    // =========================================================================
    const LEDGER_NFL_TYPES = {
      pass_yds: ['Total Passing Yards'], pass_att: ['Total Passing Attempts'], pass_cmp: ['Total Pass Completions', 'Total Passing Completions'],
      pass_td: ['Total Passing Touchdowns'], pass_int: ['Total Passing Interceptions', 'Total Interceptions Thrown'], pass_rush_yds: ['Total Passing Plus Rushing Yards'],
      rush_yds: ['Total Rushing Yards'], rush_att: ['Total Carries', 'Total Rushing Attempts'], rec: ['Total Receptions'], rec_yds: ['Total Receiving Yards'],
      rush_rec_yds: ['Total Rushing Plus Receiving Yards'], k_pts: ['Total Kicking Points']
    };
    function ledgerNflFeatures(ev) {
      const r = (x, d = 3) => (isNum(x) ? +(+x).toFixed(d) : null);
      const P = ev.pp?.P || {}, tp = ev.pp?.tp || {};
      return {
        proj: r(ev.proj, 2), sd: r(ev.stdDev, 2), median: r(ev.median, 2), nGames: ev.nGames || 0, pos: ev.pos || '', status: ev.status || '',
        share: P.share ? { tgt: r(P.share.tgt), car: r(P.share.car), att: r(P.share.att) } : null, l3: P.l3 ? { tgt: r(P.l3.tgt), car: r(P.l3.car) } : null,
        teamPlays: r(tp.plays, 1), implied: r(tp.implied, 1), spread: r(tp.spread, 1), total: r(ev.ctx?.game?.total, 1), weather: ev.ctx?.wxKind || null,
        seasonRate: r(ev.seasonRate), l5Rate: r(ev.l5Rate), lift: r(ev.lift), consistency: r(ev.consistency), ingr: isNum(ev.ingr) ? ev.ingr : null,
        learned: !!ev.learned, rawProb: r(ev.rawWin, 4), preBrainProb: r(ev.preBrainProb, 4), pushProb: r(ev.pushProb, 4), brain: ev.brainMask || null,
        grade: ev.grade, gradeBasis: ev.gradeBasis, insul: r(ev.insul), gold: !!ev.gold, flags: (ev.flags || []).map(f => f.code)
      };
    }
    // Week ordinals: every feature must come from weeks before the game's week (the guard checks it).
    function ledgerNflThrough(ev) { return isNum(ev?.pp?.P?.lastOrd) ? ev.pp.P.lastOrd : null; }
    function ledgerDecideNflPick(pick, ev) {
      if (!ledger.ready || !pick || pick.lockedAt) return null;
      const ref = `${pick.weekKey}|${pick.athleteId}|${pick.market}`;
      if (ledger.decisions.has(`auto|${ref}|${pick.side}|${+pick.line}`)) return null;
      return ledgerDecide({
        kind: 'auto', ref, date: pick.date, gameDateKey: ordOfWeekKey(pick.weekKey), eventId: pick.eventId, start: pick.kickoff, athleteId: pick.athleteId,
        player: pick.player, team: pick.team, opp: pick.opp, market: pick.market, side: pick.side, line: pick.line, takenDec: pick.mult,
        book: null, modelProb: pick.modelProb, features: { ...ledgerNflFeatures(ev), autoRank: pick.autoRank, isModelLine: true, weekKey: pick.weekKey },
        dataThrough: ledgerNflThrough(ev), modelVersion: MODEL_VERSION
      });
    }
    function ledgerDecideNflSlip(slip, rows) {
      if (!ledger.ready || !slip) return;
      slip.legs.forEach((l, i) => ledgerSafe(() => {
        const ev = rows?.[i]?.ev || null;
        return ledgerDecide({
          kind: 'paper', ref: `${slip.id}|${i}`, date: etDateKey(ev?.kickoff || l.kickoff) || '', gameDateKey: ordOfWeekKey(l.weekKey || ev?.weekKey), eventId: l.eventId || ev?.eventId,
          start: ev?.kickoff || l.kickoff || '', athleteId: l.athleteId, player: l.player, team: l.team, opp: l.opp, market: l.market, side: l.side, line: l.line,
          takenDec: l.mult, book: null, modelProb: l.modelProb, features: ev ? { ...ledgerNflFeatures(ev), slipId: slip.id, legs: slip.legs.length } : { slipId: slip.id },
          dataThrough: ledgerNflThrough(ev), modelVersion: MODEL_VERSION
        });
      }));
    }
    function ledgerNflOutcome(rec) {
      const r = settleOutcome(rec.eventId, rec.athleteId, rec.market, +rec.line, rec.side);
      if (!r) return null;
      if (r.status === 'Void') return { final: true, dnp: true };
      return isNum(r.actual) ? { final: true, dnp: false, actual: r.actual } : null;
    }
    function ledgerBootNfl() {
      return ledgerInit({ sport: 'nfl', snapBase: ledgerSnapBase('../'), typesFor: (m) => LEDGER_NFL_TYPES[m] || [], outcomeFor: ledgerNflOutcome,
        // Picks tracked before the ledger finished opening: record them now from the board already built (changes nothing else).
        onReady: () => {
          if (state.viewWeek !== state.currentWeek || !cand.rows?.length || state.settings.autoTrack === false) return;
          const now = Date.now();
          cand.rows.slice(0, AUTO_COUNT).forEach((r, i) => {
            if (!AUTO_TRACK_GRADES.includes(r.ev.grade)) return;
            const pick = pickFromEval(r.ev, i + 1, 'live');
            if (new Date(pick.kickoff).getTime() > now) ledgerSafe(() => ledgerDecideNflPick(pick, r.ev));
          });
        } });
    }
