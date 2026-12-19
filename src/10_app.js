    // =========================================================================
    // 0. VERSION & CONFIG
    // =========================================================================
    const APP_VERSION = '2.3.0';
    const MODEL_VERSION = 'nfl-2.0';
    const ESPN_SITE = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl';
    // Every key is NFL-specific so the NBA terminal and this one can live on the same web address
    // (e.g. both on one GitHub Pages site) without overwriting each other's saved data.
    const STORE_KEYS = {
      state: 'ironclad.nfl.v1.state',
      box: 'ironclad.nfl.v1.box',
      rosters: 'ironclad.nfl.v1.rosters',
      theme: 'ironclad.nfl.theme',
      themeMotion: 'ironclad.nfl.themeMotion',
      appearance: 'ironclad.nfl.appearance'
    };
    const CALIBRATION_TARGET = 300;
    const DEFAULT_SETTINGS = {
      marketVigPct: 4.5,
      kellyFraction: 0.25,
      kellyCapPct: 5,
      proxyPrefix: '',
      autoTrack: true,
      learning: true,
      ladderMarginPct: 7,
      ladderStake: 10,
      gold: { window: 3, surgePct: 35, minTgtShare: 0.20, minCarShare: 0.50 }
    };

    // =========================================================================
    // 1. STATIC DATA — 32 teams + ESPN ids, markets, model priors
    // =========================================================================
    // [abbr, espnId, full name, nickname, conference, division, primary color]
    const NFL_TEAMS = [
      ['ARI', 22, 'Arizona Cardinals', 'Cardinals', 'NFC', 'West', '#97233F'], ['ATL', 1, 'Atlanta Falcons', 'Falcons', 'NFC', 'South', '#A71930'],
      ['BAL', 33, 'Baltimore Ravens', 'Ravens', 'AFC', 'North', '#241773'], ['BUF', 2, 'Buffalo Bills', 'Bills', 'AFC', 'East', '#00338D'],
      ['CAR', 29, 'Carolina Panthers', 'Panthers', 'NFC', 'South', '#0085CA'], ['CHI', 3, 'Chicago Bears', 'Bears', 'NFC', 'North', '#C83803'],
      ['CIN', 4, 'Cincinnati Bengals', 'Bengals', 'AFC', 'North', '#FB4F14'], ['CLE', 5, 'Cleveland Browns', 'Browns', 'AFC', 'North', '#FF3C00'],
      ['DAL', 6, 'Dallas Cowboys', 'Cowboys', 'NFC', 'East', '#003594'], ['DEN', 7, 'Denver Broncos', 'Broncos', 'AFC', 'West', '#FB4F14'],
      ['DET', 8, 'Detroit Lions', 'Lions', 'NFC', 'North', '#0076B6'], ['GB', 9, 'Green Bay Packers', 'Packers', 'NFC', 'North', '#FFB612'],
      ['HOU', 34, 'Houston Texans', 'Texans', 'AFC', 'South', '#A71930'], ['IND', 11, 'Indianapolis Colts', 'Colts', 'AFC', 'South', '#2E6FD3'],
      ['JAX', 30, 'Jacksonville Jaguars', 'Jaguars', 'AFC', 'South', '#D7A22A'], ['KC', 12, 'Kansas City Chiefs', 'Chiefs', 'AFC', 'West', '#E31837'],
      ['LAC', 24, 'Los Angeles Chargers', 'Chargers', 'AFC', 'West', '#0080C6'], ['LAR', 14, 'Los Angeles Rams', 'Rams', 'NFC', 'West', '#FFA300'],
      ['LV', 13, 'Las Vegas Raiders', 'Raiders', 'AFC', 'West', '#A5ACAF'], ['MIA', 15, 'Miami Dolphins', 'Dolphins', 'AFC', 'East', '#008E97'],
      ['MIN', 16, 'Minnesota Vikings', 'Vikings', 'NFC', 'North', '#7B4FB8'], ['NE', 17, 'New England Patriots', 'Patriots', 'AFC', 'East', '#C60C30'],
      ['NO', 18, 'New Orleans Saints', 'Saints', 'NFC', 'South', '#D3BC8D'], ['NYG', 19, 'New York Giants', 'Giants', 'NFC', 'East', '#3A6FD8'],
      ['NYJ', 20, 'New York Jets', 'Jets', 'AFC', 'East', '#1A8F5A'], ['PHI', 21, 'Philadelphia Eagles', 'Eagles', 'NFC', 'East', '#00A3AD'],
      ['PIT', 23, 'Pittsburgh Steelers', 'Steelers', 'AFC', 'North', '#FFB612'], ['SEA', 26, 'Seattle Seahawks', 'Seahawks', 'NFC', 'West', '#69BE28'],
      ['SF', 25, 'San Francisco 49ers', '49ers', 'NFC', 'West', '#AA0000'], ['TB', 27, 'Tampa Bay Buccaneers', 'Buccaneers', 'NFC', 'South', '#D50A0A'],
      ['TEN', 10, 'Tennessee Titans', 'Titans', 'AFC', 'South', '#4B92DB'], ['WSH', 28, 'Washington Commanders', 'Commanders', 'NFC', 'East', '#B33A3A']
    ];
    const TEAM = {};
    NFL_TEAMS.forEach(([abbr, id, name, nick, conf, div, color]) => { TEAM[abbr] = { abbr, id, name, nick, conf, div, color }; });
    const TEAM_ABBRS = NFL_TEAMS.map(t => t[0]);
    const ESPN_TEAM_ID_TO_ABBR = {};
    NFL_TEAMS.forEach(t => { ESPN_TEAM_ID_TO_ABBR[String(t[1])] = t[0]; });

    // Markets. kind: 'yards' (compound volume x per-play distribution), 'count' (negative binomial / Poisson), 'td' (rare counts)
    const MARKETS = {
      pass_yds: { label: 'Pass Yds', short: 'Pass Yds', pos: ['QB'], kind: 'yards', auto: true },
      pass_att: { label: 'Pass Attempts', short: 'Pass Att', pos: ['QB'], kind: 'count', auto: true },
      pass_cmp: { label: 'Completions', short: 'Cmp', pos: ['QB'], kind: 'count', auto: true },
      pass_td: { label: 'Pass TDs', short: 'Pass TD', pos: ['QB'], kind: 'td', auto: false },
      pass_int: { label: 'Interceptions', short: 'INT', pos: ['QB'], kind: 'td', auto: false },
      pass_rush_yds: { label: 'Pass+Rush Yds', short: 'Pass+Rush', pos: ['QB'], kind: 'yards', auto: true },
      rush_yds: { label: 'Rush Yds', short: 'Rush Yds', pos: ['QB', 'RB', 'WR'], kind: 'yards', auto: true },
      rush_att: { label: 'Rush Attempts', short: 'Rush Att', pos: ['QB', 'RB'], kind: 'count', auto: true },
      rec: { label: 'Receptions', short: 'Rec', pos: ['RB', 'WR', 'TE'], kind: 'count', auto: true },
      rec_yds: { label: 'Rec Yds', short: 'Rec Yds', pos: ['RB', 'WR', 'TE'], kind: 'yards', auto: true },
      rush_rec_yds: { label: 'Rush+Rec Yds', short: 'Rush+Rec', pos: ['RB', 'WR'], kind: 'yards', auto: true },
      atd: { label: 'Anytime TD', short: 'Anytime TD', pos: ['QB', 'RB', 'WR', 'TE'], kind: 'td', auto: false },
      k_pts: { label: 'Kicking Pts', short: 'Kick Pts', pos: ['K'], kind: 'count', auto: false }
    };
    const MARKET_KEYS = Object.keys(MARKETS);
    function marketLabel(m) { return MARKETS[m]?.short || m; }
    // Which markets each position gets in the projection sheet / deep-dive (in display order)
    const POS_MARKETS = {
      QB: ['pass_yds', 'pass_att', 'pass_cmp', 'pass_td', 'pass_int', 'rush_yds', 'pass_rush_yds', 'rush_att', 'atd'],
      RB: ['rush_yds', 'rush_att', 'rec', 'rec_yds', 'rush_rec_yds', 'atd'],
      WR: ['rec', 'rec_yds', 'rush_rec_yds', 'rush_yds', 'atd'],
      TE: ['rec', 'rec_yds', 'atd'],
      K: ['k_pts']
    };
    // Steadiness (projection ÷ its spread) needed for the A++ (strict) and A+ (relaxed) checklist item, per market.
    // Volume markets are naturally steadier than yards, so each market has its own bar (set near the top ~30% / ~55%
    // of what the model produces for a typical slate).
    const STEADY_BAR = {
      pass_att: [4.56, 4.48], pass_cmp: [3.98, 3.82], pass_yds: [2.92, 2.80], pass_rush_yds: [3.08, 2.98],
      rush_att: [3.0, 2.88], rush_yds: [1.92, 1.80], rush_rec_yds: [2.22, 2.08],
      rec: [1.88, 1.72], rec_yds: [1.42, 1.30], k_pts: [2.0, 1.8]
    };
    // Redistribution affinity: when a teammate at position X is out, how much of his volume each position soaks up.
    const TGT_AFFINITY = { WR: { WR: 1.0, TE: 0.65, RB: 0.35 }, TE: { TE: 1.0, WR: 0.7, RB: 0.5 }, RB: { RB: 1.0, WR: 0.35, TE: 0.5 } };
    const CAR_AFFINITY = { RB: { RB: 1.0, QB: 0.15, WR: 0.08 }, WR: { RB: 0.7, WR: 0.4, QB: 0.1 } };
    // Prior league numbers (replaced by live league averages once ESPN box scores load)
    const LEAGUE_PRIOR = {
      plays: 63.5, passRate: 0.595, sackRate: 0.068, tgtRatio: 0.935, pts: 22.3,
      cmpPct: 0.645, ypcmp: 10.9, tdPerAtt: 0.045, intPerAtt: 0.023,
      cr: { WR: 0.64, TE: 0.72, RB: 0.78 }, ypr: { WR: 12.6, TE: 10.6, RB: 7.6 }, recTdPerTgt: { WR: 0.042, TE: 0.048, RB: 0.025 },
      ypc: { RB: 4.3, QB: 5.4, WR: 6.5, TE: 4.0 }, rushTdPerCar: { RB: 0.031, QB: 0.045, WR: 0.02, TE: 0.05 },
      fgaPerGame: 1.75, fgPct: 0.84, xpPct: 0.95
    };
    // Per-play yardage spread (coefficient of variation of a single catch / carry / completion)
    const SEV_CV = { rec: { WR: 0.86, TE: 0.80, RB: 1.0 }, rush: { RB: 1.35, QB: 1.25, WR: 1.2, TE: 1.2 }, pass: 0.86 };
    // Game-level efficiency shock (log-sd): a whole game can go well or badly beyond play-to-play noise
    const GAME_SHOCK = { rec: 0.17, rush: 0.20, pass: 0.14 };
    // Negative-binomial size for opportunity counts (smaller = more game-to-game swing).
    // Used for QB attempts and QB / WR runs; targets and RB carries use COUNT_MIX below.
    const NB_SIZE = { tgt: 22, car: 22, att: 60, qbCar: 6 };
    // Targets (-> catches by exact binomial thinning) and RB carries: an ordinary game plus a small chance
    // he leaves early (injury, blowout) with a fraction of his usual volume. Fitted to real ESPN game logs:
    // 354 walk-forward receiver-games and 101 RB-games (2025 season + 2026 so far). Ordinary-game variance
    // = theta * mean + (a / sqrt(games of evidence) * mean)^2.
    const COUNT_MIX = {
      tgt: { theta: 1.1, a: 0.2, exitP: 0.05, exitFrac: 0.25 },
      car: { theta: 1.1, a: 0.4, exitP: 0.03, exitFrac: 0.3 }
    };

    // =========================================================================
    // 2. PURE UTILITIES (no DOM, no network) — safe to unit-test in Node
    // =========================================================================
    function normalizeStr(s) {
      return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    }
    function normalizePlayerKey(name) {
      return normalizeStr(name).replace(/['’.]/g, '').replace(/\b(jr|sr|ii|iii|iv|v)\b/g, '').replace(/\s+/g, ' ').trim();
    }
    function escapeHtml(s) {
      return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
    const NFL_ABBR_MAP = { WAS: 'WSH', JAC: 'JAX', LA: 'LAR', STL: 'LAR', OAK: 'LV', SD: 'LAC', LVR: 'LV', GNB: 'GB', KAN: 'KC', NWE: 'NE', NOR: 'NO', SFO: 'SF', TAM: 'TB' };
    function normalizeNflAbbr(abbr) {
      const up = String(abbr || '').toUpperCase().trim();
      return NFL_ABBR_MAP[up] || up;
    }
    function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
    let __uidSeq = 0;
    function uid(prefix) { __uidSeq = (__uidSeq + 1) % 1e6; return `${prefix}_${Date.now().toString(36)}${__uidSeq.toString(36)}${Math.random().toString(36).slice(2, 7)}`; }
    function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
    function numOrNull(v) { const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : null; }
    function fmtNum(v, d = 1, suffix = '') { return isNum(v) ? `${v.toFixed(d)}${suffix}` : '—'; }
    function fmtSigned(v, d = 1, suffix = '') { return isNum(v) ? `${v >= 0 ? '+' : ''}${v.toFixed(d)}${suffix}` : '—'; }
    function fmtPct(p, d = 1) { return isNum(p) ? `${(p * 100).toFixed(d)}%` : '—'; }
    function fmtMult(m) { return isNum(m) && m < 100 ? `${m.toFixed(2)}x` : '—'; }
    function mean(arr) { return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null; }
    function sum(arr) { let s = 0; for (const v of arr) s += v; return s; }
    function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
    function toNum(s) { const n = parseFloat(String(s ?? '').replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? n : 0; }
    // "28/43" or "2-14" -> [28, 43]
    function splitPair(s) {
      const parts = String(s ?? '').split(/[\/-]/);
      const a = parseFloat(parts[0]), b = parseFloat(parts[1]);
      return [Number.isFinite(a) ? a : 0, Number.isFinite(b) ? b : 0];
    }
    // Decimal multiplier <-> American odds
    function americanToMult(a) { const n = +a; if (!Number.isFinite(n) || n === 0 || Math.abs(n) < 100) return null; return n > 0 ? 1 + n / 100 : 1 + 100 / Math.abs(n); }
    function multToAmerican(m) { if (!(m > 1)) return null; return m >= 2 ? Math.round((m - 1) * 100) : Math.round(-100 / (m - 1)); }
    function fmtAmerican(m) { const a = multToAmerican(m); return a === null ? '—' : (a > 0 ? `+${a}` : `${a}`); }
    // A typed price: "1.85", "1.85x", "+120", "-135" -> decimal multiplier
    function parsePrice(v) {
      const s = String(v ?? '').trim().replace(/x$/i, '');
      if (!s) return null;
      const n = parseFloat(s);
      if (!Number.isFinite(n)) return null;
      if (/^[+-]/.test(s) && Math.abs(n) >= 100) return americanToMult(n);
      if (Math.abs(n) >= 100) return americanToMult(n);
      return n > 1 ? n : null;
    }

    // ---- Dates ----
    function pad2(n) { return String(n).padStart(2, '0'); }
    function localDateKey(d = new Date()) { return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`; }
    function dateKeyToLocalDate(key) { const k = String(key || ''); return new Date(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8), 12, 0, 0); }
    function formatDateKey(key, opts = { weekday: 'short', month: 'short', day: 'numeric' }) {
      if (!key || String(key).length !== 8) return '';
      return dateKeyToLocalDate(key).toLocaleDateString('en-US', opts);
    }
    const ET_DATE_FMT = (() => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }); } catch (e) { return null; } })();
    // Game dates are US-Eastern calendar dates; ESPN timestamps are UTC kickoffs.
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
    function formatLocalTime(iso) { const d = new Date(iso); return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }
    function formatKickoff(iso) {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      return `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
    }
    function localTzLabel() { try { return new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(new Date()).find(p => p.type === 'timeZoneName')?.value || ''; } catch (e) { return ''; } }

    // ---- NFL weeks ----
    // ord orders every game across seasons: regular-season week w -> season*100 + w; postseason round r -> season*100 + 50 + r
    function weekOrd(season, stype, week) { return (+season) * 100 + (+stype === 3 ? 50 : 0) + (+week); }
    function weekKey(season, stype, week) { return `${season}-${stype}-${pad2(week)}`; }
    function parseWeekKey(k) { const m = /^(\d{4})-(\d)-(\d{2})$/.exec(String(k || '')); return m ? { season: +m[1], stype: +m[2], week: +m[3] } : null; }
    function ordOfWeekKey(k) { const p = parseWeekKey(k); return p ? weekOrd(p.season, p.stype, p.week) : 0; }
    const POST_LABELS = { 1: 'Wild Card', 2: 'Divisional', 3: 'Conference', 4: 'Pro Bowl', 5: 'Super Bowl' };
    function weekLabel(k, short = false) {
      const p = parseWeekKey(k);
      if (!p) return '';
      if (p.stype === 3) return POST_LABELS[p.week] || `Playoffs ${p.week}`;
      return short ? `Wk ${p.week}` : `Week ${p.week}`;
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
    // Yield to the browser between chunks of heavy work
    function nextFrame() { return new Promise(r => setTimeout(r, 0)); }

    // ---- Stat lines ----
    // A player's game: { cmp, att, pYd, pTd, int, sk, car, rYd, rTd, rLg, rec, reYd, reTd, reLg, tgt, fgm, fga, xpm, xpa }
    function computeMarketStat(s, market) {
      if (!s) return null;
      const v = (k) => +s[k] || 0;
      switch (market) {
        case 'pass_yds': return v('pYd');
        case 'pass_att': return v('att');
        case 'pass_cmp': return v('cmp');
        case 'pass_td': return v('pTd');
        case 'pass_int': return v('int');
        case 'pass_rush_yds': return v('pYd') + v('rYd');
        case 'rush_yds': return v('rYd');
        case 'rush_att': return v('car');
        case 'rec': return v('rec');
        case 'rec_yds': return v('reYd');
        case 'rush_rec_yds': return v('rYd') + v('reYd');
        case 'atd': return v('rTd') + v('reTd');
        case 'k_pts': return 3 * v('fgm') + v('xpm');
        default: return null;
      }
    }
    function fmtLine(side, line, market) { return `${side === 'Under' ? 'u' : 'o'}${line} ${marketLabel(market)}`; }
    function hitRateAt(values, line, side) {
      let hits = 0, pushes = 0, n = 0;
      values.forEach(v => {
        if (!isNum(v)) return;
        n++;
        if (Math.abs(v - line) < 1e-9) { pushes++; return; }
        if (side === 'Under' ? v < line : v > line) hits++;
      });
      return { hits, pushes, n };
    }
    function fmtHit(h) { return h && h.n ? `${h.hits}/${h.n - h.pushes}` : '—'; }
    function hitRate(h) { return h && h.n - h.pushes > 0 ? h.hits / (h.n - h.pushes) : null; }

    // =========================================================================
    // 3. MODEL MATH (pure) — distributions, compound yardage, EV, Kelly,
    //    parlay correlation, calibration
    // =========================================================================
    function normalCDF(x) {
      const t = 1 / (1 + 0.2316419 * Math.abs(x));
      const d = 0.3989422804014327 * Math.exp(-x * x / 2);
      const p = d * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
      return x > 0 ? 1 - p : p;
    }
    function invNormalCDF(p) {
      if (!(p > 0)) return -Infinity;
      if (!(p < 1)) return Infinity;
      const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
      const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
      const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
      const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
      const pl = 0.02425, ph = 1 - pl;
      let q, r;
      if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
      if (p > ph) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
      q = p - 0.5; r = q * q;
      return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
    }

    // ---- Gamma function family (for per-play yardage) ----
    function lnGamma(z) {
      const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
      if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lnGamma(1 - z);
      z -= 1;
      let x = c[0];
      for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
      const t = z + g + 0.5;
      return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
    }
    // Regularized lower incomplete gamma P(a, x)
    function gammaP(a, x) {
      if (!(x > 0)) return 0;
      const lead = -x + a * Math.log(x) - lnGamma(a);
      if (x < a + 1) {
        let ap = a, s = 1 / a, del = s;
        for (let n = 0; n < 600; n++) { ap += 1; del *= x / ap; s += del; if (Math.abs(del) < Math.abs(s) * 1e-13) break; }
        return Math.min(1, s * Math.exp(lead));
      }
      const TINY = 1e-300;
      let b = x + 1 - a, c = 1 / TINY, d = 1 / b, h = d;
      for (let i = 1; i < 600; i++) {
        const an = -i * (i - a);
        b += 2;
        d = an * d + b; if (Math.abs(d) < TINY) d = TINY;
        c = b + an / c; if (Math.abs(c) < TINY) c = TINY;
        d = 1 / d;
        const del = d * c;
        h *= del;
        if (Math.abs(del - 1) < 1e-13) break;
      }
      return Math.max(0, 1 - Math.exp(lead) * h);
    }
    function gammaCdf(x, shape, scale) { return x <= 0 ? 0 : gammaP(shape, x / scale); }

    // ---- Discrete distribution objects: { type, pmf[], cdf[], kmax, mean, variance, sd } over 0..kmax ----
    function distFromPmf(pmfIn, type = 'pmf') {
      let pmf = Array.from(pmfIn, v => (v > 0 && Number.isFinite(v) ? v : 0));
      let total = 0;
      for (const v of pmf) total += v;
      if (!(total > 0)) pmf = [1], total = 1;
      // trim the far tail (keeps arrays short) but never below the mass
      let kmax = pmf.length - 1;
      while (kmax > 0 && pmf[kmax] / total < 1e-9) kmax--;
      pmf = pmf.slice(0, kmax + 1).map(v => v / total);
      const cdf = new Array(kmax + 1);
      let acc = 0, m = 0, m2 = 0;
      for (let k = 0; k <= kmax; k++) { acc += pmf[k]; cdf[k] = acc; m += k * pmf[k]; m2 += k * k * pmf[k]; }
      cdf[kmax] = 1;
      const variance = Math.max(0, m2 - m * m);
      return { type, pmf, cdf, kmax, mean: m, variance, sd: Math.sqrt(variance) };
    }
    // Whole-number counts: negative binomial when over-dispersed, else Poisson.
    function buildCountDist(meanVal, variance) {
      const mu = Math.max(0, +meanVal || 0);
      let v = Math.max(0, +variance || 0);
      if (mu <= 1e-9) return { type: 'point', mean: 0, variance: 0, sd: 0, pmf: [1], cdf: [1], kmax: 0 };
      const sdGuess = Math.sqrt(Math.max(v, mu));
      const kmax = Math.max(12, Math.ceil(mu + 12 * sdGuess + 10));
      const pmf = new Array(kmax + 1);
      let type;
      if (v > mu * 1.02) {
        type = 'nb';
        const r = (mu * mu) / (v - mu), p = r / (r + mu), log1mp = Math.log(1 - p);
        let logp = r * Math.log(p);
        pmf[0] = Math.exp(logp);
        for (let k = 1; k <= kmax; k++) { logp += Math.log((k - 1 + r) / k) + log1mp; pmf[k] = Math.exp(logp); }
      } else {
        type = 'poisson';
        let logp = -mu;
        pmf[0] = Math.exp(logp);
        for (let k = 1; k <= kmax; k++) { logp += Math.log(mu / k); pmf[k] = Math.exp(logp); }
      }
      return distFromPmf(pmf, type);
    }
    // Plain pmf array over 0..kmax from a mean and variance: negative binomial when over-dispersed,
    // a binomial (two neighbouring n's mixed) when under-dispersed, Poisson in between.
    function countPmfArray(meanVal, variance, kmax) {
      const out = new Float64Array(kmax + 1);
      const mu = Math.max(0, +meanVal || 0);
      if (!(mu > 1e-9)) { out[0] = 1; return out; }
      const v = Math.max(1e-6, +variance || 0);
      if (v > mu * 1.02) {
        const r = (mu * mu) / (v - mu), p = r / (r + mu), log1mp = Math.log(1 - p);
        let logp = r * Math.log(p);
        out[0] = Math.exp(logp);
        for (let k = 1; k <= kmax; k++) { logp += Math.log((k - 1 + r) / k) + log1mp; out[k] = Math.exp(logp); }
      } else if (v < mu * 0.98) {
        const q = 1 - v / mu, n = mu / q, n0 = Math.max(1, Math.floor(n)), w = Math.min(1, Math.max(0, n - n0));
        const addBinom = (nn, weight) => {
          const p = Math.min(1, mu / nn);
          if (weight <= 0) return;
          if (p >= 1) { if (nn <= kmax) out[nn] += weight; return; }
          let logp = nn * Math.log(1 - p);
          const lr = Math.log(p / (1 - p));
          for (let k = 0; k <= Math.min(nn, kmax); k++) { if (k > 0) logp += Math.log((nn - k + 1) / k) + lr; out[k] += weight * Math.exp(logp); }
        };
        addBinom(n0, 1 - w); addBinom(n0 + 1, w);
      } else {
        let logp = -mu;
        out[0] = Math.exp(logp);
        for (let k = 1; k <= kmax; k++) { logp += Math.log(mu / k); out[k] = Math.exp(logp); }
      }
      return out;
    }
    // Binomial thinning: each of T opportunities succeeds with probability p (targets -> catches)
    function thinPmf(pmfT, p) {
      const K = pmfT.length - 1, out = new Float64Array(K + 1);
      const pp = Math.min(1, Math.max(0, p));
      if (pp >= 1) { for (let t = 0; t <= K; t++) out[t] = pmfT[t]; return out; }
      if (pp <= 0) { out[0] = 1; return out; }
      const lp = Math.log(pp), lq = Math.log(1 - pp);
      for (let t = 0; t <= K; t++) {
        const w = pmfT[t];
        if (!(w > 1e-15)) continue;
        let logc = 0;   // log C(t, k)
        for (let k = 0; k <= t; k++) {
          if (k > 0) logc += Math.log((t - k + 1) / k);
          out[k] += w * Math.exp(logc + k * lp + (t - k) * lq);
        }
      }
      return out;
    }
    function distCdf(dist, k) { if (k < 0) return 0; if (k >= dist.kmax) return 1; return dist.cdf[Math.floor(k)]; }
    function distPmf(dist, k) { if (k < 0 || k > dist.kmax || k !== Math.floor(k)) return 0; return dist.pmf[k]; }
    function distQuantile(dist, q) { for (let k = 0; k <= dist.kmax; k++) if (dist.cdf[k] >= q) return k; return dist.kmax; }

    // Per-play yardage as a gamma, discretized to whole yards: f[j] = P(j - 0.5 < X <= j + 0.5)
    // The first two bins use the exact CDF (the density can spike at 0 for very skewed per-carry yards);
    // later bins use the density at the bin centre (error < 0.1% of a bin) and are renormalized.
    function discreteGamma(meanVal, cv, maxJ = 140) {
      const m = Math.max(0.3, meanVal), k = 1 / Math.max(0.05, cv * cv), theta = m / k;
      const c0 = gammaCdf(0.5, k, theta), c1 = gammaCdf(1.5, k, theta);
      const f = [c0, Math.max(0, c1 - c0)];
      const lnNorm = -lnGamma(k) - k * Math.log(theta);
      let tail = 0;
      for (let j = 2; j <= maxJ; j++) {
        const d = Math.exp(lnNorm + (k - 1) * Math.log(j) - j / theta);
        f.push(d);
        tail += d;
        if (j > 2 * m && d < 1e-8) break;
      }
      const want = Math.max(0, 1 - c1);
      if (tail > 0) for (let j = 2; j < f.length; j++) f[j] *= want / tail;
      return f;
    }
    // Panjer recursion: exact distribution of S = X1 + ... + XN for N in the (a,b,0) class
    // (Poisson / negative binomial given by mean & variance) and i.i.d. whole-yard severities f.
    function panjer(countMean, countVar, f, yMax) {
      const g = new Float64Array(yMax + 1);
      if (!(countMean > 1e-9)) { g[0] = 1; return g; }
      const f0 = f[0], J = f.length - 1;
      let a, b;
      if (countVar > countMean * 1.0001) {
        const r = countMean * countMean / (countVar - countMean), p = r / (r + countMean), q = 1 - p;
        a = q; b = (r - 1) * q;
        g[0] = Math.exp(r * (Math.log(p) - Math.log(1 - q * f0)));
      } else {
        a = 0; b = countMean;
        g[0] = Math.exp(-countMean * (1 - f0));
      }
      const denom = 1 - a * f0;
      for (let y = 1; y <= yMax; y++) {
        let s = 0;
        const jm = Math.min(y, J);
        for (let j = 1; j <= jm; j++) s += (a + b * j / y) * f[j] * g[y - j];
        g[y] = s / denom;
      }
      return g;
    }
    // Yardage for a game: N plays (count mean/variance) x per-play gamma yards (mean, cv),
    // mixed over a game-level efficiency shock (3-point Gauss-Hermite on a log-normal multiplier).
    function compoundYards({ nMean, nVar, sevMean, sevCv, shock = 0.15 }) {
      if (!(nMean > 1e-6) || !(sevMean > 0)) return distFromPmf([1], 'compound');
      const sdApprox = Math.sqrt(nMean * (sevMean * sevCv) ** 2 + Math.max(nVar, nMean) * sevMean ** 2) * (1 + shock);
      const yMax = Math.min(1000, Math.ceil(nMean * sevMean + 7.5 * sdApprox + 25));
      const s3 = Math.sqrt(3) * shock;
      const nodes = shock > 0 ? [[Math.exp(-s3), 1 / 6], [1, 2 / 3], [Math.exp(s3), 1 / 6]] : [[1, 1]];
      const norm = nodes.reduce((acc, [m, w]) => acc + m * w, 0);
      const out = new Float64Array(yMax + 1);
      nodes.forEach(([m, w]) => {
        const f = discreteGamma(sevMean * m / norm, sevCv);
        const g = panjer(nMean, nVar, f, yMax);
        for (let y = 0; y <= yMax; y++) out[y] += w * g[y];
      });
      return distFromPmf(out, 'compound');
    }
    // Sum of two independent whole-number stats
    function convolveDists(d1, d2) {
      const n = Math.min(1400, d1.kmax + d2.kmax);
      const out = new Float64Array(n + 1);
      for (let i = 0; i <= d1.kmax; i++) {
        const p = d1.pmf[i];
        if (p < 1e-12) continue;
        const jm = Math.min(d2.kmax, n - i);
        for (let j = 0; j <= jm; j++) out[i + j] += p * d2.pmf[j];
      }
      return distFromPmf(out, 'sum');
    }
    // k * X for a whole-number stat (e.g. 3 points per field goal)
    function scaleCountDist(d, k) {
      const out = new Float64Array(d.kmax * k + 1);
      for (let i = 0; i <= d.kmax; i++) out[i * k] += d.pmf[i];
      return distFromPmf(out, 'scaled');
    }
    // Learned correction on a yardage distribution: Y' = c * (mu + sqrt(s) * (Y - mu)), re-gridded to whole yards
    function transformDist(d, c = 1, s = 1) {
      if (Math.abs(c - 1) < 1e-9 && Math.abs(s - 1) < 1e-9) return d;
      const mu = d.mean, rs = Math.sqrt(Math.max(0.05, s));
      const maxV = Math.ceil(c * (mu + rs * (d.kmax - mu))) + 2;
      const out = new Float64Array(Math.max(2, maxV + 1));
      for (let y = 0; y <= d.kmax; y++) {
        const p = d.pmf[y];
        if (!(p > 0)) continue;
        const v = Math.max(0, c * (mu + rs * (y - mu)));
        const lo = Math.floor(v), w = v - lo;
        out[lo] += p * (1 - w);
        if (lo + 1 < out.length) out[lo + 1] += p * w; else out[lo] += p * w;
      }
      return distFromPmf(out, d.type);
    }
    // Win / push / lose at a line. Whole-number lines can push.
    function lineOutcomeProbs(dist, line, side) {
      const L = +line;
      const isInt = Math.abs(L - Math.round(L)) < 1e-9;
      let win, push = 0;
      if (side === 'Under') {
        if (isInt) { push = distPmf(dist, Math.round(L)); win = distCdf(dist, Math.round(L) - 1); }
        else win = distCdf(dist, Math.floor(L));
      } else {
        if (isInt) { push = distPmf(dist, Math.round(L)); win = 1 - distCdf(dist, Math.round(L)); }
        else win = 1 - distCdf(dist, Math.floor(L));
      }
      win = clamp(win, 0, 1);
      push = clamp(push, 0, 1 - win);
      return { win, push, lose: Math.max(0, 1 - win - push) };
    }

    function expectedValue(win, push, mult) { return win * mult + push - 1; }
    function kellyFull(win, push, mult) {
      const b = mult - 1;
      if (!(b > 0)) return 0;
      const lose = Math.max(0, 1 - win - push);
      return Math.max(0, (b * win - lose) / b);
    }
    function fairMultiplier(win, push = 0) { return win > 0 ? (1 - push) / win : Infinity; }
    function devigProb(mult, vigPct) { if (!(mult > 1)) return null; return clamp((1 / mult) / (1 + (Math.max(0, +vigPct || 0)) / 100), 0.001, 0.999); }

    // ---- Correlation between parlay legs (stat outcomes; Unders handled in the simulation) ----
    const LEG_GROUP = { pass_yds: 'pass', pass_att: 'pass', pass_cmp: 'pass', pass_rush_yds: 'pass', pass_td: 'passTd', pass_int: 'int', rush_yds: 'rush', rush_att: 'rush', rec: 'recv', rec_yds: 'recv', rush_rec_yds: 'both', atd: 'td', k_pts: 'kick' };
    const SAME_PLAYER_CORR = {
      'pass_yds|pass_cmp': 0.78, 'pass_yds|pass_att': 0.58, 'pass_att|pass_cmp': 0.82, 'pass_yds|pass_td': 0.45, 'pass_yds|pass_rush_yds': 0.92,
      'pass_rush_yds|rush_yds': 0.35, 'pass_att|pass_int': 0.22, 'pass_cmp|pass_td': 0.35, 'pass_td|pass_rush_yds': 0.45,
      'rec|rec_yds': 0.72, 'rec_yds|rush_rec_yds': 0.7, 'rec|rush_rec_yds': 0.5, 'rush_yds|rush_att': 0.72, 'rush_yds|rush_rec_yds': 0.75,
      'rush_att|rush_rec_yds': 0.55, 'atd|rush_yds': 0.32, 'atd|rec_yds': 0.32, 'atd|rush_rec_yds': 0.35, 'rec|atd': 0.22
    };
    const SAME_TEAM_CORR = {
      'pass|recv': 0.40, 'pass|both': 0.22, 'passTd|td': 0.25, 'pass|td': 0.15, 'pass|rush': -0.12, 'rush|recv': -0.08, 'rush|rush': -0.22,
      'recv|recv': 0.03, 'both|both': -0.05, 'td|td': 0.05, 'kick|pass': 0.15, 'kick|recv': 0.12, 'kick|rush': 0.12, 'kick|both': 0.12, 'kick|td': -0.04, 'passTd|recv': 0.25
    };
    const OPP_CORR = { 'pass|pass': 0.20, 'pass|recv': 0.15, 'recv|recv': 0.10, 'pass|rush': 0.08, 'rush|recv': 0.06, 'td|td': 0.08, 'passTd|passTd': 0.15 };
    function pairKey(a, b) { return a < b ? `${a}|${b}` : `${b}|${a}`; }
    function samePlayer(a, b) {
      if (a.athleteId && b.athleteId) return String(a.athleteId) === String(b.athleteId);
      return normalizePlayerKey(a.player) === normalizePlayerKey(b.player);
    }
    function sameGame(a, b) {
      if (a.eventId && b.eventId) return String(a.eventId) === String(b.eventId);
      return [a.team, a.opp].sort().join('|') === [b.team, b.opp].sort().join('|') && (a.weekKey || '') === (b.weekKey || '');
    }
    function legCorrelation(a, b) {
      if (!a || !b) return 0;
      if (samePlayer(a, b)) return a.market === b.market ? 0.95 : (SAME_PLAYER_CORR[pairKey(a.market, b.market)] ?? 0.35);
      if (!sameGame(a, b)) return 0;
      const ga = LEG_GROUP[a.market] || 'other', gb = LEG_GROUP[b.market] || 'other';
      if (a.team === b.team) return SAME_TEAM_CORR[pairKey(ga, gb)] ?? 0.05;
      return OPP_CORR[pairKey(ga, gb)] ?? 0.05;
    }
    function choleskyLower(M) {
      const n = M.length;
      const L = Array.from({ length: n }, () => new Array(n).fill(0));
      for (let i = 0; i < n; i++) {
        for (let j = 0; j <= i; j++) {
          let s = M[i][j];
          for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
          if (i === j) { if (s <= 1e-10) return null; L[i][j] = Math.sqrt(s); }
          else L[i][j] = s / L[j][j];
        }
      }
      return L;
    }
    function gaussianDraw(rand) {
      let u = 0, v = 0;
      while (u === 0) u = rand();
      while (v === 0) v = rand();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    }
    // legs: [{ win, push, mult, side, player, athleteId, team, opp, eventId, market, line }]
    function simulateParlay(legs, opts = {}) {
      const n = legs.length;
      if (!n) return null;
      const indepWin = legs.reduce((a, l) => a * l.win, 1);
      let M = legs.map((a, i) => legs.map((b, j) => (i === j ? 1 : legCorrelation(a, b))));
      const correlated = M.some((row, i) => row.some((v, j) => j !== i && Math.abs(v) > 1e-9));
      if (!correlated) {
        let pNoLoss = 1, eRet = 1;
        legs.forEach(l => { pNoLoss *= (l.win + l.push); eRet *= (l.win * l.mult + l.push); });
        return { pAllWin: indepWin, pNoLoss, expectedReturn: eRet, indepWin, correlated: false, draws: 0, matrix: M };
      }
      let L = choleskyLower(M);
      let guard = 0;
      while (!L && guard++ < 12) { M = M.map((row, i) => row.map((v, j) => (i === j ? 1 : v * 0.8))); L = choleskyLower(M); }
      if (!L) L = M.map((row, i) => row.map((_, j) => (i === j ? 1 : 0)));
      const N = opts.draws || 20000;
      const seed = opts.seed ?? hashString(legs.map(l => `${l.player}|${l.market}|${l.side}|${l.line}|${l.mult}`).join('#'));
      const rand = mulberry32(seed);
      const e = new Array(n);
      let allWin = 0, noLoss = 0, payoutSum = 0;
      for (let s = 0; s < N; s++) {
        for (let i = 0; i < n; i++) e[i] = gaussianDraw(rand);
        let lost = false, mult = 1, wins = 0;
        for (let i = 0; i < n; i++) {
          let zi = 0;
          for (let k = 0; k <= i; k++) zi += L[i][k] * e[k];
          const u = normalCDF(zi);
          const leg = legs[i];
          let outcome;
          if (leg.side === 'Under') outcome = u < leg.win ? 'W' : (u < leg.win + leg.push ? 'P' : 'L');
          else outcome = u > 1 - leg.win ? 'W' : (u > 1 - leg.win - leg.push ? 'P' : 'L');
          if (outcome === 'L') { lost = true; break; }
          if (outcome === 'W') { mult *= leg.mult; wins++; }
        }
        if (!lost) { noLoss++; payoutSum += mult; if (wins === n) allWin++; }
      }
      return { pAllWin: allWin / N, pNoLoss: noLoss / N, expectedReturn: payoutSum / N, indepWin, correlated: true, draws: N, matrix: M };
    }

    // ---- Calibration ----
    function brierScore(pairs) { if (!pairs.length) return null; return pairs.reduce((s, x) => s + (x.p - x.y) ** 2, 0) / pairs.length; }
    function logLoss(pairs) {
      if (!pairs.length) return null;
      return -pairs.reduce((s, x) => { const p = clamp(x.p, 1e-4, 1 - 1e-4); return s + (x.y ? Math.log(p) : Math.log(1 - p)); }, 0) / pairs.length;
    }
    const RELIABILITY_EDGES = [0, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 1.0001];
    function reliabilityBuckets(pairs, edges = RELIABILITY_EDGES) {
      return edges.slice(0, -1).map((lo, i) => {
        const hi = edges[i + 1];
        const inB = pairs.filter(x => x.p >= lo && x.p < hi);
        const n = inB.length;
        return { lo, hi, n, avgP: n ? inB.reduce((s, x) => s + x.p, 0) / n : null, hitRate: n ? inB.reduce((s, x) => s + x.y, 0) / n : null };
      });
    }
    // Flat 1-unit singles: what the model expected vs what happened (pushes excluded)
    function unitsSummary(legs) {
      let exp = 0, act = 0, n = 0;
      legs.forEach(l => {
        if (!isNum(l.modelProb) || !(+l.mult > 1)) return;
        if (l.status !== 'Hit' && l.status !== 'Miss') return;
        const pCond = clamp(l.modelProb / Math.max(1e-6, 1 - (+l.pushProb || 0)), 0, 1);
        n++;
        exp += pCond * +l.mult - 1;
        act += l.status === 'Hit' ? +l.mult - 1 : -1;
      });
      return { n, exp, act };
    }

    // =========================================================================
    // 3B. ESPN RESPONSE PARSERS (pure) — calendar, scoreboard, box score,
    //     roster, depth chart. Field names checked against live ESPN NFL JSON.
    // =========================================================================
    // Canonical availability: Active | Questionable | Doubtful | Out | IR
    function canonStatus(raw) {
      const s = String(raw || '').toLowerCase();
      if (!s || s === 'active' || /probable/.test(s)) return 'Active';
      if (/questionable/.test(s)) return 'Questionable';
      if (/doubtful/.test(s)) return 'Doubtful';
      if (/injured reserve|\bir\b|reserve|pup|physically unable|non-football|nfi|suspend|commissioner/.test(s)) return 'IR';
      if (/out/.test(s)) return 'Out';
      return 'Active';
    }
    function isUnavailable(status) { return status === 'Out' || status === 'IR'; }

    function parseNflCalendar(sb) {
      const season = { year: +sb?.season?.year || null, type: +sb?.season?.type || null };
      const week = +sb?.week?.number || null;
      const cal = (Array.isArray(sb?.leagues?.[0]?.calendar) ? sb.leagues[0].calendar : [])
        .filter(c => c && typeof c === 'object')
        .map(c => ({
          stype: +c.value || 0, label: String(c.label || ''), start: c.startDate || '', end: c.endDate || '',
          weeks: (Array.isArray(c.entries) ? c.entries : []).map(e => ({ week: +e.value || 0, label: String(e.label || ''), alt: String(e.alternateLabel || ''), detail: String(e.detail || ''), start: e.startDate || '', end: e.endDate || '' })).filter(w => w.week > 0)
        }))
        .filter(c => c.stype > 0);
      return { season, week, calendar: cal };
    }

    // ESPN odds object -> { spreadHome (home line, negative = home favored), total, fav, text, provider }
    function parseNflOdds(o, home, away) {
      const out = { spreadHome: null, total: null, fav: null, text: '', provider: '' };
      if (!o || typeof o !== 'object') return out;
      out.provider = String(o.provider?.name || o.provider?.displayName || '');
      const tot = numOrNull(o.overUnder);
      if (isNum(tot) && tot > 0) out.total = tot;
      else {
        const t = /(\d+(?:\.\d+)?)/.exec(String(o.total?.over?.close?.line || o.total?.over?.open?.line || ''));
        if (t) out.total = +t[1];
      }
      const det = String(o.details || '').trim();
      out.text = det;
      if (/^(even|pk|pick)/i.test(det)) { out.spreadHome = 0; return out; }
      const m = /^([A-Za-z]{2,4})\s*([+-]?\d+(?:\.\d+)?)$/.exec(det);
      if (m) {
        const fav = normalizeNflAbbr(m[1]);
        const s = Math.abs(parseFloat(m[2]));
        if (fav === home) { out.fav = home; out.spreadHome = -s; }
        else if (fav === away) { out.fav = away; out.spreadHome = s; }
      }
      if (out.spreadHome === null) {
        let sp = numOrNull(o.spread);
        if (!isNum(sp)) { const pl = /([+-]?\d+(?:\.\d+)?)/.exec(String(o.pointSpread?.home?.close?.line || o.pointSpread?.home?.open?.line || '')); if (pl) sp = +pl[1]; }
        if (isNum(sp)) {
          // ESPN's `spread` is the home team's line; use the favorite flags when they disagree in sign
          const homeFav = o.homeTeamOdds?.favorite === true, awayFav = o.awayTeamOdds?.favorite === true;
          if (homeFav && sp > 0) sp = -sp;
          if (awayFav && sp < 0) sp = -sp;
          out.spreadHome = sp;
          out.fav = sp < 0 ? home : sp > 0 ? away : null;
        }
      }
      return out;
    }

    function parseNflWeather(w) {
      if (!w || typeof w !== 'object') return null;
      const temp = numOrNull(w.temperature ?? w.highTemperature);
      const cond = numOrNull(w.conditionId);
      const text = String(w.displayValue || w.description || '');
      const gust = numOrNull(w.gust ?? w.windSpeed);
      if (!isNum(temp) && !isNum(cond) && !text) return null;
      return { temp, cond, text, gust };
    }
    // AccuWeather condition ids used by ESPN: rain 12–18, 26, 29 · snow/ice 19–25, 29, 43–44 · windy 32
    function weatherKind(wx) {
      if (!wx) return 'none';
      const c = wx.cond, t = String(wx.text || '').toLowerCase();
      if ((isNum(c) && ((c >= 19 && c <= 25) || c === 43 || c === 44)) || /snow|flurr|sleet|ice/.test(t)) return 'snow';
      if ((isNum(c) && ((c >= 12 && c <= 18) || c === 26 || c === 29 || c === 39 || c === 40 || c === 41 || c === 42)) || /rain|shower|storm|drizzle/.test(t)) return 'rain';
      if ((isNum(c) && c === 32) || /wind/.test(t) || (isNum(wx.gust) && wx.gust >= 20)) return 'wind';
      if (isNum(wx.temp) && wx.temp <= 25) return 'cold';
      return 'clear';
    }

    function parseNflScoreboard(sb) {
      const topSeason = sb?.season || {}, topWeek = +sb?.week?.number || null;
      const games = [];
      (Array.isArray(sb?.events) ? sb.events : []).forEach(ev => {
        const comp = ev?.competitions?.[0];
        if (!comp) return;
        const cs = Array.isArray(comp.competitors) ? comp.competitors : [];
        const h = cs.find(c => c.homeAway === 'home'), a = cs.find(c => c.homeAway === 'away');
        if (!h || !a) return;
        const home = normalizeNflAbbr(h.team?.abbreviation), away = normalizeNflAbbr(a.team?.abbreviation);
        const rec = (c) => { const rs = Array.isArray(c.records) ? c.records : []; return (rs.find(r => r.type === 'total' || r.name === 'overall') || rs[0])?.summary || ''; };
        const odds = parseNflOdds(Array.isArray(comp.odds) && comp.odds.length ? comp.odds[0] : null, home, away);
        const st = ev?.status?.type || comp?.status?.type || {};
        const season = +ev?.season?.year || +topSeason.year || null;
        const stype = +ev?.season?.type || +topSeason.type || null;
        const week = +ev?.week?.number || topWeek;
        const venue = comp.venue || {};
        games.push({
          eventId: String(ev.id ?? ''), season, stype, week, weekKey: season && stype && week ? weekKey(season, stype, week) : '',
          kickoff: ev.date || comp.date || '', dateKey: etDateKey(ev.date || comp.date), state: st.state || 'pre', completed: !!st.completed,
          shortDetail: st.shortDetail || '', detail: st.detail || '',
          away, home, awayScore: numOrNull(a.score), homeScore: numOrNull(h.score), awayRec: rec(a), homeRec: rec(h),
          spreadHome: odds.spreadHome, total: odds.total, fav: odds.fav, oddsText: odds.text, provider: odds.provider,
          indoor: typeof venue.indoor === 'boolean' ? venue.indoor : null, venue: venue.fullName || '', city: [venue.address?.city, venue.address?.state].filter(Boolean).join(', '),
          neutral: !!comp.neutralSite, weather: parseNflWeather(ev.weather || comp.weather),
          broadcast: (Array.isArray(comp.broadcasts) ? comp.broadcasts.flatMap(b => b.names || []) : []).join('/')
        });
      });
      return games.sort((x, y) => new Date(x.kickoff) - new Date(y.kickoff));
    }

    // Spread from one team's view (negative = favored) and implied points from spread + total
    function teamSpread(game, abbr) {
      if (!game || !isNum(game.spreadHome)) return null;
      return abbr === game.home ? game.spreadHome : -game.spreadHome;
    }
    function impliedPoints(game, abbr) {
      const sp = teamSpread(game, abbr);
      if (!isNum(sp) || !isNum(game?.total)) return null;
      return game.total / 2 - sp / 2;
    }

    const BOX_MAP = {
      passing: { 'completions/passingAttempts': ['cmp', 'att'], passingYards: 'pYd', passingTouchdowns: 'pTd', interceptions: 'int', 'sacks-sackYardsLost': ['sk', null] },
      rushing: { rushingAttempts: 'car', rushingYards: 'rYd', rushingTouchdowns: 'rTd', longRushing: 'rLg' },
      receiving: { receptions: 'rec', receivingYards: 'reYd', receivingTouchdowns: 'reTd', longReception: 'reLg', receivingTargets: 'tgt' },
      kicking: { 'fieldGoalsMade/fieldGoalAttempts': ['fgm', 'fga'], 'extraPointsMade/extraPointAttempts': ['xpm', 'xpa'] }
    };
    const BOX_LABELS = {
      passing: { 'C/ATT': ['cmp', 'att'], YDS: 'pYd', TD: 'pTd', INT: 'int', SACKS: ['sk', null] },
      rushing: { CAR: 'car', YDS: 'rYd', TD: 'rTd', LONG: 'rLg' },
      receiving: { REC: 'rec', YDS: 'reYd', TD: 'reTd', LONG: 'reLg', TGTS: 'tgt' },
      kicking: { FG: ['fgm', 'fga'], XP: ['xpm', 'xpa'] }
    };
    const STAT_KEYS = ['cmp', 'att', 'pYd', 'pTd', 'int', 'sk', 'car', 'rYd', 'rTd', 'rLg', 'rec', 'reYd', 'reTd', 'reLg', 'tgt', 'fgm', 'fga', 'xpm', 'xpa'];
    function emptyLine() { const o = {}; STAT_KEYS.forEach(k => { o[k] = 0; }); return o; }
    function athleteIdFrom(a) {
      if (!a) return '';
      if (a.id != null && a.id !== '') return String(a.id);
      const links = Array.isArray(a.links) ? a.links : [];
      for (const l of links) { const m = /\/id\/(\d+)/.exec(String(l?.href || '')); if (m) return m[1]; }
      const r = /athletes\/(\d+)/.exec(String(a.$ref || ''));
      return r ? r[1] : '';
    }

    // ESPN /summary -> one finished (or live) game: header, closing odds, weather, injuries and every player's line
    function parseNflSummary(sum) {
      const comp = sum?.header?.competitions?.[0] || {};
      const cs = Array.isArray(comp.competitors) ? comp.competitors : [];
      const h = cs.find(c => c.homeAway === 'home') || {}, a = cs.find(c => c.homeAway === 'away') || {};
      const home = normalizeNflAbbr(h.team?.abbreviation), away = normalizeNflAbbr(a.team?.abbreviation);
      const st = comp.status?.type || {};
      const odds = parseNflOdds(Array.isArray(sum?.pickcenter) && sum.pickcenter.length ? sum.pickcenter[0] : (Array.isArray(sum?.odds) && sum.odds.length ? sum.odds[0] : null), home, away);
      const players = {};
      const teamTargets = {};
      let hasTargets = false;
      (Array.isArray(sum?.boxscore?.players) ? sum.boxscore.players : []).forEach(tb => {
        const team = normalizeNflAbbr(tb?.team?.abbreviation);
        (Array.isArray(tb?.statistics) ? tb.statistics : []).forEach(cat => {
          const name = String(cat?.name || '').toLowerCase();
          if (!BOX_MAP[name]) return;
          const keys = Array.isArray(cat.keys) ? cat.keys : [];
          const labels = (Array.isArray(cat.labels) ? cat.labels : []).map(l => String(l).toUpperCase());
          const useKeys = keys.length && keys.some(k => BOX_MAP[name][k]);
          const cols = (useKeys ? keys : labels).map(k => (useKeys ? BOX_MAP[name][k] : BOX_LABELS[name][k]) || null);
          if (name === 'receiving' && cols.some(c => c === 'tgt')) {
            hasTargets = true;
            // the totals row counts every target, including ones to players without a catch
            const ti = cols.indexOf('tgt'), tot = Array.isArray(cat.totals) ? cat.totals : [];
            if (ti >= 0 && tot.length > ti && toNum(tot[ti]) > 0) teamTargets[team] = toNum(tot[ti]);
          }
          (Array.isArray(cat.athletes) ? cat.athletes : []).forEach(en => {
            const id = athleteIdFrom(en?.athlete);
            if (!id) return;
            const stats = Array.isArray(en?.stats) ? en.stats : [];
            const p = players[id] || (players[id] = { id, name: en.athlete.displayName || en.athlete.fullName || '', team, ...emptyLine() });
            cols.forEach((c, i) => {
              if (!c) return;
              if (Array.isArray(c)) { const [x, y] = splitPair(stats[i]); if (c[0]) p[c[0]] = x; if (c[1]) p[c[1]] = y; }
              else p[c] = toNum(stats[i]);
            });
          });
        });
      });
      const injuries = [];
      (Array.isArray(sum?.injuries) ? sum.injuries : []).forEach(t => {
        const team = normalizeNflAbbr(t?.team?.abbreviation);
        (Array.isArray(t?.injuries) ? t.injuries : []).forEach(i => {
          const ath = i?.athlete || {};
          injuries.push({ team, id: athleteIdFrom(ath), name: ath.displayName || '', pos: ath.position?.abbreviation || '', status: canonStatus(i.status), raw: String(i.status || ''), type: String(i.details?.type || i.type?.description || '') });
        });
      });
      return {
        eventId: String(sum?.header?.id || comp.id || ''),
        season: +sum?.header?.season?.year || null, stype: +sum?.header?.season?.type || null, week: +sum?.header?.week || null,
        kickoff: comp.date || '', state: st.state || '', completed: !!st.completed, shortDetail: st.shortDetail || '',
        home, away, homeScore: numOrNull(h.score), awayScore: numOrNull(a.score),
        spreadHome: odds.spreadHome, total: odds.total, weather: parseNflWeather(sum?.gameInfo?.weather), hasTargets, teamTargets,
        players, injuries
      };
    }

    function parseNflRoster(json, abbr) {
      const groups = Array.isArray(json?.athletes) ? json.athletes : [];
      const items = [];
      groups.forEach(g => { if (Array.isArray(g?.items)) items.push(...g.items); else if (g?.displayName || g?.fullName) items.push(g); });
      return items.map(x => {
        const name = x.displayName || x.fullName || '';
        const id = athleteIdFrom(x);
        if (!name || !id) return null;
        const inj = Array.isArray(x.injuries) && x.injuries.length ? x.injuries[0] : null;
        const raw = String(inj?.status || (x.status?.type && x.status.type !== 'active' ? x.status?.name || x.status?.type : '') || '');
        return { id, name, team: abbr, pos: String(x.position?.abbreviation || ''), jersey: String(x.jersey || ''), status: canonStatus(raw), statusRaw: raw };
      }).filter(Boolean);
    }

    // Offense formation -> depth order by role; injuries per athlete when listed
    function parseNflDepthChart(json) {
      const forms = Array.isArray(json?.depthchart) ? json.depthchart : (Array.isArray(json?.items) ? json.items : []);
      const off = forms.find(f => f?.positions && (f.positions.qb || f.positions.QB));
      const st = forms.find(f => f?.positions && (f.positions.pk || f.positions.k || f.positions.PK));
      const statuses = {};
      const ids = (form, ...keys) => {
        for (const k of keys) {
          const p = form?.positions?.[k];
          if (p && Array.isArray(p.athletes)) {
            return p.athletes.map(x => {
              const id = athleteIdFrom(x.athlete || x);
              const inj = Array.isArray(x.injuries) && x.injuries.length ? x.injuries[0] : null;
              if (id && inj) statuses[id] = canonStatus(inj.status);
              return id;
            }).filter(Boolean);
          }
        }
        return [];
      };
      if (!off) return null;
      return { qb: ids(off, 'qb', 'QB'), rb: ids(off, 'rb', 'RB', 'hb'), wr: [ids(off, 'wr1', 'wr'), ids(off, 'wr2'), ids(off, 'wr3')], te: ids(off, 'te', 'TE'), k: st ? ids(st, 'pk', 'k', 'PK') : [], statuses };
    }

    // =========================================================================
    // 4. APPLICATION STATE & PERSISTENCE (this browser's localStorage)
    // =========================================================================
    const state = {
      activeTab: 'board',
      bankroll: 250,
      settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
      calendar: null,            // parsed ESPN calendar
      currentWeek: '',           // ESPN's current week (or the next one once every game is final)
      viewWeek: '',              // week shown on the board
      slate: { weekKey: '', games: [], loading: false, source: '', error: '', loadedAt: null },
      props: [],                 // your priced props + auto picks (isAuto) for the board
      dismissedAuto: [],
      slip: [],
      trackedSlips: [],          // paper slips
      picks: [],                 // model picks: live (snapshotted before kickoff) + rebuilt weeks
      histWeeks: {},             // weekKey -> { v, at, n } once a past week has been replayed
      ladders: [],               // weekly ladders (A/B), live + rebuilt
      learn: { v: 2, weeks: {} },
      gradeAudit: { v: 1, rev: 0, weeks: {} },
      gradeFilter: 'ALL',
      showAll30: false,
      sheetGameId: null,
      boardMarket: 'ALL',
      usage: { sort: { col: 'oppDelta', dir: 'desc' }, scope: 'slate', pos: 'ALL', team: 'ALL', search: '' },
      matrix: { sort: { col: 'rTd', dir: 'desc' }, scope: 'slate', view: 'pergame', open: '' },
      vacancy: { team: '', out: [] },
      ui: {}
    };

    // ---- compact rows: field list once, values only (1/0 booleans) ----
    function packRows(objs, fields, bools = new Set()) {
      return objs.map(o => fields.map(f => {
        const v = o[f];
        if (bools.has(f)) return v ? 1 : 0;
        return v === undefined ? null : v;
      }));
    }
    function unpackRows(rows, fields, bools = new Set()) {
      return (Array.isArray(rows) ? rows : []).map(r => {
        const o = {};
        fields.forEach((f, i) => { const v = r[i]; if (v === null || v === undefined) return; o[f] = bools.has(f) ? !!v : v; });
        return o;
      });
    }
    const PICK_FIELDS = ['id', 'weekKey', 'date', 'kickoff', 'player', 'athleteId', 'pos', 'team', 'opp', 'eventId', 'market', 'side', 'line', 'mult', 'isModelLine',
      'grade', 'gradeBasis', 'insul', 'flags', 'gold', 'modelProb', 'pushProb', 'proj', 'sd', 'hitL5', 'nGames', 'roleSpike', 'source', 'autoRank',
      'learned', 'rawProb', 'status', 'actual', 'lockedAt', 'modelVersion', 'ingr', 'seasonRate', 'oldGrade', 'stackedBy', 'brainAdj'];
    const PICK_BOOLS = new Set(['isModelLine', 'gold', 'roleSpike', 'learned']);
    const LADDER_FIELDS = ['id', 'weekKey', 'slot', 'source', 'stake', 'estMult', 'modelAll', 'indepAll', 'status', 'lockAt', 'legs', 'createdAt', 'settledAt', 'rung', 'bank'];

    const Persist = {
      ok: (() => { try { const k = '__ic_nfl_t'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; } catch (e) { return false; } })(),
      timer: null,
      lastError: '',
      schedule(delay = 500) { clearTimeout(this.timer); this.timer = setTimeout(() => this.saveNow(), delay); },
      snapshot() {
        const settled = state.picks.filter(p => p.status && p.status !== 'Pending');
        const pending = state.picks.filter(p => !p.status || p.status === 'Pending');
        return {
          v: 1, savedAt: Date.now(), app: APP_VERSION,
          bankroll: state.bankroll, settings: state.settings,
          props: state.props.filter(p => !p.isAuto || ordOfWeekKey(p.weekKey) >= ordOfWeekKey(state.currentWeek || p.weekKey)),
          dismissedAuto: state.dismissedAuto.slice(-400), trackedSlips: state.trackedSlips,
          picks: { f: PICK_FIELDS, rows: packRows(settled, PICK_FIELDS, PICK_BOOLS), pending },
          histWeeks: state.histWeeks, ladders: { f: LADDER_FIELDS, rows: packRows(state.ladders, LADDER_FIELDS) },
          learn: state.learn, gradeAudit: state.gradeAudit,
          ui: { gradeFilter: state.gradeFilter, showAll30: state.showAll30, usage: state.usage, matrix: state.matrix, boardMarket: state.boardMarket }
        };
      },
      saveNow() {
        if (!this.ok) return;
        const snap = JSON.stringify(this.snapshot());
        try { localStorage.setItem(STORE_KEYS.state, snap); this.lastError = ''; }
        catch (e) {
          // Storage full: the box-score cache can be re-downloaded from ESPN, so it goes first; your picks and slips never do.
          this.lastError = 'storage full';
          try { localStorage.removeItem(STORE_KEYS.box); localStorage.setItem(STORE_KEYS.state, snap); this.lastError = 'box-score cache dropped to make room'; } catch (e2) { /* keep in memory */ }
        }
      },
      load() {
        if (!this.ok) return;
        let raw = null;
        try { raw = JSON.parse(localStorage.getItem(STORE_KEYS.state) || 'null'); } catch (e) { raw = null; }
        if (!raw || typeof raw !== 'object') return;
        applySnapshot(raw);
      }
    };
    function applySnapshot(raw) {
      if (isNum(+raw.bankroll) && +raw.bankroll > 0) state.bankroll = +raw.bankroll;
      if (raw.settings && typeof raw.settings === 'object') state.settings = { ...JSON.parse(JSON.stringify(DEFAULT_SETTINGS)), ...raw.settings, gold: { ...DEFAULT_SETTINGS.gold, ...(raw.settings.gold || {}) } };
      if (Array.isArray(raw.props)) state.props = raw.props;
      if (Array.isArray(raw.dismissedAuto)) state.dismissedAuto = raw.dismissedAuto;
      if (Array.isArray(raw.trackedSlips)) state.trackedSlips = raw.trackedSlips;
      if (raw.picks) {
        const f = Array.isArray(raw.picks.f) ? raw.picks.f : PICK_FIELDS;
        state.picks = [...unpackRows(raw.picks.rows, f, PICK_BOOLS), ...(Array.isArray(raw.picks.pending) ? raw.picks.pending : [])];
      }
      if (raw.histWeeks && typeof raw.histWeeks === 'object') state.histWeeks = raw.histWeeks;
      if (raw.ladders) state.ladders = Array.isArray(raw.ladders) ? raw.ladders : unpackRows(raw.ladders.rows, Array.isArray(raw.ladders.f) ? raw.ladders.f : LADDER_FIELDS);
      if (raw.learn && typeof raw.learn === 'object' && raw.learn.weeks) state.learn = raw.learn;
      if (raw.gradeAudit && typeof raw.gradeAudit === 'object' && raw.gradeAudit.weeks) state.gradeAudit = raw.gradeAudit;
      const ui = raw.ui || {};
      if (ui.gradeFilter) state.gradeFilter = ui.gradeFilter;
      state.showAll30 = !!ui.showAll30;
      if (ui.usage) state.usage = { ...state.usage, ...ui.usage };
      if (ui.matrix) state.matrix = { ...state.matrix, ...ui.matrix, ...(ui.matrix.view ? {} : { view: 'pergame', sort: { col: 'rTd', dir: 'desc' } }) };   // v2.1: new matrix views open on Per game, sorted by rushing TDs allowed
      if (ui.boardMarket) state.boardMarket = ui.boardMarket;
    }
    function storageUsage() {
      const out = [];
      if (!Persist.ok) return out;
      const label = { [STORE_KEYS.state]: 'Picks, slips, ladders, learning', [STORE_KEYS.box]: 'Season box scores (re-downloadable)', [STORE_KEYS.rosters]: 'Rosters & injuries (daily)' };
      Object.values(STORE_KEYS).forEach(k => { const v = localStorage.getItem(k); if (v) out.push({ key: k, label: label[k] || k, bytes: v.length * 2 }); });
      return out;
    }

    // =========================================================================
    // SEASON BOX-SCORE DATABASE — every finished game's player lines, kept compact.
    // One row per player: [athleteId, side(0 away / 1 home), ...STAT_KEYS] with trailing zeros dropped.
    // =========================================================================
    const BOX = { v: 1, games: {}, names: {}, weeks: {} };
    let boxSaveTimer = null;
    function loadBox() {
      if (!Persist.ok) return;
      try {
        const raw = JSON.parse(localStorage.getItem(STORE_KEYS.box) || 'null');
        if (raw && raw.v === 1 && raw.games) { BOX.games = raw.games; BOX.names = raw.names || {}; BOX.weeks = raw.weeks || {}; }
      } catch (e) { /* cache is optional */ }
    }
    function saveBoxSoon() {
      clearTimeout(boxSaveTimer);
      boxSaveTimer = setTimeout(() => {
        if (!Persist.ok) return;
        try { localStorage.setItem(STORE_KEYS.box, JSON.stringify(BOX)); }
        catch (e) { try { localStorage.removeItem(STORE_KEYS.box); } catch (_) { /* ignore */ } }
      }, 700);
    }
    function boxRowFromLine(p, side) {
      const vals = STAT_KEYS.map(k => +p[k] || 0);
      while (vals.length && vals[vals.length - 1] === 0) vals.pop();
      return [p.id, side, ...vals];
    }
    function lineFromBoxRow(r) {
      const o = { id: String(r[0]), side: r[1] };
      STAT_KEYS.forEach((k, i) => { o[k] = +r[i + 2] || 0; });
      return o;
    }
    // Store one finished game parsed from /summary plus what the week's scoreboard knew (indoor, weather)
    function storeBoxGame(sum, sbGame) {
      if (!sum || !sum.eventId || !sum.home || !sum.away) return false;
      const rows = [];
      Object.values(sum.players).forEach(p => {
        const side = p.team === sum.home ? 1 : 0;
        if (!p.name) return;
        if (!BOX.names[p.id]) BOX.names[p.id] = [p.name, ''];
        else BOX.names[p.id][0] = p.name;
        rows.push(boxRowFromLine(p, side));
      });
      BOX.games[sum.eventId] = {
        s: sum.season || sbGame?.season, t: sum.stype || sbGame?.stype, w: sum.week || sbGame?.week, k: sum.kickoff || sbGame?.kickoff,
        h: sum.home, a: sum.away, hs: sum.homeScore, as: sum.awayScore,
        sp: isNum(sum.spreadHome) ? sum.spreadHome : (isNum(sbGame?.spreadHome) ? sbGame.spreadHome : null),
        tot: isNum(sum.total) ? sum.total : (isNum(sbGame?.total) ? sbGame.total : null),
        in: sbGame && typeof sbGame.indoor === 'boolean' ? (sbGame.indoor ? 1 : 0) : null,
        wx: sum.weather || sbGame?.weather || null, tg: sum.hasTargets ? 1 : 0, r: rows,
        tt: sum.teamTargets && (sum.teamTargets[sum.away] || sum.teamTargets[sum.home]) ? [sum.teamTargets[sum.away] || 0, sum.teamTargets[sum.home] || 0] : null
      };
      DATA.ver++;
      return true;
    }

    // =========================================================================
    // 5. ESPN DATA SERVICES — calendar, week slates, season box scores,
    //    rosters & injuries, depth charts, live games. No API keys.
    // =========================================================================
    const net = { ok: 0, fail: 0, lastError: '' };
    async function fetchOnce(url, timeoutMs) {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
      try { return await fetch(url, ctrl ? { signal: ctrl.signal } : undefined); }
      finally { if (timer) clearTimeout(timer); }
    }
    // Resilient JSON fetch: retries with backoff, ESPN's mirror host, then (optionally) your CORS proxy.
    async function fetchJson(url, { retries = 3, baseDelay = 700, timeoutMs = 15000 } = {}) {
      const targets = [url];
      if (url.startsWith('https://site.api.espn.com/')) targets.push(url.replace('https://site.api.espn.com', 'https://site.web.api.espn.com'));
      const px = String(state.settings.proxyPrefix || '').trim();
      if (px) targets.push(px.includes('{url}') ? px.replace('{url}', encodeURIComponent(url)) : px + encodeURIComponent(url));
      for (const target of targets) {
        for (let attempt = 0; attempt < retries; attempt++) {
          try {
            const res = await fetchOnce(target, timeoutMs);
            if (res.ok) { net.ok++; return await res.json(); }
            net.lastError = `HTTP ${res.status}`;
            if (res.status === 429 || res.status >= 500) { await sleep(baseDelay * 2 ** attempt); continue; }
            break;
          } catch (err) {
            net.lastError = err?.name === 'AbortError' ? 'timeout' : 'network/CORS';
            if (attempt === retries - 1) break;
            await sleep(baseDelay * 2 ** attempt);
          }
        }
      }
      net.fail++;
      return null;
    }

    const sync = { phase: 'starting', done: 0, total: 0, running: false, error: '', lastBoxAt: null, weekCache: new Map(), liveTimer: null, slateTimer: null };
    function weekUrl(wk) { const p = parseWeekKey(wk); return `${ESPN_SITE}/scoreboard?dates=${p.season}&seasontype=${p.stype}&week=${p.week}`; }

    // ---------------------------------------------------------------- CALENDAR
    function calendarWeeks() {
      const cal = state.calendar;
      if (!cal) return [];
      const year = cal.season.year;
      const out = [];
      cal.calendar.forEach(c => {
        if (c.stype !== 2 && c.stype !== 3) return;
        c.weeks.forEach(w => {
          if (c.stype === 3 && /pro bowl/i.test(w.label)) return;
          out.push({ key: weekKey(year, c.stype, w.week), ord: weekOrd(year, c.stype, w.week), label: c.stype === 3 ? (w.label || POST_LABELS[w.week]) : `Week ${w.week}`, detail: w.detail, start: w.start, end: w.end });
        });
      });
      return out.sort((a, b) => a.ord - b.ord);
    }
    function adjacentWeek(wk, dir) {
      const list = calendarWeeks();
      const i = list.findIndex(w => w.key === wk);
      if (i < 0) return null;
      return list[i + dir]?.key || null;
    }
    function weekMeta(wk) { return calendarWeeks().find(w => w.key === wk) || null; }

    async function loadCalendar() {
      const sb = await fetchJson(`${ESPN_SITE}/scoreboard`);
      if (!sb) return false;
      const cal = parseNflCalendar(sb);
      if (!cal.season.year) return false;
      state.calendar = cal;
      const games = parseNflScoreboard(sb).filter(g => TEAM[g.home] && TEAM[g.away]);
      let wk = '';
      const regular = cal.calendar.find(c => c.stype === 2);
      if (cal.season.type === 2 || cal.season.type === 3) wk = weekKey(cal.season.year, cal.season.type, cal.week || 1);
      else if (cal.season.type === 1 && regular) wk = weekKey(cal.season.year, 2, 1);
      else {
        const post = cal.calendar.find(c => c.stype === 3);
        const last = post?.weeks.filter(w => !/pro bowl/i.test(w.label)).slice(-1)[0];
        wk = last ? weekKey(cal.season.year, 3, last.week) : weekKey(cal.season.year, 2, 1);
      }
      if (games.length && games[0].weekKey === wk) sync.weekCache.set(wk, { games, at: Date.now() });
      // Tuesday morning after Monday night: every game is final, so the board moves on to next week
      if (games.length && games.every(g => g.state === 'post') && games[0].weekKey === wk) { const nx = adjacentWeek(wk, 1); if (nx) wk = nx; }
      state.currentWeek = wk;
      if (!state.viewWeek) state.viewWeek = wk;
      return true;
    }

    async function getWeekGames(wk, { force = false, maxAgeMs = 4 * 60e3 } = {}) {
      const c = sync.weekCache.get(wk);
      if (c && !force && Date.now() - c.at < maxAgeMs) return c.games;
      const sb = await fetchJson(weekUrl(wk), { retries: 2 });
      if (!sb) return c ? c.games : null;
      const games = parseNflScoreboard(sb).filter(g => TEAM[g.home] && TEAM[g.away]);
      sync.weekCache.set(wk, { games, at: Date.now() });
      return games;
    }

    // ---------------------------------------------------------------- BOX SCORES
    // Weeks the model needs before `wk`: this season's earlier weeks, plus last season's final weeks when this season is young.
    function weeksNeededBefore(wk) {
      const p = parseWeekKey(wk);
      if (!p) return [];
      const out = [];
      const regWeeks = Math.max(18, ...calendarWeeks().filter(w => parseWeekKey(w.key).stype === 2).map(w => parseWeekKey(w.key).week));
      if (p.stype === 3) {
        for (let w = 1; w < p.week; w++) if (w !== 4) out.push(weekKey(p.season, 3, w));
        for (let w = regWeeks; w >= 1; w--) out.push(weekKey(p.season, 2, w));
      } else {
        for (let w = p.week - 1; w >= 1; w--) out.push(weekKey(p.season, 2, w));
      }
      const thisSeason = out.length;
      if (thisSeason < 5) for (let w = 18; w >= 18 - (5 - thisSeason); w--) out.push(weekKey(p.season - 1, 2, w));
      return out.sort((a, b) => ordOfWeekKey(b) - ordOfWeekKey(a));
    }
    async function fetchAndStoreGame(g) {
      const s = await fetchJson(`${ESPN_SITE}/summary?event=${encodeURIComponent(g.eventId)}`, { retries: 2 });
      if (!s) return false;
      const parsed = parseNflSummary(s);
      if (!parsed.eventId) parsed.eventId = g.eventId;
      if (parsed.state === 'in' || (!parsed.completed && parsed.state !== 'post' && g.state !== 'post')) { LIVE.lines.set(g.eventId, { parsed, at: Date.now() }); return false; }
      // postponed / canceled games come back as 'post' without a box score: never store them as games everyone missed
      if (!parsed.completed && Object.keys(parsed.players).length < 10) return false;
      return storeBoxGame(parsed, g);
    }
    // every game final and stored (a postponed game that ESPN marks over but not completed doesn't hold the week open)
    function weekComplete(games) { return games.length > 0 && games.every(g => g.state === 'post' && (BOX.games[g.eventId] || g.completed === false)); }
    async function syncBoxScores(targetWeek, onProgress) {
      if (sync.running) return;
      sync.running = true; sync.error = '';
      try {
        const weeks = weeksNeededBefore(targetWeek).filter(w => !BOX.weeks[w]);
        sync.phase = 'box'; sync.total = weeks.length; sync.done = 0;
        onProgress?.();
        for (const wk of weeks) {
          const games = await getWeekGames(wk, { maxAgeMs: 60 * 60e3 });
          if (!games) { sync.error = net.lastError || 'network'; sync.done++; onProgress?.(); continue; }
          const need = games.filter(g => g.state === 'post' && !BOX.games[g.eventId]);
          sync.gamesTotal = need.length; sync.gamesDone = 0;
          await mapLimit(need, 5, async (g) => { await fetchAndStoreGame(g); sync.gamesDone++; if (sync.gamesDone % 4 === 0) onProgress?.(); });
          games.forEach(g => { const b = BOX.games[g.eventId]; if (b && b.in === null && typeof g.indoor === 'boolean') b.in = g.indoor ? 1 : 0; });
          if (weekComplete(games)) BOX.weeks[wk] = games.length;
          saveBoxSoon();
          sync.done++;
          onProgress?.();
        }
        sync.lastBoxAt = new Date();
      } finally {
        sync.running = false; sync.phase = 'idle';
        onProgress?.();
      }
    }
    // Finished games of the week on screen (settles picks / slips); the model for that week never sees them.
    async function syncWeekFinals(wk) {
      const games = await getWeekGames(wk, { force: true });
      if (!games) return 0;
      const need = games.filter(g => g.state === 'post' && !BOX.games[g.eventId]);
      let n = 0;
      await mapLimit(need, 4, async g => { if (await fetchAndStoreGame(g)) n++; });
      if (weekComplete(games)) BOX.weeks[wk] = games.length;
      if (n) saveBoxSoon();
      return n;
    }

    // ---------------------------------------------------------------- ROSTERS, INJURIES, DEPTH CHARTS
    const ROSTERS = { at: '', byTeam: {}, byId: new Map(), depth: {}, depthAt: '', loading: false };
    function loadRosterCache() {
      if (!Persist.ok) return;
      try {
        const raw = JSON.parse(localStorage.getItem(STORE_KEYS.rosters) || 'null');
        if (!raw || raw.at !== localDateKey()) return;
        ROSTERS.at = raw.at;
        Object.entries(raw.teams || {}).forEach(([abbr, rows]) => { ROSTERS.byTeam[abbr] = rows.map(r => ({ id: r[0], name: r[1], pos: r[2], status: r[3], jersey: r[4] || '', statusRaw: r[5] || '', team: abbr })); });
        if (raw.depthAt === localDateKey()) { ROSTERS.depth = raw.depth || {}; ROSTERS.depthAt = raw.depthAt; }
        indexRosters();
      } catch (e) { /* optional */ }
    }
    function saveRosterCache() {
      if (!Persist.ok) return;
      const teams = {};
      Object.entries(ROSTERS.byTeam).forEach(([abbr, list]) => { teams[abbr] = list.map(p => [p.id, p.name, p.pos, p.status, p.jersey, p.statusRaw]); });
      try { localStorage.setItem(STORE_KEYS.rosters, JSON.stringify({ at: ROSTERS.at, teams, depth: ROSTERS.depth, depthAt: ROSTERS.depthAt })); } catch (e) { /* optional */ }
    }
    function indexRosters() {
      ROSTERS.byId = new Map();
      Object.values(ROSTERS.byTeam).forEach(list => list.forEach(p => ROSTERS.byId.set(p.id, p)));
      ROSTERS.byId.forEach(p => { if (p.pos && BOX.names[p.id]) BOX.names[p.id][1] = p.pos; });
      DATA.ver++;
    }
    async function syncRosters({ force = false } = {}) {
      if (ROSTERS.loading) return;
      if (!force && ROSTERS.at === localDateKey() && Object.keys(ROSTERS.byTeam).length >= 30) return;
      ROSTERS.loading = true;
      try {
        let got = 0;
        await mapLimit(TEAM_ABBRS, 6, async abbr => {
          const j = await fetchJson(`${ESPN_SITE}/teams/${TEAM[abbr].id}/roster`, { retries: 2 });
          const list = j ? parseNflRoster(j, abbr) : [];
          if (list.length) { ROSTERS.byTeam[abbr] = list; got++; }
        });
        if (got) { ROSTERS.at = localDateKey(); indexRosters(); saveRosterCache(); }
      } finally { ROSTERS.loading = false; }
    }
    async function syncDepthCharts(teams, { force = false } = {}) {
      if (!force && ROSTERS.depthAt !== localDateKey()) { ROSTERS.depth = {}; }
      const need = teams.filter(t => force || !ROSTERS.depth[t]);
      if (!need.length) return;
      await mapLimit(need, 5, async abbr => {
        const j = await fetchJson(`${ESPN_SITE}/teams/${TEAM[abbr].id}/depthcharts`, { retries: 2 });
        const d = j ? parseNflDepthChart(j) : null;
        if (d) ROSTERS.depth[abbr] = d;
      });
      ROSTERS.depthAt = localDateKey();
      DATA.ver++;
      saveRosterCache();
    }
    function rosterStatus(id) {
      const r = ROSTERS.byId.get(String(id));
      let s = r?.status || 'Active';
      // depth chart injuries are sometimes fresher than the roster feed
      Object.values(ROSTERS.depth).forEach(d => { const x = d?.statuses?.[id]; if (x && x !== 'Active') s = x; });
      return s;
    }
    function rosterTeam(id) { return ROSTERS.byId.get(String(id))?.team || null; }

    // ---------------------------------------------------------------- LIVE GAMES
    const LIVE = { lines: new Map(), polling: false };
    async function pollLiveGames(games) {
      if (LIVE.polling) return 0;
      LIVE.polling = true;
      let finals = 0;
      try {
        const live = (games || []).filter(g => g.state === 'in');
        await mapLimit(live, 4, async g => {
          const s = await fetchJson(`${ESPN_SITE}/summary?event=${encodeURIComponent(g.eventId)}`, { retries: 1 });
          if (!s) return;
          const parsed = parseNflSummary(s);
          if (parsed.completed || parsed.state === 'post') { if (storeBoxGame(parsed, g)) { finals++; LIVE.lines.delete(g.eventId); } }
          else LIVE.lines.set(g.eventId, { parsed, at: Date.now() });
        });
        if (finals) saveBoxSoon();
      } finally { LIVE.polling = false; }
      return finals;
    }
    // A player's line in a game: final box score first, then the live summary
    function gameLineFor(eventId, athleteId) {
      const b = BOX.games[eventId];
      if (b) {
        const row = b.r.find(r => String(r[0]) === String(athleteId));
        return { state: 'post', line: row ? lineFromBoxRow(row) : null, played: !!row };
      }
      const l = LIVE.lines.get(String(eventId));
      if (l) { const p = l.parsed.players[String(athleteId)]; return { state: 'in', line: p || null, clock: l.parsed.shortDetail, played: !!p }; }
      return null;
    }

    // =========================================================================
    // 6. SEASON INDEX & PROFILES — league, team offense, team defense and player
    //    profiles "as of" a week (only games from earlier weeks; nothing leaks).
    // =========================================================================
    const DATA = { ver: 1, idxVer: 0, games: [], byId: new Map(), byTeam: new Map(), byPlayer: new Map(), memo: new Map(), posMemo: new Map() };
    const GAMMA_SCRIPT = -0.0055;   // pass-rate change per point of expected margin (favorites run more)
    const HL = { share: 6, eff: 10, team: 6, def: 8 };   // half-lives in games: shares are sticky in the NFL, so 6 games, not 3–4

    function ensureIndex() {
      if (DATA.idxVer === DATA.ver) return;
      const games = [];
      Object.entries(BOX.games).forEach(([id, b]) => {
        if (!b || !b.h || !b.a || !Array.isArray(b.r)) return;
        const season = +b.s, stype = +b.t, week = +b.w;
        if (!season || !stype || !week || (stype !== 2 && stype !== 3)) return;
        const g = { id, season, stype, week, wk: weekKey(season, stype, week), ord: weekOrd(season, stype, week), kickoff: b.k, home: b.h, away: b.a,
          hs: b.hs, as: b.as, spH: isNum(b.sp) ? b.sp : null, tot: isNum(b.tot) ? b.tot : null, indoor: b.in, wx: b.wx || null, hasTgt: !!b.tg, sides: {}, present: new Set() };
        const mk = (abbr, isHome) => ({ abbr, opp: isHome ? b.a : b.h, isHome, pts: isHome ? b.hs : b.as, oppPts: isHome ? b.as : b.hs,
          spread: isNum(b.sp) ? (isHome ? b.sp : -b.sp) : null, lines: [], tot: emptyLine() });
        g.sides[b.h] = mk(b.h, true); g.sides[b.a] = mk(b.a, false);
        b.r.forEach(r => {
          const L = lineFromBoxRow(r);
          const side = L.side === 1 ? g.sides[b.h] : g.sides[b.a];
          L.team = side.abbr; L.opp = side.opp; L.g = g;
          side.lines.push(L);
          g.present.add(L.id);
        });
        Object.values(g.sides).forEach(s => {
          if (!g.hasTgt) s.lines.forEach(L => { L.tgt = L.rec > 0 ? Math.max(L.rec, Math.round(L.rec / 0.68)) : 0; });
          s.lines.forEach(L => STAT_KEYS.forEach(k => { s.tot[k] += L[k]; }));
          const tt = Array.isArray(b.tt) ? b.tt[s.isHome ? 1 : 0] : 0;
          if (tt > s.tot.tgt) s.tot.tgt = tt;   // targets to players who didn't catch one
          s.dropbacks = s.tot.att + s.tot.sk;
          s.plays = s.dropbacks + s.tot.car;
        });
        games.push(g);
      });
      games.sort((x, y) => x.ord - y.ord || String(x.kickoff).localeCompare(String(y.kickoff)));
      const byTeam = new Map(), byPlayer = new Map(), byId = new Map();
      games.forEach(g => {
        byId.set(g.id, g);
        Object.values(g.sides).forEach(s => {
          if (!byTeam.has(s.abbr)) byTeam.set(s.abbr, []);
          byTeam.get(s.abbr).push(g);
          s.lines.forEach(L => {
            if (!byPlayer.has(L.id)) byPlayer.set(L.id, []);
            byPlayer.get(L.id).push({ g, L, side: s });
          });
        });
      });
      byPlayer.forEach(list => list.reverse());   // newest first
      DATA.games = games; DATA.byTeam = byTeam; DATA.byPlayer = byPlayer; DATA.byId = byId;
      DATA.memo.clear(); DATA.posMemo.clear();
      DATA.idxVer = DATA.ver;
    }
    function memo(key, fn) {
      ensureIndex();
      if (DATA.memo.has(key)) return DATA.memo.get(key);
      const v = fn();
      DATA.memo.set(key, v);
      return v;
    }
    function playerName(id) { return ROSTERS.byId.get(String(id))?.name || BOX.names[id]?.[0] || `#${id}`; }
    function normPos(p) {
      const u = String(p || '').toUpperCase();
      if (u === 'HB' || u === 'FB') return 'RB';
      if (u === 'PK') return 'K';
      return u;
    }
    function posOf(id) {
      ensureIndex();
      const key = String(id);
      if (DATA.posMemo.has(key)) return DATA.posMemo.get(key);
      let pos = normPos(ROSTERS.byId.get(key)?.pos || BOX.names[key]?.[1] || '');
      if (!['QB', 'RB', 'WR', 'TE', 'K'].includes(pos)) {
        const apps = DATA.byPlayer.get(key) || [];
        let att = 0, car = 0, tgt = 0, kick = 0;
        apps.forEach(a => { att += a.L.att; car += a.L.car; tgt += a.L.tgt; kick += a.L.fga + a.L.xpa; });
        if (!pos || !['QB', 'RB', 'WR', 'TE', 'K'].includes(pos)) {
          if (kick > 0 && att + car + tgt === 0) pos = 'K';
          else if (att >= Math.max(6, 1.5 * car)) pos = 'QB';
          else if (car >= 3 && car >= 1.2 * tgt) pos = 'RB';
          else if (tgt > 0 || car > 0) pos = 'WR';
          else pos = pos || 'WR';
        }
      }
      DATA.posMemo.set(key, pos);
      return pos;
    }

    // ---------------------------------------------------------------- LEAGUE
    function leagueAt(O) {
      return memo(`L|${O}`, () => {
        const gs = DATA.games.filter(g => g.ord < O).slice(-170);
        assertNoLeak(ledgerMaxDate(gs, 'ord'), O, 'league averages');
        const P = LEAGUE_PRIOR;
        if (gs.length < 8) return { ...JSON.parse(JSON.stringify(P)), n: 0 };
        const a = { tg: 0, plays: 0, att: 0, cmp: 0, pYd: 0, pTd: 0, int: 0, sk: 0, tgt: 0, pts: 0, fgm: 0, fga: 0, xpm: 0, xpa: 0, rec: {}, rush: {} };
        ['WR', 'TE', 'RB'].forEach(p => { a.rec[p] = { tgt: 0, rec: 0, yd: 0, td: 0 }; });
        ['RB', 'QB', 'WR', 'TE'].forEach(p => { a.rush[p] = { car: 0, yd: 0, td: 0 }; });
        gs.forEach(g => Object.values(g.sides).forEach(s => {
          a.tg++; a.plays += s.plays; a.att += s.tot.att; a.cmp += s.tot.cmp; a.pYd += s.tot.pYd; a.pTd += s.tot.pTd; a.int += s.tot.int; a.sk += s.tot.sk;
          a.tgt += s.tot.tgt; a.pts += +s.pts || 0; a.fgm += s.tot.fgm; a.fga += s.tot.fga; a.xpm += s.tot.xpm; a.xpa += s.tot.xpa;
          s.lines.forEach(L => {
            const pos = posOf(L.id);
            if (L.tgt && a.rec[pos]) { const r = a.rec[pos]; r.tgt += L.tgt; r.rec += L.rec; r.yd += L.reYd; r.td += L.reTd; }
            if (L.car && a.rush[pos]) { const r = a.rush[pos]; r.car += L.car; r.yd += L.rYd; r.td += L.rTd; }
          });
        }));
        const rate = (num, den, prior, k = 0) => (den + k > 0 ? (num + k * prior) / (den + k) : prior);
        const out = {
          n: a.tg, plays: a.plays / a.tg, passRate: (a.att + a.sk) / Math.max(1, a.plays), sackRate: a.sk / Math.max(1, a.att + a.sk),
          tgtRatio: rate(a.tgt, a.att, P.tgtRatio), pts: a.pts / a.tg, cmpPct: rate(a.cmp, a.att, P.cmpPct), ypcmp: rate(a.pYd, a.cmp, P.ypcmp),
          tdPerAtt: rate(a.pTd, a.att, P.tdPerAtt, 200), intPerAtt: rate(a.int, a.att, P.intPerAtt, 200),
          cr: {}, ypr: {}, ypt: {}, recTdPerTgt: {}, ypc: {}, rushTdPerCar: {},
          fgaPerGame: a.fga / a.tg, fgPct: rate(a.fgm, a.fga, P.fgPct, 20), xpPct: rate(a.xpm, a.xpa, P.xpPct, 20)
        };
        ['WR', 'TE', 'RB'].forEach(p => {
          const r = a.rec[p];
          out.cr[p] = rate(r.rec, r.tgt, P.cr[p], 60); out.ypr[p] = rate(r.yd, r.rec, P.ypr[p], 60);
          out.ypt[p] = out.cr[p] * out.ypr[p]; out.recTdPerTgt[p] = rate(r.td, r.tgt, P.recTdPerTgt[p], 150);
        });
        ['RB', 'QB', 'WR', 'TE'].forEach(p => { const r = a.rush[p]; out.ypc[p] = rate(r.yd, r.car, P.ypc[p], 60); out.rushTdPerCar[p] = rate(r.td, r.car, P.rushTdPerCar[p], 150); });
        return out;
      });
    }

    // ---------------------------------------------------------------- TEAMS
    function ewIter(list, hl, fn) {
      let w = 0;
      list.forEach((x, i) => { const wi = Math.pow(0.5, i / hl); w += wi; fn(x, wi, i); });
      return w;
    }
    function teamGamesBefore(abbr, O, max = 14) {
      const list = (DATA.byTeam.get(abbr) || []).filter(g => g.ord < O);
      const out = list.slice(-max).reverse();   // newest first
      assertNoLeak(out.length ? out[0].ord : null, O, `${abbr} team games`);
      return out;
    }
    function teamOffAt(abbr, O) {
      return memo(`TO|${abbr}|${O}`, () => {
        const L = leagueAt(O);
        const gs = teamGamesBefore(abbr, O);
        const s = { plays: 0, prBase: 0, sk: 0, db: 0, tgt: 0, att: 0, pts: 0, fgm: 0, fga: 0, xpm: 0, cmp: 0, pYd: 0 };
        const W = ewIter(gs, HL.team, (g, w) => {
          const t = g.sides[abbr];
          const exp = isNum(t.spread) ? -t.spread : 0;
          s.plays += w * t.plays; s.prBase += w * ((t.dropbacks / Math.max(1, t.plays)) - GAMMA_SCRIPT * exp);
          s.sk += w * t.tot.sk; s.db += w * t.dropbacks; s.tgt += w * t.tot.tgt; s.att += w * t.tot.att; s.pts += w * (+t.pts || 0);
          s.fgm += w * t.tot.fgm; s.fga += w * t.tot.fga; s.xpm += w * t.tot.xpm; s.cmp += w * t.tot.cmp; s.pYd += w * t.tot.pYd;
        });
        const n = gs.length;
        const avg = (k, prior) => (W > 0 ? s[k] / W : prior);
        // the passer who took most of the snaps lately (for backup-QB detection)
        const qbAtt = new Map();
        gs.slice(0, 3).forEach(g => g.sides[abbr].lines.forEach(Ln => { if (Ln.att > 0) qbAtt.set(Ln.id, (qbAtt.get(Ln.id) || 0) + Ln.att); }));
        const primaryQb = [...qbAtt.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] || null;
        return {
          n, plays: avg('plays', L.plays), prBase: avg('prBase', L.passRate), sackRate: s.db > 0 ? s.sk / s.db : L.sackRate,
          tgtRatio: s.att > 0 ? clamp(s.tgt / s.att, 0.8, 1.0) : L.tgtRatio, pts: avg('pts', L.pts), fgm: avg('fgm', L.fgaPerGame * L.fgPct), fga: avg('fga', L.fgaPerGame),
          xpm: avg('xpm', 2.3), cmpPct: s.att > 0 ? s.cmp / s.att : L.cmpPct, ypcmp: s.cmp > 0 ? s.pYd / s.cmp : L.ypcmp, primaryQb
        };
      });
    }
    // What a defense allowed (recency-weighted), as raw rates; factors vs league are taken in the model.
    function teamDefAt(abbr, O) {
      return memo(`TD|${abbr}|${O}`, () => {
        const gs = teamGamesBefore(abbr, O);
        const s = { plays: 0, prBase: 0, sk: 0, db: 0, att: 0, cmp: 0, pYd: 0, pTd: 0, int: 0, pts: 0, rec: {}, rush: {}, rushAll: { car: 0, yd: 0 } };
        ['WR', 'TE', 'RB'].forEach(p => { s.rec[p] = { tgt: 0, rec: 0, yd: 0, td: 0 }; });
        ['RB', 'QB'].forEach(p => { s.rush[p] = { car: 0, yd: 0, td: 0 }; });
        const perGame = { pts: 0, pYd: 0, rYd: 0, plays: 0 };
        const W = ewIter(gs, HL.def, (g, w) => {
          const o = g.sides[g.sides[abbr].opp];
          const exp = isNum(o.spread) ? -o.spread : 0;
          s.plays += w * o.plays; s.prBase += w * ((o.dropbacks / Math.max(1, o.plays)) - GAMMA_SCRIPT * exp);
          s.sk += w * o.tot.sk; s.db += w * o.dropbacks; s.att += w * o.tot.att; s.cmp += w * o.tot.cmp; s.pYd += w * o.tot.pYd; s.pTd += w * o.tot.pTd; s.int += w * o.tot.int;
          s.pts += w * (+o.pts || 0);
          o.lines.forEach(Ln => {
            const pos = posOf(Ln.id);
            if (Ln.tgt && s.rec[pos]) { const r = s.rec[pos]; r.tgt += w * Ln.tgt; r.rec += w * Ln.rec; r.yd += w * Ln.reYd; r.td += w * Ln.reTd; }
            if (Ln.car) { const r = s.rush[pos === 'QB' ? 'QB' : 'RB']; r.car += w * Ln.car; r.yd += w * Ln.rYd; r.td += w * Ln.rTd; }
          });
          perGame.pts += +o.pts || 0; perGame.pYd += o.tot.pYd; perGame.rYd += o.tot.rYd; perGame.plays += o.plays;
        });
        const n = gs.length;
        return { n, W, s, perGame: n ? { pts: perGame.pts / n, pYd: perGame.pYd / n, rYd: perGame.rYd / n, plays: perGame.plays / n } : null };
      });
    }
    // Defense factors vs league (1 = average; >1 = allows more), shrunk toward 1 for small samples.
    function defenseFactors(abbr, O) {
      return memo(`DF|${abbr}|${O}`, () => {
        const L = leagueAt(O), D = teamDefAt(abbr, O);
        const shrink = D.n / (D.n + 4);
        const f = (x, lo = 0.6, hi = 1.5) => (isNum(x) && x > 0 ? clamp(1 + (x - 1) * shrink, lo, hi) : 1);
        const s = D.s, W = D.W || 1;
        const out = {
          n: D.n, plays: D.n ? s.plays / W : L.plays, prBase: D.n ? s.prBase / W : L.passRate,
          sack: f(s.db > 0 ? (s.sk / s.db) / L.sackRate : 1), cmp: f(s.att > 0 ? (s.cmp / s.att) / L.cmpPct : 1, 0.85, 1.15),
          ypcmp: f(s.cmp > 0 ? (s.pYd / s.cmp) / L.ypcmp : 1, 0.8, 1.25), passTd: f(s.att > 0 ? (s.pTd / s.att) / L.tdPerAtt : 1, 0.5, 1.7),
          int: f(s.att > 0 ? (s.int / s.att) / L.intPerAtt : 1, 0.5, 1.8), pts: D.n ? s.pts / W : L.pts,
          cr: {}, ypr: {}, ypt: {}, recTd: {}, ypc: {}, rushTd: {}
        };
        ['WR', 'TE', 'RB'].forEach(p => {
          const r = s.rec[p];
          const cr = r.tgt > 2 ? (r.rec / r.tgt) / L.cr[p] : 1, ypr = r.rec > 2 ? (r.yd / r.rec) / L.ypr[p] : 1;
          // position samples are smaller than team samples: extra shrink by targets seen
          const k = r.tgt / (r.tgt + 25);
          out.cr[p] = f(1 + (cr - 1) * k, 0.85, 1.15); out.ypr[p] = f(1 + (ypr - 1) * k, 0.75, 1.3); out.ypt[p] = out.cr[p] * out.ypr[p];
          out.recTd[p] = f(r.tgt > 2 ? 1 + ((r.td / r.tgt) / L.recTdPerTgt[p] - 1) * r.tgt / (r.tgt + 60) : 1, 0.5, 1.8);
        });
        ['RB', 'QB'].forEach(p => {
          const r = s.rush[p];
          const k = r.car / (r.car + (p === 'QB' ? 40 : 30));
          out.ypc[p] = f(r.car > 2 ? 1 + ((r.yd / r.car) / L.ypc[p] - 1) * k : 1, 0.75, 1.3);
          out.rushTd[p] = f(r.car > 2 ? 1 + ((r.td / r.car) / L.rushTdPerCar[p] - 1) * r.car / (r.car + 80) : 1, 0.5, 1.8);
        });
        return out;
      });
    }

    // ---------------------------------------------------------------- PLAYERS
    // A player's games before week O (newest first) with shares of his team's volume that day.
    function playerAt(id, O) {
      return memo(`P|${id}|${O}`, () => {
        const all = (DATA.byPlayer.get(String(id)) || []).filter(a => a.g.ord < O).slice(0, 20);
        if (!all.length) return null;
        assertNoLeak(ledgerMaxDate(all, a => a.g.ord), O, 'player profile');
        const curSeason = Math.floor(O / 100);
        const apps = all.map(a => {
          const t = a.side.tot, L = a.L;
          return { g: a.g, side: a.side, L, team: a.side.abbr, opp: a.side.opp, ord: a.g.ord,
            tgtSh: t.tgt > 0 ? L.tgt / t.tgt : 0, carSh: t.car > 0 ? L.car / t.car : 0, attSh: t.att > 0 ? L.att / t.att : 0, opp_: L.tgt + L.car + L.att };
        });
        // Exit games: a tiny share in a game followed by missed games usually means he got hurt in it
        const oppShares = apps.map(a => Math.max(a.tgtSh, a.carSh, a.attSh)).filter(x => x > 0).sort((a, b) => a - b);
        const med = oppShares.length ? oppShares[Math.floor(oppShares.length / 2)] : 0;
        apps.forEach(a => {
          const tg = DATA.byTeam.get(a.team) || [];
          const next = tg.find(g => g.ord > a.ord && g.ord < O);
          const sh = Math.max(a.tgtSh, a.carSh, a.attSh);
          a.exit = !!(next && !next.present.has(String(id)) && med > 0 && sh < 0.5 * med);
        });
        const share = { tgt: 0, car: 0, att: 0, tgtDen: 0, carDen: 0, attDen: 0 };
        let w1 = 0, w2 = 0;
        apps.forEach((a, i) => {
          const w = Math.pow(0.5, i / HL.share) * (a.exit ? 0.3 : 1);
          const t = a.side.tot;
          share.tgt += w * a.L.tgt; share.tgtDen += w * t.tgt; share.car += w * a.L.car; share.carDen += w * t.car; share.att += w * a.L.att; share.attDen += w * t.att;
          w1 += w; w2 += w * w;
        });
        const eff = { tgt: 0, rec: 0, reYd: 0, reTd: 0, car: 0, rYd: 0, rTd: 0, att: 0, cmp: 0, pYd: 0, pTd: 0, int: 0, sk: 0, fgm: 0, fga: 0, xpm: 0, xpa: 0, w: 0 };
        apps.forEach((a, i) => {
          const w = Math.pow(0.5, i / HL.eff) * (a.exit ? 0.5 : 1);
          eff.w += w;
          ['tgt', 'rec', 'reYd', 'reTd', 'car', 'rYd', 'rTd', 'att', 'cmp', 'pYd', 'pTd', 'int', 'sk', 'fgm', 'fga', 'xpm', 'xpa'].forEach(k => { eff[k] += w * a.L[k]; });
        });
        const recent = apps.slice(0, 8).map(a => a.opp_);
        const mu = recent.length ? mean(recent) : 0;
        const sdv = recent.length > 1 ? Math.sqrt(recent.reduce((s, v) => s + (v - mu) ** 2, 0) / (recent.length - 1)) : null;
        const seasonApps = apps.filter(a => a.g.season === curSeason);
        const avgShare = (arr, k) => { const num = arr.reduce((s, a) => s + a.L[k], 0), den = arr.reduce((s, a) => s + a.side.tot[k], 0); return den > 0 ? num / den : null; };
        return {
          id: String(id), n: apps.length, nSeason: seasonApps.length, apps, team: apps[0].team, lastOrd: apps[0].ord,
          share: { tgt: share.tgtDen > 0 ? share.tgt / share.tgtDen : 0, car: share.carDen > 0 ? share.car / share.carDen : 0, att: share.attDen > 0 ? share.att / share.attDen : 0 },
          nEff: w2 > 0 ? (w1 * w1) / w2 : 0, eff, oppCv: mu > 0 && isNum(sdv) ? sdv / mu : null, oppPerGame: mu,
          l3: { tgt: avgShare(apps.slice(0, 3), 'tgt'), car: avgShare(apps.slice(0, 3), 'car') },
          szn: { tgt: avgShare(seasonApps.length ? seasonApps : apps, 'tgt'), car: avgShare(seasonApps.length ? seasonApps : apps, 'car') }
        };
      });
    }

    // =========================================================================
    // 7. PROJECTION ENGINE — team volume (plays x pass rate, game script) ->
    //    player shares (with teammate absences) -> efficiency (shrunk, matchup,
    //    weather, QB changes) -> distributions per market
    // =========================================================================
    const MATCHUP_W = 0.75;          // how much of a defense's measured effect is applied
    const WX_F = {
      rain: { cmp: 0.97, ypcmp: 0.96, cr: 0.97, ypr: 0.96, ypc: 0.99, fg: 0.96, pr: -0.015 },
      snow: { cmp: 0.95, ypcmp: 0.94, cr: 0.95, ypr: 0.94, ypc: 0.97, fg: 0.93, pr: -0.03 },
      wind: { cmp: 0.96, ypcmp: 0.93, cr: 0.96, ypr: 0.93, ypc: 1.0, fg: 0.92, pr: -0.025 },
      cold: { cmp: 0.985, ypcmp: 0.98, cr: 0.985, ypr: 0.98, ypc: 1.0, fg: 0.97, pr: 0 }
    };
    const NO_WX = { cmp: 1, ypcmp: 1, cr: 1, ypr: 1, ypc: 1, fg: 1, pr: 0 };
    function recPos(pos) { return pos === 'TE' ? 'TE' : pos === 'RB' || pos === 'QB' ? 'RB' : 'WR'; }
    function rushPos(pos) { return pos === 'QB' ? 'QB' : pos === 'WR' || pos === 'TE' ? pos : 'RB'; }

    // ---------------------------------------------------------------- GAME CONTEXT
    // game: { eventId, home, away, spreadHome, total, indoor, weather, kickoff, weekKey }
    // opts.avail(id) -> status for this game; opts.qb = { [abbr]: starting QB id }; opts.mode: 'live' | 'replay'
    const ctxCache = new Map();
    function gameCtx(game, O, opts = {}) {
      ensureIndex();
      const key = `${game.eventId}|${O}|${DATA.ver}|${opts.mode || 'live'}|${opts.tag || ''}|${state.learn.rev || 0}|${state.settings.learning}|${JSON.stringify(state.settings.gold)}`;
      if (ctxCache.has(key)) return ctxCache.get(key);
      if (ctxCache.size > 400) ctxCache.clear();
      const wxKind = game.indoor === true || game.indoor === 1 ? 'dome' : weatherKind(game.weather);
      const ctx = { key, game, O, mode: opts.mode || 'live', avail: opts.avail || (() => 'Active'), qbHint: opts.qb || {}, rosterOnly: opts.rosterOnly || null,
        wxKind, wx: WX_F[wxKind] || NO_WX, teams: {}, players: new Map(), dists: new Map() };
      ctxCache.set(key, ctx);
      [game.away, game.home].forEach(abbr => { ctx.teams[abbr] = projectTeam(abbr, abbr === game.home ? game.away : game.home, ctx); });
      [game.away, game.home].forEach(abbr => buildTeamRoles(abbr, ctx));
      return ctx;
    }

    function projectTeam(abbr, opp, ctx) {
      const O = ctx.O, L = leagueAt(O), T = teamOffAt(abbr, O), D = defenseFactors(opp, O);
      const sT = T.n / (T.n + 3), sD = D.n / (D.n + 3);
      const plays = clamp(L.plays + 0.7 * (T.plays - L.plays) * sT + 0.4 * (D.plays - L.plays) * sD, 52, 74);
      const sp = teamSpread(ctx.game, abbr);
      const expMargin = isNum(sp) ? -sp : 0;
      const pr = clamp(L.passRate + (T.prBase - L.passRate) * sT + 0.35 * (D.prBase - L.passRate) * sD + GAMMA_SCRIPT * expMargin + ctx.wx.pr, 0.42, 0.74);
      const sr = clamp(L.sackRate + 0.6 * (T.sackRate - L.sackRate) * sT + 0.6 * (L.sackRate * D.sack - L.sackRate) * sD, 0.025, 0.14);
      const dropbacks = plays * pr, sacks = dropbacks * sr, att = dropbacks - sacks, car = plays - dropbacks;
      const implied = impliedPoints(ctx.game, abbr);
      const ptsBase = clamp(L.pts + 0.7 * (T.pts - L.pts) * sT + 0.5 * (D.pts - L.pts) * sD, 10, 38);
      const pts = isNum(implied) ? implied : ptsBase;
      const tdMult = clamp(Math.pow(pts / Math.max(12, T.n ? T.pts : L.pts), 0.85), 0.55, 1.7);
      return { abbr, opp, plays, pr, sr, dropbacks, sacks, att, car, tgt: att * T.tgtRatio, tgtRatio: T.tgtRatio, pts, implied, ptsBase, tdMult, spread: sp, expMargin, T, D, L, sT, sD };
    }

    // ---------------------------------------------------------------- ROLES & ABSENCES
    // Inactive = on the roster without an injury tag but not expected to dress (missed his team's last game
    // and isn't a depth-chart starter); NotRostered = not on any ESPN active roster (IR, released, practice squad).
    function isOutStatus(s) { return s === 'Out' || s === 'IR' || s === 'Doubtful' || s === 'Inactive' || s === 'NotRostered'; }
    function rosterLoaded(abbr) { return (ROSTERS.byTeam[abbr] || []).length >= 10; }
    // ESPN's injury tag, plus "not on any active roster" (ESPN's roster feed leaves injured-reserve players out)
    function designation(id, abbr) {
      const s = rosterStatus(id);
      if (s !== 'Active' && s !== 'Questionable') return s;
      if (abbr && rosterLoaded(abbr) && !ROSTERS.byId.has(String(id))) return 'NotRostered';
      return s;
    }
    // Who the depth chart expects to play: QB1, two RBs, the three WR starters, two TEs, the kicker —
    // skipping anyone tagged out (his backup moves up).
    function depthExpected(abbr) {
      const dc = ROSTERS.depth[abbr];
      if (!dc) return null;
      const set = new Set();
      const take = (list, n) => { let k = 0; for (const id of list || []) { if (k >= n) break; if (!isOutStatus(designation(id, abbr))) { set.add(String(id)); k++; } } };
      take(dc.qb, 1); take(dc.rb, 2); (dc.wr || []).forEach(l => take(l, 1)); take(dc.te, 2); take(dc.k, 1);
      return set;
    }
    // Live availability for this week. Without game-day inactives, a player who sat out his team's last two
    // games with no injury tag is treated as inactive unless the depth chart has him starting (he's likely a
    // healthy scratch or demoted) — otherwise he'd count as "returning" and wrongly cut his teammates' shares.
    // (One missing game isn't enough: box scores only list players who recorded a stat.)
    function liveStatus(id, abbr, O) {
      const s = designation(id, abbr);
      if (s !== 'Active' && s !== 'Questionable') return s;
      if (!abbr || !isNum(O)) return s;
      const season = Math.floor(O / 100), key = String(id);
      const recent = teamGamesBefore(abbr, O, 2).filter(g => g.season === season);
      if (recent.length < 2 || recent.some(g => g.present.has(key))) return s;
      const exp = depthExpected(abbr);
      return exp && exp.has(key) ? s : 'Inactive';
    }
    // Everyone who might touch the ball for `abbr` in this game, with their share of team volume.
    function buildTeamRoles(abbr, ctx) {
      const O = ctx.O, tp = ctx.teams[abbr];
      const recentGames = teamGamesBefore(abbr, O, 8);
      const ids = new Set();
      recentGames.forEach(g => g.sides[abbr].lines.forEach(Ln => ids.add(Ln.id)));
      // live: players now on this roster who played elsewhere (trades); drop players now on another roster
      if (ctx.mode === 'live' && ROSTERS.byTeam[abbr]) {
        ROSTERS.byTeam[abbr].forEach(r => { if (['QB', 'RB', 'WR', 'TE', 'K', 'FB'].includes(r.pos) && DATA.byPlayer.has(r.id)) ids.add(r.id); });
        [...ids].forEach(id => { const t = rosterTeam(id); if (t && t !== abbr) ids.delete(id); });
      }
      if (ctx.rosterOnly && ctx.rosterOnly[abbr]) { [...ids].forEach(id => { if (!ctx.rosterOnly[abbr].has(id)) ids.delete(id); }); ctx.rosterOnly[abbr].forEach(id => { if (DATA.byPlayer.has(id)) ids.add(id); }); }
      const roles = [];
      ids.forEach(id => {
        const P = playerAt(id, O);
        if (!P) return;
        const pos = posOf(id);
        const status = ctx.avail(id, abbr);
        roles.push({ id, pos, P, status, out: isOutStatus(status), base: { tgt: P.share.tgt, car: P.share.car, att: P.share.att }, adj: [], share: null });
      });
      // starting QB: hint (depth chart / who actually threw) -> recent attempt leader who is available
      const qbs = roles.filter(r => r.pos === 'QB' || r.P.eff.att > 0);
      let qb = ctx.qbHint[abbr] && roles.find(r => r.id === ctx.qbHint[abbr] && !r.out) ? ctx.qbHint[abbr] : null;
      if (!qb) qb = qbs.filter(r => !r.out && r.pos === 'QB').sort((a, b) => (b.P.share.att * (b.P.lastOrd >= O - 3 ? 1 : 0.5)) - (a.P.share.att * (a.P.lastOrd >= O - 3 ? 1 : 0.5)))[0]?.id || null;
      const primaryQb = tp.T.primaryQb;
      // teammates whose absence or return moves volume around
      const roleOf = (r) => r.base.tgt >= 0.07 || r.base.car >= 0.12;
      const movers = roles.filter(r => roleOf(r) && r.pos !== 'QB');
      const active = roles.filter(r => !r.out);
      roles.forEach(j => {
        if (j.out || j.pos === 'QB') return;
        const jApps = j.P.apps.filter(a => a.team === abbr).slice(0, 8);
        if (!jApps.length) return;
        movers.forEach(x => {
          if (x.id === j.id) return;
          let wW = 0, wAll = 0;
          jApps.forEach((a, i) => { const w = Math.pow(0.5, i / HL.share); wAll += w; if (a.g.present.has(x.id)) wW += w; });
          const fWith = wAll > 0 ? wW / wAll : 1;
          const xOut = x.out;
          if (!xOut && fWith > 0.97) return;      // nothing has changed
          if (xOut && fWith < 0.03) return;       // already gone in every recent game: his absence is in the numbers
          ['tgt', 'car'].forEach(kind => {
            const vx = x.base[kind];
            if (vx < (kind === 'tgt' ? 0.05 : 0.08)) return;
            const aff = (kind === 'tgt' ? TGT_AFFINITY : CAR_AFFINITY)[x.pos] || {};
            const pool = active.filter(k => k.id !== x.id && k.pos !== 'QB');
            const den = pool.reduce((s, k) => s + (aff[k.pos] || 0) * k.base[kind], 0);
            const dH = den > 0 ? vx * 0.85 * (aff[j.pos] || 0) * j.base[kind] / den : 0;
            // measured: his share in games without x vs with x (only games since x first played for this team)
            const xFirst = (DATA.byPlayer.get(x.id) || []).filter(a => a.side.abbr === abbr).slice(-1)[0]?.g.ord ?? Infinity;
            const shKey = kind === 'tgt' ? 'tgtSh' : 'carSh';
            const withG = jApps.filter(a => a.ord >= xFirst && a.g.present.has(x.id)), woG = jApps.filter(a => a.ord >= xFirst && !a.g.present.has(x.id));
            let d = dH, nWo = woG.length;
            if (nWo >= 1 && withG.length >= 1) {
              // one game's shares are noisy: the measured change is capped at his whole vacated share and shrunk hard
              const dM = mean(woG.map(a => a[shKey])) - mean(withG.map(a => a[shKey]));
              d = (nWo * clamp(dM, -vx, vx) + 6 * dH) / (nWo + 6);
            }
            if (Math.abs(d) < 0.003) return;
            const delta = xOut ? fWith * d : -(1 - fWith) * d;
            if (Math.abs(delta) < 0.003) return;
            j.adj.push({ x: x.id, name: playerName(x.id), pos: x.pos, kind, delta, out: xOut, fWith, measured: nWo });
          });
        });
      });
      // apply, then keep the team's shares coherent (can't hand out more than 100% of targets / carries)
      roles.forEach(r => {
        r.share = { tgt: Math.max(0, r.base.tgt + r.adj.filter(a => a.kind === 'tgt').reduce((s, a) => s + a.delta, 0)), car: Math.max(0, r.base.car + r.adj.filter(a => a.kind === 'car').reduce((s, a) => s + a.delta, 0)), att: 0 };
        if (r.out) r.share = { tgt: 0, car: 0, att: 0 };
      });
      // only the starting QB plays: a benched or injured passer's runs must not crowd out the backs' carries
      roles.forEach(r => { if (r.pos === 'QB' && r.id !== qb) r.share = { tgt: 0, car: 0, att: 0 }; });
      const qbRole = roles.find(r => r.id === qb);
      if (qbRole) {
        qbRole.share.att = clamp(qbRole.base.att >= 0.85 ? qbRole.base.att : 0.97, 0.85, 1.0);
        if (qbRole.base.att < 0.5) qbRole.share.car = Math.max(qbRole.share.car, 0.07);   // new starter: a starter's share of QB runs
      }
      ['tgt', 'car'].forEach(kind => {
        const tot = roles.reduce((s, r) => s + r.share[kind], 0);
        if (tot > 1) roles.forEach(r => { r.share[kind] /= tot; });
      });
      tp.roles = roles;
      tp.qb = qb;
      tp.primaryQb = primaryQb;
      tp.qbChange = !!(qb && primaryQb && qb !== primaryQb);
      tp.qbF = 1;
      if (tp.qbChange) {
        const effQ = (id) => { const P = playerAt(id, O); const L = tp.L; if (!P) return L.cmpPct * L.ypcmp * 0.93; const k = 120; return ((P.eff.cmp + k * L.cmpPct * 0.95) / (P.eff.att + k)) * ((P.eff.pYd + 80 * L.ypcmp * 0.95) / (P.eff.cmp + 80)); };
        tp.qbF = clamp(Math.pow(effQ(qb) / Math.max(1, effQ(primaryQb)), 0.6), 0.75, 1.15);
      }
      return roles;
    }
    function roleFor(ctx, team, id) { return (ctx.teams[team]?.roles || []).find(r => r.id === String(id)) || null; }

    // ---------------------------------------------------------------- PLAYER PROJECTION
    function playerProjection(id, team, ctx) {
      const key = `${team}|${id}`;
      if (ctx.players.has(key)) return ctx.players.get(key);
      const tp = ctx.teams[team];
      const r = tp ? roleFor(ctx, team, id) : null;
      if (!r) { ctx.players.set(key, null); return null; }
      const O = ctx.O, L = tp.L, D = tp.D, P = r.P, pos = r.pos, wx = ctx.wx;
      const rp = recPos(pos), up = rushPos(pos);
      const w = MATCHUP_W;
      const nTgt = r.share.tgt * tp.tgt, nCar = r.share.car * tp.car, nAtt = r.share.att * tp.att;
      // receiving efficiency (shrunk to his position) x defense vs position x weather x QB change
      const crBase = (P.eff.rec + 25 * L.cr[rp]) / (P.eff.tgt + 25);
      const yprBase = (P.eff.reYd + 18 * L.ypr[rp]) / (P.eff.rec + 18);
      const crM = 1 + w * (D.cr[rp] - 1), yprM = 1 + w * (D.ypr[rp] - 1);
      const qbF = tp.qbChange ? tp.qbF : 1;
      const cr = clamp(crBase * crM * wx.cr * Math.pow(qbF, 0.35), 0.3, 0.95);
      const ypr = Math.max(2, yprBase * yprM * wx.ypr * Math.pow(qbF, 0.65));
      const recTd = (P.eff.reTd + 60 * L.recTdPerTgt[rp]) / (P.eff.tgt + 60) * Math.sqrt(D.recTd[rp]) * tp.tdMult;
      // rushing
      const kR = up === 'QB' ? 30 : 40;
      const ypcBase = (P.eff.rYd + kR * L.ypc[up]) / (P.eff.car + kR);
      const ypcM = 1 + w * (D.ypc[up === 'QB' ? 'QB' : 'RB'] - 1) * (up === 'QB' ? 0.5 : 1);
      const ypc = Math.max(0.5, ypcBase * ypcM * wx.ypc);
      const rushTd = (P.eff.rTd + 80 * L.rushTdPerCar[up]) / (P.eff.car + 80) * Math.sqrt(D.rushTd[up === 'QB' ? 'QB' : 'RB']) * tp.tdMult;
      // passing (starting QB only)
      let pass = null;
      if (nAtt > 0) {
        const rep = 0.92 + 0.08 * Math.min(1, P.eff.att / 150);   // little-used passers regress to a backup's level, not the league's
        const cmpBase = (P.eff.cmp + 100 * L.cmpPct * rep) / (P.eff.att + 100);
        const ypcmpBase = (P.eff.pYd + 60 * L.ypcmp * rep) / (P.eff.cmp + 60);
        const cmpM = 1 + w * (D.cmp - 1), ypcmpM = 1 + w * (D.ypcmp - 1);
        pass = {
          cmpPct: clamp(cmpBase * cmpM * wx.cmp, 0.45, 0.8), ypcmp: Math.max(6, ypcmpBase * ypcmpM * wx.ypcmp),
          tdAtt: (P.eff.pTd + 200 * L.tdPerAtt) / (P.eff.att + 200) * Math.sqrt(D.passTd) * tp.tdMult,
          intAtt: (P.eff.int + 300 * L.intPerAtt) / (P.eff.att + 300) * (1 + w * (D.int - 1)),
          cmpBase, ypcmpBase, cmpM, ypcmpM
        };
      }
      // kicker
      let kick = null;
      if (pos === 'K') {
        const T = tp.T;
        const lamFG = Math.max(0.3, (T.fgm || L.fgaPerGame * L.fgPct) * Math.pow(tp.pts / Math.max(12, T.pts || L.pts), 0.5) * wx.fg);
        const lamTD = Math.max(0.5, (tp.pts - 3 * lamFG) / 6.95);
        kick = { lamFG, lamXP: lamTD * L.xpPct };
      }
      const paramCv = 0.3 / Math.sqrt(Math.max(1, P.nEff) + 0.5);
      const out = { id: String(id), team, opp: tp.opp, pos, name: playerName(id), P, role: r, tp, nTgt, nCar, nAtt, paramCv,
        rec: { cr, ypr, crBase, yprBase, crM, yprM, recTd }, rush: { ypc, ypcBase, ypcM, rushTd }, pass, kick, qbF,
        status: r.status };
      ctx.players.set(key, out);
      return out;
    }

    // ---------------------------------------------------------------- DISTRIBUTIONS PER MARKET
    function nbVar(mu, size, paramCv) { return mu + mu * mu / size + (paramCv * mu) ** 2; }
    // Opportunity count (targets or RB carries) as an ordinary game mixed with an early exit (COUNT_MIX).
    // c scales the mean; s scales the ordinary-game variance (learned corrections). Returns a pmf array.
    function opportunityPmf(mu, nEff, P, { c = 1, s = 1, thinP = null } = {}) {
      const m = Math.max(0, mu * c);
      const e = P.exitP, phi = P.exitFrac;
      const muN = m / (1 - e + e * phi);
      const pc = P.a / Math.sqrt(Math.max(1, nEff) + 0.5);
      let vN = P.theta * muN + (pc * muN) ** 2;
      if (Math.abs(s - 1) > 1e-9) {
        // for catches, spread the learned scale over the whole catch variance (targets + the coin flip per target)
        vN = thinP ? s * vN + (s - 1) * muN * (1 - thinP) / Math.max(0.05, thinP) : s * vN;
        vN = Math.max(0.25 * muN, vN);
      }
      const kmax = Math.max(15, Math.ceil(muN + 12 * Math.sqrt(Math.max(vN, muN)) + 10));
      const base = countPmfArray(muN, vN, kmax);
      if (e > 0) {
        const ex = countPmfArray(phi * muN, phi * muN, kmax);
        for (let k = 0; k <= kmax; k++) base[k] = (1 - e) * base[k] + e * ex[k];
      }
      return base;
    }
    function pmfMoments(pmf) { let m = 0, m2 = 0; for (let k = 0; k < pmf.length; k++) { m += k * pmf[k]; m2 += k * k * pmf[k]; } return { mean: m, variance: Math.max(0, m2 - m * m) }; }
    // Catches = targets thinned by his catch rate (exact)
    function receptionPmf(pp, adj = {}) { return thinPmf(opportunityPmf(pp.nTgt, pp.P.nEff, COUNT_MIX.tgt, { ...adj, thinP: pp.rec.cr }), pp.rec.cr); }
    function rbCarryPmf(pp, adj = {}) { return opportunityPmf(pp.nCar, pp.P.nEff, COUNT_MIX.car, adj); }
    function rawMarketDist(pp, market) {
      const pos = pp.pos;
      // catches: exact pmf; its mean and variance also drive receiving yards
      let recPmf = null, recMean = 0, recVar = 0;
      if (pp.nTgt > 1e-6 && ['rec', 'rec_yds', 'rush_rec_yds'].includes(market)) { recPmf = receptionPmf(pp); ({ mean: recMean, variance: recVar } = pmfMoments(recPmf)); }
      const rbCar = pos === 'RB' && pp.nCar > 1e-6;
      let carPmf = null, carVar = 0;
      if (rbCar && ['rush_att', 'rush_yds', 'rush_rec_yds'].includes(market)) { carPmf = rbCarryPmf(pp); carVar = pmfMoments(carPmf).variance; }
      else carVar = nbVar(pp.nCar, pos === 'QB' ? NB_SIZE.qbCar : NB_SIZE.car, pp.paramCv);
      const carMean = carPmf ? pmfMoments(carPmf).mean : pp.nCar;
      const rushYds = () => compoundYards({ nMean: carMean, nVar: carVar, sevMean: pp.rush.ypc, sevCv: SEV_CV.rush[rushPos(pos)] || 1.3, shock: GAME_SHOCK.rush });
      const recYds = () => compoundYards({ nMean: recMean, nVar: recVar, sevMean: pp.rec.ypr, sevCv: SEV_CV.rec[recPos(pos)] || 0.9, shock: GAME_SHOCK.rec });
      const ps = pp.pass;
      const attVar = nbVar(pp.nAtt, NB_SIZE.att, pp.paramCv * 0.5);
      const cmpMean = ps ? pp.nAtt * ps.cmpPct : 0, cmpVar = ps ? ps.cmpPct ** 2 * attVar + pp.nAtt * ps.cmpPct * (1 - ps.cmpPct) : 0;
      const passYds = () => compoundYards({ nMean: cmpMean, nVar: cmpVar, sevMean: ps.ypcmp, sevCv: SEV_CV.pass, shock: GAME_SHOCK.pass });
      switch (market) {
        case 'rec': return recPmf ? distFromPmf(recPmf, 'mix') : buildCountDist(0, 0);
        case 'rec_yds': return recYds();
        case 'rush_att': return carPmf ? distFromPmf(carPmf, 'mix') : buildCountDist(pp.nCar, carVar);
        case 'rush_yds': return rushYds();
        case 'rush_rec_yds': return convolveDists(rushYds(), recYds());
        case 'pass_att': return ps ? buildCountDist(pp.nAtt, attVar) : null;
        case 'pass_cmp': return ps ? buildCountDist(cmpMean, cmpVar) : null;
        case 'pass_yds': return ps ? passYds() : null;
        case 'pass_rush_yds': return ps ? convolveDists(passYds(), rushYds()) : null;
        case 'pass_td': { if (!ps) return null; const m = pp.nAtt * ps.tdAtt; return buildCountDist(m, m + m * m / 9); }
        case 'pass_int': { if (!ps) return null; const m = pp.nAtt * ps.intAtt; return buildCountDist(m, m + m * m / 15); }
        case 'atd': { const m = pp.nCar * pp.rush.rushTd + pp.nTgt * pp.rec.recTd; return buildCountDist(m, m); }
        case 'k_pts': {
          if (!pp.kick) return null;
          const fg = buildCountDist(pp.kick.lamFG, pp.kick.lamFG * 1.05), xp = buildCountDist(pp.kick.lamXP, pp.kick.lamXP * 1.15);
          return convolveDists(scaleCountDist(fg, 3), xp);
        }
        default: return null;
      }
    }
    // Market distribution with the learned per-market correction (if switched on for this week)
    function marketDist(pp, market, ctx, { noLearn = false } = {}) {
      if (!pp) return null;
      const key = `${pp.team}|${pp.id}|${market}|${noLearn ? 0 : 1}`;
      if (ctx.dists.has(key)) return ctx.dists.get(key);
      const rawKey = `raw|${pp.team}|${pp.id}|${market}`;
      if (!ctx.dists.has(rawKey)) ctx.dists.set(rawKey, rawMarketDist(pp, market));
      const raw = ctx.dists.get(rawKey);
      let out = null;
      if (raw) {
        // corrections are learned per volume tier (a WR1 isn't corrected by what fringe players did)
        const Lr = noLearn || state.settings.learning === false ? null : learnedFor(market, ctx.O, raw.mean);
        let dist = raw;
        if (Lr && Lr.active) {
          const kind = MARKETS[market]?.kind;
          // targets/carries keep their shape (early-exit risk included); the rest scale as before
          if (market === 'rec' && pp.nTgt > 1e-6) dist = distFromPmf(receptionPmf(pp, { c: Lr.c, s: Lr.s }), 'mix');
          else if (market === 'rush_att' && pp.pos === 'RB' && pp.nCar > 1e-6) dist = distFromPmf(rbCarryPmf(pp, { c: Lr.c, s: Lr.s }), 'mix');
          else dist = kind === 'yards' ? transformDist(raw, Lr.c, Lr.s) : (raw.mean > 0 ? buildCountDist(raw.mean * Lr.c, raw.variance * Lr.c * Lr.c * Lr.s) : raw);
        }
        out = { dist, raw, learned: !!(Lr && Lr.active), learn: Lr };
      }
      ctx.dists.set(key, out);
      return out;
    }
    // What the projection would be with a neutral opponent (for the "matchup lift" checklist item)
    function matchupLift(pp, market) {
      if (!pp) return 0;
      const recL = pp.rec.crM * pp.rec.yprM - 1, rushL = pp.rush.ypcM - 1, passL = pp.pass ? pp.pass.cmpM * pp.pass.ypcmpM - 1 : 0;
      switch (market) {
        case 'rec': return pp.rec.crM - 1;
        case 'rec_yds': return recL;
        case 'rush_yds': return rushL;
        case 'rush_rec_yds': { const a = pp.nCar * pp.rush.ypc, b = pp.nTgt * pp.rec.cr * pp.rec.ypr; return a + b > 0 ? (a * rushL + b * recL) / (a + b) : 0; }
        case 'pass_cmp': return pp.pass ? pp.pass.cmpM - 1 : 0;
        case 'pass_yds': case 'pass_rush_yds': return passL;
        default: return 0;
      }
    }
    function typicalLine(dist) { return Math.max(0.5, distQuantile(dist, 0.5) - 0.5); }
    // The half-point line where the Over is closest to a coin flip (where a book's main line usually sits)
    function evenMoneyLine(dist) {
      const m = distQuantile(dist, 0.5);
      let best = Math.max(0.5, m - 0.5), bd = Infinity;
      [m - 0.5, m + 0.5].filter(L => L > 0).forEach(L => { const d = Math.abs(lineOutcomeProbs(dist, L, 'Over').win - 0.5); if (d < bd - 1e-12) { bd = d; best = L; } });
      return best;
    }

    // ---------------------------------------------------------------- GOLD MOTOR (role surge)
    // Gold = his share of team targets / carries over the last 3 games is well above his season
    // share, and big enough to matter. Box-score only (ESPN has no snap or route data).
    function goldFor(P) {
      const g = state.settings.gold || DEFAULT_SETTINGS.gold;
      if (!P || P.n < 4) return null;
      const win = P.apps.slice(0, Math.max(2, g.window || 3));
      const share = (arr, k) => { const num = arr.reduce((s, a) => s + a.L[k], 0), den = arr.reduce((s, a) => s + a.side.tot[k], 0); return den > 0 ? num / den : 0; };
      const rest = P.apps.slice(win.length, win.length + 10);
      if (rest.length < 2) return null;
      const tN = share(win, 'tgt'), tS = share(rest, 'tgt'), cN = share(win, 'car'), cS = share(rest, 'car');
      const surge = (now, before, min) => (now >= min && before > 0.02 ? (now / before - 1) * 100 : -999);
      const sT = surge(tN, tS, g.minTgtShare), sC = surge(cN, cS, g.minCarShare);
      const best = Math.max(sT, sC);
      if (best < (g.surgePct || 20)) return null;
      return { kind: sT >= sC ? 'targets' : 'carries', now: sT >= sC ? tN : cN, before: sT >= sC ? tS : cS, surge: best };
    }

    // =========================================================================
    // GRADING — what earns an A++ is decided by results, walk-forward.
    // Model-line picks all sit at the model's own median, so the model gives
    // every one of them about the same chance; the grade is a checklist on top.
    // Each checklist item is scored every replayed week on every clean prop the
    // scan saw (only weeks before the pick's week count) and stays in the A++
    // recipe only while results support it. One A++ per player per game.
    // =========================================================================
    const GRADE_INGS = [
      { key: 'steady', bit: 1, label: 'Steady projection', strict: "projection ÷ spread at the market's A++ bar", relaxed: 'A+ bar', defaultOn: true },
      { key: 'safe', bit: 2, label: 'Cold-game insulation', strict: 'insulation 78+', relaxed: '68+', defaultOn: true },
      { key: 'season', bit: 4, label: 'Season record at the line', strict: 'cleared this line in 60%+ of his games (6+ games)', relaxed: '55%+', defaultOn: true },
      { key: 'hot', bit: 8, label: 'Hot last 5', strict: 'cleared this line 4+ of his last 5', relaxed: '3+', defaultOn: false },
      { key: 'matchup', bit: 16, label: 'Favorable matchup', strict: 'matchup adds to the projection', relaxed: 'costs under 3%', defaultOn: false },
      { key: 'surge', bit: 32, label: 'Role surge (★ Gold Motor)', strict: 'share of targets/carries surging over the last 3 games (Gold Motor thresholds)', relaxed: 'same', defaultOn: false }
    ];
    const GRADE_DEFAULT_ACTIVE = GRADE_INGS.filter(g => g.defaultOn).reduce((m, g) => m | g.bit, 0);
    const GRADE_TIERS = ['A++', 'A+', 'A'];
    const GRADE_ORDER = ['FLAG', 'B', 'A', 'A+', 'A++'];
    const GRADE_AUDIT_MIN_N = 250;
    const GRADE_AUDIT_CLUSTER = 1.8;
    const GRADE_Z_ON = 2.0, GRADE_Z_OFF = -1.5;
    function capGrade(g, cap) { return GRADE_ORDER.indexOf(g) > GRADE_ORDER.indexOf(cap) ? cap : g; }

    function gradeIngredients({ market, consistency, insul, seasonRate, l5Rate, lift, surge }) {
      let m = 0, r = 0;
      const bar = STEADY_BAR[market];
      if (bar && isNum(consistency)) { if (consistency >= bar[0]) m |= 1; if (consistency >= bar[1]) r |= 1; }
      if (isNum(insul)) { if (insul >= 78) m |= 2; if (insul >= 68) r |= 2; }
      if (isNum(seasonRate)) { if (seasonRate >= 0.6) m |= 4; if (seasonRate >= 0.55) r |= 4; }
      if (isNum(l5Rate)) { if (l5Rate >= 0.8) m |= 8; if (l5Rate >= 0.6) r |= 8; }
      if (isNum(lift)) { if (lift >= 0) m |= 16; if (lift >= -0.03) r |= 16; }
      if (surge) { m |= 32; r |= 32; }
      return { m, r };
    }
    // The starting recipe without evidence (kept so the Report Card can compare it on the same picks)
    function oldModelGrade(ingr) {
      if ((ingr.m & GRADE_DEFAULT_ACTIVE) === GRADE_DEFAULT_ACTIVE) return 'A++';
      if ((ingr.r & GRADE_DEFAULT_ACTIVE) === GRADE_DEFAULT_ACTIVE) return 'A+';
      return 'A';
    }
    function modelGradeFrom(ingr, active) {
      if (!active) return 'A';
      if ((ingr.m & active) === active) return 'A++';
      if ((ingr.r & active) === active) return 'A+';
      return 'A';
    }
    // k[i] = [nWith, hitsWith, sumPWith, sumSqResidWith, nWithout, hitsWithout, sumPWithout, sumSqResidWithout]
    function gradeAuditEmpty() { return { k: GRADE_INGS.map(() => [0, 0, 0, 0, 0, 0, 0, 0]), t: { o: GRADE_TIERS.map(() => [0, 0, 0]), n: GRADE_TIERS.map(() => [0, 0, 0]) } }; }
    function gradeAuditAdd(acc, { m, p, y, oldGrade, newGrade }) {
      const res = y - p;
      GRADE_INGS.forEach((g, i) => { const a = acc.k[i], o = (m & g.bit) ? 0 : 4; a[o]++; a[o + 1] += y; a[o + 2] += p; a[o + 3] += res * res; });
      const to = GRADE_TIERS.indexOf(oldGrade), tn = GRADE_TIERS.indexOf(newGrade);
      if (to >= 0) { const a = acc.t.o[to]; a[0]++; a[1] += y; a[2] += p; }
      if (tn >= 0) { const a = acc.t.n[tn]; a[0]++; a[1] += y; a[2] += p; }
      return acc;
    }
    function gradeAuditRound(acc) { const r = (x) => +(+x).toFixed(3); return { k: acc.k.map(a => a.map(r)), t: { o: acc.t.o.map(a => a.map(r)), n: acc.t.n.map(a => a.map(r)) } }; }
    function gradeAuditSum(list) {
      const s = gradeAuditEmpty();
      list.forEach(d => {
        if (!d || !Array.isArray(d.k)) return;
        d.k.forEach((a, i) => { if (s.k[i]) a.forEach((v, j) => { s.k[i][j] += +v || 0; }); });
        ['o', 'n'].forEach(w => (d.t?.[w] || []).forEach((a, i) => a.forEach((v, j) => { s.t[w][i][j] += +v || 0; })));
      });
      return s;
    }
    function gradeRecipeFromSum(sum) {
      const ev = GRADE_INGS.map((g, i) => {
        const [nW, hW, pW, qW, nO, hO, pO, qO] = sum.k[i];
        const mW = nW ? (hW - pW) / nW : null, mO = nO ? (hO - pO) / nO : null;
        const vW = nW ? Math.max(1e-6, qW / nW - mW * mW) : null, vO = nO ? Math.max(1e-6, qO / nO - mO * mO) : null;
        const diff = isNum(mW) && isNum(mO) ? mW - mO : null;
        const se = nW && nO ? Math.sqrt(vW / nW + vO / nO) * GRADE_AUDIT_CLUSTER : null;
        const z = isNum(diff) && se > 0 ? diff / se : null;
        const enough = nW >= GRADE_AUDIT_MIN_N && nO >= GRADE_AUDIT_MIN_N;
        let on = g.defaultOn, verdict = enough ? 'no clear effect yet' : 'not enough results yet';
        if (enough && z >= GRADE_Z_ON) { on = true; verdict = 'proven to help'; }
        else if (enough && z <= GRADE_Z_OFF) { on = false; verdict = 'proven to hurt'; }
        return { ...g, on, verdict, enough, nW, nO, rateW: nW ? hW / nW : null, rateO: nO ? hO / nO : null, predW: nW ? pW / nW : null, predO: nO ? pO / nO : null, diff, z };
      });
      const active = ev.filter(x => x.on).reduce((m, x) => m | x.bit, 0);
      return { active, ev, tiers: sum.t };
    }
    const gradeMemo = { rev: -1, byOrd: new Map() };
    // Recipe in force for week ord O: built only from weeks before O (no peeking).
    function gradeRecipeFor(O) {
      const ga = state.gradeAudit || { rev: 0, weeks: {} };
      if (gradeMemo.rev !== ga.rev) { gradeMemo.rev = ga.rev; gradeMemo.byOrd.clear(); }
      const key = O || 0;
      if (gradeMemo.byOrd.has(key)) return gradeMemo.byOrd.get(key);
      const weeks = Object.keys(ga.weeks || {}).filter(k => !O || ordOfWeekKey(k) < O).sort((a, b) => ordOfWeekKey(a) - ordOfWeekKey(b));
      if (O && weeks.length) assertNoLeak(ordOfWeekKey(weeks[weeks.length - 1]), O, 'grade recipe');
      const rec = { ...gradeRecipeFromSum(gradeAuditSum(weeks.map(k => ga.weeks[k]))), nWeeks: weeks.length, through: weeks[weeks.length - 1] || null };
      gradeMemo.byOrd.set(key, rec);
      return rec;
    }

    // ---- one A++ per player per game: a real price first, then season record at the line, then the model's chance
    function a2Rank(ev) { return [ev.gradeBasis === 'ev' ? 1 : 0, isNum(ev.evPct) ? ev.evPct : -99, isNum(ev.seasonRate) ? ev.seasonRate : 0, isNum(ev.hitProb) ? ev.hitProb : 0]; }
    function a2Better(a, b) { const x = a2Rank(a), y = a2Rank(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; }
    function a2Key(ev) { return `${ev.athleteId}|${ev.eventId}`; }
    function capStackedA2(evs) {
      const owners = new Map();
      evs.forEach(ev => { if (ev.grade !== 'A++') return; const k = a2Key(ev), cur = owners.get(k); if (!cur || a2Better(ev, cur)) owners.set(k, ev); });
      return evs.map(ev => {
        if (ev.grade !== 'A++') return ev;
        const own = owners.get(a2Key(ev));
        return own && own !== ev ? { ...ev, grade: 'A+', gradeColor: 'emerald', stackedBy: own.market } : ev;
      });
    }

    // =========================================================================
    // PROP EVALUATION — win %, push, EV at your price, Kelly, hit rates at the
    // line, red flags, Cold-Game Insulation (0–100) and the grade.
    // =========================================================================
    function slateGameFor(weekKeyArg, eventId) {
      const wc = sync.weekCache.get(weekKeyArg);
      const g = wc?.games.find(x => x.eventId === String(eventId));
      if (g) return g;
      ensureIndex();
      const ig = DATA.byId.get(String(eventId));
      return ig ? idxGameAsSlate(ig) : null;
    }
    function idxGameAsSlate(g) {
      return { eventId: g.id, home: g.home, away: g.away, spreadHome: g.spH, total: g.tot, indoor: g.indoor === 1 ? true : g.indoor === 0 ? false : null,
        weather: g.wx, kickoff: g.kickoff, weekKey: g.wk, dateKey: etDateKey(g.kickoff), state: 'post', homeScore: g.hs, awayScore: g.as, season: g.season, stype: g.stype, week: g.week };
    }
    // Live view of a game: today's injury report (rosters + depth charts) decides who plays and who starts at QB.
    function liveCtxFor(game) {
      const O = ordOfWeekKey(game.weekKey);
      const qb = {};
      [game.home, game.away].forEach(t => {
        const d = ROSTERS.depth[t];
        const first = d?.qb?.find(id => !isOutStatus(designation(id, t)));
        if (first) qb[t] = first;
      });
      return gameCtx(game, O, { mode: 'live', avail: (id, abbr) => liveStatus(id, abbr, O), qb, tag: `${ROSTERS.at}|${ROSTERS.depthAt}|${Object.keys(ROSTERS.depth).length}` });
    }
    // Replay of a finished game: the box score is the injury report (who played), the QB who threw most started.
    function replayCtxFor(ig) {
      const qb = {};
      Object.values(ig.sides).forEach(s => { const q = [...s.lines].sort((a, b) => b.att - a.att)[0]; if (q && q.att > 0) qb[s.abbr] = q.id; });
      return gameCtx(idxGameAsSlate(ig), ig.ord, { mode: 'replay', avail: (id) => (ig.present.has(String(id)) ? 'Active' : 'Out'), qb });
    }

    const evalCache = new Map();
    let evalCacheKey = '';
    function evalCacheReset() {
      const k = `${DATA.ver}|${brain.rev}|${state.learn.rev || 0}|${state.gradeAudit.rev || 0}|${state.settings.learning}|${state.bankroll}|${state.settings.kellyFraction}|${state.settings.kellyCapPct}|${ROSTERS.at}|${ROSTERS.depthAt}`;
      if (k !== evalCacheKey) { evalCache.clear(); evalCacheKey = k; }
    }
    function noDataEval(base, why) {
      return { ...base, proj: null, stdDev: null, dist: null, hitProb: null, pushProb: 0, median: null, evPct: null, fairMult: null, kellyStake: 0, insul: null,
        flags: [{ code: 'NODATA', label: why, sev: 'amber' }], grade: '—', gradeColor: 'gray', gradeBasis: 'model', nGames: 0, hitL5: null, hitSeason: null, pp: null };
    }

    // prop: { id, athleteId, player, team, opp, eventId, weekKey, market, side, line, mult }
    // opts: { line, side, mult, ctx (replay context) }
    function evaluateProp(prop, opts = {}) {
      evalCacheReset();
      const line = isNum(+opts.line) && opts.line !== '' && opts.line !== null && opts.line !== undefined ? +opts.line : +prop.line;
      const side = opts.side || prop.side || 'Over';
      const mult = parsePrice(opts.mult !== undefined ? opts.mult : prop.mult);
      const ck = opts.ctx ? null : `${prop.id}|${prop.athleteId}|${prop.market}|${line}|${side}|${mult}|${prop.eventId}`;
      if (ck && evalCache.has(ck)) return evalCache.get(ck);
      const game = opts.ctx ? opts.ctx.game : slateGameFor(prop.weekKey, prop.eventId);
      const base = { ...prop, line, side, mult, game };
      let out;
      if (!game) out = noDataEval(base, 'Game not on the ESPN schedule');
      else {
        const ctx = opts.ctx || liveCtxFor(game);
        const pp = playerProjection(prop.athleteId, prop.team, ctx);
        const md = pp ? marketDist(pp, prop.market, ctx) : null;
        if (!pp) out = noDataEval(base, DATA.games.length ? 'No ESPN box scores for him this season' : 'Season box scores still loading…');
        else if (!md) out = noDataEval(base, `No ${marketLabel(prop.market)} projection for a ${pp.pos}`);
        else out = finishEval(base, pp, md, ctx, line, side, mult);
      }
      if (ck) { if (evalCache.size > 4000) evalCache.clear(); evalCache.set(ck, out); }
      return out;
    }

    function finishEval(base, pp, md, ctx, line, side, mult) {
      const market = base.market, dist = md.dist;
      const lp = lineOutcomeProbs(dist, line, side);
      let win = clamp(lp.win, 0.01, 0.99), push = Math.min(lp.push, 1 - win);
      const rawWin = md.learned ? clamp(lineOutcomeProbs(md.raw, line, side).win, 0.01, 0.99) : null;
      let evPct = mult ? +(expectedValue(win, push, mult) * 100).toFixed(1) : null;
      let kelly = mult ? kellyFull(win, push, mult) : 0;
      const stakeOf = (k) => +(Math.min((+state.settings.kellyCapPct || 5) / 100, k * (+state.settings.kellyFraction || 0.25)) * state.bankroll).toFixed(2);
      let kellyStake = stakeOf(kelly);
      let fairMult = fairMultiplier(win, push);
      const win0 = win, push0 = push;
      const curSeason = Math.floor(ctx.O / 100);
      const vals = pp.P.apps.map(a => computeMarketStat(a.L, market));
      const sznVals = pp.P.apps.filter(a => a.g.season === curSeason).map(a => computeMarketStat(a.L, market));
      const hitL5 = hitRateAt(vals.slice(0, 5), line, side), hitSeason = hitRateAt(sznVals, line, side);
      const l5Rate = hitL5.n - hitL5.pushes >= 4 ? hitRate(hitL5) : null;
      const seasonDecided = hitSeason.n - hitSeason.pushes;
      const seasonRate = seasonDecided >= 6 ? hitSeason.hits / seasonDecided : null;
      const { flags, insul, gap } = flagsFor(pp, market, ctx, side, win, push, hitSeason);
      const consistency = dist.mean / Math.max(0.5, dist.sd);
      const lift = matchupLift(pp, market);
      const gold = goldFor(pp.P);
      const ingr = gradeIngredients({ market, consistency, insul, seasonRate, l5Rate, lift, surge: !!gold });
      const gradeBasis = isNum(evPct) ? 'ev' : 'model';
      const recipe = gradeBasis === 'model' ? gradeRecipeFor(ctx.O) : null;
      const redCount = flags.filter(f => f.sev === 'red').length;
      let grade = 'A', gradeColor = 'cyan', oldGrade = null;
      if (redCount >= 2 || insul < 45) { grade = 'FLAG'; gradeColor = 'crimson'; }
      else if (redCount === 1 || insul < 65) { grade = 'B'; gradeColor = 'amber'; }
      else if (gradeBasis === 'ev' && evPct >= 6.0 && insul >= 78) { grade = 'A++'; gradeColor = 'emerald'; }
      else if (gradeBasis === 'ev' && evPct >= 1.5 && insul >= 68) { grade = 'A+'; gradeColor = 'emerald'; }
      else if (gradeBasis === 'model') {
        grade = modelGradeFrom(ingr, recipe.active);
        oldGrade = oldModelGrade(ingr);
        if (grade !== 'A') gradeColor = 'emerald';
      }
      if (GRADE_ORDER.includes(grade) && gap) { grade = capGrade(grade, 'A+'); if (oldGrade) oldGrade = capGrade(oldGrade, 'A+'); }
      if (grade === 'A') gradeColor = 'cyan';
      if (!oldGrade) oldGrade = grade;
      // the brain: facts known before kickoff -> live ideas as of this week (never ones decided later)
      const brainMask = brainFeatures({ home: base.team === ctx.game.home, spread: pp.tp?.spread, total: ctx.game.total, wx: ctx.wxKind, lift, roleUp: !!gold,
        tmOut: (pp.role?.adj || []).some(a => a.out && a.delta > 0.005), qbChg: !!pp.tp?.qbChange, l5Rate, seasonRate, pos: pp.pos, ingr: ingr.m,
        modelGrade: gradeBasis === 'model' ? grade : null, p: win0, prime: brainPrime(ctx.game.kickoff) });
      const bmi = BRAIN_MARKETS.indexOf(market);
      const brainCall = grade !== 'FLAG' && bmi >= 0 ? brainAdjust(brainMask, bmi, ctx.game.weekKey || base.weekKey) : null;
      if (brainCall) {
        win = clamp(win0 + (side === 'Over' ? 1 : -1) * brainCall.adj, 0.01, 0.99); push = Math.min(push0, 1 - win);
        evPct = mult ? +(expectedValue(win, push, mult) * 100).toFixed(1) : null;
        kelly = mult ? kellyFull(win, push, mult) : 0; kellyStake = stakeOf(kelly); fairMult = fairMultiplier(win, push);
      }
      return { ...base, pp, ctx, eventId: base.eventId || ctx.game.eventId, kickoff: ctx.game.kickoff, pos: pp.pos, preBrainProb: win0, prePush: push0, brain: brainCall, brainMask,
        proj: +dist.mean.toFixed(1), stdDev: +dist.sd.toFixed(1), dist, hitProb: win, pushProb: push, rawWin, learned: md.learned, learn: md.learn,
        median: distQuantile(dist, 0.5), p25: distQuantile(dist, 0.25), p75: distQuantile(dist, 0.75),
        impliedProb: mult ? 1 / mult : null, evPct, fairMult, kellyStake, insul, flags, grade, gradeColor, gradeBasis, oldGrade,
        ingr: ingr.m, ingrRelaxed: ingr.r, recipeActive: recipe ? recipe.active : null, seasonRate, l5Rate, lift, consistency,
        nGames: pp.P.n, hitL5, hitSeason, gold, roleSpike: !!gold, status: pp.status };
    }

    // Red flags and Cold-Game Insulation (0–100): how well this prop survives a bad game script, weather or role wobble.
    function flagsFor(pp, market, ctx, side, win, push, hitSeason) {
      const flags = [];
      const kind = MARKETS[market]?.kind;
      const pos = pp.pos, tp = pp.tp, sp = tp.spread;
      let insul = 76;
      if (['rec', 'rush_att', 'pass_att', 'pass_cmp'].includes(market)) insul += 10;
      else if (['rush_rec_yds', 'pass_rush_yds'].includes(market)) insul += 6;
      else if (market === 'k_pts') insul -= 6;
      if (kind === 'td') { insul -= 30; flags.push({ code: 'TD', label: 'Touchdown variance', sev: 'red' }); }
      if (isNum(pp.P.oppCv) && pp.P.n >= 4) {
        if (pp.P.oppCv <= 0.25) insul += 5;
        else if (pp.P.oppCv >= 0.5) { insul -= 10; flags.push({ code: 'VOLATILE', label: `Volatile role (touches swing ${Math.round(pp.P.oppCv * 100)}%)`, sev: 'amber' }); }
      }
      if (['rec_yds', 'rush_rec_yds'].includes(market) && pp.rec.yprBase >= 15 && pp.rec.crBase <= 0.6) { insul -= 12; flags.push({ code: 'DEEP', label: `Boom/bust deep threat (${pp.rec.yprBase.toFixed(1)} YPR)`, sev: 'amber' }); }
      const rushMk = ['rush_yds', 'rush_att', 'rush_rec_yds'].includes(market), passMk = ['pass_yds', 'pass_att', 'pass_cmp', 'pass_rush_yds', 'rec', 'rec_yds'].includes(market);
      if (isNum(sp)) {
        if (rushMk && pos === 'RB' && sp >= 7 && side === 'Over') { insul -= 14; flags.push({ code: 'SCRIPT', label: `Negative script (+${sp} dog)`, sev: 'red' }); }
        else if (passMk && sp <= -10 && side === 'Over') { insul -= 8; flags.push({ code: 'CLOCK', label: `Clock-kill risk (${sp} fav)`, sev: 'amber' }); }
        if (Math.abs(sp) >= 10.5) { insul -= 6; flags.push({ code: 'BLOWOUT', label: `Blowout spread (${sp > 0 ? '+' : ''}${sp})`, sev: 'amber' }); }
      }
      const wxk = ctx.wxKind;
      if (['rain', 'snow', 'wind'].includes(wxk) && (passMk || market === 'k_pts')) {
        const bad = wxk !== 'rain';
        insul -= bad ? 12 : 6;
        flags.push({ code: 'WEATHER', label: `${wxk === 'rain' ? 'Rain' : wxk === 'snow' ? 'Snow' : 'Wind'} in forecast`, sev: bad ? 'red' : 'amber' });
      }
      const st = pp.status;
      if (st === 'Questionable') { insul -= 10; flags.push({ code: 'INJ', label: 'ESPN: Questionable', sev: 'amber' }); }
      else if (st === 'Doubtful') { insul -= 30; flags.push({ code: 'INJ', label: 'ESPN: Doubtful', sev: 'red' }); }
      else if (st === 'Out' || st === 'IR') { insul -= 45; flags.push({ code: 'OUT', label: `ESPN: ${st === 'IR' ? 'Injured Reserve' : 'Out'}`, sev: 'red' }); }
      else if (st === 'NotRostered') { insul -= 45; flags.push({ code: 'OUT', label: 'Not on ESPN active roster (IR / released)', sev: 'red' }); }
      else if (st === 'Inactive') { insul -= 45; flags.push({ code: 'OUT', label: 'Missed last game, not a depth-chart starter', sev: 'red' }); }
      if (tp.qbChange && (pos === 'QB' || ['rec', 'rec_yds', 'rush_rec_yds'].includes(market))) { insul -= 12; flags.push({ code: 'BACKUP_QB', label: `QB change (${playerName(tp.qb).split(' ').slice(-1)[0]} starting)`, sev: 'amber' }); }
      const returning = pp.role.adj.filter(a => !a.out && a.delta < 0).reduce((s, a) => s + a.delta, 0);
      if (returning <= -0.03) {
        const who = pp.role.adj.filter(a => !a.out && a.delta < 0).sort((a, b) => a.delta - b.delta)[0];
        insul -= 10; flags.push({ code: 'ROLE', label: `${who.name.split(' ').slice(-1)[0]} back — share may shrink`, sev: 'amber' });
      }
      if (pp.P.n < 3) { insul -= 15; flags.push({ code: 'THIN', label: `Only ${pp.P.n} game${pp.P.n === 1 ? '' : 's'} of data`, sev: 'amber' }); }
      if (ctx.mode === 'live' && pp.P.team !== pp.team) { insul -= 8; flags.push({ code: 'NEW_TEAM', label: `New team (was ${pp.P.team})`, sev: 'amber' }); }
      if (side === 'Over') {
        const D = tp.D;
        const f = ['rec', 'rec_yds'].includes(market) ? D.ypt[recPos(pos)] : rushMk && pos !== 'QB' ? D.ypc.RB : ['pass_yds', 'pass_cmp', 'pass_rush_yds'].includes(market) ? D.cmp * D.ypcmp : 1;
        if (isNum(f) && f <= 0.86 && D.n >= 4) { insul -= 12; flags.push({ code: 'ELITE_D', label: `Tough D vs ${pos} (${tp.opp})`, sev: 'red' }); }
      }
      let gap = false;
      if (hitSeason && hitSeason.n - hitSeason.pushes >= 6) {
        const emp = hitSeason.hits / (hitSeason.n - hitSeason.pushes);
        const model = win / Math.max(1e-6, 1 - push);
        if (Math.abs(model - emp) > 0.22) { gap = true; flags.push({ code: 'GAP', label: `Model ${Math.round(model * 100)}% vs ${Math.round(emp * 100)}% this season`, sev: 'amber' }); }
      }
      insul = Math.max(5, Math.min(99, Math.round(insul)));
      return { flags, insul, gap };
    }

    // =========================================================================
    // LEARNING FROM PAST RESULTS — every replayed week records, for every
    // player with a role and every market (not just the picks), the raw model's
    // projection vs what happened. Per market AND volume tier it learns a bias
    // (x c on the projection) and a spread scale (x s on the variance), shrunk
    // toward "no change". Walk-forward only: a week's correction comes from earlier weeks,
    // and it switches on only after it has beaten the raw model on 500+
    // player-games it had not seen (likelihood and squared error).
    // =========================================================================
    const LEARN_MARKETS = ['pass_yds', 'pass_att', 'pass_cmp', 'pass_rush_yds', 'rush_yds', 'rush_att', 'rec', 'rec_yds', 'rush_rec_yds'];
    const LEARN_MIN_FIT = 300, LEARN_MIN_PROOF = 500, LEARN_KAPPA_C = 150, LEARN_KAPPA_S = 100;
    // Volume tiers (by the raw projection): a correction learned on fringe players (whose roles swing)
    // must not widen or shift a WR1's distribution, so each tier learns its own bias and spread.
    const LEARN_TIERS = { rec: [3, 5], rec_yds: [30, 55], rush_yds: [35, 60], rush_att: [9, 14], rush_rec_yds: [45, 80] };
    const LEARN_VER = 2;
    function learnTierCount(market) { return (LEARN_TIERS[market] || []).length + 1; }
    function learnTierOf(market, mu) { const th = LEARN_TIERS[market] || []; let t = 0; while (t < th.length && +mu >= th[t]) t++; return t; }
    function learnTierLabel(market, t) {
      const th = LEARN_TIERS[market] || [];
      if (!th.length) return 'all';
      return t === 0 ? `under ${th[0]}` : t >= th.length ? `${th[th.length - 1]}+` : `${th[t - 1]}–${th[t]}`;
    }
    // per week per market per tier: [n, A=Σyμ/v, B=Σμ²/v, Syy=Σy²/v, proofN, proofLL, proofSq (error saved), proofSqBase (raw error)]
    function learnSums(O, market, tier = 0) {
      const out = [0, 0, 0, 0, 0, 0, 0, 0];
      Object.entries(state.learn.weeks || {}).forEach(([wk, rec]) => {
        if (!rec || rec.v !== LEARN_VER || ordOfWeekKey(wk) >= O) return;   // older formats are ignored until the week is replayed
        assertNoLeak(ordOfWeekKey(wk), O, 'learned weights');
        const a = rec.m?.[market]?.[tier];
        if (Array.isArray(a)) a.forEach((v, i) => { out[i] += +v || 0; });
      });
      return out;
    }
    function learnFit(sums) {
      const [n, A, B, Syy] = sums;
      if (n < LEARN_MIN_FIT || !(B > 0)) return null;
      const bBar = B / n;
      const c = clamp((A + LEARN_KAPPA_C * bBar) / (B + LEARN_KAPPA_C * bBar), 0.85, 1.15);
      const resid = Math.max(0, (Syy - 2 * c * A + c * c * B) / (c * c));
      const s = clamp((resid + LEARN_KAPPA_S) / (n + LEARN_KAPPA_S), 0.7, 1.6);
      return { c, s };
    }
    const learnMemo = { rev: -1, map: new Map() };
    function learnedForTier(market, O, tier) {
      if (!LEARN_MARKETS.includes(market)) return { active: false, c: 1, s: 1, n: 0, tier: 0, tierLabel: 'all', status: 'not learned' };
      const rev = state.learn.rev || 0;
      if (learnMemo.rev !== rev) { learnMemo.rev = rev; learnMemo.map.clear(); }
      const key = `${market}|${tier}|${O}`;
      if (learnMemo.map.has(key)) return learnMemo.map.get(key);
      const sums = learnSums(O, market, tier);
      const fit = learnFit(sums);
      const [n, , , , pN, pLL, pSq, pSqBase] = sums;
      const tierLabel = learnTierLabel(market, tier);
      let out;
      if (!fit) out = { active: false, c: 1, s: 1, n, pN, tier, tierLabel, status: 'collecting' };
      else {
        // proven: better likelihood on unseen player-games, and squared error no worse than 1%
        const proven = pN >= LEARN_MIN_PROOF && pLL > 0 && pSq >= -0.01 * pSqBase;
        out = { active: proven, c: fit.c, s: fit.s, n, pN, pLL, pSq, tier, tierLabel, status: proven ? 'active' : 'testing' };
      }
      learnMemo.map.set(key, out);
      return out;
    }
    // mu = the raw (uncorrected) projection, which picks the tier
    function learnedFor(market, O, mu = 0) { return learnedForTier(market, O, learnTierOf(market, mu)); }
    function normLL(y, m, v) { const vv = Math.max(1e-6, v); return -0.5 * Math.log(2 * Math.PI * vv) - (y - m) * (y - m) / (2 * vv); }
    // rows: [{ market, mu, v, y }] for one finished week, measured against corrections from earlier weeks only
    function recordLearningWeek(wk, rows) {
      const O = ordOfWeekKey(wk);
      const m = {};
      const priorFit = new Map();
      rows.forEach(r => {
        if (!LEARN_MARKETS.includes(r.market) || !(r.v > 0) || !(r.mu > 0)) return;
        const t = learnTierOf(r.market, r.mu);
        const tiers = m[r.market] || (m[r.market] = Array.from({ length: learnTierCount(r.market) }, () => [0, 0, 0, 0, 0, 0, 0, 0]));
        const a = tiers[t];
        a[0]++; a[1] += r.y * r.mu / r.v; a[2] += r.mu * r.mu / r.v; a[3] += r.y * r.y / r.v;
        const fk = `${r.market}|${t}`;
        if (!priorFit.has(fk)) priorFit.set(fk, learnFit(learnSums(O, r.market, t)));
        const f = priorFit.get(fk);
        if (f) {
          a[4]++;
          a[5] += normLL(r.y, f.c * r.mu, f.c * f.c * f.s * r.v) - normLL(r.y, r.mu, r.v);
          a[6] += (r.y - r.mu) ** 2 - (r.y - f.c * r.mu) ** 2;
          a[7] += (r.y - r.mu) ** 2;
        }
      });
      Object.values(m).forEach(tiers => tiers.forEach(a => { for (let i = 1; i < a.length; i++) a[i] = +a[i].toFixed(3); }));
      state.learn.weeks[wk] = { v: LEARN_VER, m, at: Date.now() };
      state.learn.rev = (state.learn.rev || 0) + 1;
    }
    function learningSummary(O) {
      return LEARN_MARKETS.flatMap(mk => Array.from({ length: learnTierCount(mk) }, (_, t) => ({ market: mk, ...learnedForTier(mk, O, t) })));
    }

    // =========================================================================
    // AUTO-CANDIDATES — every player with a real role on the week's slate is
    // scanned; the best 30 player/market spots are auto-tracked and the top 15
    // go on the Prop Board at the model's typical line (median − 0.5).
    // The same scan replays past weeks for Prop History, learning and the ladder.
    // =========================================================================
    const AUTO_COUNT = 30, BOARD_TOP = 15, PICKS_VERSION = 2;   // 2 = nfl-1.1: every past week is replayed once
    const AUTO_TRACK_GRADES = ['A++', 'A+', 'A'];
    const cand = { weekKey: '', rows: [], allRows: [], building: false, builtAt: null, done: 0, total: 0, sig: '' };

    // Which markets a player qualifies for (enough volume that a book would post the line)
    function eligibleMarkets(pp) {
      const out = [];
      if (pp.pos === 'QB') {
        if (pp.nAtt >= 15) { out.push('pass_yds', 'pass_att', 'pass_cmp'); if (pp.nCar >= 3.5) out.push('rush_yds'); if (pp.nCar >= 2.5) out.push('pass_rush_yds'); }
      } else if (pp.pos === 'RB') {
        if (pp.nCar >= 7) out.push('rush_yds');
        if (pp.nCar >= 10) out.push('rush_att');
        // small catch counts make median − 0.5 lines lopsided (o1.5 at 70%), so receptions need a real role
        if (pp.nTgt * pp.rec.cr >= 3.5) out.push('rec');
        if (pp.nTgt >= 2.5) out.push('rec_yds');
        if (pp.nCar >= 6 && pp.nTgt >= 1.5) out.push('rush_rec_yds');
      } else if (pp.pos === 'WR' || pp.pos === 'TE') {
        if (pp.nTgt * pp.rec.cr >= 3.5) out.push('rec');
        if (pp.nTgt >= 4) out.push('rec_yds');
        if (pp.pos === 'WR' && pp.nCar >= 1.5 && pp.nTgt >= 4) out.push('rush_rec_yds');
      }
      return out;
    }
    // Ranking can't use EV (no prices): steadiness, insulation and the season record at the line.
    // A hot last 5, the matchup and role surges count only if the A++ evidence check proves they help
    // (they're already inside the projection, and short-term surges often fade).
    function scoreCandidate(ev, O) {
      const bar = STEADY_BAR[ev.market];
      const steady = bar ? 3.6 * ev.consistency / bar[0] : 3;
      const reds = ev.flags.filter(f => f.sev === 'red').length;
      const active = gradeRecipeFor(O).active;
      const on = (key) => !!(active & GRADE_INGS.find(g => g.key === key).bit);
      let score = (on('steady') ? 2.0 * steady : 0) + 0.06 * (ev.insul || 50) + (on('surge') && ev.gold ? 1.5 : 0) - 3 * reds;
      if (on('season')) score += 4 * ((isNum(ev.seasonRate) ? ev.seasonRate : 0.5) - 0.5);
      if (on('hot')) score += 4 * ((isNum(ev.l5Rate) ? ev.l5Rate : 0.5) - 0.5);
      if (on('matchup') && isNum(ev.lift)) score += 60 * ev.lift;
      if (ev.brain && isNum(ev.preBrainProb)) score += 25 * (ev.hitProb - ev.preBrainProb);
      return score;
    }
    function scanCtx(ctx, wk) {
      const rows = [];
      Object.values(ctx.teams).forEach(tp => {
        (tp.roles || []).forEach(r => {
          if (r.out) return;
          const pp = playerProjection(r.id, tp.abbr, ctx);
          if (!pp || pp.P.n < 3) return;
          eligibleMarkets(pp).forEach(m => {
            const md = marketDist(pp, m, ctx);
            if (!md || md.dist.mean < 1) return;
            const line = typicalLine(md.dist);
            const prop = { id: `cand_${ctx.game.eventId}_${pp.id}_${m}`, athleteId: pp.id, player: pp.name, pos: pp.pos, team: tp.abbr, opp: tp.opp,
              eventId: ctx.game.eventId, weekKey: wk, kickoff: ctx.game.kickoff, market: m, side: 'Over', line, mult: null, isModelLine: true };
            const ev = evaluateProp(prop, { ctx });
            if (!ev.dist) return;
            rows.push({ ev, prop, score: scoreCandidate(ev, ctx.O) });
          });
        });
      });
      return rows;
    }
    // Best two markets per player, one A++ per player per game, best first
    function topCandidates(rows) {
      const byP = new Map();
      rows.forEach(r => { const k = `${r.ev.athleteId}|${r.ev.eventId}`; if (!byP.has(k)) byP.set(k, []); byP.get(k).push(r); });
      const kept = [];
      byP.forEach(list => { list.sort((a, b) => b.score - a.score); kept.push(...list.slice(0, 2)); });
      const capped = capStackedA2(kept.map(r => r.ev));
      kept.forEach((r, i) => { r.ev = capped[i]; });
      return kept.sort((a, b) => b.score - a.score);
    }

    function boardGames(wk) { return (state.slate.weekKey === wk ? state.slate.games : []).filter(g => g.state === 'pre'); }
    function boardSig(wk, games) {
      return `${wk}|${DATA.ver}|${ROSTERS.at}|${ROSTERS.depthAt}|${state.learn.rev || 0}|${state.gradeAudit.rev || 0}|b${brain.version}|${games.map(g => g.eventId + (g.spreadHome ?? '') + (g.total ?? '')).join(',')}`;
    }
    async function buildWeekBoard({ force = false } = {}) {
      const wk = state.viewWeek;
      const games = boardGames(wk);
      const sig = boardSig(wk, games);
      if (cand.building || (!force && cand.sig === sig)) { uiRefresh('cand'); return; }
      ensureIndex();
      if (!games.length || !DATA.games.length) { cand.rows = []; cand.allRows = []; cand.weekKey = wk; cand.sig = sig; uiRefresh('cand'); return; }
      cand.building = true; cand.done = 0; cand.total = games.length; cand.weekKey = wk;
      uiRefresh('cand');
      try {
        const all = [];
        for (const g of games) {
          const ctx = liveCtxFor(g);
          all.push(...scanCtx(ctx, wk));
          cand.done++;
          uiRefresh('cand');
          await nextFrame();
          if (state.viewWeek !== wk) return;
        }
        cand.allRows = all;
        cand.rows = topCandidates(all);
        cand.sig = sig;
        syncAutoProps(wk);
        if (wk === state.currentWeek && state.settings.autoTrack !== false) autoTrackLive(wk);
        try { runLiveLadder(wk); } catch (e) { console.error('Ladder error', e); }
        cand.builtAt = new Date();
      } finally {
        cand.building = false;
        uiRefresh('all');
        // something the board depends on changed while it was being built (a replay finished, the brain learned): build again
        if (state.viewWeek === wk && cand.sig === sig && boardSig(wk, boardGames(wk)) !== sig) setTimeout(() => buildWeekBoard(), 30);
      }
    }

    // ---- Auto picks live on the board as unpriced props (line = typical line; add your price to get EV)
    function autoKey(p) { return `${p.weekKey}|${p.athleteId}|${p.market}`; }
    function syncAutoProps(wk) {
      const top = cand.rows.slice(0, AUTO_COUNT);
      const dismissed = new Set(state.dismissedAuto || []);
      const inSlip = new Set(state.slip.map(l => l.propId));
      const topKeys = new Map(top.map((r, i) => [autoKey(r.prop), { r, i }]));
      state.props = state.props.filter(p => !(p.isAuto && !(+p.mult > 1) && !inSlip.has(p.id) && (p.weekKey === wk ? !topKeys.has(autoKey(p)) : ordOfWeekKey(p.weekKey) < ordOfWeekKey(state.currentWeek))));
      const existing = new Map(state.props.filter(p => p.isAuto).map(p => [autoKey(p), p]));
      top.forEach((r, i) => {
        const k = autoKey(r.prop);
        const cur = existing.get(k);
        if (cur) { cur.autoRank = i + 1; if (!(+cur.mult > 1) && !inSlip.has(cur.id)) cur.line = r.prop.line; return; }
        if (dismissed.has(k)) return;
        state.props.push({ ...r.prop, id: uid('auto'), isAuto: true, autoRank: i + 1, createdAt: new Date().toISOString() });
      });
      Persist.schedule();
    }

    // ---- Live tracking: the week's A / A+ / A++ auto picks are snapshotted, refreshed until kickoff, then locked
    function pickId(wk, athleteId, market) { return `${wk}|${athleteId}|${market}`; }
    function pickFromEval(ev, rank, source) {
      return {
        id: pickId(ev.weekKey, ev.athleteId, ev.market), weekKey: ev.weekKey, date: etDateKey(ev.kickoff), kickoff: ev.kickoff, player: ev.player, athleteId: String(ev.athleteId), pos: ev.pos,
        team: ev.team, opp: ev.opp, eventId: String(ev.eventId), market: ev.market, side: ev.side, line: ev.line, mult: ev.mult || null, isModelLine: true,
        grade: ev.grade, gradeBasis: ev.gradeBasis, insul: ev.insul, flags: ev.flags.map(f => f.code).join(','), gold: !!ev.gold, modelProb: +ev.hitProb.toFixed(4),
        pushProb: +(ev.pushProb || 0).toFixed(4), proj: ev.proj, sd: ev.stdDev, hitL5: fmtHit(ev.hitL5), nGames: ev.nGames, roleSpike: !!ev.roleSpike, source, autoRank: rank,
        learned: !!ev.learned, rawProb: isNum(ev.rawWin) ? +ev.rawWin.toFixed(4) : null, status: 'Pending', actual: null, lockedAt: null, modelVersion: MODEL_VERSION,
        ingr: ev.ingr, seasonRate: isNum(ev.seasonRate) ? +ev.seasonRate.toFixed(3) : null, oldGrade: ev.oldGrade, stackedBy: ev.stackedBy || null,
        brainAdj: isNum(ev.preBrainProb) ? +(ev.hitProb - ev.preBrainProb).toFixed(4) : 0
      };
    }
    function autoTrackLive(wk) {
      const now = Date.now();
      const top = cand.rows.slice(0, AUTO_COUNT);
      const keep = new Set();
      top.forEach((r, i) => {
        if (!AUTO_TRACK_GRADES.includes(r.ev.grade)) return;
        const fresh = pickFromEval(r.ev, i + 1, 'live');
        keep.add(fresh.id);
        if (new Date(fresh.kickoff).getTime() > now) ledgerSafe(() => ledgerDecideNflPick(fresh, r.ev));   // forward ledger: freeze the decision
        const idx = state.picks.findIndex(p => p.id === fresh.id);
        if (idx < 0) { if (new Date(fresh.kickoff).getTime() > now) state.picks.push(fresh); return; }   // v2.0: never start tracking after kickoff
        const cur = state.picks[idx];
        if (cur.lockedAt || cur.status !== 'Pending' || new Date(cur.kickoff).getTime() <= now) return;
        state.picks[idx] = fresh;
      });
      // picks that fell out (or below A) before their kickoff are dropped
      state.picks = state.picks.filter(p => !(p.weekKey === wk && p.source === 'live' && p.status === 'Pending' && !p.lockedAt && !keep.has(p.id) && new Date(p.kickoff).getTime() > now));
      lockStartedPicks();
      Persist.schedule();
    }
    function lockStartedPicks() {
      const now = Date.now();
      let n = 0;
      state.picks.forEach(p => { if (!p.lockedAt && p.status === 'Pending' && p.kickoff && new Date(p.kickoff).getTime() <= now) { p.lockedAt = new Date().toISOString(); n++; } });
      return n;
    }
    // Grade every pending pick / slip leg whose game is final in the box-score database
    function settleOutcome(eventId, athleteId, market, line, side) {
      const g = gameLineFor(eventId, athleteId);
      if (!g || g.state !== 'post') return null;
      if (!g.played) return { status: 'Void', actual: null };
      const v = computeMarketStat(g.line, market);
      if (!isNum(v)) return null;
      if (Math.abs(v - line) < 1e-9) return { status: 'Push', actual: v };
      return { status: (side === 'Under' ? v < line : v > line) ? 'Hit' : 'Miss', actual: v };
    }
    function settleEverything() {
      let n = 0;
      lockStartedPicks();
      state.picks.forEach(p => {
        if (p.status !== 'Pending') return;
        const r = settleOutcome(p.eventId, p.athleteId, p.market, +p.line, p.side);
        if (r) { p.status = r.status; p.actual = r.actual; p.lockedAt = p.lockedAt || p.kickoff; n++; }
      });
      state.trackedSlips.forEach(s => {
        let changed = false;
        s.legs.forEach(l => {
          if (l.status && l.status !== 'Pending') return;
          const r = settleOutcome(l.eventId, l.athleteId, l.market, +l.line, l.side);
          if (r) { l.status = r.status; l.actual = r.actual; changed = true; n++; }
        });
        if (changed) s.status = slipStatus(s);
      });
      settleLadders();
      if (n) Persist.schedule();
      return n;
    }
    function slipStatus(s) {
      const st = s.legs.map(l => l.status || 'Pending');
      if (st.includes('Miss')) return 'Lost';
      if (st.includes('Pending')) return 'Pending';
      if (st.every(x => x === 'Void' || x === 'Push')) return 'Void';
      return 'Won';
    }

    // =========================================================================
    // PLAYER PROP HISTORY — a complete weekly record of the model's picks.
    //  • Live: the week's A / A+ / A++ auto picks, snapshotted before kickoff.
    //  • Rebuilt: every finished week without live picks (including weeks the
    //    site was never opened) is replayed from ESPN box scores: same scan as
    //    the live board, a model that only sees earlier weeks, graded from the
    //    box score. Each replay also feeds learning and the A++ evidence.
    // =========================================================================
    const hist = { running: false, done: 0, total: 0, current: '', finishedAt: null, timer: null };

    function weeksForReplay() {
      ensureIndex();
      const cur = state.currentWeek;
      if (!cur) return [];
      const curOrd = ordOfWeekKey(cur), season = parseWeekKey(cur).season;
      const weeks = new Map();
      DATA.games.forEach(g => { if (g.season === season && g.ord < curOrd) weeks.set(g.wk, (weeks.get(g.wk) || 0) + 1); });
      return [...weeks.keys()].sort((a, b) => ordOfWeekKey(a) - ordOfWeekKey(b));
    }
    function needsReplay(wk) { const h = state.histWeeks[wk]; return !h || h.v !== PICKS_VERSION || h.be !== brain.epoch || (BOX.weeks[wk] && h.games !== BOX.weeks[wk]); }
    function lineInGame(ig, athleteId) {
      for (const s of Object.values(ig.sides)) { const L = s.lines.find(x => x.id === String(athleteId)); if (L) return L; }
      return null;
    }
    function learnApplicable(pp, m) {
      if (pp.pos === 'QB') return pp.nAtt >= 15 ? ['pass_yds', 'pass_att', 'pass_cmp', 'pass_rush_yds'].includes(m) || (m === 'rush_yds' && pp.nCar >= 2) : false;
      if (pp.pos === 'RB') return (['rush_yds', 'rush_att', 'rush_rec_yds'].includes(m) && pp.nCar >= 4) || (['rec', 'rec_yds'].includes(m) && pp.nTgt >= 1.5);
      if (pp.pos === 'WR' || pp.pos === 'TE') return ['rec', 'rec_yds'].includes(m) && pp.nTgt >= 2;
      return false;
    }
    function collectLearningRows(ctx, ig, out) {
      Object.values(ctx.teams).forEach(tp => (tp.roles || []).forEach(r => {
        if (r.out) return;
        const pp = playerProjection(r.id, tp.abbr, ctx);
        if (!pp || pp.P.n < 2) return;
        const L = lineInGame(ig, r.id);
        if (!L) return;
        LEARN_MARKETS.forEach(m => {
          if (!learnApplicable(pp, m)) return;
          const md = marketDist(pp, m, ctx, { noLearn: true });
          if (!md || !(md.raw.mean >= 1)) return;
          out.push({ market: m, mu: md.raw.mean, v: Math.max(1, md.raw.variance), y: computeMarketStat(L, m) });
        });
      }));
    }

    async function replayWeek(wk) {
      const games = DATA.games.filter(g => g.wk === wk);
      if (!games.length) return;
      const allRows = [], learnRows = [], audit = gradeAuditEmpty();
      for (const ig of games) {
        const ctx = replayCtxFor(ig);
        const rows = scanCtx(ctx, wk);
        rows.forEach(r => {
          const ev = r.ev;
          const L = lineInGame(ig, ev.athleteId);
          if (!L) return;
          const y = computeMarketStat(L, ev.market);
          r.actual = y;
          if (ev.flags.some(f => f.sev === 'red') || ev.insul < 65 || Math.abs(y - ev.line) < 1e-9) return;
          const p = (isNum(ev.preBrainProb) ? ev.preBrainProb : ev.hitProb) / Math.max(1e-6, 1 - ((isNum(ev.prePush) ? ev.prePush : ev.pushProb) || 0));
          gradeAuditAdd(audit, { m: ev.ingr, p, y: y > ev.line ? 1 : 0, oldGrade: ev.oldGrade, newGrade: ev.grade });
        });
        collectLearningRows(ctx, ig, learnRows);
        allRows.push(...rows);
        await nextFrame();
      }
      recordLearningWeek(wk, learnRows);
      const obs = [];
      allRows.forEach(r => {
        const ev = r.ev, mi = BRAIN_MARKETS.indexOf(ev.market);
        if (mi < 0 || !isNum(r.actual) || r.actual === +ev.line || ev.gradeBasis !== 'model' || !['A++', 'A+', 'A', 'B'].includes(ev.grade) || !isNum(ev.preBrainProb) || !isNum(ev.brainMask)) return;
        obs.push({ mask: ev.brainMask, m: mi, p: clamp(ev.preBrainProb / Math.max(1e-6, 1 - (ev.prePush || 0)), 0.01, 0.99), y: r.actual > ev.line ? 1 : 0 });
      });
      brainObserve(wk, obs);
      state.gradeAudit.weeks[wk] = gradeAuditRound(audit);
      state.gradeAudit.rev = (state.gradeAudit.rev || 0) + 1;
      const hasLive = state.picks.some(p => p.weekKey === wk && p.source === 'live');
      let n = 0;
      if (!hasLive) {
        state.picks = state.picks.filter(p => !(p.weekKey === wk && p.source === 'rebuilt'));
        topCandidates(allRows).slice(0, AUTO_COUNT).forEach((r, i) => {
          if (!AUTO_TRACK_GRADES.includes(r.ev.grade)) return;
          const pk = pickFromEval(r.ev, i + 1, 'rebuilt');
          const res = settleOutcome(pk.eventId, pk.athleteId, pk.market, +pk.line, pk.side);
          if (res) { pk.status = res.status; pk.actual = res.actual; }
          pk.lockedAt = pk.kickoff;
          state.picks.push(pk);
          n++;
        });
      }
      if (!state.ladders.some(l => l.weekKey === wk && l.source === 'live')) buildLadders(wk, allRows, 'rebuilt');
      state.histWeeks[wk] = { v: PICKS_VERSION, at: Date.now(), n, games: BOX.weeks[wk] || games.length, be: brain.epoch };
    }

    async function runHistoryRebuild() {
      if (hist.running || sync.running) return;
      const weeks = weeksForReplay().filter(needsReplay);
      if (!weeks.length) { hist.finishedAt = hist.finishedAt || new Date(); return; }
      hist.running = true; hist.total = weeks.length; hist.done = 0;
      uiRefresh('history');
      try {
        for (const wk of weeks) {
          hist.current = wk;
          uiRefresh('history');
          await replayWeek(wk);
          hist.done++;
          Persist.schedule();
          await nextFrame();
        }
        hist.finishedAt = new Date();
      } catch (e) { console.error('History rebuild error', e); }
      finally {
        hist.running = false; hist.current = '';
        settleEverything();
        uiRefresh('all');
        // learning / evidence changed: rebuild the live board with the new recipe
        if (weeks.length) buildWeekBoard({ force: true });
      }
    }
    function scheduleHistoryRebuild(delay = 1500) {
      clearTimeout(hist.timer);
      hist.timer = setTimeout(() => runHistoryRebuild(), delay);
    }

    // =========================================================================
    // WEEKLY LADDER — two slips a week (A = safest, B = next safest with other
    // players), each aiming to double the stake (~2x). A hit rolls the whole
    // amount into next week's rung; a miss starts over.
    //  • Legs are milestone alt lines books post (4+ catches, 50+ rush yds…).
    //  • A leg qualifies only if the model AND his history agree it's safe:
    //    model 75–93%, cleared it 4+ of his last 5 and 75%+ of the season,
    //    no red flags, no injury/weather/script/role warnings, a real workload.
    //  • Payouts are ESTIMATES (no book feed): fair price minus an assumed
    //    alt-line margin, rounded down. Same-game correlation is simulated.
    // =========================================================================
    const LADDER_RUNGS = {
      rec: [2, 3, 4, 5, 6, 7, 8], rec_yds: [15, 20, 25, 30, 40, 50, 60, 70, 80, 100], rush_yds: [20, 25, 30, 40, 50, 60, 70, 80, 100],
      rush_att: [8, 10, 12, 14, 15, 17, 20], rush_rec_yds: [30, 40, 50, 60, 70, 80, 100], pass_yds: [150, 175, 200, 225, 250, 275, 300],
      pass_att: [25, 28, 30, 33, 35], pass_cmp: [15, 17, 18, 20, 22, 25], pass_rush_yds: [175, 200, 225, 250, 275, 300]
    };
    const LADDER_CFG = { target: 2.0, maxPayout: 2.45, minP: 0.75, maxP: 0.93, maxLegs: 6, maxPerGame: 2, nodeBudget: 250000 };
    const LADDER_UNSAFE = new Set(['BLOWOUT', 'INJ', 'OUT', 'WEATHER', 'ROLE', 'BACKUP_QB', 'THIN', 'VOLATILE', 'SCRIPT', 'CLOCK', 'NEW_TEAM']);
    function ladderEstMult(p, marginPct) { return Math.max(1.01, Math.floor(100 / (p * (1 + (marginPct || 0) / 100))) / 100); }

    // Pure search: legs [{ key, player, game, p, est }] -> best combo paying [target, maxPayout] with the
    // best chance that every leg hits (one leg per player, ≤ maxPerGame per game). Exact branch-and-bound.
    function chooseLadder(legs, opts = {}) {
      const cfg = { ...LADDER_CFG, ...opts };
      const byPlayer = new Map();
      legs.filter(l => l.p >= cfg.minP && l.p <= cfg.maxP && l.est > 1.01 && !(cfg.excludePlayers || new Set()).has(l.player))
        .forEach(l => { const a = byPlayer.get(l.player) || []; a.push(l); byPlayer.set(l.player, a); });
      const pool = [...byPlayer.values()].flatMap(a => a.sort((x, y) => y.p - x.p).slice(0, cfg.perPlayer || 4)).sort((a, b) => b.p - a.p || b.est - a.est);
      let best = null, nodes = 0;
      {
        const g = [], used = new Set(), games = new Map();
        let pay = 1, pp = 1;
        for (const l of [...pool].sort((a, b) => b.est - a.est)) {
          if (pay >= cfg.target || g.length >= cfg.maxLegs) break;
          if (used.has(l.player) || (games.get(l.game) || 0) >= cfg.maxPerGame || pay * l.est > cfg.maxPayout) continue;
          g.push(l); used.add(l.player); games.set(l.game, (games.get(l.game) || 0) + 1); pay *= l.est; pp *= l.p;
        }
        if (pay >= cfg.target) best = { legs: g, payout: pay, prodP: pp };
      }
      const combo = [], used = new Set(), games = new Map();
      function dfs(start, payout, prodP) {
        if (++nodes > cfg.nodeBudget) return;
        if (payout >= cfg.target) {
          if (!best || prodP > best.prodP + 1e-12 || (Math.abs(prodP - best.prodP) <= 1e-12 && payout > best.payout)) best = { legs: combo.slice(), payout, prodP };
          return;
        }
        if (combo.length >= cfg.maxLegs) return;
        for (let i = start; i < pool.length; i++) {
          const l = pool[i];
          if (best && prodP * l.p <= best.prodP) break;
          if (used.has(l.player) || (games.get(l.game) || 0) >= cfg.maxPerGame) continue;
          const np = payout * l.est;
          if (np > cfg.maxPayout) continue;
          combo.push(l); used.add(l.player); games.set(l.game, (games.get(l.game) || 0) + 1);
          dfs(i + 1, np, prodP * l.p);
          combo.pop(); used.delete(l.player); games.set(l.game, games.get(l.game) - 1);
        }
      }
      dfs(0, 1, 1);
      return best ? { ...best, payout: Math.round(best.payout * 100) / 100 } : null;
    }
    function ladderStatus(lad) {
      const legs = lad?.legs || [];
      if (!legs.length) return 'Pending';
      if (legs.some(l => l.status === 'Miss')) return 'Miss';
      if (legs.some(l => !l.status || l.status === 'Pending')) return 'Pending';
      if (legs.every(l => l.status === 'Void' || l.status === 'Push')) return 'Void';
      return 'Hit';
    }
    function ladderPaid(lad) { return (lad.legs || []).filter(l => l.status === 'Hit').reduce((m, l) => m * l.est, 1); }
    function ladderProgress(entries, start) {
      let stake = start, rung = 0, best = 0, hits = 0, misses = 0, bank = 0;
      const steps = [];
      [...entries].sort((a, b) => ordOfWeekKey(a.weekKey) - ordOfWeekKey(b.weekKey)).forEach(e => {
        const st = ladderStatus(e);
        if (st === 'Hit') { const won = stake * ladderPaid(e); bank += won - stake; steps.push({ weekKey: e.weekKey, st, stake, won }); stake = won; rung++; hits++; best = Math.max(best, rung); }
        else if (st === 'Miss') { bank -= stake; steps.push({ weekKey: e.weekKey, st, stake, won: 0 }); stake = start; rung = 0; misses++; }
        else steps.push({ weekKey: e.weekKey, st, stake, won: null });
      });
      return { stake, rung, best, hits, misses, bank, steps };
    }
    function ladderVolumeOk(pp, market) {
      if (pp.pos === 'QB') return pp.nAtt >= 20;
      if (['rec', 'rec_yds'].includes(market)) return pp.nTgt >= (pp.pos === 'RB' ? 4 : 5);
      if (['rush_yds', 'rush_att'].includes(market)) return pp.nCar >= 10;
      if (market === 'rush_rec_yds') return pp.nCar + pp.nTgt >= 12;
      return true;
    }
    // Every qualifying milestone leg from a week's scan rows
    function ladderLegOptions(rows) {
      const margin = clamp(+state.settings.ladderMarginPct || 7, 0, 25);
      const seen = new Set(), out = [];
      rows.forEach(r => {
        const ev0 = r.ev, pp = ev0.pp, ctx = ev0.ctx;
        if (!pp || !ctx || seen.has(`${pp.id}|${ev0.eventId}`)) return;
        seen.add(`${pp.id}|${ev0.eventId}`);
        if (['OUT', 'INJ'].some(c => ev0.flags.some(f => f.code === c))) return;
        eligibleMarkets(pp).forEach(market => {
          const rungs = LADDER_RUNGS[market];
          if (!rungs || !ladderVolumeOk(pp, market)) return;
          rungs.forEach(rung => {
            const line = rung - 0.5;
            const ev = evaluateProp({ ...r.prop, id: `lad_${pp.id}_${market}_${rung}`, market, line, side: 'Over', mult: null }, { ctx });
            if (!ev.dist || !isNum(ev.hitProb) || ev.hitProb < LADDER_CFG.minP || ev.hitProb > LADDER_CFG.maxP) return;
            if (ev.flags.some(f => f.sev === 'red' || LADDER_UNSAFE.has(f.code))) return;
            const h5 = ev.hitL5, hs = ev.hitSeason;
            const n5 = h5 ? h5.n - h5.pushes : 0, ns = hs ? hs.n - hs.pushes : 0;
            if (n5 < 4 || h5.hits < Math.min(4, n5) || ns < 6 || hs.hits / ns < 0.75) return;
            if ((ev.insul ?? 0) < 60) return;
            out.push({ key: `${pp.id}|${market}|${rung}`, player: pp.name, athleteId: pp.id, team: pp.team, opp: pp.opp, game: String(ev.eventId), eventId: String(ev.eventId), kickoff: ev.kickoff,
              market, rung, line, side: 'Over', p: ev.hitProb, est: ladderEstMult(ev.hitProb, margin), hitL5: fmtHit(h5), seasonRate: hs.hits / ns, insul: ev.insul, proj: ev.proj });
          });
        });
      });
      return out;
    }
    function ladderRecord(wk, slot, pick, source) {
      if (!pick) return null;
      const legs = pick.legs.map(l => ({ player: l.player, athleteId: l.athleteId, team: l.team, opp: l.opp, eventId: l.eventId, kickoff: l.kickoff, market: l.market, rung: l.rung,
        line: l.line, side: 'Over', modelProb: +l.p.toFixed(4), est: l.est, hitL5: l.hitL5, seasonRate: +l.seasonRate.toFixed(3), status: 'Pending', actual: null }));
      const sim = simulateParlay(legs.map(l => ({ ...l, win: l.modelProb, push: 0, mult: l.est })), { draws: 12000 });
      const lockAt = legs.map(l => l.kickoff).filter(Boolean).sort()[0] || null;
      return { id: `${wk}|${slot}`, weekKey: wk, slot, source, legs, estMult: pick.payout, modelAll: +(sim?.pAllWin ?? pick.prodP).toFixed(4), indepAll: +pick.prodP.toFixed(4),
        status: 'Pending', lockAt, createdAt: new Date().toISOString(), settledAt: null };
    }
    function buildLadders(wk, rows, source) {
      const opts = ladderLegOptions(rows);
      const a = chooseLadder(opts);
      const b = a ? chooseLadder(opts, { excludePlayers: new Set(a.legs.map(l => l.player)) }) : null;
      state.ladders = state.ladders.filter(l => l.weekKey !== wk);
      [ladderRecord(wk, 'A', a, source), ladderRecord(wk, 'B', b, source)].forEach(l => { if (l) state.ladders.push(l); });
      if (source === 'rebuilt') settleLadders();
      return { a, b, nOptions: opts.length };
    }
    const ladderUi = { nOptions: 0, builtAt: null };
    function ladderLocked(l) { return !!(l.lockAt && new Date(l.lockAt).getTime() <= Date.now()); }
    function runLiveLadder(wk) {
      if (state.settings.autoTrack === false || wk !== state.currentWeek) return;
      const cur = state.ladders.filter(l => l.weekKey === wk);
      if (cur.some(ladderLocked)) return;   // a placed slip can't be edited once its first game kicks off
      const startedGames = new Set(state.slate.games.filter(g => g.state !== 'pre').map(g => g.eventId));
      const rows = cand.allRows.filter(r => !startedGames.has(String(r.ev.eventId)));
      const built = buildLadders(wk, rows, 'live');
      ladderUi.nOptions = built.nOptions; ladderUi.builtAt = new Date();
      Persist.schedule();
    }
    function settleLadders() {
      state.ladders.forEach(l => {
        let changed = false;
        l.legs.forEach(leg => {
          if (leg.status && leg.status !== 'Pending') return;
          const r = settleOutcome(leg.eventId, leg.athleteId, leg.market, +leg.line, 'Over');
          if (r) { leg.status = r.status === 'Push' ? 'Void' : r.status; leg.actual = r.actual; changed = true; }
        });
        if (changed) { l.status = ladderStatus(l); if (l.status !== 'Pending') l.settledAt = new Date().toISOString(); }
      });
    }

    // =========================================================================
    // 8. UI CORE — render scheduler, tabs, toasts, modals, header, shared bits
    // =========================================================================
    const uiQ = { flags: new Set(), timer: null };
    function uiRefresh(what = 'all') {
      if (typeof document === 'undefined') return;
      uiQ.flags.add(what);
      if (!uiQ.timer) uiQ.timer = setTimeout(uiFlush, 40);
    }
    function uiFlush() {
      uiQ.timer = null;
      const f = uiQ.flags;
      uiQ.flags = new Set();
      const all = f.has('all');
      const safe = (fn) => { try { fn(); } catch (e) { console.error(e); } };
      safe(updateHeader);
      if (all || f.has('slate')) safe(renderSlateStrip);
      if (all || f.has('slate') || f.has('sheet') || f.has('cand')) safe(renderProjectionSheet);
      if (all || f.has('cand') || f.has('board')) { safe(renderCandidates); safe(renderMarketChips); safe(renderBoard); safe(populateBoardGameFilter); }
      if (all || f.has('slip')) safe(renderSlip);
      if (all || f.has('history') || f.has('cand')) safe(renderActiveTab);
      else if (f.has('tab')) safe(renderActiveTab);
      safe(renderModelStatus);
      safe(renderBrainChip);
      if (all || f.has('history') || f.has('tab')) safe(renderBrainPanel);
    }
    function renderActiveTab() {
      const t = state.activeTab;
      if (t === 'usage') { renderUsageTab(); renderVacancy(); }
      else if (t === 'matrix') renderMatrix();
      else if (t === 'parlays') { renderLadderPanel(); renderParlays(); }
      else if (t === 'history') renderHistoryTab();
      else if (t === 'ai') renderSettings();
    }
    function switchTab(tab) {
      state.activeTab = tab;
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
      document.getElementById(`tab-${tab}`)?.classList.remove('hidden');
      document.querySelectorAll('.tab-btn').forEach(b => { b.className = 'tab-btn flex-1 min-w-[125px] py-2 px-2.5 rounded-xl text-xs font-semibold text-gray-400 hover:text-white hover:bg-gray-800/40 transition flex items-center justify-center gap-1.5 whitespace-nowrap'; });
      const btn = document.getElementById(`tab-btn-${tab}`);
      if (btn) btn.className = 'tab-btn flex-1 min-w-[125px] py-2 px-2.5 rounded-xl text-xs font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 transition flex items-center justify-center gap-1.5 whitespace-nowrap';
      renderActiveTab();
    }
    function toggleMobileSlip() {
      const d = document.getElementById('order-slip-drawer'), b = document.getElementById('mobile-backdrop');
      const open = !d.classList.contains('translate-x-full');
      d.classList.toggle('translate-x-full', open);
      b.classList.toggle('hidden', open);
    }
    function showToast(msg, onClick = null) {
      const c = document.getElementById('toast-container');
      if (!c) return;
      [...c.children].forEach(x => { if (x.dataset.msg === msg) x.remove(); });
      while (c.children.length >= 3) c.firstElementChild.remove();
      const t = document.createElement('div');
      t.dataset.msg = msg;
      t.className = 'pointer-events-auto bg-[#0D1320] border border-cyan-500/40 text-cyan-300 text-xs font-semibold px-3.5 py-2.5 rounded-xl shadow-xl flex items-center gap-2 transition-opacity duration-300 max-w-sm';
      const span = document.createElement('span');
      span.textContent = msg;
      t.appendChild(span);
      if (onClick) {
        const b = document.createElement('button');
        b.className = 'underline text-emerald-400 font-bold';
        b.textContent = 'View';
        b.onclick = () => { onClick(); t.remove(); };
        t.appendChild(b);
      }
      c.appendChild(t);
      setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, 3600);
    }
    function showModal(id) { const m = document.getElementById(id); if (!m) return; m.classList.remove('hidden'); m.classList.add('flex'); }
    function hideModal(id) { const m = document.getElementById(id); if (!m) return; m.classList.add('hidden'); m.classList.remove('flex'); }
    if (typeof document !== 'undefined') document.addEventListener('keydown', (e) => { if (e.key === 'Escape') ['deepdive-modal', 'custom-prop-modal', 'rulebook-modal', 'gold-modal'].forEach(hideModal); });

    // ---------------------------------------------------------------- shared formatting
    function gradeClass(color) {
      if (color === 'emerald') return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
      if (color === 'crimson') return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
      if (color === 'amber') return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
      if (color === 'gray') return 'bg-gray-800 text-gray-400 border-gray-700';
      return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30';
    }
    function gradeColorOf(g) { return g === 'A++' || g === 'A+' ? 'emerald' : g === 'A' ? 'cyan' : g === 'B' ? 'amber' : g === 'FLAG' ? 'crimson' : 'gray'; }
    function flagChipsHtml(flags) {
      return flags.length
        ? flags.map(f => `<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded border ${f.sev === 'red' ? 'bg-rose-500/15 text-rose-300 border-rose-500/30' : 'bg-amber-500/15 text-amber-300 border-amber-500/30'}">${escapeHtml(f.label)}</span>`).join('')
        : `<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">Clean Cold-Game Floor</span>`;
    }
    function goldNameHtml(name, gold) {
      return gold ? `<span class="gold-motor-name">${escapeHtml(name)}</span><span class="gold-motor-star" title="Gold Motor: ${escapeHtml(gold.kind)} share ${fmtPct(gold.now, 0)} lately vs ${fmtPct(gold.before, 0)} before">★</span>` : escapeHtml(name);
    }
    function teamDot(abbr) { const t = TEAM[abbr]; return t ? `<span class="inline-block w-1.5 h-1.5 rounded-full" style="background:${t.color}"></span>` : ''; }
    function statusChip(st) {
      if (!st || st === 'Active') return '';
      const red = st === 'Out' || st === 'IR' || st === 'Doubtful' || st === 'Inactive' || st === 'NotRostered';
      const label = st === 'IR' ? 'IR' : st === 'NotRostered' ? 'OFF ROSTER' : st === 'Inactive' ? 'INACTIVE?' : st.toUpperCase();
      const tip = st === 'NotRostered' ? 'Not on any ESPN active roster (injured reserve, released or practice squad)' : st === 'Inactive' ? 'Missed his team\'s last game with no injury tag and isn\'t a depth-chart starter: treated as not playing' : '';
      return `<span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${red ? 'bg-rose-500/15 text-rose-300 border-rose-500/30' : 'bg-amber-500/15 text-amber-300 border-amber-500/30'}"${tip ? ` title="${escapeHtml(tip)}"` : ''}>${escapeHtml(label)}</span>`;
    }
    function wxChip(g) {
      if (!g) return '';
      if (g.indoor === true) return '<span class="text-[9px] font-mono text-gray-500">dome</span>';
      const k = weatherKind(g.weather);
      if (!g.weather) return '';
      const t = isNum(g.weather.temp) ? `${Math.round(g.weather.temp)}°` : '';
      const cls = k === 'snow' || k === 'wind' ? 'text-rose-300' : k === 'rain' ? 'text-amber-300' : k === 'cold' ? 'text-cyan-300' : 'text-gray-500';
      return `<span class="text-[9px] font-mono ${cls}" title="${escapeHtml(g.weather.text || '')}">${escapeHtml(t)} ${escapeHtml(k === 'clear' ? (g.weather.text || '').toLowerCase() : k)}</span>`;
    }

    // ---------------------------------------------------------------- header
    function graded(p) { return p.status === 'Hit' || p.status === 'Miss'; }
    function paperStats() {
      let staked = 0, pnl = 0, legsHit = 0, legsDecided = 0;
      state.trackedSlips.forEach(s => {
        s.legs.forEach(l => { if (l.status === 'Hit') { legsHit++; legsDecided++; } else if (l.status === 'Miss') legsDecided++; });
        if (s.status === 'Won') { const m = s.legs.filter(l => l.status === 'Hit').reduce((a, l) => a * (+l.mult || 1), 1); staked += s.stake; pnl += s.stake * m - s.stake; }
        else if (s.status === 'Lost') { staked += s.stake; pnl -= s.stake; }
      });
      return { staked, pnl, roi: staked > 0 ? pnl / staked : 0, legAcc: legsDecided ? legsHit / legsDecided : null, legsDecided };
    }
    function updateHeader() {
      const s = state.slate;
      const badge = document.getElementById('slate-badge-text');
      if (badge) {
        const label = state.viewWeek ? weekLabel(state.viewWeek).toUpperCase() : 'NFL';
        badge.textContent = s.loading && !s.games.length ? `LOADING ${label}…` : s.source === 'error' ? `${label} · OFFLINE` : `${label} · ${s.games.length} GAME${s.games.length === 1 ? '' : 'S'}`;
      }
      const dot = document.getElementById('sync-dot'), txt = document.getElementById('sync-text');
      if (dot && txt) {
        let color = 'bg-emerald-400', t = 'ESPN live';
        if (sync.running) { color = 'bg-cyan-400 animate-pulse'; t = `Box scores ${sync.done}/${sync.total} wks`; }
        else if (hist.running) { color = 'bg-violet-400 animate-pulse'; t = `Rebuilding ${weekLabel(hist.current, true)} (${hist.done}/${hist.total})`; }
        else if (cand.building) { color = 'bg-cyan-400 animate-pulse'; t = `Scanning ${cand.done}/${cand.total} games`; }
        else if (s.source === 'error') { color = 'bg-rose-400'; t = 'ESPN unreachable'; }
        else if (ROSTERS.loading) { color = 'bg-amber-400 animate-pulse'; t = 'Loading rosters…'; }
        else if (!DATA.games.length) { color = 'bg-amber-400'; t = 'Waiting for data'; }
        dot.className = `w-1.5 h-1.5 rounded-full ${color}`;
        txt.textContent = t;
      }
      const evs = boardEvals();
      const set = (id, v, cls) => { const el = document.getElementById(id); if (el) { el.textContent = v; if (cls) el.className = cls; } };
      set('hdr-ev-count', `${evs.filter(e => e.grade === 'A++' || e.grade === 'A+').length} on board`);
      const ps = paperStats();
      set('hdr-pnl-roi', `${ps.pnl >= 0 ? '+' : '-'}$${Math.abs(ps.pnl).toFixed(2)} (${(ps.roi * 100).toFixed(0)}%)`, `text-xs font-mono font-bold ${ps.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`);
      set('hdr-leg-acc', ps.legAcc === null ? '—' : fmtPct(ps.legAcc, 0));
      const nGraded = state.picks.filter(graded).length;
      set('hdr-model-n', `${nGraded}/${CALIBRATION_TARGET}`);
      set('nav-hist-count', String(nGraded));
      const bi = document.getElementById('bankroll-input');
      if (bi && document.activeElement !== bi) bi.value = state.bankroll;
      updateGoldPill();
    }
    function syncHeaderBankroll() { const bi = document.getElementById('bankroll-input'); if (bi) bi.value = state.bankroll; }
    function updateBankroll(v) { state.bankroll = Math.max(10, parseFloat(v) || 250); Persist.schedule(); uiRefresh('board'); }
    function setSetting(key, val) {
      state.settings[key] = val;
      Persist.schedule();
      if (key === 'learning' || key === 'gold') { cand.sig = ''; buildWeekBoard({ force: true }); }
      if (key === 'autoTrack' && val) buildWeekBoard({ force: true });
      if (key === 'proxyPrefix' && val) refreshAll();
      uiRefresh('all');
    }

    // =========================================================================
    // 9. UI — WEEK SLATE, PROJECTION SHEET, CANDIDATES, PROP BOARD, DEEP-DIVE, ADD PROP
    // =========================================================================
    function weekRangeLabel(wk) {
      const m = weekMeta(wk);
      const games = state.slate.weekKey === wk ? state.slate.games : [];
      if (games.length) {
        const ds = games.map(g => new Date(g.kickoff)).filter(d => !isNaN(d)).sort((a, b) => a - b);
        const f = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        return ds.length ? (f(ds[0]) === f(ds[ds.length - 1]) ? f(ds[0]) : `${f(ds[0])} – ${f(ds[ds.length - 1])}`) : '';
      }
      return m?.detail || '';
    }
    function renderSlateStrip() {
      const el = document.getElementById('slate-strip');
      if (!el) return;
      const s = state.slate;
      const lab = document.getElementById('slate-week-label'), dl = document.getElementById('slate-date-label'), src = document.getElementById('slate-source-chip');
      if (lab) lab.textContent = state.viewWeek ? `${weekLabel(state.viewWeek)} slate` : 'Slate';
      if (dl) dl.textContent = state.viewWeek ? `${weekRangeLabel(state.viewWeek)}${state.viewWeek === state.currentWeek ? ' · this week' : ''}` : '';
      if (src) src.textContent = s.loading ? 'ESPN · loading' : s.source === 'espn' ? `ESPN · ${s.loadedAt ? formatLocalTime(s.loadedAt) : ''}` : 'ESPN · offline';
      if (s.loading && !s.games.length) { el.innerHTML = `<div class="col-span-full text-xs text-gray-500 font-mono py-3">Loading the week from ESPN…</div>`; return; }
      if (s.source === 'error') {
        el.innerHTML = `<div class="col-span-full bg-[#07090F] border border-amber-500/30 rounded-xl p-3 space-y-2">
          <div class="text-xs font-bold text-amber-300">Offline mode — live ESPN data isn't reachable from here</div>
          <div class="text-[11px] text-gray-400 leading-relaxed">This happens when the page is opened inside a preview or sandbox that blocks outside requests (like the claude.ai preview), when you're offline, or when an ad/tracker blocker stops espn.com. Once the site is hosted (Netlify / GitHub Pages) or opened directly in your browser, the week loads automatically. Retrying every minute.</div>
          <div class="flex flex-wrap gap-2">
            <button onclick="refreshAll()" class="px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-[11px] font-bold">Retry now</button>
            <button onclick="switchTab('ai'); document.getElementById('settings-box').scrollIntoView({behavior:'smooth'})" class="px-3 py-1.5 rounded-xl bg-[#0D1320] hover:bg-gray-800 border border-[#1B253A] text-gray-400 text-[11px] font-semibold">Proxy settings</button>
          </div>
          <div class="text-[10px] font-mono text-gray-600">detail: ${escapeHtml(s.error)}</div>
        </div>`;
        return;
      }
      if (!s.games.length) { el.innerHTML = `<div class="col-span-full text-xs text-gray-500 py-3">No NFL games scheduled for ${escapeHtml(weekLabel(state.viewWeek) || 'this week')}.</div>`; return; }
      el.innerHTML = s.games.map(g => {
        const open = state.sheetGameId === g.eventId;
        const chip = g.state === 'in'
          ? `<span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">LIVE ${escapeHtml(g.shortDetail)}</span>`
          : g.state === 'post' ? `<span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-gray-800 text-gray-300">FINAL ${g.awayScore ?? ''}-${g.homeScore ?? ''}</span>`
          : `<span class="text-[10px] font-mono text-gray-400">${escapeHtml(formatKickoff(g.kickoff))}</span>`;
        const spreadTxt = isNum(g.spreadHome) ? (g.spreadHome === 0 ? 'PK' : g.spreadHome < 0 ? `${g.home} ${g.spreadHome}` : `${g.away} ${-g.spreadHome}`) : 'line n/a';
        const ia = impliedPoints(g, g.away), ih = impliedPoints(g, g.home);
        return `<button onclick="toggleProjectionSheet('${g.eventId}')" class="text-left bg-[#07090F] border ${open ? 'border-cyan-500/60' : 'border-[#1B253A] hover:border-cyan-500/40'} rounded-xl p-2.5 transition tabular-nums">
          <div class="flex items-center justify-between gap-2 text-xs font-mono"><span class="font-bold text-white flex items-center gap-1">${teamDot(g.away)}${g.away} @ ${teamDot(g.home)}${g.home}</span>${chip}</div>
          <div class="flex items-center justify-between text-[11px] font-mono text-gray-400 mt-1"><span>${escapeHtml(spreadTxt)}</span><span>O/U ${fmtNum(g.total, 1)}</span></div>
          <div class="flex items-center justify-between text-[10px] font-mono text-gray-500 mt-0.5"><span>${isNum(ia) ? `${g.away} ${ia.toFixed(1)} · ${g.home} ${ih.toFixed(1)}` : `${escapeHtml(g.awayRec)} · ${escapeHtml(g.homeRec)}`}</span>${wxChip(g)}</div>
          <div class="text-[10px] font-semibold mt-1.5 ${open ? 'text-cyan-300' : 'text-gray-500'}">${open ? '▾ Projections open' : '▸ Open player projections'}</div>
        </button>`;
      }).join('');
    }
    function renderModelStatus() {
      const el = document.getElementById('model-data-status');
      if (!el) return;
      ensureIndex();
      const nGames = DATA.games.length;
      if (sync.running) el.innerHTML = `<span class="text-cyan-300">Loading this season's ESPN box scores… week ${sync.done + 1} of ${sync.total}${sync.gamesTotal ? ` (${sync.gamesDone}/${sync.gamesTotal} games)` : ''} — first load only; after that only new games download.</span>`;
      else if (!nGames && state.slate.source === 'error') el.textContent = '';
      else if (!nGames) el.textContent = 'Waiting for season box scores…';
      else {
        const teams = Object.keys(ROSTERS.byTeam).length;
        el.textContent = `Model ${MODEL_VERSION} · ${nGames} games of ESPN box scores · rosters & injuries ${teams ? `${teams}/32 teams (${ROSTERS.at === localDateKey() ? 'today' : 'cached'})` : 'loading'} · depth charts ${Object.keys(ROSTERS.depth).length}`;
      }
    }

    // ---------------------------------------------------------------- week navigation
    function shiftWeek(dir) {
      const nx = adjacentWeek(state.viewWeek, dir);
      if (!nx) { showToast(dir > 0 ? 'That was the last week on the schedule.' : 'That was the first week of the season.'); return; }
      setViewWeek(nx);
    }
    function goToCurrentWeek() { if (state.currentWeek) setViewWeek(state.currentWeek); }
    async function setViewWeek(wk) {
      state.viewWeek = wk; state.sheetGameId = null;
      state.slate = { weekKey: wk, games: [], loading: true, source: '', error: '', loadedAt: null };
      cand.rows = []; cand.allRows = []; cand.sig = '';
      uiRefresh('all');
      await loadSlate(wk);
      await ensureModelData(wk);
      buildWeekBoard({ force: true });
    }

    // ---------------------------------------------------------------- projection sheet
    async function toggleProjectionSheet(eventId) {
      state.sheetGameId = state.sheetGameId === eventId ? null : eventId;
      renderSlateStrip(); renderProjectionSheet();
      if (state.sheetGameId) document.getElementById('projection-sheet')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    function sheetMarketsFor(pp) {
      return (POS_MARKETS[pp.pos] || []).filter(m => {
        if (m === 'k_pts') return !!pp.kick;
        if (['pass_yds', 'pass_att', 'pass_cmp', 'pass_td', 'pass_int', 'pass_rush_yds'].includes(m)) return pp.nAtt > 0;
        if (['rush_yds', 'rush_att'].includes(m)) return pp.nCar >= 0.8;
        if (m === 'rush_rec_yds') return pp.nCar >= 0.8 && pp.nTgt >= 0.8;
        if (['rec', 'rec_yds'].includes(m)) return pp.nTgt >= 0.8;
        if (m === 'atd') return pp.nCar + pp.nTgt >= 2;
        return true;
      });
    }
    function renderProjectionSheet() {
      const el = document.getElementById('projection-sheet');
      if (!el) return;
      const g = state.slate.games.find(x => x.eventId === state.sheetGameId);
      if (!g) { el.classList.add('hidden'); el.innerHTML = ''; return; }
      el.classList.remove('hidden');
      ensureIndex();
      if (!DATA.games.length) { el.innerHTML = `<div class="text-xs text-gray-500 py-2">Season box scores are still loading…</div>`; return; }
      const ctx = liveCtxFor(g);
      const teamBlock = (abbr) => {
        const tp = ctx.teams[abbr];
        const roles = (tp.roles || []).filter(r => r.out ? (r.base.tgt >= 0.08 || r.base.car >= 0.15 || r.pos === 'QB' && r.base.att > 0.5) : (r.share.tgt + r.share.car + r.share.att > 0.06 || r.pos === 'K'));
        const order = { QB: 0, RB: 1, WR: 2, TE: 3, K: 4 };
        roles.sort((a, b) => (order[a.pos] ?? 5) - (order[b.pos] ?? 5) || (b.share.tgt + b.share.car + b.share.att) - (a.share.tgt + a.share.car + a.share.att));
        const rows = roles.map(r => {
          if (r.out) return `<div class="flex items-center justify-between gap-2 py-1.5 opacity-60"><span class="text-[11px] text-gray-400">${escapeHtml(playerName(r.id))} <span class="font-mono text-[10px] text-gray-500">${r.pos}</span></span>${statusChip(r.status)}</div>`;
          const pp = playerProjection(r.id, abbr, ctx);
          if (!pp) return '';
          const chips = sheetMarketsFor(pp).map(m => {
            const md = marketDist(pp, m, ctx);
            if (!md) return '';
            const v = m === 'atd' ? fmtPct(1 - md.dist.pmf[0], 0) : md.dist.mean.toFixed(m === 'pass_td' || m === 'pass_int' ? 1 : (MARKETS[m].kind === 'yards' ? 0 : 1));
            return `<button onclick="openDeepDiveFor('${pp.id}','${abbr}','${g.eventId}','${m}')" class="px-1.5 py-0.5 rounded bg-[#0D1320] hover:bg-cyan-500/15 border border-[#1B253A] hover:border-cyan-500/40 text-[10px] font-mono text-gray-300 transition"><span class="text-gray-500">${escapeHtml(marketLabel(m))}</span> <span class="text-white font-bold">${v}</span></button>`;
          }).join('');
          const vol = r.pos === 'QB' ? `${pp.nAtt.toFixed(0)} att · ${pp.nCar.toFixed(1)} car` : r.pos === 'K' ? 'kicker' : `${(r.share.tgt * 100).toFixed(0)}% tgt · ${(r.share.car * 100).toFixed(0)}% car`;
          const adjUp = r.adj.reduce((s, a) => s + a.delta, 0);
          const adjTxt = Math.abs(adjUp) >= 0.01 ? `<span class="${adjUp > 0 ? 'text-emerald-400' : 'text-amber-300'}" title="${escapeHtml(r.adj.map(a => `${a.name} ${a.out ? 'out' : 'back'}: ${fmtSigned(a.delta * 100, 1, ' pts')} ${a.kind === 'tgt' ? 'target' : 'carry'} share`).join('; '))}">${adjUp > 0 ? '▲' : '▼'}</span>` : '';
          return `<div class="py-1.5 space-y-1">
            <div class="flex items-center justify-between gap-2"><span class="text-[11px] font-bold text-white truncate">${goldNameHtml(pp.name, goldFor(pp.P))} <span class="font-mono text-[10px] text-gray-500">${r.pos}</span> ${statusChip(r.status)}</span><span class="text-[10px] font-mono text-gray-500">${vol} ${adjTxt}</span></div>
            <div class="flex flex-wrap gap-1">${chips}</div></div>`;
        }).join('');
        const sp = tp.spread;
        return `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 min-w-0">
          <div class="flex items-center justify-between gap-2 mb-1"><span class="text-xs font-bold text-white flex items-center gap-1.5">${teamDot(abbr)}${escapeHtml(TEAM[abbr]?.name || abbr)}</span><span class="text-[10px] font-mono text-gray-500">${isNum(sp) ? `${sp > 0 ? '+' : ''}${sp}` : ''} · ${tp.pts.toFixed(1)} pts</span></div>
          <div class="text-[10px] font-mono text-gray-500 mb-1">${tp.plays.toFixed(0)} plays · ${(tp.pr * 100).toFixed(0)}% pass · ${tp.att.toFixed(0)} att · ${tp.car.toFixed(0)} car${tp.qbChange ? ` · <span class="text-amber-300">QB change: ${escapeHtml(playerName(tp.qb))}</span>` : ''}</div>
          <div class="divide-y divide-[#1B253A]/60">${rows || '<div class="text-[11px] text-gray-500 py-2">No players with box-score history yet.</div>'}</div></div>`;
      };
      el.innerHTML = `<div class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]"><span class="font-bold text-gray-300">${g.away} @ ${g.home} · ${escapeHtml(formatKickoff(g.kickoff))} ${wxChip(g)}</span><button onclick="toggleProjectionSheet('${g.eventId}')" class="text-gray-500 hover:text-white">Close ✕</button></div>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-2">${teamBlock(g.away)}${teamBlock(g.home)}</div>
        <p class="text-[10px] text-gray-500">Numbers are projected means (Anytime TD shows the chance he scores). Click one for the full distribution, alt lines and EV at your price. ▲/▼ = share moved by a teammate being out or back.</p></div>`;
    }

    // ---------------------------------------------------------------- candidates panel
    function renderCandidates() {
      const el = document.getElementById('candidates-body'), meta = document.getElementById('candidates-meta');
      if (!el) return;
      const wk = state.viewWeek;
      const autos = state.props.filter(p => p.isAuto && p.weekKey === wk);
      if (meta) meta.textContent = cand.building ? `scanning ${cand.done}/${cand.total} games…` : cand.builtAt ? `built ${formatLocalTime(cand.builtAt)}` : '';
      let msg;
      if (state.slate.source === 'error') msg = 'Candidates appear once the week loads from ESPN.';
      else if (sync.running || (!DATA.games.length && state.slate.source === 'espn')) msg = '<span class="text-cyan-300 animate-pulse">Loading season box scores — the scan starts as soon as they are in.</span>';
      else if (!state.slate.games.some(g => g.state === 'pre')) msg = 'Every game this week has kicked off — nothing left to price. Use → to look at next week.';
      else if (cand.building && !autos.length) msg = `<span class="text-cyan-300 animate-pulse">Scanning every player with a role… ${cand.done}/${cand.total} games</span>`;
      else {
        const tracked = state.picks.filter(p => p.weekKey === wk && p.source === 'live').length;
        msg = `<strong class="text-white">${autos.length}</strong> auto picks this week${autos.length > BOARD_TOP ? `; the board shows the top ${BOARD_TOP}${state.showAll30 ? ` — all ${autos.length} shown now` : ' ("Show all 30" for the rest)'}` : ''}. ${wk === state.currentWeek ? `${tracked} A-grade picks tracked in Prop History (locked at each kickoff).` : 'Not tracked: only the current week is recorded live.'} Lines are the model's typical line (median − 0.5); add your book's price on a card to get EV.`;
      }
      el.innerHTML = `<div class="text-xs text-gray-400">${msg}</div>`;
    }

    // ---------------------------------------------------------------- board
    function boardProps() {
      const wk = state.viewWeek;
      const inSlip = new Set(state.slip.map(l => l.propId));
      return state.props.filter(p => p.weekKey === wk && (!p.isAuto || +p.autoRank <= BOARD_TOP || state.showAll30 || inSlip.has(p.id) || +p.mult > 1));
    }
    function boardEvals() {
      const evs = boardProps().map(p => evaluateProp(p));
      return capStackedA2(evs);
    }
    function setGradeFilter(g) { state.gradeFilter = g; Persist.schedule(); renderBoard(); }
    function setBoardMarket(m) { state.boardMarket = m; Persist.schedule(); renderMarketChips(); renderBoard(); }
    function toggleShowAll30() { state.showAll30 = !state.showAll30; Persist.schedule(); renderBoard(); renderCandidates(); }
    function renderMarketChips() {
      const el = document.getElementById('market-chips');
      if (!el) return;
      const present = [...new Set(boardProps().map(p => p.market))];
      const chip = (m, label) => `<button onclick="setBoardMarket('${m}')" class="px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition ${state.boardMarket === m ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300' : 'bg-[#07090F] border-[#1B253A] text-gray-400 hover:border-gray-600'}">${escapeHtml(label)}</button>`;
      el.innerHTML = chip('ALL', 'All markets') + present.map(m => chip(m, marketLabel(m))).join('');
    }
    function populateBoardGameFilter() {
      const sel = document.getElementById('board-game-filter');
      if (!sel) return;
      const prev = sel.value;
      sel.innerHTML = `<option value="ALL">All games</option>` + state.slate.games.map(g => `<option value="${g.eventId}">${g.away} @ ${g.home} · ${escapeHtml(formatKickoff(g.kickoff))}</option>`).join('');
      if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
    }
    function gameStateFor(ev) { const g = state.slate.games.find(x => x.eventId === String(ev.eventId)); return g ? g.state : 'pre'; }
    function boardCardHtml(ev) {
      const inSlip = state.slip.some(s => s.propId === ev.id);
      const evTxt = isNum(ev.evPct) ? `${ev.evPct >= 0 ? '+' : ''}${ev.evPct}% EV` : `fair ${fmtMult(ev.fairMult)}`;
      const evCls = isNum(ev.evPct) ? (ev.evPct >= 0 ? 'text-emerald-400' : 'text-rose-400') : 'text-gray-500';
      const gs = gameStateFor(ev);
      const live = gs === 'in' ? '<span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300">LIVE</span>' : gs === 'post' ? '<span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-gray-800 text-gray-300">FINAL</span>' : `<span class="text-[9px] font-mono text-gray-500">${escapeHtml(formatKickoff(ev.kickoff || ev.game?.kickoff))}</span>`;
      const l5Rate = hitRate(ev.hitL5);
      return `
        <div class="panel-glass ${ev.grade === 'FLAG' ? 'border-rose-500/40' : 'hover:border-cyan-500/40'} rounded-2xl p-3.5 flex flex-col justify-between gap-2.5 transition tabular-nums">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 cursor-pointer" onclick="openDeepDive('${ev.id}')">
              <div class="flex items-center gap-1.5 flex-wrap">
                <h3 class="text-sm font-bold text-white hover:text-cyan-300 transition">${goldNameHtml(ev.player, ev.gold)}</h3>
                ${posBadgeHtml(ev)}
                <span class="text-[10px] font-mono text-gray-400">${escapeHtml(ev.team)} vs ${escapeHtml(ev.opp)}</span>
                ${matchupBadgeHtml(ev)}
                ${statusChip(ev.status)} ${ev.isAuto ? `<span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30">AUTO #${ev.autoRank}</span>` : ''} ${live}
              </div>
              <div class="flex items-center gap-2 mt-1 flex-wrap">
                <span class="text-xs font-mono font-extrabold text-cyan-400">${escapeHtml(fmtLine(ev.side, ev.line, ev.market))}</span>
                ${ev.mult ? `<span class="text-[11px] font-mono text-gray-300">@ ${ev.mult.toFixed(2)}x (${fmtAmerican(ev.mult)})</span><span class="text-[10px] font-mono text-gray-500">fair ${fmtMult(ev.fairMult)}</span>` : `<span class="text-[10px] font-mono text-gray-500">${ev.isAuto ? 'model typical line' : 'no price'}</span>`}
              </div>
            </div>
            <div class="text-right shrink-0">
              <span class="grade-chip inline-block text-[11px] font-mono font-extrabold px-2 py-0.5 rounded-lg border ${gradeClass(ev.gradeColor)}" title="${ev.gradeBasis === 'model' ? 'Model grade: red flags, insulation and the A++ checklist (no book price, so not EV-based)' : 'Grade from EV at your book price plus red flags and insulation'}">${ev.grade}</span>
              ${ev.gradeBasis === 'model' && ev.dist ? '<div class="text-[9px] font-mono text-violet-300 mt-0.5">model grade</div>' : ''}
              <div class="text-[11px] font-mono font-bold mt-1 ${evCls}">${ev.dist ? evTxt : ''}</div>
              ${brainBadgeHtml(ev)}
            </div>
          </div>
          <div class="card-statline grid grid-cols-4 gap-1.5 bg-[#07090F] border border-[#1B253A] rounded-xl p-2 text-center cursor-pointer" onclick="openDeepDive('${ev.id}')">
            <div><div class="text-[9px] text-gray-500 uppercase">Model Proj</div><div class="text-xs font-mono font-bold text-white">${ev.market === 'atd' && ev.dist ? fmtPct(1 - ev.dist.pmf[0], 0) : fmtNum(ev.proj, 1)}</div></div>
            <div><div class="text-[9px] text-gray-500 uppercase">Win Prob</div><div class="text-xs font-mono font-bold ${isNum(ev.hitProb) && ev.hitProb >= 0.62 ? 'text-emerald-400' : 'text-cyan-300'}">${fmtPct(ev.hitProb)}</div></div>
            <div><div class="text-[9px] text-gray-500 uppercase">L5 Hits</div><div class="text-xs font-mono font-bold ${isNum(l5Rate) ? (l5Rate >= 0.6 ? 'text-emerald-400' : l5Rate >= 0.4 ? 'text-gray-200' : 'text-rose-400') : 'text-gray-500'}">${fmtHit(ev.hitL5)}</div></div>
            <div><div class="text-[9px] text-gray-500 uppercase">Insulation</div><div class="text-xs font-mono font-bold ${!isNum(ev.insul) ? 'text-gray-500' : ev.insul >= 78 ? 'text-emerald-400' : ev.insul >= 60 ? 'text-amber-400' : 'text-rose-400'}">${isNum(ev.insul) ? ev.insul + '/100' : '—'}</div></div>
          </div>
          <div class="flex flex-wrap gap-1">${flagChipsHtml(ev.flags)}</div>
          <div class="flex items-center gap-2 pt-1">
            <input type="text" inputmode="decimal" value="${ev.mult ? ev.mult.toFixed(2) : ''}" placeholder="your price" onchange="setPropPrice('${ev.id}', this.value)" class="w-20 bg-[#07090F] border border-[#1B253A] rounded-xl px-2 py-2 text-[11px] font-mono text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500" title="Book multiplier (1.87) or American odds (-115)" />
            <button onclick="openDeepDive('${ev.id}')" class="px-2.5 py-2 rounded-xl bg-[#07090F] hover:bg-gray-800 border border-[#1B253A] text-[11px] font-semibold text-cyan-300 transition shrink-0">Deep-Dive</button>
            <button onclick="toggleSlipProp('${ev.id}')" class="flex-1 py-2 rounded-xl text-xs font-bold transition ${inSlip ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-[#1B253A] hover:bg-cyan-500 hover:text-[#07090F] text-white'}">${inSlip ? '✓ In Slip' : '+ Slip'}</button>
            <button onclick="deleteProp('${ev.id}')" class="px-2 py-2 rounded-xl bg-[#07090F] hover:bg-rose-500/20 border border-[#1B253A] text-[11px] text-gray-500 hover:text-rose-300 transition" title="Remove prop">&times;</button>
          </div>
        </div>`;
    }
    const GRADE_RANK = { 'A++': 5, 'A+': 4, A: 3, B: 2, FLAG: 1, '—': 0 };
    function renderBoard() {
      ['ALL', 'IRONCLAD', 'PRICED', 'TRAPS', 'UNPRICED', 'GOLD'].forEach(g => {
        const b = document.getElementById(`gbtn-${g}`);
        if (b) b.className = state.gradeFilter === g ? 'shrink-0 whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-500 text-[#07090F] transition' : 'shrink-0 whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-semibold text-gray-400 hover:text-white transition';
      });
      const t30 = document.getElementById('top30-toggle');
      if (t30) {
        t30.textContent = state.showAll30 ? '✓ Showing all 30 auto picks' : 'Show all 30';
        t30.className = `px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition ${state.showAll30 ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300' : 'bg-[#07090F] border-[#1B253A] text-gray-400 hover:border-gray-600'}`;
      }
      const grid = document.getElementById('board-grid');
      if (!grid) return;
      const q = normalizeStr(document.getElementById('board-search')?.value || '');
      const gameF = document.getElementById('board-game-filter')?.value || 'ALL';
      const sort = document.getElementById('board-sort')?.value || 'best';
      let evs = boardEvals();
      evs = evs.filter(ev => {
        if (gameF !== 'ALL' && String(ev.eventId) !== gameF) return false;
        if (state.boardMarket !== 'ALL' && ev.market !== state.boardMarket) return false;
        if (q && !normalizeStr(`${ev.player} ${ev.team} ${ev.opp} ${marketLabel(ev.market)} ${ev.pos}`).includes(q)) return false;
        switch (state.gradeFilter) {
          case 'IRONCLAD': return ev.grade === 'A++' || ev.grade === 'A+';
          case 'PRICED': return !!ev.mult;
          case 'TRAPS': return ev.flags.some(f => f.sev === 'red');
          case 'UNPRICED': return !ev.mult;
          case 'GOLD': return !!ev.gold;
          default: return true;
        }
      });
      const by = {
        // grade first; priced props by EV; model-only picks by auto rank (win % alone favors lopsided low lines)
        best: (a, b) => (GRADE_RANK[b.grade] || 0) - (GRADE_RANK[a.grade] || 0) || (isNum(b.evPct) ? 1 : 0) - (isNum(a.evPct) ? 1 : 0)
          || (isNum(a.evPct) && isNum(b.evPct) ? b.evPct - a.evPct : 0) || (+a.autoRank || 99) - (+b.autoRank || 99) || (b.hitProb || 0) - (a.hitProb || 0),
        rank: (a, b) => (+a.autoRank || 99) - (+b.autoRank || 99),
        ev: (a, b) => (isNum(b.evPct) ? b.evPct : -99) - (isNum(a.evPct) ? a.evPct : -99) || (GRADE_RANK[b.grade] || 0) - (GRADE_RANK[a.grade] || 0),
        hitProb: (a, b) => (b.hitProb || 0) - (a.hitProb || 0),
        l5: (a, b) => (hitRate(b.hitL5) ?? -1) - (hitRate(a.hitL5) ?? -1),
        insulation: (a, b) => (b.insul || 0) - (a.insul || 0),
        kickoff: (a, b) => String(a.kickoff || '').localeCompare(String(b.kickoff || ''))
      };
      evs.sort(by[sort] || by.best);
      if (!evs.length) {
        const any = state.props.some(p => p.weekKey === state.viewWeek);
        grid.innerHTML = `<div class="md:col-span-2 bg-[#07090F] border border-dashed border-[#1B253A] rounded-2xl p-6 text-center text-xs text-gray-500">${any ? 'No props match these filters.' : cand.building || sync.running ? 'Building the board…' : 'No props on the board for this week yet. The model adds its top picks once the slate and box scores load; you can also add your own with "+ Add Prop".'}</div>`;
        return;
      }
      grid.innerHTML = evs.map(boardCardHtml).join('');
    }
    function setPropPrice(id, v) {
      const p = state.props.find(x => x.id === id);
      if (!p) return;
      const m = parsePrice(v);
      if (v && !m) { showToast('Type a multiplier like 1.87 or American odds like -115.'); return; }
      p.mult = m || null;
      const leg = state.slip.find(l => l.propId === id);
      if (leg) leg.mult = p.mult;
      Persist.schedule();
      uiRefresh('board'); uiRefresh('slip');
    }
    function deleteProp(id) {
      const p = state.props.find(x => x.id === id);
      if (!p) return;
      if (p.isAuto) state.dismissedAuto.push(autoKey(p));
      state.props = state.props.filter(x => x.id !== id);
      state.slip = state.slip.filter(l => l.propId !== id);
      Persist.schedule();
      uiRefresh('board'); uiRefresh('slip');
    }

    // ---------------------------------------------------------------- deep-dive
    const dd = { prop: null };
    function closeDeepDive() { hideModal('deepdive-modal'); }
    function openDeepDive(propId) {
      const p = state.props.find(x => x.id === propId);
      if (!p) return;
      dd.prop = { ...p };
      renderDeepDive();
      showModal('deepdive-modal');
    }
    // From the projection sheet: a model-only view at the typical line
    function openDeepDiveFor(athleteId, team, eventId, market) {
      const g = state.slate.games.find(x => x.eventId === String(eventId)) || slateGameFor(state.viewWeek, eventId);
      if (!g) return;
      const ctx = liveCtxFor(g);
      const pp = playerProjection(athleteId, team, ctx);
      if (!pp) { showToast('No box-score history for him yet.'); return; }
      const md = marketDist(pp, market, ctx);
      const line = md ? (market === 'atd' ? 0.5 : typicalLine(md.dist)) : 0.5;
      const existing = state.props.find(p => p.weekKey === g.weekKey && p.athleteId === pp.id && p.market === market);
      dd.prop = existing ? { ...existing } : { id: `dd_${pp.id}_${market}`, athleteId: pp.id, player: pp.name, pos: pp.pos, team, opp: team === g.home ? g.away : g.home, eventId: g.eventId, weekKey: g.weekKey, kickoff: g.kickoff, market, side: 'Over', line, mult: null };
      renderDeepDive();
      showModal('deepdive-modal');
    }
    function ddSetMarket(m) {
      const p = dd.prop;
      const ev0 = evaluateProp({ ...p, market: m, line: 0.5, mult: null });
      const existing = state.props.find(x => x.weekKey === p.weekKey && x.athleteId === p.athleteId && x.market === m);
      dd.prop = existing ? { ...existing } : { ...p, id: `dd_${p.athleteId}_${m}`, market: m, line: ev0.dist ? (m === 'atd' ? 0.5 : typicalLine(ev0.dist)) : 0.5, mult: null, isAuto: false };
      renderDeepDive();
    }
    function ddInput() {
      const line = parseFloat(document.getElementById('dd-line')?.value);
      const side = document.getElementById('dd-side')?.value || 'Over';
      const mult = parsePrice(document.getElementById('dd-price')?.value || '');
      if (isNum(line)) dd.prop.line = line;
      dd.prop.side = side;
      dd.prop.mult = mult;
      renderDeepDive(true);
    }
    function renderDeepDive(keepInputs = false) {
      const p = dd.prop;
      if (!p) return;
      const ev = evaluateProp(p);
      document.getElementById('dd-title').innerHTML = `${goldNameHtml(p.player, ev.gold)} <span class="text-xs font-mono text-gray-400">${escapeHtml(ev.pos || p.pos || '')} · ${escapeHtml(p.team)} vs ${escapeHtml(p.opp)}</span>`;
      document.getElementById('dd-subtitle').textContent = `${weekLabel(p.weekKey)} · ${formatKickoff(p.kickoff || ev.game?.kickoff)} · ${fmtLine(ev.side, ev.line, ev.market)}`;
      const body = document.getElementById('dd-body');
      if (!ev.dist) { body.innerHTML = `<div class="text-xs text-gray-400">${escapeHtml(ev.flags[0]?.label || 'No model data.')}</div>`; return; }
      const pp = ev.pp;
      const markets = sheetMarketsFor(pp);
      const tabs = markets.map(m => `<button onclick="ddSetMarket('${m}')" class="px-2 py-1 rounded-lg text-[11px] font-semibold border transition ${m === ev.market ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300' : 'bg-[#07090F] border-[#1B253A] text-gray-400 hover:text-white'}">${escapeHtml(marketLabel(m))}</button>`).join('');
      const controls = `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 space-y-2">
          <div class="flex flex-wrap gap-1.5">${tabs}</div>
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
            <label class="text-[10px] text-gray-500">Line<input id="dd-line" type="number" step="0.5" min="0" value="${ev.line}" onchange="ddInput()" class="mt-0.5 w-full bg-[#0D1320] border border-[#1B253A] rounded-lg px-2 py-1 text-xs font-mono text-white" /></label>
            <label class="text-[10px] text-gray-500">Side<select id="dd-side" onchange="ddInput()" class="mt-0.5 w-full bg-[#0D1320] border border-[#1B253A] rounded-lg px-2 py-1 text-xs text-white"><option ${ev.side === 'Over' ? 'selected' : ''}>Over</option><option ${ev.side === 'Under' ? 'selected' : ''}>Under</option></select></label>
            <label class="text-[10px] text-gray-500">Your price<input id="dd-price" type="text" inputmode="decimal" value="${ev.mult ? ev.mult.toFixed(2) : ''}" placeholder="1.87 / -115" onchange="ddInput()" class="mt-0.5 w-full bg-[#0D1320] border border-[#1B253A] rounded-lg px-2 py-1 text-xs font-mono text-white placeholder-gray-500" /></label>
            <div class="col-span-2 flex gap-1.5">
              <button onclick="ddAddToBoard()" class="flex-1 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold">${state.props.some(x => x.id === p.id) ? 'Save to board' : '+ Board'}</button>
              <button onclick="ddAddToSlip()" class="flex-1 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-[#07090F] text-[11px] font-extrabold">+ Slip</button>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-[11px] font-mono font-extrabold px-2 py-0.5 rounded-lg border ${gradeClass(ev.gradeColor)}">${ev.grade}</span>
            <span class="text-[11px] font-mono text-gray-300">Win ${fmtPct(ev.hitProb)}${ev.pushProb > 0.001 ? ` · push ${fmtPct(ev.pushProb)}` : ''} · fair ${fmtMult(ev.fairMult)} (${fmtAmerican(ev.fairMult)})${isNum(ev.evPct) ? ` · <span class="${ev.evPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${fmtSigned(ev.evPct, 1, '% EV')}</span> · ¼-Kelly $${ev.kellyStake.toFixed(2)}` : ''}</span>
          </div>
          <div class="flex flex-wrap gap-1">${flagChipsHtml(ev.flags)}</div>
        </div>`;
      body.innerHTML = controls + distChartHtml(ev) + modelBuildHtml(ev) + recentGamesHtml(ev) + altLadderHtml(ev, 'dd');
    }
    function ddSaveProp() {
      const p = dd.prop;
      let cur = state.props.find(x => x.id === p.id);
      if (cur) Object.assign(cur, { line: p.line, side: p.side, mult: p.mult });
      else {
        cur = { ...p, id: uid('cp'), isAuto: false, autoRank: null, createdAt: new Date().toISOString() };
        state.props.unshift(cur);
        dd.prop = { ...cur };
      }
      Persist.schedule();
      return cur;
    }
    function ddAddToBoard() { const c = ddSaveProp(); uiRefresh('board'); showToast(`${c.player} ${fmtLine(c.side, c.line, c.market)} is on the board.`); renderDeepDive(); }
    function ddAddToSlip() {
      const c = ddSaveProp();
      if (!state.slip.some(l => l.propId === c.id)) state.slip.push(slipLegFromProp(c));
      else { const l = state.slip.find(x => x.propId === c.id); Object.assign(l, { line: c.line, side: c.side, mult: c.mult }); }
      uiRefresh('board'); uiRefresh('slip');
      showToast(`Added ${c.player} ${fmtLine(c.side, c.line, c.market)} to the slip.`);
      renderDeepDive();
    }

    function distChartHtml(ev) {
      const d = ev.dist;
      const isYards = MARKETS[ev.market]?.kind === 'yards';
      const lo = Math.max(0, distQuantile(d, 0.005)), hi = Math.max(lo + 2, distQuantile(d, 0.995));
      const span = hi - lo + 1;
      const bin = isYards ? Math.max(1, Math.ceil(span / 45)) : 1;
      const b0 = Math.floor(lo / bin) * bin;
      const bins = [];
      for (let x = b0; x <= hi; x += bin) { let p = 0; for (let k = x; k < x + bin; k++) p += d.pmf[k] || 0; bins.push({ x, p }); }
      const W = 500, H = 132, padX = 14, padY = 18;
      const bw = (W - 2 * padX) / bins.length;
      const maxP = Math.max(...bins.map(b => b.p), 1e-9);
      const isInt = Math.abs(ev.line - Math.round(ev.line)) < 1e-9;
      const bars = bins.map((b, i) => {
        const h = (b.p / maxP) * (H - 2 * padY);
        const mid = b.x + (bin - 1) / 2;
        const wins = ev.side === 'Under' ? b.x + bin - 1 < ev.line : b.x > ev.line;
        const push = isInt && bin === 1 && b.x === Math.round(ev.line);
        return `<rect x="${(padX + i * bw + 0.5).toFixed(1)}" y="${(H - padY - h).toFixed(1)}" width="${Math.max(1, bw - 1).toFixed(1)}" height="${h.toFixed(1)}" fill="${push ? '#F59E0B' : wins ? '#10B981' : '#334155'}"><title>${bin > 1 ? `${b.x}–${b.x + bin - 1}` : b.x}: ${(b.p * 100).toFixed(1)}%</title></rect>`;
      }).join('');
      const xOf = (v) => padX + ((v - b0) / bin) * bw;
      const step = Math.max(1, Math.round(bins.length / 9));
      const ticks = bins.filter((_, i) => i % step === 0).map(b => `<text x="${(xOf(b.x) + bw / 2).toFixed(1)}" y="${H - 3}" fill="#6B7280" font-size="9" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace">${b.x}</text>`).join('');
      const lineX = xOf(ev.line + 0.5).toFixed(1), projX = xOf(ev.proj).toFixed(1);
      return `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3">
        <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] mb-1">
          <span class="font-bold text-gray-300">Outcome distribution <span class="font-normal text-gray-500">(green = your side wins${isInt ? ', amber = push' : ''})</span></span>
          <span class="font-mono text-gray-400">P25 ${ev.p25} · median ${ev.median} · P75 ${ev.p75} · SD ${ev.stdDev}</span>
        </div>
        <svg viewBox="0 0 ${W} ${H}" class="w-full h-32 overflow-visible">${bars}
          <line x1="${lineX}" y1="${padY - 8}" x2="${lineX}" y2="${H - padY}" stroke="#EF4444" stroke-width="2" />
          <line x1="${projX}" y1="${padY + 10}" x2="${projX}" y2="${H - padY}" stroke="#06B6D4" stroke-dasharray="3 3" stroke-width="1.5" />
          <text x="${lineX}" y="${padY - 10}" fill="#EF4444" font-size="9" font-weight="700" text-anchor="${ev.line <= ev.proj ? 'end' : 'start'}" dx="${ev.line <= ev.proj ? -3 : 3}" stroke="#07090F" stroke-width="3" paint-order="stroke" font-family="JetBrains Mono, ui-monospace, monospace">Line ${ev.line}</text>
          <text x="${projX}" y="${padY - 10}" fill="#06B6D4" font-size="9" font-weight="700" text-anchor="${ev.line <= ev.proj ? 'start' : 'end'}" dx="${ev.line <= ev.proj ? 3 : -3}" stroke="#07090F" stroke-width="3" paint-order="stroke" font-family="JetBrains Mono, ui-monospace, monospace">Proj ${ev.proj}</text>
          ${ticks}
        </svg>
      </div>`;
    }
    function modelBuildHtml(ev) {
      const pp = ev.pp, tp = pp.tp, P = pp.P, L = tp.L, ctx = ev.ctx;
      const rows = [];
      const pct = (x) => fmtSigned(x * 100, 1, '%');
      const last = P.apps[0];
      rows.push(['Data', `ESPN box scores · ${P.n} game${P.n === 1 ? '' : 's'} (latest ${escapeHtml(weekLabel(last.g.wk, true))} vs ${escapeHtml(last.opp)})${P.team !== pp.team ? ` · <span class="text-amber-300">was on ${escapeHtml(P.team)}</span>` : ''}`]);
      rows.push(['Team', `${tp.plays.toFixed(1)} plays × ${(tp.pr * 100).toFixed(1)}% pass rate → ${tp.att.toFixed(1)} attempts, ${tp.car.toFixed(1)} carries, ${tp.tgt.toFixed(1)} targets${isNum(tp.spread) ? ` · spread ${tp.spread > 0 ? '+' : ''}${tp.spread} (script ${pct(GAMMA_SCRIPT * tp.expMargin)} pass rate)` : ''}${ctx.wx.pr ? ` · weather ${pct(ctx.wx.pr)}` : ''}`]);
      rows.push(['Scoring', `${tp.pts.toFixed(1)} team points ${isNum(tp.implied) ? '(implied by spread + total)' : '(no betting line yet: team + opponent form)'} → TD rates ×${tp.tdMult.toFixed(2)}`]);
      const r = pp.role;
      const shareTxt = [];
      if (r.base.tgt > 0.005 || r.share.tgt > 0.005) shareTxt.push(`targets ${(r.base.tgt * 100).toFixed(1)}%${Math.abs(r.share.tgt - r.base.tgt) > 0.001 ? ` → ${(r.share.tgt * 100).toFixed(1)}%` : ''} (L3 ${fmtPct(P.l3.tgt, 0)}, season ${fmtPct(P.szn.tgt, 0)})`);
      if (r.base.car > 0.005 || r.share.car > 0.005) shareTxt.push(`carries ${(r.base.car * 100).toFixed(1)}%${Math.abs(r.share.car - r.base.car) > 0.001 ? ` → ${(r.share.car * 100).toFixed(1)}%` : ''} (L3 ${fmtPct(P.l3.car, 0)}, season ${fmtPct(P.szn.car, 0)})`);
      if (pp.nAtt > 0) shareTxt.push(`passes ${(r.share.att * 100).toFixed(0)}% of attempts`);
      rows.push(['Share', `${shareTxt.join(' · ') || '—'} <span class="text-gray-500">(recency-weighted, ${HL.share}-game half-life)</span>`]);
      r.adj.forEach(a => rows.push([a.out ? 'Teammate out' : 'Teammate back', `<span class="${a.out ? 'text-emerald-300' : 'text-amber-200'}">${escapeHtml(a.name)}</span> (${escapeHtml(a.pos)}) ${a.out ? 'out' : 'back'}: ${fmtSigned(a.delta * 100, 1)} pts of ${a.kind === 'tgt' ? 'target' : 'carry'} share (${a.measured ? `${a.measured} game${a.measured === 1 ? '' : 's'} without him, shrunk` : 'position-based split'}; ${Math.round(a.fWith * 100)}% of his recent games had him)`]));
      const vol = [];
      if (pp.nTgt > 0.05) vol.push(`${pp.nTgt.toFixed(1)} targets`);
      if (pp.nCar > 0.05) vol.push(`${pp.nCar.toFixed(1)} carries`);
      if (pp.nAtt > 0) vol.push(`${pp.nAtt.toFixed(1)} pass attempts`);
      rows.push(['Volume', vol.join(' · ') || '—']);
      const D = tp.D, rp = recPos(pp.pos);
      if (pp.nTgt > 0.05) rows.push(['Receiving', `catch ${fmtPct(pp.rec.crBase, 0)} × D ${pct(pp.rec.crM - 1)} = ${fmtPct(pp.rec.cr, 0)} · ${pp.rec.yprBase.toFixed(1)} yds/catch × D ${pct(pp.rec.yprM - 1)}${ctx.wx.ypr !== 1 ? ` × weather ${pct(ctx.wx.ypr - 1)}` : ''}${tp.qbChange ? ` × QB ${pct(Math.pow(pp.qbF, 0.65) - 1)}` : ''} = ${pp.rec.ypr.toFixed(1)} <span class="text-gray-500">(${escapeHtml(tp.opp)} vs ${rp}: ${D.n} games)</span>`]);
      if (pp.nCar > 0.05) rows.push(['Rushing', `${pp.rush.ypcBase.toFixed(2)} yds/carry × D ${pct(pp.rush.ypcM - 1)} = ${pp.rush.ypc.toFixed(2)}`]);
      if (pp.pass) rows.push(['Passing', `completion ${fmtPct(pp.pass.cmpBase, 1)} × D ${pct(pp.pass.cmpM - 1)} = ${fmtPct(pp.pass.cmpPct, 1)} · ${pp.pass.ypcmpBase.toFixed(1)} yds/completion × D ${pct(pp.pass.ypcmpM - 1)} = ${pp.pass.ypcmp.toFixed(1)} · TD ${fmtPct(pp.pass.tdAtt, 1)} / INT ${fmtPct(pp.pass.intAtt, 1)} per attempt`]);
      if (tp.qbChange) rows.push(['QB change', `<span class="text-amber-300">${escapeHtml(playerName(tp.qb))}</span> starts for ${escapeHtml(playerName(tp.primaryQb))}: passing efficiency ×${tp.qbF.toFixed(2)} for his receivers`]);
      const Lr = ev.learn;
      if (Lr) {
        const tierTxt = Lr.tierLabel && Lr.tierLabel !== 'all' ? ` (projections ${escapeHtml(Lr.tierLabel)})` : '';
        if (ev.learned) rows.push(['Learned', `<span class="text-emerald-300">${escapeHtml(marketLabel(ev.market))} correction from ${Lr.n.toLocaleString()} past player-games${tierTxt}</span>: projection ×${Lr.c.toFixed(3)}, spread ×${Lr.s.toFixed(2)} (raw win ${fmtPct(ev.rawWin)})`]);
        else rows.push(['Learned', `<span class="text-gray-500">${state.settings.learning === false ? 'Learning is off.' : Lr.status === 'testing' ? `No adjustment — still proving itself on unseen games (${(Lr.pN || 0).toLocaleString()} tested).` : Lr.status === 'collecting' ? `Still collecting results (${(Lr.n || 0).toLocaleString()} player-games).` : 'Not learned for this market.'}</span>`]);
      }
      const kind = MARKETS[ev.market]?.kind;
      const shape = ev.market === 'rec' ? 'targets × catch rate, exact, with a 5% early-exit risk (fitted to real 2025–26 game logs)'
        : ev.market === 'rush_att' && ev.pos === 'RB' ? 'carries with a 3% early-exit risk (fitted to real 2025 game logs)'
        : kind === 'yards' ? 'compound distribution (opportunities × per-play yards, exact)' : kind === 'td' ? 'Poisson / negative binomial count' : 'negative binomial count';
      rows.push(['Projection', `<strong class="text-white">${ev.proj}</strong> · SD ${ev.stdDev} · ${shape}`]);
      const brainRow = brainDeepDiveRow(ev);
      if (brainRow) rows.push(brainRow);
      if (ev.gradeBasis === 'model' && isNum(ev.recipeActive) && ['A++', 'A+', 'A'].includes(ev.grade)) {
        const parts = GRADE_INGS.filter(g => ev.recipeActive & g.bit).map(g => `${(ev.ingr & g.bit) ? '<span class="text-emerald-300">✓' : (ev.ingrRelaxed & g.bit) ? '<span class="text-cyan-300">~' : '<span class="text-gray-500">✗'} ${escapeHtml(g.label.toLowerCase())}</span>`);
        rows.push(['Grade', `${escapeHtml(ev.grade)}: ${parts.length ? parts.join(' · ') : 'no checklist item has earned its place yet'}${ev.stackedBy ? ` · <span class="text-amber-300">capped at A+ (his A++ this game is ${escapeHtml(marketLabel(ev.stackedBy))}; one A++ per player per game)</span>` : ''}`]);
      }
      return `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 space-y-1.5">
        <div class="text-xs font-bold text-white">How the model got here (${MODEL_VERSION})</div>
        ${rows.map(([k, v]) => `<div class="grid grid-cols-12 gap-2 text-[11px]"><span class="col-span-3 sm:col-span-2 text-gray-500">${k}</span><span class="col-span-9 sm:col-span-10 font-mono text-gray-300">${v}</span></div>`).join('')}
      </div>`;
    }
    function recentGamesHtml(ev) {
      const P = ev.pp.P;
      const games = P.apps.slice(0, 10).slice().reverse();
      if (!games.length) return '';
      const vals = games.map(a => computeMarketStat(a.L, ev.market));
      const W = 500, H = 112, pad = 16;
      const maxV = Math.max(ev.line * 1.25, ...vals, 1);
      const bw = (W - 2 * pad) / games.length;
      const yOf = (v) => H - pad - (Math.max(0, v) / maxV) * (H - 2 * pad);
      const bars = games.map((a, i) => {
        const v = vals[i];
        const win = ev.side === 'Under' ? v < ev.line : v > ev.line;
        const push = v === ev.line;
        const x = pad + i * bw, y = yOf(v);
        return `<rect x="${(x + 3).toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(2, bw - 6).toFixed(1)}" height="${(H - pad - y).toFixed(1)}" fill="${push ? '#F59E0B' : win ? '#10B981' : '#475569'}"><title>${escapeHtml(weekLabel(a.g.wk))} ${a.side.isHome ? 'vs' : '@'} ${escapeHtml(a.opp)}: ${v}</title></rect>
          <text x="${(x + bw / 2).toFixed(1)}" y="${(y - 3).toFixed(1)}" fill="#D1D5DB" font-size="9" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace">${v}</text>
          <text x="${(x + bw / 2).toFixed(1)}" y="${H - 3}" fill="#6B7280" font-size="8" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace">${escapeHtml(a.opp)}</text>`;
      }).join('');
      const ly = yOf(ev.line).toFixed(1);
      const tableRows = P.apps.slice(0, 8).map(a => {
        const Ln = a.L;
        const cells = ev.pp.pos === 'QB'
          ? `${Ln.cmp}/${Ln.att} · ${Ln.pYd} yds · ${Ln.pTd} TD · ${Ln.int} INT · ${Ln.car} car ${Ln.rYd} yds`
          : `${Ln.tgt} tgt (${fmtPct(a.tgtSh, 0)}) · ${Ln.rec} rec ${Ln.reYd} yds · ${Ln.car} car (${fmtPct(a.carSh, 0)}) ${Ln.rYd} yds · ${Ln.rTd + Ln.reTd} TD`;
        return `<tr><td class="py-1 pr-2 text-gray-500">${escapeHtml(weekLabel(a.g.wk, true))}</td><td class="py-1 pr-2">${a.side.isHome ? 'vs' : '@'} ${escapeHtml(a.opp)}</td><td class="py-1 font-mono text-gray-300">${cells}${a.exit ? ' <span class="text-amber-300" title="Small share and he missed the next game — likely hurt in this one (down-weighted)">⚠</span>' : ''}</td></tr>`;
      }).join('');
      return `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 space-y-2">
        <div class="flex flex-wrap justify-between gap-2 text-[11px]"><span class="font-bold text-gray-300">Last ${games.length} games vs this line</span><span class="font-mono text-gray-400">L5 ${fmtHit(ev.hitL5)} · season ${fmtHit(ev.hitSeason)}</span></div>
        <svg viewBox="0 0 ${W} ${H}" class="w-full h-28 overflow-visible">${bars}<line x1="${pad}" y1="${ly}" x2="${W - pad}" y2="${ly}" stroke="#EF4444" stroke-dasharray="4 3" stroke-width="1.5" /></svg>
        <div class="overflow-x-auto"><table class="w-full text-[10px] whitespace-nowrap"><tbody>${tableRows}</tbody></table></div>
      </div>`;
    }
    // Alt lines around the prop's line: win %, push %, fair price, EV at an entered price
    function altRungs(ev) {
      const kind = MARKETS[ev.market]?.kind;
      if (ev.market === 'atd') return [0.5, 1.5];
      if (kind === 'yards') {
        const step = ev.proj >= 150 ? 25 : ev.proj >= 60 ? 10 : 5;
        const base = Math.round(ev.line / step) * step;
        return [-3, -2, -1, 0, 1, 2, 3, 4].map(k => base + k * step - 0.5).filter(x => x > 0);
      }
      const base = Math.floor(ev.line);
      return [-3, -2, -1, 0, 1, 2, 3, 4].map(k => base + k + 0.5).filter(x => x > 0);
    }
    function altLadderHtml(ev, ctxId) {
      const rungs = altRungs(ev);
      const even = ev.market === 'atd' ? null : evenMoneyLine(ev.dist);
      const cells = rungs.map(L => {
        const o = lineOutcomeProbs(ev.dist, L, 'Over');
        const u = lineOutcomeProbs(ev.dist, L, 'Under');
        return `<div class="bg-[#07090F] border ${L === even ? 'border-cyan-500/60' : 'border-[#1B253A]'} rounded-xl p-2 text-center space-y-0.5">
          <div class="text-[11px] font-mono font-bold text-white">${L}</div>
          <div class="text-[10px] font-mono text-emerald-400">o ${fmtPct(o.win, 0)} · ${fmtMult(fairMultiplier(o.win, o.push))}</div>
          <div class="text-[10px] font-mono text-rose-300">u ${fmtPct(u.win, 0)} · ${fmtMult(fairMultiplier(u.win, u.push))}</div>
          <button onclick="ddUseLine(${L})" class="text-[10px] text-cyan-300 hover:underline">use</button>
        </div>`;
      }).join('');
      const evenTxt = isNum(even) ? `<div class="text-[10px] text-gray-500">Model's even-money line ≈ <span class="font-mono text-cyan-300">${even}</span> (Over ${fmtPct(lineOutcomeProbs(ev.dist, even, 'Over').win, 0)}) — where a book's main line usually sits. The board's model line is the highest line with the Over at 50%+, so it can sit one notch lower. Compare your book's price with the fair price at the same line.</div>` : '';
      return `<div class="space-y-2"><div class="text-[11px] font-bold text-gray-300">Alt-line ladder <span class="font-normal text-gray-500">— win % and fair multiplier for Over / Under at each line</span></div>
        ${evenTxt}<div class="grid grid-cols-2 sm:grid-cols-4 gap-2">${cells}</div></div>`;
    }
    function ddUseLine(L) { dd.prop.line = L; renderDeepDive(); }

    // ---------------------------------------------------------------- add prop (your book's price)
    const cp = { game: null, roles: [] };
    function openCustomPropModal() {
      const sel = document.getElementById('cp-game');
      const games = state.slate.games;
      if (!games.length) { showToast('The week has not loaded yet.'); return; }
      sel.innerHTML = games.map(g => `<option value="${g.eventId}">${g.away} @ ${g.home} · ${escapeHtml(formatKickoff(g.kickoff))}${g.state !== 'pre' ? ' (started)' : ''}</option>`).join('');
      const firstPre = games.find(g => g.state === 'pre');
      if (firstPre) sel.value = firstPre.eventId;
      cpGameChanged();
      showModal('custom-prop-modal');
    }
    function closeCustomPropModal() { hideModal('custom-prop-modal'); }
    function cpGameChanged() {
      const g = state.slate.games.find(x => x.eventId === document.getElementById('cp-game').value);
      cp.game = g;
      const sel = document.getElementById('cp-player');
      if (!g || !DATA.games.length) { sel.innerHTML = '<option value="">Box scores still loading…</option>'; return; }
      const ctx = liveCtxFor(g);
      cp.roles = [];
      [g.away, g.home].forEach(abbr => (ctx.teams[abbr].roles || []).forEach(r => { if (!r.out && (r.share.tgt + r.share.car + r.share.att > 0.02 || r.pos === 'K')) cp.roles.push({ r, team: abbr }); }));
      const order = { QB: 0, RB: 1, WR: 2, TE: 3, K: 4 };
      cp.roles.sort((a, b) => a.team.localeCompare(b.team) || (order[a.r.pos] ?? 5) - (order[b.r.pos] ?? 5) || (b.r.share.tgt + b.r.share.car) - (a.r.share.tgt + a.r.share.car));
      sel.innerHTML = cp.roles.map((x, i) => `<option value="${i}">${x.team} · ${escapeHtml(playerName(x.r.id))} (${x.r.pos})${x.r.status !== 'Active' ? ` — ${x.r.status}` : ''}</option>`).join('');
      cpPlayerChanged();
    }
    function cpPlayerChanged() {
      const x = cp.roles[+document.getElementById('cp-player').value];
      const msel = document.getElementById('cp-market');
      if (!x) { msel.innerHTML = ''; return; }
      const ctx = liveCtxFor(cp.game);
      const pp = playerProjection(x.r.id, x.team, ctx);
      const ms = pp ? sheetMarketsFor(pp) : [];
      msel.innerHTML = ms.map(m => `<option value="${m}">${escapeHtml(MARKETS[m].label)}</option>`).join('');
      const md = pp && ms[0] ? marketDist(pp, ms[0], ctx) : null;
      document.getElementById('cp-line').value = md ? (ms[0] === 'atd' ? 0.5 : typicalLine(md.dist)) : '';
      cpUpdatePreview();
    }
    function cpProp() {
      const x = cp.roles[+document.getElementById('cp-player').value];
      if (!x || !cp.game) return null;
      const g = cp.game;
      return { id: 'cp_preview', athleteId: x.r.id, player: playerName(x.r.id), pos: x.r.pos, team: x.team, opp: x.team === g.home ? g.away : g.home, eventId: g.eventId, weekKey: g.weekKey, kickoff: g.kickoff,
        market: document.getElementById('cp-market').value, side: document.getElementById('cp-side').value, line: parseFloat(document.getElementById('cp-line').value), mult: parsePrice(document.getElementById('cp-price').value) };
    }
    function cpUpdatePreview() {
      const out = document.getElementById('cp-preview');
      const p = cpProp();
      if (!p || !p.market) { out.textContent = 'Pick a game and player.'; return; }
      if (!isNum(p.line)) { out.textContent = 'Type the line.'; return; }
      const ev = evaluateProp(p);
      if (!ev.dist) { out.textContent = ev.flags[0]?.label || 'No model data.'; return; }
      out.innerHTML = `Proj ${ev.proj} · win ${fmtPct(ev.hitProb)} · fair ${fmtMult(ev.fairMult)} (${fmtAmerican(ev.fairMult)})${isNum(ev.evPct) ? ` · <span class="${ev.evPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${fmtSigned(ev.evPct, 1, '% EV')}</span> · ¼-Kelly $${ev.kellyStake.toFixed(2)}` : ' · add your price for EV'} · grade <strong class="text-white">${ev.grade}</strong>`;
    }
    function submitCustomProp(e) {
      e.preventDefault();
      const p = cpProp();
      if (!p || !isNum(p.line)) { showToast('Pick a player and type the line.'); return; }
      if (!p.mult) { showToast("Type your book's price (1.87 or -115) so the model can compute EV."); return; }
      const np = { ...p, id: uid('cp'), isAuto: false, createdAt: new Date().toISOString() };
      state.props.unshift(np);
      Persist.schedule();
      closeCustomPropModal();
      uiRefresh('board');
      showToast(`Added ${np.player} ${fmtLine(np.side, np.line, np.market)} @ ${np.mult.toFixed(2)}x to the board.`);
    }
    function cpOpenDeepDive() {
      const p = cpProp();
      if (!p) return;
      closeCustomPropModal();
      dd.prop = { ...p, id: `dd_${p.athleteId}_${p.market}` };
      renderDeepDive();
      showModal('deepdive-modal');
    }

    // =========================================================================
    // 10. UI — TAB 2 (USAGE & ROLES + VACANCY) & TAB 3 (DEFENSIVE MATRIX)
    // =========================================================================
    function slateTeams() { return [...new Set(state.slate.games.flatMap(g => [g.away, g.home]))]; }
    function gameForTeam(abbr) { return state.slate.games.find(g => g.home === abbr || g.away === abbr) || null; }
    function setUsageScope(s) { state.usage.scope = s; Persist.schedule(); renderUsageTab(); }
    function sortUsage(col) {
      const s = state.usage.sort;
      state.usage.sort = { col, dir: s.col === col && s.dir === 'desc' ? 'asc' : 'desc' };
      Persist.schedule(); renderUsageTab();
    }
    function usageRows() {
      ensureIndex();
      const O = ordOfWeekKey(state.viewWeek) || 999999;
      const teams = state.usage.scope === 'slate' && state.slate.games.length ? slateTeams() : TEAM_ABBRS;
      const rows = [];
      teams.forEach(abbr => {
        const g = gameForTeam(abbr);
        let roles = null;
        if (g) { try { roles = liveCtxFor(g).teams[abbr]?.roles || null; } catch (e) { roles = null; } }
        const ids = new Set();
        teamGamesBefore(abbr, O, 6).forEach(tg => tg.sides[abbr].lines.forEach(Ln => ids.add(Ln.id)));
        ids.forEach(id => {
          const P = playerAt(id, O);
          if (!P || P.team !== abbr) return;
          const pos = posOf(id);
          if (!['QB', 'RB', 'WR', 'TE'].includes(pos)) return;
          if ((P.szn.tgt || 0) < 0.03 && (P.szn.car || 0) < 0.05 && pos !== 'QB') return;
          if (pos === 'QB' && P.share.att < 0.3) return;
          const role = roles?.find(r => r.id === id) || null;
          const apps3 = P.apps.slice(0, 3);
          const opp3 = apps3.length ? apps3.reduce((s, a) => s + a.L.tgt + a.L.car, 0) / apps3.length : 0;
          const e = P.eff;
          rows.push({ id, name: playerName(id), team: abbr, pos, n: P.nSeason, gold: goldFor(P),
            tgtL3: P.l3.tgt, tgtSzn: P.szn.tgt, tgtDelta: isNum(P.l3.tgt) && isNum(P.szn.tgt) ? P.l3.tgt - P.szn.tgt : null,
            carL3: P.l3.car, carSzn: P.szn.car, carDelta: isNum(P.l3.car) && isNum(P.szn.car) ? P.l3.car - P.szn.car : null,
            projTgt: role ? role.share.tgt : null, projCar: role ? role.share.car : null, opp3,
            oppDelta: (isNum(P.l3.tgt) && isNum(P.szn.tgt) ? P.l3.tgt - P.szn.tgt : 0) + (isNum(P.l3.car) && isNum(P.szn.car) ? (P.l3.car - P.szn.car) * 0.6 : 0),
            ypt: e.tgt > 3 ? e.reYd / e.tgt : null, ypc: e.car > 3 ? e.rYd / e.car : null, cr: e.tgt > 3 ? e.rec / e.tgt : null,
            status: role ? role.status : designation(id, abbr), adj: role ? role.adj : [] });
        });
      });
      return rows;
    }
    function renderUsageTab() {
      const head = document.getElementById('usage-head'), body = document.getElementById('usage-body');
      if (!head || !body) return;
      ['slate', 'all'].forEach(s => { const b = document.getElementById(`uscope-${s}`); if (b) b.className = state.usage.scope === s ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-500 text-[#07090F] transition' : 'px-2.5 py-1 rounded-lg text-[11px] font-semibold text-gray-400 hover:text-white transition'; });
      const tsel = document.getElementById('usage-team');
      if (tsel && tsel.options.length < 2) tsel.innerHTML = `<option value="ALL">All teams</option>` + TEAM_ABBRS.map(a => `<option value="${a}">${a} — ${escapeHtml(TEAM[a].nick)}</option>`).join('');
      if (tsel) tsel.value = state.usage.team;
      const psel = document.getElementById('usage-pos'); if (psel) psel.value = state.usage.pos;
      const srch = document.getElementById('usage-search'); if (srch && document.activeElement !== srch) srch.value = state.usage.search || '';
      if (!DATA.games.length) { head.innerHTML = ''; body.innerHTML = `<tr><td class="p-4 text-xs text-gray-500">Season box scores are still loading…</td></tr>`; return; }
      const cols = [['name', 'Player'], ['team', 'Tm'], ['pos', 'Pos'], ['n', 'G'], ['tgtL3', 'TGT% L3'], ['tgtSzn', 'TGT% Szn'], ['tgtDelta', 'Δ'], ['carL3', 'CAR% L3'], ['carSzn', 'CAR% Szn'], ['carDelta', 'Δ'], ['projTgt', 'Proj TGT%'], ['projCar', 'Proj CAR%'], ['opp3', 'Opp/G L3'], ['ypt', 'YPT'], ['ypc', 'YPC'], ['status', 'Status']];
      const s = state.usage.sort;
      head.innerHTML = `<tr>${cols.map(([k, l]) => `<th class="px-2 py-2 font-semibold whitespace-nowrap cursor-pointer hover:text-white" onclick="sortUsage('${k}')">${l}${s.col === k ? (s.dir === 'desc' ? ' ▾' : ' ▴') : ''}</th>`).join('')}</tr>`;
      const q = normalizeStr(state.usage.search || '');
      let rows = usageRows().filter(r => (state.usage.pos === 'ALL' || r.pos === state.usage.pos) && (state.usage.team === 'ALL' || r.team === state.usage.team) && (!q || normalizeStr(r.name).includes(q)));
      const dir = s.dir === 'asc' ? 1 : -1;
      rows.sort((a, b) => {
        const x = a[s.col], y = b[s.col];
        if (typeof x === 'string' || typeof y === 'string') return dir * String(x ?? '').localeCompare(String(y ?? ''));
        return dir * ((isNum(x) ? x : -9) - (isNum(y) ? y : -9));
      });
      const pc = (v) => (isNum(v) ? (v * 100).toFixed(1) : '—');
      const dl = (v) => (isNum(v) ? `<span class="${v >= 0.03 ? 'text-emerald-400' : v <= -0.03 ? 'text-rose-400' : 'text-gray-500'}">${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}</span>` : '—');
      body.innerHTML = rows.slice(0, 400).map(r => `<tr class="hover:bg-[#0D1320]">
        <td class="px-2 py-1.5 whitespace-nowrap font-semibold text-white">${goldNameHtml(r.name, r.gold)}</td><td class="px-2 py-1.5 font-mono text-gray-400">${r.team}</td><td class="px-2 py-1.5 font-mono text-gray-400">${r.pos}</td><td class="px-2 py-1.5 font-mono">${r.n}</td>
        <td class="px-2 py-1.5 font-mono">${pc(r.tgtL3)}</td><td class="px-2 py-1.5 font-mono text-gray-400">${pc(r.tgtSzn)}</td><td class="px-2 py-1.5 font-mono">${dl(r.tgtDelta)}</td>
        <td class="px-2 py-1.5 font-mono">${pc(r.carL3)}</td><td class="px-2 py-1.5 font-mono text-gray-400">${pc(r.carSzn)}</td><td class="px-2 py-1.5 font-mono">${dl(r.carDelta)}</td>
        <td class="px-2 py-1.5 font-mono ${r.adj.length ? 'text-cyan-300' : ''}" title="${escapeHtml(r.adj.map(a => `${a.name} ${a.out ? 'out' : 'back'}`).join(', '))}">${pc(r.projTgt)}</td><td class="px-2 py-1.5 font-mono ${r.adj.length ? 'text-cyan-300' : ''}">${pc(r.projCar)}</td>
        <td class="px-2 py-1.5 font-mono">${r.opp3.toFixed(1)}</td><td class="px-2 py-1.5 font-mono">${fmtNum(r.ypt, 1)}</td><td class="px-2 py-1.5 font-mono">${fmtNum(r.ypc, 1)}</td><td class="px-2 py-1.5">${statusChip(r.status) || '<span class="text-[10px] text-gray-600">active</span>'}</td>
      </tr>`).join('') || `<tr><td colspan="16" class="p-4 text-xs text-gray-500">No players match.</td></tr>`;
    }

    // ---------------------------------------------------------------- vacancy redistributor
    function setVacancyTeam(t) { state.vacancy = { team: t, out: [] }; renderVacancy(); }
    function resetVacancy() { state.vacancy.out = []; renderVacancy(); }
    function toggleVacancyOut(id) {
      const o = state.vacancy.out;
      const i = o.indexOf(id);
      if (i >= 0) o.splice(i, 1); else o.push(id);
      renderVacancy();
    }
    function vacancyCtx(abbr, outIds) {
      const g = gameForTeam(abbr) || { eventId: `vac_${abbr}`, home: abbr, away: 'AVG', spreadHome: null, total: null, indoor: null, weather: null, kickoff: '', weekKey: state.viewWeek };
      const O = ordOfWeekKey(g.weekKey || state.viewWeek);
      const qb = {};
      const d = ROSTERS.depth[abbr];
      const first = d?.qb?.find(id => !isOutStatus(designation(id, abbr)) && !outIds.includes(id));
      if (first) qb[abbr] = first;
      return gameCtx(g, O, { mode: 'live', avail: (id, team) => (outIds.includes(id) ? 'Out' : liveStatus(id, team, O)), qb, tag: `vac|${outIds.join(',')}|${ROSTERS.at}|${ROSTERS.depthAt}` });
    }
    function renderVacancy() {
      const sel = document.getElementById('vac-team'), body = document.getElementById('vacancy-body');
      if (!sel || !body) return;
      const teams = state.slate.games.length ? [...slateTeams(), ...TEAM_ABBRS.filter(a => !slateTeams().includes(a))] : TEAM_ABBRS;
      if (!state.vacancy.team || !TEAM[state.vacancy.team]) state.vacancy.team = teams[0];
      sel.innerHTML = teams.map(a => `<option value="${a}">${a} — ${escapeHtml(TEAM[a].name)}${gameForTeam(a) ? '' : ' (no game this week)'}</option>`).join('');
      sel.value = state.vacancy.team;
      if (!DATA.games.length) { body.innerHTML = '<div class="text-xs text-gray-500">Season box scores are still loading…</div>'; return; }
      const abbr = state.vacancy.team;
      const base = vacancyCtx(abbr, []).teams[abbr];
      const now = vacancyCtx(abbr, state.vacancy.out).teams[abbr];
      const roles = (base.roles || []).filter(r => r.pos !== 'K' && (r.base.tgt >= 0.02 || r.base.car >= 0.03 || (r.pos === 'QB' && r.base.att > 0.3)));
      roles.sort((a, b) => (b.base.tgt + b.base.car) - (a.base.tgt + a.base.car));
      const rows = roles.map(r => {
        const n = now.roles.find(x => x.id === r.id);
        const userOut = state.vacancy.out.includes(r.id);
        const dT = n ? n.share.tgt - r.share.tgt : 0, dC = n ? n.share.car - r.share.car : 0;
        const chg = (d, tot) => (Math.abs(d) >= 0.002 ? `<span class="${d > 0 ? 'text-emerald-400' : 'text-rose-400'}">${d > 0 ? '+' : ''}${(d * tot).toFixed(1)}</span>` : '<span class="text-gray-600">—</span>');
        return `<tr class="hover:bg-[#0D1320]">
          <td class="px-2 py-1.5"><button onclick="toggleVacancyOut('${r.id}')" class="px-2 py-0.5 rounded-lg text-[10px] font-bold border ${userOut ? 'bg-rose-500/20 border-rose-500/40 text-rose-300' : r.out ? 'bg-gray-800 border-gray-700 text-gray-400' : 'bg-[#07090F] border-[#1B253A] text-gray-300 hover:border-rose-500/40'}">${userOut ? 'OUT ✓' : r.out ? r.status : 'Mark out'}</button></td>
          <td class="px-2 py-1.5 font-semibold text-white whitespace-nowrap">${escapeHtml(playerName(r.id))} <span class="font-mono text-[10px] text-gray-500">${r.pos}</span></td>
          <td class="px-2 py-1.5 font-mono">${(r.share.tgt * 100).toFixed(1)}% → ${n ? (n.share.tgt * 100).toFixed(1) : '0.0'}%</td><td class="px-2 py-1.5 font-mono">${chg(dT, now.tgt)} tgt</td>
          <td class="px-2 py-1.5 font-mono">${(r.share.car * 100).toFixed(1)}% → ${n ? (n.share.car * 100).toFixed(1) : '0.0'}%</td><td class="px-2 py-1.5 font-mono">${chg(dC, now.car)} car</td>
        </tr>`;
      }).join('');
      body.innerHTML = `<div class="text-[11px] font-mono text-gray-500 mb-2">${abbr}: ${now.tgt.toFixed(1)} projected targets · ${now.car.toFixed(1)} carries this week${now.qbChange ? ` · QB: ${escapeHtml(playerName(now.qb))}` : ''}. Shares already account for ESPN's injury report; toggles add your own scenario.</div>
        <div class="overflow-x-auto rounded-xl border border-[#1B253A]"><table class="w-full text-left text-xs tabular-nums"><thead class="bg-[#07090F] text-[10px] uppercase tracking-wider text-gray-500"><tr><th class="px-2 py-2"></th><th class="px-2 py-2">Player</th><th class="px-2 py-2">Target share</th><th class="px-2 py-2">Δ targets</th><th class="px-2 py-2">Carry share</th><th class="px-2 py-2">Δ carries</th></tr></thead><tbody class="divide-y divide-[#1B253A]/60">${rows}</tbody></table></div>`;
    }

    // ---------------------------------------------------------------- defensive matrix: see 75_matrix.js (v2.1)

    // =========================================================================
    // 11. UI — ORDER SLIP & PAPER TRACKING, PARLAY LAB, ALT LADDER, WEEKLY LADDER
    // =========================================================================
    function slipLegFromProp(p) {
      return { propId: p.id, athleteId: p.athleteId, player: p.player, pos: p.pos, team: p.team, opp: p.opp, eventId: p.eventId, weekKey: p.weekKey, kickoff: p.kickoff, market: p.market, side: p.side, line: p.line, mult: p.mult || null };
    }
    function toggleSlipProp(propId) {
      const idx = state.slip.findIndex(s => s.propId === propId);
      if (idx >= 0) state.slip.splice(idx, 1);
      else { const p = state.props.find(x => x.id === propId); if (p) state.slip.push(slipLegFromProp(p)); }
      uiRefresh('slip'); uiRefresh('board');
    }
    function updateSlipLeg(i, field, val) {
      const l = state.slip[i];
      if (!l) return;
      if (field === 'mult') l.mult = parsePrice(val);
      else if (field === 'line') l.line = parseFloat(val) || 0;
      else l[field] = val;
      const p = state.props.find(x => x.id === l.propId);
      if (p && field === 'mult') { p.mult = l.mult; Persist.schedule(); uiRefresh('board'); }
      updateSlipMath(); renderSlipAudit();
    }
    function removeSlipLeg(i) { state.slip.splice(i, 1); uiRefresh('slip'); uiRefresh('board'); }
    function clearSlip() { state.slip = []; uiRefresh('slip'); uiRefresh('board'); }
    function addStake(v) { const el = document.getElementById('slip-stake'); el.value = (parseFloat(el.value) || 0) + v; updateSlipMath(); }
    function legEval(l) { return evaluateProp({ ...l, id: l.propId || `leg_${l.athleteId}_${l.market}` }); }
    function computeSlipEvaluation() {
      const rows = state.slip.map(l => ({ l, ev: legEval(l) }));
      const priced = rows.length > 0 && rows.every(r => +r.l.mult > 1);
      const modeled = rows.length > 0 && rows.every(r => r.ev && isNum(r.ev.hitProb));
      const sim = priced && modeled ? simulateParlay(rows.map(r => ({ win: r.ev.hitProb, push: r.ev.pushProb || 0, mult: +r.l.mult, side: r.l.side, player: r.l.player, athleteId: r.l.athleteId, team: r.l.team, opp: r.l.opp, eventId: r.l.eventId, weekKey: r.l.weekKey, market: r.l.market, line: r.l.line }))) : null;
      const totalMult = rows.reduce((a, r) => a * (+r.l.mult > 1 ? +r.l.mult : 1), 1);
      return { rows, sim, priced, modeled, totalMult };
    }
    function updateSlipMath() {
      const stake = Math.max(0, parseFloat(document.getElementById('slip-stake')?.value) || 0);
      const set = (id, txt, cls) => { const el = document.getElementById(id); if (!el) return; el.textContent = txt; if (cls) el.className = cls; };
      const note = document.getElementById('slip-corr-note');
      if (!state.slip.length) {
        set('slip-mult', '0.00x'); set('slip-payout', '$0.00'); set('slip-imp-prob', '0.0%'); set('slip-mod-prob', '—'); set('slip-ev', '—', 'text-[11px] font-mono font-bold text-gray-400');
        if (note) note.textContent = '';
        return;
      }
      const { sim, priced, totalMult } = computeSlipEvaluation();
      set('slip-mult', `${totalMult.toFixed(2)}x`);
      set('slip-payout', `$${(stake * totalMult).toFixed(2)}`);
      set('slip-imp-prob', priced ? `${(100 / totalMult).toFixed(1)}%` : '—');
      if (!sim) {
        set('slip-mod-prob', '—'); set('slip-ev', '—', 'text-[11px] font-mono font-bold text-gray-400');
        if (note) note.textContent = priced ? 'Waiting for model data on every leg…' : 'Enter your book price on every leg to compute EV.';
        return;
      }
      const ev = (sim.expectedReturn - 1) * 100;
      set('slip-mod-prob', `${(sim.pAllWin * 100).toFixed(1)}%`);
      set('slip-ev', `${ev >= 0 ? '+' : ''}${ev.toFixed(1)}%`, `text-[11px] font-mono font-bold ${ev >= 0 ? 'text-emerald-400' : 'text-rose-400'}`);
      if (note) note.textContent = sim.correlated
        ? `Same-game legs detected: correlation-adjusted win ${(sim.pAllWin * 100).toFixed(1)}% vs ${(sim.indepWin * 100).toFixed(1)}% if independent (${sim.draws.toLocaleString()} simulations).`
        : 'Legs are in different games — treated as independent.';
    }
    function renderSlip() {
      const n = state.slip.length;
      const sc = document.getElementById('slip-count'), mc = document.getElementById('mobile-slip-count');
      if (sc) sc.textContent = n; if (mc) mc.textContent = n;
      const box = document.getElementById('slip-legs-list');
      if (!box) return;
      if (!n) box.innerHTML = `<div class="bg-[#07090F] border border-dashed border-[#1B253A] rounded-xl p-5 text-center text-xs text-gray-500">Order Slip is empty. Add props from the board, a projection sheet, a deep-dive or the Parlay Lab.</div>`;
      else box.innerHTML = state.slip.map((l, i) => `
        <div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-2.5 space-y-2 tabular-nums">
          <div class="flex items-center justify-between gap-2">
            <div class="text-xs font-bold text-white truncate">${escapeHtml(l.player)} <span class="text-[10px] font-mono text-gray-400">${escapeHtml(l.team)} vs ${escapeHtml(l.opp)}</span></div>
            <button onclick="removeSlipLeg(${i})" class="text-gray-500 hover:text-rose-400 text-sm">&times;</button>
          </div>
          <div class="grid grid-cols-12 gap-1.5">
            <select onchange="updateSlipLeg(${i}, 'side', this.value)" class="col-span-3 bg-[#0D1320] border border-[#1B253A] rounded-lg px-1 py-1 text-[11px] text-gray-200"><option ${l.side === 'Over' ? 'selected' : ''}>Over</option><option ${l.side === 'Under' ? 'selected' : ''}>Under</option></select>
            <input type="number" step="0.5" value="${l.line}" oninput="updateSlipLeg(${i}, 'line', this.value)" class="col-span-3 bg-[#0D1320] border border-[#1B253A] rounded-lg px-1.5 py-1 text-[11px] font-mono text-cyan-300" />
            <div class="col-span-3 bg-[#0D1320] border border-[#1B253A] rounded-lg flex items-center justify-center text-[10px] font-mono text-gray-400 truncate px-1">${escapeHtml(marketLabel(l.market))}</div>
            <input type="text" inputmode="decimal" value="${l.mult ? (+l.mult).toFixed(2) : ''}" placeholder="price" onchange="updateSlipLeg(${i}, 'mult', this.value)" class="col-span-3 bg-[#0D1320] border ${+l.mult > 1 ? 'border-[#1B253A]' : 'border-amber-500/60'} rounded-lg px-1.5 py-1 text-[11px] font-mono text-white" title="Multiplier (1.87) or American odds (-115)" />
          </div>
        </div>`).join('');
      updateSlipMath();
      renderSlipAudit();
    }
    function renderSlipAudit() {
      const el = document.getElementById('slip-audit-rows'), badge = document.getElementById('slip-status-badge');
      if (!el) return;
      if (!state.slip.length) { el.innerHTML = ''; if (badge) { badge.textContent = 'EMPTY'; badge.className = 'text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-gray-800 text-gray-400'; } return; }
      let reds = 0;
      el.innerHTML = state.slip.map(l => {
        const ev = legEval(l);
        const live = gameLineFor(l.eventId, l.athleteId);
        const liveTxt = live && live.state === 'in' && live.line ? ` · <span class="text-rose-300">LIVE ${computeMarketStat(live.line, l.market)} (${escapeHtml(live.clock || '')})</span>` : live && live.state === 'post' ? ` · <span class="text-gray-300">final ${live.line ? computeMarketStat(live.line, l.market) : 'DNP'}</span>` : '';
        const r = ev.flags.filter(f => f.sev === 'red');
        reds += r.length;
        return `<div class="flex items-start justify-between gap-2"><span class="text-[11px] text-gray-300">${escapeHtml(l.player.split(' ').slice(-1)[0])} ${escapeHtml(fmtLine(l.side, l.line, l.market))}${liveTxt}</span>
          <span class="text-[10px] font-mono ${ev.grade === 'FLAG' || r.length ? 'text-rose-300' : 'text-emerald-300'} shrink-0">${ev.grade} · ${fmtPct(ev.hitProb, 0)}${r.length ? ` · ${escapeHtml(r[0].label)}` : ''}</span></div>`;
      }).join('');
      if (badge) {
        badge.textContent = reds ? `${reds} RED FLAG${reds > 1 ? 'S' : ''}` : 'CLEAN';
        badge.className = `text-[9px] font-mono font-bold px-2 py-0.5 rounded ${reds ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/15 text-emerald-300'}`;
      }
    }
    function trackPaperSlip() {
      if (!state.slip.length) { showToast('Add legs to the slip first.'); return; }
      const { rows, sim, priced, totalMult } = computeSlipEvaluation();
      if (!priced) { showToast('Enter your book price on every leg first.'); return; }
      const stake = Math.max(0.01, parseFloat(document.getElementById('slip-stake').value) || 0);
      const slip = {
        id: uid('slip'), createdAt: new Date().toISOString(), stake, tag: document.getElementById('slip-tag').value, book: document.getElementById('slip-book').value, note: document.getElementById('slip-note').value || '',
        totalMult: +totalMult.toFixed(3), modelAll: sim ? +sim.pAllWin.toFixed(4) : null, status: 'Pending',
        legs: rows.map(({ l, ev }) => ({ ...l, mult: +l.mult, modelProb: isNum(ev.hitProb) ? +ev.hitProb.toFixed(4) : null, pushProb: +(ev.pushProb || 0).toFixed(4), grade: ev.grade, proj: ev.proj, status: 'Pending', actual: null }))
      };
      state.trackedSlips.unshift(slip);
      ledgerSafe(() => ledgerDecideNflSlip(slip, rows));   // forward ledger: one frozen decision per leg
      settleEverything();
      Persist.schedule();
      document.getElementById('slip-note').value = '';
      showToast(`Tracked a ${slip.legs.length}-leg paper slip ($${stake.toFixed(2)} at ${totalMult.toFixed(2)}x).`, () => { switchTab('history'); setHistSub('paper'); });
      uiRefresh('all');
    }

    // ---------------------------------------------------------------- parlay lab
    function renderParlays() {
      const grid = document.getElementById('parlays-grid');
      if (grid) {
        const pool = boardEvals().filter(ev => ['A', 'A+', 'A++'].includes(ev.grade) && isNum(ev.evPct) && isNum(ev.hitProb) && gameStateFor(ev) === 'pre');
        const pickDistinct = (arr) => { const used = new Set(), out = []; for (const e of arr) { const k = String(e.eventId); if (used.has(k)) continue; used.add(k); out.push(e); if (out.length === 3) break; } return out; };
        const builds = [
          { title: 'Build 1: Volume Floors', sub: 'Highest insulation among volume props (receptions, attempts, carries), one leg per game', legs: pickDistinct(pool.filter(p => ['rec', 'rush_att', 'pass_att', 'pass_cmp'].includes(p.market)).sort((a, b) => b.insul - a.insul)), tag: 'Volume Floor', badge: 'FLOOR' },
          { title: 'Build 2: Role Surges', sub: '★ Gold Motor players (share of targets / carries surging), best EV', legs: pickDistinct(pool.filter(p => p.gold).sort((a, b) => b.evPct - a.evPct)), tag: 'Role Surge', badge: 'ROLE' },
          { title: 'Build 3: Peak EV Trio', sub: 'Highest single-leg EV at your book prices', legs: pickDistinct([...pool].sort((a, b) => b.evPct - a.evPct)), tag: 'Ironclad Core', badge: 'MAX EV' }
        ];
        grid.innerHTML = builds.map(b => {
          if (b.legs.length < 3) return `<div class="panel-glass rounded-2xl p-4 flex flex-col gap-2"><span class="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-gray-800 text-gray-400 w-fit">${b.badge}</span><h3 class="text-sm font-bold text-white">${b.title}</h3><p class="text-[11px] text-gray-400">${b.sub}</p><p class="text-xs text-gray-500 pt-2">Needs 3 qualifying props from different games (grade A or better with your price entered). Currently ${b.legs.length}. Type your book's price on board cards to unlock.</p></div>`;
          const mult = b.legs.reduce((a, l) => a * l.mult, 1);
          const sim = simulateParlay(b.legs.map(l => ({ win: l.hitProb, push: l.pushProb || 0, mult: l.mult, side: l.side, player: l.player, athleteId: l.athleteId, team: l.team, opp: l.opp, eventId: l.eventId, market: l.market, line: l.line })));
          const ev = (sim.expectedReturn - 1) * 100;
          return `<div class="panel-glass rounded-2xl p-4 flex flex-col justify-between gap-3 tabular-nums"><div>
              <div class="flex items-center justify-between gap-2"><span class="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">${b.badge}</span><span class="text-sm font-mono font-extrabold text-cyan-400">${mult.toFixed(2)}x</span></div>
              <h3 class="text-sm font-bold text-white mt-2">${b.title}</h3><p class="text-[11px] text-gray-400">${b.sub}</p>
              <div class="mt-3 space-y-2">${b.legs.map(l => `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-2 flex items-center justify-between"><div><div class="text-xs font-bold text-white">${goldNameHtml(l.player, l.gold)} <span class="text-[10px] font-mono text-gray-500">${l.team}</span></div><div class="text-[11px] font-mono text-cyan-400">${escapeHtml(fmtLine(l.side, l.line, l.market))}</div></div><div class="text-right font-mono text-[11px]"><div class="text-emerald-400 font-bold">${(l.hitProb * 100).toFixed(0)}% win</div><div class="text-gray-400">${l.mult.toFixed(2)}x</div></div></div>`).join('')}</div></div>
            <div class="pt-2 border-t border-[#1B253A] space-y-2"><div class="flex justify-between text-[11px] font-mono"><span class="text-gray-400">Model win: <strong class="text-white">${(sim.pAllWin * 100).toFixed(1)}%</strong></span><span class="${ev >= 0 ? 'text-emerald-400' : 'text-rose-400'} font-bold">${ev >= 0 ? '+' : ''}${ev.toFixed(1)}% EV</span></div>
              <button onclick='loadParlayToSlip(${JSON.stringify(b.legs.map(l => l.id))}, "${b.tag}")' class="w-full py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-[#07090F] text-xs font-extrabold transition">Load into Order Slip</button></div></div>`;
        }).join('');
      }
      const sel = document.getElementById('ladder-prop-select');
      if (sel) {
        const prev = sel.value;
        const scope = boardProps();
        sel.innerHTML = scope.length ? scope.map(p => `<option value="${p.id}">${escapeHtml(p.player)} — ${escapeHtml(fmtLine(p.side, p.line, p.market))}</option>`).join('') : '<option value="">No props on the board yet</option>';
        if (prev && scope.some(p => p.id === prev)) sel.value = prev;
        renderStandaloneLadder();
      }
    }
    function loadParlayToSlip(ids, tag) {
      state.slip = ids.map(id => state.props.find(x => x.id === id)).filter(Boolean).map(slipLegFromProp);
      if (tag) { const t = document.getElementById('slip-tag'); if (t) t.value = tag; }
      uiRefresh('slip'); uiRefresh('board');
      showToast('Loaded the 3-leg parlay into the Order Slip.');
    }
    function renderStandaloneLadder() {
      const grid = document.getElementById('standalone-ladder-grid');
      const id = document.getElementById('ladder-prop-select')?.value;
      const p = state.props.find(x => x.id === id);
      if (!grid) return;
      if (!p) { grid.innerHTML = '<div class="col-span-full text-xs text-gray-500">Add a prop to the board to see its alt ladder.</div>'; return; }
      const ev = evaluateProp(p);
      if (!ev.dist) { grid.innerHTML = `<div class="col-span-full text-xs text-gray-500">${escapeHtml(ev.flags[0]?.label || 'No model data.')}</div>`; return; }
      grid.innerHTML = altRungs(ev).map(L => {
        const o = lineOutcomeProbs(ev.dist, L, ev.side);
        const evAt = ev.mult ? expectedValue(o.win, o.push, ev.mult) * 100 : null;
        return `<button onclick="dd.prop={...state.props.find(x=>x.id==='${p.id}'), line:${L}}; renderDeepDive(); showModal('deepdive-modal')" class="text-left bg-[#07090F] border ${Math.abs(L - ev.line) < 1e-9 ? 'border-cyan-500/60' : 'border-[#1B253A] hover:border-cyan-500/40'} rounded-xl p-2.5 space-y-0.5 transition">
          <div class="text-xs font-mono font-bold text-white">${ev.side === 'Under' ? 'u' : 'o'}${L}</div>
          <div class="text-[11px] font-mono text-emerald-400">${fmtPct(o.win, 1)} win${o.push > 0.001 ? ` · ${fmtPct(o.push, 0)} push` : ''}</div>
          <div class="text-[10px] font-mono text-gray-400">fair ${fmtMult(fairMultiplier(o.win, o.push))} (${fmtAmerican(fairMultiplier(o.win, o.push))})</div>
          ${isNum(evAt) ? `<div class="text-[10px] font-mono ${evAt >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${fmtSigned(evAt, 1, '% EV')} @ ${ev.mult.toFixed(2)}x</div>` : ''}
        </button>`;
      }).join('');
    }

    // ---------------------------------------------------------------- weekly ladder
    function setLadderSetting(key, v) {
      const n = parseFloat(v);
      if (!isNum(n)) return;
      state.settings[key] = key === 'ladderMarginPct' ? clamp(n, 0, 25) : Math.max(1, n);
      Persist.schedule();
      if (key === 'ladderMarginPct') { try { runLiveLadder(state.currentWeek); } catch (e) { /* ignore */ } }
      renderLadderPanel();
    }
    function ladderLegHtml(l) {
      const st = l.status || 'Pending';
      const cls = st === 'Hit' ? 'text-emerald-400' : st === 'Miss' ? 'text-rose-400' : st === 'Void' ? 'text-gray-500' : 'text-gray-300';
      return `<div class="flex items-center justify-between gap-2 text-[11px]"><span class="text-gray-200 truncate">${escapeHtml(l.player)} <span class="font-mono text-gray-500">${escapeHtml(l.team)}</span> <span class="font-mono text-cyan-300">${l.rung}+ ${escapeHtml(marketLabel(l.market))}</span></span>
        <span class="font-mono shrink-0 ${cls}">${st === 'Pending' ? `${fmtPct(l.modelProb, 0)} · ~${l.est.toFixed(2)}x` : `${st}${isNum(l.actual) ? ` (${l.actual})` : ''}`}</span></div>`;
    }
    function copyLadder(id) {
      const l = state.ladders.find(x => x.id === id);
      if (!l) return;
      const txt = `${weekLabel(l.weekKey)} ladder ${l.slot} (~${l.estMult.toFixed(2)}x):\n` + l.legs.map(x => `${x.player} ${x.rung}+ ${MARKETS[x.market]?.label || x.market}`).join('\n');
      try { navigator.clipboard.writeText(txt); showToast('Copied the slip.'); } catch (e) { showToast('Copy failed — select the text manually.'); }
    }
    function renderLadderPanel() {
      const cards = document.getElementById('ladder-cards'), rec = document.getElementById('ladder-record'), meta = document.getElementById('ladder-meta');
      if (!cards || !rec) return;
      const stakeIn = document.getElementById('ladder-stake'), marginIn = document.getElementById('ladder-margin');
      if (stakeIn && document.activeElement !== stakeIn) stakeIn.value = state.settings.ladderStake;
      if (marginIn && document.activeElement !== marginIn) marginIn.value = state.settings.ladderMarginPct;
      const wk = state.viewWeek;
      const these = ['A', 'B'].map(s => state.ladders.find(l => l.weekKey === wk && l.slot === s));
      if (meta) meta.textContent = `${weekLabel(wk)}${these.some(Boolean) ? ` · ${these[0]?.source === 'rebuilt' ? 'rebuilt' : 'live'}` : ''}${ladderUi.nOptions && wk === state.currentWeek ? ` · ${ladderUi.nOptions} qualifying legs` : ''}`;
      cards.innerHTML = these.map((l, i) => {
        const slot = i ? 'B' : 'A';
        if (!l) return `<div class="bg-[#07090F] border border-dashed border-[#1B253A] rounded-xl p-4 text-xs text-gray-500">Ladder ${slot}: ${wk === state.currentWeek ? (cand.building || sync.running ? 'building…' : 'not enough qualifying legs this week (needs 75–93% legs with a clean history).') : ordOfWeekKey(wk) < ordOfWeekKey(state.currentWeek) ? 'replayed with Prop History (Tab 5) — not built yet.' : 'built when this week becomes the current week.'}</div>`;
        const st = ladderStatus(l);
        const badge = st === 'Hit' ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : st === 'Miss' ? 'bg-rose-500/15 text-rose-300 border-rose-500/30' : 'bg-amber-500/15 text-amber-300 border-amber-500/30';
        return `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 space-y-2">
          <div class="flex items-center justify-between gap-2"><span class="text-xs font-bold text-white">Ladder ${slot} <span class="text-[10px] font-normal text-gray-500">${slot === 'A' ? 'safest' : 'next safest, other players'}</span></span><span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${badge}">${st === 'Pending' ? (ladderLocked(l) ? 'LOCKED' : 'OPEN') : st.toUpperCase()}</span></div>
          <div class="space-y-1">${l.legs.map(ladderLegHtml).join('')}</div>
          <div class="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-[#1B253A]"><span class="text-gray-400">~${l.estMult.toFixed(2)}x est · all hit ${fmtPct(l.modelAll, 1)}</span><button onclick="copyLadder('${l.id}')" class="text-cyan-300 hover:underline">Copy slip</button></div>
          ${l.lockAt && st === 'Pending' ? `<div class="text-[10px] text-gray-500">Locks at ${escapeHtml(formatKickoff(l.lockAt))} (first leg's kickoff).</div>` : ''}
        </div>`;
      }).join('');
      const start = Math.max(1, +state.settings.ladderStake || 10);
      const rows = ['A', 'B'].map(slot => {
        const entries = state.ladders.filter(l => l.slot === slot);
        const pr = ladderProgress(entries, start);
        const decided = pr.hits + pr.misses;
        const exp = entries.filter(e => ['Hit', 'Miss'].includes(ladderStatus(e))).reduce((s, e) => s + (e.modelAll || 0), 0);
        const strip = pr.steps.map(s => `<span title="${escapeHtml(weekLabel(s.weekKey))}: ${s.st}${isNum(s.won) && s.won > 0 ? ` $${s.won.toFixed(2)}` : ''}" class="inline-block w-4 text-center font-mono text-[10px] ${s.st === 'Hit' ? 'text-emerald-400' : s.st === 'Miss' ? 'text-rose-400' : 'text-gray-500'}">${s.st === 'Hit' ? '✓' : s.st === 'Miss' ? '✗' : '·'}</span>`).join('');
        return `<tr><td class="px-2 py-1.5 font-bold text-white">${slot}</td><td class="px-2 py-1.5 font-mono">${pr.hits}-${pr.misses}</td><td class="px-2 py-1.5 font-mono text-gray-400">${decided ? fmtPct(exp / decided, 0) : '—'}</td><td class="px-2 py-1.5 font-mono">${pr.rung} (best ${pr.best})</td><td class="px-2 py-1.5 font-mono ${pr.bank >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${pr.bank >= 0 ? '+' : '-'}$${Math.abs(pr.bank).toFixed(2)}</td><td class="px-2 py-1.5 font-mono">$${pr.stake.toFixed(2)}</td><td class="px-2 py-1.5 whitespace-nowrap">${strip}</td></tr>`;
      }).join('');
      rec.innerHTML = `<div class="overflow-x-auto rounded-xl border border-[#1B253A]"><table class="w-full text-left text-xs tabular-nums"><thead class="bg-[#07090F] text-[10px] uppercase tracking-wider text-gray-500"><tr><th class="px-2 py-2">Slip</th><th class="px-2 py-2">Record</th><th class="px-2 py-2">Model said</th><th class="px-2 py-2">Rung now</th><th class="px-2 py-2">Paper result</th><th class="px-2 py-2">Next stake</th><th class="px-2 py-2">Weeks</th></tr></thead><tbody class="divide-y divide-[#1B253A]/60">${rows}</tbody></table></div>
        <p class="text-[10px] text-gray-500 mt-1">Paper result starts from $${start.toFixed(0)} and rolls every hit. A slip a fair book prices at 2x hits about half the time, so a long run is the weekly chance to the power of the number of weeks.</p>`;
    }

    // =========================================================================
    // 12. UI — TAB 5: MODEL REPORT CARD, A++ EVIDENCE, LEARNING, PROP HISTORY, PAPER SLIPS
    // =========================================================================
    const ph = { range: 'all', grade: 'ALL', market: 'ALL', result: 'ALL', source: 'ALL', rank: 'ALL', search: '', view: 'picks', limit: 150, sub: 'model', askFilter: null };
    function setHistSub(s) {
      ph.sub = s;
      document.getElementById('hist-model')?.classList.toggle('hidden', s !== 'model');
      document.getElementById('hist-paper')?.classList.toggle('hidden', s !== 'paper');
      ['model', 'paper'].forEach(k => { const b = document.getElementById(`hsub-${k}`); if (b) b.className = k === s ? 'flex-1 py-2 rounded-xl text-xs font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 transition' : 'flex-1 py-2 rounded-xl text-xs font-semibold text-gray-400 hover:text-white transition'; });
      renderHistoryTab();
    }
    function renderHistoryTab() {
      if (state.activeTab !== 'history') return;
      if (ph.sub === 'paper') { renderPaperSlips(); return; }
      renderReportCard(); renderA2Panel(); renderLearnPanel(); renderPropHistory();
    }
    function pickP(p) { return clamp((+p.modelProb || 0) / Math.max(1e-6, 1 - (+p.pushProb || 0)), 0, 1); }
    function recordOf(list) {
      const g = list.filter(graded);
      const hits = g.filter(p => p.status === 'Hit').length;
      const exp = g.reduce((s, p) => s + pickP(p), 0);
      const n = g.length;
      const se = n ? Math.sqrt(g.reduce((s, p) => s + pickP(p) * (1 - pickP(p)), 0)) / n : null;
      return { n, hits, miss: n - hits, rate: n ? hits / n : null, exp: n ? exp / n : null, diff: n ? (hits - exp) / n : null, se };
    }
    function recCells(r) {
      if (!r.n) return '<td class="px-2 py-1.5 text-gray-600" colspan="4">—</td>';
      const d = r.diff * 100, s2 = 2 * r.se * 100;
      return `<td class="px-2 py-1.5 font-mono">${r.hits}-${r.miss}</td><td class="px-2 py-1.5 font-mono text-white">${fmtPct(r.rate, 1)}</td><td class="px-2 py-1.5 font-mono text-gray-400">${fmtPct(r.exp, 1)}</td>
        <td class="px-2 py-1.5 font-mono ${Math.abs(d) <= s2 ? 'text-gray-300' : d > 0 ? 'text-emerald-400' : 'text-rose-400'}" title="±${s2.toFixed(1)} pts is within luck (2 standard errors)">${fmtSigned(d, 1)} pts</td>`;
    }
    function renderReportCard() {
      const el = document.getElementById('report-card');
      if (!el) return;
      const src = document.getElementById('rc-source')?.value || 'all';
      const picks = state.picks.filter(p => src === 'all' || p.source === src);
      const all = recordOf(picks);
      const pairs = picks.filter(graded).map(p => ({ p: pickP(p), y: p.status === 'Hit' ? 1 : 0 }));
      const brier = brierScore(pairs), ll = logLoss(pairs);
      const pending = picks.filter(p => p.status === 'Pending').length;
      const tile = (k, v, sub = '') => `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-2.5"><div class="text-[9px] uppercase tracking-wider text-gray-500">${k}</div><div class="text-sm font-mono font-bold text-white">${v}</div>${sub ? `<div class="text-[10px] font-mono text-gray-500">${sub}</div>` : ''}</div>`;
      const rows = [
        ['A++', picks.filter(p => p.grade === 'A++')], ['A+', picks.filter(p => p.grade === 'A+')], ['A', picks.filter(p => p.grade === 'A')],
        ['Auto ranks 1–15 (on the board)', picks.filter(p => +p.autoRank <= 15)], ['Auto ranks 16–30 (tracked only)', picks.filter(p => +p.autoRank > 15)],
        ['★ Gold Motor players', picks.filter(p => p.gold)], ['Learned correction on', picks.filter(p => p.learned)],
        ['Starting recipe A++ (same picks)', picks.filter(p => p.oldGrade === 'A++')], ['Evidence recipe A++ (same picks)', picks.filter(p => p.grade === 'A++' || p.stackedBy)]
      ];
      if (src === 'all') rows.push(['Live picks', picks.filter(p => p.source === 'live')], ['Rebuilt weeks', picks.filter(p => p.source === 'rebuilt')]);
      const byMarket = [...new Set(picks.map(p => p.market))].map(m => [marketLabel(m), picks.filter(p => p.market === m)]);
      const buckets = reliabilityBuckets(pairs);
      el.innerHTML = `
        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
          ${tile('Graded picks', `${all.n}`, `${pending} pending · target ${CALIBRATION_TARGET}`)}
          ${tile('Hit rate', fmtPct(all.rate, 1), `model said ${fmtPct(all.exp, 1)}`)}
          ${tile('Hit − model', all.n ? `${fmtSigned(all.diff * 100, 1)} pts` : '—', all.n ? `luck band ±${(2 * all.se * 100).toFixed(1)}` : '')}
          ${tile('Brier (lower = better)', fmtNum(brier, 3), 'coin flip = 0.250')}
          ${tile('Log loss', fmtNum(ll, 3), 'coin flip = 0.693')}
        </div>
        <div class="overflow-x-auto rounded-xl border border-[#1B253A]"><table class="w-full text-left text-xs tabular-nums"><thead class="bg-[#07090F] text-[10px] uppercase tracking-wider text-gray-500"><tr><th class="px-2 py-2">Group</th><th class="px-2 py-2">Record</th><th class="px-2 py-2">Hit %</th><th class="px-2 py-2">Model said</th><th class="px-2 py-2">vs model</th></tr></thead>
          <tbody class="divide-y divide-[#1B253A]/60">${rows.map(([k, list]) => `<tr><td class="px-2 py-1.5 text-gray-300">${escapeHtml(k)}</td>${recCells(recordOf(list))}</tr>`).join('')}</tbody></table></div>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div class="overflow-x-auto rounded-xl border border-[#1B253A]"><table class="w-full text-left text-xs tabular-nums"><thead class="bg-[#07090F] text-[10px] uppercase tracking-wider text-gray-500"><tr><th class="px-2 py-2">Market</th><th class="px-2 py-2">Record</th><th class="px-2 py-2">Hit %</th><th class="px-2 py-2">Model</th><th class="px-2 py-2">vs</th></tr></thead>
            <tbody class="divide-y divide-[#1B253A]/60">${byMarket.map(([k, list]) => `<tr><td class="px-2 py-1.5 text-gray-300">${escapeHtml(k)}</td>${recCells(recordOf(list))}</tr>`).join('') || '<tr><td class="p-3 text-gray-500" colspan="5">No graded picks yet.</td></tr>'}</tbody></table></div>
          <div class="overflow-x-auto rounded-xl border border-[#1B253A]"><table class="w-full text-left text-xs tabular-nums"><thead class="bg-[#07090F] text-[10px] uppercase tracking-wider text-gray-500"><tr><th class="px-2 py-2">Model said</th><th class="px-2 py-2">Picks</th><th class="px-2 py-2">Avg said</th><th class="px-2 py-2">Hit</th></tr></thead>
            <tbody class="divide-y divide-[#1B253A]/60">${buckets.filter(b => b.n).map(b => `<tr><td class="px-2 py-1.5 font-mono text-gray-300">${Math.round(b.lo * 100)}–${Math.min(100, Math.round(b.hi * 100))}%</td><td class="px-2 py-1.5 font-mono">${b.n}</td><td class="px-2 py-1.5 font-mono text-gray-400">${fmtPct(b.avgP, 1)}</td><td class="px-2 py-1.5 font-mono text-white">${fmtPct(b.hitRate, 1)}</td></tr>`).join('') || '<tr><td class="p-3 text-gray-500" colspan="4">Calibration fills in as picks are graded.</td></tr>'}</tbody></table></div>
        </div>
        <p class="text-[10px] text-gray-500">Model-line picks sit at the model's own typical line (median − 0.5), so the model gives most of them ~52–60%. A grade earns its keep only if its picks beat what the model said by more than the luck band.</p>`;
    }
    function renderA2Panel() {
      const el = document.getElementById('a2-panel');
      if (!el) return;
      const rec = gradeRecipeFor(ordOfWeekKey(state.currentWeek) || 0);
      const rows = rec.ev.map(e => `<tr>
        <td class="px-2 py-1.5 text-gray-200">${escapeHtml(e.label)}<div class="text-[10px] text-gray-500">${escapeHtml(e.strict)}</div></td>
        <td class="px-2 py-1.5 font-mono font-bold ${e.on ? 'text-emerald-400' : 'text-gray-500'}">${e.on ? 'IN' : 'OUT'}</td>
        <td class="px-2 py-1.5 font-mono">${e.nW ? `${fmtPct(e.rateW, 1)} <span class="text-gray-500">vs ${fmtPct(e.predW, 1)}</span>` : '—'}<div class="text-[10px] text-gray-500">${Math.round(e.nW)} props</div></td>
        <td class="px-2 py-1.5 font-mono">${e.nO ? `${fmtPct(e.rateO, 1)} <span class="text-gray-500">vs ${fmtPct(e.predO, 1)}</span>` : '—'}<div class="text-[10px] text-gray-500">${Math.round(e.nO)} props</div></td>
        <td class="px-2 py-1.5 font-mono">${isNum(e.z) ? e.z.toFixed(2) : '—'}</td><td class="px-2 py-1.5 text-gray-300">${escapeHtml(e.verdict)}</td></tr>`).join('');
      const tierRow = (name, arr) => `<tr><td class="px-2 py-1.5 text-gray-300">${name}</td>${GRADE_TIERS.map((t, i) => { const [n, h, p] = arr[i] || [0, 0, 0]; return `<td class="px-2 py-1.5 font-mono">${n ? `${fmtPct(h / n, 1)} <span class="text-gray-500">(${Math.round(n)}, model ${fmtPct(p / n, 1)})</span>` : '—'}</td>`; }).join('')}</tr>`;
      el.innerHTML = `<div class="overflow-x-auto rounded-xl border border-[#1B253A]"><table class="w-full text-left text-xs tabular-nums"><thead class="bg-[#07090F] text-[10px] uppercase tracking-wider text-gray-500"><tr><th class="px-2 py-2">Checklist item</th><th class="px-2 py-2">Recipe</th><th class="px-2 py-2">Props with it (hit vs model)</th><th class="px-2 py-2">Without it</th><th class="px-2 py-2">z</th><th class="px-2 py-2">Verdict</th></tr></thead><tbody class="divide-y divide-[#1B253A]/60">${rows}</tbody></table></div>
        <div class="overflow-x-auto rounded-xl border border-[#1B253A]"><table class="w-full text-left text-xs tabular-nums"><thead class="bg-[#07090F] text-[10px] uppercase tracking-wider text-gray-500"><tr><th class="px-2 py-2">Every clean prop scanned</th>${GRADE_TIERS.map(t => `<th class="px-2 py-2">${t}</th>`).join('')}</tr></thead><tbody class="divide-y divide-[#1B253A]/60">${tierRow('Starting recipe', rec.tiers.o)}${tierRow('Evidence recipe', rec.tiers.n)}</tbody></table></div>
        <p class="text-[10px] text-gray-500">Evidence from ${rec.nWeeks} replayed week${rec.nWeeks === 1 ? '' : 's'}${rec.through ? ` through ${escapeHtml(weekLabel(rec.through))}` : ''}. An item needs ${GRADE_AUDIT_MIN_N}+ props on each side; error bars are widened ×${GRADE_AUDIT_CLUSTER} because one player's markets move together.</p>`;
    }
    function renderLearnPanel() {
      const el = document.getElementById('learn-panel');
      if (!el) return;
      const rows = learningSummary(ordOfWeekKey(state.currentWeek) || 0).map(x => `<tr><td class="px-2 py-1.5 text-gray-300">${escapeHtml(marketLabel(x.market))}</td><td class="px-2 py-1.5 font-mono text-gray-400">${escapeHtml(x.tierLabel || 'all')}</td><td class="px-2 py-1.5 font-mono">${(x.n || 0).toLocaleString()}</td>
        <td class="px-2 py-1.5 font-mono">${x.status === 'collecting' ? '—' : `×${x.c.toFixed(3)}`}</td><td class="px-2 py-1.5 font-mono">${x.status === 'collecting' ? '—' : `×${x.s.toFixed(2)}`}</td>
        <td class="px-2 py-1.5 font-mono">${(x.pN || 0).toLocaleString()}</td><td class="px-2 py-1.5 font-mono font-bold ${x.status === 'active' ? 'text-emerald-400' : x.status === 'testing' ? 'text-amber-300' : 'text-gray-500'}">${state.settings.learning === false ? 'off' : x.status}</td></tr>`).join('');
      el.innerHTML = `<div class="overflow-x-auto rounded-xl border border-[#1B253A]"><table class="w-full text-left text-xs tabular-nums"><thead class="bg-[#07090F] text-[10px] uppercase tracking-wider text-gray-500"><tr><th class="px-2 py-2">Market</th><th class="px-2 py-2">Projection tier</th><th class="px-2 py-2">Player-games</th><th class="px-2 py-2">Bias</th><th class="px-2 py-2">Spread</th><th class="px-2 py-2">Tested unseen</th><th class="px-2 py-2">Status</th></tr></thead><tbody class="divide-y divide-[#1B253A]/60">${rows}</tbody></table></div>
        <p class="text-[10px] text-gray-500">Each market learns separately for low, middle and high projections, so a fix for fringe players never moves a WR1. Fits need ${LEARN_MIN_FIT}+ player-games per tier; a correction switches on after beating the raw model on ${LEARN_MIN_PROOF}+ player-games it hadn't seen. Bias and spread are shrunk toward "no change" and clamped (bias 0.85–1.15, spread 0.7–1.6).</p>`;
    }

    // ---------------------------------------------------------------- prop history
    function phSet(k, v) { ph[k] = v; ph.limit = 150; renderPropHistory(); }
    function phFiltered() {
      const weeks = [...new Set(state.picks.map(p => p.weekKey))].sort((a, b) => ordOfWeekKey(b) - ordOfWeekKey(a));
      const recent4 = new Set(weeks.slice(0, 4));
      const q = normalizeStr(ph.search);
      let list = state.picks.filter(p => {
        if (ph.range === 'last4' && !recent4.has(p.weekKey)) return false;
        if (ph.range.startsWith('wk:') && p.weekKey !== ph.range.slice(3)) return false;
        if (ph.grade !== 'ALL' && p.grade !== ph.grade) return false;
        if (ph.market !== 'ALL' && p.market !== ph.market) return false;
        if (ph.result !== 'ALL' && (ph.result === 'Pending' ? p.status !== 'Pending' : p.status !== ph.result)) return false;
        if (ph.source !== 'ALL' && p.source !== ph.source) return false;
        if (ph.rank === 'top15' && !(+p.autoRank <= 15)) return false;
        if (ph.rank === 'r16' && !(+p.autoRank > 15)) return false;
        if (q && !normalizeStr(`${p.player} ${p.team} ${p.opp}`).includes(q)) return false;
        return true;
      });
      if (ph.askFilter) list = list.filter(ph.askFilter.fn);
      return { list, weeks };
    }
    function renderPropHistory() {
      const st = document.getElementById('ph-status');
      if (st) st.textContent = hist.running ? `rebuilding ${weekLabel(hist.current)} (${hist.done}/${hist.total})…` : hist.finishedAt ? `up to date · ${Object.keys(state.histWeeks).length} weeks replayed` : '';
      const fEl = document.getElementById('ph-filters');
      const { list, weeks } = phFiltered();
      const sel = (k, opts) => `<select onchange="phSet('${k}', this.value)" class="bg-[#07090F] border border-[#1B253A] rounded-lg px-2 py-1 text-[11px] text-white focus:outline-none">${opts.map(([v, l]) => `<option value="${v}" ${ph[k] === v ? 'selected' : ''}>${escapeHtml(l)}</option>`).join('')}</select>`;
      if (fEl) fEl.innerHTML = [
        sel('range', [['all', 'All weeks'], ['last4', 'Last 4 weeks'], ...weeks.map(w => [`wk:${w}`, weekLabel(w)])]),
        sel('grade', [['ALL', 'All grades'], ['A++', 'A++'], ['A+', 'A+'], ['A', 'A']]),
        sel('market', [['ALL', 'All markets'], ...MARKET_KEYS.filter(m => state.picks.some(p => p.market === m)).map(m => [m, marketLabel(m)])]),
        sel('result', [['ALL', 'All results'], ['Hit', 'Hits'], ['Miss', 'Misses'], ['Pending', 'Pending'], ['Void', 'Void'], ['Push', 'Push']]),
        sel('source', [['ALL', 'Live + rebuilt'], ['live', 'Live only'], ['rebuilt', 'Rebuilt only']]),
        sel('rank', [['ALL', 'All ranks'], ['top15', 'Ranks 1–15'], ['r16', 'Ranks 16–30']]),
        sel('view', [['picks', 'View: picks'], ['week', 'View: by week'], ['player', 'View: by player']]),
        `<input type="text" value="${escapeHtml(ph.search)}" oninput="ph.search=this.value; ph.limit=150; renderPropHistory()" placeholder="player / team" class="bg-[#07090F] border border-[#1B253A] rounded-lg px-2 py-1 text-[11px] text-white placeholder-gray-500 w-32" />`,
        ph.askFilter ? `<button onclick="ph.askFilter=null; renderPropHistory()" class="px-2 py-1 rounded-lg bg-violet-500/20 border border-violet-500/40 text-violet-200 text-[11px]">${escapeHtml(ph.askFilter.label)} ✕</button>` : ''
      ].join('');
      const r = recordOf(list);
      const kp = document.getElementById('ph-kpis');
      const tile = (k, v) => `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-2"><div class="text-[9px] uppercase tracking-wider text-gray-500">${k}</div><div class="text-xs font-mono font-bold text-white">${v}</div></div>`;
      if (kp) kp.innerHTML = tile('Picks', list.length) + tile('Record', r.n ? `${r.hits}-${r.miss}` : '—') + tile('Hit rate', fmtPct(r.rate, 1)) + tile('Model said', fmtPct(r.exp, 1)) + tile('Pending', list.filter(p => p.status === 'Pending').length);
      const tbl = document.getElementById('ph-table');
      if (!tbl) return;
      if (!state.picks.length) { tbl.innerHTML = `<div class="text-xs text-gray-500 py-3">${hist.running ? 'Replaying past weeks from ESPN box scores…' : 'No picks yet. They appear once this season\'s past weeks are replayed and this week\'s picks are tracked.'}</div>`; return; }
      const stCls = (s) => (s === 'Hit' ? 'text-emerald-400' : s === 'Miss' ? 'text-rose-400' : s === 'Pending' ? 'text-amber-300' : 'text-gray-500');
      if (ph.view === 'week' || ph.view === 'player') {
        const key = ph.view === 'week' ? (p) => p.weekKey : (p) => `${p.player}|${p.team}`;
        const groups = new Map();
        list.forEach(p => { const k = key(p); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); });
        let arr = [...groups.entries()].map(([k, ps]) => ({ k, ps, r: recordOf(ps) }));
        arr.sort(ph.view === 'week' ? (a, b) => ordOfWeekKey(b.k) - ordOfWeekKey(a.k) : (a, b) => b.r.n - a.r.n || (b.r.rate || 0) - (a.r.rate || 0));
        tbl.innerHTML = `<div class="overflow-x-auto rounded-xl border border-[#1B253A]"><table class="w-full text-left text-xs tabular-nums"><thead class="bg-[#07090F] text-[10px] uppercase tracking-wider text-gray-500"><tr><th class="px-2 py-2">${ph.view === 'week' ? 'Week' : 'Player'}</th><th class="px-2 py-2">Record</th><th class="px-2 py-2">Hit %</th><th class="px-2 py-2">Model said</th><th class="px-2 py-2">vs model</th></tr></thead>
          <tbody class="divide-y divide-[#1B253A]/60">${arr.slice(0, 200).map(x => `<tr><td class="px-2 py-1.5 text-gray-200">${escapeHtml(ph.view === 'week' ? weekLabel(x.k) : x.k.replace('|', ' · '))}</td>${recCells(x.r)}</tr>`).join('')}</tbody></table></div>`;
        return;
      }
      const sorted = [...list].sort((a, b) => ordOfWeekKey(b.weekKey) - ordOfWeekKey(a.weekKey) || String(b.kickoff).localeCompare(String(a.kickoff)) || (+a.autoRank || 99) - (+b.autoRank || 99));
      tbl.innerHTML = `<div class="overflow-x-auto rounded-xl border border-[#1B253A]"><table class="w-full text-left text-xs tabular-nums"><thead class="bg-[#07090F] text-[10px] uppercase tracking-wider text-gray-500"><tr><th class="px-2 py-2">Week</th><th class="px-2 py-2">Player</th><th class="px-2 py-2">Pick</th><th class="px-2 py-2">Grade</th><th class="px-2 py-2">Model</th><th class="px-2 py-2">Proj</th><th class="px-2 py-2">Result</th><th class="px-2 py-2">Source</th></tr></thead>
        <tbody class="divide-y divide-[#1B253A]/60">${sorted.slice(0, ph.limit).map(p => `<tr class="hover:bg-[#0D1320]">
          <td class="px-2 py-1.5 font-mono text-gray-400 whitespace-nowrap">${escapeHtml(weekLabel(p.weekKey, true))}</td>
          <td class="px-2 py-1.5 whitespace-nowrap"><span class="${p.gold ? 'gold-motor-name' : 'text-white'} font-semibold">${escapeHtml(p.player)}</span> <span class="font-mono text-[10px] text-gray-500">${escapeHtml(p.team)} v ${escapeHtml(p.opp)}</span></td>
          <td class="px-2 py-1.5 font-mono text-cyan-300 whitespace-nowrap">${escapeHtml(fmtLine(p.side, p.line, p.market))}</td>
          <td class="px-2 py-1.5"><span class="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${gradeClass(gradeColorOf(p.grade))}">${escapeHtml(p.grade)}</span></td>
          <td class="px-2 py-1.5 font-mono">${fmtPct(pickP(p), 0)}</td><td class="px-2 py-1.5 font-mono text-gray-400">${fmtNum(+p.proj, 1)}</td>
          <td class="px-2 py-1.5 font-mono ${stCls(p.status)}">${escapeHtml(p.status)}${isNum(p.actual) ? ` (${p.actual})` : ''}</td>
          <td class="px-2 py-1.5 font-mono text-[10px] text-gray-500">${p.source === 'live' ? 'live' : 'rebuilt'} #${p.autoRank ?? '—'}</td></tr>`).join('')}</tbody></table></div>
        ${sorted.length > ph.limit ? `<button onclick="ph.limit+=200; renderPropHistory()" class="mt-2 px-3 py-1.5 rounded-xl bg-[#07090F] border border-[#1B253A] text-[11px] text-gray-300">Show more (${sorted.length - ph.limit} left)</button>` : ''}`;
    }
    function exportPicksCsv() {
      const { list } = phFiltered();
      const cols = ['weekKey', 'date', 'player', 'athleteId', 'pos', 'team', 'opp', 'market', 'side', 'line', 'grade', 'oldGrade', 'modelProb', 'pushProb', 'proj', 'sd', 'insul', 'hitL5', 'seasonRate', 'gold', 'learned', 'rawProb', 'autoRank', 'source', 'status', 'actual', 'flags', 'eventId', 'kickoff', 'lockedAt', 'modelVersion'];
      const esc = (v) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
      const csv = [cols.join(','), ...list.map(p => cols.map(c => esc(p[c])).join(','))].join('\n');
      downloadFile(`ironclad-nfl-picks-${localDateKey()}.csv`, csv, 'text/csv');
    }
    function downloadFile(name, text, type) {
      const blob = new Blob([text], { type });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }

    // ---------------------------------------------------------------- paper slips
    function slipPnl(s) {
      if (s.status === 'Won') { const m = s.legs.filter(l => l.status === 'Hit').reduce((a, l) => a * (+l.mult || 1), 1); return s.stake * m - s.stake; }
      if (s.status === 'Lost') return -s.stake;
      return 0;
    }
    function renderPaperSlips() {
      const kp = document.getElementById('paper-kpis'), el = document.getElementById('paper-list');
      if (!el) return;
      const ps = paperStats();
      const won = state.trackedSlips.filter(s => s.status === 'Won').length, lost = state.trackedSlips.filter(s => s.status === 'Lost').length;
      const legs = state.trackedSlips.flatMap(s => s.legs);
      const u = unitsSummary(legs);
      const tile = (k, v, sub = '') => `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-2.5"><div class="text-[9px] uppercase tracking-wider text-gray-500">${k}</div><div class="text-sm font-mono font-bold text-white">${v}</div>${sub ? `<div class="text-[10px] font-mono text-gray-500">${sub}</div>` : ''}</div>`;
      if (kp) kp.innerHTML = tile('Slips', state.trackedSlips.length, `${won}-${lost} decided`) + tile('Paper P&L', `${ps.pnl >= 0 ? '+' : '-'}$${Math.abs(ps.pnl).toFixed(2)}`, `ROI ${(ps.roi * 100).toFixed(1)}%`) + tile('Leg accuracy', ps.legAcc === null ? '—' : fmtPct(ps.legAcc, 1), `${ps.legsDecided} legs graded`) + tile('Legs as singles', u.n ? `${fmtSigned(u.act, 2)}u` : '—', u.n ? `model expected ${fmtSigned(u.exp, 2)}u` : '');
      if (!state.trackedSlips.length) { el.innerHTML = '<div class="text-xs text-gray-500">No paper slips yet. Build one in the Order Slip and press "Track Paper Slip".</div>'; return; }
      const stCls = (s) => (s === 'Won' || s === 'Hit' ? 'text-emerald-400' : s === 'Lost' || s === 'Miss' ? 'text-rose-400' : s === 'Pending' ? 'text-amber-300' : 'text-gray-500');
      el.innerHTML = state.trackedSlips.map(s => {
        const pnl = slipPnl(s);
        return `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3 space-y-1.5">
          <div class="flex flex-wrap items-center justify-between gap-2"><span class="text-xs font-bold text-white">${escapeHtml(s.tag)} · ${escapeHtml(s.book)} <span class="text-[10px] font-mono text-gray-500">${escapeHtml(new Date(s.createdAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}</span></span>
            <span class="text-[11px] font-mono"><span class="text-gray-400">$${s.stake.toFixed(2)} @ ${(+s.totalMult).toFixed(2)}x · model ${fmtPct(s.modelAll, 1)}</span> · <span class="${stCls(s.status)} font-bold">${s.status}</span>${s.status === 'Won' || s.status === 'Lost' ? ` <span class="${pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${pnl >= 0 ? '+' : '-'}$${Math.abs(pnl).toFixed(2)}</span>` : ''}
            <button onclick="deletePaperSlip('${s.id}')" class="ml-2 text-gray-500 hover:text-rose-300">✕</button></span></div>
          ${s.legs.map(l => `<div class="flex items-center justify-between gap-2 text-[11px]"><span class="text-gray-300">${escapeHtml(l.player)} <span class="font-mono text-cyan-300">${escapeHtml(fmtLine(l.side, l.line, l.market))}</span> <span class="font-mono text-gray-500">@ ${(+l.mult).toFixed(2)}x · ${fmtPct(l.modelProb, 0)} · ${escapeHtml(l.grade || '')}</span></span><span class="font-mono ${stCls(l.status)}">${escapeHtml(l.status || 'Pending')}${isNum(l.actual) ? ` (${l.actual})` : ''}</span></div>`).join('')}
          ${s.note ? `<div class="text-[10px] text-gray-500 italic">${escapeHtml(s.note)}</div>` : ''}
        </div>`;
      }).join('');
    }
    function deletePaperSlip(id) {
      if (!confirmAction('Delete this paper slip?')) return;
      state.trackedSlips = state.trackedSlips.filter(s => s.id !== id);
      Persist.schedule(); uiRefresh('all');
    }
    // Confirmation without blocking browser dialogs (a second press within 4 s confirms)
    const confirmMemo = { key: '', at: 0 };
    function confirmAction(msg) {
      const now = Date.now();
      if (confirmMemo.key === msg && now - confirmMemo.at < 4000) { confirmMemo.key = ''; return true; }
      confirmMemo.key = msg; confirmMemo.at = now;
      showToast(`${msg} Press again to confirm.`);
      return false;
    }

    // =========================================================================
    // 13. UI — TAB 6: DATA & SETTINGS, BACKUP / RESTORE, RULEBOOK, GOLD MOTOR
    // =========================================================================
    function renderSettings() {
      const ns = document.getElementById('net-status');
      if (ns) {
        ensureIndex();
        const seasons = [...new Set(DATA.games.map(g => g.season))].sort();
        const weeksDone = Object.keys(BOX.weeks).length;
        ns.innerHTML = [
          `ESPN requests: ${net.ok} ok · ${net.fail} failed${net.lastError ? ` · last error: ${escapeHtml(net.lastError)}` : ''}`,
          `Season box scores: ${DATA.games.length} games (${seasons.join(', ') || '—'}) · ${weeksDone} complete weeks cached${sync.lastBoxAt ? ` · checked ${formatLocalTime(sync.lastBoxAt)}` : ''}`,
          `Rosters & injuries: ${Object.keys(ROSTERS.byTeam).length}/32 teams (${ROSTERS.at ? formatDateKey(ROSTERS.at) : 'not loaded'}) · depth charts: ${Object.keys(ROSTERS.depth).length} teams`,
          `Week on screen: ${escapeHtml(weekLabel(state.viewWeek))} · current week: ${escapeHtml(weekLabel(state.currentWeek))}${state.calendar ? ` · ${state.calendar.season.year} season` : ''}`,
          `Prop History: ${state.picks.length} picks · ${Object.keys(state.histWeeks).length} weeks replayed${hist.running ? ` · rebuilding ${escapeHtml(weekLabel(hist.current))}` : ''}`
        ].map(x => `<div>${x}</div>`).join('');
      }
      const v = (id, val) => { const el = document.getElementById(id); if (el && document.activeElement !== el) el.value = val; };
      v('proxy-input', state.settings.proxyPrefix || '');
      v('set-bankroll', state.bankroll); v('set-kelly', state.settings.kellyFraction); v('set-kellycap', state.settings.kellyCapPct); v('set-vig', state.settings.marketVigPct);
      const c = (id, val) => { const el = document.getElementById(id); if (el) el.checked = !!val; };
      c('set-autotrack', state.settings.autoTrack !== false); c('set-learning', state.settings.learning !== false);
      renderThemeControls();
      renderStorageMeter();
      const about = document.getElementById('about-line');
      if (about) about.textContent = `Ironclad Quant NFL ${APP_VERSION} · model ${MODEL_VERSION} · data: ESPN public site API (no keys) · saved in this browser only`;
    }
    function renderStorageMeter() {
      const el = document.getElementById('storage-meter');
      if (!el) return;
      const u = storageUsage();
      const total = u.reduce((s, x) => s + x.bytes, 0);
      const cap = 5 * 1024 * 1024;
      el.innerHTML = `<div class="h-2 rounded-full bg-[#07090F] border border-[#1B253A] overflow-hidden"><div class="h-full bg-cyan-500" style="width:${Math.min(100, 100 * total / cap).toFixed(1)}%"></div></div>
        <div class="text-[10px] font-mono text-gray-500">${(total / 1024 / 1024).toFixed(2)} MB of ~5 MB browser storage${Persist.lastError ? ` · ${escapeHtml(Persist.lastError)}` : ''}</div>
        ${u.map(x => `<div class="text-[10px] font-mono text-gray-500">${escapeHtml(x.label)}: ${(x.bytes / 1024).toFixed(0)} KB</div>`).join('')}`;
    }
    async function refreshAll() {
      showToast('Refreshing from ESPN…');
      sync.weekCache.clear();
      await boot({ refresh: true });
    }
    async function refreshInjuries() {
      showToast('Reloading rosters, injuries and depth charts…');
      await syncRosters({ force: true });
      await syncDepthCharts(slateTeams(), { force: true });
      cand.sig = '';
      buildWeekBoard({ force: true });
      uiRefresh('all');
    }
    function clearBoxCache() {
      if (!confirmAction('Re-download every box score this season?')) return;
      BOX.games = {}; BOX.names = {}; BOX.weeks = {};
      try { localStorage.removeItem(STORE_KEYS.box); } catch (e) { /* ignore */ }
      DATA.ver++;
      refreshAll();
    }
    function exportBackup() {
      const snap = Persist.snapshot();
      snap.kind = 'ironclad-nfl-backup';
      snap.ledger = ledgerExport();   // decision records, closes, grades, data audit (v2.1.1)
      downloadFile(`ironclad-nfl-backup-${localDateKey()}.json`, JSON.stringify(snap), 'application/json');
      showToast('Backup downloaded.');
    }
    function importBackup(file) {
      if (!file) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const raw = JSON.parse(String(r.result || ''));
          if (!raw || typeof raw !== 'object' || (!raw.picks && !raw.trackedSlips)) throw new Error('not a backup');
          if (raw.kind && raw.kind !== 'ironclad-nfl-backup') throw new Error('this is not an NFL backup');
          applySnapshot(raw);
          if (raw.ledger) ledgerSafe(() => ledgerImport(raw.ledger));
          Persist.saveNow();
          gradeMemo.rev = -1; learnMemo.rev = -1;
          showToast('Backup restored.');
          cand.sig = '';
          buildWeekBoard({ force: true });
          uiRefresh('all');
        } catch (e) { showToast(`Couldn't restore: ${e.message}`); }
      };
      r.readAsText(file);
    }
    function clearAllData() {
      if (!confirmAction('Erase all NFL picks, slips, ladders, learning and cached data in this browser?')) return;
      Object.values(STORE_KEYS).forEach(k => { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } });
      location.reload();
    }

    // ---------------------------------------------------------------- Gold Motor panel
    function goldPlayers() {
      ensureIndex();
      const O = ordOfWeekKey(state.viewWeek) || 999999;
      const teams = state.slate.games.length ? slateTeams() : TEAM_ABBRS;
      const out = [];
      teams.forEach(abbr => {
        const ids = new Set();
        teamGamesBefore(abbr, O, 4).forEach(g => g.sides[abbr].lines.forEach(Ln => ids.add(Ln.id)));
        ids.forEach(id => {
          const P = playerAt(id, O);
          if (!P || P.team !== abbr) return;
          const gd = goldFor(P);
          if (gd && !isOutStatus(designation(id, abbr))) out.push({ id, name: playerName(id), team: abbr, pos: posOf(id), ...gd });
        });
      });
      return out.sort((a, b) => b.surge - a.surge);
    }
    function updateGoldPill() {
      const lab = document.getElementById('gold-pill-label'), sub = document.getElementById('gold-pill-sub');
      if (!lab) return;
      if (!DATA.games.length) { lab.textContent = '★ Gold Motor (0)'; if (sub) sub.textContent = 'waiting for box scores'; return; }
      const g = goldPlayers();
      lab.textContent = `★ Gold Motor (${g.length})`;
      if (sub) sub.textContent = g.length ? `${g[0].name.split(' ').slice(-1)[0]} +${Math.round(g[0].surge)}% ${g[0].kind}` : 'no role surges this week';
    }
    function openGoldMotorPanel() {
      const s = state.settings.gold;
      const list = goldPlayers();
      document.getElementById('gold-body').innerHTML = `
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
          <label class="text-gray-400">Recent window (games)<input type="number" min="2" max="6" value="${s.window}" onchange="setGold('window', this.value)" class="mt-1 w-full bg-[#07090F] border border-[#1B253A] rounded-lg px-2 py-1 font-mono text-white" /></label>
          <label class="text-gray-400">Surge needed %<input type="number" min="5" max="200" value="${s.surgePct}" onchange="setGold('surgePct', this.value)" class="mt-1 w-full bg-[#07090F] border border-[#1B253A] rounded-lg px-2 py-1 font-mono text-white" /></label>
          <label class="text-gray-400">Min target share<input type="number" min="0.05" max="0.5" step="0.01" value="${s.minTgtShare}" onchange="setGold('minTgtShare', this.value)" class="mt-1 w-full bg-[#07090F] border border-[#1B253A] rounded-lg px-2 py-1 font-mono text-white" /></label>
          <label class="text-gray-400">Min carry share<input type="number" min="0.1" max="0.9" step="0.01" value="${s.minCarShare}" onchange="setGold('minCarShare', this.value)" class="mt-1 w-full bg-[#07090F] border border-[#1B253A] rounded-lg px-2 py-1 font-mono text-white" /></label>
        </div>
        <p class="text-[11px] text-gray-400">Gold names and ★ mark players whose share of team targets or carries over the recent window is up by the surge % vs the rest of his season (and big enough to matter). Surges often fade, so the model only adds weight for them if the A++ evidence check proves they help.</p>
        <div class="overflow-x-auto rounded-xl border border-[#1B253A]"><table class="w-full text-left text-xs tabular-nums"><thead class="bg-[#07090F] text-[10px] uppercase tracking-wider text-gray-500"><tr><th class="px-2 py-2">Player</th><th class="px-2 py-2">Tm</th><th class="px-2 py-2">Kind</th><th class="px-2 py-2">Recent</th><th class="px-2 py-2">Before</th><th class="px-2 py-2">Surge</th></tr></thead>
          <tbody class="divide-y divide-[#1B253A]/60">${list.map(g => `<tr><td class="px-2 py-1.5"><span class="gold-motor-name font-semibold">${escapeHtml(g.name)}</span><span class="gold-motor-star">★</span> <span class="font-mono text-[10px] text-gray-500">${g.pos}</span></td><td class="px-2 py-1.5 font-mono">${g.team}</td><td class="px-2 py-1.5">${g.kind}</td><td class="px-2 py-1.5 font-mono">${fmtPct(g.now, 1)}</td><td class="px-2 py-1.5 font-mono text-gray-400">${fmtPct(g.before, 1)}</td><td class="px-2 py-1.5 font-mono text-[#FFD700]">+${Math.round(g.surge)}%</td></tr>`).join('') || '<tr><td colspan="6" class="p-3 text-gray-500">No role surges on this week\'s slate with these thresholds.</td></tr>'}</tbody></table></div>`;
      showModal('gold-modal');
    }
    function setGold(k, v) {
      const n = parseFloat(v);
      if (!isNum(n)) return;
      state.settings.gold = { ...state.settings.gold, [k]: n };
      setSetting('gold', state.settings.gold);
      openGoldMotorPanel();
    }

    // ---------------------------------------------------------------- rulebook
    function openRulebook() {
      const sec = (t, body) => `<div class="bg-[#07090F] border border-[#1B253A] rounded-xl p-3"><div class="text-xs font-bold text-white mb-1">${t}</div><div class="text-[11px] text-gray-300 space-y-1">${body}</div></div>`;
      document.getElementById('rulebook-body').innerHTML = [
        sec('Data (no API keys)', '<p>Everything comes from ESPN\'s public site API: the weekly scoreboard (kickoffs, spread, total, weather, dome), every finished game\'s box score this season (passing, rushing, receiving incl. targets, kicking, closing line), team rosters with injury tags, and depth charts (who starts at QB). Box scores are saved in this browser, so after the first load only new games download.</p>'),
        sec('Team volume', `<p>Plays = league average + 70% of the team's recent pace edge + 40% of what the opponent allows (both recency-weighted and shrunk for small samples). Pass rate = the team's script-neutral pass rate, the opponent's tendency, and the game script from the spread: ${(Math.abs(GAMMA_SCRIPT) * 100).toFixed(2)} percentage points less passing per point a team is favored by. Sacks come off dropbacks. Weather trims passing in rain, snow and wind.</p>`),
        sec('Player share', `<p>Share of team targets and carries, recency-weighted with a ${HL.share}-game half-life. Games where he barely played and then missed the next game (likely hurt early) count far less. When a teammate with a real role is out, his volume is handed out by measured games without him (shrunk hard — one game is noisy) blended with a position split (WR targets mostly go to WRs, then TEs, then RBs). When a teammate is back, the boost his absence gave is removed. Shares are capped so a team never hands out more than 100%.</p><p>Who plays: ESPN injury tags; anyone missing from every ESPN active roster (injured reserve, released) counts as out; and a player who sat out his team\'s last two games with no tag counts as inactive unless the depth chart has him starting — so a healthy scratch is never treated as a teammate "coming back".</p>`),
        sec('Efficiency & matchup', '<p>Catch rate, yards per catch, yards per carry, completion % and yards per completion are shrunk toward his position\'s league average (rookies and backups regress to a backup\'s level for passing). Each is adjusted by what the opponent allows to that position (75% of the measured effect, shrunk for small samples), by weather, and — for receivers — by a QB change.</p>'),
        sec('Distributions', '<p>Receptions are targets × catch rate, exact, and RB carries are counted directly — each an ordinary game mixed with a small early-exit chance (5% for targets, 3% for carries), fitted to real ESPN game logs (354 receiver-games, 101 RB-games from 2025–26). QB attempts and completions are negative binomial with parameter uncertainty. Yards are exact compound distributions — opportunities × per-play yards (gamma) — mixed over a game-level efficiency swing; combos (Rush+Rec, Pass+Rush) convolve the parts. TDs and INTs are Poisson-like, scaled by the team\'s implied points.</p>'),
        sec('Grades', '<p>FLAG = 2+ red flags or insulation under 45. B = 1 red flag or insulation under 65. With your price: A++ = EV 6%+ and insulation 78+, A+ = EV 1.5%+ and insulation 68+. Without a price (model-only lines at median − 0.5): the A++ / A+ checklist (steadiness, insulation, season record at the line; hot streaks, matchup and role surges only if proven) decided by replayed results. One A++ per player per game.</p>'),
        sec('Cold-Game Insulation (0–100)', '<p>Starts at 76. Volume props +10, combo yards +6, touchdown props −30. Volatile role −10, deep-threat yards −12, negative script for a big-underdog RB −14 (red), clock-kill risk for a big favorite −8, blowout spread −6, rain −6 / snow or wind −12, Questionable −10, Doubtful −30, Out / off the roster / inactive −45, QB change −12, teammate returning −10, under 3 games of data −15, new team −8, tough defense vs his position −12 (red).</p>'),
        sec('History, learning and the ladder', '<p>Every finished week is replayed with a model that only sees earlier weeks: the same scan picks its top 30, graded from the box score. Each replay also records every player-market\'s projection vs result: bias and spread corrections are learned per market and per projection tier (low / middle / high), so what fringe players do never moves a WR1, and each switches on only after beating the raw model on 500+ unseen player-games. The weekly ladder builds two ~2x slips from milestone legs the model gives 75–93% and his history backs (4+ of last 5, 75%+ of the season).</p>'),
        sec('Limits', '<p>ESPN has no snap counts, routes, air yards or red-zone splits, so roles are measured by targets and carries. Injury news after ESPN updates isn\'t known until you refresh. Model-line picks are graded at the model\'s line, not your book\'s. The site records only while open; missed weeks are rebuilt on the next open.</p>')
      ].join('');
      showModal('rulebook-modal');
    }

    // =========================================================================
    // GLOSSARY — hover (or long-press on a phone) any stat abbreviation or
    // model term to see what it means. Text anywhere in the app is scanned
    // after every render; matches get a dotted underline.
    // =========================================================================
    // [terms separated by |, short title, plain-English meaning, { ci: case-insensitive phrase }]
    const GLOSSARY = [
      ['TGT%|TGT% L3|TGT% Szn', 'Target share', 'His share of his team\'s targets (passes thrown his way). L3 = last 3 games, Szn = this season.'],
      ['CAR%|CAR% L3|CAR% Szn', 'Carry share', 'His share of his team\'s rushing attempts.'],
      ['Proj TGT%|Proj CAR%', 'Projected share this week', 'The share the model uses for this week, after teammates who are out or back.'],
      ['Opp/G L3', 'Opportunities per game', 'Targets plus carries per game over his last 3 games.'],
      ['YPT', 'Yards per target', 'Receiving yards divided by targets (catch rate × yards per catch).'],
      ['YPC', 'Yards per carry', 'Rushing yards divided by rushing attempts.'],
      ['YPR', 'Yards per reception', 'Receiving yards divided by catches.'],
      ['Pass Yds', 'Passing yards', 'Gross passing yards (books grade passing props on gross yards, before sacks).'],
      ['Rush Yds', 'Rushing yards', 'Rushing yards in the game.'],
      ['Rec Yds', 'Receiving yards', 'Receiving yards in the game.'],
      ['Rush+Rec', 'Rush + receiving yards', 'Rushing yards plus receiving yards.'],
      ['Pass+Rush', 'Pass + rush yards', 'A quarterback\'s passing yards plus rushing yards.'],
      ['Pass Att', 'Pass attempts', 'Passes thrown (sacks don\'t count).'],
      ['Rush Att', 'Rush attempts', 'Carries.'],
      ['Cmp', 'Completions', 'Completed passes.'],
      ['Pass TD', 'Passing touchdowns', 'Touchdown passes thrown.'],
      ['Anytime TD', 'Anytime touchdown', 'He scores a rushing or receiving touchdown. The model shows the chance he scores at least once.'],
      ['Kick Pts', 'Kicking points', '3 per field goal made plus 1 per extra point.'],
      ['PA/G', 'Points allowed per game', 'Points the defense allowed per game this season.'],
      ['Plays/G', 'Plays per game allowed', 'Offensive plays opponents ran against this defense per game.'],
      ['WR rec|TE rec|RB rec', 'Receiving allowed index', 'Yards per target this defense allowed to that position, vs league average (100). Above 100 = softer.'],
      ['RB rush', 'Run defense index', 'Yards per carry allowed to running backs vs league average (100). Above 100 = softer.'],
      ['QB rush', 'QB rushing allowed', 'Yards per carry allowed to quarterbacks vs league average (100).'],
      ['Sack', 'Sack rate index', 'Sack rate this defense generates vs league average. Above 100 = more sacks (tougher for QBs).'],
      ['Rush TD/G', 'Rushing TDs allowed per game', 'Rushing touchdowns this defense gave up per game this season (all ball carriers). The small number next to it is the league rank: 1 = toughest, 32 = softest.'],
      ['Pass TD/G', 'Passing TDs allowed per game', 'Touchdown passes this defense gave up per game this season.'],
      ['TD/G', 'Offensive TDs allowed per game', 'Rushing plus passing touchdowns allowed per game (return and defensive scores not included).'],
      ['Pass Yds/G', 'Passing yards allowed per game', 'Gross passing yards opponents threw for per game (sacks not taken off, the way books grade passing props).'],
      ['Rush Yds/G', 'Rushing yards allowed per game', 'Rushing yards opponents gained per game, all ball carriers.'],
      ['Sacks/G', 'Sacks per game', 'Sacks this defense made per game. More = tougher on quarterbacks.'],
      ['INT/G', 'Interceptions per game', 'Interceptions this defense made per game. More = tougher on quarterbacks.'],
      ['Rush TD', 'Rushing touchdowns', 'Per game in the matrix: rushing touchdowns allowed to that position. In the Model index view: rushing TDs per carry allowed to running backs vs league average (100).'],
      ['Rec TD', 'Receiving touchdowns', 'Touchdown catches allowed to that position per game.'],
      ['L5', 'Last 5 games', 'His last five games played.'],
      ['L3', 'Last 3 games', 'His last three games played.'],
      ['EV', 'Expected value', 'Average profit per $1 staked if the model\'s win chance is right: win% × payout − 1. Positive = a bet the model likes at your price.'],
      ['Q-Kelly|¼-Kelly', 'Quarter Kelly stake', 'A quarter of the Kelly-criterion stake: bet size that grows a bankroll fastest, cut to 25% for safety. Capped in Settings.'],
      ['Brier', 'Brier score', 'Average squared gap between the model\'s probability and what happened (lower is better; 0.25 = coin flip).'],
      ['Log loss', 'Log loss', 'Penalty that grows fast when the model is confidently wrong (lower is better; 0.693 = coin flip).'],
      ['A++', 'A++ grade', 'Top grade. With your price: EV 6%+ and insulation 78+. Model-only: meets every item in the evidence-tested A++ checklist. One per player per game.'],
      ['A+', 'A+ grade', 'With your price: EV 1.5%+ and insulation 68+. Model-only: meets the relaxed checklist.'],
      ['FLAG', 'FLAG grade', 'Two or more red flags or insulation under 45 — avoid.'],
      ['O/U', 'Over/under (game total)', 'The betting market\'s total points for the game.'],
      ['Gold Motor', 'Gold Motor (role surge)', 'Players whose share of team targets or carries has jumped over his last few games. Gold names and ★.'],
      ['typical line', 'Typical line', 'The model\'s own line: its median − 0.5 (where a book would likely hang it). Model-only picks use it.', { ci: true }],
      ['insulation', 'Cold-Game Insulation', '0–100: how well a prop survives a bad script, weather, a role wobble or a tough defense. Volume props start higher; touchdowns lower.', { ci: true }],
      ['model grade', 'Model grade', 'Grade without a book price: red flags, insulation and the evidence-tested checklist (not EV).', { ci: true }],
      ['implied', 'Implied team points', 'Points the betting line implies for a team: total ÷ 2 − spread ÷ 2.', { ci: true }],
      ['half-life', 'Half-life', 'Recency weighting: a game this many games back counts half as much as the latest one.', { ci: true }],
      ['luck band', 'Luck band', 'Two standard errors: a gap between hits and what the model said that is smaller than this could easily be luck.', { ci: true }],
      ['rebuilt', 'Rebuilt week', 'A past week replayed from ESPN box scores with a model that only sees earlier weeks.', { ci: true }],
      ['fair', 'Fair price', 'The multiplier at which a bet has zero EV given the model\'s win chance.', { ci: true }],
      ['push', 'Push', 'The result lands exactly on a whole-number line: stake returned.', { ci: true }],
      ['dome', 'Dome', 'Indoor stadium — no weather effects.', { ci: true }],
      ['DvP', 'Defense vs position', 'What a defense allows to one position group (QB / RB / WR / TE).'],
      ['QB change', 'QB change', 'A different QB starts than the one who threw most of the team\'s recent passes; receivers\' efficiency is adjusted.', { ci: true }],
      ['steadiness', 'Steadiness', 'Projection divided by its spread (standard deviation): higher = a more predictable stat. Each market has its own A++ bar.', { ci: true }]
    ];
    const GL = { exact: new Map(), ci: new Map(), re: null, reCi: null, tip: null, queue: new Set(), timer: null, obs: null, holdTimer: null, suppressClick: false, current: null };
    const GL_SKIP = 'input,textarea,select,option,script,style,svg,code,pre,.gl,.gl-wrap,[data-no-gloss],#gl-tip,title,noscript';
    const glEsc = (x) => x.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    function glBuild() {
      const lit = [], phr = [];
      GLOSSARY.forEach(([terms, title, def, opts]) => terms.split('|').forEach(t => {
        const entry = { title, def };
        if (opts?.ci) { GL.ci.set(t.toLowerCase(), entry); phr.push(t); }
        else { GL.exact.set(t, entry); lit.push(t); }
      }));
      const byLen = (a, b) => b.length - a.length;
      GL.re = new RegExp(`(^|[^A-Za-z0-9_+%#./])(${[...new Set(lit)].sort(byLen).map(glEsc).join('|')})(?![A-Za-z0-9_+%])`, 'g');
      GL.reCi = new RegExp(`(^|[^A-Za-z-])(${[...new Set(phr)].sort(byLen).map(glEsc).join('|')})(?![A-Za-z])`, 'gi');
    }
    function glLookup(text) { return GL.exact.get(text) || GL.ci.get(text.toLowerCase()) || null; }
    const GL_LINE_RE = /(^|[^A-Za-z0-9])([ou])(\d{1,3}(?:\.\d)?)(?![A-Za-z0-9.])/g;
    function glMatches(text) {
      const out = [];
      for (const re of [GL.re, GL.reCi, GL_LINE_RE]) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(text))) {
          const at = m.index + m[1].length;
          if (re === GL_LINE_RE) out.push({ i: at, len: m[0].length - m[1].length, entry: { title: m[2] === 'o' ? `Over ${m[3]}` : `Under ${m[3]}`, def: m[2] === 'o' ? `The pick wins if he finishes above ${m[3]}.` : `The pick wins if he finishes below ${m[3]}.` } });
          else { const e = glLookup(m[2]); if (e) out.push({ i: at, len: m[2].length, entry: e }); }
          if (m[0].length === 0) re.lastIndex++;
        }
      }
      out.sort((a, b) => a.i - b.i || b.len - a.len);
      const keep = [];
      let end = -1;
      out.forEach(x => { if (x.i >= end) { keep.push(x); end = x.i + x.len; } });
      return keep;
    }
    function glAnnotateText(node) {
      const text = node.nodeValue;
      if (!text || text.length < 2 || !/[A-Za-z]/.test(text)) return;
      const parent = node.parentElement;
      if (!parent || parent.closest(GL_SKIP)) return;
      let ms = glMatches(text);
      const para = parent.closest('p');
      if (para) { const seen = new Set([...para.querySelectorAll('.gl')].map(g => g.dataset.glT)); ms = ms.filter(m => !seen.has(m.entry.title) && seen.add(m.entry.title)); }
      if (!ms.length) return;
      const frag = document.createElement('span');
      frag.className = 'gl-wrap';
      let pos = 0;
      ms.forEach(({ i, len, entry }) => {
        if (i > pos) frag.appendChild(document.createTextNode(text.slice(pos, i)));
        const span = document.createElement('span');
        span.className = 'gl'; span.dataset.glT = entry.title; span.dataset.glD = entry.def;
        span.textContent = text.slice(i, i + len);
        frag.appendChild(span);
        pos = i + len;
      });
      if (pos < text.length) frag.appendChild(document.createTextNode(text.slice(pos)));
      parent.replaceChild(frag, node);
    }
    function glAnnotate(root) {
      if (!root || !GL.re) return;
      if (root.nodeType === 3) { glAnnotateText(root); return; }
      if (root.nodeType !== 1 || root.closest?.(GL_SKIP)) return;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(glAnnotateText);
    }
    function glFlush() {
      GL.timer = null;
      if (GL.obs) GL.obs.disconnect();
      const roots = [...GL.queue].filter(n => n.isConnected);
      GL.queue.clear();
      roots.forEach(n => { try { glAnnotate(n); } catch (e) { /* never break rendering */ } });
      if (GL.obs) { GL.obs.observe(document.body, { childList: true, subtree: true, characterData: true }); GL.obs.takeRecords(); }
    }
    function glQueue(n) { GL.queue.add(n); if (!GL.timer) GL.timer = setTimeout(glFlush, 60); }
    function glShow(el) {
      const tip = GL.tip;
      if (!tip || !el) return;
      tip.innerHTML = `<div class="text-[11px] font-bold text-cyan-300 mb-0.5"></div><div class="text-[11px] leading-snug text-gray-200"></div>`;
      tip.firstChild.textContent = el.dataset.glT || el.textContent;
      tip.lastChild.textContent = el.dataset.glD || '';
      tip.style.display = 'block';
      const r = el.getBoundingClientRect();
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      const left = Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), window.innerWidth - tw - 8);
      let top = r.bottom + 8;
      if (top + th > window.innerHeight - 8) top = Math.max(8, r.top - th - 8);
      tip.style.left = `${left}px`; tip.style.top = `${top}px`;
      GL.current = el;
    }
    function glHide() { if (GL.tip) GL.tip.style.display = 'none'; GL.current = null; }
    function initGlossary() {
      glBuild();
      GL.tip = document.createElement('div');
      GL.tip.id = 'gl-tip';
      GL.tip.setAttribute('role', 'tooltip');
      GL.tip.className = 'fixed z-[200] max-w-[280px] px-3 py-2 rounded-xl border border-cyan-500/30 bg-[#0B1220]/95 shadow-2xl backdrop-blur pointer-events-none';
      GL.tip.style.display = 'none';
      document.body.appendChild(GL.tip);
      document.addEventListener('mouseover', (e) => { const g = e.target.closest?.('.gl'); if (g) glShow(g); });
      document.addEventListener('mouseout', (e) => { const g = e.target.closest?.('.gl'); if (g && !g.contains(e.relatedTarget)) glHide(); });
      document.addEventListener('touchstart', (e) => {
        const g = e.target.closest?.('.gl');
        if (!g) { if (GL.current) glHide(); return; }
        clearTimeout(GL.holdTimer);
        GL.holdTimer = setTimeout(() => { glShow(g); GL.suppressClick = true; }, 420);
      }, { passive: true });
      document.addEventListener('touchend', () => clearTimeout(GL.holdTimer), { passive: true });
      document.addEventListener('touchmove', () => clearTimeout(GL.holdTimer), { passive: true });
      document.addEventListener('click', (e) => {
        if (GL.suppressClick) { GL.suppressClick = false; e.preventDefault(); e.stopPropagation(); return; }
        const g = e.target.closest?.('.gl');
        if (g && !g.closest('button,a,[onclick],label,summary')) { if (GL.current === g) glHide(); else glShow(g); }
      }, true);
      window.addEventListener('scroll', glHide, { passive: true, capture: true });
      GL.obs = new MutationObserver(recs => recs.forEach(r => {
        if (r.type === 'characterData') glQueue(r.target);
        else r.addedNodes.forEach(n => { if (n.nodeType === 1 || n.nodeType === 3) glQueue(n); });
      }));
      GL.obs.observe(document.body, { childList: true, subtree: true, characterData: true });
      glQueue(document.body);
    }

    // =========================================================================
    // ASK THE HISTORY — plain-word questions about tracked picks and ladders.
    // Runs entirely in the browser (no API key, no network). askParse reads the
    // question for players, teams, markets, grades, weeks, ranks and intent;
    // askAnswer answers from the saved picks with real numbers.
    // =========================================================================
    const ASK_MARKETS = [
      [/\b(rush(ing)?\s*(\+|and|&)\s*rec(eiving)?|scrimmage)\b/, 'rush_rec_yds'], [/\b(pass(ing)?\s*(\+|and|&)\s*rush(ing)?)\b/, 'pass_rush_yds'],
      [/\brec(eiving)?\s*(yds|yards)\b/, 'rec_yds'], [/\brush(ing)?\s*(yds|yards)\b/, 'rush_yds'], [/\bpass(ing)?\s*(yds|yards)\b/, 'pass_yds'],
      [/\b(receptions?|catches|recs?)\b/, 'rec'], [/\b(carries|rush(ing)? att(empt)?s?)\b/, 'rush_att'], [/\b(pass(ing)? )?att(empt)?s\b/, 'pass_att'], [/\bcompletions?\b/, 'pass_cmp']
    ];
    const ask = { prev: null, log: [] };
    // everyday words that are one letter away from some surnames
    const ASK_STOP = new Set(['yards', 'games', 'picks', 'weeks', 'teams', 'grade', 'grades', 'about', 'their', 'there', 'which', 'worst', 'times', 'these', 'those', 'where', 'when', 'what', 'show', 'list', 'best', 'last', 'week', 'season', 'model', 'misses', 'hits', 'carries', 'rushing', 'passing', 'receiving', 'catches', 'players', 'player', 'against', 'versus', 'streak', 'ladder', 'record', 'since', 'during', 'still', 'with', 'without', 'under', 'over', 'lines', 'line', 'props', 'prop']);
    function askTeamMap() {
      const m = [];
      NFL_TEAMS.forEach(([abbr, , name, nick]) => {
        const city = name.slice(0, name.length - nick.length).trim().toLowerCase();
        const keys = [nick.toLowerCase()];
        if (!['new york', 'los angeles'].includes(city)) keys.push(city);
        if (!['NO', 'NE', 'TEN', 'MIN', 'CAR', 'DEN'].includes(abbr)) keys.push(abbr.toLowerCase());
        keys.forEach(k => m.push([k, abbr]));
      });
      m.push(['niners', 'SF'], ['pats', 'NE'], ['bucs', 'TB'], ['jags', 'JAX'], ['commanders', 'WSH'], ['new england', 'NE'], ['new orleans', 'NO']);
      return m.sort((a, b) => b[0].length - a[0].length);
    }
    function editDist(a, b) {
      if (Math.abs(a.length - b.length) > 2) return 9;
      const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
      for (let j = 1; j <= b.length; j++) d[0][j] = j;
      for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      return d[a.length][b.length];
    }
    function askParse(text, picks, prev = null) {
      const t = ' ' + normalizeStr(text).replace(/[?!.,]/g, ' ') + ' ';
      const follow = /^\s*(what about|how about|and|only|now|same for|what of)\b/.test(t.trim());
      const q = follow && prev ? JSON.parse(JSON.stringify({ ...prev, intent: prev.intent === 'help' ? 'record' : prev.intent })) : { players: [], teams: [], opps: [], markets: [], grades: [], weeks: null, source: null, rank: null, gold: false, result: null, intent: 'record' };
      const reset = (k, v) => { if (follow) q[k] = v; };
      // markets
      const mk = [];
      let tm = t;
      ASK_MARKETS.forEach(([re, m]) => { if (re.test(tm)) { mk.push(m); tm = tm.replace(re, ' '); } });
      if (/\byards?\b/.test(tm) && !mk.length) mk.push('rec_yds', 'rush_yds', 'pass_yds', 'rush_rec_yds', 'pass_rush_yds');
      if (mk.length) q.markets = [...new Set(mk)];
      // grades
      const gr = [];
      if (/\ba\+\+/.test(t)) gr.push('A++');
      if (/\ba\+(?!\+)/.test(t)) gr.push('A+');
      if (/\b(plain a|grade a|a grades?|a picks)\b/.test(t)) gr.push('A');
      if (gr.length) q.grades = gr;
      // source, rank, gold, results
      if (/\blive\b/.test(t)) q.source = 'live'; else if (/\brebuilt|replay/.test(t)) q.source = 'rebuilt';
      if (/\btop ?15\b|\branks? 1 ?(-|to) ?15\b/.test(t)) q.rank = 'top15'; else if (/\b16 ?(-|to) ?30\b/.test(t)) q.rank = 'r16';
      else { const r1 = /#\s?(\d{1,2})\b|\brank(?:ed)? (\d{1,2})\b|\bnumber (\d{1,2})\b/.exec(t); if (r1) q.rank = `#${r1[1] || r1[2] || r1[3]}`; }
      if (/\bgold|surge/.test(t)) q.gold = true;
      if (/\bnear miss|close call|barely/.test(t)) q.result = 'near';
      else if (/\bmiss(es|ed)?\b|\blos(t|ses)\b/.test(t)) q.result = 'Miss';
      else if (/\bhits?\b|\bwins?\b|\bcashed\b/.test(t) && !/\bhit rate\b/.test(t)) q.result = 'Hit';
      // weeks
      const allWeeks = [...new Set(picks.filter(p => p.status !== 'Pending').map(p => p.weekKey))].sort((a, b) => ordOfWeekKey(a) - ordOfWeekKey(b));
      const season = parseWeekKey(state.currentWeek)?.season || 0;
      const wkOf = (n) => weekKey(season, 2, n);
      let m;
      if ((m = /\bweeks? (\d{1,2}) ?(-|to|through|thru) ?(\d{1,2})\b/.exec(t))) q.weeks = { from: wkOf(+m[1]), to: wkOf(+m[3]) };
      else if ((m = /\bsince week (\d{1,2})\b/.exec(t))) q.weeks = { from: wkOf(+m[1]), to: null };
      else if ((m = /\bweek (\d{1,2})\b/.exec(t))) q.weeks = { from: wkOf(+m[1]), to: wkOf(+m[1]) };
      else if ((m = /\blast (\d{1,2}) weeks\b/.exec(t))) { const w = allWeeks.slice(-(+m[1])); q.weeks = w.length ? { from: w[0], to: w[w.length - 1] } : null; }
      else if (/\blast week\b/.test(t)) { const w = allWeeks.slice(-1); q.weeks = w.length ? { from: w[0], to: w[0] } : null; }
      else if (/\bthis week\b/.test(t)) q.weeks = { from: state.currentWeek, to: state.currentWeek };
      else if (/\b(this season|all season|overall|all time)\b/.test(t)) q.weeks = null;
      else if (/\bplayoffs?|postseason\b/.test(t)) q.weeks = { from: weekKey(season, 3, 1), to: weekKey(season, 3, 9) };
      // teams (opponent after vs / against)
      const teams = [], opps = [];
      let tt = t;
      askTeamMap().forEach(([k, abbr]) => {
        const re = new RegExp(`(\\b(vs|versus|against|facing)\\s+(the\\s+)?)?\\b${glEsc(k)}\\b`);
        const mm = re.exec(tt);
        if (!mm) return;
        tt = tt.replace(re, ' ');
        const into = mm[2] ? opps : teams;
        if (!into.includes(abbr)) into.push(abbr);
      });
      if (teams.length || opps.length) { q.teams = teams.filter(x => !opps.includes(x)); q.opps = opps; }
      // players: full names, last names, typos
      const names = new Map();
      picks.forEach(p => names.set(p.athleteId, p.player));
      const found = [];
      const words = t.trim().split(/\s+/);
      names.forEach((name, id) => {
        const n = normalizePlayerKey(name), parts = n.split(' ');
        const last = parts[parts.length - 1];
        if (t.includes(` ${n} `)) { found.push({ id, name, score: 3 }); return; }
        if (last.length >= 4 && words.includes(last)) { found.push({ id, name, score: 2 }); return; }
        if (last.length >= 5 && words.some(w => w.length >= 4 && !ASK_STOP.has(w) && editDist(w, last) <= 1)) found.push({ id, name, score: 1 });
      });
      if (found.length) {
        const best = Math.max(...found.map(f => f.score));
        q.players = found.filter(f => f.score === best).map(f => ({ id: f.id, name: f.name }));
      } else reset('players', q.players);
      // intent
      if (/\bhelp\b|what can you/.test(t)) q.intent = 'help';
      else if (/\bladders?\b/.test(t)) q.intent = 'ladder';
      else if (/\bstreaks?\b/.test(t)) q.intent = 'streak';
      else if (/\b(calibrat|accurate|accuracy|model said)\b/.test(t)) q.intent = 'calibration';
      else if (/\b(best|top) (players?|hitters?)\b|\bwho (hit|cashed)\b/.test(t)) q.intent = 'bestPlayers';
      else if (/\bworst (players?)?\b|\bwho miss/.test(t)) q.intent = 'worstPlayers';
      else if (/\b(by|per|each) market\b|\bmarkets\b|\bwhich (stat|market)/.test(t)) q.intent = 'markets';
      else if (/\b(by|per|each) team\b|\bwhich teams?\b/.test(t)) q.intent = 'teams';
      else if (/\b(by|per|each) week\b|\bweekly|trend\b/.test(t)) q.intent = 'weeks';
      else if (/\b(list|show|which picks|what picks)\b/.test(t) || q.result) q.intent = 'list';
      return q;
    }
    function askFilterFn(q) {
      return (p) => {
        if (q.players.length && !q.players.some(x => x.id === String(p.athleteId))) return false;
        if (q.teams.length && !q.teams.includes(p.team)) return false;
        if (q.opps.length && !q.opps.includes(p.opp)) return false;
        if (q.markets.length && !q.markets.includes(p.market)) return false;
        if (q.grades.length && !q.grades.includes(p.grade)) return false;
        if (q.source && p.source !== q.source) return false;
        if (q.gold && !p.gold) return false;
        if (q.rank === 'top15' && !(+p.autoRank <= 15)) return false;
        if (q.rank === 'r16' && !(+p.autoRank > 15)) return false;
        if (q.rank && q.rank.startsWith('#') && +p.autoRank !== +q.rank.slice(1)) return false;
        if (q.weeks) { const o = ordOfWeekKey(p.weekKey); if (q.weeks.from && o < ordOfWeekKey(q.weeks.from)) return false; if (q.weeks.to && o > ordOfWeekKey(q.weeks.to)) return false; }
        if (q.result === 'Hit' && p.status !== 'Hit') return false;
        if ((q.result === 'Miss' || q.result === 'near') && p.status !== 'Miss') return false;
        return true;
      };
    }
    function askDescribe(q) {
      const parts = [];
      if (q.players.length) parts.push(q.players.map(x => x.name).join(' / '));
      if (q.teams.length) parts.push(q.teams.join('/') + ' players');
      if (q.opps.length) parts.push('vs ' + q.opps.join('/'));
      if (q.markets.length) parts.push(q.markets.map(marketLabel).join(', '));
      if (q.grades.length) parts.push(q.grades.join('/'));
      if (q.gold) parts.push('★ Gold Motor');
      if (q.source) parts.push(q.source);
      if (q.rank) parts.push(q.rank === 'top15' ? 'ranks 1–15' : q.rank === 'r16' ? 'ranks 16–30' : `rank ${q.rank}`);
      if (q.weeks) parts.push(q.weeks.from === q.weeks.to ? weekLabel(q.weeks.from) : `${q.weeks.from ? weekLabel(q.weeks.from) : 'start'}–${q.weeks.to ? weekLabel(q.weeks.to) : 'now'}`);
      return parts.join(' · ') || 'all tracked picks';
    }
    function askRecLine(list) {
      const r = recordOf(list);
      if (!r.n) return 'no graded picks';
      const d = r.diff * 100, band = 2 * r.se * 100;
      return `<strong class="text-white">${r.hits}-${r.miss}</strong> (${fmtPct(r.rate, 1)}) vs model ${fmtPct(r.exp, 1)} — ${Math.abs(d) <= band ? 'in line with the model (within luck)' : d > 0 ? `<span class="text-emerald-400">beat it by ${d.toFixed(1)} pts</span>` : `<span class="text-rose-400">${Math.abs(d).toFixed(1)} pts under</span>`}`;
    }
    function askAnswer(q, picks) {
      if (q.intent === 'help') return { html: 'Try: "how did receptions do?", "A++ last 4 weeks", "Chiefs players", "week 12", "best players", "by market", "near misses", "ladder", "what about rush yards?" (follow-ups keep the rest of the question).' };
      if (q.intent === 'ladder') {
        const lad = state.ladders.filter(l => !q.weeks || (ordOfWeekKey(l.weekKey) >= ordOfWeekKey(q.weeks.from || '0000-0-00') && (!q.weeks.to || ordOfWeekKey(l.weekKey) <= ordOfWeekKey(q.weeks.to))));
        const parts = ['A', 'B'].map(s => { const e = lad.filter(l => l.slot === s); const h = e.filter(l => ladderStatus(l) === 'Hit').length, m = e.filter(l => ladderStatus(l) === 'Miss').length; const exp = e.filter(l => ['Hit', 'Miss'].includes(ladderStatus(l))).reduce((a, l) => a + (l.modelAll || 0), 0); return `Ladder ${s}: <strong class="text-white">${h}-${m}</strong>${h + m ? ` (model expected ${(exp).toFixed(1)} hits)` : ''}`; });
        return { html: parts.join('<br>') };
      }
      const fn = askFilterFn(q);
      const list = picks.filter(fn);
      const desc = askDescribe(q);
      if (!list.length) return { html: `No tracked picks match <em>${escapeHtml(desc)}</em>.` };
      let html = `<div><span class="text-gray-400">${escapeHtml(desc)}:</span> ${askRecLine(list)}</div>`;
      const groupTable = (keyFn, labelFn, minN, sortFn, limit = 8) => {
        const m = new Map();
        list.filter(graded).forEach(p => { const k = keyFn(p); if (!m.has(k)) m.set(k, []); m.get(k).push(p); });
        let arr = [...m.entries()].map(([k, ps]) => ({ k, r: recordOf(ps) })).filter(x => x.r.n >= minN);
        arr.sort(sortFn);
        return arr.slice(0, limit).map(x => `<div class="flex justify-between gap-2"><span class="text-gray-300">${escapeHtml(labelFn(x.k))}</span><span class="font-mono">${x.r.hits}-${x.r.miss} (${fmtPct(x.r.rate, 0)} vs ${fmtPct(x.r.exp, 0)})</span></div>`).join('') || '<div class="text-gray-500">Not enough graded picks per group yet.</div>';
      };
      if (q.intent === 'bestPlayers' || q.intent === 'worstPlayers') {
        const best = q.intent === 'bestPlayers';
        html += `<div class="mt-1 space-y-0.5">${groupTable(p => `${p.player} (${p.team})`, k => k, 3, (a, b) => best ? (b.r.hits - b.r.exp * b.r.n) - (a.r.hits - a.r.exp * a.r.n) : (a.r.hits - a.r.exp * a.r.n) - (b.r.hits - b.r.exp * b.r.n))}</div>`;
      } else if (q.intent === 'markets') html += `<div class="mt-1 space-y-0.5">${groupTable(p => p.market, marketLabel, 1, (a, b) => b.r.n - a.r.n, 12)}</div>`;
      else if (q.intent === 'teams') html += `<div class="mt-1 space-y-0.5">${groupTable(p => p.team, k => k, 2, (a, b) => (b.r.rate || 0) - (a.r.rate || 0), 10)}</div>`;
      else if (q.intent === 'weeks') html += `<div class="mt-1 space-y-0.5">${groupTable(p => p.weekKey, k => weekLabel(k), 1, (a, b) => ordOfWeekKey(a.k) - ordOfWeekKey(b.k), 22)}</div>`;
      else if (q.intent === 'calibration') {
        const pairs = list.filter(graded).map(p => ({ p: pickP(p), y: p.status === 'Hit' ? 1 : 0 }));
        html += `<div class="mt-1 space-y-0.5">${reliabilityBuckets(pairs).filter(b => b.n).map(b => `<div class="flex justify-between"><span class="text-gray-300">model ${Math.round(b.lo * 100)}–${Math.min(100, Math.round(b.hi * 100))}%</span><span class="font-mono">${b.n} picks · hit ${fmtPct(b.hitRate, 0)}</span></div>`).join('')}</div><div class="text-gray-500">Brier ${fmtNum(brierScore(pairs), 3)} (coin flip 0.250).</div>`;
      } else if (q.intent === 'streak') {
        const byP = new Map();
        [...list].filter(graded).sort((a, b) => ordOfWeekKey(b.weekKey) - ordOfWeekKey(a.weekKey)).forEach(p => { if (!byP.has(p.player)) byP.set(p.player, []); byP.get(p.player).push(p.status); });
        const streaks = [...byP.entries()].map(([n, s]) => { let k = 0; while (k < s.length && s[k] === s[0]) k++; return { n, kind: s[0], k }; }).filter(x => x.k >= 2).sort((a, b) => b.k - a.k).slice(0, 8);
        html += `<div class="mt-1 space-y-0.5">${streaks.map(x => `<div class="flex justify-between"><span class="text-gray-300">${escapeHtml(x.n)}</span><span class="font-mono ${x.kind === 'Hit' ? 'text-emerald-400' : 'text-rose-400'}">${x.k} straight ${x.kind === 'Hit' ? 'hits' : 'misses'}</span></div>`).join('') || '<div class="text-gray-500">No streaks of 2+.</div>'}</div>`;
      } else if (q.intent === 'list' || q.players.length) {
        let rows = [...list].sort((a, b) => ordOfWeekKey(b.weekKey) - ordOfWeekKey(a.weekKey));
        if (q.result === 'near') rows = rows.filter(p => isNum(p.actual)).sort((a, b) => Math.abs(a.actual - a.line) - Math.abs(b.actual - b.line));
        html += `<div class="mt-1 space-y-0.5">${rows.slice(0, 10).map(p => `<div class="flex justify-between gap-2"><span class="text-gray-300">${escapeHtml(weekLabel(p.weekKey, true))} ${escapeHtml(p.player.split(' ').slice(-1)[0])} ${escapeHtml(fmtLine(p.side, p.line, p.market))} <span class="text-gray-500">${escapeHtml(p.grade)}</span></span><span class="font-mono ${p.status === 'Hit' ? 'text-emerald-400' : p.status === 'Miss' ? 'text-rose-400' : 'text-gray-400'}">${escapeHtml(p.status)}${isNum(p.actual) ? ` (${p.actual})` : ''}</span></div>`).join('')}${rows.length > 10 ? `<div class="text-gray-500">…and ${rows.length - 10} more.</div>` : ''}</div>`;
      }
      return { html, fn, label: desc };
    }
    function askSubmit() {
      const inp = document.getElementById('ask-input');
      const text = (inp?.value || '').trim();
      if (!text) return;
      inp.value = '';
      const q = askParse(text, state.picks, ask.prev);
      ask.prev = q;
      const a = askAnswer(q, state.picks);
      const id = uid('ask');
      ask.log.push({ id, text, a });
      if (a.fn) ask.filters = { ...(ask.filters || {}), [id]: { fn: a.fn, label: `Ask: ${a.label}` } };
      const log = document.getElementById('ask-log');
      if (!log) return;
      const q1 = document.createElement('div');
      q1.className = 'text-[11px] text-cyan-300 text-right';
      q1.textContent = text;
      const a1 = document.createElement('div');
      a1.className = 'bg-[#07090F] border border-[#1B253A] rounded-xl p-2.5 text-[11px] text-gray-300 space-y-1';
      a1.innerHTML = a.html + (a.fn ? `<div><button onclick="askShowInTable('${id}')" class="text-violet-300 hover:underline text-[11px]">Show in the table</button></div>` : '');
      log.appendChild(q1); log.appendChild(a1);
      log.scrollTop = log.scrollHeight;
    }
    function askShowInTable(id) {
      const f = ask.filters?.[id];
      if (!f) return;
      ph.askFilter = f; ph.view = 'picks'; ph.limit = 150;
      renderPropHistory();
      document.getElementById('ph-table')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    // =========================================================================
    // THEMES — "Apple" (default since v2.3: system font, grouped surfaces, light / dark / automatic),
    // "Gridiron", "Terminal" and "Van Gogh" (in the spirit of The Starry Night).
    // The Van Gogh look is CSS (a build-generated palette swap for every color the
    // app uses, plus brush texture and serif headings) and a night sky painted live
    // on a canvas behind the app: thousands of short brushstrokes that follow a
    // swirling flow field, haloed stars, a crescent moon, a cypress and a sleeping
    // village. Purely visual: nothing about the data or the model changes.
    // =========================================================================
    const THEME_KEY = STORE_KEYS.theme, THEME_MOTION_KEY = STORE_KEYS.themeMotion, APPEARANCE_KEY = STORE_KEYS.appearance;
    const THEMES = ['apple', 'gridiron', 'terminal', 'vangogh'], THEME_V2_KEY = 'ironclad.nfl.themeV2', THEME_V23_KEY = 'ironclad.nfl.themeV23';
    const THEME_NAMES = { apple: 'Apple', gridiron: 'Gridiron', terminal: 'Terminal', vangogh: 'Van Gogh' };
    const APPEARANCES = ['auto', 'light', 'dark'];
    const vg = { theme: 'apple', appearance: 'auto', mq: null, motion: true, sky: null, glow: null, raf: 0, paintJob: 0, painted: false, size: null, glows: [], resizeTimer: null, fontAsked: false, paintMs: null, last: 0 };

    function themeNow() { const t = document.documentElement.dataset.theme; return THEMES.includes(t) ? t : 'apple'; }
    function reducedMotion() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
    function readThemePrefs() {
      try {
        let t = localStorage.getItem(THEME_KEY);
        if (!localStorage.getItem(THEME_V23_KEY)) {   // v2.3: everyone gets the Apple look once; a later choice sticks
          t = 'apple';
          localStorage.setItem(THEME_KEY, t); localStorage.setItem(THEME_V23_KEY, '1'); localStorage.setItem(THEME_V2_KEY, '1');
        }
        vg.theme = THEMES.includes(t) ? t : 'apple';
        vg.motion = localStorage.getItem(THEME_MOTION_KEY) !== 'off';
        const a = localStorage.getItem(APPEARANCE_KEY);
        vg.appearance = APPEARANCES.includes(a) ? a : 'auto';
      } catch (e) { vg.theme = themeNow(); }
    }
    function initTheme() {
      readThemePrefs();
      try {   // follow the device's light / dark setting live (when Appearance is Automatic)
        vg.mq = window.matchMedia('(prefers-color-scheme: dark)');
        const on = () => { if (vg.appearance === 'auto') applyAppearance(); };
        if (vg.mq.addEventListener) vg.mq.addEventListener('change', on); else if (vg.mq.addListener) vg.mq.addListener(on);
      } catch (e) { vg.mq = null; }
      applyTheme();
    }
    function appearanceNow() {
      if (vg.appearance === 'light' || vg.appearance === 'dark') return vg.appearance;
      return vg.mq && vg.mq.matches ? 'dark' : 'light';
    }
    function redrawThemedCanvases() {
      try { if (typeof bc !== 'undefined' && bc.open) drawBrainField(); } catch (e) { /* the console redraws when it opens */ }
    }
    function applyAppearance() {
      document.documentElement.dataset.appearance = appearanceNow();
      const tc = document.querySelector('meta[name="theme-color"]');
      if (tc && themeNow() === 'apple') tc.setAttribute('content', appearanceNow() === 'dark' ? '#000000' : '#F2F2F7');
      redrawThemedCanvases();
      renderThemeControls();
    }
    function setAppearance(mode) {
      vg.appearance = APPEARANCES.includes(mode) ? mode : 'auto';
      try { localStorage.setItem(APPEARANCE_KEY, vg.appearance); } catch (e) { /* private mode */ }
      applyAppearance();
    }
    function setTheme(name) {
      vg.theme = THEMES.includes(name) ? name : 'apple';
      try { localStorage.setItem(THEME_KEY, vg.theme); } catch (e) { /* private mode: still switches for this visit */ }
      document.documentElement.classList.add('theme-switching');
      setTimeout(() => document.documentElement.classList.remove('theme-switching'), 700);
      applyTheme();
      if (typeof showToast === 'function') showToast(vg.theme === 'vangogh' ? 'Van Gogh theme on: painting the night sky…' : `${THEME_NAMES[vg.theme]} theme on.`);
    }
    function toggleTheme() { setTheme(THEMES[(THEMES.indexOf(themeNow()) + 1) % THEMES.length]); }
    function setThemeMotion(on) {
      vg.motion = !!on;
      try { localStorage.setItem(THEME_MOTION_KEY, on ? 'on' : 'off'); } catch (e) { }
      startGlow();
      renderThemeControls();
    }
    function applyTheme() {
      document.documentElement.dataset.theme = vg.theme;
      document.documentElement.dataset.appearance = appearanceNow();
      const tc = document.querySelector('meta[name="theme-color"]');   // desktop-app title bar follows the theme
      if (tc) tc.setAttribute('content', vg.theme === 'apple' ? (appearanceNow() === 'dark' ? '#000000' : '#F2F2F7') : vg.theme === 'vangogh' ? '#0B1E3F' : vg.theme === 'gridiron' ? '#0A1118' : '#07090F');
      if (vg.theme === 'vangogh') { askThemeFont(); ensureSky(); }
      else teardownSky();
      if (vg.theme === 'gridiron') ensureFieldStrip(); else teardownFieldStrip();
      redrawThemedCanvases();
      renderThemeControls();
    }
    function askThemeFont() {
      if (vg.fontAsked) return;
      vg.fontAsked = true;
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,700;0,9..144,800;1,9..144,600&display=swap';
      document.head.appendChild(l);
    }
    function renderThemeControls() {
      const t = themeNow();
      THEMES.forEach(k => {
        const b = document.getElementById(`theme-btn-${k}`);
        if (b) { b.className = t === k ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-500 text-[#07090F] transition' : 'px-2.5 py-1 rounded-lg text-[11px] font-semibold text-gray-400 hover:text-white transition'; b.setAttribute('aria-pressed', String(t === k)); }
      });
      const m = document.getElementById('theme-motion');
      if (m) { m.checked = vg.motion; m.disabled = t === 'terminal' || t === 'apple'; }
      APPEARANCES.forEach(k => {
        const b = document.getElementById(`ap-btn-${k}`);
        if (b) { b.className = vg.appearance === k ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-500 text-[#07090F] transition' : 'px-2.5 py-1 rounded-lg text-[11px] font-semibold text-gray-400 hover:text-white transition'; b.setAttribute('aria-pressed', vg.appearance === k ? 'true' : 'false'); }
      });
      const ar = document.getElementById('appearance-row');
      if (ar) ar.classList.toggle('hidden', t !== 'apple');
      const ml = document.getElementById('theme-motion-label');
      if (ml) { ml.classList.toggle('opacity-40', t === 'terminal' || t === 'apple'); ml.textContent = t === 'gridiron' ? 'Stadium lights & motion' : t === 'apple' ? 'Animations' : 'Twinkling stars'; ml.title = t === 'vangogh' ? 'Twinkling stars' : t === 'gridiron' ? 'The stadium lights coming up, and the brain chart' : t === 'apple' ? 'The Apple look keeps motion to the system minimum' : 'The Terminal theme has no animations'; }
      const hb = document.getElementById('theme-toggle');
      if (hb) { const nx = THEMES[(THEMES.indexOf(t) + 1) % THEMES.length]; hb.title = `Switch to the ${THEME_NAMES[nx]} theme`; hb.setAttribute('aria-label', hb.title); }
    }

    // ---------------------------------------------------------------- canvas lifecycle
    function ensureSky() {
      if (!document.body) return;
      if (!vg.sky) {
        vg.sky = document.createElement('canvas'); vg.sky.id = 'vg-sky';
        vg.glow = document.createElement('canvas'); vg.glow.id = 'vg-glow';
        [vg.sky, vg.glow].forEach(c => { c.setAttribute('aria-hidden', 'true'); c.setAttribute('role', 'presentation'); });
        document.body.prepend(vg.glow);
        document.body.prepend(vg.sky);
        window.addEventListener('resize', onSkyResize, { passive: true });
        document.addEventListener('visibilitychange', startGlow);
      }
      paintSky(false);
    }
    function teardownSky() {
      cancelAnimationFrame(vg.raf); vg.raf = 0; vg.paintJob++;
      if (vg.sky) vg.sky.remove();
      if (vg.glow) vg.glow.remove();
      vg.sky = vg.glow = null; vg.size = null; vg.painted = false;
      window.removeEventListener('resize', onSkyResize);
      document.removeEventListener('visibilitychange', startGlow);
    }
    function onSkyResize() {
      clearTimeout(vg.resizeTimer);
      vg.resizeTimer = setTimeout(() => paintSky(false), 280);
    }
    function skyViewport() {
      const W = Math.max(320, Math.round(document.documentElement.clientWidth || window.innerWidth || 1024));
      const H = Math.max(480, Math.round(Math.max(window.innerHeight || 0, (window.visualViewport && window.visualViewport.height) || 0) || 768));
      return { W, H };
    }
    function paintSky(force) {
      if (!vg.sky) return;
      const { W, H } = skyViewport();
      // Phones resize the viewport as the address bar slides; only repaint for real changes.
      if (!force && vg.size && vg.size.W === W && Math.abs(vg.size.H - H) / vg.size.H < 0.2) return;
      vg.size = { W, H };
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      [vg.sky, vg.glow].forEach(c => { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.height = `${H}px`; });
      const ctx = vg.sky.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const scene = starryScene(W, H);
      vg.glows = scene.glows; vg.dpr = dpr;
      const steps = starryPaintSteps(ctx, scene);
      const job = ++vg.paintJob;
      const instant = !vg.motion || reducedMotion() || document.hidden;
      const t0 = performance.now();
      vg.painted = false;
      vg.sky.classList.remove('vg-ready');
      const run = () => {
        if (job !== vg.paintJob) return;
        const s = performance.now();
        while (steps.length && (instant || performance.now() - s < 14)) steps.shift()();
        if (steps.length) { requestAnimationFrame(run); return; }
        vg.painted = true; vg.paintMs = Math.round(performance.now() - t0);
        vg.sky.classList.add('vg-ready');
        startGlow();
      };
      if (instant) run(); else requestAnimationFrame(run);
    }

    // ---------------------------------------------------------------- the painting (pure: same size -> same picture)
    const VG_SKY = ['#10295E', '#153170', '#1A3A7C', '#1F4388', '#244C95', '#0D2352', '#2A549F', '#1B3D80', '#305CA6', '#183676'];
    const VG_SKY_LIGHT = ['#3C68B2', '#4E7CC0', '#6390CE', '#7BA4D8', '#5A87C8'];
    const VG_SWIRL = ['#9EC2E8', '#C7DCF0', '#6F9BD6', '#E3ECF1', '#8DB2DE', '#A6CDD8', '#B9D4EC', '#5F8ECE'];
    const VG_TEAL = ['#3E7C90', '#4A8A8C', '#2F6C86'];
    const VG_CORE = ['#FFF8D8', '#FDEBA2', '#FAE07A', '#FFFDF2'];
    const VG_HALO = ['#F6CC43', '#EEB82D', '#F8DD76', '#E9C44C', '#FFF1B5', '#F3D15C'];
    const VG_RING = ['#CFE1F3', '#E9E3B9', '#A3C5E8', '#F4E8B2', '#86ADDC', '#DCE8F2'];
    const VG_MOON_HALO = ['#F3B33A', '#F7C94E', '#EFA232', '#FAD970', '#F6BC45'];
    const VG_HILL = ['#1B2F5E', '#223A6B', '#2A4577', '#1F3550', '#2C4A62', '#365470', '#18284D', '#2E4F49', '#26445A'];
    const VG_GROUND = ['#142446', '#1A2D52', '#1E3552', '#203A4A', '#162A3E', '#25403F'];
    const VG_CYPRESS = ['#0A120D', '#0E1912', '#13211A', '#18291D', '#1E3222', '#243A25', '#2E3F22', '#3A3520', '#231E15', '#121F26', '#18262F', '#0C161A'];
    const VG_CYPRESS_LIGHT = ['#3E5A33', '#4B6A3C', '#56703A', '#36524A'];
    const VG_RIDGE = ['#35588C', '#3E6494', '#4A7099', '#2F4F7E', '#557C9E'];

    function vgRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
    function vgPick(arr, r) { return arr[Math.min(arr.length - 1, Math.floor(r * arr.length))]; }
    function vgShade(hex, f) {
      const n = parseInt(hex.slice(1), 16);
      let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
      if (f < 0) { r *= 1 + f; g *= 1 + f; b *= 1 + f; } else { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
      return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
    }

    function starryScene(W, H) {
      const portrait = W < H * 0.85;
      const D = Math.sqrt(W * H);
      const cell = Math.max(5.5, Math.min(11, D / 150));
      const horizon = portrait ? 0.79 : 0.74;
      const horizonAt = (x) => H * (horizon + 0.035 * Math.sin((x / W) * 5.3 + 0.6) + 0.018 * Math.sin((x / W) * 12.7 + 2.1) - (portrait ? 0 : 0.03 * Math.exp(-(((x / W) - 0.88) ** 2) / 0.01)));
      const P = (fx, fy, r, kind = 'star') => ({ x: fx * W, y: fy * H, R: r * D, kind });
      const glows = portrait
        ? [P(0.80, 0.10, 0.060, 'moon'), P(0.12, 0.07, 0.024), P(0.36, 0.15, 0.021), P(0.58, 0.05, 0.018), P(0.90, 0.27, 0.020), P(0.20, 0.33, 0.019), P(0.68, 0.37, 0.021), P(0.44, 0.50, 0.016), P(0.88, 0.56, 0.016), P(0.14, 0.60, 0.015), P(0.55, 0.66, 0.013)]
        : [P(0.87, 0.14, 0.042, 'moon'), P(0.06, 0.10, 0.017), P(0.19, 0.22, 0.014), P(0.31, 0.08, 0.019), P(0.47, 0.13, 0.012), P(0.62, 0.20, 0.018), P(0.73, 0.07, 0.013), P(0.94, 0.38, 0.013), P(0.80, 0.45, 0.017), P(0.11, 0.45, 0.013), P(0.27, 0.58, 0.011), P(0.66, 0.54, 0.012), P(0.52, 0.47, 0.010)];
      const vort = portrait
        ? [{ x: 0.40 * W, y: 0.29 * H, R: 0.36 * W, s: 1.0 }, { x: 0.66 * W, y: 0.21 * H, R: 0.26 * W, s: -0.85 }, { x: 0.30 * W, y: 0.52 * H, R: 0.22 * W, s: 0.6 }]
        : [{ x: 0.36 * W, y: 0.37 * H, R: 0.16 * W, s: 1.0 }, { x: 0.53 * W, y: 0.30 * H, R: 0.13 * W, s: -0.9 }, { x: 0.19 * W, y: 0.63 * H, R: 0.08 * W, s: 0.55 }, { x: 0.70 * W, y: 0.62 * H, R: 0.07 * W, s: -0.45 }];
      // cypress: a dark flame rising from the bottom-left
      const cyp = portrait ? { x: 0.13 * W, top: 0.36 * H, hw: 0.11 * W } : { x: 0.10 * W, top: 0.13 * H, hw: 0.055 * W };
      cyp.halfWidthAt = (y) => {
        const t = clamp((y - cyp.top) / (H - cyp.top), 0, 1);           // 0 at the tip, 1 at the ground
        return cyp.hw * (0.02 + 0.98 * Math.pow(t, 0.78)) * (1 + 0.22 * Math.sin(t * 17 + 1.3) + 0.1 * Math.sin(t * 37 + 0.5));
      };
      cyp.centerAt = (y) => { const t = clamp((y - cyp.top) / (H - cyp.top), 0, 1); return cyp.x + cyp.hw * 0.5 * Math.sin(t * 6.2 + 0.4) * (1 - t * 0.6) + cyp.hw * 0.35 * (1 - t) * (1 - t); };
      // stars hidden behind the cypress would shine through it: leave them out
      const behindCypress = (g) => g.y > cyp.top - g.R && Math.abs(g.x - cyp.centerAt(g.y)) < cyp.halfWidthAt(g.y) + g.R * 1.5;
      const visible = glows.filter(g => g.kind === 'moon' || !behindCypress(g));
      // a distant ridge behind the hills
      const ridgeAt = (x) => horizonAt(x) - H * (0.035 + 0.03 * Math.sin((x / W) * 3.1 + 2.2) + 0.012 * Math.sin((x / W) * 9.4));
      return { W, H, D, cell, portrait, horizonAt, ridgeAt, glows: visible, vort, cyp, seed: 1853 };
    }

    function starryField(sc, x, y) {
      const { W, H } = sc;
      let vx = 1, vy = 0.22 * Math.sin((x / W) * 8.5 + (y / H) * 4.2) + 0.12 * Math.sin((y / H) * 13 + 1.7);
      for (const v of sc.vort) {
        const dx = x - v.x, dy = y - v.y, d2 = dx * dx + dy * dy;
        const fall = Math.exp(-d2 / (2 * v.R * v.R));
        if (fall < 0.01) continue;
        const d = Math.sqrt(d2) + 1e-6;
        const t = v.s * fall * 2.4, pull = Math.abs(v.s) * fall * 0.28;
        vx += (-dy / d) * t - (dx / d) * pull; vy += (dx / d) * t - (dy / d) * pull;
      }
      for (const g of sc.glows) {
        const dx = x - g.x, dy = y - g.y, d2 = dx * dx + dy * dy, R = g.R * (g.kind === 'moon' ? 2.6 : 3.0);
        if (d2 > 4 * R * R) continue;
        const d = Math.sqrt(d2) + 1e-6, fall = 3.2 * Math.exp(-d2 / (R * R));
        vx += (-dy / d) * fall; vy += (dx / d) * fall;
      }
      const m = Math.hypot(vx, vy) || 1;
      return [vx / m, vy / m];
    }
    function starryNearest(sc, x, y) {
      let best = null;
      for (const g of sc.glows) { const d = Math.hypot(x - g.x, y - g.y) / g.R; if (!best || d < best.d) best = { g, d }; }
      return best;
    }
    function starrySkyColor(sc, x, y, rng) {
      const n = starryNearest(sc, x, y);
      if (n) {
        const moon = n.g.kind === 'moon';
        if (n.d < 1.05) return vgPick(VG_CORE, rng());
        if (n.d < 2.0) return vgPick(moon ? VG_MOON_HALO : VG_HALO, rng());
        if (n.d < 2.75) return vgPick(moon ? VG_MOON_HALO.concat(VG_RING) : VG_RING, rng());
        if (n.d < 3.4 && rng() < 0.55) return vgPick(VG_SKY_LIGHT, rng());
      }
      for (const v of sc.vort) {
        const d = Math.hypot(x - v.x, y - v.y) / v.R;
        if (d < 1.0 && rng() < 0.62 * (1 - d * 0.75)) return vgPick(VG_SWIRL, rng());
      }
      const toHorizon = (sc.horizonAt(x) - y) / sc.H;
      if (toHorizon < 0.09 && rng() < 0.75 - toHorizon * 5) return vgPick(VG_SKY_LIGHT, rng());
      const r = rng();
      if (r < 0.035) return vgPick(VG_TEAL, rng());
      if (r < 0.12) return vgPick(VG_SKY_LIGHT, rng());
      return vgPick(VG_SKY, rng());
    }
    function starryTrace(sc, x, y, len, steps, dirFn) {
      const pts = [];
      let px = x, py = y;
      // start half a stroke "behind" so strokes are centred on their seed point
      const back = [];
      for (let i = 0; i < steps / 2; i++) { const [dx, dy] = dirFn(px, py); px -= dx * len / steps; py -= dy * len / steps; back.push(px, py); }
      for (let i = back.length - 2; i >= 0; i -= 2) pts.push(back[i], back[i + 1]);
      px = x; py = y; pts.push(px, py);
      for (let i = 0; i < steps / 2; i++) { const [dx, dy] = dirFn(px, py); px += dx * len / steps; py += dy * len / steps; pts.push(px, py); }
      return pts;
    }
    // Draw strokes in buckets of the same color and width (fast), with a shadow, the paint and a ridge highlight (impasto)
    function starryStrokeBatch(ctx, strokes, { shadow = 0.5, ridge = 0.45, alpha = 0.95 } = {}) {
      const buckets = new Map();
      for (const s of strokes) {
        const wk = Math.round(s.w * 2) / 2;
        const key = `${s.c}|${wk}`;
        let b = buckets.get(key);
        if (!b) { b = { c: s.c, w: wk, path: new Path2D(), hi: new Path2D() }; buckets.set(key, b); }
        const p = s.pts;
        b.path.moveTo(p[0], p[1]);
        for (let i = 2; i < p.length; i += 2) b.path.lineTo(p[i], p[i + 1]);
        if (s.hi) { b.hi.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) b.hi.lineTo(p[i], p[i + 1]); }
      }
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const list = [...buckets.values()];
      if (shadow) {
        ctx.globalAlpha = shadow;
        ctx.save(); ctx.translate(0.7, 0.9);
        list.forEach(b => { ctx.strokeStyle = vgShade(b.c, -0.42); ctx.lineWidth = b.w + 1.3; ctx.stroke(b.path); });
        ctx.restore();
      }
      ctx.globalAlpha = alpha;
      list.forEach(b => { ctx.strokeStyle = b.c; ctx.lineWidth = b.w; ctx.stroke(b.path); });
      if (ridge) {
        ctx.globalAlpha = ridge;
        ctx.save(); ctx.translate(-0.45, -0.55);
        list.forEach(b => { ctx.strokeStyle = vgShade(b.c, 0.38); ctx.lineWidth = Math.max(0.8, b.w * 0.3); ctx.stroke(b.hi); });
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    function vgShuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

    // Returns the painting as a list of small steps, so it can be spread across frames.
    function starryPaintSteps(ctx, sc) {
      const { W, H, cell } = sc;
      const rng = vgRng(sc.seed);
      const steps = [];
      // 1) underpainting: sky gradient, warm glows, dark ground
      steps.push(() => {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#0B2257'); g.addColorStop(0.45, '#17377A'); g.addColorStop(0.72, '#2B579F'); g.addColorStop(0.8, '#183062'); g.addColorStop(1, '#0B1838');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        sc.glows.forEach(s => {
          const r = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.R * 3.2);
          r.addColorStop(0, 'rgba(255,240,180,0.85)'); r.addColorStop(0.35, 'rgba(242,196,70,0.55)'); r.addColorStop(1, 'rgba(242,196,70,0)');
          ctx.fillStyle = r; ctx.fillRect(s.x - s.R * 3.2, s.y - s.R * 3.2, s.R * 6.4, s.R * 6.4);
        });
        ctx.beginPath(); ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 8) ctx.lineTo(x, sc.horizonAt(x));
        ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = '#16294F'; ctx.fill();
      });
      // 2) sky strokes, following the swirling field
      const sky = [];
      for (let gy = -cell; gy < H; gy += cell) {
        for (let gx = -cell; gx < W + cell; gx += cell) {
          const x = gx + rng() * cell, y = gy + rng() * cell;
          if (y > sc.horizonAt(x) + cell * 0.5) continue;
          const near = starryNearest(sc, x, y);
          const close = near && near.d < 3.0;
          const len = cell * (close ? 1.35 + rng() * 0.8 : 1.8 + rng() * 1.4);
          sky.push({ x, y, len, w: cell * (close ? 0.5 + rng() * 0.25 : 0.58 + rng() * 0.34), hi: rng() < 0.45, c: starrySkyColor(sc, x, y, rng) });
        }
      }
      vgShuffle(sky, rng);
      const traceSky = (s) => { s.pts = starryTrace(sc, s.x, s.y, s.len, 4, (px, py) => starryField(sc, px, py)); return s; };
      for (let i = 0; i < sky.length; i += 1500) { const chunk = sky.slice(i, i + 1500); steps.push(() => starryStrokeBatch(ctx, chunk.map(traceSky))); }
      // 3) halos painted again on top so the rings read clearly
      const halo = [];
      sc.glows.forEach(g => {
        const rings = g.kind === 'moon' ? 5 : 4;
        for (let k = 0; k < rings; k++) {
          const rr = g.R * (0.75 + k * 0.48);
          const n = Math.max(10, Math.round((2 * Math.PI * rr) / (cell * 1.1)));
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + rng() * 0.3;
            const x = g.x + Math.cos(a) * rr * (0.94 + rng() * 0.12), y = g.y + Math.sin(a) * rr * (0.94 + rng() * 0.12);
            const c = k === 0 ? vgPick(VG_CORE, rng()) : k < 3 ? vgPick(g.kind === 'moon' ? VG_MOON_HALO : VG_HALO, rng()) : vgPick(g.kind === 'moon' ? VG_MOON_HALO.concat(VG_RING) : VG_RING, rng());
            halo.push({ x, y, len: cell * (1.1 + rng() * 0.8), w: cell * (0.45 + rng() * 0.2), hi: rng() < 0.6, c, g });
          }
        }
      });
      steps.push(() => starryStrokeBatch(ctx, halo.map(s => {
        s.pts = starryTrace(sc, s.x, s.y, s.len, 3, (px, py) => { const dx = px - s.g.x, dy = py - s.g.y, d = Math.hypot(dx, dy) || 1; return [-dy / d, dx / d]; });
        return s;
      }), { shadow: 0.35 }));
      // 4) a distant ridge, then the hills: strokes along the land's contour
      const ridge = [];
      for (let gy = 0; gy < H; gy += cell * 0.9) {
        for (let gx = -cell; gx < W + cell; gx += cell * 1.2) {
          const x = gx + rng() * cell, y = gy + rng() * cell;
          if (y < sc.ridgeAt(x) || y > sc.horizonAt(x) + cell) continue;
          ridge.push({ x, y, len: cell * (2.2 + rng() * 1.6), w: cell * (0.55 + rng() * 0.3), hi: rng() < 0.4, c: vgPick(VG_RIDGE, rng()) });
        }
      }
      const ridgeDir = (px, py) => { const s = (sc.ridgeAt(px + 4) - sc.ridgeAt(px - 4)) / 8; const m = Math.hypot(1, s); return [1 / m, s / m]; };
      steps.push(() => {
        ctx.beginPath(); ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 8) ctx.lineTo(x, sc.ridgeAt(x));
        ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = '#2C4C80'; ctx.fill();
        starryStrokeBatch(ctx, ridge.map(s => { s.pts = starryTrace(sc, s.x, s.y, s.len, 4, ridgeDir); return s; }), { ridge: 0.35 });
        ctx.beginPath(); ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 8) ctx.lineTo(x, sc.horizonAt(x));
        ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = '#16294F'; ctx.fill();
      });
      const hills = [];
      for (let gy = 0; gy < H; gy += cell * 0.9) {
        for (let gx = -cell; gx < W + cell; gx += cell * 1.1) {
          const x = gx + rng() * cell, y = gy + rng() * cell;
          const top = sc.horizonAt(x);
          if (y < top - cell * 0.3) continue;
          const depth = (y - top) / Math.max(1, H - top);
          const crest = depth < 0.06 && rng() < 0.6;
          hills.push({ x, y, len: cell * (2.0 + rng() * 1.8), w: cell * (0.6 + rng() * 0.35), hi: rng() < 0.35,
            c: crest ? vgPick(VG_RIDGE, rng()) : depth < 0.35 ? vgPick(VG_HILL, rng()) : vgPick(VG_GROUND, rng()), depth });
        }
      }
      // contour lines bend more as they come forward
      const hillDir = (px, py) => {
        const top = sc.horizonAt(px), depth = clamp((py - top) / Math.max(1, H - top), 0, 1);
        const s = (sc.horizonAt(px + 4) - sc.horizonAt(px - 4)) / 8 * (1 - depth) + 0.35 * depth * Math.sin(px / W * 9 + py / H * 7);
        const m = Math.hypot(1, s); return [1 / m, s / m];
      };
      for (let i = 0; i < hills.length; i += 1500) { const chunk = hills.slice(i, i + 1500); steps.push(() => starryStrokeBatch(ctx, chunk.map(s => { s.pts = starryTrace(sc, s.x, s.y, s.len, 4, hillDir); return s; }), { ridge: 0.25 })); }
      // 5) the village, asleep in the valley, with a church spire and lit windows
      steps.push(() => starryVillage(ctx, sc, vgRng(sc.seed + 7)));
      // 6) the cypress
      steps.push(() => starryCypress(ctx, sc, vgRng(sc.seed + 11)));
      // 7) star cores and the crescent moon
      steps.push(() => {
        const rng = vgRng(sc.seed + 23);
        sc.glows.forEach(g => {
          if (g.kind === 'moon') return;
          const r = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, g.R * 1.15);
          r.addColorStop(0, 'rgba(255,253,240,1)'); r.addColorStop(0.45, 'rgba(252,232,140,0.95)'); r.addColorStop(1, 'rgba(246,204,67,0)');
          ctx.fillStyle = r; ctx.beginPath(); ctx.arc(g.x, g.y, g.R * 1.15, 0, Math.PI * 2); ctx.fill();
        });
        const m = sc.glows.find(g => g.kind === 'moon');
        if (m) {
          ctx.save();
          ctx.beginPath(); ctx.arc(m.x, m.y, m.R, 0, Math.PI * 2); ctx.clip();
          const disc = ctx.createRadialGradient(m.x + m.R * 0.3, m.y - m.R * 0.2, m.R * 0.1, m.x, m.y, m.R);
          disc.addColorStop(0, '#F0A83A'); disc.addColorStop(1, '#D9822A');
          ctx.fillStyle = disc; ctx.fillRect(m.x - m.R, m.y - m.R, m.R * 2, m.R * 2);
          const lit = ctx.createRadialGradient(m.x - m.R * 0.45, m.y + m.R * 0.1, m.R * 0.1, m.x - m.R * 0.2, m.y, m.R * 1.1);
          lit.addColorStop(0, '#FFF6CC'); lit.addColorStop(0.55, '#FBDD72'); lit.addColorStop(1, '#F5C04A');
          ctx.fillStyle = lit; ctx.beginPath(); ctx.arc(m.x, m.y, m.R, 0, Math.PI * 2); ctx.fill();
          const shade = ctx.createRadialGradient(m.x + m.R * 0.6, m.y - m.R * 0.25, m.R * 0.1, m.x + m.R * 0.55, m.y - m.R * 0.2, m.R * 0.85);
          shade.addColorStop(0, '#E9A038'); shade.addColorStop(1, '#D7832C');
          ctx.fillStyle = shade; ctx.beginPath(); ctx.arc(m.x + m.R * 0.58, m.y - m.R * 0.22, m.R * 0.78, 0, Math.PI * 2); ctx.fill();
          // dabs of paint on the disc
          for (let i = 0; i < 14; i++) {
            const a = rng() * Math.PI * 2, rr = rng() * m.R * 0.85;
            ctx.strokeStyle = vgPick(['#F7C24C', '#EFA33A', '#FBE08A', '#E48C2E'], rng()); ctx.lineWidth = Math.max(1, cell * 0.3); ctx.globalAlpha = 0.6;
            ctx.beginPath(); ctx.arc(m.x, m.y, rr, a, a + 0.4); ctx.stroke();
          }
          ctx.globalAlpha = 1;
          ctx.restore();
          ctx.lineCap = 'round';
          for (let i = 0; i < 9; i++) {
            const a0 = 1.7 + i * 0.16, rr = m.R * (0.82 + (i % 3) * 0.06);
            ctx.strokeStyle = i % 2 ? '#FBE08A' : '#F0A93A'; ctx.lineWidth = Math.max(1.2, cell * 0.35); ctx.globalAlpha = 0.85;
            ctx.beginPath(); ctx.arc(m.x, m.y, rr, a0, a0 + 0.5); ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
      });
      // 8) vignette, so the edges sink back behind the app
      steps.push(() => {
        const v = ctx.createRadialGradient(W / 2, H * 0.42, Math.min(W, H) * 0.25, W / 2, H * 0.45, Math.max(W, H) * 0.82);
        v.addColorStop(0, 'rgba(4,10,26,0)'); v.addColorStop(1, 'rgba(4,10,26,0.5)');
        ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
      });
      return steps;
    }

    function starryVillage(ctx, sc, rng) {
      const { W, H, cell } = sc;
      const x0 = (sc.portrait ? 0.30 : 0.38) * W, x1 = 0.985 * W;
      const base = (x) => sc.horizonAt(x) + H * (sc.portrait ? 0.075 : 0.09);
      const houses = [];
      for (let x = x0; x < x1;) {
        const w = W * (sc.portrait ? 0.05 : 0.022) * (0.75 + rng() * 0.7);
        const h = H * (sc.portrait ? 0.018 : 0.026) * (0.7 + rng() * 0.8);
        houses.push({ x, w, h, y: base(x + w / 2) + rng() * H * 0.03, roof: rng() < 0.6 ? 'gable' : 'slope' });
        x += w * (0.55 + rng() * 0.7);
      }
      houses.sort((a, b) => a.y - b.y);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      const churchX = (sc.portrait ? 0.62 : 0.6) * W;
      const drawHouse = (hs) => {
        const { x, w, h, y } = hs, top = y - h, rh = h * 0.55;
        ctx.beginPath();
        ctx.moveTo(x, y); ctx.lineTo(x, top);
        if (hs.roof === 'gable') { ctx.lineTo(x + w / 2, top - rh); ctx.lineTo(x + w, top); }
        else { ctx.lineTo(x + w, top - rh * 0.6); ctx.lineTo(x + w, top); }
        ctx.lineTo(x + w, y); ctx.closePath();
        const wall = vgPick(['#2F4470', '#3B4F7A', '#34496F', '#425883', '#293D66'], rng());
        ctx.fillStyle = wall; ctx.fill();
        ctx.save(); ctx.clip();
        for (let i = 0; i < 7; i++) {   // brush marks on the wall
          const bx = x + rng() * w, by = top - rh + rng() * (h + rh);
          ctx.strokeStyle = vgShade(wall, rng() < 0.5 ? 0.18 : -0.25); ctx.lineWidth = Math.max(1, cell * 0.35);
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + (rng() - 0.5) * cell * 0.6, by + cell * (0.8 + rng())); ctx.stroke();
        }
        ctx.restore();
        ctx.strokeStyle = '#0C1630'; ctx.lineWidth = Math.max(1, cell * 0.22);
        ctx.stroke();
        ctx.save(); ctx.translate((rng() - 0.5) * 1.2, (rng() - 0.5) * 1.2); ctx.globalAlpha = 0.5; ctx.stroke(); ctx.restore();
        // roof strokes
        ctx.strokeStyle = vgPick(['#1C2B52', '#22345E', '#2A2A4A'], rng()); ctx.lineWidth = Math.max(1, cell * 0.3);
        ctx.beginPath(); ctx.moveTo(x + 1, top - 1); ctx.lineTo(hs.roof === 'gable' ? x + w / 2 : x + w - 1, top - (hs.roof === 'gable' ? rh : rh * 0.6) + 1); ctx.stroke();
        // lit windows
        const nWin = rng() < 0.75 ? 1 + Math.floor(rng() * 2) : 0;
        for (let i = 0; i < nWin; i++) {
          const ww = Math.max(2, w * 0.16), wx = x + w * (0.2 + 0.45 * i) + rng() * w * 0.1, wy = top + h * (0.3 + rng() * 0.25);
          ctx.save(); ctx.shadowColor = 'rgba(250,210,90,0.8)'; ctx.shadowBlur = cell * 0.9;
          ctx.fillStyle = vgPick(['#F7D35C', '#F4C34A', '#FBE48C'], rng()); ctx.fillRect(wx, wy, ww, ww * 1.1); ctx.restore();
        }
      };
      houses.filter(hs => hs.x + hs.w < churchX - W * 0.01 || hs.x > churchX + W * 0.03).forEach(drawHouse);
      // church: nave + tall spire
      const cy = base(churchX) + H * 0.012, cw = W * (sc.portrait ? 0.06 : 0.03), ch = H * 0.04;
      ctx.fillStyle = '#26365F'; ctx.strokeStyle = '#0B1430'; ctx.lineWidth = Math.max(1, cell * 0.2);
      ctx.beginPath(); ctx.rect(churchX, cy - ch, cw, ch); ctx.fill(); ctx.stroke();
      const sx = churchX + cw * 0.3, sw = cw * 0.4, sh = H * (sc.portrait ? 0.09 : 0.13);
      ctx.beginPath(); ctx.moveTo(sx, cy - ch); ctx.lineTo(sx + sw / 2, cy - ch - sh); ctx.lineTo(sx + sw, cy - ch); ctx.closePath();
      ctx.fillStyle = '#1D2B52'; ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#3E5A8C'; ctx.lineWidth = Math.max(1, cell * 0.22);
      ctx.beginPath(); ctx.moveTo(sx + sw * 0.5, cy - ch - sh * 0.95); ctx.lineTo(sx + sw * 0.35, cy - ch - sh * 0.1); ctx.stroke();
      // a few trees between the houses
      for (let i = 0; i < (sc.portrait ? 4 : 8); i++) {
        const tx = x0 + rng() * (x1 - x0), ty = base(tx) + H * 0.035, tr = cell * (1.2 + rng());
        ctx.fillStyle = vgPick(['#1C3324', '#22402C', '#1A2E3A'], rng()); ctx.beginPath(); ctx.ellipse(tx, ty - tr, tr * 0.8, tr * 1.3, 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    function starryCypress(ctx, sc, rng) {
      const { H, cell } = sc, c = sc.cyp;
      // silhouette first
      ctx.beginPath();
      for (let y = c.top; y <= H; y += 6) ctx.lineTo(c.centerAt(y) - c.halfWidthAt(y), y);
      for (let y = H; y >= c.top; y -= 6) ctx.lineTo(c.centerAt(y) + c.halfWidthAt(y), y);
      ctx.closePath();
      ctx.fillStyle = '#0F1C15'; ctx.fill();
      // upward, wavering strokes inside the flame
      const strokes = [];
      const n = Math.round(((H - c.top) * c.hw * 1.4) / (cell * cell * 0.55));
      for (let i = 0; i < n; i++) {
        const y = c.top + rng() * (H - c.top);
        const hw = c.halfWidthAt(y), cx = c.centerAt(y);
        const x = cx + (rng() * 2 - 1) * hw * 0.95;
        strokes.push({ x, y, len: cell * (2.8 + rng() * 3.2), w: cell * (0.55 + rng() * 0.45), hi: rng() < 0.3, c: rng() < 0.07 ? vgPick(VG_CYPRESS_LIGHT, rng()) : vgPick(VG_CYPRESS, rng()), ph: rng() * 6 });
      }
      starryStrokeBatch(ctx, strokes.map(s => {
        s.pts = starryTrace(sc, s.x, s.y, s.len, 4, (px, py) => {
          const t = (py - c.top) / (H - c.top);
          const lean = (px - c.centerAt(py)) / Math.max(1, c.halfWidthAt(py));
          const dx = 0.6 * Math.sin(t * 14 + s.ph + px * 0.02) - lean * 0.3, dy = -1;
          const m = Math.hypot(dx, dy); return [dx / m, dy / m];
        });
        return s;
      }), { shadow: 0.6, ridge: 0.14 });
      // flame tongues licking out of the edges, and a curl at the tip
      ctx.lineCap = 'round';
      for (let side = -1; side <= 1; side += 2) {
        for (let y = c.top + cell * 2; y < H; y += cell * (1.3 + rng())) {
          const hw = c.halfWidthAt(y), x = c.centerAt(y) + side * hw * 0.9;
          const reach = cell * (1.2 + rng() * 1.6) * Math.min(1, hw / (cell * 2));
          ctx.strokeStyle = vgPick(['#14261A', '#1E3524', '#0E1912', '#2A3F27', '#172433'], rng());
          ctx.lineWidth = cell * (0.45 + rng() * 0.35);
          ctx.beginPath(); ctx.moveTo(x, y + cell);
          ctx.bezierCurveTo(x + side * reach, y, x + side * reach * 0.2, y - cell * 2.2, x + side * reach * 0.9, y - cell * 3.4);
          ctx.stroke();
        }
      }
      ctx.strokeStyle = '#101D15'; ctx.lineWidth = cell * 0.6;
      ctx.beginPath(); ctx.moveTo(c.centerAt(c.top + cell * 3), c.top + cell * 3);
      ctx.bezierCurveTo(c.centerAt(c.top) + cell, c.top + cell, c.centerAt(c.top) - cell * 0.5, c.top - cell * 1.5, c.centerAt(c.top) + cell * 0.8, c.top - cell * 2.6);
      ctx.stroke();
    }

    // ---------------------------------------------------------------- twinkling: soft glows and slowly turning halos
    function startGlow() {
      cancelAnimationFrame(vg.raf); vg.raf = 0;
      if (!vg.glow || !vg.painted) return;
      const animate = vg.motion && !reducedMotion() && !document.hidden;
      if (!animate) { drawGlow(0); return; }
      const loop = (ts) => {
        if (!vg.glow) return;
        if (ts - vg.last > 45) { vg.last = ts; drawGlow(ts / 1000); }
        vg.raf = requestAnimationFrame(loop);
      };
      vg.raf = requestAnimationFrame(loop);
    }
    function drawGlow(t) {
      const c = vg.glow;
      if (!c) return;
      const ctx = c.getContext('2d');
      ctx.setTransform(vg.dpr || 1, 0, 0, vg.dpr || 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      vg.glows.forEach((g, i) => {
        const ph = i * 1.7 + t * (0.7 + (i % 4) * 0.18);
        const a = (g.kind === 'moon' ? 0.14 : 0.2) * (0.55 + 0.45 * Math.sin(ph));
        const r = g.R * (2.3 + 0.25 * Math.sin(ph * 0.6));
        const grad = ctx.createRadialGradient(g.x, g.y, g.R * 0.3, g.x, g.y, r);
        grad.addColorStop(0, `rgba(255,246,205,${a.toFixed(3)})`); grad.addColorStop(0.55, `rgba(247,210,90,${(a * 0.45).toFixed(3)})`); grad.addColorStop(1, 'rgba(247,210,90,0)');
        ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(g.x, g.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.save();
        ctx.setLineDash([g.R * 0.55, g.R * 0.95]);
        ctx.lineDashOffset = -t * g.R * 0.5 * (i % 2 ? 1 : -1);
        ctx.lineWidth = Math.max(1.2, g.R * 0.16); ctx.lineCap = 'round';
        ctx.strokeStyle = `rgba(255,236,170,${(0.12 + 0.08 * Math.sin(ph + 1)).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(g.x, g.y, g.R * 1.75, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      });
    }


