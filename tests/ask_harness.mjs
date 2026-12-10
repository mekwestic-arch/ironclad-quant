// Shared harness: loads the pure modules + the ask engine, and builds a synthetic season.
import fs from 'node:fs';
import path from 'node:path';
const src = (f) => fs.readFileSync(path.join(import.meta.dirname, '..', 'src', f), 'utf8');
const code = ['20_utils.js', '30_model.js', '80_ladder.js', '79_askbot.js'].map(src).join('\n');
export const M = new Function(code + '\nreturn { askAnswer, askParse, askRerun, askFilter, askRecord, askMatch, askLabel, addDaysToKey, mulberry32, ladderStatus };')();
export function makeData(today = '20261208') {
  const rng = M.mulberry32(7);
  const players = [['Nikola Jokic', 'DEN'], ['Joel Embiid', 'PHI'], ['Jamal Murray', 'DEN'], ['Dejounte Murray', 'NOP'], ['Jrue Holiday', 'POR'], ['Shai Gilgeous-Alexander', 'OKC'],
    ['Victor Wembanyama', 'SAS'], ['Jaren Jackson Jr.', 'MEM'], ["De'Aaron Fox", 'SAS'], ['Coby White', 'CHI'], ['Giannis Antetokounmpo', 'MIL'], ['Luka Doncic', 'LAL'], ['Jalen Brunson', 'NYK'], ['Jalen Williams', 'OKC'], ['P.J. Washington', 'DAL'], ['Anthony Edwards', 'MIN']];
  const opps = ['BOS', 'MIA', 'LAL', 'GSW', 'WAS', 'MIN', 'DEN', 'CHA'];
  const markets = ['PTS', 'REB', 'AST', 'PRA', 'P+R', 'P+A', 'R+A', '3PM'];
  const recs = [];
  for (let d = 48; d >= 0; d--) {
    const date = M.addDaysToKey(today, -d);
    for (let i = 0; i < 12; i++) {
      const [player, team] = players[(i * 7 + d) % players.length];
      const market = markets[(i + d) % markets.length];
      const mp = +(0.52 + rng() * 0.25).toFixed(4);
      const pending = d === 0;
      const hit = rng() < (player === 'Nikola Jokic' ? 0.8 : player === 'Coby White' ? 0.3 : mp);
      const line = 10 + ((i * 3 + d) % 20) + 0.5;
      const status = pending ? 'Pending' : (rng() < 0.03 ? 'Void' : hit ? 'Hit' : 'Miss');
      const actual = status === 'Hit' ? Math.ceil(line + rng() * 8) : status === 'Miss' ? Math.floor(line - 0.5 - rng() * 9) : '';
      recs.push({ id: `${date}|${player}|${market}`, date, player, team, opp: opps[(i + d) % opps.length], market, side: 'Over', line, grade: ['A++', 'A+', 'A'][i % 3], gradeBasis: 'model',
        modelProb: mp, pushProb: 0, status, actualStat: actual, source: d > 20 ? 'rebuilt' : 'live', autoRank: (i % 2 ? 16 + i : 1 + i), gold: i % 5 === 0, flags: [] });
    }
  }
  const ladders = [];
  for (let d = 20; d >= 0; d--) {
    const date = M.addDaysToKey(today, -d);
    for (const L of ['A', 'B']) ladders.push({ id: `${date}|${L}`, date, ladder: L, source: 'rebuilt', estPayout: 2.1, jointProb: 0.36, legs: [0, 1, 2, 3].map(k => ({ player: players[(k + d) % 16][0], market: 'PTS', rung: 15, line: 14.5, est: 1.2, modelProb: 0.78, status: d === 0 ? 'Pending' : rng() < 0.8 ? 'Hit' : 'Miss', actualStat: 20 })) });
  }
  return { recs, ladders, today, ladderStart: 10 };
}
export const strip = (h) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
export function ask(q, data, ctx) { const a = M.askAnswer(q, data, ctx || {}); return { ...a, text: strip(a.html), rows: a.table ? a.table.rows.map(r => r.map(strip)) : [] }; }
