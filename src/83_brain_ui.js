    // =========================================================================
    // THE BRAIN — what you see of it: the header chip, the panel in tab 6, the
    // card badge / deep-dive line, and the console: a drive chart of every idea
    // it has tried (end zone = live, mid-field = being tested, ✕ = stopped),
    // the lists with switches, "is it helping?" and its diary.
    // =========================================================================
    const BRAIN_FAMILY = {
      home: 'game', road: 'game', fav: 'game', dog: 'game', close: 'game', hiTot: 'game', loTot: 'game', prime: 'game',
      dome: 'weather', badWx: 'weather',
      toughD: 'matchup', softD: 'matchup',
      roleUp: 'role', tmOut: 'role', qbChg: 'role', WR: 'role', TE: 'role', RB: 'role', QB: 'role',
      hot: 'form', cold: 'form', lineLow: 'form', lineHigh: 'form',
      steady: 'model', insul: 'model', gA2: 'model', gA1: 'model', gA: 'model', gB: 'model', sure: 'model', toss: 'model'
    };
    const BRAIN_LANES = [
      { k: 'game', name: 'Game script' }, { k: 'weather', name: 'Weather' }, { k: 'matchup', name: 'Matchup' },
      { k: 'role', name: 'Role & position' }, { k: 'form', name: 'Line & form' }, { k: 'model', name: "Model's read" }
    ];
    const BRAIN_WHY = { 'not confirmed': "didn't hold up on new games", 'too rare': 'too rare to test', reversed: 'flipped direction after going live', faded: 'its edge faded away' };
    function brainHash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
    function brainLaneOf(idea) {
      const f1 = BRAIN_FAMILY[BRAIN_FEATS[idea.f1]?.k] || 'model', f2 = idea.f2 >= 0 ? BRAIN_FAMILY[BRAIN_FEATS[idea.f2]?.k] : null;
      return f1 === 'model' && f2 && f2 !== 'model' ? f2 : f1;
    }
    function brainCurEff(idea) { return idea.eff && idea.eff.length ? idea.eff[idea.eff.length - 1][1] : 0; }
    const brainWk = (w) => escapeHtml(weekLabel(w) || '—');

    // Each idea as a drive: how far downfield it got and how it ended.
    function brainDrives() {
      return Object.values(brain.ideas).map(idea => {
        const lane = Math.max(0, BRAIN_LANES.findIndex(l => l.k === brainLaneOf(idea)));
        let end, progress;
        if (idea.stage === 'test') { end = 'test'; progress = Math.min(0.97, idea.oos.n / BRAIN_TARGET_N); }
        else if (idea.stage === 'live') { end = 'td'; progress = 1; }
        else if (idea.promotedAt) { end = 'overturned'; progress = 1; }
        else { end = 'stopped'; progress = idea.why === 'not confirmed' ? 0.99 : Math.min(0.97, idea.oos.n / BRAIN_TARGET_N); }
        return { id: idea.id, lane, end, progress, h: brainHash(idea.key || idea.id), on: !brain.paused && !brain.disabled[idea.id], eff: brainCurEff(idea), sign: idea.sign };
      });
    }
    // Scoring summary: a touchdown is an idea that passed its test on games it hadn't seen.
    function brainScoring() {
      const td = new Set(), stopped = new Set();
      brain.log.forEach(e => { if (e.t === 'live' && e.id) td.add(e.id); });
      Object.values(brain.ideas).forEach(i => { if (i.promotedAt) td.add(i.id); });
      brain.log.forEach(e => { if (e.t === 'retired' && e.id && !td.has(e.id)) stopped.add(e.id); });
      Object.values(brain.ideas).forEach(i => { if (i.stage === 'retired' && !i.promotedAt) stopped.add(i.id); });
      return { td: td.size, drives: td.size + stopped.size };
    }
    // Did the nudges make the chances more accurate? Compares settled picks with and without the brain.
    function brainHelpStats() {
      const recs = state.picks.filter(r => (r.status === 'Hit' || r.status === 'Miss') && isNum(r.brainAdj) && Math.abs(r.brainAdj) >= 0.0005 && isNum(r.modelProb));
      let b1 = 0, b0 = 0, hits = 0, p1 = 0, p0 = 0;
      recs.forEach(r => {
        const keep = Math.max(1e-6, 1 - (r.pushProb || 0));
        const q1 = clamp(r.modelProb / keep, 0.01, 0.99), q0 = clamp((r.modelProb - r.brainAdj) / keep, 0.01, 0.99), y = r.status === 'Hit' ? 1 : 0;
        b1 += (q1 - y) ** 2; b0 += (q0 - y) ** 2; hits += y; p1 += q1; p0 += q0;
      });
      const n = recs.length;
      return n ? { n, hitRate: hits / n, withBrain: p1 / n, without: p0 / n, err1: b1 / n, err0: b0 / n } : { n: 0 };
    }

    // ---------------------------------------------------------------- small pieces elsewhere in the app
    function brainBadgeHtml(ev) {
      if (!ev.brain || !isNum(ev.preBrainProb)) return '';
      const d = ev.hitProb - ev.preBrainProb;
      if (Math.abs(d) < 0.0005) return '';
      const n = ev.brain.used.length;
      return `<span class="brain-badge inline-block mt-1 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30" title="The brain moved this win chance ${brainPts(d)} (${n} live idea${n === 1 ? '' : 's'}). Open the deep-dive to see which.">Brain ${brainPts(d).replace(' pts', '')}</span>`;
    }
    function brainDeepDiveRow(ev) {
      if (!isNum(ev.brainMask) || BRAIN_MARKETS.indexOf(ev.market) < 0) return null;
      if (brain.paused) return ['Brain', '<span class="text-gray-500">Paused — no idea changes this chance until you turn it back on.</span>'];
      if (!ev.brain) return ['Brain', '<span class="text-gray-500">No live idea applies to this prop.</span>'];
      const d = ev.hitProb - ev.preBrainProb;
      const ideas = ev.brain.used.map(u => brain.ideas[u.id]).filter(Boolean).map(i => escapeHtml(brainIdeaText(i))).join('; ');
      return ['Brain', `<span class="text-sky-300">${brainPts(d)} from ${ev.brain.used.length} live idea${ev.brain.used.length === 1 ? '' : 's'}</span>: ${ideas} · win ${fmtPct(ev.preBrainProb)} → ${fmtPct(ev.hitProb)}`];
    }
    function renderBrainChip() {
      const s = brainSummary(), n = document.getElementById('brain-chip-count'), b = document.getElementById('brain-chip');
      if (!n || !b) return;
      n.textContent = s.paused ? 'off' : String(s.liveOn);
      const t = s.paused ? 'The brain is paused' : `The brain: ${s.liveOn} live idea${s.liveOn === 1 ? '' : 's'}, ${s.testing} being tested`;
      b.title = t; b.setAttribute('aria-label', t);
    }
    function renderBrainPanel() {
      const el = document.getElementById('brain-panel-body');
      if (!el) return;
      const s = brainSummary(), sc = brainScoring();
      const live = Object.values(brain.ideas).filter(i => i.stage === 'live').sort((a, b) => Math.abs(brainCurEff(b)) - Math.abs(brainCurEff(a)));
      const studied = `Studied ${s.seen.toLocaleString()} props from ${s.weeks} week${s.weeks === 1 ? '' : 's'}.`;
      const status = !s.seen ? 'It starts learning once the history replay has scanned a few weeks of games.'
        : !sc.drives ? `${s.testing ? `${s.testing} idea${s.testing === 1 ? ' is' : 's are'} being tested; none has finished its test yet.` : 'No idea strong enough to test yet.'} ${studied}`
        : `${sc.td} touchdown${sc.td === 1 ? '' : 's'} on ${sc.drives} finished drive${sc.drives === 1 ? '' : 's'} — ${s.liveOn} live idea${s.liveOn === 1 ? '' : 's'} nudging the numbers, ${s.testing} being tested. ${studied}`;
      el.innerHTML = `<p>${s.paused ? '<span class="text-amber-300 font-semibold">Paused.</span> ' : ''}${status}</p>
        ${live.length ? `<ul class="mt-2 space-y-1">${live.slice(0, 3).map(i => `<li class="flex items-baseline gap-2"><span class="font-mono ${brainCurEff(i) >= 0 ? 'text-emerald-300' : 'text-rose-300'}">${brainPts(brainCurEff(i))}</span><span class="${brain.disabled[i.id] ? 'line-through text-gray-500' : 'text-gray-200'}">${escapeHtml(brainIdeaText(i))}</span></li>`).join('')}</ul>` : ''}`;
      const pb = document.getElementById('brain-panel-pause');
      if (pb) pb.textContent = s.paused ? 'Turn the brain on' : 'Pause the brain';
    }

    // ---------------------------------------------------------------- the console
    const bc = { open: false, opener: null, placed: [], pulseId: '', raf: 0, ro: null };
    function openBrainConsole() {
      const m = document.getElementById('brain-console');
      if (!m) return;
      bc.opener = document.activeElement;
      m.classList.remove('hidden'); bc.open = true;
      document.addEventListener('keydown', brainConsoleKey);
      const latest = brain.log.find(e => e.id && brain.ideas[e.id]);
      bc.pulseId = latest ? latest.id : '';
      renderBrainConsole();
      if (bc.pulseId && vg.motion && !reducedMotion()) {
        const t0 = performance.now();
        const step = (t) => { const p = (t - t0) / 1100; drawBrainField(p); if (p < 1 && bc.open) bc.raf = requestAnimationFrame(step); };
        cancelAnimationFrame(bc.raf); bc.raf = requestAnimationFrame(step);
      }
      if (!bc.ro && 'ResizeObserver' in window) { const wrap = document.getElementById('brain-field-wrap'); if (wrap) { bc.ro = new ResizeObserver(() => { if (bc.open) drawBrainField(); }); bc.ro.observe(wrap); } }
      document.getElementById('brain-close')?.focus();
    }
    function closeBrainConsole() {
      const m = document.getElementById('brain-console');
      if (m) m.classList.add('hidden');
      bc.open = false; cancelAnimationFrame(bc.raf);
      document.removeEventListener('keydown', brainConsoleKey);
      if (bc.opener && typeof bc.opener.focus === 'function') bc.opener.focus();
    }
    function brainConsoleKey(e) { if (e.key === 'Escape') closeBrainConsole(); }
    function drawBrainField(pulse) {
      const cv = document.getElementById('brain-field');
      if (!cv) return;
      const res = drawDriveChart(cv, brainDrives(), BRAIN_LANES, { pulseId: bc.pulseId, pulse: isNum(pulse) ? pulse : 0 });
      bc.placed = res.placed;
      const s = brainSummary();
      cv.setAttribute('aria-label', `Drive chart of the brain's ideas: ${s.live} live, ${s.testing} being tested, ${Object.values(brain.ideas).filter(i => i.stage === 'retired').length} recently stopped.`);
    }
    function brainFieldHover(e) {
      const cv = document.getElementById('brain-field'), tip = document.getElementById('brain-tip');
      if (!cv || !tip) return;
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      let best = null, bd = 14;
      bc.placed.forEach(sh => { const d = Math.hypot(sh.px - x, sh.py - y); if (d < bd) { bd = d; best = sh; } });
      if (!best) { tip.classList.add('hidden'); cv.style.cursor = 'default'; return; }
      const idea = brain.ideas[best.id];
      if (!idea) return;
      cv.style.cursor = 'pointer';
      tip.innerHTML = `<div class="font-semibold text-white">${escapeHtml(brainIdeaText(idea))}</div><div class="text-gray-300 mt-0.5">${brainIdeaStatus(idea)}</div>`;
      tip.classList.remove('hidden');
      const left = Math.min(r.width - 230, Math.max(4, best.px + 12)), top = Math.max(4, best.py - 12 - (best.py > r.height * 0.6 ? 70 : 0));
      tip.style.left = `${left}px`; tip.style.top = `${top}px`;
    }
    function brainFieldClick(e) {
      brainFieldHover(e);
      const cv = document.getElementById('brain-field'), r = cv.getBoundingClientRect();
      const hit = bc.placed.find(sh => Math.hypot(sh.px - (e.clientX - r.left), sh.py - (e.clientY - r.top)) < 14);
      const row = hit && document.getElementById(`brain-row-${hit.id}`);
      if (row) { row.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' }); row.classList.add('brain-row-flash'); setTimeout(() => row.classList.remove('brain-row-flash'), 1400); }
    }
    function brainIdeaStatus(idea) {
      const dir = idea.sign > 0 ? 'more' : 'less';
      if (idea.stage === 'test') {
        const e = bEdge(idea.oos);
        return `Being tested: ${idea.oos.n} of ${BRAIN_TARGET_N} new props${idea.oos.n ? ` (so far ${brainPts(e)} vs the model)` : ''}. Found because they cleared ${dir} often than the model expected (${idea.is.n} props, ${brainPts(idea.is.r)}).`;
      }
      if (idea.stage === 'live') {
        const e = brainCurEff(idea), amt = brainPts(Math.abs(e)).replace('+', '');
        return `Live since ${brainWk(idea.promotedAt)} (used from the week after). These clear ${e >= 0 ? 'more' : 'less'} often than the model thinks, so ${brain.disabled[idea.id] ? 'it would' : 'it does'} ${e >= 0 ? `add ${amt} to the Over (and take it off the Under)` : `take ${amt} off the Over (and add it to the Under)`}${brain.disabled[idea.id] ? ' — switched off by you' : ''}. Passed its test on ${idea.oos.n.toLocaleString()} new props at ${brainPts(bEdge(idea.oos))}.`;
      }
      return `${idea.promotedAt ? 'Overturned' : 'Stopped'} ${brainWk(idea.retiredAt)}: ${BRAIN_WHY[idea.why] || idea.why || 'retired'}.`;
    }
    function renderBrainConsole() {
      if (!bc.open) { renderBrainChip(); renderBrainPanel(); return; }
      const s = brainSummary(), sc = brainScoring();
      const all = Object.values(brain.ideas);
      const live = all.filter(i => i.stage === 'live').sort((a, b) => Math.abs(brainCurEff(b)) - Math.abs(brainCurEff(a)));
      const testing = all.filter(i => i.stage === 'test').sort((a, b) => b.oos.n - a.oos.n);
      const retired = all.filter(i => i.stage === 'retired').sort((a, b) => brainWeekGap(b.retiredAt || '', a.retiredAt || ''));
      const set = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };
      set('brain-sub', !s.seen ? 'The brain starts once the history replay has scanned a few weeks of games. Leave the site open and it fills in.'
        : !sc.drives ? `No drive has finished yet: ${s.testing ? `${s.testing} idea${s.testing === 1 ? ' is' : 's are'} on the field, each being tested on games the brain hadn't seen` : 'nothing it has found so far is strong and common enough to test'}. It has studied ${s.seen.toLocaleString()} props from ${s.weeks} week${s.weeks === 1 ? '' : 's'}${s.lastWeek ? `, latest ${brainWk(s.lastWeek)}` : ''}.`
        : `${sc.td} touchdown${sc.td === 1 ? '' : 's'} on ${sc.drives} finished drive${sc.drives === 1 ? '' : 's'}: ${sc.td} idea${sc.td === 1 ? '' : 's'} passed ${sc.td === 1 ? 'its' : 'their'} test on games ${sc.td === 1 ? 'it' : 'they'} hadn't seen${sc.drives - sc.td ? `, ${sc.drives - sc.td} didn't` : ''}. ${s.testing} more ${s.testing === 1 ? 'is' : 'are'} on the field. It has studied ${s.seen.toLocaleString()} props from ${s.weeks} week${s.weeks === 1 ? '' : 's'}${s.lastWeek ? `, latest ${brainWk(s.lastWeek)}` : ''}.`);
      const pb = document.getElementById('brain-pause-btn');
      if (pb) { pb.textContent = s.paused ? 'Turn the brain on' : 'Pause the brain'; pb.setAttribute('aria-pressed', String(s.paused)); }
      set('brain-paused-note', s.paused ? '<p class="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2">Paused: no idea changes any win chance until you turn it back on. It keeps learning in the background.</p>' : '');
      const h = brainHelpStats();
      set('brain-help', `<h3 class="text-sm font-bold text-white">Is it helping?</h3>
        ${h.n < 30 ? `<p class="text-xs text-gray-400 mt-1">Not enough settled picks with a brain nudge yet (${h.n} of the ~30 needed). This fills in as tracked picks settle.</p>`
          : `<p class="text-xs text-gray-300 mt-1">On <strong class="text-white">${h.n}</strong> settled picks it nudged, they hit <strong class="text-white">${fmtPct(h.hitRate)}</strong>. The model alone said ${fmtPct(h.without)}; with the brain, ${fmtPct(h.withBrain)}.</p>
             <p class="text-xs mt-1 ${h.err1 <= h.err0 ? 'text-emerald-300' : 'text-amber-300'}">${h.err1 <= h.err0 ? 'Its nudges made the chances more accurate' : 'Its nudges made the chances slightly less accurate so far'} — average error ${h.err1.toFixed(4)} with vs ${h.err0.toFixed(4)} without (lower is better).</p>`}`);
      const row = (i, body, right) => `<li id="brain-row-${i.id}" class="brain-row rounded-xl border border-[#1B253A] bg-[#07090F] p-2.5 transition">
          <div class="flex items-start justify-between gap-2"><div class="text-xs font-semibold text-gray-100 leading-snug">${escapeHtml(brainIdeaText(i))}</div>${right || ''}</div>
          <div class="text-[11px] text-gray-400 mt-1 leading-snug">${body}</div></li>`;
      set('brain-live', `<h3 class="text-sm font-bold text-white">Live <span class="text-gray-500 font-normal">(${live.length})</span></h3>
        ${live.length ? `<ul class="mt-2 space-y-2">${live.map(i => row(i, brainIdeaStatus(i), `<button type="button" onclick="brainToggleIdea('${i.id}')" role="switch" aria-checked="${!brain.disabled[i.id]}" aria-label="Use this idea" class="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-lg border ${brain.disabled[i.id] ? 'border-[#2D3D5E] text-gray-400' : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'}">${brain.disabled[i.id] ? 'Off' : 'On'}</button>`)).join('')}</ul>`
          : '<p class="text-xs text-gray-500 mt-1">No idea has passed its test yet. That is the guardrail working: most patterns in football data are luck.</p>'}`);
      set('brain-testing', `<h3 class="text-sm font-bold text-white">Being tested <span class="text-gray-500 font-normal">(${testing.length})</span></h3>
        ${testing.length ? `<ul class="mt-2 space-y-2">${testing.map(i => row(i, `<div class="h-1.5 rounded-full bg-[#1B253A] overflow-hidden mt-0.5 mb-1"><div class="h-full bg-cyan-400" style="width:${Math.min(100, Math.round(i.oos.n / BRAIN_TARGET_N * 100))}%"></div></div>${brainIdeaStatus(i)}`)).join('')}</ul>`
          : '<p class="text-xs text-gray-500 mt-1">Nothing on the field right now. It looks for new ideas after every week.</p>'}`);
      set('brain-retired', `<h3 class="text-sm font-bold text-white">Stopped <span class="text-gray-500 font-normal">(${retired.length})</span></h3>
        ${retired.length ? `<ul class="mt-2 space-y-2">${retired.slice(0, 40).map(i => row(i, brainIdeaStatus(i))).join('')}</ul>` : '<p class="text-xs text-gray-500 mt-1">Nothing stopped yet.</p>'}`);
      const dot = { proposed: 'bg-sky-400', live: 'bg-emerald-400', retired: 'bg-rose-400', user: 'bg-gray-400' };
      set('brain-log', brain.log.length ? `<ul class="space-y-1.5">${brain.log.slice(0, 80).map(e => `<li class="flex gap-2 text-[11px] leading-snug"><span class="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${dot[e.t] || 'bg-amber-400'}"></span><span class="text-gray-500 shrink-0 w-12">${escapeHtml(weekLabel(e.w, true) || '')}</span><span class="text-gray-300">${escapeHtml(e.msg)}</span></li>`).join('')}</ul>` : '<p class="text-xs text-gray-500">Nothing yet.</p>');
      drawBrainField();
      renderBrainChip(); renderBrainPanel();
    }
