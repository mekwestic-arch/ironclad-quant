// Simulates a full NBA regular season of saved data and reports browser-storage size.
import fs from 'fs';
const src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const code = ['20_utils.js', '30_model.js', '35_parsers.js', '66_learning.js', '80_ladder.js', '76_autotrack.js', '42_storage.js'].map(src).join('\n');
const M = new Function(code + '\nreturn { packAutoRecords, packLadders, compactLearnDays, learnEmpty, learnRound, mulberry32 };')();
const rng = M.mulberry32(42);
const DAYS = 170, PICKS_PER_DAY = 22, LIVE_FRACTION = 0.6;
const names = Array.from({ length: 450 }, (_, i) => `Firstname Lastname${i}`);
const teams = ['MIA','IND','CHA','TOR','BKN','CHI','GSW','NOP','LAL','OKC','DEN','SAC','BOS','NYK','PHI','MIL','CLE','DET','ATL','ORL','WAS','HOU','SAS','DAL','MEM','PHX','POR','UTA','MIN','LAC'];
const mk = ['PTS','REB','AST','PRA','P+R','P+A','R+A'];
const dateOf = (i) => new Date(Date.UTC(2026, 9, 21) + i * 864e5).toISOString().slice(0, 10).replace(/-/g, '');
const today = dateOf(DAYS);
const picks = [];
for (let d = 0; d < DAYS; d++) for (let i = 0; i < PICKS_PER_DAY; i++) {
  const live = rng() < LIVE_FRACTION, st = rng() < 0.55 ? 'Hit' : rng() < 0.95 ? 'Miss' : 'Void';
  picks.push({ id: 'x', date: dateOf(d), propId: 'cp_abcdefghijk', sport: 'NBA', player: names[Math.floor(rng() * 450)], team: teams[i % 30], opp: teams[(i + 7) % 30], gameId: 'g', eventId: String(401937000 + d * 10 + (i % 10)),
    market: mk[i % 7], side: 'Over', line: 10 + Math.floor(rng() * 25) + 0.5, mult: null, isModelLine: true, grade: ['A++','A+','A'][i % 3], gradeBasis: 'model', insulation: 60 + Math.floor(rng() * 30),
    flags: rng() < 0.3 ? ['BLOWOUT'] : [], usgSpike: rng() < 0.2, gold: rng() < 0.1, modelProb: +(0.5 + rng() * 0.3).toFixed(4), pushProb: 0, learned: rng() < 0.5, rawProb: +(0.5 + rng() * 0.3).toFixed(4),
    impliedProb: null, evPct: null, proj: +(10 + rng() * 25).toFixed(1), sd: +(3 + rng() * 5).toFixed(2), hitL10: `${6 + Math.floor(rng() * 5)}/10`, nGames: 20 + d % 40, autoRank: 1 + (i % 30),
    modelVersion: 'v2.10', tipISO: '2026-12-06T00:00:00Z', firstSeenAt: '2026-12-05T17:00:00.000Z', capturedAt: '2026-12-05T23:00:00.000Z', locked: true, lockedAt: '2026-12-06T00:00:00.000Z',
    status: st, actualStat: Math.floor(rng() * 40), autoSettled: 'FINAL', source: live ? 'live' : 'rebuilt', dataThrough: live ? null : dateOf(d - 1) });
}
const ladders = [];
for (let d = 0; d < DAYS; d++) for (const L of ['A', 'B']) ladders.push({ id: `${dateOf(d)}|${L}`, date: dateOf(d), ladder: L, source: 'rebuilt', estPayout: 2.13, jointProb: 0.3512, indepProb: 0.3601, correlated: true, locked: true, lockedAt: '2026-12-06T00:00:00Z', createdAt: '2026-12-05T17:00:00.000Z',
  legs: Array.from({ length: 5 }, (_, i) => ({ player: names[(d * 7 + i) % 450], athleteId: String(4000000 + i), team: 'MIA', opp: 'IND', gameId: 'g', eventId: '401937103', tipISO: '2026-12-06T00:00:00Z', market: mk[i % 7], rung: 20, line: 19.5, side: 'Over', modelProb: 0.7812, est: 1.17, hitL10: '8/10', seasonRate: 0.833, date: dateOf(d), status: 'Hit', actualStat: 24, autoSettled: 'FINAL' })) });
