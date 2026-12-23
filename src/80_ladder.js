    // =========================================================================
    // DAILY LADDER — two slips a day built from the safest legs on the slate,
    // each aiming to double the stake (~2x). Win → roll the whole amount into
    // tomorrow's rung; miss → start over.
    //  • Legs are milestone-style lines books post as alts (20+ PTS, 8+ REB…).
    //  • A leg only qualifies if the model AND his history agree it's safe:
    //    model 75–93%, cleared it 8+ of his last 10 and 75%+ of the season,
    //    no red flags, no blowout/injury/foul warnings, 26+ projected minutes.
    //  • Payouts are ESTIMATES (no book feed): the model's fair price minus an
    //    assumed alt-line margin, rounded down like books do.
    //  • Among combos paying ≥ 2x, the one with the best chance that every leg
    //    hits wins (fewest legs usually, since each leg adds margin). Ladder B
    //    uses different players. Same-game correlation is simulated.
    // Recorded automatically every day (locks at the first leg's tip, graded
    // from box scores) and rebuilt for past days like Player Prop History.
    // =========================================================================
    const LADDER_VERSION = 1;
    const LADDER_RUNGS = {
      PTS: [10, 15, 20, 25, 30, 35, 40], REB: [4, 6, 8, 10, 12, 14], AST: [2, 4, 6, 8, 10, 12],
      PRA: [15, 20, 25, 30, 35, 40, 45, 50], 'P+R': [15, 20, 25, 30, 35, 40], 'P+A': [15, 20, 25, 30, 35, 40], 'R+A': [6, 8, 10, 12, 14, 16]
    };
    const LADDER_CFG = { target: 2.0, maxPayout: 2.45, minP: 0.75, maxP: 0.93, maxLegs: 6, maxPerGame: 2, minMinutes: 26, nodeBudget: 250000 };
    const LADDER_UNSAFE_AMBER = new Set(['BLOWOUT', 'INJ', 'FOUL_W']);

    // Book-style payout estimate for a leg the model gives probability p (rounded down to 0.01)
    function ladderEstMult(p, marginPct) { return Math.max(1.01, Math.floor(100 / (p * (1 + (marginPct || 0) / 100))) / 100); }

    // Pure search: legs [{ key, player, game, p, est }] -> best combo with payout in [target, maxPayout]
    // maximizing the chance all legs hit (independent approx; one leg per player, ≤ maxPerGame per game).
    function chooseLadder(legs, opts = {}) {
      const cfg = { ...LADDER_CFG, ...opts };
      // Keep every player's 4 best options (by chance), so both the very safe and the 75–80% legs stay in play
      const byPlayer = new Map();
      legs.filter(l => l.p >= cfg.minP && l.p <= cfg.maxP && l.est > 1.01 && !(cfg.excludePlayers || new Set()).has(l.player))
        .forEach(l => { const a = byPlayer.get(l.player) || []; a.push(l); byPlayer.set(l.player, a); });
      const pool = [...byPlayer.values()].flatMap(a => a.sort((x, y) => y.p - x.p).slice(0, cfg.perPlayer || 4))
        .sort((a, b) => b.p - a.p || b.est - a.est);
      let best = null, nodes = 0;
      // Seed with a greedy ladder (biggest safe payouts first) so the search can prune from the start
      {
        const g = [], used = new Set(), games = new Map();
        let pay = 1, pp = 1;
        for (const l of [...pool].sort((a, b) => b.est - a.est)) {
          if (pay >= cfg.target || g.length >= cfg.maxLegs) break;
          if (used.has(l.player) || (games.get(l.game) || 0) >= cfg.maxPerGame || pay * l.est > cfg.maxPayout) continue;
          g.push(l); used.add(l.player); games.set(l.game, (games.get(l.game) || 0) + 1); pay *= l.est; pp *= l.p;
        }
        if (pay >= cfg.target) best = { legs: g, payout: pay, prodP: pp };
      }
      const combo = [];
      const used = new Set(), games = new Map();
      function dfs(start, payout, prodP) {
        if (++nodes > cfg.nodeBudget) return;
        if (payout >= cfg.target) {
          if (!best || prodP > best.prodP + 1e-12 || (Math.abs(prodP - best.prodP) <= 1e-12 && payout > best.payout)) best = { legs: combo.slice(), payout, prodP };
          return;
        }
        if (combo.length >= cfg.maxLegs) return;
        for (let i = start; i < pool.length; i++) {
          const l = pool[i];
          if (best && prodP * l.p <= best.prodP) break;          // options are sorted by p: nothing later can beat best
          if (used.has(l.player) || (games.get(l.game) || 0) >= cfg.maxPerGame) continue;
          const np = payout * l.est;
          if (np > cfg.maxPayout) continue;
          combo.push(l); used.add(l.player); games.set(l.game, (games.get(l.game) || 0) + 1);
          dfs(i + 1, np, prodP * l.p);
          combo.pop(); used.delete(l.player); games.set(l.game, games.get(l.game) - 1);
        }
      }
      dfs(0, 1, 1);
      return best ? { ...best, payout: Math.round(best.payout * 100) / 100 } : null;
    }
    // Ladder status from its legs (books drop void legs and pay the rest)
    function ladderStatus(lad) {
      const legs = lad?.legs || [];
      if (!legs.length) return 'Pending';
      if (legs.some(l => l.status === 'Miss')) return 'Miss';
      if (legs.some(l => l.status === 'Pending')) return 'Pending';
      if (legs.every(l => l.status === 'Void')) return 'Void';
      return 'Hit';
    }
    function ladderPaid(lad) { return (lad.legs || []).filter(l => l.status === 'Hit').reduce((m, l) => m * l.est, 1); }
    // Progress of one ladder over its log: rung climbs on hits, resets on misses.
    function ladderProgress(entries, start) {
      let stake = start, rung = 0, best = 0, hits = 0, misses = 0, bank = 0;
      const steps = [];
      [...entries].sort((a, b) => (a.date < b.date ? -1 : 1)).forEach(e => {
        const st = ladderStatus(e);
        if (st === 'Hit') { const won = stake * ladderPaid(e); bank += won - stake; steps.push({ date: e.date, st, stake, won }); stake = won; rung++; hits++; best = Math.max(best, rung); }
        else if (st === 'Miss') { bank -= stake; steps.push({ date: e.date, st, stake, won: 0 }); stake = start; rung = 0; misses++; }
        else steps.push({ date: e.date, st, stake, won: null });
      });
      return { stake, rung, best, hits, misses, bank, steps };
    }

    // ---------------------------------------------------------------- legs from the model
    function ladderSettings() {
      const s = state.settings;
      return { start: Math.max(1, +s.ladderStart || 10), days: clamp(Math.round(+s.ladderDays || 10), 2, 30), margin: clamp(+s.ladderMargin || 7, 0, 25) };
    }
    // players: [{ athleteId, player, team, opp, gameId, eventId, tipISO, date, spread, teammatesOut, status, pos }]
    function ladderLegOptions(players, dateKey) {
      const margin = ladderSettings().margin;
      const out = [];
      players.forEach(base => {
        const probe = evaluateQuantProp({ ...base, id: `lad_${base.athleteId}_probe`, market: 'PTS', side: 'Over', line: 0.5, mult: null, newsAdj: 0, l7: {}, date: dateKey });
        if (!probe.dist || !probe.build || probe.build.source !== 'espn' || probe.build.minutes < LADDER_CFG.minMinutes) return;
        if (probe.flags.some(f => f.code === 'OUT' || f.code === 'INJ' || f.code === 'ROSTER')) return;
        Object.entries(LADDER_RUNGS).forEach(([market, rungs]) => {
          rungs.forEach(rung => {
            const line = rung - 0.5;
            const ev = evaluateQuantProp({ ...base, id: `lad_${base.athleteId}_${market}_${rung}`, market, side: 'Over', line, mult: null, newsAdj: 0, l7: {}, date: dateKey });
            if (!ev.dist || !isNum(ev.hitProb) || ev.hitProb < LADDER_CFG.minP || ev.hitProb > LADDER_CFG.maxP) return;
            if (ev.flags.some(f => f.sev === 'red' || LADDER_UNSAFE_AMBER.has(f.code))) return;
            const h10 = ev.hitL10, hs = ev.hitSeason;
            const n10 = h10 ? h10.n - h10.pushes : 0, ns = hs ? hs.n - hs.pushes : 0;
            if (n10 < 8 || h10.hits / n10 < 0.8 || ns < 10 || hs.hits / ns < 0.75) return;
            if ((ev.insul ?? 0) < 60) return;
            out.push({
              key: `${base.athleteId}|${market}|${rung}`, player: base.player, athleteId: base.athleteId, team: base.team, opp: base.opp,
              game: base.gameId || [base.team, base.opp].sort().join('@'), gameId: base.gameId, eventId: base.eventId, tipISO: base.tipISO,
              // v3.3: DraftKings' own milestone price when posted (rebuilt days and combos keep the estimate)
              ...(() => { const dk = typeof bookMilestoneFor === 'function' ? bookMilestoneFor(base.eventId, base.athleteId, market, rung) : null; return { est: dk ? dk.dec : ladderEstMult(ev.hitProb, margin), dk: dk ? dk.am : '' }; })(),
              market, rung, line, side: 'Over', p: ev.hitProb,
              hitL10: fmtHit(h10), seasonRate: hs.hits / ns, insul: ev.insul, proj: ev.proj, date: dateKey
            });
          });
        });
      });
      return out;
    }
    function ladderRecord(dateKey, id, pick, source) {
      if (!pick) return null;
      const legs = pick.legs.map(l => ({
        player: l.player, athleteId: l.athleteId, team: l.team, opp: l.opp, gameId: l.gameId, eventId: l.eventId, tipISO: l.tipISO,
        market: l.market, rung: l.rung, line: l.line, side: 'Over', modelProb: +l.p.toFixed(4), est: l.est, dk: l.dk || '', hitL10: l.hitL10,
        seasonRate: +l.seasonRate.toFixed(3), date: dateKey, status: 'Pending', actualStat: '', autoSettled: ''
      }));
      const sim = simulateParlay(legs.map(l => ({ ...l, win: l.modelProb, push: 0, mult: l.est })), { draws: 12000 });
      return { id: `${dateKey}|${id}`, date: dateKey, ladder: id, source, legs, estPayout: pick.payout, jointProb: +(sim?.pAllWin ?? pick.prodP).toFixed(4),
        indepProb: +pick.prodP.toFixed(4), correlated: !!sim?.correlated, locked: source === 'rebuilt', lockedAt: null, createdAt: new Date().toISOString() };
    }
    // Build ladders A and B for a date from a player list
    function buildLadders(players, dateKey, source) {
      const opts = ladderLegOptions(players, dateKey);
      const a = chooseLadder(opts);
      const b = a ? chooseLadder(opts, { excludePlayers: new Set(a.legs.map(l => l.player)) }) : null;
      return { A: ladderRecord(dateKey, 'A', a, source), B: ladderRecord(dateKey, 'B', b, source), nOptions: opts.length };
    }

    // ---------------------------------------------------------------- live (today)
    const ladderState = { lastBuiltFrom: null, lastRun: 0, nOptions: 0, building: false };
    function todaysLadderPlayers() {
      const seen = new Map();
      candState.rows.forEach(r => { const p = r.pseudo; if (p && p.date === state.todayKey && !seen.has(p.athleteId)) seen.set(p.athleteId, bookStrip(p)); });
      return [...seen.values()];
    }
    // Live ladders from Dec 17-22, 2026 mixed in the price of a different line (fixed in v3.6.1): kept, but not counted.
    function ladderSkewed(l) { return l.source !== 'rebuilt' && l.date >= '20261217' && l.date <= '20261222'; }
    function runLadders({ force = false } = {}) {
      if (!autoTrackEnabled()) return;
      const today = state.todayKey;
      const nowIso = new Date().toISOString();
      let changed = false;
      const games = state.slate.dateKey === today ? getSlateGames() : [];
      // lock: a ladder freezes when its first leg's game tips (you can't edit a placed slip)
      state.ladderLog.forEach(l => {
        if (l.locked) return;
        const started = l.date < today || l.legs.some(leg => autoGameStarted(games.find(g => g.eventId && g.eventId === leg.eventId) || games.find(g => [g.away, g.home].includes(leg.team)), leg.tipISO));
        if (started) { l.locked = true; l.lockedAt = nowIso; changed = true; }
      });
      const todays = state.ladderLog.filter(l => l.date === today);
      const anyLocked = todays.some(l => l.locked);
      const fresh = candState.builtAt && candState.dateKey === today && state.slate.dateKey === today && !state.slate.loading;
      if (fresh && !anyLocked && (force || ladderState.lastBuiltFrom !== candState.builtAt || Date.now() - ladderState.lastRun > 15 * 60000)) {
        ladderState.lastBuiltFrom = candState.builtAt; ladderState.lastRun = Date.now();
        const players = todaysLadderPlayers().filter(p => { const g = games.find(x => x.id === p.gameId); return !g || !autoGameStarted(g, g.tipISO); });
        const built = buildLadders(players, today, 'live');
        ladderState.nOptions = built.nOptions;
        state.ladderLog = state.ladderLog.filter(l => l.date !== today);
        ['A', 'B'].forEach(k => { if (built[k]) state.ladderLog.push(built[k]); });
        changed = true;
      }
      if (changed) { Persist.schedule(); renderLadderPanel(); if (state.ladderLog.some(l => l.locked && ladderStatus(l) === 'Pending')) syncEspnPaperHistory(false); }
    }
    // Locked ladders with pending legs, slip-shaped for the ESPN box-score settler
    function ladderContainers() {
      return state.ladderLog.filter(l => l.locked && l.legs.some(x => x.status === 'Pending')).map(l => ({
        id: `ladder_${l.id}`, isAutoTrack: true, isLadder: true, gameDate: l.date,
        createdAt: `${l.date.slice(0, 4)}-${l.date.slice(4, 6)}-${l.date.slice(6, 8)}T18:00:00Z`, legs: l.legs
      }));
    }

    // ---------------------------------------------------------------- UI
    function ladderLegName(l) { return `${l.rung}+ ${l.market}`; }
    function setLadderSetting(key, value) {
      const v = parseFloat(value);
      if (!Number.isFinite(v)) return;
      state.settings[key] = v;
      Persist.schedule();
      if (key === 'ladderMargin') { ladderState.lastBuiltFrom = null; runLadders({ force: true }); }
      renderLadderPanel();
    }
    async function copyLadder(id) {
      const lad = state.ladderLog.find(l => l.id === id);
      if (!lad) return;
      const txt = `${formatDateKey(lad.date, { month: 'short', day: 'numeric' })} ladder ${lad.ladder} (est. ${lad.estPayout.toFixed(2)}x):\n` + lad.legs.map(l => `• ${l.player} ${ladderLegName(l)} (Over ${l.line}) — model ${Math.round(l.modelProb * 100)}%, est. ${l.est.toFixed(2)}x`).join('\n');
      try { await navigator.clipboard.writeText(txt); showToast('Ladder copied. Check the real payout on your book before placing it.'); }
      catch (e) {
        const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); showToast('Ladder copied.'); } catch (_) { showToast('Copy not available here.'); }
        ta.remove();
      }
    }
    function ladderLegStatusHtml(l) {
      if (l.status === 'Hit') return `<span class="text-emerald-400 font-bold">✓ ${escapeHtml(String(l.actualStat))}</span>`;
      if (l.status === 'Miss') return `<span class="text-rose-400 font-bold">✗ ${escapeHtml(String(l.actualStat))}</span>`;
      if (l.status === 'Void') return '<span class="text-gray-400">void</span>';
      if (isNum(l.liveStat)) return `<span class="text-cyan-300 font-bold">${l.liveStat}</span>`;
      return '<span class="text-gray-500">—</span>';
    }
    function ladderCardHtml(lad, k, prog) {
      const title = k === 'A' ? 'Ladder A · safest' : 'Ladder B · next safest, different players';
      if (!lad) {
        const why = state.slate.dateKey !== state.todayKey ? 'Ladders are built for today\'s slate.' : !candState.builtAt ? 'Waiting for today\'s player scan…' : `Not enough safe legs today to reach 2x (${ladderState.nOptions} qualified). The model won't force it.`;
        return `<div class="bg-[#07090F] border border-[#1B253A] rounded-2xl p-3.5 space-y-2"><div class="text-xs font-bold text-white">${title}</div><div class="text-xs text-gray-500">${why}</div></div>`;
      }
      const st = ladderStatus(lad);
      const chip = st === 'Hit' ? '<span class="px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">HIT</span>'
        : st === 'Miss' ? '<span class="px-2 py-0.5 rounded-lg bg-rose-500/20 text-rose-300 text-[10px] font-bold">MISSED</span>'
        : st === 'Void' ? '<span class="px-2 py-0.5 rounded-lg bg-gray-500/20 text-gray-300 text-[10px] font-bold">VOID</span>'
        : lad.locked ? '<span class="px-2 py-0.5 rounded-lg bg-violet-500/20 text-violet-200 text-[10px] font-bold">LOCKED · LIVE</span>'
        : '<span class="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-200 text-[10px] font-bold">BUILDING · locks at first tip</span>';
      const riding = prog && st === 'Pending' ? prog.stake : null;
      return `<div class="bg-[#07090F] border ${k === 'A' ? 'border-emerald-500/30' : 'border-cyan-500/25'} rounded-2xl p-3.5 space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs font-bold text-white">${title}</div>${chip}
        </div>
        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="bg-[#0D1320] rounded-xl p-2"><div class="text-[9px] uppercase text-gray-500 font-semibold">Est. payout</div><div class="text-base font-mono font-extrabold text-white">${lad.estPayout.toFixed(2)}x</div></div>
          <div class="bg-[#0D1320] rounded-xl p-2"><div class="text-[9px] uppercase text-gray-500 font-semibold">All legs hit</div><div class="text-base font-mono font-extrabold ${lad.jointProb >= 0.45 ? 'text-emerald-400' : lad.jointProb >= 0.35 ? 'text-amber-300' : 'text-rose-300'}">${fmtPct(lad.jointProb, 0)}</div></div>
          <div class="bg-[#0D1320] rounded-xl p-2"><div class="text-[9px] uppercase text-gray-500 font-semibold">${riding !== null ? `Rung ${prog.rung + 1} stake` : 'Legs'}</div><div class="text-base font-mono font-extrabold text-white">${riding !== null ? `$${riding.toFixed(2)}` : lad.legs.length}</div></div>
        </div>
        ${riding !== null ? `<div class="text-[11px] text-gray-400">$${riding.toFixed(2)} riding → <span class="text-emerald-300 font-mono">$${(riding * lad.estPayout).toFixed(2)}</span> if every leg hits (estimated).</div>` : ''}
        <table class="w-full text-[11px] tabular-nums"><thead><tr class="text-[9px] font-mono uppercase text-gray-500"><th class="text-left py-1">Player</th><th class="text-left pl-2">Leg</th><th class="text-right pl-2">Model</th><th class="text-right pl-2">L10</th><th class="text-right pl-2 hidden sm:table-cell">Season</th><th class="text-right pl-2">Est.</th><th class="text-right pl-2">Result</th></tr></thead><tbody>
          ${lad.legs.map(l => `<tr class="border-t border-[#1B253A]/60"><td class="py-1.5 pr-1 whitespace-nowrap"><span class="font-semibold text-white">${goldNameHtml(l.player, { athleteId: l.athleteId, team: l.team })}</span> <span class="font-mono text-[9px] text-gray-500">${escapeHtml(l.team)}</span></td>
            <td class="pl-2 font-mono text-cyan-300 whitespace-nowrap">${escapeHtml(ladderLegName(l))}</td>
            <td class="pl-2 text-right font-mono text-white">${fmtPct(l.modelProb, 0)}</td>
            <td class="pl-2 text-right font-mono text-gray-300">${escapeHtml(l.hitL10)}</td>
            <td class="pl-2 text-right font-mono text-gray-300 hidden sm:table-cell">${fmtPct(l.seasonRate, 0)}</td>
            <td class="pl-2 text-right font-mono text-gray-300">${l.est.toFixed(2)}x${l.dk ? `<span class="text-emerald-300 text-[9px] ml-1" title="DraftKings milestone price">DK ${escapeHtml(l.dk)}</span>` : ''}</td>
            <td class="pl-2 text-right font-mono whitespace-nowrap">${ladderLegStatusHtml(l)}</td></tr>`).join('')}
        </tbody></table>
        <div class="flex items-center justify-between gap-2">
          <span class="text-[10px] text-gray-500">${lad.correlated ? 'Same-game legs: chance includes their correlation.' : 'Legs from different games.'}</span>
          <button onclick="copyLadder('${lad.id}')" class="shrink-0 whitespace-nowrap px-2.5 py-1 rounded-lg bg-[#1B253A] hover:bg-cyan-500 hover:text-[#07090F] text-[10px] font-bold text-cyan-300 transition">Copy slip</button>
        </div>
      </div>`;
    }
    function renderLadderPanel() {
      const cards = document.getElementById('ladder-cards');
      if (!cards) return;
      const cfg = ladderSettings();
      const set = (id, v) => { const el = document.getElementById(id); if (el && document.activeElement !== el) el.value = v; };
      set('ladder-start', cfg.start); set('ladder-days', cfg.days); set('ladder-margin', cfg.margin);
      const today = state.todayKey;
      const skewed = state.ladderLog.filter(ladderSkewed).length, counted = state.ladderLog.filter(l => !ladderSkewed(l));
      const byK = { A: counted.filter(l => l.ladder === 'A'), B: counted.filter(l => l.ladder === 'B') };
      const prog = { A: ladderProgress(byK.A.filter(l => l.date < today || ladderStatus(l) !== 'Pending'), cfg.start), B: ladderProgress(byK.B.filter(l => l.date < today || ladderStatus(l) !== 'Pending'), cfg.start) };
      const todayA = byK.A.find(l => l.date === today), todayB = byK.B.find(l => l.date === today);
      cards.innerHTML = ladderCardHtml(todayA, 'A', prog.A) + ladderCardHtml(todayB, 'B', prog.B);

      // Track record + recent days
      const recEl = document.getElementById('ladder-record');
      if (recEl) {
        recEl.innerHTML = ['A', 'B'].map(k => {
          const done = byK[k].filter(l => ['Hit', 'Miss'].includes(ladderStatus(l)));
          const hits = done.filter(l => ladderStatus(l) === 'Hit').length;
          const said = done.length ? mean(done.map(l => l.jointProb)) : null;
          const p = prog[k];
          const recent = [...byK[k]].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 21).reverse();
          return `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span class="font-bold text-white">Ladder ${k}</span>
              <span class="font-mono text-gray-300">${done.length ? `${hits}-${done.length - hits} days · ${fmtPct(hits / done.length, 0)} hit` : 'no finished days yet'}${isNum(said) ? ` · model said ${fmtPct(said, 0)}` : ''}</span>
            </div>
            <div class="flex flex-wrap gap-1">${recent.map(l => { const st = ladderStatus(l); return `<span title="${escapeHtml(formatDateKey(l.date, { month: 'short', day: 'numeric' }))} · ${st}${l.source === 'rebuilt' ? ' (rebuilt)' : ''} · ${l.estPayout.toFixed(2)}x · model ${fmtPct(l.jointProb, 0)}" class="w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-bold ${st === 'Hit' ? 'bg-emerald-500/25 text-emerald-300' : st === 'Miss' ? 'bg-rose-500/20 text-rose-300' : st === 'Void' ? 'bg-gray-500/20 text-gray-400' : 'bg-amber-500/15 text-amber-200'} ${l.source === 'rebuilt' ? 'opacity-75' : 'ring-1 ring-emerald-400/40'}">${st === 'Hit' ? '✓' : st === 'Miss' ? '✗' : st === 'Void' ? '–' : '•'}</span>`; }).join('') || '<span class="text-[11px] text-gray-500">History fills in automatically as days finish.</span>'}</div>
            <div class="text-[10px] font-mono text-gray-500">Current streak ${p.rung} · best streak ${p.best} · paper result from $${cfg.start}: <span class="${p.bank >= 0 ? 'text-emerald-400' : 'text-rose-300'}">${p.bank >= 0 ? '+' : '−'}$${Math.abs(p.bank).toFixed(2)}</span></div>
          </div>`;
        }).join('') + (skewed ? `<p id="ladder-skewed" class="text-[11px] text-gray-400 md:col-span-2">Not counted: ${skewed} ladder${skewed === 1 ? '' : 's'} from Dec 17–22, built on wrong chances because of a bug that is now fixed.</p>` : '');
      }

      // Compounding table (like a 10-day $10 ladder at 2x)
      const tbl = document.getElementById('ladder-table');
      if (tbl) {
        const qOf = (k) => { const t = k === 'A' ? todayA : todayB; const hist = byK[k].map(l => l.jointProb).filter(isNum); return t ? t.jointProb : (hist.length ? mean(hist) : null); };
        const qA = qOf('A'), qB = qOf('B');
        let rows = '';
        for (let d = 1; d <= cfg.days; d++) {
          const stake = cfg.start * Math.pow(2, d - 1), ret = stake * 2, cum = ret - cfg.start;
          rows += `<tr class="border-t border-[#1B253A]/60"><td class="py-1 font-mono text-gray-300">Day ${d}</td><td class="text-right font-mono text-white">$${stake.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td><td class="text-right font-mono text-white">$${ret.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td><td class="text-right font-mono text-emerald-300">+$${cum.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
            <td class="text-right font-mono text-gray-400">${isNum(qA) ? fmtPct(Math.pow(qA, d), d > 4 ? 2 : 1) : '—'}</td><td class="text-right font-mono text-gray-400">${isNum(qB) ? fmtPct(Math.pow(qB, d), d > 4 ? 2 : 1) : '—'}</td></tr>`;
        }
        tbl.innerHTML = `<table class="w-full min-w-[520px] text-[11px] tabular-nums"><thead><tr class="text-[10px] font-mono uppercase text-gray-500"><th class="text-left py-1">Day</th><th class="text-right">Stake</th><th class="text-right">Target return</th><th class="text-right">Cumulative profit</th><th class="text-right">Chance to get here · A</th><th class="text-right">· B</th></tr></thead><tbody>${rows}</tbody></table>`;
      }
    }
