    // =========================================================================
    // FORWARD LEDGER, NBA side (v3.4): what the generic ledger (69c_ledger.js) needs from this site.
    // Decisions are recorded from auto-track (76_autotrack.js) and paper slips (72_ui_parlay_slip.js); closes come
    // from data/snapshots/nba/ (the repo's GitHub Action); grades come from the same ESPN box scores as the site.
    // =========================================================================
    const LEDGER_NBA_TYPES = Object.fromEntries(Object.entries(BOOK_TYPES).map(([type, m]) => [m, type]));

    function ledgerNbaFeatures(ev) {
      const r = (x, d = 3) => (isNum(x) ? +(+x).toFixed(d) : null);
      const b = ev.build || {};
      const own = ev.ownTeam || {}, opp = ev.oppTeam || {};
      return {
        proj: r(ev.proj, 2), sd: r(ev.stdDev, 2), median: r(ev.median, 2), nGames: ev.nGames || 0, dist: ev.distModel || null,
        minutes: r(b.minutes, 1), minutesRaw: r(b.minutesRaw, 1), blowF: r(b.blowF), news: r(b.news, 2), histMean: r(b.histMean, 2), histSd: r(b.histSd, 2),
        l7: ev.l7 ? { usg: r(ev.l7.usg, 1), sznUsg: r(ev.l7.sznUsg, 1), min: r(ev.l7.min, 1) } : null,
        usgDelta: r(ev.usgDelta, 1), volDelta: r(ev.volDelta, 1), usgSpike: !!ev.isUsgSpike,
        spread: r(ev.spread, 1), pace: { own: r(own.pace, 1), opp: r(opp.pace, 1) }, oppDrtg: r(opp.adjDrtg ?? opp.drtg, 1),
        teamStats: own.auto || opp.auto ? `box scores before ${opp.asOf || own.asOf}` : 'live team snapshot',
        hitL10: ev.hitL10 ? fmtHit(ev.hitL10) : '', seasonRate: r(ev.seasonRate), l10Rate: r(ev.l10Rate), matchupLift: r(ev.matchupLift), consistency: r(ev.consistency),
        absence: b.absence ? { minF: r(b.absence.minF), out: (b.absence.details || []).map(d => d.name) } : null,
        learned: ev.learn ? { active: !!ev.learn.active, thru: ev.learn.thru ?? null } : null,
        rawProb: r(ev.rawWin, 4), preBrainProb: r(ev.preBrainProb, 4), modelOnlyProb: r(ev.modelOnlyProb, 4), pushProb: r(ev.pushProb, 4),
        brain: ev.brainMask || null, marketCheck: ev.marketCheck ? { book: r(ev.marketCheck.market, 4), model: r(ev.marketCheck.model, 4), lean: r(ev.marketCheck.lean, 4) } : null,
        grade: ev.grade, gradeBasis: ev.gradeBasis, flags: (ev.flags || []).map(f => f.code), linePricing: ev.linePricing?.kind || null
      };
    }
    // Latest date any feature read (all must be before the game date; the leak guard checks it).
    function ledgerNbaThrough(ev) {
      return ledgerMaxDate([ev.profile?.lastDateKey, ev.learn?.thru, ev.l7?.through].map(d => ({ d })), 'd');
    }
    function ledgerNbaBook(eventId, athleteId, market) {
      const b = eventId && athleteId && typeof bookLineFor === 'function' ? bookLineFor(eventId, athleteId, market) : null;
      return b ? { src: BOOK_SRC, line: b.line, overAm: b.over?.am || null, underAm: b.under?.am || null } : null;
    }
    // Auto-track calls this for each pre-tip snapshot it keeps. Cheap when the decision is already on record.
    function ledgerDecideAuto(snap, p, ev) {
      if (!ledger.ready || !snap || snap.locked) return null;
      const ref = `${snap.date}|${normalizeStr(snap.player)}|${snap.market}`;
      if (ledger.decisions.has(`auto|${ref}|${snap.side}|${+snap.line}`)) return null;
      const aid = ev.athleteId || p.athleteId || '';
      return ledgerDecide({
        kind: 'auto', ref, date: snap.date, eventId: snap.eventId, start: snap.tipISO, athleteId: aid, player: snap.player, team: snap.team, opp: snap.opp,
        market: snap.market, side: snap.side, line: snap.line, takenAm: p.bookSrc ? (p.bookAm || null) : null, takenDec: snap.mult,
        book: ledgerNbaBook(snap.eventId, aid, snap.market), modelProb: snap.modelProb, features: { ...ledgerNbaFeatures(ev), autoRank: snap.autoRank, isModelLine: snap.isModelLine },
        dataThrough: ledgerNbaThrough(ev), modelVersion: MODEL_VERSION
      });
    }
    // Paper slips: one decision per leg, frozen when the slip is tracked.
    function ledgerDecideSlip(slip, rows) {
      if (!ledger.ready || !slip) return;
      slip.legs.forEach((l, i) => ledgerSafe(() => {
        const ev = rows?.[i]?.ev || null;
        const aid = ev?.athleteId || '';
        return ledgerDecide({
          kind: 'paper', ref: `${slip.id}|${i}`, date: l.propDate || slip.gameDate, eventId: l.eventId, start: l.tipISO, athleteId: aid, player: l.player, team: l.team, opp: l.opp,
          market: l.market, side: l.side, line: l.line, takenDec: l.mult, book: ledgerNbaBook(l.eventId, aid, l.market),
          modelProb: l.modelProb, features: ev ? { ...ledgerNbaFeatures(ev), slipId: slip.id, legs: slip.legs.length } : { slipId: slip.id },
          dataThrough: ev ? ledgerNbaThrough(ev) : null, modelVersion: MODEL_VERSION
        });
      }));
    }
    // Final stat for a decision: a settled auto pick or slip leg for the same player, stat and day, else the box score.
    function ledgerNbaOutcome(rec) {
      const same = (l, date) => (date === rec.date) && l.market === rec.market && normalizeStr(l.player) === normalizeStr(rec.player);
      const settled = (l) => l.status && l.status !== 'Pending';
      const auto = state.autoTracked.find(r => same(r, r.date) && settled(r) && (r.autoSettled === 'DNP' || r.actualStat !== ''));
      const leg = auto || state.trackedSlips.flatMap(s => s.legs.map(l => ({ l, s }))).map(x => x.l).find(l => same(l, l.propDate) && settled(l) && (l.autoSettled === 'DNP' || l.actualStat !== ''));
      if (leg) return leg.autoSettled === 'DNP' ? { final: true, dnp: true } : { final: true, dnp: false, actual: +leg.actualStat };
      if (typeof findBoxScoreMatchForLeg !== 'function') return null;
      const m = findBoxScoreMatchForLeg({ player: rec.player, team: rec.team, opp: rec.opp, eventId: rec.eventId }, { createdAt: rec.decidedAt, legs: [] });
      if (!m || m.gameState !== 'post') return null;
      if (m.didNotPlay) return { final: true, dnp: true };
      const v = computeMarketStat(m.stats, rec.market);
      return v === null ? null : { final: true, dnp: false, actual: v };
    }
    // Every DraftKings line the board priced before tip: the model's chance for both sides, frozen on first sight.
    function ledgerScanNba(p, g, dateKey, m, b, evs, profile) {
      if (!ledger.ready || dateKey !== state.todayKey) return null;
      const t = Date.parse(g.tipISO || '');
      if ((g.state && g.state !== 'pre') || !(t > Date.now())) return null;
      if (ledger.scans.has(`scan|${dateKey}|${p.athleteId}|${m}|${+b.line}`)) return null;
      const o = evs.Over, u = evs.Under;
      return ledgerScan({
        date: dateKey, eventId: g.eventId, start: g.tipISO, athleteId: p.athleteId, player: p.fullName, team: p.team, opp: g.away === p.team ? g.home : g.away, pos: p.pos || '',
        market: m, line: b.line, overAm: b.over?.am, underAm: b.under?.am, pOver: o.hitProb, pUnder: u.hitProb, pushP: o.pushProb || 0,
        pOverModel: isNum(o.modelOnlyProb) ? o.modelOnlyProb : o.hitProb, pUnderModel: isNum(u.modelOnlyProb) ? u.modelOnlyProb : u.hitProb,
        dataThrough: ledgerMaxDate([{ d: profile.lastDateKey }, { d: o.learn?.thru }], 'd'), modelVersion: MODEL_VERSION
      });
    }
    // Final stat for a scan record: the game's ESPN box score (one download per game, kept for the session).
    async function ledgerNbaScanOutcome(rec) {
      let box = ledger.boxes.get(rec.eventId);
      if (!box || (box.state !== 'post' && Date.now() - box.at > 10 * 60e3)) {
        const sum = await fetchJsonWithRetry(`${ESPN_SITE}/summary?event=${rec.eventId}`, 2, 600, 15000);
        if (!sum) return null;
        const comp = sum.header?.competitions?.[0] || {};
        const st = comp.status?.type?.state || '';
        const meta = { id: rec.eventId, state: st, dateKey: rec.date, teams: (comp.competitors || []).map(c => normalizeEspnAbbr(c.team?.abbreviation || '')), shortDetail: '' };
        box = { at: Date.now(), state: st, rows: st === 'post' ? parseEspnBoxScoreSummary(sum, meta) : [] };
        ledger.boxes.set(rec.eventId, box);
      }
      if (box.state !== 'post' || !box.rows.length) return null;
      const row = box.rows.find(x => x.athleteId === String(rec.athleteId)) || box.rows.find(x => x.normName === normalizeStr(rec.player));
      if (!row || row.didNotPlay) return { final: true, dnp: true };
      const v = computeMarketStat(row.stats, rec.market);
      return v === null ? null : { final: true, dnp: false, actual: v };
    }
    function ledgerBootNba() {
      return ledgerInit({ sport: 'nba', snapBase: ledgerSnapBase('./'), typesFor: (m) => (LEDGER_NBA_TYPES[m] ? [LEDGER_NBA_TYPES[m]] : []), outcomeFor: ledgerNbaOutcome, scanOutcome: ledgerNbaScanOutcome,
        onReady: () => { if (typeof scheduleAutoTrack === 'function') scheduleAutoTrack(); } });
    }
