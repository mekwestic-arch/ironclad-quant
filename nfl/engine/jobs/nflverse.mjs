// Finished games in full detail, from the free public nflverse files (CC BY 4.0): box scores, snap counts, every throw and run, and what
// each defender allowed. Output: one file per week, data/season/{year}/w{week}.json. No key needed.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { B, BOX, DFN, O, OFF, zoneOf } from '../core/box.mjs';
import { abbr } from '../core/teams.mjs';
import { wkOf } from '../core/util.mjs';
import { sleep } from './net.mjs';

const REL = 'https://github.com/nflverse/nflverse-data/releases/download', GAMES = 'https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv';
export const FILES = (y) => ({ games: GAMES, stats: `${REL}/stats_player/stats_player_week_${y}.csv.gz`, pbp: `${REL}/pbp/play_by_play_${y}.csv.gz`, snaps: `${REL}/snap_counts/snap_counts_${y}.csv.gz`, def: `${REL}/pfr_advstats/advstats_week_def_${y}.csv`, rush: `${REL}/pfr_advstats/advstats_week_rush_${y}.csv`, rec: `${REL}/pfr_advstats/advstats_week_rec_${y}.csv`, roster: `${REL}/rosters/roster_${y}.csv` });
export async function pull(url, { tries = 4, optional = false } = {}) {
  let last = ''; for (let i = 0; i < tries; i++) { try { const r = await fetch(url, { signal: AbortSignal.timeout(180000), headers: { 'user-agent': 'ironclad-quant' } }); if (r.ok) { const b = Buffer.from(await r.arrayBuffer()); return (b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b).toString('utf8'); } last = r.status; if (r.status === 404) break; } catch (e) { last = e.message; } await sleep(2000 * (i + 1)); }
  if (optional) return ''; throw new Error(`${last} ${url}`);
}
const local = (dir, f) => { for (const p of [path.join(dir, f), path.join(dir, `${f}.gz`)]) if (fs.existsSync(p)) { const b = fs.readFileSync(p); return (b[0] === 0x1f ? zlib.gunzipSync(b) : b).toString('utf8'); } return ''; };
export const fromDisk = (dir, y) => ({ games: local(dir, 'games.csv'), stats: local(dir, `spw_${y}.csv`), pbp: local(dir, `pbp_${y}.csv`), snaps: local(dir, `snap_${y}.csv`), def: local(dir, `adv_def_${y}.csv`), rush: local(dir, `adv_rush_${y}.csv`), rec: local(dir, `adv_rec_${y}.csv`), roster: local(dir, `ro_${y}.csv`) });

