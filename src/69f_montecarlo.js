    // =========================================================================
    // MONTE CARLO ENGINES (v3.4.3). Same file in both sites (NBA src/69f_montecarlo.js, NFL src/88c_montecarlo.js).
    //  A. Prop simulator: minutes first (with blowout, foul-trouble and early-exit left tails), then per-minute production
    //     as a negative binomial per stat (Poisson–gamma: never negative, always whole numbers); combos add the stats of
    //     the same simulated game. Over / under / push chances, fair odds, 10/25/50/75/90th percentiles.
    //  B. Bankroll simulator on the backtest's graded bets, for each staking track: bootstrap (with replacement) for the
    //     range of final profit and the percentile equity curves; shuffled order (no replacement) for drawdown risk only
    //     (final profit can't change under a shuffle); and a luck test: every bet re-played at its fair-close chance.
    // Both run in a Web Worker built from these same functions (no page freeze), with a seeded RNG (same seed = same
    // result), at least 10,000 iterations. If a browser refuses the worker, the same code runs on the page instead.
    // Everything the worker needs is inside the functions listed in MC_WORKER_FNS: no outside names.
    // =========================================================================

    // xoshiro128** seeded through splitmix32; u() in [0, 1), z() standard normal (Box–Muller).
    function mcRng(seed) {
      let x = (seed >>> 0) || 0x9E3779B9;
      const sm = () => { x = (x + 0x9E3779B9) >>> 0; let z = x; z = Math.imul(z ^ (z >>> 16), 0x85EBCA6B); z = Math.imul(z ^ (z >>> 13), 0xC2B2AE35); return (z ^ (z >>> 16)) >>> 0; };
      let a = sm(), b = sm(), c = sm(), d = sm();
      const rotl = (v, k) => (v << k) | (v >>> (32 - k));
      const u = () => {
        const r = Math.imul(rotl(Math.imul(b, 5), 7), 9) >>> 0;
        const t = b << 9;
        c ^= a; d ^= b; b ^= c; a ^= d; c ^= t; d = rotl(d, 11);
        return r / 4294967296;
      };
      let spare = null;
      const z = () => {
        if (spare !== null) { const s = spare; spare = null; return s; }
        let p, q;
        do { p = u(); } while (p <= 1e-300);
        q = u();
        const m = Math.sqrt(-2 * Math.log(p));
        spare = m * Math.sin(2 * Math.PI * q);
        return m * Math.cos(2 * Math.PI * q);
      };
      return { u, z };
    }
    function mcLgamma(x) {   // Lanczos, x > 0
      const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
      if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - mcLgamma(1 - x);
      x -= 1;
      let s = c[0];
      for (let i = 1; i < g + 2; i++) s += c[i] / (x + i);
      const t = x + g + 0.5;
      return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(s);
    }
    // Gamma(shape k, scale 1): Marsaglia–Tsang; k < 1 by the boost U^(1/k).
    function mcGamma(R, k) {
      if (!(k > 0)) return 0;
      if (k < 1) { let v; do { v = R.u(); } while (v <= 0); return mcGamma(R, k + 1) * Math.pow(v, 1 / k); }
      const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
      for (;;) {
        let x, v;
        do { x = R.z(); v = 1 + c * x; } while (v <= 0);
        v = v * v * v;
        const u = R.u();
        if (u < 1 - 0.0331 * x * x * x * x) return d * v;
        if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
      }
    }
    // Poisson(λ): multiplication below 30, Hörmann's PTRS above.
    function mcPoisson(R, lam) {
      if (!(lam > 0)) return 0;
      if (lam < 30) {
        const L = Math.exp(-lam);
        let k = 0, p = R.u();
        while (p > L) { k++; p *= R.u(); }
        return k;
      }
      const slam = Math.sqrt(lam), loglam = Math.log(lam), b = 0.931 + 2.53 * slam, a = -0.059 + 0.02483 * b;
      const invalpha = 1.1239 + 1.1328 / (b - 3.4), vr = 0.9277 - 3.6224 / (b - 2);
      for (;;) {
        const U = R.u() - 0.5, V = R.u(), us = 0.5 - Math.abs(U);
        const k = Math.floor((2 * a / us + b) * U + lam + 0.43);
        if (us >= 0.07 && V <= vr) return k;
        if (k < 0 || (us < 0.013 && V > us)) continue;
        if (Math.log(V) + Math.log(invalpha) - Math.log(a / (us * us) + b) <= -lam + k * loglam - mcLgamma(k + 1)) return k;
      }
    }
    // Negative binomial with mean mu and size r (variance mu + mu²/r): Poisson(mu × Gamma(r)/r).
    function mcNegBin(R, mu, r) {
      if (!(mu > 0)) return 0;
      if (!(r > 0) || r > 1e6) return mcPoisson(R, mu);
      return mcPoisson(R, mu * mcGamma(R, r) / r);
    }
    function mcAm(dec) {
      if (!(dec > 1) || !Number.isFinite(dec)) return null;
      return dec >= 2 ? `+${Math.round((dec - 1) * 100)}` : `${Math.round(-100 / (dec - 1))}`;
    }

    // ---- A. Prop simulator ---------------------------------------------------------------------------------------
    // p: { seed, n, line, minutes: { mean, sd, qExit, qBlow, qFoul, blowMult, maxMin }, comps: [{ c, rate (per minute), r }] }
    // p.target (v3.7.1): the chance the Over should have (pushes left out). Every rate is scaled by one factor until the simulated
    // game gives it, so the result is a range around the market's number instead of a second opinion on the side.
    function mcSimProp(p) {
      if (p.target > 0 && p.target < 1) {
        const run = (f) => mcSimProp({ ...p, target: null, comps: (p.comps || []).map(c => ({ ...c, rate: c.rate * f })) });
        const chance = (r) => r.pOver / Math.max(1e-9, 1 - r.pPush);
        let lo = 0.25, hi = 4, best = null, f = 1;
        for (let i = 0; i < 14; i++) {
          const r = run(f), gap = chance(r) - p.target;
          if (!best || Math.abs(gap) < Math.abs(best.gap)) best = { r, gap, f };
          if (Math.abs(gap) < 0.0015) break;
          if (gap < 0) lo = f; else hi = f;
          f = Math.sqrt(lo * hi);
        }
        return Object.assign(best.r, { anchor: { target: p.target, factor: best.f, gap: best.gap } });
      }
      const n = Math.max(10000, Math.floor(+p.n || 10000));
      const R = mcRng(+p.seed || 1);
      const M = p.minutes || {};
      const mean = Math.max(0, +M.mean || 0), maxMin = +M.maxMin || 48;
      const cv = Math.min(0.35, Math.max(0.05, (+M.sd || 0.15 * mean) / Math.max(1, mean)));
      const qExit = Math.min(0.2, Math.max(0, +M.qExit || 0)), qBlow = Math.min(0.6, Math.max(0, +M.qBlow || 0)), qFoul = Math.min(0.4, Math.max(0, +M.qFoul || 0));
      const blowMult = +M.blowMult || 0.7;   // starters sit in blowouts (≈0.7×); bench players can play more (>1)
      // Scale the normal-game center so the mixture's average equals the model's minutes.
      const eF = qExit * 0.25 + (1 - qExit) * (qBlow * blowMult + (1 - qBlow) * (qFoul * 0.675 + (1 - qFoul)));
      const center = eF > 0 ? mean / eF : mean;
      const comps = (p.comps || []).filter(c => c.rate > 0);
      const line = +p.line;
      const maxV = 400;
      const counts = new Uint32Array(maxV + 1), minCounts = new Uint32Array(Math.ceil(maxMin) * 4 + 1);
      let sum = 0, sum2 = 0, over = 0, under = 0, push = 0, minSum = 0, lowMin = 0, kinds = { exit: 0, blow: 0, foul: 0 };
      for (let i = 0; i < n; i++) {
        let m;
        const u = R.u();
        if (u < qExit) { m = center * 0.5 * R.u(); kinds.exit++; }
        else {
          const u2 = R.u();
          if (u2 < qBlow) { m = center * blowMult * (0.85 + 0.3 * R.u()); kinds.blow++; }
          else if (R.u() < qFoul) { m = center * (0.5 + 0.35 * R.u()); kinds.foul++; }
          else m = center * (1 + cv * R.z());
        }
        m = Math.min(maxMin, Math.max(0, m));
        minSum += m;
        if (m < 0.7 * mean) lowMin++;
        minCounts[Math.min(minCounts.length - 1, Math.round(m * 4))]++;
        let v = 0;
        for (let j = 0; j < comps.length; j++) v += mcNegBin(R, comps[j].rate * m, comps[j].r);
        if (v > maxV) v = maxV;
        counts[v]++;
        sum += v; sum2 += v * v;
        if (v > line) over++; else if (v < line) under++; else push++;
      }
      const pct = (arr, q, div = 1) => { const target = q * n; let acc = 0; for (let k = 0; k < arr.length; k++) { acc += arr[k]; if (acc >= target) return k / div; } return (arr.length - 1) / div; };
      const qs = [0.1, 0.25, 0.5, 0.75, 0.9];
      const pO = over / n, pU = under / n, pP = push / n;
      const fairDec = (pw, pl) => (pw > 0 ? 1 + pl / pw : null);   // break-even price with pushes refunded
      const mu = sum / n;
      return {
        n, seed: +p.seed || 1, line, mean: mu, sd: Math.sqrt(Math.max(0, sum2 / n - mu * mu)),
        pOver: pO, pUnder: pU, pPush: pP,
        fair: { over: { dec: fairDec(pO, pU), am: mcAm(fairDec(pO, pU)) }, under: { dec: fairDec(pU, pO), am: mcAm(fairDec(pU, pO)) } },
        pct: Object.fromEntries(qs.map(q => [`p${Math.round(q * 100)}`, pct(counts, q)])),
        minutes: { mean: minSum / n, model: mean, center, cv, pct: Object.fromEntries(qs.map(q => [`p${Math.round(q * 100)}`, pct(minCounts, q, 4)])), pBelow70: lowMin / n,
          tails: { exit: kinds.exit / n, blowout: kinds.blow / n, foul: kinds.foul / n } },
        comps: comps.map(c => ({ c: c.c, rate: c.rate, r: c.r }))
      };
    }

    // ---- B. Bankroll simulator -----------------------------------------------------------------------------------
    // p: { seed, n, points, start, luckN, tracks: [{ id, label, mode: 'add' | 'mul', items: [{ stake, frac, r, pc, dec, push }] }] }
    //   add: bankroll += stake × r (flat units); mul: bankroll ×= 1 + frac × r (Kelly: stake as a share of bankroll).
    function mcBankroll(p) {
      const N = Math.max(10000, Math.floor(+p.n || 10000));
      const LN = Math.max(10000, Math.floor(+p.luckN || 10000));
      const P0 = Math.max(10, Math.floor(+p.points || 100));
      const start = +p.start || 100;
      const R = mcRng(+p.seed || 1);
      const qs = [0.05, 0.25, 0.5, 0.75, 0.95];
      const pctOf = (sorted, q) => { if (!sorted.length) return null; const i = (sorted.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo); };
      const out = [];
      (p.tracks || []).forEach(tr => {
        const items = tr.items || [];
        const n = items.length;
        const mul = tr.mode === 'mul';
        const res = { id: tr.id, label: tr.label, mode: tr.mode, bets: n };
        if (!n) { out.push({ ...res, empty: true }); return; }
        const S = new Float64Array(n), F = new Float64Array(n), Rr = new Float64Array(n);
        items.forEach((it, i) => { S[i] = +it.stake || 0; F[i] = +it.frac || 0; Rr[i] = +it.r || 0; });
        const step = (E, i) => { if (E <= 0) return 0; const e = mul ? E * (1 + F[i] * Rr[i]) : E + S[i] * Rr[i]; return e > 0 ? e : 0; };
        let actualEnd = start;
        for (let i = 0; i < n; i++) actualEnd = step(actualEnd, i);
        // Bootstrap: n bets drawn with replacement, N times. Final profit and the equity at ~100 checkpoints.
        const P = Math.min(P0, n);
        const ck = new Int32Array(P);
        for (let j = 0; j < P; j++) ck[j] = Math.max(0, Math.round((j + 1) * n / P) - 1);
        const fin = new Float64Array(N), eq = new Float32Array(N * P);
        for (let t = 0; t < N; t++) {
          let E = start, j = 0;
          for (let i = 0; i < n; i++) {
            E = step(E, Math.floor(R.u() * n));
            while (j < P && ck[j] === i) eq[t * P + j++] = E;
          }
          fin[t] = E - start;
        }
        // Shuffle: the same bets in a random order, N times. Drawdown only.
        const perm = new Int32Array(n), dd = new Float64Array(N);
        for (let i = 0; i < n; i++) perm[i] = i;
        let finMin = Infinity, finMax = -Infinity;
        for (let t = 0; t < N; t++) {
          for (let i = n - 1; i > 0; i--) { const k = Math.floor(R.u() * (i + 1)); const s = perm[i]; perm[i] = perm[k]; perm[k] = s; }
          let E = start, peak = start, m = 0;
          for (let i = 0; i < n; i++) { E = step(E, perm[i]); if (E > peak) peak = E; const d = peak > 0 ? (peak - E) / peak : 0; if (d > m) m = d; }
          dd[t] = m;
          if (E < finMin) finMin = E; if (E > finMax) finMax = E;
        }
        const finS = Array.from(fin).sort((a, b) => a - b), ddS = Array.from(dd).sort((a, b) => a - b);
        const curves = { x: Array.from(ck, v => v + 1) };
        qs.forEach(q => { curves[`p${Math.round(q * 100)}`] = []; });
        const col = new Float64Array(N);
        for (let j = 0; j < P; j++) {
          for (let t = 0; t < N; t++) col[t] = eq[t * P + j];
          col.sort();
          qs.forEach(q => curves[`p${Math.round(q * 100)}`].push(pctOf(col, q)));
        }
        // Luck test: every bet re-played at its fair-close chance (bets with a fair close at the same number, no pushes).
        const el = items.filter(it => it.pc > 0 && it.pc < 1 && it.dec > 1 && !it.push);
        let luck = { bets: el.length, p: null };
        if (el.length) {
          const st = el.map(it => +it.stake), pc = el.map(it => +it.pc), win = el.map(it => +it.dec - 1);
          const actual = el.reduce((a, it) => a + it.stake * it.r, 0);
          let ge = 0, sumSim = 0;
          for (let t = 0; t < LN; t++) {
            let s = 0;
            for (let i = 0; i < el.length; i++) s += R.u() < pc[i] ? st[i] * win[i] : -st[i];
            sumSim += s;
            if (s >= actual - 1e-9) ge++;
          }
          luck = { bets: el.length, runs: LN, actual, meanSim: sumSim / LN, p: (ge + 1) / (LN + 1) };
        }
        out.push({
          ...res, runs: N, start, actualProfit: items.reduce((a, it) => a + (+it.stake || 0) * (+it.r || 0), 0), replayProfit: actualEnd - start,
          final: { mean: finS.reduce((a, b) => a + b, 0) / N, ...Object.fromEntries(qs.map(q => [`p${Math.round(q * 100)}`, pctOf(finS, q)])) },
          shuffleFinalSpread: finMax - finMin,   // ~0: order doesn't change the result
          drawdown: { p50: pctOf(ddS, 0.5), p95: pctOf(ddS, 0.95), ge30: ddS.filter(v => v >= 0.3).length / N, ge50: ddS.filter(v => v >= 0.5).length / N },
          curves, luck
        });
      });
      return { seed: +p.seed || 1, runs: N, tracks: out };
    }

    // ---- Worker plumbing -----------------------------------------------------------------------------------------
    const MC_WORKER_FNS = [mcRng, mcLgamma, mcGamma, mcPoisson, mcNegBin, mcAm, mcSimProp, mcBankroll];
    function mcWorkerSource() {
      return MC_WORKER_FNS.map(f => f.toString()).join('\n') + `
self.onmessage = (e) => {
  const { id, kind, payload } = e.data || {};
  try {
    const t0 = Date.now();
    const out = kind === 'prop' ? mcSimProp(payload) : kind === 'bankroll' ? mcBankroll(payload) : null;
    if (!out) throw new Error('unknown job ' + kind);
    self.postMessage({ id, ok: true, out: Object.assign(out, { ms: Date.now() - t0, inWorker: true }) });
  } catch (err) { self.postMessage({ id, ok: false, error: String((err && err.message) || err) }); }
};`;
    }
    const mcState = { worker: null, failed: false, seq: 0, pending: new Map() };
    function mcGetWorker() {
      if (mcState.worker || mcState.failed) return mcState.worker;
      try {
        const url = URL.createObjectURL(new Blob([mcWorkerSource()], { type: 'text/javascript' }));
        const w = new Worker(url);
        w.onmessage = (e) => { const j = mcState.pending.get(e.data.id); if (!j) return; mcState.pending.delete(e.data.id); if (e.data.ok) j.resolve(e.data.out); else j.reject(new Error(e.data.error)); };
        w.onerror = (e) => { mcState.failed = true; mcState.worker = null; mcState.pending.forEach(j => j.fallback()); mcState.pending.clear(); try { e.preventDefault(); } catch (x) { /* ignore */ } };
        mcState.worker = w;
      } catch (e) { mcState.failed = true; }
      return mcState.worker;
    }
    // Runs a job in the worker; falls back to running it on the page if the browser won't start one.
    function mcRun(kind, payload) {
      const inline = () => new Promise((resolve, reject) => setTimeout(() => {
        try { const t0 = Date.now(); const out = kind === 'prop' ? mcSimProp(payload) : mcBankroll(payload); resolve(Object.assign(out, { ms: Date.now() - t0, inWorker: false })); } catch (e) { reject(e); }
      }, 0));
      const w = mcGetWorker();
      if (!w) return inline();
      return new Promise((resolve, reject) => {
        const id = ++mcState.seq;
        mcState.pending.set(id, { resolve, reject, fallback: () => inline().then(resolve, reject) });
        w.postMessage({ id, kind, payload });
      });
    }

    // ---- Bankroll payload from a backtest report -------------------------------------------------------------------
    function mcBankrollPayload(report, opts = {}) {
      const raw = report?.raw?.tracks || [];
      return {
        seed: opts.seed || 20261217, n: opts.n || 10000, luckN: opts.luckN || 10000, points: 100, start: report?.cfg?.bankroll || 100,
        tracks: raw.map(tr => ({
          id: tr.id, label: tr.label, mode: tr.id === 'flat' ? 'add' : 'mul',
          items: tr.bets.map(b => ({ stake: b.stake, frac: b.bank > 0 ? b.stake / b.bank : 0, r: b.stake > 0 ? b.profit / b.stake : 0, pc: b.pClose ?? null, dec: b.dec, push: b.res === 'push' }))
        }))
      };
    }

    // ---- The Backtest panel's "Simulate bankroll" button -------------------------------------------------------------
    function mcFanSvg(c, start) {
      const W = 560, H = 150, padL = 40, padB = 18, padT = 6;
      const ys = [...c.p5, ...c.p95, start];
      const lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
      const xMax = c.x[c.x.length - 1] || 1;
      const X = (i) => padL + (W - padL - 6) * (c.x[i] / xMax), Y = (v) => padT + (H - padT - padB) * (1 - (v - lo) / span);
      const band = (a, b) => `M${c.x.map((_, i) => `${X(i).toFixed(1)},${Y(a[i]).toFixed(1)}`).join('L')}L${c.x.map((_, i) => i).reverse().map(i => `${X(i).toFixed(1)},${Y(b[i]).toFixed(1)}`).join('L')}Z`;
      const line = (a) => `M${c.x.map((_, i) => `${X(i).toFixed(1)},${Y(a[i]).toFixed(1)}`).join('L')}`;
      const tick = (v) => `<text x="${padL - 4}" y="${(Y(v) + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="#94A3B8">${v.toFixed(0)}</text>`;
      return `<svg viewBox="0 0 ${W} ${H}" class="w-full h-auto" role="img" aria-label="Equity percentiles">
        <line x1="${padL}" x2="${W - 6}" y1="${Y(start).toFixed(1)}" y2="${Y(start).toFixed(1)}" stroke="#475569" stroke-dasharray="3 3" stroke-width="1"/>
        <path d="${band(c.p95, c.p5)}" fill="#8B5CF6" fill-opacity="0.18"/>
        <path d="${band(c.p75, c.p25)}" fill="#8B5CF6" fill-opacity="0.35"/>
        <path d="${line(c.p50)}" fill="none" stroke="#C4B5FD" stroke-width="1.6"/>
        ${tick(hi)}${tick(start)}${tick(lo)}
        <text x="${W - 6}" y="${H - 4}" text-anchor="end" font-size="9" fill="#94A3B8">bet ${xMax}</text>
      </svg>`;
    }
    function mcBankrollHtml(res, minN = 200) {
      const sg = (x) => `${x >= 0 ? '+' : ''}${x.toFixed(1)}u`, pc = (x) => `${(x * 100).toFixed(1)}%`;
      const cards = res.tracks.map(t => {
        if (t.empty) return `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 text-xs text-gray-400"><div class="font-bold text-gray-200">${t.label}</div>No graded bets yet.</div>`;
        const early = t.bets < minN ? `<span class="text-amber-300"> · too early (${t.bets}/${minN} bets): these ranges say little yet</span>` : '';
        const L = t.luck;
        const luckTxt = !L.bets ? 'no bets with a fair close at the same number yet'
          : `random results at the fair-close chance matched or beat your ${sg(L.actual)} in ${pc(L.p)} of ${L.runs.toLocaleString()} runs (p = ${L.p.toFixed(3)}; average ${sg(L.meanSim)} on ${L.bets} bets)${L.bets < minN ? ' · too early' : ''}`;
        return `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 space-y-1.5 text-xs text-gray-300">
          <div class="font-bold text-gray-100">${t.label} <span class="font-normal text-gray-400">· ${t.bets} bets · actual ${sg(t.actualProfit)}</span>${early}</div>
          <div>Final profit (bootstrap, ${t.runs.toLocaleString()} runs): 5th ${sg(t.final.p5)} · 25th ${sg(t.final.p25)} · median ${sg(t.final.p50)} · 75th ${sg(t.final.p75)} · 95th ${sg(t.final.p95)}</div>
          <div>Drawdown (same bets, shuffled order): median ${pc(t.drawdown.p50)} · 95th ${pc(t.drawdown.p95)} · chance of ever hitting 30%: <strong class="text-white">${pc(t.drawdown.ge30)}</strong> · 50%: <strong class="text-white">${pc(t.drawdown.ge50)}</strong></div>
          <div>Luck test: ${luckTxt}</div>
          ${mcFanSvg(t.curves, t.start)}
          <div class="text-[10px] text-gray-500">Bankroll from ${t.start}u: 5–95th percentile (light), 25–75th (dark), median (line), bootstrap of your graded bets.</div>
        </div>`;
      }).join('');
      return `<div class="space-y-2">${cards}<p class="text-[10px] text-gray-500">Seed ${res.seed} · ${res.runs.toLocaleString()} runs per test · ${res.inWorker ? 'ran in a background worker' : 'ran on the page (this browser blocked the worker)'} · ${(res.ms / 1000).toFixed(1)} s</p></div>`;
    }
    async function mcBankrollUI() {
      const $ = (id) => document.getElementById(id);
      const btn = $('mc-bank-run'), out = $('mc-bank-out'), status = $('bt-status');
      if (!btn || btn.disabled) return;
      btn.disabled = true; btn.textContent = 'Simulating…';
      try {
        if (!btUI.last) await btRunUI();
        const rep = btUI.last?.report;
        if (!rep) throw new Error('the backtest did not run');
        const payload = mcBankrollPayload(rep);
        if (!payload.tracks.some(t => t.items.length)) {
          out.innerHTML = '<p class="text-xs text-gray-400">No graded bets yet, so there is nothing to simulate. It fills in as nights are graded.</p>';
        } else {
          const res = await mcRun('bankroll', payload);
          out.innerHTML = mcBankrollHtml(res, rep.cfg.minClvN || 200);
          mcState.lastBankroll = res;
        }
        out.classList.remove('hidden');
      } catch (e) {
        if (status) status.textContent = `Couldn't run the bankroll simulation: ${e.message}`;
      } finally { btn.disabled = false; btn.textContent = 'Simulate bankroll'; }
    }
