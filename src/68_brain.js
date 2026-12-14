    // =========================================================================
    // 7c. THE BRAIN (v3.0) — an idea lab that keeps inventing, testing and retiring its own betting ideas.
    //
    //   Every finished day the history replay downloads, the morning scan's props (every clean player-market,
    //   not only the picks) are filed with ~30 facts known before tip — rest, home/road, spread, opponent
    //   defense and pace as of that day, usage spikes, minutes trend, form, where the line sits vs his season,
    //   teammates out, star/role, grade tier, how sure the model was, line size — and whether the Over hit.
    //
    //   Ideas are slices of those facts (one or two, overall or for one market): "AST Overs for role players
    //   in fast games". Once a week the brain searches the last 35 days for slices where Overs hit clearly more
    //   or less often than the model said, and proposes the strongest. Then it waits for matching props it had
    //   never seen. v3.2: the evidence keeps building — a first verdict at 400 new props, then another every
    //   200 up to 2,000. Confirmed (same direction, z ≥ 2.6, a bar set for repeated looks) -> live, and it
    //   shifts the chance of matching props by a shrunk, capped amount. Dropped once even an optimistic read
    //   is under 1.5 points, or at 2,000 props without confirmation. (v3.0 judged once at 400 props, which
    //   could only confirm effects of about 7+ points.) Live ideas keep being checked on new games and are
    //   retired if the edge fades or flips. Everything is dated, so a past day only ever uses ideas that were
    //   already live before it.
    //
    //   Guardrails: a stricter bar for repeated looks, error bars widened for one player's markets moving
    //   together, effects pulled halfway back and capped (±5 pts an idea, ±8 total), a plain-English
    //   changelog, a version number, a pause switch, per-idea veto and a full reset.
    // =========================================================================
    const BRAIN_KEY = 'ironclad.v2.brain';
    const BRAIN_SCHEMA = 2;               // v3.2: re-learned once on the calibrated model with sequential tests
    const BRAIN_MARKETS = ['PTS', 'REB', 'AST', 'PRA', 'P+R', 'P+A', 'R+A'];   // the morning scan's markets
    const BRAIN_ROW_DAYS = 35;           // raw observations kept for finding new ideas
    const BRAIN_MAX_TESTING = 24;        // ideas under test at once
    const BRAIN_TARGET_N = 400;          // later props an idea is judged on (decided once, when reached)
    const BRAIN_Z_PROPOSE = 2.5, BRAIN_MIN_N_PROPOSE = 150, BRAIN_MIN_R_PROPOSE = 0.03;
    const BRAIN_Z_PROMOTE = 2.0;         // (v3.0's one-look bar; kept for reference)
    const BRAIN_LOOK_FIRST = 400, BRAIN_LOOK_EVERY = 200, BRAIN_MAX_N = 2000;   // sequential test (v3.2)
    const BRAIN_Z_SEQ = 2.6;             // confirmation bar that holds up under repeated looks (Pocock-style)
    const BRAIN_FUTILITY = 0.015;        // drop once the optimistic end (edge + 2 SE) is under 1.5 points
    const BRAIN_MAX_TEST_DAYS_LONG = 150; // still undecided this long after it was proposed: dropped
    const BRAIN_SHRINK_N = 400;          // applied effect = measured edge × n / (n + 400)
    const BRAIN_CAP_IDEA = 0.05, BRAIN_CAP_TOTAL = 0.08;
    const BRAIN_CLUSTER = 1.8;           // one player's markets move together: widen the error bars
    const BRAIN_DISCOVER_EVERY = 7;      // days between searches
    const BRAIN_MAX_TEST_DAYS = 75;      // an idea too rare to reach its test size in this long is dropped
    const BRAIN_LOG_MAX = 300;

    // Facts filed with every prop (bit = position). `t` = phrase used in an idea's description.
    const BRAIN_FEATS = [
      { k: 'home', t: 'at home' }, { k: 'road', t: 'on the road' },
      { k: 'b2b', t: 'on the second night of a back-to-back' }, { k: 'rested', t: 'with 3+ days of rest' },
      { k: 'fav', t: 'as a 7+ point favorite' }, { k: 'dog', t: 'as a 7+ point underdog' }, { k: 'close', t: 'in a close spread (≤3)' },
      { k: 'toughD', t: 'against a top defense' }, { k: 'softD', t: 'against a weak defense' },
      { k: 'fast', t: 'in a fast-paced game' }, { k: 'slow', t: 'in a slow game' },
      { k: 'usg', t: 'during a usage spike' }, { k: 'minUp', t: 'with minutes trending up (+3)' }, { k: 'minDown', t: 'with minutes trending down (−3)' },
      { k: 'hot', t: 'after clearing this line 7+ of the last 10' }, { k: 'cold', t: 'after clearing it 3 or fewer of the last 10' },
      { k: 'lineLow', t: 'when the line sits low for his season (cleared 62%+)' }, { k: 'lineHigh', t: 'when the line sits high for his season (cleared ≤45%)' },
      { k: 'tmOut', t: 'with a teammate out' },
      { k: 'star', t: 'for high-usage stars (27%+)' }, { k: 'role', t: 'for role players (<18% usage)' },
      { k: 'steady', t: 'when the projection is steady' }, { k: 'insul', t: 'when cold-night insulation is high' },
      { k: 'gA2', t: 'graded A++' }, { k: 'gA1', t: 'graded A+' }, { k: 'gA', t: 'graded A' }, { k: 'gB', t: 'graded B' },
      { k: 'sure', t: 'when the model is 60%+ sure' }, { k: 'toss', t: 'when the model is under 54%' },
      { k: 'bigLine', t: 'on big lines' }
    ];
    const BF = Object.fromEntries(BRAIN_FEATS.map((f, i) => [f.k, i]));
    const BRAIN_BIG_LINE = { PTS: 22.5, REB: 9.5, AST: 7.5, PRA: 34.5, 'P+R': 28.5, 'P+A': 28.5, 'R+A': 13.5 };
    const BRAIN_EXCLUSIVE = [['home', 'road'], ['b2b', 'rested'], ['fav', 'dog'], ['fav', 'close'], ['dog', 'close'], ['toughD', 'softD'], ['fast', 'slow'], ['minUp', 'minDown'], ['hot', 'cold'],
      ['lineLow', 'lineHigh'], ['star', 'role'], ['gA2', 'gA1'], ['gA2', 'gA'], ['gA2', 'gB'], ['gA1', 'gA'], ['gA1', 'gB'], ['gA', 'gB'], ['sure', 'toss']]
      .map(([a, b]) => [BF[a], BF[b]]);

    const brain = { v: BRAIN_SCHEMA, rows: {}, counts: {}, ideas: {}, log: [], version: 0, paused: false, disabled: {}, lastDiscover: '', lastDay: '', epoch: 1, seq: 0, rev: 1 };

    // ---------------------------------------------------------------- facts (pure)
    // ctx: market, home, restDays, spread, oppAdjD, lgAdjD, gamePace, lgPace, usgSpike, minL7, minSzn,
    //      l10Rate, seasonRate, tmOut, sznUsg, ingr (grade-ingredient bits), modelGrade, p, line
    function brainFeatures(c) {
      let m = 0;
      const set = (k, on) => { if (on) m |= (1 << BF[k]); };
      set('home', c.home === true); set('road', c.home === false);
      set('b2b', c.restDays === 0); set('rested', isNum(c.restDays) && c.restDays >= 3);
      set('fav', isNum(c.spread) && c.spread <= -7); set('dog', isNum(c.spread) && c.spread >= 7); set('close', isNum(c.spread) && Math.abs(c.spread) <= 3);
      set('toughD', isNum(c.oppAdjD) && isNum(c.lgAdjD) && c.oppAdjD <= c.lgAdjD - 2.5); set('softD', isNum(c.oppAdjD) && isNum(c.lgAdjD) && c.oppAdjD >= c.lgAdjD + 2.5);
      set('fast', isNum(c.gamePace) && isNum(c.lgPace) && c.gamePace >= c.lgPace + 1.5); set('slow', isNum(c.gamePace) && isNum(c.lgPace) && c.gamePace <= c.lgPace - 1.5);
      set('usg', !!c.usgSpike);
      set('minUp', isNum(c.minL7) && isNum(c.minSzn) && c.minL7 - c.minSzn >= 3); set('minDown', isNum(c.minL7) && isNum(c.minSzn) && c.minL7 - c.minSzn <= -3);
      set('hot', isNum(c.l10Rate) && c.l10Rate >= 0.7); set('cold', isNum(c.l10Rate) && c.l10Rate <= 0.3);
      set('lineLow', isNum(c.seasonRate) && c.seasonRate >= 0.62); set('lineHigh', isNum(c.seasonRate) && c.seasonRate <= 0.45);
      set('tmOut', !!c.tmOut);
      set('star', isNum(c.sznUsg) && c.sznUsg >= 27); set('role', isNum(c.sznUsg) && c.sznUsg < 18);
      set('steady', !!(c.ingr & 1)); set('insul', !!(c.ingr & 2));
      set('gA2', c.modelGrade === 'A++'); set('gA1', c.modelGrade === 'A+'); set('gA', c.modelGrade === 'A'); set('gB', c.modelGrade === 'B');
      set('sure', isNum(c.p) && c.p >= 0.60); set('toss', isNum(c.p) && c.p < 0.54);
      set('bigLine', isNum(c.line) && isNum(BRAIN_BIG_LINE[c.market]) && c.line >= BRAIN_BIG_LINE[c.market]);
      return m;
    }

    // ---------------------------------------------------------------- observations (compact)
    // A day = "mask36|mPPy;…" — mask in base 36, market index, chance ×100 (2 digits), hit 0/1.
    function brainEncodeRows(rows) {
      return rows.map(r => `${r.mask.toString(36)}|${r.m}${String(Math.max(1, Math.min(99, Math.round(r.p * 100)))).padStart(2, '0')}${r.y ? 1 : 0}`).join(';');
    }
    function brainDecodeRows(s) {
      if (!s) return [];
      return s.split(';').map(t => { const [a, b = ''] = t.split('|'); return { mask: parseInt(a, 36), m: +b[0], p: +b.slice(1, 3) / 100, y: +b[3] }; })
        .filter(r => Number.isFinite(r.mask) && r.m >= 0 && r.m < BRAIN_MARKETS.length && r.p > 0 && r.p < 1 && (r.y === 0 || r.y === 1));
    }

    // ---------------------------------------------------------------- statistics (pure)
    const bStat = () => ({ n: 0, h: 0, sp: 0, sv: 0 });
    function bAdd(s, r) { s.n++; s.h += r.y; s.sp += r.p; s.sv += r.p * (1 - r.p); }
    function bEdge(s) { return s.n ? (s.h - s.sp) / s.n : 0; }                                  // actual hit rate − model's chance
    function bZ(s) { return s.sv > 0 ? (s.h - s.sp) / Math.sqrt(s.sv * BRAIN_CLUSTER) : 0; }
    function bSe(s) { return s.n ? Math.sqrt(Math.max(0, s.sv) * BRAIN_CLUSTER) / s.n : 1; }
    function brainMatches(idea, r) {
      if (idea.mk >= 0 && r.m !== idea.mk) return false;
      if (!(r.mask & (1 << idea.f1))) return false;
      return idea.f2 < 0 || !!(r.mask & (1 << idea.f2));
    }
    const brainKey = (mk, f1, f2) => `${mk}|${f1}|${f2}`;
    function brainShrunk(s) {
      const e = bEdge(s) * s.n / (s.n + BRAIN_SHRINK_N);
      return Math.max(-BRAIN_CAP_IDEA, Math.min(BRAIN_CAP_IDEA, e));
    }
    // Search: every slice (one or two facts, all markets or one), scored on the given rows.
    function brainSearch(rows) {
      const NF = BRAIN_FEATS.length, W = NF + 1, SL = BRAIN_MARKETS.length + 1;
      const size = SL * NF * W;
      const N = new Float64Array(size), H = new Float64Array(size), SP = new Float64Array(size), SV = new Float64Array(size);
      const bits = new Int32Array(NF);
      rows.forEach(r => {
        let nb = 0;
        for (let i = 0; i < NF; i++) if (r.mask & (1 << i)) bits[nb++] = i;
        const v = r.p * (1 - r.p);
        for (const slot of [0, r.m + 1]) {
          const base = slot * NF * W;
          for (let a = 0; a < nb; a++) {
            const i = bits[a], row = base + i * W;
            let k = row + NF; N[k]++; H[k] += r.y; SP[k] += r.p; SV[k] += v;            // single fact
            for (let b = a + 1; b < nb; b++) { k = row + bits[b]; N[k]++; H[k] += r.y; SP[k] += r.p; SV[k] += v; }
          }
        }
      });
      const out = [];
      for (let slot = 0; slot < SL; slot++) for (let i = 0; i < NF; i++) for (let j = i + 1; j <= NF; j++) {
        const k = slot * NF * W + i * W + j;
        const n = N[k];
        if (n < BRAIN_MIN_N_PROPOSE) continue;
        const d = H[k] - SP[k], z = SV[k] > 0 ? d / Math.sqrt(SV[k] * BRAIN_CLUSTER) : 0, r = d / n;
        out.push({ mk: slot - 1, f1: i, f2: j === NF ? -1 : j, n, h: H[k], sp: SP[k], sv: SV[k], r, z });
      }
      return out;
    }
    // Which new ideas to test (pure): strong in-sample slices not already tracked or recently dropped,
    // skipping a two-fact slice that says nothing beyond one of its facts.
    function brainPropose(found, tracked, slots, recentlyRetired = new Set()) {
      const cand = found.filter(c => Math.abs(c.z) >= BRAIN_Z_PROPOSE && Math.abs(c.r) >= BRAIN_MIN_R_PROPOSE)
        .filter(c => !BRAIN_EXCLUSIVE.some(([a, b]) => (c.f1 === a && c.f2 === b) || (c.f1 === b && c.f2 === a)));
      const byKey = new Map(found.map(c => [brainKey(c.mk, c.f1, c.f2), c]));
      const picked = [];
      cand.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
      for (const c of cand) {
        if (picked.length >= slots) break;
        const key = brainKey(c.mk, c.f1, c.f2);
        if (tracked.has(key) || recentlyRetired.has(key)) continue;
        if (c.f2 >= 0) {
          const parts = [brainKey(c.mk, c.f1, -1), brainKey(c.mk, c.f2, -1)];
          if (parts.some(p => { const s = byKey.get(p); return (tracked.has(p) || picked.some(x => brainKey(x.mk, x.f1, x.f2) === p)) || (s && Math.sign(s.r) === Math.sign(c.r) && Math.abs(c.r - s.r) < 0.02); })) continue;
        }
        picked.push(c);
      }
      return picked;
    }

    // ---------------------------------------------------------------- describing ideas
    function brainIdeaText(idea) {
      const mk = idea.mk >= 0 ? `${BRAIN_MARKETS[idea.mk]} Overs` : 'Overs';
      const parts = [BRAIN_FEATS[idea.f1]?.t, idea.f2 >= 0 ? BRAIN_FEATS[idea.f2]?.t : null].filter(Boolean);
      return `${mk} ${parts.join(' and ')}`;
    }
    const pts = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)} pts`;

    // ---------------------------------------------------------------- the daily life of the brain
    // Called by the history replay once a day's props have been scanned (and its picks made).
    // rows: [{ mask, m, p, y }] — p is the model's chance before the brain.
    function brainObserve(D, rows) {
      brain.rows[D] = brainEncodeRows(rows);
      brain.counts[D] = rows.length;
      if (!brain.lastDay || D > brain.lastDay) brain.lastDay = D;
      const cutoff = addDaysToKey(brain.lastDay, -BRAIN_ROW_DAYS);
      Object.keys(brain.rows).forEach(d => { if (d < cutoff) delete brain.rows[d]; });
      brainLive(D, rows);
      if (!brain.lastDiscover || goldDayDiff(D, brain.lastDiscover) >= BRAIN_DISCOVER_EVERY) brainDiscover(D);
      brainChanged();
    }
    function brainLog(d, t, idea, msg) {
      brain.log.unshift({ d, t, id: idea ? idea.id : '', msg });
      if (brain.log.length > BRAIN_LOG_MAX) brain.log.length = BRAIN_LOG_MAX;
    }
    function brainLive(D, rows) {
      Object.values(brain.ideas).forEach(idea => {
        if (idea.stage === 'retired') return;
        if (!(D > idea.born) || (idea.lastD && D <= idea.lastD)) return;   // only games it hadn't seen, each day once
        idea.lastD = D;
        const hit = rows.filter(r => brainMatches(idea, r));
        hit.forEach(r => bAdd(idea.oos, r));
        if (idea.stage === 'test') {
          const n = idea.oos.n, age = goldDayDiff(D, idea.born);
          if (n >= BRAIN_LOOK_FIRST && n >= (idea.nextLook || BRAIN_LOOK_FIRST)) {
            idea.nextLook = (Math.floor(n / BRAIN_LOOK_EVERY) + 1) * BRAIN_LOOK_EVERY;
            const z = bZ(idea.oos), r = bEdge(idea.oos), se = bSe(idea.oos);
            if (Math.sign(r) === idea.sign && z * idea.sign >= BRAIN_Z_SEQ) {
              const eff = brainShrunk(idea.oos);
              Object.assign(idea, { stage: 'live', promotedAt: D, eff: [[D, +eff.toFixed(4)]], post: bStat(), nextCheck: BRAIN_TARGET_N });
              brain.version++;
              brainLog(D, 'live', idea, `Went live: ${brainIdeaText(idea)} — on ${n} new props they hit ${pts(r)} vs the model (z ${z.toFixed(1)}). The brain now adds ${pts(eff)}.`);
            } else if (idea.sign * r + 2 * se < BRAIN_FUTILITY || n >= BRAIN_MAX_N) {
              Object.assign(idea, { stage: 'retired', retiredAt: D, why: 'not confirmed' });
              brainLog(D, 'retired', idea, `Dropped: ${brainIdeaText(idea)} — on ${n} new props it was ${pts(r)} vs the model (z ${z.toFixed(1)}), ${n >= BRAIN_MAX_N ? 'still not enough to trust' : 'too small to matter even at its best'}.`);
            }
          } else if (n < BRAIN_LOOK_FIRST && age > BRAIN_MAX_TEST_DAYS) {
            Object.assign(idea, { stage: 'retired', retiredAt: D, why: 'too rare' });
            brainLog(D, 'retired', idea, `Dropped: ${brainIdeaText(idea)} — too rare to test (${n} props in ${BRAIN_MAX_TEST_DAYS} days).`);
          } else if (age > BRAIN_MAX_TEST_DAYS_LONG) {
            Object.assign(idea, { stage: 'retired', retiredAt: D, why: 'not confirmed' });
            brainLog(D, 'retired', idea, `Dropped: ${brainIdeaText(idea)} — still undecided after ${n} new props in ${BRAIN_MAX_TEST_DAYS_LONG} days.`);
          }
          return;
        }
        // live: keep checking on new games
        if (!(D > idea.promotedAt)) return;
        hit.forEach(r => bAdd(idea.post, r));
        if (idea.post.n >= idea.nextCheck) {
          idea.nextCheck += BRAIN_TARGET_N;
          const rp = bEdge(idea.post), zp = bZ(idea.post), cur = idea.eff[idea.eff.length - 1][1];
          if (Math.sign(rp) !== idea.sign && Math.abs(zp) >= 1.0) {
            Object.assign(idea, { stage: 'retired', retiredAt: D, why: 'reversed' });
            brain.version++;
            brainLog(D, 'retired', idea, `Retired: ${brainIdeaText(idea)} — since going live it ran ${pts(rp)} vs the model (z ${zp.toFixed(1)}): the edge flipped.`);
          } else if (Math.abs(rp) < 0.25 * Math.abs(cur)) {
            Object.assign(idea, { stage: 'retired', retiredAt: D, why: 'faded' });
            brain.version++;
            brainLog(D, 'retired', idea, `Retired: ${brainIdeaText(idea)} — since going live it ran only ${pts(rp)} vs the model: the edge faded.`);
          } else {
            const eff = brainShrunk(idea.oos);
            if (Math.abs(eff - cur) >= 0.005) { idea.eff.push([D, +eff.toFixed(4)]); brain.version++; brainLog(D, 'tuned', idea, `Re-tuned: ${brainIdeaText(idea)} now ${pts(eff)} (was ${pts(cur)}) after ${idea.post.n} more props.`); }
          }
        }
      });
    }
    function brainDiscover(D) {
      const days = Object.keys(brain.rows).filter(d => d <= D);
      if (days.length < 10) return;                         // needs a couple of weeks of games first
      brain.lastDiscover = D;
      const testing = Object.values(brain.ideas).filter(i => i.stage === 'test').length;
      const slots = BRAIN_MAX_TESTING - testing;
      if (slots <= 0) return;
      const rows = days.flatMap(d => brainDecodeRows(brain.rows[d]));
      const tracked = new Set(Object.values(brain.ideas).filter(i => i.stage !== 'retired').map(i => i.key));
      const recent = new Set(Object.values(brain.ideas).filter(i => i.stage === 'retired' && goldDayDiff(D, i.retiredAt) <= 60).map(i => i.key));
      brainPropose(brainSearch(rows), tracked, slots, recent).forEach(c => {
        const key = brainKey(c.mk, c.f1, c.f2);
        const id = `i${(++brain.seq).toString(36)}`;
        const idea = { id, key, mk: c.mk, f1: c.f1, f2: c.f2, sign: Math.sign(c.r), born: D, stage: 'test', is: { n: c.n, r: +c.r.toFixed(4), z: +c.z.toFixed(2) }, oos: bStat() };
        brain.ideas[id] = idea;
        brainLog(D, 'proposed', idea, `New idea: ${brainIdeaText(idea)} — over the last ${days.length} days they hit ${pts(c.r)} vs the model (${c.n} props, z ${c.z.toFixed(1)}). Testing it on new props it hasn't seen (first verdict at ${BRAIN_LOOK_FIRST}, then every ${BRAIN_LOOK_EVERY} up to ${BRAIN_MAX_N.toLocaleString()}).`);
      });
      // keep the store small: old retired ideas collapse into the changelog
      const old = Object.values(brain.ideas).filter(i => i.stage === 'retired' && goldDayDiff(D, i.retiredAt) > 120);
      old.forEach(i => { delete brain.ideas[i.id]; });
    }

    // ---------------------------------------------------------------- applying ideas (as of a date)
    let brainLiveCache = { rev: -1, list: [] };
    function brainLiveIdeas() {
      if (brainLiveCache.rev !== brain.rev) brainLiveCache = { rev: brain.rev, list: Object.values(brain.ideas).filter(i => i.promotedAt) };
      return brainLiveCache.list;
    }
    // Ideas that were live before D (decided on D-1 or earlier) and not retired before D.
    function brainAdjust(mask, mIdx, asOf) {
      if (brain.paused || !isNum(mask) || mIdx < 0 || !asOf) return null;
      let adj = 0;
      const used = [];
      const r = { mask, m: mIdx };
      for (const idea of brainLiveIdeas()) {
        if (!(idea.promotedAt < asOf)) continue;
        if (idea.retiredAt && idea.retiredAt < asOf) continue;
        if (brain.disabled[idea.id]) continue;
        if (!brainMatches(idea, r)) continue;
        let e = 0;
        for (const [d, v] of idea.eff) { if (d < asOf) e = v; else break; }
        if (!e) continue;
        adj += e; used.push({ id: idea.id, e });
      }
      if (!used.length) return null;
      adj = Math.max(-BRAIN_CAP_TOTAL, Math.min(BRAIN_CAP_TOTAL, adj));
      return { adj, used };
    }

    // ---------------------------------------------------------------- controls
    function brainChanged() { brain.rev++; saveBrain(); }
    function brainTogglePause() {
      brain.paused = !brain.paused; brain.version++;
      brainLog(state.todayKey, 'user', null, brain.paused ? 'You paused the brain: no idea changes any chance until you turn it back on (it keeps learning).' : 'You turned the brain back on.');
      brainChanged(); afterBrainControl();
    }
    function brainToggleIdea(id) {
      const idea = brain.ideas[id];
      if (!idea) return;
      if (brain.disabled[id]) delete brain.disabled[id]; else brain.disabled[id] = 1;
      brain.version++;
      brainLog(state.todayKey, 'user', idea, `${brain.disabled[id] ? 'You switched off' : 'You switched back on'}: ${brainIdeaText(idea)}.`);
      brainChanged(); afterBrainControl();
    }
    function brainReset() {
      if (!confirm('Reset the brain? It forgets every idea and re-learns the season from scratch in the background (a few minutes). Your picks, slips and settings are kept.')) return;
      const epoch = (brain.epoch || 1) + 1;
      Object.assign(brain, { rows: {}, counts: {}, ideas: {}, log: [], version: 0, paused: false, disabled: {}, lastDiscover: '', lastDay: '', epoch });
      brainLog(state.todayKey, 'user', null, 'You reset the brain. It is re-learning the season from the first game.');
      brainChanged();
      if (typeof runHistoryRebuild === 'function') runHistoryRebuild({ manual: true });
      afterBrainControl();
    }
    function afterBrainControl() {
      if (typeof buildCandidates === 'function') Promise.resolve(buildCandidates({ force: true })).catch(() => {});
      if (typeof renderAllDataViews === 'function') renderAllDataViews();
      if (typeof renderBrainConsole === 'function') renderBrainConsole();
    }
    function brainSummary() {
      const all = Object.values(brain.ideas);
      const live = all.filter(i => i.stage === 'live'), testing = all.filter(i => i.stage === 'test');
      return { live: live.length, liveOn: live.filter(i => !brain.disabled[i.id]).length, testing: testing.length,
        retired: brain.log.filter(e => e.t === 'retired').length, proposed: brain.log.filter(e => e.t === 'proposed').length,
        days: Object.keys(brain.counts).length, seen: Object.values(brain.counts).reduce((a, b) => a + b, 0), version: brain.version, paused: brain.paused, lastDay: brain.lastDay };
    }

    // ---------------------------------------------------------------- storage (own key)
    function loadBrain() {
      try {
        const raw = Persist.ok ? localStorage.getItem(BRAIN_KEY) : null;
        const s = raw ? JSON.parse(raw) : null;
        if (s && s.v === BRAIN_SCHEMA && s.ideas && s.rows) {
          Object.assign(brain, { rows: s.rows, counts: s.counts || {}, ideas: s.ideas, log: Array.isArray(s.log) ? s.log : [], version: s.version || 0, paused: !!s.paused, disabled: s.disabled || {},
            lastDiscover: s.lastDiscover || '', lastDay: s.lastDay || '', epoch: s.epoch || 1, seq: s.seq || 0 });
        } else {
          // No saved brain but days already replayed with one (storage cleared): re-learn them.
          const be = Object.values(state.histMeta.processed || {}).reduce((a, x) => Math.max(a, (x && x.be) || 0), 0);
          if (be) brain.epoch = be + 1;
        }
      } catch (e) { /* a fresh brain re-learns from the replay */ }
      brain.rev++;
    }
    let brainSaveTimer = null;
    function brainWrite() {
      if (!Persist.ok) return;
      const { rows, counts, ideas, log, version, paused, disabled, lastDiscover, lastDay, epoch, seq } = brain;
      const body = JSON.stringify({ v: BRAIN_SCHEMA, savedAt: new Date().toISOString(), rows, counts, ideas, log, version, paused, disabled, lastDiscover, lastDay, epoch, seq });
      try { localStorage.setItem(BRAIN_KEY, body); }
      catch (e) {
        try { localStorage.removeItem(LOG_CACHE_KEY); localStorage.setItem(BRAIN_KEY, body); }
        catch (e2) { console.warn('Brain not saved (storage full):', e2); }
      }
    }
    function saveBrain() { clearTimeout(brainSaveTimer); brainSaveTimer = setTimeout(brainWrite, 900); }
    function brainFlush() { if (brainSaveTimer) { clearTimeout(brainSaveTimer); brainSaveTimer = null; brainWrite(); } }
