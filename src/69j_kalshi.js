    // =========================================================================
    // KALSHI'S PRICE AND THE NOVIG CHECK (v3.11)
    // now.json on the repo's kalshi-live branch (scripts/kalshi_live.mjs, every 5-15 minutes before games) holds Kalshi's
    // bid and ask for "k or more". Over a full season Kalshi's middle price was the best estimate of a prop's real chance
    // (Project doc "beating_the_book_research", Dec 24), so it is the yardstick here: an Over is worth taking on Novig only
    // when Novig sells it at least 2 cents under that. Novig has no open price feed, so its price is typed in.
    // Kalshi sells points in steps of five (15+, 20+, 25+) and most rebounds and assists in twos. A line in between is estimated
    // from the strikes on either side (straight line on the log-odds scale) and needs a 3-cent cushion. Checked on this season's
    // 3,179 in-between points lines: estimated 48.9%, hit 49.1%, log loss 0.6904 against DraftKings' 0.6910.
    // Shown and logged on paper only. Never changes a chance, a grade or the tracked list.
    // =========================================================================
    const KAL_URL = 'https://raw.githubusercontent.com/mekwestic-arch/ironclad-quant/kalshi-live/now.json';
    const KAL_MARKETS = ['PTS', 'REB', 'AST', '3PM', 'PRA'], KAL_MARGIN = 2, KAL_EST_MARGIN = 3, KAL_STEP = { PTS: 5, PRA: 5, REB: 2, AST: 2 }, KAL_MAX_SPREAD = 6, KAL_OLD_MIN = 35, KAL_EVERY_MS = 150e3;
    const KAL_MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const kalState = { doc: null, busy: false, timer: null, typed: {}, msg: {} };
    const NOVIG_ENOUGH = 100;

    function kalName(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.'’`]/g, '').replace(/-/g, ' ').replace(/\s+(jr|sr|ii|iii|iv|v)$/, '').replace(/\s+/g, ' ').trim(); }
    function kalCode(g) {
      const t = Date.parse(g?.tipISO || ''); if (!Number.isFinite(t)) return '';
      const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t)).split('-');
      return `${d[0].slice(2)}${KAL_MON[+d[1] - 1]}${d[2]}${g.away}${g.home}`;
    }
    async function kalLoad() {
      if (kalState.busy) return false;
      kalState.busy = true;
      try {
        const r = await fetch(`${KAL_URL}?t=${Math.floor(Date.now() / 60e3)}`, { cache: 'no-store' });
        const d = r.ok ? await r.json() : null;
        if (!d || !d.games || !d.at || (kalState.doc && kalState.doc.at === d.at)) return false;
        kalState.doc = d;
        return true;
      } catch (e) { return false; } finally { kalState.busy = false; }
    }
    function kalAge() { const t = Date.parse(kalState.doc?.at || ''); return Number.isFinite(t) ? Math.max(0, Math.round((Date.now() - t) / 60e3)) : null; }
    // Kalshi's price for this exact line and side, in cents: { bid, ask, mid, max } or the nearest lines it does have.
    function kalQuote(ev) {
      if (!KAL_MARKETS.includes(ev.market) || !isNum(+ev.line) || +ev.line % 1 !== 0.5) return null;
      const g = findSlateGameById(ev.gameId), age = kalAge(), rows = g && kalState.doc?.games?.[kalCode(g)]?.q?.[`${kalName(ev.player)}|${ev.market}`];
      if (!rows || !rows.length || age === null || age > KAL_OLD_MIN) return null;
      const k = +ev.line + 0.5, r = rows.find(x => x[0] === k), over = ev.side !== 'Under';
      const flip = (x) => (over ? { bid: x[1], ask: x[2] } : { bid: +(100 - x[2]).toFixed(1), ask: +(100 - x[1]).toFixed(1) });
      if (!r) {
        const e = kalEstimate(rows, k, ev.market);
        if (e) { const mid = +(over ? e.mid : 100 - e.mid).toFixed(1); return { exact: true, est: e, bid: mid, ask: mid, mid, loose: false, max: Math.floor(mid - KAL_EST_MARGIN), margin: KAL_EST_MARGIN, age, over }; }
        const near = [rows.filter(x => x[0] < k).pop(), rows.find(x => x[0] > k)].filter(Boolean).map(x => { const q = flip(x); return { k: x[0], mid: (q.bid + q.ask) / 2 }; });
        return { exact: false, near, age, over };
      }
      const q = flip(r), mid = +((q.bid + q.ask) / 2).toFixed(1), loose = q.ask - q.bid > KAL_MAX_SPREAD;
      return { exact: true, ...q, mid, loose, max: Math.floor(mid - KAL_MARGIN), margin: KAL_MARGIN, age, over };
    }
    // Over chance (cents) at k from the nearest strikes on both sides, or null when they are too far apart or too loose.
    function kalEstimate(rows, k, market) {
      const a = rows.filter(x => x[0] < k).pop(), b = rows.find(x => x[0] > k), step = KAL_STEP[market] || 0;
      if (!a || !b || b[0] - a[0] > step || a[2] - a[1] > KAL_MAX_SPREAD || b[2] - b[1] > KAL_MAX_SPREAD) return null;
      const m = (x) => (x[1] + x[2]) / 200, w = (k - a[0]) / (b[0] - a[0]);
      return { mid: +(100 * sigmoidP(logitP(m(a)) * (1 - w) + logitP(m(b)) * w)).toFixed(1), from: [[a[0], +(100 * m(a)).toFixed(1)], [b[0], +(100 * m(b)).toFixed(1)]] };
    }
    function centsToAm(c) { return c > 0 && c < 100 ? (c <= 50 ? `+${Math.round((100 - c) / c * 100)}` : `-${Math.round(c / (100 - c) * 100)}`) : ''; }
    // A typed price in cents: 52, 52¢, 0.52, -108 or +120. Null when it can't be a price.
    function novigCents(raw) {
      const s = String(raw ?? '').trim().replace(/\s|¢|\$|c$/gi, '').replace(/^[−–]/, '-');
      if (/^even$/i.test(s)) return 50;
      if (!/^[+-]?\d*\.?\d+$/.test(s)) return null;
      const n = parseFloat(s);
      if (Math.abs(n) >= 100) return +(n > 0 ? 10000 / (n + 100) : -n * 100 / (100 - n)).toFixed(1);
      if (/^[+-]/.test(s)) return null;
      const c = n < 1 ? n * 100 : n;
      return c >= 1 && c <= 99 ? +c.toFixed(1) : null;
    }
    function novigVerdict(c, q) {
      const gap = +(q.mid - c).toFixed(1), n = `${Math.abs(gap)}¢`;
      return gap >= (q.margin || KAL_MARGIN) ? { good: true, gap, txt: `Good price: ${n} under Kalshi.` } : { good: false, gap, txt: gap > 0 ? `Skip: only ${n} under Kalshi.` : gap === 0 ? 'Skip: same price as Kalshi.' : `Skip: ${n} more than Kalshi.` };
    }
    function kalLinesHtml(ev) {
      if (ev.isSample || ev.date !== state.todayKey) return '';
      const p = getAllProps().find(x => x.id === ev.id);
      if (!p || !(Date.parse(readStart(p)) > Date.now())) return '';
      const q = kalQuote(ev);
      if (!q) return '';
      const when = q.age < 2 ? 'just now' : `${q.age} min ago`;
      if (!q.exact) return q.near.length ? `<div class="kal-row text-[11px] text-gray-400">Kalshi doesn't have this line. Closest: ${q.near.map(x => `${q.over ? `${x.k}+` : `under ${x.k}`} at ${Math.round(x.mid)}¢`).join(', ')}.</div>` : '';
      if (q.loose) return `<div class="kal-row text-[11px] text-gray-400">Kalshi's price is too loose to use here (${q.bid}¢ to ${q.ask}¢).</div>`;
      const msg = kalState.msg[ev.id], line = `${ev.side} ${ev.line}`;
      return `<div class="kal-row text-[11px] text-gray-400 space-y-1.5">
        <div>${q.est ? `Kalshi's prices put this at <span class="font-bold text-white">about ${Math.round(q.mid)}%</span> <span class="text-gray-500">(estimated from ${q.est.from.map(x => `${x[0]}+ at ${Math.round(x[1])}¢`).join(' and ')}, ${when})</span>.` : `Kalshi gives this a <span class="font-bold text-white">${Math.round(q.mid)}%</span> chance <span class="text-gray-500">(${when})</span>.`} ${q.max >= 1 ? `On Novig, take it at <span class="kal-max font-bold text-cyan-300">${q.max}¢ (${centsToAm(q.max)}) or cheaper</span>.` : 'Too unlikely to price on Novig.'}</div>
        ${ledger.ready && q.max >= 1 ? `<div class="flex flex-wrap items-center gap-2"><input id="novig-${escapeHtml(ev.id)}" type="text" autocomplete="off" value="${escapeHtml(kalState.typed[ev.id] || '')}" oninput="novigType('${ev.id}', this.value)" onkeydown="if (event.key === 'Enter') novigCheck('${ev.id}')" placeholder="Novig price" aria-label="Novig price for ${escapeHtml(ev.player)} ${escapeHtml(line)}" class="w-28 bg-[#07090F] border border-[#1B253A] rounded-xl px-2.5 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500" />
          <button onclick="novigCheck('${ev.id}')" class="px-2.5 py-1.5 rounded-xl bg-[#07090F] hover:bg-gray-800 border border-[#1B253A] text-[11px] font-semibold text-gray-300 transition">Check</button>${msg ? `<span class="novig-msg font-bold ${msg.good ? 'text-emerald-300' : msg.bad ? 'text-amber-300' : 'text-gray-300'}">${escapeHtml(msg.txt)}</span>` : ''}</div>` : ''}
      </div>`;
    }
    function novigType(id, v) { kalState.typed[id] = v; delete kalState.msg[id]; }
    function novigAll() { return [...ledger.decisions.values()].filter(r => r.kind === 'novig'); }
    // Every price checked is logged, good or not, so the record shows how often Novig really is cheaper.
    function novigCheck(id) {
      const p = getAllProps().find(x => x.id === id);
      if (!p) return;
      const start = readStart(p), ev = evaluateQuantProp(p), q = kalQuote(ev), c = novigCents(kalState.typed[id]);
      if (c === null) { kalState.msg[id] = { bad: true, txt: 'Type a price like 52, -108 or +120.' }; return renderBoard(); }
      if (!q || !q.exact || q.loose) { showToast("Kalshi's price just changed or went stale. Try again in a minute."); return renderBoard(); }
      if (!(Date.parse(start) > Date.now())) { showToast('That game has already started.'); return renderBoard(); }
      const v = novigVerdict(c, q), g = findSlateGameById(p.gameId), eventId = p.eventId || g?.eventId || '', aid = ev.athleteId || p.athleteId || '';
      const base = `${p.date}|${normalizeStr(p.player)}|${p.market}`, prev = novigAll().filter(r => r.features?.base === base && r.side === ev.side && r.line === +ev.line), last = prev[prev.length - 1];
      kalState.msg[id] = v;
      if (!last || last.features.novig !== c || last.features.kalshi !== q.mid) {
        ledgerSafe(() => ledgerDecide({
          kind: 'novig', ref: `${base}|${novigAll().filter(r => r.features?.base === base).length + 1}`, date: p.date, eventId, start, athleteId: aid, player: p.player, team: p.team, opp: p.opp, market: p.market, side: ev.side, line: ev.line,
          takenAm: null, takenDec: 100 / c, book: ledgerNbaBook(eventId, aid, p.market), modelProb: q.mid / 100,
          features: { base, novig: c, kalshi: q.mid, kBid: q.bid, kAsk: q.ask, kAge: q.age, est: !!q.est, gap: v.gap, good: v.good, autoRank: p.autoRank || null }, dataThrough: ledgerNbaThrough(ev), modelVersion: MODEL_VERSION
        }));
        if (!ledger.db) showToast('This browser blocks storage, so checks are lost when you close the page.');
      }
      renderBoard(); renderNovig();
    }
    // Kalshi's last price before tip, from the research log on the site (points, rebounds, assists and threes only).
    async function novigClose(r) {
      try {
        const res = await fetch(`${ledgerSnapBase('./')}data/kalshi/nba/${r.date}/${r.eventId}.json`); if (!res.ok) return null;
        const d = await res.json(), t = Date.parse(r.start), k = r.line + 0.5, pre = `${r.athleteId}|${r.market}|`;
        const at = Object.entries(d.pairs || {}).filter(([key]) => key.startsWith(pre)).map(([key, h]) => { const x = h.filter(y => Date.parse(y[0]) < t).pop(); return x && x[1] != null ? [+key.slice(pre.length), x[1] * 100, x[2] * 100] : null; }).filter(Boolean).sort((a, b) => a[0] - b[0]);
        const x = at.find(y => y[0] === k), mid = x ? (x[1] + x[2]) / 2 : kalEstimate(at, k, r.market)?.mid;
        if (!isNum(mid)) return null;
        return +(r.side === 'Under' ? 100 - mid : mid).toFixed(1);
      } catch (e) { return null; }
    }
    // One row per prop: the first check says how often Novig is cheaper, the first good check is the paper bet.
    function novigStats(all) {
      const by = new Map(); [...all].sort((a, b) => a.decidedAt.localeCompare(b.decidedAt)).forEach(r => { const k = `${r.features.base}|${r.side}|${r.line}`; if (!by.has(k)) by.set(k, []); by.get(k).push(r); });
      const s = { props: by.size, firstGood: 0, gap: 0, bets: [], w: 0, l: 0, wait: 0, paid: 0, units: 0, cn: 0, beat: 0, clv: 0 };
      by.forEach(list => {
        s.gap += list[0].features.gap; if (list[0].features.good) s.firstGood++;
        const b = list.find(r => r.features.good); if (!b) return;
        s.bets.push(b);
        if (isNum(b.features.closeMid)) { s.cn++; s.clv += b.features.closeMid - b.features.novig; if (b.features.closeMid > b.features.novig) s.beat++; }
        const g = b.grade?.result;
        if (!g) { s.wait++; return; }
        if (g !== 'win' && g !== 'loss') return;
        s.paid += b.features.novig; if (g === 'win') { s.w++; s.units += 100 / b.features.novig - 1; } else { s.l++; s.units -= 1; }
      });
      if (s.props) s.gap /= s.props;
      return s;
    }
    function renderNovig() {
      const el = document.getElementById('novig-checks');
      if (!el) return;
      const s = novigStats(novigAll()), n = s.w + s.l;
      if (!s.props) { el.innerHTML = '<p class="text-xs text-gray-400">Nothing yet. On a card with a Kalshi price, type what Novig is asking for the same line and tap <strong>Check</strong>. Check the bad ones too, so this shows how often Novig is really cheaper.</p>'; return; }
      const tile = (k, v, t) => `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3"><div class="text-[10px] text-gray-500">${k}</div><div class="text-sm font-bold text-white">${v}</div><div class="text-[10px] text-gray-500">${t}</div></div>`;
      const res = (r) => (!r.grade ? 'waiting' : r.grade.result === 'win' ? `won with ${r.grade.actual}` : r.grade.result === 'loss' ? `lost with ${r.grade.actual}` : 'did not play');
      el.innerHTML = `<div class="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
          ${tile('Props checked', s.props, `${s.firstGood} at a good price (${fmtPct(s.firstGood / s.props, 0)})`)}
          ${tile('Novig against Kalshi', `${s.gap >= 0 ? `${s.gap.toFixed(1)}¢ cheaper` : `${Math.abs(s.gap).toFixed(1)}¢ dearer`}`, 'average, first check')}
          ${tile('Good prices, on paper', n ? `${s.w}-${s.l}` : '—', n ? `${fmtPct(s.w / n, 0)} hit, ${fmtPct(s.paid / n / 100, 0)} needed, ${fmtSigned(s.units, 1, '')} units` : `${s.wait} waiting`)}
          ${tile("Against Kalshi's last price", s.cn ? `${s.beat} of ${s.cn} beat it` : '—', s.cn ? `${fmtSigned(s.clv / s.cn, 1, '¢')} on average` : 'filled in after games')}
        </div>
        <p class="text-xs text-gray-400 mt-2">${n < NOVIG_ENOUGH ? `${NOVIG_ENOUGH - n} more graded good prices before the record says much. Beating Kalshi's last price is the earlier sign.` : 'Enough to judge: the hit rate should be above what was needed, and most should beat Kalshi\'s last price.'}</p>
        ${s.bets.length ? `<details class="mt-1"><summary class="cursor-pointer text-xs font-semibold text-cyan-400">Show each good price</summary><div class="pt-1 space-y-1">${[...s.bets].reverse().slice(0, 60).map(r => `<div class="text-xs text-gray-400">${escapeHtml(formatDateKey(r.date, { month: 'short', day: 'numeric' }))}: <span class="text-gray-200 font-semibold">${escapeHtml(r.player)} ${escapeHtml(fmtLine(r.side, r.line, r.market))}</span> at ${r.features.novig}¢ (Kalshi ${r.features.kalshi}¢), ${res(r)}</div>`).join('')}</div></details>` : ''}`;
    }
    function kalBoot() {
      renderNovig();
      const tick = async () => { if (typeof document !== 'undefined' && document.hidden) return; if (!getSlateGames().some(g => g.state === 'pre')) return; if (await kalLoad()) renderBoard(); };
      kalLoad().then(ok => { if (ok) renderBoard(); });
      if (!kalState.timer) kalState.timer = setInterval(tick, KAL_EVERY_MS);
    }
