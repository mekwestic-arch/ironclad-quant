    // =========================================================================
    // PROP SIMULATOR, NBA inputs and the deep-dive button (v3.4.3). Engine: mcSimProp (69f_montecarlo.js).
    //  * Minutes: the model's projected minutes (blowout trim and absences included) as the average. The spread of a
    //    normal night comes from his last 15 games; the left tail mixes in a blowout (the chance a game this close or
    //    lopsided ends 18+ points apart; starters sit ≈30%, bench players can play more), foul trouble (from his fouls
    //    per game) and a 1.5% early exit.
    //  * Production: per-minute rate per stat = the model's rate × matchup factor, scaled to the model's final projection
    //    (learning included). Each stat is a negative binomial whose extra spread is measured from his game log
    //    (method of moments on counts given minutes, shrunk toward a stat-typical value worth 15 games; that value alone under 8 games).
    //  * v3.7.1: at a DraftKings line the simulated game is centered so the Over has the chance the board shows (nearly DraftKings'
    //    own). On 3,270 real lines (Dec 17-22) the uncentered version said 45.0% for the Over and 51.3% hit, and Overs it put
    //    under 30% hit 48%; its ranges held up (87% landed inside the 10th-90th band). So: a range tool, not a pick.
    // =========================================================================
    const MC_NB_SIZE = { pts: 8, reb: 7, ast: 6, tpm: 5, stl: 4, blk: 2.5 };
    function mcNbSize(games, c, rate) {
      const g = (games || []).filter(x => x.min > 0 && isNum(+x[c])).slice(0, 30);
      if (g.length < 8 || !(rate > 0)) return MC_NB_SIZE[c] || 6;
      const tm = g.reduce((a, x) => a + x.min, 0), tx = g.reduce((a, x) => a + +x[c], 0);
      const r0 = tm > 0 ? tx / tm : rate;
      let num = 0, den = 0, sumE = 0;
      g.forEach(x => { const e = r0 * x.min; num += (x[c] - e) ** 2; sumE += e; den += e * e; });
      const raw = den > 0 ? Math.max(0, (num - sumE) / den) : 0;   // 1/size from this log (0 = no spread beyond Poisson)
      // Shrunk toward the stat's typical spread (worth 15 games): 30 games alone swing the estimate a lot.
      const inv = (g.length * raw + 15 / (MC_NB_SIZE[c] || 6)) / (g.length + 15);
      return Math.min(300, Math.max(2, 1 / inv));
    }
    // The Over's chance to center on (pushes left out): only at a real DraftKings line the board priced.
    function mcAnchorFor(ev) {
      if (!ev.bookSrc || !ev.marketCheck || !isNum(ev.hitProb)) return null;
      const p = ev.hitProb / Math.max(1e-6, 1 - (ev.pushProb || 0));
      return Math.min(0.97, Math.max(0.03, ev.side === 'Under' ? 1 - p : p));
    }
    function mcPropInput(ev, opts = {}) {
      const b = ev?.build;
      if (!b || b.source !== 'espn' || !Array.isArray(b.compRows) || !(b.minutes > 0) || !ev.profile) return null;
      const P = ev.profile, games = (P.games || []).filter(x => x.min > 0);
      const raw = b.compRows.reduce((a, r) => a + r.proj, 0);
      const scale = raw > 0 && isNum(ev.proj) ? ev.proj / raw : 1;
      const comps = b.compRows.map(r => ({ c: r.c, rate: r.rate * r.factor * scale, r: mcNbSize(games, r.c, r.rate) }));
      const m15 = games.slice(0, 15).map(x => x.min);
      const mAvg = m15.length ? m15.reduce((a, v) => a + v, 0) / m15.length : b.minutes;
      const sd = m15.length > 2 ? Math.sqrt(m15.reduce((a, v) => a + (v - mAvg) ** 2, 0) / (m15.length - 1)) : 0.15 * b.minutes;
      // Blowout: final margin ~ Normal(−spread, 12.5); the chance it ends 18+ either way.
      const mu = -(isNum(ev.spread) ? ev.spread : 0), s = 12.5;
      const phi = (x) => 0.5 * (1 + mcErf(x / Math.SQRT2));
      const qBlow = (1 - phi((18 - mu) / s)) + phi((-18 - mu) / s);
      const pf = isNum(P.pfPerGame) ? P.pfPerGame : 2;
      return {
        seed: opts.seed || mcSeedFor(`${ev.id || ev.player}|${ev.market}|${ev.line}|${ev.date || ''}`), n: Math.max(10000, opts.n || 10000), line: +ev.line,
        minutes: { mean: b.minutes, sd: Math.min(sd, 0.35 * b.minutes), qExit: 0.015, qBlow, qFoul: Math.min(0.15, Math.max(0.02, 0.02 + 0.035 * (pf - 1.5))),
          blowMult: b.minutes >= 24 ? 0.7 : b.minutes <= 16 ? 1.25 : 1.0, maxMin: 48 },
        target: mcAnchorFor(ev), comps
      };
    }
    function mcErf(x) {   // Abramowitz–Stegun 7.1.26
      const t = 1 / (1 + 0.3275911 * Math.abs(x));
      const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
      return x >= 0 ? y : -y;
    }
    function mcSeedFor(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

    function mcDeepDiveHtml(ev, propId) {
      if (!mcPropInput(ev)) return '';
      return `<div id="mc-prop-box" class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs text-gray-300"><span class="font-bold text-white">Monte Carlo</span> · how widely his night can swing. A range, not a reason to pick a side.</div>
          <button id="mc-prop-run" onclick="mcPropUI('${propId}')" class="px-3 py-1.5 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-500/40 text-xs font-bold text-violet-200 transition">Simulate 10,000 games</button>
        </div>
        <div id="mc-prop-out" class="hidden"></div>
      </div>`;
    }
    async function mcPropUI(propId) {
      const btn = document.getElementById('mc-prop-run'), out = document.getElementById('mc-prop-out');
      const base = getAllProps().find(p => p.id === propId);
      if (!base || !btn || !out) return;
      const ev = evaluateQuantProp(base);
      const input = mcPropInput(ev);
      if (!input) { out.textContent = 'Needs his ESPN game log.'; out.classList.remove('hidden'); return; }
      btn.disabled = true; btn.textContent = 'Simulating…';
      try {
        const r = await mcRun('prop', input);
        if (!document.getElementById('mc-prop-out')) return;   // the deep-dive was closed
        const pc = (x) => `${(x * 100).toFixed(1)}%`;
        const model = ev.hitProb;   // already the chance for the pick's own side
        const row = (side, p, f) => `<tr><td class="py-0.5 pr-3 text-gray-400">${side} ${ev.line}</td><td class="pr-3 text-white font-bold">${pc(p)}</td><td class="pr-3">${f.dec ? f.dec.toFixed(2) : '—'}</td><td>${f.am || '—'}</td></tr>`;
        const pr = (o, d = 0) => ['p10', 'p25', 'p50', 'p75', 'p90'].map(k => `<td class="pr-3 text-white">${(+o[k]).toFixed(d)}</td>`).join('');
        const anchored = !!r.anchor && Math.abs(r.anchor.gap) < 0.02;
        out.innerHTML = `<div class="space-y-2 text-[11px] text-gray-300 font-mono">
          ${anchored ? `<div id="mc-range" class="font-sans text-xs text-gray-200">About 8 nights in 10 he lands between <strong class="text-white">${r.pct.p10}</strong> and <strong class="text-white">${r.pct.p90}</strong> ${escapeHtml(ev.market)}. The line is ${ev.line}.</div>` : `<table><thead><tr class="text-gray-500"><th class="text-left pr-3 font-normal">side</th><th class="text-left pr-3 font-normal">chance</th><th class="text-left pr-3 font-normal">fair dec</th><th class="text-left font-normal">fair odds</th></tr></thead>
            <tbody>${row('Over', r.pOver, r.fair.over)}${row('Under', r.pUnder, r.fair.under)}${r.pPush > 0 ? `<tr><td class="text-gray-400 pr-3">Push</td><td class="text-white">${pc(r.pPush)}</td><td></td><td></td></tr>` : ''}</tbody></table>`}
          <table><thead><tr class="text-gray-500"><th class="text-left pr-3 font-normal"></th><th class="text-left pr-3 font-normal">10th</th><th class="text-left pr-3 font-normal">25th</th><th class="text-left pr-3 font-normal">50th</th><th class="text-left pr-3 font-normal">75th</th><th class="text-left font-normal">90th</th></tr></thead>
            <tbody><tr><td class="pr-3 text-gray-400">${escapeHtml(ev.market)}</td>${pr(r.pct)}</tr><tr><td class="pr-3 text-gray-400">Minutes</td>${pr(r.minutes.pct, 1)}</tr></tbody></table>
          <div class="font-sans text-gray-400">Average ${r.mean.toFixed(1)}${anchored ? '' : ` (model ${(+ev.proj).toFixed(1)})`} · minutes ${r.minutes.mean.toFixed(1)} (model ${r.minutes.model.toFixed(1)}) · under 70% of his minutes in ${pc(r.minutes.pBelow70)} of games (blowouts ${pc(r.minutes.tails.blowout)}, foul trouble ${pc(r.minutes.tails.foul)}, early exit ${pc(r.minutes.tails.exit)}).</div>
          <div class="font-sans text-gray-400">${anchored ? `Centered on DraftKings: the Over has the board's ${pc(r.anchor.target)}, so this adds no opinion of its own.` : `No DraftKings line to center on, so this is the model's own guess, which has run low. Don't use it to pick a side. The board says ${pc(model)} for the ${ev.side === 'Over' ? 'Over' : 'Under'}.`} Seed ${r.seed} · ${r.n.toLocaleString()} games · ${r.inWorker ? 'background worker' : 'on the page'} · ${r.ms} ms.</div>
        </div>`;
        out.classList.remove('hidden');
      } catch (e) {
        out.textContent = `Couldn't simulate: ${e.message}`; out.classList.remove('hidden');
      } finally { btn.disabled = false; btn.textContent = 'Simulate 10,000 games'; }
    }
