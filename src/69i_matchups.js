    // =========================================================================
    // PLAY-STYLE MATCHUPS AND LIKELY DEFENDERS (v3.10)
    // data/style/nba.json (rebuilt nightly by the repo's GitHub Action from ESPN play-by-play): for every player, how each
    // defense has done this season against players who score the way he does, ranked 1 (toughest) to 30 (softest).
    // data/style/defenders.json (fixed file, NBA matchup tracking 2024-25 and 2025-26): who usually guards which kind of
    // scorer, and how far below or above their usual those scorers finished.
    // Shown on the cards and used to order Best matchups. Never changes a chance, a grade or the tracked list.
    // =========================================================================
    const styleState = { data: null, def: null, at: 0, busy: null };
    const STYLE_MARKETS = ['PTS', 'P+A', 'P+R', 'PRA'];      // only points were tested
    const STYLE_SOFT = 24, STYLE_TOUGH = 7, STYLE_MAX_AGE_DAYS = 6;
    async function styleFetch(file) {
      try { const r = await fetch(`${ledgerSnapBase('./')}data/style/${file}?h=${Math.floor(Date.now() / 3600e3)}`); return r.ok ? await r.json() : null; } catch (e) { return null; }
    }
    function styleLoad() {
      if (styleState.busy) return styleState.busy;
      if (styleState.at && Date.now() - styleState.at < 2 * 3600e3) return Promise.resolve(styleState);
      styleState.busy = (async () => {
        const [d, f] = await Promise.all([styleFetch('nba.json'), styleState.def ? null : styleFetch('defenders.json')]);
        if (d && Array.isArray(d.teams) && d.teams.length === 30 && d.players) styleState.data = d;
        if (f && f.players) styleState.def = { tough: +f.tough, by: new Map(Object.entries(f.players).map(([n, v]) => [normalizePlayerKey(n), v])) };
        styleState.at = d || f ? Date.now() : Date.now() - 2 * 3600e3 + 10 * 60e3;   // nothing came back: try again in ten minutes
        styleState.busy = null;
        return styleState;
      })();
      return styleState.busy;
    }
    // { rank, usual, sim: [[name, points, usual, date]] } or null. Old data (the nightly job stopped) is not shown.
    function styleFor(athleteId, opp) {
      const d = styleState.data, p = d?.players?.[String(athleteId || '')], i = d ? d.teams.indexOf(opp) : -1;
      if (!p || i < 0 || !isNum(p.r?.[i]) || Date.now() - Date.parse(d.at) > STYLE_MAX_AGE_DAYS * 86400e3) return null;
      return { rank: p.r[i], usual: p.u, sim: p.s?.[opp] || [] };
    }
    function defSlotOf(pos) { const p = String(pos || '').toUpperCase(); return /^(PG|SG|G)/.test(p) ? 0 : /^(PF|SF|F)/.test(p) ? 1 : /^C/.test(p) ? 2 : -1; }
    // The opponents likeliest to spend the most time on him, from who took those assignments the last two seasons.
    function likelyDefenders(q) {
      const def = styleState.def, slot = defSlotOf(q.pos);
      if (!def || slot < 0) return null;
      const out = (id) => /^(Out|Doubtful)/.test(espnRosterState.byAthlete.get(String(id))?.status || '');
      const mine = styleState.data?.players?.[String(q.athleteId)]?.u;
      const ahead = isNum(mine) ? Object.entries(styleState.data.players).filter(([id, p]) => p.t === q.team && p.u > mine && !out(id)).length : 1;
      const k = 1 + slot * 4 + Math.min(ahead, 3), list = [], unknown = [];
      (espnRosterState.byTeam.get(q.opp) || []).forEach(r => {
        if (!r.athleteId || out(r.athleteId) || r.status === 'Out') return;
        const prof = getProfile(r.athleteId, state.slate.dateKey);
        if (!prof || !(prof.ewMin?.avgMin >= 15)) return;
        const v = def.by.get(normalizePlayerKey(r.fullName));
        if (v) list.push({ name: r.fullName, share: v[k], hold: v[0] }); else unknown.push(r.fullName);
      });
      if (list.length < 5) return null;
      list.sort((a, b) => b.share - a.share);
      return { top: list.slice(0, 3), tough: list[0].hold <= def.tough ? list[0] : null, unknown };
    }
    function matchupLinesHtml(ev) {
      if (ev.isSample || !STYLE_MARKETS.includes(ev.market)) return '';
      const s = styleFor(ev.athleteId, ev.opp), d = ev.date === state.todayKey ? likelyDefenders(ev) : null;
      if (!s && !d) return '';
      const last = (n) => escapeHtml(n), cls = s ? (s.rank >= STYLE_SOFT ? 'text-emerald-300' : s.rank <= STYLE_TOUGH ? 'text-rose-300' : 'text-gray-300') : '';
      const word = s ? (s.rank >= STYLE_SOFT ? ', soft' : s.rank <= STYLE_TOUGH ? ', tough' : '') : '';
      return `<div class="match-lines text-[11px] text-gray-400 space-y-1">
        ${s ? `<details class="style-line"><summary class="cursor-pointer"><span class="font-bold ${cls}">${escapeHtml(ev.opp)} vs his play style: ${ordinal(s.rank)} of 30${word}</span></summary>
          <div class="pt-1">${s.sim.length ? `Players most like him, last time they faced ${escapeHtml(ev.opp)}: ${s.sim.map(x => `${last(x[0])} ${x[1]} points (usually ${Math.round(x[2])})`).join(', ')}.` : `No close matches have faced ${escapeHtml(ev.opp)} yet this season.`} 1st is the toughest defense for him, 30th the softest.</div></details>` : ''}
        ${d ? `<div class="def-line" title="From who took these assignments the last two seasons. The first name is the main defender about 4 times in 10.${d.unknown.length ? ` No history for ${escapeHtml(d.unknown.join(', '))}.` : ''}">Likely defenders: ${d.top.map(x => last(x.name)).join(', ')}</div>` : ''}
        ${d?.tough ? `<div class="tough-def font-bold text-rose-300">Tough defender: ${last(d.tough.name)}. Scorers usually finish below their average against him.</div>` : ''}
      </div>`;
    }
