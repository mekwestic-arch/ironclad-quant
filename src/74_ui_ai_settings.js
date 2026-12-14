    // =========================================================================
    // 11. UI — TAB 6: SETTINGS, NAV, TOASTS (the injury wire and team-data panel live in 82_injwire.js)
    //     v2.17 removed the Gemini AI Co-Pilot, its rulebook and the copy-paste importer.
    // =========================================================================
    // ---------------------------------------------------------------- SETTINGS
    function renderSettingsForm() {
      const s = state.settings;
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      set('set-vig', s.marketVigPct);
      set('set-kelly', String(s.kellyFraction));
      set('set-kelly-cap', s.kellyCapPct);
      set('set-proxy', s.proxyPrefix || '');
      renderNetStatus();
      updateSyncLabel();
    }
    function renderStorageMeter() {
      const el = document.getElementById('storage-meter');
      if (!el) return;
      const rep = storageReport();
      const label = (k) => k === STORAGE_KEY ? 'picks, ladders, slips & settings' : k === LEARN_KEY ? 'learning' : k === TEAM_DATA_KEY ? 'team box-score totals' : k === DARK_KEY ? 'long-shot record' : k === CALIB_KEY ? 'calibration' : k === LOG_CACHE_KEY ? 'game-log cache (cleared first if space runs low)' : k.replace('ironclad.v2.', '');
      const mb = (c) => `${(c / 1e6).toFixed(2)} MB`;
      const pct = rep.total / 5e6;
      el.className = `text-[11px] font-mono ${pct > 0.6 ? 'text-amber-300' : 'text-gray-400'}`;
      el.textContent = `Browser storage: ${mb(rep.total)} of about 5 MB (${Math.round(pct * 100)}%) · ` + rep.parts.sort((a, b) => b.chars - a.chars).map(p => `${label(p.key)} ${mb(p.chars)}`).join(' · ');
    }
    function renderNetStatus() {
      const el = document.getElementById('settings-net-status');
      if (!el) return;
      const okLogs = [...gameLogState.byAthlete.values()].filter(r => r.status === 'ok').length;
      el.textContent = `ESPN requests: ${netStats.ok} ok / ${netStats.fail} failed${netStats.lastError ? ` (last: ${netStats.lastError})` : ''} · rosters ${espnRosterState.loadedTeams.size}/30 · game logs ${okLogs}${gameLogsUnavailable() ? ' · game-log hosts unreachable' : ''} · storage: ${Persist.ok ? 'browser' : 'session only'} · app ${APP_VERSION} / model ${MODEL_VERSION}`;
    }
    function saveSettingsFromForm() {
      const v = (id) => document.getElementById(id)?.value ?? '';
      const vig = parseFloat(v('set-vig'));
      const kf = parseFloat(v('set-kelly'));
      const cap = parseFloat(v('set-kelly-cap'));
      state.settings = {
        ...state.settings,
        marketVigPct: Number.isFinite(vig) ? clamp(vig, 0, 20) : DEFAULT_SETTINGS.marketVigPct,
        kellyFraction: Number.isFinite(kf) ? clamp(kf, 0.05, 1) : DEFAULT_SETTINGS.kellyFraction,
        kellyCapPct: Number.isFinite(cap) ? clamp(cap, 0.5, 25) : DEFAULT_SETTINGS.kellyCapPct,
        proxyPrefix: v('set-proxy').trim()
      };
      if (state.settings.proxyPrefix) { gameLogState.badHosts.clear(); gameLogState.failByHost = {}; }
      Persist.saveNow();
      renderSettingsForm();
      renderAllDataViews();
      showToast(Persist.ok ? 'Settings saved in this browser.' : 'Settings applied for this session (browser storage unavailable).');
    }

    // ---------------------------------------------------------------- NAV, TOASTS, RENDER-ALL
    function switchTab(tab) {
      state.activeTab = tab;
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
      document.getElementById(`tab-${tab}`).classList.remove('hidden');
      document.querySelectorAll('.tab-btn').forEach(b => {
        b.className = 'tab-btn flex-1 min-w-[125px] py-2 px-2.5 rounded-xl text-xs font-semibold text-gray-400 hover:text-white hover:bg-gray-800/40 transition flex items-center justify-center gap-1.5 whitespace-nowrap';
      });
      document.getElementById(`tab-btn-${tab}`).className = 'tab-btn flex-1 min-w-[125px] py-2 px-2.5 rounded-xl text-xs font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 transition flex items-center justify-center gap-1.5 whitespace-nowrap';
      if (tab === 'ai') { renderNetStatus(); renderInjuryWire(); renderTeamDataPanel(); injKick('tab'); }
      if (tab === 'history' && typeof histKick === 'function') histKick('tab');   // fill any missing past day now
      if (tab === 'parlays' && typeof darkKick === 'function') darkKick('tab');    // live long-shot chances while games are on
    }
    function toggleMobileSlip() {
      const d = document.getElementById('order-slip-drawer'), b = document.getElementById('mobile-backdrop');
      const open = !d.classList.contains('translate-x-full');
      d.classList.toggle('translate-x-full', open);
      b.classList.toggle('hidden', open);
    }
    function showToast(msg, onClick = null) {
      const c = document.getElementById('toast-container');
      if (!c) return;
      [...c.children].forEach(x => { if (x.dataset.msg === msg) x.remove(); });   // no duplicates
      while (c.children.length >= 3) c.firstElementChild.remove();               // at most 3 on screen
      const t = document.createElement('div');
      t.dataset.msg = msg;
      t.className = 'pointer-events-auto bg-[#0D1320] border border-cyan-500/40 text-cyan-300 text-xs font-semibold px-3.5 py-2.5 rounded-xl shadow-xl flex items-center gap-2 transition-opacity duration-300 max-w-sm';
      const span = document.createElement('span');
      span.textContent = msg;
      t.appendChild(span);
      if (onClick) {
        const b = document.createElement('button');
        b.className = 'underline text-emerald-400 font-bold';
        b.textContent = 'View';
        b.onclick = () => { onClick(); t.remove(); };
        t.appendChild(b);
      }
      c.appendChild(t);
      setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, 3600);
    }

    let renderAllTimer = null;
    function renderAllDataViews() {
      // Coalesce bursts of updates (roster waves, log batches) into one paint.
      if (renderAllTimer) return;
      renderAllTimer = requestAnimationFrame(() => {
        renderAllTimer = null;
        const safe = (fn) => { try { fn(); } catch (e) { console.error(`Render error in ${fn.name}:`, e); } };
        safe(renderBoard); safe(renderUsageTab); safe(renderMatrix); safe(renderParlays); safe(renderSlip); safe(renderHistory);
        safe(renderProjectionSheet); safe(renderModelStatus); safe(renderNetStatus); safe(renderCandidates); safe(renderGoldPill);
        if (!document.getElementById('gold-modal')?.classList.contains('hidden')) safe(renderGoldPanelList);
        safe(renderAutoTrackPanel);
        safe(renderLearningPanel);
        safe(renderLadderPanel);
        safe(renderDarkPanel);
        safe(renderStorageMeter);
        safe(renderInjuryWire); safe(renderTeamDataPanel); safe(renderBrainConsole);
        scheduleAutoTrack();
      });
    }
