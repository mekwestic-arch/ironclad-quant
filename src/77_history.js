    // =========================================================================
    // PLAYER PROP HISTORY — a complete daily record of the model's picks.
    //  • Live: today's A / A+ / A++ props, snapshotted before tip (76_autotrack.js).
    //  • Rebuilt: every finished day without live picks (including days the site
    //    was never opened) is replayed from ESPN: that day's scoreboard + box
    //    scores, the same candidate scan as the live board, and a model that only
    //    sees games played BEFORE that date. Picks are graded from the box score.
    // Runs 12 s after open, when the page comes back to the front, when this tab is opened, at midnight
    // and every 30 minutes while open; each day is done once.
    // =========================================================================
    const HIST_MAX_DAYS = 200;
    const PICKS_VERSION = 3;   // v2: top 30 per day with ranks · v3: evidence-based A++ recipe, one A++ per player per game
    const HIST_QUICK_BACKLOG = 3;   // with more days than this to fill, the newest game day is added first (a quick look)
    const histState = { running: false, done: 0, total: 0, current: '', errors: 0, finishedAt: null, timer: null, retry: null, phase: '', quickDay: '', offline: false, failed: {} };
    const phState = { range: 'all', grade: 'ALL', market: 'ALL', result: 'ALL', source: 'ALL', rank: 'ALL', search: '', view: 'picks', day: '', limit: 100 };
    // Hand the page back between chunks of work. A message-channel hop rather than setTimeout(0):
    // browsers slow chained timers in background tabs to about one a minute, which made a season
    // replay crawl whenever the window wasn't in front.
    const yieldUI = (() => {
      try {
        const ch = new MessageChannel(), waiting = [];
        ch.port1.onmessage = () => { const go = waiting.shift(); if (go) go(); };
        return () => new Promise(r => { waiting.push(r); ch.port2.postMessage(0); });
      } catch (e) { return () => new Promise(r => setTimeout(r, 0)); }
    })();

    // NBA seasons run October to June: a date from August on belongs to the next year's season.
    const seasonOfKey = (k) => (k ? +k.slice(0, 4) + (+k.slice(4, 6) >= 8 ? 1 : 0) : 0);
    let ssMemo = { key: '', val: null };
    function seasonStartKey() {
      // Called for every projection (team ratings / usage "as of" a date): cache it until logs or days change.
      const pk = state.histMeta.processed ? Object.keys(state.histMeta.processed).length : 0;
      const key = `${state.todayKey}|${gameLogState.byAthlete.size}|${state.histMeta.seasonStart || ''}|${pk}`;
      if (ssMemo.key === key) return ssMemo.val;
      const val = seasonStartKeyRaw();
      ssMemo = { key: `${state.todayKey}|${gameLogState.byAthlete.size}|${state.histMeta.seasonStart || ''}|${pk}`, val };
      return val;
    }
    function seasonStartKeyRaw() {
      const yest = addDaysToKey(state.todayKey, -1), season = seasonOfKey(yest);
      let min = null;   // first regular-season game in any loaded log (preseason is filtered by the parser)
      gameLogState.byAthlete.forEach(rec => {
        if (rec.status !== 'ok') return;
        rec.log.forEach(r => { if (r.dateKey && seasonOfKey(r.dateKey) === season && (!min || r.dateKey < min)) min = r.dateKey; });
      });
      // Remembered between visits. Player logs only load for today's games, so on a day with no NBA games
      // (Dec 9, 2026, the day after the Cup semifinals) the start used to be unknowable and yesterday was
      // never added.
      const meta = state.histMeta;
      const saved = meta.seasonStart && seasonOfKey(meta.seasonStart) === season ? meta.seasonStart : null;
      if (min && (!saved || min < saved)) { meta.seasonStart = min; Persist.schedule(); return min; }
      if (saved) return saved;
      return Object.keys(meta.processed || {}).filter(k => k <= yest && seasonOfKey(k) === season).sort()[0] || null;
    }
    // dv: rebuilt with team ratings from that day's earlier box scores (v2.17)
    // be: the brain epoch it was replayed with (a brain reset replays the season)
    // cv: replayed with the calibrated model and pre-tip absences (v3.2)
    const histDoneMeta = (games, picks) => ({ games, picks, lv: LEARN_VERSION, ladv: LADDER_VERSION, pv: PICKS_VERSION, gav: GRADE_AUDIT_VERSION, dv: TEAM_DATA_VERSION, be: brain.epoch, cv: CALIB_VERSION });
    function histDayModelDone(x) {
      return !!x && !x.prov && x.lv === LEARN_VERSION && x.ladv === LADDER_VERSION && (x.pv || 1) === PICKS_VERSION && (x.gav || 0) === GRADE_AUDIT_VERSION && x.dv === TEAM_DATA_VERSION && x.be === brain.epoch && x.cv === CALIB_VERSION;
    }
    // Done = picks/learning/ladders current AND that day's team box-score totals stored (they can be dropped if storage fills up).
    function histDayDone(x, D) { return histDayModelDone(x) && !!teamData.days[D] && darkDayDone(D) && calibDayDone(D); }

    // ---- Who was out before tip (v3.2). ESPN's box scores leave inactive players out entirely and list coach's-decision
    // DNPs, which are decided during the game. So a replayed day counts as out: players missing from the box score who
    // played in one of the team's last 3 games, and DNPs for a stated reason other than a coach's decision. Lineups seen
    // in this session are kept in memory (the replay runs oldest first); the last 4 games per team are saved for the
    // next day's single-day rebuild.
    const histLineups = new Map();   // team -> Map(dateKey -> [athleteIds who played])
    function histLineupsOf(team) {
      const mem = histLineups.get(team) || new Map();
      const saved = ((state.histMeta.lineups || {})[team] || []).filter(x => Array.isArray(x) && x.length === 2);
      saved.forEach(([d, ids]) => { if (!mem.has(d)) mem.set(d, String(ids || '').split(',').filter(Boolean)); });
      return mem;
    }
    function histLineupsBefore(team, D, n = 3) {
      const dates = [...histLineupsOf(team).keys()].filter(d => d < D).sort().slice(-n);
      const m = histLineupsOf(team), out = new Set();
      dates.forEach(d => (m.get(d) || []).forEach(id => out.add(String(id))));
      return out;
    }
    function histLineupsAdd(D, entries) {
      const byTeam = {};
      entries.forEach(e => { if (!e.row.didNotPlay && e.row.min > 0) (byTeam[e.p.team] || (byTeam[e.p.team] = [])).push(String(e.p.athleteId)); });
      const meta = state.histMeta.lineups || (state.histMeta.lineups = {});
      Object.entries(byTeam).forEach(([t, ids]) => {
        if (!histLineups.has(t)) histLineups.set(t, new Map());
        histLineups.get(t).set(D, ids);
        const kept = (meta[t] || []).filter(x => Array.isArray(x) && x[0] !== D);
        kept.push([D, ids.join(',')]);
        meta[t] = kept.sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-4);
      });
    }
    // Team -> athlete ids known to be out before tip on D.
    function histPreTipOuts(D, entries) {
      const outs = {}, inBox = {}, anyBox = new Set();
      const add = (t, id) => { const a = outs[t] || (outs[t] = []); if (!a.includes(id)) a.push(id); };
      entries.forEach(e => { const id = String(e.p.athleteId); (inBox[e.p.team] || (inBox[e.p.team] = new Set())).add(id); anyBox.add(id); });
      entries.forEach(e => { if (e.row.espnDnp && e.row.dnpReason && !/coach/i.test(e.row.dnpReason)) add(e.p.team, String(e.p.athleteId)); });
      // missing from his team's box score but recently in its rotation (not traded: he would be in another box score)
      Object.keys(inBox).forEach(t => histLineupsBefore(t, D).forEach(id => { if (!anyBox.has(id)) add(t, id); }));
      return outs;
    }
    function datesToRebuild() {
      const start = seasonStartKey();
      if (!start) return [];
      const out = [];
      let d = addDaysToKey(state.todayKey, -1);
      for (let n = 0; d >= start && n < HIST_MAX_DAYS; n++, d = addDaysToKey(d, -1)) {
        if (!histDayDone(state.histMeta.processed[d], d)) out.push(d);   // new day, a quick look to redo, built by an older model, or its team totals are missing
      }
      return out.reverse(); // oldest first: each day's picks can use what was learned from the days before it
    }
    // A game that never finished that night (postponed, canceled) has no box score to grade from.
    function histGameOff(g, D) {
      if (/postpon|cancel|suspend|forfeit/i.test(`${g.statusName || ''} ${g.shortDetail || ''}`)) return true;
      return g.state === 'pre' && D < addDaysToKey(state.todayKey, -1);   // still "scheduled" two days later: it wasn't played
    }
    function pruneProfileMemo(dateKey) {
      [...profileMemo.keys()].forEach(k => { if (k.split('|')[1] === dateKey) profileMemo.delete(k); });
    }

    async function rebuildDay(D, { needPicks = true, needLearn = true, needLadder = true, needAudit = true, needDark = true, needCalib = true } = {}) {
      const sb = await fetchJsonWithRetry(`${ESPN_SITE}/scoreboard?dates=${D}`, 2, 600);
      if (!sb) return { status: 'error', net: true };
      const games = parseScoreboardSlate(sb).filter(g => g.eventId && !histGameOff(g, D));   // postponed / canceled games are left out, not fatal
      if (!games.length) { tdCollect(D, [], 0); darkMarkEmpty(D); calibMarkEmpty(D); return { status: 'done', games: 0, picks: 0 }; }
      if (games.some(g => g.state === 'in' || g.state === 'pre')) return { status: 'wait' };
      const summaries = await mapLimit(games, 3, async (g) => {
        const data = await fetchJsonWithRetry(`${ESPN_SITE}/summary?event=${g.eventId}`, 2, 600);
        return { g, rows: data ? parseEspnBoxScoreSummary(data, { id: g.eventId, dateKey: D, state: 'post', teams: [g.away, g.home], shortDetail: 'Final' }) : null };
      });
      if (summaries.some(x => !x || !x.rows)) return { status: 'error' };   // one box score missing: try the day again later
      // Team totals for the automatic ratings (63_teamdata.js). D's own games only count for later dates.
      tdCollect(D, summaries, games.length);
      if (!needPicks && !needLearn && !needLadder && !needAudit && !needDark && !needCalib) return { status: 'done', games: games.length, picks: null };   // only the totals were missing

      // Candidate pool = everyone in the box score (DNPs included, like a live board before injury news).
      const entries = [];
      summaries.forEach(({ g, rows }) => rows.forEach(row => {
        const id = row.athleteId || findRosterMatch(row.fullName, row.team)?.athleteId;
        if (!id || ![g.away, g.home].includes(row.team)) return;
        entries.push({ g, row, p: { athleteId: String(id), fullName: row.fullName, team: row.team, pos: espnRosterState.byAthlete.get(String(id))?.pos || 'G/F', status: 'Active' } });
      }));
      await mapLimit([...new Set(entries.map(e => e.p.athleteId))], 5, id => ensureGameLog(id));
      if (gameLogsUnavailable()) return { status: 'error', net: true };

      // Who was out before tip (v3.2): inactive players and DNPs with a stated reason, not coach's decisions made in the game.
      const outsByTeam = histPreTipOuts(D, entries);
      await mapLimit([...new Set(Object.values(outsByTeam).flat())], 5, id => ensureGameLog(id));   // their logs drive the absence splits
      entries.forEach(e => { e.p.teammatesOut = (outsByTeam[e.p.team] || []).filter(id => id !== String(e.p.athleteId)); });
      histLineupsAdd(D, entries);

      // Learning data: raw projection parts vs actual for every player who played, every market, every recency setting.
      const dayStats = {};
      for (let i = 0; i < (needLearn ? entries.length : 0); i++) {
        const e = entries[i];
        if (e.row.didNotPlay || !(e.row.min > 0)) continue;
        const prof = getProfile(e.p.athleteId, D);
        if (!prof || prof.n < 5 || prof.ewMin.avgMin < 15 || goldDayDiff(D, prof.lastDateKey) > 10) continue;
        const sp = teamSpreadFromGame(e.g, e.p.team);
        const opp = e.g.away === e.p.team ? e.g.home : e.g.away;
        Object.keys(MARKET_DEFS).forEach(m => {
          const a = computeMarketStat(e.row.stats, m);
          if (!isNum(a)) return;
          const obs = rawLearnObs({ athleteId: e.p.athleteId, player: e.p.fullName, team: e.p.team, opp, market: m, date: D, spread: isNum(sp) ? sp : 0, pos: e.p.pos, teammatesOut: e.p.teammatesOut });
          Object.entries(obs).forEach(([cfgId, o]) => {
            const byCfg = dayStats[cfgId] || (dayStats[cfgId] = {});
            learnAdd(byCfg[m] || (byCfg[m] = learnEmpty()), a, o.x, o.v);
          });
        });
        if (i % 10 === 9) await yieldUI();
      }
      const learnedDay = Object.fromEntries(Object.entries(dayStats).map(([cfgId, byM]) => [cfgId, Object.fromEntries(Object.entries(byM).map(([m, S]) => [m, learnRound(S)]))]));
      if (needLearn) { learnStoreDay(D, learnedDay); learnBump(); saveLearn(); }

      // Calibration data (67_calib.js): the model's raw curve for every player-stat that played, read at lines across
      // the curve and scored against the box score. Uses only games before D, like everything else in the replay.
      if (needCalib) {
        const obs = [];
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i];
          if (e.row.didNotPlay || !(e.row.min > 0)) continue;
          const prof = getProfile(e.p.athleteId, D);
          if (!prof || prof.n < CALIB_CFG.minGames || prof.ewMin.avgMin < 15 || goldDayDiff(D, prof.lastDateKey) > 10) continue;
          const sp = teamSpreadFromGame(e.g, e.p.team);
          const opp = e.g.away === e.p.team ? e.g.home : e.g.away;
          Object.keys(MARKET_DEFS).forEach(m => {
            const y = computeMarketStat(e.row.stats, m);
            if (!isNum(y)) return;
            const ev = evaluateQuantProp({ id: `cal_${e.p.athleteId}_${m}`, athleteId: e.p.athleteId, player: e.p.fullName, team: e.p.team, opp, gameId: e.g.id, eventId: e.g.eventId, tipISO: e.g.tipISO,
              market: m, side: 'Over', line: 0.5, mult: null, newsAdj: 0, l7: {}, date: D, spread: isNum(sp) ? sp : 0, pos: e.p.pos, status: 'Active', teammatesOut: e.p.teammatesOut, noCalib: true });
            if (ev.dataSource !== 'espn' || !ev.distModel) return;
            obs.push({ market: m, games: prof.n, dist: ev.distModel, y });
          });
          if (i % 8 === 7) await yieldUI();
        }
        calibCollectDay(D, obs);
      }

      // Daily ladders as they would have been built that morning (only games before D; pre-tip absences as known outs)
      let ladders = 0;
      if (needLadder) {
        const players = entries.filter(e => !e.row.didNotPlay && e.row.min > 0).map(e => {
          const sp = teamSpreadFromGame(e.g, e.p.team);
          return { athleteId: e.p.athleteId, player: e.p.fullName, team: e.p.team, opp: e.g.away === e.p.team ? e.g.home : e.g.away, gameId: e.g.id, eventId: e.g.eventId, tipISO: e.g.tipISO,
            date: D, spread: isNum(sp) ? sp : 0, teammatesOut: e.p.teammatesOut, status: 'Active', pos: e.p.pos };
        }).filter(p => { const pr = getProfile(p.athleteId, D); return pr && pr.n >= 5 && pr.ewMin.avgMin >= 22 && goldDayDiff(D, pr.lastDateKey) <= 10; });
        const built = buildLadders(players, D, 'rebuilt');
        const rowsById = new Map(entries.map(e => [String(e.p.athleteId), e.row]));
        ['A', 'B'].forEach(k => {
          const lad = built[k];
          if (!lad || state.ladderLog.some(l => l.id === lad.id)) return;
          lad.legs.forEach(leg => {
            const row = rowsById.get(String(leg.athleteId));
            const v = row ? computeMarketStat(row.stats, leg.market) : null;
            if (!row || row.didNotPlay || !isNum(v)) { leg.status = 'Void'; leg.autoSettled = 'DNP'; return; }
            leg.actualStat = v; leg.status = v > leg.line ? 'Hit' : 'Miss'; leg.autoSettled = 'FINAL';
          });
          lad.lockedAt = lad.legs[0]?.tipISO || null;
          state.ladderLog.push(lad); ladders++;
        });
        if (ladders) await yieldUI();
      }
      // Dancing in the Dark (81_dark.js): that morning's long shots, graded from these box scores, and every milestone scored
      if (needDark) await darkRebuildDay(D, entries);
      if (!needPicks && !needAudit) return { status: 'done', games: games.length, picks: null, ladders };

      // Every market for every player, as the morning scan would have seen it (games before D only)
      const byPlayer = [];
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const sp = teamSpreadFromGame(e.g, e.p.team);
        byPlayer.push(candidateRowsAll(e.p, e.g, D, { spread: isNum(sp) ? sp : 0, teammatesOut: e.p.teammatesOut })
          // a player out for 10+ days would have been listed OUT on the live board
          .filter(x => !(x.dataThrough && goldDayDiff(D, x.dataThrough) > 10))
          .map(x => ({ ...x, box: e.row, g: e.g })));
        if (i % 6 === 5) await yieldUI();
      }

      // Evidence for the A++ recipe: every clean prop the scan saw, against how it finished
      if (needAudit) {
        const acc = gradeAuditEmpty();
        byPlayer.flat().forEach(x => {
          const ev = x.ev;
          if (x.box.didNotPlay || !(x.box.min > 0) || !isNum(ev.hitProb) || !GRADE_TIERS.includes(ev.gradeUncapped) || ev.gradeBasis !== 'model') return;
          const v = computeMarketStat(x.box.stats, x.pseudo.market);
          if (!isNum(v) || v === +ev.line) return;
          gradeAuditAdd(acc, { m: ev.ingr, p: clamp(ev.preBrainProb / Math.max(1e-6, 1 - (ev.prePush || 0)), 0, 1), y: v > ev.line ? 1 : 0, oldGrade: ev.oldGrade, newGrade: ev.gradeUncapped });
        });
        state.gradeAudit.days[D] = gradeAuditRound(acc);
        state.gradeAudit.rev++;
        // The brain files every clean prop of the day with how it finished (its picks for D were already made above).
        const obs = [];
        byPlayer.flat().forEach(x => {
          const ev = x.ev, mi = BRAIN_MARKETS.indexOf(x.pseudo.market);
          if (mi < 0 || x.box.didNotPlay || !(x.box.min > 0) || !isNum(ev.preBrainProb) || ev.gradeBasis !== 'model' || !['A++', 'A+', 'A', 'B'].includes(ev.gradeUncapped) || !isNum(ev.brainMask)) return;
          const v = computeMarketStat(x.box.stats, x.pseudo.market);
          if (!isNum(v) || v === +ev.line) return;
          obs.push({ mask: ev.brainMask, m: mi, p: clamp(ev.preBrainProb / Math.max(1e-6, 1 - (ev.prePush || 0)), 0.01, 0.99), y: v > ev.line ? 1 : 0 });
        });
        brainObserve(D, obs);
      }
      if (!needPicks) return { status: 'done', games: games.length, picks: null, ladders };

      const rows = byPlayer.flatMap(list => list.slice(0, 2));   // a player's best two markets, like the live scan
      rows.sort((a, b) => b.score - a.score);
      const top = capStackedA2(rows.slice(0, AUTO_COUNT).map(x => ({ ...x, key: a2Key(D, x.pseudo.player, x.g.eventId, x.pseudo.opp) })));

      // replacing an older rebuild of this day (e.g. top 15 → top 30): drop its rebuilt picks, keep live ones
      state.autoTracked = state.autoTracked.filter(r => !(r.date === D && r.source === 'rebuilt'));
      const liveTeams = new Set(state.autoTracked.filter(r => r.date === D && r.source !== 'rebuilt').map(r => r.team));
      const existing = new Set(state.autoTracked.map(r => r.id));
      const recs = [];
      top.forEach((x, i) => {
        const ev = x.ev;
        if (!AUTO_TRACK_GRADES.includes(ev.grade) || !isNum(ev.hitProb)) return;
        if (liveTeams.has(x.pseudo.team)) return;          // that game was captured live
        const id = autoTrackId(D, x.pseudo.player, x.pseudo.market, ev.side);
        if (existing.has(id)) return;
        const rec = autoSnapshot({ ...x.pseudo, isAuto: true }, ev, null);
        const log = gameLogState.byAthlete.get(String(x.pseudo.athleteId))?.log;
        Object.assign(rec, {
          source: 'rebuilt', autoRank: i + 1, dataThrough: x.dataThrough || '',
          eventId: x.g.eventId, gameId: x.g.id, tipISO: x.g.tipISO,
          gold: !!computeGoldMotor(log, D, x.pseudo.pos, goldSettings()).isGold,
          locked: true, lockedAt: x.g.tipISO || null
        });
        if (x.box.didNotPlay) { rec.status = 'Void'; rec.autoSettled = 'DNP'; }
        else {
          const v = computeMarketStat(x.box.stats, rec.market);
          rec.actualStat = v;
          rec.status = v === +rec.line ? 'Void' : (rec.side === 'Over' ? (v > rec.line ? 'Hit' : 'Miss') : (v < rec.line ? 'Hit' : 'Miss'));
          rec.autoSettled = 'FINAL';
        }
        recs.push(rec);
      });
      state.autoTracked.push(...recs);
      return { status: 'done', games: games.length, picks: recs.length, ladders };
    }

    // Yesterday first: walk back from yesterday to the newest finished day with games and build just its
    // picks from its own box scores, so it shows within seconds. It's marked as a quick look and the full
    // replay redoes it in order (with everything learned from the days before it) once older days are in.
    // This also loads the player logs that tell us when the season started on a brand-new device.
    async function histQuickLatest() {
      const out = { picks: 0, wait: false, error: false, net: false, day: '' };
      let d = addDaysToKey(state.todayKey, -1);
      for (let n = 0; n < 10; n++, d = addDaysToKey(d, -1)) {
        const x = state.histMeta.processed[d];
        if (x && x.games > 0) break;     // the newest game day is already in
        if (x) continue;                 // a day already known to have had no games
        histState.current = d; renderPropHistory();
        let res;
        try { res = await rebuildDay(d, { needPicks: true, needLearn: false, needLadder: false, needAudit: false, needDark: false, needCalib: false }); }
        catch (e) { console.error('History quick look error', d, e); res = { status: 'error' }; }
        if (res.status === 'wait') { out.wait = true; continue; }   // last night's games are still going: use the day before
        if (res.status !== 'done') { out.error = true; out.net = !!res.net; break; }
        if (!res.games) { state.histMeta.processed[d] = histDoneMeta(0, 0); continue; }
        state.histMeta.processed[d] = { games: res.games, picks: res.picks || 0, prov: 1 };
        out.picks += res.picks || 0; out.day = d;
        Persist.schedule(); pruneProfileMemo(d); renderPropHistory();
        break;
      }
      return out;
    }

    async function runHistoryRebuild({ manual = false } = {}) {
      if (histState.running) { if (manual) showToast('History rebuild already running.'); return; }
      if (!autoTrackEnabled()) { if (manual) showToast('Turn auto-track on to record history.'); return; }
      clearTimeout(histState.retry); histState.retry = null;
      let dates = datesToRebuild();
      const brainV0 = brain.version;   // a new or retired idea changes today's numbers too
      const calibRev0 = calibStore.rev;   // so do newly scored days (v3.2 calibration)
      const quick = !seasonStartKey() || dates.length > HIST_QUICK_BACKLOG;
      if (!quick && !histRetryable(dates, manual).length) {
        if (manual) showToast('History is up to date.');
        renderPropHistory();
        return;
      }
      histState.running = true; histState.done = 0; histState.total = 0; histState.errors = 0; histState.offline = false; histState.quickDay = '';
      let added = 0, waited = false, failed = false;
      try {
        if (quick) {
          histState.phase = 'quick'; renderPropHistory();
          const q = await histQuickLatest();
          added += q.picks; waited = q.wait; failed = q.error; histState.offline = q.net; histState.quickDay = q.day;
          dates = datesToRebuild();
        }
        dates = histRetryable(dates, manual);
        histState.phase = 'full'; histState.total = dates.length; renderPropHistory();
        let netFails = 0;
        for (const D of dates) {
          if (!autoTrackEnabled()) break;
          histState.current = D;
          renderPropHistory();
          let res;
          const prev = state.histMeta.processed[D];
          // A quick look, or a day built before the automatic team ratings, is redone completely (once).
          const full = !prev || !!prev.prov || prev.dv !== TEAM_DATA_VERSION || prev.be !== brain.epoch || prev.cv !== CALIB_VERSION;
          // A day whose learning data is already in a folded weekly total is not added again (it can't be taken back out).
          const learnIn = !!prev && !prev.prov && prev.lv === LEARN_VERSION;
          const needs = { needPicks: full || (prev.pv || 1) !== PICKS_VERSION, needLearn: weekEndKey(D) < learnFoldCutoff() ? !learnIn : (full || !learnIn), needLadder: full || prev.ladv !== LADDER_VERSION, needAudit: full || (prev.gav || 0) !== GRADE_AUDIT_VERSION , needDark: full || !darkDayDone(D), needCalib: full || !calibDayDone(D) };
          try { res = await rebuildDay(D, needs); } catch (e) { console.error('History rebuild error', D, e); res = { status: 'error' }; }
          if (res.status === 'done') {
            state.histMeta.processed[D] = histDoneMeta(res.games, res.picks ?? prev?.picks ?? 0);
            added += res.picks || 0; netFails = 0; histState.offline = false;
            delete histState.failed[D];
            Persist.schedule();
          } else if (res.status === 'wait') waited = true;
          else {
            failed = true; histState.errors++;
            histState.failed[D] = (histState.failed[D] || 0) + 1;
            if (res.net && ++netFails >= 3) { histState.offline = true; break; }   // ESPN unreachable: stop and try again in a few minutes
          }
          histState.done++;
          pruneProfileMemo(D);
          renderPropHistory();
        }
      } finally {
        histState.running = false; histState.current = ''; histState.phase = ''; histState.finishedAt = new Date();
        Persist.saveNow(); tdFlush(); brainFlush(); darkFlush(); calibFlush();
        // Ratings through yesterday for today's board once the box scores are in (63_teamdata.js).
        const ratingsMoved = tdApplyToday();
        // (forced: without it the scan keeps the list it already has for today)
        if (ratingsMoved || brain.version !== brainV0 || calibStore.rev !== calibRev0) Promise.resolve(buildCandidates({ force: true })).catch(e => console.warn('Candidate rescan after ratings/brain/calibration update failed:', e));
        if (typeof renderTeamDataPanel === 'function') renderTeamDataPanel();
        try { runDark({ force: true }); } catch (e) { console.error('Long-shot error:', e); }   // today's chances use the tail check the replay just re-fitted
        renderPropHistory(); renderReportCard(); renderHistory(); renderLearningPanel(); renderLadderPanel(); renderDarkPanel();
        if (typeof renderGradeRecipePanel === 'function') renderGradeRecipePanel();
        if (added || ratingsMoved) renderAllDataViews();
        if (manual || added) showToast(added ? `History: recorded ${added} graded pick${added === 1 ? '' : 's'} from past days.` : (failed ? 'Some days could not be downloaded from ESPN — trying again in a few minutes.' : 'History is up to date.'));
        // Come back in minutes, not half an hour: a download failed, or last night's games were still going.
        histState.retryIn = (failed || waited) && autoTrackEnabled() ? (failed ? 3 : 15) * 60 * 1000 : 0;
        if (histState.retryIn && !(typeof window !== 'undefined' && window.__IRONCLAD_NO_AUTO_HISTORY)) histState.retry = setTimeout(() => runHistoryRebuild(), histState.retryIn);
      }
    }
    function rebuildHistoryNow() { runHistoryRebuild({ manual: true }); }
    // A re-check when the page comes back to the front, when the History tab is opened and just after midnight.
    function histKick(why) {
      if (typeof window !== 'undefined' && window.__IRONCLAD_NO_AUTO_HISTORY) return; // test hook
      if (histState.running || !autoTrackEnabled()) return;
      if (why !== 'rollover' && histState.finishedAt && Date.now() - histState.finishedAt < 60000) return;   // just checked
      if (seasonStartKey() && !histRetryable(datesToRebuild(), false).length) return;   // nothing missing
      runHistoryRebuild();
    }
    // A day that keeps failing is retried on later checks (and always by "Fill missing days"), but never holds up the days after it.
    function histRetryable(dates, manual) { return manual ? dates : dates.filter(d => (histState.failed[d] || 0) < 3); }
    function startHistoryTimer() {
      if (typeof window !== 'undefined' && window.__IRONCLAD_NO_AUTO_HISTORY) return; // test hook
      setTimeout(() => runHistoryRebuild(), 12000);
      if (histState.timer) clearInterval(histState.timer);
      histState.timer = setInterval(() => runHistoryRebuild(), 30 * 60 * 1000);
    }

    // ---------------------------------------------------------------- filters
    function phFiltered() {
      const today = state.todayKey;
      const q = normalizeStr(phState.search || '');
      const from = phState.range === 'all' ? '' : phState.range === 'today' ? today : addDaysToKey(today, -(+phState.range));
      const bot = phState.bot && typeof askMatch === 'function' ? phState.bot : null;
      return state.autoTracked.filter(r => {
        if (bot && !askMatch(bot.f, r)) return false;
        if (phState.day) { if (r.date !== phState.day) return false; }
        else if (from && r.date < from) return false;
        if (phState.grade !== 'ALL' && r.grade !== phState.grade) return false;
        if (phState.market !== 'ALL' && r.market !== phState.market) return false;
        if (phState.result !== 'ALL' && r.status !== phState.result) return false;
        if (phState.source === 'live' && r.source === 'rebuilt') return false;
        if (phState.source === 'rebuilt' && r.source !== 'rebuilt') return false;
        if (phState.rank === 'top' && !(+r.autoRank >= 1 && +r.autoRank <= 15)) return false;
        if (phState.rank === 'next' && !(+r.autoRank >= 16 && +r.autoRank <= 30)) return false;
        if (phState.rank === 'mine' && +r.autoRank > 0) return false;
        if (q && !normalizeStr(`${r.player} ${r.team} ${r.opp}`).includes(q)) return false;
        return true;
      });
    }
    function setPhFilter(key, value) {
      if (!(key in phState)) return;
      phState[key] = value;
      if (key !== 'limit') phState.limit = 100;
      if (key === 'range') phState.day = '';
      renderPropHistory();
    }
    function setPhView(v) { phState.view = v; phState.limit = 100; renderPropHistory(); }
    function phSetDay(d) { phState.day = d; phState.view = 'picks'; phState.limit = 100; renderPropHistory(); }
    function phSetPlayer(name) { phState.search = name; phState.view = 'picks'; phState.limit = 100; const el = document.getElementById('ph-search'); if (el) el.value = name; renderPropHistory(); }
    function phShowMore() { phState.limit += 200; renderPropHistory(); }
    function phClearBot() { phState.bot = null; phState.limit = 100; renderPropHistory(); }

    function phRecord(recs) {
      const g = recs.filter(r => r.status === 'Hit' || r.status === 'Miss');
      const hits = g.filter(r => r.status === 'Hit').length;
      const preds = g.filter(r => isNum(r.modelProb)).map(r => clamp(r.modelProb / Math.max(1e-6, 1 - (+r.pushProb || 0)), 0, 1));
      return { n: g.length, hits, losses: g.length - hits, rate: g.length ? hits / g.length : null, pred: preds.length ? mean(preds) : null,
        pending: recs.filter(r => r.status === 'Pending').length, voids: recs.filter(r => r.status === 'Void').length, total: recs.length };
    }
    const phRecTxt = (s) => s.n ? `${s.hits}-${s.losses}` : '0-0';

    // ---------------------------------------------------------------- render
    function renderPropHistory() {
      const status = document.getElementById('ph-status');
      if (!status) return;
      const all = state.autoTracked;
      const tog = document.getElementById('at-toggle');
      const on = autoTrackEnabled();
      if (tog) {
        tog.textContent = on ? 'Auto-track: ON' : 'Auto-track: OFF';
        tog.className = on ? 'px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[11px] font-bold text-emerald-300 transition' : 'px-2.5 py-1.5 rounded-xl bg-[#07090F] hover:bg-gray-800 border border-[#1B253A] text-[11px] font-bold text-gray-400 transition';
      }
      const rb = document.getElementById('ph-rebuild');
      if (rb) { rb.disabled = histState.running; rb.textContent = histState.running ? 'Rebuilding…' : 'Fill missing days'; }

      // status line
      const days = Object.keys(state.histMeta.processed).sort();
      const liveDays = [...new Set(all.filter(r => r.source !== 'rebuilt').map(r => r.date))].sort();
      const start = seasonStartKey();
      const fmtD = (d) => formatDateKey(d, { month: 'short', day: 'numeric' });
      const quickDays = days.filter(d => state.histMeta.processed[d]?.prov);
      let st;
      if (!on) st = 'Auto-track is off — no new picks are being recorded.';
      else if (histState.running && histState.phase === 'quick') st = `<span class="text-cyan-300 animate-pulse">Adding the latest game day first${histState.current ? ` (${fmtD(histState.current)})` : ''}…</span>`;
      else if (histState.running) st = `<span class="text-cyan-300 animate-pulse">Rebuilding past days from ESPN… ${histState.done}/${histState.total}${histState.current ? ` (${fmtD(histState.current)})` : ''}</span>${quickDays.length ? ` · ${fmtD(quickDays[quickDays.length - 1])} is shown already as a quick look and is finished last` : ''}`;
      else if (!start) st = histState.offline || histState.errors ? '<span class="text-amber-300">Couldn’t reach ESPN for past games — trying again in a few minutes.</span>' : 'Looking up past games on ESPN…';
      else {
        const missing = datesToRebuild().length;
        st = `Season from ${fmtD(start)} · ${days.length} past day${days.length === 1 ? '' : 's'} recorded${missing ? ` · <span class="text-amber-300">${missing} to fill</span>` : ' · up to date'}${quickDays.length ? ` · ${fmtD(quickDays[quickDays.length - 1])} is a quick look until the older days finish` : ''}${liveDays.length ? ` · live picks on ${liveDays.length} day${liveDays.length === 1 ? '' : 's'}` : ''}${histState.offline ? ' · <span class="text-amber-300">ESPN unreachable — retrying in a few minutes</span>' : ''} · checks again when you come back to the site and every 30 min`;
      }
      status.innerHTML = st;

      const recs = phFiltered();
      // Ask-the-history greeting stays current until the first question
      if (typeof renderAskBot === 'function' && askState.msgs.length <= 1) { askState.msgs = []; askState.greeted = false; renderAskBot(); }
      // KPI tiles
      const tile = (label, s, cls) => `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-2.5"><div class="text-[9px] uppercase tracking-wider text-gray-500 font-semibold">${label}</div><div class="text-base font-mono font-extrabold ${cls}">${phRecTxt(s)} <span class="text-xs ${isNum(s.rate) ? (s.rate >= 0.55 ? 'text-emerald-400' : s.rate >= 0.5 ? 'text-amber-300' : 'text-rose-400') : 'text-gray-500'}">${isNum(s.rate) ? fmtPct(s.rate, 1) : '—'}</span></div><div class="text-[10px] font-mono text-gray-500">${isNum(s.pred) ? `model said ${fmtPct(s.pred, 0)}` : 'no graded picks'}${s.pending ? ` · ${s.pending} pending` : ''}</div></div>`;
      document.getElementById('ph-kpis').innerHTML = [
        tile('All picks', phRecord(recs), 'text-white'),
        tile('A++', phRecord(recs.filter(r => r.grade === 'A++')), 'text-emerald-400'),
        tile('A+', phRecord(recs.filter(r => r.grade === 'A+')), 'text-cyan-300'),
        tile('A', phRecord(recs.filter(r => r.grade === 'A')), 'text-sky-300'),
        tile('Live (before tip)', phRecord(recs.filter(r => r.source !== 'rebuilt')), 'text-white'),
        tile('Rebuilt days', phRecord(recs.filter(r => r.source === 'rebuilt')), 'text-white')
      ].join('');

      // controls state
      const setVal = (id, v) => { const el = document.getElementById(id); if (el && el.value !== v) el.value = v; };
      setVal('ph-range', phState.range); setVal('ph-grade', phState.grade); setVal('ph-market', phState.market); setVal('ph-result', phState.result); setVal('ph-source', phState.source); setVal('ph-rank', phState.rank);
      ['picks', 'days', 'players'].forEach(v => {
        const b = document.getElementById(`phv-${v}`);
        if (b) b.className = phState.view === v ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-500 text-[#07090F] transition' : 'px-2.5 py-1 rounded-lg text-[11px] font-semibold text-gray-400 hover:text-white transition';
      });
      const chip = document.getElementById('ph-day-chip');
      if (chip) chip.innerHTML = (phState.day ? `<button onclick="phSetDay('')" class="px-2 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-[11px] font-mono text-cyan-300">${escapeHtml(formatDateKey(phState.day, { weekday: 'short', month: 'short', day: 'numeric' }))} ✕</button>` : '')
        + (phState.bot ? ` <button id="ph-bot-chip" onclick="phClearBot()" title="Filter from Ask the history — click to remove" class="px-2 py-1 rounded-lg bg-violet-500/15 border border-violet-500/30 text-[11px] font-mono text-violet-200">From chat: ${escapeHtml(phState.bot.label)} ✕</button>` : '');

      const head = document.getElementById('ph-head');
      const body = document.getElementById('ph-body');
      const more = document.getElementById('ph-more');
      const th = (cols) => `<tr class="text-[10px] font-mono uppercase text-gray-500">${cols.map(([t, cls]) => `<th class="${cls || 'text-left'} py-1 pr-2">${t}</th>`).join('')}</tr>`;
      const empty = (n, msg) => `<tr><td colspan="${n}" class="py-6 text-center text-xs text-gray-500">${msg}</td></tr>`;
      const noneMsg = all.length ? 'No picks match these filters.' : (on ? 'No picks yet. Today\'s A-grade props are recorded live, and past days fill in from ESPN automatically.' : 'Auto-track is off.');
      const pctCell = (s) => isNum(s.rate) ? `<div class="flex items-center gap-1.5 justify-end"><div class="w-14 h-1.5 bg-[#1B253A] rounded-full overflow-hidden"><div class="h-full ${s.rate >= 0.55 ? 'bg-emerald-500' : s.rate >= 0.5 ? 'bg-amber-400' : 'bg-rose-500'}" style="width:${Math.round(s.rate * 100)}%"></div></div><span class="text-white font-bold">${fmtPct(s.rate, 0)}</span></div>` : '<span class="text-gray-600">—</span>';

      if (phState.view === 'days') {
        const byDay = new Map();
        recs.forEach(r => { if (!byDay.has(r.date)) byDay.set(r.date, []); byDay.get(r.date).push(r); });
        const daysSorted = [...byDay.keys()].sort().reverse();
        head.innerHTML = th([['Date'], ['Picks', 'text-right'], ['Record', 'text-right'], ['Hit rate', 'text-right'], ['Model said', 'text-right'], ['A++', 'text-right'], ['Source']]);
        body.innerHTML = daysSorted.length ? daysSorted.map(d => {
          const rs = byDay.get(d), s = phRecord(rs), a2 = phRecord(rs.filter(r => r.grade === 'A++'));
          const src = rs.every(r => r.source === 'rebuilt') ? 'rebuilt' : rs.some(r => r.source === 'rebuilt') ? 'mixed' : 'live';
          return `<tr class="border-t border-[#1B253A]/60 hover:bg-[#0D1320] cursor-pointer" onclick="phSetDay('${d}')">
            <td class="py-1.5 pr-2 font-mono text-gray-200 whitespace-nowrap">${escapeHtml(formatDateKey(d, { weekday: 'short', month: 'short', day: 'numeric' }))}</td>
            <td class="text-right pr-2 font-mono text-gray-300">${s.total}</td>
            <td class="text-right pr-2 font-mono text-white">${phRecTxt(s)}${s.pending ? ` <span class="text-gray-500">+${s.pending}</span>` : ''}</td>
            <td class="text-right pr-2 font-mono">${pctCell(s)}</td>
            <td class="text-right pr-2 font-mono text-gray-400">${fmtPct(s.pred, 0)}</td>
            <td class="text-right pr-2 font-mono text-emerald-400">${a2.total ? phRecTxt(a2) : '—'}</td>
            <td class="font-mono text-[10px] ${src === 'live' ? 'text-emerald-300' : src === 'mixed' ? 'text-amber-300' : 'text-violet-300'}">${src.toUpperCase()}</td></tr>`;
        }).join('') : empty(7, noneMsg);
        if (more) more.classList.add('hidden');
        return;
      }
      if (phState.view === 'players') {
        const byP = new Map();
        recs.forEach(r => { const k = normalizeStr(r.player); if (!byP.has(k)) byP.set(k, []); byP.get(k).push(r); });
        const list = [...byP.values()].map(rs => ({ rs, s: phRecord(rs), last: rs.reduce((m, r) => r.date > m ? r.date : m, '') }))
          .sort((a, b) => b.s.total - a.s.total || (b.s.rate ?? 0) - (a.s.rate ?? 0));
        head.innerHTML = th([['Player'], ['Picks', 'text-right'], ['Record', 'text-right'], ['Hit rate', 'text-right'], ['Model said', 'text-right'], ['Gap', 'text-right'], ['Markets'], ['Last pick']]);
        body.innerHTML = list.length ? list.slice(0, phState.limit).map(({ rs, s, last }) => {
          const r0 = rs[0];
          const gap = isNum(s.rate) && isNum(s.pred) ? (s.rate - s.pred) * 100 : null;
          const mk = Object.entries(rs.reduce((m, r) => (m[r.market] = (m[r.market] || 0) + 1, m), {})).sort((a, b) => b[1] - a[1]).map(([m, n]) => `${m}×${n}`).join(' ');
          return `<tr class="border-t border-[#1B253A]/60 hover:bg-[#0D1320] cursor-pointer" data-player="${escapeHtml(r0.player)}" onclick="phSetPlayer(this.dataset.player)">
            <td class="py-1.5 pr-2 whitespace-nowrap"><span class="font-semibold text-white">${goldNameHtml(r0.player, { team: r0.team })}</span> <span class="font-mono text-[10px] text-gray-500">${escapeHtml(r0.team)}</span></td>
            <td class="text-right pr-2 font-mono text-gray-300">${s.total}</td>
            <td class="text-right pr-2 font-mono text-white">${phRecTxt(s)}</td>
            <td class="text-right pr-2 font-mono">${pctCell(s)}</td>
            <td class="text-right pr-2 font-mono text-gray-400">${fmtPct(s.pred, 0)}</td>
            <td class="text-right pr-2 font-mono ${isNum(gap) ? (Math.abs(gap) <= 5 ? 'text-emerald-400' : gap > 0 ? 'text-cyan-300' : 'text-rose-300') : 'text-gray-600'}">${isNum(gap) ? fmtSigned(gap, 0) : '—'}</td>
            <td class="pr-2 font-mono text-[10px] text-gray-400">${escapeHtml(mk)}</td>
            <td class="font-mono text-[10px] text-gray-500 whitespace-nowrap">${escapeHtml(formatDateKey(last, { month: 'short', day: 'numeric' }))}</td></tr>`;
        }).join('') : empty(8, noneMsg);
        if (more) more.classList.toggle('hidden', list.length <= phState.limit);
        return;
      }
      // picks
      const sorted = [...recs].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0) || ({ 'A++': 0, 'A+': 1, 'A': 2 }[a.grade] ?? 3) - ({ 'A++': 0, 'A+': 1, 'A': 2 }[b.grade] ?? 3) || b.modelProb - a.modelProb);
      head.innerHTML = th([['Date'], ['Player'], ['Prop'], ['Grade'], ['Model', 'text-right'], ['Price'], ['Result'], ['Source']]);
      body.innerHTML = sorted.length ? sorted.slice(0, phState.limit).map(r => `<tr class="border-t border-[#1B253A]/60">
          <td class="py-1.5 pr-2 font-mono text-[10px] text-gray-400 whitespace-nowrap">${escapeHtml(formatDateKey(r.date, { month: 'short', day: 'numeric' }))}</td>
          <td class="py-1.5 pr-2 whitespace-nowrap"><span class="font-semibold text-white">${goldNameHtml(r.player, { team: r.team })}</span> <span class="font-mono text-[10px] text-gray-500">${escapeHtml(r.team)} v ${escapeHtml(r.opp)}</span></td>
          <td class="py-1.5 pr-2 font-mono text-cyan-300 whitespace-nowrap">${escapeHtml(fmtLine(r.side, r.line, r.market))}</td>
          <td class="py-1.5 pr-2 font-mono font-bold whitespace-nowrap ${r.grade === 'A++' ? 'text-emerald-400' : r.grade === 'A+' ? 'text-cyan-300' : 'text-sky-300'}">${escapeHtml(r.grade)}<span class="font-normal text-[9px] text-gray-500 ml-1">${r.gradeBasis === 'model' ? 'model' : 'EV'}</span></td>
          <td class="py-1.5 pr-2 font-mono text-right text-gray-200">${fmtPct(r.modelProb)}</td>
          <td class="py-1.5 pr-2 font-mono text-gray-400 whitespace-nowrap">${r.mult ? `${(+r.mult).toFixed(2)}x${isNum(r.evPct) ? ` <span class="${r.evPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${fmtSigned(r.evPct, 1, '%')}</span>` : ''}` : '<span class="text-violet-300">model line</span>'}</td>
          <td class="py-1.5 pr-2 font-mono whitespace-nowrap">${autoStatusHtml(r)}</td>
          <td class="py-1.5 font-mono text-[10px] whitespace-nowrap ${r.source === 'rebuilt' ? 'text-violet-300' : 'text-emerald-300'}" title="${r.source === 'rebuilt' ? `Rebuilt after the fact from games through ${escapeHtml(formatDateKey(r.dataThrough || r.date, { month: 'short', day: 'numeric' }))} only` : 'Captured live before tip-off'}${+r.autoRank > 0 ? ` · auto pick #${r.autoRank}` : ' · your prop'}">${r.source === 'rebuilt' ? 'REBUILT' : 'LIVE'}${+r.autoRank > 0 ? ` <span class="${+r.autoRank <= 15 ? 'text-gray-400' : 'text-amber-300/80'}">#${r.autoRank}</span>` : ''}</td>
        </tr>`).join('') : empty(8, noneMsg);
      if (more) more.classList.toggle('hidden', sorted.length <= phState.limit);
    }
    // Older call sites
    function renderAutoTrackPanel() { renderPropHistory(); }

    function autoStatusHtml(r) {
      if (r.status === 'Hit') return `<span class="text-emerald-400 font-bold">HIT</span> <span class="text-gray-400">${escapeHtml(String(r.actualStat))}</span>`;
      if (r.status === 'Miss') return `<span class="text-rose-400 font-bold">MISS</span> <span class="text-gray-400">${escapeHtml(String(r.actualStat))}</span>`;
      if (r.status === 'Void') return `<span class="text-gray-400 font-bold">VOID</span> <span class="text-gray-500">${r.autoSettled === 'DNP' ? 'DNP' : 'push'}</span>`;
      if (isNum(r.liveStat)) return `<span class="text-cyan-300 font-bold">LIVE ${r.liveStat}</span>${r.liveClock ? ` <span class="text-gray-500">${escapeHtml(r.liveClock)}</span>` : ''}`;
      if (r.locked) return '<span class="text-violet-300">Locked · awaiting final</span>';
      return '<span class="text-amber-300">Tracking · locks at tip</span>';
    }

    // ---------------------------------------------------------------- toggle / export / reset
    function toggleAutoTrack() {
      state.settings.autoTrack = !autoTrackEnabled();
      Persist.saveNow();
      if (autoTrackEnabled()) { runAutoTrack(); runHistoryRebuild(); }
      renderPropHistory();
      showToast(autoTrackEnabled() ? 'Recording every A / A+ / A++ pick, live and for past days.' : 'Recording paused. Already-locked picks still settle.');
    }
    function exportAutoTrackCSV() {
      const cols = ['date', 'source', 'autoRank', 'player', 'team', 'opp', 'market', 'side', 'line', 'mult', 'isModelLine', 'grade', 'gradeBasis', 'modelProb', 'pushProb', 'evPct', 'proj', 'sd', 'insulation', 'gold', 'flags', 'status', 'actualStat', 'dataThrough', 'lockedAt', 'modelVersion'];
      const q = (v) => { const s = Array.isArray(v) ? v.join(' ') : (v ?? ''); return /[",\n]/.test(String(s)) ? `"${String(s).replace(/"/g, '""')}"` : String(s); };
      const rows = [...phFiltered()].sort((a, b) => (a.date < b.date ? 1 : -1));
      downloadBlob([cols.join(','), ...rows.map(r => cols.map(c => q(r[c])).join(','))].join('\n'), 'text/csv', `ironclad-prop-history-${localDateKey()}.csv`);
    }
    let phClearArmed = false;
    function clearAutoTrack() {
      const btn = document.getElementById('at-clear');
      if (!phClearArmed) {
        phClearArmed = true;
        if (btn) btn.textContent = 'Click again to reset';
        setTimeout(() => { phClearArmed = false; const b = document.getElementById('at-clear'); if (b) b.textContent = 'Reset'; }, 4000);
        return;
      }
      phClearArmed = false;
      if (btn) btn.textContent = 'Reset';
      state.autoTracked = [];
      state.histMeta = { processed: {} };
      state.learn = { v: LEARN_VERSION, rev: (state.learn.rev || 0) + 1, days: {} };
      saveLearn();
      Persist.saveNow();
      renderPropHistory(); renderReportCard(); renderHistory();
      showToast('Prop history reset. Past days will be rebuilt from ESPN.');
      runAutoTrack();
      runHistoryRebuild();
    }
