    // =========================================================================
    // 10. UI — TAB 5: PAPER HISTORY, MODEL REPORT CARD (calibration, CLV, rule audit)
    // =========================================================================
    function computeSlipMetrics(s) {
      const mult = s.legs.reduce((a, l) => (l.status === 'Void' ? a : a * (parseFloat(l.mult) || 1)), 1);
      const finalMult = s.legs.some(l => l.status !== 'Void') ? mult : 1.0;
      let status = 'Pending';
      if (s.legs.some(l => l.status === 'Miss')) status = 'Lost';
      else if (s.legs.every(l => l.status === 'Void')) status = 'Void';
      else if (s.legs.every(l => l.status === 'Hit' || l.status === 'Void')) status = 'Won';
      const projPay = s.stake * finalMult;
      const actPay = status === 'Won' ? projPay : status === 'Void' ? s.stake : 0;
      const netPnl = status === 'Pending' ? 0 : actPay - s.stake;
      return { status, finalMult, projPay, actPay, netPnl };
    }

    function setHistoryFilter(f) { state.historyFilter = f; renderHistory(); }
    function findSlip(id) { return state.trackedSlips.find(x => x.id === id); }
    function commitSlip(s) { s.status = computeSlipMetrics(s).status; saveDoc('slips', s.id, s); renderHistory(); }
    function updateLegStatus(slipId, idx, st) {
      const s = findSlip(slipId); if (!s) return;
      s.legs[idx].status = st;
      if (st !== 'Miss') s.legs[idx].missReason = '';
      commitSlip(s);
    }
    function updateLegStat(slipId, idx, raw) {
      const s = findSlip(slipId); if (!s) return;
      const l = s.legs[idx];
      if (raw === '' || raw === null) { l.actualStat = ''; l.status = 'Pending'; }
      else {
        const v = parseFloat(raw);
        l.actualStat = v;
        if (!isNaN(v)) l.status = v === +l.line ? 'Void' : (l.side === 'Over' ? (v > +l.line ? 'Hit' : 'Miss') : (v < +l.line ? 'Hit' : 'Miss'));
      }
      if (l.status !== 'Miss') l.missReason = '';
      commitSlip(s);
    }
    function updateLegMiss(slipId, idx, reason) { const s = findSlip(slipId); if (!s) return; s.legs[idx].missReason = reason; saveDoc('slips', s.id, s); renderHistory(); }
    function deleteSlip(slipId) {
      state.trackedSlips = state.trackedSlips.filter(s => s.id !== slipId);
      delDoc('slips', slipId);
      renderHistory();
    }
    function clearSampleHistory() {
      state.trackedSlips.filter(s => s.isSample).forEach(s => delDoc('slips', s.id));
      state.trackedSlips = state.trackedSlips.filter(s => !s.isSample);
      renderHistory(); showToast('Cleared sample history.');
    }
    function resetSampleHistory() {
      const samples = getSampleSlips();
      state.trackedSlips = [...state.trackedSlips.filter(s => !s.isSample), ...samples];
      samples.forEach(s => saveDoc('slips', s.id, s));
      renderHistory(); showToast('Restored sample history.');
    }

    // ---------------------------------------------------------------- REPORT CARD
    // Legs the Report Card scores. 'auto' = every A/A+/A++ board prop (unbiased sample);
    // 'slips' = only legs you bet on paper; 'both' = union, with a slip leg dropped when the same prop was auto-tracked.
    function reportCardLegs(source = state.rcSource) {
      const slipLegs = [];
      state.trackedSlips.forEach(s => s.legs.forEach(l => { if ((l.sport || 'NBA') === 'NBA') slipLegs.push(l); }));
      if (source === 'slips') return slipLegs;
      const auto = state.autoTracked || [];
      if (source === 'auto') return auto;
      if (source === 'live') return auto.filter(r => r.source !== 'rebuilt');
      const key = (date, l) => `${date}|${normalizeStr(l.player)}|${l.market}|${l.side}|${+l.line}`;
      const seen = new Set(auto.map(r => key(r.date, r)));
      return [...auto, ...slipLegs.filter(l => !seen.has(key(l.propDate || '', l)))];
    }
    function setReportSource(src) {
      if (!['auto', 'live', 'slips', 'both'].includes(src)) return;
      state.rcSource = src;
      Persist.schedule();
      renderReportCard();
    }
    function gradeAccuracyRows(legs) {
      const isA = (l) => ['A++', 'A+', 'A'].includes(l.grade);
      const groups = [
        ['A++', l => l.grade === 'A++'], ['A+', l => l.grade === 'A+'], ['A', l => l.grade === 'A'], ['All A grades', isA, true],
        ['EV grade (book price)', l => isA(l) && l.gradeBasis !== 'model' && +l.mult > 1], ['Model grade (no price)', l => isA(l) && l.gradeBasis === 'model'],
        ['Model line (auto pick)', l => isA(l) && l.isModelLine], ['DraftKings line (auto pick, v3.3)', l => isA(l) && l.book === 'DK'], ['DraftKings line: Unders', l => isA(l) && l.book === 'DK' && l.side === 'Under'], ['★ Gold Motor players', l => isA(l) && l.gold],
        ['Auto ranks 1–15 (on the board)', l => isA(l) && +l.autoRank >= 1 && +l.autoRank <= 15], ['Auto ranks 16–30 (tracked only)', l => isA(l) && +l.autoRank >= 16 && +l.autoRank <= 30],
        // Same picks, both recipes (only picks graded since v2.12 carry both grades; v3.2 grades by the calibrated chance)
        ['Old A++ recipe (same picks)', l => +l.gv === 2 && l.gradeBasis === 'model' && l.oldGrade === 'A++'], ['New A++ recipe (same picks)', l => +l.gv === 2 && l.gradeBasis === 'model' && l.grade === 'A++'],
        ['Checklist A++ (same picks, v3.2+)', l => +l.gv >= 3 && l.gradeBasis === 'model' && l.oldGrade === 'A++'], ['Chance A++ (same picks, v3.2+)', l => +l.gv >= 3 && l.gradeBasis === 'model' && l.grade === 'A++']
      ];
      return groups.map(([label, fn, total]) => {
        const sel = legs.filter(fn);
        const graded = sel.filter(l => l.status === 'Hit' || l.status === 'Miss');
        const hits = graded.filter(l => l.status === 'Hit').length;
        const preds = graded.filter(l => isNum(l.modelProb)).map(l => clamp(l.modelProb / Math.max(1e-6, 1 - (+l.pushProb || 0)), 0, 1));
        return {
          label, total: !!total, tracked: sel.length, pending: sel.filter(l => l.status === 'Pending').length,
          voids: sel.filter(l => l.status === 'Void').length, n: graded.length, hits,
          rate: graded.length ? hits / graded.length : null, pred: preds.length ? mean(preds) : null
        };
      });
    }
    function computeReportCard(source = state.rcSource) {
      const vig = +state.settings.marketVigPct || 0;
      const legs = reportCardLegs(source);
      const graded = legs.filter(l => l.status === 'Hit' || l.status === 'Miss');
      const modeled = graded.filter(l => isNum(l.modelProb));
      const pairs = modeled.map(l => ({ p: clamp(l.modelProb / Math.max(1e-6, 1 - (+l.pushProb || 0)), 0.001, 0.999), y: l.status === 'Hit' ? 1 : 0 }));
      // Model vs book on the SAME priced picks (two-sided no-vig odds when we have both sides, else de-vig at the assumed margin)
      const priced = modeled.filter(l => +l.mult > 1);
      const mktPairs = priced.map(l => ({ p: isNum(l.mktProb) ? l.mktProb : devigProb(+l.mult, vig), y: l.status === 'Hit' ? 1 : 0 }));
      const modelPricedPairs = priced.map(l => ({ p: clamp(l.modelProb / Math.max(1e-6, 1 - (+l.pushProb || 0)), 0.001, 0.999), y: l.status === 'Hit' ? 1 : 0 }));
      const brierModel = brierScore(pairs), brierMarket = brierScore(mktPairs), brierModelPriced = brierScore(modelPricedPairs);
      const skill = isNum(brierModelPriced) && isNum(brierMarket) && brierMarket > 0 ? 1 - brierModelPriced / brierMarket : null;
      const nPriced = priced.length, nNoVig = priced.filter(l => isNum(l.mktProb)).length;
      const avgPred = pairs.length ? mean(pairs.map(x => x.p)) : null;
      const actual = pairs.length ? mean(pairs.map(x => x.y)) : null;
      const units = unitsSummary(modeled);
      const clvs = legs.map(l => closingLineValue(l, vig)).filter(Boolean);
      const closeEvs = clvs.map(c => c.closeEvPct).filter(isNum);
      const beat = clvs.filter(c => c.beatClose === true).length;
      const beatKnown = clvs.filter(c => c.beatClose !== null).length;
      const flagStats = {};
      graded.filter(l => Array.isArray(l.flags)).forEach(l => {
        const y = l.status === 'Hit' ? 1 : 0;
        const codes = l.flags.length ? [...new Set(l.flags)] : ['CLEAN'];
        codes.forEach(c => {
          const fs = flagStats[c] || (flagStats[c] = { n: 0, hits: 0, predSum: 0, predN: 0 });
          fs.n++; fs.hits += y;
          if (isNum(l.modelProb)) { fs.predSum += l.modelProb; fs.predN++; }
        });
      });
      const legacyGraded = graded.length - modeled.length;
      return { source, gradeRows: gradeAccuracyRows(legs), legs, graded, modeled, pairs, brierModel, brierMarket, brierModelPriced, nPriced, nNoVig, skill, avgPred, actual, units, buckets: reliabilityBuckets(pairs), clvs, closeEvs, beat, beatKnown, flagStats, legacyGraded, ll: logLoss(pairs) };
    }

    function reliabilitySvg(buckets) {
      const W = 260, H = 220, L = 34, B = 26, T = 10, R = 10;
      const x = (p) => L + p * (W - L - R), y = (p) => H - B - p * (H - B - T);
      const grid = [0, 0.25, 0.5, 0.75, 1].map(v => `<line x1="${x(v)}" y1="${y(0)}" x2="${x(v)}" y2="${y(1)}" stroke="#1B253A" /><line x1="${x(0)}" y1="${y(v)}" x2="${x(1)}" y2="${y(v)}" stroke="#1B253A" />
        <text x="${x(v)}" y="${H - 10}" fill="#6B7280" font-size="9" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace">${Math.round(v * 100)}</text>
        <text x="${L - 5}" y="${y(v) + 3}" fill="#6B7280" font-size="9" text-anchor="end" font-family="JetBrains Mono, ui-monospace, monospace">${Math.round(v * 100)}</text>`).join('');
      const pts = buckets.filter(b => b.n > 0).map(b => {
        const r = Math.min(11, 3 + Math.sqrt(b.n) * 1.4);
        const off = b.hitRate - b.avgP;
        const col = Math.abs(off) <= 0.05 ? '#10B981' : off < 0 ? '#F43F5E' : '#06B6D4';
        return `<circle cx="${x(b.avgP).toFixed(1)}" cy="${y(b.hitRate).toFixed(1)}" r="${r.toFixed(1)}" fill="${col}" fill-opacity="0.75" stroke="#07090F"><title>Predicted ${(b.avgP * 100).toFixed(1)}% → actual ${(b.hitRate * 100).toFixed(1)}% (${b.n} legs)</title></circle>`;
      }).join('');
      return `<svg viewBox="0 0 ${W} ${H}" class="w-full max-w-[340px] mx-auto">${grid}
        <line x1="${x(0)}" y1="${y(0)}" x2="${x(1)}" y2="${y(1)}" stroke="#4B5563" stroke-dasharray="4 4" />
        ${pts}
        <text x="${(L + W - R) / 2}" y="${H}" fill="#9CA3AF" font-size="9" text-anchor="middle" font-family="Inter, system-ui, sans-serif">Model said (%)</text>
        <text x="10" y="${(T + H - B) / 2}" fill="#9CA3AF" font-size="9" text-anchor="middle" font-family="Inter, system-ui, sans-serif" transform="rotate(-90 10 ${(T + H - B) / 2})">Actually hit (%)</text>
      </svg>`;
    }

    function renderReportCard() {
      const rc = computeReportCard();
      const n = rc.pairs.length;
      ['auto', 'live', 'slips', 'both'].forEach(src => {
        const b = document.getElementById(`rcsrc-${src}`);
        if (b) b.className = state.rcSource === src ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-violet-500 text-[#07090F] transition' : 'px-2.5 py-1 rounded-lg text-[11px] font-semibold text-gray-400 hover:text-white transition';
      });
      const gEl = document.getElementById('rc-grades');
      if (gEl) {
        const rows = rc.gradeRows;
        gEl.innerHTML = rows[3].tracked
          ? `<table class="w-full min-w-[560px] text-[11px] tabular-nums"><thead><tr class="text-[10px] font-mono uppercase text-gray-500"><th class="text-left py-1">Group</th><th class="text-right">Tracked</th><th class="text-right">Pending</th><th class="text-right">Graded</th><th class="text-right">Hit rate</th><th class="text-right">Model said</th><th class="text-right">Gap</th></tr></thead><tbody>
            ${rows.map((r, i) => { const gap = isNum(r.rate) && isNum(r.pred) ? (r.rate - r.pred) * 100 : null; return `<tr class="border-t ${i === 4 || i === 8 || i === 10 ? 'border-[#2D3D5E]' : 'border-[#1B253A]/60'} ${r.total ? 'bg-[#0D1320]' : ''}">
              <td class="py-1.5 ${r.total ? 'font-bold text-white' : i < 3 ? 'font-mono font-bold ' + (i === 0 ? 'text-emerald-400' : i === 1 ? 'text-cyan-300' : 'text-sky-300') : 'text-gray-300'}">${escapeHtml(r.label)}</td>
              <td class="text-right font-mono text-gray-300">${r.tracked}</td>
              <td class="text-right font-mono text-gray-500">${r.pending || '—'}</td>
              <td class="text-right font-mono text-gray-300">${r.n}${r.n && r.n < 30 ? '<span class="text-gray-600">*</span>' : ''}</td>
              <td class="text-right font-mono font-bold text-white">${r.n ? `${fmtPct(r.rate, 1)} <span class="font-normal text-gray-500">(${r.hits}-${r.n - r.hits})</span>` : '—'}</td>
              <td class="text-right font-mono text-gray-400">${fmtPct(r.pred, 1)}</td>
              <td class="text-right font-mono ${isNum(gap) ? (Math.abs(gap) <= 4 ? 'text-emerald-400' : gap > 0 ? 'text-cyan-300' : 'text-rose-300') : 'text-gray-600'}">${isNum(gap) ? fmtSigned(gap, 1, ' pts') : '—'}</td>
            </tr>`; }).join('')}</tbody></table>
            <p class="text-[10px] text-gray-500 mt-2">Gap = actual hit rate minus what the model said (pushes and DNPs excluded). Near zero = honest probabilities; negative = the model is overconfident on that group. * under 30 graded: too few to conclude anything.</p>`
          : `<div class="text-xs text-gray-500 py-5 text-center">${state.rcSource === 'slips' ? 'No graded paper-slip legs with an A grade yet.' : 'A-grade props on today\'s board are captured automatically and settle as games go final. Results by grade show up here.'}</div>`;
      }
      if (typeof renderGradeRecipePanel === 'function') renderGradeRecipePanel();
      const pct = Math.min(100, (n / CALIBRATION_TARGET) * 100);
      let verdict;
      if (n === 0) verdict = state.rcSource === 'slips' ? 'No graded paper-slip legs with a saved model probability yet. Every slip you track stores the model\'s numbers, so this fills in as games go final.' : 'No graded props yet. Every A / A+ / A++ prop on today\'s board is auto-tracked with its model probability and settles from ESPN box scores as games go final.';
      else if (n < 50) verdict = `Too early to judge: ${n} of ${CALIBRATION_TARGET} graded legs. Nothing here is statistically meaningful yet — keep tracking every pick, including the ones you pass on.`;
      else {
        const gapPts = Math.abs(rc.actual - rc.avgPred) * 100;
        const honest = `On ${n} graded picks the model said ${fmtPct(rc.avgPred, 1)} and ${fmtPct(rc.actual, 1)} hit${gapPts <= 3 ? ', so its chances are about right' : ''}.`;
        // Only picks with a real price can say anything about beating the book.
        verdict = honest + (!rc.nPriced ? ' None of them had a real book price, so this says nothing yet about beating the book: the model\'s own lines are easier than the ones you can bet.'
          : rc.nPriced < CALIBRATION_TARGET ? ` Only ${rc.nPriced} had a real book price, too few (under ${CALIBRATION_TARGET}) to judge whether it beats the book.`
          : ` On the ${rc.nPriced} with a real book price it ${isNum(rc.skill) && rc.skill > 0 ? `was sharper than the book (${(rc.skill * 100).toFixed(1)}% Brier skill)` : `did not beat the book (${isNum(rc.skill) ? (rc.skill * 100).toFixed(1) : '—'}% Brier skill)`}.`);
      }
      document.getElementById('rc-progress').innerHTML = `
        <div class="flex items-center justify-between text-[11px] font-mono mb-1"><span class="text-gray-300">${n} / ${CALIBRATION_TARGET} graded NBA legs with model snapshots${rc.legacyGraded ? ` <span class="text-gray-500">(+${rc.legacyGraded} legacy legs without one)</span>` : ''}</span><span class="text-violet-300">${pct.toFixed(0)}%</span></div>
        <div class="w-full h-2 bg-[#07090F] rounded-full overflow-hidden border border-[#1B253A]"><div class="h-full bg-gradient-to-r from-violet-500 to-cyan-500" style="width:${pct}%"></div></div>
        <p class="text-xs text-gray-300 mt-2">${verdict}</p>`;
      const tile = (label, value, sub, cls = 'text-white') => `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3"><div class="text-[10px] uppercase tracking-wider text-gray-400 font-semibold">${label}</div><div class="text-lg font-mono font-extrabold mt-1 ${cls}">${value}</div><div class="text-[11px] font-mono text-gray-500 mt-0.5">${sub}</div></div>`;
      document.getElementById('rc-tiles').innerHTML = [
        tile('Brier: model vs book', rc.nPriced ? `${rc.brierModelPriced.toFixed(3)} / ${rc.brierMarket.toFixed(3)}` : (n ? `${rc.brierModel.toFixed(3)} / —` : '—'), rc.nPriced ? `same ${rc.nPriced} priced pick${rc.nPriced === 1 ? '' : 's'}${rc.nNoVig ? ` (${rc.nNoVig} with real no-vig odds)` : ''} · lower is better · skill ${fmtSigned(isNum(rc.skill) ? rc.skill * 100 : null, 1, '%')}` : (n ? 'no priced picks yet — props with your book price are compared with the market' : `book odds de-vigged at ${state.settings.marketVigPct}%`), isNum(rc.skill) ? (rc.skill > 0 ? 'text-emerald-400' : 'text-rose-400') : 'text-white'),
        tile('Predicted vs actual hit rate', n ? `${fmtPct(rc.avgPred)} → ${fmtPct(rc.actual)}` : '—', n ? `gap ${fmtSigned((rc.actual - rc.avgPred) * 100, 1, ' pts')} (≈ calibrated if small)` : 'model said → what happened', n && Math.abs(rc.actual - rc.avgPred) <= 0.03 ? 'text-emerald-400' : 'text-white'),
        tile('Singles: expected vs actual', rc.units.n ? `${fmtSigned(rc.units.exp, 1)}u → ${fmtSigned(rc.units.act, 1)}u` : '—', rc.units.n ? `1 unit on each of ${rc.units.n} legs at its price` : 'flat-stake test of the EV claims', rc.units.n ? (rc.units.act >= 0 ? 'text-emerald-400' : 'text-rose-400') : 'text-white')
      ].join('');
      document.getElementById('rc-reliability').innerHTML = n
        ? `${reliabilitySvg(rc.buckets)}
           <div class="overflow-x-auto mt-2"><table class="w-full text-[10px] font-mono tabular-nums"><thead><tr class="text-gray-500"><th class="text-left py-1">Model said</th><th class="text-right">Legs</th><th class="text-right">Avg pred</th><th class="text-right">Hit</th><th class="text-right">Gap</th></tr></thead><tbody>
           ${rc.buckets.map(b => `<tr class="border-t border-[#1B253A]/60"><td class="py-1 text-gray-400">${Math.round(b.lo * 100)}–${Math.min(100, Math.round(b.hi * 100))}%</td><td class="text-right text-gray-300">${b.n}</td><td class="text-right text-gray-300">${b.n ? fmtPct(b.avgP) : '—'}</td><td class="text-right text-white">${b.n ? fmtPct(b.hitRate) : '—'}</td><td class="text-right ${b.n ? (Math.abs(b.hitRate - b.avgP) <= 0.05 ? 'text-emerald-400' : 'text-rose-300') : 'text-gray-600'}">${b.n ? fmtSigned((b.hitRate - b.avgP) * 100, 0) : '—'}</td></tr>`).join('')}
           </tbody></table></div>`
        : `<div class="text-xs text-gray-500 py-6 text-center">Dots land here once legs tracked with v2 are graded. On the dashed line = the model's percentages are honest.</div>`;
      const fsEntries = Object.entries(rc.flagStats).sort((a, b) => b[1].n - a[1].n);
      const clean = rc.flagStats.CLEAN;
      const cleanRate = clean && clean.n ? clean.hits / clean.n : null;
      document.getElementById('rc-flags').innerHTML = fsEntries.length
        ? `<table class="w-full text-[11px] tabular-nums"><thead><tr class="text-[10px] font-mono uppercase text-gray-500"><th class="text-left py-1">Flag / rule</th><th class="text-right">Legs</th><th class="text-right">Hit rate</th><th class="text-right">Model said</th><th class="text-right">vs clean legs</th></tr></thead><tbody>
          ${fsEntries.map(([code, s]) => {
            const rate = s.n ? s.hits / s.n : null;
            const pred = s.predN ? s.predSum / s.predN : null;
            const vsClean = code !== 'CLEAN' && isNum(cleanRate) && isNum(rate) ? (rate - cleanRate) * 100 : null;
            return `<tr class="border-t border-[#1B253A]/60"><td class="py-1.5 text-gray-200">${escapeHtml(FLAG_LABELS[code] || code)} <span class="font-mono text-[9px] text-gray-500">${escapeHtml(code)}</span></td><td class="text-right font-mono text-gray-300">${s.n}${s.n < 20 ? '<span class="text-gray-600">*</span>' : ''}</td><td class="text-right font-mono text-white">${fmtPct(rate, 0)}</td><td class="text-right font-mono text-gray-400">${fmtPct(pred, 0)}</td><td class="text-right font-mono ${isNum(vsClean) ? (vsClean < 0 ? 'text-emerald-400' : 'text-rose-300') : 'text-gray-600'}">${isNum(vsClean) ? fmtSigned(vsClean, 0, ' pts') : '—'}</td></tr>`;
          }).join('')}</tbody></table>
          <p class="text-[10px] text-gray-500 mt-2">A rule earns its keep when flagged legs hit clearly less often than clean legs (green). * under 20 legs: too few to conclude anything.</p>`
        : `<div class="text-xs text-gray-500 py-6 text-center">Once tracked legs are graded, each red-flag rule (foul trap, slow pace, tanking big…) gets its real hit rate here — so rules are kept or dropped on evidence, not one bad night.</div>`;
    }

    function renderPnlChart(settled) {
      const box = document.getElementById('pnl-chart-box');
      if (!settled.length) { box.innerHTML = `<span class="text-xs text-gray-500">Grade at least 1 slip to generate your P&amp;L curve.</span>`; return; }
      const pts = [{ lbl: 'Start', v: 0 }];
      let run = 0;
      settled.forEach((s, i) => { run += s.netPnl; pts.push({ lbl: `${s.displayDate} (#${i + 1})`, v: run }); });
      const W = 500, H = 155, pad = 24;
      const vals = pts.map(p => p.v);
      const minV = Math.min(0, ...vals) - 2, maxV = Math.max(0, ...vals) + 2, rng = maxV - minV || 1;
      const xOf = (i) => pad + (i / Math.max(1, pts.length - 1)) * (W - pad * 2);
      const yOf = (v) => H - pad - ((v - minV) / rng) * (H - pad * 2);
      const poly = pts.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.v).toFixed(1)}`).join(' ');
      const col = run >= 0 ? '#10B981' : '#EF4444';
      box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="w-full h-full overflow-visible">
        <line x1="${pad}" y1="${yOf(0)}" x2="${W - pad}" y2="${yOf(0)}" stroke="#1B253A" stroke-dasharray="4 4" />
        <polyline fill="none" stroke="${col}" stroke-width="2.5" points="${poly}" />
        ${pts.map((p, i) => `<circle cx="${xOf(i)}" cy="${yOf(p.v)}" r="4" fill="#07090F" stroke="${p.v >= 0 ? '#10B981' : '#EF4444'}" stroke-width="2.5"><title>${escapeHtml(p.lbl)}: ${p.v >= 0 ? '+' : '-'}$${Math.abs(p.v).toFixed(2)}</title></circle>`).join('')}
      </svg>`;
    }

    function legRowHtml(s, l, idx) {
      const live = espnBoxScoreState.liveLegTelemetry.get(`${s.id}|${idx}`);
      const liveBadge = live
        ? `<span class="inline-flex items-center gap-1 ml-1.5 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>LIVE: ${live.val} ${escapeHtml(l.market)} • ${escapeHtml(live.clock)}${live.pf >= 4 ? ` • ⚠ ${live.pf} PF` : ''}</span>`
        : (l.autoSettled ? `<span class="ml-1.5 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">ESPN ${escapeHtml(l.autoSettled)}</span>` : '');
      const modelChip = isNum(l.modelProb)
        ? `<span class="ml-1.5 text-[9px] font-mono px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-300 border border-violet-500/25" title="Model snapshot at tracking time (${escapeHtml(l.modelVersion || '')}, ${escapeHtml(l.dataSource || '')})">model ${fmtPct(l.modelProb, 0)} · ${fmtSigned(l.evPct, 1, '%')} EV</span>`
        : ((l.sport || 'NBA') !== 'NBA' ? `<span class="ml-1.5 text-[9px] font-mono px-1.5 py-0.5 rounded bg-gray-800 text-gray-400">${escapeHtml(l.sport)} · excluded from NBA stats</span>` : `<span class="ml-1.5 text-[9px] font-mono text-gray-600">legacy · no model snapshot</span>`);
      const st = l.status;
      return `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-2.5 flex flex-col gap-2">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="text-xs font-bold text-white flex items-center flex-wrap gap-y-1">${goldNameHtml(l.player, { team: l.team })} <span class="font-mono text-[10px] text-gray-400 ml-1">${escapeHtml(l.team)} vs ${escapeHtml(l.opp)}</span> <span class="text-[10px] font-mono text-emerald-400 ml-1">${escapeHtml(l.grade)}</span>${modelChip}${liveBadge}</div>
              <div class="text-[11px] font-mono text-cyan-400">${fmtLine(l.side, l.line, l.market)} <span class="text-gray-500">@ ${parseFloat(l.mult).toFixed(2)}x</span>${live ? `<span class="text-gray-500 ml-2">(${escapeHtml(live.lineSummary)})</span>` : ''}</div>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <div class="flex items-center gap-1 bg-[#0D1320] border border-[#1B253A] rounded-lg px-2 py-1"><span class="text-[10px] text-gray-400">Stat:</span>
                <input type="number" step="0.5" value="${l.actualStat ?? ''}" placeholder="--" onchange="updateLegStat('${s.id}', ${idx}, this.value)" class="w-11 bg-transparent text-xs font-mono font-bold text-white text-center focus:outline-none" /></div>
              <div class="flex items-center gap-0.5 bg-[#0D1320] p-0.5 rounded-lg border border-[#1B253A]">
                ${['Pending', 'Hit', 'Miss', 'Void'].map(x => `<button onclick="updateLegStatus('${s.id}', ${idx}, '${x}')" class="px-2 py-0.5 rounded text-[10px] ${st === x ? (x === 'Hit' ? 'bg-emerald-500 text-[#07090F] font-bold' : x === 'Miss' ? 'bg-rose-500 text-white font-bold' : x === 'Void' ? 'bg-gray-600 text-white' : 'bg-amber-500/20 text-amber-300 font-bold') : 'text-gray-500'}">${x}</button>`).join('')}
              </div>
              ${st === 'Miss' ? `<select onchange="updateLegMiss('${s.id}', ${idx}, this.value)" class="bg-rose-500/10 border border-rose-500/30 rounded-lg px-2 py-1 text-[10px] text-rose-200"><option value="">Miss Tag?</option>${MISS_TAGS.map(t => `<option ${l.missReason === t ? 'selected' : ''}>${t}</option>`).join('')}</select>` : ''}
            </div>
          </div>

        </div>`;
    }

    function renderHistory() {
      const slips = state.trackedSlips;
      document.getElementById('nav-hist-count').textContent = slips.length;
      ['ALL', 'Pending', 'Won', 'Lost', 'Void'].forEach(f => {
        document.getElementById(`hbtn-${f}`).className = state.historyFilter === f ? 'px-2.5 py-1 rounded-lg text-xs font-bold bg-cyan-500 text-[#07090F]' : 'px-2.5 py-1 rounded-lg text-xs font-semibold text-gray-400';
      });
      let won = 0, lost = 0, pend = 0, staked = 0, ret = 0, hitLegs = 0, gradLegs = 0, winMultSum = 0;
      const gCal = { 'A++': { h: 0, t: 0 }, 'A+': { h: 0, t: 0 }, 'B/Flag': { h: 0, t: 0 } };
      const iCal = { 'Insulated (>=75)': { h: 0, t: 0 }, 'Risk (<75)': { h: 0, t: 0 }, 'L7 USG Spike': { h: 0, t: 0 } };
      const missCounts = {};
      const settled = [];
      slips.forEach(s => {
        const m = computeSlipMetrics(s);
        s.status = m.status;
        if (m.status === 'Won') { won++; staked += s.stake; ret += m.actPay; winMultSum += m.finalMult; settled.push({ ...s, ...m }); }
        else if (m.status === 'Lost') { lost++; staked += s.stake; settled.push({ ...s, ...m }); }
        else if (m.status === 'Pending') pend++;
        s.legs.forEach(l => {
          if ((l.sport || 'NBA') !== 'NBA') return;
          if (l.status !== 'Hit' && l.status !== 'Miss') return;
          gradLegs++; if (l.status === 'Hit') hitLegs++;
          const gk = l.grade === 'A++' ? 'A++' : l.grade === 'A+' ? 'A+' : 'B/Flag';
          gCal[gk].t++; if (l.status === 'Hit') gCal[gk].h++;
          const ik = (l.insulation ?? 80) >= 75 ? 'Insulated (>=75)' : 'Risk (<75)';
          iCal[ik].t++; if (l.status === 'Hit') iCal[ik].h++;
          if (l.usgSpike) { iCal['L7 USG Spike'].t++; if (l.status === 'Hit') iCal['L7 USG Spike'].h++; }
          if (l.status === 'Miss' && l.missReason) missCounts[l.missReason] = (missCounts[l.missReason] || 0) + 1;
        });
      });
      const pnl = ret - staked;
      const roi = staked > 0 ? (pnl / staked) * 100 : 0;
      const winPct = won + lost > 0 ? (won / (won + lost)) * 100 : 0;
      const legPct = gradLegs > 0 ? (hitLegs / gradLegs) * 100 : 0;
      settled.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      let streak = '—';
      if (settled.length) {
        const last = settled[settled.length - 1].status;
        let c = 0;
        for (let i = settled.length - 1; i >= 0; i--) { if (settled[i].status === last) c++; else break; }
        streak = `${last === 'Won' ? 'W' : 'L'}${c}`;
      }
      document.getElementById('kpi-record').textContent = `${won}-${lost}`;
      document.getElementById('kpi-record-sub').textContent = `${winPct.toFixed(1)}% Win • ${pend} Pending`;
      document.getElementById('kpi-leg-acc').textContent = `${legPct.toFixed(1)}%`;
      document.getElementById('kpi-leg-sub').textContent = `${hitLegs} / ${gradLegs} graded NBA legs`;
      const pnlStr = `${pnl >= 0 ? '+' : '-'}$${Math.abs(pnl).toFixed(2)}`;
      const pnlEl = document.getElementById('kpi-pnl');
      pnlEl.textContent = pnlStr;
      pnlEl.className = `text-xl font-mono font-extrabold mt-1 ${pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`;
      document.getElementById('kpi-roi').textContent = `${roi >= 0 ? '+' : ''}${roi.toFixed(1)}% ROI • $${staked.toFixed(0)} Staked`;
      document.getElementById('kpi-mult').textContent = `${won > 0 ? (winMultSum / won).toFixed(2) : '0.00'}x`;
      document.getElementById('kpi-streak').textContent = `Streak: ${streak}`;
      const hdrPnl = document.getElementById('hdr-pnl-roi');
      hdrPnl.textContent = `${pnlStr} (${roi >= 0 ? '+' : ''}${roi.toFixed(0)}%)`;
      hdrPnl.className = `text-xs font-mono font-bold ${pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`;
      document.getElementById('hdr-leg-acc').textContent = `${legPct.toFixed(0)}%`;
      const modeledN = reportCardLegs('both').filter(l => isNum(l.modelProb) && (l.status === 'Hit' || l.status === 'Miss')).length;
      const hdrN = document.getElementById('hdr-model-n');
      if (hdrN) hdrN.textContent = `${modeledN}/${CALIBRATION_TARGET}`;

      const bar = (lbl, h, t, col) => {
        const p = t > 0 ? (h / t) * 100 : 0;
        return `<div><div class="flex justify-between text-[11px] mb-0.5"><span class="text-gray-300">${lbl}</span><span class="font-mono text-gray-400">${h}/${t} (<strong class="text-white">${p.toFixed(0)}%</strong>)</span></div><div class="w-full h-1.5 bg-[#07090F] rounded-full overflow-hidden"><div class="h-full ${col}" style="width:${p}%"></div></div></div>`;
      };
      document.getElementById('cal-grade').innerHTML = bar('A++ Matchups', gCal['A++'].h, gCal['A++'].t, 'bg-emerald-500') + bar('A+ Matchups', gCal['A+'].h, gCal['A+'].t, 'bg-cyan-500') + bar('B / Flagged', gCal['B/Flag'].h, gCal['B/Flag'].t, 'bg-rose-500');
      document.getElementById('cal-insul').innerHTML = bar('Insulated (>=75)', iCal['Insulated (>=75)'].h, iCal['Insulated (>=75)'].t, 'bg-emerald-400') + bar('L7 Usage Spike', iCal['L7 USG Spike'].h, iCal['L7 USG Spike'].t, 'bg-cyan-400') + bar('High Risk (<75)', iCal['Risk (<75)'].h, iCal['Risk (<75)'].t, 'bg-amber-500');
      const mEntries = Object.entries(missCounts);
      document.getElementById('cal-misses').innerHTML = mEntries.length ? mEntries.map(([k, v]) => `<span class="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-rose-300 font-mono">${escapeHtml(k)}: ${v}</span>`).join('') : `<span class="text-gray-500 text-xs">No tagged misses yet.</span>`;
      renderPnlChart(settled);
      renderReportCard();

      const q = normalizeStr(document.getElementById('history-search').value);
      const vis = slips.filter(s => (state.historyFilter === 'ALL' || s.status === state.historyFilter) && (!q || normalizeStr(`${s.book} ${s.strategyTag} ${s.note} ${s.legs.map(l => `${l.player} ${l.team} ${l.opp}`).join(' ')}`).includes(q)));
      const listEl = document.getElementById('history-list');
      if (!vis.length) { listEl.innerHTML = `<div class="panel-glass rounded-2xl p-8 text-center text-xs text-gray-500">No tracked slips match this filter.</div>`; return; }
      listEl.innerHTML = vis.map(s => {
        const m = computeSlipMetrics(s);
        const stCls = m.status === 'Won' ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : m.status === 'Lost' ? 'bg-rose-500/15 text-rose-300 border-rose-500/30' : 'bg-amber-500/15 text-amber-300 border-amber-500/30';
        const modelLine = isNum(s.parlayModelProb) ? `<span class="text-[10px] font-mono text-violet-300">model ${fmtPct(s.parlayModelProb, 1)}${isNum(s.parlayEvPct) ? ` · ${fmtSigned(s.parlayEvPct, 1, '%')} EV` : ''}</span>` : '';
        return `<div class="panel-glass rounded-2xl overflow-hidden tabular-nums">
            <div class="px-4 py-2.5 bg-[#0A0F1A] border-b border-[#1B253A] flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${stCls}">${m.status.toUpperCase()}</span>
                <span class="text-xs font-bold text-white">${s.legs.length}-Pick</span>
                <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-[#07090F] text-cyan-300 border border-[#1B253A]">${escapeHtml(s.book)}</span>
                <span class="text-[10px] font-semibold px-2 py-0.5 rounded bg-violet-500/15 text-violet-300">${escapeHtml(s.strategyTag)}</span>
                <span class="text-[10px] font-mono text-gray-500">${escapeHtml(s.displayDate)}</span>${s.isSample ? '<span class="text-[9px] font-mono text-gray-500">sample</span>' : ''}
                ${modelLine}
              </div>
              <div class="flex items-center gap-3 text-xs font-mono">
                <span class="text-gray-300">$${s.stake} @ <strong class="text-cyan-400">${m.finalMult.toFixed(2)}x</strong></span>
                <span class="${m.status === 'Pending' ? 'text-gray-400' : m.netPnl >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}">${m.status === 'Pending' ? `Proj $${m.projPay.toFixed(2)}` : `${m.netPnl >= 0 ? '+' : '-'}$${Math.abs(m.netPnl).toFixed(2)}`}</span>
              </div>
            </div>
            <div class="p-3 space-y-2">
              ${s.note ? `<p class="text-[11px] text-gray-400 italic">${escapeHtml(s.note)}</p>` : ''}
              ${s.legs.map((l, idx) => legRowHtml(s, l, idx)).join('')}
              <div class="flex justify-end gap-2 pt-1 text-[11px]"><button onclick="deleteSlip('${s.id}')" class="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-semibold">Delete</button></div>
            </div>
          </div>`;
      }).join('');
    }

    function downloadBlob(content, type, filename) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([content], { type }));
      a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    function exportHistoryJSON() {
      downloadBlob(JSON.stringify({ app: 'ironclad', version: APP_VERSION, exportedAt: new Date().toISOString(), trackedSlips: state.trackedSlips, autoTracked: state.autoTracked, ladderLog: state.ladderLog, ledger: ledgerExport(), darkLog: darkStore.log }, null, 2), 'application/json', `ironclad-history-${localDateKey()}.json`);
    }
    function exportHistoryCSV() {
      const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const rows = [['SlipID', 'Date', 'Book', 'Tag', 'Stake', 'SlipStatus', 'Player', 'Team', 'Opp', 'Market', 'Side', 'Line', 'Mult', 'Grade', 'ModelProb', 'EVPct', 'Proj', 'DataSource', 'Flags', 'Actual', 'LegStatus', 'MissReason', 'ModelVersion']];
      state.trackedSlips.forEach(s => s.legs.forEach(l => rows.push([s.id, s.displayDate, s.book, s.strategyTag, s.stake, s.status, l.player, l.team, l.opp, l.market, l.side, l.line, l.mult, l.grade, l.modelProb ?? '', l.evPct ?? '', l.proj ?? '', l.dataSource || '', (l.flags || []).join('|'), l.actualStat, l.status, l.missReason, l.modelVersion || ''].map(esc))));
      downloadBlob(rows.map(r => r.join(',')).join('\n'), 'text/csv', `ironclad-history-${localDateKey()}.csv`);
    }
    function importHistoryJSON(evt) {
      const file = evt.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.trackedSlips) ? parsed.trackedSlips : []);
          const valid = arr.filter(s => s && typeof s === 'object' && s.id && Array.isArray(s.legs))
            .map(s => ({ ...s, id: String(s.id).replace(/[^\w-]/g, '_'), stake: +s.stake || 0 }));
          const autoIn = Array.isArray(parsed?.autoTracked) ? parsed.autoTracked.filter(r => r && typeof r === 'object' && r.id && /^\d{8}$/.test(String(r.date || '')) && r.player && r.market) : [];
          if (autoIn.length) {
            const byKey = new Map(state.autoTracked.map(r => [r.id, r]));
            autoIn.forEach(r => { const cur = byKey.get(String(r.id)); if (!cur || (cur.status === 'Pending' && r.status !== 'Pending')) byKey.set(String(r.id), { ...r, id: String(r.id) }); });
            state.autoTracked = [...byKey.values()];
            Persist.schedule();
            renderAutoTrackPanel(); renderReportCard();
          }
          if (parsed?.ledger) ledgerSafe(() => ledgerImport(parsed.ledger)); if (parsed?.ledger) { renderReads(); renderNovig(); }   // decision records, closes, grades, data audit (v3.4)
          if (Array.isArray(parsed?.ladderLog)) {
            const have = new Set(state.ladderLog.map(l => l.id));
            parsed.ladderLog.filter(l => l && typeof l.id === 'string' && /^\d{8}\|[AB]$/.test(l.id) && Array.isArray(l.legs) && !have.has(l.id)).forEach(l => state.ladderLog.push(l));
            Persist.schedule(); renderLadderPanel();
          }
          if (Array.isArray(parsed?.darkLog)) {
            const byId = new Map(darkStore.log.map(r => [r.id, r]));
            parsed.darkLog.filter(r => r && typeof r.id === 'string' && /^\d{8}\|/.test(r.id) && r.player && r.market && isNum(+r.k)).forEach(r => {
              const cur = byId.get(r.id);
              if (!cur || (cur.status === 'Pending' && r.status !== 'Pending')) byId.set(r.id, { ...r, k: +r.k, line: +r.k - 0.5, side: 'Over', sport: 'NBA' });
            });
            darkStore.log = [...byId.values()]; darkStore.rev++; saveDark(); renderDarkPanel();
          }
          if (!valid.length) { showToast(autoIn.length ? `Restored ${autoIn.length} auto-tracked props from backup.` : 'No slips found in that file.'); return; }
          const byId = new Map(state.trackedSlips.map(s => [s.id, s]));
          valid.forEach(s => byId.set(String(s.id), s));
          state.trackedSlips = [...byId.values()].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
          valid.forEach(s => saveDoc('slips', String(s.id), s));
          renderHistory();
          showToast(`Restored ${valid.length} slip${valid.length > 1 ? 's' : ''} from backup.`);
          if (getPendingSlips().length) syncEspnPaperHistory(false);
        } catch (e) { showToast('That file is not valid JSON.'); }
        finally { evt.target.value = ''; }
      };
      reader.readAsText(file);
    }

    // ---------------------------------------------------------------- What earns an A++ (64_grading.js)
    function renderGradeRecipePanel() {
      const el = document.getElementById('grade-recipe');
      if (!el) return;
      const R = gradeRecipeFor(state.todayKey);
      const nObs = R.ev.length ? R.ev[0].nW + R.ev[0].nO : 0;
      const pts = (x) => isNum(x) ? fmtSigned(x * 100, 1, ' pts') : '—';
      const hr = (rate, pred, n) => n ? `<span class="text-white font-bold">${fmtPct(rate, 1)}</span> <span class="text-gray-500">vs ${fmtPct(pred, 0)} · ${n.toLocaleString()}</span>` : '<span class="text-gray-600">—</span>';
      const activeList = R.ev.filter(x => x.on);
      const recipeTxt = activeList.length ? activeList.map(x => `<span class="px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">${escapeHtml(x.label)}</span>`).join(' ') : '<span class="text-gray-500">no checklist item has earned its place</span>';
      const rowsIng = R.ev.map(x => {
        const vcls = x.verdict === 'proven to help' ? 'text-emerald-400' : x.verdict === 'proven to hurt' ? 'text-rose-400' : 'text-gray-400';
        return `<tr class="border-t border-[#1B253A]/60">
          <td class="py-1.5 pr-2"><div class="text-gray-200 font-semibold">${escapeHtml(x.label)}</div><div class="text-[10px] text-gray-500">${escapeHtml(x.strict)} (A+: ${escapeHtml(x.relaxed)})</div></td>
          <td class="pr-2 font-mono ${x.on ? 'text-emerald-400 font-bold' : 'text-gray-500'}">${x.on ? 'In' : 'Out'}</td>
          <td class="pr-2 font-mono text-right whitespace-nowrap">${hr(x.rateW, x.predW, x.nW)}</td>
          <td class="pr-2 font-mono text-right whitespace-nowrap">${hr(x.rateO, x.predO, x.nO)}</td>
          <td class="pr-2 font-mono text-right ${isNum(x.diff) ? (x.diff > 0 ? 'text-cyan-300' : 'text-rose-300') : 'text-gray-600'}">${pts(x.diff)}</td>
          <td class="font-mono text-[10px] ${vcls}">${escapeHtml(x.verdict)}${!x.enough ? ` (starts ${x.defaultOn ? 'in' : 'out'})` : x.verdict === 'no clear effect yet' ? ` (stays ${x.on ? 'in' : 'out'})` : ''}</td></tr>`;
      }).join('');
      const tierRow = (label, a, cls) => { const [nn, h, sp] = a; const rate = nn ? h / nn : null, pred = nn ? sp / nn : null; const gap = nn ? (rate - pred) * 100 : null;
        return `<td class="py-1 pr-2 font-mono font-bold ${cls}">${label}</td><td class="pr-2 text-right font-mono text-gray-300">${nn ? Math.round(nn).toLocaleString() : '—'}</td><td class="pr-2 text-right font-mono text-white">${fmtPct(rate, 1)}</td><td class="pr-2 text-right font-mono text-gray-400">${fmtPct(pred, 1)}</td><td class="pr-2 text-right font-mono ${isNum(gap) ? (Math.abs(gap) <= 2 ? 'text-emerald-400' : gap > 0 ? 'text-cyan-300' : 'text-rose-300') : 'text-gray-600'}">${isNum(gap) ? fmtSigned(gap, 1, ' pts') : '—'}</td>`; };
      const cls = ['text-emerald-400', 'text-cyan-300', 'text-sky-300'];
      const tiers = GRADE_TIERS.map((t, i) => `<tr class="border-t border-[#1B253A]/60">${tierRow(t, R.tiers.o[i], cls[i])}${tierRow(t, R.tiers.n[i], cls[i])}</tr>`).join('');
      el.innerHTML = `
        <div class="text-[11px] font-bold uppercase tracking-wider text-gray-300 mb-1">What earns an A++ (checked against results)</div>
        <p class="text-[11px] text-gray-400 mb-2">Since v3.2 a model-line grade is the calibrated chance of a hit (after the brain): <strong class="text-white">A++ at ${Math.round(CHANCE_GRADE['A++'] * 100)}%+, A+ at ${Math.round(CHANCE_GRADE['A+'] * 100)}%+</strong>, red flags and low insulation still cap it at B or FLAG, and one A++ per player per game. The old checklist is still checked every finished day against how every clean prop the model scanned actually finished (only earlier days count), so you can see whether any item adds anything the chance misses; the brain can turn one into an idea if it does.</p>
        <div class="text-[11px] mb-2 flex flex-wrap items-center gap-1.5"><span class="text-gray-400">The checklist's A++ today would need:</span> ${recipeTxt}${activeList.length ? '<span class="text-gray-500">· A+ the looser version of each</span>' : ''}</div>
        <table class="w-full min-w-[620px] text-[11px] tabular-nums"><thead><tr class="text-[10px] font-mono uppercase text-gray-500"><th class="text-left py-1">Checklist item</th><th class="text-left">A++</th><th class="text-right pr-2">Props with it: hit vs model said</th><th class="text-right pr-2">Without it</th><th class="text-right pr-2">Effect</th><th class="text-left">Verdict</th></tr></thead><tbody>${rowsIng}</tbody></table>
        <div class="text-[11px] font-bold uppercase tracking-wider text-gray-300 mt-3 mb-1">Checklist grades vs chance grades, on every clean prop scanned</div>
        ${nObs ? `<table class="w-full min-w-[620px] text-[11px] tabular-nums"><thead><tr class="text-[10px] font-mono uppercase text-gray-500"><th class="text-left py-1" colspan="5">Checklist (v2.12–v3.1)</th><th class="text-left" colspan="5">Chance (v3.2)</th></tr><tr class="text-[10px] font-mono uppercase text-gray-500"><th class="text-left">Grade</th><th class="text-right pr-2">Props</th><th class="text-right pr-2">Hit</th><th class="text-right pr-2">Model said</th><th class="text-right pr-2">Gap</th><th class="text-left">Grade</th><th class="text-right pr-2">Props</th><th class="text-right pr-2">Hit</th><th class="text-right pr-2">Model said</th><th class="text-right pr-2">Gap</th></tr></thead><tbody>${tiers}</tbody></table>` : ''}
        <p class="text-[10px] text-gray-500 mt-2">${nObs ? `Evidence from ${R.nDays} day${R.nDays === 1 ? '' : 's'} through ${escapeHtml(formatDateKey(R.through, { month: 'short', day: 'numeric' }))}: ${Math.round(nObs).toLocaleString()} player-stat results at the model's typical line. "Effect" = how much better props with the item beat what the model said, compared with props without it. An item needs ${GRADE_AUDIT_MIN_N} results on each side before it can move in or out, and its error bars are widened because one player's stats move together. New-recipe grades here are before the one-A++-per-player cap.` : 'Collecting evidence: past days are replayed from ESPN in the background (Prop History below shows progress). Until then the starting recipe applies.'}</p>`;
    }
