// Test data only (side branch): what the free feeds look like before, during and after a real NFL game.
import fs from 'node:fs'; import zlib from 'node:zlib'; import { execFileSync } from 'node:child_process';
const K = 'https://external-api.kalshi.com/trade-api/v2', SITE = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl', CORE = 'https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/events';
fs.mkdirSync('out', { recursive: true });
const LIVE = '401873140', sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function get(url, tries = 5) { let last; for (let i = 0; i < tries; i++) { try { const r = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { accept: 'application/json', 'user-agent': 'ironclad-quant' } }); if (r.ok) return await r.json(); last = r.status; if (r.status === 404 || r.status === 400) return { _err: r.status, _txt: (await r.text()).slice(0, 200) }; if (r.status === 429) await sleep(2000 * (i + 1)); } catch (e) { last = e.message; } await sleep(700 * (i + 1)); } return { _err: last }; }
const save = (n, v) => { fs.writeFileSync(`out/${n}.json.gz`, zlib.gzipSync(JSON.stringify(v))); console.log(n, fs.statSync(`out/${n}.json.gz`).size); };
const push = (m) => { const g = (...a) => execFileSync('git', a, { stdio: ['ignore', 'pipe', 'inherit'] }).toString(); g('add', '-A', 'out'); if (g('status', '--porcelain').trim()) { g('commit', '-q', '-m', m); g('push', '-q', 'origin', 'HEAD:nfl4-live'); } };
const all = async (series, extra = '&status=open') => { const o = []; let c = ''; for (let p = 0; p < 15; p++) { const j = await get(`${K}/markets?series_ticker=${series}${extra}&limit=1000${c ? `&cursor=${encodeURIComponent(c)}` : ''}`); o.push(...(j.markets || [])); c = j.cursor; if (!c) break; } return o; };
const slim = (m) => ({ t: m.ticker, e: m.event_ticker, s: m.yes_sub_title, k: m.floor_strike, st: m.strike_type, b: m.yes_bid_dollars, a: m.yes_ask_dollars, l: m.last_price_dollars, v: m.volume_fp ?? m.volume, oi: m.open_interest_fp, o: m.open_time, c: m.close_time, x: m.expected_expiration_time, status: m.status, res: m.result });
// 1. what Kalshi sells on the NFL
const sr = await get(`${K}/series?category=Sports`), nfl = (sr.series || []).filter(s => /NFL/i.test(s.ticker)).map(s => ({ t: s.ticker, title: s.title, tags: s.tags, freq: s.frequency, fee: [s.fee_type, s.fee_multiplier] })); save('kalshi_series', nfl); console.log(nfl.map(s => s.t).join(' '));
const counts = {}, books = {}; for (const s of nfl) { const m = await all(s.t); counts[s.t] = m.length; if (m.length) books[s.t] = { sample: m[0], list: m.map(slim) }; } save('kalshi_open', books); console.log(JSON.stringify(Object.fromEntries(Object.entries(counts).filter(x => x[1]))));
// 2. ESPN's odds pages for a few seasons
const probe = {}; for (const id of [LIVE, '401873141', '401873155']) { probe[id] = { odds: await get(`${CORE}/${id}/competitions/${id}/odds`), dk: await get(`${CORE}/${id}/competitions/${id}/odds/100/propBets?limit=1000`) }; } save('espn_props_now', probe);
save('scoreboard_0', await get(`${SITE}/scoreboard`)); save('injuries', await get(`${SITE}/injuries`)); save('summary_pre', await get(`${SITE}/summary?event=401873141`)); push('First look');
// 3. the live game, every five minutes until it ends
const GAME = '26DEC24HOUPHI';
for (let i = 1; i < 60; i++) {
  const s = await get(`${SITE}/summary?event=${LIVE}`), st = s.header?.competitions?.[0]?.status, k = {}; for (const t of Object.keys(books)) if (/YDS|REC|TD|PASS|RUSH|GAME|TOTAL|SPREAD/.test(t)) { const m = (await all(t)).filter(m => m.event_ticker.includes('HOUPHI')); if (m.length) k[t] = m.map(slim); }
  const tag = String(i).padStart(2, '0'); save(`live_${tag}`, { at: new Date().toISOString(), board: await get(`${SITE}/scoreboard`), summary: s, props: i % 4 === 1 ? await get(`${CORE}/${LIVE}/competitions/${LIVE}/odds/100/propBets?limit=1000`) : null, kalshi: k }); console.log(tag, JSON.stringify(st?.type), st?.displayClock, st?.period); push(`Live ${tag}`);
  if (st?.type?.completed) break; await sleep(5 * 60e3);
}
