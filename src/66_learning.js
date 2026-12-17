    // =========================================================================
    // LEARNING FROM PAST RESULTS (v2)
    // Every finished day records, for EVERY rotation player and EVERY market (not
    // just the picks), the raw model's projection broken into parts and what
    // actually happened. Per market it learns four weights plus a spread scale:
    //   base     — minutes x per-minute rates (does it run high or low?)
    //   pace     — how much of the pace adjustment really shows up
    //   defense  — how much the opponent's defense really matters for this stat
    //   glass    — how much the opponent's rebounding matters (rebound markets)
    //   spread   — do real outcomes swing more or less than the model says?
    // It also tests three recency settings (how fast the model forgets old games).
    // Walk-forward only: a date's settings use days BEFORE it, and nothing switches
    // on until it has beaten the current model on games it had not seen.
    // Fits are variance-weighted (each player-game standardized by the model's own
    // SD) and ridge-shrunk toward "no change".
    // =========================================================================
    const LEARN_VERSION = 3;   // 3 = replayed with pre-tip absences (v3.2); older data is re-collected
    const LEARN_K = 300;          // pseudo-observations of "no change" for the spread scale
    // Prior SD of each weight around 1 ("no change"), in the standardized fit: base is held tight,
    // matchup weights may move about ±0.35 before the data has to argue harder.
    const LEARN_PRIOR_SD = [0.03, 0.35, 0.35, 0.35];
    const LEARN_MIN_TRAIN = 400;  // player-games before a market's weights are fitted
    const LEARN_MIN_EVAL = 600;   // unseen player-games before they may switch on
    const RECENCY_MIN_EVAL = 1500;     // unseen player-games (per market avg) before recency may change
    const RECENCY_MIN_GAIN = 0.002;    // nats per player-market it must win by
    const RECENCY_CONFIGS = [
      { id: 'std', min: 7, rate: 15, label: 'Standard', desc: 'minutes 7-game half-life, rates 15-game' },
      { id: 'fast', min: 4, rate: 8, label: 'Faster', desc: 'minutes 4-game half-life, rates 8-game' },
      { id: 'slow', min: 12, rate: 30, label: 'Slower', desc: 'minutes 12-game half-life, rates 30-game' }
    ];
    const LEARN_PARTS = ['base', 'pace', 'defense', 'glass'];
    const LEARN_CLAMP = [[0.85, 1.15], [0, 2], [0, 2], [0, 2]];
    const LK = 4;                                   // number of parts
    const LTRI = [[0, 0], [0, 1], [0, 2], [0, 3], [1, 1], [1, 2], [1, 3], [2, 2], [2, 3], [3, 3]];
    // Layout: 0 n | 1 Σln v | 2 Σa | 3 Σproj | 4 Σa'² | 5-8 Σa'x'_j | 9-18 Σx'x' (upper tri) | 19 Σa² | 20 Σa·proj | 21 Σproj²
    const LS_LEN = 22;

    function recencyConfig(id) { return RECENCY_CONFIGS.find(c => c.id === id) || RECENCY_CONFIGS[0]; }
    function learnX(pr) {
      const x = [0, 0, 0, 0];
      (pr.compRows || []).forEach(r => {
        x[0] += r.base;
        x[1] += r.base * (r.parts?.pace || 0);
        x[2] += r.base * (r.parts?.def || 0);
        x[3] += r.base * (r.parts?.glass || 0);
      });
      return x;
    }
    function learnEmpty() { return new Array(LS_LEN).fill(0); }
    // a = actual, x = [base, paceDelta, defDelta, glassDelta] (raw projection = Σx), v = model variance
    function learnAdd(S, a, x, v) {
      const vv = Math.max(0.25, v), sd = Math.sqrt(vv);
      const as = a / sd, xs = x.map(t => t / sd), proj = x[0] + x[1] + x[2] + x[3];
      S[0] += 1; S[1] += Math.log(vv); S[2] += a; S[3] += proj; S[4] += as * as;
      for (let j = 0; j < LK; j++) S[5 + j] += as * xs[j];
      LTRI.forEach(([i, j], t) => { S[9 + t] += xs[i] * xs[j]; });
      S[19] += a * a; S[20] += a * proj; S[21] += proj * proj;
      return S;
    }
    function learnSum(list) { const S = learnEmpty(); list.forEach(T => { if (T) for (let i = 0; i < LS_LEN; i++) S[i] += +T[i] || 0; }); return S; }
    function learnRound(S) { return S.map(x => (Math.abs(x) >= 1000 ? Math.round(x * 10) / 10 : Math.round(x * 10000) / 10000)); }
    function lxx(S, i, j) { const t = LTRI.findIndex(([a, b]) => (a === Math.min(i, j) && b === Math.max(i, j))); return S[9 + t]; }
    // Standardized squared error with weights c
    function learnZ2(S, c) {
      let z = S[4];
      for (let j = 0; j < LK; j++) z -= 2 * c[j] * S[5 + j];
      for (let i = 0; i < LK; i++) for (let j = 0; j < LK; j++) z += c[i] * c[j] * lxx(S, i, j);
      return Math.max(0, z);
    }
    function learnRawSSE(S) { return S[19] - 2 * S[20] + S[21]; }
    function solveLinear(A, b) {
      const n = b.length, M = A.map((r, i) => [...r, b[i]]);
      for (let col = 0; col < n; col++) {
        let piv = col;
        for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
        if (Math.abs(M[piv][col]) < 1e-12) return null;
        [M[col], M[piv]] = [M[piv], M[col]];
        for (let r = 0; r < n; r++) {
          if (r === col) continue;
          const f = M[r][col] / M[col][col];
          for (let k = col; k <= n; k++) M[r][k] -= f * M[col][k];
        }
      }
      return M.map((r, i) => r[n] / r[i]);
    }
    const ONES = [1, 1, 1, 1];
    // Ridge weighted fit of a ≈ Σ c_j x_j, shrunk toward c = 1; spread scale from standardized residuals.
    function learnFit(S) {
      const n = S[0];
      if (n < LEARN_MIN_TRAIN) return { c: ONES.slice(), s: 1, n, fitted: false };
      const A = [], r = [];
      for (let i = 0; i < LK; i++) {
        const lam = 1 / (LEARN_PRIOR_SD[i] * LEARN_PRIOR_SD[i]);
        A.push([0, 1, 2, 3].map(j => lxx(S, i, j) + (i === j ? lam : 0)));
        r.push(S[5 + i] + lam);
      }
      let c = solveLinear(A, r) || ONES.slice();
      c = c.map((v, j) => clamp(isNum(v) ? v : 1, LEARN_CLAMP[j][0], LEARN_CLAMP[j][1]));
      const s = clamp((learnZ2(S, c) + LEARN_K) / (n + LEARN_K), 0.7, 1.6);
      return { c, s, n, fitted: true };
    }
    function learnNLL(S, c, s) { return 0.5 * (S[1] + S[0] * Math.log(s) + learnZ2(S, c) / s); }
    function learnEvalDay(T, p) {
      const n = T[0];
      if (!n) return { n: 0, dNLL: 0, nllRaw: 0, nllLearn: 0, z2Raw: 0, z2Learn: 0 };
      const nllRaw = learnNLL(T, ONES, 1), nllLearn = learnNLL(T, p.c, p.s);
      return { n, dNLL: nllLearn - nllRaw, nllRaw, nllLearn, z2Raw: learnZ2(T, ONES), z2Learn: learnZ2(T, p.c) };
    }
    function learnIsActive(p, wf) { return !!(p && p.fitted && wf.n >= LEARN_MIN_EVAL && wf.dNLL < 0 && wf.z2Learn <= wf.z2Raw * 1.002); }
    // Chronological walk-forward table for one (recency, market): weights, track record and
    // the NLL of the policy actually used each day (learned if active as of that day, else raw).
    function learnTable(dayRows) {
      const rows = [];
      let cum = learnEmpty();
      const wf = { n: 0, dNLL: 0, z2Raw: 0, z2Learn: 0, days: 0 };
      let policyNLL = 0, nObs = 0, sseRaw = 0, thru = null;   // thru: the latest day folded into cum (leak guard)
      dayRows.forEach(({ D, T }) => {
        const p = learnFit(cum);
        const active = learnIsActive(p, wf);
        rows.push({ D, cum: cum.slice(), p, wf: { ...wf }, active, policyNLL, nObs, sseRaw, thru });
        if (T[0]) {
          thru = D;
          const e = learnEvalDay(T, p);
          if (p.fitted) { wf.n += e.n; wf.dNLL += e.dNLL; wf.z2Raw += e.z2Raw; wf.z2Learn += e.z2Learn; wf.days++; }
          policyNLL += active ? e.nllLearn : e.nllRaw;
          nObs += e.n; sseRaw += learnRawSSE(T);
        }
        cum = learnSum([cum, T]);
      });
      const pF = learnFit(cum);
      return { rows, final: { cum, p: pF, wf: { ...wf }, active: learnIsActive(pF, wf), policyNLL, nObs, sseRaw, thru } };
    }

    // ---------------------------------------------------------------- app glue
    const learnMemo = { rev: -1, tables: new Map(), lookups: new Map(), recency: new Map() };
    function learnEnabled() { return state.settings.learning !== 'off'; }
    function learnSync() {
      if (learnMemo.rev !== state.learn.rev) {
        learnMemo.rev = state.learn.rev; learnMemo.tables.clear(); learnMemo.lookups.clear(); learnMemo.recency.clear();
      }
    }
    function learnDays() { return Object.keys(state.learn.days).sort(); }
    function learnTableFor(market, cfgId = 'std') {
      learnSync();
      const key = `${cfgId}|${market}`;
      if (!learnMemo.tables.has(key)) {
        learnMemo.tables.set(key, learnTable(learnDays().map(D => ({ D, T: state.learn.days[D]?.[cfgId]?.[market] || learnEmpty() }))));
      }
      return learnMemo.tables.get(key);
    }
    function learnAt(t, asOf) { const i = t.rows.findIndex(r => r.D >= asOf); return i === -1 ? t.final : t.rows[i]; }
    // Weights for a market as they stood before asOf (only days < asOf count).
    function learnedFor(market, asOf, cfgId = 'std') {
      learnSync();
      const key = `${market}|${asOf}|${cfgId}|${learnEnabled() ? 1 : 0}`;
      const hit = learnMemo.lookups.get(key);
      if (hit) return hit;
      const at = learnAt(learnTableFor(market, cfgId), asOf);
      assertNoLeak(at.thru, asOf, 'learned weights');
      const out = { ...at.p, wf: at.wf, active: learnEnabled() && at.active, thru: at.thru ?? null };
      learnMemo.lookups.set(key, out);
      return out;
    }
    // Recency setting in force on asOf: the one with the best unseen-day record over days < asOf,
    // and only if it beat Standard by a clear margin.
    function recencyStats(asOf) {
      return RECENCY_CONFIGS.map(cfg => {
        let nll = 0, n = 0, sse = 0;
        Object.keys(MARKET_DEFS).forEach(m => { const at = learnAt(learnTableFor(m, cfg.id), asOf); nll += at.policyNLL; n += at.nObs; sse += at.sseRaw; });
        return { cfg, nll, n, sse };
      });
    }
    function recencyFor(asOf) {
      if (!learnEnabled()) return RECENCY_CONFIGS[0];
      learnSync();
      if (learnMemo.recency.has(asOf)) return learnMemo.recency.get(asOf);
      let pick = RECENCY_CONFIGS[0];
      if (learnDays().length) {
        const st = recencyStats(asOf);
        const std = st[0];
        const perMarketN = std.n / Object.keys(MARKET_DEFS).length;
        if (perMarketN >= RECENCY_MIN_EVAL) {
          const best = st.reduce((a, b) => (b.nll < a.nll ? b : a), std);
          if (best !== std && (std.nll - best.nll) / Math.max(1, std.n) > RECENCY_MIN_GAIN) pick = best.cfg;
        }
      }
      learnMemo.recency.set(asOf, pick);
      return pick;
    }
    function learnBump() { state.learn.rev = (state.learn.rev || 0) + 1; }
    // Days with learning data (older ones are stored as weekly totals, so count from the rebuild log)
    function nLearnDays() { const n = Object.values(state.histMeta.processed).filter(x => x && x.games > 0 && x.lv === LEARN_VERSION).length; return n || learnDays().length; }

    // Raw-model observations (no learning) for one player-market under every recency setting.
    function rawLearnObs(prop) {
      const out = {};
      RECENCY_CONFIGS.forEach(cfg => {
        const profile = getProfile(prop.athleteId, prop.date, cfg.id);
        if (!profile) return;
        const absence = absenceFor(prop, prop.athleteId, profile, cfg);
        const pr = projectProp(prop, { own: getTeam(prop.team, prop.date), opp: getTeam(prop.opp, prop.date), spread: isNum(+prop.spread) ? +prop.spread : 0, profile, absence });
        if (!pr || pr.source !== 'espn') return;
        out[cfg.id] = { x: learnX(pr), v: pr.variance };
      });
      return out;
    }

    // ---------------------------------------------------------------- storage (own key: it is the bulkiest piece)
    const LEARN_KEY = 'ironclad.v2.learn';
    function loadLearn() {
      try {
        const raw = Persist.ok ? localStorage.getItem(LEARN_KEY) : null;
        const saved = raw ? JSON.parse(raw) : null;
        if (saved && saved.v === LEARN_VERSION && saved.days && typeof saved.days === 'object') {
          const c = compactLearnDays(saved.days, localDateKey());
          state.learn = { v: LEARN_VERSION, rev: 1, days: c.days };
          return;
        }
      } catch (e) { /* start fresh */ }
      // No usable learning data (cleared, or never saved because storage was full):
      // mark past days as "learning not collected" so the history rebuild gathers it again.
      Object.values((state.histMeta && state.histMeta.processed) || {}).forEach(x => { if (x && x.lv === LEARN_VERSION) x.lv = 0; });
    }
    // Weeks that end before this day are kept as weekly totals (see compactLearnDays).
    function learnFoldCutoff() { return keyOfDayIndex(dayIndexOf(state.todayKey || localDateKey()) - LEARN_DAILY_KEEP); }
    // Store one replayed day. In a week already folded into a weekly total the day is added to that total
    // (writing it under its own date could overwrite the total when the date is the week's last day).
    function learnStoreDay(D, learnedDay) {
      const wk = weekEndKey(D), into = wk < learnFoldCutoff() ? state.learn.days[wk] : null;
      if (into) addLearnDay(into, learnedDay); else state.learn.days[D] = learnedDay;
    }
    let learnSaveTimer = null;
    function saveLearn() {
      clearTimeout(learnSaveTimer);
      learnSaveTimer = setTimeout(() => {
        if (!Persist.ok) return;
        // fold days older than ~6 weeks into weekly totals before saving
        const c = compactLearnDays(state.learn.days, state.todayKey || localDateKey());
        if (c.changed) { state.learn.days = c.days; learnBump(); }
        const body = JSON.stringify({ v: LEARN_VERSION, savedAt: new Date().toISOString(), days: state.learn.days });
        try { localStorage.setItem(LEARN_KEY, body); }
        catch (e) {
          try { localStorage.removeItem(LOG_CACHE_KEY); localStorage.setItem(LEARN_KEY, body); }
          catch (e2) { console.warn('Learning data not saved (storage full):', e2); }
        }
      }, 600);
    }

    function setLearningMode(mode) {
      state.settings.learning = mode === 'off' ? 'off' : 'auto';
      Persist.saveNow();
      learnMemo.lookups.clear(); learnMemo.recency.clear();
      renderAllDataViews();
      renderLearningPanel();
      showToast(mode === 'off' ? 'Learning off: the original model is used everywhere.' : 'Learning on: changes apply only where they beat the model on unseen days.');
    }

    // ---------------------------------------------------------------- panel (Tab 5)
    function renderLearningPanel() {
      try { renderCalibPanel(); } catch (e) { console.warn('Calibration panel:', e); }
      const el = document.getElementById('learn-body');
      if (!el) return;
      const on = learnEnabled();
      ['auto', 'off'].forEach(m => {
        const b = document.getElementById(`learn-mode-${m}`);
        if (b) b.className = (on ? 'auto' : 'off') === m ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-violet-500 text-[#07090F] transition' : 'px-2.5 py-1 rounded-lg text-[11px] font-semibold text-gray-400 hover:text-white transition';
      });
      const days = learnDays();
      const asOf = state.todayKey;
      const rc = recencyFor(asOf);
      const markets = Object.keys(MARKET_DEFS);
      const rows = markets.map(m => {
        const t = learnTableFor(m, rc.id);
        const S = t.final.cum;
        const L = learnedFor(m, asOf, rc.id);
        const wf = L.wf;
        return { m, S, n: S[0], projAvg: S[0] ? S[3] / S[0] : null, actAvg: S[0] ? S[2] / S[0] : null, L, wf,
          errCut: wf.z2Raw > 0 ? (wf.z2Learn - wf.z2Raw) / wf.z2Raw * 100 : null };
      }).filter(r => r.n > 0);
      const nPG = rows.find(r => r.m === 'PTS')?.n || 0;
      const activeList = rows.filter(r => r.L.active).map(r => r.m);
      const meta = document.getElementById('learn-meta');
      if (meta) {
        meta.innerHTML = !days.length
          ? 'No results collected yet. Every finished day is replayed from ESPN box scores (see Player Prop History), and each one adds every rotation player\'s actual stats to learn from.'
          : `Learned from <strong class="text-white">${nPG.toLocaleString()}</strong> player-games over ${nLearnDays()} day${nLearnDays() === 1 ? '' : 's'} (${formatDateKey(days[0], { month: 'short', day: 'numeric' })} – ${formatDateKey(days[days.length - 1], { month: 'short', day: 'numeric' })}): every rotation player, every market, not just the picks. `
            + (!on ? '<span class="text-amber-300">Learning is off — the original model is used everywhere.</span>'
              : activeList.length ? `<span class="text-emerald-300">Adjusting ${activeList.join(', ')}</span> — each beat the model on games it hadn't seen.`
              : '<span class="text-gray-300">Standing by: no adjustment has beaten the model on unseen games yet, so nothing is changed.</span>');
      }
      // Recency comparison (raw projection error and likelihood on unseen days)
      const recEl = document.getElementById('learn-recency');
      if (recEl) {
        const st = days.length ? recencyStats('99999999') : [];
        const std = st[0];
        const perMarketN = std ? std.n / markets.length : 0;
        recEl.innerHTML = !st.length ? '' : `<div class="flex flex-wrap gap-2">${st.map(s => {
          const errPct = std.sse > 0 ? (Math.sqrt(s.sse / Math.max(1, s.n)) / Math.sqrt(std.sse / Math.max(1, std.n)) - 1) * 100 : 0;
          const fit = std.n ? (std.nll - s.nll) / std.n : 0;
          const isPick = s.cfg.id === rc.id;
          return `<div class="px-2.5 py-1.5 rounded-xl border ${isPick ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-[#1B253A] bg-[#07090F]'}">
            <div class="text-[11px] font-bold ${isPick ? 'text-emerald-300' : 'text-gray-200'}">${s.cfg.label}${isPick ? ' · in use' : ''}</div>
            <div class="text-[10px] font-mono text-gray-500">${s.cfg.desc}</div>
            <div class="text-[10px] font-mono ${s.cfg.id === 'std' ? 'text-gray-400' : errPct < 0 ? 'text-emerald-400' : 'text-rose-300'}">${s.cfg.id === 'std' ? 'baseline' : `projection error ${errPct >= 0 ? '+' : ''}${errPct.toFixed(1)}% · fit ${fit >= 0 ? 'better' : 'worse'}`}</div>
          </div>`;
        }).join('')}</div>
        <p class="text-[10px] text-gray-500 mt-1">Recency = how fast the model forgets old games. A faster setting only takes over once it has beaten Standard on ${RECENCY_MIN_EVAL.toLocaleString()}+ unseen player-games (now ${Math.round(perMarketN).toLocaleString()}).</p>`;
      }
      const pct = (x) => isNum(x) ? `${x >= 0 ? '+' : ''}${x.toFixed(1)}%` : '—';
      const w = (r, j) => (j > 0 && lxx(r.S, j, j) < 1e-9)
        ? '<td class="text-right font-mono text-gray-600" title="This stat has no such adjustment">—</td>'
        : `<td class="text-right font-mono ${r.L.fitted ? 'text-white' : 'text-gray-600'}">${j === 0 ? '×' : ''}${r.L.c[j].toFixed(j === 0 ? 3 : 2)}</td>`;
      el.innerHTML = rows.length ? `<table class="w-full min-w-[760px] text-[11px] tabular-nums"><thead><tr class="text-[10px] font-mono uppercase text-gray-500">
          <th class="text-left py-1">Market</th><th class="text-right">Player-games</th><th class="text-right">Model avg → actual</th><th class="text-right">Base fix</th><th class="text-right">Pace weight</th><th class="text-right">Defense weight</th><th class="text-right">Glass weight</th><th class="text-right">Spread fix</th><th class="text-right">Unseen-day error</th><th class="text-right pl-2">Status</th></tr></thead><tbody>
        ${rows.map(r => {
          const bias = isNum(r.projAvg) && r.projAvg > 0 ? (r.actAvg / r.projAvg - 1) * 100 : null;
          const st = !r.L.fitted ? `<span class="text-gray-500">collecting (${LEARN_MIN_TRAIN}+ needed)</span>` : r.L.active ? '<span class="text-emerald-400 font-bold">ACTIVE</span>' : r.wf.n < LEARN_MIN_EVAL ? '<span class="text-gray-400">testing</span>' : on ? '<span class="text-amber-300">not helping — off</span>' : '<span class="text-gray-500">off</span>';
          return `<tr class="border-t border-[#1B253A]/60">
            <td class="py-1.5 font-mono font-bold text-cyan-300">${escapeHtml(r.m)}</td>
            <td class="text-right font-mono text-gray-300">${r.n.toLocaleString()}</td>
            <td class="text-right font-mono text-gray-300">${r.projAvg.toFixed(1)} → ${r.actAvg.toFixed(1)} <span class="${isNum(bias) && Math.abs(bias) >= 3 ? 'text-amber-300' : 'text-gray-500'}">(${pct(bias)})</span></td>
            ${w(r, 0)}${w(r, 1)}${w(r, 2)}${w(r, 3)}
            <td class="text-right font-mono ${r.L.fitted ? 'text-white' : 'text-gray-600'}">×${r.L.s.toFixed(2)}</td>
            <td class="text-right font-mono ${isNum(r.errCut) && r.wf.n ? (r.errCut < 0 ? 'text-emerald-400' : 'text-rose-300') : 'text-gray-600'}">${r.wf.n ? pct(r.errCut) : '—'}</td>
            <td class="text-right pl-2 font-mono text-[10px]">${st}</td></tr>`;
        }).join('')}</tbody></table>` : '';
      const both = state.autoTracked.filter(r => isNum(r.rawProb) && isNum(r.modelProb) && (r.status === 'Hit' || r.status === 'Miss'));
      const eff = document.getElementById('learn-effect');
      if (eff) {
        if (both.length >= 10) {
          const br = (k) => mean(both.map(r => ((r[k] / Math.max(1e-6, 1 - (+r.pushProb || 0))) - (r.status === 'Hit' ? 1 : 0)) ** 2));
          const bRaw = br('rawProb'), bL = br('modelProb');
          eff.innerHTML = `On ${both.length} graded picks made with learning on: Brier <span class="font-mono text-white">${bRaw.toFixed(3)}</span> original → <span class="font-mono ${bL <= bRaw ? 'text-emerald-400' : 'text-rose-300'}">${bL.toFixed(3)}</span> as shown (learning${state.settings.calibration !== 'off' ? ', calibration' : ''} and the brain; lower is better). Picks are chosen by the chance shown, which tilts this comparison toward the original; the calibration check below scores every line.`;
        } else eff.textContent = both.length ? `${both.length} graded pick${both.length === 1 ? '' : 's'} made with learning on so far — the original-vs-learned comparison appears at 10.` : '';
      }
    }
