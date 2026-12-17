    // =========================================================================
    // 12C. CALIBRATION (v3.2) — the model's whole probability curve, per stat
    // =========================================================================
    // On real games the model's chances were off in a steady pattern: Overs near its center and in the
    // 60s–80s hit 2–3 points more often than it said, very low lines a bit less, and players with few
    // games were too sure. This layer learns, for every stat, how often a line the model gives s% really
    // hit, and moves every chance on the curve accordingly (one map per stat, one shared map for players
    // with fewer than 10 games). It is fitted only on days before the prop's date, weighting recent days
    // more (half-life 10 days), shrunk toward "no change", and kept monotone, so a higher line is never
    // more likely than a lower one. Everything downstream (board, alt lines, ladders, long shots, picks,
    // grades, the brain) reads the calibrated curve.
    //
    // Data: every replayed day, for every player who played (3+ games, 15+ minutes) and every stat, the
    // model's raw curve (before this layer) is read at ~26 lines spread from 98% to 2% and scored against
    // the box score. Stored per day as counts in 24 chance bands (own storage key, ~4 KB a day; days older
    // than 45 days are folded into weekly totals).
    const CALIB_VERSION = 2;   // 2 = the shared thin-player map shrunk harder (v3.2.1); the season is replayed once
    const CALIB_KEY = 'ironclad.v2.calib';
    const CALIB_EDGES = [0, 0.02, 0.04, 0.07, 0.1, 0.14, 0.18, 0.22, 0.26, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.94, 0.97, 1.0001];
    const CALIB_NB = CALIB_EDGES.length - 1;
    const CALIB_TARGETS = [0.98, 0.95, 0.92, 0.88, 0.84, 0.8, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5, 0.45, 0.4, 0.35, 0.3, 0.26, 0.22, 0.18, 0.15, 0.12, 0.09, 0.07, 0.05, 0.035, 0.02];
    // kThin: the shared map for players with < 10 games is shrunk much harder. On the real season (walk-forward, 43,348 thin
    // lines) k = 500 over-corrected (a raw 90% line read 82.9%, 85.7% happened); 4,000-6,000 scored best (log loss 0.4503 -> 0.4491).
    const CALIB_CFG = { k: 500, kThin: 4000, halfLife: 10, thinGames: 10, minGames: 3, minRows: 3000 };
    const calibStore = { v: CALIB_VERSION, days: {}, rev: 1 };
    const calibMemo = new Map();

    function calibBand(s) { let b = 0; while (b < CALIB_NB - 1 && s >= CALIB_EDGES[b + 1]) b++; return b; }
    function calibEmpty() { return new Array(3 * CALIB_NB).fill(0); }   // [n per band, hits per band, sum of chances per band]
    // One player-stat: read the raw curve at lines spread across it and score each against the result y.
    function calibAddObs(arr, dist, y) {
      if (!dist || !(dist.kmax > 0) || !isNum(y)) return 0;
      const used = new Set();
      let added = 0;
      CALIB_TARGETS.forEach(t => {
        let best = null;
        for (let k = 1; k <= dist.kmax; k++) {
          const s = 1 - distCdf(dist, k - 1), d = Math.abs(s - t);
          if (!best || d < best.d) best = { k, d, s };
          if (s < t - 0.25) break;
        }
        if (!best || used.has(best.k) || best.d > 0.05) return;
        used.add(best.k);
        const b = calibBand(best.s);
        arr[b] += 1; arr[CALIB_NB + b] += y >= best.k ? 1 : 0; arr[2 * CALIB_NB + b] += best.s;
        added++;
      });
      return added;
    }
    // obs: [{ market, games, dist (raw curve), y }] for one day
    function calibCollectDay(D, obs) {
      const day = { m: {}, t: calibEmpty() };
      let rows = 0;
      obs.forEach(o => {
        const arr = o.games < CALIB_CFG.thinGames ? day.t : (day.m[o.market] || (day.m[o.market] = calibEmpty()));
        rows += calibAddObs(arr, o.dist, o.y);
      });
      const r = (a) => a.map((x, i) => (i < 2 * CALIB_NB ? Math.round(x) : Math.round(x * 100) / 100));
      Object.keys(day.m).forEach(m => { day.m[m] = r(day.m[m]); });
      day.t = r(day.t);
      const b = calibWeekBucket(D);
      if (b) { if (calibInBucket(b, D)) return 0; calibMerge(b, day); b.ds.push(D); }   // a folded week: each day is added once
      else calibStore.days[D] = rows ? day : { e: 1 };
      calibStore.rev++;
      calibMemo.clear();
      saveCalib();
      return rows;
    }
    // Days older than ~6 weeks live in weekly totals ({ f: 1, m, t, ds: [the days in it] }) under the week's last date.
    function calibWeekBucket(D) { const x = calibStore.days[weekEndKey(D)]; return x && x.f ? x : null; }
    function calibInBucket(b, D) { if (!Array.isArray(b.ds)) b.ds = []; return b.ds.includes(D); }
    function calibMerge(into, x) {
      if (!x || x.e) return into;
      Object.entries(x.m || {}).forEach(([m, a]) => { const t = into.m[m] || (into.m[m] = calibEmpty()); a.forEach((v, i) => { t[i] += v; }); });
      (x.t || []).forEach((v, i) => { into.t[i] += v; });
      return into;
    }
    function calibMarkEmpty(D) {
      if (calibDayDone(D)) return;
      const b = calibWeekBucket(D);
      if (b) b.ds.push(D); else calibStore.days[D] = { e: 1 };
      calibStore.rev++; saveCalib();
    }
    function calibDayDone(D) {
      const x = calibStore.days[D];
      if (x && !x.f) return true;
      const b = calibWeekBucket(D);
      return !!b && calibInBucket(b, D);
    }

    // Pool adjacent violators: the best non-decreasing fit (keeps the curve monotone).
    function calibPav(ys, ws) {
      const st = [];
      for (let j = 0; j < ys.length; j++) {
        st.push({ v: ys[j], w: ws[j], n: 1 });
        while (st.length > 1 && st[st.length - 2].v > st[st.length - 1].v) {
          const b = st.pop(), a = st.pop();
          st.push({ v: (a.v * a.w + b.v * b.w) / (a.w + b.w), w: a.w + b.w, n: a.n + b.n });
        }
      }
      const out = [];
      st.forEach(g => { for (let i = 0; i < g.n; i++) out.push(g.v); });
      return out;
    }
    // A map from counts: in each band, how often the line hit, shrunk toward `prior` (or toward no change) by k lines.
    function calibMapFrom(arr, prior, k = CALIB_CFG.k) {
      const xs = [], ys = [], ws = [];
      let n = 0;
      for (let b = 0; b < CALIB_NB; b++) {
        const nb = arr[b], mid = (CALIB_EDGES[b] + Math.min(1, CALIB_EDGES[b + 1])) / 2;
        const x = nb > 0 ? arr[2 * CALIB_NB + b] / nb : mid;
        xs.push(x);
        ys.push((arr[CALIB_NB + b] + k * (prior ? calibApply(prior, x) : x)) / (nb + k));
        ws.push(nb + k);
        n += nb;
      }
      return { xs, ys: calibPav(ys, ws), n };
    }
    // The calibrated chance for a raw chance s (straight line to 0 below the first band and to 1 above the last).
    function calibApply(map, s) {
      if (!map) return s;
      const { xs, ys } = map, L = xs.length - 1;
      if (s <= 0) return 0;
      if (s >= 1) return 1;
      if (s <= xs[0]) return ys[0] * s / Math.max(1e-9, xs[0]);
      if (s >= xs[L]) return ys[L] + (1 - ys[L]) * (s - xs[L]) / Math.max(1e-9, 1 - xs[L]);
      let lo = 0, hi = L;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= s) lo = mid; else hi = mid; }
      const span = xs[hi] - xs[lo];
      return span > 1e-12 ? ys[lo] + (ys[hi] - ys[lo]) * (s - xs[lo]) / span : ys[lo];
    }
    // The maps in force on date D: days before D only, recent days weighted more.
    function calibMapsFor(D) {
      if (!D) return null;
      const key = `${D}|${calibStore.rev}`;
      if (calibMemo.has(key)) return calibMemo.get(key);
      const iD = dayIndexOf(D), dec = Math.log(2) / CALIB_CFG.halfLife;
      const byM = {}, thin = calibEmpty(), pooled = calibEmpty();
      let rows = 0;
      Object.entries(calibStore.days).forEach(([d, x]) => {
        if (d >= D || !x || x.e) return;
        assertNoLeak(d, D, 'calibration maps');
        const w = Math.exp(-dec * Math.max(0, iD - dayIndexOf(d)));
        Object.entries(x.m || {}).forEach(([m, a]) => {
          const t = byM[m] || (byM[m] = calibEmpty());
          for (let i = 0; i < a.length; i++) { t[i] += w * a[i]; pooled[i] += w * a[i]; }
          for (let b = 0; b < CALIB_NB; b++) rows += a[b];
        });
        if (x.t) for (let i = 0; i < x.t.length; i++) thin[i] += w * x.t[i];
      });
      let out = null;
      if (rows >= CALIB_CFG.minRows) {
        const pooledMap = calibMapFrom(pooled, null);
        out = { byMarket: Object.fromEntries(Object.entries(byM).map(([m, a]) => [m, calibMapFrom(a, pooledMap)])), pooled: pooledMap, thin: calibMapFrom(thin, null, CALIB_CFG.kThin), rows };
      }
      if (calibMemo.size > 400) calibMemo.clear();
      calibMemo.set(key, out);
      return out;
    }
    // The calibrated version of a count distribution (same shape of object as buildCountDist).
    function calibrateDist(dist, market, games, D) {
      if (!dist || dist.type === 'point' || !(dist.kmax > 0) || state.settings?.calibration === 'off') return dist;
      const maps = calibMapsFor(D);
      if (!maps) return dist;
      const map = isNum(games) && games < CALIB_CFG.thinGames ? maps.thin : (maps.byMarket[market] || maps.pooled);
      const K = dist.kmax, Sc = new Array(K + 2);
      Sc[0] = 1;
      for (let k = 1; k <= K; k++) Sc[k] = Math.min(Sc[k - 1], clamp(calibApply(map, 1 - dist.cdf[k - 1]), 0, 1));
      Sc[K + 1] = 0;
      const pmf = new Array(K + 1), cdf = new Array(K + 1);
      let mean = 0, m2 = 0;
      for (let k = 0; k <= K; k++) { pmf[k] = Math.max(0, Sc[k] - Sc[k + 1]); cdf[k] = 1 - Sc[k + 1]; mean += k * pmf[k]; m2 += k * k * pmf[k]; }
      cdf[K] = 1;
      const variance = Math.max(0, m2 - mean * mean);
      return { type: dist.type, mean, variance, sd: Math.sqrt(variance), pmf, cdf, kmax: K, calibrated: true, raw: dist };
    }
    // The proof: every scored line of every past day, read with the map that was in force that day (days before it only),
    // against the model's raw chance. Log loss and "said vs happened" by chance band. Cached until the store changes.
    let calibWfMemo = null;
    function calibWalkForward() {
      if (calibWfMemo && calibWfMemo.rev === calibStore.rev) return calibWfMemo.out;
      const L = (p, h, k) => -(h * Math.log(clamp(p, 1e-6, 1 - 1e-6)) + (k - h) * Math.log(clamp(1 - p, 1e-6, 1 - 1e-6)));
      let n = 0, llRaw = 0, llCal = 0, days = 0;
      const bands = CALIB_WF_BANDS.map(() => [0, 0, 0, 0]);   // lines, hits, raw sum, calibrated sum
      Object.keys(calibStore.days).sort().forEach(D => {
        const x = calibStore.days[D];
        if (!x || x.e || x.f) return;
        const maps = calibMapsFor(D);
        if (!maps) return;
        days++;
        const add = (arr, map) => {
          for (let b = 0; b < CALIB_NB; b++) {
            const k = arr[b];
            if (!k) continue;
            const h = arr[CALIB_NB + b], s = arr[2 * CALIB_NB + b] / k, p = calibApply(map, s);
            n += k; llRaw += L(s, h, k); llCal += L(p, h, k);
            let j = 0;
            while (j < CALIB_WF_BANDS.length - 1 && s >= CALIB_WF_BANDS[j + 1]) j++;
            const t = bands[j]; t[0] += k; t[1] += h; t[2] += s * k; t[3] += p * k;
          }
        };
        Object.entries(x.m || {}).forEach(([m, arr]) => add(arr, maps.byMarket[m] || maps.pooled));
        if (x.t) add(x.t, maps.thin);
      });
      const out = !n ? null : { n, days, llRaw: llRaw / n, llCal: llCal / n,
        bands: bands.map((t, j) => ({ from: CALIB_WF_BANDS[j], n: t[0], raw: t[0] ? t[2] / t[0] : null, cal: t[0] ? t[3] / t[0] : null, hit: t[0] ? t[1] / t[0] : null })).filter(b => b.n > 0) };
      calibWfMemo = { rev: calibStore.rev, out };
      return out;
    }
    const CALIB_WF_BANDS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
    // For the Learning panel: what the map does at a few chances, per stat.
    function calibSummary(D) {
      const maps = calibMapsFor(D || state.todayKey);
      if (!maps) return null;
      const at = [0.05, 0.15, 0.3, 0.5, 0.7, 0.85, 0.95];
      const row = (map) => at.map(s => +calibApply(map, s).toFixed(3));
      return { rows: Math.round(maps.rows), at, pooled: row(maps.pooled), thin: row(maps.thin), byMarket: Object.fromEntries(Object.entries(maps.byMarket).map(([m, mp]) => [m, row(mp)])) };
    }

    // ---------------------------------------------------------------- storage (own key)
    function compactCalibDays(days, todayKey) {
      const cutoff = keyOfDayIndex(dayIndexOf(todayKey) - LEARN_DAILY_KEEP);
      const out = {};
      let changed = false;
      Object.keys(days).sort().forEach(k => {
        const x = days[k];
        const wk = weekEndKey(k);
        if (wk >= cutoff) { out[k] = x; return; }   // a week is only folded once it lies entirely before the cutoff
        const isTotal = !!(x && x.f);
        if (!isTotal || k !== wk) changed = true;
        const into = out[wk] || (out[wk] = { f: 1, m: {}, t: calibEmpty(), ds: [] });
        calibMerge(into, x);
        (isTotal ? (Array.isArray(x.ds) ? x.ds : []) : [k]).forEach(d => { if (!into.ds.includes(d)) into.ds.push(d); });
      });
      return { days: out, changed };
    }
    function loadCalib() {
      try {
        const raw = Persist.ok ? localStorage.getItem(CALIB_KEY) : null;
        const s = raw ? JSON.parse(raw) : null;
        if (s && s.v === CALIB_VERSION && s.days && typeof s.days === 'object') calibStore.days = s.days;
      } catch (e) { /* a lost record is rebuilt by the history replay */ }
      calibStore.rev++;
      calibMemo.clear();
    }
    let calibSaveTimer = null;
    function calibWrite() {
      if (!Persist.ok) return;
      const c = compactCalibDays(calibStore.days, state.todayKey || localDateKey());
      if (c.changed) { calibStore.days = c.days; calibStore.rev++; calibMemo.clear(); }
      const body = JSON.stringify({ v: CALIB_VERSION, savedAt: new Date().toISOString(), days: calibStore.days });
      try { localStorage.setItem(CALIB_KEY, body); }
      catch (e) {
        try { localStorage.removeItem(LOG_CACHE_KEY); localStorage.setItem(CALIB_KEY, body); }
        catch (e2) { console.warn('Calibration data not saved (storage full):', e2); }
      }
    }
    function saveCalib() { clearTimeout(calibSaveTimer); calibSaveTimer = setTimeout(() => { calibSaveTimer = null; calibWrite(); }, 700); }
    function calibFlush() { if (calibSaveTimer) { clearTimeout(calibSaveTimer); calibSaveTimer = null; calibWrite(); } }

    // ---------------------------------------------------------------- the panel (inside Learning From Past Results, Tab 5)
    function calibProofHtml() {
      let wf = null;
      try { wf = calibWalkForward(); } catch (e) { console.warn('Calibration check:', e); }
      if (!wf) return '';
      const better = wf.llCal <= wf.llRaw;
      const row = (b) => `<tr class="border-t border-[#1B253A]/60"><td class="py-0.5 pr-2 font-mono text-gray-400">${Math.round(b.from * 100)}–${Math.round(b.from * 100) + 10}%</td><td class="pr-2 text-right font-mono text-gray-500">${b.n.toLocaleString()}</td><td class="pr-2 text-right font-mono text-gray-300">${fmtPct(b.raw, 1)}</td><td class="pr-2 text-right font-mono text-white">${fmtPct(b.cal, 1)}</td><td class="text-right font-mono ${Math.abs(b.cal - b.hit) <= Math.abs(b.raw - b.hit) ? 'text-emerald-300' : 'text-amber-300'}">${fmtPct(b.hit, 1)}</td></tr>`;
      return `<div class="mt-3"><div class="text-[11px] font-semibold text-gray-200">Does it work? Every scored line of ${wf.days} past day${wf.days === 1 ? '' : 's'}, each read with the map from the days before it</div>
        <p class="text-[10px] text-gray-400 mt-0.5">${wf.n.toLocaleString()} lines · log loss <span class="font-mono text-gray-300">${wf.llRaw.toFixed(4)}</span> raw → <span class="font-mono ${better ? 'text-emerald-300' : 'text-rose-300'}">${wf.llCal.toFixed(4)}</span> calibrated (lower is better)</p>
        <table class="w-full min-w-[420px] text-[11px] tabular-nums mt-1"><thead><tr class="text-[10px] font-mono uppercase text-gray-500"><th class="text-left">Raw chance</th><th class="text-right pr-2">Lines</th><th class="text-right pr-2">Raw said</th><th class="text-right pr-2">Calibrated said</th><th class="text-right">Happened</th></tr></thead><tbody>${wf.bands.map(row).join('')}</tbody></table></div>`;
    }
    function setCalibrationMode(mode) {
      state.settings.calibration = mode === 'off' ? 'off' : 'auto';
      calibMemo.clear(); calibStore.rev++;
      Persist.schedule();
      renderCalibPanel();
      if (typeof renderAllDataViews === 'function') renderAllDataViews();
      showToast(mode === 'off' ? 'Calibration off: chances come straight from the model\'s curve.' : 'Calibration on.');
    }
    function renderCalibPanel() {
      ['auto', 'off'].forEach(m => {
        const b = document.getElementById(`calib-mode-${m}`);
        const on = state.settings.calibration !== 'off';
        if (b) b.className = (on ? 'auto' : 'off') === m ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-violet-500 text-[#07090F] transition' : 'px-2.5 py-1 rounded-lg text-[11px] font-semibold text-gray-400 hover:text-white transition';
      });
      const el = document.getElementById('calib-body');
      if (!el) return;
      const sum = calibSummary(state.todayKey);
      if (state.settings.calibration === 'off') { el.innerHTML = '<p class="text-[11px] text-amber-300">Calibration is off — every chance comes straight from the model\'s curve.</p>'; return; }
      if (!sum) { el.innerHTML = `<p class="text-[11px] text-gray-400">Collecting: it switches on once ${CALIB_CFG.minRows.toLocaleString()} scored lines from earlier days are in (the history replay adds them day by day).</p>`; return; }
      const cell = (v, s) => { const d = (v - s) * 100; return `<td class="text-right pr-2 font-mono ${Math.abs(d) < 0.5 ? 'text-gray-400' : d > 0 ? 'text-emerald-300' : 'text-rose-300'}">${(v * 100).toFixed(1)}%</td>`; };
      const row = (label, vals, cls = 'text-gray-200') => `<tr class="border-t border-[#1B253A]/60"><td class="py-1 pr-2 font-semibold ${cls}">${label}</td>${vals.map((v, i) => cell(v, sum.at[i])).join('')}</tr>`;
      const order = Object.keys(MARKET_DEFS).filter(m => sum.byMarket[m]);
      el.innerHTML = `<table class="w-full min-w-[560px] text-[11px] tabular-nums"><thead><tr class="text-[10px] font-mono uppercase text-gray-500"><th class="text-left py-1">Model said</th>${sum.at.map(s => `<th class="text-right pr-2">${Math.round(s * 100)}%</th>`).join('')}</tr></thead><tbody>
        ${row('All stats', sum.pooled, 'text-white')}${order.map(m => row(escapeHtml(m), sum.byMarket[m])).join('')}${row('Under 10 games', sum.thin, 'text-amber-200')}</tbody></table>
        <p class="text-[10px] text-gray-500 mt-1">Each cell is what a line the model gives that chance reads after calibration (green = it hit more often than the model said on earlier days, red = less). Fitted on ${sum.rows.toLocaleString()} scored lines from days before today.</p>${calibProofHtml()}`;
    }
