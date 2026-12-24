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

