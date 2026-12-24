// Ironclad Quant: forward line snapshots (run by .github/workflows/snapshots.yml).
// Reads the same keyless ESPN odds feed the NBA site uses for DraftKings lines, for NBA and NFL games that have not
// started, and appends what changed to data/snapshots/{sport}/{YYYYMMDD}/{eventId}.json. Node 20+, no packages.
//
// File shape (one per game):
//   { v, sport, eventId, name, start, book, players: { athleteId: name },
//     polls: [iso, ...],                                   every time this game was read (pre-start only)
//     props: { 'athleteId|type': [[iso, line, overAm, underAm], ...] },   a row only when something changed;
//                                                          line null = the prop was taken down
//     open:  { 'athleteId|type': [openLine, openOverAm, openUnderAm] },
//     game:  { spread: [[iso, details ("IND -2.5"), ESPN spread number, homeAm, awayAm]], total: [[iso, total, overAm, underAm]], ml: [[iso, homeAm, awayAm]] } }
// Prices are American odds as text ("-115", "+120"); NFL player props come without prices (lines only).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'data', 'snapshots');
const HORIZON_H = +(process.env.SNAP_HORIZON_H || 36);   // read games starting within this many hours
const NOW = new Date();
const NOW_ISO = NOW.toISOString().replace(/\.\d{3}Z$/, 'Z');
const SPORTS = [
  { sport: 'nba', path: 'basketball/nba', dated: true },
  { sport: 'nfl', path: 'football/nfl', dated: false }
];
const log = (...a) => console.log(...a);

async function getJson(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 20000);
      const r = await fetch(url, { signal: ctl.signal, headers: { accept: 'application/json', 'user-agent': 'ironclad-quant-snapshots' } });
      clearTimeout(t);
      if (r.status === 404) return null;
      if (r.ok) return await r.json();
    } catch { /* retry */ }
    await new Promise(res => setTimeout(res, 800 * (i + 1)));
  }
  throw new Error(`fetch failed: ${url}`);
}
const https = (u) => String(u || '').replace(/^http:/, 'https:');
function etDate(d) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
  const g = (t) => p.find(x => x.type === t).value;
  return `${g('year')}${g('month')}${g('day')}`;
}
const amText = (v) => {
  const s = String(v ?? '').trim();
  if (!s) return null;
  if (/^even$/i.test(s)) return '+100';
  const n = Number(s.replace(/^\+/, ''));
  if (!Number.isFinite(n) || Math.abs(n) < 100) return null;
  return n > 0 ? `+${n}` : `${n}`;
};
const amOf = (x) => (x == null ? null : amText(typeof x === 'object' ? (x.american ?? x.value ?? x.moneyLine) : x));
// Full-game player totals only (the markets the sites pick from); milestone ladders and partial-game markets are skipped.
export const SKIP_TYPE = /milestone|1st (half|quarter)|2nd (half|quarter)|longest/i;
export const cleanType = (n) => String(n || '').replace(/\s*\(incl\.?\s*overtime\)\s*/i, '').trim();
const athleteOf = (it) => { const m = String(it?.athlete?.$ref || '').match(/athletes\/(\d+)/); return m ? m[1] : null; };
const amToDec = (a) => { const n = Number(String(a ?? '').replace(/^\+/, '')); return Number.isFinite(n) && Math.abs(n) >= 100 ? (n > 0 ? 1 + n / 100 : 1 + 100 / -n) : null; };

// ESPN lists a two-way prop as two items in a row (same player, type and number): Over first, then Under.
// A single item (milestones such as "Points Milestones", or a market with one side up) is kept Over-only.
export function parseProps(items) {
  const best = new Map(), open = new Map(), types = new Map();
  const list = Array.isArray(items) ? items : [];
  for (let i = 0; i < list.length; i++) {
    const a = list[i], aid = athleteOf(a), type = cleanType(a?.type?.name), line = +a?.current?.target?.value;
    if (!aid || !type || !Number.isFinite(line)) continue;
    types.set(type, (types.get(type) || 0) + 1);
    if (SKIP_TYPE.test(type)) continue;   // milestone ladders and quarter / half markets are not graded
    const b = list[i + 1];
    const paired = b && athleteOf(b) === aid && cleanType(b?.type?.name) === type && +b?.current?.target?.value === line;
    if (paired) i++;
    const over = amText(a?.odds?.american?.value), under = paired ? amText(b?.odds?.american?.value) : null;
    const key = `${aid}|${type}`;
    // Several numbers for one player and market: keep the one priced closest to even (the main line).
    const dO = amToDec(over), dU = amToDec(under);
    const even = dO && dU ? Math.abs((1 / dO) / (1 / dO + 1 / dU) - 0.5) : 1;
    const cur = best.get(key);
    if (!cur || even < cur.even) {
      best.set(key, { line, over, under, even });
      const ol = +a?.open?.target?.value;
      open.set(key, [Number.isFinite(ol) ? ol : line, amText(a?.odds?.american?.open), paired ? amText(b?.odds?.american?.open) : null]);
    }
  }
  return { props: best, open, types };
}

