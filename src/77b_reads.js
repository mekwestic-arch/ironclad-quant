    // =========================================================================
    // MY READS (v3.10): your own calls, saved before tip with a reason, then graded like every other pick.
    // Stored in the forward ledger as kind 'read' (so closing prices, grading, backup and restore already work). A read is
    // frozen when saved: it can be undone until tip-off, never after. Kept out of the backtest and the site's own record.
    // =========================================================================
    const READ_REASONS = [['matchup', 'Bad matchup for them'], ['defender', 'Weak defender'], ['minutes', 'More minutes'], ['revenge', 'Revenge game'], ['other', 'Something else']];
    const READS_ENOUGH = 100;
    const readUi = { open: null, busy: false };
    function readsAll() { return [...ledger.decisions.values()].filter(r => r.kind === 'read'); }
    function readRef(p) { return `${p.date}|${normalizeStr(p.player)}|${p.market}`; }
    function readFor(p) { const ref = readRef(p); return readsAll().find(r => r.ref === ref && !r.supersededAt) || null; }
    function readStart(p) { const g = findSlateGameById(p.gameId); return p.tipISO || g?.tipISO || ''; }
    function readLabel(r) { return (READ_REASONS.find(x => x[0] === r.features?.reason) || READ_REASONS[4])[1]; }
    function readButtonHtml(ev) {
      const p = getAllProps().find(x => x.id === ev.id);
      if (!p || ev.isSample || ev.date !== state.todayKey || !ledger.ready) return '';
      const have = readFor(p), open = Date.parse(readStart(p)) > Date.now();
      if (have) return `<div class="read-row flex items-center justify-between gap-2 text-[11px]"><span class="font-bold text-emerald-300">✓ My read: ${escapeHtml(readLabel(have))}, ${escapeHtml(fmtLine(have.side, have.line, have.market))}</span>${open ? `<button onclick="undoRead('${ev.id}')" class="underline text-gray-400 hover:text-white shrink-0">Undo</button>` : ''}</div>`;
      if (!open) return '';
      if (readUi.open !== ev.id) return `<div class="read-row"><button onclick="openRead('${ev.id}')" class="px-2.5 py-1.5 rounded-xl bg-[#07090F] hover:bg-gray-800 border border-[#1B253A] text-[11px] font-semibold text-gray-300 transition">My read</button></div>`;
      return `<div class="read-row space-y-1.5"><div class="text-[11px] text-gray-300 font-semibold">What do you see?</div><div class="flex flex-wrap gap-1.5">${READ_REASONS.map(([k, t]) => `<button onclick="saveRead('${ev.id}','${k}')" class="px-2.5 py-1.5 rounded-xl bg-[#07090F] hover:bg-gray-800 border border-[#1B253A] text-[11px] font-semibold text-cyan-300 transition">${t}</button>`).join('')}<button onclick="openRead(null)" class="px-2 py-1.5 text-[11px] text-gray-500 hover:text-white">Cancel</button></div></div>`;
    }
    function openRead(id) { readUi.open = id; renderBoard(); }
    function saveRead(id, reason) {
      const p = getAllProps().find(x => x.id === id); readUi.open = null;
      if (!p || !READ_REASONS.some(r => r[0] === reason)) return renderBoard();
      const start = readStart(p);
      if (!(Date.parse(start) > Date.now())) { showToast('That game has already started, so the read was not saved.'); return renderBoard(); }
      if (readFor(p)) return renderBoard();
      const ev = evaluateQuantProp(p), g = findSlateGameById(p.gameId), eventId = p.eventId || g?.eventId || '', aid = ev.athleteId || p.athleteId || '';
      const s = styleFor(aid, p.opp);
      const rec = ledgerSafe(() => ledgerDecide({
        kind: 'read', ref: readRef(p), date: p.date, eventId, start, athleteId: aid, player: p.player, team: p.team, opp: p.opp, market: p.market, side: ev.side, line: ev.line,
        takenAm: p.bookSrc ? (p.bookAm || null) : null, takenDec: p.mult, book: ledgerNbaBook(eventId, aid, p.market), modelProb: ev.hitProb,
        features: { ...ledgerNbaFeatures(ev), reason, styleRank: s ? s.rank : null, posRank: dvpFor(ev.oppTeam, ev.pos, p.market).rank }, dataThrough: ledgerNbaThrough(ev), modelVersion: MODEL_VERSION
      }));
      // An undone and re-saved read at the same number is a new record, so it is live again.
      showToast(rec ? `Read saved: ${p.player} ${fmtLine(ev.side, ev.line, p.market)}.${ledger.db ? '' : ' This browser blocks storage, so it will be lost when you close the page.'}` : 'That read could not be saved.');
      renderBoard(); renderReads();
    }
    function undoRead(id) {
      const p = getAllProps().find(x => x.id === id), r = p && readFor(p);
      if (!r) return;
      if (!(Date.parse(r.start) > Date.now())) { showToast('That game has started, so the read stays.'); return renderBoard(); }
      ledger.decisions.delete(r.id);
      try { ledger.db?.transaction('decisions', 'readwrite').objectStore('decisions').delete(r.id); } catch (e) { /* memory only */ }
      renderBoard(); renderReads();
    }
    // Reads on finished games: the closing price first, then the final box score.
    async function readsRun() {
      if (!ledger.ready || readUi.busy) return 0;
      readUi.busy = true; let n = 0;
      try {
        for (const r of [...readsAll(), ...novigAll()]) {
          const age = Date.now() - Date.parse(r.start);
          if (r.grade && r.kind === 'novig' && r.features.closeMid === undefined && r.eventId) { const m = await novigClose(r); r.features.closeMid = m; ledgerPut('decisions', r); n++; }
          if (r.grade || !r.eventId || !(age >= 2.5 * 3600e3)) continue;
          if (!r.close) { await ledgerRun(); if (!r.close && age < 6 * 3600e3) continue; }
          if (r.grade) { n++; continue; }
          const g = ledgerGradeFrom(r, await ledgerNbaScanOutcome(r));
          if (g && r.kind === 'novig' && !isNum(r.features.closeMid)) { const m = await novigClose(r); if (m !== null) r.features.closeMid = m; }
          if (g) { r.grade = g; ledgerPut('decisions', r); n++; }
        }
      } catch (e) { console.warn('Reads:', e); } finally { readUi.busy = false; }
      if (n) { renderReads(); renderNovig(); }
      return n;
    }
    function readClv(r) {   // price taken against the closing no-vig price, same number only
      return isNum(r.close?.clvPct?.mult) ? r.close.clvPct.mult / 100 : null;
    }
    function readStats(list) {
      const s = { n: 0, w: 0, l: 0, push: 0, pend: 0, priced: 0, need: 0, units: 0, clvN: 0, clv: 0 };
      list.forEach(r => {
        const g = r.grade?.result;
        const c = readClv(r); if (c !== null) { s.clvN++; s.clv += c; }
        if (!g) { s.pend++; return; }
        if (g === 'push' || g === 'void') { s.push++; return; }
        s.n++; if (g === 'win') s.w++; else s.l++;
        if (r.takenDec > 1) { s.priced++; s.need += 1 / r.takenDec; s.units += g === 'win' ? r.takenDec - 1 : -1; }
      });
      return s;
    }
    function renderReads() {
      const el = document.getElementById('my-reads');
      if (!el) return;
      const all = readsAll().filter(r => !r.supersededAt).sort((a, b) => b.decidedAt.localeCompare(a.decidedAt));
      if (!all.length) { el.innerHTML = '<p class="text-xs text-gray-400">Nothing yet. When you see something on a card, tap <strong>My read</strong> before tip-off and pick the reason. The site grades it for you.</p>'; return; }
      const row = (name, s, bold) => `<tr class="${bold ? 'font-bold text-white' : 'text-gray-300'}"><td class="py-1 pr-3">${escapeHtml(name)}</td><td class="py-1 px-2 text-right">${s.w}-${s.l}</td><td class="py-1 px-2 text-right">${s.n ? fmtPct(s.w / s.n, 0) : '—'}</td><td class="py-1 px-2 text-right">${s.priced ? fmtPct(s.need / s.priced, 0) : '—'}</td><td class="py-1 px-2 text-right">${s.priced ? fmtSigned(s.units, 1, '') : '—'}</td><td class="py-1 px-2 text-right">${s.clvN ? fmtSigned(100 * s.clv / s.clvN, 1, '%') : '—'}</td><td class="py-1 pl-2 text-right">${s.pend || ''}</td></tr>`;
      const tot = readStats(all), left = READS_ENOUGH - tot.n;
      const res = (r) => (!r.grade ? 'waiting' : r.grade.result === 'win' ? `won with ${r.grade.actual}` : r.grade.result === 'loss' ? `lost with ${r.grade.actual}` : r.grade.result === 'push' ? 'push' : 'did not play');
      el.innerHTML = `<p class="text-xs text-gray-400 mb-2">${left > 0 ? `${left} more graded read${left === 1 ? '' : 's'} before this says much. Until then it is mostly luck.` : 'Enough reads to take seriously. Trust a reason when its hit rate stays above what it needs and it beats the closing price.'}</p>
        <div class="overflow-x-auto"><table class="w-full text-xs tabular-nums"><thead><tr class="text-[10px] text-gray-500"><th class="text-left py-1 pr-3">Reason</th><th class="text-right px-2">Record</th><th class="text-right px-2">Hit</th><th class="text-right px-2">Needed</th><th class="text-right px-2">Units</th><th class="text-right px-2">Against closing price</th><th class="text-right pl-2">Waiting</th></tr></thead>
        <tbody>${row('All reads', tot, true)}${READ_REASONS.map(([k, t]) => [t, all.filter(r => (r.features?.reason || 'other') === k)]).filter(x => x[1].length).map(([t, l]) => row(t, readStats(l))).join('')}</tbody></table></div>
        <details class="mt-2"><summary class="cursor-pointer text-xs font-semibold text-cyan-400">Show each read</summary><div class="pt-1 space-y-1">${all.slice(0, 60).map(r => `<div class="text-xs text-gray-400">${escapeHtml(formatDateKey(r.date, { month: 'short', day: 'numeric' }))}: <span class="text-gray-200 font-semibold">${escapeHtml(r.player)} ${escapeHtml(fmtLine(r.side, r.line, r.market))}</span>, ${escapeHtml(readLabel(r).toLowerCase())}, ${res(r)}</div>`).join('')}</div></details>`;
    }
    function readsBoot() { renderReads(); setTimeout(readsRun, 15000); setInterval(readsRun, 10 * 60e3); }
