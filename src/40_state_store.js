    // =========================================================================
    // 4. APPLICATION STATE & PERSISTENCE
    //    Priority: Firebase (when the host injects a config) -> this browser's
    //    localStorage -> session memory. Everything degrades gracefully.
    // =========================================================================
    const state = {
      activeTab: 'board',
      bankroll: 250,
      gradeFilter: 'ALL',
      usageSort: { col: 'usgDelta', dir: 'desc' },
      matrixScope: 'slate',
      matrixView: 'macro',
      matrixSort: { col: 'adjDrtg', dir: 'desc' },
      historyFilter: 'ALL',
      filters: { hideFoulTraps: false, hidePaceTraps: false, hide3pmVariance: false, hideTankingBigs: false, hideSecondarySiphon: false },
      customProps: [],
      trackedSlips: getSampleSlips(),
      slip: [],
      injWire: { seen: {}, log: [] },   // injury wire (82_injwire.js): last status seen per player + today's changes
      settings: { ...DEFAULT_SETTINGS },
      todayKey: localDateKey(),
      viewDateKey: localDateKey(),
      slate: { dateKey: localDateKey(), games: [], source: 'loading', loading: true, error: '' },
      showPastProps: false,
      dismissedAuto: [],
      autoTracked: [],        // auto-tracked A / A+ / A++ prop snapshots (see 76_autotrack.js)
      rcSource: 'auto',       // Report Card data: 'auto' (all tracked) | 'live' | 'slips' | 'both'
      histMeta: { processed: {} }, // history rebuild bookkeeping: dateKey -> { at, games, picks, lv, ladv }
      ladderLog: [],          // daily ladders A/B (80_ladder.js)
      gradeAudit: { v: 1, rev: 0, days: {} }, // per-day evidence for the A++ recipe (64_grading.js)
      showAll30: false,       // board shows auto picks ranked 16–30 too
      learn: { v: 2, rev: 0, days: {} }, // learning stats per day / recency setting / market (66_learning.js; own storage key)
      sheet: null,            // projection sheet: { gameId, loading, done, total }
      modelLoading: null,     // { done, total } while game logs load
      storageMode: 'memory'   // 'cloud' | 'local' | 'memory'
    };

    const Persist = {
      ok: false,
      timer: null,
      init() {
        try { const k = '__ic_probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); this.ok = true; }
        catch (e) { this.ok = false; }
        return this.ok;
      },
      load() {
        if (!this.ok) return null;
        try { const raw = localStorage.getItem(STORAGE_KEY); return raw ? JSON.parse(raw) : null; }
        catch (e) { return null; }
      },
      schedule() {
        if (!this.ok) return;
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.saveNow(), 350);
      },
      saveNow() {
        if (!this.ok) return;
        const write = () => localStorage.setItem(STORAGE_KEY, JSON.stringify({
            v: APP_VERSION, savedAt: new Date().toISOString(),
            trackedSlips: state.trackedSlips, customProps: state.customProps,
            settings: state.settings, bankroll: state.bankroll, injWire: state.injWire,
            filters: state.filters, showPastProps: state.showPastProps, showAll30: !!state.showAll30,
            // only today's dismissals matter (auto picks are rebuilt each day)
            dismissedAuto: (state.dismissedAuto || []).filter(k => String(k).startsWith(localDateKey())),
            // compact rows for finished picks/ladders (42_storage.js); pending ones stay whole
            autoTracked: packAutoRecords(state.autoTracked), rcSource: state.rcSource, histMeta: state.histMeta, ladderLog: packLadders(state.ladderLog), gradeAudit: { v: state.gradeAudit.v, days: state.gradeAudit.days }
          }));
        try { write(); }
        catch (e) {
          // Storage full: the game-log cache is disposable, your history is not.
          try { localStorage.removeItem(LOG_CACHE_KEY); write(); }
          catch (e1) {
          // Then the team box-score totals: they are collected again from ESPN without touching any pick.
          try { localStorage.removeItem('ironclad.v2.teamdata'); write(); }
          catch (e2) {
            // Still full: learning stats can be re-collected from ESPN, so they go before any of your picks.
            try {
              localStorage.removeItem('ironclad.v2.learn');
              Object.values(state.histMeta.processed || {}).forEach(x => { if (x) x.lv = 0; });
              if (state.learn) { state.learn.days = {}; if (typeof learnBump === 'function') learnBump(); }
              write();
              if (typeof showToast === 'function') showToast('Storage was nearly full: learning data was cleared to protect your history (it re-collects from ESPN). A Backup JSON from the History tab is a good idea.');
            } catch (e3) { console.warn('Local save failed:', e3); if (typeof showToast === 'function') showToast('Browser storage is full — download a Backup JSON from the History tab so nothing is lost.'); }
          }
          }
        }
      }
    };

    function applyPersistedState(saved) {
      if (!saved || typeof saved !== 'object') return;
      if (Array.isArray(saved.trackedSlips)) state.trackedSlips = saved.trackedSlips;
      if (Array.isArray(saved.customProps)) state.customProps = saved.customProps;
      if (saved.injWire && typeof saved.injWire === 'object' && saved.injWire.seen && Array.isArray(saved.injWire.log)) state.injWire = { seen: { ...saved.injWire.seen }, log: saved.injWire.log.slice(0, 150) };
      if (saved.settings && typeof saved.settings === 'object') state.settings = { ...DEFAULT_SETTINGS, ...saved.settings };
      if (isNum(saved.bankroll) && saved.bankroll >= 10) state.bankroll = saved.bankroll;
      if (saved.filters && typeof saved.filters === 'object') state.filters = { ...state.filters, ...saved.filters };
      if (typeof saved.showPastProps === 'boolean') state.showPastProps = saved.showPastProps;
      if (Array.isArray(saved.dismissedAuto)) state.dismissedAuto = saved.dismissedAuto;
      if (saved.autoTracked) state.autoTracked = unpackAutoRecords(saved.autoTracked);
      if (typeof saved.showAll30 === 'boolean') state.showAll30 = saved.showAll30;
      if (['auto', 'live', 'slips', 'both'].includes(saved.rcSource)) state.rcSource = saved.rcSource;
      if (saved.ladderLog) state.ladderLog = unpackLadders(saved.ladderLog);
      if (saved.histMeta && typeof saved.histMeta.processed === 'object') {
        state.histMeta = { processed: { ...saved.histMeta.processed } };
        if (typeof saved.histMeta.seasonStart === 'string') state.histMeta.seasonStart = saved.histMeta.seasonStart;
        if (saved.histMeta.lineups && typeof saved.histMeta.lineups === 'object') state.histMeta.lineups = { ...saved.histMeta.lineups };   // v3.2 pre-tip absences
      }
      if (saved.gradeAudit && saved.gradeAudit.v === 1 && saved.gradeAudit.days && typeof saved.gradeAudit.days === 'object') state.gradeAudit = { v: 1, rev: 1, days: { ...saved.gradeAudit.days } };
    }

    // ---- Firebase (optional; only when a host such as Gemini Canvas injects a config) ----
    let db = null, currentUser = null, fsApi = null;
    const appId = typeof __app_id !== 'undefined' ? __app_id : 'ironclad-quant-terminal';

    async function initFirebase() {
      if (typeof __firebase_config === 'undefined' || !__firebase_config) { updateSyncLabel(); return; }
      try {
        // Loaded on demand so a blocked CDN can never stop the rest of the app from starting.
        const [appMod, authMod, storeMod] = await Promise.all([
          import('https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js'),
          import('https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js'),
          import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js')
        ]);
        const app = appMod.initializeApp(JSON.parse(__firebase_config));
        const auth = authMod.getAuth(app);
        db = storeMod.getFirestore(app);
        fsApi = storeMod;
        currentUser = (typeof __initial_auth_token !== 'undefined' && __initial_auth_token)
          ? (await authMod.signInWithCustomToken(auth, __initial_auth_token)).user
          : (await authMod.signInAnonymously(auth)).user;
        state.storageMode = 'cloud';
        updateSyncLabel();
        const uid = currentUser.uid;
        const { collection, onSnapshot } = storeMod;
        onSnapshot(collection(db, 'artifacts', appId, 'users', uid, 'slips'), (snap) => {
          if (!snap.empty) {
            const arr = [];
            snap.forEach(d => arr.push(d.data()));
            arr.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
            state.trackedSlips = arr;
            Persist.schedule();
            renderHistory();
            if (getPendingSlips().length) syncEspnPaperHistory(false);
          } else {
            state.trackedSlips.forEach(s => saveDoc('slips', s.id, s));
          }
        }, (err) => console.error('Slips sync err:', err));
        onSnapshot(collection(db, 'artifacts', appId, 'users', uid, 'customProps'), (snap) => {
          const arr = [];
          snap.forEach(d => arr.push(d.data()));
          state.customProps = arr;
          Persist.schedule();
          renderAllDataViews();
        }, (err) => console.error('Props sync err:', err));
      } catch (e) {
        console.warn('Cloud sync unavailable, using browser storage:', e);
        db = null; currentUser = null;
        updateSyncLabel();
      }
    }

    async function saveDoc(col, id, data) {
      Persist.schedule();
      if (!db || !currentUser || !fsApi) return;
      try { await fsApi.setDoc(fsApi.doc(db, 'artifacts', appId, 'users', currentUser.uid, col, id), JSON.parse(JSON.stringify(data))); }
      catch (e) { console.error(`Save ${col} err:`, e); }
    }
    async function delDoc(col, id) {
      Persist.schedule();
      if (!db || !currentUser || !fsApi) return;
      try { await fsApi.deleteDoc(fsApi.doc(db, 'artifacts', appId, 'users', currentUser.uid, col, id)); }
      catch (e) { console.error(`Del ${col} err:`, e); }
    }
