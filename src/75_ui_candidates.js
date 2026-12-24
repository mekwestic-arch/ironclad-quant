    // =========================================================================
    // 11B. UI — TODAY'S CANDIDATES (auto-ranked spots; you supply the book price)
    // =========================================================================
    // Ranking can't use EV (no prices yet). Since v3.2 it is the calibrated chance of a hit at the typical
    // line, after the brain's live ideas, minus 4 points per red flag. (v2.12–v3.1 ranked on steadiness,
    // insulation and the season record; on 1,192 graded picks that ranking didn't predict hits at all:
    // ranks 1–5 hit 55.1%, ranks 16–30 hit 58.3%. Hit rates did rise with the model's chance.)
    const CANDIDATE_MARKETS = ['PTS', 'REB', 'AST', 'PRA', 'P+R', 'P+A', 'R+A'];
    const candState = { dateKey: null, loading: false, done: 0, total: 0, rows: [], mine: [], match: [], market: 'ALL', builtAt: null };

    // MY PLAYS (v3.8): ranking everything by chance fills the board with whatever stat DraftKings prices as heavy favorites
    // that night (over 0.5 threes, 1.5 assists). This keeps the owner's kinds of plays and takes the likeliest of each in
    // turn, one per player: guards' points and assists, forwards' and centers' points and rebounds. It changes which picks
    // are shown, never a chance or a grade. "Any stat" is the old list; both are logged for the January test.
    const PLAY_STYLE_KEY = 'ironclad.v2.playStyle';
    const MY_PLAYS = { guard: ['PTS', 'AST', 'P+A'], big: ['PTS', 'REB', 'P+R'] };
    const MY_PLAY_ORDER = ['PTS', 'AST', 'REB', 'P+A', 'P+R'];
    // BEST MATCHUPS (v3.10): My plays kinds against defenses ranked 20th-30th for him, softest first. For points and points
    // combos that is his play style (69i_matchups.js); rebounds, assists and players without a style read use his position.
    // The January test's own rule (24th-30th by position, points line 14.5+) is written in the Project and doesn't read this.
    const MATCH_MIN_RANK = 20, PLAY_STYLES = ['mine', 'match', 'any'];
    function matchupRankOf(r) {
      const s = STYLE_MARKETS.includes(r.pseudo.market) ? styleFor(r.pseudo.athleteId, r.pseudo.opp) : null;
      if (s) return s.rank;
      const d = dvpFor(r.ev.oppTeam || getTeam(r.pseudo.opp), r.pseudo.pos, r.pseudo.market);
      return d && isNum(d.rank) ? d.rank : null;
    }
    function pickMatchups(all, count) {
      const used = new Set(), out = [];
      all.filter(r => isMyPlay(r.pseudo.pos, r.pseudo.market))
        .map(r => ({ r, rank: matchupRankOf(r) })).filter(x => x.rank >= MATCH_MIN_RANK)
        .sort((a, b) => (b.r.book ? 1 : 0) - (a.r.book ? 1 : 0) || b.rank - a.rank || b.r.score - a.r.score)
        .forEach(({ r }) => { const id = String(r.pseudo.athleteId); if (out.length < count && !used.has(id)) { used.add(id); out.push(r); } });
      return out;
    }
    const playStyleMem = { v: null };
    function playStyle() {
      if (!playStyleMem.v) { try { const s = localStorage.getItem(PLAY_STYLE_KEY); playStyleMem.v = PLAY_STYLES.includes(s) ? s : 'mine'; } catch (e) { playStyleMem.v = 'mine'; } }
      return playStyleMem.v;
    }
    function isMyPlay(pos, market) { return MY_PLAYS[/G/.test(String(pos || '').toUpperCase()) ? 'guard' : 'big'].includes(market); }
    function pickMyPlays(all, count) {
      const out = [], used = new Set();
      [true, false].forEach(book => {   // DraftKings lines first, model-made lines only fill what's left
        const queues = MY_PLAY_ORDER.map(m => all.filter(r => !!r.book === book && r.pseudo.market === m && isMyPlay(r.pseudo.pos, m)).sort(candidateOrder));
        for (let more = true; more && out.length < count;) {
          more = false;
          queues.forEach(q => {
            while (q.length && used.has(String(q[0].pseudo.athleteId))) q.shift();
            if (!q.length || out.length >= count) return;
            const r = q.shift(); used.add(String(r.pseudo.athleteId)); out.push(r); more = true;
          });
        }
      });
      return out;
    }
    function shownCandidates() { return playStyle() === 'mine' ? candState.mine : playStyle() === 'match' ? candState.match : candState.rows.slice(0, AUTO_COUNT); }
    function setPlayStyle(mode) {
      playStyleMem.v = PLAY_STYLES.includes(mode) ? mode : 'mine';
      try { localStorage.setItem(PLAY_STYLE_KEY, playStyleMem.v); } catch (e) { /* private mode */ }
      if (candState.dateKey === state.slate.dateKey && candState.builtAt && !candState.loading) syncAutoProps(candState.dateKey);
      renderCandidates(); renderBoard();
    }

    function typicalLine(dist) {
      // Books usually hang lines near the median; use median - 0.5 as the reference "typical line".
      return Math.max(0.5, distQuantile(dist, 0.5) - 0.5);
    }

    function scoreCandidate(ev) {
      const reds = ev.flags.filter(f => f.sev === 'red').length;
      const p = isNum(ev.hitProb) ? ev.hitProb / Math.max(1e-6, 1 - (ev.pushProb || 0)) : 0.5;   // brain included
      return 100 * p - 4 * reds;
    }

    async function buildCandidates({ force = false } = {}) {
      const dateKey = state.slate.dateKey;
      const games = getSlateGames().filter(g => g.state === 'pre');
      if (state.slate.source !== 'espn' || !games.length) { candState.rows = []; candState.mine = []; candState.match = []; candState.dateKey = dateKey; renderCandidates(); return; }
      if (candState.loading || (!force && candState.dateKey === dateKey && candState.rows.length)) { renderCandidates(); return; }
      candState.loading = true; candState.dateKey = dateKey; candState.done = 0;
      const teams = [...new Set(games.flatMap(g => [g.away, g.home]))];
      await mapLimit(teams.filter(t => !espnRosterState.loadedTeams.has(t)), 4, t => fetchEspnTeamRoster(t));
      const players = teams.flatMap(t => (espnRosterState.byTeam.get(t) || []).filter(p => p.status !== 'Out' && p.athleteId));
      candState.total = players.length;
      renderCandidates();
      await mapLimit(players, 5, async (p) => { await ensureGameLog(p.athleteId); candState.done++; if (candState.done % 6 === 0) renderCandidates(); });
      if (state.slate.dateKey !== dateKey) { candState.loading = false; return; }
      // v3.3: DraftKings' real lines (69b_book.js); a game without posted props keeps the model's typical line
      if (bookOn()) { try { await Promise.race([refreshBookLines(), sleep(20000)]); } catch (e) { console.warn('Book lines:', e); } startBookTimer(); }
      if (bookOn()) bookComputeTilt(players, games, dateKey);   // the model's overall lean against DraftKings tonight (market check)
      try { await Promise.race([styleLoad(), sleep(6000)]); } catch (e) { /* cards fall back to position matchups */ }
      const rows = [], all = [];
      players.forEach(p => {
        const g = games.find(x => [x.away, x.home].includes(p.team));
        if (!g) return;
        const mineToo = bookOn() && bookHasEvent(g.eventId) ? bookRowsAll(p, g, dateKey) : candidateRowsAll(p, g, dateKey);
        rows.push(...mineToo.slice(0, 2)); all.push(...mineToo);
      });
      rows.sort(candidateOrder);   // DraftKings lines first, model-made lines only fill what's left
      candState.rows = rows;
      candState.mine = pickMyPlays(all, AUTO_COUNT);
      candState.match = pickMatchups(all, AUTO_COUNT);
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
      else {
        const dk = autos.filter(p => p.bookSrc === BOOK_SRC).length;
        msg = `<strong class="text-white">${autos.length}</strong> auto picks tracked today${autos.length > BOARD_TOP ? `; the board shows the top ${BOARD_TOP}${state.showAll30 ? ' — all ' + autos.length + ' shown now' : ' (use "Show all 30" to see the rest)'}` : ''}. `
          + (dk ? `${dk === autos.length ? 'All' : dk} at DraftKings' real line and price (${bookOversOnly() ? 'Overs only' : 'Over or Under, whichever side the model likes more'})${dk < autos.length ? `; ${autos.length - dk} ranked below them at the model's own line until DraftKings posts those games` : ''}. ${playStyle() === 'mine' ? 'Your kinds of plays, mixed evenly, one per player. Each kind is ranked' : playStyle() === 'match' ? 'Your kinds of plays against the defenses that struggle most with players like him, softest first. Ties are ranked' : 'Ranked'} by ${bookRankMode() === 'edge' ? 'edge over the price' : 'chance of hitting'}${marketCheckOn() ? `; each chance is DraftKings' own, moved slightly by the model's lean on that prop (its overall lean tonight, ${fmtSigned(100 * (sigmoidP((bookState.tilt || {})._all || 0) - 0.5), 0, ' pts')} on the Over, removed)` : '; model alone (market check off)'}.`
            : `<span class="text-amber-300">Preview only: DraftKings hasn't posted these games yet, so these are the model's own easy lines, not lines you can bet at a fair price. Real lines usually go up the evening before or that morning.</span>`);
      }
      const nextBook = bookOn() ? 'off' : 'auto', nextMk = marketCheckOn() ? 'off' : 'auto', nextSides = bookOversOnly() ? 'both' : 'over';
      const btn = (m, label) => `<button onclick="setRankBy('${m}')" class="px-2 py-0.5 rounded-lg text-[11px] font-semibold border ${bookRankMode() === m ? 'bg-cyan-500 text-[#07090F] border-cyan-500' : 'border-[#1B253A] text-gray-400 hover:text-white'}">${label}</button>`;
      const sty = (m, label, tip) => `<button id="style-${m}" onclick="setPlayStyle('${m}')" title="${tip}" aria-pressed="${playStyle() === m}" class="px-2 py-0.5 rounded-lg text-[11px] font-semibold border ${playStyle() === m ? 'bg-cyan-500 text-[#07090F] border-cyan-500' : 'border-[#1B253A] text-gray-400 hover:text-white'}">${label}</button>`;
      el.innerHTML = `<div class="text-xs text-gray-400">${msg}</div>
        <div class="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] text-gray-500"><span>Show</span>${sty('mine', 'My plays', "Guards: points and assists. Forwards and centers: points and rebounds.")}${sty('match', 'Best matchups', 'Defenses ranked 20th to 30th against players who score the way he does')}${sty('any', 'Any stat', 'Whatever is likeliest to hit, any stat')}</div>
        <div class="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] text-gray-500"><span>Rank by</span>${btn('chance', 'Chance of hitting')}${btn('edge', 'Edge over price')}<span id="book-status" class="text-gray-500">${escapeHtml(bookStatusText())}</span>
          <button onclick="setBookLines('${nextBook}')" class="underline hover:text-white">${nextBook === 'off' ? 'use model lines instead' : 'use DraftKings lines'}</button>
          <button onclick="setPickSides('${nextSides}')" class="underline hover:text-white">${nextSides === 'both' ? 'show Unders too' : 'Overs only'}</button>
          <button onclick="setMarketCheck('${nextMk}')" class="underline hover:text-white">${nextMk === 'off' ? 'market check off (model alone)' : 'market check on'}</button></div>`;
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
      const top = shownCandidates();
      const dismissed = new Set(state.dismissedAuto || []);
      const inSlip = new Set(state.slip.map(l => l.propId));
      const before = state.customProps.length;
      // drop stale unpriced autos: older dates, or no longer in today's top list
      const topKeys = new Set(top.map(r => autoKey(r.pseudo)));
      const removed = state.customProps.filter(p => p.isAuto && (!(+p.mult > 1) || p.book || p.bookSrc) && !inSlip.has(p.id) && (p.date < state.todayKey || (p.date === dateKey && !topKeys.has(autoKey(p)))));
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
        // the line, side and price this pick should carry now (v3.3: DraftKings' line and price when posted)
        const live = { autoRank: i + 1, side: p.side || 'Over', line: r.ref, mult: p.bookSrc ? p.mult : null, gradeByChance: !!p.gradeByChance,
          bookSrc: p.bookSrc || '', bookAm: p.bookAm || '', bookMkt: p.bookSrc ? p.bookMkt : null, bookTilt: p.bookSrc ? p.bookTilt : null, bookOpenLine: p.bookSrc ? p.bookOpenLine : null, bookOpenAm: p.bookOpenAm || '', bookOpenMult: p.bookSrc ? p.bookOpenMult : null,
          note: p.bookSrc ? `Auto-candidate #${i + 1}: DraftKings line ${p.side} ${r.ref} at ${p.bookAm}.` : `Auto-candidate #${i + 1}: line shown is the model's typical line (median − 0.5).` };
        if (cur) {
          if (cur.isAuto && !inSlip.has(cur.id) && Object.keys(live).some(f => (cur[f] ?? '') !== (live[f] ?? ''))) { Object.assign(cur, live); saveDoc('customProps', cur.id, cur); updated++; }
          return;
        }
        if (dismissed.has(k)) return;
        const np = {
          id: uid('auto'), isAuto: true, player: p.player, athleteId: p.athleteId, pos: p.pos || 'G/F', team: p.team, opp: p.opp,
          gameId: p.gameId, eventId: p.eventId, tipISO: p.tipISO, date: p.date, market: p.market,
          baseAvg: null, newsAdj: 0, pfOverride: null, spread: teamSpreadFromGame(findSlateGameById(p.gameId), p.team) ?? 0, archetype: '',
          status: p.status, tankingVetBig: false, secondaryPlaymaker: false, l7: {}, ...live, createdAt: new Date().toISOString()
        };
        state.customProps.push(np);
        saveDoc('customProps', np.id, np);
        added++;
      });
      if (added || updated || state.customProps.length !== before) { populateBoardGameFilter(); renderAllDataViews(); }
    }

