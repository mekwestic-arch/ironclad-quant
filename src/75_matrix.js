    // =========================================================================
    // DEFENSIVE MATRIX (v2.1) — four views of what each defense allowed this
    // season: per game (incl. rushing TDs), by position, last 4 vs season, and
    // the model's own indexes. Ranks are league-wide (1 = toughest, 32 =
    // softest), a row opens that defense's game log, and the strip on top
    // names this week's softest spots and who gets to attack them. Display
    // only: the projections keep using defenseFactors() as before.
    // =========================================================================
    const MX_STATS = {
      pts: { label: 'PA/G', d: 1 }, pYd: { label: 'Pass Yds/G', d: 1 }, rYd: { label: 'Rush Yds/G', d: 1 }, ypc: { label: 'YPC', d: 2 },
      rTd: { label: 'Rush TD/G', d: 2 }, pTd: { label: 'Pass TD/G', d: 2 }, td: { label: 'TD/G', d: 2 }, sk: { label: 'Sacks/G', d: 1, tough: true },
      int: { label: 'INT/G', d: 2, tough: true }, plays: { label: 'Plays/G', d: 1 }, cmpPct: { label: 'Cmp%', d: 1, pct: true },
      qbPYd: { label: 'Pass Yds', d: 1 }, qbPTd: { label: 'Pass TD', d: 2 }, qbRYd: { label: 'Rush Yds', d: 1 }, qbRTd: { label: 'Rush TD', d: 2 },
      rbRYd: { label: 'Rush Yds', d: 1 }, rbRTd: { label: 'Rush TD', d: 2 }, rbRec: { label: 'Rec', d: 1 }, rbReYd: { label: 'Rec Yds', d: 1 },
      wrRec: { label: 'Rec', d: 1 }, wrReYd: { label: 'Rec Yds', d: 1 }, wrReTd: { label: 'Rec TD', d: 2 },
      teRec: { label: 'Rec', d: 1 }, teReYd: { label: 'Rec Yds', d: 1 }, teReTd: { label: 'Rec TD', d: 2 },
      iPass: { label: 'Pass', d: 0, idx: true }, iWr: { label: 'WR rec', d: 0, idx: true }, iTe: { label: 'TE rec', d: 0, idx: true }, iRbRec: { label: 'RB rec', d: 0, idx: true },
      iRbRush: { label: 'RB rush', d: 0, idx: true }, iQbRush: { label: 'QB rush', d: 0, idx: true }, iRushTd: { label: 'Rush TD', d: 0, idx: true },
      iPassTd: { label: 'Pass TD', d: 0, idx: true }, iSack: { label: 'Sack', d: 0, idx: true, tough: true }, iInt: { label: 'INT', d: 0, idx: true, tough: true }
    };
    const MX_VIEWS = {
      pergame: { label: 'Per game', sort: 'rTd', cols: ['rTd', 'rYd', 'ypc', 'pYd', 'pTd', 'td', 'pts', 'sk', 'int', 'plays'],
        blurb: 'What each defense allowed per game this season (every game counts the same). The small number is the league rank: 1 = toughest, 32 = softest. Green = soft spot for offenses, red = tough.',
        foot: 'Rush TD / Pass TD / TD = touchdowns allowed per game (offensive only) · YPC = yards per carry allowed · Pass Yds = gross passing yards (sacks not taken off, like the books grade it) · PA = points allowed · Sacks and INT are what the defense makes, so more = tougher.' },
      position: { label: 'vs Position', sort: 'rbRTd', cols: ['qbPYd', 'qbPTd', 'qbRYd', 'qbRTd', 'rbRYd', 'rbRTd', 'rbRec', 'rbReYd', 'wrRec', 'wrReYd', 'wrReTd', 'teRec', 'teReYd', 'teReTd'],
        groups: [['QB', 4], ['RB', 4], ['WR', 3], ['TE', 3]],
        blurb: 'Per game, what each defense gave up to each position group: passing and rushing to quarterbacks, rushing and receiving to running backs, receiving to wide receivers and tight ends. Small number = league rank (1 = toughest, 32 = softest).',
        foot: 'Rec = catches allowed per game · Rec Yds = receiving yards allowed · Rec TD / Rush TD = touchdowns allowed to that position per game. Positions come from ESPN rosters.' },
      trend: { label: 'Last 4', sort: 'rTd', cols: ['pts', 'pYd', 'rYd', 'rTd', 'pTd', 'sk'], trend: true,
        blurb: 'The last 4 games next to the season average: is a defense getting softer (green arrow) or tightening up (red arrow)? Injuries and scheme changes show up here first.',
        foot: 'Each cell: last-4 average, then the change vs the season average. For sacks, more is tougher, so the colors flip.' },
      index: { label: 'Model index', sort: 'iPass', cols: ['iPass', 'iWr', 'iTe', 'iRbRec', 'iRbRush', 'iQbRush', 'iRushTd', 'iPassTd', 'iSack', 'iInt'], extra: ['pts', 'plays'],
        blurb: 'The factors the projections actually use: what each defense allowed (recency-weighted) as an index vs league average. 100 = average, higher = softer (green), lower = tougher (red). Shrunk toward 100 for small samples.',
        foot: 'Pass = completion % × yards per completion allowed · WR / TE / RB rec = yards per target allowed to that position · RB rush = yards per carry allowed to running backs · Rush TD = rushing touchdowns per carry allowed to running backs · Sack = sack rate generated.' }
    };
    // how big a last-4 change has to be before it gets an arrow
    const MX_TREND_STEP = { pts: 2, pYd: 12, rYd: 10, rTd: 0.2, pTd: 0.2, sk: 0.5 };

    // ---------------------------------------------------------------- data (pure over DATA)
    function mxSeasonGames(abbr, O, season) {
      return (DATA.byTeam.get(abbr) || []).filter(g => g.ord < O && (!season || g.season === season));
    }
    // One game from the defense's side: what the offense it faced did.
    function mxGameLine(g, abbr) {
      const me = g.sides[abbr], o = g.sides[me.opp];
      const r = { pts: +o.pts || 0, pYd: o.tot.pYd, rYd: o.tot.rYd, car: o.tot.car, rTd: o.tot.rTd, pTd: o.tot.pTd, sk: o.tot.sk, int: o.tot.int, plays: o.plays, att: o.tot.att, cmp: o.tot.cmp,
        qbPYd: 0, qbPTd: 0, qbRYd: 0, qbRTd: 0, rbRYd: 0, rbRTd: 0, rbRec: 0, rbReYd: 0, wrRec: 0, wrReYd: 0, wrReTd: 0, teRec: 0, teReYd: 0, teReTd: 0 };
      o.lines.forEach(L => {
        const pos = posOf(L.id);
        r.qbPYd += L.pYd; r.qbPTd += L.pTd;
        if (pos === 'QB') { r.qbRYd += L.rYd; r.qbRTd += L.rTd; }
        else if (pos === 'RB') { r.rbRYd += L.rYd; r.rbRTd += L.rTd; r.rbRec += L.rec; r.rbReYd += L.reYd; }
        else if (pos === 'WR') { r.wrRec += L.rec; r.wrReYd += L.reYd; r.wrReTd += L.reTd; }
        else if (pos === 'TE') { r.teRec += L.rec; r.teReYd += L.reYd; r.teReTd += L.reTd; }
      });
      r.td = r.rTd + r.pTd;
      return r;
    }
    const MX_SUM_KEYS = ['pts', 'pYd', 'rYd', 'car', 'rTd', 'pTd', 'td', 'sk', 'int', 'plays', 'att', 'cmp', 'qbPYd', 'qbPTd', 'qbRYd', 'qbRTd', 'rbRYd', 'rbRTd', 'rbRec', 'rbReYd', 'wrRec', 'wrReYd', 'wrReTd', 'teRec', 'teReYd', 'teReTd'];
    function mxAverage(lines) {
      const n = lines.length, out = { n };
      if (!n) return out;
      const sum = {};
      MX_SUM_KEYS.forEach(k => { sum[k] = lines.reduce((a, l) => a + (l[k] || 0), 0); out[k] = sum[k] / n; });
      out.ypc = sum.car > 0 ? sum.rYd / sum.car : null;
      out.cmpPct = sum.att > 0 ? 100 * sum.cmp / sum.att : null;
      out.totals = sum;
      return out;
    }
    function defenseAllowed(abbr, O, season) {
      return memo(`DA|${abbr}|${O}|${season || ''}`, () => {
        const games = mxSeasonGames(abbr, O, season);
        const lines = games.map(g => ({ g, ...mxGameLine(g, abbr) }));
        return { abbr, n: lines.length, season: mxAverage(lines), last4: mxAverage(lines.slice(-4)), lines };
      });
    }
    // Every team's numbers plus league-wide ranks (1 = toughest).
    function matrixTable(O, season) {
      return memo(`MX|${O}|${season || ''}`, () => {
        const rows = TEAM_ABBRS.map(abbr => {
          const A = defenseAllowed(abbr, O, season), D = defenseFactors(abbr, O);
          const r = { abbr, n: A.n, A };
          Object.keys(MX_STATS).forEach(k => { if (!MX_STATS[k].idx) r[k] = A.n ? A.season[k] : null; });
          Object.assign(r, { iPass: 100 * D.cmp * D.ypcmp, iWr: 100 * D.ypt.WR, iTe: 100 * D.ypt.TE, iRbRec: 100 * D.ypt.RB, iRbRush: 100 * D.ypc.RB, iQbRush: 100 * D.ypc.QB,
            iRushTd: 100 * D.rushTd.RB, iPassTd: 100 * D.passTd, iSack: 100 * D.sack, iInt: 100 * D.int });
          r.l4 = {};
          ['pts', 'pYd', 'rYd', 'rTd', 'pTd', 'sk'].forEach(k => { r.l4[k] = A.last4.n ? A.last4[k] : null; });
          return r;
        });
        const ranks = {};
        Object.keys(MX_STATS).forEach(k => {
          const have = rows.filter(r => isNum(r[k]) && (MX_STATS[k].idx || r.n > 0));
          const tough = !!MX_STATS[k].tough;
          // rank 1 = toughest: allows the least (or, for sacks / INTs, makes the most)
          have.sort((a, b) => tough ? b[k] - a[k] : a[k] - b[k]);
          ranks[k] = { n: have.length, by: new Map() };
          have.forEach((r, i) => {
            // ties share the better rank
            const prev = i > 0 ? have[i - 1] : null;
            const rk = prev && Math.abs(prev[k] - r[k]) < 1e-9 ? ranks[k].by.get(prev.abbr) : i + 1;
            ranks[k].by.set(r.abbr, rk);
          });
        });
        return { rows, ranks };
      });
    }
    // The offense's main man at a position lately (most carries / targets / attempts over its last 3 games), skipping players ruled out.
    function mxLeadPlayer(team, pos, O) {
      const games = (DATA.byTeam.get(team) || []).filter(g => g.ord < O).slice(-3);
      const tally = new Map();
      games.forEach(g => (g.sides[team]?.lines || []).forEach(L => {
        if (posOf(L.id) !== pos) return;
        const v = pos === 'QB' ? L.att : pos === 'RB' ? L.car + L.tgt : L.tgt;
        if (v > 0) tally.set(L.id, (tally.get(L.id) || 0) + v);
      }));
      const out = (id) => { try { return isOutStatus(designation(id, team)); } catch (e) { return false; } };
      const best = [...tally.entries()].filter(([id]) => !out(id)).sort((a, b) => b[1] - a[1])[0];
      return best ? playerName(best[0]) : '';
    }

    // ---------------------------------------------------------------- controls
    function setMatrixScope(s) { state.matrix.scope = s; Persist.schedule(); renderMatrix(); }
    function setMatrixView(v) {
      if (!MX_VIEWS[v]) return;
      state.matrix.view = v;
      if (!MX_VIEWS[v].cols.concat(MX_VIEWS[v].extra || [], ['abbr', 'opp', 'n']).includes(state.matrix.sort?.col)) state.matrix.sort = { col: MX_VIEWS[v].sort, dir: 'desc' };
      Persist.schedule(); renderMatrix();
    }
    function sortMatrix(col) {
      const s = state.matrix.sort || {};
      state.matrix.sort = { col, dir: s.col === col && s.dir === 'desc' ? 'asc' : 'desc' };
      Persist.schedule(); renderMatrix();
    }
    function toggleMatrixTeam(abbr) { state.matrix.open = state.matrix.open === abbr ? '' : abbr; renderMatrix(); }

    // ---------------------------------------------------------------- rendering
    function mxFmt(k, v) {
      const m = MX_STATS[k];
      if (!isNum(v)) return '—';
      return m.pct ? `${v.toFixed(m.d)}%` : v.toFixed(m.d);
    }
    function mxCell(k, r, R, extraCls = '') {
      const v = r[k], m = MX_STATS[k];
      if (!isNum(v) || (!m.idx && !r.n)) return `<td class="px-2 py-1.5 font-mono text-gray-600 ${extraCls}">—</td>`;
      const rk = R.ranks[k]?.by.get(r.abbr), N = R.ranks[k]?.n || 32;
      let cls = 'text-gray-300';
      if (m.idx) {
        const soft = m.tough ? v <= 95 : v >= 105, tough = m.tough ? v >= 105 : v <= 95;
        cls = soft ? 'text-emerald-400' : tough ? 'text-rose-400' : 'text-gray-300';
      } else if (rk) cls = rk > N - 8 ? 'text-emerald-400' : rk <= 8 ? 'text-rose-400' : 'text-gray-300';
      const rkTxt = rk ? `<span class="ml-1 text-[9px] text-gray-500">${rk}</span>` : '';
      const tip = rk ? ` title="${escapeHtml(`${m.label}: ${mxFmt(k, v)} — ${ordinal(rk)} of ${N} (1 = toughest)`)}"` : '';
      return `<td class="px-2 py-1.5 font-mono whitespace-nowrap ${cls} ${extraCls}"${tip}>${mxFmt(k, v)}${rkTxt}</td>`;
    }
    function mxTrendCell(k, r) {
      const s = r[k], l = r.l4?.[k];
      if (!isNum(s) || !isNum(l) || !r.n) return '<td class="px-2 py-1.5 font-mono text-gray-600">—</td>';
      const d = l - s, m = MX_STATS[k], big = Math.abs(d) >= (MX_TREND_STEP[k] || Math.max(0.05 * Math.abs(s), 1));
      const softer = m.tough ? d < 0 : d > 0;
      const cls = !big ? 'text-gray-400' : softer ? 'text-emerald-400' : 'text-rose-400';
      const arrow = !big ? '·' : d > 0 ? '▲' : '▼';
      return `<td class="px-2 py-1.5 font-mono whitespace-nowrap" title="${escapeHtml(`${m.label}: last 4 ${mxFmt(k, l)} vs season ${mxFmt(k, s)}`)}"><span class="text-gray-200">${mxFmt(k, l)}</span> <span class="${cls} text-[10px]">${arrow} ${fmtSigned(d, m.d)}</span></td>`;
    }
    function ordinal(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`; }
    function mxGameLog(abbr, A) {
      if (!A.lines.length) return '<div class="text-[11px] text-gray-500 p-2">No games yet this season.</div>';
      const rows = A.lines.slice().reverse().map(l => {
        const g = l.g, me = g.sides[abbr], o = g.sides[me.opp];
        const won = (+me.pts || 0) > (+o.pts || 0), tie = (+me.pts || 0) === (+o.pts || 0);
        const topR = o.lines.filter(L => L.car > 0).sort((a, b) => b.rYd - a.rYd)[0], topC = o.lines.filter(L => L.rec > 0).sort((a, b) => b.reYd - a.reYd)[0];
        const who = (L, kind) => !L ? '—' : kind === 'r' ? `${escapeHtml(playerName(L.id))} ${L.car}-${L.rYd}${L.rTd ? `, ${L.rTd} TD` : ''}` : `${escapeHtml(playerName(L.id))} ${L.rec}-${L.reYd}${L.reTd ? `, ${L.reTd} TD` : ''}`;
        return `<tr class="hover:bg-[#0D1320]">
          <td class="px-2 py-1 font-mono text-gray-400 whitespace-nowrap">${escapeHtml(weekLabel(g.wk, true))}</td>
          <td class="px-2 py-1 whitespace-nowrap">${me.isHome ? 'vs' : '@'} ${teamDot(me.opp)} ${me.opp}</td>
          <td class="px-2 py-1 font-mono whitespace-nowrap ${tie ? 'text-gray-300' : won ? 'text-emerald-300' : 'text-rose-300'}">${tie ? 'T' : won ? 'W' : 'L'} ${me.pts ?? '–'}–${o.pts ?? '–'}</td>
          <td class="px-2 py-1 font-mono">${l.pYd}</td><td class="px-2 py-1 font-mono whitespace-nowrap">${l.rYd} <span class="text-gray-500">(${l.car})</span></td>
          <td class="px-2 py-1 font-mono ${l.rTd >= 2 ? 'text-emerald-300 font-bold' : ''}">${l.rTd}</td><td class="px-2 py-1 font-mono">${l.pTd}</td>
          <td class="px-2 py-1 font-mono">${l.sk}</td><td class="px-2 py-1 font-mono">${l.int}</td>
          <td class="px-2 py-1 whitespace-nowrap text-gray-300">${who(topR, 'r')}</td><td class="px-2 py-1 whitespace-nowrap text-gray-300">${who(topC, 'c')}</td>
        </tr>`;
      }).join('');
      const T = A.season.totals || {};
      return `<div class="p-2 space-y-1.5">
        <div class="text-[11px] text-gray-400">${escapeHtml(TEAM[abbr]?.name || abbr)} defense, game by game (newest first): <strong class="text-gray-200">${T.rTd || 0} rushing TDs</strong> and ${T.pTd || 0} passing TDs allowed in ${A.n} game${A.n === 1 ? '' : 's'}.</div>
        <div class="overflow-x-auto rounded-lg border border-[#1B253A]"><table class="w-full text-left text-[11px] tabular-nums">
          <thead class="bg-[#07090F] text-[9px] uppercase tracking-wider text-gray-500"><tr><th class="px-2 py-1.5">Wk</th><th class="px-2 py-1.5">Opp</th><th class="px-2 py-1.5">Result</th><th class="px-2 py-1.5">Pass Yds</th><th class="px-2 py-1.5">Rush Yds (car)</th><th class="px-2 py-1.5">Rush TD</th><th class="px-2 py-1.5">Pass TD</th><th class="px-2 py-1.5">Sacks</th><th class="px-2 py-1.5">INT</th><th class="px-2 py-1.5">Top rusher vs them</th><th class="px-2 py-1.5">Top receiver vs them</th></tr></thead>
          <tbody class="divide-y divide-[#1B253A]/60">${rows}</tbody></table></div></div>`;
    }
    // This week's softest spots: for each category, the softest defense on the slate and who gets to attack it.
    const MX_SPOTS = [
      { k: 'rYd', title: 'Run defense', unit: 'rush yds/G', pos: 'RB' }, { k: 'rTd', title: 'Rushing TDs', unit: 'rush TDs/G', pos: 'RB' },
      { k: 'pYd', title: 'Pass defense', unit: 'pass yds/G', pos: 'QB' }, { k: 'wrReYd', title: 'vs WRs', unit: 'WR yds/G', pos: 'WR' },
      { k: 'teReYd', title: 'vs TEs', unit: 'TE yds/G', pos: 'TE' }, { k: 'rbRec', title: 'RB catches', unit: 'RB catches/G', pos: 'RB' }
    ];
    function mxSpotlight(R, O) {
      const el = document.getElementById('matrix-spotlight');
      if (!el) return;
      const slate = state.slate.weekKey === state.viewWeek ? state.slate.games : [];
      if (!slate.length) { el.innerHTML = ''; el.classList.add('hidden'); return; }
      const onSlate = new Set(slateTeams());
      const cards = MX_SPOTS.map(sp => {
        const best = R.rows.filter(r => onSlate.has(r.abbr) && r.n > 0 && isNum(r[sp.k])).sort((a, b) => b[sp.k] - a[sp.k])[0];
        if (!best) return '';
        const g = gameForTeam(best.abbr), opp = g ? (g.home === best.abbr ? g.away : g.home) : '';
        const lead = opp ? mxLeadPlayer(opp, sp.pos, O) : '';
        const rk = R.ranks[sp.k]?.by.get(best.abbr), N = R.ranks[sp.k]?.n || 32;
        return `<button type="button" onclick="toggleMatrixTeam('${best.abbr}')" class="text-left rounded-xl border border-[#1B253A] bg-[#07090F] hover:border-emerald-500/40 px-3 py-2 transition min-w-0">
          <div class="text-[10px] font-semibold text-gray-500">${sp.title}</div>
          <div class="text-xs text-gray-100 mt-0.5"><span class="font-bold">${teamDot(best.abbr)} ${best.abbr}</span> allow <span class="font-mono font-bold text-emerald-400">${mxFmt(sp.k, best[sp.k])}</span> <span class="text-gray-500">${sp.unit}${rk ? ` · ${ordinal(rk)}/${N}` : ''}</span></div>
          <div class="text-[11px] text-gray-400 mt-0.5">${opp ? `${teamDot(opp)} ${opp} attack them${lead ? `: ${escapeHtml(lead)}` : ''}` : ''}</div>
        </button>`;
      }).filter(Boolean);
      el.classList.toggle('hidden', !cards.length);
      el.innerHTML = cards.length ? `<div class="text-[11px] font-semibold text-gray-400 mb-1.5">This week's softest spots</div><div class="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-2">${cards.join('')}</div>` : '';
    }
    function renderMatrix() {
      const head = document.getElementById('matrix-head'), body = document.getElementById('matrix-body');
      if (!head || !body) return;
      const view = MX_VIEWS[state.matrix.view] ? state.matrix.view : 'pergame', V = MX_VIEWS[view];
      const btn = (on) => on ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-500 text-[#07090F] transition' : 'px-2.5 py-1 rounded-lg text-[11px] font-semibold text-gray-400 hover:text-white transition';
      ['slate', 'all'].forEach(s => { const b = document.getElementById(`mscope-${s}`); if (b) { b.className = btn(state.matrix.scope === s); b.setAttribute('aria-pressed', String(state.matrix.scope === s)); } });
      Object.keys(MX_VIEWS).forEach(v => { const b = document.getElementById(`mview-${v}`); if (b) { b.className = btn(view === v); b.setAttribute('aria-pressed', String(view === v)); } });
      const blurb = document.getElementById('matrix-blurb'), foot = document.getElementById('matrix-foot');
      if (blurb) blurb.textContent = V.blurb;
      if (foot) foot.textContent = V.foot;
      ensureIndex();
      if (!DATA.games.length) { head.innerHTML = ''; body.innerHTML = `<tr><td class="p-4 text-xs text-gray-500">Season box scores are still loading…</td></tr>`; mxSpotlight({ rows: [], ranks: {} }, 0); return; }
      const O = ordOfWeekKey(state.viewWeek) || 999999, season = parseWeekKey(state.viewWeek)?.season || null;
      const R = matrixTable(O, season);
      mxSpotlight(R, O);
      const scopeTeams = new Set(state.matrix.scope === 'slate' && state.slate.games.length ? slateTeams() : TEAM_ABBRS);
      const rows = R.rows.filter(r => scopeTeams.has(r.abbr)).map(r => { const g = gameForTeam(r.abbr); return { ...r, opp: g ? (g.home === r.abbr ? g.away : g.home) : '' }; });
      const cols = [...V.cols, ...(V.extra || [])];
      const s = state.matrix.sort && (cols.includes(state.matrix.sort.col) || ['abbr', 'opp', 'n'].includes(state.matrix.sort.col)) ? state.matrix.sort : { col: V.sort, dir: 'desc' };
      const val = (r, k) => (V.trend && r.l4 && k in r.l4 ? r.l4[k] : r[k]);
      const dir = s.dir === 'asc' ? 1 : -1;
      rows.sort((a, b) => { const x = val(a, s.col), y = val(b, s.col); return typeof x === 'string' || typeof y === 'string' ? dir * String(x || '').localeCompare(String(y || '')) : dir * ((isNum(x) ? x : -1e9) - (isNum(y) ? y : -1e9)) || a.abbr.localeCompare(b.abbr); });
      const stickyTh = 'sticky left-0 z-10 bg-[#07090F]', sticky = 'sticky left-0 z-10 bg-[#0D1320]';
      const th = (k, l, cls = '') => `<th class="px-2 py-2 font-semibold whitespace-nowrap cursor-pointer hover:text-white ${cls}" onclick="sortMatrix('${k}')" aria-sort="${s.col === k ? (s.dir === 'desc' ? 'descending' : 'ascending') : 'none'}">${l}${s.col === k ? (s.dir === 'desc' ? ' ▾' : ' ▴') : ''}</th>`;
      const groupRow = V.groups ? `<tr><th class="${stickyTh}"></th><th></th><th></th>${V.groups.map(([gname, span]) => `<th colspan="${span}" class="px-2 pt-2 pb-0 text-center text-[10px] font-bold text-gray-400 border-b border-[#1B253A]">${gname}</th>`).join('')}</tr>` : '';
      head.innerHTML = `${groupRow}<tr>${th('abbr', 'Defense', stickyTh)}${th('opp', 'Faces')}${th('n', 'G')}${cols.map(k => th(k, MX_STATS[k].label)).join('')}</tr>`;
      const nCols = 3 + cols.length;
      body.innerHTML = rows.map(r => {
        const open = state.matrix.open === r.abbr;
        const cells = cols.map(k => V.trend ? mxTrendCell(k, r) : mxCell(k, r, R)).join('');
        const main = `<tr class="hover:bg-[#0D1320] ${open ? 'bg-[#0D1320]' : ''}">
          <td class="px-2 py-1.5 font-bold text-white whitespace-nowrap ${sticky}"><button type="button" onclick="toggleMatrixTeam('${r.abbr}')" aria-expanded="${open}" title="Game log" class="inline-flex items-center gap-1.5 hover:text-cyan-300"><span class="text-[9px] text-gray-500 w-2">${open ? '▾' : '▸'}</span>${teamDot(r.abbr)} ${r.abbr}</button></td>
          <td class="px-2 py-1.5 font-mono text-gray-400 whitespace-nowrap">${r.opp ? `vs ${r.opp}` : '—'}</td><td class="px-2 py-1.5 font-mono">${r.n}</td>${cells}</tr>`;
        return open ? `${main}<tr><td colspan="${nCols}" class="p-0 bg-[#07090F]">${mxGameLog(r.abbr, r.A)}</td></tr>` : main;
      }).join('') || `<tr><td colspan="${nCols}" class="p-4 text-xs text-gray-500">No defenses to show.</td></tr>`;
    }

    // ---- Position badge and matchup highlight on the prop cards (v2.1.7) ------------------------------------------
    // Which matrix column answers "how does this defense do against this position, in this stat". Ranks: 1 = toughest.
    const MX_MATCH = {
      QB: { pass_yds: 'qbPYd', pass_att: 'qbPYd', pass_cmp: 'qbPYd', pass_rush_yds: 'qbPYd', pass_td: 'qbPTd', pass_int: 'int', rush_yds: 'qbRYd', rush_att: 'qbRYd', atd: 'qbRTd' },
      RB: { rush_yds: 'rbRYd', rush_att: 'rbRYd', rush_rec_yds: 'rbRYd', rec: 'rbRec', rec_yds: 'rbReYd', atd: 'rbRTd' },
      WR: { rec: 'wrRec', rec_yds: 'wrReYd', rush_rec_yds: 'wrReYd', atd: 'wrReTd' },
      TE: { rec: 'teRec', rec_yds: 'teReYd', rush_rec_yds: 'teReYd', atd: 'teReTd' }
    };
    function posBadgeHtml(ev) {
      const p = String(ev?.pos || '').toUpperCase();
      return p ? `<span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-200 border border-sky-500/30" title="Position">${escapeHtml(p)}</span>` : '';
    }
    function matchupBadgeHtml(ev) {
      if (!ev?.opp || !ev.weekKey) return '';
      let R;
      try { R = matrixTable(ordOfWeekKey(ev.weekKey) || 999999, parseWeekKey(ev.weekKey)?.season || null); } catch (e) { return ''; }
      const chip = (good, txt, tip) => `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded border ${good ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' : 'bg-rose-500/15 text-rose-300 border-rose-500/35'}" title="${escapeHtml(tip)}">${escapeHtml(txt)}</span>`;
      const pos = String(ev.pos || '').toUpperCase();
      const key = MX_MATCH[pos]?.[ev.market];
      const rk = key ? R.ranks[key]?.by.get(ev.opp) : null, n = key ? R.ranks[key]?.n : 0;
      // pass_int: "tough" = makes the most INTs, which is good for an INT Over; flip the colors for that market.
      const flip = ev.market === 'pass_int';
      if (isNum(rk) && n >= 20) {
        const what = `${MX_STATS[key].label.toLowerCase()} to ${pos}s`;
        if (rk > n - 8) return chip(!flip, `Soft vs ${pos} #${rk}`, `${ev.opp} rank ${rk} of ${n} in ${what} (${n} = allows the most)`);
        if (rk <= 8) return chip(flip, `Tough vs ${pos} #${rk}`, `${ev.opp} rank ${rk} of ${n} in ${what} (1 = allows the least)`);
      }
      const pr = R.ranks.pts?.by.get(ev.opp), pn = R.ranks.pts?.n || 0;
      if (isNum(pr) && pn >= 20 && pr > pn - 6) return chip(true, `Bad defense #${pr}`, `${ev.opp} allow the ${pr === pn ? 'most' : ordinal(pn + 1 - pr) + ' most'} points per game`);
      if (isNum(pr) && pn >= 20 && pr <= 6) return chip(false, `Elite defense #${pr}`, `${ev.opp} allow the ${pr === 1 ? 'fewest' : ordinal(pr) + ' fewest'} points per game`);
      return '';
    }
