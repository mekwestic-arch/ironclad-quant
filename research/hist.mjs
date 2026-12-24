// One-off research pull (branch research-history only): this season's ESPN box scores + DraftKings props, and Kalshi's public
// NBA player markets with hourly bid/ask before tip. Writes research/*.jsonl.gz. No keys.
import fs from 'node:fs'; import zlib from 'node:zlib';
const K = 'https://external-api.kalshi.com/trade-api/v2', SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba', CORE = 'https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/events';
const sleep = (ms) => new Promise(r => setTimeout(r, ms)); const stat = { calls: 0, retry: 0, r429: 0 };
async function get(url, tries = 6) { for (let i = 0; i < tries; i++) { try { stat.calls++; const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { accept: 'application/json', 'user-agent': 'ironclad-quant-research' } }); if (r.ok) return await r.json(); if (r.status === 404 || r.status === 400) return { _err: r.status, _txt: (await r.text()).slice(0, 200) }; if (r.status === 429) { stat.r429++; await sleep(2000 * (i + 1)); } } catch { /* retry */ } stat.retry++; await sleep(700 * (i + 1)); } return { _err: 'failed' }; }
async function pool(a, n, f) { const q = [...a]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await f(q.shift()); })); }
const save = (name, rows) => { fs.writeFileSync(`research/${name}.jsonl.gz`, zlib.gzipSync(rows.map(r => JSON.stringify(r)).join('\n'))); console.log(name, rows.length, fs.statSync(`research/${name}.jsonl.gz`).size); };
const games = fs.readdirSync('data/style/log').flatMap(f => Object.entries(JSON.parse(fs.readFileSync(`data/style/log/${f}`)).games).map(([id, g]) => ({ id, date: g[0] }))).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
const aid = (x) => (String(x?.athlete?.$ref || '').match(/athletes\/(\d+)/) || [])[1];
const out = [];
await pool(games, 6, async (g) => {
  const s = await get(`${SITE}/summary?event=${g.id}`), c = s.header?.competitions?.[0]; if (!c) { console.log('no summary', g.id); return; }
  let items = [], pg = 1, pc = 1; do { const o = await get(`${CORE}/${g.id}/competitions/${g.id}/odds/100/propBets?limit=1000&page=${pg}`); items.push(...(o.items || [])); pc = o.pageCount || 1; pg++; } while (pg <= pc);
  const od = await get(`${CORE}/${g.id}/competitions/${g.id}/odds/100`);
  const props = []; for (let i = 0; i < items.length; i++) { const a = items[i], b = items[i + 1], L = +a.current?.target?.value, t = String(a.type?.name || '').trim(); if (!aid(a) || !Number.isFinite(L) || /Milestone|1st|2nd|3rd|4th|First|Double/i.test(t)) continue; if (b && aid(b) === aid(a) && b.type?.name === a.type?.name && +b.current?.target?.value === L) { props.push([aid(a), t, +a.open?.target?.value, a.odds?.american?.open, b.odds?.american?.open, L, a.odds?.american?.value, b.odds?.american?.value, a.lastUpdated]); i++; } }
  out.push({ id: g.id, date: g.date, start: c.date, note: s.header?.gameNote || '', neutral: !!c.neutralSite, spread: od.details, total: od.overUnder, ml: [od.homeTeamOdds?.moneyLine, od.awayTeamOdds?.moneyLine], openSpread: od.homeTeamOdds?.open?.pointSpread?.american,
    refs: (s.gameInfo?.officials || []).map(o => o.displayName), teams: c.competitors.map(t => ({ id: t.team.id, ab: t.team.abbreviation, ha: t.homeAway, score: +t.score, line: (t.linescores || []).map(q => +(q.displayValue ?? q.value)) })),
    box: (s.boxscore?.players || []).map(t => ({ ab: t.team.abbreviation, names: t.statistics?.[0]?.names, ath: (t.statistics?.[0]?.athletes || []).map(a => [a.athlete.id, a.athlete.displayName, a.athlete.position?.abbreviation, a.starter ? 1 : 0, a.didNotPlay ? (a.reason || 'DNP') : '', a.stats]) })), props });
});
out.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id); save('espn', out); console.log('espn', JSON.stringify(stat));