function readGameOdds(item) {
  if (!item) return null;
  const h = item.homeTeamOdds || {}, a = item.awayTeamOdds || {};
  const num = (v) => (v == null || v === '' || !Number.isFinite(+v) ? null : +v);
  return {
    spread: [String(item.details || '').trim() || null, num(item.spread), amOf(h.spreadOdds ?? item.current?.homeTeamOdds?.spreadOdds), amOf(a.spreadOdds ?? item.current?.awayTeamOdds?.spreadOdds)],
    total: [num(item.overUnder), amOf(item.overOdds ?? item.current?.over?.american), amOf(item.underOdds ?? item.current?.under?.american)],
    ml: [amOf(h.moneyLine), amOf(a.moneyLine)]
  };
}

const same = (r, v) => r && JSON.stringify(r.slice(1)) === JSON.stringify(v);
function pushRow(obj, key, vals) {
  const rows = obj[key] || (obj[key] = []);
  if (same(rows[rows.length - 1], vals)) return false;
  rows.push([NOW_ISO, ...vals]);
  return true;
}

async function rosterNames(sp, teamIds) {
  const out = {};
  for (const id of teamIds) {
    const r = await getJson(`https://site.api.espn.com/apis/site/v2/sports/${sp.path}/teams/${id}/roster`).catch(() => null);
    const groups = Array.isArray(r?.athletes) ? r.athletes : [];
    const flat = groups.flatMap(g => (Array.isArray(g?.items) ? g.items : [g]));
    flat.forEach(x => { if (x?.id && (x.displayName || x.fullName)) out[String(x.id)] = x.displayName || x.fullName; });
  }
  return out;
}

