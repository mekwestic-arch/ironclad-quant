    // =========================================================================
    // DANCING IN THE DARK — long-shot odds (v3.1), Tab 4.
    //  • Tonight's long shots: big-night milestones (35+ points, 6+ threes,
    //    12+ assists…) that the model still gives a real chance, ranked by how
    //    far tonight's setup lifts them above his usual night. Fair odds only
    //    (no book feed): type your book's price to see the EV, or add it to the board.
    //  • Catching fire: live pace done right. A straight "tick rate" multiplies
    //    the first minutes out (18 points in the 1st quarter = "on pace for 72");
    //    here the pregame read is blended with what he's doing tonight, the game
    //    clock and blowout/foul risk, and turned into live chances at the milestones.
    //  • Record: every play shown at tip is graded from the box score. Past days
    //    are replayed walk-forward (77_history.js), and every milestone the scan
    //    saw is scored, to check the model's long-shot chances against what happened.
    //  • Tail check (v3.1.1): on real games the model's raw tail chances ran high
    //    (it said 11.9% where 7.5% happened) while his usual night ran a little low,
    //    so every chance shown here blends the two on the log-odds scale, with the
    //    blend re-fitted each day from the days before it (see darkCheckParams).
    //  • Alt lines (v3.1.2, retuned v3.1.3): the Prop Board's alt lines above the
    //    model's center get the same check, fading out toward the center (propLineProbs).
    // =========================================================================
    const DARK_VERSION = 3;   // 2 = chances are tail-checked (v3.1.1); 3 = read from the calibrated model (v3.2); older days are replayed once
    const DARK_KEY = 'ironclad.v2.dark';
    const DARK_MARKETS = ['PTS', '3PM', 'REB', 'AST', 'PRA'];
    const DARK_RUNGS = {
      PTS: [20, 25, 30, 35, 40, 45, 50, 55, 60],
      '3PM': [3, 4, 5, 6, 7, 8, 9, 10],
      REB: [8, 10, 12, 14, 16, 18, 20],
      AST: [6, 8, 10, 12, 14, 16],
      PRA: [30, 35, 40, 45, 50, 55, 60, 65, 70]
    };
    // minP..maxP = the long-shot zone (fair +233 to +2400). A "setup" needs the model 15%+ above his usual night;
    // the lift used for ranking is capped at 4x (a role change the books also see shouldn't top the list on its own).
    const DARK_CFG = { minP: 0.04, maxP: 0.30, minLift: 1.15, liftCap: 4, top: 12, minMinutes: 20, liveMinMinutes: 12, keepDays: 150, cushion: 1.10 };
    const DARK_BANDS = [0.04, 0.07, 0.10, 0.14, 0.19, 0.245, 0.3001];
    // Live blend: the pregame per-minute rate counts as kf × his projected minutes of evidence; his share of the
    // game's minutes starts from the projection and is worth 24 game-minutes.
    const DARK_LIVE = { pollMs: 45000, idleMs: 5 * 60000, shareW: 24, kf: { PTS: 2.0, REB: 2.0, AST: 2.0, '3PM': 3.0, PRA: 2.0 } };
    const DARK_NAMES = { PTS: 'points', '3PM': 'threes', REB: 'rebounds', AST: 'assists', PRA: 'pts+reb+ast' };
    const DARK_LOG_FIELDS = ['date', 'player', 'athleteId', 'team', 'opp', 'market', 'k', 'p', 'pb', 'proj', 'src', 'status', 'actualStat', 'lockedAt', 'pm'];
    // Tail check: checked = σ( logit(his usual) + a + w·(logit(model) − logit(his usual)) ).
    // w = how much of tonight's read to trust over his usual night, a = an overall level shift. Both start where they fit
    // the 2026-27 season's real games (w 0.4, a −0.08; fitted on Nov 1–20, tested on Nov 21–Dec 10) and are re-fitted
    // every day from the days before it: one Newton step from that start on the stored per-day sums, with a prior worth
    // roughly 2,000 milestones so a few days can't swing it.
    const DARK_CHECK = { w0: 0.4, a0: -0.08, prior: 300, wMin: 0, wMax: 1, aMin: -0.6, aMax: 0.4 };

    const darkStore = { days: {}, log: [], rev: 0 };
    const darkState = { reads: [], plays: [], builtFrom: null, lastRun: 0, dateKey: '', market: 'ALL', sort: 'setup', all: false, view: [], open: new Set() };
    const darkLive = { day: '', games: new Map(), rows: new Map(), fetchedAt: new Map(), finals: new Set(), pre: new Map(), byPlayer: new Map(), view: [],
      timer: null, busy: false, lastAt: null, lastPoll: 0, error: '' };
    // Live data belongs to one slate: start clean when the calendar day changes.
    function darkLiveDay() {
      const today = state.todayKey;
      if (darkLive.day === today) return;
      darkLive.day = today;
      [darkLive.games, darkLive.rows, darkLive.fetchedAt, darkLive.pre, darkLive.byPlayer].forEach(m => m.clear());
      darkLive.finals.clear(); darkLive.view = []; darkLive.lastAt = null; darkLive.error = '';
    }

    // ---------------------------------------------------------------- math (pure)
    function darkTail(dist, k) { return dist ? clamp(1 - distCdf(dist, k - 1), 0, 1) : 0; }
    // Expected log growth for a Kelly bettor offered odds that are fair to q when the truth is p (0 unless p > q).
    function darkKL(p, q) {
      if (!(p > q) || !(q > 0) || !(p < 1)) return 0;
      return p * Math.log(p / q) + (1 - p) * Math.log((1 - p) / (1 - q));
    }
    const darkLogit = (x) => { const c = clamp(x, 0.002, 0.998); return Math.log(c / (1 - c)); };
    const darkSigmoid = (z) => 1 / (1 + Math.exp(-z));
    function darkCheckWith(pm, pb, cp) { return darkSigmoid(darkLogit(pb) + cp.a + cp.w * (darkLogit(pm) - darkLogit(pb))); }
    // One milestone's share of the day's fit sums at the start point: [n, grad a, grad w, H aa, H aw, H ww] of the log loss
    function darkFitAdd(t, pm, pb, y) {
      const x2 = darkLogit(pb), d = darkLogit(pm) - x2;
      const p0 = darkSigmoid(x2 + DARK_CHECK.a0 + DARK_CHECK.w0 * d), r = p0 - y, h = p0 * (1 - p0);
      t[0]++; t[1] += r; t[2] += r * d; t[3] += h; t[4] += h * d; t[5] += h * d * d;
    }
    // The tail check in force on day D: fitted from the days before D only (walk-forward).
    const darkCheckMemo = new Map();
    function darkCheckParams(D) {
      const key = `${D}|${darkStore.rev}`;
      const hit = darkCheckMemo.get(D);
      if (hit && hit.key === key) return hit.cp;
      const t = [0, 0, 0, 0, 0, 0];
      Object.entries(darkStore.days).forEach(([d, x]) => { if (d < D && x && x.v === DARK_VERSION && Array.isArray(x.t)) x.t.forEach((v, i) => { t[i] += +v || 0; }); });
      const P = DARK_CHECK.prior, haa = t[3] + P, haw = t[4], hww = t[5] + P, det = haa * hww - haw * haw;
      let a = DARK_CHECK.a0, w = DARK_CHECK.w0;
      if (t[0] > 0 && det > 0) { a -= (hww * t[1] - haw * t[2]) / det; w -= (haa * t[2] - haw * t[1]) / det; }
      const cp = { a: clamp(a, DARK_CHECK.aMin, DARK_CHECK.aMax), w: clamp(w, DARK_CHECK.wMin, DARK_CHECK.wMax), n: t[0] };
      if (darkCheckMemo.size > 400) darkCheckMemo.clear();
      darkCheckMemo.set(D, { key, cp });
      return cp;
    }
    // Used by the engine (60_engine.js) for long shots added to the board from this section.
    function darkTailCheck(pm, pb, D) { return darkCheckWith(pm, pb, darkCheckParams(D)); }

    // ---------------------------------------------------------------- alt lines on the Prop Board (v3.1.2)
    // The board's alt lines (the Alt-Line Ladder, a line typed in the custom-alt box, a slip leg moved off the posted
    // line) get the same tail check: well above the model's center its raw chances run high. The checked chance is
    // blended in at ALT_TAIL.strength where the raw chance is at or below ALT_TAIL.full, and the blend fades out by
    // ALT_TAIL.none, so lines near the model's center keep the core model's numbers exactly (the posted line itself is
    // never touched). v3.1.3: the shape that fit real alt lines best (316,271 lines from 2,118 player-games, Nov 19 -
    // Dec 11; the v3.1.2 shape {full 0.30, strength 1} over-corrected raw chances of 20-40%).
    const ALT_TAIL = { full: 0.10, none: 0.45, strength: 0.8 };
    const altUsualMemo = new WeakMap();
    function altUsualFor(profile, market) {
      if (!profile || typeof profile !== 'object') return null;
      let m = altUsualMemo.get(profile);
      if (!m) { m = new Map(); altUsualMemo.set(profile, m); }
      if (!m.has(market)) m.set(market, darkUsual(profile, market));
      return m.get(market);
    }
    function altFade(s) {
      if (s <= ALT_TAIL.full) return ALT_TAIL.strength;
      if (s >= ALT_TAIL.none) return 0;
      const t = (ALT_TAIL.none - s) / (ALT_TAIL.none - ALT_TAIL.full);
      return ALT_TAIL.strength * t * t * (3 - 2 * t);
    }
    // [P(X >= K-1), P(X >= K)] after the check, kept non-increasing in K (a lower line is never less likely).
    // Past the check's log-odds floor (both reads under 0.2%) there is nothing to blend, so the raw chance stands.
    function altSurvPair(dist, usualDist, K, cp) {
      let before = 1, run = 1;
      for (let j = 1; j <= K; j++) {
        const s = clamp(1 - distCdf(dist, j - 1), 0, 1);
        const lam = altFade(s);
        let v = s;
        if (lam > 0) {
          const u = darkTail(usualDist, j);
          if (s >= 0.002 || u >= 0.002) v = s + lam * (darkCheckWith(s, u, cp) - s);
        }
        before = run;
        run = Math.min(run, v);
      }
      return [before, run];
    }
    // The model's chance at one line of a prop, before the brain. pr = { dist, profile, source, market, date, ownLine, tailCheck }.
    // The prop's own line keeps the board's numbers (a long shot from this section keeps its tail check); any other line is an
    // alt line and is tail-checked as above. Returns lineOutcomeProbs' shape plus { raw } (the unchecked win) when a check applied.
    function propLineProbs(pr, line, side) {
      const L = +line;
      const lp = lineOutcomeProbs(pr.dist, L, side);
      const own = !isNum(+pr.ownLine) || Math.abs(L - +pr.ownLine) < 1e-9;
      const tc = pr.tailCheck;
      if (own) {
        if (!(tc && tc.market === pr.market && +tc.k - 0.5 === L && isNum(+tc.pb))) return lp;
        const D = pr.date || state.todayKey;
        if (side === 'Over') { const c = darkTailCheck(lp.win, +tc.pb, D); return { win: c, push: 0, lose: 1 - c, raw: lp.win, kind: 'long shot' }; }
        const c = darkTailCheck(lineOutcomeProbs(pr.dist, L, 'Over').win, +tc.pb, D);   // half line: no push
        return { win: 1 - c, push: 0, lose: c, raw: lp.win, kind: 'long shot' };
      }
      const usual = pr.source === 'espn' ? altUsualFor(pr.profile, pr.market) : null;
      if (!usual || !pr.dist || !(pr.dist.kmax > 0)) return lp;
      const isInt = Math.abs(L - Math.round(L)) < 1e-9;
      const K = isInt ? Math.round(L) + 1 : Math.floor(L) + 1;   // the Over wins at K or more
      if (clamp(1 - distCdf(pr.dist, K - 1), 0, 1) > ALT_TAIL.none) return lp;   // near or below the center: unchanged
      const [sPush, sWin] = altSurvPair(pr.dist, usual.dist, K, darkCheckParams(pr.date || state.todayKey));
      let win = side === 'Under' ? 1 - (isInt ? sPush : sWin) : sWin;
      win = clamp(win, 0, 1);
      const push = isInt ? clamp(sPush - sWin, 0, 1 - win) : 0;
      return { win, push, lose: Math.max(0, 1 - win - push), raw: lp.win, kind: 'alt line' };
    }
    // Decimal payout -> American odds number (+455 / -203)
    function darkAmerican(dec) {
      if (!(dec > 1)) return null;
      return dec >= 2 ? Math.round((dec - 1) * 100) : -Math.round(100 / (dec - 1));
    }
    function fmtAmerican(dec) {
      const a = darkAmerican(dec);
      if (a === null) return '—';
      if (a >= 1000) return `+${Math.round(a / 10) * 10}`;
      if (a >= 100) return `+${Math.round(a / 5) * 5}`;
      return String(a);
    }
    function darkFair(p) { return p > 0 ? fmtAmerican(1 / p) : '—'; }
    // "+450", "450", "-120" (American) or "5.5" (decimal) -> decimal payout, or null
    function parseBookOdds(raw) {
      const s = String(raw ?? '').trim().replace(/\s+/g, '').replace(/^−/, '-');
      if (!/^[+-]?\d+(\.\d+)?$/.test(s)) return null;
      const n = parseFloat(s);
      if (!Number.isFinite(n)) return null;
      if (/^[+-]/.test(s) || Math.abs(n) >= 100) {
        if (n >= 100) return 1 + n / 100;
        if (n <= -100) return 1 + 100 / Math.abs(n);
        return null;
      }
      return n > 1 ? n : null;
    }
    function darkLastName(name) {
      const parts = String(name || '').trim().replace(/\s+(jr\.?|sr\.?|ii|iii|iv)$/i, '').split(/\s+/);
      return parts[parts.length - 1] || String(name || '');
    }
    function darkBand(p) {
      for (let i = 0; i < DARK_BANDS.length - 1; i++) if (p >= DARK_BANDS[i] && p < DARK_BANDS[i + 1]) return i;
      return -1;
    }

    // "His usual night": his season games so far (mean and spread), before tonight's minutes, matchup and teammate news.
    function darkUsual(profile, market) {
      const vals = (profile?.games || []).map(g => marketValue(g, market)).filter(isNum);
      const n = vals.length;
      if (n < 5) return null;
      const mu = vals.reduce((a, b) => a + b, 0) / n;
      const s2 = vals.reduce((a, v) => a + (v - mu) ** 2, 0) / (n - 1);
      const prior = ((CV_PRIOR[market] || 0.3) * mu) ** 2;
      const v = (n * s2 + 6 * prior) / (n + 6);
      return { dist: buildCountDist(mu, Math.max(v, mu * 1.05)), mu, n };
    }
    // How often he has actually done it (this season, games before the date)
    function darkBoom(profile, market, k) {
      const games = profile?.games || [];
      const vals = games.map(g => marketValue(g, market));
      let best = -1, bestDate = '', last = '';
      vals.forEach((v, i) => { if (isNum(v) && v > best) { best = v; bestDate = games[i].dateKey; } if (!last && isNum(v) && v >= k) last = games[i].dateKey; });
      const l10 = vals.slice(0, 10);
      return { hits: vals.filter(v => v >= k).length, n: vals.length, l10: l10.filter(v => v >= k).length, n10: l10.length, best: best >= 0 ? best : null, bestDate, last };
    }

    // ---------------------------------------------------------------- live math (pure)
    // pre: { mean, var, minutes } for the full game; s: stat so far; m: his minutes; G: game minutes played; R: game minutes left;
    // adj: blowout / foul factor on his remaining minutes.
    function darkLiveProject(pre, s, m, G, R, market, adj = 1) {
      const projMin = Math.max(8, +pre.minutes || 0);
      const r0 = Math.max(0, +pre.mean || 0) / projMin;
      const K = (DARK_LIVE.kf[market] || 2) * projMin;
      const rate = (r0 * K + s) / (K + Math.max(0, m));
      const sh0 = clamp(projMin / 48, 0.05, 0.92);
      const share = clamp((sh0 * DARK_LIVE.shareW + Math.max(0, m)) / (DARK_LIVE.shareW + Math.max(0, G)), 0, 0.95);
      const mRem = Math.max(0, share * Math.max(0, R) * adj);
      const muRem = rate * mRem;
      const disp = Math.max(1.05, (+pre.var || 0) / Math.max(0.5, +pre.mean || 0));
      return { rate, r0, share, mRem, muRem, proj: s + muRem, remDist: buildCountDist(muRem, muRem * disp), rawPace: G >= 3 ? s * 48 / G : null };
    }
    function darkLiveChance(L, s, k) { return k - s <= 0 ? 1 : (L.muRem > 0 ? clamp(1 - distCdf(L.remDist, k - s - 1), 0, 1) : 0); }
    // Starters sit in blowouts (bench players play more); foul trouble cuts minutes.
    function darkLiveAdj(projMin, margin, R, pf, G) {
      let f = 1;
      const starter = projMin >= 26;
      if (R <= 12) { if (margin >= 20) f = starter ? 0.35 : 1.2; else if (margin >= 15) f = starter ? 0.65 : 1.1; }
      else if (R <= 18 && margin >= 25) f = starter ? 0.55 : 1.15;
      if (pf >= 5) f *= 0.6;
      else if (pf === 4 && G < 30) f *= 0.85;
      return f;
    }
    function darkClockAt(period, minLeft) {
      const len = period <= 4 ? 12 : 5;
      const before = period <= 4 ? (period - 1) * 12 : 48 + (period - 5) * 5;
      const left = clamp(minLeft, 0, len);
      const G = before + (len - left);
      const R = period <= 4 ? 48 - G : left;
      const q = period <= 4 ? `Q${period}` : (period === 5 ? 'OT' : `${period - 4}OT`);
      const mm = Math.floor(left), ss = Math.round((left - mm) * 60);
      const label = left <= 0 ? (period === 2 ? 'Half' : `End ${q}`) : `${q} ${mm}:${String(ss === 60 ? 59 : ss).padStart(2, '0')}`;
      return { G, R: Math.max(0, R), period, label };
    }
    // ESPN shortDetail: "7:32 - 3rd", "45.2 - 4th", "2:10 - OT", "Halftime", "End of 3rd"
    function darkParseDetail(txt) {
      const t = String(txt || '').trim();
      const per = (x) => { const s = String(x).toUpperCase(); if (s.endsWith('OT')) return 4 + (parseInt(s, 10) || 1); return parseInt(s, 10); };
      let m = /^(\d{1,2}):(\d{2})\s*-\s*(\d(?:st|nd|rd|th)|\d?OT)/i.exec(t);
      if (m) return darkClockAt(per(m[3]), +m[1] + +m[2] / 60);
      m = /^(\d{1,2}(?:\.\d+)?)\s*-\s*(\d(?:st|nd|rd|th)|\d?OT)/i.exec(t);
      if (m) return darkClockAt(per(m[2]), +m[1] / 60);
      if (/^half/i.test(t)) return darkClockAt(2, 0);
      m = /^end of (?:the )?(\d(?:st|nd|rd|th)|\d?OT)/i.exec(t);
      if (m) return darkClockAt(per(m[1]), 0);
      m = /^start of (?:the )?(\d(?:st|nd|rd|th)|\d?OT)/i.exec(t);
      if (m) { const p = per(m[1]); return darkClockAt(p, p <= 4 ? 12 : 5); }
      return null;
    }
    function darkGameClock(g, rows) {
      if (g && g.state === 'post') return { G: 48, R: 0, period: 4, label: 'Final', src: 'final' };
      if (g && typeof g.period === 'number' && g.period >= 1 && typeof g.clockSec === 'number') return { ...darkClockAt(g.period, g.clockSec / 60), src: 'clock' };
      const d = darkParseDetail(g?.shortDetail);
      if (d) return { ...d, src: 'detail' };
      // A team's minutes add up to five times the game minutes played.
      const byTeam = {};
      (rows || []).forEach(r => { if (r.min > 0) byTeam[r.team] = (byTeam[r.team] || 0) + r.min; });
      const v = Object.values(byTeam).map(x => x / 5);
      const G = v.length ? clamp(v.reduce((a, b) => a + b, 0) / v.length, 0, 48) : 0;
      return { G, R: 48 - G, period: Math.min(4, Math.floor(G / 12) + 1), label: `~${Math.round(G)} min in`, src: 'minutes' };
    }

    // ---------------------------------------------------------------- the read
    // One player's long-shot read for every market (only games before dateKey count).
    function darkPlayerRead(base, dateKey, { live = false } = {}) {
      const profile = getProfile(base.athleteId, dateKey);
      if (!profile || profile.n < 5) return null;
      const evOf = (market) => evaluateQuantProp({ ...base, id: `dark_${base.athleteId}_${market}`, market, side: 'Over', line: 0.5, mult: null, newsAdj: 0, l7: {}, date: dateKey });
      const probe = evOf('PTS');
      if (!probe.dist || !probe.build || probe.build.source !== 'espn') return null;
      if (probe.build.minutes < (live ? DARK_CFG.liveMinMinutes : DARK_CFG.minMinutes)) return null;
      if (!live && probe.flags.some(f => f.code === 'OUT' || f.code === 'INJ' || f.code === 'ROSTER')) return null;
      const cp = darkCheckParams(dateKey);
      const read = { athleteId: String(base.athleteId), player: base.player, team: base.team, opp: base.opp, gameId: base.gameId, eventId: base.eventId, tipISO: base.tipISO,
        date: dateKey, minutes: probe.build.minutes, spread: probe.spread, dataThrough: profile.lastDateKey, profile, check: cp, markets: {} };
      DARK_MARKETS.forEach(market => {
        const ev = market === 'PTS' ? probe : evOf(market);
        if (!ev.dist || !ev.build || ev.build.source !== 'espn') return;
        const usual = darkUsual(profile, market);
        if (!usual) return;
        read.markets[market] = {
          proj: ev.proj, var: ev.dist.variance, minutes: ev.build.minutes, usualMu: usual.mu, tags: darkTags(ev, profile, market),
          // p = the tail-checked chance (what the section shows and ranks), pm = the model's raw read, pb = his usual night
          rungs: DARK_RUNGS[market].map(k => { const pm = darkTail(ev.dist, k), pb = darkTail(usual.dist, k); return { k, p: darkCheckWith(pm, pb, cp), pm, pb }; })
        };
      });
      return Object.keys(read.markets).length ? read : null;
    }
    // Why tonight is different, in plain words (good = helps the Over)
    function darkTags(ev, profile, market) {
      const tags = [];
      const b = ev.build || {};
      const abs = b.absence;
      if (abs && Array.isArray(abs.details)) {
        const comps = (MARKET_DEFS[market] || MARKET_DEFS.PTS).comps;
        const names = abs.details.filter(d => isNum(d.minF) && (d.minF > 1.02 || comps.some(c => (d.rateF?.[c] || 1) > 1.03))).map(d => darkLastName(d.name));
        if (names.length) tags.push({ t: `${names.slice(0, 2).join(', ')}${names.length > 2 ? ` +${names.length - 2}` : ''} out`, good: true });
      }
      const szMin = profile?.season?.avgMin;
      if (isNum(szMin) && isNum(b.minutes) && b.minutes >= szMin + 2.5) tags.push({ t: `${Math.round(b.minutes)} min (season ${Math.round(szMin)})`, good: true });
      else if (isNum(szMin) && isNum(b.minutes) && b.minutes <= szMin - 3) tags.push({ t: `Minutes down (${Math.round(b.minutes)})`, good: false });
      const sum = (b.compRows || []).reduce((a, r) => ({ base: a.base + r.base, pace: a.pace + r.base * (r.parts?.pace || 0), def: a.def + r.base * (r.parts?.def || 0), glass: a.glass + r.base * (r.parts?.glass || 0) }), { base: 0, pace: 0, def: 0, glass: 0 });
      const rel = (x) => (sum.base > 0 ? x / sum.base : 0);
      if (rel(sum.pace) >= 0.02) tags.push({ t: 'Fast game', good: true });
      if (rel(sum.def) >= 0.02) tags.push({ t: 'Soft defense', good: true });
      if (rel(sum.glass) >= 0.02) tags.push({ t: 'Weak glass', good: true });
      if (rel(sum.def) <= -0.03) tags.push({ t: 'Tough defense', good: false });
      if (rel(sum.pace) <= -0.03) tags.push({ t: 'Slow game', good: false });
      if (ev.isUsgSpike) tags.push({ t: 'Usage up', good: true });
      const vals = (profile?.games || []).map(g => marketValue(g, market)).filter(isNum);
      const a5 = mean(vals.slice(0, 5)), aS = mean(vals);
      if (vals.length >= 8 && aS > 0 && a5 >= aS * 1.2) tags.push({ t: `Hot: ${a5.toFixed(market === '3PM' ? 1 : 0)} a game last 5`, good: true });
      const sp = Math.abs(+ev.spread || 0);
      if (sp >= 10) tags.push({ t: 'Blowout risk', good: false });
      else if (sp > 0 && sp <= 3) tags.push({ t: 'Close game', good: true });
      return tags;
    }
    // The play for one player-market: the milestone where tonight's read beats his usual night by the most
    // (Kelly growth against a price that is fair to his usual night).
    function darkPick(read, market) {
      const m = read.markets[market];
      if (!m) return null;
      let best = null;
      m.rungs.forEach(r => {
        if (r.p < DARK_CFG.minP || r.p > DARK_CFG.maxP) return;
        const score = darkKL(r.p, Math.max(r.pb, r.p / DARK_CFG.liftCap));
        const lift = r.pb > 1e-6 ? r.p / r.pb : DARK_CFG.liftCap * 10;
        if (!best || score > best.score + 1e-12 || (Math.abs(score - best.score) <= 1e-12 && r.p > best.p)) best = { k: r.k, p: r.p, pm: r.pm, pb: r.pb, lift, score };
      });
      return best;
    }
    function darkPlaysFrom(reads) {
      const plays = [];
      reads.forEach(read => DARK_MARKETS.forEach(market => {
        const b = darkPick(read, market);
        if (b) plays.push({ id: `${read.date}|${read.athleteId}|${market}|${b.k}`, read, market, ...b });
      }));
      return plays;
    }
    // The day's top plays: setups only, one per player (his best market), best first.
    function darkTopList(plays, n = DARK_CFG.top) {
      const seen = new Set();
      return plays.filter(p => p.lift >= DARK_CFG.minLift && p.score > 0)
        .sort((a, b) => b.score - a.score || b.p - a.p)
        .filter(p => { const id = String(p.read.athleteId); if (seen.has(id)) return false; seen.add(id); return true; })
        .slice(0, n);
    }
    // The list on screen: market filter + sort; "Most likely" / "Longest odds" also show plays without a setup.
    function darkRank(plays, { sort = 'setup', market = 'ALL', all = false } = {}) {
      const pool = plays.filter(p => market === 'ALL' || p.market === market);
      if (sort === 'setup') return darkTopList(pool, all ? 60 : DARK_CFG.top);
      const seen = new Set();
      const cmp = sort === 'longest' ? ((a, b) => a.p - b.p || b.score - a.score) : ((a, b) => b.p - a.p || b.score - a.score);
      return [...pool].sort(cmp).filter(p => { const id = String(p.read.athleteId); if (seen.has(id)) return false; seen.add(id); return true; }).slice(0, all ? 60 : DARK_CFG.top);
    }
    function darkRecord(play, src) {
      const r = play.read;
      return { id: play.id, date: r.date, player: r.player, athleteId: String(r.athleteId), team: r.team, opp: r.opp, gameId: r.gameId, eventId: r.eventId, tipISO: r.tipISO,
        market: play.market, k: play.k, line: play.k - 0.5, side: 'Over', sport: 'NBA', p: +play.p.toFixed(4), pm: isNum(play.pm) ? +play.pm.toFixed(4) : null, pb: +play.pb.toFixed(4), proj: +r.markets[play.market].proj.toFixed(1),
        score: +play.score.toFixed(5), src, locked: src === 'rebuilt', lockedAt: src === 'rebuilt' ? (r.tipISO || null) : null, status: 'Pending', actualStat: '', autoSettled: '' };
    }
    function darkGrade(rec, row) {
      const v = row && !row.didNotPlay && row.min > 0 ? computeMarketStat(row.stats, rec.market) : null;
      if (!isNum(v)) { rec.status = 'Void'; rec.autoSettled = 'DNP'; rec.actualStat = ''; }
      else { rec.actualStat = v; rec.status = v >= rec.k ? 'Hit' : 'Miss'; rec.autoSettled = 'FINAL'; }
      rec.locked = true;
      if (!rec.lockedAt) rec.lockedAt = rec.tipISO || null;
    }

    // ---------------------------------------------------------------- calibration (every milestone the scan saw)
    // b[i] = [milestones, sum checked chance, sum his-usual chance, hits] per band of the checked chance; m[market] = [n, sum chance, hits];
    // ll = [n, checked, his-usual, raw-model log loss] and t = the tail check's fit sums, both on milestones where the raw
    // model or his usual night called it a long shot (a set that doesn't depend on the tail check itself).
    function darkCalibEmpty() {
      return { v: DARK_VERSION, n: 0, b: DARK_BANDS.slice(1).map(() => [0, 0, 0, 0]), m: Object.fromEntries(DARK_MARKETS.map(x => [x, [0, 0, 0]])), ll: [0, 0, 0, 0], t: [0, 0, 0, 0, 0, 0] };
    }
    function darkCalibAdd(acc, market, p, pb, y, pm = p) {
      const zone = (x) => x >= DARK_CFG.minP && x <= DARK_CFG.maxP;
      if (zone(p)) {
        const i = darkBand(p);
        if (i >= 0) { const b = acc.b[i]; b[0]++; b[1] += p; b[2] += pb; b[3] += y; }
        const mm = acc.m[market];
        if (mm) { mm[0]++; mm[1] += p; mm[2] += y; }
        acc.n++;
      }
      if (zone(pm) || zone(pb)) {
        const ll = (q) => { const c = clamp(q, 0.002, 0.998); return -(y ? Math.log(c) : Math.log(1 - c)); };
        acc.ll[0]++; acc.ll[1] += ll(p); acc.ll[2] += ll(pb); acc.ll[3] += ll(pm);
        darkFitAdd(acc.t, pm, pb, y);
      }
    }
    function darkCalibRound(acc) {
      const r = (x) => Math.round(x * 1000) / 1000, r4 = (x) => Math.round(x * 10000) / 10000;
      return { v: acc.v, n: acc.n, b: acc.b.map(x => x.map(r)), m: Object.fromEntries(Object.entries(acc.m).map(([k, x]) => [k, x.map(r)])), ll: acc.ll.map(r), t: acc.t.map(r4) };
    }
    function darkCalibSum(fromKey = '') {
      const tot = darkCalibEmpty();
      let days = 0;
      Object.entries(darkStore.days).forEach(([D, d]) => {
        if (!d || !d.b || d.v !== DARK_VERSION || (fromKey && D < fromKey)) return;
        days++;
        tot.n += d.n || 0;
        d.b.forEach((x, i) => { if (tot.b[i]) x.forEach((v, j) => { tot.b[i][j] += v; }); });
        Object.entries(d.m || {}).forEach(([k, x]) => { if (tot.m[k]) x.forEach((v, j) => { tot.m[k][j] += v; }); });
        (d.ll || []).forEach((v, j) => { if (j < tot.ll.length) tot.ll[j] += v; });
        (d.t || []).forEach((v, j) => { if (j < tot.t.length) tot.t[j] += v; });
      });
      return { ...tot, days };
    }
    function darkDayDone(D) { const d = darkStore.days[D]; return !!d && d.v === DARK_VERSION; }
    function darkMarkEmpty(D) { if (!darkDayDone(D)) { darkStore.days[D] = { v: DARK_VERSION, n: 0 }; darkStore.rev++; saveDark(); } }

    // History replay (77_history.js): the long shots as the morning scan would have seen them, graded from the box scores.
    async function darkRebuildDay(D, entries) {
      const acc = darkCalibEmpty();
      const reads = [];
      const rowsById = new Map(entries.map(e => [String(e.p.athleteId), e.row]));
      const list = entries.filter(e => !e.row.didNotPlay && e.row.min > 0);
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        const pr = getProfile(e.p.athleteId, D);
        if (pr && pr.n >= 5 && pr.ewMin.avgMin >= 22 && goldDayDiff(D, pr.lastDateKey) <= 10) {
          const sp = teamSpreadFromGame(e.g, e.p.team);
          const read = darkPlayerRead({ athleteId: e.p.athleteId, player: e.p.fullName, team: e.p.team, opp: e.g.away === e.p.team ? e.g.home : e.g.away, gameId: e.g.id, eventId: e.g.eventId,
            tipISO: e.g.tipISO, spread: isNum(sp) ? sp : 0, teammatesOut: e.p.teammatesOut, status: 'Active', pos: e.p.pos }, D);
          if (read) {
            reads.push(read);
            Object.entries(read.markets).forEach(([market, m]) => {
              const v = computeMarketStat(e.row.stats, market);
              if (isNum(v)) m.rungs.forEach(r => darkCalibAdd(acc, market, r.p, r.pb, v >= r.k ? 1 : 0, r.pm));
            });
          }
        }
        if (i % 8 === 7) await yieldUI();
      }
      darkStore.days[D] = darkCalibRound(acc);
      const live = darkStore.log.filter(r => r.date === D && r.src === 'live');
      darkStore.log = darkStore.log.filter(r => !(r.date === D && r.src === 'rebuilt'));
      if (live.length) {
        // the site was open that day: keep what it showed, and grade anything still waiting on a box score
        const byName = new Map(entries.map(e => [normalizeStr(e.row.fullName), e.row]));
        live.forEach(r => { if (r.status === 'Pending') darkGrade(r, rowsById.get(String(r.athleteId)) || byName.get(normalizeStr(r.player))); });
      } else {
        darkTopList(darkPlaysFrom(reads)).forEach(pl => {
          const rec = darkRecord(pl, 'rebuilt');
          darkGrade(rec, rowsById.get(rec.athleteId));
          darkStore.log.push(rec);
        });
      }
      darkPrune();
      darkStore.rev++;
      saveDark();
      return reads.length;
    }
    function darkPrune() {
      const cut = addDaysToKey(state.todayKey, -DARK_CFG.keepDays);
      if (darkStore.log.some(r => r.date < cut)) darkStore.log = darkStore.log.filter(r => r.date >= cut);
    }

    // ---------------------------------------------------------------- storage (own key)
    function packDarkLog(list) {
      const rows = [], pending = [];
      (list || []).forEach(r => { if (r.status === 'Pending') pending.push(r); else rows.push(packTuple(r, DARK_LOG_FIELDS)); });
      return { v: 1, f: DARK_LOG_FIELDS, rows, pending };
    }
    function unpackDarkLog(packed) {
      if (!packed || !Array.isArray(packed.rows)) return [];
      const f = Array.isArray(packed.f) ? packed.f : DARK_LOG_FIELDS;
      const out = packed.rows.map(t => {
        const r = unpackTuple(t, f);
        r.athleteId = String(r.athleteId ?? '');
        r.id = `${r.date}|${r.athleteId}|${r.market}|${r.k}`;
        r.line = r.k - 0.5; r.side = 'Over'; r.sport = 'NBA'; r.locked = true;
        if (r.actualStat === null) r.actualStat = '';
        r.autoSettled = r.status === 'Void' ? 'DNP' : 'FINAL';
        return r;
      }).filter(r => r.date && r.player && isNum(r.k));
      return out.concat(Array.isArray(packed.pending) ? packed.pending.filter(r => r && r.date && r.player && isNum(r.k)) : []);
    }
    function loadDark() {
      try {
        const raw = Persist.ok ? localStorage.getItem(DARK_KEY) : null;
        const s = raw ? JSON.parse(raw) : null;
        if (s && s.v === 1) {
          darkStore.days = s.days && typeof s.days === 'object' ? s.days : {};
          darkStore.log = unpackDarkLog(s.log);
        }
      } catch (e) { /* a lost record is rebuilt by the history replay */ }
      darkStore.rev++;
    }
    let darkSaveTimer = null;
    function darkWrite() {
      if (!Persist.ok) return;
      const body = JSON.stringify({ v: 1, savedAt: new Date().toISOString(), days: darkStore.days, log: packDarkLog(darkStore.log) });
      try { localStorage.setItem(DARK_KEY, body); }
      catch (e) {
        try { localStorage.removeItem(LOG_CACHE_KEY); localStorage.setItem(DARK_KEY, body); }
        catch (e2) { console.warn('Long-shot record not saved (storage full):', e2); }
      }
    }
    function saveDark() { clearTimeout(darkSaveTimer); darkSaveTimer = setTimeout(() => { darkSaveTimer = null; darkWrite(); }, 700); }
    function darkFlush() { if (darkSaveTimer) { clearTimeout(darkSaveTimer); darkSaveTimer = null; darkWrite(); } }
    // Locked plays still waiting on a result, slip-shaped for the ESPN box-score settler (50_espn.js)
    function darkContainers() {
      const byDate = new Map();
      darkStore.log.forEach(r => { if (r.status === 'Pending' && r.locked) { if (!byDate.has(r.date)) byDate.set(r.date, []); byDate.get(r.date).push(r); } });
      return [...byDate.entries()].map(([date, legs]) => ({ id: `dark_${date}`, isAutoTrack: true, isDark: true, gameDate: date,
        createdAt: `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}T18:00:00Z`, legs }));
    }

    // ---------------------------------------------------------------- today (runs after the morning scan, and every minute)
    const darkSig = (list) => list.map(r => `${r.id}|${r.p}`).join(',');
    function runDark({ force = false } = {}) {
      const today = state.todayKey;
      const nowIso = new Date().toISOString();
      let changed = false;
      const games = state.slate.dateKey === today ? getSlateGames() : [];
      const gameOf = (r) => games.find(g => g.eventId && g.eventId === r.eventId) || games.find(g => [g.away, g.home].includes(r.team));
      // a play is recorded as it stood when its game tipped
      darkStore.log.forEach(r => {
        if (r.locked) return;
        if (r.date < today || autoGameStarted(gameOf(r), r.tipISO)) { r.locked = true; r.lockedAt = nowIso; changed = true; }
      });
      const fresh = candState.builtAt && candState.dateKey === today && state.slate.dateKey === today && !state.slate.loading;
      if (fresh && (force || darkState.builtFrom !== candState.builtAt || Date.now() - darkState.lastRun > 15 * 60000)) {
        darkState.builtFrom = candState.builtAt; darkState.lastRun = Date.now(); darkState.dateKey = today;
        const reads = todaysLadderPlayers().map(p => darkPlayerRead(p, today)).filter(Boolean);
        darkState.reads = reads;
        darkState.plays = darkPlaysFrom(reads);
        darkLiveDay();
        reads.forEach(r => darkLive.pre.set(r.athleteId, r));
        if (autoTrackEnabled()) {
          const lockedToday = new Set(darkStore.log.filter(r => r.date === today && r.locked).map(r => String(r.athleteId)));
          const open = darkState.plays.filter(pl => !lockedToday.has(pl.read.athleteId) && !autoGameStarted(gameOf(pl.read), pl.read.tipISO));
          const top = darkTopList(open).map(pl => darkRecord(pl, 'live'));
          const before = darkSig(darkStore.log.filter(r => r.date === today && !r.locked));
          darkStore.log = darkStore.log.filter(r => !(r.date === today && !r.locked)).concat(top);
          if (darkSig(top) !== before) changed = true;
        }
        renderDarkPanel();
      }
      if (changed) {
        darkStore.rev++; saveDark(); renderDarkPanel();
        if (darkStore.log.some(r => r.locked && r.status === 'Pending')) syncEspnPaperHistory(false);
      }
    }

    // ---------------------------------------------------------------- live ("catching fire")
    function darkLiveActive() {
      if (typeof document === 'undefined') return false;
      const tab = document.getElementById('tab-parlays');
      return !!tab && !tab.classList.contains('hidden') && document.visibilityState !== 'hidden';
    }
    // Is any of today's games under way, or past its tip time without a final?
    function darkLiveDue() {
      const today = state.todayKey;
      const games = state.slate.dateKey === today && state.slate.games?.length ? state.slate.games : [...darkLive.games.values()];
      const now = Date.now();
      return games.some(g => {
        const cur = darkLive.games.get(g.eventId) || g;
        if (cur.state === 'post') return !darkLive.finals.has(cur.eventId) && darkLive.rows.has(cur.eventId);
        if (cur.state === 'in') return true;
        const t = Date.parse(cur.tipISO || '');
        return Number.isFinite(t) && now >= t - 60000 && !/postpon|cancel/i.test(`${cur.statusName || ''} ${cur.shortDetail || ''}`);
      });
    }
    function darkKick(why) {
      if (!darkLiveActive()) return;
      if (why === 'tab' && darkState.dateKey !== state.todayKey && candState.builtAt) { try { runDark({ force: true }); } catch (e) { console.error('Long-shot error:', e); } }
      renderDarkPanel();
      if (darkLive.busy || Date.now() - darkLive.lastPoll < 20000) return;
      if (darkLiveDue()) darkLivePoll();
    }
    async function darkEnsurePre(games) {
      const today = state.todayKey;
      const need = [];
      games.forEach(g => (darkLive.rows.get(g.eventId) || []).forEach(row => {
        if (row.didNotPlay || !(row.min > 0) || !row.athleteId || darkLive.pre.has(String(row.athleteId))) return;
        need.push({ row, g });
      }));
      if (!need.length) return;
      await mapLimit(need, 4, async ({ row }) => { await ensureGameLog(row.athleteId); });
      need.forEach(({ row, g }) => {
        const opp = g.away === row.team ? g.home : g.away;
        const read = darkPlayerRead({ athleteId: row.athleteId, player: row.fullName, team: row.team, opp, gameId: g.id, eventId: g.eventId, tipISO: g.tipISO, status: 'Active', pos: row.pos }, today, { live: true });
        // remember "no read" only when his log is in (too few games or minutes); a failed download gets another try next update
        if (read || gameLogState.byAthlete.get(String(row.athleteId))?.status === 'ok') darkLive.pre.set(String(row.athleteId), read || null);
      });
    }
    async function darkLivePoll() {
      clearTimeout(darkLive.timer); darkLive.timer = null;
      if (darkLive.busy || !darkLiveActive()) return;
      darkLiveDay();
      darkLive.busy = true; darkLive.lastPoll = Date.now();
      const today = state.todayKey;
      try {
        const sb = await fetchJsonWithRetry(`${ESPN_SITE}/scoreboard?dates=${today}`, 2, 500);
        if (sb) { darkLive.error = ''; parseScoreboardSlate(sb).forEach(g => { if (g.eventId) darkLive.games.set(g.eventId, g); }); }
        else darkLive.error = 'ESPN scoreboard unreachable';
        const want = [...darkLive.games.values()].filter(g => g.state === 'in' || (g.state === 'post' && darkLive.rows.has(g.eventId) && !darkLive.finals.has(g.eventId)));
        await mapLimit(want, 3, async (g) => {
          const data = await fetchJsonWithRetry(`${ESPN_SITE}/summary?event=${g.eventId}`, 2, 500);
          if (!data) return;
          const rows = parseEspnBoxScoreSummary(data, { id: g.eventId, dateKey: today, state: g.state, teams: [g.away, g.home], shortDetail: g.shortDetail });
          if (!rows.length) return;
          darkLive.rows.set(g.eventId, rows); darkLive.fetchedAt.set(g.eventId, Date.now());
          if (g.state === 'post') darkLive.finals.add(g.eventId);
        });
        await darkEnsurePre([...darkLive.games.values()].filter(g => darkLive.rows.has(g.eventId)));
        darkLive.lastAt = new Date();
        darkComputeLive();
      } catch (e) { console.warn('Live long-shot update failed:', e); darkLive.error = 'update failed'; }
      finally {
        darkLive.busy = false;
        renderDarkPanel();
        const vals = [...darkLive.games.values()];
        const live = vals.some(g => g.state === 'in'), later = vals.some(g => g.state === 'pre');
        if (darkLiveActive() && (live || later) && !(typeof window !== 'undefined' && window.__IRONCLAD_NO_LIVE_POLL)) darkLive.timer = setTimeout(darkLivePoll, live ? DARK_LIVE.pollMs : DARK_LIVE.idleMs);
      }
    }
    function darkComputeLive() {
      const fire = [];
      const byPlayer = new Map();
      darkLive.games.forEach(g => {
        if (g.state !== 'in' && g.state !== 'post') return;
        const rows = darkLive.rows.get(g.eventId);
        if (!rows) return;
        const clock = darkGameClock(g, rows);
        const margin = Math.abs((+g.awayScore || 0) - (+g.homeScore || 0));
        rows.forEach(row => {
          if (row.didNotPlay || !(row.min > 0)) return;
          const read = darkLive.pre.get(String(row.athleteId));
          if (!read) return;
          const entry = { read, row, g, clock, markets: {} };
          let best = null;
          DARK_MARKETS.forEach(market => {
            const m = read.markets[market];
            if (!m) return;
            const s = computeMarketStat(row.stats, market);
            if (!isNum(s)) return;
            const post = g.state === 'post';
            const adj = post ? 0 : darkLiveAdj(m.minutes, margin, clock.R, +row.stats.pf || 0, clock.G);
            const L = darkLiveProject({ mean: m.proj, var: m.var, minutes: m.minutes }, s, row.min, clock.G, post ? 0 : clock.R, market, adj);
            entry.markets[market] = { s, L };
            // the biggest milestone that was a long shot before tip (tail-checked chance) and is now live (25%+), or already cleared
            let head = null, done = null;
            m.rungs.forEach(({ k, p: pPre }) => {
              if (pPre > 0.35) return;
              if (s >= k) { done = { k, pPre }; return; }
              const pNow = darkLiveChance(L, s, k);
              if (!post && pNow >= 0.25 && (!head || k > head.k)) head = { k, pNow, pPre };
            });
            const hot = L.proj >= m.proj * 1.15 + 1;
            if (head && !hot) head = null;
            if (!head && !done) return;
            // live chances first (biggest jump since tip), then long shots already cleared
            const heat = head ? 1 + head.pNow - head.pPre : 1 - done.pPre;
            if (!best || heat > best.heat) best = { market, s, L, head, done, heat, preProj: m.proj };
          });
          byPlayer.set(String(row.athleteId), entry);
          if (best) fire.push({ read, row, g, clock, ...best });
        });
      });
      darkLive.byPlayer = byPlayer;
      darkLive.view = fire.sort((a, b) => b.heat - a.heat).slice(0, 8);
    }

    // ---------------------------------------------------------------- UI
    function setDarkMarket(m) { darkState.market = m; renderDarkPanel(); }
    function setDarkSort(s) { darkState.sort = ['setup', 'likely', 'longest'].includes(s) ? s : 'setup'; renderDarkPanel(); }
    function toggleDarkAll() { darkState.all = !darkState.all; renderDarkPanel(); }
    function darkRefreshLive() { darkLive.lastPoll = 0; if (darkLiveActive()) darkLivePoll(); }
    function darkOddsPreview(i) {
      const pl = darkState.view[i];
      const out = document.getElementById(`dk-ev-${i}`);
      if (!pl || !out) return;
      const dec = parseBookOdds(document.getElementById(`dk-odds-${i}`)?.value);
      if (!dec) { out.textContent = ''; return; }
      const ev = pl.p * dec - 1;
      out.innerHTML = `<span class="${ev >= 0 ? 'text-emerald-400' : 'text-rose-400'} font-bold">${fmtSigned(ev * 100, 0, '% EV')}</span> <span class="text-gray-500">· book says ${fmtPct(1 / dec, 1)}</span>`;
    }
    function addDarkToBoard(i) {
      const pl = darkState.view[i];
      if (!pl) return;
      const input = document.getElementById(`dk-odds-${i}`);
      const dec = parseBookOdds(input?.value);
      if (!dec) { showToast("Type your book's odds first (e.g. +450)."); input?.focus(); return; }
      const r = pl.read;
      const match = espnRosterState.byAthlete.get(String(r.athleteId));
      const np = {
        id: uid('cp'), player: r.player, athleteId: r.athleteId, pos: match?.pos || 'G/F', team: r.team, opp: r.opp,
        gameId: r.gameId, eventId: r.eventId, tipISO: r.tipISO, date: r.date, side: 'Over', market: pl.market, line: pl.k - 0.5, mult: +dec.toFixed(3),
        baseAvg: null, newsAdj: 0, pfOverride: null, spread: teamSpreadFromGame(findSlateGameById(r.gameId), r.team) ?? 0, archetype: '',
        status: 'Active', tankingVetBig: false, secondaryPlaymaker: false, l7: {},
        tailCheck: { market: pl.market, k: pl.k, pb: pl.pb },   // the board applies the same tail check (60_engine.js)
        note: `From Dancing in the Dark: ${pl.k}+ ${pl.market} @ ${fmtAmerican(dec)}`, createdAt: new Date().toISOString()
      };
      state.customProps.unshift(np);
      saveDoc('customProps', np.id, np);
      populateBoardGameFilter();
      renderAllDataViews();
      showToast(`Added ${np.player} ${pl.k}+ ${pl.market} at ${fmtAmerican(dec)} to the board.`);
    }
    function darkTipTime(iso) {
      const t = Date.parse(iso || '');
      return Number.isFinite(t) ? new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
    }
    function darkStatusChip(rec, liveTxt) {
      if (!rec) return '';
      if (rec.status === 'Hit') return `<span class="px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">HIT · ${escapeHtml(String(rec.actualStat))}</span>`;
      if (rec.status === 'Miss') return `<span class="px-2 py-0.5 rounded-lg bg-rose-500/15 text-rose-300 text-[10px] font-bold">MISSED · ${escapeHtml(String(rec.actualStat))}</span>`;
      if (rec.status === 'Void') return '<span class="px-2 py-0.5 rounded-lg bg-gray-500/20 text-gray-300 text-[10px] font-bold">VOID · DNP</span>';
      if (rec.locked) return `<span class="px-2 py-0.5 rounded-lg bg-violet-500/20 text-violet-200 text-[10px] font-bold">TRACKED · ${liveTxt ? escapeHtml(liveTxt) : 'LIVE'}</span>`;
      return '<span class="px-2 py-0.5 rounded-lg bg-fuchsia-500/15 text-fuchsia-200 text-[10px] font-bold">TRACKED · locks at tip</span>';
    }
    function darkCardHtml(pl, i, rec) {
      const r = pl.read, m = r.markets[pl.market];
      const boom = darkBoom(r.profile, pl.market, pl.k);
      const live = darkLive.byPlayer.get(r.athleteId);
      const lm = live && live.markets[pl.market];
      const liveP = lm ? darkLiveChance(lm.L, lm.s, pl.k) : null;
      const liveTxt = lm ? `${lm.s} now · ${live.g.state === 'post' ? 'final' : fmtPct(liveP, 0)}` : (isNum(rec?.liveStat) ? `${rec.liveStat} now` : '');
      const lift = pl.lift >= DARK_CFG.liftCap * 10 ? 'new' : `${Math.min(pl.lift, 9.9).toFixed(1)}×`;
      const ladder = m.rungs.filter(x => x.p >= 0.01 && x.p <= 0.75).slice(0, 6)
        .map(x => `<span class="${x.k === pl.k ? 'text-fuchsia-200 font-bold' : ''}">${x.k}+ ${fmtPct(x.p, 0)}</span>`).join(' · ');
      const tags = (m.tags || []).slice(0, 4).map(t => `<span class="px-1.5 py-0.5 rounded-md text-[10px] ${t.good ? 'bg-fuchsia-500/10 text-fuchsia-200 border border-fuchsia-500/20' : 'bg-amber-500/10 text-amber-200 border border-amber-500/20'}">${escapeHtml(t.t)}</span>`).join('');
      const worth = fmtAmerican(DARK_CFG.cushion / pl.p);
      const hist = boom.n ? `Did it ${boom.hits} of ${boom.n} games${boom.hits ? ` (last ${formatDateKey(boom.last, { month: 'short', day: 'numeric' })})` : ''} · best ${boom.best ?? '—'} · last 10: ${boom.l10}/${boom.n10}` : '';
      const tip = darkTipTime(r.tipISO);
      const chip = rec ? darkStatusChip(rec, liveTxt) : (lm ? `<span class="text-[10px] font-mono text-cyan-300">Live: ${escapeHtml(liveTxt)}</span>` : '');
      // compact summary (tap to open the odds box, his history and the ceiling ladder)
      return `<details data-dark="${escapeHtml(pl.id)}" ontoggle="darkCardToggle(${i}, this.open)" class="dk-card group bg-[#07090F] border ${rec ? 'border-fuchsia-500/35' : 'border-[#1B253A]'} rounded-2xl"${darkState.open.has(pl.id) ? ' open' : ''}>
        <summary class="list-none cursor-pointer p-3 space-y-2 select-none">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="text-xs font-bold text-white truncate">${goldNameHtml(r.player, { athleteId: r.athleteId, team: r.team })}</div>
              <div class="text-[10px] font-mono text-gray-500 truncate">${escapeHtml(r.team)} vs ${escapeHtml(r.opp)}${tip ? ` · ${escapeHtml(tip)}` : ''}</div>
              <div class="mt-1 text-sm font-extrabold text-fuchsia-200">${pl.k}+ ${escapeHtml(DARK_NAMES[pl.market] || pl.market)}</div>
            </div>
            <div class="text-right shrink-0">
              <div class="text-2xl leading-none font-mono font-extrabold text-white">${darkFair(pl.p)}</div>
              <div class="text-[10px] text-gray-500 mt-1">fair odds</div>
            </div>
          </div>
          <div class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[11px]">
            <span class="text-gray-400">Chance <span class="font-mono font-bold text-white">${fmtPct(pl.p, pl.p < 0.1 ? 1 : 0)}</span></span>
            <span class="text-gray-400">His usual <span class="font-mono font-bold text-gray-300">${fmtPct(pl.pb, pl.pb < 0.1 ? 1 : 0)}</span></span>
            <span class="text-gray-400">Lift <span class="font-mono font-bold ${pl.lift >= DARK_CFG.minLift ? 'text-fuchsia-200' : 'text-gray-400'}">${lift}</span></span>
          </div>
          <div class="flex flex-wrap items-center gap-1">${tags}${chip ? `<span class="ml-auto">${chip}</span>` : ''}<span class="dk-chev ${chip ? '' : 'ml-auto '}text-[10px] text-gray-500 transition">▾</span></div>
        </summary>
        <div class="px-3 pb-3 space-y-2 border-t border-[#1B253A]/60 pt-2">
          <div class="text-[10px] text-gray-400">Projection ${m.proj.toFixed(1)} (his usual ${m.usualMu.toFixed(1)})${hist ? ` · ${hist}` : ''}</div>
          ${isNum(pl.pm) ? `<div class="text-[10px] text-gray-500">Raw model read ${fmtPct(pl.pm, 1)}; the tail check (${Math.round((r.check?.w ?? DARK_CHECK.w0) * 100)}% tonight's read, the rest his usual night) makes it ${fmtPct(pl.p, 1)}.</div>` : ''}
          <div class="text-[10px] font-mono text-gray-500" data-no-gloss>${ladder}</div>
          <div class="flex flex-wrap items-center gap-2">
            <input id="dk-odds-${i}" type="text" inputmode="decimal" placeholder="Book odds" aria-label="Your book's odds" oninput="darkOddsPreview(${i})" class="w-24 bg-[#0D1320] border border-[#1B253A] rounded-lg px-2 py-1 text-[11px] font-mono text-white focus:outline-none focus:border-fuchsia-400">
            <button onclick="addDarkToBoard(${i})" class="whitespace-nowrap px-2.5 py-1 rounded-lg bg-[#1B253A] hover:bg-fuchsia-500 hover:text-[#07090F] text-[10px] font-bold text-fuchsia-200 transition">Add to board</button>
            <span id="dk-ev-${i}" class="text-[10px] font-mono"></span>
          </div>
          <div class="text-[10px] text-gray-500">Worth it at ${worth} or longer.</div>
        </div>
      </details>`;
    }
    function darkCardToggle(i, open) {
      const pl = darkState.view[i];
      if (!pl) return;
      if (open) darkState.open.add(pl.id); else darkState.open.delete(pl.id);
    }
    function darkFireHtml(f) {
      const { read, row, clock, market, s, L, head, done, g } = f;
      const name = DARK_NAMES[market] || market;
      const post = g.state === 'post';
      const showRaw = isNum(L.rawPace) && L.rawPace > L.proj + 2;
      const max = Math.max(showRaw ? L.rawPace : 0, L.proj, head ? head.k : 0, f.preProj, s, 1) * 1.08;
      const pos = (x) => `${clamp(100 * x / max, 0, 100).toFixed(1)}%`;
      // unlabelled ticks on the bar, explained by the legend under it (labels collide when values sit close)
      const tick = (x, cls) => `<div class="absolute -top-1 h-4 w-0.5 rounded ${cls}" style="left:calc(${pos(x)} - 1px)"></div>`;
      const key = (cls, txt) => `<span class="inline-flex items-center gap-1 whitespace-nowrap"><span class="inline-block w-2.5 h-2.5 rounded-sm ${cls}"></span>${txt}</span>`;
      const track = post ? '' : `<div class="relative h-2 mt-2 rounded-full bg-[#0D1320]" data-no-gloss>
          <div class="absolute inset-y-0 left-0 rounded-full bg-fuchsia-500/35" style="width:${pos(s)}"></div>
          ${tick(f.preProj, 'bg-gray-500')}${head ? tick(head.k, 'bg-white/50') : ''}${tick(L.proj, 'bg-fuchsia-300')}${showRaw ? tick(L.rawPace, 'bg-gray-700') : ''}
        </div>
        <div class="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] font-mono text-gray-400" data-no-gloss>
          ${key('bg-fuchsia-500/35', `${s} so far`)}${key('bg-gray-500', `before tip ${f.preProj.toFixed(0)}`)}${key('bg-fuchsia-300', `<span class="text-fuchsia-200 font-bold">honest ${L.proj.toFixed(0)}</span>`)}${head ? key('bg-white/50', `${head.k}+ line`) : ''}${showRaw ? key('bg-gray-700', `<span class="line-through">raw pace ${L.rawPace.toFixed(0)}</span>`) : ''}
        </div>`;
      const cleared = done ? `<span class="text-emerald-300 font-bold">Cleared ${done.k}+ ${escapeHtml(name)}</span> <span class="text-gray-400">(${fmtPct(done.pPre, 0)} before tip, ${darkFair(done.pPre)})</span>` : '';
      const line = head
        ? `${cleared ? `${cleared} · ` : ''}${head.k}+ ${escapeHtml(name)}: <span class="text-gray-400">${fmtPct(head.pPre, 0)} before tip</span> → <span class="text-fuchsia-200 font-bold">${fmtPct(head.pNow, 0)} now</span> <span class="text-gray-500">(live fair ${darkFair(head.pNow)})</span>`
        : cleared;
      return `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 space-y-1.5">
        <div class="flex flex-wrap items-baseline justify-between gap-x-2">
          <div class="text-xs font-bold text-white">${goldNameHtml(read.player, { athleteId: read.athleteId, team: read.team })} <span class="text-[10px] font-mono text-gray-500">${escapeHtml(read.team)} vs ${escapeHtml(read.opp)}</span></div>
          <div class="text-[10px] font-mono text-gray-400">${s} ${escapeHtml(name)} in ${row.min} min · ${escapeHtml(clock.label)}${row.stats.pf >= 4 ? ` · <span class="text-amber-300">${row.stats.pf} fouls</span>` : ''}</div>
        </div>
        ${track}
        <div class="text-[11px]">${line}</div>
      </div>`;
    }
    function darkRecordHtml() {
      const settled = darkStore.log.filter(r => r.status === 'Hit' || r.status === 'Miss');
      const hits = settled.filter(r => r.status === 'Hit');
      const said = settled.reduce((a, r) => a + (+r.p || 0), 0);
      const cal = darkCalibSum();
      const bands = cal.b.map((x, i) => ({ lo: DARK_BANDS[i], hi: Math.min(0.30, DARK_BANDS[i + 1]), n: x[0], said: x[0] ? x[1] / x[0] : null, usual: x[0] ? x[2] / x[0] : null, hit: x[0] ? x[3] / x[0] : null }));
      const llM = cal.ll[0] ? cal.ll[1] / cal.ll[0] : null, llB = cal.ll[0] ? cal.ll[2] / cal.ll[0] : null, llR = cal.ll[0] && cal.ll[3] ? cal.ll[3] / cal.ll[0] : null;
      const better = isNum(llM) && isNum(llB) && llB > 0 ? (llB - llM) / llB : null;
      const cpNow = darkCheckParams(state.todayKey);
      const recentHits = [...hits].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.p - b.p)).slice(0, 8);
      const top = settled.length
        ? `<span class="font-bold text-white">${hits.length} of ${settled.length}</span> top plays hit (${fmtPct(hits.length / settled.length, 1)}) · the chances shown said ${said.toFixed(1)} (${fmtPct(said / settled.length, 1)})`
        : 'No graded plays yet: the record fills in as days finish (past days are replayed in the background).';
      const raw = isNum(llR) ? ` The raw model alone: ${llR.toFixed(3)}.` : '';
      const verdict = better === null ? '' : (better >= 0.002
        ? `On ${cal.ll[0].toLocaleString()} big-night milestones, the tail-checked chances beat "his usual" by ${fmtPct(better, 1)} (log loss ${llM.toFixed(3)} vs ${llB.toFixed(3)}).${raw}`
        : better <= -0.002 ? `On ${cal.ll[0].toLocaleString()} big-night milestones, "his usual" beat the tail-checked chances by ${fmtPct(-better, 1)} (log loss ${llB.toFixed(3)} vs ${llM.toFixed(3)}): treat the lifts with care.${raw}`
          : `On ${cal.ll[0].toLocaleString()} big-night milestones, the tail-checked chances and "his usual" called them about equally well (log loss ${llM.toFixed(3)} vs ${llB.toFixed(3)}).${raw}`);
      const checkLine = `Tail check today: ${Math.round(cpNow.w * 100)}% tonight's read, ${100 - Math.round(cpNow.w * 100)}% his usual night, level ${cpNow.a >= 0 ? '+' : '−'}${Math.abs(cpNow.a).toFixed(2)}${cpNow.n ? `, fitted on ${Math.round(cpNow.n).toLocaleString()} past milestones` : ' (starting values)'}.`;
      const byM = DARK_MARKETS.map(k => { const x = cal.m[k]; return x[0] ? `${k} ${fmtPct(x[2] / x[0], 1)} vs ${fmtPct(x[1] / x[0], 1)} said` : ''; }).filter(Boolean).join(' · ');
      return `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 space-y-2.5">
        <div class="text-xs text-gray-300">${top}</div>
        ${cal.n ? `<div class="overflow-x-auto"><table class="w-full text-[11px] tabular-nums"><thead><tr class="text-[9px] font-mono uppercase text-gray-500"><th class="text-left py-1">Chance shown</th><th class="text-right">Milestones</th><th class="text-right">Said</th><th class="text-right hidden sm:table-cell">His usual said</th><th class="text-right">Happened</th></tr></thead><tbody>
          ${bands.map(b => `<tr class="border-t border-[#1B253A]/60"><td class="py-1 font-mono text-gray-300">${Math.round(b.lo * 100)}–${Math.round(b.hi * 100)}%</td><td class="text-right font-mono text-gray-400">${b.n.toLocaleString()}</td><td class="text-right font-mono text-white">${fmtPct(b.said, 1)}</td><td class="text-right font-mono text-gray-400 hidden sm:table-cell">${fmtPct(b.usual, 1)}</td><td class="text-right font-mono ${isNum(b.hit) && isNum(b.said) ? (Math.abs(b.hit - b.said) <= Math.max(0.015, 0.15 * b.said) ? 'text-emerald-400' : 'text-amber-300') : 'text-gray-500'}">${fmtPct(b.hit, 1)}</td></tr>`).join('')}
        </tbody></table></div>` : ''}
        ${cal.n ? `<div class="text-[10px] text-gray-400">${verdict}${byM ? ` By stat (happened vs said): ${byM}.` : ''} Every milestone the scan saw over ${cal.days} day${cal.days === 1 ? '' : 's'} counts here, not only the top plays.</div>` : ''}
        <div class="text-[10px] text-gray-400">${checkLine}</div>
        ${recentHits.length ? `<div class="space-y-1"><div class="text-[10px] font-bold text-gray-300">Recent hits</div>${recentHits.map(r => `<div class="flex flex-wrap items-center justify-between gap-2 text-[11px] border-t border-[#1B253A]/60 pt-1"><span><span class="text-gray-500 font-mono">${escapeHtml(formatDateKey(r.date, { month: 'short', day: 'numeric' }))}</span> <span class="text-white font-semibold">${escapeHtml(r.player)}</span> <span class="text-fuchsia-200">${r.k}+ ${escapeHtml(r.market)}</span></span><span class="font-mono text-gray-400">said ${fmtPct(r.p, 0)} (${darkFair(r.p)}) · <span class="text-emerald-300 font-bold">${escapeHtml(String(r.actualStat))}</span>${r.src === 'rebuilt' ? ' <span class="text-gray-600">rebuilt</span>' : ''}</span></div>`).join('')}</div>` : ''}
      </div>`;
    }
    function renderDarkPanel() {
      const cards = document.getElementById('dark-cards');
      if (!cards) return;
      const today = state.todayKey;
      const recs = new Map(darkStore.log.filter(r => r.date === today).map(r => [r.id, r]));
      // chips
      [['ALL', 'All'], ...DARK_MARKETS.map(m => [m, m])].forEach(([k]) => {
        const b = document.getElementById(`dkm-${k === '3PM' ? '3PM' : k}`);
        if (b) b.className = `px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${darkState.market === k ? 'bg-fuchsia-500/20 text-fuchsia-200 border border-fuchsia-500/40' : 'bg-[#07090F] text-gray-400 border border-[#1B253A] hover:text-white'}`;
      });
      const sel = document.getElementById('dark-sort');
      if (sel && document.activeElement !== sel) sel.value = darkState.sort;
      const allBtn = document.getElementById('dark-all');
      if (allBtn) allBtn.textContent = darkState.all ? 'Top 12 only' : 'Show more';
      const meta = document.getElementById('dark-meta');
      const fresh = darkState.dateKey === today && darkState.reads.length;
      if (meta) meta.textContent = fresh ? `${darkState.reads.length} players read · ${darkState.plays.filter(p => p.lift >= DARK_CFG.minLift).length} setups · built ${new Date(darkState.lastRun).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` : '';
      // keep what was typed in the odds boxes (and the focus) across repaints
      const typed = new Map();
      let focusId = null;
      darkState.view.forEach((pl, i) => {
        const el = document.getElementById(`dk-odds-${i}`);
        if (el && el.value) typed.set(pl.id, el.value);
        if (el && document.activeElement === el) focusId = pl.id;
      });
      const list = fresh ? darkRank(darkState.plays, { sort: darkState.sort, market: darkState.market, all: darkState.all }) : [];
      const sig = [today, fresh ? darkState.lastRun : 0, darkState.market, darkState.sort, darkState.all, darkStore.rev, typeof bookState !== 'undefined' ? bookState.rev : 0, darkLive.lastAt ? darkLive.lastAt.getTime() : 0,
        list.map(p => p.id).join(','), [...recs.values()].map(r => `${r.id}${r.status}${r.actualStat}${r.locked ? 1 : 0}${r.liveStat ?? ''}`).join(',')].join('|');
      const cardsSame = cards.dataset.sig === sig;
      let html = '';
      if (!cardsSame) darkState.view = list;
      if (cardsSame) { /* nothing on the cards changed */ }
      else if (fresh) {
        html = list.length ? list.map((pl, i) => darkCardHtml(pl, i, recs.get(pl.id))).join('')
          : `<div class="text-xs text-gray-500">${darkState.sort === 'setup' ? 'No setups in the long-shot zone for this filter tonight: nobody\'s ceiling is clearly above his usual night. Try "Most likely" to see the biggest ceilings anyway.' : 'Nothing in the long-shot zone for this filter.'}</div>`;
      } else {
        const todays = [...recs.values()];
        const sg = state.slate.dateKey === today ? getSlateGames() : [];
        const why = state.slate.dateKey !== today ? 'Long shots are built for today\'s slate.'
          : state.slate.loading ? 'Loading today\'s slate…'
          : !sg.length ? 'No NBA games today. The record below keeps every past day.'
          : !sg.some(g => g.state === 'pre') ? 'Tonight\'s games have all started: long shots are built before tip. The record below updates as games go final.'
          : !candState.builtAt ? 'Waiting for today\'s player scan…' : 'Reading every player\'s ceiling…';
        html = todays.length
          ? todays.sort((a, b) => (b.score || 0) - (a.score || 0)).map(r => `<div class="bg-[#07090F] border border-fuchsia-500/30 rounded-2xl p-3.5 space-y-1.5"><div class="flex items-start justify-between gap-2"><div><div class="text-xs font-bold text-white">${escapeHtml(r.player)}</div><div class="text-[10px] font-mono text-gray-500">${escapeHtml(r.team)} vs ${escapeHtml(r.opp)}</div><div class="mt-1 text-sm font-extrabold text-fuchsia-200">${r.k}+ ${escapeHtml(DARK_NAMES[r.market] || r.market)}</div></div><div class="text-right"><div class="text-2xl leading-none font-mono font-extrabold text-white">${darkFair(r.p)}</div><div class="text-[10px] text-gray-500 mt-1">fair · chance ${fmtPct(r.p, 0)}</div></div></div><div>${darkStatusChip(r, isNum(r.liveStat) ? `${r.liveStat} now` : '')}</div></div>`).join('')
          : `<div class="text-xs text-gray-500">${why}</div>`;
      }
      if (!cardsSame) {
        cards.innerHTML = html;
        cards.dataset.sig = sig;
        darkState.view.forEach((pl, i) => {
          const el = document.getElementById(`dk-odds-${i}`);
          const dkp = typeof bookMilestoneFor === 'function' && pl.read ? bookMilestoneFor(pl.read.eventId, pl.read.athleteId, pl.market, pl.k) : null;
          const v = typed.get(pl.id) || (dkp ? dkp.am : '');   // v3.3: DraftKings' price for this milestone, if posted
          if (el && dkp && !typed.get(pl.id)) el.title = 'DraftKings price (via ESPN) — type over it to use your own';
          if (!el || !v) return;
          el.value = v; darkOddsPreview(i);
          if (focusId === pl.id) el.focus();
        });
      }
      // live
      const liveEl = document.getElementById('dark-live');
      const liveSig = `${darkLive.day}|${darkLive.lastAt ? darkLive.lastAt.getTime() : 0}|${darkLive.error}|${darkLive.view.length}|${darkLive.busy ? 1 : 0}`;
      if (liveEl && liveEl.dataset.sig !== liveSig) {
        liveEl.dataset.sig = liveSig;
        const anyData = darkLive.view.length || [...darkLive.games.values()].some(g => g.state === 'in');
        const upd = darkLive.lastAt ? `updated ${darkLive.lastAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}` : '';
        liveEl.classList.toggle('hidden', !anyData);
        liveEl.innerHTML = anyData ? `<div class="flex flex-wrap items-center justify-between gap-2">
            <div class="text-xs font-bold text-white flex items-center gap-2"><span class="w-2 h-2 rounded-full bg-fuchsia-400 animate-pulse"></span>Catching fire</div>
            <div class="flex items-center gap-2 text-[10px] font-mono text-gray-500">${escapeHtml(darkLive.error || upd)}<button onclick="darkRefreshLive()" class="px-2 py-0.5 rounded-md bg-[#1B253A] text-fuchsia-200 hover:bg-fuchsia-500 hover:text-[#07090F] font-bold transition">Refresh</button></div>
          </div>
          <p class="text-[10px] text-gray-400">"Raw pace" is the straight tick rate: points so far stretched over 48 minutes, the way 18 in a first quarter reads as 72. The honest projection starts from what the model expected before tip, moves toward what he's doing tonight as his minutes pile up, and trims for the clock, the score and fouls. Before-tip chances are tail-checked; live chances come straight from the honest projection.</p>
          ${darkLive.view.length ? `<div class="grid grid-cols-1 lg:grid-cols-2 gap-2">${darkLive.view.map(darkFireHtml).join('')}</div>` : '<div class="text-[11px] text-gray-500">Nobody is running hot enough yet to turn a long shot live.</div>'}` : '';
      }
      const recEl = document.getElementById('dark-record');
      const settledSig = darkStore.log.reduce((a, r) => a + (r.status === 'Hit' ? 1000 : r.status === 'Miss' ? 1 : 0), 0);
      const recSig = `${darkStore.rev}|${settledSig}|${Object.keys(darkStore.days).length}`;
      if (recEl && recEl.dataset.sig !== recSig) { recEl.dataset.sig = recSig; recEl.innerHTML = darkRecordHtml(); }
    }
