// Real-data study for the full-curve calibration (v3.2) and the alt-line tail correction (run in the live site's page).
// __st3.pit holds, for every player-stat-day, where the real outcome fell in the model's distribution: [F(y-1), F(y)].
// On v3.1.2+ it also records the site's own alt-line price (propLineProbs) at every line, to check the deployed code.
// Collects, for every played player x 11 markets over the last N game days: the raw model survival S(k) = P(X >= k),
// his-usual survival U(k), and whether he reached k, at k values spread across the whole distribution.
// Game logs missing from memory are fetched and parsed with an exact copy of the app's parser (memory only, nothing saved).
window.__st3 = { phase: 'init', day: 0, days: [], err: null, finished: false, t0: Date.now(), skip: {}, logsFetched: 0, logsFailed: 0, n: 0, players: 0 };
(async () => {
  const S = window.__ironclad, ST = window.__st3;
  const NDAYS = 80;
  const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
  const HOSTS = ['https://site.api.espn.com/apis/common/v3/sports/basketball/nba', 'https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba'];
  const ABBR = { GS: 'GSW', NO: 'NOP', NY: 'NYK', SA: 'SAS', UTAH: 'UTA', WSH: 'WAS', PHO: 'PHX', BRK: 'BKN' };
  const nab = (a) => { const u = String(a || '').toUpperCase().trim(); return ABBR[u] || u; };
  const ETF = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
  const etKey = (iso) => { if (!iso) return ''; const d = new Date(iso); if (isNaN(d.getTime())) return ''; const p = ETF.formatToParts(d); const g = (t) => p.find(x => x.type === t)?.value || ''; return `${g('year')}${g('month')}${g('day')}`; };
  const madeAtt = (s) => { const p = String(s ?? '').split('-'); const a = parseFloat(p[0]), b = parseFloat(p[1]); return [Number.isFinite(a) ? a : 0, Number.isFinite(b) ? b : 0]; };
  const toNum = (s) => { const n = parseFloat(String(s ?? '').replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? n : 0; };
  function parseLog(data) {   // = parseEspnGameLog (35_parsers.js)
    if (!data || typeof data !== 'object') return [];
    const labels = (Array.isArray(data.labels) ? data.labels : []).map(l => String(l).toUpperCase());
    const ix = (l) => labels.indexOf(l);
    const I = { MIN: ix('MIN'), FG: ix('FG'), TP: ix('3PT'), FT: ix('FT'), REB: ix('REB'), AST: ix('AST'), BLK: ix('BLK'), STL: ix('STL'), PF: ix('PF'), TO: ix('TO'), PTS: ix('PTS') };
    if (I.PTS < 0 || I.MIN < 0) return [];
    const meta = (data.events && typeof data.events === 'object') ? data.events : {};
    const types = Array.isArray(data.seasonTypes) ? data.seasonTypes : (Array.isArray(data.seasonTypes?.entries) ? data.seasonTypes.entries : []);
    const rows = new Map();
    types.forEach(st => {
      if (/pre-?season|all-?star/i.test(String(st?.displayName || ''))) return;
      (Array.isArray(st?.categories) ? st.categories : []).forEach(cat => {
        if (cat?.type && cat.type !== 'event') return;
        (Array.isArray(cat?.events) ? cat.events : []).forEach(ev => {
          const id = String(ev?.eventId ?? '');
          const s = ev?.stats;
          if (!id || !Array.isArray(s) || rows.has(id)) return;
          const m = meta[id] || {};
          const at = (i) => (i >= 0 && i < s.length ? s[i] : '');
          const [fgm, fga] = madeAtt(at(I.FG)), [tpm, tpa] = madeAtt(at(I.TP)), [ftm, fta] = madeAtt(at(I.FT));
          rows.set(id, {
            eventId: id, gameDate: m.gameDate || '', dateKey: etKey(m.gameDate), opp: nab(m.opponent?.abbreviation), atVs: m.atVs || '', result: m.gameResult || '',
            margin: (() => { const sc = String(m.score || '').match(/(\d+)\D+(\d+)/); return sc ? Math.abs(+sc[1] - +sc[2]) : null; })(),
            min: toNum(at(I.MIN)), pts: toNum(at(I.PTS)), reb: toNum(at(I.REB)), ast: toNum(at(I.AST)),
            stl: toNum(at(I.STL)), blk: toNum(at(I.BLK)), pf: toNum(at(I.PF)), tov: toNum(at(I.TO)), fgm, fga, tpm, tpa, ftm, fta
          });
        });
      });
    });
    return [...rows.values()].filter(r => r.dateKey).sort((a, b) => (a.gameDate < b.gameDate ? 1 : a.gameDate > b.gameDate ? -1 : 0));
  }
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const getJ = async (url, tries = 3) => { for (let i = 0; i < tries; i++) { try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) { /* retry */ } await sleep(400 * (i + 1)); } return null; };
  const mapLimit = async (arr, n, fn) => { const out = new Array(arr.length); let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < arr.length) { const j = i++; out[j] = await fn(arr[j], j); } })); return out; };
  const now = new Date(); const today = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  async function ensureLog(id) {
    const rec = S.gameLogState.byAthlete.get(String(id));
    if (rec && rec.status === 'ok') return true;
    for (const h of HOSTS) {
      const j = await getJ(`${h}/athletes/${encodeURIComponent(id)}/gamelog`, 2);
      if (j && (j.labels || j.seasonTypes || j.events)) { S.gameLogState.byAthlete.set(String(id), { status: 'ok', log: parseLog(j), dateKey: today, fetchedAt: Date.now() }); ST.logsFetched++; return true; }
    }
    ST.logsFailed++; return false;
  }
  // = buildCountDist (30_model.js), cdf only
  function nbCdf(meanVal, variance) {
    const mu = Math.max(0, +meanVal || 0); let v = Math.max(0, +variance || 0);
    if (mu <= 1e-9) return { cdf: [1], kmax: 0 };
    const kmax = Math.max(12, Math.ceil(mu + 12 * Math.sqrt(Math.max(v, mu)) + 10));
    const pmf = new Array(kmax + 1);
    if (v > mu * 1.02) { const r = mu * mu / (v - mu), p = r / (r + mu), l1 = Math.log(1 - p); let lp = r * Math.log(p); pmf[0] = Math.exp(lp); for (let k = 1; k <= kmax; k++) { lp += Math.log((k - 1 + r) / k) + l1; pmf[k] = Math.exp(lp); } }
    else { let lp = -mu; pmf[0] = Math.exp(lp); for (let k = 1; k <= kmax; k++) { lp += Math.log(mu / k); pmf[k] = Math.exp(lp); } }
    let tot = 0; for (let k = 0; k <= kmax; k++) tot += pmf[k];
    const cdf = new Array(kmax + 1); let acc = 0; for (let k = 0; k <= kmax; k++) { acc += pmf[k] / tot; cdf[k] = acc; } cdf[kmax] = 1;
    return { cdf, kmax };
  }
  const cdfAt = (d, k) => (k < 0 ? 0 : k >= d.kmax ? 1 : d.cdf[Math.floor(k)]);
  const surv = (d, k) => Math.min(1, Math.max(0, 1 - cdfAt(d, k - 1)));   // P(X >= k)
  const MK = ['PTS', 'REB', 'AST', '3PM', 'PRA', 'P+R', 'P+A', 'R+A', 'STL', 'BLK', 'S+B'];
  const CV = { PTS: 0.28, REB: 0.33, AST: 0.40, '3PM': 0.60, 'P+R': 0.24, 'P+A': 0.25, 'R+A': 0.28, PRA: 0.22, STL: 0.70, BLK: 0.75, 'S+B': 0.60 };
  const val = (g, m) => { const p = +g.pts || 0, r = +g.reb || 0, a = +g.ast || 0, s = +g.stl || 0, b = +g.blk || 0, t = +g.tpm || 0; return { PTS: p, REB: r, AST: a, '3PM': t, PRA: p + r + a, 'P+R': p + r, 'P+A': p + a, 'R+A': r + a, STL: s, BLK: b, 'S+B': s + b }[m]; };
  function usual(profile, m) {   // = darkUsual (81_dark.js)
    const vals = (profile?.games || []).map(g => val(g, m)).filter(x => Number.isFinite(x));
    const n = vals.length; if (n < 5) return null;
    const mu = vals.reduce((a, b) => a + b, 0) / n, s2 = vals.reduce((a, v) => a + (v - mu) ** 2, 0) / (n - 1);
    const v = (n * s2 + 6 * ((CV[m] || 0.3) * mu) ** 2) / (n + 6);
    return nbCdf(mu, Math.max(v, mu * 1.05));
  }
  const dayDiff = (a, b) => Math.round((new Date(+a.slice(0, 4), +a.slice(4, 6) - 1, +a.slice(6, 8)) - new Date(+b.slice(0, 4), +b.slice(4, 6) - 1, +b.slice(6, 8))) / 864e5);
  const TARGETS = [0.98, 0.95, 0.92, 0.88, 0.84, 0.8, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5, 0.45, 0.4, 0.35, 0.3, 0.26, 0.22, 0.18, 0.15, 0.12, 0.09, 0.07, 0.05, 0.035, 0.02];
  const CAP = 1500000;
  const D = { day: new Uint8Array(CAP), mk: new Uint8Array(CAP), y: new Uint8Array(CAP), s: new Float32Array(CAP), u: new Float32Array(CAP), k: new Uint16Array(CAP), mu: new Float32Array(CAP), p: new Float32Array(CAP), n: new Uint8Array(CAP) };
  const PC = 200000; const PIT = { day: new Uint8Array(PC), mk: new Uint8Array(PC), n: new Uint8Array(PC), lo: new Float32Array(PC), hi: new Float32Array(PC) }; ST.pit = PIT; ST.np = 0;
  const SITE_PRICES = typeof S.propLineProbs === 'function';   // v3.1.2+: also record the site's own alt-line price at each line
  ST.monoBad = 0; ST.identityBad = 0; ST.sumBad = 0;
  ST.data = D;
  const skip = (why) => { ST.skip[why] = (ST.skip[why] || 0) + 1; };
  try {
    const P = S.state.histMeta.processed;
    const days = Object.keys(P).filter(d => P[d] && P[d].games > 0).sort().slice(-NDAYS);
    ST.days = days; ST.cp = days.map(d => S.darkCheckParams(d));
    for (let di = 0; di < days.length; di++) {
      const Dk = days[di]; ST.day = di; ST.phase = 'fetch ' + Dk;
      const sb = await getJ(`${SITE}/scoreboard?dates=${Dk}`);
      const evs = (sb?.events || []).filter(e => e.status?.type?.state === 'post');
      const games = await mapLimit(evs, 3, async (ev) => {
        const comp = ev.competitions[0];
        const home = nab(comp.competitors.find(c => c.homeAway === 'home').team.abbreviation), away = nab(comp.competitors.find(c => c.homeAway === 'away').team.abbreviation);
        const odds = Array.isArray(comp.odds) && comp.odds.length ? comp.odds[0] : null;
        let fav = null, spread = null; const txt = String(odds?.details || '').trim();
        if (/^(even|pk|pick)/i.test(txt)) spread = 0;
        else { const m = /^([A-Za-z]{2,5})\s*([+-]?\d+(?:\.\d+)?)$/.exec(txt); if (m) { fav = nab(m[1]); spread = -Math.abs(parseFloat(m[2])); } else if (typeof odds?.spread === 'number') { if (odds.spread === 0) spread = 0; else { fav = odds.spread < 0 ? home : away; spread = -Math.abs(odds.spread); } } }
        const spFor = (t) => (spread === null ? 0 : !fav ? 0 : fav === t ? spread : -spread);
        const sm = await getJ(`${SITE}/summary?event=${ev.id}`);
        const rows = [];
        (sm?.boxscore?.players || []).forEach(tb => {
          const team = nab(tb?.team?.abbreviation), g = Array.isArray(tb?.statistics) ? tb.statistics[0] : null;
          if (!g || !Array.isArray(g.athletes)) return;
          const L = (g.labels || []).map(x => String(x).toUpperCase()), ix = (l) => L.indexOf(l);
          g.athletes.forEach(a => {
            const st = Array.isArray(a?.stats) ? a.stats : [];
            const num = (l) => { const i = ix(l); if (i < 0 || i >= st.length) return 0; const n = parseFloat(String(st[i]).split('-')[0]); return Number.isFinite(n) ? n : 0; };
            const iMin = ix('MIN'), min = iMin >= 0 && st[iMin] ? (parseInt(String(st[iMin]), 10) || 0) : 0;
            const r = { id: a?.athlete?.id != null ? String(a.athlete.id) : '', name: a?.athlete?.displayName || '', team, pos: a?.athlete?.position?.abbreviation || '', min,
              pts: num('PTS'), reb: num('REB'), ast: num('AST'), stl: num('STL'), blk: num('BLK'), tpm: num('3PT') };
            r.dnp = !!a?.didNotPlay || st.length === 0 || (min === 0 && r.pts === 0 && r.reb === 0 && r.ast === 0);
            if (r.id) rows.push(r);
          });
        });
        return { ev, home, away, spFor, rows };
      });
      await mapLimit([...new Set(games.flatMap(g => g.rows.map(r => r.id)))], 5, ensureLog);
      ST.phase = 'model ' + Dk;
      for (const G of games) {
        const outs = {}; G.rows.filter(r => r.dnp).forEach(r => { (outs[r.team] = outs[r.team] || []).push(r.id); });
        for (const r of G.rows) {
          if (r.dnp || !(r.min > 0)) continue;
          const opp = r.team === G.home ? G.away : G.home;
          const base = { athleteId: r.id, player: r.name, team: r.team, opp, eventId: G.ev.id, tipISO: G.ev.date, date: Dk, spread: G.spFor(r.team), teammatesOut: (outs[r.team] || []).filter(x => x !== r.id), status: 'Active', pos: r.pos };
          let first = true;
          for (let mi = 0; mi < MK.length; mi++) {
            const m = MK[mi];
            const e = S.evaluateQuantProp({ ...base, id: `st2_${r.id}_${m}`, market: m, side: 'Over', line: 0.5, mult: null, newsAdj: 0, l7: {} });
            if (!e.dist || !e.build || e.build.source !== 'espn') { skip('nomodel'); continue; }
            const pf = e.profile;
            if (!pf || pf.n < 3 || !(pf.ewMin?.avgMin >= 15) || dayDiff(Dk, pf.lastDateKey) > 10) { skip('filter'); continue; }
            { const yv = val(r, m), j = ST.np; if (j < PC) { PIT.day[j] = di; PIT.mk[j] = mi; PIT.n[j] = Math.min(255, pf.n); PIT.lo[j] = yv > 0 ? cdfAt(e.dist, yv - 1) : 0; PIT.hi[j] = cdfAt(e.dist, yv); ST.np++; } }
            if (pf.n < 5) { skip('thin'); continue; }
            const ud = usual(pf, m); if (!ud) { skip('nousual'); continue; }
            if (first) { ST.players++; first = false; }
            const y = val(r, m), used = new Set(); let prevP = 1;
            for (const t of TARGETS) {
              let best = null;
              for (let k = 1; k <= e.dist.kmax; k++) { const s = surv(e.dist, k), dd = Math.abs(s - t); if (!best || dd < best.dd) best = { k, dd, s }; if (s < t - 0.25) break; }
              if (!best || used.has(best.k) || best.dd > 0.05) continue;
              used.add(best.k);
              const i = ST.n; if (i >= CAP) break;
              D.day[i] = di; D.mk[i] = mi; D.y[i] = y >= best.k ? 1 : 0; D.s[i] = best.s; D.u[i] = surv(ud, best.k); D.k[i] = best.k; D.mu[i] = e.proj; D.n[i] = Math.min(255, pf.n); ST.n++;
              if (SITE_PRICES) {
                const pr = { ...e.linePricing, ownLine: -1 };   // every sampled line priced as an alt line (the study's own prop sits at 0.5)
                const o = S.propLineProbs(pr, best.k - 0.5, 'Over'), un = S.propLineProbs(pr, best.k - 0.5, 'Under');
                D.p[i] = o.win;
                if (o.win > prevP + 1e-9) ST.monoBad++;
                prevP = o.win;
                if (best.s > S.ALT_TAIL.none && o.win !== best.s) ST.identityBad++;
                if (Math.abs(o.win + un.win - 1) > 1e-9) ST.sumBad++;
              } else D.p[i] = NaN;
            }
          }
        }
        await sleep(5);
      }
    }
    ST.phase = 'collected';
  } catch (e) { ST.err = String(e && e.stack || e); }
  ST.finished = true;
})();
'started ' + new Date().toLocaleTimeString();
