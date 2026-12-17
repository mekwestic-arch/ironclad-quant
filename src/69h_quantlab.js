    // =========================================================================
    // QUANT LAB (v3.4.4): a full-screen view over Tab 5 (still six tabs). Same file in both sites (NBA src/69h_quantlab.js,
    // NFL src/88d_quantlab.js). Everything is computed in the browser from the forward ledger (both sports, same origin):
    // KPI strip, actual vs CLV-expected equity, Monte Carlo fan with drawdown risk, sortable breakdowns, data health.
    // No keys, no server. Opened from Tab 5 → Backtest → "Open Quant Lab".
    // =========================================================================
    const ql = {
      open: false, sets: null, health: null, report: null, mc: null, mcSeq: 0, timer: null,
      cfg: { sport: 'both', market: 'all', minEv: 3, from: '', to: '', universe: 'scans', prob: 'site', sides: 'over', quarantine: 'exclude' },
      track: 'flat', dim: 'market', sort: { key: 'bets', dir: -1 }
    };
    const QL_DIMS = [['market', 'Market'], ['position', 'Position'], ['lineRange', 'Line range'], ['side', 'Over / Under'], ['lineRangeSide', 'Range × side'], ['sport', 'Sport']];
    const qlEsc = (s) => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const qlPc = (x, d = 1) => (x === null || x === undefined || !Number.isFinite(x) ? '—' : `${(x * 100).toFixed(d)}%`);
    const qlSg = (x, d = 1) => (x === null || x === undefined || !Number.isFinite(x) ? '—' : `${x >= 0 ? '+' : ''}${(x * 100).toFixed(d)}%`);
    const qlU = (x) => (Number.isFinite(x) ? `${x >= 0 ? '+' : ''}${x.toFixed(2)}u` : '—');
    const qlEarly = (txt) => `<span class="ml-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[9px] font-semibold whitespace-nowrap">${txt}</span>`;

    function qlShell() {
      let root = document.getElementById('ql-root');
      if (root) return root;
      root = document.createElement('div');
      root.id = 'ql-root';
      root.className = 'fixed inset-0 z-50 hidden bg-black/80';
      root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'ql-title');
      const sel = 'bg-[#07090F] border border-[#1B253A] rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none';
      root.innerHTML = `
        <div class="panel-glass w-full h-full sm:h-[calc(100%-2rem)] sm:max-w-6xl sm:mx-auto sm:my-4 sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl" style="padding-top: env(safe-area-inset-top)">
          <div class="px-4 sm:px-5 py-3 border-b border-[#1B253A] flex items-center justify-between gap-3 bg-[#0A0F1A]">
            <div class="min-w-0">
              <h2 id="ql-title" class="text-base font-extrabold text-white tracking-tight">Quant Lab</h2>
              <p class="text-[11px] text-gray-400 truncate">The forward record, replayed walk-forward. Everything here is computed in your browser.</p>
            </div>
            <button onclick="qlClose()" class="shrink-0 px-3 py-1.5 rounded-xl bg-[#07090F] hover:bg-gray-800 border border-[#1B253A] text-xs font-semibold text-gray-300" aria-label="Close Quant Lab">Close</button>
          </div>
          <div id="ql-scroll" class="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-4" style="padding-bottom: max(1rem, env(safe-area-inset-bottom))">
            <div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 flex flex-wrap items-end gap-2">
              <label class="text-[10px] text-gray-400 flex flex-col gap-1">Sport<select id="ql-sport" class="${sel}"><option value="both">NBA + NFL</option><option value="nba">NBA</option><option value="nfl">NFL</option></select></label>
              <label class="text-[10px] text-gray-400 flex flex-col gap-1">Market<select id="ql-market" class="${sel}"><option value="all">All markets</option></select></label>
              <label class="text-[10px] text-gray-400 flex flex-col gap-1">Min EV %<input id="ql-minev" type="number" step="0.5" min="-20" max="50" value="3" class="${sel} w-20" /></label>
              <label class="text-[10px] text-gray-400 flex flex-col gap-1">From<input id="ql-from" type="date" class="${sel}" /></label>
              <label class="text-[10px] text-gray-400 flex flex-col gap-1">To<input id="ql-to" type="date" class="${sel}" /></label>
              <label class="text-[10px] text-gray-400 flex flex-col gap-1">Lines<select id="ql-universe" class="${sel}"><option value="scans">Every DraftKings line</option><option value="picks">Tracked picks + slips</option><option value="paper">My paper slips</option></select></label>
              <label class="text-[10px] text-gray-400 flex flex-col gap-1">Sides<select id="ql-sides" class="${sel}"><option value="over">Overs only</option><option value="both">Overs + Unders</option></select></label>
              <label class="text-[10px] text-gray-400 flex flex-col gap-1">Chance<select id="ql-prob" class="${sel}"><option value="site">As shown</option><option value="model">Model only</option></select></label>
              <label class="text-[10px] text-gray-400 flex flex-col gap-1">Quarantined bets<select id="ql-quar" class="${sel}"><option value="exclude">Kept out</option><option value="grade">Graded (not CLV)</option></select></label>
            </div>
            <div class="flex items-center gap-1 bg-[#07090F] p-1 rounded-xl border border-[#1B253A] w-fit" role="group" aria-label="Staking">
              ${[['flat', 'Flat'], ['qk', '¼ Kelly'], ['hk', '½ Kelly']].map(([id, l]) => `<button id="ql-tr-${id}" onclick="qlSetTrack('${id}')" class="px-3 py-1 rounded-lg text-xs font-semibold transition">${l}</button>`).join('')}
            </div>
            <div id="ql-kpis" class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2"></div>
            <div class="grid lg:grid-cols-2 gap-4">
              <div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 space-y-2"><div class="text-xs font-bold text-white">Equity: actual vs CLV-expected</div><div id="ql-eq"></div></div>
              <div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 space-y-2"><div class="text-xs font-bold text-white">Monte Carlo: 10,000 bootstrap runs</div><div id="ql-fan"></div></div>
            </div>
            <div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="text-xs font-bold text-white">Breakdowns <span class="font-normal text-gray-400">· flat 1 unit · tap a column to sort</span></div>
                <div class="flex flex-wrap items-center gap-1" role="group" aria-label="Breakdown">${QL_DIMS.map(([k, l]) => `<button id="ql-dim-${k}" onclick="qlSetDim('${k}')" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition">${l}</button>`).join('')}</div>
              </div>
              <div id="ql-table" class="overflow-x-auto"></div>
            </div>
            <div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 space-y-2"><div class="text-xs font-bold text-white">Data health</div><div id="ql-health"></div></div>
          </div>
        </div>`;
      document.body.appendChild(root);
      ['ql-sport', 'ql-market', 'ql-minev', 'ql-from', 'ql-to', 'ql-universe', 'ql-sides', 'ql-prob', 'ql-quar'].forEach(id => {
        const el = document.getElementById(id);
        el.addEventListener('change', qlReadFilters); el.addEventListener('input', () => { clearTimeout(ql.timer); ql.timer = setTimeout(qlReadFilters, 350); });
      });
      root.addEventListener('click', (e) => { if (e.target === root) qlClose(); });
      document.addEventListener('keydown', (e) => { if (ql.open && e.key === 'Escape') qlClose(); });
      return root;
    }
    function qlSegment(prefix, ids, on) {
      ids.forEach(id => { const b = document.getElementById(`${prefix}${id}`); if (!b) return; const a = id === on; b.className = b.className.replace(/\s*(bg-violet-500\/25 text-violet-100|text-gray-400 hover:text-white)/g, '') + (a ? ' bg-violet-500/25 text-violet-100' : ' text-gray-400 hover:text-white'); b.setAttribute('aria-pressed', a ? 'true' : 'false'); });
    }
    async function qlOpen() {
      const root = qlShell();
      root.classList.remove('hidden');
      ql.open = true;
      document.body.style.overflow = 'hidden';
      document.getElementById('ql-kpis').innerHTML = '<p class="col-span-full text-xs text-gray-400">Reading the ledger…</p>';
      for (let i = 0; i < 50 && typeof ledger !== 'undefined' && !ledger.ready; i++) await new Promise(r => setTimeout(r, 100));
      ql.sets = (await Promise.all(['nba', 'nfl'].map(btLoadSport))).filter(Boolean);
      const mk = new Set();
      ql.sets.forEach(s => [...(s.scans || []), ...(s.decisions || [])].forEach(r => r.market && mk.add(`${s.sport}|${r.market}`)));
      const msel = document.getElementById('ql-market');
      msel.innerHTML = '<option value="all">All markets</option>' + [...mk].sort().map(k => { const [sp, m] = k.split('|'); return `<option value="${qlEsc(m)}">${sp.toUpperCase()} ${qlEsc(m)}</option>`; }).join('');
      msel.value = ql.cfg.market && [...mk].some(k => k.endsWith(`|${ql.cfg.market}`)) ? ql.cfg.market : 'all';
      qlLoadHealth();
      qlCompute();
    }
    function qlClose() {
      const root = document.getElementById('ql-root');
      if (root) root.classList.add('hidden');
      ql.open = false;
      document.body.style.overflow = '';
    }
    function qlReadFilters() {
      const v = (id) => document.getElementById(id)?.value || '';
      const ev = parseFloat(v('ql-minev'));
      ql.cfg = { sport: v('ql-sport') || 'both', market: v('ql-market') || 'all', minEv: Number.isFinite(ev) ? ev : 3, from: v('ql-from'), to: v('ql-to'),
        universe: v('ql-universe') || 'scans', prob: v('ql-prob') || 'site', sides: v('ql-sides') || 'over', quarantine: v('ql-quar') || 'exclude' };
      qlCompute();
    }
    function qlSetTrack(id) { ql.track = id; qlRenderAll(); qlRunMc(); }
    function qlSetDim(k) { ql.dim = k; qlRenderTable(); }
    function qlSortBy(k) { ql.sort = ql.sort.key === k ? { key: k, dir: -ql.sort.dir } : { key: k, dir: k === 'key' ? 1 : -1 }; qlRenderTable(); }
    function qlBtCfg() {
      const c = ql.cfg, d = (s) => (s ? s.replace(/-/g, '') : '');
      return { minEv: c.minEv / 100, universe: c.universe, prob: c.prob, sides: c.sides, quarantine: c.quarantine, sports: c.sport === 'both' ? null : [c.sport],
        markets: c.market === 'all' ? null : [c.market], dateFrom: d(c.from), dateTo: d(c.to) };
    }
    function qlCompute() {
      if (!ql.sets) return;
      const cfg = qlBtCfg();
      ql.report = runBacktest(btRowsFromLedger(ql.sets, cfg), cfg);
      ql.mc = null;
      qlRenderAll();
      qlRunMc();
    }
    async function qlRunMc() {
      const rep = ql.report;
      const fan = document.getElementById('ql-fan');
      if (!rep || !fan) return;
      const tr = rep.raw.tracks.find(t => t.id === ql.track);
      if (!tr || !tr.bets.length) { ql.mc = null; fan.innerHTML = '<p class="text-xs text-gray-400">No graded bets for these filters yet.</p>'; qlRenderKpis(); return; }
      const seq = ++ql.mcSeq;
      fan.innerHTML = '<p class="text-xs text-gray-400">Simulating 10,000 runs in the background…</p>';
      const payload = mcBankrollPayload({ ...rep, raw: { tracks: [tr] } });
      try {
        const res = await mcRun('bankroll', payload);
        if (seq !== ql.mcSeq) return;   // filters changed meanwhile
        ql.mc = res.tracks[0];
        ql.mc.inWorker = res.inWorker;
        qlRenderFan(); qlRenderKpis();
      } catch (e) { fan.innerHTML = `<p class="text-xs text-rose-300">Simulation failed: ${qlEsc(e.message)}</p>`; }
    }
    function qlRenderAll() {
      qlSegment('ql-tr-', ['flat', 'qk', 'hk'], ql.track);
      qlRenderKpis(); qlRenderEquity(); qlRenderTable(); qlRenderHealth();
      if (!ql.mc) { const f = document.getElementById('ql-fan'); if (f && !f.textContent) f.innerHTML = ''; }
    }
    function qlMetrics() { return ql.report?.tracks.find(t => t.id === ql.track) || null; }

    // ---- KPI strip ----------------------------------------------------------------------------------------------------
    function qlRenderKpis() {
      const box = document.getElementById('ql-kpis');
      const m = qlMetrics();
      if (!box || !m) return;
      const c = ql.report.cfg;
      const tile = (label, value, sub, early) => `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-2.5 min-w-0">
          <div class="text-[10px] text-gray-400 flex items-center flex-wrap gap-y-1">${label}${early ? qlEarly(early) : ''}</div>
          <div class="text-lg font-extrabold text-white tabular-nums leading-tight mt-0.5">${value}</div>
          <div class="text-[10px] text-gray-500 truncate">${sub || '&nbsp;'}</div></div>`;
      const roiEarly = m.roiLabel ? `too early ${m.bets}/${c.minRoiN}` : '';
      const clvEarly = m.clvLabel ? `too early ${m.clvN}/${c.minClvN}` : '';
      const L = ql.mc?.luck;
      box.innerHTML = [
        tile('Graded bets', m.bets.toLocaleString(), `${m.wins}-${m.losses}${m.pushes ? ` · ${m.pushes} push` : ''} · ${qlPc(m.hit)} hit`, roiEarly),
        tile('ROI ± SE', m.roi === null ? '—' : qlSg(m.roi), m.roiSE ? `± ${qlPc(m.roiSE)} · ${qlU(m.profit)}` : '', roiEarly ? 'too early: not an edge' : ''),
        tile('Avg CLV', m.clvAvg === null ? '—' : qlSg(m.clvAvg, 2), `${m.clvN} bets at the closing number`, clvEarly),
        tile('Beat close', qlPc(m.beatClose), 'bets above the fair close', clvEarly),
        tile('Max drawdown', qlPc(m.maxDD), `bankroll ${c.bankroll}u → ${m.endBank.toFixed(1)}u`, m.bets < c.minClvN ? 'too early' : ''),
        tile('Luck test p', !ql.mc ? (m.bets ? '…' : '—') : (L?.p === null || L?.p === undefined ? '—' : L.p.toFixed(3)), L?.bets ? `${L.bets} bets vs fair-close odds` : 'needs fair closes', L && L.bets < c.minClvN ? 'too early' : ''),
        tile('Days', String(ql.report.days), ql.report.first ? `${qlDay(ql.report.first)} – ${qlDay(ql.report.last)}` : 'nothing logged yet', '')
      ].join('');
    }
    function qlDay(k) { return k ? `${k.slice(4, 6)}/${k.slice(6, 8)}` : ''; }

    // ---- Chart 1: actual vs CLV-expected equity -----------------------------------------------------------------------
    function qlLineSvg(series, start, xMax) {
      const W = 640, H = 220, pl = 44, pr = 8, pt = 8, pb = 22;
      const all = series.flatMap(s => s.y).concat([start]);
      let lo = Math.min(...all), hi = Math.max(...all);
      if (hi - lo < 1) { hi += 0.5; lo -= 0.5; }
      const X = (i, n) => pl + (W - pl - pr) * (n > 1 ? i / (n - 1) : 0), Y = (v) => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo));
      const path = (y) => y.map((v, i) => `${i ? 'L' : 'M'}${X(i, y.length).toFixed(1)},${Y(v).toFixed(1)}`).join('');
      const tick = (v) => `<text x="${pl - 5}" y="${(Y(v) + 3).toFixed(1)}" text-anchor="end" font-size="10" fill="#94A3B8">${v.toFixed(0)}</text>`;
      return `<svg viewBox="0 0 ${W} ${H}" class="w-full h-auto" role="img" aria-label="Equity curves">
        <line x1="${pl}" x2="${W - pr}" y1="${Y(start).toFixed(1)}" y2="${Y(start).toFixed(1)}" stroke="#475569" stroke-dasharray="3 3"/>
        ${series.map(s => `<path d="${path(s.y)}" fill="none" stroke="${s.color}" stroke-width="${s.w || 1.8}" ${s.dash ? `stroke-dasharray="${s.dash}"` : ''} stroke-linejoin="round"/>`).join('')}
        ${tick(hi)}${tick(start)}${tick(lo)}
        <text x="${W - pr}" y="${H - 6}" text-anchor="end" font-size="10" fill="#94A3B8">bet ${xMax}</text>
      </svg>`;
    }
    function qlRenderEquity() {
      const box = document.getElementById('ql-eq');
      const rep = ql.report;
      if (!box || !rep) return;
      const tr = rep.raw.tracks.find(t => t.id === ql.track);
      if (!tr || !tr.bets.length) { box.innerHTML = '<p class="text-xs text-gray-400">No graded bets for these filters yet. Lines are logged before each tip and graded after the box scores.</p>'; return; }
      const start = rep.cfg.bankroll, n = tr.bets.length, step = Math.max(1, Math.ceil(n / 300));
      const act = [start], exp = [start];
      let a = start, e = start;
      tr.bets.forEach((b, i) => { a += b.profit; e += b.clv !== null ? b.stake * b.clv : 0; if ((i + 1) % step === 0 || i === n - 1) { act.push(a); exp.push(e); } });
      box.innerHTML = qlLineSvg([{ y: exp, color: '#94A3B8', dash: '4 3', w: 1.5 }, { y: act, color: '#C4B5FD' }], start, n) +
        `<div class="flex flex-wrap gap-3 text-[10px] text-gray-400"><span><span class="inline-block w-3 h-0.5 align-middle bg-[#C4B5FD]"></span> actual ${qlU(a - start)}</span>
        <span><span class="inline-block w-3 h-0.5 align-middle bg-[#94A3B8]"></span> CLV-expected ${qlU(e - start)} (bets closing at the same number)</span></div>`;
    }

    // ---- Chart 2: Monte Carlo fan + drawdown risk ---------------------------------------------------------------------
    function qlRenderFan() {
      const box = document.getElementById('ql-fan');
      const t = ql.mc;
      if (!box || !t) return;
      const early = t.bets < (ql.report?.cfg.minClvN || 200) ? qlEarly(`too early: ${t.bets} bets`) : '';
      box.innerHTML = mcFanSvg(t.curves, t.start) + `
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
          <div><div class="text-gray-400">Final profit 5–95th</div><div class="text-white font-bold tabular-nums">${qlU(t.final.p5)} to ${qlU(t.final.p95)}</div></div>
          <div><div class="text-gray-400">Median drawdown</div><div class="text-white font-bold tabular-nums">${qlPc(t.drawdown.p50)} <span class="text-gray-500 font-normal">· 95th ${qlPc(t.drawdown.p95)}</span></div></div>
          <div><div class="text-gray-400">P(30% drawdown)</div><div class="text-white font-bold tabular-nums">${qlPc(t.drawdown.ge30)}</div></div>
          <div><div class="text-gray-400">P(50% drawdown)</div><div class="text-white font-bold tabular-nums">${qlPc(t.drawdown.ge50)}</div></div>
        </div>
        <p class="text-[10px] text-gray-500">Fan: bootstrap of these bets (5–95th light, 25–75th dark, median line). Drawdowns: the same bets shuffled. ${t.inWorker ? 'Background worker' : 'On the page'}.${early}</p>`;
    }

    // ---- Breakdown table --------------------------------------------------------------------------------------------
    function qlRenderTable() {
      const box = document.getElementById('ql-table');
      const rep = ql.report;
      if (!box || !rep) return;
      qlSegment('ql-dim-', QL_DIMS.map(d => d[0]), ql.dim);
      const rows = (rep.breakdowns[ql.dim] || []).slice();
      if (!rows.length) { box.innerHTML = '<p class="text-xs text-gray-400 py-2">No graded bets for these filters yet.</p>'; return; }
      const { key, dir } = ql.sort;
      const val = (r) => (key === 'key' ? String(r.key) : r[key] ?? -Infinity);
      rows.sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * dir; });
      const cols = [['key', 'Group', 'text-left'], ['bets', 'Bets'], ['roi', 'ROI'], ['hit', 'Hit'], ['clvAvg', 'Avg CLV'], ['beatClose', 'Beat close'], ['profit', 'Profit']];
      const arrow = (k) => (key === k ? (dir > 0 ? ' ▲' : ' ▼') : '');
      box.innerHTML = `<table class="w-full text-[11px] tabular-nums">
        <thead><tr class="text-gray-400">${cols.map(([k, l, al]) => `<th class="${al || 'text-right'} font-semibold py-1.5 px-2 whitespace-nowrap"><button onclick="qlSortBy('${k}')" class="hover:text-white">${l}${arrow(k)}</button></th>`).join('')}</tr></thead>
        <tbody>${rows.map(r => `<tr class="border-t border-[#1B253A]">
          <td class="py-1.5 px-2 text-gray-200 whitespace-nowrap">${qlEsc(r.key)}</td>
          <td class="py-1.5 px-2 text-right text-white">${r.bets}${r.pushes ? `<span class="text-gray-500"> +${r.pushes}p</span>` : ''}</td>
          <td class="py-1.5 px-2 text-right ${r.roi > 0 ? 'text-emerald-400' : r.roi < 0 ? 'text-rose-400' : 'text-gray-300'}">${qlSg(r.roi)}${r.roiLabel ? '<span class="text-amber-300">*</span>' : ''}</td>
          <td class="py-1.5 px-2 text-right text-gray-300">${qlPc(r.hit)}</td>
          <td class="py-1.5 px-2 text-right text-gray-300">${qlSg(r.clvAvg, 2)}${r.clvLabel && r.clvN ? '<span class="text-amber-300">*</span>' : ''}</td>
          <td class="py-1.5 px-2 text-right text-gray-300">${qlPc(r.beatClose)}</td>
          <td class="py-1.5 px-2 text-right text-gray-300">${qlU(r.profit)}</td></tr>`).join('')}</tbody></table>
        <p class="text-[10px] text-gray-500 pt-1"><span class="text-amber-300">*</span> too early: under ${rep.cfg.minRoiN} bets for ROI, ${rep.cfg.minClvN} for CLV. A starred ROI is not evidence of an edge.</p>`;
    }

    // ---- Data health ----------------------------------------------------------------------------------------------------
    async function qlLoadHealth() {
      ql.health = { state: null };
      try {
        const base = typeof ledger !== 'undefined' && ledger.snapBase ? ledger.snapBase : './';
        const r = await fetch(`${base}data/snapshots/state.json`, { cache: 'no-cache' });
        if (r.ok) ql.health.state = await r.json();
      } catch (e) { /* offline or opened from disk without the published site */ }
      qlRenderHealth();
    }
    function qlRenderHealth() {
      const box = document.getElementById('ql-health');
      if (!box || !ql.sets) return;
      const recs = ql.sets.flatMap(s => [...(s.scans || []).map(r => ({ ...r, sport: s.sport })), ...(s.decisions || []).map(r => ({ ...r, sport: s.sport }))]);
      const audit = ql.sets.flatMap(s => s.audit || []);
      const st = { ok: 0, 'line-only': 0, 'one-sided': 0, missing: 0, waiting: 0 };
      const games = new Set(), gamesWithFile = new Set();
      recs.forEach(r => {
        if (r.eventId) games.add(`${r.sport}|${r.eventId}`);
        if (!r.close) st.waiting++;
        else { st[r.close.status] = (st[r.close.status] || 0) + 1; if (r.close.status !== 'missing' || !/no snapshots/.test(r.close.reason || '')) gamesWithFile.add(`${r.sport}|${r.eventId}`); }
      });
      const byKind = recs.reduce((m, r) => { (r.flags || []).forEach(k => { m[k] = (m[k] || 0) + 1; }); return m; }, {});
      byKind.leak = audit.filter(a => a.kind === 'leak').length;
      const q = ql.report?.quarantine;
      const S = ql.health?.state;
      const scanRule = typeof BOOK_PICK_MARKETS !== 'undefined'
        ? `NBA: every DraftKings line for ${BOOK_PICK_MARKETS.join(', ')}; players with 5+ games and 15+ minutes a game; players listed Out are skipped. Auto picks are ${typeof bookOversOnly === 'function' && !bookOversOnly() ? 'either side' : 'Overs only (your setting)'}. No rule by player or position.`
        : 'NFL: the free feed has prop lines but no prices, so only paper-slip legs (your typed price) can be bets. No rule by player or position.';
      const row = (l, v) => `<div class="flex justify-between gap-3 py-1 border-t border-[#1B253A] first:border-t-0"><span class="text-gray-400">${l}</span><span class="text-white tabular-nums text-right">${v}</span></div>`;
      const recent = audit.slice().sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 8);
      box.innerHTML = `<div class="grid md:grid-cols-3 gap-4 text-[11px]">
        <div>
          <div class="text-gray-300 font-semibold mb-1">Snapshots</div>
          ${row('Last snapshot run', S?.lastCommitAt ? new Date(S.lastCommitAt).toLocaleString() : 'not reachable from here')}
          ${row('Games in that run', S?.last ? `${S.last.events} games · ${S.last.props} props` : '—')}
          ${row('Games with a snapshot file', `${gamesWithFile.size} of ${games.size}`)}
          ${row('Snapshot files read this session', typeof ledger !== 'undefined' ? ledger.files.size : 0)}
        </div>
        <div>
          <div class="text-gray-300 font-semibold mb-1">Closes</div>
          ${row('Lines and picks logged', recs.length.toLocaleString())}
          ${row('Close found (priced)', st.ok)}
          ${row('Close line only (no prices)', st['line-only'])}
          ${row('Missing close', st.missing)}
          ${row('One-sided close', st['one-sided'])}
          ${row('Waiting for the start', st.waiting)}
        </div>
        <div>
          <div class="text-gray-300 font-semibold mb-1">Quarantined</div>
          ${row('Odds spikes', byKind.spike || 0)}
          ${row('One-sided markets', byKind['one-sided'] || 0)}
          ${row('Missing closes', byKind['missing-close'] || 0)}
          ${row('Leak guard refusals', byKind.leak || 0)}
          ${row('Quarantined bets (these filters)', q ? `${q.bets}${q.bets ? ` · ROI ${qlSg(q.roi)} vs kept ${qlSg(q.keptRoi)}` : ''}` : '—')}
          ${q?.bias ? `<p class="text-amber-300 pt-1">Quarantine bias: the bets kept out lose clearly more than the rest. Set "Quarantined bets" to Graded to see the honest record.</p>` : ''}
        </div>
      </div>
      <p class="text-[10px] text-gray-500 pt-2">Scan rules: ${qlEsc(scanRule)} Rows decided at or after the start, or with no start time, are dropped (${ql.report ? ql.report.counts.late + ql.report.counts.noStart : 0} here).</p>
      ${recent.length ? `<div class="pt-2 space-y-1"><div class="text-[10px] text-gray-400">Latest audit entries</div>${recent.map(a => `<div class="text-[10px] text-gray-400 truncate"><span class="text-gray-300">${qlEsc(a.kind)}</span> · ${qlEsc(a.player || '')} ${qlEsc(a.market || '')} ${qlEsc(a.date || '')} · ${qlEsc(a.detail || '')}</div>`).join('')}</div>` : ''}`;
    }
