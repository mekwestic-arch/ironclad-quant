    // =========================================================================
    // THE BRAIN (v2.0) — an idea lab that keeps inventing, testing and retiring its own ideas.
    //
    //   Every week the history replay scans, every clean model-graded prop (not only the picks) is filed with
    //   ~30 facts known before kickoff — home/road, spread, total, dome/weather, matchup vs his position,
    //   role surge, teammate out, QB change, last-5 form, where the line sits vs his season, position, grade,
    //   how sure the model was, prime time — and whether the Over cleared.
    //
    //   Ideas are slices of those facts (one or two, overall or for one market): "Receptions Overs for tight
    //   ends in domes". Each week the brain searches the last 6 weeks for slices where Overs cleared clearly
    //   more or less often than the model said, and proposes the strongest. Then it waits: an idea is judged
    //   once, on the next 300 matching props it had never seen. Confirmed (same direction, z ≥ 2) -> live, and
    //   it shifts the chance of matching props by a shrunk, capped amount. Not confirmed -> dropped. Live ideas
    //   keep being checked on new games and are dropped if the edge fades or flips. Only ideas common enough to be
    //   judged within ~12 weeks are tried (a football season is short). Everything is dated by
    //   week, so a past week only ever uses ideas that were already live before it.
    //
    //   Guardrails: one look per test, error bars widened for one player's markets moving together, effects
    //   pulled back toward zero and capped (±5 pts an idea, ±8 total), a plain-English diary, a pause switch,
    //   a per-idea off switch and a full reset. The grade audit and learning keep using the model without it.
    // =========================================================================
    const BRAIN_KEY = 'ironclad.nfl.brain';
    const BRAIN_SCHEMA = 1;
    const BRAIN_MARKETS = ['rec', 'rec_yds', 'rush_yds', 'rush_att', 'rush_rec_yds', 'pass_yds', 'pass_att', 'pass_cmp', 'pass_rush_yds'];
    const BRAIN_ROW_WEEKS = 6;           // weeks of raw observations kept for finding new ideas
    const BRAIN_MIN_WEEKS = 4;           // weeks of games before the first search
    const BRAIN_MAX_TESTING = 24;
    const BRAIN_TARGET_N = 300;
    const BRAIN_Z_PROPOSE = 2.5, BRAIN_MIN_N_PROPOSE = 150, BRAIN_MIN_R_PROPOSE = 0.03;
    const BRAIN_Z_PROMOTE = 2.0;
    const BRAIN_SHRINK_N = 300;
    const BRAIN_CAP_IDEA = 0.05, BRAIN_CAP_TOTAL = 0.08;
    const BRAIN_CLUSTER = 2.5;           // a player's markets (catches, yards, catches+rush yards…) move together: widen the error bars
    const BRAIN_MAX_TEST_WEEKS = 12, BRAIN_RETRY_AFTER = 8, BRAIN_FORGET_AFTER = 16;
    const BRAIN_LOG_MAX = 300;

    const BRAIN_FEATS = [
      { k: 'home', t: 'at home' }, { k: 'road', t: 'on the road' },
      { k: 'fav', t: 'as a 6.5+ point favorite' }, { k: 'dog', t: 'as a 6.5+ point underdog' }, { k: 'close', t: 'in a close spread (≤3)' },
      { k: 'hiTot', t: 'in high-total games (48+)' }, { k: 'loTot', t: 'in low-total games (≤41)' },
      { k: 'dome', t: 'in a dome' }, { k: 'badWx', t: 'in rain, snow or wind' },
      { k: 'toughD', t: 'against a defense that shuts down his position' }, { k: 'softD', t: 'against a defense that gives up a lot to his position' },
      { k: 'roleUp', t: 'during a role surge' }, { k: 'tmOut', t: 'with a teammate out' }, { k: 'qbChg', t: 'with a QB change' },
      { k: 'hot', t: 'after clearing this line 4+ of the last 5' }, { k: 'cold', t: 'after clearing it 1 or fewer of the last 5' },
      { k: 'lineLow', t: 'when the line sits low for his season (cleared 65%+)' }, { k: 'lineHigh', t: 'when the line sits high for his season (cleared ≤40%)' },
      { k: 'WR', t: 'for wide receivers' }, { k: 'TE', t: 'for tight ends' }, { k: 'RB', t: 'for running backs' }, { k: 'QB', t: 'for quarterbacks' },
      { k: 'steady', t: 'when the projection is steady' }, { k: 'insul', t: 'when cold-game insulation is high' },
      { k: 'gA2', t: 'graded A++' }, { k: 'gA1', t: 'graded A+' }, { k: 'gA', t: 'graded A' }, { k: 'gB', t: 'graded B' },
      { k: 'sure', t: 'when the model is 62%+ sure' }, { k: 'toss', t: 'when the model is under 54%' },
      { k: 'prime', t: 'in prime time' }
    ];
    const BF = Object.fromEntries(BRAIN_FEATS.map((f, i) => [f.k, i]));
    const BRAIN_EXCLUSIVE = [['home', 'road'], ['fav', 'dog'], ['fav', 'close'], ['dog', 'close'], ['hiTot', 'loTot'], ['dome', 'badWx'], ['toughD', 'softD'], ['hot', 'cold'],
      ['lineLow', 'lineHigh'], ['WR', 'TE'], ['WR', 'RB'], ['WR', 'QB'], ['TE', 'RB'], ['TE', 'QB'], ['RB', 'QB'],
      ['gA2', 'gA1'], ['gA2', 'gA'], ['gA2', 'gB'], ['gA1', 'gA'], ['gA1', 'gB'], ['gA', 'gB'], ['sure', 'toss']].map(([a, b]) => [BF[a], BF[b]]);

    const brain = { v: BRAIN_SCHEMA, rows: {}, counts: {}, ideas: {}, log: [], version: 0, paused: false, disabled: {}, lastDiscover: '', lastWeek: '', epoch: 1, seq: 0, rev: 1 };

    // A week's position on one line across seasons (regular season 1-18, then playoffs).
    function brainWeekIndex(wk) { const p = parseWeekKey(wk); return p ? p.season * 40 + (p.stype === 3 ? 18 + p.week : p.week) : 0; }
    function brainWeekGap(a, b) { return brainWeekIndex(a) - brainWeekIndex(b); }

    // ---------------------------------------------------------------- facts (pure)
    // c: home, spread (his team: negative = favored), total, wx ('dome'|'rain'|'snow'|'wind'|…), lift, roleUp, tmOut, qbChg,
    //    l5Rate, seasonRate, pos, ingr (grade-ingredient bits), modelGrade, p, prime
    function brainFeatures(c) {
      let m = 0;
      const set = (k, on) => { if (on) m |= (1 << BF[k]); };
      set('home', c.home === true); set('road', c.home === false);
      set('fav', isNum(c.spread) && c.spread <= -6.5); set('dog', isNum(c.spread) && c.spread >= 6.5); set('close', isNum(c.spread) && Math.abs(c.spread) <= 3);
      set('hiTot', isNum(c.total) && c.total >= 48); set('loTot', isNum(c.total) && c.total <= 41);
      set('dome', c.wx === 'dome'); set('badWx', ['rain', 'snow', 'wind'].includes(c.wx));
      set('toughD', isNum(c.lift) && c.lift <= -0.06); set('softD', isNum(c.lift) && c.lift >= 0.06);
      set('roleUp', !!c.roleUp); set('tmOut', !!c.tmOut); set('qbChg', !!c.qbChg);
      set('hot', isNum(c.l5Rate) && c.l5Rate >= 0.8); set('cold', isNum(c.l5Rate) && c.l5Rate <= 0.2);
      set('lineLow', isNum(c.seasonRate) && c.seasonRate >= 0.65); set('lineHigh', isNum(c.seasonRate) && c.seasonRate <= 0.40);
      set('WR', c.pos === 'WR'); set('TE', c.pos === 'TE'); set('RB', c.pos === 'RB'); set('QB', c.pos === 'QB');
      set('steady', !!(c.ingr & 1)); set('insul', !!(c.ingr & 2));
      set('gA2', c.modelGrade === 'A++'); set('gA1', c.modelGrade === 'A+'); set('gA', c.modelGrade === 'A'); set('gB', c.modelGrade === 'B');
      set('sure', isNum(c.p) && c.p >= 0.62); set('toss', isNum(c.p) && c.p < 0.54);
      set('prime', !!c.prime);
      return m;
    }
    // Night kickoffs (8 PM ET or later) and Thursday / Monday games
    const brainPrimeMemo = new Map();
    let brainEtFmt = null;
    function brainPrime(kickoff) {
      if (!kickoff) return false;
      const key = String(kickoff);
      if (brainPrimeMemo.has(key)) return brainPrimeMemo.get(key);
      const d = new Date(kickoff);
      let prime = false;
      if (isFinite(d)) {
        brainEtFmt = brainEtFmt || new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', hour12: false });
        const parts = brainEtFmt.formatToParts(d);
        const wd = parts.find(x => x.type === 'weekday')?.value, hr = +(parts.find(x => x.type === 'hour')?.value || 0) % 24;
        prime = wd === 'Thu' || wd === 'Mon' || (hr >= 20 && hr <= 23);
      }
      if (brainPrimeMemo.size > 4000) brainPrimeMemo.clear();
      brainPrimeMemo.set(key, prime);
      return prime;
    }

    // ---------------------------------------------------------------- observations (compact)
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
    function bEdge(s) { return s.n ? (s.h - s.sp) / s.n : 0; }
    function bZ(s) { return s.sv > 0 ? (s.h - s.sp) / Math.sqrt(s.sv * BRAIN_CLUSTER) : 0; }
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
            let k = row + NF; N[k]++; H[k] += r.y; SP[k] += r.p; SV[k] += v;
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
    function brainPropose(found, tracked, slots, recentlyRetired = new Set(), weeks = BRAIN_ROW_WEEKS) {
      const minN = Math.max(BRAIN_MIN_N_PROPOSE, Math.ceil(1.1 * BRAIN_TARGET_N * weeks / BRAIN_MAX_TEST_WEEKS));   // judged within the test window
      const cand = found.filter(c => c.n >= minN && Math.abs(c.z) >= BRAIN_Z_PROPOSE && Math.abs(c.r) >= BRAIN_MIN_R_PROPOSE)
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
      const mk = idea.mk >= 0 ? `${marketLabel(BRAIN_MARKETS[idea.mk])} Overs` : 'Overs';
      const parts = [BRAIN_FEATS[idea.f1]?.t, idea.f2 >= 0 ? BRAIN_FEATS[idea.f2]?.t : null].filter(Boolean);
      return `${mk} ${parts.join(' and ')}`;
    }
    const brainPts = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)} pts`;

    // ---------------------------------------------------------------- the weekly life of the brain
    // Called by the history replay once a week's props are scanned. rows: [{ mask, m, p, y }], p = the model's chance before the brain.
    function brainObserve(W, rows) {
      brain.rows[W] = brainEncodeRows(rows);
      brain.counts[W] = rows.length;
      if (!brain.lastWeek || brainWeekGap(W, brain.lastWeek) > 0) brain.lastWeek = W;
      Object.keys(brain.rows).forEach(w => { if (brainWeekGap(brain.lastWeek, w) >= BRAIN_ROW_WEEKS) delete brain.rows[w]; });
      brainLive(W, rows);
      if (!brain.lastDiscover || brainWeekGap(W, brain.lastDiscover) >= 1) brainDiscover(W);
      brainChanged();
    }
    function brainLog(w, t, idea, msg) {
      brain.log.unshift({ w, t, id: idea ? idea.id : '', msg });
      if (brain.log.length > BRAIN_LOG_MAX) brain.log.length = BRAIN_LOG_MAX;
    }
    function brainLive(W, rows) {
      Object.values(brain.ideas).forEach(idea => {
        if (idea.stage === 'retired') return;
        if (!(brainWeekGap(W, idea.born) > 0) || (idea.lastW && brainWeekGap(W, idea.lastW) <= 0)) return;   // only weeks it hadn't seen, each once
        idea.lastW = W;
        const hit = rows.filter(r => brainMatches(idea, r));
        hit.forEach(r => bAdd(idea.oos, r));
        if (idea.stage === 'test') {
          if (idea.oos.n >= BRAIN_TARGET_N) {
            const z = bZ(idea.oos), r = bEdge(idea.oos);
            if (Math.sign(r) === idea.sign && z * idea.sign >= BRAIN_Z_PROMOTE) {
              const eff = brainShrunk(idea.oos);
              Object.assign(idea, { stage: 'live', promotedAt: W, eff: [[W, +eff.toFixed(4)]], post: bStat(), nextCheck: BRAIN_TARGET_N });
              brain.version++;
              brainLog(W, 'live', idea, `Went live: ${brainIdeaText(idea)} — on ${idea.oos.n} new props they cleared ${brainPts(r)} vs the model (z ${z.toFixed(1)}). The brain now adds ${brainPts(eff)}.`);
            } else {
              Object.assign(idea, { stage: 'retired', retiredAt: W, why: 'not confirmed' });
              brainLog(W, 'retired', idea, `Dropped: ${brainIdeaText(idea)} — on ${idea.oos.n} new props it was ${brainPts(r)} vs the model (z ${z.toFixed(1)}), not enough to trust.`);
            }
          } else if (brainWeekGap(W, idea.born) > BRAIN_MAX_TEST_WEEKS) {
            Object.assign(idea, { stage: 'retired', retiredAt: W, why: 'too rare' });
            brainLog(W, 'retired', idea, `Dropped: ${brainIdeaText(idea)} — too rare to test (${idea.oos.n} props in ${BRAIN_MAX_TEST_WEEKS} weeks).`);
          }
          return;
        }
        if (!(brainWeekGap(W, idea.promotedAt) > 0)) return;
        hit.forEach(r => bAdd(idea.post, r));
        if (idea.post.n >= idea.nextCheck) {
          idea.nextCheck += BRAIN_TARGET_N;
          const rp = bEdge(idea.post), zp = bZ(idea.post), cur = idea.eff[idea.eff.length - 1][1];
          if (Math.sign(rp) !== idea.sign && Math.abs(zp) >= 1.0) {
            Object.assign(idea, { stage: 'retired', retiredAt: W, why: 'reversed' });
            brain.version++;
            brainLog(W, 'retired', idea, `Retired: ${brainIdeaText(idea)} — since going live it ran ${brainPts(rp)} vs the model (z ${zp.toFixed(1)}): the edge flipped.`);
          } else if (Math.abs(rp) < 0.25 * Math.abs(cur)) {
            Object.assign(idea, { stage: 'retired', retiredAt: W, why: 'faded' });
            brain.version++;
            brainLog(W, 'retired', idea, `Retired: ${brainIdeaText(idea)} — since going live it ran only ${brainPts(rp)} vs the model: the edge faded.`);
          } else {
            const eff = brainShrunk(idea.oos);
            if (Math.abs(eff - cur) >= 0.005) { idea.eff.push([W, +eff.toFixed(4)]); brain.version++; brainLog(W, 'tuned', idea, `Re-tuned: ${brainIdeaText(idea)} now ${brainPts(eff)} (was ${brainPts(cur)}) after ${idea.post.n} more props.`); }
          }
        }
      });
    }
    function brainDiscover(W) {
      const weeks = Object.keys(brain.rows).filter(w => brainWeekGap(W, w) >= 0 && (brain.counts[w] || 0) > 0);
      if (weeks.length < BRAIN_MIN_WEEKS) return;
      brain.lastDiscover = W;
      const testing = Object.values(brain.ideas).filter(i => i.stage === 'test').length;
      const slots = BRAIN_MAX_TESTING - testing;
      if (slots > 0) {
        const rows = weeks.flatMap(w => brainDecodeRows(brain.rows[w]));
        const tracked = new Set(Object.values(brain.ideas).filter(i => i.stage !== 'retired').map(i => i.key));
        const recent = new Set(Object.values(brain.ideas).filter(i => i.stage === 'retired' && brainWeekGap(W, i.retiredAt) <= BRAIN_RETRY_AFTER).map(i => i.key));
        brainPropose(brainSearch(rows), tracked, slots, recent, weeks.length).forEach(c => {
          const key = brainKey(c.mk, c.f1, c.f2);
          const id = `i${(++brain.seq).toString(36)}`;
          const idea = { id, key, mk: c.mk, f1: c.f1, f2: c.f2, sign: Math.sign(c.r), born: W, stage: 'test', is: { n: c.n, r: +c.r.toFixed(4), z: +c.z.toFixed(2) }, oos: bStat() };
          brain.ideas[id] = idea;
          brainLog(W, 'proposed', idea, `New idea: ${brainIdeaText(idea)} — over the last ${weeks.length} weeks they cleared ${brainPts(c.r)} vs the model (${c.n} props, z ${c.z.toFixed(1)}). Testing it on the next ${BRAIN_TARGET_N} it hasn't seen.`);
        });
      }
      Object.values(brain.ideas).filter(i => i.stage === 'retired' && brainWeekGap(W, i.retiredAt) > BRAIN_FORGET_AFTER).forEach(i => { delete brain.ideas[i.id]; });
    }

    // ---------------------------------------------------------------- applying ideas (as of a week)
    let brainLiveCache = { rev: -1, list: [] };
    function brainLiveIdeas() {
      if (brainLiveCache.rev !== brain.rev) brainLiveCache = { rev: brain.rev, list: Object.values(brain.ideas).filter(i => i.promotedAt) };
      return brainLiveCache.list;
    }
    // Ideas decided before week W (promoted in an earlier week) and not retired before it.
    function brainAdjust(mask, mIdx, asOf) {
      if (brain.paused || !isNum(mask) || mIdx < 0 || !asOf) return null;
      let adj = 0;
      const used = [];
      const r = { mask, m: mIdx };
      for (const idea of brainLiveIdeas()) {
        if (!(brainWeekGap(asOf, idea.promotedAt) > 0)) continue;
        if (idea.retiredAt && brainWeekGap(asOf, idea.retiredAt) > 0) continue;
        if (brain.disabled[idea.id]) continue;
        if (!brainMatches(idea, r)) continue;
        let e = 0;
        for (const [w, v] of idea.eff) { if (brainWeekGap(asOf, w) > 0) e = v; else break; }
        if (!e) continue;
        adj += e; used.push({ id: idea.id, e });
      }
      if (!used.length) return null;
      adj = Math.max(-BRAIN_CAP_TOTAL, Math.min(BRAIN_CAP_TOTAL, adj));
      return { adj, used };
    }

    // ---------------------------------------------------------------- controls
    function brainChanged() { brain.rev++; saveBrain(); }
    function brainNow() { return state.currentWeek || brain.lastWeek || ''; }
    function brainTogglePause() {
      brain.paused = !brain.paused; brain.version++;
      brainLog(brainNow(), 'user', null, brain.paused ? 'You paused the brain: no idea changes any chance until you turn it back on (it keeps learning).' : 'You turned the brain back on.');
      brainChanged(); afterBrainControl();
    }
    function brainToggleIdea(id) {
      const idea = brain.ideas[id];
      if (!idea) return;
      if (brain.disabled[id]) delete brain.disabled[id]; else brain.disabled[id] = 1;
      brain.version++;
      brainLog(brainNow(), 'user', idea, `${brain.disabled[id] ? 'You switched off' : 'You switched back on'}: ${brainIdeaText(idea)}.`);
      brainChanged(); afterBrainControl();
    }
    function brainReset() {
      if (!confirm('Reset the brain? It forgets every idea and re-learns the season from scratch in the background (a few seconds). Your picks, slips and settings are kept.')) return;
      const epoch = (brain.epoch || 1) + 1;
      Object.assign(brain, { rows: {}, counts: {}, ideas: {}, log: [], version: 0, paused: false, disabled: {}, lastDiscover: '', lastWeek: '', epoch });
      brainLog(brainNow(), 'user', null, 'You reset the brain. It is re-learning the season from Week 1.');
      brainChanged();
      scheduleHistoryRebuild(300);
      afterBrainControl();
    }
    function afterBrainControl() {
      evalCacheReset();
      cand.sig = '';
      Promise.resolve(buildWeekBoard({ force: true })).catch(() => {});
      uiRefresh('all');
      if (typeof renderBrainConsole === 'function') renderBrainConsole();
    }
    function brainSummary() {
      const all = Object.values(brain.ideas);
      const live = all.filter(i => i.stage === 'live'), testing = all.filter(i => i.stage === 'test');
      return { live: live.length, liveOn: live.filter(i => !brain.disabled[i.id]).length, testing: testing.length,
        retired: brain.log.filter(e => e.t === 'retired').length, proposed: brain.log.filter(e => e.t === 'proposed').length,
        weeks: Object.keys(brain.counts).length, seen: Object.values(brain.counts).reduce((a, b) => a + b, 0), version: brain.version, paused: brain.paused, lastWeek: brain.lastWeek };
    }

    // ---------------------------------------------------------------- storage (own key)
    function loadBrain() {
      try {
        const raw = Persist.ok ? localStorage.getItem(BRAIN_KEY) : null;
        const s = raw ? JSON.parse(raw) : null;
        if (s && s.v === BRAIN_SCHEMA && s.ideas && s.rows) {
          Object.assign(brain, { rows: s.rows, counts: s.counts || {}, ideas: s.ideas, log: Array.isArray(s.log) ? s.log : [], version: s.version || 0, paused: !!s.paused, disabled: s.disabled || {},
            lastDiscover: s.lastDiscover || '', lastWeek: s.lastWeek || '', epoch: s.epoch || 1, seq: s.seq || 0 });
        } else {
          // No saved brain but weeks already replayed with one (storage cleared): re-learn them.
          const be = Object.values(state.histWeeks || {}).reduce((a, x) => Math.max(a, (x && x.be) || 0), 0);
          if (be) brain.epoch = be + 1;
        }
      } catch (e) { /* a fresh brain re-learns from the replay */ }
      brain.rev++;
    }
    let brainSaveTimer = null;
    function brainWrite() {
      if (!Persist.ok) return;
      const { rows, counts, ideas, log, version, paused, disabled, lastDiscover, lastWeek, epoch, seq } = brain;
      const body = JSON.stringify({ v: BRAIN_SCHEMA, savedAt: new Date().toISOString(), rows, counts, ideas, log, version, paused, disabled, lastDiscover, lastWeek, epoch, seq });
      try { localStorage.setItem(BRAIN_KEY, body); }
      catch (e) {
        try { localStorage.removeItem(STORE_KEYS.rosters); localStorage.setItem(BRAIN_KEY, body); }    // rosters re-download; the brain would have to re-learn
        catch (e2) { console.warn('Brain not saved (storage full):', e2); }
      }
    }
    function saveBrain() { clearTimeout(brainSaveTimer); brainSaveTimer = setTimeout(brainWrite, 900); }
    function brainFlush() { if (brainSaveTimer) { clearTimeout(brainSaveTimer); brainSaveTimer = null; brainWrite(); } }
