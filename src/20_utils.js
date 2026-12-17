    // =========================================================================
    // 2. PURE UTILITIES (no DOM, no network) — safe to unit-test in Node
    // =========================================================================
    function normalizeStr(s) {
      return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    }

    function normalizePlayerKey(name) {
      return normalizeStr(name)
        .replace(/['’.]/g, '')
        .replace(/\b(jr|sr|ii|iii|iv)\b/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function escapeHtml(s) {
      return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    const ESPN_ABBR_MAP = { GS: 'GSW', NO: 'NOP', NY: 'NYK', SA: 'SAS', UTAH: 'UTA', WSH: 'WAS', PHO: 'PHX', BRK: 'BKN' };
    function normalizeEspnAbbr(abbr) {
      const up = String(abbr || '').toUpperCase().trim();
      return ESPN_ABBR_MAP[up] || up;
    }

    function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
    // Unique ids even when several are made in the same millisecond.
    let __uidSeq = 0;
    function uid(prefix) { __uidSeq = (__uidSeq + 1) % 1e6; return `${prefix}_${Date.now().toString(36)}${__uidSeq.toString(36)}${Math.random().toString(36).slice(2, 7)}`; }
    function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
    function numOrNull(v) { const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : null; }
    function fmtNum(v, d = 1, suffix = '') { return isNum(v) ? `${v.toFixed(d)}${suffix}` : '—'; }
    function fmtSigned(v, d = 1, suffix = '') { return isNum(v) ? `${v >= 0 ? '+' : ''}${v.toFixed(d)}${suffix}` : '—'; }
    function fmtPct(p, d = 1) { return isNum(p) ? `${(p * 100).toFixed(d)}%` : '—'; }
    function mean(arr) { return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null; }
    function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

    // ---- Dates (YYYYMMDD keys) ----
    function pad2(n) { return String(n).padStart(2, '0'); }
    function localDateKey(d = new Date()) { return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`; }
    function dateKeyToLocalDate(key) {
      const k = String(key || '');
      return new Date(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8), 12, 0, 0);
    }
    function addDaysToKey(key, n) { const d = dateKeyToLocalDate(key); d.setDate(d.getDate() + n); return localDateKey(d); }
    function formatDateKey(key, opts = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) {
      if (!key || String(key).length !== 8) return '';
      return dateKeyToLocalDate(key).toLocaleDateString('en-US', opts);
    }
    const ET_DATE_FMT = (() => {
      try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }); }
      catch (e) { return null; }
    })();
    // NBA schedule dates are US-Eastern dates; ESPN game timestamps are UTC tip times.
    function etDateKey(iso) {
      if (!iso) return '';
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      if (ET_DATE_FMT) {
        const parts = ET_DATE_FMT.formatToParts(d);
        const get = (t) => parts.find(p => p.type === t)?.value || '';
        return `${get('year')}${get('month')}${get('day')}`;
      }
      const e = new Date(d.getTime() - 5 * 3600e3);
      return `${e.getUTCFullYear()}${pad2(e.getUTCMonth() + 1)}${pad2(e.getUTCDate())}`;
    }
    function formatLocalTime(iso) {
      const d = new Date(iso);
      return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    }
    function localTzLabel() {
      try { return new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(new Date()).find(p => p.type === 'timeZoneName')?.value || ''; }
      catch (e) { return ''; }
    }

    // ---- Deterministic PRNG (stable Monte Carlo between renders) ----
    function mulberry32(seed) {
      let a = seed >>> 0;
      return function () {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    function hashString(s) {
      let h = 2166136261;
      for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
      return h >>> 0;
    }

    async function mapLimit(items, limit, fn) {
      const results = new Array(items.length);
      let next = 0;
      const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
        while (next < items.length) {
          const idx = next++;
          try { results[idx] = await fn(items[idx], idx); } catch (e) { results[idx] = null; }
        }
      });
      await Promise.all(workers);
      return results;
    }

    function parseMadeAtt(s) {
      const parts = String(s ?? '').split('-');
      const made = parseFloat(parts[0]);
      const att = parseFloat(parts[1]);
      return [Number.isFinite(made) ? made : 0, Number.isFinite(att) ? att : 0];
    }
    function toNum(s) {
      const n = parseFloat(String(s ?? '').replace(/[^0-9.\-]/g, ''));
      return Number.isFinite(n) ? n : 0;
    }

    function computeMarketStat(statsObj, market) {
      if (!statsObj) return null;
      const m = String(market || '').toUpperCase().trim();
      const pts = +statsObj.pts || 0, reb = +statsObj.reb || 0, ast = +statsObj.ast || 0;
      const stl = +statsObj.stl || 0, blk = +statsObj.blk || 0, tpm = +statsObj.tpm || 0;
      if (m === 'PTS') return pts;
      if (m === 'REB') return reb;
      if (m === 'AST') return ast;
      if (m === '3PM') return tpm;
      if (m === 'STL') return stl;
      if (m === 'BLK') return blk;
      if (m === 'P+R') return pts + reb;
      if (m === 'P+A') return pts + ast;
      if (m === 'R+A') return reb + ast;
      if (m === 'PRA') return pts + reb + ast;
      if (m === 'S+B') return stl + blk;
      return null;
    }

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
