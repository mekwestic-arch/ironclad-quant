    // =========================================================================
    // 8. UI — TAB 2 (L7 USAGE + VACANCY REDISTRIBUTOR) & TAB 3 (DEFENSIVE MATRIX)
    // =========================================================================
    function filterUsageByTeam(abbr) {
      switchTab('usage');
      document.getElementById('usage-search').value = '';
      document.getElementById('usage-team-filter').value = abbr;
      document.getElementById('vacancy-team-select').value = abbr;
      renderUsageTab(); renderVacancySimulator();
    }
    function clearUsageSearch() {
      document.getElementById('usage-search').value = '';
      document.getElementById('usage-team-filter').value = 'ALL';
      document.getElementById('usage-signal-filter').value = 'ALL';
      renderUsageTab();
    }
    function sortUsage(col) {
      if (state.usageSort.col === col) state.usageSort.dir = state.usageSort.dir === 'desc' ? 'asc' : 'desc';
      else { state.usageSort.col = col; state.usageSort.dir = col === 'player' ? 'asc' : 'desc'; }
      renderUsageTab();
    }

    function renderUsageTab() {
      const rawQ = document.getElementById('usage-search').value || '';
      const q = normalizeStr(rawQ);
      const teamFilter = document.getElementById('usage-team-filter').value;
      const sigFilter = document.getElementById('usage-signal-filter').value;
      document.getElementById('usage-search-clear').classList.toggle('hidden', !rawQ && teamFilter === 'ALL' && sigFilter === 'ALL');
      const { col, dir } = state.usageSort;
      const arrow = (c) => (col === c ? (dir === 'desc' ? ' ▼' : ' ▲') : '');
      const cols = [
        { k: 'player', lbl: 'Player', cls: 'py-2.5 px-3' }, { k: 'min', lbl: 'MIN', cls: 'py-2.5 px-2' },
        { k: 'usg', lbl: 'L7 USG%', cls: 'py-2.5 px-2 text-cyan-400' }, { k: 'sznUsg', lbl: 'SZN USG%', cls: 'py-2.5 px-2' },
        { k: 'usgDelta', lbl: 'Delta', cls: 'py-2.5 px-2' }, { k: 'ts', lbl: 'TS%', cls: 'py-2.5 px-2' }, { k: 'efg', lbl: 'eFG%', cls: 'py-2.5 px-2' },
        { k: 'astPct', lbl: 'AST%', cls: 'py-2.5 px-2' }, { k: 'rebPct', lbl: 'REB%', cls: 'py-2.5 px-2' }, { k: 'ftr', lbl: 'FTr', cls: 'py-2.5 px-2' },
        { k: 'threePar', lbl: '3PAr', cls: 'py-2.5 px-2' }, { k: 'minDelta', lbl: 'MIN Δ', cls: 'py-2.5 px-2' }, { k: 'pie', lbl: 'PIE', cls: 'py-2.5 px-2' }
      ];
      document.getElementById('usage-thead').innerHTML = `<tr class="bg-[#07090F] text-[10px] font-mono uppercase tracking-wider text-gray-400 border-b border-[#1B253A] select-none">
          ${cols.map(c => `<th onclick="sortUsage('${c.k}')" class="${c.cls} cursor-pointer hover:text-white transition whitespace-nowrap">${c.lbl}${arrow(c.k)}</th>`).join('')}
          <th class="py-2.5 px-3">Quant Signal</th></tr>`;
      const rows = getAllUsageRows().filter(ev => {
        if (teamFilter === 'SLATE' && !ev.ownTeam.onSlate) return false;
        if (teamFilter !== 'ALL' && teamFilter !== 'SLATE' && ev.team !== teamFilter) return false;
        if (sigFilter === 'SPIKE' && !ev.isUsgSpike) return false;
        if (sigFilter === 'BOARD' && !ev.isProp) return false;
        if (q) {
          const oppStr = ev.oppTeam ? `${ev.oppTeam.abbr} ${ev.oppTeam.name}` : '';
          const hay = normalizeStr(`${ev.player} ${ev.team} ${ev.ownTeam.name} ${ev.pos || ''} ${ev.archetype || ''} ${oppStr}`);
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      const valOf = (ev, k) => {
        if (k === 'player') return normalizeStr(ev.player);
        if (k === 'usgDelta') return isNum(ev.usgDelta) ? ev.usgDelta : -999;
        const v = ev.l7[k];
        return isNum(v) ? v : -999;
      };
      rows.sort((a, b) => {
        const av = valOf(a, col), bv = valOf(b, col);
        if (typeof av === 'string') return dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
        return dir === 'asc' ? av - bv : bv - av;
      });
      document.getElementById('usage-row-count').textContent = `${rows.length} Players`;
      const chip = document.getElementById('usage-data-chip');
      if (chip) {
        chip.textContent = teamAuto.on ? `ESPN box scores through ${tdDay(teamAuto.through)}` : 'Usage loads with the box scores (Tab 5 history)';
        chip.className = `text-[10px] font-mono px-2 py-1 rounded-lg bg-[#07090F] border border-[#1B253A] ${teamAuto.on ? 'text-emerald-300' : 'text-amber-300'}`;
      }
      const tbody = document.getElementById('usage-table-body');
      if (!rows.length) {
        const noGames = !TEAMS_DATA.some(t => t.onSlate);
        tbody.innerHTML = `<tr><td colspan="14" class="py-8 px-4 text-center space-y-2.5">
          <div class="text-xs text-gray-400">${noGames && !rawQ && teamFilter === 'ALL' && sigFilter === 'ALL'
            ? 'No games on the board\u2019s selected day. This tab lists everyone on that day\u2019s slate — pick another day on Today\u2019s Board.'
            : `No players matched "<span class="text-white font-mono">${escapeHtml(rawQ || teamFilter)}</span>" with the current filters. This tab lists the players on the board\u2019s selected day.`}</div>
          <div class="flex items-center justify-center gap-2 flex-wrap">
            <button onclick="clearUsageSearch()" class="px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-xs font-bold transition">Clear filters</button>
          </div></td></tr>`;
        return;
      }
      tbody.innerHTML = rows.map(ev => {
        const l = ev.l7;
        const sig = ev.isUsgSpike
          ? `<span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">${isNum(ev.usgDelta) && ev.usgDelta >= 2.5 ? 'SILENT SPIKE' : 'ROLE SPIKE'}</span>`
          : ev.tsSignal ? `<span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">${ev.tsSignal}</span>`
          : ev.isProp ? `<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">ON BOARD</span>`
          : `<span class="text-[10px] font-mono text-gray-500">SLATE</span>`;
        const espnMark = ev.status && injTier(ev.status) !== 'a' ? ` <span class="text-[9px] font-mono text-amber-300">${escapeHtml(String(ev.status).toUpperCase())}</span>` : '';
        return `<tr onclick="openDeepDive('${ev.id}')" class="cursor-pointer hover:bg-[#131D30] transition">
            <td class="py-2 px-3 font-semibold text-white whitespace-nowrap">${goldNameHtml(ev.player, { athleteId: ev.athleteId, team: ev.team })} <span class="font-mono text-[10px] text-cyan-400/80 ml-1">${escapeHtml(ev.team)}</span>${espnMark}</td>
            <td class="py-2 px-2 font-mono text-gray-300">${fmtNum(l.min, 1)}</td>
            <td class="py-2 px-2 font-mono font-bold text-cyan-400">${fmtNum(l.usg, 1, '%')}</td>
            <td class="py-2 px-2 font-mono text-gray-400">${fmtNum(l.sznUsg, 1, '%')}</td>
            <td class="py-2 px-2 font-mono font-bold ${isNum(ev.usgDelta) && ev.usgDelta >= 2.5 ? 'text-emerald-400' : isNum(ev.usgDelta) && ev.usgDelta < 0 ? 'text-rose-400' : 'text-gray-300'}">${fmtSigned(ev.usgDelta, 1, '%')}</td>
            <td class="py-2 px-2 font-mono text-gray-200">${fmtNum(l.ts, 1, '%')}</td>
            <td class="py-2 px-2 font-mono text-gray-300">${fmtNum(l.efg, 1, '%')}</td>
            <td class="py-2 px-2 font-mono text-gray-300">${fmtNum(l.astPct, 1, '%')}</td>
            <td class="py-2 px-2 font-mono text-gray-300">${fmtNum(l.rebPct, 1, '%')}</td>
            <td class="py-2 px-2 font-mono ${isNum(l.ftr) && l.ftr >= 0.32 ? 'text-emerald-400 font-bold' : 'text-gray-400'}">${fmtNum(l.ftr, 2)}</td>
            <td class="py-2 px-2 font-mono ${isNum(l.threePar) && l.threePar >= 0.50 ? 'text-rose-400 font-bold' : 'text-gray-400'}">${fmtNum(l.threePar, 2)}</td>
            <td class="py-2 px-2 font-mono ${isNum(l.minDelta) && l.minDelta >= 3 ? 'text-emerald-400 font-bold' : isNum(l.minDelta) && l.minDelta <= -3 ? 'text-rose-400' : 'text-gray-300'}">${fmtSigned(l.minDelta, 1)}</td>
            <td class="py-2 px-2 font-mono text-gray-200">${fmtNum(l.pie, 1)}</td>
            <td class="py-2 px-3 whitespace-nowrap">${sig}</td>
          </tr>`;
      }).join('');
    }

    function getOrBuildVacancyRoster(team) {
      if (!VACANCY_ROSTERS[team]) {
        const players = getAllUsageRows().filter(r => r.team === team && isNum(r.l7?.usg));
        VACANCY_ROSTERS[team] = players.map(p => ({ name: p.player, out: false, usg: isNum(p.l7.sznUsg) ? p.l7.sznUsg : p.l7.usg, astPct: +p.l7.astPct || 0, rebPct: +p.l7.rebPct || 0 }));
      }
      return VACANCY_ROSTERS[team];
    }
    function toggleVacancyOut(team, idx) {
      const roster = getOrBuildVacancyRoster(team);
      if (roster[idx]) roster[idx].out = !roster[idx].out;
      renderVacancySimulator();
    }
    function resetVacancyTeam() {
      const team = document.getElementById('vacancy-team-select').value;
      getOrBuildVacancyRoster(team).forEach(r => { r.out = false; });
      renderVacancySimulator();
    }
    function renderVacancySimulator() {
      const sel = document.getElementById('vacancy-team-select');
      if (!sel) return;
      const team = sel.value;
      const roster = getOrBuildVacancyRoster(team);
      const vacUsg = roster.filter(r => r.out).reduce((s, r) => s + r.usg, 0);
      const vacAst = roster.filter(r => r.out).reduce((s, r) => s + r.astPct, 0);
      const vacReb = roster.filter(r => r.out).reduce((s, r) => s + r.rebPct, 0);
      const active = roster.filter(r => !r.out);
      const activeUsgSum = active.reduce((s, r) => s + r.usg, 0) || 1;
      const activeAstSum = active.reduce((s, r) => s + r.astPct, 0) || 1;
      const activeRebSum = active.reduce((s, r) => s + r.rebPct, 0) || 1;
      const leftHtml = roster.length ? roster.map((r, i) => `<button onclick="toggleVacancyOut('${team}', ${i})" class="w-full flex items-center justify-between px-3 py-2 rounded-xl border text-xs transition ${r.out ? 'bg-rose-500/15 border-rose-500/40 text-rose-300' : 'bg-[#07090F] border-[#1B253A] text-gray-200 hover:border-cyan-500/40'}">
          <span class="font-semibold">${escapeHtml(r.name)}</span><span class="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded ${r.out ? 'bg-rose-500 text-white' : 'bg-emerald-500/20 text-emerald-300'}">${r.out ? 'OUT' : 'ACTIVE'}</span></button>`).join('')
        : '<div class="text-xs text-gray-500 p-3">No usage data for this team yet — paste its NBA.com L7 table in Tab 6.</div>';
      const rightHtml = active.map(r => {
        const addUsg = (vacUsg * 0.65) * (r.usg / activeUsgSum);
        const addAst = (vacAst * 0.55) * (r.astPct / activeAstSum);
        const addReb = (vacReb * 0.50) * (r.rebPct / activeRebSum);
        return `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-2.5 flex items-center justify-between gap-2 tabular-nums">
            <span class="text-xs font-bold text-white">${escapeHtml(r.name)}</span>
            <div class="flex items-center gap-3 font-mono text-[11px]">
              <span>USG: <strong class="text-cyan-400">${(r.usg + addUsg).toFixed(1)}%</strong> <span class="text-emerald-400 text-[10px]">(+${addUsg.toFixed(1)})</span></span>
              <span>AST%: <strong class="text-gray-200">${(r.astPct + addAst).toFixed(1)}%</strong></span>
              <span>REB%: <strong class="text-gray-200">${(r.rebPct + addReb).toFixed(1)}%</strong></span>
            </div></div>`;
      }).join('');
      document.getElementById('vacancy-simulator-body').innerHTML = `
        <div class="md:col-span-4 space-y-1.5"><div class="text-[10px] font-mono uppercase text-gray-500 mb-1">Toggle Players OUT (${vacUsg.toFixed(1)}% Vacated USG)</div>${leftHtml}</div>
        <div class="md:col-span-8 space-y-1.5"><div class="text-[10px] font-mono uppercase text-gray-500 mb-1">Redistributed Active Rotation Shares</div>${rightHtml || '<div class="text-xs text-gray-500 p-4">Toggle at least 1 player Active.</div>'}
          <p class="text-[10px] text-gray-500 pt-1">Use this to size a <strong class="text-gray-300">news adjustment</strong> in Add Prop → Advanced only when the absence is new (not already in the player's recent games).</p></div>`;
    }

    // ---------------------------------------------------------------- DEFENSIVE MATRIX
    function setMatrixScope(s) { state.matrixScope = s; renderMatrix(); }
    function setMatrixView(v) { state.matrixView = v; renderMatrix(); }
    function sortMatrix(col) {
      if (state.matrixSort.col === col) state.matrixSort.dir = state.matrixSort.dir === 'desc' ? 'asc' : 'desc';
      else { state.matrixSort.col = col; state.matrixSort.dir = col === 'name' ? 'asc' : 'desc'; }
      renderMatrix();
    }
    function focusBoardGame(gameId) {
      switchTab('board');
      populateBoardGameFilter();
      const sel = document.getElementById('board-game-filter');
      if ([...sel.options].some(o => o.value === gameId)) sel.value = gameId;
      renderBoard();
      if (!state.sheet || state.sheet.gameId !== gameId) toggleProjectionSheet(gameId);
    }

    function renderMatrix() {
      const slateTeams = TEAMS_DATA.filter(t => t.onSlate).length;
      const scopeBtn = document.getElementById('mscope-slate');
      if (scopeBtn) scopeBtn.textContent = `Today (${slateTeams})`;
      ['slate', 'all'].forEach(s => {
        document.getElementById(`mscope-${s}`).className = state.matrixScope === s ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-500 text-[#07090F]' : 'px-2.5 py-1 rounded-lg text-[11px] font-semibold text-gray-400';
      });
      ['macro', 'factors', 'zones', 'dvp'].forEach(v => {
        document.getElementById(`mview-${v}`).className = state.matrixView === v ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-500 text-[#07090F]' : 'px-2.5 py-1 rounded-lg text-[11px] font-semibold text-gray-400';
      });
      const cardsEl = document.getElementById('matrix-slate-cards');
      cardsEl.classList.toggle('hidden', state.matrixScope !== 'slate');
      const games = state.slate.dateKey === state.todayKey ? getSlateGames() : [];
      cardsEl.innerHTML = games.length ? games.map(g => {
        const a = getTeam(g.away), h = getTeam(g.home);
        const d = describeGame(g);
        const cls = d.sev === 'leak' ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : d.sev === 'mixed' ? 'bg-amber-500/15 text-amber-300 border-amber-500/30' : 'bg-gray-800 text-gray-300 border-gray-700';
        return `<div onclick="focusBoardGame('${g.id}')" class="cursor-pointer panel-glass hover:border-cyan-500/40 rounded-2xl p-3 space-y-2 transition tabular-nums">
            <div class="flex items-center justify-between text-xs font-mono"><span class="font-bold text-white">${g.away} @ ${g.home}</span><span class="text-gray-400">${escapeHtml(formatLocalTime(g.tipISO))}</span></div>
            <div class="flex items-center justify-between text-[11px] font-mono bg-[#07090F] rounded-lg px-2.5 py-1.5 border border-[#1B253A]">
              <span>${a.abbr} <strong class="${a.adjDrtg >= LEAGUE.adjDrtg + 2 ? 'text-emerald-400' : 'text-gray-200'}">${a.adjDrtg}</strong></span>
              <span class="text-gray-500">${isNum(g.spread) ? (g.fav ? `${g.fav} ${g.spread}` : 'PK') : 'line n/a'} | O/U ${fmtNum(g.ou, 1)}</span>
              <span><strong class="${h.adjDrtg >= LEAGUE.adjDrtg + 2 ? 'text-emerald-400' : 'text-gray-200'}">${h.adjDrtg}</strong> ${h.abbr}</span>
            </div>
            <span class="inline-block text-[9px] font-mono font-bold px-2 py-0.5 rounded border ${cls}">${escapeHtml(d.tag)}</span>
            <p class="text-[11px] text-gray-400 leading-snug">${escapeHtml(d.note)}</p>
          </div>`;
      }).join('') : `<div class="col-span-full text-xs text-gray-500 panel-glass rounded-2xl p-4">${state.slate.loading ? 'Loading today\'s slate from ESPN…' : 'No live slate loaded for today — switch to "All 30".'}</div>`;

      const mq = normalizeStr(document.getElementById('matrix-search')?.value || '');
      let list = state.matrixScope === 'slate' ? TEAMS_DATA.filter(t => t.onSlate) : [...TEAMS_DATA];
      if (mq) list = list.filter(t => normalizeStr(`${t.abbr} ${t.name}`).includes(mq));
      const { col, dir } = state.matrixSort;
      const getVal = (obj, k) => (k.startsWith('dvp.') ? (obj.dvp[k.split('.')[1]] ?? 0) : (obj[k] ?? 0));
      const arrow = (k) => (col === k ? (dir === 'desc' ? ' ▼' : ' ▲') : '');
      list.sort((a, b) => {
        const av = getVal(a, col), bv = getVal(b, col);
        if (typeof av === 'string') return dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
        return dir === 'asc' ? av - bv : bv - av;
      });
      const thead = document.getElementById('matrix-thead');
      const tbody = document.getElementById('matrix-tbody');
      const th = (k, lbl, extra = '') => `<th class="py-2 px-2 cursor-pointer hover:text-white ${extra}" onclick="sortMatrix('${k}')">${lbl}${arrow(k)}</th>`;
      const headRow = (cells) => `<tr class="bg-[#07090F] text-[10px] font-mono uppercase text-gray-400 border-b border-[#1B253A] select-none"><th class="py-2 px-3 cursor-pointer hover:text-white" onclick="sortMatrix('name')">Team${arrow('name')}</th>${cells}</tr>`;
      const rk = (v) => `<span class="font-mono ${v >= 25 ? 'text-emerald-400 font-bold' : v <= 6 ? 'text-rose-400 font-bold' : 'text-gray-300'}">#${v}</span>`;
      const teamCell = (t) => `<td class="py-2 px-3 font-semibold text-white"><span class="font-mono text-cyan-400 mr-1.5">${t.abbr}</span>${escapeHtml(t.name)}</td>`;
      if (!list.length) { thead.innerHTML = ''; tbody.innerHTML = `<tr><td class="py-6 px-4 text-xs text-gray-500">No teams to show${state.matrixScope === 'slate' ? ' for today\'s slate yet' : ''}.</td></tr>`; return; }
      if (state.matrixView === 'macro') {
        document.getElementById('matrix-table-title').textContent = `Macro Defensive Ratings (${tdRatingsLabel()}; W-L live for today's teams)`;
        const cuts = tdFlagCuts(LEAGUE);
        thead.innerHTML = headRow(th('w', 'W-L') + th('drtg', 'DRtg') + th('adjDrtg', 'Adj DRtg', 'text-cyan-400') + th('pa', 'Opp PPG') + th('pace', 'Pace') + '<th class="py-2 px-3">Actions</th>');
        tbody.innerHTML = list.map(t => `<tr class="hover:bg-[#131D30] transition">
            <td class="py-2 px-3 font-semibold text-white cursor-pointer" onclick="filterUsageByTeam('${t.abbr}')"><span class="font-mono text-cyan-400 mr-1.5">${t.abbr}</span>${escapeHtml(t.name)}</td>
            <td class="py-2 px-2 font-mono text-gray-300">${t.w}-${t.l}</td>
            <td class="py-2 px-2 font-mono text-gray-300">${t.drtg.toFixed(2)}</td>
            <td class="py-2 px-2 font-mono font-bold ${t.adjDrtg >= LEAGUE.adjDrtg + 2.5 ? 'text-emerald-400' : t.adjDrtg <= cuts.eliteD + 0.5 ? 'text-rose-400' : 'text-white'}">${t.adjDrtg.toFixed(2)}</td>
            <td class="py-2 px-2 font-mono text-gray-300">${t.pa.toFixed(1)}</td>
            <td class="py-2 px-2 font-mono ${t.pace <= cuts.slowPace ? 'text-amber-400 font-bold' : 'text-gray-300'}">${t.pace.toFixed(1)}</td>
            <td class="py-2 px-3 whitespace-nowrap"><button onclick="filterUsageByTeam('${t.abbr}')" class="text-[10px] font-mono text-emerald-400 hover:underline mr-2">L7 Usage</button></td>
          </tr>`).join('');
      } else if (state.matrixView === 'factors') {
        document.getElementById('matrix-table-title').textContent = `Defensive Four Factors (${tdRatingsLabel()})`;
        thead.innerHTML = headRow(th('oppEfg', 'Opp eFG%') + th('oppFtr', 'Opp FT Rate') + th('oppOrb', 'Opp ORB%') + th('forcedTov', 'Forced TOV%'));
        tbody.innerHTML = list.map(t => `<tr onclick="filterUsageByTeam('${t.abbr}')" class="cursor-pointer hover:bg-[#131D30] transition">${teamCell(t)}
            <td class="py-2 px-2 font-mono ${t.oppEfg >= 55.5 ? 'text-emerald-400 font-bold' : 'text-gray-300'}">${t.oppEfg}%</td>
            <td class="py-2 px-2 font-mono ${t.oppFtr >= 29.0 ? 'text-emerald-400 font-bold' : 'text-gray-300'}">${t.oppFtr}%</td>
            <td class="py-2 px-2 font-mono ${t.oppOrb >= 33.0 ? 'text-emerald-400 font-bold' : 'text-gray-300'}">${t.oppOrb}%</td>
            <td class="py-2 px-2 font-mono ${t.forcedTov <= 14.0 ? 'text-emerald-400 font-bold' : 'text-gray-300'}">${t.forcedTov}%</td></tr>`).join('');
      } else if (state.matrixView === 'zones') {
        document.getElementById('matrix-table-title').textContent = `Shot Zone & Playtype Ranks (30 = worst defense / best leak; ${RATINGS_SNAPSHOT_LABEL} snapshot — box scores don't record shot zones or play types)`;
        thead.innerHTML = headRow(th('raRk', 'RA Rk') + th('paintRk', 'Paint Rk') + th('midRk', 'Mid Rk') + th('threeRk', '3PT Rk') + th('pnrBhRk', 'PnR BH') + th('pnrRollRk', 'PnR Roll') + th('postRk', 'Post-Up'));
        tbody.innerHTML = list.map(t => `<tr onclick="filterUsageByTeam('${t.abbr}')" class="cursor-pointer hover:bg-[#131D30] transition">${teamCell(t)}
            <td class="py-2 px-2">${rk(t.raRk)}</td><td class="py-2 px-2">${rk(t.paintRk)}</td><td class="py-2 px-2">${rk(t.midRk)}</td><td class="py-2 px-2">${rk(t.threeRk)}</td>
            <td class="py-2 px-2">${rk(t.pnrBhRk)}</td><td class="py-2 px-2">${rk(t.pnrRollRk)}</td><td class="py-2 px-2">${rk(t.postRk)}</td></tr>`).join('');
      } else {
        document.getElementById('matrix-table-title').textContent = `Defense vs Position Ranks (30 = worst defense / best target; PTS+REB+AST per 36 allowed, ${tdRatingsLabel()})`;
        thead.innerHTML = headRow(th('dvp.PG', 'vs PG') + th('dvp.SG', 'vs SG') + th('dvp.SF', 'vs SF') + th('dvp.PF', 'vs PF') + th('dvp.C', 'vs C'));
        tbody.innerHTML = list.map(t => `<tr onclick="filterUsageByTeam('${t.abbr}')" class="cursor-pointer hover:bg-[#131D30] transition">${teamCell(t)}
            <td class="py-2 px-2">${rk(t.dvp.PG)}</td><td class="py-2 px-2">${rk(t.dvp.SG)}</td><td class="py-2 px-2">${rk(t.dvp.SF)}</td><td class="py-2 px-2">${rk(t.dvp.PF)}</td><td class="py-2 px-2">${rk(t.dvp.C)}</td></tr>`).join('');
      }
    }
