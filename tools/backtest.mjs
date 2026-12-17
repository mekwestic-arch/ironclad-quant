#!/usr/bin/env node
// Walk-forward backtest from Backup JSON files (NBA and/or NFL), using the same code as the sites (src/69e_backtest.js).
// Usage: node tools/backtest.mjs ironclad-history-....json [ironclad-nfl-backup-....json]
//          [--min-ev 0.03] [--universe scans|picks|auto|paper] [--prob site|model] [--devig power|mult] [--json]
import fs from 'node:fs';
import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname);
const code = fs.readFileSync(path.join(here, '..', 'src', '69e_backtest.js'), 'utf8');
const B = new Function(code + '\nreturn { runBacktest, btRowsFromLedger, btText };')();

const args = process.argv.slice(2);
const cfg = {};
const files = [];
let asJson = false;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--min-ev') cfg.minEv = +args[++i];
  else if (a === '--universe') cfg.universe = args[++i];
  else if (a === '--prob') cfg.prob = args[++i];
  else if (a === '--devig') cfg.devig = args[++i];
  else if (a === '--json') asJson = true;
  else files.push(a);
}
if (!files.length) { console.error('Give one or more Backup JSON files (Tab 5 → Backup JSON on either site).'); process.exit(2); }
const sets = files.map(f => {
  const raw = JSON.parse(fs.readFileSync(f, 'utf8'));
  const L = raw.ledger || raw;
  if (!L || (!L.decisions && !L.scans)) { console.error(`${f}: no ledger in this file (it needs v3.4 / NFL v2.1.1 or later)`); process.exit(2); }
  const sport = L.sport || (raw.kind === 'ironclad-nfl-backup' ? 'nfl' : 'nba');
  return { ...L, sport };
});
const report = B.runBacktest(B.btRowsFromLedger(sets, cfg), cfg);
console.log(asJson ? JSON.stringify(report, null, 1) : B.btText(report));
