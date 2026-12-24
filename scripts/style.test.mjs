// node scripts/style.test.mjs
import assert from 'node:assert';
import { shotCounts, buildStyle } from './style_model.mjs';
import { rowsFrom } from './style.mjs';
const S = (type, text, x, y, pts) => shotCounts({ type: { text: type }, text, coordinate: { x, y }, pointsAttempted: pts });
//                                                                        ra pa mi c3 o3 dr cu pu pl po
assert.deepEqual(S('Driving Layup Shot', 'x makes driving layup', 25, 3, 2), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0]);
assert.deepEqual(S('Jump Shot', 'x misses 24-foot three point jumper', 3, 4, 3), [0, 0, 0, 1, 0, 0, 0, 0, 0, 0]);
assert.deepEqual(S('Pullup Jump Shot', 'x makes 25-foot three pointer', 11, 21, 3), [0, 0, 0, 0, 1, 0, 0, 0, 1, 0]);
assert.deepEqual(S('Turnaround Fade Away Jump Shot', 'x', 38, 10, 2), [0, 0, 1, 0, 0, 0, 0, 0, 0, 1]);
assert.deepEqual(S('Layup Shot Putback', 'x', -214748340, -214748365, 2), [1, 0, 0, 0, 0, 0, 0, 1, 0, 0]);
assert.deepEqual(S('Driving Dunk Shot', 'x', 25, 1, 2)[6], 0);
// A made-up league: "slashers" score 6 more than usual against team T0 and shooters don't; the ranks must say so for slashers only.
const T = Array.from({ length: 30 }, (_, i) => `T${i}`), games = []; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let d = 0; d < 60; d++) for (let k = 0; k < 15; k++) {
  const a = (k + d) % 30, b = (k * 2 + 15 + d * 7) % 30; if (a === b) continue;
  const side = (t, o) => Array.from({ length: 8 }, (_, i) => { const sl = i % 2 === 0, pts = Math.round(14 + (sl && o === 0 ? 6 : 0) + (rnd() - 0.5) * 8);
    return [t * 100 + i, T[t], T[o], 'F', 28, pts, 2, 10, ...(sl ? [6, 2, 1, 0, 1, 6, 1, 1, 0, 0] : [1, 1, 1, 2, 5, 1, 0, 0, 4, 0])]; });
  games.push({ id: `${d}-${k}`, date: `2026${String(1 + Math.floor(d / 28)).padStart(2, '0')}${String(1 + d % 28).padStart(2, '0')}`, rows: [...side(a, b), ...side(b, a)] });
}
const out = buildStyle(games, [['T5', 'T0']], { 100: 'One' }), at = out.teams.indexOf('T0');
assert.equal(out.teams.length, 30);
assert.equal(out.players['502'].r[at], 30, 'slashers: T0 is the softest');
assert.ok(out.players['503'].r[at] < 30, 'shooters: T0 is not');
assert.deepEqual([...out.players['502'].r].sort((a, b) => a - b), Array.from({ length: 30 }, (_, i) => i + 1));
assert.equal(out.players['502'].s.T0.length, 4); assert.ok(out.players['502'].s.T0.every(x => x.length === 4));
assert.ok(out.check.t > 2, 'the season check sees it');
assert.equal(buildStyle([], []).teams.length, 0);
// Order in must not matter, and later games must not change an earlier-only build
assert.deepEqual(buildStyle([...games].reverse(), [['T5', 'T0']], { 100: 'One' }), out);
const ath = (id, n, min) => ({ athlete: { id, displayName: n, position: { abbreviation: 'G' } }, stats: [min, '12', '4'] });
const box = rowsFrom({ plays: [{ shootingPlay: true, type: { text: 'Jump Shot' }, coordinate: { x: 25, y: 26 }, pointsAttempted: 3, participants: [{ athlete: { id: '9' } }, { athlete: { id: '8' } }] }, { shootingPlay: true, type: { text: 'Free Throw - 1 of 2' }, participants: [{ athlete: { id: '9' } }] }],
  boxscore: { players: [{ team: { abbreviation: 'GS' }, statistics: [{ names: ['MIN', 'PTS', 'AST'], athletes: [ath('9', 'A', '30'), { ...ath('7', 'B', undefined), didNotPlay: true }] }] }, { team: { abbreviation: 'NY' }, statistics: [{ names: ['MIN', 'PTS', 'AST'], athletes: [ath('8', 'C', '20')] }] }] } });
assert.deepEqual(box.rows[0], [9, 'GSW', 'NYK', 'G', 30, 12, 4, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]); assert.equal(box.rows.length, 2);
console.log('style tests passed');
