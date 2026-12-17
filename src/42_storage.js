    // =========================================================================
    // COMPACT STORAGE — keeps a full season inside the browser's ~5 MB.
    // Finished records are saved as rows (field names once, values only, 1/0
    // booleans, derivable fields like ids dropped and rebuilt on load). Anything
    // still pending is saved in full, because settling it needs every field.
    // Old (object) formats still load. Pure functions here; wiring in Persist.
    // =========================================================================
    const PACK_VERSION = 1;
    const AUTO_PACK_FIELDS = ['date', 'player', 'team', 'opp', 'eventId', 'market', 'side', 'line', 'mult', 'isModelLine', 'grade', 'gradeBasis',
      'insulation', 'flags', 'gold', 'modelProb', 'pushProb', 'evPct', 'proj', 'sd', 'hitL10', 'nGames', 'usgSpike', 'source', 'autoRank',
      'learned', 'rawProb', 'status', 'actualStat', 'autoSettled', 'lockedAt', 'dataThrough', 'modelVersion', 'gv', 'oldGrade', 'ingr', 'seasonRate', 'brainAdj', 'book', 'openLine', 'openMult'];
    const AUTO_PACK_BOOL = new Set(['isModelLine', 'gold', 'usgSpike', 'learned']);
    const LADDER_LEG_FIELDS = ['player', 'team', 'opp', 'market', 'rung', 'modelProb', 'est', 'hitL10', 'seasonRate', 'status', 'actualStat', 'autoSettled', 'athleteId', 'dk'];
    const LOG_PACK_FIELDS = ['eventId', 'gameDate', 'opp', 'atVs', 'result', 'margin', 'min', 'pts', 'reb', 'ast', 'stl', 'blk', 'pf', 'tov', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta'];

    function packTuple(obj, fields, bools) {
      const t = fields.map(k => { const v = obj[k]; if (bools && bools.has(k)) return v ? 1 : 0; return v === undefined ? null : v; });
      while (t.length && t[t.length - 1] === null) t.pop();
      return t;
    }
    function unpackTuple(t, fields, bools) {
      const o = {};
      fields.forEach((k, i) => { const v = t[i] === undefined ? null : t[i]; o[k] = bools && bools.has(k) ? !!v : v; });
      return o;
    }

    // ---- auto-tracked picks (Player Prop History)
    function packAutoRecords(list) {
      const rows = [], pending = [];
      (list || []).forEach(r => { if (r.status === 'Pending') pending.push(r); else rows.push(packTuple(r, AUTO_PACK_FIELDS, AUTO_PACK_BOOL)); });
      return { v: PACK_VERSION, f: AUTO_PACK_FIELDS, rows, pending };
    }
    function unpackAutoRecords(packed) {
      if (Array.isArray(packed)) return packed.filter(r => r && r.date && r.player);          // pre-v2.10 format
      if (!packed || !Array.isArray(packed.rows)) return [];
      const f = Array.isArray(packed.f) ? packed.f : AUTO_PACK_FIELDS;
      const out = packed.rows.map(t => {
        const r = unpackTuple(t, f, AUTO_PACK_BOOL);
        r.id = autoTrackId(r.date, r.player, r.market, r.side);
        r.sport = 'NBA'; r.locked = true;
        r.impliedProb = +r.mult > 1 ? +(1 / r.mult).toFixed(4) : null;
        if (!Array.isArray(r.flags)) r.flags = [];
        if (r.actualStat === null) r.actualStat = '';
        if (r.autoSettled === null) r.autoSettled = '';
        return r;
      }).filter(r => r.date && r.player);
      return out.concat(Array.isArray(packed.pending) ? packed.pending.filter(r => r && r.date && r.player) : []);
    }

    // ---- daily ladders
    function ladderAllSettled(l) { return (l.legs || []).every(x => x.status !== 'Pending'); }
    function packLadders(list) {
      const rows = [], pending = [];
      (list || []).forEach(l => {
        if (!ladderAllSettled(l)) { pending.push(l); return; }
        rows.push([l.date, l.ladder, l.source, l.estPayout, l.jointProb, l.indepProb ?? null, l.correlated ? 1 : 0, l.lockedAt || null, (l.legs || []).map(x => packTuple(x, LADDER_LEG_FIELDS))]);
      });
      return { v: PACK_VERSION, lf: LADDER_LEG_FIELDS, rows, pending };
    }
    function unpackLadders(packed) {
      if (Array.isArray(packed)) return packed.filter(l => l && l.id && Array.isArray(l.legs));   // pre-v2.10 format
      if (!packed || !Array.isArray(packed.rows)) return [];
      const lf = Array.isArray(packed.lf) ? packed.lf : LADDER_LEG_FIELDS;
      const out = packed.rows.map(([date, ladder, source, estPayout, jointProb, indepProb, correlated, lockedAt, legs]) => ({
        id: `${date}|${ladder}`, date, ladder, source, estPayout, jointProb, indepProb, correlated: !!correlated, locked: true, lockedAt, createdAt: null,
        legs: (legs || []).map(t => {
          const x = unpackTuple(t, lf);
          x.line = x.rung - 0.5; x.side = 'Over'; x.date = date;
          if (x.actualStat === null) x.actualStat = '';
          if (x.autoSettled === null) x.autoSettled = '';
          return x;
        })
      })).filter(l => l.date && l.ladder);
      return out.concat(Array.isArray(packed.pending) ? packed.pending.filter(l => l && l.id && Array.isArray(l.legs)) : []);
    }

    // ---- game-log cache rows (dateKey is rebuilt from gameDate)
    function packLogRows(rows) { return (rows || []).map(r => packTuple(r, LOG_PACK_FIELDS)); }
    function unpackLogRows(rows, fields = LOG_PACK_FIELDS) {
      return (rows || []).map(t => { const r = unpackTuple(t, fields); r.dateKey = etDateKey(r.gameDate); return r; }).filter(r => r.dateKey);
    }

    // ---- learning: keep recent days daily, fold older ones into 7-day buckets keyed by each bucket's LAST day,
    // so a date inside a bucket only ever sees buckets that finished before it (no peeking).
    const LEARN_DAILY_KEEP = 45;
    function dayIndexOf(k) { return Math.round(Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8)) / 86400000); }
    function keyOfDayIndex(i) { const d = new Date(i * 86400000); return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`; }
    function weekEndKey(k) { const i = dayIndexOf(k); return keyOfDayIndex(Math.floor(i / 7) * 7 + 6); }
    function addLearnDay(into, day) {
      Object.entries(day || {}).forEach(([cfg, byM]) => {
        const t = into[cfg] || (into[cfg] = {});
        Object.entries(byM || {}).forEach(([m, S]) => {
          const cur = t[m];
          t[m] = cur ? cur.map((x, i) => x + (+S[i] || 0)) : S.slice();
        });
      });
      return into;
    }
    function compactLearnDays(days, todayKey, keep = LEARN_DAILY_KEEP) {
      const cutoff = keyOfDayIndex(dayIndexOf(todayKey) - keep);
      const out = {};
      let changed = false;
      Object.keys(days).sort().forEach(k => {
        // a week is only folded once it lies entirely before the cutoff
        const wk = weekEndKey(k);
        if (wk >= cutoff) { out[k] = days[k]; return; }
        if (wk !== k || out[wk]) changed = true;
        out[wk] = addLearnDay(out[wk] || {}, days[k]);
      });
      if (changed) Object.values(out).forEach(day => Object.values(day).forEach(byM => Object.keys(byM).forEach(m => { byM[m] = learnRound(byM[m]); })));
      return { days: out, changed };
    }

    // ---- what's using the browser's storage
    function storageReport() {
      const parts = [];
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || !k.startsWith('ironclad')) continue;
          parts.push({ key: k, chars: k.length + (localStorage.getItem(k) || '').length });
        }
      } catch (e) { /* storage unavailable */ }
      const total = parts.reduce((s, p) => s + p.chars, 0);
      return { total, parts };
    }
