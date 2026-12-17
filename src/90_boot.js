    // =========================================================================
    // 14. BOOTSTRAP & TIMERS — calendar -> week slate -> season box scores ->
    //     rosters/injuries -> depth charts -> board scan -> history rebuild
    // =========================================================================
    const timers = { retry: null, slate: null, live: null, roster: null, lock: null, booting: false };
    function maxWeek(a, b) { return ordOfWeekKey(a) >= ordOfWeekKey(b) ? a : b; }
    async function loadSlate(wk) {
      state.slate = { ...state.slate, weekKey: wk, loading: true };
      uiRefresh('slate');
      const games = await getWeekGames(wk, { force: true });
      if (state.viewWeek !== wk) return;
      if (!games) { state.slate = { weekKey: wk, games: [], loading: false, source: 'error', error: net.lastError || 'network', loadedAt: null }; scheduleRetry(); }
      else state.slate = { weekKey: wk, games, loading: false, source: 'espn', loadedAt: new Date(), error: '' };
      uiRefresh('all');
    }
    async function ensureModelData(wk) {
      const target = maxWeek(wk, state.currentWeek || wk);
      const rosterP = syncRosters().catch(() => null);
      await syncBoxScores(target, () => uiRefresh('slate'));
      await rosterP;
      if (state.slate.weekKey === wk) await syncDepthCharts(slateTeams());
      uiRefresh('all');
    }
    function scheduleRetry() {
      clearTimeout(timers.retry);
      timers.retry = setTimeout(() => { if (state.slate.source === 'error') boot({ refresh: true }); }, 60000);
    }
    async function boot({ refresh = false } = {}) {
      if (timers.booting) return;
      timers.booting = true;
      if (typeof document !== 'undefined') { const vb = document.getElementById('app-version-badge'); if (vb) vb.textContent = `NFL v${APP_VERSION.replace(/\.0$/, '')}`; const mv = document.getElementById('board-model-ver'); if (mv) mv.textContent = `model ${MODEL_VERSION}`; }
      try {
        if (!state.calendar || refresh) {
          const ok = await loadCalendar();
          if (!ok) {
            if (!state.viewWeek) state.viewWeek = '';
            state.slate = { weekKey: state.viewWeek, games: [], loading: false, source: 'error', error: net.lastError || 'network', loadedAt: null };
            uiRefresh('all'); scheduleRetry();
            return;
          }
        }
        if (!state.viewWeek || !weekMeta(state.viewWeek)) state.viewWeek = state.currentWeek;
        await loadSlate(state.viewWeek);
        if (state.slate.source !== 'espn') return;
        await ensureModelData(state.viewWeek);
        for (const w of weeksWithPending()) await syncWeekFinals(w).catch(() => 0);
        settleEverything();
        finals.lastAt = Date.now();
        cand.sig = '';
        await buildWeekBoard({ force: true });
        scheduleHistoryRebuild(800);
        startTimers();
      } catch (e) { console.error('Boot error', e); }
      finally { timers.booting = false; uiRefresh('all'); }
    }
    // Keep the week fresh: odds/injuries move all week; live games poll every minute.
    function startTimers() {
      clearInterval(timers.slate); clearInterval(timers.live); clearInterval(timers.roster); clearInterval(timers.lock);
      timers.slate = setInterval(async () => {
        if (document.hidden || timers.booting) return;
        const wk = state.viewWeek;
        const games = await getWeekGames(wk, { force: true });
        if (!games || state.viewWeek !== wk) return;
        const before = state.slate.games.map(g => g.state).join();
        state.slate = { ...state.slate, games, loadedAt: new Date(), source: 'espn', loading: false };
        if (games.map(g => g.state).join() !== before) { await syncWeekFinals(wk).catch(() => 0); settleEverything(); }
        // the week rolled over (every game final): move the board to next week
        if (wk === state.currentWeek && games.length && games.every(g => g.state === 'post')) { await loadCalendar(); if (state.currentWeek !== wk) { setViewWeek(state.currentWeek); scheduleHistoryRebuild(3000); return; } }
        if (state.currentWeek && state.currentWeek !== wk) {
          const cg = await getWeekGames(state.currentWeek, { force: true });
          if (cg && cg.some(g => g.state === 'post' && !BOX.games[g.eventId])) { await syncWeekFinals(state.currentWeek).catch(() => 0); if (settleEverything()) scheduleHistoryRebuild(5000); }
        }
        buildWeekBoard();
        uiRefresh('all');
      }, 4 * 60e3);
      timers.live = setInterval(async () => {
        if (document.hidden) return;
        const live = liveGamesAnyWeek();
        if (!live.length) return;
        const finals = await pollLiveGames(live);
        if (finals) { settleEverything(); scheduleHistoryRebuild(5000); }
        uiRefresh('slip'); uiRefresh('history');
      }, 60e3);
      timers.roster = setInterval(async () => {
        if (document.hidden) return;
        await syncRosters({ force: ROSTERS.at !== localDateKey() });
        await syncDepthCharts(slateTeams(), { force: true });
        buildWeekBoard();
      }, 45 * 60e3);
      timers.lock = setInterval(() => { if (lockStartedPicks()) { Persist.schedule(); uiRefresh('history'); } if (!document.hidden) finalsKick('minute'); }, 60e3);
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { brainFlush(); return; }
      if (!state.calendar) return;
      const stale = !state.slate.loadedAt || Date.now() - new Date(state.slate.loadedAt).getTime() > 10 * 60e3;
      if (stale && !timers.booting) boot({ refresh: true });
      else finalsKick('visible');
    });
    window.addEventListener('pagehide', () => { brainFlush(); });
    window.addEventListener('online', () => { if (state.slate.source === 'error') boot({ refresh: true }); });

    function init() {
      try { initTheme(); } catch (e) { console.error(e); }
      Persist.load();
      loadBrain();
      ledgerBootNfl().catch(e => console.warn('Ledger unavailable:', e));   // forward ledger (v2.1.1): no UI
      loadBox();
      loadRosterCache();
      switchTab('board');
      setHistSub('model');
      renderSlip();
      try { initGlossary(); } catch (e) { console.error(e); }
      uiRefresh('all');
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* optional */ }
      boot();
    }
    init();