// ---- Kalshi
console.log('cutoff', JSON.stringify(await get(`${K}/historical/cutoff`)));
const SER = ['KXNBAPTS', 'KXNBAREB', 'KXNBAAST', 'KXNBA3PT'], MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'], mk = new Map();
for (const t of SER) {
  console.log(t, JSON.stringify((await get(`${K}/series/${t}`)).series || {}).slice(0, 400));
  for (const [path, extra] of [['markets', '&status=settled&min_close_ts=1792454400'], ['historical/markets', '']]) {
    let cur = '', n = 0, old = 0; for (let p = 0; p < 400; p++) { const j = await get(`${K}/${path}?series_ticker=${t}${extra}&limit=1000${cur ? `&cursor=${encodeURIComponent(cur)}` : ''}`); if (j._err) { console.log(path, JSON.stringify(j)); break; }
      for (const m of j.markets || []) { const d = (m.ticker.split('-')[1] || '').match(/^(\d\d)([A-Z]{3})(\d\d)/); if (!d) continue; const ymd = `20${d[1]}${String(MON.indexOf(d[2]) + 1).padStart(2, '0')}${d[3]}`; if (ymd < '20261020') { old++; continue; } if (!mk.has(m.ticker)) { mk.set(m.ticker, { t: m.ticker, ymd, s: m.yes_sub_title, k: m.floor_strike, st: m.strike_type, res: m.result, vol: m.volume_fp ?? m.volume, oi: m.open_interest_fp, open: m.open_time, src: path[0] }); n++; } }
      cur = j.cursor; if (!cur || !(j.markets || []).length || (old > 3000 && !n)) break; }
    console.log(t, path, 'markets', n, 'older', old);
  }
}
const starts = new Map(); out.forEach(g => { const L = starts.get(g.date) || []; L.push(Date.parse(g.start) / 1e3); starts.set(g.date, L); });
const AB = { GS: 'GSW', NO: 'NOP', NY: 'NYK', SA: 'SAS', UTAH: 'UTA', WSH: 'WAS', PHO: 'PHX', BRK: 'BKN' }, nm = (a) => AB[a] || a, byCode = new Map();
out.forEach(g => { const h = nm(g.teams.find(t => t.ha === 'home').ab), a = nm(g.teams.find(t => t.ha === 'away').ab); byCode.set(`${g.date}${a}${h}`, g); });
const list = [...mk.values()].filter(m => { const g = byCode.get(m.ymd + m.t.split('-')[1].slice(7)); if (g) { m.g = g.id; m.tip = Date.parse(g.start) / 1e3; } return g; });
console.log('kalshi markets', mk.size, 'matched to games', list.length, 'example', JSON.stringify([...mk.values()].slice(0, 2)));
const groups = new Map(); list.forEach(m => { const k = `${m.tip}|${m.src}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m); });
const jobs = []; groups.forEach((a) => { if (a[0].src === 'm') for (let i = 0; i < a.length; i += 90) jobs.push(a.slice(i, i + 90)); else a.forEach(m => jobs.push([m])); }); console.log('candle calls', jobs.length);
const cents = (x) => (x == null ? null : Math.round(+x * 1000) / 10); let shown = 0, bad = 0;
const parse = (cs, m) => { m.c = (cs || []).map(c => [Math.round((c.end_period_ts - m.tip) / 60), cents(c.yes_bid?.close_dollars), cents(c.yes_ask?.close_dollars), +(c.volume_fp ?? c.volume ?? 0)]); };
await pool(jobs, 4, async (a) => {
  const end = a[0].tip + 60, beg = a[0].tip - 24 * 3600;
  if (a[0].src === 'm') { const j = await get(`${K}/markets/candlesticks?market_tickers=${a.map(m => m.t).join(',')}&start_ts=${beg}&end_ts=${end}&period_interval=60`); if (j._err) { bad++; if (bad < 4) console.log(JSON.stringify(j)); return; } if (!shown++) console.log(JSON.stringify(j).slice(0, 900)); const by = new Map(a.map(m => [m.t, m])); (j.markets || []).forEach(x => { const m = by.get(x.market_ticker || x.ticker); if (m) parse(x.candlesticks, m); }); }
  else { const j = await get(`${K}/historical/markets/${a[0].t}/candlesticks?start_ts=${beg}&end_ts=${end}&period_interval=60`); if (j._err) { bad++; return; } parse(j.candlesticks, a[0]); }
});
save('kalshi', list.map(({ src, st, ...m }) => m)); console.log('done', JSON.stringify(stat), 'bad', bad, 'with candles', list.filter(m => m.c?.length).length);
