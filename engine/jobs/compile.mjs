// Season files -> the files the website loads. Pure computing; no network.
import path from 'node:path';
import { ABBRS } from '../core/teams.mjs';
import { indexSeason } from '../core/season.mjs';
import { buildBase } from '../core/base.mjs';
import { RECORD_FROM, buildRecord } from '../core/record.mjs';
import { addDays, etDay } from '../core/util.mjs';
import { readJson, writeJson } from './net.mjs';
import { readSeason } from './season.mjs';

export const LOG_ALL = 22;                                   // every game of a season fits in the main file
export function compile(root, year, { now = Date.now(), sched = [], weeks = {}, left = {}, log = console.log } = {}) {
  const tests = readJson(path.join(root, 'data/train/log.json'), []);
  const site = path.join(root, 'data', 'site'), cur = readSeason(root, year), last = readSeason(root, year - 1); if (!cur.length) { log('no season files'); return null; }
  const S = indexSeason([...last, ...cur], readJson(path.join(site, 'rosters.json'))), next = addDays(etDay(now), 1), D = next > S.through ? next : null, base = buildBase(S, D, { at: new Date(now).toISOString(), logN: LOG_ALL, wk: sched[0]?.wk || null });
  const { record, lab } = buildRecord(S, { from: RECORD_FROM(year), live: weeks, left }); lab.order = ABBRS; record.rival.practice = tests.at(-1) || null; base.use = { num: record.rival.on, picks: record.rival.picks.on };   // which version runs the page and the lists
  base.sched = sched.slice(0, 48); base.season = year; const at = base.at;
  const size = { base: writeJson(path.join(site, 'base.json'), base), record: writeJson(path.join(site, 'record.json'), { at, ...record }), lab: writeJson(path.join(site, 'lab.json'), { at, ...lab }) };
  log(`compiled through ${base.through}: ${Object.keys(base.players).length} players, ${record.weeks.length} weeks, ${lab.n} lines; sizes ${JSON.stringify(size)}`); return { S, base, record, lab };
}
