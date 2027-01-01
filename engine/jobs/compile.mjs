// Season files -> the files the website loads. Pure computing; no network.
import path from 'node:path';
import { ABBRS } from '../core/teams.mjs';
import { buildSeason } from '../core/season.mjs';
import { buildBase, logRow } from '../core/base.mjs';
import { RECORD_FROM, buildRecord } from '../core/record.mjs';
import { openLab } from '../core/lab.mjs';
import { trialSummary } from '../core/trial.mjs';
import { rankCoaches } from '../core/steady.mjs';
import { addDays, etDay, seasonOf } from '../core/util.mjs';
import { listDays, readJson, writeJson } from './net.mjs';

// Wins and losses as ESPN counts them, from the next game of every team. Our own count has the NBA Cup final in it, a real game for the
// averages that doesn't count in the standings.
export function recordsOf(games) { const out = {}; [...games].sort((a, b) => a.start.localeCompare(b.start)).forEach(g => [g.home, g.away].forEach((t, i) => { const m = /^(\d+)-(\d+)$/.exec(g.rec?.[i] || ''); if (m && !out[t]) out[t] = [+m[1], +m[2]]; })); return out; }
export const setRecords = (teams, recs) => { Object.entries(recs).forEach(([t, [w, l]]) => { const T = teams[t]; if (T && Math.abs(w + l - T.w - T.l) <= 1) { T.w = w; T.l = l; } }); };
export function compile(root, { now = Date.now(), sched = [], nights = {}, recs = {}, log: say = console.log } = {}) {
  const today = etDay(now), year = seasonOf(today), dir = path.join(root, 'data', 'season', String(year)), site = path.join(root, 'data', 'site');
  const days = listDays(dir).filter(d => d < today).map(d => readJson(path.join(dir, `${d}.json`))); if (!days.length) { say('no season files'); return null; }
  days.forEach(d => { const nt = nights[d.date]; if (nt?.kal) d.games.forEach(g => { if (!g.kal && nt.kal[g.id]) g.kal = nt.kal[g.id]; }); });
  const S = buildSeason(days, readJson(path.join(site, 'rosters.json'))), defenders = readJson(path.join(site, 'defenders_src.json'));
  const base = buildBase(S, today > S.through ? today : null, { defenders, upcoming: sched.filter(g => g.d <= addDays(today, 2)).map(g => [g.away, g.home]), at: new Date(now).toISOString() });
  const { record, lab } = buildRecord(S, defenders, { from: RECORD_FROM(year), live: nights, before: readJson(path.join(root, 'data/train/minutes_before.json'), {}) }); lab.order = ABBRS; record.trials = trialSummary(openLab(lab)); const log = readJson(path.join(root, 'data/train/log.json'), []); record.rival.practice = log.at(-1) || null; record.minutes.practice = readJson(path.join(root, 'data/train/minutes_log.json'), []).at(-1) || null; base.use = { num: record.rival.on, picks: record.rival.picks.on };   // which version runs the page and the lists
  const logs = {}; S.byPlayer.forEach((rows, pid) => { if (base.players[pid]) logs[pid] = rows.slice().reverse().map(logRow); });
  const coaches = readJson(path.join(site, 'coaches.json')); if (coaches?.year === year) try { Object.entries(rankCoaches(S, coaches)).forEach(([t, c]) => { if (base.teams[t]) base.teams[t].coach = c; }); } catch (e) { say(`note: coaches ${e.message}`); }   // only a label; never a reason to stop
  setRecords(base.teams, recs); base.sched = sched.slice(0, 60); base.season = year; const at = base.at;
  const size = { base: writeJson(path.join(site, 'base.json'), base), logs: writeJson(path.join(site, 'logs.json'), { v: 1, at, logs }), record: writeJson(path.join(site, 'record.json'), { at, ...record }), lab: writeJson(path.join(site, 'lab.json'), { at, ...lab }) };
  say(`compiled through ${base.through}: ${Object.keys(base.players).length} players, ${record.nights.length} nights, ${lab.n} lines; sizes ${JSON.stringify(size)}`); return { base, record, lab };
}
