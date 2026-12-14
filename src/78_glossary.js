    // =========================================================================
    // GLOSSARY — hover (or long-press on a phone) any stat abbreviation or
    // model term to see what it means. Text anywhere in the app is scanned
    // automatically after every render; matches get a dotted underline.
    // =========================================================================
    // [terms separated by |, short title, plain-English meaning, { ci: case-insensitive phrase }]
    const GLOSSARY = [
      // ---- box-score stats & markets
      ['PTS', 'Points', 'Points scored.'],
      ['REB', 'Rebounds', 'Total rebounds, offensive plus defensive.'],
      ['AST', 'Assists', 'Passes that lead directly to a made basket.'],
      ['STL', 'Steals', 'Times he took the ball away from the other team.'],
      ['BLK', 'Blocks', 'Opponent shots he blocked.'],
      ['3PM', '3-pointers made', 'Three-point shots made.'],
      ['3PT', '3-point shots', 'Three-point shots, shown as made-attempted.'],
      ['PRA', 'Points + Rebounds + Assists', 'All three stats added together; the prop line is for the total.'],
      ['P+R', 'Points + Rebounds', 'Points and rebounds added together.'],
      ['P+A', 'Points + Assists', 'Points and assists added together.'],
      ['R+A', 'Rebounds + Assists', 'Rebounds and assists added together.'],
      ['S+B', 'Steals + Blocks', 'Steals and blocks added together ("stocks").'],
      ['STL+BLK', 'Steals + Blocks', 'Steals and blocks added together: a box-score proxy for defensive activity (deflections, contests).'],
      ['MIN', 'Minutes', 'Minutes played. Projections start from expected minutes.', { ctx: 'th' }], // MIN is also Minnesota's team code
      ['FG', 'Field goals', 'Shots from the floor (2s and 3s), shown as made-attempted.'],
      ['FGA', 'Field-goal attempts', 'Shots taken from the floor (2s and 3s).'],
      ['FT', 'Free throws', 'Free throws, shown as made-attempted.'],
      ['FTA', 'Free-throw attempts', 'Trips to the line. Lots of FTA means he attacks the rim and draws fouls.'],
      ['PF/G', 'Personal fouls per game', 'Average fouls committed per game. 3+ means foul trouble can cut his minutes.'],
      ['PF', 'Personal fouls', 'Fouls committed. Six fouls and he is out of the game. (On rosters, PF also means power forward.)'],
      ['TO', 'Turnovers', 'Times he lost the ball to the other team.'],
      ['PTS/36', 'Points per 36 minutes', 'Scoring rate scaled to 36 minutes so starters and bench players compare fairly.'],
      ['REB/36', 'Rebounds per 36 minutes', 'Rebounding rate scaled to 36 minutes.'],
      ['FTA/36', 'Free-throw attempts per 36', 'Trips to the line per 36 minutes: how hard he attacks the rim.'],
      ['STL+BLK/36', 'Steals + blocks per 36', 'Defensive activity per 36 minutes.'],
      ['PPG', 'Points per game', 'Average points per game.'],
      ['RPG', 'Rebounds per game', 'Average rebounds per game.'],
      ['APG', 'Assists per game', 'Average assists per game.'],
      ['Opp PPG', 'Opponent points per game', 'Points this team allows per game.'],
      ['W-L', 'Record', 'Wins and losses this season.'],
      // ---- advanced
      ['USG%|USG', 'Usage rate', 'Share of his team\'s plays he finishes (shot, free throws or turnover) while on the floor. Higher usage = more chances to score.'],
      ['L7 USG%', 'Usage, last 7 games', 'Usage rate over his last 7 games. Compared with his season usage to spot role changes.'],
      ['Szn USG%|SZN USG%', 'Season usage', 'Usage rate over the whole season.'],
      ['TS%', 'True shooting %', 'Scoring efficiency that counts 2s, 3s and free throws. League average is about 57-58%.'],
      ['eFG%', 'Effective field-goal %', 'Field-goal % that counts a made 3 as 1.5 makes, because it is worth more.'],
      ['Opp eFG%', 'Opponent effective FG%', 'How well opponents shoot against this team. Lower = better defense.'],
      ['3PAr|3PAR', '3-point attempt rate', 'Share of his shots that are 3-pointers. High 3PAr = streakier results.'],
      ['FTr|FTR', 'Free-throw rate', 'Free-throw attempts per field-goal attempt. High FTr = a steadier scoring floor, because free throws don\'t depend on a hot shooting night.'],
      ['AST%', 'Assist %', 'Share of teammates\' baskets he assisted while on the floor.'],
      ['REB%', 'Rebound %', 'Share of available rebounds he grabbed while on the floor.'],
      ['ORB%|OREB%', 'Offensive rebound %', 'Share of his team\'s missed shots that get rebounded back. For a defense, high opponent ORB% means more rebounds available.'],
      ['DREB%', 'Defensive rebound %', 'Share of opponents\' missed shots he rebounds.'],
      ['TOV%', 'Turnover %', 'Share of possessions that end in a turnover.'],
      ['AST/TO', 'Assist-to-turnover ratio', 'Assists per turnover.'],
      ['NetRtg|NETRTG|Net Rtg', 'Net rating', 'Points scored minus points allowed per 100 possessions while he (or the team) is on the floor.'],
      ['OFFRTG|ORtg', 'Offensive rating', 'Points scored per 100 possessions.'],
      ['DEFRTG|DRtg|DRTG', 'Defensive rating', 'Points allowed per 100 possessions. Lower = better defense.'],
      ['Adj DRtg|ADJ DRTG', 'Adjusted defensive rating', 'Points allowed per 100 possessions, adjusted for opponent strength. Lower = tougher matchup; the model leans Overs against high numbers.'],
      ['PIE', 'Player Impact Estimate', 'NBA.com\'s share of all game events (points, rebounds, assists…) a player accounts for.'],
      ['Pace|PACE', 'Pace', 'Possessions per 48 minutes. Faster games mean more shots and more stats for everyone.'],
      ['DvP', 'Defense vs Position', 'How this defense ranks against a player\'s position (1 = toughest, 30 = most generous).'],
      ['Paint Rk', 'Paint defense rank', 'How well the defense protects the rim (30 = weakest).'],
      ['O/U', 'Over/Under (game total)', 'The sportsbook\'s total points for the game. Higher totals usually mean more stats.'],
      ['ATS', 'Against the spread', 'Results versus the point spread.'],
      ['B2B', 'Back-to-back', 'Second game on consecutive nights.'],
      ['G/F', 'Guard / forward', 'Position: plays both guard and forward.'],
      // ---- windows & sources
      ['L5', 'Last 5 games', 'Average or hit count over his last 5 games.'],
      ['L7', 'Last 7 games', 'Average or hit count over his last 7 games.'],
      ['L10', 'Last 10 games', 'His last 10 games. "L10 hits 7/10" = he cleared this line in 7 of his last 10.'],
      ['SZN|Szn', 'Season', 'Whole-season figure.'],
      ['ESPN', 'ESPN data', 'Live data from ESPN: slate, rosters, injuries, game logs and box scores. "ESPN · 22g" = built from 22 games of his game log.'],
      ['NBA.com', 'NBA.com stats', 'NBA.com advanced stats (usage, PIE…). The site blocks direct loading, so they come from the snapshot or your paste.'],
      ['BBRef', 'Basketball-Reference', 'Basketball-Reference.com team ratings, pasted in Tab 6 to refresh the matchup numbers.'],
      // ---- model & betting terms
      ['EV|EV%|+EV', 'Expected value', 'Average profit per $1 staked at your book\'s price if the model\'s win % is right. +EV = the price pays more than the risk.'],
      ['A++', 'Grade A++', 'Top grade. Priced props: +6% EV or more and strong insulation. Unpriced (v3.2): the calibrated chance of clearing is 60% or more (pushes left out).'],
      ['A+', 'Grade A+', 'Second grade. Priced: +1.5% EV or more and solid insulation. Unpriced (v3.2): a calibrated chance of 56% or more.'],
      ['A+/A++', 'A+ and A++ grades', 'The two best grades.'],
      ['FLAG', 'FLAG grade', 'Two or more red flags or very low insulation. The model says stay away.'],
      ['SGP', 'Same-game parlay', 'Legs from the same game. Their results are linked, so the slip math accounts for correlation.'],
      ['DNP', 'Did not play', 'He sat out. The pick is voided, not counted as a miss.'],
      ['ROI', 'Return on investment', 'Profit divided by total amount staked.'],
      ['SD|σ', 'Standard deviation', 'How much his stat typically swings from game to game. Bigger SD = less predictable.'],
      ['P25|P75', 'Floor / ceiling', '25th and 75th percentile outcomes: a quiet night and a good night.'],
      ['CDF', 'Cumulative distribution', 'Chance the stat lands at or below a value.'],
      ['LIVE', 'Live pick', 'Captured before tip-off, with the information available then.'],
      ['REBUILT', 'Rebuilt pick', 'Recreated after the fact for a day the site wasn\'t open, using only games played before that date (no injury news).'],
      ['AUTO', 'Auto-candidate', 'Picked by the daily scan of every rotation player; shown at the model\'s typical line.'],
      ['MODEL', 'Model-only prop', 'No book price yet, so it has win % and a fair price but no EV.'],
      ['Gold Motor', 'Gold Motor', 'Players whose recent box scores show extra effort (defensive activity, rebounding, rim pressure) on top of scoring volume. Gold name + ★.'],
      ['Kelly|quarter-Kelly', 'Kelly stake', 'Bet sizing from edge and price. Quarter-Kelly bets a quarter of the full Kelly amount to keep swings small.'],
      ['Brier', 'Brier score', 'Average squared gap between the model\'s probability and what happened (0 = perfect, 0.25 = coin flip). Lower is better.'],
      ['model said', 'Model said', 'The average win probability the model gave these picks before the games. Compare with how often they actually hit.', { ci: true }],
      ['hit rate', 'Hit rate', 'Share of graded picks that won (pushes and DNPs excluded).', { ci: true }],
      ['model proj|model projection', 'Model projection', 'The model\'s expected stat for tonight: expected minutes × his recent per-minute rates × matchup adjustments.', { ci: true }],
      ['win prob', 'Win probability', 'The model\'s chance this side of the line wins, from the full distribution of outcomes.', { ci: true }],
      ['L10 hits', 'Last-10 hits', 'How many of his last 10 games cleared this exact line.', { ci: true }],
      ['insulation|cold-night insulation|Cold-Night Floor', 'Cold-Night Insulation', '0-100 score for how well the prop survives a bad shooting night: rebounds, assists and free throws help; 3-point reliance, foul trouble, slow pace and tough defense hurt.', { ci: true }],
      ['typical line|model typical line', 'Typical line', 'Where books usually hang the line: the median of his projected outcomes minus 0.5. Auto picks are graded at this line.', { ci: true }],
      ['model grade', 'Model grade', 'Grade without a book price. Since v3.2 it is the calibrated chance of clearing: A++ at 60%+, A+ at 56%+, A below that (B and FLAG still come from red flags and insulation). Add a price to get an EV grade.', { ci: true }],
      ['fair price|fair', 'Fair price', 'The payout multiplier at which this bet breaks even at the model\'s win %. If your book pays more, the bet is +EV.', { ci: true }],
      ['push', 'Push', 'The stat lands exactly on a whole-number line; the stake comes back.', { ci: true }],
      ['void', 'Void', 'Not graded: a push or the player didn\'t play.', { ci: true }],
      ['gap', 'Gap', 'Actual hit rate minus what the model said. Near zero = honest probabilities; negative = the model was overconfident.', { ci: true }],
      ['calibration', 'Calibration', 'Whether 60% picks really hit about 60% of the time. Since v3.2 the model also calibrates itself: for each stat it checks how often lines at each chance really hit on earlier days and moves its whole curve to match (switch: Learning From Past Results).', { ci: true }],
      ['calibrated', 'Calibrated chance', 'The model\'s chance after its calibration step: lines it gave a certain chance on earlier days hit at a different rate, so the curve is moved to match (recent days count more; a higher line never gets a bigger chance than a lower one).', { ci: true }],
      ['implied', 'Implied probability', 'The win chance the book\'s price implies (1 ÷ multiplier, before removing the book\'s margin).', { ci: true }],
      ['vig', 'Vig', 'The sportsbook\'s built-in margin. Removing it ("de-vig") gives the book\'s honest probability.', { ci: true }],
      ['matchup weight', 'Matchup weight', 'Learned: how much of the pace/defense adjustment really shows up in results (1 = all of it, 0.5 = half).', { ci: true }],
      ['base fix', 'Base fix', 'Learned multiplier on minutes × rates. Below 1 means the raw projection ran high.', { ci: true }],
      ['spread fix', 'Spread fix', 'Learned multiplier on the projection\'s variance. Above 1 means real results swing more than the raw model thought.', { ci: true }],
      ['unseen-day error|walk-forward', 'Walk-forward test', 'Each day is predicted using only corrections learned from earlier days, then scored. Negative error change = the fix helped on games it hadn\'t seen.', { ci: true }],
      ['player-games', 'Player-games', 'One player in one game: the unit the learning counts.', { ci: true }],
      ['silent spike|role spike|usage spike', 'Role / usage spike', 'Usage up 2.5+ points over his season level, or shot volume up 12%+ lately: a bigger role than his season averages show.', { ci: true }],
      ['foul trap|foul watch', 'Foul trouble', 'He averages 3+ fouls; foul trouble can cut his minutes.', { ci: true }],
      ['slow pace', 'Slow pace', 'Opponent plays slowly (fewer possessions), which drags down counting stats.', { ci: true }],
      ['elite D', 'Elite defense', 'Opponent\'s adjusted defensive rating is among the league\'s best: tough for Overs.', { ci: true }],
      ['blowout spread|blowout', 'Blowout risk', 'A big point spread: starters may sit the 4th quarter if the game gets lopsided.', { ci: true }],
      ['tanking vet big', 'Tanking vet big', 'Veteran big man on a losing team whose minutes may get cut to develop younger players.', { ci: true }],
      ['secondary playmaker', 'Secondary playmaker', 'Not the main ball-handler, so his assists depend on someone else.', { ci: true }],
      ['pure 3PM variance', '3PM variance', '3-pointers made is one of the streakiest stats.', { ci: true }],
      ['leg acc', 'Leg accuracy', 'Share of graded paper-slip legs that hit.', { ci: true }],
      ['model legs', 'Model legs', 'Graded picks with the model\'s probability saved. 300 is the point where the Report Card becomes reliable.', { ci: true }],
      ['no-vig|market prob', 'No-vig probability', 'The book\'s Over and Under prices with its margin removed: the market\'s honest estimate of the chance.', { ci: true }],
      ['teammate out', 'Teammate out', 'A teammate is listed out tonight. The model applies how this player\'s minutes and per-minute numbers changed in past games without him, shrunk for small samples.', { ci: true }],
      ['pace weight|defense weight|glass weight', 'Learned matchup weight', 'How much of this matchup adjustment really shows up in results for this stat (1 = all of it, 0.5 = half, 1.5 = more than the model assumed).', { ci: true }],
      ['recency', 'Recency', 'How fast the model forgets old games. Faster = leans on the last few games; slower = leans on the season.', { ci: true }],
      ['ladder|daily ladder', 'Daily ladder', 'Bet a slip that roughly doubles your stake; if it hits, roll everything into the next day\'s slip. One miss resets it to the starting stake.', { ci: true }],
      ['est. payout|est.', 'Estimated payout', 'No book feed: the model\'s fair price minus an assumed book margin, rounded down. Check the real payout on your book.', { ci: true }],
      ['all legs hit', 'All legs hit', 'The model\'s chance every leg wins, including the link between legs from the same game.', { ci: true }],
      ['rung', 'Rung', 'One day of the ladder. Rung 3 means two straight wins so far.', { ci: true }],
      // ---- Dancing in the Dark (long-shot odds, Tab 4)
      ['long shot|long shots|long-shot', 'Long shot', 'A big-night milestone with roughly a 4–30% chance after the tail check (fair odds about +230 to +2400). It misses most nights, so the price has to pay for that.', { ci: true }],
      ['tail check|tail-checked', 'Tail check', 'On real games the model\'s raw chances for big nights ran high and his usual night ran a little low, so long shots blend the two (on the log-odds scale) and re-fit the blend every day from how past long shots went. Alt lines on the Prop Board well above the model\'s center get the same check, fading out toward the center; the posted line keeps the core model. The raw model read is shown next to every checked number.', { ci: true }],
      ['fair odds', 'Fair odds', 'The chance (after the tail check) turned into American odds with no book margin. If your book pays longer (a bigger + number), it\'s value by this read.', { ci: true }],
      ['his usual|his usual night', 'His usual night', 'How often he gets there on a normal night: his season games so far, before tonight\'s minutes, matchup and teammate news.', { ci: true }],
      ['lift', 'Lift', 'Chance ÷ his-usual chance. 2.0× means tonight\'s setup makes the big night twice as likely as his normal night.', { ci: true }],
      ['setup|setups|best setups', 'Setup', 'A long shot where tonight\'s read is at least 15% above his usual night: teammates out, more minutes, a fast or soft matchup, a hot stretch.', { ci: true }],
      ['worth it at', 'Worth it at', 'The price that leaves a 10% cushion over the fair odds, for model error. At that price the model sees about +10% EV.', { ci: true }],
      ['raw pace', 'Raw pace', 'The straight tick rate: his stat so far stretched over 48 minutes. 18 points in the first quarter reads as 72, which almost never happens.', { ci: true }],
      ['honest projection', 'Honest projection', 'Where he should finish: the pregame read blended with what he is doing tonight (it counts for more as his minutes pile up), times the minutes he has left, trimmed for blowouts and foul trouble.', { ci: true }],
      ['catching fire', 'Catching fire', 'Live: players whose honest projection has jumped enough to turn a pregame long shot into a real chance (25%+), and long shots already cleared tonight.', { ci: true }],
      ['questionable|doubtful|day-to-day|probable', 'Injury status', 'ESPN injury designation. Questionable ≈ 50/50, Doubtful = unlikely to play, Probable = likely to play.', { ci: true }]
    ];

    const GL = { exact: new Map(), ci: new Map(), re: null, reCi: null, tip: null, queue: new Set(), timer: null, obs: null, holdTimer: null, suppressClick: false };
    const GL_SKIP = 'input,textarea,select,option,script,style,svg,code,pre,.gl,.gl-wrap,[data-no-gloss],#gl-tip,title,noscript';
    const glEsc = (x) => x.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

    function glBuild() {
      const lit = [], phr = [];
      GLOSSARY.forEach(([terms, title, def, opts]) => terms.split('|').forEach(t => {
        const entry = { title, def, ctx: opts?.ctx || null };
        if (opts?.ci) { GL.ci.set(t.toLowerCase(), entry); phr.push(t); }
        else {
          GL.exact.set(t, entry); lit.push(t);
          const up = t.toUpperCase();
          if (up !== t && !GL.exact.has(up)) { GL.exact.set(up, entry); lit.push(up); }
        }
      }));
      const byLen = (a, b) => b.length - a.length;
      GL.re = new RegExp(`(^|[^A-Za-z0-9_+%#./])(${[...new Set(lit)].sort(byLen).map(glEsc).join('|')})(?![A-Za-z0-9_+%])`, 'g');
      GL.reCi = new RegExp(`(^|[^A-Za-z-])(${[...new Set(phr)].sort(byLen).map(glEsc).join('|')})(?![A-Za-z])`, 'gi');
    }
    function glLookup(text) {
      return GL.exact.get(text) || GL.ci.get(text.toLowerCase()) || null;
    }
    // Over/Under line chips like o29.5 / u11.5
    const GL_LINE_RE = /(^|[^A-Za-z0-9])([ou])(\d{1,3}(?:\.\d)?)(?![A-Za-z0-9.])/g;

    function glMatches(text, parent) {
      const out = [];
      for (const re of [GL.re, GL.reCi, GL_LINE_RE]) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(text))) {
          const at = m.index + m[1].length;   // group 1 is the character before the match (or nothing at the start)
          if (re === GL_LINE_RE) out.push({ i: at, len: m[0].length - m[1].length, entry: { title: m[2] === 'o' ? `Over ${m[3]}` : `Under ${m[3]}`, def: m[2] === 'o' ? `The pick wins if he finishes above ${m[3]}.` : `The pick wins if he finishes below ${m[3]}.` } });
          else { const e = glLookup(m[2]); if (e && (!e.ctx || parent?.closest(e.ctx))) out.push({ i: at, len: m[2].length, entry: e }); }
          if (m[0].length === 0) re.lastIndex++;
        }
      }
      out.sort((a, b) => a.i - b.i || b.len - a.len);
      const keep = [];
      let end = -1;
      out.forEach(x => { if (x.i >= end) { keep.push(x); end = x.i + x.len; } });
      return keep;
    }

    function glAnnotateText(node) {
      const text = node.nodeValue;
      if (!text || text.length < 2 || !/[A-Za-z]/.test(text)) return;
      const parent = node.parentElement;
      if (!parent || parent.closest(GL_SKIP)) return;
      let ms = glMatches(text, parent);
      // In paragraphs, underline each term only once
      const para = parent.closest('p');
      if (para) {
        const seen = new Set([...para.querySelectorAll('.gl')].map(g => g.dataset.glT));
        ms = ms.filter(m => !seen.has(m.entry.title) && seen.add(m.entry.title));
      }
      if (!ms.length) return;
      // One inline wrapper so flex/grid parents (buttons, chips) don't add gaps between the pieces
      const frag = document.createElement('span');
      frag.className = 'gl-wrap';
      let pos = 0;
      ms.forEach(({ i, len, entry }) => {
        if (i > pos) frag.appendChild(document.createTextNode(text.slice(pos, i)));
        const span = document.createElement('span');
        span.className = 'gl';
        span.dataset.glT = entry.title;
        span.dataset.glD = entry.def;
        span.textContent = text.slice(i, i + len);
        frag.appendChild(span);
        pos = i + len;
      });
      if (pos < text.length) frag.appendChild(document.createTextNode(text.slice(pos)));
      parent.replaceChild(frag, node);
    }
    function glAnnotate(root) {
      if (!root || !GL.re) return;
      if (root.nodeType === 3) { glAnnotateText(root); return; }
      if (root.nodeType !== 1 || root.closest?.(GL_SKIP)) return;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(glAnnotateText);
    }
    function glFlush() {
      GL.timer = null;
      if (GL.obs) GL.obs.disconnect();
      const roots = [...GL.queue].filter(n => n.isConnected);
      GL.queue.clear();
      roots.forEach(n => { try { glAnnotate(n); } catch (e) { /* never break rendering */ } });
      if (GL.obs) { GL.obs.observe(document.body, { childList: true, subtree: true, characterData: true }); GL.obs.takeRecords(); }
    }
    function glQueue(n) { GL.queue.add(n); if (!GL.timer) GL.timer = setTimeout(glFlush, 60); }

    // ---------------------------------------------------------------- tooltip
    function glShow(el) {
      const tip = GL.tip;
      if (!tip || !el) return;
      tip.innerHTML = `<div class="text-[11px] font-bold text-cyan-300 mb-0.5"></div><div class="text-[11px] leading-snug text-gray-200"></div>`;
      tip.firstChild.textContent = el.dataset.glT || el.textContent;
      tip.lastChild.textContent = el.dataset.glD || '';
      tip.style.display = 'block';
      const r = el.getBoundingClientRect();
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      let left = Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), window.innerWidth - tw - 8);
      let top = r.bottom + 8;
      if (top + th > window.innerHeight - 8) top = Math.max(8, r.top - th - 8);
      tip.style.left = `${left}px`; tip.style.top = `${top}px`;
      GL.current = el;
    }
    function glHide() { if (GL.tip) GL.tip.style.display = 'none'; GL.current = null; }

    function initGlossary() {
      glBuild();
      GL.tip = document.createElement('div');
      GL.tip.id = 'gl-tip';
      GL.tip.setAttribute('role', 'tooltip');
      GL.tip.className = 'fixed z-[200] max-w-[280px] px-3 py-2 rounded-xl border border-cyan-500/30 bg-[#0B1220]/95 shadow-2xl backdrop-blur pointer-events-none';
      GL.tip.style.display = 'none';
      document.body.appendChild(GL.tip);
      document.addEventListener('mouseover', (e) => { const g = e.target.closest?.('.gl'); if (g) glShow(g); });
      document.addEventListener('mouseout', (e) => { const g = e.target.closest?.('.gl'); if (g && !g.contains(e.relatedTarget)) glHide(); });
      // Touch: long-press anywhere, or a plain tap when the term isn't inside a button/link
      document.addEventListener('touchstart', (e) => {
        const g = e.target.closest?.('.gl');
        if (!g) { if (GL.current) glHide(); return; }
        clearTimeout(GL.holdTimer);
        GL.holdTimer = setTimeout(() => { glShow(g); GL.suppressClick = true; }, 420);
      }, { passive: true });
      document.addEventListener('touchend', () => clearTimeout(GL.holdTimer), { passive: true });
      document.addEventListener('touchmove', () => clearTimeout(GL.holdTimer), { passive: true });
      document.addEventListener('click', (e) => {
        if (GL.suppressClick) { GL.suppressClick = false; e.preventDefault(); e.stopPropagation(); return; }
        const g = e.target.closest?.('.gl');
        if (g && !g.closest('button,a,[onclick],label,summary')) { if (GL.current === g) glHide(); else glShow(g); }
      }, true);
      window.addEventListener('scroll', glHide, { passive: true, capture: true });
      GL.obs = new MutationObserver(recs => recs.forEach(r => {
        if (r.type === 'characterData') glQueue(r.target);
        else r.addedNodes.forEach(n => { if (n.nodeType === 1 || n.nodeType === 3) glQueue(n); });
      }));
      GL.obs.observe(document.body, { childList: true, subtree: true, characterData: true });
      glQueue(document.body);
    }
