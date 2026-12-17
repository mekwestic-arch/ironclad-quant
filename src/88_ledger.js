    // =========================================================================
    // FORWARD LEDGER (v3.4): a frozen record of every pick the model makes, its closing line, and how it graded.
    // Same file in the NBA site (src/69c_ledger.js) and the NFL site (src/88_ledger.js); each site calls ledgerInit
    // with its own adapter. Nothing here draws UI.
    //
    //  * Decision record: frozen the first time a pick is made (auto pick or paper bet): the line and price taken,
    //    both sides' book prices at that moment, the model chance, the features it used, and a timestamp.
    //  * Closing line: the last snapshot before the start, read from data/snapshots/ (written every 15 minutes by the
    //    repo's GitHub Action). No snapshot in the 60 minutes before the start = close "missing", never guessed.
    //  * Devig: multiplicative and power method on the two-way close; both stored, with fair decimal prices.
    //  * Grading: from ESPN box scores (the site's own settlement): DNP = void, exactly the line = push.
    //  * Data audit: odds spikes, one-sided markets and missing closes are logged and kept out of grading.
    //  * Leak guard: assertNoLeak throws if any feature used data from the game date or later.
    //  * Scan records (v3.4.1): the model's chance for BOTH sides of every book line it priced before the start (not just
    //    the tracked picks), frozen on first sight, then closed and graded like decisions. The backtester's universe.
    // Stored in IndexedDB (in memory if it isn't available), and carried in the site's Backup file.
    // =========================================================================
    const LEDGER_VERSION = 1;
    const LEDGER_CLOSE_WINDOW_MS = 60 * 60e3;   // a close needs a snapshot this close to the start
    const LEDGER_CLOSE_AFTER_MS = 20 * 60e3;    // look for the close this long after the start (snapshots land in a few minutes)
    const LEDGER_SPIKE_DP = 0.15;               // no-vig chance jumping this much between snapshots at the same number
    const LEDGER_VIG_RANGE = [0.995, 1.2];      // a two-way close outside this overround is a bad quote
    const LEDGER_EXCLUDE = ['spike', 'one-sided', 'missing-close'];
    const ledger = { sport: '', snapBase: '', adapter: null, decisions: new Map(), audit: new Map(), scans: new Map(), boxes: new Map(), db: null, ready: false, files: new Map(), rev: 0, timer: null, busy: false };

    // ---- Leak guard (v3.4) --------------------------------------------------------------------------------------------------
    // dates: date keys (or week ordinals) of the data a feature used; gameDate: the game's date key (same format).
    // Throws on the first one that is on or after the game date. Missing dates are ignored.
    function assertNoLeak(dates, gameDate, label) {
      if (gameDate === undefined || gameDate === null || gameDate === '') return true;
      const list = Array.isArray(dates) ? dates : [dates];
      for (const d of list) {
        if (d === undefined || d === null || d === '') continue;
        if (d >= gameDate) {
          const e = new Error(`LEAK GUARD: ${label || 'a feature'} uses data from ${d}, on or after the game date ${gameDate}`);
          e.name = 'LeakError';
          throw e;
        }
      }
      return true;
    }
    // Latest date in a list of rows (field name or getter), for the guard.
    function ledgerMaxDate(rows, key) {
      let m = null;
      (rows || []).forEach(r => { const d = typeof key === 'function' ? key(r) : r?.[key]; if (d !== undefined && d !== null && d !== '' && (m === null || d > m)) m = d; });
      return m;
    }

    // ---- Odds and devig ----------------------------------------------------------------------------------------------
    function ledgerAmToDec(a) {
      if (/^\s*even\s*$/i.test(String(a ?? ''))) return 2;
      const n = Number(String(a ?? '').replace(/^\+/, ''));
      if (!Number.isFinite(n) || Math.abs(n) < 100) return null;
      return n > 0 ? 1 + n / 100 : 1 + 100 / -n;
    }
    function ledgerDecToAm(d) {
      if (!(d > 1)) return null;
      return d >= 2 ? `+${Math.round((d - 1) * 100)}` : `${Math.round(-100 / (d - 1))}`;
    }
    // Multiplicative: scale the implied chances so they add to 1.
    function devigMultiplicative(decs) {
      const q = decs.map(d => 1 / d), s = q.reduce((a, b) => a + b, 0);
      return q.map(x => x / s);
    }
    // Power: find k so that sum((1/d)^k) = 1; longshots give back more of the margin than favorites.
    function devigPower(decs) {
      const q = decs.map(d => 1 / d);
      const f = (k) => q.reduce((a, x) => a + Math.pow(x, k), 0) - 1;
      let lo = 0.2, hi = 20;
      if (f(lo) * f(hi) > 0) return { p: devigMultiplicative(decs), k: 1 };
      for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (f(mid) > 0) lo = mid; else hi = mid; }
      const k = (lo + hi) / 2;
      const p = q.map(x => Math.pow(x, k)), s = p.reduce((a, b) => a + b, 0);
      return { p: p.map(x => x / s), k };
    }
    // Two-way devig. Returns null unless both sides are priced.
    function ledgerDevig(overAm, underAm) {
      const dO = ledgerAmToDec(overAm), dU = ledgerAmToDec(underAm);
      if (!dO || !dU) return null;
      const m = devigMultiplicative([dO, dU]), pw = devigPower([dO, dU]);
      const r4 = (x) => +x.toFixed(4);
      return {
        overround: r4(1 / dO + 1 / dU),
        mult: { over: r4(m[0]), under: r4(m[1]) },
        power: { over: r4(pw.p[0]), under: r4(pw.p[1]), k: r4(pw.k) },
        fairDec: { mult: { over: r4(1 / m[0]), under: r4(1 / m[1]) }, power: { over: r4(1 / pw.p[0]), under: r4(1 / pw.p[1]) } }
      };
    }

    // ---- Storage -----------------------------------------------------------------------------------------------------
    function ledgerIdb() {
      return new Promise((resolve) => {
        try {
          if (typeof indexedDB === 'undefined') return resolve(null);
          const req = indexedDB.open(`ironclad-ledger-${ledger.sport}`, 2);
          req.onupgradeneeded = () => { const db = req.result; ['decisions', 'audit', 'scans'].forEach(s => { if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' }); }); };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
          req.onblocked = () => resolve(null);
        } catch (e) { resolve(null); }
      });
    }
    function ledgerIdbAll(db, store) {
      return new Promise((resolve) => {
        try { const r = db.transaction(store, 'readonly').objectStore(store).getAll(); r.onsuccess = () => resolve(r.result || []); r.onerror = () => resolve([]); } catch (e) { resolve([]); }
      });
    }
    function ledgerPut(store, rec) {
      ledger.rev++;
      if (!ledger.db) return;
      try { ledger.db.transaction(store, 'readwrite').objectStore(store).put(JSON.parse(JSON.stringify(rec))); } catch (e) { /* memory copy still holds it */ }
    }
    // Snapshot files are served next to the site; a copy opened from disk (desktop zip) reads the published site's.
    const LEDGER_PAGES = 'https://mekwestic-arch.github.io/ironclad-quant/';
    function ledgerSnapBase(rel) {
      try { return /^https?:$/.test(location.protocol) ? rel : LEDGER_PAGES; } catch (e) { return LEDGER_PAGES; }
    }
    async function ledgerInit(adapter) {
      ledger.adapter = adapter || {};
      ledger.sport = adapter.sport;
      ledger.snapBase = adapter.snapBase || './';
      ledger.db = await ledgerIdb();
      if (ledger.db) {
        (await ledgerIdbAll(ledger.db, 'decisions')).forEach(r => { if (!ledger.decisions.has(r.id)) ledger.decisions.set(r.id, r); });
        (await ledgerIdbAll(ledger.db, 'audit')).forEach(r => { if (!ledger.audit.has(r.id)) ledger.audit.set(r.id, r); });
        (await ledgerIdbAll(ledger.db, 'scans')).forEach(r => { if (!ledger.scans.has(r.id)) ledger.scans.set(r.id, r); });
      }
      ledger.ready = true;
      try { adapter.onReady?.(); } catch (e) { /* the next tracking pass records the decisions */ }
      if (!ledger.timer && typeof setInterval === 'function' && adapter.autoRun !== false) {
        ledger.timer = setInterval(() => { ledgerRun().catch(() => {}); }, 5 * 60e3);
        setTimeout(() => { ledgerRun().catch(() => {}); }, 8000);
      }
      return ledger;
    }

    // ---- Decision records --------------------------------------------------------------------------------------------
    // d: { kind: 'auto' | 'paper', ref (same pick across refreshes, without side and line), date, eventId, start,
    //      athleteId, player, team, opp, market, side, line, takenAm (price taken, if any), book: { src, line, overAm, underAm },
    //      modelProb, features: {...}, dataThrough (latest date any feature used) }
    // The first record for a ref + side + line is frozen and never rewritten; a later change of side or number is a new
    // decision and the older one is marked superseded.
    function ledgerDecide(d) {
      if (!d || !d.ref || !d.side || !Number.isFinite(+d.line)) return null;
      const id = `${d.kind}|${d.ref}|${d.side}|${+d.line}`;
      const have = ledger.decisions.get(id);
      if (have) return have;
      assertNoLeak([d.dataThrough], d.gameDateKey ?? d.date, `${d.player} ${d.market} decision`);
      const now = new Date().toISOString();
      const bk = d.book && (d.book.overAm || d.book.underAm || Number.isFinite(+d.book.line)) ? {
        src: d.book.src || '', line: Number.isFinite(+d.book.line) ? +d.book.line : null, overAm: d.book.overAm || null, underAm: d.book.underAm || null,
        devig: ledgerDevig(d.book.overAm, d.book.underAm)
      } : null;
      const rec = {
        id, v: LEDGER_VERSION, sport: ledger.sport, kind: d.kind, ref: d.ref, date: d.date, asOf: d.gameDateKey ?? d.date, eventId: String(d.eventId || ''), start: d.start || '',
        athleteId: String(d.athleteId || ''), player: d.player, team: d.team || '', opp: d.opp || '', market: d.market, side: d.side, line: +d.line,
        takenAm: d.takenAm || null, takenDec: ledgerAmToDec(d.takenAm) || (+d.takenDec > 1 ? +d.takenDec : null),
        book: bk, modelProb: Number.isFinite(+d.modelProb) ? +(+d.modelProb).toFixed(4) : null,
        features: d.features || {}, dataThrough: d.dataThrough ?? null, modelVersion: d.modelVersion || '',
        decidedAt: now, supersededAt: null, close: null, grade: null, flags: []
      };
      ledger.decisions.forEach(o => {
        if (o.kind === rec.kind && o.ref === rec.ref && !o.supersededAt && o.id !== id) { o.supersededAt = now; ledgerPut('decisions', o); }
      });
      ledger.decisions.set(id, rec);
      ledgerPut('decisions', rec);
      return rec;
    }

    // ---- Scan records ------------------------------------------------------------------------------------------------
    // d: { date, eventId, start, athleteId, player, team, opp, pos, market, line, overAm, underAm, pOver, pUnder, pushP,
    //      pOverModel, pUnderModel, dataThrough, gameDateKey }. Frozen on first sight; a new number is a new record.
    function ledgerScan(d) {
      if (!ledger.ready || !d || !Number.isFinite(+d.line) || !d.athleteId) return null;
      const id = `scan|${d.date}|${d.athleteId}|${d.market}|${+d.line}`;
      if (ledger.scans.has(id)) return ledger.scans.get(id);
      assertNoLeak([d.dataThrough], d.gameDateKey ?? d.date, `${d.player} ${d.market} scan`);
      const r4 = (x) => (Number.isFinite(+x) && x !== null && x !== '' ? +(+x).toFixed(4) : null);
      const rec = {
        id, v: LEDGER_VERSION, sport: ledger.sport, kind: 'scan', side: 'Over', date: d.date, asOf: d.gameDateKey ?? d.date, eventId: String(d.eventId || ''), start: d.start || '',
        athleteId: String(d.athleteId), player: d.player, team: d.team || '', opp: d.opp || '', pos: d.pos || '', market: d.market, line: +d.line,
        overAm: d.overAm || null, underAm: d.underAm || null, overDec: r4(ledgerAmToDec(d.overAm)), underDec: r4(ledgerAmToDec(d.underAm)),
        pOver: r4(d.pOver), pUnder: r4(d.pUnder), pushP: r4(d.pushP) || 0, pOverModel: r4(d.pOverModel), pUnderModel: r4(d.pUnderModel),
        dataThrough: d.dataThrough ?? null, modelVersion: d.modelVersion || '', decidedAt: new Date().toISOString(), close: null, outcome: null, flags: []
      };
      ledger.scans.set(id, rec);
      ledgerPut('scans', rec);
      return rec;
    }

    // ---- Audit -------------------------------------------------------------------------------------------------------
    function ledgerFlag(rec, kind, detail) {
      const id = `${kind}|${rec.id}`;
      if (!rec.flags.includes(kind)) { rec.flags.push(kind); ledgerPut(rec.kind === 'scan' ? 'scans' : 'decisions', rec); }
      if (ledger.audit.has(id)) return;
      const a = { id, kind, decisionId: rec.id, player: rec.player, market: rec.market, date: rec.date, eventId: rec.eventId, detail, at: new Date().toISOString() };
      ledger.audit.set(id, a);
      ledgerPut('audit', a);
    }

    // ---- Closing line ------------------------------------------------------------------------------------------------
    function ledgerYmd(rec) {
      const t = Date.parse(rec.start);
      if (!Number.isFinite(t)) return String(rec.date || '').replace(/-/g, '');
      const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(t));
      const g = (k) => p.find(x => x.type === k).value;
      return `${g('year')}${g('month')}${g('day')}`;
    }
    async function ledgerSnapFile(rec) {
      const url = `${ledger.snapBase}data/snapshots/${ledger.sport}/${ledgerYmd(rec)}/${rec.eventId}.json`;
      const hit = ledger.files.get(url);
      if (hit && Date.now() - hit.at < 10 * 60e3) return hit.doc;
      let doc;
      try {
        const r = await fetch(url, { cache: 'no-cache' });
        if (r.status === 404) doc = 'none';
        else if (!r.ok) return undefined;   // try again later
        else doc = await r.json();
      } catch (e) { return undefined; }
      ledger.files.set(url, { at: Date.now(), doc });
      return doc;
    }
    // Pure: the close for one decision from one snapshot file (doc), as of the game start.
    function ledgerCloseFrom(rec, doc) {
      const startMs = Date.parse(doc?.start || rec.start);
      if (!doc || doc === 'none') return { status: 'missing', reason: 'no snapshots were taken for this game' };
      const types = (ledger.adapter?.typesFor?.(rec.market)) || [];
      const key = types.map(t => `${rec.athleteId}|${t}`).find(k => doc.props?.[k]);
      const polls = (doc.polls || []).filter(t => Date.parse(t) < startMs);
      const lastPoll = polls[polls.length - 1];
      if (!lastPoll || startMs - Date.parse(lastPoll) > LEDGER_CLOSE_WINDOW_MS) {
        return { status: 'missing', reason: lastPoll ? `last snapshot was ${Math.round((startMs - Date.parse(lastPoll)) / 60e3)} min before the start` : 'no snapshot before the start' };
      }
      if (!key) return { status: 'missing', reason: 'this prop was never in the book feed' };
      const rows = doc.props[key].filter(r => Date.parse(r[0]) <= Date.parse(lastPoll));
      const row = rows[rows.length - 1];
      if (!row || row[1] === null) return { status: 'missing', reason: 'the prop was off the board at the last snapshot' };
      const [quotedAt, line, overAm, underAm] = row;
      const dv = ledgerDevig(overAm, underAm);
      const out = { status: dv ? 'ok' : (overAm || underAm ? 'one-sided' : 'line-only'), at: lastPoll, quotedAt, line, overAm: overAm || null, underAm: underAm || null,
        lineMove: +(line - rec.line).toFixed(2), devig: dv ? { mult: dv.mult, power: dv.power, overround: dv.overround } : null, fairDec: dv ? dv.fairDec : null };
      if (dv) {
        const s = rec.side === 'Under' ? 'under' : 'over';
        out.fairSide = { mult: dv.mult[s], power: dv.power[s], decMult: dv.fairDec.mult[s], decPower: dv.fairDec.power[s] };
        if (line === rec.line && rec.takenDec) out.clvPct = { mult: +((rec.takenDec / dv.fairDec.mult[s] - 1) * 100).toFixed(2), power: +((rec.takenDec / dv.fairDec.power[s] - 1) * 100).toFixed(2) };
      }
      // Spikes: the no-vig chance jumping at the same number between two snapshots, or a close with a broken margin.
      const spikes = [];
      let prev = null;
      rows.forEach(r => {
        const d = ledgerDevig(r[2], r[3]);
        if (d && prev && prev.line === r[1] && Math.abs(d.mult.over - prev.p) >= LEDGER_SPIKE_DP) spikes.push(`${r[1]}: over ${Math.round(prev.p * 100)}% → ${Math.round(d.mult.over * 100)}% at ${r[0]}`);
        prev = d ? { line: r[1], p: d.mult.over } : (r[1] === null ? null : prev);
      });
      if (dv && (dv.overround < LEDGER_VIG_RANGE[0] || dv.overround > LEDGER_VIG_RANGE[1])) spikes.push(`close margin ${((dv.overround - 1) * 100).toFixed(1)}%`);
      if (spikes.length) out.spikes = spikes;
      return out;
    }
    function ledgerApplyClose(rec, close) {
      rec.close = close;
      if (close.status === 'missing') ledgerFlag(rec, 'missing-close', close.reason);
      if (close.status === 'one-sided') ledgerFlag(rec, 'one-sided', `only ${close.overAm ? 'Over ' + close.overAm : 'Under ' + close.underAm} posted at the close`);
      if (close.spikes) ledgerFlag(rec, 'spike', close.spikes.join('; '));
      ledgerPut(rec.kind === 'scan' ? 'scans' : 'decisions', rec);
    }

    // ---- Grading -----------------------------------------------------------------------------------------------------
    // outcome: { final: true, dnp: bool, actual: number } from the site's box-score settlement.
    function ledgerGradeFrom(rec, outcome) {
      if (!outcome || !outcome.final) return null;
      let result;
      if (outcome.dnp) result = 'void';
      else if (!Number.isFinite(+outcome.actual)) return null;
      else if (+outcome.actual === +rec.line) result = 'push';
      else result = (rec.side === 'Under' ? +outcome.actual < +rec.line : +outcome.actual > +rec.line) ? 'win' : 'loss';
      const reasons = rec.flags.filter(f => LEDGER_EXCLUDE.includes(f));
      return { result, actual: outcome.dnp ? null : +outcome.actual, gradedAt: new Date().toISOString(), excluded: reasons.length > 0, reasons };
    }

    // One pass: closes for decisions whose game started 20+ min ago, then grades for finished games.
    async function ledgerRun() {
      if (!ledger.ready || ledger.busy) return 0;
      ledger.busy = true;
      let n = 0;
      try {
        const now = Date.now();
        for (const rec of ledger.decisions.values()) {
          const t = Date.parse(rec.start);
          if (!rec.close && !rec.eventId && Number.isFinite(t) && now - t >= LEDGER_CLOSE_AFTER_MS) { ledgerApplyClose(rec, { status: 'missing', reason: 'no game id on this pick' }); n++; }
          if (!rec.close && rec.eventId && Number.isFinite(t) && now - t >= LEDGER_CLOSE_AFTER_MS) {
            const doc = await ledgerSnapFile(rec);
            if (doc === undefined) continue;
            if (doc === 'none' && now - t < 3 * 3600e3) continue;   // the site may still be publishing
            ledgerApplyClose(rec, ledgerCloseFrom(rec, doc));
            n++;
          }
          if (!rec.grade && ledger.adapter?.outcomeFor) {
            const g = ledgerGradeFrom(rec, ledger.adapter.outcomeFor(rec));
            if (g) {
              // A decision with no close yet waits for it, so the missing-close check can still exclude it.
              if (!rec.close && Number.isFinite(t) && now - t < 6 * 3600e3) continue;
              rec.grade = g; ledgerPut('decisions', rec); n++;
            }
          }
        }
        // Scan records: the same close, and the final stat (or DNP) from the game's box score.
        for (const rec of ledger.scans.values()) {
          const t = Date.parse(rec.start);
          if (!Number.isFinite(t) || now - t < LEDGER_CLOSE_AFTER_MS) continue;
          if (!rec.close) {
            if (!rec.eventId) { ledgerApplyClose(rec, { status: 'missing', reason: 'no game id' }); n++; }
            else {
              const doc = await ledgerSnapFile(rec);
              if (doc !== undefined && !(doc === 'none' && now - t < 3 * 3600e3)) { ledgerApplyClose(rec, ledgerCloseFrom(rec, doc)); n++; }
            }
          }
          if (!rec.outcome && ledger.adapter?.scanOutcome && now - t >= 2.5 * 3600e3) {
            const o = await ledger.adapter.scanOutcome(rec);
            if (o && o.final) {
              rec.outcome = { dnp: !!o.dnp, actual: o.dnp ? null : +o.actual };
              // Finished: keep only what the backtest reads, so a season of lines stays small (v3.5).
              if (rec.close) { const c = rec.close; rec.close = { status: c.status, line: c.line ?? null, lineMove: c.lineMove ?? null, fairDec: c.fairDec || null, ...(c.reason ? { reason: c.reason } : {}) }; }
              delete rec.v; delete rec.modelVersion; delete rec.asOf;
              ledgerPut('scans', rec); n++;
            }
          }
        }
      } finally { ledger.busy = false; }
      return n;
    }

    // ---- Backup ------------------------------------------------------------------------------------------------------
    function ledgerExport() {
      return { v: LEDGER_VERSION, sport: ledger.sport, decisions: [...ledger.decisions.values()], audit: [...ledger.audit.values()], scans: [...ledger.scans.values()] };
    }
    // Merge: frozen decisions are never overwritten; a close or grade missing here is taken from the backup.
    function ledgerImport(x) {
      if (!x || typeof x !== 'object' || (x.sport && ledger.sport && x.sport !== ledger.sport)) return 0;
      let n = 0;
      (x.decisions || []).forEach(r => {
        if (!r || !r.id) return;
        const have = ledger.decisions.get(r.id);
        if (!have) { ledger.decisions.set(r.id, r); ledgerPut('decisions', r); n++; return; }
        let ch = false;
        if (!have.close && r.close) { have.close = r.close; ch = true; }
        if (!have.grade && r.grade) { have.grade = r.grade; ch = true; }
        if (!have.supersededAt && r.supersededAt) { have.supersededAt = r.supersededAt; ch = true; }
        (r.flags || []).forEach(f => { if (!have.flags.includes(f)) { have.flags.push(f); ch = true; } });
        if (ch) { ledgerPut('decisions', have); n++; }
      });
      (x.audit || []).forEach(a => { if (a && a.id && !ledger.audit.has(a.id)) { ledger.audit.set(a.id, a); ledgerPut('audit', a); n++; } });
      (x.scans || []).forEach(r => {
        if (!r || !r.id) return;
        const have = ledger.scans.get(r.id);
        if (!have) { ledger.scans.set(r.id, r); ledgerPut('scans', r); n++; return; }
        let ch = false;
        if (!have.close && r.close) { have.close = r.close; ch = true; }
        if (!have.outcome && r.outcome) { have.outcome = r.outcome; ch = true; }
        (r.flags || []).forEach(f => { if (!have.flags.includes(f)) { have.flags.push(f); ch = true; } });
        if (ch) { ledgerPut('scans', have); n++; }
      });
      return n;
    }
    function ledgerSafe(fn) {
      try { return fn(); } catch (e) {
        if (e && e.name === 'LeakError') {
          console.error(e.message);
          const a = { id: `leak|${Date.now()}|${ledger.audit.size}`, kind: 'leak', detail: e.message, at: new Date().toISOString() };
          ledger.audit.set(a.id, a); ledgerPut('audit', a);
          return null;
        }
        console.warn('ledger:', e && e.message);
        return null;
      }
    }
