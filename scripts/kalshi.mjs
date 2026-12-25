// Ironclad Quant: second price source (run by .github/workflows/snapshots.yml right after snapshot.mjs).
// Reads Kalshi's public NBA player markets (no key) and DraftKings' price for exactly the same "k or more" from ESPN's
// feed, seconds apart, and logs the pair to data/kalshi/nba/{YYYYMMDD}/{eventId}.json. Research data: the site doesn't read it.
//   pairs: { 'athleteId|STAT|k': [[iso, yesBid, yesAsk, bidSize, askSize, dkOver, dkUnder], ...] }
// Kalshi prices are dollars (0-1 = chance). DraftKings prices are American odds as text; milestones have an Over only.
// A row is added when DraftKings moves, Kalshi's middle moves 2+ cents, or (last 75 minutes) anything moves.
// A row of nulls = one side was taken down.
import fs from 'node:fs';
import path from 'node:path';
import { cleanType } from './snapshot.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const API = 'https://external-api.kalshi.com/trade-api/v2';
const SERIES = { KXNBAPTS: 'PTS', KXNBAREB: 'REB', KXNBAAST: 'AST', KXNBA3PT: '3PM' };
const DK_LADDER = { 'Points Milestones': 'PTS', 'Rebounds Milestones': 'REB', 'Assists Milestones': 'AST', '3-Point Field Goals Milestones': '3PM' };
const DK_MAIN = { 'Total Points': 'PTS', 'Total Rebounds': 'REB', 'Total Assists': 'AST', 'Total 3-Point Field Goals': '3PM' };
const TEAMS = { Hawks: 'ATL', Celtics: 'BOS', Nets: 'BKN', Hornets: 'CHA', Bulls: 'CHI', Cavaliers: 'CLE', Mavericks: 'DAL', Nuggets: 'DEN', Pistons: 'DET', Warriors: 'GSW', Rockets: 'HOU', Pacers: 'IND', Clippers: 'LAC', Lakers: 'LAL', Grizzlies: 'MEM', Heat: 'MIA', Bucks: 'MIL', Timberwolves: 'MIN', Pelicans: 'NOP', Knicks: 'NYK', Thunder: 'OKC', Magic: 'ORL', '76ers': 'PHI', Suns: 'PHX', Blazers: 'POR', Kings: 'SAC', Spurs: 'SAS', Raptors: 'TOR', Jazz: 'UTA', Wizards: 'WAS' };
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export const nameKey = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.'’`]/g, '').replace(/-/g, ' ').replace(/\s+(jr|sr|ii|iii|iv|v)$/, '').replace(/\s+/g, ' ').trim();
// "Detroit Pistons at Atlanta Hawks", 20261223 -> "26DEC23DETATL" (Kalshi's game code)
export function gameCode(name, ymd) {
  const t = String(name).split(/ at | vs\.? /).map(s => TEAMS[s.trim().split(' ').pop()]);
  return t.length === 2 && t[0] && t[1] ? `${ymd.slice(2, 4)}${MON[+ymd.slice(4, 6) - 1]}${ymd.slice(6)}${t[0]}${t[1]}` : null;
}
export function parseMarket(m) {
  const stat = SERIES[String(m.ticker).split('-')[0]], hit = String(m.yes_sub_title || '').match(/^(.+?):\s*(\d+)\+/);
  if (!stat || !hit || m.strike_type !== 'greater' || +m.floor_strike !== +hit[2] - 0.5) return null;
  const n = (v) => (Number.isFinite(+v) && v !== '' && v != null ? +v : null);
  const bid = n(m.yes_bid_dollars), ask = n(m.yes_ask_dollars);
  if (!(bid > 0) || !(ask < 1) || !(ask > bid)) return null;   // both sides must be quoted
  return { game: String(m.event_ticker).split('-')[1], player: nameKey(hit[1]), stat, k: +hit[2], q: [bid, ask, n(m.yes_bid_size_fp), n(m.yes_ask_size_fp)] };
}
const am = (v) => { const s = String(v ?? '').trim(); if (/^even$/i.test(s)) return '+100'; const x = Number(s.replace(/^\+/, '')); return s && Number.isFinite(x) && Math.abs(x) >= 100 ? (x > 0 ? `+${x}` : `${x}`) : null; };
const athlete = (it) => (String(it?.athlete?.$ref || '').match(/athletes\/(\d+)/) || [])[1];
// Every DraftKings price for "k or more": ladders as posted; a main line of 7.5 is "8 or more" and carries both sides.
export function parseDk(items) {
  const out = new Map();
  for (let i = 0; i < items.length; i++) {
    const a = items[i], id = athlete(a), type = cleanType(a?.type?.name), v = +a?.current?.target?.value;
    if (!id || !Number.isFinite(v)) continue;
    const over = am(a?.odds?.american?.value);
    if (DK_LADDER[type]) { const key = `${id}|${DK_LADDER[type]}|${Math.ceil(v)}`; if (over && !out.has(key)) out.set(key, [over, null]); continue; }
    if (!DK_MAIN[type]) continue;
    const b = items[i + 1], pair = b && athlete(b) === id && cleanType(b?.type?.name) === type && +b?.current?.target?.value === v;
    if (pair) i++;
    const under = pair ? am(b?.odds?.american?.value) : null;
    if (over && under && v % 1 === 0.5) out.set(`${id}|${DK_MAIN[type]}|${v + 0.5}`, [over, under]);
  }
  return out;
}
export function addRow(rows, iso, vals, soon) {
  const p = rows[rows.length - 1];
  if (p) {
    const dk = p[5] !== vals[4] || p[6] !== vals[5], gone = (p[1] == null) !== (vals[0] == null);
    const moved = vals[0] != null && p[1] != null && Math.abs(p[1] + p[2] - vals[0] - vals[1]) >= 0.04 - 1e-9;
    if (!dk && !gone && !moved && !(soon && (p[1] !== vals[0] || p[2] !== vals[1]))) return false;
  } else if (vals[0] == null) return false;
  rows.push([iso, ...vals]);
  return true;
}
async function getJson(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { accept: 'application/json', 'user-agent': 'ironclad-quant-snapshots' } });
      if (r.ok) return await r.json();
      if (r.status === 404 || r.status === 403) throw Object.assign(new Error(`${r.status} ${url}`), { stop: true });
    } catch (e) { if (e.stop) throw e; }
    await new Promise(ok => setTimeout(ok, 1500 * (i + 1)));
  }
  throw new Error(`fetch failed: ${url}`);
}
async function dkItems(eventId) {
  const odds = await getJson(`https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/events/${eventId}/competitions/${eventId}/odds`);
  const p = (odds.items || []).find(i => /draft\s*kings/i.test(i?.provider?.name || ''));
  if (!p?.propBets?.$ref) return [];
  const u = String(p.propBets.$ref).replace(/^http:/, 'https:'), url = `${u}${u.includes('?') ? '&' : '?'}limit=1000`;
  const first = await getJson(url); let all = first.items || [];
  for (let n = 2; n <= Math.min(8, +first.pageCount || 1); n++) all = all.concat((await getJson(`${url}&page=${n}`)).items || []);
  return all;
}

