    // =========================================================================
    // 7. UI — HEADER, SLATE, PROJECTION SHEET, PROP BOARD, DEEP-DIVE, ADD PROP
    // =========================================================================
    function updateHeaderSlateBadge() {
      const s = state.slate;
      const dateTxt = formatDateKey(s.dateKey, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();
      const tz = localTzLabel();
      const el = document.getElementById('slate-badge-text');
      if (el) {
        if (s.loading) el.textContent = `${dateTxt} • LOADING SLATE…`;
        else if (s.source === 'error') el.textContent = `${dateTxt} • OFFLINE MODE`;
        else el.textContent = `${dateTxt} • ${s.games.length}-GAME SLATE${tz ? ` (${tz})` : ''}`;
      }
      const lbl = document.getElementById('slate-date-label');
      if (lbl) lbl.textContent = `${formatDateKey(s.dateKey)}${s.dateKey === state.todayKey ? ' · today' : ''}`;
    }

    function updateSyncLabel() {
      const txt = document.getElementById('sync-text');
      const dot = document.getElementById('sync-dot');
      const mode = state.storageMode === 'cloud' ? 'Cloud Synced' : state.storageMode === 'local' ? 'Saved in Browser' : 'Session Only';
      const n = espnRosterState.loadedTeams.size;
      if (txt) txt.textContent = `${mode}${n ? ` • ESPN ${n}/30` : ''}`;
      if (dot) dot.className = `w-1.5 h-1.5 rounded-full ${state.storageMode === 'memory' ? 'bg-amber-400' : 'bg-emerald-400'}`;
      const chip = document.getElementById('storage-mode-chip');
      if (chip) chip.textContent = `Storage: ${mode}`;
    }

    function describeGame(g) {
      const a = getTeam(g.away), h = getTeam(g.home);
      const leak = a.adjDrtg >= h.adjDrtg ? a : h;
      const elite = a.adjDrtg <= h.adjDrtg ? a : h;
      let sev = 'neutral', short = 'neutral D';
      if (elite.adjDrtg <= 110.5) { sev = 'mixed'; short = `${elite.abbr} elite D`; }
      else if (leak.adjDrtg >= 116.5) { sev = 'leak'; short = `${leak.abbr} D leak`; }
      const notes = [];
      if (isNum(g.spread) && Math.abs(g.spread) >= 9.5) notes.push(`Blowout watch: ${g.fav} ${g.spread}`);
      const slow = [a, h].filter(t => t.pace <= 96.5).map(t => t.abbr);
      if (slow.length) notes.push(`Slow pace: ${slow.join(', ')}`);
      notes.push(`${leak.abbr} Adj DRtg ${leak.adjDrtg} vs ${elite.abbr} ${elite.adjDrtg}`);
      const tag = sev === 'leak' ? `${leak.abbr} DEFENSIVE LEAK` : sev === 'mixed' ? `${elite.abbr} ELITE DEFENSE` : 'NEUTRAL MATCHUP';
      return { sev, short, tag, note: notes.join(' · ') };
    }

    function renderSlateStrip() {
      const el = document.getElementById('slate-strip');
      if (!el) return;
      updateHeaderSlateBadge();
      const s = state.slate;
      const src = document.getElementById('slate-source-chip');
      if (src) src.textContent = s.loading ? 'ESPN · loading' : s.source === 'espn' ? `ESPN · ${s.loadedAt ? s.loadedAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : ''}` : 'ESPN · offline';
      if (s.loading && !s.games.length) { el.innerHTML = `<div class="col-span-full text-xs text-gray-500 font-mono py-3">Loading ${escapeHtml(formatDateKey(s.dateKey))} slate from ESPN…</div>`; return; }
      if (s.source === 'error') {
        el.innerHTML = `<div class="col-span-full bg-[#07090F] border border-amber-500/30 rounded-xl p-3 space-y-2">
          <div class="text-xs font-bold text-amber-300">Offline mode — live ESPN data isn't reachable from here</div>
          <div class="text-[11px] text-gray-400 leading-relaxed">This happens when the page is opened inside a preview or sandbox that blocks outside requests, when you're offline, or when an ad/tracker blocker stops espn.com. Once the site is hosted (Netlify / GitHub Pages) or opened directly in your browser, today's games load automatically. Retrying every minute.</div>
          <div class="flex flex-wrap gap-2">
            <button onclick="refreshSlateAndData()" class="px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-[11px] font-bold">Retry now</button>
            ${state.showPastProps ? '' : '<button onclick="togglePastProps()" class="px-3 py-1.5 rounded-xl bg-[#0D1320] hover:bg-gray-800 border border-[#1B253A] text-gray-300 text-[11px] font-semibold">Show Dec 6 sample board</button>'}
            <button onclick="switchTab('ai'); document.getElementById('settings-box').scrollIntoView({behavior:'smooth'})" class="px-3 py-1.5 rounded-xl bg-[#0D1320] hover:bg-gray-800 border border-[#1B253A] text-gray-400 text-[11px] font-semibold">Proxy settings</button>
          </div>
          <div class="text-[10px] font-mono text-gray-600">detail: ${escapeHtml(s.error)}</div>
        </div>`;
        return;
      }
      if (!s.games.length) { el.innerHTML = `<div class="col-span-full text-xs text-gray-500 py-3">No NBA games on ${escapeHtml(formatDateKey(s.dateKey))}.</div>`; return; }
      el.innerHTML = s.games.map(g => {
        const open = state.sheet?.gameId === g.id;
        const chip = g.state === 'in'
          ? `<span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">LIVE ${escapeHtml(g.shortDetail)}</span>`
          : g.state === 'post' ? `<span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-gray-800 text-gray-300">FINAL ${escapeHtml(String(g.awayScore))}-${escapeHtml(String(g.homeScore))}</span>`
          : `<span class="text-[10px] font-mono text-gray-400">${escapeHtml(formatLocalTime(g.tipISO))}</span>`;
        const spreadTxt = isNum(g.spread) ? (g.fav ? `${g.fav} ${g.spread}` : 'PK') : 'line n/a';
        const d = describeGame(g);
        return `<button onclick="toggleProjectionSheet('${g.id}')" class="text-left bg-[#07090F] border ${open ? 'border-cyan-500/60' : 'border-[#1B253A] hover:border-cyan-500/40'} rounded-xl p-2.5 transition tabular-nums">
          <div class="flex items-center justify-between gap-2 text-xs font-mono"><span class="font-bold text-white">${g.away} @ ${g.home}</span>${chip}</div>
          <div class="flex items-center justify-between text-[11px] font-mono text-gray-400 mt-1"><span>${spreadTxt}</span><span>O/U ${fmtNum(g.ou, 1)}</span></div>
          <div class="flex items-center justify-between text-[10px] font-mono text-gray-500 mt-0.5"><span>${escapeHtml(g.awayRec)} · ${escapeHtml(g.homeRec)}</span><span class="${d.sev === 'leak' ? 'text-emerald-400' : d.sev === 'mixed' ? 'text-amber-300' : 'text-gray-500'}">${escapeHtml(d.short)}</span></div>
          <div class="text-[10px] font-semibold mt-1.5 ${open ? 'text-cyan-300' : 'text-gray-500'}">${open ? '▾ Projections open' : '▸ Open player projections'}</div>
        </button>`;
      }).join('');
    }

    function renderModelStatus() {
      const el = document.getElementById('model-data-status');
      if (!el) return;
      const ml = state.modelLoading;
      const okLogs = [...gameLogState.byAthlete.values()].filter(r => r.status === 'ok').length;
      if (ml) el.innerHTML = `<span class="text-cyan-300">Loading ESPN game logs for your board… ${ml.done}/${ml.total}</span>`;
      else if (gameLogsUnavailable()) el.innerHTML = `<span class="text-amber-300">ESPN game logs are unreachable from this browser — projections fall back to manual baselines. Try a CORS proxy in Tab 6.</span>`;
      else el.textContent = `Model ${MODEL_VERSION} · ${okLogs} player game log${okLogs === 1 ? '' : 's'} loaded from ESPN today · team ratings ${tdRatingsLabel()}`;
    }

    function shiftSlateDate(n) {
      state.viewDateKey = addDaysToKey(state.viewDateKey, n);
      state.sheet = null;
      syncSlate(state.viewDateKey).then(() => refreshModelData());
    }
    function goToTodaySlate() {
      state.todayKey = localDateKey();
      state.viewDateKey = state.todayKey;
      state.sheet = null;
      syncSlate(state.viewDateKey).then(() => refreshModelData());
    }
    function refreshSlateAndData() {
      const reopen = state.sheet?.gameId;
      state.sheet = null;
      syncSlate(state.viewDateKey).then(() => {
        refreshModelData();
        if (reopen && findSlateGameById(reopen)) toggleProjectionSheet(reopen);
      });
    }

    // ---------------------------------------------------------------- PROJECTION SHEET
    const SHEET_MARKETS = ['PTS', 'REB', 'AST', '3PM', 'PRA', 'P+R', 'P+A', 'R+A'];

    async function toggleProjectionSheet(gameId) {
      if (state.sheet?.gameId === gameId) { state.sheet = null; renderSlateStrip(); renderProjectionSheet(); return; }
      const g = findSlateGameById(gameId);
      if (!g) return;
      state.sheet = { gameId, loading: true, done: 0, total: 0, error: '' };
      renderSlateStrip(); renderProjectionSheet();
      await Promise.all([g.away, g.home].map(t => (espnRosterState.loadedTeams.has(t) ? true : fetchEspnTeamRoster(t))));
      if (state.sheet?.gameId !== gameId) return;
      populatePlayerDatalist();
      const players = [g.away, g.home].flatMap(t => espnRosterState.byTeam.get(t) || []).filter(p => p.status !== 'Out' && p.athleteId);
      if (!players.length) { state.sheet = { ...state.sheet, loading: false, error: 'ESPN rosters for this game could not be loaded. Retry, or set a CORS proxy in Tab 6.' }; renderProjectionSheet(); return; }
      state.sheet.total = players.length;
      renderProjectionSheet();
      await mapLimit(players, 5, async (p) => {
        await ensureGameLog(p.athleteId);
        if (state.sheet?.gameId === gameId) { state.sheet.done++; renderProjectionSheetProgress(); }
      });
      if (state.sheet?.gameId !== gameId) return;
      state.sheet.loading = false;
      renderProjectionSheet();
      renderModelStatus();
    }

    function sheetRowsForTeam(team, opp, g) {
      const rows = [];
      (espnRosterState.byTeam.get(team) || []).forEach(r => {
        if (r.status === 'Out' || !r.athleteId) return;
        const profile = getProfile(r.athleteId, state.slate.dateKey);
        if (!profile || profile.n < 3 || profile.l10.avgMin < 12) return;
        const ctx = { own: getTeam(team, state.slate.dateKey), opp: getTeam(opp, state.slate.dateKey), spread: teamSpreadFromGame(g, team), profile };
        const pseudo = { player: r.fullName, team, opp, date: state.slate.dateKey, athleteId: r.athleteId, newsAdj: 0 };
        const proj = {};
        let mins = null;
        SHEET_MARKETS.forEach(m => {
          const pr = projectProp({ ...pseudo, market: m }, ctx);
          proj[m] = pr ? pr.proj : null;
          if (pr && m === 'PTS') mins = pr.minutes;
        });
        rows.push({ r, proj, mins, volDelta: profile.volDelta });
      });
      return rows.sort((a, b) => (b.mins || 0) - (a.mins || 0));
    }

    function renderProjectionSheet() {
      const el = document.getElementById('projection-sheet');
      if (!el) return;
      const sh = state.sheet;
      const g = sh ? findSlateGameById(sh.gameId) : null;
      if (!sh || !g) { el.classList.add('hidden'); el.innerHTML = ''; return; }
      el.classList.remove('hidden');
      if (sh.error) { el.innerHTML = `<div class="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-xs text-amber-200">${escapeHtml(sh.error)}</div>`; return; }
      const teamBlock = (team, opp) => {
        const rows = sheetRowsForTeam(team, opp, g);
        const outs = (espnRosterState.byTeam.get(team) || []).filter(p => p.status === 'Out').map(p => p.fullName);
        const body = rows.length ? rows.map(x => `<tr class="hover:bg-[#131D30]">
            <td class="py-1 pr-2 whitespace-nowrap"><span class="font-semibold text-gray-100">${escapeHtml(x.r.fullName)}</span>${x.r.status !== 'Active' ? ` <span class="text-[9px] text-amber-300 font-mono">${escapeHtml(x.r.status)}</span>` : ''}${isNum(x.volDelta) && x.volDelta >= 12 ? ` <span class="text-[9px] text-cyan-300 font-mono" title="L7 shot+turnover volume per 36 vs season">ROLE +${x.volDelta.toFixed(0)}%</span>` : ''}</td>
            <td class="py-1 px-1.5 font-mono text-gray-400">${fmtNum(x.mins, 1)}</td>
            ${SHEET_MARKETS.map(m => `<td class="py-0.5 px-0.5"><button onclick="openPropFromSheet('${x.r.athleteId}','${team}','${opp}','${m}')" class="w-full px-1.5 py-1 rounded-md hover:bg-cyan-500/20 font-mono font-bold text-cyan-200 transition" title="Price ${escapeHtml(x.r.fullName)} ${m}">${fmtNum(x.proj[m], 1)}</button></td>`).join('')}
          </tr>`).join('')
          : `<tr><td colspan="${SHEET_MARKETS.length + 2}" class="py-3 text-gray-500">${sh.loading ? 'Loading game logs…' : 'No rotation players with ESPN game logs yet.'}</td></tr>`;
        return `<div class="space-y-1.5 min-w-0">
          <div class="flex items-center justify-between gap-2"><span class="text-xs font-bold text-white">${team} <span class="text-gray-500 font-normal">vs ${opp}</span></span><span class="text-[10px] font-mono text-gray-500 truncate">${outs.length ? 'OUT: ' + escapeHtml(outs.join(', ')) : 'No one listed Out'}</span></div>
          <div class="overflow-x-auto"><table class="w-full text-left border-collapse tabular-nums text-[11px]">
            <thead><tr class="text-[9px] font-mono uppercase text-gray-500 border-b border-[#1B253A]"><th class="py-1.5 pr-2">Player</th><th class="py-1.5 px-1.5">MIN</th>${SHEET_MARKETS.map(m => `<th class="py-1.5 px-1.5 text-center">${m}</th>`).join('')}</tr></thead>
            <tbody class="divide-y divide-[#1B253A]/60">${body}</tbody></table></div></div>`;
      };
      el.innerHTML = `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs font-bold text-white">Projection sheet · ${g.away} @ ${g.home} <span class="text-gray-500 font-normal">— model ${MODEL_VERSION} mean projections. Click any number to price it with your book's line.</span></div>
          <span id="sheet-progress" class="text-[10px] font-mono text-cyan-300">${sh.loading ? `Loading game logs… ${sh.done}/${sh.total || '?'}` : ''}</span>
        </div>
        ${gameLogsUnavailable() ? `<div class="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg p-2">ESPN game logs are unreachable from this browser. Set a CORS proxy in Tab 6, or use manual baselines when adding props.</div>` : ''}
        <div class="grid grid-cols-1 2xl:grid-cols-2 gap-4">${teamBlock(g.away, g.home)}${teamBlock(g.home, g.away)}</div>
      </div>`;
    }

    let sheetRenderTimer = null;
    function renderProjectionSheetProgress() {
      const el = document.getElementById('sheet-progress');
      if (el && state.sheet) el.textContent = `Loading game logs… ${state.sheet.done}/${state.sheet.total}`;
      clearTimeout(sheetRenderTimer);
      sheetRenderTimer = setTimeout(renderProjectionSheet, 450);
    }

    function openPropFromSheet(athleteId, team, opp, market) {
      const r = espnRosterState.byAthlete.get(String(athleteId));
      openCustomPropModal({ player: r?.fullName || '', athleteId: String(athleteId), team, opp, market, side: 'Over' });
    }

    // ---------------------------------------------------------------- PROP BOARD
    const FILTER_DEFS = [
      { key: 'hideFoulTraps', label: 'Hide PF/G >= 3.3' },
      { key: 'hidePaceTraps', label: 'Hide Slow-Pace Traps' },
      { key: 'hide3pmVariance', label: 'Hide Pure 3PM Variance' },
      { key: 'hideTankingBigs', label: 'Hide Tanking Vet Bigs' },
      { key: 'hideSecondarySiphon', label: 'Hide Secondary Playmaker' }
    ];
    function toggleFilter(key) { state.filters[key] = !state.filters[key]; Persist.schedule(); renderFilterToggles(); renderBoard(); renderParlays(); }
    function setGradeFilter(g) { state.gradeFilter = g; renderBoard(); }
    function toggleShowAll30() {
      state.showAll30 = !state.showAll30;
      Persist.schedule();
      populateBoardGameFilter();
      renderAllDataViews();
    }
    function togglePastProps() {
      state.showPastProps = !state.showPastProps;
      Persist.schedule();
      populateBoardGameFilter();
      renderAllDataViews();
      if (state.showPastProps) refreshModelData();
    }
    function renderFilterToggles() {
      const el = document.getElementById('filter-toggles-bar');
      if (!el) return;
      el.innerHTML = FILTER_DEFS.map(f => {
        const on = state.filters[f.key];
        return `<button onclick="toggleFilter('${f.key}')" class="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition flex items-center gap-1.5 ${on ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-[#07090F] border-[#1B253A] text-gray-400 hover:border-gray-600'}"><span class="w-1.5 h-1.5 rounded-full ${on ? 'bg-emerald-400' : 'bg-gray-600'}"></span>${f.label}</button>`;
      }).join('');
    }
    function populateBoardGameFilter() {
      const sel = document.getElementById('board-game-filter');
      if (!sel) return;
      const prev = sel.value || 'ALL';
      const games = new Map();
      getSlateGames().forEach(g => games.set(g.id, `${g.away} @ ${g.home} · ${formatLocalTime(g.tipISO)}`));
      getBoardScopeProps().forEach(p => {
        if (!p.gameId || games.has(p.gameId)) return;
        const sg = SAMPLE_SLATE.find(x => x.id === p.gameId);
        games.set(p.gameId, sg ? `${sg.away} @ ${sg.home} · Dec 6 sample` : p.gameId);
      });
      sel.innerHTML = `<option value="ALL">All games (${games.size})</option>` + [...games.entries()].map(([id, label]) => `<option value="${escapeHtml(id)}">${escapeHtml(label)}</option>`).join('');
      sel.value = games.has(prev) ? prev : 'ALL';
    }
    function resetBoardFilters() {
      document.getElementById('board-search').value = '';
      document.getElementById('board-game-filter').value = 'ALL';
      state.gradeFilter = 'ALL';
      Object.keys(state.filters).forEach(k => { state.filters[k] = false; });
      Persist.schedule();
      renderFilterToggles(); renderBoard(); renderParlays();
    }

    function gradeClass(color) {
      if (color === 'emerald') return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
      if (color === 'crimson') return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
      if (color === 'amber') return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
      if (color === 'gray') return 'bg-gray-800 text-gray-400 border-gray-700';
      return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30';
    }
    function flagChipsHtml(flags) {
      return flags.length
        ? flags.map(f => `<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded border ${f.sev === 'red' ? 'bg-rose-500/15 text-rose-300 border-rose-500/30' : 'bg-amber-500/15 text-amber-300 border-amber-500/30'}">${escapeHtml(f.label)}</span>`).join('')
        : `<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">Clean Cold-Night Floor</span>`;
    }
    function dataBadgeHtml(ev) {
      if (ev.dataSource === 'espn') return `<span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/25" title="Projection built from ${ev.nGames} ESPN game logs">ESPN · ${ev.nGames}g</span>`;
      if (ev.dataStatus === 'loading') return `<span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/25 animate-pulse">Loading log…</span>`;
      if (ev.dataSource === 'manual') return `<span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/25" title="Projection built from a hand-typed baseline, not ESPN game logs">Manual</span>`;
      return `<span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/25">No data</span>`;
    }
    function fmtMult(m) { return isNum(m) && m < 100 ? `${m.toFixed(2)}x` : '—'; }
    function roleSignal(ev) {
      if (isNum(ev.usgDelta) && ev.usgDelta >= 2.5) return `<span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">USG +${ev.usgDelta}%</span>`;
      if (isNum(ev.volDelta) && ev.volDelta >= 12) return `<span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30" title="L7 shot+turnover volume per 36 vs season">ROLE +${ev.volDelta.toFixed(0)}%</span>`;
      return '';
    }
    function roleSortValue(ev) {
      if (isNum(ev.usgDelta)) return ev.usgDelta;
      if (isNum(ev.volDelta)) return ev.volDelta / 4;
      return -99;
    }

    // The hit rate a price needs just to break even (pushes refunded), or null without a price.
    function breakEvenOf(ev) { return ev.mult > 1 && isNum(ev.hitProb) ? (1 - (ev.pushProb || 0)) / ev.mult : null; }
    function boardCardHtml(ev) {
      const needs = breakEvenOf(ev), short = isNum(needs) && ev.hitProb < needs;
      const inSlip = state.slip.some(s => s.propId === ev.id);
      const evTxt = isNum(ev.evPct) ? `${ev.evPct >= 0 ? '+' : ''}${ev.evPct}% EV` : `fair ${fmtMult(ev.fairMult)}`;
      const evCls = isNum(ev.evPct) ? (ev.evPct >= 0 ? 'text-emerald-400' : 'text-rose-400') : 'text-gray-500';
      const dateChip = ev.date && ev.date !== state.viewDateKey ? `<span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-gray-800 text-gray-400">${escapeHtml(formatDateKey(ev.date, { month: 'short', day: 'numeric' }))}${ev.isSample ? ' sample' : ''}</span>` : '';
      const l10 = ev.hitL10 ? fmtHit(ev.hitL10) : '—';
      const l10Rate = ev.hitL10 && (ev.hitL10.n - ev.hitL10.pushes) > 0 ? ev.hitL10.hits / (ev.hitL10.n - ev.hitL10.pushes) : null;
      return `
        <div class="panel-glass ${ev.grade === 'FLAG' ? 'border-rose-500/40' : 'hover:border-cyan-500/40'} rounded-2xl p-3.5 flex flex-col justify-between gap-2.5 transition tabular-nums">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 cursor-pointer" onclick="openDeepDive('${ev.id}')">
              <div class="flex items-center gap-1.5 flex-wrap">
                <h3 class="text-sm font-bold text-white hover:text-cyan-300 transition">${goldNameHtml(ev.player, { athleteId: ev.athleteId, team: ev.team })}</h3>
                ${posBadgeHtml(ev)}
                <span class="text-[10px] font-mono text-gray-400">${escapeHtml(ev.team)} vs ${escapeHtml(ev.opp)}</span>
                ${matchupBadgeHtml(ev)}
                ${roleSignal(ev)} ${brainBadgeHtml(ev)} ${dataBadgeHtml(ev)} ${ev.isAuto ? `<span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30">AUTO #${ev.autoRank}</span>` : ''} ${dateChip}
              </div>
              <div class="flex items-center gap-2 mt-1 flex-wrap">
                <span class="text-xs font-mono font-extrabold text-cyan-400">${fmtLine(ev.side, ev.line, ev.market)}</span>${bookChipHtml(ev)}
                ${ev.mult ? `<span class="text-[11px] font-mono text-gray-300">@ ${ev.mult.toFixed(2)}x</span><span class="text-[10px] font-mono text-gray-500">fair ${fmtMult(ev.fairMult)}</span>` : `<span class="text-[10px] font-mono text-gray-500">${ev.isAuto ? 'model typical line' : 'no price'}</span>`}
                ${ev.archetype ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-[#07090F] text-gray-400 border border-[#1B253A]">${escapeHtml(ev.archetype)}</span>` : ''}
              </div>
            </div>
            <div class="text-right shrink-0">
              <span class="grade-chip inline-block text-[11px] font-mono font-extrabold px-2 py-0.5 rounded-lg border ${gradeClass(ev.gradeColor)}" title="${ev.gradeBasis === 'model' ? 'Chance of hitting: A++ at 60%+, A+ at 56%+. At a real price, a pick that hits less often than it needs to never gets above A' : 'Grade from EV at your book price plus red flags and insulation'}">${ev.grade}</span>
              ${ev.gradeBasis === 'model' ? '<div class="text-[9px] font-mono text-violet-300 mt-0.5">model grade</div>' : ''}
              <div class="text-[11px] font-mono font-bold mt-1 ${evCls}">${evTxt}</div>
            </div>
          </div>
          <div class="card-statline grid grid-cols-4 gap-1.5 bg-[#07090F] border border-[#1B253A] rounded-xl p-2 text-center cursor-pointer" onclick="openDeepDive('${ev.id}')">
            <div><div class="text-[9px] text-gray-500 uppercase">Model Proj</div><div class="text-xs font-mono font-bold text-white">${fmtNum(ev.proj, 1)}</div></div>
            <div><div class="text-[9px] text-gray-500 uppercase">Win Prob</div><div class="text-xs font-mono font-bold text-white">${fmtPct(ev.hitProb, 1)}</div></div>
            <div><div class="text-[9px] text-gray-500 uppercase">L10 Hits</div><div class="text-xs font-mono font-bold ${isNum(l10Rate) ? (l10Rate >= 0.6 ? 'text-emerald-400' : l10Rate >= 0.45 ? 'text-gray-200' : 'text-rose-400') : 'text-gray-500'}">${l10}</div></div>
            <div title="How often this has to hit at this price just to break even"><div class="text-[9px] text-gray-500 uppercase">Needs</div><div class="needs-cell text-xs font-mono font-bold ${!isNum(needs) ? 'text-gray-500' : short ? 'text-rose-400' : 'text-emerald-400'}">${isNum(needs) ? fmtPct(needs, 1) : 'no price'}</div></div>
          </div>
          <div class="flex flex-wrap gap-1">${flagChipsHtml(ev.flags)}</div>
          ${matchupLinesHtml(ev)}
          ${kalLinesHtml(ev)}
          ${readButtonHtml(ev)}
          <div class="flex items-center gap-2 pt-1">
            <button onclick="openDeepDive('${ev.id}')" class="px-2.5 py-2 rounded-xl bg-[#07090F] hover:bg-gray-800 border border-[#1B253A] text-[11px] font-semibold text-cyan-300 transition shrink-0">Deep-Dive &amp; Alt</button>
            <button onclick="toggleSlipProp('${ev.id}')" class="flex-1 py-2 rounded-xl text-xs font-bold transition ${inSlip ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-[#1B253A] hover:bg-cyan-500 hover:text-[#07090F] text-white'}">${inSlip ? '✓ In Slip' : '+ Add to Slip'}</button>
            ${!ev.isSample ? `<button onclick="deleteCustomProp('${ev.id}')" class="px-2 py-2 rounded-xl bg-[#07090F] hover:bg-rose-500/20 border border-[#1B253A] text-[11px] text-gray-500 hover:text-rose-300 transition" title="Remove prop">&times;</button>` : ''}
          </div>
        </div>`;
    }

    function renderBoard() {
      ['ALL', 'IRONCLAD', 'SPIKE', 'TRAPS', 'UNPRICED', 'GOLD'].forEach(g => {
        const b = document.getElementById(`gbtn-${g}`);
        if (b) b.className = state.gradeFilter === g ? 'shrink-0 whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-500 text-[#07090F] transition' : 'shrink-0 whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-semibold text-gray-400 hover:text-white transition';
      });
      const t30 = document.getElementById('top30-toggle');
      if (t30) {
        t30.textContent = state.showAll30 ? '✓ Showing all 30 auto picks' : 'Show all 30';
        t30.title = 'Auto picks ranked 16–30 are always tracked; this only changes what the board shows.';
        t30.className = `px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition ${state.showAll30 ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300' : 'bg-[#07090F] border-[#1B253A] text-gray-400 hover:border-gray-600'}`;
      }
      const pastBtn = document.getElementById('past-toggle');
      if (pastBtn) {
        pastBtn.textContent = state.showPastProps ? '✓ Showing past & sample props' : 'Show past & sample props';
        pastBtn.className = `px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition ${state.showPastProps ? 'bg-violet-500/15 border-violet-500/40 text-violet-300' : 'bg-[#07090F] border-[#1B253A] text-gray-400 hover:border-gray-600'}`;
      }
      const scope = getBoardScopeProps();
      refreshA2Owners();   // one A++ per player per game
      const allEv = scope.map(p => evaluateQuantProp(p));
      document.getElementById('gbtn-ALL').textContent = `All (${allEv.length})`;
      const plays = allEv.filter(e => isNum(e.evPct) && e.evPct > 0 && (e.grade === 'A++' || e.grade === 'A+')).length;
      document.getElementById('hdr-ev-count').textContent = `${plays} Play${plays === 1 ? '' : 's'}`;

      const q = normalizeStr(document.getElementById('board-search').value);
      const gFilter = document.getElementById('board-game-filter').value || 'ALL';
      const sortBy = document.getElementById('board-sort').value;
      const list = allEv.filter(ev => {
        if (!passesFilters(ev)) return false;
        if (gFilter !== 'ALL' && ev.gameId !== gFilter) return false;
        if (state.gradeFilter === 'IRONCLAD' && !['A++', 'A+'].includes(ev.grade)) return false;
        if (state.gradeFilter === 'SPIKE' && !ev.isUsgSpike) return false;
        if (state.gradeFilter === 'TRAPS' && !['FLAG', 'B'].includes(ev.grade)) return false;
        if (state.gradeFilter === 'UNPRICED' && ev.mult) return false;
        if (state.gradeFilter === 'GOLD' && !isGoldMotor({ athleteId: ev.athleteId, player: ev.player, team: ev.team })) return false;
        if (q) {
          const hay = normalizeStr(`${ev.player} ${ev.team} ${ev.ownTeam.name} ${ev.opp} ${ev.oppTeam.name} ${ev.market} ${ev.archetype || ''}`);
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      const num = (v) => (isNum(v) ? v : -Infinity);
      // v3.6.1: once real lines are up, auto picks at a model-made line sit below them
      const anyBook = list.some(e => e.isAuto && e.bookSrc), madeUp = (e) => (anyBook && e.isAuto && !e.bookSrc && !e.mult ? 1 : 0);
      list.sort((a, b) => {
        if (sortBy === 'insulation') return num(b.insul) - num(a.insul);
        if (sortBy === 'usgDelta') return roleSortValue(b) - roleSortValue(a);
        if (sortBy === 'hitProb') return (madeUp(a) - madeUp(b)) || num(b.hitProb) - num(a.hitProb);
        if (sortBy === 'l10') {
          const r = (e) => (e.hitL10 && e.hitL10.n - e.hitL10.pushes > 0 ? e.hitL10.hits / (e.hitL10.n - e.hitL10.pushes) : -1);
          return r(b) - r(a);
        }
        const gradeRank = (e) => ({ 'A++': 5, 'A+': 4, 'A': 3, 'B': 2, 'FLAG': 1 }[e.grade] || 0);
        // My plays keep their mixed order (one of each kind in turn); anything you added yourself comes first.
        const mixed = () => (playStyle() === 'any' ? 0 : (a.isAuto ? 1 : 0) - (b.isAuto ? 1 : 0) || (a.isAuto && b.isAuto ? (+a.autoRank || 99) - (+b.autoRank || 99) : 0));
        const best = () => (madeUp(a) - madeUp(b)) || mixed() || (gradeRank(b) - gradeRank(a)) || (num(b.evPct) - num(a.evPct)) || (num(b.hitProb) - num(a.hitProb));
        if (sortBy === 'ev') return (num(b.evPct) - num(a.evPct)) || best(); // unpriced props fall back to grade order
        return best();
      });

      const grid = document.getElementById('board-grid');
      if (!scope.length) {
        const g0 = getSlateGames()[0];
        grid.innerHTML = `<div class="col-span-full panel-glass rounded-2xl p-8 text-center space-y-3">
          <div class="text-sm font-bold text-white">No props for ${escapeHtml(formatDateKey(state.viewDateKey))} yet</div>
          <div class="text-xs text-gray-400 max-w-xl mx-auto">Open a game in the slate above to see projections built from real ESPN game logs, then click any number to price it with your book's line. You can also add a prop directly, or bring back the Dec 6 sample board.</div>
          <div class="flex items-center justify-center gap-2 flex-wrap">
            <button onclick="openCustomPropModal()" class="px-3.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold transition">+ Add Prop</button>
            ${g0 ? `<button onclick="toggleProjectionSheet('${g0.id}')" class="px-3.5 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-xs font-bold transition">Open ${g0.away} @ ${g0.home} projections</button>` : ''}
            <button onclick="togglePastProps()" class="px-3.5 py-1.5 rounded-xl bg-[#07090F] hover:bg-gray-800 border border-[#1B253A] text-gray-300 text-xs font-semibold transition">Show Dec 6 sample board</button>
          </div>
        </div>`;
        return;
      }
      if (!list.length) {
        grid.innerHTML = `<div class="col-span-full panel-glass rounded-2xl p-8 text-center space-y-2.5">
          <div class="text-xs text-gray-400">No props match your active search or filters.</div>
          <button onclick="resetBoardFilters()" class="px-3.5 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-xs font-bold transition">Reset All Board Filters</button>
        </div>`;
        return;
      }
      // a repaint must not interrupt typing a Novig price
      const typing = document.activeElement?.id?.startsWith('novig-') ? { id: document.activeElement.id, at: document.activeElement.selectionStart } : null;
      grid.innerHTML = list.map(boardCardHtml).join('');
      if (typing) { const el = document.getElementById(typing.id); if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(typing.at, typing.at); } catch (e) { /* not a text field */ } } }
    }

    function deleteCustomProp(id) {
      const p = state.customProps.find(x => x.id === id);
      if (!p) return;
      state.customProps = state.customProps.filter(x => x.id !== id);
      state.slip = state.slip.filter(l => l.propId !== id);
      if (p.isAuto) { state.dismissedAuto = [...new Set([...(state.dismissedAuto || []), autoKey(p)])].slice(-300); Persist.schedule(); }
      delDoc('customProps', id);
      renderAllDataViews();
      showToast(`Removed ${p.player} ${fmtLine(p.side, p.line, p.market)}.`);
    }

    // ---------------------------------------------------------------- DEEP-DIVE MODAL
    function showModal(id) { const m = document.getElementById(id); m.classList.remove('hidden'); m.classList.add('flex'); }
    function hideModal(id) { const m = document.getElementById(id); if (!m) return; m.classList.add('hidden'); m.classList.remove('flex'); }
    function closeDeepDive() { hideModal('deepdive-modal'); }

    function l7GridHtml(l7, teamId, usgDelta, sourceNote) {
      const cell = (lbl, val, cls = 'text-white') => `<div class="bg-[#07090F] border border-[#1B253A] rounded-lg p-2"><div class="text-[9px] text-gray-500">${lbl}</div><div class="text-xs font-mono font-bold ${cls}">${val}</div></div>`;
      return `<div>
        <div class="flex items-center justify-between mb-1.5 gap-2 flex-wrap">
          <span class="text-xs font-bold text-white">L7 Advanced Profile <span class="text-[10px] font-normal text-gray-500">${escapeHtml(sourceNote)}</span></span>
        </div>
        <div class="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
          ${cell('L7 USG%', isNum(l7.usg) ? l7.usg + '%' : '—', 'text-cyan-400')}
          ${cell('USG Delta', fmtSigned(usgDelta, 1, '%'), isNum(usgDelta) && usgDelta >= 2.5 ? 'text-emerald-400' : 'text-gray-300')}
          ${cell('TS% / eFG%', `${fmtNum(l7.ts, 1)} / ${fmtNum(l7.efg, 1)}`)}
          ${cell('AST% / REB%', `${fmtNum(l7.astPct, 1)} / ${fmtNum(l7.rebPct, 1)}`)}
          ${cell('FTr / 3PAr', `${fmtNum(l7.ftr, 2)} / ${fmtNum(l7.threePar, 2)}`)}
          ${cell('MIN Δ / PIE', `${fmtSigned(l7.minDelta, 1)} / ${fmtNum(l7.pie, 1)}`, 'text-emerald-400')}
        </div>
      </div>`;
    }

    function modelBuildHtml(ev) {
      const b = ev.build;
      const rows = [];
      const pct = (x) => fmtSigned(x * 100, 1, '%');
      if (b.source === 'espn') {
        const P = ev.profile;
        rows.push(['Data', `ESPN game logs · ${P.n} games (latest ${escapeHtml(formatDateKey(P.lastDateKey, { month: 'short', day: 'numeric' }))})`]);
        rows.push(['Minutes', `${b.minutesRaw.toFixed(1)} recency-weighted (L5 ${P.l5.avgMin.toFixed(1)} · L10 ${P.l10.avgMin.toFixed(1)} · season ${P.season.avgMin.toFixed(1)})${b.blowF < 1 ? ` × blowout ${b.blowF.toFixed(3)} = ${b.minutes.toFixed(1)}` : ''}`]);
        b.compRows.forEach(r => rows.push([`${r.c.toUpperCase()}`, `${(r.rate * 36).toFixed(1)} per 36 (season ${(rateOf(P.season, r.c) * 36).toFixed(1)}, L10 ${(rateOf(P.l10, r.c) * 36).toFixed(1)}) → ${r.base.toFixed(1)} × matchup ${r.factor.toFixed(3)} (defense ${pct(r.parts.def)}, pace ${pct(r.parts.pace)}${r.parts.glass ? `, glass ${pct(r.parts.glass)}` : ''}) = ${r.proj.toFixed(1)}`]));
      } else {
        const r = b.compRows[0];
        rows.push(['Data', '<span class="text-amber-300">Manual baseline (hand-typed)</span> — not verified against ESPN game logs']);
        rows.push(['Baseline', `${r.base} × matchup ${r.factor.toFixed(3)} (defense ${pct(r.parts.def)}, pace ${pct(r.parts.pace)}${r.parts.glass ? `, glass ${pct(r.parts.glass)}` : ''})${b.blowF < 1 ? ` × blowout ${b.blowF.toFixed(3)}` : ''}`]);
      }
      if (b.news) rows.push(['News adj.', `${fmtSigned(b.news, 1)} (new role change not yet in recent games)`]);
      if (b.absence) {
        b.absence.details.forEach(dt => {
          if (!isNum(dt.nWithout)) { rows.push(['Teammate out', `${escapeHtml(dt.name)}: ${escapeHtml(dt.note)}`]); return; }
          const comps = (MARKET_DEFS[ev.market] || MARKET_DEFS.PTS).comps;
          const rateTxt = comps.map(c => `${c.toUpperCase()} rate ${fmtSigned((dt.rateF[c] - 1) * 100, 1, '%')}`).join(', ');
          rows.push(['Teammate out', `<span class="text-amber-200">${escapeHtml(dt.name)}</span> — in ${dt.nWithout} game${dt.nWithout === 1 ? '' : 's'} without him he played ${fmtSigned(dt.minDelta, 1)} min; applied: minutes ×${dt.minF.toFixed(3)}, ${rateTxt} (shrunk for sample size; ${Math.round(dt.shareMin * 100)}% of his recent games still had him)`]);
        });
      }
      const L = ev.learn;
      if (L) {
        if (L.active) rows.push(['Learned', `<span class="text-emerald-300">${escapeHtml(ev.market)} weights from ${L.n.toLocaleString()} past player-games</span>: base ×${L.c[0].toFixed(3)}, pace ${L.c[1].toFixed(2)}, defense ${L.c[2].toFixed(2)}${L.x[3] ? `, glass ${L.c[3].toFixed(2)}` : ''}, spread ×${L.s.toFixed(2)} → ${L.rawProj.toFixed(1)} becomes ${ev.proj}${isNum(ev.rawWin) ? ` · win ${fmtPct(ev.rawWin)} → ${fmtPct(ev.hitProb)}` : ''}`]);
        else rows.push(['Learned', `<span class="text-gray-500">${!learnEnabled() ? 'Learning is off.' : L.fitted ? `No ${escapeHtml(ev.market)} adjustment applied — it hasn't beaten the model on unseen games yet (${(L.wf?.n || 0).toLocaleString()} tested).` : `Still collecting ${escapeHtml(ev.market)} results (${L.n.toLocaleString()} of ${LEARN_MIN_TRAIN} player-games).`}</span>`]);
        if (L.recency && L.recency.id !== 'std') rows.push(['Recency', `<span class="text-emerald-300">${L.recency.label}</span> (${L.recency.desc}) — beat Standard on unseen games`]);
      }
      const brainRow = brainDeepDiveRow(ev);
      if (brainRow) rows.push(brainRow);
      if (ev.tailNote) rows.push(['Tail check', `<span class="text-fuchsia-200">From Dancing in the Dark</span>: model read ${fmtPct(ev.tailNote.model, 1)}, his usual night ${fmtPct(ev.tailNote.pb, 1)} → checked ${fmtPct(ev.tailNote.checked, 1)} (how long shots have actually gone)`]);
      rows.push(['Projection', `<strong class="text-white">${ev.proj}</strong> · SD ${ev.stdDev} · ${ev.dist.type === 'nb' ? 'negative binomial' : ev.dist.type} count distribution`]);
      if (b.source === 'espn' && isNum(b.histMean)) rows.push(['History', `last ${b.nV} games: mean ${b.histMean.toFixed(1)}, SD ${b.histSd.toFixed(1)}`]);
      if (ev.gradeBasis === 'model' && isNum(ev.recipeActive) && ['A++', 'A+', 'A'].includes(ev.gradeUncapped)) {
        const parts = GRADE_INGS.filter(g => ev.recipeActive & g.bit).map(g => `${(ev.ingr & g.bit) ? '<span class="text-emerald-300">✓' : (ev.ingrRelaxed & g.bit) ? '<span class="text-cyan-300">~' : '<span class="text-gray-500">✗'} ${escapeHtml(g.label.toLowerCase())}</span>`);
        const pc = isNum(ev.hitProb) ? ev.hitProb / Math.max(1e-6, 1 - (ev.pushProb || 0)) : null;
        rows.push(['Grade', `${escapeHtml(ev.grade)}: calibrated chance ${fmtPct(pc, 1)} (A++ at ${Math.round(CHANCE_GRADE['A++'] * 100)}%+, A+ at ${Math.round(CHANCE_GRADE['A+'] * 100)}%+) · checklist: ${parts.length ? parts.join(' · ') : 'no item has earned its place'}${ev.stackedBy ? ` · <span class="text-amber-300">capped at A+ (his A++ today is ${escapeHtml(ev.stackedBy)}; one A++ per player per game)</span>` : ''}${ev.oldGrade && ev.oldGrade !== ev.gradeUncapped ? ` · <span class="text-gray-500">checklist grade: ${escapeHtml(ev.oldGrade)}</span>` : ''}`]);
      }
      return `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 space-y-1.5">
        <div class="text-xs font-bold text-white">How the model got here (${MODEL_VERSION})</div>
        ${rows.map(([k, v]) => `<div class="grid grid-cols-12 gap-2 text-[11px]"><span class="col-span-3 sm:col-span-2 text-gray-500">${k}</span><span class="col-span-9 sm:col-span-10 font-mono text-gray-300">${v}</span></div>`).join('')}
      </div>`;
    }

    function distChartHtml(ev) {
      const d = ev.dist;
      const lo = Math.max(0, distQuantile(d, 0.005));
      const hi = Math.max(lo + 2, distQuantile(d, 0.995));
      const W = 500, H = 132, padX = 14, padY = 18;
      const n = hi - lo + 1;
      const bw = (W - 2 * padX) / n;
      let maxP = 0;
      for (let k = lo; k <= hi; k++) maxP = Math.max(maxP, d.pmf[k] || 0);
      const isInt = Math.abs(ev.line - Math.round(ev.line)) < 1e-9;
      const bars = [];
      for (let k = lo; k <= hi; k++) {
        const p = d.pmf[k] || 0;
        const h = maxP > 0 ? (p / maxP) * (H - 2 * padY) : 0;
        const x = padX + (k - lo) * bw;
        const wins = ev.side === 'Under' ? k < ev.line : k > ev.line;
        const push = isInt && k === Math.round(ev.line);
        bars.push(`<rect x="${(x + 0.5).toFixed(1)}" y="${(H - padY - h).toFixed(1)}" width="${Math.max(1, bw - 1).toFixed(1)}" height="${h.toFixed(1)}" fill="${push ? '#F59E0B' : wins ? '#10B981' : '#334155'}"><title>${k}: ${(p * 100).toFixed(1)}%</title></rect>`);
      }
      const xOf = (v) => padX + (v - lo + 0.5) * bw;
      const step = Math.max(1, Math.round(n / 9));
      const ticks = [];
      for (let k = lo; k <= hi; k += step) ticks.push(`<text x="${xOf(k).toFixed(1)}" y="${H - 3}" fill="#6B7280" font-size="9" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace">${k}</text>`);
      const lineX = xOf(ev.line).toFixed(1), projX = xOf(ev.proj).toFixed(1);
      return `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3">
        <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] mb-1">
          <span class="font-bold text-gray-300">Outcome distribution <span class="font-normal text-gray-500">(green = your side wins${isInt ? ', amber = push' : ''})</span></span>
          <span class="font-mono text-emerald-400">Win ${fmtPct(ev.hitProb)}${ev.pushProb > 0.001 ? ` · Push ${fmtPct(ev.pushProb)}` : ''} · Fair ${fmtMult(ev.fairMult)} · Book ${ev.mult ? ev.mult.toFixed(2) + 'x' : '—'} · EV ${fmtSigned(ev.evPct, 1, '%')}</span>
        </div>
        <svg viewBox="0 0 ${W} ${H}" class="w-full h-32 overflow-visible">${bars.join('')}
          <line x1="${lineX}" y1="${padY - 8}" x2="${lineX}" y2="${H - padY}" stroke="#EF4444" stroke-width="2" />
          <line x1="${projX}" y1="${padY + 10}" x2="${projX}" y2="${H - padY}" stroke="#06B6D4" stroke-dasharray="3 3" stroke-width="1.5" />
          <text x="${lineX}" y="${padY - 10}" fill="#EF4444" font-size="9" font-weight="700" text-anchor="${ev.line <= ev.proj ? 'end' : 'start'}" dx="${ev.line <= ev.proj ? -3 : 3}" stroke="#07090F" stroke-width="3" paint-order="stroke" font-family="JetBrains Mono, ui-monospace, monospace">Line ${ev.line}</text>
          <text x="${projX}" y="${padY - 10}" fill="#06B6D4" font-size="9" font-weight="700" text-anchor="${ev.line <= ev.proj ? 'start' : 'end'}" dx="${ev.line <= ev.proj ? 3 : -3}" stroke="#07090F" stroke-width="3" paint-order="stroke" font-family="JetBrains Mono, ui-monospace, monospace">Proj ${ev.proj}</text>
          ${ticks.join('')}
        </svg>
        <div class="grid grid-cols-4 gap-2 text-center text-[10px] font-mono text-gray-400 mt-1"><div>P25 ${ev.p25Floor}</div><div>Median ${ev.median}</div><div>P75 ${ev.p75Ceil}</div><div>Q-Kelly $${ev.qKellyStake.toFixed(2)}</div></div>
      </div>`;
    }

    function recentGamesHtml(ev) {
      const P = ev.profile;
      if (!P) return '';
      const games = P.games.slice(0, 10).slice().reverse();
      const vals = games.map(g => marketValue(g, ev.market));
      const W = 500, H = 112, pad = 16;
      const maxV = Math.max(ev.line * 1.25, ...vals, 1);
      const bw = (W - 2 * pad) / games.length;
      const yOf = (v) => H - pad - (v / maxV) * (H - 2 * pad);
      const bars = games.map((g, i) => {
        const v = vals[i];
        const win = ev.side === 'Under' ? v < ev.line : v > ev.line;
        const push = v === ev.line;
        const x = pad + i * bw;
        const y = yOf(v);
        return `<rect x="${(x + 3).toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(2, bw - 6).toFixed(1)}" height="${(H - pad - y).toFixed(1)}" fill="${push ? '#F59E0B' : win ? '#10B981' : '#475569'}"><title>${escapeHtml(formatDateKey(g.dateKey, { month: 'short', day: 'numeric' }))} ${escapeHtml(g.atVs)} ${escapeHtml(g.opp)}: ${v} in ${g.min} min</title></rect>
          <text x="${(x + bw / 2).toFixed(1)}" y="${(y - 3).toFixed(1)}" fill="#D1D5DB" font-size="9" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace">${v}</text>
          <text x="${(x + bw / 2).toFixed(1)}" y="${H - 3}" fill="#6B7280" font-size="8" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace">${escapeHtml(g.opp)}</text>`;
      }).join('');
      const ly = yOf(ev.line).toFixed(1);
      return `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3">
        <div class="flex flex-wrap justify-between gap-2 text-[11px] mb-1"><span class="font-bold text-gray-300">Last ${games.length} games vs this line</span><span class="font-mono text-gray-400">L10 ${fmtHit(ev.hitL10)} · season ${fmtHit(ev.hitSeason)}</span></div>
        <svg viewBox="0 0 ${W} ${H}" class="w-full h-28 overflow-visible">${bars}<line x1="${pad}" y1="${ly}" x2="${W - pad}" y2="${ly}" stroke="#EF4444" stroke-dasharray="4 3" stroke-width="1.5" /></svg>
      </div>`;
    }

    // ---------------------------------------------------------------- ALT LADDER (preset rungs + any custom line)
    const ladderCtx = {}; // ctx -> evaluated prop the ladder was drawn for

    function customAltRowHtml(ev, ctx) {
      const sideBtn = (sd) => `<button type="button" id="calt-side-${ctx}-${sd}" onclick="setCustomAltSide('${ctx}', '${sd}')" class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition">${sd}</button>`;
      return `<div class="col-span-full bg-[#07090F] border border-violet-500/40 rounded-xl p-2.5 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-[11px] font-bold text-violet-200">Custom alt line <span class="font-normal text-gray-500">— type any line your book offers</span></span>
          <div class="flex items-center gap-1 bg-[#0D1320] p-0.5 rounded-lg border border-[#1B253A]" data-side="${ev.side}" id="calt-side-${ctx}">${sideBtn('Over')}${sideBtn('Under')}</div>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center">
          <label class="block"><span class="text-[9px] text-gray-500">Line (${escapeHtml(ev.market)})</span>
            <input id="calt-line-${ctx}" type="number" step="0.5" min="0" placeholder="e.g. ${Math.max(0.5, ev.line - 3).toFixed(1)}" oninput="updateCustomAlt('${ctx}')" onkeydown="if(event.key==='Enter')addCustomAlt('${ctx}')" class="w-full bg-[#0D1320] border border-[#1B253A] rounded-lg px-2 py-1 text-xs font-mono text-white text-center focus:outline-none focus:border-violet-500" /></label>
          <label class="block"><span class="text-[9px] text-gray-500">Book multiplier</span>
            <input id="calt-px-${ctx}" type="number" step="0.01" min="1.01" placeholder="book x" oninput="updateCustomAlt('${ctx}')" onkeydown="if(event.key==='Enter')addCustomAlt('${ctx}')" class="w-full bg-[#0D1320] border border-[#1B253A] rounded-lg px-2 py-1 text-xs font-mono text-white text-center focus:outline-none focus:border-violet-500" /></label>
          <div id="calt-out-${ctx}" class="col-span-2 sm:col-span-3 text-[11px] font-mono text-gray-500">Enter a line to see win %, fair price and EV.</div>
          <button onclick="addCustomAlt('${ctx}')" class="col-span-2 sm:col-span-1 py-1.5 rounded-lg bg-violet-500/20 hover:bg-violet-500 hover:text-[#07090F] border border-violet-500/40 text-[11px] font-bold text-violet-200 transition">Add Alt</button>
        </div>
      </div>`;
    }
    function paintCustomAltSide(ctx) {
      const wrap = document.getElementById(`calt-side-${ctx}`);
      if (!wrap) return;
      ['Over', 'Under'].forEach(sd => {
        const b = document.getElementById(`calt-side-${ctx}-${sd}`);
        if (b) b.className = wrap.dataset.side === sd ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-violet-500 text-[#07090F] transition' : 'px-2.5 py-1 rounded-lg text-[11px] font-semibold text-gray-400 hover:text-white transition';
      });
    }
    function setCustomAltSide(ctx, side) {
      const wrap = document.getElementById(`calt-side-${ctx}`);
      if (!wrap) return;
      wrap.dataset.side = side === 'Under' ? 'Under' : 'Over';
      paintCustomAltSide(ctx);
      updateCustomAlt(ctx);
    }
    function readCustomAlt(ctx) {
      const ev = ladderCtx[ctx];
      const lineRaw = document.getElementById(`calt-line-${ctx}`)?.value ?? '';
      const line = parseFloat(lineRaw);
      const px = parseFloat(document.getElementById(`calt-px-${ctx}`)?.value);
      const side = document.getElementById(`calt-side-${ctx}`)?.dataset.side || ev?.side || 'Over';
      if (!ev || !ev.dist) return { ev, error: 'Model has no distribution for this prop yet.' };
      if (lineRaw === '' || !Number.isFinite(line)) return { ev, error: 'Enter a line to see win %, fair price and EV.' };
      if (line < 0 || line > 150) return { ev, error: 'Line must be between 0 and 150.' };
      if (Math.abs(line * 2 - Math.round(line * 2)) > 1e-9) return { ev, error: 'Lines move in half-point steps (e.g. 18.5 or 19).' };
      if (side === 'Under' && line === 0) return { ev, error: 'Under 0 can never win.' };
      const lp = propLineProbs(ev.linePricing || { dist: ev.dist, ownLine: ev.line }, line, side);
      const win = clamp(lp.win, 0.001, 0.999);
      const push = Math.min(lp.push, 1 - win);
      const raw = isNum(lp.raw) ? clamp(lp.raw, 0.001, 0.999) : null;
      return { ev, line, side, px: px > 1 ? px : null, win, push, raw, fair: fairMultiplier(win, push), evPct: px > 1 ? expectedValue(win, push, px) * 100 : null };
    }
    function updateCustomAlt(ctx) {
      const out = document.getElementById(`calt-out-${ctx}`);
      if (!out) return;
      const r = readCustomAlt(ctx);
      if (r.error) { out.className = 'col-span-2 sm:col-span-3 text-[11px] font-mono text-gray-500'; out.textContent = r.error; return; }
      const winCls = r.win >= 0.7 ? 'text-emerald-400' : r.win >= 0.55 ? 'text-cyan-300' : 'text-amber-400';
      const evTxt = isNum(r.evPct) ? `<span class="${r.evPct >= 0 ? 'text-emerald-400' : 'text-rose-400'} font-bold">${fmtSigned(r.evPct, 1, '% EV')}</span>` : '<span class="text-gray-500">add price for EV</span>';
      out.className = 'col-span-2 sm:col-span-3 text-[11px] font-mono text-gray-300';
      const rawTxt = isNum(r.raw) && Math.abs(r.raw - r.win) >= 0.0005 ? ` <span class="text-gray-500" title="${ALT_RAW_TITLE}">(tail-checked; raw ${(r.raw * 100).toFixed(1)}%)</span>` : '';
      out.innerHTML = `<span class="text-white font-bold">${escapeHtml(fmtLine(r.side, r.line, r.ev.market))}</span> · <span class="${winCls} font-bold">${(r.win * 100).toFixed(1)}% win</span>${rawTxt}${r.push > 0.005 ? ` · ${(r.push * 100).toFixed(1)}% push` : ''} · fair ${fmtMult(r.fair)} · ${evTxt}`;
    }
    function addCustomAlt(ctx) {
      const r = readCustomAlt(ctx);
      if (r.error) { showToast(r.error); document.getElementById(`calt-line-${ctx}`)?.focus(); return; }
      if (!r.px) { showToast("Enter your book's multiplier for that alt line first — v2 never invents prices."); document.getElementById(`calt-px-${ctx}`)?.focus(); return; }
      addAltToSlip(r.ev.id, r.line, r.px, r.side);
    }

    const ALT_RAW_TITLE = 'Tail-checked: well above the model&#39;s center its raw chances run high, so alt lines out there get the same check as Dancing in the Dark (Tab 4)';
    function ladderHtml(ev, ctx) {
      ladderCtx[ctx] = ev;
      setTimeout(() => paintCustomAltSide(ctx), 0);
      const step = ['3PM', 'REB', 'AST', 'STL', 'BLK', 'S+B'].includes(ev.market) ? 1 : 2;
      const pricing = ev.linePricing || { dist: ev.dist, ownLine: ev.line };
      return customAltRowHtml(ev, ctx) + [-2 * step, -step, 0, step, 2 * step].map((off, i) => {
        const alt = Math.max(0.5, +(ev.line + off).toFixed(1));
        const lp = propLineProbs(pricing, alt, ev.side);
        const win = clamp(lp.win, 0.02, 0.97);
        const push = Math.min(lp.push, 1 - win);
        const raw = isNum(lp.raw) ? clamp(lp.raw, 0.02, 0.97) : null;
        const rawTxt = isNum(raw) && Math.abs(raw - win) >= 0.0005 ? `<div class="text-[9px] font-mono text-gray-500" title="${ALT_RAW_TITLE}">tail-checked · raw ${(raw * 100).toFixed(1)}%</div>` : '';
        const fair = fairMultiplier(win, push);
        const pre = off === 0 && ev.mult ? ev.mult : '';
        const e = pre ? expectedValue(win, push, pre) * 100 : null;
        const inputId = `alt-px-${ctx}-${i}`;
        return `<div class="bg-[#07090F] border ${off === 0 ? 'border-cyan-500/50' : 'border-[#1B253A]'} rounded-xl p-2.5 text-center space-y-1">
          <div class="text-[11px] font-mono font-bold text-white">${fmtLine(ev.side, alt, ev.market)}</div>
          <div class="text-xs font-mono font-extrabold ${win >= 0.7 ? 'text-emerald-400' : win >= 0.55 ? 'text-cyan-300' : 'text-amber-400'}">${(win * 100).toFixed(1)}% win</div>${rawTxt}
          <div class="text-[10px] font-mono text-gray-500">Fair ${fmtMult(fair)}</div>
          <input id="${inputId}" type="number" step="0.01" min="1.01" value="${pre}" placeholder="book x" data-win="${win}" data-push="${push}" oninput="updateLadderEv(this)" class="w-full bg-[#0D1320] border border-[#1B253A] rounded-lg px-1.5 py-1 text-[11px] font-mono text-white text-center focus:outline-none focus:border-cyan-500" />
          <div class="ladder-ev text-[10px] font-mono ${isNum(e) ? (e >= 0 ? 'text-emerald-400' : 'text-rose-400') : 'text-gray-500'}">${isNum(e) ? fmtSigned(e, 1, '% EV') : 'enter price'}</div>
          <button onclick="addAltFromLadder('${ev.id}', ${alt}, '${inputId}')" class="w-full py-1 rounded-lg bg-[#1B253A] hover:bg-cyan-500 hover:text-[#07090F] text-[10px] font-bold text-cyan-300 transition">Add Alt</button>
        </div>`;
      }).join('');
    }
    function updateLadderEv(input) {
      const win = +input.dataset.win, push = +input.dataset.push, m = parseFloat(input.value);
      const out = input.nextElementSibling;
      if (!out) return;
      if (!(m > 1)) { out.textContent = 'enter price'; out.className = 'ladder-ev text-[10px] font-mono text-gray-500'; return; }
      const e = expectedValue(win, push, m) * 100;
      out.textContent = `${e >= 0 ? '+' : ''}${e.toFixed(1)}% EV`;
      out.className = `ladder-ev text-[10px] font-mono ${e >= 0 ? 'text-emerald-400' : 'text-rose-400'}`;
    }
    function addAltFromLadder(propId, altLine, inputId) {
      const el = document.getElementById(inputId);
      const px = parseFloat(el?.value);
      if (!(px > 1)) { showToast("Enter your book's multiplier for that alt line first — v2 never invents prices."); el?.focus(); return; }
      addAltToSlip(propId, altLine, px);
    }

    function openDeepDive(propId) {
      const base = getAllProps().find(p => p.id === propId);
      if (!base) {
        const uRow = getAllUsageRows().find(r => r.id === propId);
        if (!uRow) return;
        const l7 = uRow.l7;
        document.getElementById('dd-title').textContent = `${uRow.player} (${uRow.ownTeam.abbr} — ${uRow.ownTeam.name})`;
        document.getElementById('dd-subtitle').textContent = `L7 usage profile • ${uRow.archetype || 'Rotation'} • L7 USG ${fmtNum(l7.usg, 1, '%')} (${fmtSigned(uRow.usgDelta, 1, '%')} vs season)`;
        document.getElementById('dd-body').innerHTML = `
          ${l7GridHtml(l7, uRow.ownTeam.id, uRow.usgDelta, isNum(l7.usg) ? '(ESPN box scores & game logs, games before this date)' : '(ESPN game logs; usage needs the box scores, still loading)')}
          ${goldFor({ athleteId: uRow.athleteId, player: uRow.player, team: uRow.ownTeam.abbr }) ? goldBreakdownHtml(goldFor({ athleteId: uRow.athleteId, player: uRow.player, team: uRow.ownTeam.abbr })) : ''}
          <div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div class="text-xs text-gray-300">Price a line for this player: the model pulls his ESPN game log and computes win probability, EV at your book's price and an alt ladder.</div>
            <button onclick="closeDeepDive(); openAddPropForPlayer('${uRow.id}')" class="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-[#07090F] text-xs font-extrabold transition">+ Create Prop &amp; Run Model</button>
          </div>`;
        showModal('deepdive-modal');
        return;
      }
      const ev = evaluateQuantProp(base);
      const gm = goldFor({ athleteId: ev.athleteId, player: ev.player, team: ev.team });
      document.getElementById('dd-title').textContent = `${gm?.isGold ? '★ ' : ''}${ev.player} (${ev.team} vs ${ev.opp})`;
      document.getElementById('dd-subtitle').textContent = `${fmtLine(ev.side, ev.line, ev.market)} @ ${ev.mult ? ev.mult.toFixed(2) + 'x' : 'no price'} • ${ev.archetype || 'Rotation'} • Grade ${ev.grade}${isNum(ev.evPct) ? ` • EV ${fmtSigned(ev.evPct, 1, '%')}` : ''}`;
      if (!ev.dist) {
        document.getElementById('dd-body').innerHTML = `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-4 text-xs text-gray-300">${ev.dataStatus === 'loading' ? 'Loading this player\'s ESPN game log…' : 'No ESPN game log is available for this player and no manual baseline was entered, so the model can\'t price this prop. Remove it and re-add it with a manual baseline under Advanced.'}</div>`;
        showModal('deepdive-modal');
        if (ev.athleteId) ensureGameLog(ev.athleteId).then(() => { if (!document.getElementById('deepdive-modal').classList.contains('hidden')) openDeepDive(propId); });
        return;
      }
      const opp = ev.oppTeam;
      const oppHtml = `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 text-xs space-y-1.5">
          <div class="font-bold text-gray-300">Opponent profile: ${escapeHtml(opp.name)} (${opp.w}-${opp.l}) <span class="font-normal text-gray-500">· ratings ${escapeHtml(tdRatingsLabel(opp))}</span></div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
            <div>Adj DRtg: <strong class="${opp.adjDrtg >= (opp.lg || LEAGUE).adjDrtg + 2 ? 'text-emerald-400' : 'text-white'}">${opp.adjDrtg}</strong></div>
            <div>Pace: <strong class="${opp.pace <= tdFlagCuts(opp.lg || LEAGUE).slowPace ? 'text-amber-400' : 'text-white'}">${opp.pace}</strong></div>
            <div>Paint Rk${teamAuto.on || opp.auto ? ` <span class="text-gray-500">(${escapeHtml(RATINGS_SNAPSHOT_LABEL)})</span>` : ''}: <strong class="${opp.paintRk >= 24 ? 'text-emerald-400' : 'text-white'}">#${opp.paintRk}</strong></div>
            ${(() => { const d = dvpRank(opp, ev.pos), s = dvpFor(opp, ev.pos, ev.market), r = defRankOf(opp); const c = (k) => (isNum(k) && k >= DVP_SOFT ? 'text-emerald-400' : isNum(k) && k <= DVP_TOUGH ? 'text-rose-400' : 'text-white');
              return `<div>DvP ${escapeHtml(d.label)}: <strong class="${c(d.rank)}">${isNum(d.rank) ? '#' + d.rank : '—'}</strong></div>
              <div>vs ${escapeHtml(s.pos || '—')} (${escapeHtml(s.stat || '—')}): <strong class="${c(s.rank)}">${isNum(s.rank) ? '#' + s.rank : '—'}</strong></div>
              <div>Defense overall: <strong class="${isNum(r) && r >= DEF_WEAK ? 'text-emerald-400' : isNum(r) && r <= DEF_STRONG ? 'text-rose-400' : 'text-white'}">${isNum(r) ? '#' + r : '—'}</strong> <span class="text-gray-500">(30 = worst)</span></div>`; })()}
          </div>
          ${ev.note ? `<p class="text-[11px] text-gray-400 pt-1">${escapeHtml(ev.note)}</p>` : ''}
        </div>`;
      document.getElementById('dd-body').innerHTML = `
        ${modelBuildHtml(ev)}
        ${distChartHtml(ev)}
        ${typeof mcDeepDiveHtml === 'function' ? mcDeepDiveHtml(ev, propId) : ''}
        ${recentGamesHtml(ev)}
        ${goldBreakdownHtml(gm)}
        ${oppHtml}
        <div>
          <div class="text-xs font-bold text-white mb-1">Alt-line ladder <span class="font-normal text-gray-500">— type any alt line, or use the rungs; add your book's multiplier to see EV and load it. Lines well above the model's center are tail-checked.</span></div>
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">${ladderHtml(ev, 'dd')}</div>
        </div>
        ${l7GridHtml(usageL7For(ev), ev.ownTeam.id, ev.usgDelta, ev.l7?.auto ? '(ESPN box scores & game logs, games before this date)' : ev.profile ? '(ESPN game logs; usage needs the box scores, still loading)' : '(sample data)')}
      `;
      showModal('deepdive-modal');
    }

    function addAltToSlip(propId, altLine, mult, sideOverride) {
      const p = getAllProps().find(x => x.id === propId);
      if (!p) return;
      const side = sideOverride === 'Under' || sideOverride === 'Over' ? sideOverride : p.side;
      const idx = state.slip.findIndex(s => s.propId === propId);
      const item = { propId: p.id, player: p.player, team: p.team, opp: p.opp, gameId: p.gameId, date: p.date, side, market: p.market, line: altLine, mult };
      if (idx >= 0) state.slip[idx] = item; else state.slip.push(item);
      renderSlip(); renderBoard(); closeDeepDive();
      showToast(`Added alt: ${p.player} ${fmtLine(side, altLine, p.market)} @ ${mult}x`);
    }

    // ---------------------------------------------------------------- ADD PROP MODAL
    function populateTeamSelects() {
      const tSel = document.getElementById('cp-team'), oSel = document.getElementById('cp-opp');
      if (!tSel || tSel.options.length) return;
      const opts = [...TEAMS_DATA].sort((a, b) => a.abbr.localeCompare(b.abbr)).map(t => `<option value="${t.abbr}">${t.abbr} — ${escapeHtml(t.name)}</option>`).join('');
      tSel.innerHTML = opts; oSel.innerHTML = opts;
    }
    function populatePlayerDatalist() {
      const dl = document.getElementById('cp-player-list');
      if (!dl) return;
      const names = new Set();
      espnRosterState.byTeam.forEach(list => list.forEach(r => names.add(r.fullName)));
      dl.innerHTML = [...names].sort().map(n => `<option value="${escapeHtml(n)}"></option>`).join('');
    }

    function openCustomPropModal(prefill = null) {
      populateTeamSelects();
      cpSubmitToken++;
      document.getElementById('custom-prop-form').reset();
      document.getElementById('cp-athlete').value = '';
      const g0 = getSlateGames()[0];
      if (g0) { document.getElementById('cp-team').value = g0.away; document.getElementById('cp-opp').value = g0.home; }
      document.getElementById('cp-player-status').textContent = `ESPN rosters loaded: ${espnRosterState.loadedTeams.size}/30 teams. Start typing a name.`;
      document.getElementById('cp-date-note').textContent = `Prop date: ${formatDateKey(state.viewDateKey)}`;
      if (prefill) {
        const set = (id, v) => { if (v !== undefined && v !== null && v !== '') document.getElementById(id).value = v; };
        set('cp-player', prefill.player); set('cp-athlete', prefill.athleteId); set('cp-team', prefill.team); set('cp-opp', prefill.opp);
        set('cp-market', prefill.market); set('cp-side', prefill.side); set('cp-archetype', prefill.archetype);
      }
      showModal('custom-prop-modal');
      if (document.getElementById('cp-player').value) cpResolvePlayer(); else cpUpdatePreview();
      setTimeout(() => {
        const modal = document.getElementById('custom-prop-modal');
        if (modal.contains(document.activeElement) && document.activeElement !== document.body) return; // never steal focus mid-typing
        document.getElementById(prefill?.player ? 'cp-line' : 'cp-player')?.focus();
      }, 60);
    }
    function closeCustomPropModal() { hideModal('custom-prop-modal'); }

    function openAddPropForPlayer(playerId) {
      const row = getAllUsageRows().find(r => r.id === playerId);
      if (!row) { openCustomPropModal(); return; }
      const g = getSlateGames().find(x => [x.away, x.home].includes(row.team));
      openCustomPropModal({ player: row.player, team: row.team, opp: g ? (g.away === row.team ? g.home : g.away) : row.opp, archetype: row.archetype });
    }

    function cpReadForm() {
      const v = (id) => document.getElementById(id)?.value ?? '';
      const team = v('cp-team'), opp = v('cp-opp');
      const g = getSlateGames().find(x => [x.away, x.home].includes(team) && [x.away, x.home].includes(opp));
      return {
        player: v('cp-player').trim(), athleteId: v('cp-athlete'), team, opp,
        gameId: g ? g.id : `${team}@${opp}`, eventId: g?.eventId || '', tipISO: g?.tipISO || '',
        date: state.viewDateKey, side: v('cp-side') || 'Over', market: v('cp-market') || 'PTS',
        line: parseFloat(v('cp-line')), mult: parseFloat(v('cp-mult')),
        baseAvg: numOrNull(v('cp-avg')), newsAdj: numOrNull(v('cp-news')) || 0, pfOverride: numOrNull(v('cp-pf')),
        archetype: v('cp-archetype'), tankingVetBig: !!document.getElementById('cp-tank')?.checked,
        secondaryPlaymaker: !!document.getElementById('cp-siphon')?.checked,
        spread: g ? teamSpreadFromGame(g, team) : 0
      };
    }

    async function cpResolvePlayer() {
      const name = document.getElementById('cp-player').value.trim();
      const status = document.getElementById('cp-player-status');
      if (!name) { cpUpdatePreview(); return; }
      let athleteId = document.getElementById('cp-athlete').value;
      let match = athleteId ? espnRosterState.byAthlete.get(athleteId) : null;
      if (!match || normalizeStr(match.fullName) !== normalizeStr(name)) {
        match = findRosterMatch(name, null);
        athleteId = match?.athleteId || '';
      }
      document.getElementById('cp-athlete').value = athleteId;
      if (!match) {
        status.innerHTML = `<span class="text-amber-300">Not found on loaded ESPN rosters</span> (${espnRosterState.loadedTeams.size}/30 teams loaded). Pick team/opponent and enter a manual baseline under Advanced.`;
        cpUpdatePreview();
        return;
      }
      document.getElementById('cp-team').value = match.team;
      const g = getSlateGames().find(x => [x.away, x.home].includes(match.team));
      if (g) document.getElementById('cp-opp').value = g.away === match.team ? g.home : g.away;
      status.innerHTML = `<span class="text-emerald-400">ESPN ✓</span> ${escapeHtml(match.fullName)} · ${match.team} · ${escapeHtml(match.pos)} · ${match.status === 'Active' ? 'Active' : `<span class="text-amber-300">${escapeHtml(match.injuryNote || match.status)}</span>`}${g ? ` · ${g.away} @ ${g.home} ${escapeHtml(formatLocalTime(g.tipISO))}` : ' · <span class="text-amber-300">no game on this slate</span>'} · <span id="cp-log-status">loading game log…</span>`;
      cpUpdatePreview();
      const rec = await ensureGameLog(athleteId);
      const ls = document.getElementById('cp-log-status');
      if (ls) ls.textContent = rec?.status === 'ok' ? `${rec.log.length} games loaded` : 'game log unavailable — add a manual baseline';
      cpUpdatePreview();
    }

    function cpUpdatePreview() {
      const el = document.getElementById('cp-preview');
      if (!el) return;
      const f = cpReadForm();
      if (!f.player) { el.textContent = 'Model preview appears here once you pick a player and enter a line.'; return; }
      if (!isNum(f.line)) {
        const probe = evaluateQuantProp({ id: '__preview', ...f, line: 0.5, mult: null, status: 'Active', l7: {} });
        el.innerHTML = probe.dist
          ? `Model projection <strong class="text-white">${probe.proj}</strong> ${f.market} (median ${probe.median}, P25–P75 ${probe.p25Floor}–${probe.p75Ceil}; ${probe.dataSource === 'espn' ? `ESPN ${probe.nGames}g` : 'manual'}). Enter your book's line and price.`
          : (probe.dataStatus === 'loading' ? 'Loading ESPN game log…' : 'Enter the line to see the model.');
        return;
      }
      const ev = evaluateQuantProp({ id: '__preview', ...f, status: 'Active', l7: {} });
      if (!ev.dist) {
        el.innerHTML = ev.dataStatus === 'loading' ? 'Loading ESPN game log…' : '<span class="text-amber-300">No ESPN game log yet — enter a manual baseline under Advanced to preview.</span>';
        return;
      }
      el.innerHTML = `Proj <strong class="text-white">${ev.proj}</strong> (${ev.dataSource === 'espn' ? `ESPN ${ev.nGames}g` : 'manual'}) · ${fmtLine(f.side, f.line, f.market)} wins <strong class="text-cyan-300">${fmtPct(ev.hitProb)}</strong>${ev.pushProb > 0.001 ? ` (push ${fmtPct(ev.pushProb)})` : ''} · fair ${fmtMult(ev.fairMult)}${ev.mult ? ` · book ${ev.mult.toFixed(2)}x → <strong class="${ev.evPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${fmtSigned(ev.evPct, 1, '% EV')}</strong> · grade <strong>${ev.grade}</strong>` : ' · enter the book multiplier for EV'}${ev.hitL10 ? ` · L10 ${fmtHit(ev.hitL10)}` : ''}`;
    }

    let cpSubmitToken = 0;
    async function submitCustomProp(e) {
      e.preventDefault();
      const f = cpReadForm();
      if (!f.player) { showToast('Enter a player.'); return; }
      if (!isNum(f.line)) { showToast('Enter the line.'); return; }
      if (!(f.mult > 1)) { showToast("Enter your book's multiplier (e.g. 1.85)."); return; }
      if (f.team === f.opp) { showToast('Team and opponent must be different.'); return; }
      const athleteId = f.athleteId || findRosterMatch(f.player, f.team)?.athleteId || '';
      const btn = document.querySelector('#custom-prop-form button[type=submit]');
      const token = (cpSubmitToken = (cpSubmitToken || 0) + 1);
      if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
      let rec = null;
      try { rec = athleteId ? await ensureGameLog(athleteId) : null; }
      finally { if (btn) { btn.disabled = false; btn.textContent = 'Add to Board'; } }
      if (token !== cpSubmitToken) return;
      const prof = rec?.status === 'ok' ? buildProfile(rec.log, f.date) : null;
      if (!(prof && prof.n >= 3) && !(f.baseAvg > 0)) { showToast('No usable ESPN game log for this player — enter a manual baseline under Advanced.'); return; }
      const match = athleteId ? espnRosterState.byAthlete.get(athleteId) : null;
      const np = {
        id: uid('cp'), player: match?.fullName || f.player, athleteId, pos: match?.pos || 'G/F', team: f.team, opp: f.opp,
        gameId: f.gameId, eventId: f.eventId, tipISO: f.tipISO, date: f.date, side: f.side, market: f.market, line: f.line, mult: f.mult,
        baseAvg: f.baseAvg, newsAdj: f.newsAdj, pfOverride: f.pfOverride, spread: f.spread, archetype: f.archetype,
        status: match && match.status !== 'Active' && match.status !== 'Probable' ? (match.injuryNote || match.status) : 'Active',
        tankingVetBig: f.tankingVetBig, secondaryPlaymaker: f.secondaryPlaymaker, l7: {},
        note: `Added ${formatDateKey(localDateKey(), { month: 'short', day: 'numeric' })}: ${f.side} ${f.line} ${f.market} @ ${f.mult}x`,
        createdAt: new Date().toISOString()
      };
      state.customProps.unshift(np);
      saveDoc('customProps', np.id, np);
      closeCustomPropModal();
      populateBoardGameFilter();
      renderAllDataViews();
      showToast(`Added ${np.player} ${fmtLine(np.side, np.line, np.market)} to the board.`);
    }