const learnDays = {};
for (let d = 0; d < DAYS; d++) {
  const day = {};
  for (const cfg of ['std', 'fast', 'slow']) { day[cfg] = {}; for (const m of ['PTS','REB','AST','3PM','PRA','P+R','P+A','R+A','STL','BLK','S+B']) {
    const S = M.learnEmpty().map((_, i) => (i === 0 ? 150 : (rng() * 10 ** (1 + (i % 5))))); day[cfg][m] = M.learnRound(S); } }
  learnDays[dateOf(d)] = day;
}
const histMeta = { processed: Object.fromEntries(Array.from({ length: DAYS }, (_, d) => [dateOf(d), { games: 8, picks: 22, lv: 2, ladv: 1, pv: 2 }])) };
const slips = Array.from({ length: 250 }, (_, i) => ({ id: 'paper_abcdefghijkl', createdAt: '2026-12-05T17:00:00.000Z', stake: 10, mult: 6.2, book: 'Fliff', strategy: 'Ironclad Core', status: 'Won', note: 'pre-game note text',
  legs: Array.from({ length: 3 }, () => ({ ...picks[i], propDate: picks[i].date, closeLine: null })) }));
const size = (o) => JSON.stringify(o).length;
const before = { picks: size(picks), ladders: size(ladders), learn: size({ v: 2, days: learnDays }) };
const after = { picks: size(M.packAutoRecords(picks)), ladders: size(M.packLadders(ladders)), learn: size({ v: 2, days: M.compactLearnDays(learnDays, today).days }) };
const mainState = after.picks + after.ladders + size(histMeta) + size(slips) + 40000;   // + settings, props, rules
const LOG_CACHE = 700000;
// v2.17: team box-score totals (own storage key) — a full regular season, 1,230 games, stored like 63_teamdata.js does
const tdGames = {}, tdDays = {};
let gi = 0;
for (let d = 0; d < DAYS; d++) {
  const n = Math.min(15, Math.max(0, Math.round(1230 / DAYS + (rng() - 0.5) * 6)));
  for (let k = 0; k < n && gi < 1230; k++, gi++) {
    const side = () => [240 + (rng() < 0.06 ? 25 : 0), 95 + Math.floor(rng() * 35), 38 + Math.floor(rng() * 10), 82 + Math.floor(rng() * 14), 10 + Math.floor(rng() * 10), 30 + Math.floor(rng() * 16),
      12 + Math.floor(rng() * 14), 16 + Math.floor(rng() * 16), 7 + Math.floor(rng() * 8), 28 + Math.floor(rng() * 12), 20 + Math.floor(rng() * 12), 5 + Math.floor(rng() * 7), 3 + Math.floor(rng() * 6), 10 + Math.floor(rng() * 8), 15 + Math.floor(rng() * 10)];
    const pos = () => Array.from({ length: 20 }, (_, i) => (i % 4 === 0 ? Math.round((40 + rng() * 20) * 10) / 10 : Math.round(rng() * 300) / 10));
    tdGames[String(401937000 + gi)] = [dateOf(d), teams[k % 30], teams[(k + 9) % 30], side(), side(), pos(), pos()];
  }
  tdDays[dateOf(d)] = [n, n];
}
const TEAM_DATA = size({ v: 1, savedAt: '2026-12-09T17:00:00.000Z', games: tdGames, days: tdDays });
const INJ_WIRE = size({ seen: Object.fromEntries(Array.from({ length: 520 }, (_, i) => [String(4000000 + i), 'a'])), log: Array.from({ length: 150 }, () => ({ at: '2026-12-09T17:05:00.000Z', d: '20261209', id: '4065648', n: 'Firstname Lastname', t: 'MIA', f: 'a', k: 'o', s: 'Out', note: 'Out (Ankle)', c: 'Firstname Lastname (ankle) is out Wednesday against the Pacers.', since: false, g: 12, mv: [{ p: 'Firstname Lastname', t: 'MIA', o: 'IND', m: 'PRA', sd: 'Over', l: 29.5, w: 0.61, gr: 'A+', x: 'chg', w0: 0.57, g0: 'A', l0: 28.5 }] })) });
const mb = (x) => (x / 1e6).toFixed(2) + ' MB';
console.log(`season: ${DAYS} days, ${picks.length} tracked picks, ${ladders.length} ladders, ${slips.length} paper slips`);
console.log(`picks    ${mb(before.picks)} -> ${mb(after.picks)}`);
console.log(`ladders  ${mb(before.ladders)} -> ${mb(after.ladders)}`);
console.log(`learning ${mb(before.learn)} -> ${mb(after.learn)}`);
console.log(`main state (picks+ladders+slips+meta+settings) ${mb(mainState)} + injury wire ${mb(INJ_WIRE)}`);
console.log(`team box-score totals (v2.17, ${gi} games) ${mb(TEAM_DATA)}`);
console.log(`TOTAL incl. game-log cache cap ${mb(mainState + INJ_WIRE + TEAM_DATA + after.learn + LOG_CACHE)}  (old format: ${mb(before.picks + before.ladders + before.learn + size(histMeta) + size(slips) + 40000 + 1500000)})`);