async function snapEvent(sp, ev, summary) {
  const comp = ev.competitions?.[0] || {};
  const start = ev.date;
  const startMs = Date.parse(start);
  const state = comp.status?.type?.state || ev.status?.type?.state;
  if (state !== 'pre' || !(startMs > NOW.getTime())) return;   // stop once a game starts
  if (startMs - NOW.getTime() > HORIZON_H * 3600e3) return;
  const base = `https://sports.core.api.espn.com/v2/sports/${sp.path.replace('/', '/leagues/')}/events/${ev.id}/competitions/${ev.id}`;
  const odds = await getJson(`${base}/odds`).catch(() => null);
  const items = odds?.items || [];
  const prov = items.find(i => /draft\s*kings/i.test(i?.provider?.name || '')) || items.find(i => i?.propBets?.$ref) || items[0];
  const dir = path.join(OUT, sp.sport, etDate(new Date(startMs)));
  const file = path.join(dir, `${ev.id}.json`);
  let doc = null;
  try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* new */ }
  if (!doc) doc = { v: 1, sport: sp.sport, eventId: String(ev.id), name: ev.name || ev.shortName || '', start, book: '', players: {}, polls: [], props: {}, open: {}, game: {} };
  doc.start = start;   // games get moved
  let changed = false;
  if (prov) {
    doc.book = prov.provider?.name || doc.book;
    const g = readGameOdds(prov);
    if (g) {
      if (g.spread[0] || g.spread[1] != null) changed = pushRow(doc.game, 'spread', g.spread) || changed;
      if (g.total[0] != null) changed = pushRow(doc.game, 'total', g.total) || changed;
      if (g.ml[0] || g.ml[1]) changed = pushRow(doc.game, 'ml', g.ml) || changed;
    }
  }
  let all = [];
  if (prov?.propBets?.$ref) {
    const ref = https(prov.propBets.$ref);
    const sep = ref.includes('?') ? '&' : '?';
    const first = await getJson(`${ref}${sep}limit=1000`).catch(() => null);
    if (first) {
      all = first.items || [];
      const pages = Math.min(8, +first.pageCount || 1);
      for (let p = 2; p <= pages; p++) {
        const more = await getJson(`${ref}${sep}limit=1000&page=${p}`).catch(() => null);
        if (more?.items) all = all.concat(more.items);
      }
    }
    if (!first) { log(`  ${sp.sport} ${ev.id}: props feed did not answer; this poll is not recorded`); return; }
  }
  const { props, open, types } = parseProps(all);
  props.forEach((v, k) => { changed = pushRow(doc.props, k, [v.line, v.over, v.under]) || changed; if (!doc.open[k]) doc.open[k] = open.get(k); });
  // Props that were up before and are gone now: one "taken down" row.
  Object.keys(doc.props).forEach(k => { if (!props.has(k)) changed = pushRow(doc.props, k, [null, null, null]) || changed; });
  const need = [...new Set([...props.keys()].map(k => k.split('|')[0]))].filter(a => !doc.players[a]);
  if (need.length) {
    const teamIds = (comp.competitors || []).map(c => c.team?.id || c.id).filter(Boolean);
    Object.assign(doc.players, await rosterNames(sp, teamIds));
  }
  doc.polls.push(NOW_ISO);
  summary.events++; summary.props += props.size; if (changed) summary.changed++;
  types.forEach((n, t) => { summary.types[t] = (summary.types[t] || 0) + n; });
  const soon = startMs - NOW.getTime() <= 75 * 60e3;   // the closing window needs its polls on record
  if (changed || soon) summary.mustCommit = true;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(doc));
  log(`  ${sp.sport} ${ev.id} ${doc.name}: ${props.size} props${changed ? ' (changed)' : ''}${soon ? ' (closing window)' : ''}`);
}

async function main() {
  const summary = { at: NOW_ISO, events: 0, props: 0, changed: 0, mustCommit: false, types: {}, errors: [] };
  for (const sp of SPORTS) {
    const urls = sp.dated
      ? [etDate(NOW), etDate(new Date(NOW.getTime() + 24 * 3600e3))].map(d => `https://site.api.espn.com/apis/site/v2/sports/${sp.path}/scoreboard?dates=${d}`)
      : [`https://site.api.espn.com/apis/site/v2/sports/${sp.path}/scoreboard`];
    const seen = new Set();
    for (const u of urls) {
      let sb;
      try { sb = await getJson(u); } catch (e) { summary.errors.push(String(e.message)); continue; }
      for (const ev of sb?.events || []) {
        if (seen.has(ev.id)) continue;
        seen.add(ev.id);
        try { await snapEvent(sp, ev, summary); } catch (e) { summary.errors.push(`${sp.sport} ${ev.id}: ${e.message}`); }
      }
    }
  }
  // Commit at least every 3 hours even when nothing moved, so the polls that confirm a line are kept.
  const stateFile = path.join(OUT, 'state.json');
  let st = {};
  try { st = JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { /* first run */ }
  const stale = !st.lastCommitAt || NOW.getTime() - Date.parse(st.lastCommitAt) > 3 * 3600e3;
  // With no games for a week (All-Star break, offseason) still commit once: GitHub switches a schedule off after 60 quiet days.
  const quiet = !st.lastCommitAt || NOW.getTime() - Date.parse(st.lastCommitAt) > 7 * 24 * 3600e3;
  const commit = (summary.events > 0 && (summary.mustCommit || stale)) || quiet;
  if (commit) {
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(stateFile, JSON.stringify({ lastCommitAt: NOW_ISO, last: { events: summary.events, props: summary.props, changed: summary.changed, errors: summary.errors.slice(0, 10) } }, null, 1));
  }
  log(JSON.stringify({ ...summary, commit, types: Object.keys(summary.types).length }));
  if (process.env.SNAP_TYPES) log(JSON.stringify(summary.types));
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `commit=${commit ? 'yes' : 'no'}\n`);
  if (!commit && summary.events > 0) {
    // Nothing worth a commit: put the files back so the working tree stays clean.
    log('no commit this time');
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1); });
