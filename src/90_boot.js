    // =========================================================================
    // 12. GLOBAL HANDLERS & BOOTSTRAP
    // =========================================================================
    Object.assign(window, {
      // board / slate
      switchTab, toggleFilter, setGradeFilter, renderBoard, resetBoardFilters, togglePastProps, openDeepDive, closeDeepDive, openAddPropForPlayer,
      addAltToSlip, addAltFromLadder, updateLadderEv, setCustomAltSide, updateCustomAlt, addCustomAlt,
      setLearningMode, setCalibrationMode, setRankBy, setPlayStyle, openRead, saveRead, undoRead, novigType, novigCheck, setBookLines, setMarketCheck, setPickSides, btRunUI, btDownloadUI, mcBankrollUI, mcPropUI, qlOpen, qlClose, qlSetTrack, qlSetDim, qlSortBy, toggleShowAll30, copyLadder, setLadderSetting, setDarkMarket, setDarkSort, toggleDarkAll, darkOddsPreview, addDarkToBoard, darkRefreshLive, darkCardToggle, toggleAutoTrack, clearAutoTrack, exportAutoTrackCSV, setReportSource, rebuildHistoryNow, setPhFilter, setPhView, phSetDay, phSetPlayer, phShowMore, phClearBot, askSubmit, askChip, askClear, setTheme, toggleTheme, setThemeMotion, setAppearance,
      openGoldMotorPanel, closeGoldMotorPanel, saveGoldSettings, resetGoldSettings, renderGoldPanelList, refreshGoldMotorNow, deleteCustomProp, shiftSlateDate, goToTodaySlate, refreshSlateAndData,
      toggleProjectionSheet, openPropFromSheet, focusBoardGame, buildCandidates,
      // usage / matrix
      filterUsageByTeam, clearUsageSearch, sortUsage, renderUsageTab, toggleVacancyOut, resetVacancyTeam,
      renderVacancySimulator, setMatrixScope, setMatrixView, sortMatrix, renderMatrix,
      // parlays / slip
      renderParlays, renderStandaloneLadder, loadParlayToSlip, toggleSlipProp, updateSlipLeg, removeSlipLeg, clearSlip, addStake, updateSlipMath,
      updateBankroll, trackHypotheticalSlip, toggleMobileSlip, renderSlip,
      // history
      setHistoryFilter, renderHistory, updateLegStatus, updateLegStat, updateLegMiss, deleteSlip, clearSampleHistory, resetSampleHistory,
      exportHistoryJSON, exportHistoryCSV, importHistoryJSON, syncEspnPaperHistory,
      // data, news & settings (tab 6)
      injCheckNow, saveSettingsFromForm, clearGameLogCache,
      openBrainConsole, closeBrainConsole, brainTogglePause, brainToggleIdea, brainReset, brainCourtHover, brainCourtClick,
      // modals
      openCustomPropModal, closeCustomPropModal, submitCustomProp, cpResolvePlayer, cpUpdatePreview
    });

    // Debug handle for the browser console (and automated tests).
    window.__ironclad = { setPlayStyle, playStyle, matchupRankOf, styleState, styleLoad, styleFor, likelyDefenders, kalState, kalLoad, kalQuote, kalEstimate, novigClose, kalCode, kalName, novigCents, novigVerdict, novigAll, novigStats, renderNovig, centsToAm, readsAll, readsRun, readStats, renderReads, pickMyPlays, isMyPlay, state, evaluateQuantProp, gameLogState, espnRosterState, SAMPLE_PROPS, APP_VERSION, MODEL_VERSION, goldFor, goldSlateRows, computeGoldMotor, runAutoTrack, computeReportCard, runHistoryRebuild, histState, datesToRebuild, histKick, seasonStartKey, Persist, brain, brainSummary, brainAdjust, brainFeatures, brainSearch, brainPropose, brainObserve, brainIdeaText, BRAIN_FEATS, BRAIN_MARKETS, teamData, teamAuto, tdRatings, tdUsageCalc, tdLinesFromSummaries, tdTeamsAsOf, tdStatusAsOf, tdUsageFor, tdApplyToday, tdFlush, getTeam, LEAGUE, getAllUsageRows, injState, injRefresh, injObserve, injTier, injAlerts, injBoardSnap, learnedFor, learnTableFor, rawLearnObs, recencyFor, candState, ladderState, runLadders, chooseLadder, ladderProgress, ladderStatus, ladderEstMult, buildLadders, askAnswer, askParse, askState, phState, gradeRecipeFor, refreshA2Owners, a2State, GRADE_INGS, scoreCandidate, vg, setTheme, starryScene, CT, brainShots, brainShooting, brainHelpStats, brainZoneOf, BRAIN_ZONES, renderBrainConsole, openBrainConsole, closeBrainConsole, brainBadgeHtml, brainDeepDiveRow, drawCourtChart, brainLive, brainDiscover, darkStore, darkState, darkLive, runDark, darkPlayerRead, darkPlaysFrom, darkTopList, darkRank, darkKick, darkLivePoll, darkComputeLive, darkLiveProject, darkLiveChance, darkGameClock, darkParseDetail, darkContainers, darkCalibSum, darkDayDone, parseBookOdds, fmtAmerican, DARK_CFG, DARK_RUNGS, DARK_VERSION, darkCheckWith, darkCheckParams, darkTailCheck, DARK_CHECK, propLineProbs, altSurvPair, altUsualFor, altFade, ALT_TAIL, calibStore, CALIB_VERSION, bookState, bookMarketBlend, bookComputeTilt, BOOK_MODEL_WEIGHT, packAutoRecords, unpackAutoRecords, parseBookProps, refreshBookLines, bookLineFor, bookMilestoneFor, bookRowsForPlayer, bookAmToDec, BOOK_SRC, calibWalkForward, calibMapsFor, calibrateDist, calibApply, calibCollectDay, calibAddObs, calibSummary, calibDayDone, CALIB_CFG, CALIB_EDGES, chanceGrade, CHANCE_GRADE, histPreTipOuts, histLineupsBefore, ledger, ledgerDecide, ledgerDevig, devigMultiplicative, devigPower, ledgerCloseFrom, ledgerGradeFrom, ledgerRun, ledgerExport, ledgerImport, ledgerDecideAuto, assertNoLeak, LEDGER_NBA_TYPES, ledgerScan, ledgerScanNba, ledgerBacktest, runBacktest, btRowsFromLedger, btText, btWalkForward, mcRun, mcSimProp, mcBankroll, mcBankrollPayload, mcBankrollHtml, mcPropInput, mcState, mcWorkerSource, ql, qlOpen, qlClose, TEAMS_DATA, dvpFor, defRankOf };

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { closeDeepDive(); closeCustomPropModal(); closeGoldMotorPanel(); }
    });

    // Roll the slate over automatically when the calendar day changes (tab left open overnight).
    function checkDayRollover() {
      const now = localDateKey();
      if (now === state.todayKey) return;
      const wasViewingToday = state.viewDateKey === state.todayKey;
      state.todayKey = now;
      tdApplyToday();
      injState.todayGames = null;
      gameLogState.byAthlete.forEach((rec, id) => { if (rec.dateKey !== now) gameLogState.byAthlete.delete(id); });
      profileMemo.clear();
      if (wasViewingToday) {
        state.viewDateKey = now;
        state.sheet = null;
        syncSlate(now).then(() => { syncLiveEspnRosters(); refreshModelData(); });
      }
      syncEspnPaperHistory(false);
      setTimeout(() => histKick('rollover'), 5000);   // add the day that just ended (waits for any late game to go final)
    }

    function bootstrapApp() {
      if (window.__ironcladBooted) return;
      window.__ironcladBooted = true;
      try { initTheme(); } catch (e) { console.warn('Theme unavailable:', e); }
      Persist.init();
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* not supported */ }
      applyPersistedState(Persist.load());
      loadLearn();
      loadTeamData();
      loadBrain();
      loadDark();
      loadCalib();
      ledgerBootNba().then(() => { readsBoot(); kalBoot(); renderBoard(); }).catch(e => console.warn('Ledger unavailable:', e));   // forward ledger (v3.4): no UI
      // Book lines were removed in v2.9 and the Gemini Co-Pilot in v2.17: forget any saved keys and settings
      ['oddsKey', 'oddsBooks', 'oddsPreset', 'oddsAuto', 'geminiKey', 'geminiModel'].forEach(k => { if (k in state.settings) delete state.settings[k]; });
      try { localStorage.removeItem('ironclad.v2.lines'); } catch (e) { /* ignore */ }
      Persist.schedule();
      state.storageMode = Persist.ok ? 'local' : 'memory';
      loadLogCache();
      recomputeLeagueAverages();
      tdSnapshot();       // keep the shipped Dec 6 ratings before anything overwrites them
      tdApplyToday();     // ratings through yesterday from stored box scores, when complete

      const utf = document.getElementById('usage-team-filter');
      const vac = document.getElementById('vacancy-team-select');
      [...TEAMS_DATA].sort((a, b) => a.abbr.localeCompare(b.abbr)).forEach(t => {
        utf.insertAdjacentHTML('beforeend', `<option value="${t.abbr}">${t.abbr} — ${escapeHtml(t.name)}</option>`);
        vac.insertAdjacentHTML('beforeend', `<option value="${t.abbr}">${t.abbr} — ${escapeHtml(t.name)}</option>`);
      });
      vac.value = 'UTA';
      document.getElementById('bankroll-input').value = state.bankroll;

      switchTab('board');
      renderFilterToggles();
      renderVacancySimulator();
      renderSettingsForm();
      populateTeamSelects();
      populatePlayerDatalist();
      updateHeaderSlateBadge();
      renderSlateStrip();
      populateBoardGameFilter();
      renderAllDataViews();
      updateSyncLabel();

      initFirebase();
      syncSlate(state.viewDateKey).then(() => syncLiveEspnRosters());
      syncEspnPaperHistory(false);
      setInterval(checkDayRollover, 60000);
      startGoldMotorTimer();
      startAutoTrackTimer();
      startHistoryTimer();
      startInjuryWire();
      try { initGlossary(); } catch (e) { console.warn('Glossary unavailable:', e); }
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { Persist.saveNow(); tdFlush(); brainFlush(); darkFlush(); return; }   // phones often close background tabs: keep what was just recorded
        checkDayRollover();
        histKick('visible');
        injKick('visible');
        darkKick('visible');
      });
      window.addEventListener('pagehide', () => { Persist.saveNow(); tdFlush(); brainFlush(); darkFlush(); });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootstrapApp);
    else bootstrapApp();
