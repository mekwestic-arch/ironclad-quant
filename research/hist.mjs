// One-off research pull (branch research-history only): this season's ESPN box scores + DraftKings props, and Kalshi's public
// NBA player markets with hourly bid/ask before tip. Writes research/*.jsonl.gz. No keys.
import fs from 'node:fs'; import zlib from 'node:zlib';
const K = 'https://external-api.kalshi.com/trade-api/v2', SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba', CORE = 'https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/events';
const sleep = (ms) => new Promise(r => setTimeout(r, ms)); const stat = { calls: 0, retry: 0, r429: 0 };
async function get(url, tries = 6) { for (let i = 0; i < tries; i++) { try { stat.calls++; const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { accept: 'application/json', 'user-agent': 'ironclad-quant-research' } }); if (r.ok) return await r.json(); if (r.status === 404 || r.status === 400) return { _err: r.status, _txt: (await r.text()).slice(0, 200) }; if (r.status === 429) { stat.r429++; await sleep(2000 * (i + 1)); } } catch { /* retry */ } stat.retry++; await sleep(700 * (i + 1)); } return { _err: 'failed' }; }
async function pool(a, n, f) { const q = [...a]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await f(q.shift()); })); }
const save = (name, rows) => { fs.writeFileSync(`research/${name}.jsonl.gz`, zlib.gzipSync(rows.map(r => JSON.stringify(r)).join('\n'))); console.log(name, rows.length, fs.statSync(`research/${name}.jsonl.gz`).size); };
const games = []; const seen = new Set();
const RANGES = [['20231024','20231130'],['20231201','20231231'],['20240101','20240131'],['20240201','20240229'],['20240301','20240331'],['20240401','20240414'],['20241022','20241130'],['20241201','20241231'],['20250101','20250131'],['20250201','20250228'],['20250301','20250331'],['20250401','20250413'],['20251021','20251110'],['20251111','20251203']];
const dayList = []; for (const [x, y] of RANGES) { for (let d = x; d <= y; d = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8) + 1)).toISOString().slice(0, 10).replaceAll('-', '')) dayList.push(d); }
await pool(dayList, 8, async (d) => { const j = await get(`${SITE}/scoreboard?dates=${d}`); if (j._err) console.log(d, JSON.stringify(j)); (j.events || []).forEach(e => { if (e.season?.type !== 2 || !e.status?.type?.completed || seen.has(e.id)) return; seen.add(e.id); games.push({ id: e.id, date: d }); }); });
games.sort((a, b) => a.date.localeCompare(b.date)); console.log('days', dayList.length, 'games', games.length);
const aid = (x) => (String(x?.athlete?.$ref || '').match(/athletes\/(\d+)/) || [])[1];
const out = [];
await pool(games, 8, async (g) => {
  const s = await get(`${SITE}/summary?event=${g.id}`), c = s.header?.competitions?.[0]; if (!c) { console.log('no summary', g.id); return; }
  let items = [], pg = 1, pc = 1; do { const o = await get(`${CORE}/${g.id}/competitions/${g.id}/odds/58/propBets?limit=1000&page=${pg}`); items.push(...(o.items || [])); pc = o.pageCount || 1; pg++; } while (pg <= pc && pg < 6);
  const od = items.length ? await get(`${CORE}/${g.id}/competitions/${g.id}/odds/58`) : {};
  const props = []; items.forEach(x => { const t = String(x.type?.name || '').trim(); if (!/^Total /.test(t) || !aid(x) || /Quarter|Half|Double|Milestone/i.test(t)) return; const c = x.current || {}, L = c.target?.value; if (L == null) return; props.push([aid(x), t.replace(/^Total /, ''), L, x.odds?.american?.value ?? null, c.over ? 1 : 0, c.under ? 1 : 0, x.open?.target?.value ?? null, x.odds?.american?.open ?? null, String(x.lastUpdated || '').slice(5, 16)]); });
  out.push({ id: g.id, date: g.date, start: c.date, note: s.header?.gameNote || '', neutral: !!c.neutralSite, spread: od.details, total: od.overUnder, ml: [od.homeTeamOdds?.moneyLine, od.awayTeamOdds?.moneyLine], openSpread: od.homeTeamOdds?.open?.pointSpread?.american,
    refs: (s.gameInfo?.officials || []).map(o => o.displayName), teams: c.competitors.map(t => ({ id: t.team.id, ab: t.team.abbreviation, ha: t.homeAway, score: +t.score, line: (t.linescores || []).map(q => +(q.displayValue ?? q.value)) })),
    box: (s.boxscore?.players || []).map(t => ({ ab: t.team.abbreviation, names: t.statistics?.[0]?.names, ath: (t.statistics?.[0]?.athletes || []).map(a => [a.athlete.id, a.athlete.displayName, a.athlete.position?.abbreviation, a.starter ? 1 : 0, a.didNotPlay ? (a.reason || 'DNP') : '', a.stats]) })), props });
});
out.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id); save('old', out); console.log('espn', JSON.stringify(stat));

