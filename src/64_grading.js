    // =========================================================================
    // GRADING v2 — what earns an A++ is decided by results, walk-forward.
    //
    // Model-line picks all sit near the model's median, so the model gives
    // every one of them about the same chance. The grade is a checklist on top
    // of that. The old checklist rewarded a hot last 10 and a favorable matchup,
    // which the projection already counts — so it picked the props whose line
    // was most likely inflated. Now each checklist item ("ingredient") is
    // checked every day against how every clean prop the model scanned actually
    // finished (only days before the pick's date), and stays in the A++ recipe
    // only while the evidence supports it. A hot last 10 and the matchup start
    // out of the recipe and come back only if the results prove they help.
    // One A++ per player per game, so one bad night can't count three times.
    // =========================================================================
    const GRADE_VERSION = 3;           // stored on each tracked pick (absent = the old recipe; 2 = checklist; 3 = calibrated chance, v3.2)
    const GRADE_AUDIT_VERSION = 1;     // bump to re-collect the per-day evidence
    const GRADE_INGS = [
      { key: 'steady', bit: 1, label: 'Steady projection', strict: 'projection at least 3.6× its spread', relaxed: '3.0×', defaultOn: true },
      { key: 'safe', bit: 2, label: 'Cold-night insulation', strict: 'insulation 78+', relaxed: '68+', defaultOn: true },
      { key: 'season', bit: 4, label: 'Season record at the line', strict: 'cleared this line in 60%+ of the season', relaxed: '55%+', defaultOn: true },
      { key: 'hot', bit: 8, label: 'Hot last 10', strict: 'cleared this line 7+ of the last 10', relaxed: '6+', defaultOn: false },
      { key: 'matchup', bit: 16, label: 'Favorable matchup', strict: 'matchup adds to the projection', relaxed: 'costs under 2%', defaultOn: false }
    ];
    const GRADE_DEFAULT_ACTIVE = GRADE_INGS.filter(g => g.defaultOn).reduce((m, g) => m | g.bit, 0);
    const GRADE_TIERS = ['A++', 'A+', 'A'];
    const GRADE_AUDIT_MIN_N = 300;     // player-markets on each side before the evidence counts
    const GRADE_AUDIT_CLUSTER = 1.8;   // one player's markets move together: widen the error bars
    const GRADE_Z_ON = 2.0, GRADE_Z_OFF = -1.5;

    function gradeIngredients({ consistency, insul, seasonRate, l10Rate, matchupLift }) {
      let m = 0, r = 0;
      if (isNum(consistency)) { if (consistency >= 3.6) m |= 1; if (consistency >= 3.0) r |= 1; }
      if (isNum(insul)) { if (insul >= 78) m |= 2; if (insul >= 68) r |= 2; }
      if (isNum(seasonRate)) { if (seasonRate >= 0.6) m |= 4; if (seasonRate >= 0.55) r |= 4; }
      if (isNum(l10Rate)) { if (l10Rate >= 0.7) m |= 8; if (l10Rate >= 0.6) r |= 8; }
      if (isNum(matchupLift)) { if (matchupLift >= 0) m |= 16; if (matchupLift >= -0.02) r |= 16; }
      return { m, r };
    }
    // The pre-v2.12 recipe — kept only so the Report Card can compare it on the same picks.
    function oldModelGrade({ insul, consistency, l10Rate, matchupLift }) {
      if (insul >= 78 && consistency >= 3.6 && isNum(l10Rate) && l10Rate >= 0.7 && matchupLift >= 0) return 'A++';
      if (insul >= 68 && consistency >= 3.0 && isNum(l10Rate) && l10Rate >= 0.6) return 'A+';
      return 'A';
    }
    // v3.2: model-line grades come straight from the calibrated chance of a hit (pushes left out).
    const CHANCE_GRADE = { 'A++': 0.60, 'A+': 0.56 };
    function chanceGrade(p) { return !isNum(p) ? 'A' : p >= CHANCE_GRADE['A++'] ? 'A++' : p >= CHANCE_GRADE['A+'] ? 'A+' : 'A'; }
    function modelGradeFrom(ingr, active) {
      if (!active) return 'A';
      if ((ingr.m & active) === active) return 'A++';
      if ((ingr.r & active) === active) return 'A+';
      return 'A';
    }

    // ---------------------------------------------------------------- evidence (one small record per day)
    // k[i] = [nWith, hitsWith, sumPWith, sumSqResidWith, nWithout, hitsWithout, sumPWithout, sumSqResidWithout]
    // t.o / t.n[tier] = [n, hits, sumP] for the old and new recipes
    function gradeAuditEmpty() {
      return { k: GRADE_INGS.map(() => [0, 0, 0, 0, 0, 0, 0, 0]), t: { o: GRADE_TIERS.map(() => [0, 0, 0]), n: GRADE_TIERS.map(() => [0, 0, 0]) } };
    }
    function gradeAuditAdd(acc, { m, p, y, oldGrade, newGrade }) {
      const res = y - p;
      GRADE_INGS.forEach((g, i) => { const a = acc.k[i], o = (m & g.bit) ? 0 : 4; a[o]++; a[o + 1] += y; a[o + 2] += p; a[o + 3] += res * res; });
      const to = GRADE_TIERS.indexOf(oldGrade), tn = GRADE_TIERS.indexOf(newGrade);
      if (to >= 0) { const a = acc.t.o[to]; a[0]++; a[1] += y; a[2] += p; }
      if (tn >= 0) { const a = acc.t.n[tn]; a[0]++; a[1] += y; a[2] += p; }
      return acc;
    }
    function gradeAuditRound(acc) {
      const r = (x) => +(+x).toFixed(3);
      return { k: acc.k.map(a => a.map(r)), t: { o: acc.t.o.map(a => a.map(r)), n: acc.t.n.map(a => a.map(r)) } };
    }
    function gradeAuditSum(days) {
      const s = gradeAuditEmpty();
      days.forEach(d => {
        if (!d || !Array.isArray(d.k)) return;
        d.k.forEach((a, i) => { if (s.k[i]) a.forEach((v, j) => { s.k[i][j] += +v || 0; }); });
        ['o', 'n'].forEach(w => (d.t?.[w] || []).forEach((a, i) => a.forEach((v, j) => { s.t[w][i][j] += +v || 0; })));
      });
      return s;
    }
    // Which ingredients have earned their place, from summed evidence.
    function gradeRecipeFromSum(sum) {
      const ev = GRADE_INGS.map((g, i) => {
        const a = sum.k[i];
        const [nW, hW, pW, qW, nO, hO, pO, qO] = a;
        const mW = nW ? (hW - pW) / nW : null, mO = nO ? (hO - pO) / nO : null;
        const vW = nW ? Math.max(1e-6, qW / nW - mW * mW) : null, vO = nO ? Math.max(1e-6, qO / nO - mO * mO) : null;
        const diff = isNum(mW) && isNum(mO) ? mW - mO : null;
        const se = nW && nO ? Math.sqrt(vW / nW + vO / nO) * GRADE_AUDIT_CLUSTER : null;
        const z = isNum(diff) && se > 0 ? diff / se : null;
        const enough = nW >= GRADE_AUDIT_MIN_N && nO >= GRADE_AUDIT_MIN_N;
        let on = g.defaultOn, verdict = enough ? 'no clear effect yet' : 'not enough results yet';
        if (enough && z >= GRADE_Z_ON) { on = true; verdict = 'proven to help'; }
        else if (enough && z <= GRADE_Z_OFF) { on = false; verdict = 'proven to hurt'; }
        return { ...g, on, verdict, enough, nW, nO, rateW: nW ? hW / nW : null, rateO: nO ? hO / nO : null, predW: nW ? pW / nW : null, predO: nO ? pO / nO : null, diff, z };
      });
      const active = ev.filter(x => x.on).reduce((m, x) => m | x.bit, 0);
      return { active, ev, tiers: sum.t };
    }
    // Recipe in force on date D: built only from days before D (no peeking).
    const gradeMemo = { rev: -1, byDate: new Map() };
    function gradeRecipeFor(D) {
      const ga = (typeof state !== 'undefined' && state.gradeAudit) || { rev: 0, days: {} };
      if (gradeMemo.rev !== ga.rev) { gradeMemo.rev = ga.rev; gradeMemo.byDate.clear(); }
      const key = D || '';
      if (gradeMemo.byDate.has(key)) return gradeMemo.byDate.get(key);
      const days = Object.keys(ga.days || {}).filter(k => !D || k < D).sort();
      const rec = { ...gradeRecipeFromSum(gradeAuditSum(days.map(k => ga.days[k]))), nDays: days.length, through: days[days.length - 1] || null };
      gradeMemo.byDate.set(key, rec);
      return rec;
    }

    // ---------------------------------------------------------------- one A++ per player per game
    function a2Key(date, player, eventId, opp) { return `${date}|${normalizePlayerKey(player)}|${eventId || opp || ''}`; }
    // Which of a player's A++ props keeps the A++: a real book price first, then the best season record at the line, then the model's chance.
    function a2Rank(ev) { return [ev.gradeBasis === 'ev' ? 1 : 0, isNum(ev.evPct) ? ev.evPct : -99, isNum(ev.seasonRate) ? ev.seasonRate : 0, isNum(ev.hitProb) ? ev.hitProb : 0]; }
    function a2Better(a, b) { const x = a2Rank(a), y = a2Rank(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; }
    // items: [{ key, ev, ... }] -> Map key -> the item that keeps its A++
    function pickStackOwners(items) {
      const owners = new Map();
      items.forEach(it => { if (it.ev.grade !== 'A++') return; const cur = owners.get(it.key); if (!cur || a2Better(it.ev, cur.ev)) owners.set(it.key, it); });
      return owners;
    }
    // Cap a list in place (used by the history rebuild, whose props aren't on the board)
    function capStackedA2(items) {
      const owners = pickStackOwners(items);
      items.forEach(it => {
        if (it.ev.grade !== 'A++') return;
        const own = owners.get(it.key);
        if (own && own !== it) it.ev = { ...it.ev, grade: 'A+', stackedBy: own.ev.market };
      });
      return items;
    }
    // Live board: owners for every prop the app knows about, refreshed before each paint.
    const a2State = { owners: new Map(), ids: new Set(), building: false };
    function refreshA2Owners() {
      if (a2State.building || typeof getAllProps !== 'function') return;
      a2State.building = true;
      try {
        const items = [];
        getAllProps().forEach(p => {
          const ev = evaluateQuantProp(p);
          if (ev.grade !== 'A++') return;
          items.push({ key: a2Key(p.date, p.player, ev.game?.eventId || p.eventId, p.opp), ev, id: p.id, market: p.market, side: ev.side, line: ev.line });
        });
        const owners = pickStackOwners(items);
        a2State.owners = owners;
        a2State.ids = new Set(items.map(it => it.id));
      } finally { a2State.building = false; }
    }
    // Called at the end of evaluateQuantProp for board props.
    function a2CapFor(prop, date, eventId, market, side, line) {
      if (a2State.building || !a2State.ids.has(prop.id)) return null;
      const own = a2State.owners.get(a2Key(date, prop.player, eventId || prop.eventId, prop.opp));
      if (!own || (own.market === market && own.side === side && own.line === line)) return null;
      return own.market;
    }
