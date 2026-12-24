    // =========================================================================
    // 5. ESPN DATA SERVICES — slate, rosters, player game logs, box scores
    // =========================================================================
    const netStats = { ok: 0, fail: 0, lastError: '' };

    async function fetchOnce(url, timeoutMs) {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
      try { return await fetch(url, ctrl ? { signal: ctrl.signal } : undefined); }
      finally { if (timer) clearTimeout(timer); }
    }

    // Resilient JSON fetch: retries with backoff, then (optionally) the user's CORS proxy.
    async function fetchJsonWithRetry(url, retries = 3, baseDelay = 700, timeoutMs = 12000) {
      const targets = [url];
      // Mirror host: ESPN serves the same site/common APIs from site.web.api.espn.com
      if (url.startsWith('https://site.api.espn.com/apis/site/')) targets.push(url.replace('https://site.api.espn.com', 'https://site.web.api.espn.com'));
      const px = String(state.settings.proxyPrefix || '').trim();
      if (px) targets.push(px.includes('{url}') ? px.replace('{url}', encodeURIComponent(url)) : px + encodeURIComponent(url));
      for (const target of targets) {
        for (let attempt = 0; attempt < retries; attempt++) {
          try {
            const res = await fetchOnce(target, timeoutMs);
            if (res.ok) { netStats.ok++; return await res.json(); }
            netStats.lastError = `HTTP ${res.status}`;
            if (res.status === 429 || res.status >= 500) { await sleep(baseDelay * 2 ** attempt); continue; }
            break;
          } catch (err) {
            netStats.lastError = err?.name === 'AbortError' ? 'timeout' : 'network/CORS';
            if (attempt === retries - 1) break;
            await sleep(baseDelay * 2 ** attempt);
          }
        }
      }
      netStats.fail++;
      return null;
    }

    // ---------------------------------------------------------------- SLATE
    function getSlateGames() { return state.slate.games || []; }
    function findSlateGameById(id) { return getSlateGames().find(g => g.id === id) || null; }
    function findGameForProp(prop) {
      if (!prop) return null;
      if (prop.isSample || prop.date === SAMPLE_DATE_KEY) return SAMPLE_SLATE.find(g => g.id === prop.gameId) || null;
      const games = prop.date === state.slate.dateKey ? getSlateGames() : [];
      return games.find(g => g.id === prop.gameId) || games.find(g => [g.away, g.home].includes(prop.team) && (!prop.opp || [g.away, g.home].includes(prop.opp))) || null;
    }

    function linkPropsToSlate() {
      const games = getSlateGames();
      state.customProps.forEach(p => {
        if (p.date !== state.slate.dateKey) return;
        const g = games.find(x => [x.away, x.home].includes(p.team));
        if (!g) return;
        const opp = g.away === p.team ? g.home : g.away;
        if (p.gameId !== g.id || p.eventId !== g.eventId || p.opp !== opp) {
          p.gameId = g.id; p.eventId = g.eventId; p.opp = opp; p.tipISO = g.tipISO;
        }
      });
    }

    async function syncSlate(dateKey = state.viewDateKey) {
      state.slate = { ...state.slate, dateKey, loading: true, error: '' };
      renderSlateStrip(); updateHeaderSlateBadge();
      const data = await fetchJsonWithRetry(`${ESPN_SITE}/scoreboard?dates=${dateKey}`);
      if (dateKey !== state.viewDateKey) return; // user moved on while loading
      if (!data) {
        state.slate = { dateKey, games: [], source: 'error', loading: false, error: netStats.lastError || 'network' };
        scheduleSlateRetry(dateKey);
      } else {
        const games = parseScoreboardSlate(data);
        state.slate = { dateKey, games, source: 'espn', loading: false, loadedAt: new Date(), error: '' };
        if (dateKey === state.todayKey) {
          const slateTeams = new Set(games.flatMap(g => [g.away, g.home]));
          TEAMS_DATA.forEach(t => { t.onSlate = slateTeams.has(t.abbr); });
        }
        games.forEach(g => {
          [[g.away, g.awayRec], [g.home, g.homeRec]].forEach(([abbr, rec]) => {
            const m = /^(\d+)-(\d+)/.exec(rec || '');
            const t = TEAMS_DATA.find(x => x.abbr === abbr);
            if (m && t && dateKey === state.todayKey) { t.w = +m[1]; t.l = +m[2]; }
          });
        });
        linkPropsToSlate();
        if (candState.dateKey !== dateKey) { candState.rows = []; candState.mine = []; candState.match = []; candState.dateKey = null; if (espnRosterState.loadedTeams.size) buildCandidates(); }
      }
      if (state.sheet && !findSlateGameById(state.sheet.gameId)) state.sheet = null;
      renderSlateStrip(); updateHeaderSlateBadge(); populateBoardGameFilter(); renderAllDataViews();
    }

    // Auto-recover when ESPN comes back (sandboxed previews, flaky Wi-Fi, ad blockers toggled off).
    let slateRetryTimer = null;
    function scheduleSlateRetry(dateKey) {
      clearTimeout(slateRetryTimer);
      slateRetryTimer = setTimeout(() => {
        if (state.slate.source === 'error' && state.viewDateKey === dateKey) {
          syncSlate(dateKey).then(() => { if (state.slate.source === 'espn') { syncLiveEspnRosters(); refreshModelData(); } });
        }
      }, 60000);
    }
    window.addEventListener('online', () => { if (state.slate.source === 'error') refreshSlateAndData(); });

    // ---------------------------------------------------------------- ROSTERS (silent background verification)
    const espnRosterState = {
      byPlayer: new Map(),   // normalized name -> [roster records]
      byTeam: new Map(),     // team abbr -> [roster records]
      byAthlete: new Map(),  // athlete id -> roster record
      loadedTeams: new Set(),
      syncing: false,
      lastSyncedAt: null
    };

    function findRosterMatch(name, teamHint) {
      const list = espnRosterState.byPlayer.get(normalizeStr(name)) || espnRosterState.byPlayer.get('~' + normalizePlayerKey(name)) || [];
      if (!list.length) return null;
      return (teamHint && list.find(r => r.team === teamHint)) || list[0];
    }

    async function fetchEspnTeamRoster(abbr) {
      const espnId = ESPN_TEAM_IDS[abbr];
      if (!espnId) return false;
      const data = await fetchJsonWithRetry(`${ESPN_SITE}/teams/${espnId}/roster`, 2, 600);
      if (!data) return false;
      const parsed = parseEspnRoster(data, abbr);
      if (!parsed.length) return false;
      // drop stale records for this team before re-adding
      (espnRosterState.byTeam.get(abbr) || []).forEach(old => {
        [old.normName, '~' + old.looseKey].forEach(k => {
          const arr = (espnRosterState.byPlayer.get(k) || []).filter(r => r !== old);
          if (arr.length) espnRosterState.byPlayer.set(k, arr); else espnRosterState.byPlayer.delete(k);
        });
      });
      parsed.forEach(rec => {
        [rec.normName, '~' + rec.looseKey].forEach(k => {
          const arr = espnRosterState.byPlayer.get(k) || [];
          arr.push(rec);
          espnRosterState.byPlayer.set(k, arr);
        });
        if (rec.athleteId) espnRosterState.byAthlete.set(rec.athleteId, rec);
      });
      espnRosterState.byTeam.set(abbr, parsed);
      espnRosterState.loadedTeams.add(abbr);
      return true;
    }

    function reconcileRostersFromEspn() {
      let corrections = 0;
      const current = (p) => !p.date || p.date >= state.todayKey;
      const syncItem = (item, isProp) => {
        const match = findRosterMatch(item.player, item.team);
        if (!match) return;
        if (match.athleteId && !item.athleteId) item.athleteId = match.athleteId;
        if (isProp && !current(item)) return; // never rewrite past (graded/sample) props
        if (item.team !== match.team && espnRosterState.loadedTeams.has(match.team)) { item.team = match.team; corrections++; }
        if (match.pos) item.pos = match.pos;
        if (isProp) item.status = match.status === 'Active' || match.status === 'Probable' ? 'Active' : (match.injuryNote || match.status);
      };
      SAMPLE_PROPS.forEach(p => syncItem(p, true));
      state.customProps.forEach(p => syncItem(p, true));
      Object.entries(VACANCY_ROSTERS).forEach(([teamAbbr, roster]) => {
        if (!espnRosterState.loadedTeams.has(teamAbbr)) return;
        roster.forEach(r => {
          const match = findRosterMatch(r.name, teamAbbr);
          if (match && match.team === teamAbbr) {
            if (match.status === 'Out') r.out = true;
            else if (match.status === 'Active') r.out = false;
          }
        });
      });
      espnRosterState.lastSyncedAt = new Date();
      updateSyncLabel();
      return corrections;
    }

    async function syncLiveEspnRosters() {
      if (espnRosterState.syncing) return;
      espnRosterState.syncing = true;
      try {
        const slateTeams = TEAMS_DATA.filter(t => t.onSlate).map(t => t.abbr);
        const propTeams = getAllProps().map(p => p.team);
        const first = [...new Set([...slateTeams, ...propTeams.filter(t => ESPN_TEAM_IDS[t])])];
        await mapLimit(first, 6, (abbr) => fetchEspnTeamRoster(abbr));
        if (espnRosterState.loadedTeams.size > 0) {
          injAfterRosterSync(first);   // injury wire: anything that changed since the last look (82_injwire.js)
          reconcileRostersFromEspn();
          renderVacancySimulator();
          renderAllDataViews();
          populatePlayerDatalist();
          refreshModelData();
          buildCandidates();
        }
        const rest = TEAMS_DATA.map(t => t.abbr).filter(a => !first.includes(a));
        await mapLimit(rest, 4, (abbr) => fetchEspnTeamRoster(abbr));
        if (espnRosterState.loadedTeams.size > 0) {
          injAfterRosterSync(rest);
          reconcileRostersFromEspn();
          renderVacancySimulator();
          renderAllDataViews();
          populatePlayerDatalist();
        }
      } finally {
        espnRosterState.syncing = false;
        updateSyncLabel();
      }
    }

    // ---------------------------------------------------------------- PLAYER GAME LOGS
    const gameLogState = {
      byAthlete: new Map(),   // athleteId -> { status: 'ok'|'error', log: [], dateKey, fetchedAt }
      inflight: new Map(),
      hostIdx: 0,
      badHosts: new Set(),
      okByHost: {},
      failByHost: {}
    };
    const profileMemo = new Map();

    function loadLogCache() {
      if (!Persist.ok) return;
      try {
        const raw = localStorage.getItem(LOG_CACHE_KEY);
        if (!raw) return;
        const saved = JSON.parse(raw);
        if (!saved || saved.dateKey !== localDateKey() || typeof saved.logs !== 'object') return;
        Object.entries(saved.logs).forEach(([id, log]) => {
          if (!Array.isArray(log)) return;
          const rows = saved.v === 2 ? unpackLogRows(log, Array.isArray(saved.f) ? saved.f : LOG_PACK_FIELDS) : log;
          gameLogState.byAthlete.set(id, { status: 'ok', log: rows, dateKey: saved.dateKey, fetchedAt: saved.savedAt || Date.now() });
        });
      } catch (e) { /* cache is optional */ }
    }
    let logCacheTimer = null;
    function persistLogCache() {
      if (!Persist.ok) return;
      clearTimeout(logCacheTimer);
      logCacheTimer = setTimeout(() => {
        try {
          // The cache is only a speed-up and shares browser storage with your saved history, so it is
          // capped: players on today's board / slip / slate first, then whoever else fits the budget.
          const BUDGET = 700000;   // chars; packed rows fit ~2x the players the old format did
          const priority = new Set();
          getAllProps().forEach(p => { if (p.date === state.todayKey) { const id = resolveAthleteId(p); if (id) priority.add(String(id)); } });   // includes auto picks 16–30
          state.slip.forEach(l => { const p = getAllProps().find(x => x.id === l.propId); const id = p && resolveAthleteId(p); if (id) priority.add(String(id)); });
          const slateTeams = new Set(getSlateGames().flatMap(g => [g.away, g.home]));
          const entries = [];
          gameLogState.byAthlete.forEach((rec, id) => {
            if (rec.status !== 'ok' || rec.dateKey !== localDateKey()) return;
            const team = espnRosterState.byAthlete.get(String(id))?.team;
            entries.push({ id, rec, rank: priority.has(String(id)) ? 0 : slateTeams.has(team) ? 1 : 2 });
          });
          entries.sort((a, b) => a.rank - b.rank);
          const logs = {};
          let size = 0;
          for (const e of entries) {
            const packed = packLogRows(e.rec.log);
            const len = JSON.stringify(packed).length;
            if (size + len > BUDGET) continue;
            logs[e.id] = packed; size += len;
          }
          localStorage.setItem(LOG_CACHE_KEY, JSON.stringify({ v: 2, f: LOG_PACK_FIELDS, dateKey: localDateKey(), savedAt: Date.now(), logs }));
        } catch (e) { try { localStorage.removeItem(LOG_CACHE_KEY); } catch (_) { /* ignore */ } }
      }, 800);
    }
    function clearGameLogCache() {
      gameLogState.byAthlete.clear();
      profileMemo.clear();
      try { localStorage.removeItem(LOG_CACHE_KEY); } catch (e) { /* ignore */ }
      showToast('Cleared cached game logs — reloading from ESPN.');
      refreshModelData({ force: true });
    }

    async function fetchGameLogJson(athleteId) {
      const n = ESPN_COMMON_HOSTS.length;
      for (let i = 0; i < n; i++) {
        const host = ESPN_COMMON_HOSTS[(gameLogState.hostIdx + i) % n];
        if (gameLogState.badHosts.has(host)) continue;
        const data = await fetchJsonWithRetry(`${host}/athletes/${encodeURIComponent(athleteId)}/gamelog`, 2, 500);
        if (data && (data.labels || data.seasonTypes || data.events)) {
          gameLogState.okByHost[host] = (gameLogState.okByHost[host] || 0) + 1;
          gameLogState.hostIdx = ESPN_COMMON_HOSTS.indexOf(host);
          return data;
        }
        gameLogState.failByHost[host] = (gameLogState.failByHost[host] || 0) + 1;
        if (gameLogState.failByHost[host] >= 3 && !(gameLogState.okByHost[host] > 0)) gameLogState.badHosts.add(host);
      }
      return null;
    }

    function gameLogsUnavailable() { return gameLogState.badHosts.size >= ESPN_COMMON_HOSTS.length; }
    function isLogLoading(athleteId) { return gameLogState.inflight.has(String(athleteId)); }

    async function ensureGameLog(athleteId, { force = false } = {}) {
      if (!athleteId) return null;
      const key = String(athleteId);
      const cached = gameLogState.byAthlete.get(key);
      if (cached && !force && cached.dateKey === localDateKey() && cached.status === 'ok') return cached;
      if (cached && !force && cached.status === 'error' && Date.now() - (cached.fetchedAt || 0) < 5 * 60e3) return cached;
      if (gameLogState.inflight.has(key)) return gameLogState.inflight.get(key);
      if (gameLogsUnavailable()) return null;
      const p = (async () => {
        const data = await fetchGameLogJson(key);
        const rec = data
          ? { status: 'ok', log: parseEspnGameLog(data), dateKey: localDateKey(), fetchedAt: Date.now() }
          : { status: 'error', log: [], dateKey: localDateKey(), fetchedAt: Date.now() };
        gameLogState.byAthlete.set(key, rec);
        for (const k of profileMemo.keys()) if (k.startsWith(key + '|')) profileMemo.delete(k);
        if (rec.status === 'ok') persistLogCache();
        return rec;
      })();
      gameLogState.inflight.set(key, p);
      try { return await p; } finally { gameLogState.inflight.delete(key); }
    }

    function resolveAthleteId(prop) {
      if (!prop) return null;
      if (prop.athleteId) return String(prop.athleteId);
      return findRosterMatch(prop.player, prop.team)?.athleteId || null;
    }

    let modelRefreshQueued = false;
    async function refreshModelData({ force = false } = {}) {
      if (modelRefreshQueued) return;
      modelRefreshQueued = true;
      try {
        // board props + every auto pick (ranks 16–30 are hidden by default but still tracked) + slip legs
        const props = [...getBoardScopeProps(), ...getAllProps().filter(p => p.isAuto && p.date === state.todayKey), ...state.slip.map(l => getAllProps().find(p => p.id === l.propId)).filter(Boolean)];
        const ids = [...new Set(props.map(resolveAthleteId).filter(Boolean))];
        if (!ids.length) { renderModelStatus(); return; }
        state.modelLoading = { done: 0, total: ids.length };
        renderModelStatus();
        await mapLimit(ids, 4, async (id) => { await ensureGameLog(id, { force }); state.modelLoading.done++; renderModelStatus(); });
      } finally {
        state.modelLoading = null;
        modelRefreshQueued = false;
        renderModelStatus();
        renderAllDataViews();
      }
    }

    // ---------------------------------------------------------------- BOX SCORES & PAPER HISTORY AUTO-SETTLE
    const espnBoxScoreState = {
      eventsById: new Map(), finalSummaries: new Map(), liveSummaries: new Map(), liveLegTelemetry: new Map(),
      syncing: false, pollTimer: null, lastSyncedAt: null
    };

    // Paper slips with pending legs, plus pending auto-tracked props grouped by date (slip-shaped, never saved as slips).
    function getPendingSlips() { return [...state.trackedSlips.filter(s => s.legs.some(l => l.status === 'Pending')), ...autoTrackContainers()]; }

    function getDateKeysForPendingSlips(pendingSlips) {
      const keys = new Set([localDateKey(), addDaysToKey(localDateKey(), -1)]);
      pendingSlips.forEach(s => {
        if (s.gameDate) keys.add(s.gameDate);
        s.legs.forEach(l => { if (l.status === 'Pending' && l.tipISO) keys.add(etDateKey(l.tipISO)); });
        if (s.createdAt) {
          const cd = new Date(s.createdAt);
          if (!isNaN(cd.getTime())) keys.add(localDateKey(cd));
        }
      });
      return [...keys].filter(Boolean).slice(0, 6);
    }

    function isDateNearSlip(eventDateKey, slip) {
      if (!eventDateKey || !slip?.createdAt) return true;
      const evDate = new Date(`${eventDateKey.slice(0, 4)}-${eventDateKey.slice(4, 6)}-${eventDateKey.slice(6, 8)}T12:00:00Z`);
      const slDate = new Date(slip.createdAt);
      if (isNaN(evDate.getTime()) || isNaN(slDate.getTime())) return true;
      return Math.abs(evDate.getTime() - slDate.getTime()) / 86400000 <= 2.5;
    }

    function findBoxScoreMatchForLeg(leg, slip) {
      const targetNorm = normalizeStr(leg.player);
      const targetLoose = normalizePlayerKey(leg.player);
      const findIn = (rows) => rows.find(p => p.normName === targetNorm || p.looseKey === targetLoose);
      if (leg.eventId) {
        const rows = espnBoxScoreState.finalSummaries.get(leg.eventId) || espnBoxScoreState.liveSummaries.get(leg.eventId);
        if (rows) { const hit = findIn(rows); if (hit) return hit; }
      }
      const legTeam = normalizeEspnAbbr(leg.team);
      const legOpp = normalizeEspnAbbr(leg.opp);
      const allEventIds = [...espnBoxScoreState.finalSummaries.keys(), ...espnBoxScoreState.liveSummaries.keys()];
      let fallbackMatch = null;
      for (const evId of allEventIds) {
        const meta = espnBoxScoreState.eventsById.get(evId);
        if (!meta || !isDateNearSlip(meta.dateKey, slip)) continue;
        const teamMatchesGame = meta.teams.includes(legTeam);
        const oppMatchesGame = legOpp ? meta.teams.includes(legOpp) : true;
        if (!teamMatchesGame && !oppMatchesGame) continue;
        const rows = espnBoxScoreState.finalSummaries.get(evId) || espnBoxScoreState.liveSummaries.get(evId) || [];
        const exact = findIn(rows);
        if (exact) {
          if (teamMatchesGame && oppMatchesGame) return exact;
          fallbackMatch = exact;
        }
      }
      return fallbackMatch;
    }

    function reconcilePaperHistoryFromEspn() {
      espnBoxScoreState.liveLegTelemetry.clear();
      let settledLegCount = 0, liveLegCount = 0, changedAnySlip = false, changedAuto = 0;
      [...state.trackedSlips, ...autoTrackContainers()].forEach(s => {
        let slipMutated = false;
        s.legs.forEach((l, idx) => {
          if (l.status !== 'Pending') return;
          if ((l.sport || 'NBA') !== 'NBA') return;
          const match = findBoxScoreMatchForLeg(l, s);
          if (!match) return;
          const statVal = computeMarketStat(match.stats, l.market);
          if (match.gameState === 'in') {
            liveLegCount++;
            if (statVal !== null) espnBoxScoreState.liveLegTelemetry.set(`${s.id}|${idx}`, { val: statVal, clock: match.clock, pf: match.stats.pf, lineSummary: match.lineSummary, state: 'in' });
            if (s.isAutoTrack && statVal !== null && (l.liveStat !== statVal || l.liveClock !== match.clock)) { l.liveStat = statVal; l.liveClock = match.clock || ''; changedAuto++; }
          } else if (match.gameState === 'post') {
            if (match.didNotPlay) {
              l.actualStat = ''; l.status = 'Void'; l.autoSettled = 'DNP'; slipMutated = true; settledLegCount++;
            } else if (statVal !== null) {
              l.actualStat = statVal;
              if (statVal === +l.line) l.status = 'Void';
              else l.status = l.side === 'Over' ? (statVal > +l.line ? 'Hit' : 'Miss') : (statVal < +l.line ? 'Hit' : 'Miss');
              if (l.status === 'Miss' && match.stats.pf >= 5 && !l.missReason) l.missReason = 'Foul Trouble';
              l.autoSettled = 'FINAL'; slipMutated = true; settledLegCount++;
            }
          }
        });
        if (slipMutated && s.isAutoTrack) {
          s.legs.forEach(l => { if (l.status !== 'Pending') { l.locked = true; l.lockedAt = l.lockedAt || new Date().toISOString(); delete l.liveStat; delete l.liveClock; } });
          changedAuto++;
        } else if (slipMutated) {
          s.status = computeSlipMetrics(s).status;
          saveDoc('slips', s.id, s);
          changedAnySlip = true;
        }
      });
      if (changedAuto) { Persist.schedule(); saveDark(); renderAutoTrackPanel(); renderLadderPanel(); renderDarkPanel(); }
      if (changedAnySlip || liveLegCount > 0 || changedAuto) renderHistory();
      return { settledLegCount, liveLegCount };
    }

    async function syncEspnPaperHistory(manualTrigger = false) {
      if (espnBoxScoreState.syncing) return;
      const pendingSlips = getPendingSlips();
      const btn = document.getElementById('hist-sync-btn');
      if (!pendingSlips.length) { if (manualTrigger) showToast('No Pending paper slips to check.'); return; }
      espnBoxScoreState.syncing = true;
      if (btn) { btn.disabled = true; btn.textContent = 'Syncing...'; }
      try {
        const dateKeys = getDateKeysForPendingSlips(pendingSlips);
        const pendingTeams = new Set();
        const pendingEvents = new Set();
        pendingSlips.forEach(s => s.legs.forEach(l => {
          if (l.status !== 'Pending') return;
          pendingTeams.add(normalizeEspnAbbr(l.team));
          if (l.opp) pendingTeams.add(normalizeEspnAbbr(l.opp));
          if (l.eventId) pendingEvents.add(String(l.eventId));
        }));
        const boards = await Promise.all(dateKeys.map(async (dk) => ({ dk, data: await fetchJsonWithRetry(`${ESPN_SITE}/scoreboard?dates=${dk}`) })));
        const eventsToFetch = [];
        boards.forEach(({ dk, data }) => {
          if (!Array.isArray(data?.events)) return;
          data.events.forEach(ev => {
            const st = ev?.status?.type?.state;
            if (st !== 'in' && st !== 'post') return;
            const comp = ev?.competitions?.[0];
            const teams = (comp?.competitors || []).map(c => normalizeEspnAbbr(c?.team?.abbreviation)).filter(Boolean);
            const meta = { id: String(ev.id), dateKey: dk, state: st, shortDetail: ev?.status?.type?.shortDetail || (st === 'post' ? 'Final' : 'Live'), teams };
            espnBoxScoreState.eventsById.set(meta.id, meta);
            const relevant = pendingEvents.has(meta.id) || teams.some(t => pendingTeams.has(t));
            if (!relevant) return;
            if (st === 'post' && espnBoxScoreState.finalSummaries.has(meta.id)) return;
            eventsToFetch.push(meta);
          });
        });
        await Promise.all(eventsToFetch.map(async (meta) => {
          const sumData = await fetchJsonWithRetry(`${ESPN_SITE}/summary?event=${meta.id}`);
          if (!sumData) return;
          const parsed = parseEspnBoxScoreSummary(sumData, meta);
          if (!parsed.length) return;
          if (meta.state === 'post') { espnBoxScoreState.finalSummaries.set(meta.id, parsed); espnBoxScoreState.liveSummaries.delete(meta.id); }
          else espnBoxScoreState.liveSummaries.set(meta.id, parsed);
        }));
        espnBoxScoreState.lastSyncedAt = new Date();
        const { settledLegCount, liveLegCount } = reconcilePaperHistoryFromEspn();
        if (settledLegCount > 0) showToast(`ESPN Final: auto-settled ${settledLegCount} leg${settledLegCount > 1 ? 's' : ''} (paper slips + auto-tracked props).`);
        else if (manualTrigger) showToast(liveLegCount > 0 ? `ESPN Live: updated ${liveLegCount} active leg${liveLegCount > 1 ? 's' : ''}.` : 'Checked ESPN — no pending games have finished yet.');
      } finally {
        espnBoxScoreState.syncing = false;
        if (btn) { btn.disabled = false; btn.textContent = 'Sync Finals'; }
        schedulePaperHistoryAutoPoll();
      }
    }

    function schedulePaperHistoryAutoPoll() {
      if (espnBoxScoreState.pollTimer) { clearTimeout(espnBoxScoreState.pollTimer); espnBoxScoreState.pollTimer = null; }
      if (!getPendingSlips().length) return;
      const hasLiveGame = [...espnBoxScoreState.eventsById.values()].some(e => e.state === 'in');
      espnBoxScoreState.pollTimer = setTimeout(() => syncEspnPaperHistory(false), hasLiveGame ? 30000 : 120000);
    }