// A quick CSV reader that only keeps the columns asked for. Handles quotes, commas and line breaks inside them.
export function readCsv(text, want, each) {
  if (!text) return 0; let p = 0, n = 0, head = null, pick = null, max = 0; const L = text.length;
  while (p < L) {
    const out = head ? new Array(want.length).fill('') : []; let c = 0, done = false;
    while (!done) {
      let v; if (text.charCodeAt(p) === 34) { let q = p + 1, s = ''; for (;;) { const e = text.indexOf('"', q); if (e < 0) { v = s + text.slice(q); p = L; break; } if (text.charCodeAt(e + 1) === 34) { s += text.slice(q, e + 1); q = e + 2; continue; } v = s + text.slice(q, e); p = e + 1; break; } }
      else { let e = p; if (head && c > max) { e = text.indexOf('\n', p); if (e < 0) e = L; p = Math.min(L, e); v = ''; } else { while (e < L) { const ch = text.charCodeAt(e); if (ch === 44 || ch === 10) break; e++; } v = text.slice(p, e); p = e; } }
      if (head) { const k = pick[c]; if (k !== undefined) out[k] = v.endsWith('\r') ? v.slice(0, -1) : v; } else out.push(v.replace(/\r$/, ''));
      const ch = text.charCodeAt(p); if (p >= L || ch === 10) { done = true; p++; } else p++; c++;
    }
    if (!head) { head = out; pick = {}; want.forEach((w, i) => { const k = head.indexOf(w); if (k >= 0) { pick[k] = i; max = Math.max(max, k); } }); } else if (out[0] !== '' || out[1] !== '') { each(out); n++; }
  }
  return n;
}
const table = (text, want) => { const a = []; readCsv(text, want, (r) => a.push(Object.fromEntries(want.map((w, i) => [w, r[i]])))); return a; };
const num = (v) => (v === '' || v == null || v === 'NA' ? 0 : +v || 0), maybe = (v) => (v === '' || v == null || v === 'NA' || !Number.isFinite(+v) ? null : +v), r1 = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
// Eastern kickoff time on the schedule -> UTC
export function kickoff(day, clock) { const g = Date.parse(`${day}T${clock || '13:00'}:00Z`), p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(g)).map(x => [x.type, x.value])), seen = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour === '24' ? '00' : p.hour}:${p.minute}:00Z`); return new Date(g + (g - seen)).toISOString().replace(':00.000Z', 'Z'); }

const GRP = { CB: 'CB', DB: 'CB', S: 'S', FS: 'S', SS: 'S', SAF: 'S', LB: 'LB', ILB: 'LB', OLB: 'LB', MLB: 'LB', DE: 'DL', DT: 'DL', NT: 'DL', DL: 'DL', EDGE: 'DL' }, POS = { QB: 'Q', RB: 'R', FB: 'R', HB: 'R', WR: 'W', TE: 'T', K: 'K' };
export function schedule(text, y) {
  return table(text, ['game_id', 'season', 'game_type', 'week', 'gameday', 'gametime', 'away_team', 'away_score', 'home_team', 'home_score', 'location', 'espn', 'spread_line', 'total_line', 'roof', 'temp', 'wind', 'stadium']).filter(g => +g.season === y).map(g => ({ gid: g.game_id, id: g.espn, wk: +g.season * 100 + +g.week, d: g.gameday.replaceAll('-', ''), start: kickoff(g.gameday, g.gametime), home: abbr(g.home_team), away: abbr(g.away_team), neutral: g.location === 'Neutral', score: g.home_score === '' || g.home_score === 'NA' ? null : [+g.home_score, +g.away_score], spread: maybe(g.spread_line) == null ? null : -maybe(g.spread_line) || 0, total: maybe(g.total_line), roof: g.roof || '', temp: maybe(g.temp), wind: maybe(g.wind) }));
}
export function buildWeeks(T, y, { log = () => {} } = {}) {
  const games = schedule(T.games, y).filter(g => g.score && g.id), by = new Map(games.map(g => [g.gid, { ...g, box: new Map(), off: [new Array(OFF.length).fill(0), new Array(OFF.length).fill(0)], dfn: [], z: {}, dir: {}, qz: {} }])), seen = new Set();
  const g2e = new Map(), p2g = new Map(), info = new Map(); table(T.roster, ['gsis_id', 'espn_id', 'pfr_id', 'full_name', 'position', 'jersey_number', 'height', 'weight', 'birth_date', 'team', 'depth_chart_position']).forEach(r => { if (!r.gsis_id) return; if (r.espn_id && r.espn_id !== 'NA') g2e.set(r.gsis_id, Math.round(+r.espn_id)); if (r.pfr_id) p2g.set(r.pfr_id, r.gsis_id); info.set(r.gsis_id, r); });
  const syn = (g) => -(+String(g).replace(/\D/g, '') % 1e9), pid = (g) => g2e.get(g) || syn(g);                             // a few players have no ESPN number; they get a private one
  const names = {}, late = new Map(), snapOf = new Map();
  table(T.snaps, ['game_id', 'pfr_player_id', 'player', 'position', 'team', 'offense_pct', 'defense_pct', 'offense_snaps', 'defense_snaps']).forEach(r => { const g = by.get(r.game_id); if (!g) return; const id = p2g.get(r.pfr_player_id), side = abbr(r.team) === g.home ? 0 : 1; if (id) snapOf.set(`${r.game_id}|${id}`, r1(100 * num(r.offense_pct), 0)); if (num(r.defense_snaps) > 0) late.set(`${r.game_id}|${r.pfr_player_id}`, [id ? pid(id) : 0, r.player, (/^(CB|DB|S|FS|SS|SAF)$/.test(r.position) && GRP[info.get(id)?.depth_chart_position]) || GRP[r.position] || 'LB', side, r1(100 * num(r.defense_pct), 0), 0, 0, 0, 0, 0, 0]); });
  table(T.def, ['game_id', 'pfr_player_id', 'pfr_player_name', 'team', 'def_targets', 'def_yards_allowed', 'def_completions_allowed', 'def_receiving_td_allowed', 'def_pressures', 'def_ints']).forEach(r => { const a = late.get(`${r.game_id}|${r.pfr_player_id}`); if (!a) return; a[5] = num(r.def_targets); a[6] = num(r.def_yards_allowed); a[7] = num(r.def_completions_allowed); a[8] = num(r.def_receiving_td_allowed); a[9] = num(r.def_pressures); a[10] = num(r.def_ints); });
  late.forEach((a, k) => { const g = by.get(k.split('|')[0]); if (g && (a[4] >= 25 || a[5] > 0 || a[9] > 0)) g.dfn.push(a); });
  const brk = new Map(); [[T.rush, 'rushing_broken_tackles'], [T.rec, 'receiving_broken_tackles']].forEach(([t, c]) => table(t, ['game_id', 'pfr_player_id', c]).forEach(r => { const id = p2g.get(r.pfr_player_id); if (id && by.has(r.game_id)) brk.set(`${r.game_id}|${id}|${c[1]}`, num(r[c])); }));
  // box scores
  const C = ['game_id', 'player_id', 'player_display_name', 'position', 'team', 'completions', 'attempts', 'passing_yards', 'passing_tds', 'passing_interceptions', 'sacks_suffered', 'carries', 'rushing_yards', 'rushing_tds', 'targets', 'receptions', 'receiving_yards', 'receiving_tds', 'special_teams_tds', 'def_tds', 'fumble_recovery_tds', 'receiving_air_yards', 'receiving_yards_after_catch', 'fg_made', 'pat_made', 'fg_att', 'pat_att'];
  const row = (g, id) => { let r = g.box.get(id); if (!r) { r = new Array(BOX.length).fill(0); r[B.pid] = pid(id); g.box.set(id, r); } return r; };
  table(T.stats, C).forEach(r => {
    const g = by.get(r.game_id); if (!g) return; seen.add(r.game_id); const p0 = POS[r.position], att = num(r.attempts), car = num(r.carries), tgt = num(r.targets), kick = num(r.fg_att) + num(r.pat_att), snap = snapOf.get(`${r.game_id}|${r.player_id}`) ?? 0, pos = p0 || (att > 2 ? 'Q' : car > tgt ? 'R' : tgt ? 'W' : null); if (!pos || (!(snap > 0) && !att && !car && !tgt && !kick)) return;
    const b = row(g, r.player_id); Object.assign(b, { [B.side]: abbr(r.team) === g.home ? 0 : 1, [B.pos]: pos, [B.snap]: snap, [B.cmp]: num(r.completions), [B.att]: att, [B.pyd]: num(r.passing_yards), [B.ptd]: num(r.passing_tds), [B.int]: num(r.passing_interceptions), [B.sk]: num(r.sacks_suffered), [B.car]: car, [B.ryd]: num(r.rushing_yards), [B.rtd]: num(r.rushing_tds), [B.tgt]: tgt, [B.rec]: num(r.receptions), [B.cyd]: num(r.receiving_yards), [B.ctd]: num(r.receiving_tds), [B.xtd]: num(r.special_teams_tds) + num(r.def_tds) + num(r.fumble_recovery_tds), [B.air]: num(r.receiving_air_yards), [B.yac]: num(r.receiving_yards_after_catch), [B.brk]: (brk.get(`${r.game_id}|${r.player_id}|u`) || 0) + (brk.get(`${r.game_id}|${r.player_id}|e`) || 0), [B.fgm]: num(r.fg_made), [B.xpm]: num(r.pat_made), [B.kpt]: 3 * num(r.fg_made) + num(r.pat_made) });
    const i = info.get(r.player_id); names[b[B.pid]] = [r.player_display_name, pos, i?.jersey_number && i.jersey_number !== 'NA' ? String(Math.round(+i.jersey_number)) : '', maybe(i?.height), maybe(i?.weight), i?.birth_date && i.birth_date !== 'NA' ? i.birth_date : null];
  });
  // men on the field who never touched the ball still count as having played
  snapOf.forEach((snap, k) => { if (!(snap >= 8)) return; const [gid, id] = k.split('|'), g = by.get(gid), i = info.get(id), pos = POS[i?.position]; if (!g || !seen.has(gid) || g.box.has(id) || !pos || pos === 'K') return; const b = row(g, id), side = snapSide(T, gid, id); if (side == null) { g.box.delete(id); return; } b[B.side] = side; b[B.pos] = pos; b[B.snap] = snap; names[b[B.pid]] = names[b[B.pid]] || [i.full_name, pos, i.jersey_number && i.jersey_number !== 'NA' ? String(Math.round(+i.jersey_number)) : '', maybe(i.height), maybe(i.weight), i.birth_date || null]; });
  // every play
  const W = ['game_id', 'posteam', 'play_type', 'qb_dropback', 'pass_attempt', 'rush_attempt', 'sack', 'receiving_yards', 'rushing_yards', 'air_yards', 'pass_location', 'run_location', 'receiver_player_id', 'rusher_player_id', 'passer_player_id', 'epa', 'success', 'yardline_100', 'two_point_attempt', 'qb_scramble', 'qb_kneel'];
  const plays = readCsv(T.pbp, W, (r) => {
    const g = by.get(r[0]), ty = r[2]; if (!g || +r[18] === 1 || !(ty === 'pass' || ty === 'run' || ty === 'qb_kneel' || ty === 'qb_spike')) return; const side = abbr(r[1]) === g.home ? 0 : 1, o = g.off[side], yl = +r[17]; o[O.pl]++;
    if (+r[3] === 1) { const y = Math.max(0, Math.min(45, num(r[7]))); o[O.db]++; o[O.py] += y; o[O.pe] += num(r[15]); o[O.ps] += num(r[16]); o[O.sk] += num(r[6]); if (y >= 20) o[O.x20]++; }
    if (+r[4] === 1 && r[12]) { const y = num(r[7]), z = r[9] === '' || r[9] === 'NA' ? -1 : zoneOf(+r[9], r[10]), b = g.box.get(r[12]); if (b) { if (y > b[B.clg]) b[B.clg] = y; if (yl <= 20) b[B.rzt]++; } if (z >= 0) { o[O.y0 + z] += y; o[O.t0 + z]++; const p = pid(r[12]), a = (g.z[p] = g.z[p] || new Array(24).fill(0)); a[z]++; a[12 + z] += y; if (r[14]) { const q = pid(r[14]), c = (g.qz[q] = g.qz[q] || new Array(24).fill(0)); c[z]++; c[12 + z] += y; } } }
    if (+r[5] === 1 && r[13]) { const y = num(r[8]), b = g.box.get(r[13]); if (b) { if (y > b[B.rlg]) b[B.rlg] = y; if (yl <= 10 && +r[20] !== 1) b[B.rzc]++; } if (+r[20] !== 1 && +r[19] !== 1) { o[O.ru]++; o[O.ry] += Math.max(-5, Math.min(25, y)); o[O.re] += num(r[15]); o[O.rs] += num(r[16]); if (y >= 12) o[O.x12]++; const k = { left: 0, middle: 1, right: 2 }[r[11]]; if (k != null) { o[O.dyL + k] += y; o[O.dcL + k]++; const p = pid(r[13]), a = (g.dir[p] = g.dir[p] || new Array(6).fill(0)); a[k]++; a[3 + k] += y; } } }
  });
  const weeks = new Map(); let full = 0; by.forEach(g => { if (!seen.has(g.gid) || g.off[0][O.pl] < 20) return; full++; const { gid, box, off, ...rest } = g, out = { ...rest, src: 'n', off: off.map(o => o.map(v => r1(v, 1))), box: [...box.values()].sort((a, b) => a[B.side] - b[B.side] || 'QRWTK'.indexOf(a[B.pos]) - 'QRWTK'.indexOf(b[B.pos]) || b[B.snap] - a[B.snap] || a[B.pid] - b[B.pid]), dfn: rest.dfn.sort((a, b) => a[3] - b[3] || b[4] - a[4] || a[1].localeCompare(b[1])) }; const w = weeks.get(g.wk) || { v: 1, wk: g.wk, games: [], names: {} }; w.games.push(out); out.box.forEach(b => { w.names[b[B.pid]] = names[b[B.pid]]; }); weeks.set(g.wk, w); });
  weeks.forEach(w => w.games.sort((a, b) => a.start.localeCompare(b.start) || a.id - b.id)); log(`${y}: ${full} games, ${plays} plays`); return weeks;
}
let sides = null; function snapSide(T, gid, id) { if (!sides || sides.t !== T) { sides = { t: T, m: new Map() }; const p2g = new Map(); table(T.roster, ['gsis_id', 'pfr_id']).forEach(r => { if (r.pfr_id) p2g.set(r.pfr_id, r.gsis_id); }); table(T.snaps, ['game_id', 'pfr_player_id', 'team']).forEach(r => { const g = p2g.get(r.pfr_player_id); if (g) sides.m.set(`${r.game_id}|${g}`, abbr(r.team)); }); } const t = sides.m.get(`${gid}|${id}`), h = abbr(gid.split('_')[3]); return t ? (t === h ? 0 : 1) : null; }
export function saveWeeks(root, y, weeks) { let n = 0; const dir = path.join(root, 'data', 'season', String(y)); fs.mkdirSync(dir, { recursive: true }); weeks.forEach((w, wk) => { const f = path.join(dir, `w${String(wk % 100).padStart(2, '0')}.json`), s = JSON.stringify({ ...w, names: Object.fromEntries(Object.keys(w.names).sort().map(k => [k, w.names[k]])) }); if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== s) { fs.writeFileSync(f, s); n++; } }); return n; }
void DFN; void wkOf;
