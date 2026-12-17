    // =========================================================================
    // 9. UI — TAB 4 (PARLAY LAB & ALT LADDER) + ORDER SLIP & PAPER TRACKING
    // =========================================================================
    function simLegFromEval(ev, l) {
      return { win: ev.hitProb, push: ev.pushProb || 0, mult: +l.mult || 1, side: l.side, player: l.player, athleteId: ev.athleteId ?? l.athleteId, team: l.team, opp: l.opp, date: l.date || ev.date, market: l.market, line: l.line };
    }

    function renderParlays() {
      const pool = getBoardScopeProps().map(p => evaluateQuantProp(p))
        .filter(ev => passesFilters(ev) && ['A', 'A+', 'A++'].includes(ev.grade) && isNum(ev.evPct) && isNum(ev.hitProb));
      const pickDistinct = (arr) => {
        const used = new Set(), out = [];
        for (const e of arr) { const k = e.gameKey; if (used.has(k)) continue; used.add(k); out.push(e); if (out.length === 3) break; }
        return out;
      };
      const builds = [
        { title: 'Build 1: Zero-Jumper Glass Core', sub: 'Highest Cold-Night Insulation (REB / P+R / R+A), one leg per game', legs: pickDistinct(pool.filter(p => ['REB', 'P+R', 'R+A'].includes(p.market)).sort((a, b) => b.insul - a.insul)), tag: 'Glass & Pace', badge: 'IRONCLAD FLOOR' },
        { title: 'Build 2: Role / Usage Spikes', sub: 'L7 usage (NBA.com) or shot volume (ESPN) up vs season', legs: pickDistinct(pool.filter(p => p.isUsgSpike).sort((a, b) => b.evPct - a.evPct)), tag: 'L7 Usage Spike', badge: 'MARKET LAG' },
        { title: 'Build 3: Peak EV Trio', sub: 'Highest single-leg EV at your book prices', legs: pickDistinct([...pool].sort((a, b) => b.evPct - a.evPct)), tag: 'Ironclad Core', badge: 'MAX EV' }
      ];
      document.getElementById('parlays-grid').innerHTML = builds.map(b => {
        if (b.legs.length < 3) {
          return `<div class="panel-glass rounded-2xl p-4 flex flex-col gap-2">
            <span class="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-gray-800 text-gray-400 w-fit">${b.badge}</span>
            <h3 class="text-sm font-bold text-white">${b.title}</h3><p class="text-[11px] text-gray-400">${b.sub}</p>
            <p class="text-xs text-gray-500 pt-2">Needs 3 qualifying props from different games (grade A or better, priced, passing your filters). Currently ${b.legs.length}. Add props from today's projection sheet.</p></div>`;
        }
        const mult = b.legs.reduce((a, l) => a * l.mult, 1);
        const sim = simulateParlay(b.legs.map(l => simLegFromEval(l, l)));
        const ev = (sim.expectedReturn - 1) * 100;
        const ids = b.legs.map(l => l.id);
        return `<div class="panel-glass rounded-2xl p-4 flex flex-col justify-between gap-3 tabular-nums">
            <div>
              <div class="flex items-center justify-between gap-2">
                <span class="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">${b.badge}</span>
                <span class="text-sm font-mono font-extrabold text-cyan-400">${mult.toFixed(2)}x</span>
              </div>
              <h3 class="text-sm font-bold text-white mt-2">${b.title}</h3>
              <p class="text-[11px] text-gray-400">${b.sub}</p>
              <div class="mt-3 space-y-2">${b.legs.map(l => `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-2 flex items-center justify-between">
                  <div><div class="text-xs font-bold text-white">${goldNameHtml(l.player, { team: l.team })} <span class="text-[10px] font-mono text-gray-500">${l.team}</span></div><div class="text-[11px] font-mono text-cyan-400">${fmtLine(l.side, l.line, l.market)}</div></div>
                  <div class="text-right font-mono text-[11px]"><div class="text-emerald-400 font-bold">${(l.hitProb * 100).toFixed(0)}% win</div><div class="text-gray-400">${l.mult.toFixed(2)}x</div></div>
                </div>`).join('')}</div>
            </div>
            <div class="pt-2 border-t border-[#1B253A] space-y-2">
              <div class="flex justify-between text-[11px] font-mono"><span class="text-gray-400">Model win: <strong class="text-white">${(sim.pAllWin * 100).toFixed(1)}%</strong></span><span class="${ev >= 0 ? 'text-emerald-400' : 'text-rose-400'} font-bold">${ev >= 0 ? '+' : ''}${ev.toFixed(1)}% EV</span></div>
              <button onclick='loadParlayToSlip(${JSON.stringify(ids)}, "${b.tag}")' class="w-full py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-[#07090F] text-xs font-extrabold transition">Load into Order Slip</button>
            </div></div>`;
      }).join('');
      const sel = document.getElementById('ladder-prop-select');
      const prev = sel.value;
      const scope = getBoardScopeProps();
      sel.innerHTML = scope.length ? scope.map(p => `<option value="${p.id}">${escapeHtml(p.player)} — ${fmtLine(p.side, p.line, p.market)}</option>`).join('') : '<option value="">No props on the board yet</option>';
      if (prev && scope.some(p => p.id === prev)) sel.value = prev;
      renderStandaloneLadder();
    }

    function renderStandaloneLadder() {
      const grid = document.getElementById('standalone-ladder-grid');
      const id = document.getElementById('ladder-prop-select').value;
      const p = getAllProps().find(x => x.id === id);
      if (!p) { grid.innerHTML = '<div class="col-span-full text-xs text-gray-500">Add a prop to the board to build its alt ladder.</div>'; return; }
      const ev = evaluateQuantProp(p);
      if (!ev.dist) { grid.innerHTML = `<div class="col-span-full text-xs text-gray-500">${ev.dataStatus === 'loading' ? 'Loading game log…' : 'No model data for this prop.'}</div>`; return; }
      grid.innerHTML = ladderHtml(ev, 'sa');
    }

    function loadParlayToSlip(ids, tag) {
      const all = getAllProps();
      state.slip = ids.map(id => {
        const p = all.find(x => x.id === id);
        return p ? { propId: p.id, player: p.player, team: p.team, opp: p.opp, gameId: p.gameId, date: p.date, side: p.side, market: p.market, line: p.line, mult: p.mult } : null;
      }).filter(Boolean);
      if (tag) document.getElementById('slip-tag').value = tag;
      renderSlip(); renderBoard();
      showToast('Loaded 3-leg parlay into the Order Slip.');
    }

    function toggleSlipProp(propId) {
      const idx = state.slip.findIndex(s => s.propId === propId);
      if (idx >= 0) state.slip.splice(idx, 1);
      else {
        const p = getAllProps().find(x => x.id === propId);
        if (p) state.slip.push({ propId: p.id, player: p.player, team: p.team, opp: p.opp, gameId: p.gameId, date: p.date, side: p.side, market: p.market, line: p.line, mult: p.mult });
      }
      renderSlip(); renderBoard();
    }
    function updateSlipLeg(i, field, val) {
      if (!state.slip[i]) return;
      if (field === 'mult') state.slip[i].mult = parseFloat(val) || '';
      else if (field === 'line') state.slip[i].line = parseFloat(val) || 0;
      else state.slip[i][field] = val;
      updateSlipMath(); renderSlipAudit();
    }
    function removeSlipLeg(i) { state.slip.splice(i, 1); renderSlip(); renderBoard(); }
    function clearSlip() { state.slip = []; renderSlip(); renderBoard(); }
    function addStake(v) { const el = document.getElementById('slip-stake'); el.value = (parseFloat(el.value) || 0) + v; updateSlipMath(); }
    function updateBankroll(v) { state.bankroll = Math.max(10, parseFloat(v) || 250); Persist.schedule(); renderBoard(); }

    function computeSlipEvaluation() {
      const all = getAllProps();
      const rows = state.slip.map(l => {
        const base = all.find(x => x.id === l.propId);
        return { l, ev: base ? evaluateQuantProp(base, l.line, l.mult, l.side) : null };
      });
      const priced = rows.length > 0 && rows.every(r => +r.l.mult > 1);
      const modeled = rows.length > 0 && rows.every(r => r.ev && isNum(r.ev.hitProb));
      const simLegs = priced && modeled ? rows.map(r => simLegFromEval(r.ev, r.l)) : [];
      const sim = simLegs.length ? simulateParlay(simLegs) : null;
      const totalMult = rows.reduce((a, r) => a * (+r.l.mult > 1 ? +r.l.mult : 1), 1);
      return { rows, sim, simLegs, priced, modeled, totalMult };
    }

    function updateSlipMath() {
      const stake = Math.max(0, parseFloat(document.getElementById('slip-stake').value) || 0);
      const set = (id, txt, cls) => { const el = document.getElementById(id); el.textContent = txt; if (cls) el.className = cls; };
      const note = document.getElementById('slip-corr-note');
      if (!state.slip.length) {
        set('slip-mult', '0.00x'); set('slip-payout', '$0.00'); set('slip-imp-prob', '0.0%'); set('slip-mod-prob', '—'); set('slip-ev', '—', 'text-[11px] font-mono font-bold text-gray-400');
        if (note) note.textContent = '';
        return;
      }
      const { sim, simLegs, priced, totalMult } = computeSlipEvaluation();
      set('slip-mult', `${totalMult.toFixed(2)}x`);
      set('slip-payout', `$${(stake * totalMult).toFixed(2)}`);
      set('slip-imp-prob', priced ? `${(100 / totalMult).toFixed(1)}%` : '—');
      if (!sim) {
        set('slip-mod-prob', '—'); set('slip-ev', '—', 'text-[11px] font-mono font-bold text-gray-400');
        if (note) note.textContent = priced ? 'Waiting for model data on every leg…' : 'Enter a book multiplier on every leg to compute EV.';
        return;
      }
      const ev = (sim.expectedReturn - 1) * 100;
      set('slip-mod-prob', `${(sim.pAllWin * 100).toFixed(1)}%`);
      set('slip-ev', `${ev >= 0 ? '+' : ''}${ev.toFixed(1)}%`, `text-[11px] font-mono font-bold ${ev >= 0 ? 'text-emerald-400' : 'text-rose-400'}`);
      if (note) note.textContent = sim.correlated
        ? `Same-game legs detected: correlation-adjusted win ${(sim.pAllWin * 100).toFixed(1)}% vs ${(sim.indepWin * 100).toFixed(1)}% if independent (${sim.draws.toLocaleString()} simulations). ${corrNoteFor(simLegs)}`.trim()
        : 'Legs are in different games — treated as independent.';
    }

    function renderSlip() {
      document.getElementById('slip-count').textContent = state.slip.length;
      document.getElementById('mobile-slip-count').textContent = state.slip.length;
      const box = document.getElementById('slip-legs-list');
      if (!state.slip.length) {
        box.innerHTML = `<div class="bg-[#07090F] border border-dashed border-[#1B253A] rounded-xl p-5 text-center text-xs text-gray-500">Order Slip is empty. Add props from the board, a projection sheet, or the Parlay Lab.</div>`;
      } else {
        box.innerHTML = state.slip.map((l, i) => `
          <div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-2.5 space-y-2 tabular-nums">
            <div class="flex items-center justify-between gap-2">
              <div class="text-xs font-bold text-white truncate">${goldNameHtml(l.player, { team: l.team })} <span class="text-[10px] font-mono text-gray-400">${escapeHtml(l.team)} vs ${escapeHtml(l.opp)}</span> ${injLegBadge(l)}</div>
              <button onclick="removeSlipLeg(${i})" class="text-gray-500 hover:text-rose-400 text-sm">&times;</button>
            </div>
            <div class="grid grid-cols-12 gap-1.5">
              <select onchange="updateSlipLeg(${i}, 'side', this.value)" class="col-span-3 bg-[#0D1320] border border-[#1B253A] rounded-lg px-1 py-1 text-[11px] text-gray-200"><option ${l.side === 'Over' ? 'selected' : ''}>Over</option><option ${l.side === 'Under' ? 'selected' : ''}>Under</option></select>
              <input type="number" step="0.5" value="${l.line}" oninput="updateSlipLeg(${i}, 'line', this.value)" class="col-span-3 bg-[#0D1320] border border-[#1B253A] rounded-lg px-1.5 py-1 text-[11px] font-mono text-cyan-300" />
              <div class="col-span-2 bg-[#0D1320] border border-[#1B253A] rounded-lg flex items-center justify-center text-[10px] font-mono text-gray-400">${escapeHtml(l.market)}</div>
              <div class="col-span-4 relative">
                <input type="number" step="0.01" value="${l.mult}" placeholder="book x" oninput="updateSlipLeg(${i}, 'mult', this.value)" class="w-full bg-[#0D1320] border ${+l.mult > 1 ? 'border-[#1B253A]' : 'border-amber-500/60'} rounded-lg pl-2 pr-4 py-1 text-[11px] font-mono font-bold text-white" />
                <span class="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] font-mono text-gray-500">x</span>
              </div>
            </div>
          </div>`).join('');
      }
      updateSlipMath();
      renderSlipAudit();
    }

    function renderSlipAudit() {
      const rowsEl = document.getElementById('slip-audit-rows');
      const badge = document.getElementById('slip-status-badge');
      if (!state.slip.length) {
        badge.textContent = 'EMPTY';
        badge.className = 'text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-gray-800 text-gray-400';
        rowsEl.innerHTML = `<p class="text-[11px] text-gray-500">Add legs to run the live bust-risk &amp; same-game correlation audit.</p>`;
        return;
      }
      const { rows } = computeSlipEvaluation();
      const keyCounts = {};
      rows.forEach(r => { const k = r.ev ? r.ev.gameKey : legGameKey(r.l); keyCounts[k] = (keyCounts[k] || 0) + 1; });
      const audited = rows.map(({ l, ev }) => {
        const fList = ev ? [...ev.flags] : [{ label: 'Prop removed from board' }];
        let ins = ev && isNum(ev.insul) ? ev.insul : 50;
        if (keyCounts[ev ? ev.gameKey : legGameKey(l)] > 1) { fList.push({ label: 'Same-game (correlated)' }); ins -= 8; }
        let verdict = 'LOCK', cls = 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
        if (ins < 50) { verdict = 'TAKE OFF'; cls = 'bg-rose-500/15 text-rose-300 border-rose-500/30'; }
        else if (ins < 72) { verdict = 'ALT FLOOR'; cls = 'bg-amber-500/15 text-amber-300 border-amber-500/30'; }
        const evTxt = ev && isNum(ev.hitProb) ? `${fmtPct(ev.hitProb, 0)} win${ev.altNote || ev.tailNote ? ' (tail-checked)' : ''}${isNum(ev.evPct) ? ` · ${fmtSigned(ev.evPct, 1, '%')} EV` : ''}` : '';
        return { player: l.player, ins, fList, verdict, cls, evTxt };
      }).sort((a, b) => a.ins - b.ins);
      const minIns = audited[0].ins;
      badge.textContent = minIns < 50 ? 'HIGH BUST RISK' : minIns < 72 ? 'ALT CAUTION' : 'IRONCLAD';
      badge.className = `text-[9px] font-mono font-bold px-2 py-0.5 rounded border ${minIns < 50 ? 'bg-rose-500/15 text-rose-300 border-rose-500/30' : minIns < 72 ? 'bg-amber-500/15 text-amber-300 border-amber-500/30' : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'}`;
      rowsEl.innerHTML = audited.map(a => `<div class="bg-[#0D1320] border border-[#1B253A] rounded-lg p-2 space-y-0.5">
          <div class="flex items-center justify-between gap-2"><span class="text-[11px] font-semibold text-gray-200 truncate">${escapeHtml(a.player)} <span class="font-mono text-[10px] text-gray-500">(${a.ins}/100)</span></span><span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0 ${a.cls}">${a.verdict}</span></div>
          ${a.evTxt ? `<div class="text-[10px] font-mono text-cyan-300">${a.evTxt}</div>` : ''}
          <div class="text-[10px] text-gray-400 truncate">${a.fList.length ? a.fList.map(f => escapeHtml(f.label)).join(' • ') : 'Zero red flags — clean floor.'}</div>
        </div>`).join('');
    }

    // Snapshot everything the model believed at the moment of tracking (this is what the Report Card grades).
    function trackHypotheticalSlip() {
      if (!state.slip.length) { showToast('Add at least 1 leg first.'); return; }
      const missing = state.slip.find(l => !(+l.mult > 1));
      if (missing) { showToast(`Enter the book multiplier for ${missing.player} first.`); return; }
      const stake = Math.max(1, parseFloat(document.getElementById('slip-stake').value) || 10);
      const { rows, sim, totalMult } = computeSlipEvaluation();
      const keyCounts = {};
      rows.forEach(r => { const k = r.ev ? r.ev.gameKey : legGameKey(r.l); keyCounts[k] = (keyCounts[k] || 0) + 1; });
      const book = document.getElementById('slip-book').value;
      const legs = rows.map(({ l, ev }) => {
        const flags = ev ? ev.flags.map(f => f.code) : [];
        if (keyCounts[ev ? ev.gameKey : legGameKey(l)] > 1) flags.push('SGP');
        return {
          player: l.player, team: l.team, opp: l.opp, gameId: l.gameId || '', eventId: ev?.game?.eventId || ev?.eventId || '', sport: 'NBA',
          market: l.market, side: l.side, line: +l.line, mult: +l.mult, book,
          grade: ev?.grade ?? '—', insulation: ev?.insul ?? null, usgSpike: !!ev?.isUsgSpike, flags,
          modelProb: ev && isNum(ev.hitProb) ? +ev.hitProb.toFixed(4) : null, pushProb: ev ? +(ev.pushProb || 0).toFixed(4) : 0,
          impliedProb: +(1 / +l.mult).toFixed(4), evPct: ev?.evPct ?? null, proj: ev?.proj ?? null, sd: ev?.stdDev ?? null,
          dataSource: ev?.dataSource || 'none', nGames: ev?.nGames || 0, hitL10: ev?.hitL10 ? fmtHit(ev.hitL10) : '',
          modelVersion: MODEL_VERSION, tipISO: ev?.game?.tipISO || '', propDate: l.date || '',
          actualStat: '', status: 'Pending', missReason: ''
        };
      });
      const now = new Date();
      const dates = [...new Set(state.slip.map(l => l.date).filter(Boolean))];
      const slipObj = {
        id: uid('paper'), isSample: false, createdAt: now.toISOString(),
        gameDate: dates.length === 1 ? dates[0] : localDateKey(now),
        displayDate: now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        book, strategyTag: document.getElementById('slip-tag').value, note: document.getElementById('slip-note').value.trim(),
        stake, status: 'Pending', legs, modelVersion: MODEL_VERSION, totalMult: +totalMult.toFixed(3),
        parlayModelProb: sim ? +sim.pAllWin.toFixed(4) : null, parlayIndepProb: sim ? +sim.indepWin.toFixed(4) : null,
        parlayEvPct: sim ? +((sim.expectedReturn - 1) * 100).toFixed(1) : null
      };
      state.trackedSlips.unshift(slipObj);
      saveDoc('slips', slipObj.id, slipObj);
      ledgerSafe(() => ledgerDecideSlip(slipObj, rows));   // forward ledger: one frozen decision per leg
      state.slip = [];
      document.getElementById('slip-note').value = '';
      renderSlip(); renderBoard(); renderHistory();
      syncEspnPaperHistory(false);
      showToast(`Paper slip tracked (${legs.length} leg${legs.length > 1 ? 's' : ''}) with model snapshot.`, () => switchTab('history'));
    }