async function main() {
  const now = Date.now(), games = [], snaps = path.join(ROOT, 'data', 'snapshots', 'nba');
  for (const day of fs.readdirSync(snaps).filter(d => /^\d{8}$/.test(d)).sort().slice(-3)) for (const f of fs.readdirSync(path.join(snaps, day))) {
    const d = JSON.parse(fs.readFileSync(path.join(snaps, day, f), 'utf8')), s = Date.parse(d.start), code = gameCode(d.name, day);
    if (s > now && s - now < 36 * 3600e3 && Object.keys(d.players).length && code) games.push({ day, id: d.eventId, name: d.name, start: d.start, s, code, players: d.players });
  }
  if (!games.length) { console.log('kalshi: no upcoming games with DraftKings props'); return; }
  const by = new Map(); let read = 0;
  for (const t of Object.keys(SERIES)) {
    let cursor = '';
    for (let page = 0; page < 10; page++) {
      const j = await getJson(`${API}/markets?series_ticker=${t}&status=open&limit=1000${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
      for (const m of j.markets || []) { read++; const x = parseMarket(m); if (x) { if (!by.has(x.game)) by.set(x.game, []); by.get(x.game).push(x); } }
      cursor = j.cursor; if (!cursor) break;
    }
  }
  let changed = 0, pairs = 0, bad = 0;
  for (const g of games) {
    const mk = by.get(g.code); if (!mk) { console.log(`  no Kalshi game ${g.code}`); continue; }
    try {
      const dk = parseDk(await dkItems(g.id)), iso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
      const dir = path.join(ROOT, 'data', 'kalshi', 'nba', g.day), file = path.join(dir, `${g.id}.json`);
      let doc; try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { doc = { v: 1, eventId: g.id, name: g.name, kalshi: g.code, players: {}, polls: [], pairs: {} }; }
      doc.start = g.start;
      const ids = new Map(); Object.entries(g.players).forEach(([id, n]) => { const k = nameKey(n); ids.set(k, ids.has(k) ? null : id); });   // two players with one name: skip both
      const soon = g.s - Date.now() < 75 * 60e3, seen = new Set(), missing = new Set(); let c = 0;
      for (const x of mk) {
        const id = ids.get(x.player); if (!id) { missing.add(x.player); continue; }
        const key = `${id}|${x.stat}|${x.k}`, d = dk.get(key); if (!d) continue;
        seen.add(key); doc.players[id] = g.players[id];
        c += addRow(doc.pairs[key] || (doc.pairs[key] = []), iso, [...x.q, ...d], soon);
      }
      for (const [k, rows] of Object.entries(doc.pairs)) if (!seen.has(k)) c += addRow(rows, iso, [null, null, null, null, null, null], soon);
      pairs += seen.size; changed += c;
      if (!c && !soon) continue;
      doc.polls.push(iso); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, JSON.stringify(doc));
      console.log(`  ${g.code}: ${mk.length} Kalshi, ${dk.size} DraftKings, ${seen.size} matched, ${c} new rows; Kalshi-only players ${missing.size}`);
    } catch (e) { bad++; console.log(`  ${g.code}: ${e.message}`); }
  }
  console.log(JSON.stringify({ kalshiMarkets: read, games: games.length, pairs, changed, failedGames: bad }));
  if (changed && process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'commit=yes\n');
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error('kalshi:', e.message); process.exit(1); });
