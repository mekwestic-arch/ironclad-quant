// One-off: put the closing lines and the last prices before kickoff of past games into the season files, so the replay sees what the
// site would have seen. From here on the nightly job does this with the prices the site itself saved.
//   node engine/jobs/history.mjs <folder with prices> <season folder> <year>
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { SERIES } from '../core/feed.mjs';
import { nameKey } from '../core/util.mjs';

const [, , dir, out, year] = process.argv, LINE = { 'Total Passing Yards': 'PASS', 'Total Passing Touchdowns': 'PTD', 'Total Pass Completions': 'CMP', 'Total Passing Attempts': 'ATT', 'Total Passing Interceptions': 'INT', 'Total Passing Plus Rushing Yards': 'P+R', 'Total Rushing Yards': 'RUSH', 'Total Carries': 'CAR', 'Total Rushing Plus Receiving Yards': 'R+R', 'Total Receiving Yards': 'RECY', 'Total Receptions': 'REC', 'Longest Reception': 'LREC', 'Longest Rush': 'LRSH', 'Total Kicking Points': 'KP' };
const rd = (f) => (fs.existsSync(f) ? zlib.gunzipSync(fs.readFileSync(f)).toString('utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []), files = fs.readdirSync(out).filter(f => /^w\d+\.json$/.test(f)).map(f => ({ f, j: JSON.parse(fs.readFileSync(path.join(out, f))) })), games = new Map(); files.forEach(({ j }) => j.games.forEach(g => games.set(g.src || g.id, [g, j])));
const byId = new Map(); files.forEach(({ j }) => j.games.forEach(g => byId.set(g.gid || `${Math.floor(g.wk / 100)}_${String(g.wk % 100).padStart(2, '0')}_${g.away}_${g.home}`, [g, j])));
const fix = (s) => String(s).replace(/_LA(?=_|$)/, '_LAR'), miss = {}; let nk = 0, nl = 0, lost = 0;
rd(path.join(dir, `e${year}.jsonl.gz`)).forEach(x => { const hit = byId.get(fix(x.gid)); if (!hit) { lost++; return; } const g = hit[0], m = new Map(); x.props.forEach(([a, t, c, o]) => { const s = LINE[t]; if (!s || !(c > 0) || c % 1 !== .5) return; const k = `${a}|${s}`; if (!m.has(k)) m.set(k, [+a, s, c, o > 0 && o % 1 === .5 ? o : null]); }); g.main = [...m.values()].sort((p, q) => p[0] - q[0] || p[1].localeCompare(q[1])); nl += g.main.length; });
const kal = new Map(); fs.readdirSync(dir).filter(f => /^[mh]\d*\.jsonl\.gz$/.test(f)).forEach(f => rd(path.join(dir, f)).forEach(x => { if (+String(x.g).slice(0, 4) !== +year) return; const q = x.c?.[0]; if (!q || q[1] == null || q[2] == null) return; const n = String(x.n || '').match(/^(.+?):\s*(?:over\s+)?([\d.]+)/i); if (!n || x.x == null) return; const s = SERIES[x.s] || (x.s === 'KXNFLANYTD' ? 'TD' : null); if (!s || q[2] - q[1] > 14 || q[1] <= 0 || q[2] >= 100) return; const a = kal.get(fix(x.g)) || []; a.push([n[1], s, Math.floor(+x.x) + 1, q[1], q[2]]); kal.set(fix(x.g), a); }));
kal.forEach((rows, gid) => { const hit = byId.get(gid); if (!hit) { lost++; return; } const [g, j] = hit, find = new Map(); g.box.forEach(r => { const n = j.names[r[0]]?.[0]; if (n) find.set(nameKey(n), r[0]); }); const o = {}; rows.forEach(([n, s, k, b, a]) => { const id = find.get(nameKey(n)); if (!id) { miss[n] = (miss[n] || 0) + 1; return; } const l = (o[`${id}|${s}`] = o[`${id}|${s}`] || []); if (!l.some(x => x[0] === k)) { l.push([k, b, a]); nk++; } }); g.kal = Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k].sort((a, b) => a[0] - b[0])])); });
files.forEach(({ f, j }) => fs.writeFileSync(path.join(out, f), JSON.stringify(j)));
console.log(`${year}: ${nl} lines, ${nk} prices, games not found ${lost}; names not found: ${Object.entries(miss).sort((a, b) => b[1] - a[1]).slice(0, 25).map(x => x.join(' ')).join(', ')}`);
