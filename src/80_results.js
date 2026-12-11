    // =========================================================================
    // RESULTS, AUTOMATICALLY (v2.0) — a finished game is picked up while the
    // site is open, the moment you come back to it, or with Sync Finals, and it
    // no longer matters which week is on screen. (Sync Finals had no function
    // behind it in v1.1.)
    // =========================================================================
    const finals = { running: false, lastAt: 0, lastFound: 0, lastSettled: 0 };
    const FINAL_AFTER_MS = 3.25 * 3600e3;   // a game this long after kickoff should be over

    // Weeks whose finals still matter: the current week, the one on screen, and every week with something pending.
    function weeksWithPending() {
      const s = new Set([state.currentWeek, state.viewWeek].filter(Boolean));
      state.picks.forEach(p => { if (p.status === 'Pending' && p.weekKey) s.add(p.weekKey); });
      state.trackedSlips.forEach(sl => (sl.legs || []).forEach(l => { if ((!l.status || l.status === 'Pending') && l.weekKey) s.add(l.weekKey); }));
      (state.ladders || []).forEach(ld => (ld.legs || []).forEach(l => { if ((!l.status || l.status === 'Pending') && l.weekKey) s.add(l.weekKey); }));
      return [...s].filter(w => parseWeekKey(w)).sort((a, b) => ordOfWeekKey(b) - ordOfWeekKey(a));
    }
    // Anything pending whose game should be over by now (the safety net if a live poll was missed).
    function overduePending(now = Date.now()) {
      const late = (k) => k && now - new Date(k).getTime() > FINAL_AFTER_MS;
      return state.picks.some(p => p.status === 'Pending' && late(p.kickoff) && !BOX.games[p.eventId]) ||
        state.trackedSlips.some(sl => (sl.legs || []).some(l => (!l.status || l.status === 'Pending') && late(l.kickoff) && !BOX.games[l.eventId]));
    }
    // Live games of the current week, even when another week is on screen.
    function liveGamesAnyWeek() {
      const seen = new Set(), out = [];
      [...(state.slate.games || []), ...(sync.weekCache.get(state.currentWeek)?.games || [])].forEach(g => {
        if (g.state === 'in' && !seen.has(g.eventId)) { seen.add(g.eventId); out.push(g); }
      });
      return out;
    }
    async function syncFinalsNow(manual = false) {
      if (finals.running) { if (manual) showToast('Already checking ESPN for finals…'); return 0; }
      finals.running = true;
      const btn = document.getElementById('hist-sync-btn');
      if (btn) { btn.disabled = true; btn.textContent = 'Checking…'; }
      let found = 0, settled = 0;
      try {
        for (const wk of weeksWithPending()) found += await syncWeekFinals(wk).catch(() => 0);
        const live = liveGamesAnyWeek();
        if (live.length) found += await pollLiveGames(live).catch(() => 0);
        settled = settleEverything();
        if (found || settled) { Persist.schedule(); scheduleHistoryRebuild(4000); }
        finals.lastAt = Date.now(); finals.lastFound = found; finals.lastSettled = settled;
        if (manual) showToast(settled ? `ESPN finals: settled ${settled} pick${settled === 1 ? '' : 's'} / leg${settled === 1 ? '' : 's'}.` : found ? `Stored ${found} new final${found === 1 ? '' : 's'}; nothing pending was in ${found === 1 ? 'it' : 'them'}.` : 'Checked ESPN: no new finals yet.');
      } catch (e) {
        console.error('Finals check failed', e);
        if (manual) showToast("Couldn't reach ESPN just now. It keeps trying on its own.");
      } finally {
        finals.running = false;
        if (btn) { btn.disabled = false; btn.textContent = 'Sync Finals'; }
        uiRefresh('history'); uiRefresh('slip');
      }
      return settled;
    }
    // Called when you come back to the page and once a minute: cheap unless something is due.
    function finalsKick(reason) {
      if (finals.running || timers.booting || !state.calendar) return;
      const since = Date.now() - finals.lastAt;
      const due = reason === 'visible' ? since > 45e3 && (liveGamesAnyWeek().length || overduePending() || weeksWithPending().some(w => (sync.weekCache.get(w)?.games || []).some(g => g.state !== 'pre' && !BOX.games[g.eventId])))
        : since > 120e3 && overduePending();
      if (due) syncFinalsNow(false);
    }
