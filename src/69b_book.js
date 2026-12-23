    // =========================================================================
    // 12F. BOOK LINES (v3.3) — DraftKings player props from ESPN's public odds feed
    // =========================================================================
    // ESPN's core API (the same no-key ESPN servers the rest of the site uses) carries DraftKings' player
    // props for every game: main lines with both prices (points, rebounds, assists, threes, PRA, P+R, P+A,
    // R+A), their opening line and prices, and the milestone ladders (10+, 15+ … with one price each).
    // In each Over/Under pair the Over comes first: checked on real games, where the first price matches
    // DraftKings' own milestone price for the next whole number exactly.
    // Today's board scans at these real lines (both sides); the history replay can't (no past lines), so
    // rebuilt days keep the model's typical line. Nothing here needs a key.
    const BOOK_SRC = 'DK';
    const BOOK_TYPES = { 'Total Points': 'PTS', 'Total Rebounds': 'REB', 'Total Assists': 'AST', 'Total 3-Point Field Goals': '3PM',
      'Total Points and Rebounds': 'P+R', 'Total Points and Assists': 'P+A', 'Total Assists and Rebounds': 'R+A', 'Total Points, Rebounds, and Assists': 'PRA' };
    const BOOK_MILESTONES = { 'Points Milestones': 'PTS', 'Rebounds Milestones': 'REB', 'Assists Milestones': 'AST',
      '3-Point Field Goals Milestones': '3PM', 'Steals Milestones': 'STL', 'Blocks Milestones': 'BLK' };
    const BOOK_PICK_MARKETS = ['PTS', 'REB', 'AST', '3PM', 'PRA', 'P+R', 'P+A', 'R+A'];
    // How much the model's own (lean-removed) opinion moves the book's chance, on the log-odds scale. It was a guess of 0.35
    // until v3.6.1, when 3,449 real DraftKings lines (39 games, Dec 17-21, model as of each morning) were priced and graded:
    // the best-fitting weight was 0.03 +/- 0.14, and 0.35 scored worse than the book's price alone (tools/realline_study.js).
    const BOOK_MODEL_WEIGHT = 0.1;
    const logitP = (p) => { const q = clamp(p, 1e-4, 1 - 1e-4); return Math.log(q / (1 - q)); };
    const sigmoidP = (x) => 1 / (1 + Math.exp(-x));
    function bookNoVigOver(b) { const io = 1 / b.over.dec, iu = 1 / b.under.dec; return io / (io + iu); }
    function marketCheckOn() { return state.settings.marketCheck !== 'off'; }
    // Engine hook: { win, market, model, lean } for a prop priced at a DraftKings line, else null.
    // The book's price only speaks for the line it was posted at: an alt line, or another stat, is the model's own chance (v3.6.1).
    function bookMarketBlend(prop, side, winModel, push, line = +prop.line) {
      if (+line !== +prop.line) return null;
      if (!marketCheckOn() || prop.bookSrc !== BOOK_SRC || !isNum(prop.bookMkt) || prop.noMarket) return null;
      const dec = Math.max(1e-6, 1 - (push || 0));
      const pOverModel = side === 'Over' ? winModel / dec : 1 - winModel / dec;
      const lean = logitP(pOverModel) - logitP(prop.bookMkt) - (isNum(prop.bookTilt) ? prop.bookTilt : 0);
      const pOver = sigmoidP(logitP(prop.bookMkt) + BOOK_MODEL_WEIGHT * lean);
      const p = side === 'Over' ? pOver : 1 - pOver;
      return { win: clamp(p * dec, 0.02, 0.97), market: side === 'Over' ? prop.bookMkt : 1 - prop.bookMkt, model: winModel / dec, lean: side === 'Over' ? lean : -lean };
    }
    // The model's overall lean against DraftKings tonight, per stat: median of logit(model Over) − logit(book Over) over every posted line.
    function bookComputeTilt(players, games, dateKey) {
      const by = {}, all = [];
      players.forEach(p => {
        const g = games.find(x => [x.away, x.home].includes(p.team));
        if (!g || !bookHasEvent(g.eventId)) return;
        const profile = getProfile(p.athleteId, dateKey);
        if (!profile || profile.n < 5) return;
        BOOK_PICK_MARKETS.forEach(m => {
          const b = bookLineFor(g.eventId, p.athleteId, m);
          if (!b) return;
          const ev = evaluateQuantProp({ id: `tilt_${p.athleteId}_${m}`, player: p.fullName, athleteId: p.athleteId, team: p.team, opp: g.away === p.team ? g.home : g.away,
            gameId: g.id, eventId: g.eventId, tipISO: g.tipISO, date: dateKey, market: m, side: 'Over', line: b.line, mult: b.over.dec, newsAdj: 0, l7: {}, pos: p.pos, status: 'Active', gradeByChance: true, noMarket: true });
          if (!ev.dist || !isNum(ev.hitProb)) return;
          const d = logitP(ev.hitProb / Math.max(1e-6, 1 - (ev.pushProb || 0))) - logitP(bookNoVigOver(b));
          (by[m] || (by[m] = [])).push(d); all.push(d);
        });
      });
      const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
      const pooled = med(all);
      const out = { _all: pooled, _n: all.length };
      BOOK_PICK_MARKETS.forEach(m => { const a = by[m] || []; out[m] = a.length >= 10 ? med(a) : pooled; });
      bookState.tilt = out;
      return out;
    }
    const BOOK_REFRESH_MS = 10 * 60 * 1000;
    const BOOK_RETRY_MS = 2 * 60 * 1000;     // props not posted yet: look again sooner
    const ESPN_CORE_NBA = 'https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba';
    const bookState = { byEvent: new Map(), loading: null, lastRun: 0, timer: null, rev: 0 };

    function bookOn() { return state.settings.bookLines !== 'off'; }
    function bookAmToDec(a) {
      if (/^\s*even\s*$/i.test(String(a ?? ''))) return 2;   // "EVEN" = +100 (v3.5)
      const n = Number(String(a ?? '').replace(/^\+/, ''));
      if (!Number.isFinite(n) || Math.abs(n) < 100) return null;
      return +(n > 0 ? 1 + n / 100 : 1 + 100 / -n).toFixed(4);
    }
    function bookAmText(a) { const n = Number(String(a ?? '').replace(/^\+/, '')); return Number.isFinite(n) ? (n > 0 ? `+${n}` : `${n}`) : ''; }
    function bookAthleteId(item) { const m = String(item?.athlete?.$ref || '').match(/athletes\/(\d+)/); return m ? m[1] : null; }
    function bookSideOf(item) {
      const am = item?.odds?.american;
      return am ? { am: bookAmText(am.value), dec: bookAmToDec(am.value), openAm: bookAmText(am.open), openDec: bookAmToDec(am.open) } : null;
    }
    // items (ESPN order) -> { lines: Map('aid|market' -> { line, openLine, over, under }), miles: Map('aid|market' -> Map(k -> side)) }
    function parseBookProps(items) {
      const lines = new Map(), miles = new Map();
      const list = Array.isArray(items) ? items : [];
      for (let i = 0; i < list.length; i++) {
        const a = list[i], name = a?.type?.name, aid = bookAthleteId(a), line = +a?.current?.target?.value;
        if (!aid || !Number.isFinite(line)) continue;
        const mm = BOOK_MILESTONES[name];
        if (mm) {
          const side = bookSideOf(a);
          if (!side?.dec) continue;
          const key = `${aid}|${mm}`;
          if (!miles.has(key)) miles.set(key, new Map());
          miles.get(key).set(Math.round(line), side);
          continue;
        }
        const m = BOOK_TYPES[name];
        if (!m) continue;
        const b = list[i + 1];
        if (!b || b.type?.name !== name || bookAthleteId(b) !== aid || +b?.current?.target?.value !== line) continue;   // need the pair
        i++;
        const over = bookSideOf(a), under = bookSideOf(b);
        if (!over?.dec || !under?.dec) continue;
        const openLine = +a?.open?.target?.value;
        lines.set(`${aid}|${m}`, { line, openLine: Number.isFinite(openLine) ? openLine : line, over, under });
      }
      return { lines, miles };
    }
    async function fetchBookEvent(eventId) {
      const odds = await fetchJsonWithRetry(`${ESPN_CORE_NBA}/events/${eventId}/competitions/${eventId}/odds`, 2, 600, 10000);
      if (!odds) return null;   // network trouble: try again next time
      const items = odds.items || [];
      const prov = items.find(i => i?.propBets?.$ref && /draft\s*kings/i.test(i?.provider?.name || '')) || items.find(i => i?.propBets?.$ref);
      if (!prov) return { at: Date.now(), ok: false, lines: new Map(), miles: new Map(), provider: '' };
      const ref = String(prov.propBets.$ref).replace(/^http:/, 'https:');
      const sep = ref.includes('?') ? '&' : '?';
      const first = await fetchJsonWithRetry(`${ref}${sep}limit=1000`, 2, 600, 15000);
      if (!first) return null;   // network trouble: keep what we had
      let all = first.items || [];
      const pages = Math.min(6, +first.pageCount || 1);
      for (let p = 2; p <= pages; p++) {
        const more = await fetchJsonWithRetry(`${ref}${sep}limit=1000&page=${p}`, 2, 600, 15000);
        if (more?.items) all = all.concat(more.items);
      }
      const parsed = parseBookProps(all);
      return { at: Date.now(), ok: parsed.lines.size > 0 || parsed.miles.size > 0, provider: prov.provider?.name || 'DraftKings', ...parsed };
    }
    function bookSig(rec) { return rec ? [...rec.lines.entries()].map(([k, v]) => `${k}:${v.line}:${v.over.am}:${v.under.am}`).sort().join(',') : ''; }
    // Fetch (or re-fetch when stale) the props for today's games that haven't tipped. Returns true when any line or price moved.
    async function refreshBookLines({ force = false } = {}) {
      if (!bookOn() || state.slate.source !== 'espn') return false;
      if (bookState.loading) return bookState.loading;
      const games = getSlateGames().filter(g => g.state === 'pre' && g.eventId);
      const due = games.filter(g => { const r = bookState.byEvent.get(String(g.eventId)); return force || !r || Date.now() - r.at > (r.ok ? BOOK_REFRESH_MS : BOOK_RETRY_MS); });
      if (!due.length) return false;
      bookState.loading = (async () => {
        let changed = false;
        await mapLimit(due, 3, async (g) => {
          try {
            const rec = await fetchBookEvent(g.eventId);
            if (!rec) return;
            const old = bookState.byEvent.get(String(g.eventId));
            if (bookSig(old) !== bookSig(rec)) changed = true;
            bookState.byEvent.set(String(g.eventId), rec);
          } catch (e) { console.warn('Book lines:', e); }
        });
        bookState.lastRun = Date.now();
        if (changed) bookState.rev++;
        return changed;
      })();
      try { return await bookState.loading; } finally { bookState.loading = null; }
    }
    function bookHasEvent(eventId) { const r = bookState.byEvent.get(String(eventId)); return !!(r && r.ok && r.lines.size); }
    function bookLineFor(eventId, athleteId, market) {
      const r = bookState.byEvent.get(String(eventId));
      return r ? r.lines.get(`${athleteId}|${market}`) || null : null;
    }
    // The DraftKings price of "k or more" (a milestone), or null.
    function bookMilestoneFor(eventId, athleteId, market, k) {
      const r = bookState.byEvent.get(String(eventId));
      return r ? r.miles.get(`${athleteId}|${market}`)?.get(Math.round(k)) || null : null;
    }
    function bookStatusText() {
      if (!bookOn()) return 'Book lines off: the board uses the model\'s typical line.';
      const recs = getSlateGames().filter(g => g.state === 'pre').map(g => bookState.byEvent.get(String(g.eventId))).filter(Boolean);
      if (!recs.length) return bookState.loading ? 'Loading DraftKings lines…' : 'DraftKings lines not loaded yet.';
      const ok = recs.filter(r => r.ok), n = ok.reduce((s, r) => s + r.lines.size, 0);
      const t = Math.max(...recs.map(r => r.at));
      return ok.length ? `DraftKings lines for ${ok.length} game${ok.length === 1 ? '' : 's'} (${n} player lines), checked ${new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
        : 'DraftKings hasn\'t posted player props for tonight\'s games yet; the board uses the model\'s typical line until it does.';
    }

    // ---- Today's scan at the real lines: both sides of every posted line, the better side per stat, two stats per player.
    // Ranked by the chance of hitting (default) or by edge over the price (Settings: "Rank today's picks by").
    function bookRankMode() { return state.settings.rankBy === 'edge' ? 'edge' : 'chance'; }
    function bookScore(ev) {
      const reds = bookHardFlags(ev.flags);   // pace, elite defense, foul trouble are already in the book's price (v3.6.1)
      if (bookRankMode() === 'edge') return (isNum(ev.evPct) ? ev.evPct : -99) - 4 * reds;
      return 100 * ev.hitProb / Math.max(1e-6, 1 - (ev.pushProb || 0)) - 4 * reds;
    }
    // v3.6.1: a real DraftKings line always ranks ahead of a line the model made up (a typical line is easier by construction).
    function candidateOrder(a, b) { return (b.book ? 1 : 0) - (a.book ? 1 : 0) || b.score - a.score; }
    function bookRowsForPlayer(p, g, dateKey) { return bookRowsAll(p, g, dateKey).slice(0, 2); }
    function bookRowsAll(p, g, dateKey) {
      const opp = g.away === p.team ? g.home : g.away;
      const profile = getProfile(p.athleteId, dateKey);
      if (!profile || profile.n < 5 || profile.ewMin.avgMin < 15) return [];
      const rows = [];
      BOOK_PICK_MARKETS.forEach(m => {
        const b = bookLineFor(g.eventId, p.athleteId, m);
        if (!b) return;
        let best = null;
        const evs = {};
        ['Over', 'Under'].forEach(side => {
          const s = side === 'Over' ? b.over : b.under;
          const pseudo = { id: `cand_${p.athleteId}_${m}`, player: p.fullName, athleteId: p.athleteId, team: p.team, opp, gameId: g.id, eventId: g.eventId, tipISO: g.tipISO,
            date: dateKey, market: m, side, line: b.line, mult: s.dec, newsAdj: 0, l7: {}, pos: p.pos,
            status: !p.status || p.status === 'Active' || p.status === 'Probable' ? 'Active' : (p.injuryNote || p.status),
            gradeByChance: true, bookSrc: BOOK_SRC, bookAm: s.am, bookOpenLine: b.openLine, bookOpenAm: s.openAm, bookOpenMult: s.openDec,
            bookMkt: +bookNoVigOver(b).toFixed(4), bookTilt: +((bookState.tilt || {})[m] ?? 0).toFixed(4) };
          const ev = evaluateQuantProp(pseudo);
          if (!ev.dist || !isNum(ev.hitProb)) return;
          evs[side] = ev;
          if (side === 'Under' && bookOversOnly()) return;   // v3.5: picks are Overs only (the Under is still priced for the record)
          const row = { ev, ref: b.line, score: bookScore(ev), pseudo, dataThrough: profile.lastDateKey, book: true };
          if (!best || row.score > best.score) best = row;
        });
        if (best) rows.push(best);
        if (evs.Over && evs.Under && typeof ledgerScanNba === 'function') ledgerSafe(() => ledgerScanNba(p, g, dateKey, m, b, evs, profile));   // forward ledger (v3.4.1)
      });
      return rows.sort((a, b) => b.score - a.score);
    }
    // v3.5: auto picks are Overs only unless switched back ("show Unders too" on the board).
    function bookOversOnly() { return state.settings.pickSides !== 'both'; }
    function setPickSides(mode) {
      state.settings.pickSides = mode === 'both' ? 'both' : 'over';
      Persist.schedule();
      Promise.resolve(buildCandidates({ force: true })).catch(e => console.warn('Rescan:', e));
    }
    // A player row without its DraftKings line, for pricing him at other lines or stats (Daily Ladder).
    function bookStrip(p) {
      const { bookSrc, bookAm, bookOpenLine, bookOpenAm, bookOpenMult, bookMkt, bookTilt, gradeByChance, ...rest } = p;
      return rest;
    }
    function setRankBy(mode) {
      state.settings.rankBy = mode === 'edge' ? 'edge' : 'chance';
      Persist.schedule();
      Promise.resolve(refreshBookLines({ force: true })).catch(() => {}).then(() => buildCandidates({ force: true })).catch(e => console.warn('Rescan:', e));
    }
    function setMarketCheck(mode) {
      state.settings.marketCheck = mode === 'off' ? 'off' : 'auto';
      Persist.schedule();
      Promise.resolve(buildCandidates({ force: true })).catch(e => console.warn('Rescan:', e));
    }
    function setBookLines(mode) {
      state.settings.bookLines = mode === 'off' ? 'off' : 'auto';
      Persist.schedule();
      Promise.resolve(refreshBookLines({ force: true })).catch(() => {}).then(() => buildCandidates({ force: true })).catch(e => console.warn('Rescan:', e));
    }
    // Re-check the lines every 10 minutes while the page is open and a game hasn't tipped; rescan when anything moved.
    function startBookTimer() {
      if (bookState.timer) return;
      bookState.timer = setInterval(async () => {
        if (typeof document !== 'undefined' && document.hidden) return;
        if (!bookOn() || !getSlateGames().some(g => g.state === 'pre')) return;
        try { if (await refreshBookLines()) await buildCandidates({ force: true }); } catch (e) { console.warn('Book refresh:', e); }
      }, BOOK_RETRY_MS);
    }
    // Card chip: the book's price and how the line moved since it opened.
    function bookChipHtml(ev) {
      if (ev.bookSrc !== BOOK_SRC) return '';
      const moved = isNum(ev.bookOpenLine) && ev.bookOpenLine !== ev.line ? `opened ${ev.bookOpenLine}` : (ev.bookOpenAm && ev.bookOpenAm !== ev.bookAm ? `opened ${ev.bookOpenAm}` : '');
      const mc = ev.marketCheck ? `<span class="text-[10px] font-mono text-gray-500" title="Book ${fmtPct(ev.marketCheck.market, 0)} (no-vig) · model alone ${fmtPct(ev.marketCheck.model, 0)}; the chance shown is the book's, moved by the model's lean on this prop">book ${fmtPct(ev.marketCheck.market, 0)} · model ${fmtPct(ev.marketCheck.model, 0)}</span>` : '';
      return `<span class="text-[11px] font-mono font-bold text-emerald-300" title="DraftKings line and price (via ESPN)">DK ${escapeHtml(ev.bookAm || '')}</span>${moved ? `<span class="text-[10px] font-mono text-gray-500">${escapeHtml(moved)}</span>` : ''}${mc}`;
    }
