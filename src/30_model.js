    // =========================================================================
    // 3. MODEL MATH (pure) — distributions, EV, Kelly, correlation, calibration
    // =========================================================================
    const MARKET_DEFS = {
      PTS: { comps: ['pts'] }, REB: { comps: ['reb'] }, AST: { comps: ['ast'] }, '3PM': { comps: ['tpm'] },
      'P+R': { comps: ['pts', 'reb'] }, 'P+A': { comps: ['pts', 'ast'] }, 'R+A': { comps: ['reb', 'ast'] },
      PRA: { comps: ['pts', 'reb', 'ast'] }, STL: { comps: ['stl'] }, BLK: { comps: ['blk'] }, 'S+B': { comps: ['stl', 'blk'] }
    };
    // How much each stat responds to the opponent's defense, the game's pace and the opponent's glass.
    // Dampened on purpose: early-season team ratings are noisy (see release notes).
    const COMP_WEIGHTS = {
      pts: { def: 0.60, pace: 1.00, glass: 0 },
      reb: { def: 0.00, pace: 0.70, glass: 0.25 },
      ast: { def: 0.50, pace: 0.90, glass: 0 },
      tpm: { def: 0.35, pace: 0.90, glass: 0 },
      stl: { def: 0.00, pace: 0.80, glass: 0 },
      blk: { def: 0.00, pace: 0.60, glass: 0 }
    };
    // Typical game-to-game coefficient of variation (prior used when history is thin or manual)
    const CV_PRIOR = { PTS: 0.28, REB: 0.33, AST: 0.40, '3PM': 0.60, 'P+R': 0.24, 'P+A': 0.25, 'R+A': 0.28, PRA: 0.22, STL: 0.70, BLK: 0.75, 'S+B': 0.60 };
    // Rough league-typical size of each stat (used to blend factors for manual combo baselines)
    const COMP_SCALE = { pts: 20, reb: 8, ast: 5, tpm: 2, stl: 1, blk: 0.8 };

    // Standard normal CDF — Abramowitz & Stegun 26.2.17 (max error < 7.5e-8)
    function normalCDF(x) {
      const t = 1 / (1 + 0.2316419 * Math.abs(x));
      const d = 0.3989422804014327 * Math.exp(-x * x / 2);
      const p = d * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
      return x > 0 ? 1 - p : p;
    }

    // Inverse standard normal CDF — Acklam's rational approximation
    function invNormalCDF(p) {
      if (!(p > 0)) return -Infinity;
      if (!(p < 1)) return Infinity;
      const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
      const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
      const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
      const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
      const pl = 0.02425, ph = 1 - pl;
      let q, r;
      if (p < pl) {
        q = Math.sqrt(-2 * Math.log(p));
        return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
      }
      if (p > ph) {
        q = Math.sqrt(-2 * Math.log(1 - p));
        return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
      }
      q = p - 0.5; r = q * q;
      return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
    }

    // Count distribution for whole-number stats: negative binomial when over-dispersed, else Poisson.
    function buildCountDist(meanVal, variance) {
      const mu = Math.max(0, +meanVal || 0);
      let v = Math.max(0, +variance || 0);
      if (mu <= 1e-9) return { type: 'point', mean: 0, variance: 0, sd: 0, pmf: [1], cdf: [1], kmax: 0 };
      const sdGuess = Math.sqrt(Math.max(v, mu));
      const kmax = Math.max(12, Math.ceil(mu + 12 * sdGuess + 10));
      const pmf = new Array(kmax + 1);
      let type;
      if (v > mu * 1.02) {
        type = 'nb';
        const r = (mu * mu) / (v - mu);
        const p = r / (r + mu);
        const log1mp = Math.log(1 - p);
        let logp = r * Math.log(p);
        pmf[0] = Math.exp(logp);
        for (let k = 1; k <= kmax; k++) { logp += Math.log((k - 1 + r) / k) + log1mp; pmf[k] = Math.exp(logp); }
      } else {
        type = 'poisson';
        v = mu;
        let logp = -mu;
        pmf[0] = Math.exp(logp);
        for (let k = 1; k <= kmax; k++) { logp += Math.log(mu / k); pmf[k] = Math.exp(logp); }
      }
      let total = 0;
      for (let k = 0; k <= kmax; k++) total += pmf[k];
      const cdf = new Array(kmax + 1);
      let acc = 0;
      for (let k = 0; k <= kmax; k++) { pmf[k] /= total; acc += pmf[k]; cdf[k] = acc; }
      cdf[kmax] = 1;
      return { type, mean: mu, variance: v, sd: Math.sqrt(v), pmf, cdf, kmax };
    }
    function distCdf(dist, k) {
      if (k < 0) return 0;
      if (k >= dist.kmax) return 1;
      return dist.cdf[Math.floor(k)];
    }
    function distPmf(dist, k) {
      if (k < 0 || k > dist.kmax || k !== Math.floor(k)) return 0;
      return dist.pmf[k];
    }
    function distQuantile(dist, q) {
      for (let k = 0; k <= dist.kmax; k++) if (dist.cdf[k] >= q) return k;
      return dist.kmax;
    }

    // Win / push / lose probabilities at a line. Whole-number lines can push.
    function lineOutcomeProbs(dist, line, side) {
      const L = +line;
      const isInt = Math.abs(L - Math.round(L)) < 1e-9;
      let win, push = 0;
      if (side === 'Under') {
        if (isInt) { push = distPmf(dist, Math.round(L)); win = distCdf(dist, Math.round(L) - 1); }
        else win = distCdf(dist, Math.floor(L));
      } else {
        if (isInt) { push = distPmf(dist, Math.round(L)); win = 1 - distCdf(dist, Math.round(L)); }
        else win = 1 - distCdf(dist, Math.floor(L));
      }
      win = clamp(win, 0, 1);
      push = clamp(push, 0, 1 - win);
      return { win, push, lose: Math.max(0, 1 - win - push) };
    }

    function expectedValue(win, push, mult) { return win * mult + push - 1; }
    function kellyFull(win, push, mult) {
      const b = mult - 1;
      if (!(b > 0)) return 0;
      const lose = Math.max(0, 1 - win - push);
      return Math.max(0, (b * win - lose) / b);
    }
    // Multiplier at which EV = 0 (accounts for pushes returning the stake)
    function fairMultiplier(win, push = 0) { return win > 0 ? (1 - push) / win : Infinity; }
    // Market's probability with an assumed vig removed (single-sided price)
    function devigProb(mult, vigPct) {
      if (!(mult > 1)) return null;
      return clamp((1 / mult) / (1 + (Math.max(0, +vigPct || 0)) / 100), 0.001, 0.999);
    }

    // ---- Correlation between parlay legs (stat-outcome correlation; Under handled in simulation) ----
    function legGameKey(l) {
      if (l.gameKey) return l.gameKey;
      return `${[String(l.team || ''), String(l.opp || '')].sort().join('|')}|${l.date || ''}`;
    }
    // The correlation the slip math uses: measured from shared games when both game logs are loaded (69_corr.js),
    // otherwise the rule below.
    function legCorrelation(a, b) { return legCorrelationInfo(a, b).rho; }
    function legCorrelationInfo(a, b) {
      const prior = legCorrelationRule(a, b);
      if (!prior) return { rho: 0, n: 0, prior: 0, source: 'rule' };
      const opp = a.team && b.team && a.team !== b.team && normalizeStr(a.player) !== normalizeStr(b.player);
      const L = !opp && typeof learnedLegCorrelation === 'function' ? learnedLegCorrelation(a, b, prior) : null;
      return L || { rho: prior, n: 0, prior, source: 'rule' };
    }
    function legCorrelationRule(a, b) {
      if (!a || !b) return 0;
      const ca = MARKET_DEFS[a.market]?.comps || [];
      const cb = MARKET_DEFS[b.market]?.comps || [];
      if (normalizeStr(a.player) === normalizeStr(b.player)) {
        return ca.some(c => cb.includes(c)) ? 0.65 : 0.30; // same player: shared minutes/role
      }
      if (legGameKey(a) !== legGameKey(b)) return 0;
      if (a.team === b.team) {
        const onlyReb = (c) => c.length === 1 && c[0] === 'reb';
        if (onlyReb(ca) && onlyReb(cb)) return -0.15; // teammates compete for the same boards
        const astNoPts = (c) => c.includes('ast') && !c.includes('pts');
        if ((astNoPts(ca) && cb.includes('pts')) || (astNoPts(cb) && ca.includes('pts'))) return 0.15; // passer feeds scorer
        if (ca.length === 1 && ca[0] === 'pts' && cb.length === 1 && cb[0] === 'pts') return -0.05; // shot competition
        return 0.05;
      }
      return 0.08; // opponents share pace / total / overtime
    }
    function choleskyLower(M) {
      const n = M.length;
      const L = Array.from({ length: n }, () => new Array(n).fill(0));
      for (let i = 0; i < n; i++) {
        for (let j = 0; j <= i; j++) {
          let s = M[i][j];
          for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
          if (i === j) { if (s <= 1e-10) return null; L[i][j] = Math.sqrt(s); }
          else L[i][j] = s / L[j][j];
        }
      }
      return L;
    }
    function gaussianDraw(rand) {
      let u = 0, v = 0;
      while (u === 0) u = rand();
      while (v === 0) v = rand();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    }
    // legs: [{ win, push, mult, side, player, team, opp, date, market, line }]
    // Returns P(every leg wins), P(no losing leg), expected return per $1, and the independence baseline.
    function simulateParlay(legs, opts = {}) {
      const n = legs.length;
      if (!n) return null;
      const indepWin = legs.reduce((a, l) => a * l.win, 1);
      let M = legs.map((a, i) => legs.map((b, j) => (i === j ? 1 : legCorrelation(a, b))));
      const correlated = M.some((row, i) => row.some((v, j) => j !== i && Math.abs(v) > 1e-9));
      if (!correlated) {
        let pNoLoss = 1, eRet = 1;
        legs.forEach(l => { pNoLoss *= (l.win + l.push); eRet *= (l.win * l.mult + l.push); });
        return { pAllWin: indepWin, pNoLoss, expectedReturn: eRet, indepWin, correlated: false, draws: 0, matrix: M };
      }
      let L = choleskyLower(M);
      let guard = 0;
      while (!L && guard++ < 12) { M = M.map((row, i) => row.map((v, j) => (i === j ? 1 : v * 0.8))); L = choleskyLower(M); }
      if (!L) L = M.map((row, i) => row.map((_, j) => (i === j ? 1 : 0)));
      const N = opts.draws || 20000;
      const seed = opts.seed ?? hashString(legs.map(l => `${l.player}|${l.market}|${l.side}|${l.line}|${l.mult}`).join('#'));
      const rand = mulberry32(seed);
      const e = new Array(n);
      let allWin = 0, noLoss = 0, payoutSum = 0;
      for (let s = 0; s < N; s++) {
        for (let i = 0; i < n; i++) e[i] = gaussianDraw(rand);
        let lost = false, mult = 1, wins = 0;
        for (let i = 0; i < n; i++) {
          let zi = 0;
          for (let k = 0; k <= i; k++) zi += L[i][k] * e[k];
          const u = normalCDF(zi);
          const leg = legs[i];
          let outcome;
          if (leg.side === 'Under') outcome = u < leg.win ? 'W' : (u < leg.win + leg.push ? 'P' : 'L');
          else outcome = u > 1 - leg.win ? 'W' : (u > 1 - leg.win - leg.push ? 'P' : 'L');
          if (outcome === 'L') { lost = true; break; }
          if (outcome === 'W') { mult *= leg.mult; wins++; }
        }
        if (!lost) { noLoss++; payoutSum += mult; if (wins === n) allWin++; }
      }
      return { pAllWin: allWin / N, pNoLoss: noLoss / N, expectedReturn: payoutSum / N, indepWin, correlated: true, draws: N, matrix: M };
    }

    // ---- Calibration & closing-line value ----
    function brierScore(pairs) {
      if (!pairs.length) return null;
      return pairs.reduce((s, x) => s + (x.p - x.y) ** 2, 0) / pairs.length;
    }
    function logLoss(pairs) {
      if (!pairs.length) return null;
      return -pairs.reduce((s, x) => { const p = clamp(x.p, 1e-4, 1 - 1e-4); return s + (x.y ? Math.log(p) : Math.log(1 - p)); }, 0) / pairs.length;
    }
    const RELIABILITY_EDGES = [0, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 1.0001];
    function reliabilityBuckets(pairs, edges = RELIABILITY_EDGES) {
      return edges.slice(0, -1).map((lo, i) => {
        const hi = edges[i + 1];
        const inB = pairs.filter(x => x.p >= lo && x.p < hi);
        const n = inB.length;
        return { lo, hi, n, avgP: n ? inB.reduce((s, x) => s + x.p, 0) / n : null, hitRate: n ? inB.reduce((s, x) => s + x.y, 0) / n : null };
      });
    }
    // CLV for one leg. lineMove > 0 means the market moved toward your side after you bet.
    // closeEvPct = EV of your bet if the (de-vigged) closing price is the true probability.
    function closingLineValue(leg, vigPct) {
      const line = +leg.line, mult = +leg.mult;
      const hasCloseLine = leg.closeLine !== '' && leg.closeLine != null && Number.isFinite(+leg.closeLine);
      const hasCloseMult = leg.closeMult !== '' && leg.closeMult != null && +leg.closeMult > 1;
      if (!hasCloseLine && !hasCloseMult) return null;
      const closeLine = hasCloseLine ? +leg.closeLine : line;
      const dir = leg.side === 'Under' ? -1 : 1;
      const lineMove = dir * (closeLine - line);
      let closeEvPct = null, priceClvPct = null, pCloseAtLine = null;
      if (hasCloseMult && mult > 1) {
        const pClose = devigProb(+leg.closeMult, vigPct);
        if (Math.abs(closeLine - line) < 1e-9) {
          pCloseAtLine = pClose;
          priceClvPct = (mult / +leg.closeMult - 1) * 100;
        } else if (+leg.sd > 0) {
          const sd = +leg.sd;
          const mu = leg.side === 'Under' ? closeLine - sd * invNormalCDF(pClose) : closeLine - sd * invNormalCDF(1 - pClose);
          const z = (line - mu) / sd;
          pCloseAtLine = leg.side === 'Under' ? normalCDF(z) : 1 - normalCDF(z);
        }
        if (isNum(pCloseAtLine)) closeEvPct = (pCloseAtLine * mult - 1) * 100;
      }
      const beatClose = isNum(closeEvPct) ? closeEvPct > 0 : (lineMove > 0 ? true : (lineMove < 0 ? false : null));
      return { lineMove, priceClvPct, closeEvPct, pCloseAtLine, beatClose };
    }
    // Flat 1-unit singles: what the model expected vs what happened (pushes excluded)
    function unitsSummary(legs) {
      let exp = 0, act = 0, n = 0;
      legs.forEach(l => {
        if (!isNum(l.modelProb) || !(+l.mult > 1)) return;
        if (l.status !== 'Hit' && l.status !== 'Miss') return;
        const pCond = clamp(l.modelProb / Math.max(1e-6, 1 - (+l.pushProb || 0)), 0, 1);
        n++;
        exp += pCond * +l.mult - 1;
        act += l.status === 'Hit' ? +l.mult - 1 : -1;
      });
      return { n, exp, act };
    }
    function hitRateAt(values, line, side) {
      let hits = 0, pushes = 0;
      values.forEach(v => {
        if (!isNum(v)) return;
        if (Math.abs(v - line) < 1e-9) { pushes++; return; }
        if (side === 'Under' ? v < line : v > line) hits++;
      });
      return { hits, pushes, n: values.filter(isNum).length };
    }
