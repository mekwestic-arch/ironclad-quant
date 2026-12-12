    // =========================================================================
    // GOLD MOTOR — extra-effort highlight from real ESPN box-score game logs
    // NBA.com hustle/tracking feeds (deflections, loose balls, distance) can't be
    // reached from a browser, so the score uses box-score effort proxies only:
    //   activity  = STL+BLK per 36   (deflection / contest proxy)
    //   glass     = REB per 36, position-relative
    //   rim       = FTA per 36       (attacking the rim)
    //   volume    = PTS per 36       (scoring load)
    // Bonuses: effort up vs his own season, held it on a back-to-back,
    // kept attacking in a 15+ point game. Pure functions first, UI below.
    // =========================================================================
    const GOLD_DEFAULTS = { windowDays: 7, minMinutes: 60, ptsFloor: 20, cutoff: 70 };
    const GOLD_PILLARS = [
      { key: 'activity', label: 'Defensive activity', unit: 'STL+BLK/36', w: 0.30 },
      { key: 'glass', label: 'Glass work', unit: 'REB/36', w: 0.20 },
      { key: 'rim', label: 'Rim pressure', unit: 'FTA/36', w: 0.25 },
      { key: 'volume', label: 'Scoring load', unit: 'PTS/36', w: 0.25 }
    ];
    const GOLD_GLASS_ANCHORS = { G: [4.5, 9], F: [6.5, 12], C: [9.5, 16] };

    function goldPosGroup(pos) {
      const p = String(pos || '').toUpperCase();
      if (p === 'C' || p.startsWith('C')) return 'C';
      if (p.startsWith('F') || p === 'SF' || p === 'PF') return 'F';
      return 'G';
    }
    function goldScale(v, lo, hi) { return clamp((v - lo) / (hi - lo), 0, 1); }
    function goldPer36(rows) {
      const min = rows.reduce((s, r) => s + (r.min || 0), 0);
      const sum = (k) => rows.reduce((s, r) => s + (r[k] || 0), 0);
      const f = min > 0 ? 36 / min : 0;
      return {
        min, games: rows.length,
        act: (sum('stl') + sum('blk')) * f, reb: sum('reb') * f, fta: sum('fta') * f, pts: sum('pts') * f,
        effort: (sum('stl') + sum('blk') + sum('reb') + sum('fta')) * f
      };
    }
    function goldDayDiff(a, b) {
      const d = (k) => Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8));
      return Math.round((d(a) - d(b)) / 86400000);
    }

    // log: newest-first rows from parseEspnGameLog. asOfKey: slate date (games before it count).
    // includeAsOf: count games already final on the as-of date (used when viewing today).
    function computeGoldMotor(log, asOfKey, pos, cfgIn, includeAsOf = false) {
      const cfg = { ...GOLD_DEFAULTS, ...(cfgIn || {}) };
      const played = (Array.isArray(log) ? log : []).filter(r => r && r.dateKey && (includeAsOf ? r.dateKey <= asOfKey : r.dateKey < asOfKey) && (r.min || 0) > 0);
      const startKey = addDaysToKey(asOfKey, -cfg.windowDays);
      const win = played.filter(r => r.dateKey >= startKey);
      const out = { evaluated: false, isGold: false, score: 0, base: 0, pillars: [], bonuses: [], reason: '', blocked: '', window: null, season: null, cfg };
      if (!win.length) { out.blocked = `No games in the last ${cfg.windowDays} days`; return out; }
      const w = goldPer36(win);
      const s = goldPer36(played);
      out.window = w; out.season = s;
      if (w.min < cfg.minMinutes) { out.blocked = `Minutes floor: ${Math.round(w.min)} of ${cfg.minMinutes} min in the window`; return out; }
      out.evaluated = true;
      const [gLo, gHi] = GOLD_GLASS_ANCHORS[goldPosGroup(pos)];
      const vals = { activity: w.act, glass: w.reb, rim: w.fta, volume: w.pts };
      const scales = { activity: [1.0, 3.5], glass: [gLo, gHi], rim: [2, 8], volume: [15, 32] };
      out.pillars = GOLD_PILLARS.map(p => ({ ...p, value: vals[p.key], score: Math.round(100 * goldScale(vals[p.key], ...scales[p.key])) }));
      out.base = Math.round(out.pillars.reduce((acc, p) => acc + p.w * p.score, 0));

      // Bonuses (weighted extras, never required)
      const seasonEffort = s.effort;
      if (s.games >= win.length + 3 && seasonEffort > 0 && w.effort >= 1.1 * seasonEffort) {
        out.bonuses.push({ pts: 5, text: `effort ${Math.round((w.effort / seasonEffort - 1) * 100)}% above his season` });
      }
      const gameEffort = (r) => r.min > 0 ? ((r.stl || 0) + (r.blk || 0) + (r.reb || 0) + (r.fta || 0)) * 36 / r.min : 0;
      let b2b = 0;
      win.forEach(r => {
        const idx = played.indexOf(r);
        const prev = played[idx + 1];
        if (prev && goldDayDiff(r.dateKey, prev.dateKey) === 1 && r.min >= 24 && gameEffort(r) >= 0.9 * seasonEffort) b2b++;
      });
      if (b2b) out.bonuses.push({ pts: Math.min(10, 5 * b2b), text: b2b > 1 ? `held his motor on ${b2b} back-to-backs` : 'held his motor on a back-to-back' });
      const blow = win.filter(r => isNum(r.margin) && r.margin >= 15 && r.min >= 26 && gameEffort(r) >= seasonEffort).length;
      if (blow) out.bonuses.push({ pts: 5, text: blow > 1 ? `kept attacking in ${blow} 15+ pt games` : 'kept attacking in a 15+ pt game' });
      const bonus = Math.min(15, out.bonuses.reduce((a, b) => a + b.pts, 0));
      out.score = Math.min(100, out.base + bonus);

      const volumeOk = w.pts >= cfg.ptsFloor;
      out.isGold = volumeOk && out.score >= cfg.cutoff;
      if (!volumeOk) out.blocked = `Scoring floor: ${w.pts.toFixed(1)} of ${cfg.ptsFloor} PTS/36`;
      else if (!out.isGold) out.blocked = `Motor score ${out.score} below the ${cfg.cutoff} cutoff`;
      const top = [...out.pillars].sort((a, b) => b.score - a.score).slice(0, 3)
        .map(p => `${p.value.toFixed(1)} ${p.unit}`);
      out.reason = [ `${w.pts.toFixed(1)} PTS/36`, ...top.filter(t => !t.endsWith('PTS/36')).slice(0, 2), ...out.bonuses.map(b => b.text) ].join(' · ');
      return out;
    }

    // ---------------------------------------------------------------- state & lookup
    const goldState = { memoKey: '', byAthlete: new Map(), updatedAt: null, timer: null, refreshTries: new Map() };

    function goldSettings() { return { ...GOLD_DEFAULTS, ...(state.settings.gold || {}) }; }

    function recomputeGoldMotor() {
      const cfg = goldSettings();
      const asOf = state.viewDateKey || state.todayKey || localDateKey();
      let sig = 0;
      gameLogState.byAthlete.forEach((r, id) => { if (r.status === 'ok') sig += (r.fetchedAt % 100000) + id.length; });
      const memoKey = `${asOf}|${JSON.stringify(cfg)}|${gameLogState.byAthlete.size}|${sig}|${espnRosterState.byAthlete.size}`;
      if (memoKey === goldState.memoKey) return goldState.byAthlete;
      const map = new Map();
      gameLogState.byAthlete.forEach((rec, id) => {
        if (rec.status !== 'ok') return;
        const ros = espnRosterState.byAthlete.get(String(id));
        const res = computeGoldMotor(rec.log, asOf, ros?.pos, cfg, asOf === (state.todayKey || localDateKey()));
        map.set(String(id), { ...res, athleteId: String(id), player: ros?.fullName || '', team: ros?.team || '', pos: ros?.pos || '' });
      });
      goldState.byAthlete = map;
      goldState.memoKey = memoKey;
      goldState.updatedAt = new Date();
      return map;
    }

    function goldFor({ athleteId, player, team } = {}) {
      const map = recomputeGoldMotor();
      let id = athleteId ? String(athleteId) : '';
      if (!id && player) id = findRosterMatch(player, team)?.athleteId || '';
      return id ? map.get(String(id)) || null : null;
    }
    function isGoldMotor(o) { return !!goldFor(o)?.isGold; }

    // Name markup used everywhere a player appears.
    function goldNameHtml(name, ref = {}) {
      const g = goldFor({ player: name, ...ref });
      if (!g?.isGold) return escapeHtml(name);
      return `<span class="gold-motor-name" title="Gold Motor ${g.score}/100: ${escapeHtml(g.reason)}">${escapeHtml(name)}</span><span class="gold-motor-star" title="Gold Motor ${g.score}/100">★</span>`;
    }

    function goldSlateRows() {
      const map = recomputeGoldMotor();
      const slateTeams = new Set((getSlateGames() || []).flatMap(g => [g.away, g.home]));
      const rows = [...map.values()].filter(r => r.player && (!slateTeams.size || slateTeams.has(r.team)));
      return rows.sort((a, b) => (b.isGold - a.isGold) || (b.score - a.score) || ((b.window?.min || 0) - (a.window?.min || 0)));
    }

    // ---------------------------------------------------------------- header pill
    function renderGoldPill() {
      const el = document.getElementById('gold-pill-label');
      if (!el) return;
      const rows = goldSlateRows();
      const n = rows.filter(r => r.isGold).length;
      const t = goldState.updatedAt ? goldState.updatedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '—';
      el.textContent = `★ Gold Motor (${n})`;
      const sub = document.getElementById('gold-pill-sub');
      if (sub) sub.textContent = rows.length ? `updated ${t}` : 'waiting for game logs';
    }

    // ---------------------------------------------------------------- breakdown panel (deep-dive + control center)
    function goldBreakdownHtml(g, { compact = false } = {}) {
      if (!g) return `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 text-[11px] text-gray-400">Gold Motor: no ESPN game log loaded for this player yet.</div>`;
      const head = g.isGold
        ? `<span class="gold-motor-name font-bold">★ Gold Motor</span> <span class="font-mono text-[11px] text-[#FFD700]">${g.score}/100</span>`
        : `<span class="font-bold text-gray-300">Gold Motor</span> <span class="font-mono text-[11px] text-gray-400">${g.evaluated ? g.score + '/100' : 'not rated'}</span>`;
      const bars = g.pillars.map(p => `<div>
          <div class="flex justify-between text-[10px] font-mono"><span class="text-gray-400">${p.label}</span><span class="text-gray-200">${p.value.toFixed(1)} ${p.unit}</span></div>
          <div class="h-1.5 rounded-full bg-[#1B253A] overflow-hidden"><div class="h-full rounded-full" style="width:${p.score}%;background:${p.score >= 70 ? '#FFD700' : p.score >= 45 ? '#D4AF37' : '#475569'}"></div></div>
        </div>`).join('');
      const bonus = g.bonuses.length ? `<div class="text-[10px] font-mono text-[#FFD700]">Bonuses: ${g.bonuses.map(b => `+${b.pts} ${escapeHtml(b.text)}`).join(' · ')}</div>` : '';
      const w = g.window;
      const foot = w ? `<div class="text-[10px] font-mono text-gray-500">${w.games} game${w.games === 1 ? '' : 's'}, ${Math.round(w.min)} min in the last ${g.cfg.windowDays} days · base ${g.base}${g.blocked ? ` · ${escapeHtml(g.blocked)}` : ''}</div>` : `<div class="text-[10px] font-mono text-gray-500">${escapeHtml(g.blocked)}</div>`;
      return `<div class="bg-[#07090F] border ${g.isGold ? 'border-[#D4AF37]/60' : 'border-[#1B253A]'} rounded-xl p-3 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">${head}${compact ? '' : '<span class="text-[10px] text-gray-500">box-score effort proxies from ESPN game logs</span>'}</div>
        ${g.evaluated ? `<div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">${bars}</div>${bonus}` : ''}
        ${foot}
      </div>`;
    }

    // ---------------------------------------------------------------- control center modal
    function openGoldMotorPanel() {
      const c = goldSettings();
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      set('gm-window', String(c.windowDays)); set('gm-minutes', c.minMinutes); set('gm-pts', c.ptsFloor); set('gm-cutoff', c.cutoff);
      renderGoldPanelList();
      showModal('gold-modal');
    }
    function closeGoldMotorPanel() { hideModal('gold-modal'); }
    function saveGoldSettings() {
      const n = (id, d, lo, hi) => { const v = parseFloat(document.getElementById(id)?.value); return Number.isFinite(v) ? clamp(v, lo, hi) : d; };
      state.settings.gold = {
        windowDays: n('gm-window', GOLD_DEFAULTS.windowDays, 3, 14),
        minMinutes: n('gm-minutes', GOLD_DEFAULTS.minMinutes, 0, 400),
        ptsFloor: n('gm-pts', GOLD_DEFAULTS.ptsFloor, 0, 40),
        cutoff: n('gm-cutoff', GOLD_DEFAULTS.cutoff, 1, 100)
      };
      Persist.schedule();
      renderGoldPanelList();
      renderAllDataViews();
    }
    function resetGoldSettings() {
      state.settings.gold = { ...GOLD_DEFAULTS };
      openGoldMotorPanel();
      saveGoldSettings();
    }
    function renderGoldPanelList() {
      const el = document.getElementById('gm-list');
      if (!el) return;
      const rows = goldSlateRows();
      const meta = document.getElementById('gm-meta');
      if (meta) meta.textContent = rows.length
        ? `${rows.filter(r => r.isGold).length} gold of ${rows.filter(r => r.evaluated).length} rated players on the ${formatDateKey(state.viewDateKey, { month: 'short', day: 'numeric' })} slate · ${rows.filter(r => !r.evaluated).length} blocked by the minutes floor or no recent games · updated ${goldState.updatedAt ? goldState.updatedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '—'}`
        : 'No game logs loaded yet. They load with the slate (auto-candidates scan every rotation player).';
      const showAll = document.getElementById('gm-show-all')?.checked;
      const list = rows.filter(r => showAll || r.isGold).slice(0, 80);
      el.innerHTML = list.length ? list.map(r => `<details class="bg-[#0D1320] border ${r.isGold ? 'border-[#D4AF37]/50' : 'border-[#1B253A]'} rounded-xl">
          <summary class="cursor-pointer px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <span class="truncate">${r.isGold ? `<span class="gold-motor-name font-bold">${escapeHtml(r.player)}</span><span class="gold-motor-star">★</span>` : `<span class="text-gray-200 font-semibold">${escapeHtml(r.player)}</span>`} <span class="font-mono text-[10px] text-gray-500">${escapeHtml(r.team)} ${escapeHtml(r.pos)}</span></span>
            <span class="font-mono text-[11px] ${r.isGold ? 'text-[#FFD700]' : r.evaluated ? 'text-gray-400' : 'text-gray-600'} shrink-0">${r.evaluated ? r.score : '—'}</span>
          </summary>
          <div class="px-3 pb-3 space-y-1.5">${r.reason && r.evaluated ? `<div class="text-[11px] text-gray-300">${escapeHtml(r.reason)}</div>` : ''}${goldBreakdownHtml(r, { compact: true })}</div>
        </details>`).join('')
        : `<div class="text-xs text-gray-500 p-3">${rows.length ? 'Nobody clears the current thresholds. Tick “Show all rated players” to see who is close.' : ''}</div>`;
    }

    // ---------------------------------------------------------------- frequent updates
    // Logs only change after games end, so instead of blind polling: every 5 minutes,
    // re-pull logs for players whose slate game has gone final since we fetched them.
    async function goldMotorTick() {
      try {
        // ESPN can take a while to post a final game to the log, so retry up to 4 ticks per game.
        const games = (getSlateGames() || []).filter(g => g.state === 'post' && g.eventId && (goldState.refreshTries.get(g.eventId) || 0) < 4);
        if (games.length && !gameLogsUnavailable()) {
          const teams = new Set(games.flatMap(g => [g.away, g.home]));
          const ids = [];
          gameLogState.byAthlete.forEach((rec, id) => {
            if (rec.status !== 'ok') return;
            const ros = espnRosterState.byAthlete.get(String(id));
            if (ros && teams.has(ros.team) && !rec.log.some(r => r.dateKey >= state.slate.dateKey)) ids.push(id);
          });
          games.forEach(g => goldState.refreshTries.set(g.eventId, ids.length ? (goldState.refreshTries.get(g.eventId) || 0) + 1 : 99));
          if (ids.length) await mapLimit(ids.slice(0, 60), 4, id => ensureGameLog(id, { force: true }));
        }
      } catch (e) { console.warn('Gold Motor refresh skipped:', e); }
      goldState.memoKey = '';
      renderAllDataViews();
    }
    function startGoldMotorTimer() {
      if (goldState.timer) clearInterval(goldState.timer);
      goldState.timer = setInterval(goldMotorTick, 5 * 60 * 1000);
    }
    async function refreshGoldMotorNow() {
      const btn = document.getElementById('gm-refresh');
      if (btn) { btn.disabled = true; btn.textContent = 'Refreshing…'; }
      goldState.refreshTries.clear();
      await goldMotorTick();
      if (btn) { btn.disabled = false; btn.textContent = 'Refresh now'; }
      renderGoldPanelList();
    }
