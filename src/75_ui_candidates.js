    // =========================================================================
    // 11B. UI — TODAY'S CANDIDATES (auto-ranked spots; you supply the book price)
    // =========================================================================
    // Ranking can't use EV (no prices yet). It scores what the model *can* judge:
    // steadiness (projection vs spread of outcomes), cold-night insulation, the season record
    // at the line and role/usage spikes. A hot last 10 and the matchup are already inside the
    // projection, so they only count here if the A++ evidence check (64_grading.js) proves they help.
    const CANDIDATE_MARKETS = ['PTS', 'REB', 'AST', 'PRA', 'P+R', 'P+A', 'R+A'];
    const candState = { dateKey: null, loading: false, done: 0, total: 0, rows: [], market: 'ALL', builtAt: null };

    function typicalLine(dist) {
      // Books usually hang lines near the median; use median - 0.5 as the reference "typical line".
      return Math.max(0.5, distQuantile(dist, 0.5) - 0.5);
    }

    function scoreCandidate(ev) {
      const consistency = ev.proj / Math.max(1, ev.stdDev);            // ~2.5 (volatile) .. 6+ (steady)
      const reds = ev.flags.filter(f => f.sev === 'red').length;
      const active = gradeRecipeFor(ev.date || state.viewDateKey).active;
      const on = (key) => !!(active & GRADE_INGS.find(g => g.key === key).bit);
      let score = (on('steady') ? 2.0 * consistency : 0) + 0.06 * (ev.insul || 50) + (ev.isUsgSpike ? 1.5 : 0) - 3 * reds;
      if (on('season')) score += 4 * ((isNum(ev.seasonRate) ? ev.seasonRate : 0.5) - 0.5);
      if (on('hot')) score += 4 * ((isNum(ev.l10Rate) ? ev.l10Rate : 0.5) - 0.5);
      if (on('matchup') && isNum(ev.matchupLift)) score += 80 * ev.matchupLift;
      if (ev.brain) score += 25 * ev.brain.adj;   // a proven idea moves a prop up or down the list (±8 pts -> ±2)
      return score;
    }

    async function buildCandidates({ force = false } = {}) {
      const dateKey = state.slate.dateKey;
      const games = getSlateGames().filter(g => g.state === 'pre');
      if (state.slate.source !== 'espn' || !games.length) { candState.rows = []; candState.dateKey = dateKey; renderCandidates(); return; }
      if (candState.loading || (!force && candState.dateKey === dateKey && candState.rows.length)) { renderCandidates(); return; }
      candState.loading = true; candState.dateKey = dateKey; candState.done = 0;
      const teams = [...new Set(games.flatMap(g => [g.away, g.home]))];
      await mapLimit(teams.filter(t => !espnRosterState.loadedTeams.has(t)), 4, t => fetchEspnTeamRoster(t));
      const players = teams.flatMap(t => (espnRosterState.byTeam.get(t) || []).filter(p => p.status !== 'Out' && p.athleteId));
      candState.total = players.length;
      renderCandidates();
      await mapLimit(players, 5, async (p) => { await ensureGameLog(p.athleteId); candState.done++; if (candState.done % 6 === 0) renderCandidates(); });
      if (state.slate.dateKey !== dateKey) { candState.loading = false; return; }
      const rows = [];
      players.forEach(p => {
        const g = games.find(x => [x.away, x.home].includes(p.team));
        if (!g) return;
        candidateRowsForPlayer(p, g, dateKey).forEach(x => rows.push(x));
      });
      rows.sort((a, b) => b.score - a.score);
      candState.rows = rows;
      syncAutoProps(dateKey);
      candState.loading = false;
      candState.builtAt = new Date();
      setTimeout(() => { try { runLadders(); } catch (e) { console.error('Ladder error:', e); } try { runDark(); } catch (e) { console.error('Long-shot error:', e); } }, 0);
      renderCandidates();
      renderModelStatus();
    }

    // One player's best two markets for a game, judged only on games before dateKey.
    // Shared by today's live scan and the history rebuild so both pick props the same way.
    function candidateRowsForPlayer(p, g, dateKey, extra = {}) {
      return candidateRowsAll(p, g, dateKey, extra).slice(0, 2);
    }
    // Every market for one player (sorted best first); the history rebuild also uses all of them as evidence for the grades.
    function candidateRowsAll(p, g, dateKey, extra = {}) {
      const opp = g.away === p.team ? g.home : g.away;
      const profile = getProfile(p.athleteId, dateKey);
      if (!profile || profile.n < 5 || profile.ewMin.avgMin < 22) return [];
      const perPlayer = [];
      CANDIDATE_MARKETS.forEach(m => {
        const pseudo = { id: `cand_${p.athleteId}_${m}`, player: p.fullName, athleteId: p.athleteId, team: p.team, opp, gameId: g.id, eventId: g.eventId, tipISO: g.tipISO,
          date: dateKey, market: m, side: 'Over', line: 0.5, mult: null, newsAdj: 0, l7: {}, pos: p.pos,
          status: !p.status || p.status === 'Active' || p.status === 'Probable' ? 'Active' : (p.injuryNote || p.status), ...extra };
        const probe = evaluateQuantProp(pseudo);
        if (!probe.dist || probe.proj < 3) return;
        const ref = typicalLine(probe.dist);
        const ev = evaluateQuantProp({ ...pseudo, line: ref });
        perPlayer.push({ ev, ref, score: scoreCandidate(ev), pseudo: { ...pseudo, line: ref }, dataThrough: profile.lastDateKey });
      });
      return perPlayer.sort((a, b) => b.score - a.score);
    }

    function setCandidateMarket(m) { candState.market = m; renderCandidates(); }

    function renderCandidates() {
      const el = document.getElementById('candidates-body');
      const meta = document.getElementById('candidates-meta');
      if (!el) return;
      const s = state.slate;
      const autos = state.customProps.filter(p => p.isAuto && p.date === s.dateKey);
      const priced = autos.filter(p => +p.mult > 1).length;
      if (meta) meta.textContent = candState.loading ? `scanning ${candState.done}/${candState.total || '…'} players…` : (candState.builtAt ? `built ${candState.builtAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` : '');
      let msg;
      if (s.source !== 'espn') msg = 'Auto-candidates appear on the board once today\'s slate loads from ESPN.';
      else if (!getSlateGames().some(g => g.state === 'pre')) msg = 'No upcoming games on this date — nothing left to price.';
      else if (candState.loading && !autos.length) msg = `<span class="text-cyan-300 animate-pulse">Scanning every rotation player's ESPN game log… ${candState.done}/${candState.total || '?'}</span>`;
      else if (gameLogsUnavailable()) msg = 'ESPN game logs are unreachable from this browser — auto-candidates need them.';
      else msg = `<strong class="text-white">${autos.length}</strong> auto picks tracked today${autos.length > BOARD_TOP ? `; the board shows the top ${BOARD_TOP}${state.showAll30 ? ' — all ' + autos.length + ' shown now' : ' (use "Show all 30" to see the rest)'}` : ''}. Shown model-only at the model's typical line: projection, win %, fair price and L10 hit rate. Ranked by steadiness, insulation, season record at the line and role spikes.`;
      el.innerHTML = `<div class="text-xs text-gray-400">${msg}</div>`;
    }

    function candInputs(idx) {
      const r = candState.rows[idx];
      if (!r) return null;
      const line = parseFloat(document.getElementById(`cand-line-${idx}`)?.value);
      const mult = parseFloat(document.getElementById(`cand-mult-${idx}`)?.value);
      const side = document.getElementById(`cand-side-${idx}`)?.value || 'Over';
      return { r, line, mult, side };
    }
    function candPreview(idx) {
      const c = candInputs(idx);
      const out = document.getElementById(`cand-prev-${idx}`);
      if (!c || !out) return;
      if (!isNum(c.line)) { out.textContent = ''; return; }
      const ev = evaluateQuantProp({ ...c.r.pseudo, line: c.line, side: c.side, mult: c.mult > 1 ? c.mult : null });
      out.innerHTML = `${fmtPct(ev.hitProb, 0)} win · fair ${fmtMult(ev.fairMult)}${isNum(ev.evPct) ? ` · <span class="${ev.evPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${fmtSigned(ev.evPct, 1, '% EV')}</span> · ${ev.grade}` : ''}`;
    }
    function addCandidate(idx) {
      const c = candInputs(idx);
      if (!c) return;
      if (!isNum(c.line)) { showToast("Type your book's line first."); document.getElementById(`cand-line-${idx}`)?.focus(); return; }
      if (!(c.mult > 1)) { showToast("Type your book's multiplier (e.g. 1.85)."); document.getElementById(`cand-mult-${idx}`)?.focus(); return; }
      const p = c.r.pseudo;
      const match = espnRosterState.byAthlete.get(String(p.athleteId));
      const np = {
        id: uid('cp'), player: p.player, athleteId: p.athleteId, pos: match?.pos || p.pos || 'G/F', team: p.team, opp: p.opp,
        gameId: p.gameId, eventId: p.eventId, tipISO: p.tipISO, date: p.date, side: c.side, market: p.market, line: c.line, mult: c.mult,
        baseAvg: null, newsAdj: 0, pfOverride: null, spread: teamSpreadFromGame(findSlateGameById(p.gameId), p.team) ?? 0, archetype: '',
        status: p.status, tankingVetBig: false, secondaryPlaymaker: false, l7: {},
        note: `From Today's Candidates: ${c.side} ${c.line} ${p.market} @ ${c.mult}x`, createdAt: new Date().toISOString()
      };
      state.customProps.unshift(np);
      saveDoc('customProps', np.id, np);
      populateBoardGameFilter();
      renderAllDataViews();
      renderCandidates();
      showToast(`Added ${np.player} ${fmtLine(np.side, np.line, np.market)} @ ${np.mult}x to the board.`);
    }
    function openCandidateDeepDive(idx) {
      const r = candState.rows[idx];
      if (!r) return;
      openCustomPropModal({ player: r.ev.player, athleteId: String(r.pseudo.athleteId), team: r.pseudo.team, opp: r.pseudo.opp, market: r.ev.market, side: 'Over' });
    }

    // ---- Auto-candidates live on the Prop Board as unpriced props (line = typical line, price = yours)
    const AUTO_COUNT = 30;        // scanned, put on the board and auto-tracked
    const BOARD_TOP = 15;         // shown on the board unless 'Show all 30' is on
    function autoKey(p) { return `${p.date}|${normalizeStr(p.player)}|${p.market}`; }
    function syncAutoProps(dateKey) {
      const top = candState.rows.slice(0, AUTO_COUNT);
      const dismissed = new Set(state.dismissedAuto || []);
      const inSlip = new Set(state.slip.map(l => l.propId));
      const before = state.customProps.length;
      // drop stale unpriced autos: older dates, or no longer in today's top list
      const topKeys = new Set(top.map(r => autoKey(r.pseudo)));
      const removed = state.customProps.filter(p => p.isAuto && (!(+p.mult > 1) || p.book) && !inSlip.has(p.id) && (p.date < state.todayKey || (p.date === dateKey && !topKeys.has(autoKey(p)))));
      if (removed.length) {
        const ids = new Set(removed.map(p => p.id));
        state.customProps = state.customProps.filter(p => !ids.has(p.id));
        removed.forEach(p => delDoc('customProps', p.id));
      }
      const existing = new Map(state.customProps.map(p => [autoKey(p), p]));
      let added = 0, updated = 0;
      top.forEach((r, i) => {
        const k = autoKey(r.pseudo);
        const p = r.pseudo;
        const cur = existing.get(k);
        if (cur) return;
        if (dismissed.has(k)) return;
        const np = {
          id: uid('auto'), isAuto: true, autoRank: i + 1, player: p.player, athleteId: p.athleteId, pos: p.pos || 'G/F', team: p.team, opp: p.opp,
          gameId: p.gameId, eventId: p.eventId, tipISO: p.tipISO, date: p.date, side: 'Over', market: p.market, line: r.ref, mult: null,
          baseAvg: null, newsAdj: 0, pfOverride: null, spread: teamSpreadFromGame(findSlateGameById(p.gameId), p.team) ?? 0, archetype: '',
          status: p.status, tankingVetBig: false, secondaryPlaymaker: false, l7: {},
          note: `Auto-candidate #${i + 1}: line shown is the model's typical line (median − 0.5).`, createdAt: new Date().toISOString()
        };
        state.customProps.push(np);
        saveDoc('customProps', np.id, np);
        added++;
      });
      if (added || updated || state.customProps.length !== before) { populateBoardGameFilter(); renderAllDataViews(); }
    }

