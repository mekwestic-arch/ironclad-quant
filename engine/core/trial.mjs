// Ideas on trial. Each one is a single sentence with its rule, sample size and pass mark written down BEFORE the games are played.
// The season so far only suggests an idea. The verdict comes from later games alone, is made once, at the size set in advance, and
// has to hold at the price Novig really asked, not only against a fair price.
import { filterOf, runIdea } from './lab.mjs';
import { LAB_COLS, labRow } from './record.mjs';

export const PASS_Z = 2.5;             // eight ideas at once: at 2 standard errors one would pass by luck about 1 time in 6; at 2.5, about 1 in 20
export const NOVIG_MIN = 100;          // plays with a real Novig price needed before "it made money there" means anything
export const LOCKED = '20261225';      // only games after this day count
export const IDEAS = [
  { id: 'c-soft', tag: 'Centers, soft defense', t: 'Centers go over on points and rebounds against the five softest defenses for centers.', f: { stats: ['PTS', 'REB'], pos: 'C', posRk: [26, 30] }, need: 300 },
  { id: 'g-soft', tag: 'Guards, soft defense', t: 'Guards go over on points and assists against the five softest defenses for guards.', f: { stats: ['PTS', 'AST'], pos: 'G', posRk: [26, 30] }, need: 600 },
  { id: 'f-soft', tag: 'Forwards, soft defense', t: 'Forwards go over on points and rebounds against the five softest defenses for forwards.', f: { stats: ['PTS', 'REB'], pos: 'F', posRk: [26, 30] }, need: 600 },
  { id: 'out', tag: 'Key teammate out', t: 'Players go over on points and assists when a key teammate is out.', f: { stats: ['PTS', 'AST'], out: true }, need: 600 },
  { id: 'd-worst', tag: 'Points, bottom-five defense', t: 'Scorers go over against the five worst defenses in the league.', f: { stats: ['PTS'], defRk: [26, 30] }, need: 600 },
  { id: 'money-on', tag: 'Money on the Over', t: 'The Over hits when 90% or more of the money waiting on Novig wants it.', f: { stats: [], share: [90, 100] }, need: 600 },
  { id: 'money-off', tag: 'Money against the Over', t: 'The Over hits when 90% or more of the money waiting on Novig is against it.', f: { stats: [], share: [0, 10] }, need: 600 },
  // Written down on Dec 26, 2026. Four seasons of closing lines suggest about a third of a point more often per extra minute, and nearly all of it on
  // players losing minutes, so this one is a long shot and gets a long trial.
  { id: 'more-min', tag: 'Extra minutes', t: 'Players expected to get at least 3 more minutes than lately go over.', f: { stats: [], extra: [3, 48] }, need: 3000, day: '20261226' }
].map(x => ({ day: LOCKED, ...x }));

const blank = () => ({ n: 0, hits: 0, exp: 0, v: 0, sq: 0, nights: 0, nov: { n: 0, hits: 0, cost: 0, units: 0 } });
function add(t, d) { t.n += d.n; t.hits += d.hits; t.exp += d.exp; t.v += d.v; t.sq += (d.hits - d.exp) ** 2; t.nights++; t.nov.n += d.nov.n; t.nov.hits += d.nov.hits; t.nov.cost += d.nov.cost; t.nov.units += d.nov.units; }
const close = (t) => { const sd = Math.sqrt(Math.max(t.v, t.sq)); return { ...t, sd, z: sd > 0 ? (t.hits - t.exp) / sd : 0, gap: t.n ? 100 * (t.hits - t.exp) / t.n : null, luck: t.n ? 200 * sd / t.n : null }; };

export function trial(L, idea) {
  const before = blank(), after = blank(); let full = false;
  runIdea(L, idea.f).byDay.forEach(d => { if (d.day <= idea.day) add(before, d); else if (!full) { add(after, d); full = after.n >= idea.need; } });   // whole nights, then it stops for good
  const past = close(before), now = close(after), beat = now.z >= PASS_Z, paid = now.nov.n >= NOVIG_MIN ? now.nov.units > 0 : null;
  return { past, now, need: idea.need, state: !full ? 'open' : !beat || paid === false ? 'failed' : paid ? 'passed' : 'unpaid' };
}
export function trialWords(r) {
  if (r.state === 'open') return r.now.n ? `${r.need - r.now.n} plays to go. The verdict comes at ${r.need}, not before.` : `Starts with the next games. The verdict comes at ${r.need} plays.`;
  if (r.state === 'passed') return 'Passed. It beat the prices by more than luck and made money at what Novig asked. Start small: past results usually shrink.';
  if (r.state === 'unpaid') return 'It beat the fair prices, but too few of the plays were for sale on Novig to say it makes money there.';
  return r.now.z >= PASS_Z ? 'Failed. It beat the fair prices but lost money at what Novig asked.' : 'Failed. The prices already knew it. Drop this one.';
}

// Which of tonight's main lines fit which ideas. -> Map of play id -> [idea ids]
export function tonightFits(slate, base, ideas = IDEAS) {
  const out = new Map(), tests = ideas.map(x => [x.id, filterOf(x.f)]);
  slate.plays.forEach(p => { const r = labRow(slate, base, p, { d: slate.day, nov: slate.players.get(p.pid).game.nov }); if (!r) return; const c = Object.fromEntries(LAB_COLS.map(([n], i) => [n, [r[i]]])), ids = tests.filter(([, ok]) => ok(c, 0)).map(([id]) => id); if (ids.length) out.set(p.id, ids); }); return out;
}
// The few numbers the Tonight page shows next to a pick, so it doesn't have to load the whole season file.
export const trialSummary = (L) => Object.fromEntries(IDEAS.map(x => { const r = trial(L, x), g = (t) => [t.n, t.gap == null ? null : +t.gap.toFixed(1), t.luck == null ? null : +t.luck.toFixed(1)]; return [x.id, { state: r.state, past: g(r.past), now: g(r.now) }]; }));
