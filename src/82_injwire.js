    // =========================================================================
    // 11c. INJURY WIRE (v2.17) — tab 6, in place of the Gemini AI Co-Pilot.
    //      ESPN rosters carry every player's injury status. The wire re-checks today's teams every
    //      5 minutes while the site is open (until the last game tips), logs each status change with
    //      the time it was noticed, shows which board props moved and which picks gained or lost an
    //      A grade, and flags slip legs and pending tracked picks whose player is now Out or Doubtful.
    //      No key, no AI: it is ESPN's own injury report.
    // =========================================================================
    const INJ_EVERY_MS = 5 * 60 * 1000;
    const INJ_KEEP_DAYS = 3, INJ_KEEP_MAX = 150;
    const INJ_TIERS = { a: 'Available', q: 'Questionable', d: 'Doubtful', o: 'Out' };
    const INJ_RANK = { a: 0, q: 1, d: 2, o: 3 };
    const injState = { checking: false, lastCheck: null, timer: null, error: '', todayGames: null, group: 0 };
    // state.injWire = { seen: { athleteId: tier letter }, log: [entries, newest first] } — saved with the rest.

    function injTier(status) {
      const x = String(status || '').toLowerCase();
      if (/^out\b/.test(x)) return 'o';
      if (/doubtful/.test(x)) return 'd';
      if (/questionable|day-to-day|dtd|game.?time/.test(x)) return 'q';
      return 'a';   // Active, Probable
    }
    function injWire() {
      if (!state.injWire || typeof state.injWire !== 'object') state.injWire = { seen: {}, log: [] };
      if (!state.injWire.seen || typeof state.injWire.seen !== 'object') state.injWire.seen = {};
      if (!Array.isArray(state.injWire.log)) state.injWire.log = [];
      return state.injWire;
    }
    // Today's games, even while the board shows another day.
    function injTodayGames() {
      if (state.slate.dateKey === state.todayKey && state.slate.source === 'espn') injState.todayGames = getSlateGames();
      return injState.todayGames || [];
    }
    function injTodayTeams() { return [...new Set(injTodayGames().flatMap(g => [g.away, g.home]).filter(Boolean))]; }
    function injWantsChecks() {
      const now = Date.now();
      return injTodayGames().some(g => g.state === 'pre' || (g.tipISO && now < Date.parse(g.tipISO) + 10 * 60 * 1000));
    }

    // Compare the rosters just loaded with what was seen last; log changes for today's teams.
    // since = true when the change happened while the site was closed (noticed on opening it).
    function injObserve(teams, { since = false } = {}) {
      const W = injWire();
      const today = new Set(injTodayTeams());
      const now = new Date().toISOString();
      const changes = [];
      const group = ++injState.group;
      (teams || []).forEach(abbr => (espnRosterState.byTeam.get(abbr) || []).forEach(r => {
        if (!r.athleteId) return;
        const tier = injTier(r.status);
        const prev = W.seen[r.athleteId];
        W.seen[r.athleteId] = tier;
        if (!prev || prev === tier || !today.has(abbr)) return;
        const e = { at: now, d: state.todayKey, id: r.athleteId, n: r.fullName, t: abbr, f: prev, k: tier, s: r.status, note: r.injuryNote || '', c: r.injComment || '', rd: r.injDate || '', since, g: group };
        W.log.unshift(e);
        changes.push(e);
      }));
      injPrune();
      return changes;
    }
    function injPrune() {
      const W = injWire();
      const cutoff = addDaysToKey(state.todayKey, -(INJ_KEEP_DAYS - 1));
      W.log = W.log.filter(e => e && e.d >= cutoff).slice(0, INJ_KEEP_MAX);
    }

    // Today's board, keyed by player|market|side (auto picks get new lines when a projection moves).
    function injBoardSnap() {
      const m = new Map();
      getAllProps().filter(p => p.date === state.todayKey).forEach(p => {
        let ev;
        try { ev = evaluateQuantProp(p); } catch (e) { return; }
        m.set(`${normalizeStr(p.player)}|${p.market}|${ev.side}`, { p: p.player, t: p.team, o: p.opp, m: p.market, sd: ev.side, l: ev.line, w: isNum(ev.hitProb) ? ev.hitProb : null, gr: ev.grade });
      });
      return m;
    }
    // What a status change did to today's board: props whose chance or grade moved, picks that joined or left.
    function injMoves(teams, before, after) {
      const touched = (x) => teams.has(x.t) || teams.has(x.o);
      const graded = (g) => GRADE_TIERS.includes(g);
      const moves = [];
      after.forEach((a, k) => {
        if (!touched(a)) return;
        const b = before.get(k);
        if (!b) { if (graded(a.gr)) moves.push({ ...a, x: 'add' }); return; }
        const dw = isNum(a.w) && isNum(b.w) ? a.w - b.w : 0;
        if (Math.abs(dw) >= 0.02 || a.gr !== b.gr) moves.push({ ...a, x: 'chg', w0: b.w, g0: b.gr, l0: b.l });
      });
      before.forEach((b, k) => { if (touched(b) && !after.has(k) && graded(b.gr)) moves.push({ ...b, x: 'rem' }); });
      const weight = (mv) => (mv.x === 'chg' ? Math.abs((mv.w ?? 0) - (mv.w0 ?? 0)) + (mv.gr !== mv.g0 ? 0.2 : 0) : 0.3);
      return moves.sort((a, b) => weight(b) - weight(a)).slice(0, 8);
    }

    async function injRefresh({ manual = false } = {}) {
      if (injState.checking) return;
      const teams = injTodayTeams();
      if (!teams.length) {
        injState.lastCheck = new Date(); renderInjuryWire();
        if (manual) showToast(state.slate.dateKey === state.todayKey ? 'No NBA games today — nothing to check.' : 'Open today on the board first, then check again.');
        return;
      }
      injState.checking = true; injState.error = '';
      renderInjuryWire();
      const before = injBoardSnap();
      try {
        const res = await mapLimit(teams, 6, (abbr) => fetchEspnTeamRoster(abbr));
        if (!res.some(Boolean)) { injState.error = 'ESPN rosters could not be reached — trying again in 5 minutes.'; return; }
        const changes = injObserve(teams);
        if (changes.length) {
          reconcileRostersFromEspn();
          try { await buildCandidates({ force: true }); } catch (e) { console.warn('Injury wire: board rescan failed', e); }
          renderAllDataViews();
          const moves = injMoves(new Set(changes.map(c => c.t)), before, injBoardSnap());
          changes[0].mv = moves;   // one check = one set of board moves (shown on its first change)
          if (typeof scheduleAutoTrack === 'function') scheduleAutoTrack();
          const big = changes.filter(c => INJ_RANK[c.k] >= 2);
          showToast(big.length
            ? `Injury update: ${big.slice(0, 2).map(c => `${c.n} ${INJ_TIERS[c.k].toUpperCase()}`).join(', ')}${big.length > 2 ? ` +${big.length - 2} more` : ''} — see Tab 6.`
            : `Injury update: ${changes.length} status change${changes.length === 1 ? '' : 's'} — see Tab 6.`, () => switchTab('ai'));
        } else if (manual) showToast('No status changes since the last check.');
        Persist.schedule();
      } finally {
        injState.checking = false; injState.lastCheck = new Date();
        renderInjuryWire();
      }
    }
    function injCheckNow() { injRefresh({ manual: true }); }
    function injAutoOff() { return typeof window !== 'undefined' && (window.__IRONCLAD_NO_AUTO_HISTORY || window.__IRONCLAD_NO_AUTO_INJ); }   // test hooks
    function injKick(why) {
      if (injAutoOff() || injState.checking || document.hidden || !injWantsChecks()) return;
      if (injState.lastCheck && Date.now() - injState.lastCheck < INJ_EVERY_MS) return;
      injRefresh();
    }
    function startInjuryWire() {
      if (injAutoOff() || injState.timer) return;
      injState.timer = setInterval(() => injKick('timer'), 60 * 1000);
    }
    // Rosters for every team load when the site opens: note anything that changed while it was closed.
    function injAfterRosterSync(teams) {
      const first = !injState.lastCheck;
      const changes = injObserve(teams, { since: first });
      if (first && injTodayTeams().some(t => (teams || []).includes(t))) injState.lastCheck = new Date();
      if (changes.length) Persist.schedule();
      renderInjuryWire();
    }

    // ---------------------------------------------------------------- alerts
    function injStatusOf(player, team, athleteId) {
      const r = (athleteId && espnRosterState.byAthlete.get(String(athleteId))) || findRosterMatch(player, team);
      return r && r.team === team ? r.status : null;
    }
    function injAlerts() {
      const out = [];
      state.slip.forEach(l => {
        if (l.date && l.date !== state.todayKey) return;
        const s = injStatusOf(l.player, l.team, l.athleteId);
        if (s && INJ_RANK[injTier(s)] >= 2) out.push({ kind: 'slip', player: l.player, team: l.team, status: s, what: fmtLine(l.side, l.line, l.market) });
      });
      state.autoTracked.filter(r => r.date === state.todayKey && !r.locked && r.status === 'Pending').forEach(r => {
        const s = injStatusOf(r.player, r.team, r.athleteId);
        if (s && INJ_RANK[injTier(s)] >= 2) out.push({ kind: 'pick', player: r.player, team: r.team, status: s, what: fmtLine(r.side, r.line, r.market) });
      });
      return out;
    }
    // Badge for a slip leg (72_ui_parlay_slip.js).
    function injLegBadge(l) {
      if (l.date && l.date !== state.todayKey) return '';
      const s = injStatusOf(l.player, l.team, l.athleteId);
      const k = s ? injTier(s) : 'a';
      if (k === 'a') return '';
      const cls = k === 'o' ? 'bg-rose-500/20 text-rose-300 border-rose-500/40' : k === 'd' ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'bg-[#07090F] text-gray-300 border-[#1B253A]';
      return `<span class="inj-badge text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${cls}" title="ESPN injury report">${escapeHtml(INJ_TIERS[k].toUpperCase())}</span>`;
    }

    // ---------------------------------------------------------------- render (tab 6)
    function renderInjuryWire() {
      const host = document.getElementById('injury-wire');
      if (!host) return;
      const W = injWire();
      const games = injTodayGames();
      const tm = (iso) => { try { return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } };
      const st = document.getElementById('inj-status');
      if (st) {
        st.textContent = injState.checking ? 'Checking ESPN…'
          : injState.error ? injState.error
          : !games.length ? (state.slate.dateKey === state.todayKey ? 'No NBA games today' : 'Waiting for today’s slate')
          : injState.lastCheck ? `Checked ${tm(injState.lastCheck)}${injWantsChecks() ? ' · next check in ≤5 min while open' : ' · all games have tipped'}` : 'Checks start once today’s rosters load';
        st.className = `text-[10px] font-mono ${injState.error ? 'text-amber-300' : 'text-gray-400'}`;
      }
      // alerts
      const alerts = injAlerts();
      document.getElementById('inj-alerts').innerHTML = alerts.map(a => `<div class="px-3 py-2 rounded-xl ${injTier(a.status) === 'o' ? 'bg-rose-500/10 border border-rose-500/30 text-rose-200' : 'bg-amber-500/10 border border-amber-500/30 text-amber-200'} text-xs">
          <strong>${a.kind === 'slip' ? 'On your slip' : 'Tracked pick (not locked yet)'}:</strong> ${escapeHtml(a.player)} (${escapeHtml(a.team)}) ${escapeHtml(a.what)} — ESPN lists him <strong>${escapeHtml(a.status)}</strong>${a.kind === 'pick' ? '; it is dropped automatically if it falls below A before tip.' : '.'}</div>`).join('');
      // timeline
      const today = W.log.filter(e => e.d === state.todayKey), earlier = W.log.filter(e => e.d !== state.todayKey);
      const hc = document.getElementById('inj-header-count');
      if (hc) { const n = today.length + alerts.length; hc.textContent = String(n); hc.classList.toggle('hidden', !n); }
      const pill = (k) => `<span class="font-mono text-[10px] font-bold ${k === 'o' ? 'text-rose-300' : k === 'd' ? 'text-amber-300' : k === 'q' ? 'text-gray-200' : 'text-emerald-300'}">${INJ_TIERS[k] || '—'}</span>`;
      const pct = (w) => (isNum(w) ? `${Math.round(w * 100)}%` : '—');
      const moveHtml = (mv) => {
        const what = `${escapeHtml(mv.p)} ${escapeHtml(fmtLine(mv.sd, mv.l, mv.m))}`;
        if (mv.x === 'add') return `<li><span class="text-emerald-300">joined the board</span> · ${what} · ${pct(mv.w)} <strong>${escapeHtml(mv.gr)}</strong></li>`;
        if (mv.x === 'rem') return `<li><span class="text-rose-300">left the board</span> · ${what} (was ${escapeHtml(mv.gr)})</li>`;
        const up = (mv.w ?? 0) >= (mv.w0 ?? 0);
        return `<li>${what} · <span class="${up ? 'text-emerald-300' : 'text-rose-300'}">${pct(mv.w0)} → ${pct(mv.w)}</span>${mv.g0 !== mv.gr ? ` · <strong>${escapeHtml(mv.g0)} → ${escapeHtml(mv.gr)}</strong>` : ''}</li>`;
      };
      const entry = (e) => `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl px-3 py-2 text-xs space-y-1">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span class="font-mono text-[10px] text-gray-500" title="When the site noticed it${e.rd && Number.isFinite(Date.parse(e.rd)) ? ' · ESPN report updated ' + escapeHtml(new Date(e.rd).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) : ''}">${e.since ? 'since your last visit · ' : ''}${tm(e.at)}${e.d !== state.todayKey ? ` · ${escapeHtml(formatDateKey(e.d, { month: 'short', day: 'numeric' }))}` : ''}${e.rd && Number.isFinite(Date.parse(e.rd)) && e.k !== 'a' ? ` · ESPN ${escapeHtml(new Date(e.rd).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}` : ''}</span>
            <strong class="text-white">${escapeHtml(e.n)}</strong> <span class="font-mono text-[10px] text-cyan-400/80">${escapeHtml(e.t)}</span>
            ${pill(e.f)} <span class="text-gray-500">→</span> ${pill(e.k)}
            ${e.note && e.note !== e.s ? `<span class="text-gray-400">${escapeHtml(e.note)}</span>` : ''}
          </div>
          ${e.c ? `<div class="text-[11px] text-gray-400">${escapeHtml(e.c)}</div>` : ''}
          ${Array.isArray(e.mv) && e.mv.length ? `<ul class="text-[11px] text-gray-300 space-y-0.5 pl-3 list-disc">${e.mv.map(moveHtml).join('')}</ul>` : ''}
        </div>`;
      document.getElementById('inj-timeline').innerHTML = (today.length
        ? today.map(entry).join('')
        : `<div class="text-xs text-gray-500 px-1">${games.length ? 'No status changes yet today. Changes appear here as ESPN updates its report.' : 'Nothing to follow today.'}</div>`)
        + (earlier.length ? `<details class="pt-1"><summary class="cursor-pointer text-[11px] text-gray-400">Earlier days (${earlier.length})</summary><div class="space-y-2 pt-2">${earlier.map(entry).join('')}</div></details>` : '');
      // current report, by game
      const rep = document.getElementById('inj-report');
      if (!games.length) { rep.innerHTML = '<div class="text-gray-500">No games today.</div>'; return; }
      rep.innerHTML = games.map(g => {
        const side = (abbr) => {
          const list = (espnRosterState.byTeam.get(abbr) || []).filter(r => injTier(r.status) !== 'a')
            .sort((x, y) => INJ_RANK[injTier(y.status)] - INJ_RANK[injTier(x.status)] || x.fullName.localeCompare(y.fullName));
          return `<div><div class="font-mono text-[10px] text-cyan-400/80 mb-0.5">${escapeHtml(abbr)}</div>${list.length
            ? list.map(r => `<div class="flex items-baseline gap-1.5">${pill(injTier(r.status))} <span class="text-gray-200">${escapeHtml(r.fullName)}</span>${r.injuryNote && r.injuryNote !== r.status ? ` <span class="text-[10px] text-gray-500">${escapeHtml(r.injuryNote.replace(/^[^(]*\(|\)$/g, ''))}</span>` : ''}</div>`).join('')
            : `<div class="text-gray-500">${espnRosterState.loadedTeams.has(abbr) ? 'Nobody listed' : 'Roster not loaded yet'}</div>`}</div>`;
        };
        return `<div class="py-2 border-t border-[#1B253A] first:border-t-0"><div class="text-[11px] font-bold text-gray-300 mb-1">${escapeHtml(g.away)} @ ${escapeHtml(g.home)}${g.tipISO ? ` <span class="font-normal text-gray-500">· ${tm(g.tipISO)}</span>` : ''}${g.state && g.state !== 'pre' ? ` <span class="font-normal text-gray-500">· ${escapeHtml(g.shortDetail || g.state)}</span>` : ''}</div><div class="grid grid-cols-2 gap-3">${side(g.away)}${side(g.home)}</div></div>`;
      }).join('');
    }

    // ---------------------------------------------------------------- team data panel (tab 6)
    function renderTeamDataPanel() {
      const chip = document.getElementById('td-chip'), el = document.getElementById('td-status');
      if (!chip || !el) return;
      const st = tdStatusAsOf(state.todayKey);
      const nGames = Object.keys(teamData.games).length, nDays = Object.keys(teamData.days).length;
      if (teamAuto.on) {
        chip.textContent = `Through ${tdDay(teamAuto.through)}`;
        chip.className = 'text-[10px] font-mono px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300';
        const L = LEAGUE;
        el.textContent = `${nGames} games from ${nDays} days · league pace ${(+L.pace).toFixed(1)}, rating ${(+L.adjDrtg).toFixed(1)}, offensive-rebound rate ${(+L.oppOrb).toFixed(1)}% · updates as each day is added`;
      } else {
        chip.textContent = histState.running ? 'Collecting…' : 'Not ready yet';
        chip.className = 'text-[10px] font-mono px-2 py-1 rounded-lg bg-[#07090F] border border-[#1B253A] text-amber-300';
        const thin = st.days && st.missing <= 2 && st.scheduled > 0 && st.stored < 0.8 * st.scheduled;
        el.textContent = thin
          ? `ESPN's box scores came back incomplete for ${st.scheduled - st.stored} of ${st.scheduled} past games, so the model keeps the ${RATINGS_SNAPSHOT_LABEL} snapshot for now.`
          : `${nGames} games collected so far${st.days ? ` · ${st.days - st.missing} of ${st.days} season days` : ''} — collected in the background with the history (Tab 5). Until then the model uses the ${RATINGS_SNAPSHOT_LABEL} snapshot.`;
      }
    }
