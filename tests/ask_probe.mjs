import { M, makeData, ask } from './ask_harness.mjs';
const data = makeData();
let ctx = {};
const qs = process.argv.slice(2).length ? process.argv.slice(2) : [
  'how did yesterday go?', 'how has jokic done?', "what's jokic's best market", 'best players this season', 'worst players last 30 days', 'which market is most accurate?',
  'is the model overconfident?', 'top 15 vs 16-30', 'A++ vs A+ last 30 days', 'biggest misses this week', 'near misses', 'who is on a hit streak?', 'trend by week',
  'how is the daily ladder doing?', 'murray', 'how did jamal murray do on rebounds', 'what about assists?', 'and last week?', 'jokic vs embiid', 'what hit yesterday?',
  'show me todays picks', 'how many picks have we tracked', 'since when are we tracking', 'gold motor vs everyone else', 'picks vs the celtics', 'how did OKC players do in november',
  'live vs rebuilt', 'model 70%+', 'how did the #1 pick do', 'embid points', 'wembenyama', 'sga', 'holiday', 'jrue holiday', 'pj washington', 'wizards', 'how do we do on mondays',
  'dec 1 to dec 5', 'who beats the model', 'hottest players', 'help', 'hi', 'what is the weather', 'three pointers record', 'how did threes do', 'which players should i trust on rebounds', 'thanks'];
for (const q of qs) {
  const a = ask(q, data, ctx); ctx = a.ctx;
  console.log(`\n>>> ${q}   [${a.P.intent}${a.P.dim ? ':' + a.P.dim : ''}${a.P.followUp ? ' follow-up' : ''}]\n${a.text}`);
  if (a.rows.length) console.log(a.rows.slice(0, 4).map(r => '   | ' + r.join(' | ')).join('\n'));
  if (a.chips && a.chips.length) console.log('   chips: ' + a.chips.map(c => c.label).join(' / '));
}
