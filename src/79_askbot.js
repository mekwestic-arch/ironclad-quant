    // =========================================================================
    // ASK THE HISTORY — a chat box in Player Prop History that answers
    // questions about the tracked picks and daily ladders. Runs entirely in
    // the browser: no API key, no network. It reads the question for players,
    // teams, stats, grades, ranks and dates, works out what is being asked
    // (record, list, best/worst, compare, streak, misses, trend, calibration,
    // ladder) and answers from the saved picks with real numbers.
    // The engine (askParse / askAnswer) is pure so it can be unit-tested.
    // =========================================================================
    const ASK_TEAMS = {
      ATL: ['hawks', 'atlanta'], BOS: ['celtics', 'boston', 'celts'], BKN: ['nets', 'brooklyn'], CHA: ['hornets', 'charlotte'],
      CHI: ['bulls', 'chicago'], CLE: ['cavaliers', 'cavs', 'cleveland'], DAL: ['mavericks', 'mavs', 'dallas'], DEN: ['nuggets', 'denver'],
      DET: ['pistons', 'detroit'], GSW: ['warriors', 'golden state', 'dubs'], HOU: ['rockets', 'houston'], IND: ['pacers', 'indiana'],
      LAC: ['clippers', 'clips'], LAL: ['lakers'], MEM: ['grizzlies', 'grizz', 'memphis'], MIA: ['heat', 'miami'], MIL: ['bucks', 'milwaukee'],
      MIN: ['timberwolves', 't-wolves', 'twolves', 'wolves', 'minnesota'], NOP: ['pelicans', 'pels', 'new orleans'], NYK: ['knicks', 'new york'],
      OKC: ['thunder', 'oklahoma city', 'oklahoma'], ORL: ['magic', 'orlando'], PHI: ['76ers', 'sixers', 'philadelphia', 'philly'],
      PHX: ['suns', 'phoenix'], POR: ['trail blazers', 'blazers', 'portland'], SAC: ['kings', 'sacramento'], SAS: ['spurs', 'san antonio'],
      TOR: ['raptors', 'toronto', 'raps'], UTA: ['jazz', 'utah'], WAS: ['wizards', 'washington', 'wiz']
    };
    const ASK_MARKET_RX = [
      ['PRA', /(^|[^a-z0-9])(pra|p\s*\+\s*r\s*\+\s*a|pts\s*\+\s*reb\s*\+\s*ast|points?,?\s*(?:\+|&|and)?\s*rebounds?,?\s*(?:\+|&|and)\s*assists?)(?=[^a-z0-9]|$)/],
      ['P+R', /(^|[^a-z0-9])(p\s*\+\s*r|pr|pts\s*\+\s*reb|points?\s*(?:\+|&|and)\s*(?:rebounds?|boards))(?=[^a-z0-9]|$)/],
      ['P+A', /(^|[^a-z0-9])(p\s*\+\s*a|pa|pts\s*\+\s*ast|points?\s*(?:\+|&|and)\s*assists?)(?=[^a-z0-9]|$)/],
      ['R+A', /(^|[^a-z0-9])(r\s*\+\s*a|ra|reb\s*\+\s*ast|rebounds?\s*(?:\+|&|and)\s*assists?)(?=[^a-z0-9]|$)/],
      ['S+B', /(^|[^a-z0-9])(s\s*\+\s*b|stocks|stl\s*\+\s*blk|steals?\s*(?:\+|&|and)\s*blocks?)(?=[^a-z0-9]|$)/],
      ['3PM', /(^|[^a-z0-9])(3pm|3pts?|3s|threes?|three[- ]?point(?:ers?)?|3[- ]?point(?:ers?)?|triples?)(?=[^a-z0-9]|$)/],
      ['PTS', /(^|[^a-z0-9])(pts|points?|scoring)(?=[^a-z0-9]|$)/],
      ['REB', /(^|[^a-z0-9])(reb|rebs|rebounds?|rebounding|boards)(?=[^a-z0-9]|$)/],
      ['AST', /(^|[^a-z0-9])(ast|asts|assists?|dimes)(?=[^a-z0-9]|$)/],
      ['STL', /(^|[^a-z0-9])(stl|steals?)(?=[^a-z0-9]|$)/],
      ['BLK', /(^|[^a-z0-9])(blk|blocks?)(?=[^a-z0-9]|$)/]
    ];
    const ASK_MONTHS = { jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12 };
    const ASK_MONTH_RX = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
    const ASK_NUMWORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, couple: 2, 'couple of': 2, few: 3, several: 5 };
    const ASK_WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    // Last names that are also everyday words: only matched with the first name, or capitalized
    const ASK_COMMON = new Set(['will', 'may', 'love', 'young', 'green', 'white', 'brown', 'black', 'holiday', 'king', 'price', 'rose', 'wood', 'hill', 'house', 'bell', 'banks', 'grant', 'hunter', 'miles', 'early', 'little', 'strong', 'wells', 'reed', 'ball', 'page', 'day', 'cash', 'power', 'case', 'field', 'smart', 'post', 'wise', 'sharp', 'hart', 'mann', 'lively', 'best', 'over', 'under', 'top', 'show', 'hit', 'miss', 'model', 'line', 'today', 'points', 'jordan', 'mark', 'law', 'jay', 'luke', 'christian', 'sweet', 'bates', 'drew', 'precious', 'fears', 'queen', 'bones', 'rich', 'nance', 'hood', 'head', 'battle', 'temple', 'council', 'freeman']);
    const ASK_NICKNAMES = { giannis: 'giannis antetokounmpo', 'the greek freak': 'giannis antetokounmpo', wemby: 'victor wembanyama', sga: 'shai gilgeous-alexander', shai: 'shai gilgeous-alexander', kat: 'karl-anthony towns', lebron: 'lebron james', bron: 'lebron james', steph: 'stephen curry', joker: 'nikola jokic', luka: 'luka doncic', ant: 'anthony edwards', 'ant-man': 'anthony edwards', dame: 'damian lillard', kd: 'kevin durant', 'book': 'devin booker', trae: 'trae young', ja: 'ja morant', zion: 'zion williamson', jjj: 'jaren jackson', cade: 'cade cunningham', paolo: 'paolo banchero', 'chet': 'chet holmgren', 'bam': 'bam adebayo', 'jimmy buckets': 'jimmy butler', 'spida': 'donovan mitchell', 'kawhi': 'kawhi leonard', 'domas': 'domantas sabonis', 'lamelo': 'lamelo ball', 'melo': 'lamelo ball', 'wemb': 'victor wembanyama' };
    const ASK_VOCAB = new Set(['points', 'assists', 'rebounds', 'record', 'yesterday', 'players', 'player', 'markets', 'market', 'streak', 'streaks', 'misses', 'season', 'today', 'model', 'picks', 'hottest', 'coldest', 'better', 'worse', 'against', 'versus', 'compare', 'accurate', 'accuracy', 'tonight', 'ladder', 'ladders', 'rebuilt', 'pending', 'graded', 'grades', 'trend', 'weekly', 'daily', 'month', 'months', 'weeks', 'which', 'whats', 'where', 'there', 'their', 'about', 'should', 'would', 'could', 'teams', 'opponents', 'average', 'overall', 'lately', 'recent', 'recently', 'missed', 'biggest', 'worst', 'highest', 'lowest', 'trust', 'performing', 'perform', 'doing', 'going', 'tracked', 'calibrated', 'confident', 'expected', 'expect', 'saying', 'listed', 'list', 'props', 'stats', 'hitting', 'cashed', 'smashed', 'close', 'calls', 'beats', 'since', 'until', 'before', 'after', 'first', 'last', 'times', 'often', 'games', 'nights', 'night', 'hidden', 'ranks', 'ranked', 'board', 'auto', 'gold', 'motor', 'flags', 'flagged', 'lines', 'line', 'overs', 'unders', 'voids', 'void', 'hits', 'rates', 'rate', 'percent', 'number']);

    // ---------------------------------------------------------------- helpers
    function askLev(a, b, max) {
      if (Math.abs(a.length - b.length) > max) return max + 1;
      let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
      for (let i = 1; i <= a.length; i++) {
        const cur = [i];
        let rowMin = i;
        for (let j = 1; j <= b.length; j++) {
          cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
          rowMin = Math.min(rowMin, cur[j]);
        }
        if (rowMin > max) return max + 1;
        prev = cur;
      }
      return prev[b.length];
    }
    const askEsc = (s) => escapeHtml(s);
    const askB = (s) => `<span class="text-white font-semibold">${askEsc(s)}</span>`;
    const askPctCls = (r) => !isNum(r) ? 'text-gray-500' : r >= 0.55 ? 'text-emerald-400' : r >= 0.5 ? 'text-amber-300' : 'text-rose-400';
    const askPct = (r, d = 1) => `<span class="${askPctCls(r)} font-bold">${isNum(r) ? fmtPct(r, d) : '—'}</span>`;
    const askD = (k) => formatDateKey(k, { month: 'short', day: 'numeric' });
    const askShort = (name) => { const t = String(name).replace(/\s+(jr\.?|sr\.?|ii|iii|iv)$/i, '').split(' '); return t[t.length - 1]; };
    const askLine = (r) => `${r.side === 'Under' ? 'u' : 'o'}${r.line} ${r.market}`;
    function askBlank(w, start, len) { return w.slice(0, start) + ' '.repeat(len) + w.slice(start + len); }
    function askKey(y, m, d) { return `${y}${pad2(m)}${pad2(d)}`; }
    function askSeasonYear(month, today) {
      const ty = +today.slice(0, 4), tm = +today.slice(4, 6);
      const start = tm >= 8 ? ty : ty - 1;
      return month >= 8 ? start : start + 1;
    }
    function askDow(key) { return dateKeyToLocalDate(key).getDay(); }
    function askMonthEnd(y, m) { return new Date(y, m, 0).getDate(); }
    function askRecord(recs) {
      const g = recs.filter(r => r.status === 'Hit' || r.status === 'Miss');
      const hits = g.filter(r => r.status === 'Hit').length;
      const preds = g.filter(r => isNum(r.modelProb)).map(r => clamp(r.modelProb / Math.max(1e-6, 1 - (+r.pushProb || 0)), 0, 1));
      return { n: g.length, hits, losses: g.length - hits, rate: g.length ? hits / g.length : null, pred: preds.length ? mean(preds) : null,
        pending: recs.filter(r => r.status === 'Pending').length, voids: recs.filter(r => r.status === 'Void').length, total: recs.length };
    }
    const askRecTxt = (s) => `${s.hits}-${s.losses}`;
    const askSortKey = (r) => `${r.date}|${String(+r.autoRank > 0 ? r.autoRank : 99).padStart(2, '0')}`;
    const askGradeOrder = { 'A++': 0, 'A+': 1, 'A': 2 };

    // ---------------------------------------------------------------- filters
    function askEmptyFilters() {
      return { players: [], teams: [], opps: [], markets: [], grades: [], side: null, result: null, source: null, rank: null, gold: null,
        from: null, to: null, rangeLabel: null, dow: null, minP: null, maxP: null, minLine: null, maxLine: null, lastN: null };
    }
    function askMatch(f, r) {
      if (f.players.length && !f.players.includes(r.player)) return false;
      if (f.teams.length && !f.teams.includes(r.team)) return false;
      if (f.opps.length && !f.opps.includes(r.opp)) return false;
      if (f.markets.length && !f.markets.includes(r.market)) return false;
      if (f.grades.length && !f.grades.includes(r.grade)) return false;
      if (f.side && (r.side || 'Over') !== f.side) return false;
      if (f.result && r.status !== f.result) return false;
      if (f.source === 'live' && r.source === 'rebuilt') return false;
      if (f.source === 'rebuilt' && r.source !== 'rebuilt') return false;
      if (f.rank) {
        const k = +r.autoRank > 0 ? +r.autoRank : 0;
        if (f.rank === 'top' && !(k >= 1 && k <= 15)) return false;
        if (f.rank === 'next' && !(k >= 16 && k <= 30)) return false;
        if (f.rank === 'mine' && k > 0) return false;
        if (typeof f.rank === 'object' && f.rank.eq && k !== f.rank.eq) return false;
        if (typeof f.rank === 'object' && f.rank.max && !(k >= 1 && k <= f.rank.max)) return false;
      }
      if (f.gold === true && !r.gold) return false;
      if (f.gold === false && r.gold) return false;
      if (f.from && r.date < f.from) return false;
      if (f.to && r.date > f.to) return false;
      if (f.dow !== null && f.dow !== undefined && askDow(r.date) !== f.dow) return false;
      if (isNum(f.minP) && !(+r.modelProb >= f.minP)) return false;
      if (isNum(f.maxP) && !(+r.modelProb < f.maxP)) return false;
      if (isNum(f.minLine) && !(+r.line >= f.minLine)) return false;
      if (isNum(f.maxLine) && !(+r.line <= f.maxLine)) return false;
      return true;
    }
    function askFilter(f, recs) {
      let out = recs.filter(r => askMatch(f, r));
      if (f.lastN) out = out.filter(r => r.status === 'Hit' || r.status === 'Miss').sort((a, b) => askSortKey(b).localeCompare(askSortKey(a))).slice(0, f.lastN);
      return out;
    }
    function askRangeLabel(f, today) {
      if (f.rangeLabel) return f.rangeLabel;
      if (!f.from && !f.to) return '';
      if (f.from && f.from === f.to) return f.from === today ? 'today' : f.from === addDaysToKey(today, -1) ? 'yesterday' : askD(f.from);
      if (f.from && !f.to) return `since ${askD(f.from)}`;
      if (!f.from && f.to) return `through ${askD(f.to)}`;
      return `${askD(f.from)} – ${askD(f.to)}`;
    }
    function askLabel(f, today, { skip = '' } = {}) {
      const parts = [];
      if (f.players.length && skip !== 'players') parts.push(f.players.join(' & '));
      if (f.teams.length && skip !== 'teams') parts.push(`${f.teams.join('/')} players`);
      if (f.opps.length && skip !== 'opps') parts.push(`vs ${f.opps.join('/')}`);
      if (f.markets.length && skip !== 'markets') parts.push(f.markets.join('/'));
      if (f.grades.length && skip !== 'grades') parts.push(f.grades.join('/'));
      if (f.side) parts.push(`${f.side.toLowerCase()}s`);
      if (f.rank && skip !== 'rank') parts.push(f.rank === 'top' ? 'auto ranks 1–15' : f.rank === 'next' ? 'auto ranks 16–30' : f.rank === 'mine' ? 'your own props' : f.rank.eq ? `auto pick #${f.rank.eq}` : `auto ranks 1–${f.rank.max}`);
      if (f.source && skip !== 'source') parts.push(f.source === 'live' ? 'live only' : 'rebuilt only');
      if (f.gold !== null && skip !== 'gold') parts.push(f.gold ? 'Gold Motor players' : 'non-Gold players');
      if (f.result) parts.push({ Hit: 'hits', Miss: 'misses', Void: 'voids', Pending: 'pending' }[f.result]);
      if (isNum(f.minP) || isNum(f.maxP)) parts.push(isNum(f.minP) && isNum(f.maxP) ? `model ${Math.round(f.minP * 100)}–${Math.round(f.maxP * 100)}%` : isNum(f.minP) ? `model ${Math.round(f.minP * 100)}%+` : `model under ${Math.round(f.maxP * 100)}%`);
      if (isNum(f.minLine) || isNum(f.maxLine)) parts.push(isNum(f.minLine) && isNum(f.maxLine) ? `lines ${f.minLine}–${f.maxLine}` : isNum(f.minLine) ? `lines ${f.minLine}+` : `lines up to ${f.maxLine}`);
      if (f.dow !== null && f.dow !== undefined && !f.rangeLabel) parts.push(`${ASK_WEEKDAYS[f.dow][0].toUpperCase()}${ASK_WEEKDAYS[f.dow].slice(1)}s`);
      if (f.lastN) parts.push(`last ${f.lastN} graded picks`);
      const rl = skip === 'range' ? '' : askRangeLabel(f, today);
      if (rl) parts.push(rl);
      return parts.length ? parts.join(' · ') : 'All tracked picks';
    }
    function askHasFilters(f) {
      return !!(f.players.length || f.teams.length || f.opps.length || f.markets.length || f.grades.length || f.side || f.result || f.source || f.rank || f.gold !== null
        || f.from || f.to || (f.dow !== null && f.dow !== undefined) || isNum(f.minP) || isNum(f.maxP) || isNum(f.minLine) || isNum(f.maxLine) || f.lastN);
    }

    // ---------------------------------------------------------------- players index
    const askIdxCache = { sig: '', idx: null };
    function askPlayerIndex(data) {
      const recs = data.recs || [], lads = data.ladders || [];
      const sig = `${recs.length}|${lads.length}|${recs.length ? recs[recs.length - 1].player : ''}`;
      if (askIdxCache.sig === sig && askIdxCache.idx) return askIdxCache.idx;
      const names = new Map();
      recs.forEach(r => { if (r.player) names.set(r.player, (names.get(r.player) || 0) + 1); });
      lads.forEach(l => (l.legs || []).forEach(x => { if (x.player && !names.has(x.player)) names.set(x.player, 0); }));
      const list = [...names.entries()].map(([name, n]) => {
        const key = normalizePlayerKey(name).replace(/-/g, ' ');
        const toks = key.split(/\s+/).filter(Boolean);
        return { name, n, key, toks, first: toks[0], last: toks[toks.length - 1], surname: toks.slice(1).join(' ') };
      }).filter(p => p.toks.length);
      list.sort((a, b) => b.key.length - a.key.length);
      const byLast = new Map(), byFirst = new Map(), byKey = new Map();
      list.forEach(p => {
        byKey.set(p.key, p);
        if (!byLast.has(p.last)) byLast.set(p.last, []); byLast.get(p.last).push(p);
        if (!byFirst.has(p.first)) byFirst.set(p.first, []); byFirst.get(p.first).push(p);
      });
      const idx = { list, byLast, byFirst, byKey };
      askIdxCache.sig = sig; askIdxCache.idx = idx;
      return idx;
    }

    // ---------------------------------------------------------------- parse
    function askParse(question, data, ctx = {}) {
      const today = data.today;
      const raw = String(question || '').slice(0, 300);
      const lc = ' ' + normalizeStr(raw).replace(/[’`]/g, "'").replace(/'s(?=[^a-z]|$)/g, '').replace(/'/g, '').replace(/[?!,;:()"]/g, ' ').replace(/\s+/g, ' ') + ' ';
      let w = lc;
      const f = askEmptyFilters();
      const P = { raw, lc, f, today, intent: null, intentExplicit: false, dim: null, sort: 'rate', dir: 'desc', limit: null, compare: null, ambiguous: null, explicitRange: false, howMany: /\bhow many\b/.test(lc), allExplicit: false };

      // ---- players (full names, nicknames, last names, distinctive first names; typos within 1–2 letters)
      const idx = askPlayerIndex(data);
      const addPlayer = (p) => { if (!f.players.includes(p.name)) f.players.push(p.name); };
      const pname = (k) => idx.byKey.get(k);
      const wp = () => w.replace(/[.\-]/g, ' ');
      for (const p of idx.list) {
        const rx = new RegExp(`(^|[^a-z0-9])(${p.toks.map(t => t.replace(/[^a-z0-9]/g, '')).join('[\\s.\\-]+')})(?=[^a-z0-9]|$)`);
        const m = rx.exec(wp());
        if (m) { addPlayer(p); w = askBlank(w, m.index + m[1].length, m[2].length); }
      }
      for (const [nick, full] of Object.entries(ASK_NICKNAMES)) {
        const p = pname(normalizePlayerKey(full).replace(/-/g, ' '));
        if (!p) continue;
        const rx = new RegExp(`(^|[^a-z0-9])(${nick.replace(/[-]/g, '[\\s-]?')})(?=[^a-z0-9]|$)`);
        const m = rx.exec(w);
        if (m) { addPlayer(p); w = askBlank(w, m.index + m[1].length, m[2].length); }
      }
      const teamWords = new Set(Object.values(ASK_TEAMS).flat().filter(a => !a.includes(' ')));
      const rawWords = new Set((raw.match(/[A-Z][a-zA-Z'’\-]+/g) || []).map(s => normalizePlayerKey(s)));
      const tokRx = /[a-z][a-z]+(?:-[a-z]+)*/g;
      const nWords = lc.trim().split(/\s+/).length;
      let tm;
      const ambig = [];
      while ((tm = tokRx.exec(w))) {
        const tok = tm[0], plain = tok.replace(/-/g, ' ');
        if (tok.length < 3 || ASK_VOCAB.has(tok) || teamWords.has(tok)) continue;
        const capital = rawWords.has(plain) || rawWords.has(tok);
        if (ASK_COMMON.has(tok) && !capital && nWords > 3) continue;
        let cands = idx.byLast.get(plain) || idx.list.filter(p => p.surname === plain && p.toks.length > 2);
        if (!cands || !cands.length) {
          const fc = idx.byFirst.get(plain) || [];
          if (fc.length && tok.length >= 4) cands = fc;
        }
        if ((!cands || !cands.length) && tok.length >= 5) {
          const maxD = tok.length >= 8 ? 2 : 1;
          const fz = idx.list.filter(p => p.last[0] === tok[0] && p.last.length >= 4 && askLev(tok, p.last, maxD) <= maxD);
          if (fz.length) cands = fz;
        }
        if (!cands || !cands.length) continue;
        cands = cands.filter(p => !f.players.includes(p.name));
        if (!cands.length) { w = askBlank(w, tm.index, tok.length); continue; }
        if (cands.length === 1) { addPlayer(cands[0]); w = askBlank(w, tm.index, tok.length); continue; }
        // several players share it: a first name or initial right before decides
        const before = w.slice(Math.max(0, tm.index - 16), tm.index).trim().split(/\s+/).pop() || '';
        const pick = before ? cands.filter(p => p.first === before || (before.length === 1 && p.first[0] === before)) : [];
        if (pick.length === 1) { addPlayer(pick[0]); w = askBlank(w, tm.index, tok.length); continue; }
        ambig.push({ token: tok, options: cands.sort((a, b) => b.n - a.n).slice(0, 4).map(p => p.name) });
        w = askBlank(w, tm.index, tok.length);
      }
      if (ambig.length && !f.players.length) P.ambiguous = ambig[0];

      // ---- "missed by 3 points" is not a points filter
      w = w.replace(/\bby (?:a |an )?\d+(?:\.\d+)? (?:points?|pts)\b/g, (m) => ' '.repeat(m.length));

      // ---- model-probability and line filters
      const pct = (s) => clamp(+s / 100, 0, 1);
      let m;
      if ((m = /(?:between|from)\s*(\d{2})\s*%?\s*(?:and|to|-|–)\s*(\d{2})\s*%/.exec(w)) || (m = /(\d{2})\s*%?\s*(?:-|–|to)\s*(\d{2})\s*%/.exec(w))) {
        f.minP = pct(Math.min(+m[1], +m[2])); f.maxP = pct(Math.max(+m[1], +m[2]) + 1e-9) + 0.01; w = askBlank(w, m.index, m[0].length);
      }
      if ((m = /(\d{2})\s*%\s*(?:\+|or (?:more|higher|better|above)|and (?:up|above|higher|over)|plus)/.exec(w)) || (m = /(?:above|over|at least|more than|higher than|>=?|≥)\s*(\d{2})\s*%/.exec(w))) {
        f.minP = pct(m[1]); w = askBlank(w, m.index, m[0].length);
      }
      if ((m = /(?:below|under|less than|lower than|<)\s*(\d{2})\s*%/.exec(w))) { f.maxP = pct(m[1]); w = askBlank(w, m.index, m[0].length); }
      if ((m = /lines?\s*(?:above|over|of at least|at least|>=?|≥|bigger than|higher than)\s*(\d+(?:\.\d)?)/.exec(w))) { f.minLine = +m[1]; w = askBlank(w, m.index, m[0].length); }
      if ((m = /lines?\s*(?:below|under|<|smaller than|lower than|up to)\s*(\d+(?:\.\d)?)/.exec(w))) { f.maxLine = +m[1]; w = askBlank(w, m.index, m[0].length); }

      // ---- ranks, top-N, last-N
      if ((m = /\b(?:ranks?\s*)?16\s*(?:-|–|to|through|thru)\s*30\b|\branks? 16\b|\bhidden (?:picks?|ranks?|ones)\b|\bextra (?:15|picks)\b|\btracked[- ]only\b|\bbottom (?:half|15)\b|\b(?:not on|off) the board\b|\bnext 15\b/.exec(w))) { f.rank = 'next'; w = askBlank(w, m.index, m[0].length); }
      if ((m = /\b(?:ranks?\s*)?1\s*(?:-|–|to|through|thru)\s*15\b|\btop\s*15\b(?!\s*(?:players?|markets?|teams?|guys|stats?|opponents?))|\bon the board\b|\bboard picks\b|\bfirst 15\b/.exec(w))) { f.rank = f.rank === 'next' ? 'both' : 'top'; w = askBlank(w, m.index, m[0].length); }
      if ((m = /(?:#\s*|\bnumber\s+|\bno\.?\s*|\brank(?:ed)?\s*#?\s*)(\d{1,2})\b(?!\s*(?:days?|weeks?|%))/.exec(w)) && +m[1] >= 1 && +m[1] <= 30) { f.rank = { eq: +m[1] }; w = askBlank(w, m.index, m[0].length); }
      else if ((m = /\b(?:the\s+)?(?:top|number one|#1|best)\s+(?:auto\s+)?pick\b(?!s)/.exec(w)) && !/\bbest pick\b/.test(m[0])) { f.rank = { eq: 1 }; w = askBlank(w, m.index, m[0].length); }
      if ((m = /\btop\s*(\d{1,2})\s*(?:auto\s*)?(?:picks?|ranks?|ranked|auto)\b/.exec(w))) { const n = +m[1]; if (n >= 1 && n <= 30) f.rank = { max: n }; w = askBlank(w, m.index, m[0].length); }
      if ((m = /\b(?:top|best|worst|bottom)\s*(\d{1,2})\b/.exec(w))) { P.limit = clamp(+m[1], 1, 25); w = askBlank(w, m.index + m[0].length - m[1].length, m[1].length); }
      if ((m = /\b(?:my (?:own )?props|props i added|custom props|my own picks)\b/.exec(w))) { f.rank = 'mine'; w = askBlank(w, m.index, m[0].length); }
      if ((m = /\blast\s+(\d{1,3}|\w+)\s+(?:picks?|props?|times?|games?|bets?|tries)\b/.exec(w))) {
        const n = /^\d+$/.test(m[1]) ? +m[1] : ASK_NUMWORDS[m[1]];
        if (n) { f.lastN = clamp(n, 1, 500); w = askBlank(w, m.index, m[0].length); }
      }

      // ---- dates
      const ranges = askParseDates(w, today, raw);
      w = ranges.w;
      if (ranges.list.length) {
        const r0 = ranges.list[0];
        P.explicitRange = true;
        if (r0.all) P.allExplicit = true;
        else { f.from = r0.from; f.to = r0.to; f.rangeLabel = r0.label || null; if (r0.dow !== undefined) f.dow = r0.dow; }
        P.ranges = ranges.list;
      }

      // ---- teams (opponent when after vs / against / at)
      const aliases = [];
      Object.entries(ASK_TEAMS).forEach(([abbr, al]) => { al.forEach(a => aliases.push([a, abbr])); aliases.push([abbr.toLowerCase(), abbr]); });
      aliases.sort((a, b) => b[0].length - a[0].length);
      for (const [alias, abbr] of aliases) {
        const rx = new RegExp(`(^|[^a-z0-9])(${alias.replace(/[-]/g, '[\\s-]?')})(?=[^a-z0-9]|$)`, 'g');
        let mm;
        while ((mm = rx.exec(w))) {
          const at = mm.index + mm[1].length;
          if ((alias === 'was' || alias === 'min' || alias === 'den' || alias === 'ind' || alias === 'por' || alias === 'cha') && !new RegExp(`\\b${abbr}\\b`).test(raw)) continue;
          const before = w.slice(Math.max(0, at - 16), at);
          const isOpp = /(?:^|\s)(?:vs\.?|v\.?|versus|against|facing|playing|at|@|faced|played)\s+(?:the\s+)?$/.test(before);
          const tgt = isOpp ? f.opps : f.teams;
          if (!tgt.includes(abbr)) tgt.push(abbr);
          w = askBlank(w, at, mm[2].length);
        }
      }

      // ---- markets ("compare points and rebounds" means two markets, not P+R)
      if (/\bcompare\b/.test(lc)) w = w.replace(/\b(points?|rebounds?|assists?|threes?|steals?|blocks?|pts|reb|ast)\s+and\s+(?=(points?|rebounds?|assists?|threes?|steals?|blocks?|pts|reb|ast)\b)/g, (m0, a) => `${a} vs `.padEnd(m0.length, ' '));
      for (const [code, rx] of ASK_MARKET_RX) {
        const g = new RegExp(rx.source, 'g');
        let mm;
        while ((mm = g.exec(w))) {
          if (!f.markets.includes(code)) f.markets.push(code);
          w = askBlank(w, mm.index + mm[1].length, mm[2].length);
        }
      }

      // ---- grades
      if ((m = /\ba\s*\+\s*\+/.exec(w))) { f.grades.push('A++'); w = askBlank(w, m.index, m[0].length); }
      const aplus = new RegExp(/\ba\s*\+(?!\s*\+)/.source, 'g');
      while ((m = aplus.exec(w))) { if (!f.grades.includes('A+')) f.grades.push('A+'); w = askBlank(w, m.index, m[0].length); }
      if (/(?:^|\s)A(?:'?s)?\s+(?:picks?|props?|only)\b/.test(raw) || /\b(?:plain|single|just|only)\s+a\b(?!\s*\+)|\bgrade a\b(?!\s*\+)|\ba[- ]grades? only\b/.test(w)) { if (!f.grades.includes('A')) f.grades.push('A'); }

      // ---- side, results, source, gold
      if (/\bunders?\b(?!\s*\d)/.test(w) && /\b(the unders?|unders|under picks|under props)\b/.test(w)) f.side = 'Under';
      else if (/\b(the overs|overs only|only overs|over picks)\b/.test(w)) f.side = 'Over';
      if (/\b(?:what|which|picks? that|props? that|ones that|who)\s+(?:\w+\s+){0,3}?(?:hit|cashed|won|came in)\b(?!\s*rates?)/.test(lc) || /\bhits\b|\bwins\b|\bwinners\b/.test(lc)) f.result = 'Hit';
      if (/\b(?:what|which|picks? that|props? that|ones that|who)\s+(?:\w+\s+){0,3}?(?:missed|lost|failed|busted)\b/.test(lc) || /\bmisses\b|\blosses\b/.test(lc)) f.result = 'Miss';
      if (/\bvoids?\b|\bvoided\b|\bdnps?\b|\bdidn'?t play\b|\bdid not play\b/.test(lc)) f.result = 'Void';
      if (/\bpending\b|\bstill (?:going|live|open|playing)\b|\bin progress\b|\bnot (?:graded|settled|final) yet\b|\bungraded\b|\blive right now\b/.test(lc)) f.result = 'Pending';
      if (/\blive\b/.test(lc) && /\brebuilt\b|\bbackfill|\breplayed\b/.test(lc)) P.bothSources = true;
      else if (/\blive (?:only|picks?|props?|ones)\b|\bonly live\b|\bbefore tip\b|\bcaptured live\b|\blive record\b/.test(lc)) f.source = 'live';
      else if (/\brebuilt\b|\bbackfill(?:ed)?\b|\breplayed\b/.test(lc)) f.source = 'rebuilt';
      if (/\bgold(?:\s*motor)?\b.*\b(?:vs\.?|versus|or|compared|against)\b.*\b(?:non|regular|normal|other|rest|everyone)\b|\b(?:non|regular|normal|other)[- ]?(?:gold)?\b.*\b(?:vs\.?|versus|or)\b.*\bgold\b/.test(lc)) P.bothGold = true;
      else if (/\bnon[- ]?gold\b|\bnot gold\b|\bwithout (?:the )?gold\b/.test(lc)) f.gold = false;
      else if (/\bgold\b|★/.test(lc)) f.gold = true;

      // ---- intent
      askIntent(P, w);
      if (f.result && f.result !== 'Void' && f.result !== 'Pending' && P.intent !== 'list') f.result = null;

      // ---- comparisons: two of the same thing
      if (!P.compare) {
        const cmp = (dim, values, mk) => { P.compare = { dim, groups: values.map(v => ({ label: mk.label(v), set: mk.set(v) })) }; };
        if (f.players.length >= 2) cmp('players', f.players, { label: v => v, set: v => ({ players: [v] }) });
        else if (f.markets.length >= 2) cmp('markets', f.markets, { label: v => v, set: v => ({ markets: [v] }) });
        else if (f.grades.length >= 2) cmp('grades', f.grades, { label: v => v, set: v => ({ grades: [v] }) });
        else if (f.teams.length >= 2) cmp('teams', f.teams, { label: v => `${v} players`, set: v => ({ teams: [v] }) });
        else if (f.opps.length >= 2) cmp('opps', f.opps, { label: v => `vs ${v}`, set: v => ({ opps: [v] }) });
        else if (f.rank === 'both') cmp('rank', ['top', 'next'], { label: v => v === 'top' ? 'Auto ranks 1–15' : 'Auto ranks 16–30', set: v => ({ rank: v }) });
        else if (P.bothSources) cmp('source', ['live', 'rebuilt'], { label: v => v === 'live' ? 'Live' : 'Rebuilt', set: v => ({ source: v }) });
        else if (P.bothGold) cmp('gold', [true, false], { label: v => v ? 'Gold Motor players' : 'Everyone else', set: v => ({ gold: v }) });
        else if (P.ranges && P.ranges.length >= 2 && P.ranges.every(r => !r.all)) cmp('range', P.ranges, { label: v => v.label || askRangeLabel({ from: v.from, to: v.to, rangeLabel: null }, today), set: v => ({ from: v.from, to: v.to, rangeLabel: v.label || null, dow: v.dow ?? null }) });
        if (P.compare) {
          if (P.compare.dim === 'players') f.players = []; if (P.compare.dim === 'markets') f.markets = []; if (P.compare.dim === 'grades') f.grades = [];
          if (P.compare.dim === 'teams') f.teams = []; if (P.compare.dim === 'opps') f.opps = []; if (P.compare.dim === 'rank') f.rank = null;
          if (P.compare.dim === 'range') { f.from = f.to = null; f.rangeLabel = null; f.dow = null; }
          if (!['ladder', 'help', 'greet', 'thanks', 'meta'].includes(P.intent)) { P.intent = 'compare'; P.intentExplicit = true; }
        }
      }
      if (f.rank === 'both') f.rank = null;

      // ---- follow-ups ("what about rebounds?", "and last week?", "only A++")
      const words = lc.trim().split(/\s+/).filter(Boolean);
      const cue = /^\s*(and|also|what about|how about|same|now|ok|okay|but|only|just|then|what if|for|in|on|with|vs|versus|instead)\b/.test(lc)
        || (/\b(he|him|his|they|them|their|that|those|these|same)\b/.test(lc) && !f.players.length);
      const reset = /\b(overall|everything|all picks|in general|start over|reset|forget that)\b/.test(lc);
      P.followUp = !!(ctx && ctx.last) && !reset && !['help', 'greet', 'thanks', 'meta', 'ladder', 'paper'].includes(P.intent)
        && (cue || (words.length <= 4 && !P.intentExplicit && !P.ambiguous && !f.players.length && !f.teams.length && !f.opps.length
          && !/^\s*(how|what|who|which|is|are|was|were|did|does|do|show|list|when|give|tell|has|have|can|should|why)\b/.test(lc)
          && !/\b(record|hit rate|accuracy|results?|overall)\b/.test(lc)));
      return P;
    }

    function askParseDates(w, today, raw) {
      const list = [];
      const t = today;
      const add = (from, to, at, len, label, extra = {}) => { list.push({ from, to, at, label, ...extra }); w = askBlank(w, at, len); };
      const clampToday = (k) => (k > t ? t : k);
      let m;
      // explicit days: "dec 5", "december 5th", "5th of december", "12/5"
      const explicit = [];
      const rxA = new RegExp(`\\b(${ASK_MONTH_RX})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'g');
      while ((m = rxA.exec(w))) { const mo = ASK_MONTHS[m[1]] || ASK_MONTHS[m[1].slice(0, 3)]; const d = +m[2]; if (mo && d >= 1 && d <= 31) explicit.push({ key: askKey(askSeasonYear(mo, t), mo, d), at: m.index, len: m[0].length }); }
      const rxB = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${ASK_MONTH_RX})\\b`, 'g');
      while ((m = rxB.exec(w))) { const mo = ASK_MONTHS[m[2]] || ASK_MONTHS[m[2].slice(0, 3)]; const d = +m[1]; if (mo && d >= 1 && d <= 31 && !explicit.some(e => e.at === m.index)) explicit.push({ key: askKey(askSeasonYear(mo, t), mo, d), at: m.index, len: m[0].length }); }
      const rxC = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g;
      while ((m = rxC.exec(w))) { const mo = +m[1], d = +m[2]; if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) explicit.push({ key: askKey(m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : askSeasonYear(mo, t), mo, d), at: m.index, len: m[0].length }); }
      const rxD = /\bthe (\d{1,2})(?:st|nd|rd|th)\b/g;
      while ((m = rxD.exec(w))) {
        const d = +m[1]; let y = +t.slice(0, 4), mo = +t.slice(4, 6);
        if (d > +t.slice(6, 8)) { mo -= 1; if (mo < 1) { mo = 12; y -= 1; } }
        if (d >= 1 && d <= 31) explicit.push({ key: askKey(y, mo, d), at: m.index, len: m[0].length });
      }
      explicit.sort((a, b) => a.at - b.at);
      const cmpSep = /\b(vs\.?|versus|compared (?:to|with)|against|or)\b/;
      if (explicit.length) {
        const between = explicit.length >= 2 && !cmpSep.test(w.slice(explicit[0].at, explicit[1].at));
        if (between) {
          const a = explicit[0], b = explicit[1];
          add(a.key < b.key ? a.key : b.key, clampToday(a.key < b.key ? b.key : a.key), a.at, a.len, null);
          w = askBlank(w, b.at, b.len);
        } else {
          explicit.forEach(e => {
            const pre = w.slice(Math.max(0, e.at - 14), e.at);
            if (/\b(since|after|from|starting|beginning)\s*(?:on\s*)?$/.test(pre)) { const k = /after\s*$/.test(pre) ? addDaysToKey(e.key, 1) : e.key; add(k, t, e.at, e.len, `since ${askD(k)}`); }
            else if (/\b(before|until|till|through|thru|up to|by)\s*$/.test(pre)) { const k = /before\s*$/.test(pre) ? addDaysToKey(e.key, -1) : e.key; add(null, k, e.at, e.len, `through ${askD(k)}`); }
            else add(e.key, e.key, e.at, e.len, null);
          });
        }
      }
      // relative phrases
      const rel = [
        [/\bday before yesterday\b/, () => { const k = addDaysToKey(t, -2); return [k, k, null]; }],
        [/\b(?:today|tonight|this evening|todays|tonights)\b/, () => [t, t, 'today']],
        [/\b(?:yesterday|last night|yesterdays)\b/, () => { const k = addDaysToKey(t, -1); return [k, k, 'yesterday']; }],
        [/\b(?:last|past|previous|prior|the last|the past)\s+(\d{1,3}|a|an|one|two|three|four|five|six|seven|eight|nine|ten|couple(?: of)?|few|several)\s+(days?|weeks?|months?)\b/, (mm) => {
          const n = /^\d+$/.test(mm[1]) ? +mm[1] : ASK_NUMWORDS[mm[1]] || 1;
          const days = mm[2].startsWith('day') ? n : mm[2].startsWith('week') ? n * 7 : n * 30;
          return [addDaysToKey(t, -days), t, `last ${n} ${mm[2].replace(/s$/, '')}${n === 1 ? '' : 's'}`];
        }],
        [/\b(?:last|previous)\s+week\b/, () => { const mon = addDaysToKey(t, -((askDow(t) + 6) % 7) - 7); return [mon, addDaysToKey(mon, 6), `last week (${askD(mon)} – ${askD(addDaysToKey(mon, 6))})`]; }],
        [/\b(?:past|this past|the last|the past)\s+week\b/, () => [addDaysToKey(t, -7), t, 'last 7 days']],
        [/\bthis week\b/, () => [addDaysToKey(t, -((askDow(t) + 6) % 7)), t, 'this week']],
        [/\b(?:past|the past)\s+month\b/, () => [addDaysToKey(t, -30), t, 'last 30 days']],
        [/\b(?:last|previous)\s+month\b/, () => { let y = +t.slice(0, 4), mo = +t.slice(4, 6) - 1; if (mo < 1) { mo = 12; y--; } return [askKey(y, mo, 1), askKey(y, mo, askMonthEnd(y, mo)), formatDateKey(askKey(y, mo, 1), { month: 'long' })]; }],
        [/\bthis month\b/, () => [askKey(+t.slice(0, 4), +t.slice(4, 6), 1), t, 'this month']],
        [/\b(?:lately|recently|recent|these days)\b/, () => [addDaysToKey(t, -14), t, 'last 14 days']]
      ];
      rel.forEach(([rx, fn]) => {
        const g = new RegExp(rx.source, 'g');
        let mm;
        while ((mm = g.exec(w))) { const [a, b, label] = fn(mm); add(a, b, mm.index, mm[0].length, label); }
      });
      // whole month: "in december", "november"
      const rxM = new RegExp(`\\b(?:(?:in|during|for|of|all of|since|from|month of)\\s+(${ASK_MONTH_RX})|(january|february|march|april|june|july|august|september|october|november|december))\\b`, 'g');
      while ((m = rxM.exec(w))) {
        const name = m[1] || m[2];
        const mo = ASK_MONTHS[name] || ASK_MONTHS[name.slice(0, 3)];
        if (!mo) continue;
        const y = askSeasonYear(mo, t);
        const from = askKey(y, mo, 1);
        if (from > t) continue;
        const since = /^(since|from)\b/.test(m[0].trim());
        add(from, since ? t : clampToday(askKey(y, mo, askMonthEnd(y, mo))), m.index, m[0].length, since ? `since ${formatDateKey(from, { month: 'long' })} 1` : formatDateKey(from, { month: 'long' }));
      }
      // weekdays: "on monday" (most recent), "mondays" (every one)
      const rxW = /\b(last |this |past |on )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)(s)?\b/g;
      while ((m = rxW.exec(w))) {
        const dow = ASK_WEEKDAYS.indexOf(m[2]);
        if (m[3]) { add(null, null, m.index, m[0].length, null, { dow }); list[list.length - 1].label = `${m[2][0].toUpperCase()}${m[2].slice(1)}s`; continue; }
        let back = (askDow(t) - dow + 7) % 7;
        if (back === 0 && m[1] && m[1].startsWith('last')) back = 7;
        const k = addDaysToKey(t, -back);
        add(k, k, m.index, m[0].length, null);
      }
      // whole season
      const rxS = /\b(this season|the season|all season|whole season|full season|entire season|season|all[- ]time|ever|so far|since the start|since opening night)\b/g;
      while ((m = rxS.exec(w))) { list.push({ all: true, at: m.index }); w = askBlank(w, m.index, m[0].length); }
      list.sort((a, b) => a.at - b.at);
      // a weekday filter with a range ("mondays this month") folds into one
      if (list.length === 2 && list.some(x => x.dow !== undefined && !x.from) && list.some(x => x.dow === undefined && !x.all)) {
        const d = list.find(x => x.dow !== undefined), r = list.find(x => x.dow === undefined);
        return { w, list: [{ ...r, dow: d.dow, label: `${d.label}${r.label ? `, ${r.label}` : ''}` }] };
      }
      return { w, list };
    }

    function askIntent(P, w) {
      const q = P.lc, f = P.f;
      const set = (intent) => { if (!P.intent) { P.intent = intent; P.intentExplicit = true; } };
      if (!q.trim()) { P.intent = 'help'; return; }
      if (/^\s*(hi|hey|hello|yo|sup|hiya|good (morning|afternoon|evening))\b/.test(q) && q.trim().split(/\s+/).length <= 4) set('greet');
      if (/^\s*(thanks|thank you|thx|ty|cheers|nice|great|cool|awesome|perfect)\b/.test(q) && q.trim().split(/\s+/).length <= 5) set('thanks');
      if (/^\s*(help|commands|examples|menu|options|\?)\s*$/.test(q) || /\b(what can (you|i) (do|ask)|how do(es)? (this|you|it) work|what do you know|what (questions|things) can|what should i ask|help me)\b/.test(q)) set('help');
      if (/\b(paper|bankroll|p&l|pnl|profit|my slips|my bets|stake)\b/.test(q) && !/\bladder/.test(q)) set('paper');
      if (/\b(since when|how long|how many days|when did (it|you|tracking|the tracking) start|how much (data|history)|first pick|start of tracking|tracking start)\b/.test(q)) set('meta');
      if (/\bladders?\b|\bdaily ladder\b|\b2x slips?\b/.test(q)) set('ladder');
      if (/\blearn(ed|ing|s)?\b/.test(q)) set('learn');
      if (/\b(calibrat\w*|overconfident|over-confident|underconfident|under-confident|too confident|not confident enough|when (the model|it) says|model (is )?(accurate|right|honest|reliable|good|any good|trustworthy)|how accurate is|how good is the model|trust (the|your) (model|numbers|percent\w*)|are (the|your) (percent\w*|probabilit\w*|numbers) (right|accurate|real|honest)|overestimat\w*|underestimat\w*|brier)\b/.test(q)) set('calibration');
      if (/\b(near[- ]miss(es)?|close calls?|so close|missed by (a hair|one|1|half|a point|a little)|bad beats?|heartbreak\w*|just missed|barely missed)\b/.test(q)) { set('misses'); P.near = true; }
      if (/\b(biggest|worst|ugliest|brutal|bad|largest|big) (misses|miss|losses|whiffs|duds)\b|\bmissed by the most\b|\bwhat missed (the )?worst\b/.test(q)) set('misses');
      if (/\b(biggest|best|largest|big) (hits|wins|smash(es)?|cashes)\b|\bsmash(ed|es)?\b|\bcleared by the most\b|\bblew (it|past|by)\b|\bcrushed\b/.test(q)) set('smash');
      if (/\bstreaks?\b|\bin a row\b|\bconsecutive\b|\bhot hand\b|\bon fire\b|\bheater\b/.test(q)) set('streak');
      if (/\b(trend\w*|over time|by week|weekly|week by week|by day|daily|day by day|improv\w*|getting (better|worse)|progress\w*|each week|every week|per week|per day|each day|chart)\b/.test(q)) set('trend');
      // best / worst rankings
      const lead = /\b(best|worst|top|bottom|most|least|highest|lowest|hottest|coldest|strongest|weakest|leaders?|rank(ing|ings)?|toughest|hardest|easiest|safest|most reliable|least reliable|fewest|outperform\w*|overperform\w*|underperform\w*|beat(s|ing)? the model|better than (the model|expected)|worse than (the model|expected)|overrat\w*|underrat\w*)\b/.test(q)
        || /\bwho (hits|hit|has|is|are|should|do|does|did|was|were)\b/.test(q) || /\bwhich (players?|markets?|stats?|teams?|opponents?|grades?|days?|prop types?|props)\b/.test(q);
      if (lead && !P.intent) {
        let dim = null;
        if (/\bplayers?\b|\bguys?\b|\bnames?\b/.test(w)) dim = 'players';
        else if (/\b(markets?|stats?|stat types?|prop types?|types? of props?|categor(y|ies)|kinds? of props?)\b/.test(w)) dim = 'markets';
        else if (/\b(opponents?|matchups?|defen[cs]es?)\b/.test(w)) dim = 'opps';
        else if (/\bteams?\b/.test(w)) dim = 'teams';
        else if (/\bgrades?\b/.test(w)) dim = 'grades';
        else if (/\bday of (the )?week\b|\bweekdays?\b/.test(w)) dim = 'weekdays';
        else if (/\b(days?|nights?|dates?|slates?)\b/.test(w)) dim = 'days';
        else if (/\branks?\b|\brankings?\b|\bauto picks?\b/.test(w)) dim = 'ranks';
        else if (/\bwho\b/.test(q) || /\b(most|fewest) (hits|picks|misses)\b/.test(q)) dim = 'players';
        else if (/\bprops?\b/.test(w)) dim = f.players.length ? 'markets' : 'markets';
        else if (f.players.length === 1) dim = 'markets';
        else if (/\bpicks?\b/.test(w)) {
          if (P.f.from && P.f.from === P.today) { set('list'); return; }
          set(/\b(worst|bottom|lowest|coldest|weakest)\b/.test(q) ? 'misses' : 'smash'); return;
        }
        if (dim) {
          set('leader'); P.dim = dim;
          if (/\b(most|fewest) (picks|props|tracked|often|times|frequent\w*)|\bpicked the most\b|\bmost common\b|\bmost popular\b|\bfavou?rite\b|\bhow often\b/.test(q)) P.sort = 'count';
          else if (/\bmost hits\b/.test(q)) P.sort = 'hits';
          else if (/\b(outperform\w*|overperform\w*|beat(s|ing)? the model|better than (the model|expected)|exceed\w*|underrat\w*|above expectations)\b/.test(q)) P.sort = 'gap';
          else if (/\b(underperform\w*|worse than (the model|expected)|below expectations|overrat\w*|model (is )?too (high|optimistic))\b/.test(q)) { P.sort = 'gap'; P.dir = 'asc'; }
          if (/\b(worst|bottom|least|lowest|coldest|weakest|fewest|toughest|hardest|least reliable)\b/.test(q) && P.sort !== 'gap') P.dir = 'asc';
          if (/\b(hottest|coldest)\b/.test(q) && !P.explicitRange) { P.f.from = addDaysToKey(P.today, -14); P.f.to = P.today; P.f.rangeLabel = 'last 14 days'; }
          return;
        }
      }
      if (/\b(show|list|display|see|give me|pull up|what (were|are|was|is) (the|todays|tonights|yesterdays)? ?(picks?|props?)|which (picks?|props?)|what picks|what props|what did (the model|it|you) (pick|like|take|have)|picks? (for|from|on)|whats on|what is on)\b/.test(q) || (f.result && (!P.howMany || f.result === 'Void' || f.result === 'Pending'))) set('list');
      if (!P.intent) P.intent = 'summary';
    }

    // ---------------------------------------------------------------- answers
    function askTableHtml(t) {
      if (!t || !t.rows.length) return '';
      const al = (i) => (t.align && t.align[i] === 'r' ? 'text-right' : 'text-left');
      return `<div class="overflow-x-auto mt-2"><table class="w-full text-[11px] tabular-nums"><thead><tr class="text-[9px] font-mono uppercase text-gray-500">${t.head.map((h, i) => `<th class="${al(i)} py-0.5 pr-2 font-semibold">${askEsc(h)}</th>`).join('')}</tr></thead><tbody>${t.rows.map(r => `<tr class="border-t border-[#1B253A]/60">${r.map((c, i) => `<td class="${al(i)} py-1 pr-2 font-mono whitespace-nowrap">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    function askResultCell(r) {
      const a = r.actualStat !== '' && r.actualStat !== null && r.actualStat !== undefined ? ` ${askEsc(r.actualStat)}` : '';
      if (r.status === 'Hit') return `<span class="text-emerald-400 font-bold">✓${a}</span>`;
      if (r.status === 'Miss') return `<span class="text-rose-400 font-bold">✗${a}</span>`;
      if (r.status === 'Void') return '<span class="text-gray-500">void</span>';
      return `<span class="text-amber-300">pending${isNum(r.liveStat) ? ` · ${askEsc(r.liveStat)} now` : ''}</span>`;
    }
    function askPickRows(recs) {
      return recs.map(r => [askEsc(askD(r.date)), `<span class="text-white">${askEsc(r.player)}</span> <span class="text-gray-500 text-[10px]">${askEsc(r.team)}</span>`, `<span class="text-cyan-300">${askEsc(askLine(r))}</span>`,
        `<span class="${r.grade === 'A++' ? 'text-emerald-400' : r.grade === 'A+' ? 'text-cyan-300' : 'text-sky-300'}">${askEsc(r.grade)}</span>`, askEsc(fmtPct(r.modelProb, 0)), askResultCell(r)]);
    }
    const askPickHead = { head: ['Date', 'Player', 'Prop', 'Grade', 'Model', 'Result'], align: ['l', 'l', 'l', 'l', 'r', 'l'] };
    function askGapText(s) {
      if (!isNum(s.rate) || !isNum(s.pred)) return '';
      const gap = (s.rate - s.pred) * 100;
      if (Math.abs(gap) < 2.5) return `That's right in line with what the model expected (${fmtPct(s.pred, 0)}).`;
      return `The model expected ${fmtPct(s.pred, 0)}, so these ran <span class="${gap > 0 ? 'text-emerald-400' : 'text-rose-400'} font-semibold">${Math.abs(gap).toFixed(0)} points ${gap > 0 ? 'better' : 'worse'}</span> than expected.`;
    }
    const askSmall = (n) => (n < 20 ? ` <span class="text-gray-500">Small sample (${n} graded): treat it as noise until there are 20+.</span>` : '');
    function askStrip(recs, n = 12) {
      const g = recs.filter(r => r.status === 'Hit' || r.status === 'Miss').sort((a, b) => askSortKey(a).localeCompare(askSortKey(b))).slice(-n);
      return g.length ? `<span class="font-mono tracking-wider">${g.map(r => r.status === 'Hit' ? '<span class="text-emerald-400">✓</span>' : '<span class="text-rose-400">✗</span>').join('')}</span>` : '';
    }
    function askGroup(recs, keyFn) {
      const m = new Map();
      recs.forEach(r => { const k = keyFn(r); if (k === null || k === undefined || k === '') return; if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
      return m;
    }
    function askStatRow(label, s) {
      const gap = isNum(s.rate) && isNum(s.pred) ? (s.rate - s.pred) * 100 : null;
      return [label, `<span class="text-white">${askRecTxt(s)}</span>`, askPct(s.rate, 0), askEsc(fmtPct(s.pred, 0)), isNum(gap) ? `<span class="${Math.abs(gap) <= 5 ? 'text-emerald-400' : gap > 0 ? 'text-cyan-300' : 'text-rose-300'}">${fmtSigned(gap, 0)}</span>` : '—'];
    }
    const askStatHead = (first) => ({ head: [first, 'Record', 'Hit %', 'Model said', 'Gap'], align: ['l', 'r', 'r', 'r', 'r'] });

    function askSummary(P, recs, all, data) {
      const f = P.f, s = askRecord(recs), label = askLabel(f, data.today);
      const out = { html: '', table: null, chips: [] };
      if (!recs.length) return askNone(P, data);
      if (!s.n) {
        out.html = `${askB(label)}: ${s.total} pick${s.total === 1 ? '' : 's'}, none graded yet${s.pending ? ` (${s.pending} pending)` : ''}${s.voids ? `, ${s.voids} void` : ''}.`;
        out.table = { ...askPickHead, rows: askPickRows([...recs].sort((a, b) => askSortKey(b).localeCompare(askSortKey(a))).slice(0, 12)) };
        return out;
      }
      const lead = P.howMany ? `${askB(label)}: ${s.total} pick${s.total === 1 ? '' : 's'} tracked, ${s.hits} hit${s.hits === 1 ? '' : 's'} and ${s.losses} miss${s.losses === 1 ? '' : 'es'}` : `${askB(label)}: <span class="text-white font-mono font-bold">${askRecTxt(s)}</span>`;
      out.html = `${lead} (${askPct(s.rate)}) on ${s.n} graded pick${s.n === 1 ? '' : 's'}${s.pending ? `, ${s.pending} still pending` : ''}${s.voids ? `, ${s.voids} void` : ''}. ${askGapText(s)}${askSmall(s.n)}`;
      const strip = askStrip(recs);
      if (strip) out.html += `<div class="mt-1 text-[11px] text-gray-400">Most recent (oldest → newest): ${strip}</div>`;
      if (f.players.length === 1) {
        const tdy = all.filter(r => r.player === f.players[0] && r.date === data.today);
        if (tdy.length && !(f.from === data.today && f.to === data.today)) out.html += `<div class="mt-1 text-[11px] text-gray-300">Today: ${tdy.map(r => `<span class="text-cyan-300 font-mono">${askEsc(askLine(r))}</span> (${askEsc(r.grade)}, model ${fmtPct(r.modelProb, 0)}, ${askEsc(r.status.toLowerCase())})`).join(', ')}.</div>`;
      }
      const singleDay = f.from && f.from === f.to;
      if (singleDay || recs.length <= 6) {
        out.table = { ...askPickHead, rows: askPickRows([...recs].sort((a, b) => (askGradeOrder[a.grade] ?? 3) - (askGradeOrder[b.grade] ?? 3) || b.modelProb - a.modelProb).slice(0, 15)) };
        if (recs.length > 15) out.chips.push({ label: `Show all ${recs.length} in the table`, apply: true });
      } else {
        const by = !f.markets.length && new Set(recs.map(r => r.market)).size > 1 ? ['Market', (r) => r.market] : !f.grades.length && new Set(recs.map(r => r.grade)).size > 1 ? ['Grade', (r) => r.grade] : null;
        if (by) {
          const g = [...askGroup(recs, by[1]).entries()].map(([k, rs]) => [k, askRecord(rs)]).filter(([, x]) => x.n).sort((a, b) => b[1].n - a[1].n).slice(0, 8);
          if (g.length > 1) out.table = { ...askStatHead(by[0]), rows: g.map(([k, x]) => askStatRow(askEsc(k), x)) };
        }
        out.chips.push({ label: 'List these picks', run: { intent: 'list' } });
      }
      if (f.players.length === 1 && !f.markets.length) out.chips.push({ label: `${askShort(f.players[0])}'s best market`, run: { intent: 'leader', dim: 'markets' } });
      if (!P.explicitRange || P.allExplicit) out.chips.push({ label: 'Last 14 days', patch: { from: addDaysToKey(data.today, -14), to: data.today, rangeLabel: 'last 14 days' } });
      out.chips.push({ label: 'Is the model overconfident here?', run: { intent: 'calibration' } });
      out.chips.push({ label: 'Show in the table', apply: true });
      return out;
    }
    function askNone(P, data) {
      const label = askLabel(P.f, data.today);
      const chips = [];
      if (P.explicitRange && (P.f.from || P.f.to)) chips.push({ label: 'Try the whole season', patch: { from: null, to: null, rangeLabel: null, dow: null } });
      if (P.f.grades.length) chips.push({ label: 'Any A grade', patch: { grades: [] } });
      if (P.f.source) chips.push({ label: 'Live + rebuilt', patch: { source: null } });
      if (P.f.markets.length && P.f.players.length) chips.push({ label: 'All markets', patch: { markets: [] } });
      return { html: (data.recs || []).length ? `No tracked picks match ${askB(label)}.` : 'No picks have been recorded yet. Today\'s A-grade props are tracked live, and past days fill in from ESPN automatically; check back after the first games finish.', chips };
    }
    function askList(P, recs, data) {
      if (!recs.length) return askNone(P, data);
      const s = askRecord(recs), label = askLabel(P.f, data.today);
      const sorted = [...recs].sort((a, b) => askSortKey(b).slice(0, 8).localeCompare(askSortKey(a).slice(0, 8)) || (askGradeOrder[a.grade] ?? 3) - (askGradeOrder[b.grade] ?? 3) || b.modelProb - a.modelProb);
      const shown = sorted.slice(0, 15);
      const out = { html: `${askB(label)}: ${recs.length} pick${recs.length === 1 ? '' : 's'}${s.n ? `, ${askRecTxt(s)} (${askPct(s.rate)})` : ''}${s.pending ? `, ${s.pending} pending` : ''}.${recs.length > shown.length ? ` Showing the ${shown.length} most recent.` : ''}`, table: { ...askPickHead, rows: askPickRows(shown) }, chips: [] };
      out.chips.push({ label: recs.length > shown.length ? `Show all ${recs.length} in the table` : 'Show in the table', apply: true });
      return out;
    }
    function askLeader(P, recs, data) {
      const dim = P.dim || 'players';
      const keyFns = { players: (r) => r.player, markets: (r) => r.market, teams: (r) => r.team, opps: (r) => r.opp, grades: (r) => r.grade, days: (r) => r.date, weekdays: (r) => askDow(r.date), ranks: (r) => (+r.autoRank > 0 ? (+r.autoRank <= 15 ? 'Auto ranks 1–15' : 'Auto ranks 16–30') : 'Your props') };
      const names = { players: 'players', markets: 'markets', teams: 'teams', opps: 'opponents', grades: 'grades', days: 'days', weekdays: 'days of the week', ranks: 'rank groups' };
      const minNs = { players: 5, markets: 10, teams: 8, opps: 8, grades: 1, days: 5, weekdays: 10, ranks: 1 };
      const groups = [...askGroup(recs, keyFns[dim]).entries()].map(([k, rs]) => ({ k, rs, s: askRecord(rs) })).filter(x => x.s.n || P.sort === 'count');
      if (!groups.length) return askNone(P, data);
      let minN = minNs[dim];
      let pool = groups.filter(x => x.s.n >= minN || P.sort === 'count');
      let lowered = false;
      if (pool.length < 3 && minN > 1) { minN = Math.max(1, Math.min(minN, Math.max(...groups.map(x => x.s.n)) >= 3 ? 3 : 1)); pool = groups.filter(x => x.s.n >= minN || P.sort === 'count'); lowered = true; }
      const metric = (x) => P.sort === 'count' ? x.s.total : P.sort === 'hits' ? x.s.hits : P.sort === 'gap' ? (isNum(x.s.rate) && isNum(x.s.pred) ? x.s.rate - x.s.pred : -9) : (x.s.rate ?? -1);
      const sgn = P.dir === 'asc' ? 1 : -1;
      pool.sort((a, b) => sgn * (metric(a) - metric(b)) || b.s.n - a.s.n);
      const n = P.limit || 5;
      const top = pool.slice(0, n);
      const fmtK = (k) => dim === 'days' ? askD(k) : dim === 'weekdays' ? ASK_WEEKDAYS[k][0].toUpperCase() + ASK_WEEKDAYS[k].slice(1) : String(k);
      const N = names[dim], Ncap = N[0].toUpperCase() + N.slice(1);
      const title = P.sort === 'count' ? `${Ncap} with the ${P.dir === 'asc' ? 'fewest' : 'most'} picks` : P.sort === 'hits' ? `${Ncap} with the most hits` : P.sort === 'gap' ? `${Ncap} furthest ${P.dir === 'asc' ? 'below' : 'above'} the model` : `${P.dir === 'asc' ? 'Worst' : 'Best'} ${N}`;
      const scope = askLabel(P.f, data.today);
      const lead = top[0];
      const leadTxt = P.sort === 'count' ? `${lead.s.total} picks` : `${askRecTxt(lead.s)} (${fmtPct(lead.s.rate, 0)}${P.sort === 'gap' && isNum(lead.s.pred) ? `, model said ${fmtPct(lead.s.pred, 0)}` : ''})`;
      const out = { html: `${title} — ${askEsc(scope)}${P.sort !== 'count' && minN > 1 ? `, min ${minN} graded picks` : ''}: ${askB(fmtK(lead.k))} ${P.sort === 'count' ? 'with' : 'at'} ${askEsc(leadTxt)}.${lowered ? ' <span class="text-gray-500">Samples are small, so the minimum was lowered.</span>' : ''}`, chips: [] };
      const head = askStatHead(dim === 'players' ? 'Player' : dim === 'markets' ? 'Market' : dim === 'opps' ? 'Opponent' : dim === 'teams' ? 'Team' : dim === 'grades' ? 'Grade' : dim === 'days' || dim === 'weekdays' ? 'Day' : 'Group');
      if (P.sort === 'count') { head.head = [head.head[0], 'Picks', 'Record', 'Hit %', 'Model said']; head.align = ['l', 'r', 'r', 'r', 'r']; }
      out.table = { ...head, rows: top.map((x, i) => P.sort === 'count' ? [`${i + 1}. ${askEsc(fmtK(x.k))}`, String(x.s.total), askRecTxt(x.s), askPct(x.s.rate, 0), askEsc(fmtPct(x.s.pred, 0))] : askStatRow(`${i + 1}. ${askEsc(fmtK(x.k))}`, x.s)) };
      const flip = P.dir === 'asc' ? 'desc' : 'asc';
      out.chips.push({ label: P.dir === 'asc' ? `Best ${names[dim]}` : `Worst ${names[dim]}`, run: { intent: 'leader', dim, sort: P.sort, dir: flip } });
      if (dim !== 'markets') out.chips.push({ label: 'Best markets', run: { intent: 'leader', dim: 'markets', sort: 'rate', dir: 'desc' } });
      if (dim !== 'players') out.chips.push({ label: 'Best players', run: { intent: 'leader', dim: 'players', sort: 'rate', dir: 'desc' } });
      if (dim === 'players' && lead) out.chips.push({ label: `${askShort(lead.k)}'s picks`, patch: { players: [lead.k] }, run: { intent: 'summary' } });
      return out;
    }
    function askCompare(P, all, data) {
      const rows = P.compare.groups.map(g => {
        const f2 = { ...P.f, ...g.set };
        const rs = askFilter(f2, all);
        return { label: g.label[0].toUpperCase() + g.label.slice(1), s: askRecord(rs) };
      });
      const scope = askLabel(P.f, data.today);
      const withData = rows.filter(r => r.s.n);
      if (!withData.length) return askNone(P, data);
      const out = { html: '', table: { ...askStatHead(''), rows: rows.map(r => askStatRow(askB(r.label), r.s)) }, chips: [] };
      out.table.head[0] = P.compare.dim === 'players' ? 'Player' : P.compare.dim === 'markets' ? 'Market' : P.compare.dim === 'range' ? 'Period' : '';
      const [a, b] = rows;
      let verdict = '';
      if (a && b && a.s.n && b.s.n) {
        const pPool = (a.s.hits + b.s.hits) / (a.s.n + b.s.n);
        const se = Math.sqrt(Math.max(1e-9, pPool * (1 - pPool) * (1 / a.s.n + 1 / b.s.n)));
        const z = (a.s.rate - b.s.rate) / se;
        const better = a.s.rate >= b.s.rate ? a : b, worse = better === a ? b : a;
        verdict = Math.abs(a.s.rate - b.s.rate) < 0.005 ? 'They are dead even.' : `${askB(better.label)} ${better.s.rate === worse.s.rate ? 'matches' : 'leads'} by ${((better.s.rate - worse.s.rate) * 100).toFixed(0)} points. ${Math.abs(z) >= 2 ? 'That gap is big enough that it probably isn\'t luck.' : `<span class="text-gray-500">With ${a.s.n} and ${b.s.n} graded picks, that gap could easily be luck.</span>`}`;
      }
      out.html = `${rows.map(r => `${askB(r.label)} ${r.s.n ? `${askRecTxt(r.s)} (${askPct(r.s.rate, 0)})` : 'no graded picks'}`).join(' vs ')}${scope !== 'All tracked picks' ? ` — ${askEsc(scope)}` : ''}. ${verdict}`;
      out.chips.push({ label: 'Is the model overconfident here?', run: { intent: 'calibration' } });
      return out;
    }
    function askCalibration(P, recs, data) {
      const g = recs.filter(r => (r.status === 'Hit' || r.status === 'Miss') && isNum(r.modelProb));
      if (!g.length) return askNone(P, data);
      const s = askRecord(g);
      const edges = [0, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 1.01];
      const rows = [];
      for (let i = 0; i < edges.length - 1; i++) {
        const rs = g.filter(r => r.modelProb >= edges[i] && r.modelProb < edges[i + 1]);
        if (!rs.length) continue;
        const x = askRecord(rs);
        rows.push(askStatRow(i === 0 ? 'under 55%' : i === edges.length - 2 ? '80%+' : `${Math.round(edges[i] * 100)}–${Math.round(edges[i + 1] * 100)}%`, x));
      }
      const brier = mean(g.map(r => (r.modelProb - (r.status === 'Hit' ? 1 : 0)) ** 2));
      const gap = (s.rate - s.pred) * 100;
      const verdict = g.length < 60 ? `<span class="text-gray-500">Only ${g.length} graded picks, too few to judge calibration yet (aim for 100+).</span>`
        : Math.abs(gap) <= 3 ? '<span class="text-emerald-400 font-semibold">Well calibrated</span>: when it says X%, picks hit about X%.'
          : gap < 0 ? `<span class="text-rose-400 font-semibold">Overconfident by ${Math.abs(gap).toFixed(0)} points</span>: picks hit less often than the model says.`
            : `<span class="text-cyan-300 font-semibold">Underconfident by ${gap.toFixed(0)} points</span>: picks hit more often than the model says.`;
      return { html: `${askB(askLabel(P.f, data.today))}: the model said ${fmtPct(s.pred, 1)} on average and picks hit ${askPct(s.rate)} (${askRecTxt(s)}). ${verdict} Brier score ${brier.toFixed(3)} (lower is better; always saying 50% scores 0.250).`,
        table: { ...askStatHead('Model range'), rows }, chips: [{ label: 'Calibration by market', run: { intent: 'leader', dim: 'markets', sort: 'gap', dir: 'asc' } }] };
    }
    function askStreaks(g) {
      let cur = 0, curSt = null, bestHit = 0, bestMiss = 0, run = 0, runSt = null;
      g.forEach(r => { if (r.status === runSt) run++; else { runSt = r.status; run = 1; } if (runSt === 'Hit') bestHit = Math.max(bestHit, run); else bestMiss = Math.max(bestMiss, run); });
      if (g.length) { curSt = g[g.length - 1].status; for (let i = g.length - 1; i >= 0 && g[i].status === curSt; i--) cur++; }
      return { cur, curSt, bestHit, bestMiss };
    }
    function askStreak(P, recs, data) {
      const graded = (rs) => rs.filter(r => r.status === 'Hit' || r.status === 'Miss').sort((a, b) => askSortKey(a).localeCompare(askSortKey(b)));
      if (P.f.players.length === 1 || P.f.lastN) {
        const g = graded(recs);
        if (!g.length) return askNone(P, data);
        const st = askStreaks(g);
        const last = g[g.length - 1];
        return { html: `${askB(askLabel(P.f, data.today))}: ${st.curSt === 'Hit' ? `<span class="text-emerald-400 font-semibold">hit ${st.cur} in a row</span>` : `<span class="text-rose-400 font-semibold">missed ${st.cur} in a row</span>`} (latest: ${askEsc(askLine(last))} on ${askEsc(askD(last.date))}). Longest hit streak ${st.bestHit}, longest miss streak ${st.bestMiss}.<div class="mt-1 text-[11px] text-gray-400">Most recent: ${askStrip(recs, 15)}</div>`, chips: [] };
      }
      const cold = P.dir === 'asc' || /\b(cold|miss|misses|missing|losing)\b/.test(P.lc);
      const byP = askGroup(recs, r => r.player);
      const rows = [...byP.entries()].map(([k, rs]) => { const g = graded(rs); return { k, st: askStreaks(g), n: g.length, last: g[g.length - 1] }; })
        .filter(x => x.n && x.st.curSt === (cold ? 'Miss' : 'Hit') && x.st.cur >= 2)
        .sort((a, b) => b.st.cur - a.st.cur || b.n - a.n).slice(0, P.limit || 8);
      const all = graded(recs), st = askStreaks(all);
      const scopeL = askLabel(P.f, data.today);
      const head = all.length ? `${scopeL === 'All tracked picks' ? 'All picks together' : askEsc(scopeL)}: ${st.cur} ${st.curSt === 'Hit' ? (st.cur === 1 ? 'hit' : 'hits') : (st.cur === 1 ? 'miss' : 'misses')} in a row. ` : '';
      if (!rows.length) return { html: `${head}No player is on an active ${cold ? 'miss' : 'hit'} streak of 2 or more.`, chips: [] };
      return { html: `${head}Players on active ${cold ? 'miss' : 'hit'} streaks: ${askB(rows[0].k)} leads with ${rows[0].st.cur} straight ${cold ? 'misses' : 'hits'}.`,
        table: { head: ['Player', 'Streak', 'Latest pick', 'Picks'], align: ['l', 'r', 'l', 'r'], rows: rows.map(x => [askEsc(x.k), `<span class="${cold ? 'text-rose-400' : 'text-emerald-400'} font-bold">${x.st.cur}${cold ? '✗' : '✓'}</span>`, `${askEsc(askLine(x.last))} <span class="text-gray-500">${askEsc(askD(x.last.date))}</span>`, String(x.n)]) },
        chips: [{ label: cold ? 'Hit streaks' : 'Cold streaks', q: cold ? 'who is on a hit streak' : 'who is on a cold streak' }] };
    }
    function askMisses(P, recs, data, smash) {
      const pool = recs.filter(r => r.status === (smash ? 'Hit' : 'Miss') && r.actualStat !== '' && r.actualStat !== null && isNum(+r.actualStat))
        .map(r => ({ r, by: (r.side === 'Under' ? -1 : 1) * (smash ? +r.actualStat - r.line : r.line - +r.actualStat) }));
      if (!pool.length) return askNone(P, data);
      const near = !smash && P.near;
      const list = near ? pool.filter(x => x.by <= 1.5).sort((a, b) => a.by - b.by || b.r.modelProb - a.r.modelProb) : pool.sort((a, b) => b.by - a.by);
      const total = recs.filter(r => r.status === 'Miss').length;
      const label = askLabel(P.f, data.today);
      const top = list.slice(0, P.limit || 10);
      let html;
      if (near) html = `${askB(label)}: ${list.length} of ${total} misses (${fmtPct(total ? list.length / total : 0, 0)}) came within 1.5 of the line.${list.length ? ` Closest: ${askB(top[0].r.player)} ${askEsc(askLine(top[0].r))} finished at ${askEsc(top[0].r.actualStat)}.` : ''}`;
      else if (smash) html = `${askB(label)}: biggest hits — ${askB(top[0].r.player)} ${askEsc(askLine(top[0].r))} finished at ${askEsc(top[0].r.actualStat)}, clearing by ${top[0].by.toFixed(1)}.`;
      else html = `${askB(label)}: biggest misses — ${askB(top[0].r.player)} ${askEsc(askLine(top[0].r))} finished at ${askEsc(top[0].r.actualStat)}, ${top[0].by.toFixed(1)} short (model had ${fmtPct(top[0].r.modelProb, 0)}).`;
      return { html, table: top.length ? { head: ['Date', 'Player', 'Prop', 'Final', smash ? 'Cleared by' : 'Short by', 'Model'], align: ['l', 'l', 'l', 'r', 'r', 'r'], rows: top.map(x => [askEsc(askD(x.r.date)), askEsc(x.r.player), `<span class="text-cyan-300">${askEsc(askLine(x.r))}</span>`, askEsc(x.r.actualStat), `<span class="${smash ? 'text-emerald-400' : 'text-rose-400'}">${x.by.toFixed(1)}</span>`, askEsc(fmtPct(x.r.modelProb, 0))]) } : null,
        chips: near ? [{ label: 'Biggest misses', run: { intent: 'misses', near: false } }] : smash ? [{ label: 'Biggest misses', run: { intent: 'misses', near: false } }] : [{ label: 'Near misses', run: { intent: 'misses', near: true } }, { label: 'Biggest hits', run: { intent: 'smash' } }] };
    }
    function askTrend(P, recs, data) {
      const g = recs.filter(r => r.status === 'Hit' || r.status === 'Miss');
      if (!g.length) return askNone(P, data);
      const daily = P.daily !== undefined ? !!P.daily : /\b(by day|daily|day by day|per day|each day)\b/.test(P.lc);
      const keyOf = (k) => daily ? k : addDaysToKey(k, -((askDow(k) + 6) % 7));
      const groups = [...askGroup(g, r => keyOf(r.date)).entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, daily ? 14 : 12);
      const recent = askRecord(g.filter(r => r.date >= addDaysToKey(data.today, -14))), before = askRecord(g.filter(r => r.date < addDaysToKey(data.today, -14)));
      let html = `${askB(askLabel(P.f, data.today))}, ${daily ? 'day by day' : 'week by week'} (newest first).`;
      if (recent.n && before.n) html += ` Last 14 days: ${askRecTxt(recent)} (${askPct(recent.rate, 0)}) vs ${askRecTxt(before)} (${askPct(before.rate, 0)}) before that${recent.rate > before.rate + 0.03 ? ', so it has been getting better' : recent.rate < before.rate - 0.03 ? ', so it has cooled off' : ', about the same'}.`;
      return { html, table: { ...askStatHead(daily ? 'Day' : 'Week of'), rows: groups.map(([k, rs]) => askStatRow(askEsc(askD(k)), askRecord(rs))) }, chips: [{ label: daily ? 'Week by week' : 'Day by day', run: { intent: 'trend', daily: !daily } }] };
    }
    function askLadder(P, data) {
      const lads = (data.ladders || []);
      if (!lads.length) return { html: 'No daily ladders have been recorded yet. They are built each morning on Tab 4 and graded from the box scores.', chips: [] };
      const start = data.ladderStart || 10;
      const rows = ['A', 'B'].map(id => {
        const es = lads.filter(l => l.ladder === id);
        const st = es.map(l => ladderStatus(l));
        const hits = st.filter(x => x === 'Hit').length, misses = st.filter(x => x === 'Miss').length;
        const pr = ladderProgress(es, start);
        const said = mean(es.filter(l => ['Hit', 'Miss'].includes(ladderStatus(l))).map(l => l.jointProb).filter(isNum));
        return { id, hits, misses, n: hits + misses, pr, said, today: es.find(l => l.date === data.today) };
      });
      const tbl = { head: ['Ladder', 'Record', 'Hit %', 'Model said', 'Current run', 'Best run', `Paper (from $${start})`], align: ['l', 'r', 'r', 'r', 'r', 'r', 'r'],
        rows: rows.map(r => [askB(`Ladder ${r.id}`), `${r.hits}-${r.misses}`, askPct(r.n ? r.hits / r.n : null, 0), askEsc(fmtPct(r.said, 0)), String(r.pr.rung), String(r.pr.best), `<span class="${r.pr.bank >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${r.pr.bank >= 0 ? '+' : '−'}$${Math.abs(r.pr.bank).toFixed(2)}</span>`]) };
      const a = rows[0];
      let html = `Daily ladder: ${rows.map(r => `${askB(`Ladder ${r.id}`)} ${r.hits}-${r.misses}${r.n ? ` (${fmtPct(r.hits / r.n, 0)}, model said ${fmtPct(r.said, 0)})` : ''}`).join(', ')}. Ladder A is on a ${a.pr.rung}-day run (best ${a.pr.best}).`;
      const tdy = rows.filter(r => r.today);
      if (tdy.length) html += `<div class="mt-1 text-[11px] text-gray-300">Today: ${tdy.map(r => `<span class="text-white font-semibold">${r.id}</span> ${askEsc(r.today.legs.map(l => `${l.player} ${l.rung}+ ${l.market}`).join(', '))} — ${askEsc(ladderStatus(r.today).toLowerCase())}`).join('<br>')}</div>`;
      return { html, table: tbl, chips: [] };
    }
    function askMeta(P, all, data) {
      if (!all.length) return askNone(P, data);
      const days = [...new Set(all.map(r => r.date))].sort();
      const live = all.filter(r => r.source !== 'rebuilt').length;
      const s = askRecord(all);
      return { html: `Tracking runs from ${askB(askD(days[0]))} to ${askB(askD(days[days.length - 1]))}: ${days.length} days with picks, ${all.length} picks (${live} live, ${all.length - live} rebuilt), ${s.n} graded, ${s.pending} pending, ${s.voids} void. Overall ${askRecTxt(s)} (${askPct(s.rate)}).`, chips: [{ label: 'Trend by week', q: 'trend by week' }] };
    }
    const ASK_EXAMPLES = ['How did yesterday go?', 'Best players this season', 'Which market is most accurate?', 'Is the model overconfident?', 'Top 15 vs 16–30', 'Biggest misses this week', 'Who is on a hit streak?', 'A++ vs A+ last 30 days', 'How is the daily ladder doing?', 'Trend by week'];
    function askHelp(data, lead) {
      const names = [...new Set((data.recs || []).map(r => r.player))].slice(0, 1);
      const ex = names.length ? [`How has ${names[0]} done?`, ...ASK_EXAMPLES] : ASK_EXAMPLES;
      return { html: `${lead || 'Ask me about the tracked picks. Everything is worked out right here in your browser from the saved history: no API key, nothing sent anywhere.'}<div class="mt-1 text-[11px] text-gray-400">I understand players (last names and typos are fine), teams, opponents ("vs BOS"), stats (points, rebounds, PRA, threes…), grades (A++, A+), ranks (top 15, 16–30, #1 pick), live vs rebuilt, Gold Motor, model % ("model 65%+"), and dates (yesterday, last 7 days, this week, in November, Dec 1 to Dec 7, Mondays). I can give a record, list picks, rank best and worst, compare two things, find streaks, biggest misses, near misses, trends, the model's calibration and the daily ladder. Follow-ups like "what about rebounds?" keep the rest of the question.</div>`,
        chips: ex.slice(0, 8).map(q => ({ label: q, q })) };
    }

    function askRun(P, data) {
      const all = data.recs || [];
      if (P.ambiguous) {
        const a = P.ambiguous;
        return { html: `Which ${askEsc(a.token)} do you mean?`, chips: a.options.map(name => ({ label: name, q: P.raw.replace(new RegExp(a.token.replace(/[-]/g, '[\\s-]?'), 'i'), name) })) };
      }
      switch (P.intent) {
        case 'greet': return askHelp(data, 'Hi! Ask me anything about the model\'s tracked picks.');
        case 'thanks': return { html: 'Any time. Ask another question whenever you like.', chips: ASK_EXAMPLES.slice(0, 3).map(q => ({ label: q, q })) };
        case 'help': return askHelp(data);
        case 'paper': return { html: 'I cover the model\'s tracked picks and the daily ladder. Your own paper slips, P&amp;L and bankroll are in "Your paper slips" just below this section.', chips: [{ label: 'How has the model done overall?', q: 'overall record' }] };
        case 'learn': return { html: 'What the model has learned from past days is in the <span class="text-white font-semibold">Learning From Past Results</span> panel above: per stat, how much it adjusts the base projection, pace, defense and rebounding, and whether each correction is switched on yet.', chips: [{ label: 'Is the model overconfident?', q: 'is the model overconfident' }] };
        case 'meta': return askMeta(P, all, data);
        case 'ladder': return askLadder(P, data);
      }
      if (P.intent === 'compare' && P.compare) return askCompare(P, all, data);
      const recs = askFilter(P.f, all);
      switch (P.intent) {
        case 'list': return askList(P, recs, data);
        case 'leader': return askLeader(P, recs, data);
        case 'calibration': return askCalibration(P, recs, data);
        case 'streak': return askStreak(P, recs, data);
        case 'misses': return askMisses(P, recs, data, false);
        case 'smash': return askMisses(P, recs, data, true);
        case 'trend': return askTrend(P, recs, data);
      }
      if (!askHasFilters(P.f) && !P.allExplicit && !/\b(how many|tracked|total|picks|props|record|hit rate|how (has|have|did|is|are|good|accurate)|overall|doing|done|going|perform\w*|accuracy|accurate|results?|stats?|numbers|so far)\b/.test(P.lc))
        return askHelp(data, 'I couldn\'t tell what to look up there.');
      return askSummary(P, recs, all, data);
    }

    // Merge a follow-up into the previous question
    function askMerge(P, last) {
      const f = { ...last.f };
      const n = P.f;
      ['players', 'teams', 'opps', 'markets', 'grades'].forEach(k => { if (n[k].length) f[k] = n[k]; });
      ['side', 'result', 'source', 'rank', 'minP', 'maxP', 'minLine', 'maxLine', 'lastN'].forEach(k => { if (n[k] !== null && n[k] !== undefined) f[k] = n[k]; });
      if (n.gold !== null) f.gold = n.gold;
      if (P.explicitRange) { f.from = n.from; f.to = n.to; f.rangeLabel = n.rangeLabel; f.dow = n.dow; }
      const M = { ...P, f };
      if (!P.intentExplicit) {
        M.intent = last.intent; M.dim = last.dim; M.sort = last.sort; M.dir = last.dir; M.limit = P.limit || last.limit; M.near = last.near;
        if (!P.compare && last.compare) {
          M.compare = last.compare;
          const d = last.compare.dim;
          if (d === 'players' && n.players.length) M.compare = null;
          if (d === 'markets' && n.markets.length) M.compare = null;
          if (d === 'grades' && n.grades.length) M.compare = null;
          if (M.compare) { if (d === 'players') f.players = []; if (d === 'markets') f.markets = []; if (d === 'grades') f.grades = []; if (d === 'teams') f.teams = []; if (d === 'opps') f.opps = []; if (d === 'rank') f.rank = null; if (d === 'range') { f.from = f.to = null; f.rangeLabel = null; } }
          else if (M.intent === 'compare') M.intent = 'summary';
        }
        if (M.intent === 'leader' && ((M.dim === 'players' && n.players.length === 1) || (M.dim === 'markets' && n.markets.length === 1))) M.intent = 'summary';
        if (['help', 'greet', 'thanks', 'meta', 'paper', 'learn', 'ladder'].includes(M.intent)) M.intent = 'summary';
      }
      return M;
    }
    // One question in → one answer out. ctx carries the previous question for follow-ups.
    function askAnswer(question, data, ctx = {}) {
      let P = askParse(question, data, ctx);
      if (P.followUp && ctx.last) P = askMerge(P, ctx.last);
      const ans = askRun(P, data);
      const keep = !['help', 'greet', 'thanks', 'paper', 'learn'].includes(P.intent) && !P.ambiguous;
      return { ...ans, P, ctx: keep ? { last: { f: P.f, intent: P.intent, dim: P.dim, sort: P.sort, dir: P.dir, limit: P.limit, compare: P.compare, near: P.near, lc: P.lc, explicitRange: P.explicitRange, allExplicit: P.allExplicit } } : ctx };
    }
    // Chips re-run the previous question with a change, without re-reading text
    function askRerun(last, chip, data) {
      const base = { raw: '', lc: last.lc || '', f: { ...askEmptyFilters(), ...last.f, ...(chip.patch || {}) }, intent: last.intent, intentExplicit: true, dim: last.dim, sort: last.sort || 'rate', dir: last.dir || 'desc', limit: last.limit, compare: last.compare, near: last.near, explicitRange: last.explicitRange || !!chip.patch, allExplicit: false, howMany: false };
      if (chip.run) Object.assign(base, { compare: null }, chip.run);
      if (chip.patch && ('from' in chip.patch)) base.explicitRange = !!(chip.patch.from || chip.patch.to);
      if (base.intent === 'leader' && base.dim === 'players' && base.f.players.length === 1) base.intent = 'summary';
      if (base.intent === 'compare' && !base.compare) base.intent = 'summary';
      if (base.compare && base.intent !== 'compare') base.compare = null;
      const ans = askRun(base, data);
      return { ...ans, P: base, ctx: { last: { f: base.f, intent: base.intent, dim: base.dim, sort: base.sort, dir: base.dir, limit: base.limit, compare: base.compare, near: base.near, lc: base.lc, explicitRange: base.explicitRange } } };
    }

    // ---------------------------------------------------------------- UI
    const askState = { msgs: [], ctx: {}, greeted: false };
    function askData() {
      return { recs: state.autoTracked || [], ladders: (state.ladderLog || []).filter(l => typeof ladderSkewed !== 'function' || !ladderSkewed(l)), today: state.todayKey || localDateKey(), ladderStart: (typeof ladderSettings === 'function' ? ladderSettings().start : 10) };
    }
    function askPush(role, payload) {
      askState.msgs.push({ role, ...payload });
      if (askState.msgs.length > 60) askState.msgs.splice(0, askState.msgs.length - 60);
    }
    function askSubmit(ev) {
      if (ev && ev.preventDefault) ev.preventDefault();
      const el = document.getElementById('ask-input');
      const q = (el && el.value || '').trim();
      if (!q) return false;
      el.value = '';
      askAsk(q);
      return false;
    }
    function askAsk(q) {
      askPush('user', { text: q });
      let ans;
      try { ans = askAnswer(q, askData(), askState.ctx); }
      catch (e) { console.warn('ask bot', e); ans = { html: 'Sorry, something went wrong reading that question. Try wording it a little differently.', chips: [], ctx: askState.ctx }; }
      askState.ctx = ans.ctx || askState.ctx;
      askPush('bot', { html: ans.html, table: ans.table || null, chips: ans.chips || [], last: askState.ctx.last || null });
      renderAskBot(true);
    }
    function askChip(mi, ci) {
      const m = askState.msgs[mi];
      const chip = m && m.chips && m.chips[ci];
      if (!chip) return;
      if (chip.apply) { askApply(m.last); return; }
      if (chip.q && !chip.run && !chip.patch) { askAsk(chip.q); return; }
      if (!m.last) { if (chip.q) askAsk(chip.q); return; }
      askPush('user', { text: chip.label });
      let ans;
      try { ans = askRerun(m.last, chip, askData()); }
      catch (e) { console.warn('ask bot', e); ans = { html: 'Sorry, something went wrong there.', chips: [], ctx: askState.ctx }; }
      askState.ctx = ans.ctx || askState.ctx;
      askPush('bot', { html: ans.html, table: ans.table || null, chips: ans.chips || [], last: askState.ctx.last || null });
      renderAskBot(true);
    }
    // "Show in the table": filter the Prop History table to what the answer covered
    function askApply(last) {
      if (!last) return;
      const f = { ...last.f };
      if (last.compare) {
        const d = last.compare.dim;
        last.compare.groups.forEach(g => Object.entries(g.set).forEach(([k, v]) => {
          if (Array.isArray(v)) f[k] = [...new Set([...(f[k] || []), ...v])];
        }));
        if (d === 'range') { const gs = last.compare.groups.map(g => g.set); f.from = gs.map(g => g.from).filter(Boolean).sort()[0] || null; f.to = gs.map(g => g.to).filter(Boolean).sort().pop() || null; f.rangeLabel = null; }
      }
      if (last.intent === 'misses') f.result = 'Miss';
      if (last.intent === 'smash') f.result = 'Hit';
      Object.assign(phState, { range: 'all', grade: 'ALL', market: 'ALL', result: 'ALL', source: 'ALL', rank: 'ALL', search: '', day: '', view: 'picks', limit: 100 });
      const s = document.getElementById('ph-search'); if (s) s.value = '';
      phState.bot = { f, label: askLabel(f, state.todayKey) };
      renderPropHistory();
      const tbl = document.getElementById('ph-body');
      if (tbl && tbl.scrollIntoView) tbl.closest('.overflow-x-auto')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    function askClear() { askState.msgs = []; askState.ctx = {}; askState.greeted = false; renderAskBot(); }
    function renderAskBot(scroll) {
      const log = document.getElementById('ask-log');
      if (!log) return;
      if (!askState.msgs.length && !askState.greeted) {
        askState.greeted = true;
        const d = askData();
        const h = askHelp(d, d.recs.length ? `Ask me about the ${d.recs.length.toLocaleString()} tracked picks. Answers are worked out right here in your browser from the saved history: no API key, nothing sent anywhere.` : undefined);
        askState.msgs.push({ role: 'bot', html: h.html, chips: h.chips, table: null, last: null });
      }
      log.innerHTML = askState.msgs.map((m, mi) => m.role === 'user'
        ? `<div class="flex justify-end"><div class="max-w-[85%] px-3 py-1.5 rounded-2xl rounded-br-md bg-cyan-500/15 border border-cyan-500/30 text-xs text-cyan-50 whitespace-pre-wrap break-words">${askEsc(m.text)}</div></div>`
        : `<div class="flex justify-start"><div class="ask-bot-msg max-w-full sm:max-w-[92%] px-3 py-2 rounded-2xl rounded-bl-md bg-[#0D1320] border border-[#1B253A] text-xs text-gray-300 leading-relaxed">${m.html}${askTableHtml(m.table)}${m.chips && m.chips.length ? `<div class="flex flex-wrap gap-1.5 mt-2">${m.chips.map((c, ci) => `<button type="button" onclick="askChip(${mi}, ${ci})" class="px-2 py-1 rounded-lg ${c.apply ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300' : 'bg-[#07090F] border-[#1B253A] text-gray-300 hover:text-white'} border text-[11px] font-semibold transition">${askEsc(c.label)}</button>`).join('')}</div>` : ''}</div></div>`).join('');
      if (scroll) log.scrollTop = log.scrollHeight;
    }
