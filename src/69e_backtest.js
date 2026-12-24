    // =========================================================================
    // WALK-FORWARD BACKTESTER (v3.4.1): replays the forward ledger day by day. Same file in both sites
    // (NBA src/69e_backtest.js, NFL src/88b_backtest.js); pure functions, one loader, and the Tab 5 "Run backtest"
    // button (v3.4.2). Also: await __ironclad.ledgerBacktest() in the console, or tools/backtest.mjs on a Backup file.
    //
    //  * Walk-forward: on date T every pick and stake is fixed from pre-game fields only (model chance, the price at
    //    decision time, bankroll after T−1). Results and closes for T sit behind a gate that throws if they are asked
    //    for before T's picks are locked. Rows decided after their own start are dropped.
    //  * Bet rule: model_prob × decimal_odds − 1 ≥ min_ev (on the side with the larger EV).
    //  * Three staking tracks on the same picks: flat 1 unit; quarter-Kelly capped at 2% of bankroll; half-Kelly capped
    //    at 3%. Total stake on one game is capped at 5% of bankroll (same-game props scaled down together).
    //  * Baseline: every logged line, flat 1 unit, on the side the model gives the higher chance (no EV threshold).
    //  * Rows flagged by the data audit (spike, one-sided, missing close) are kept out of grading.
    // =========================================================================
    const BT_DEFAULTS = {
      minEv: 0.03, universe: 'scans', prob: 'site', devig: 'power', bankroll: 100, perGameCap: 0.05, sides: 'over',
      tracks: [{ id: 'flat', label: 'Flat 1 unit' }, { id: 'qk', label: '¼ Kelly, cap 2%', frac: 0.25, cap: 0.02 }, { id: 'hk', label: '½ Kelly, cap 3%', frac: 0.5, cap: 0.03 }],
      robustRuns: 50, robustDrop: 0.1, seed: 20261217, minClvN: 200, minRoiN: 1000, sports: null
    };
    const BT_EXCLUDE = ['spike', 'one-sided', 'missing-close'];

    // ---- Rows ---------------------------------------------------------------------------------------------------
    // One candidate line per row. Pre-game fields are public; outcome / close / flags are sealed until the day locks.
    // universe 'scans': every book line priced before the start (both sides); 'picks': the tracked picks (auto + paper,
    // one side, the price taken); 'auto' / 'paper': only those.
    function btRowsFromLedger(sets, cfg = {}) {
      const c = { ...BT_DEFAULTS, ...cfg };
      const out = [];
      const firstSeen = new Map();   // one row per player, stat and day: the first line the model saw
      (sets || []).forEach(set => {
        const sport = set.sport || '';
        if (c.universe === 'scans') {
          (set.scans || []).forEach(s => {
            const k = `${sport}|${s.date}|${s.athleteId}|${s.market}`;
            const prev = firstSeen.get(k);
            if (prev && prev.decidedAt <= s.decidedAt) return;
            const pick = (ps, pm) => (c.prob === 'model' ? pm ?? ps : ps);
            firstSeen.set(k, {
              id: s.id, src: 'scan', sport, date: s.date, eventId: s.eventId, start: s.start, decidedAt: s.decidedAt, player: s.player, pos: s.pos || '',
              market: s.market, line: +s.line, dec: { Over: s.overDec || null, Under: s.underDec || null },
              p: { Over: pick(s.pOver, s.pOverModel), Under: pick(s.pUnder, s.pUnderModel) },
              sealed: { outcome: s.outcome || null, close: s.close || null, flags: s.flags || [] }
            });
          });
        } else {
          // One row per pick: its FIRST decision (the price you could have bet). Keeping the last refresh instead would
          // bet near the close with knowledge of how the line moved (audit fix v3.4.4).
          const first = new Map();
          (set.decisions || []).forEach(d => {
            if (d.kind === 'read' || d.kind === 'novig') return;   // your own reads are graded on their own (77b_reads.js)
            if (c.universe === 'auto' && d.kind !== 'auto') return;
            if (c.universe === 'paper' && d.kind !== 'paper') return;
            const k = `${d.kind}|${d.ref}`;
            const prev = first.get(k);
            if (!prev || d.decidedAt < prev.decidedAt) first.set(k, d);
          });
          first.forEach(d => {
            const g = d.grade;
            out.push({
              id: d.id, src: d.kind, sport, date: d.date, eventId: d.eventId, start: d.start, decidedAt: d.decidedAt, player: d.player, pos: d.features?.pos || d.pos || '',
              market: d.market, line: +d.line, side: d.side, dec: { [d.side]: d.takenDec || null }, p: { [d.side]: d.modelProb },
              sealed: { outcome: g ? { dnp: g.result === 'void', actual: g.actual } : null, close: d.close || null, flags: d.flags || [] }
            });
          });
        }
      });
      firstSeen.forEach(r => out.push(r));
      return out.filter(r => (!c.sports || c.sports.includes(r.sport)) && (!c.markets || c.markets.includes(r.market))
        && (!c.dateFrom || r.date >= c.dateFrom) && (!c.dateTo || r.date <= c.dateTo));
    }

    // ---- Small helpers --------------------------------------------------------------------------------------------
    function btRng(seed) {   // mulberry32
      let a = seed >>> 0;
      return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    }
    function btPct(sorted, q) {
      if (!sorted.length) return null;
      const i = (sorted.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
      return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
    }
    function btResult(side, line, o) {
      if (!o) return null;
      if (o.dnp) return 'void';
      if (!Number.isFinite(+o.actual)) return null;
      if (+o.actual === +line) return 'push';
      return (side === 'Under' ? +o.actual < +line : +o.actual > +line) ? 'win' : 'loss';
    }
    // The fair close for one side at the bet's number, or null (different number, no prices, or missing).
    function btFairClose(close, side, line, method) {
      if (!close || close.status !== 'ok' || !close.fairDec || +close.line !== +line) return null;
      const m = method === 'mult' ? close.fairDec.mult : close.fairDec.power;
      const v = m && m[side === 'Under' ? 'under' : 'over'];
      return v > 1 ? v : null;
    }
    const BT_POS = (pos, sport) => {
      const p = String(pos || '').toUpperCase();
      if (sport === 'nfl') return p || '?';
      if (!p) return '?';
      if (p === 'C' || p.startsWith('C')) return 'C';
      if (/^(PG|SG|G)/.test(p)) return 'G';
      if (/^(SF|PF|F)/.test(p)) return 'F';
      return p;
    };
    // Line ranges per stat, so "low lines" can be read off directly (e.g. rebounds 2.5–4.5 vs 5.5+).
    const BT_RANGES = {
      REB: [[0, 1.5], [2.5, 4.5], [5.5, 8.5], [9.5, 99]], AST: [[0, 1.5], [2.5, 4.5], [5.5, 8.5], [9.5, 99]], '3PM': [[0, 0.5], [1.5, 1.5], [2.5, 2.5], [3.5, 99]],
      PTS: [[0, 9.5], [10.5, 19.5], [20.5, 29.5], [30.5, 99]], PRA: [[0, 19.5], [20.5, 29.5], [30.5, 39.5], [40.5, 199]], 'P+R': [[0, 14.5], [15.5, 24.5], [25.5, 199]],
      'P+A': [[0, 14.5], [15.5, 24.5], [25.5, 199]], 'R+A': [[0, 4.5], [5.5, 9.5], [10.5, 99]],
      rec: [[0, 2.5], [3.5, 4.5], [5.5, 99]], rec_yds: [[0, 29.5], [30.5, 59.5], [60.5, 999]], rush_yds: [[0, 29.5], [30.5, 59.5], [60.5, 999]],
      rush_rec_yds: [[0, 49.5], [50.5, 79.5], [80.5, 999]], pass_yds: [[0, 199.5], [200.5, 249.5], [250.5, 999]], pass_att: [[0, 29.5], [30.5, 34.5], [35.5, 99]],
      pass_cmp: [[0, 19.5], [20.5, 23.5], [24.5, 99]], rush_att: [[0, 9.5], [10.5, 14.5], [15.5, 99]], pass_rush_yds: [[0, 219.5], [220.5, 269.5], [270.5, 999]]
    };
    function btRange(market, line) {
      const rs = BT_RANGES[market];
      if (!rs) return 'all lines';
      const r = rs.find(([a, b]) => line >= a - 1e-9 && line <= b + 1e-9) || rs[rs.length - 1];
      const f = (x) => (x >= 99 ? '' : String(x));
      return r[1] >= 99 ? `${f(r[0])}+` : r[0] === r[1] ? `${r[0]}` : r[0] === 0 ? `≤${r[1]}` : `${r[0]}–${r[1]}`;
    }

    // ---- Picking (pre-game fields only) ---------------------------------------------------------------------------
    function btPick(row, minEv, sides = 'both') {
      let best = null;
      ['Over', 'Under'].forEach(side => {
        const p = row.p[side], d = row.dec[side];
        if (!(p > 0) || !(d > 1)) return;
        if (sides === 'over' && side !== 'Over') return;   // v3.5: the site bets Overs only by default
        if (row.side && row.side !== side) return;
        const ev = p * d - 1;
        if (ev >= minEv - 1e-12 && (!best || ev > best.ev)) best = { side, p, dec: d, ev };
      });
      return best;
    }
    function btFavored(row) {
      const sides = ['Over', 'Under'].filter(s => row.p[s] > 0 && (!row.side || row.side === s));
      if (!sides.length) return null;
      const side = sides.length === 2 ? (row.p.Over >= row.p.Under ? 'Over' : 'Under') : sides[0];
      return row.dec[side] > 1 ? { side, p: row.p[side], dec: row.dec[side], ev: row.p[side] * row.dec[side] - 1 } : null;
    }
    function btKellyFrac(p, dec) { return dec > 1 ? Math.max(0, (p * dec - 1) / (dec - 1)) : 0; }

    // ---- Engine ------------------------------------------------------------------------------------------------------
    // rows: from btRowsFromLedger. Returns bets per track with stakes, results, profit and CLV, in bet order.
    function btWalkForward(rows, cfg = {}, chooser = null) {
      const c = { ...BT_DEFAULTS, ...cfg };
      const choose = chooser || ((r) => btPick(r, c.minEv, c.sides));
      // The gate: sealed fields leave this closure only for a day whose picks are locked.
      const sealed = new Map(), locked = new Set();
      const pub = [];
      let late = 0, noPrice = 0, noStart = 0;
      rows.forEach(r => {
        const t = Date.parse(r.start), dAt = Date.parse(r.decidedAt);
        // No start or decision time: can't prove it was decided before the game, so it isn't used (audit fix v3.4.4).
        if (!Number.isFinite(t) || !Number.isFinite(dAt)) { noStart++; return; }
        if (dAt >= t) { late++; return; }
        sealed.set(r.id, r.sealed);
        const { sealed: _s, ...rest } = r;
        pub.push(Object.freeze(rest));
      });
      const reveal = (T, ids) => {
        if (!locked.has(T)) throw new Error(`WALK-FORWARD: results for ${T} were requested before its picks were locked`);
        return ids.map(id => sealed.get(id));
      };
      const byDate = new Map();
      pub.forEach(r => { if (!byDate.has(r.date)) byDate.set(r.date, []); byDate.get(r.date).push(r); });
      const dates = [...byDate.keys()].sort();
      const tracks = c.tracks.map(tr => ({ ...tr, bank: c.bankroll, peak: c.bankroll, maxDD: 0, bets: [] }));
      let pending = 0, excluded = 0;
      const excludedWhy = {}, quarantined = [];   // flat-track results of the bets the data audit kept out (bias check)
      const gradeQ = c.quarantine === 'grade';
      dates.forEach(T => {
        // 1) Picks for T, from pre-game fields only.
        const day = byDate.get(T).slice().sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.id < b.id ? -1 : 1));
        const picks = [];
        day.forEach(r => {
          const k = choose(r);
          if (k) picks.push({ row: r, ...k });
          else if (!['Over', 'Under'].some(s => r.dec[s] > 1)) noPrice++;
        });
        // 2) Stakes per track from the bankroll after T−1, then the 5%-per-game cap.
        const dayBank = tracks.map(tr => tr.bank);
        const stakes = tracks.map(tr => {
          const B = tr.bank;
          const raw = picks.map(k => (tr.id === 'flat' ? 1 : Math.min(tr.frac * btKellyFrac(k.p, k.dec), tr.cap) * B));
          const byGame = new Map();
          picks.forEach((k, i) => byGame.set(k.row.eventId || k.row.id, (byGame.get(k.row.eventId || k.row.id) || 0) + raw[i]));
          return raw.map((s, i) => {
            const tot = byGame.get(picks[i].row.eventId || picks[i].row.id);
            // Flat stakes are units: their cap is 5% of the starting bankroll (5 units), so a losing run can't shrink or
            // stop them (audit fix v3.4.4: 5% of a falling bankroll cut "1 unit" bets and stopped them below 0).
            const cap = c.perGameCap * (tr.id === 'flat' ? c.bankroll : B);
            return tot > cap && tot > 0 ? s * cap / tot : s;
          });
        });
        Object.freeze(picks); stakes.forEach(Object.freeze);
        locked.add(T);
        // 3) Only now: T's results and closes.
        const info = reveal(T, picks.map(k => k.row.id));
        tracks.forEach((tr, ti) => {
          picks.forEach((k, i) => {
            const s = info[i] || {};
            const why = (s.flags || []).find(f => BT_EXCLUDE.includes(f));
            const res = btResult(k.side, k.row.line, s.outcome);
            if (ti === 0) {
              if (why) { excluded++; excludedWhy[why] = (excludedWhy[why] || 0) + 1; } else if (!res) pending++;
              if (why && res && res !== 'void') quarantined.push({ res, profit: res === 'win' ? k.dec - 1 : res === 'loss' ? -1 : 0, why });
            }
            if ((why && !gradeQ) || !res || res === 'void') return;
            const stake = stakes[ti][i];
            if (!(stake > 0)) return;
            const profit = res === 'win' ? stake * (k.dec - 1) : res === 'loss' ? -stake : 0;
            const fair = why ? null : btFairClose(s.close, k.side, k.row.line, c.devig);   // a quarantined close is never used for CLV
            tr.bank += profit;
            tr.peak = Math.max(tr.peak, tr.bank);
            tr.maxDD = Math.max(tr.maxDD, tr.peak > 0 ? (tr.peak - tr.bank) / tr.peak : 0);
            tr.bets.push({ id: k.row.id, date: T, sport: k.row.sport, market: k.row.market, pos: BT_POS(k.row.pos, k.row.sport), range: btRange(k.row.market, k.row.line),
              line: k.row.line, side: k.side, p: k.p, dec: k.dec, ev: k.ev, stake, bank: dayBank[ti], res, profit, clv: fair ? k.dec / fair - 1 : null, pClose: fair ? 1 / fair : null });
          });
        });
      });
      return { tracks, dates, quarantined, counts: { rows: rows.length, late, noStart, noPrice, pending, excluded, excludedWhy } };
    }

    // ---- Metrics -----------------------------------------------------------------------------------------------------
    function btMetrics(all, c) {
      // Pushes are refunded: not turnover, not an action bet (audit fix v3.4.4). Counted separately.
      const pushes = all.filter(b => b.res === 'push').length;
      const bets = all.filter(b => b.res !== 'push');
      const n = bets.length;
      const staked = bets.reduce((a, b) => a + b.stake, 0), profit = bets.reduce((a, b) => a + b.profit, 0);
      const wins = bets.filter(b => b.res === 'win').length, losses = bets.filter(b => b.res === 'loss').length;
      const roi = staked > 0 ? profit / staked : null;
      // Standard error of a stake-weighted ROI: sqrt(Σ s²(r − ROI)²) / Σ s, with r = profit / stake per bet.
      const se = staked > 0 && n > 1 ? Math.sqrt(bets.reduce((a, b) => a + b.stake * b.stake * Math.pow(b.profit / b.stake - roi, 2), 0) * n / (n - 1)) / staked : null;
      const cl = bets.filter(b => b.clv !== null);
      const clvAvg = cl.length ? cl.reduce((a, b) => a + b.clv, 0) / cl.length : null;
      const beat = cl.length ? cl.filter(b => b.clv > 0).length / cl.length : null;
      const clvExp = cl.reduce((a, b) => a + b.stake * b.clv, 0), clvAct = cl.reduce((a, b) => a + b.profit, 0);
      return {
        bets: n, staked, profit, roi, roiSE: se, hit: wins + losses ? wins / (wins + losses) : null, wins, losses, pushes,
        clvN: cl.length, clvAvg, beatClose: beat, clvExpProfit: clvExp, clvActProfit: clvAct,
        roiLabel: n < c.minRoiN ? 'too early' : '', clvLabel: cl.length < c.minClvN ? 'too early' : ''
      };
    }
    function btRobust(bets, c, seed) {
      const rnd = btRng(seed);
      const ys = [];
      if (!bets.length) return { runs: 0, p5: null, p95: null, unstable: null };
      for (let k = 0; k < c.robustRuns; k++) {
        let st = 0, pr = 0;
        bets.forEach(b => { if (rnd() >= c.robustDrop) { st += b.stake; pr += b.profit; } });
        if (st > 0) ys.push(pr / st);
      }
      ys.sort((a, b) => a - b);
      const p5 = btPct(ys, 0.05), p95 = btPct(ys, 0.95);
      return { runs: ys.length, p5, p95, unstable: p5 !== null && p5 <= 0 && p95 >= 0 };
    }
    function btGroups(bets, c, key) {
      const m = new Map();
      bets.forEach(b => { const k = typeof key === 'function' ? key(b) : b[key]; if (!m.has(k)) m.set(k, []); m.get(k).push(b); });
      return [...m.entries()].map(([k, bs]) => ({ key: k, ...btMetrics(bs, c) })).sort((a, b) => b.bets - a.bets);
    }
    function btBreakdowns(bets, c) {
      return {
        sport: btGroups(bets, c, 'sport'), market: btGroups(bets, c, b => `${b.sport.toUpperCase()} ${b.market}`), position: btGroups(bets, c, b => `${b.sport.toUpperCase()} ${b.pos}`),
        lineRange: btGroups(bets, c, b => `${b.sport.toUpperCase()} ${b.market} ${b.range}`), side: btGroups(bets, c, 'side'),
        lineRangeSide: btGroups(bets, c, b => `${b.sport.toUpperCase()} ${b.market} ${b.range} ${b.side}`)
      };
    }
    function runBacktest(rows, cfg = {}) {
      const c = { ...BT_DEFAULTS, ...cfg };
      const strat = btWalkForward(rows, c);
      const base = btWalkForward(rows, { ...c, tracks: [c.tracks[0]] }, (r) => btFavored(r));
      const tracks = strat.tracks.map((tr, i) => ({ id: tr.id, label: tr.label, endBank: tr.bank, maxDD: tr.maxDD, ...btMetrics(tr.bets, c), robust: btRobust(tr.bets, c, c.seed + i) }));
      const bt = base.tracks[0];
      // Do the quarantined bets lose more than the kept ones? If so, the data audit is flattering the record.
      const kept = strat.tracks[0].bets.filter(b => b.res !== 'push');
      const q = strat.quarantined.filter(b => b.res !== 'push');
      const qroi = q.length ? q.reduce((a, b) => a + b.profit, 0) / q.length : null;
      const kroi = kept.length ? kept.reduce((a, b) => a + b.profit / b.stake, 0) / kept.length : null;
      // Standard error of the gap between the two groups' ROI (both groups' spreads).
      const kv = kept.length > 1 ? kept.reduce((a, b) => a + (b.profit / b.stake - kroi) ** 2, 0) / (kept.length - 1) : null;
      const qv = q.length > 1 ? q.reduce((a, b) => a + (b.profit - qroi) ** 2, 0) / (q.length - 1) : null;
      const qse = qv !== null && kv !== null ? Math.sqrt(qv / q.length + kv / kept.length) : null;
      const quarantine = { mode: c.quarantine === 'grade' ? 'grade' : 'exclude', bets: q.length, roi: qroi, keptRoi: kroi, se: qse,
        bias: qroi !== null && kroi !== null && qse !== null && qse > 0 && kroi - qroi > 2 * qse,
        byWhy: q.reduce((m, b) => { m[b.why] = (m[b.why] || 0) + 1; return m; }, {}) };
      const baseline = { id: 'baseline', label: 'Baseline: every line, model\'s side, flat', endBank: bt.bank, maxDD: bt.maxDD, ...btMetrics(bt.bets, c), robust: btRobust(bt.bets, c, c.seed + 99) };
      return {
        cfg: { minEv: c.minEv, universe: c.universe, prob: c.prob, devig: c.devig, bankroll: c.bankroll, perGameCap: c.perGameCap, minClvN: c.minClvN, minRoiN: c.minRoiN, sides: c.sides === 'both' ? 'both' : 'over', quarantine: c.quarantine === 'grade' ? 'grade' : 'exclude' },
        days: strat.dates.length, first: strat.dates[0] || null, last: strat.dates[strat.dates.length - 1] || null, counts: strat.counts, baseCounts: base.counts, quarantine,
        tracks, baseline, breakdowns: btBreakdowns(strat.tracks[0].bets, c), baselineBreakdowns: btBreakdowns(bt.bets, c),
        raw: { tracks: strat.tracks.map(tr => ({ id: tr.id, label: tr.label, bets: tr.bets })), baseline: { id: 'baseline', label: baseline.label, bets: bt.bets } }
      };
    }

    // ---- Report text ---------------------------------------------------------------------------------------------
    function btText(R) {
      const pc = (x, d = 1) => (x === null || x === undefined ? '—' : `${(x * 100).toFixed(d)}%`);
      const sg = (x, d = 1) => (x === null || x === undefined ? '—' : `${x >= 0 ? '+' : ''}${(x * 100).toFixed(d)}%`);
      const u = (x) => `${x >= 0 ? '+' : ''}${x.toFixed(2)}u`;
      const c = R.cfg;
      const roiTxt = (m) => (m.roi === null ? '—' : m.roiLabel ? `${sg(m.roi)} ± ${pc(m.roiSE)} — too early (${m.bets}/${c.minRoiN} bets; not evidence of an edge)` : `${sg(m.roi)} ± ${pc(m.roiSE)}`);
      const clvTxt = (m) => (m.clvN === 0 ? 'no closes at the same number yet' : `${sg(m.clvAvg, 2)} avg, beat the fair close ${pc(m.beatClose)} (${m.clvN} bets)${m.clvLabel ? ` — too early (${m.clvN}/${c.minClvN})` : ''}`);
      const robTxt = (r, m) => (!r.runs ? '—' : `yield ${sg(r.p5)} to ${sg(r.p95)} (5th–95th pct, ${r.runs} runs dropping 10%)${r.unstable ? ' — UNSTABLE (range includes 0)' : ''}${m.roiLabel ? ' — too early, says nothing yet' : ''}`);
      const block = (m) => [
        `  bets ${m.bets} (${m.wins}-${m.losses}${m.pushes ? `-${m.pushes}` : ''}) · hit rate ${pc(m.hit)} · staked ${m.staked.toFixed(2)}u · profit ${u(m.profit)}`,
        `  ROI ${roiTxt(m)}`,
        `  max drawdown ${pc(m.maxDD)} · bankroll ${R.cfg.bankroll}u → ${m.endBank.toFixed(2)}u`,
        `  CLV ${clvTxt(m)}`,
        `  CLV-expected profit ${u(m.clvExpProfit)} vs actual ${u(m.clvActProfit)} on the same ${m.clvN} bets`,
        `  robustness: ${robTxt(m.robust, m)}`
      ].join('\n');
      const table = (rows, title) => {
        if (!rows.length) return `${title}: no graded bets`;
        const lines = rows.map(g => `  ${String(g.key).padEnd(28)} ${String(g.bets).padStart(5)}  ${(g.roi === null ? '—' : sg(g.roi)).padStart(8)}${g.roiLabel ? '*' : ' '}  ${pc(g.hit).padStart(6)}  ${(g.clvAvg === null ? '—' : sg(g.clvAvg, 2)).padStart(8)}${g.clvLabel ? '*' : ' '}  ${pc(g.beatClose).padStart(6)}`);
        return [`${title}`, `  ${'group'.padEnd(28)} ${'bets'.padStart(5)}  ${'ROI'.padStart(8)}   ${'hit'.padStart(6)}  ${'CLV'.padStart(8)}   ${'>close'.padStart(6)}`, ...lines].join('\n');
      };
      const cnt = R.counts;
      const out = [
        `IRONCLAD QUANT — walk-forward backtest (${R.first ? `${R.first} to ${R.last}, ${R.days} days` : 'no days yet'})`,
        `Universe: ${c.universe} · chance: ${c.prob === 'model' ? 'model only (before the market check)' : 'as the site shows it'} · ${c.sides === 'both' ? 'either side' : 'Overs only'} · bet when chance × decimal − 1 ≥ ${pc(c.minEv)} · fair close: ${c.devig === 'mult' ? 'multiplicative' : 'power'} devig · ≤${pc(c.perGameCap, 0)} of bankroll per game`,
        `Rows ${cnt.rows} · no price ${cnt.noPrice} · decided after the start (dropped) ${cnt.late} · no start time (dropped) ${cnt.noStart} · picks still pending ${cnt.pending} · kept out by the data audit ${cnt.excluded}${Object.keys(cnt.excludedWhy).length ? ` (${Object.entries(cnt.excludedWhy).map(([k, v]) => `${k} ${v}`).join(', ')})` : ''}`,
        `Labels: ROI is "too early" under ${c.minRoiN} graded bets, CLV under ${c.minClvN}; an ROI marked too early is not an edge.`,
        `Quarantined bets (${R.quarantine.mode === 'grade' ? 'graded for ROI, never for CLV' : 'kept out of grading'}): ${R.quarantine.bets}${R.quarantine.bets ? ` · their flat ROI ${sg(R.quarantine.roi)} vs kept ${sg(R.quarantine.keptRoi)}${R.quarantine.bias ? ' — QUARANTINE BIAS: the audit removes losers; grade them to see the honest record' : ''}` : ''}`,
        '',
        ...R.tracks.map(m => `${m.label}\n${block(m)}`),
        '',
        `${R.baseline.label}\n${block(R.baseline)}`,
        '',
        table(R.breakdowns.sport, 'By sport (flat track; * = too early)'),
        table(R.breakdowns.market, 'By market'),
        table(R.breakdowns.position, 'By position'),
        table(R.breakdowns.lineRange, 'By line range'),
        table(R.breakdowns.side, 'Over vs Under'),
        '',
        table(R.baselineBreakdowns.lineRange, 'Baseline by line range (every logged line)'),
        table(R.baselineBreakdowns.lineRangeSide, 'Baseline by line range and side')
      ];
      return out.join('\n');
    }

    // ---- Browser loader --------------------------------------------------------------------------------------------
    // Reads this site's ledger plus the other sport's (same origin, its own IndexedDB) and runs the backtest.
    async function btLoadSport(sport) {
      if (typeof ledger !== 'undefined' && ledger.sport === sport) return ledgerExport();
      try {
        if (typeof indexedDB === 'undefined') return null;
        if (indexedDB.databases) { const list = await indexedDB.databases(); if (!list.some(d => d.name === `ironclad-ledger-${sport}`)) return null; }
        const db = await new Promise((res) => { const r = indexedDB.open(`ironclad-ledger-${sport}`); r.onsuccess = () => res(r.result); r.onerror = () => res(null); });
        if (!db) return null;
        const all = async (s) => (db.objectStoreNames.contains(s) ? ledgerIdbAll(db, s) : []);
        const out = { sport, decisions: await all('decisions'), audit: await all('audit'), scans: await all('scans') };
        db.close();
        return out;
      } catch (e) { return null; }
    }
    async function ledgerBacktest(cfg = {}) {
      const sets = (await Promise.all(['nba', 'nfl'].map(btLoadSport))).filter(Boolean);
      const report = runBacktest(btRowsFromLedger(sets, cfg), cfg);
      const text = btText(report);
      return { report, text };
    }

    // ---- The Tab 5 button -------------------------------------------------------------------------------------------
    const btUI = { busy: false, last: null };
    async function btRunUI() {
      if (btUI.busy) return;
      const $ = (id) => document.getElementById(id);
      const status = $('bt-status'), out = $('bt-out'), btn = $('bt-run');
      btUI.busy = true;
      if (btn) { btn.disabled = true; btn.textContent = 'Running…'; }
      if (status) status.textContent = 'Reading the ledger…';
      try {
        for (let i = 0; i < 50 && typeof ledger !== 'undefined' && !ledger.ready; i++) await new Promise(r => setTimeout(r, 100));
        const ev = parseFloat($('bt-minev')?.value);
        const sport = $('bt-sport')?.value || 'both';
        const cfg = { minEv: Number.isFinite(ev) ? ev / 100 : BT_DEFAULTS.minEv, universe: $('bt-universe')?.value || 'scans', prob: $('bt-prob')?.value || 'site', sides: $('bt-sides')?.value || 'over',
          sports: sport === 'both' ? null : [sport] };
        const t0 = Date.now();
        const r = await ledgerBacktest(cfg);
        btUI.last = r;
        if (out) { out.textContent = r.text; out.classList.remove('hidden'); }
        $('bt-dl')?.classList.remove('hidden');
        const f = r.report.tracks[0];
        if (status) status.textContent = !r.report.counts.rows
          ? 'Nothing logged yet: lines are recorded from v3.4.1 on, before each tip. Come back after a few nights of games.'
          : `${r.report.counts.rows} lines · ${f.bets} graded bets · ${r.report.counts.pending} still waiting on results · ${((Date.now() - t0) / 1000).toFixed(1)} s` + (f.roiLabel ? ' · too early to read ROI' : '');
      } catch (e) {
        if (status) status.textContent = `Couldn't run the backtest: ${e.message}`;
      } finally {
        btUI.busy = false;
        if (btn) { btn.disabled = false; btn.textContent = 'Run backtest'; }
      }
    }
    function btDownloadUI() {
      if (!btUI.last) return;
      const d = new Date(), p = (n) => String(n).padStart(2, '0');
      const name = `ironclad-backtest-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.txt`;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([btUI.last.text], { type: 'text/plain' }));
      a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
