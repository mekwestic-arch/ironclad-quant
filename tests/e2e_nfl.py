"""Headless end-to-end checks for the NFL terminal against the synthetic ESPN season (tests/nfl_mock.py)."""
import json, os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from harness import Run, sync_playwright, Mock

results = []
def check(name, ok, detail=''):
    results.append((name, bool(ok)))
    print(('PASS ' if ok else 'FAIL ') + name + ('' if ok or not detail else f'\n     {str(detail)[:600]}'))

SECTIONS = set(sys.argv[1:])   # run only some sections: results brain theme tabs mobile
def want(s): return not SECTIONS or s in SECTIONS

with sync_playwright() as p:
    mock = Mock()
    run = Run(p, mock=mock)
    pg = run.open()
    check('boots: week 14 slate from ESPN with 16 games', pg.evaluate("state.currentWeek") == '2026-2-14' and pg.evaluate("state.slate.games.length") == 16)
    run.wait_history()
    check('history rebuilt weeks 1-13 from box scores', pg.evaluate("Object.keys(state.histWeeks).length") >= 13, pg.evaluate("Object.keys(state.histWeeks)"))
    check('this week: 30 picks tracked, all pending', pg.evaluate("state.picks.filter(p => p.weekKey === '2026-2-14').length") == 30 and pg.evaluate("state.picks.filter(p => p.weekKey === '2026-2-14' && p.status !== 'Pending').length") == 0)


    # ---- forward ledger (v2.1.1): every tracked pick is a frozen decision record
    pg.wait_for_function("ledger.ready", timeout=20000)
    led = pg.evaluate("""(() => { const ds = [...ledger.decisions.values()].filter(d => d.kind === 'auto' && !d.supersededAt && d.features.weekKey === '2026-2-14');
      const picks = state.picks.filter(p => p.weekKey === '2026-2-14');
      return { n: ds.length, picks: picks.length, match: picks.filter(p => ds.some(d => d.athleteId === p.athleteId && d.market === p.market && d.side === p.side && d.line === +p.line)).length,
        feat: ds.filter(d => typeof d.features.proj === 'number' && d.features.grade && typeof d.modelProb === 'number' && d.decidedAt && d.start && d.eventId).length,
        noLeak: ds.filter(d => typeof d.dataThrough === 'number' && d.dataThrough < d.asOf).length, at: ds.map(d => d.id + '@' + d.decidedAt).sort() }; })()""")
    check('ledger: each tracked pick has a frozen decision with the model chance, features and kickoff', led['n'] == led['picks'] == led['match'] and led['feat'] == led['n'] and led['n'] > 0, json.dumps({k: v for k, v in led.items() if k != 'at'}))
    check('ledger: every feature comes from weeks before the game week', led['noLeak'] == led['n'], json.dumps([led['noLeak'], led['n']]))
    again = pg.evaluate("autoTrackLive(state.currentWeek), [...ledger.decisions.values()].filter(d => d.kind === 'auto' && !d.supersededAt && d.features.weekKey === '2026-2-14').map(d => d.id + '@' + d.decidedAt).sort()")
    check('ledger: re-tracking does not rewrite a decision', again == led['at'])

    # ---- position badge and matchup highlight (v2.1.7)
    pg.evaluate("switchTab('board')"); pg.wait_for_timeout(500)
    nb = pg.evaluate("""(() => { const b = [...document.querySelectorAll('span[title="Position"]')].map(x => x.textContent);
      const hl = [...document.querySelectorAll('span[title]')].map(x => x.textContent).filter(t => /^(Soft vs|Tough vs|Bad defense|Elite defense)/.test(t));
      return { badges: b.length, pos: [...new Set(b)], hl: hl.length, sample: hl.slice(0, 4) }; })()""")
    check('NFL cards show a position badge (QB / RB / WR / TE)', nb['badges'] >= 10 and set(nb['pos']) <= {'QB', 'RB', 'WR', 'TE', 'K', 'FB'}, json.dumps(nb))
    check('NFL cards facing a soft or tough defense for their position are highlighted', nb['hl'] >= 1, json.dumps(nb))
    card = pg.locator('span[title="Position"]').first.locator('xpath=ancestor::div[contains(@class,"panel-glass")][1]')
    card.evaluate("el => el.scrollIntoView({ block: 'center' })"); pg.wait_for_timeout(300); card.screenshot(path='/tmp/nfl_badge.png')

    if want('brain'):
        # ---- the brain
        S = pg.evaluate("brainSummary()")
        check('brain studied the replayed season', S['weeks'] >= 10 and S['seen'] > 1000, S)
        check('every replayed week is stamped with the brain epoch', pg.evaluate("Object.values(state.histWeeks).every(h => h.be === brain.epoch)"))
        pg.evaluate("brainFlush()")
        check('brain saved under its own key', pg.evaluate("!!localStorage.getItem('ironclad.nfl.brain') && JSON.parse(localStorage.getItem('ironclad.nfl.brain')).v === 1"))
        check('evaluations carry the model chance before the brain', pg.evaluate("boardEvals().filter(e => BRAIN_MARKETS.includes(e.market) && e.dist).every(e => typeof e.preBrainProb === 'number' && typeof e.brainMask === 'number')"))
        check('with no live idea nothing is nudged', pg.evaluate("Object.values(brain.ideas).some(i => i.stage === 'live') || boardEvals().every(e => !e.brain && (e.preBrainProb === undefined || e.hitProb === e.preBrainProb))"))
        audit_before = pg.evaluate("JSON.stringify(state.gradeAudit.weeks['2026-2-13'])")
        # a live idea, decided in week 12: Overs at home run 3 pts above the model
        pg.evaluate("""(() => {
          brain.ideas.tst = { id: 'tst', key: '-1|0|-1', mk: -1, f1: BF.home, f2: -1, sign: 1, born: '2026-2-08', stage: 'live', promotedAt: '2026-2-12',
            eff: [['2026-2-12', 0.03]], is: { n: 400, r: 0.05, z: 3 }, oos: { n: 310, h: 180, sp: 165, sv: 74 }, post: { n: 0, h: 0, sp: 0, sv: 0 }, nextCheck: 300 };
          brain.version++; brainChanged(); afterBrainControl();
        })()""")
        pg.wait_for_function("!cand.building && boardEvals().some(e => e.brain)", timeout=60000)
        pg.wait_for_timeout(400)
        bad = pg.evaluate("""boardEvals().filter(e => BRAIN_MARKETS.includes(e.market) && e.dist && e.grade !== 'FLAG').map(e => {
            const home = !!(e.brainMask & (1 << BF.home)), d = e.hitProb - e.preBrainProb, want = home ? (e.side === 'Over' ? 0.03 : -0.03) : 0;
            return Math.abs(d - want) < 0.0021 || e.hitProb >= 0.99 || e.hitProb <= 0.01 ? null : [e.player, e.market, e.side, home, d];
          }).filter(Boolean)""")
        check('a live idea moves exactly the props it matches, by its size, in the right direction', not bad, bad[:4])
        check('EV, Kelly and fair price follow the nudged chance', pg.evaluate("boardEvals().filter(e => e.brain).every(e => Math.abs(e.fairMult - fairMultiplier(e.hitProb, e.pushProb)) < 1e-9)"))
        check('cards show the brain badge', pg.evaluate("document.querySelectorAll('#board-grid .brain-badge').length") > 0 and pg.evaluate("document.querySelectorAll('#board-grid .brain-badge').length === boardEvals().filter(e => e.brain && Math.abs(e.hitProb - e.preBrainProb) >= 0.0005).length"))
        pid = pg.evaluate("(boardEvals().find(e => e.brain) || {}).id")
        pg.evaluate(f"openDeepDive('{pid}')"); pg.wait_for_timeout(300)
        check('deep-dive explains the nudge', 'live idea' in pg.inner_text('#dd-body') and 'Overs at home' in pg.inner_text('#dd-body'))
        pg.evaluate("closeDeepDive()")
        check('ideas only apply to weeks after they were decided', pg.evaluate("brainAdjust(1 << BF.home, 0, '2026-2-12') === null && brainAdjust(1 << BF.home, 0, '2026-2-13').adj === 0.03"))
        check('tracked picks remember how far the brain moved them', pg.evaluate("state.picks.some(p => p.weekKey === '2026-2-14' && Math.abs(p.brainAdj || 0) > 0.02)"))
        # the grade audit keeps judging the model without the brain
        pg.evaluate("replayWeek('2026-2-13')"); pg.wait_for_timeout(200)
        pg.wait_for_function("!hist.running", timeout=60000)
        check('grade audit is computed without the brain', pg.evaluate("JSON.stringify(state.gradeAudit.weeks['2026-2-13'])") == audit_before)
        # header chip, pause, per-idea switch
        check('header chip counts live ideas', pg.inner_text('#brain-chip-count').strip() == str(pg.evaluate("brainSummary().liveOn")))
        pg.evaluate("brainTogglePause()")
        pg.wait_for_function("!cand.building", timeout=60000); pg.wait_for_timeout(300)
        check('pause: no chance is nudged and the chip says off', pg.evaluate("boardEvals().every(e => !e.brain)") and pg.inner_text('#brain-chip-count').strip() == 'off' and pg.evaluate("document.querySelectorAll('#board-grid .brain-badge').length") == 0)
        pg.evaluate("brainTogglePause()"); pg.wait_for_function("!cand.building && boardEvals().some(e => e.brain)", timeout=60000)
        pg.evaluate("brainToggleIdea('tst')"); pg.wait_for_function("!cand.building", timeout=60000); pg.wait_for_timeout(300)
        check('switching an idea off removes only its nudge', pg.evaluate("boardEvals().every(e => !(e.brain && e.brain.used.some(u => u.id === 'tst')))"))
        pg.evaluate("brainToggleIdea('tst')"); pg.wait_for_function("!cand.building && boardEvals().some(e => e.brain)", timeout=60000)
        # the console
        pg.click('#brain-chip'); pg.wait_for_timeout(700)
        cv = pg.evaluate("(() => { const c = document.getElementById('brain-field'); return [c.width, c.height, !document.getElementById('brain-console').classList.contains('hidden')]; })()")
        check('the brain console opens with the drive chart', cv[2] and cv[0] > 300 and cv[1] > 150, cv)
        check('the console lists the live idea with an on/off switch', pg.evaluate("!!document.querySelector('#brain-row-tst [role=switch]')"))
        mk = pg.evaluate("(() => { const m = bc.placed.find(x => x.id === 'tst'); const r = document.getElementById('brain-field').getBoundingClientRect(); return m ? [r.left + m.px, r.top + m.py] : null; })()")
        if mk:
            pg.mouse.move(mk[0], mk[1]); pg.wait_for_timeout(150)
        check('hovering a drive explains the idea', mk and pg.evaluate("!document.getElementById('brain-tip').classList.contains('hidden')") and 'Overs at home' in pg.inner_text('#brain-tip'))
        pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
        check('Escape closes it and focus returns to the chip', pg.evaluate("document.getElementById('brain-console').classList.contains('hidden') && document.activeElement && document.activeElement.id === 'brain-chip'"))
        # it survives a reload
        pg.evaluate("brainFlush(); Persist.saveNow && Persist.saveNow()"); pg.wait_for_timeout(300)
        pg.reload(); pg.wait_for_function("typeof state !== 'undefined' && state.slate && state.slate.games.length === 16", timeout=30000)
        pg.wait_for_function("!cand.building && document.querySelectorAll('#board-grid > *').length >= 5", timeout=120000)
        check('after a reload the brain still knows its ideas and nudges the board', pg.evaluate("!!brain.ideas.tst && boardEvals().some(e => e.brain)"))
        check('…and picks keep their brain numbers', pg.evaluate("state.picks.some(p => p.weekKey === '2026-2-14' && Math.abs(p.brainAdj || 0) > 0.02)"))
        # reset: forget everything and re-learn the season
        epoch = pg.evaluate("brain.epoch")
        pg.evaluate("window.confirm = () => true; brainReset()")
        check('reset forgets every idea', pg.evaluate(f"brain.epoch === {epoch + 1} && !brain.ideas.tst && Object.keys(brain.ideas).length === 0"))
        pg.wait_for_function(f"!hist.running && Object.values(state.histWeeks).every(h => h.be === {epoch + 1})", timeout=240000)
        check('…and re-learns the season from the box scores', pg.evaluate("brainSummary().weeks >= 10"))

    if want('results'):
        # ---- results, automatically
        check('Sync Finals has a function behind it now', pg.evaluate("typeof syncFinalsNow === 'function'"))
        tnf = mock.weeks[14][0]
        n_tnf = pg.evaluate(f"state.picks.filter(p => p.eventId === '{tnf['id']}').length")
        # The snapshot file the GitHub Action would have written: a line 5 h before kickoff, +1 an hour out, last poll 25 min out
        snap = pg.evaluate(f"""(() => {{ const ds = [...ledger.decisions.values()].filter(d => d.eventId === '{tnf['id']}');
          if (!ds.length) return null;
          const t = Date.parse(ds[0].start), at = (m) => new Date(t + m * 60e3).toISOString();
          const props = {{}};
          ds.forEach(d => (LEDGER_NFL_TYPES[d.market] || []).slice(0, 1).forEach(ty => {{ props[d.athleteId + '|' + ty] = [[at(-300), d.line, null, null], [at(-60), d.line + 1, null, null]]; }}));
          return {{ key: 'nfl/' + ledgerYmd(ds[0]) + '/{tnf['id']}.json', doc: {{ v: 1, sport: 'nfl', eventId: '{tnf['id']}', start: ds[0].start, polls: [at(-300), at(-60), at(-25)], props }} }}; }})()""")
        if snap: run.snapshots[snap['key']] = snap['doc']
        pg.clock.set_fixed_time('2026-12-11T05:30:00Z')       # Thursday night game is over
        mock.finish_game(tnf['id'])
        pg.evaluate("switchTab('history'); setHistSub('paper')"); pg.wait_for_timeout(300)
        pg.click('#hist-sync-btn')
        pg.wait_for_function(f"state.picks.filter(p => p.eventId === '{tnf['id']}' && p.status !== 'Pending').length === {n_tnf}", timeout=20000)
        check('no new pick is started for a game after its kickoff', pg.evaluate(f"state.picks.filter(p => p.eventId === '{tnf['id']}').length") == n_tnf, pg.evaluate(f"state.picks.filter(p => p.eventId === '{tnf['id']}').length"))
        pg.evaluate("ledgerRun()")
        lg = pg.evaluate(f"""(() => {{ const ds = [...ledger.decisions.values()].filter(d => d.eventId === '{tnf['id']}' && d.kind === 'auto');
          const want = {{ Hit: 'win', Miss: 'loss', Push: 'push', Void: 'void' }};
          return ds.map(d => {{ const p = state.picks.find(x => x.athleteId === d.athleteId && x.market === d.market && x.side === d.side && +x.line === d.line);
            return [d.player, d.market, d.close && d.close.status, d.close && d.close.lineMove, d.grade && d.grade.result, p ? want[p.status] : null, d.grade && d.grade.excluded]; }}); }})()""")
        check('ledger: the close is the last snapshot before kickoff (NFL: line only, no prices in the free feed)', n_tnf == 0 or (lg and all(x[2] == 'line-only' and x[3] == 1 for x in lg)), json.dumps(lg[:3]))
        check('ledger: graded from the box score exactly like the site (DNP void, exact line push)', n_tnf == 0 or (lg and all(x[4] in ('win', 'loss', 'push', 'void') and (x[5] is None or x[4] == x[5]) and x[6] is False for x in lg) and sum(1 for x in lg if x[5]) >= 1), json.dumps(lg[:3]))
        check('Sync Finals settles the finished Thursday game', n_tnf == 0 or pg.evaluate(f"state.picks.filter(p => p.eventId === '{tnf['id']}').every(p => ['Hit','Miss','Push','Void'].includes(p.status))"), n_tnf)
        check('…and leaves the games still to play pending', pg.evaluate(f"state.picks.filter(p => p.weekKey === '2026-2-14' && p.eventId !== '{tnf['id']}').every(p => p.status === 'Pending')"))
        # another week on screen, a Sunday game ends: coming back to the page picks it up
        sun = mock.weeks[14][1]
        n_sun = pg.evaluate(f"state.picks.filter(p => p.eventId === '{sun['id']}').length")
        pg.evaluate("setViewWeek('2026-2-15')"); pg.wait_for_timeout(1500)
        pg.clock.set_fixed_time('2026-12-14T00:30:00Z')
        mock.finish_game(sun['id'])
        pg.evaluate("finals.lastAt = 0; state.slate.loadedAt = new Date(); finalsKick('visible')")
        pg.wait_for_function(f"!finals.running && state.picks.filter(p => p.eventId === '{sun['id']}' && p.status === 'Pending').length === 0", timeout=20000)
        check('coming back to the page settles a game from the current week while another week is on screen', n_sun >= 0 and pg.evaluate(f"state.picks.filter(p => p.eventId === '{sun['id']}' && p.status === 'Pending').length") == 0, n_sun)
        check('an overdue pending pick triggers the once-a-minute safety net', pg.evaluate("(() => { finals.lastAt = 0; return overduePending(Date.parse('2026-12-20T00:00:00Z')); })()"))
        pg.evaluate("setViewWeek(state.currentWeek)"); pg.wait_for_timeout(800)
        # paper slip -> one frozen decision per leg (the slip is removed again so later checks see the same history)
        paper = pg.evaluate("""(() => { const ps = state.props.filter(p => p.weekKey === state.currentWeek && Date.parse(p.kickoff) > Date.now()).slice(0, 2);
          ps.forEach(p => toggleSlipProp(p.id)); state.slip.forEach(l => { l.mult = 1.87; });
          const before = state.trackedSlips.length; trackPaperSlip();
          if (state.trackedSlips.length !== before + 1) return { made: false, n: ps.length };
          const s = state.trackedSlips[0];
          const ds = [...ledger.decisions.values()].filter(d => d.kind === 'paper' && d.ref.startsWith(s.id + '|'));
          const out = { made: true, legs: s.legs.length, n: ds.length, priced: ds.filter(d => d.takenDec === 1.87 && d.side && d.start && typeof d.modelProb === 'number').length };
          state.trackedSlips.shift(); Persist.schedule(); return out; })()""")
        check('ledger: a paper slip freezes one decision per leg with the price you typed', paper['made'] and paper['n'] == paper['legs'] == paper['priced'] and paper['n'] > 0, json.dumps(paper))
        btn = pg.evaluate("(async () => { const r = await ledgerBacktest({ universe: 'picks' }); return [r.report.counts.rows, r.text.includes('walk-forward backtest'), r.report.tracks.length]; })()")
        check('backtester runs on the NFL page (picks without a price are not bets)', btn[1] and btn[2] == 3 and btn[0] > 0, json.dumps(btn))
        pg.evaluate("switchTab('history'); setHistSub('model')"); pg.wait_for_timeout(300)
        pg.select_option('#bt-universe', 'picks'); pg.click('#bt-run')
        pg.wait_for_function("!document.getElementById('bt-out').classList.contains('hidden') && document.getElementById('bt-run').textContent === 'Run backtest'", timeout=20000)
        check('Tab 5 "Run backtest" button works on the NFL page', 'walk-forward backtest' in pg.inner_text('#bt-out') and 'lines' in pg.inner_text('#bt-status'), pg.inner_text('#bt-status'))
        pg.locator('#bt-panel').screenshot(path='/tmp/nfl_bt_panel.png')
        pg.click('#mc-bank-run')
        pg.wait_for_function("!document.getElementById('mc-bank-out').classList.contains('hidden') && document.getElementById('mc-bank-run').textContent === 'Simulate bankroll'", timeout=30000)
        nw = pg.evaluate("(async () => { const r = await mcRun('bankroll', { seed: 2, tracks: [{ id: 'f', label: 'F', mode: 'add', items: Array.from({ length: 200 }, (_, i) => ({ stake: 1, frac: 0.01, r: i % 2 ? 0.87 : -1, pc: 0.5, dec: 1.87 })) }] }); return [r.inWorker, r.tracks[0].runs, !!r.tracks[0].luck.p]; })()")
        check('NFL page: "Simulate bankroll" runs, and the bankroll engine runs in the worker', len(pg.inner_text('#mc-bank-out')) > 10 and nw == [True, 10000, True], json.dumps(nw))
        pg.click('#ql-open')
        pg.wait_for_function("document.getElementById('ql-kpis') && document.getElementById('ql-kpis').innerText.includes('Graded bets') && document.getElementById('ql-health').innerText.includes('Scan rules')", timeout=30000)
        check('NFL page: Quant Lab opens with KPIs, data health and the NFL scan rule', 'no prices' in pg.inner_text('#ql-health'), pg.inner_text('#ql-health')[-300:])
        pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
        check('NFL page: Escape closes Quant Lab', pg.evaluate("document.getElementById('ql-root').classList.contains('hidden')"))
        bk = pg.evaluate("(() => { const s = Persist.snapshot(); s.ledger = ledgerExport(); return [s.ledger.decisions.length, Array.isArray(s.ledger.audit)]; })()")
        check('ledger: the Backup file carries the decision records and audit', bk[0] > 0 and bk[1], str(bk))

    errs = [e for e in run.errors if 'favicon' not in e]
    check('no page errors', not errs, errs[:5])
    run.close()

    if want('theme') or want('tabs'):
        # ---- the look (v2.3): a fresh visitor gets Apple, following the device's light / dark setting
        r2 = Run(p); pg2 = r2.open()
        ap = pg2.evaluate("""(() => { const d = document.documentElement, cs = (q) => getComputedStyle(document.querySelector(q));
          return { theme: d.dataset.theme, mode: d.dataset.appearance, field: document.querySelectorAll('#gi-field').length, sky: document.querySelectorAll('#vg-sky').length,
            tc: document.querySelector('meta[name=theme-color]').content, font: cs('body').fontFamily, panel: cs('.panel-glass:not(nav)').backgroundColor, body: cs('body').backgroundColor,
            title: document.querySelector('header h1').innerText, mono: cs('.font-mono').fontFamily, segOn: cs('.tab-btn.font-bold').backgroundColor, navPos: cs('nav:has(.tab-btn)').position }; })()""")
        check('Apple is the default look: system font, white cards on grouped gray, light title bar', ap['theme'] == 'apple' and ap['mode'] == 'light' and ap['field'] == 0 and ap['sky'] == 0 and ap['tc'] == '#F2F2F7'
              and 'apple-system' in ap['font'] and ap['panel'] == 'rgb(255, 255, 255)' and ap['body'] == 'rgb(242, 242, 247)' and 'apple-system' in ap['mono'] and 'Ironclad Quant' in ap['title'], json.dumps(ap))
        check('Apple: the tabs are a segmented control on desktop (selected segment white)', ap['segOn'] == 'rgb(255, 255, 255)' and ap['navPos'] != 'fixed', json.dumps(ap))
        contrast_js = """(() => {
          const host = document.querySelector('.panel-glass:not(nav)'); const out = {};
          const lum = (c) => { const v = c.match(/\\d+(\\.\\d+)?/g).slice(0, 3).map(Number).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
          const bg = lum(getComputedStyle(host).backgroundColor);
          ['text-white', 'text-gray-200', 'text-gray-300', 'text-gray-400', 'text-gray-500', 'text-cyan-300', 'text-cyan-400', 'text-emerald-300', 'text-emerald-400', 'text-rose-300', 'text-rose-400', 'text-amber-300', 'text-violet-300', 'text-sky-300', 'text-fuchsia-200'].forEach(k => {
            const el = document.createElement('span'); el.className = k; el.textContent = 'x'; host.appendChild(el);
            const L = lum(getComputedStyle(el).color); out[k] = +((Math.max(L, bg) + 0.05) / (Math.min(L, bg) + 0.05)).toFixed(2); el.remove(); });
          return out; })()"""
        ap_light = pg2.evaluate(contrast_js)
        check('Apple light: every main text color reads at 4.5:1 on the cards', all(v >= 4.5 for v in ap_light.values()), str(ap_light))
        if want('tabs'):
            tabs = ['board', 'usage', 'matrix', 'parlays', 'history', 'ai']
            for t in tabs:
                pg2.evaluate(f"switchTab('{t}')"); pg2.wait_for_timeout(500)
            check('all six tabs open in the Apple look', pg2.evaluate("document.querySelectorAll('nav .tab-btn').length") == 6 and pg2.evaluate("!document.getElementById('tab-ai').classList.contains('hidden')"))
            over = pg2.evaluate("[...document.querySelectorAll('nav .tab-btn')].filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.id)")
            check('tab labels fit their buttons', not over, over)
            check('tab 6 shows the brain panel', any(w in pg2.inner_text('#brain-panel-body') for w in ('touchdown', 'starts learning', 'being tested', 'strong enough')))
        pg2.evaluate("switchTab('ai')"); pg2.wait_for_timeout(200)
        check('Apple: the Appearance setting shows with the Apple look (Automatic selected)', pg2.is_visible('#appearance-row') and pg2.get_attribute('#ap-btn-auto', 'aria-pressed') == 'true')
        pg2.click('#ap-btn-dark'); pg2.wait_for_timeout(250)
        ap_dark = pg2.evaluate(contrast_js)
        dk = pg2.evaluate("[document.documentElement.dataset.appearance, getComputedStyle(document.querySelector('.panel-glass:not(nav)')).backgroundColor, getComputedStyle(document.body).backgroundColor, document.querySelector('meta[name=theme-color]').content, localStorage.getItem('ironclad.nfl.appearance')]")
        check('Apple dark: black background, #1C1C1E cards, black title bar, saved', dk == ['dark', 'rgb(28, 28, 30)', 'rgb(0, 0, 0)', '#000000', 'dark'], json.dumps(dk))
        check('Apple dark: every main text color reads at 4.5:1 on the cards', all(v >= 4.5 for v in ap_dark.values()), str(ap_dark))
        pg2.evaluate("openBrainConsole()"); pg2.wait_for_timeout(500)
        px = pg2.evaluate("""(() => { const c = document.getElementById('brain-field'), x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height).data;
          let n = 0, r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4 * 53) { n++; r += d[i]; g += d[i + 1]; b += d[i + 2]; } return [r / n, g / n, b / n]; })()""")
        check('Apple dark: the brain field is drawn flat and dark (no painted turf)', max(px) < 80 and abs(px[0] - px[2]) < 25, str(px))
        pg2.evaluate("closeBrainConsole()")
        pg2.click('#ap-btn-auto'); pg2.wait_for_timeout(250)
        check('Apple: Automatic follows the device again (light here)', pg2.evaluate("document.documentElement.dataset.appearance") == 'light')
        pg2.set_viewport_size({'width': 390, 'height': 844}); pg2.wait_for_timeout(300)
        bar = pg2.evaluate("""(() => { const n = document.querySelector('nav:has(.tab-btn)'), r = n.getBoundingClientRect(), b = document.getElementById('tab-btn-board');
          return { pos: getComputedStyle(n).position, bottom: Math.round(window.innerHeight - r.bottom), w: Math.round(r.width), label: getComputedStyle(b, '::after').content, icon: getComputedStyle(b.querySelector('.ap-tabicon')).display, sw: document.documentElement.scrollWidth }; })()""")
        check('Apple on iPhone: the tabs become a bottom tab bar with icons and short labels', bar['pos'] == 'fixed' and bar['bottom'] == 0 and bar['w'] == 390 and bar['label'] == '"Week"' and bar['icon'] == 'block' and bar['sw'] <= 390, json.dumps(bar))
        pg2.click('#tab-btn-history'); pg2.wait_for_timeout(250)
        check('Apple on iPhone: tapping a tab bar item switches tabs', pg2.is_visible('#tab-history') and not pg2.is_visible('#tab-board'))
        pg2.set_viewport_size({'width': 1440, 'height': 950}); pg2.wait_for_timeout(300)
        pg2.evaluate("switchTab('ai')"); pg2.wait_for_timeout(200)
        pg2.click('#theme-btn-gridiron'); pg2.wait_for_timeout(500)
        check('Gridiron is one click away', pg2.evaluate("document.documentElement.dataset.theme") == 'gridiron' and pg2.is_hidden('#appearance-row'))
        fs = pg2.evaluate("(() => { const c = document.getElementById('gi-field'); return c ? [c.parentElement.tagName, c.width, c.height] : null; })()")
        check('the header is painted turf', fs and fs[0] == 'HEADER' and fs[1] > 300 and fs[2] > 40, fs)
        check('the broadcast type is embedded', pg2.evaluate("document.fonts.check('16px Anton')"))
        seq = []
        for _ in range(4):
            pg2.evaluate("toggleTheme()"); pg2.wait_for_timeout(500)
            seq.append(pg2.evaluate("[document.documentElement.dataset.theme, !!document.getElementById('gi-field'), !!document.getElementById('vg-sky')]"))
        check('the theme button cycles Terminal, Van Gogh, Apple, Gridiron', [x[0] for x in seq] == ['terminal', 'vangogh', 'apple', 'gridiron'], seq)
        check('the turf is only painted in Gridiron, the sky only in Van Gogh', seq[0][1:] == [False, False] and seq[1][1:] == [False, True] and seq[2][1:] == [False, False] and seq[3][1:] == [True, False], seq)
        check('four look buttons in Data & Settings', pg2.evaluate("['apple','gridiron','terminal','vangogh'].every(k => !!document.getElementById('theme-btn-' + k))"))
        errs2 = [e for e in r2.errors if 'favicon' not in e]
        check('no page errors in the looks and tabs', not errs2, errs2[:5])
        r2.close()
        # someone who picked Van Gogh (or Gridiron) before v2.3 gets the Apple look once; a later choice sticks
        seed = "if (!sessionStorage.getItem('seeded')) { localStorage.setItem('ironclad.nfl.theme', 'vangogh'); localStorage.setItem('ironclad.nfl.themeV2', '1'); sessionStorage.setItem('seeded', '1'); }"
        r3 = Run(p, init_script=seed); pg3 = r3.open(wait_board=False)
        pg3.wait_for_function("typeof state !== 'undefined'", timeout=30000)
        check('earlier users switch to Apple once', pg3.evaluate("document.documentElement.dataset.theme") == 'apple' and pg3.evaluate("localStorage.getItem('ironclad.nfl.themeV23')") == '1')
        pg3.evaluate("setTheme('vangogh')"); pg3.reload(); pg3.wait_for_function("typeof state !== 'undefined'", timeout=30000)
        check('…and a theme chosen after that sticks', pg3.evaluate("document.documentElement.dataset.theme") == 'vangogh')
        r3.close()

    if want('matrix'):
        # ---- the defensive matrix (v2.1)
        r5 = Run(p); pg5 = r5.open(); r5.wait_history()
        pg5.evaluate("switchTab('matrix')"); pg5.wait_for_timeout(500)
        heads = pg5.evaluate("[...document.querySelectorAll('#matrix-head tr:last-child th')].map(t => t.innerText.replace(/[▾▴]/g, '').trim())")
        check('matrix opens on Per game with rushing TDs allowed first', heads[:4] == ['Defense', 'Faces', 'G', 'Rush TD/G'], heads)
        # independent count from the box scores: rushing TDs scored against each defense, per game
        want_rtd = pg5.evaluate("""(() => { const O = ordOfWeekKey(state.viewWeek), season = parseWeekKey(state.viewWeek).season, out = {};
          TEAM_ABBRS.forEach(t => { const gs = DATA.games.filter(g => g.ord < O && g.season === season && g.sides[t]);
            const td = gs.reduce((a, g) => a + g.sides[g.sides[t].opp].lines.reduce((b, L) => b + (L.rTd || 0), 0), 0); out[t] = gs.length ? td / gs.length : null; });
          return out; })()""")
        shown = pg5.evaluate("Object.fromEntries([...document.querySelectorAll('#matrix-body > tr')].filter(tr => tr.querySelector('button[aria-expanded]')).map(tr => [tr.querySelector('button').innerText.trim().split(/\\s+/).pop(), parseFloat(tr.children[3].innerText)]))")
        bad = [(t, v, want_rtd[t]) for t, v in shown.items() if want_rtd.get(t) is None or abs(v - want_rtd[t]) > 0.006]
        check('Rush TD/G matches the box scores for every defense', shown and not bad, bad[:4])
        order = list(shown.values())
        check('sorted by rushing TDs allowed, most first', order == sorted(order, reverse=True), order[:6])
        rk = pg5.evaluate("""(() => { const O = ordOfWeekKey(state.viewWeek), R = matrixTable(O, parseWeekKey(state.viewWeek).season);
          const vals = R.rows.filter(r => r.n > 0).map(r => [r.abbr, r.rTd]).sort((a, b) => a[1] - b[1]);
          return [R.ranks.rTd.by.get(vals[0][0]), R.ranks.rTd.by.get(vals[vals.length - 1][0]), vals.length, R.ranks.sk.by.get(R.rows.slice().sort((a, b) => b.sk - a.sk)[0].abbr)]; })()""")
        check('ranks: fewest rushing TDs allowed = 1, most = last; most sacks = 1', rk[0] == 1 and rk[1] >= rk[2] - 3 and rk[3] == 1, rk)
        views = {}
        for v in ['position', 'trend', 'index', 'pergame']:
            pg5.evaluate(f"setMatrixView('{v}')"); pg5.wait_for_timeout(250)
            views[v] = pg5.evaluate("[document.querySelectorAll('#matrix-head tr:last-child th').length, document.querySelectorAll('#matrix-body > tr').length]")
        check('all four views render (vs Position, Last 4, Model index, Per game)', views['position'][0] == 17 and views['trend'][0] == 9 and views['index'][0] == 15 and views['pergame'][0] == 13, views)
        check('vs Position groups QB / RB / WR / TE', pg5.evaluate("setMatrixView('position'), [...document.querySelectorAll('#matrix-head tr:first-child th[colspan]')].map(t => t.innerText.trim()).join(',')") == 'QB,RB,WR,TE')
        pg5.evaluate("setMatrixView('pergame')"); pg5.wait_for_timeout(200)
        pg5.click('#matrix-head th:nth-child(4)'); pg5.wait_for_timeout(200)
        asc = [float(x) for x in pg5.evaluate("[...document.querySelectorAll('#matrix-body > tr')].filter(tr => tr.querySelector('button[aria-expanded]')).map(tr => tr.children[3].innerText)")]
        check('clicking a header flips the sort', asc == sorted(asc), asc[:6])
        pg5.click('#matrix-body > tr button[aria-expanded]'); pg5.wait_for_timeout(300)
        log = pg5.evaluate("""(() => { const tr = document.querySelector('#matrix-body > tr button[aria-expanded="true"]')?.closest('tr'); const det = tr?.nextElementSibling;
          const rows = det ? [...det.querySelectorAll(':scope table tbody tr')] : []; return [rows.length, rows.reduce((a, r) => a + (+r.children[5].innerText || 0), 0), tr ? tr.querySelector('button').innerText.trim().split(/\\s+/).pop() : '', det ? det.innerText.slice(0, 160) : '']; })()""")
        team_games = pg5.evaluate(f"defenseAllowed('{log[2]}', ordOfWeekKey(state.viewWeek), parseWeekKey(state.viewWeek).season).n") if log[2] else -1
        check('a defense opens its game log with every game and its rushing TDs', log[0] == team_games and log[0] > 0 and f"{log[1]} rushing TDs" in log[3], log)
        check('this week\'s softest spots: six categories with who attacks them', pg5.evaluate("document.querySelectorAll('#matrix-spotlight button').length") == 6 and 'attack them' in pg5.inner_text('#matrix-spotlight'))
        pg5.evaluate("setMatrixScope('all')"); pg5.wait_for_timeout(200)
        n_all = pg5.evaluate("[...document.querySelectorAll('#matrix-body > tr')].filter(tr => tr.querySelector('button[aria-expanded]')).length")
        check('All 32 shows every defense', n_all == 32, n_all)
        errs5 = [e for e in r5.errors if 'favicon' not in e]
        check('matrix: no page errors', not errs5, errs5[:5])
        r5.close()
        # someone coming from v1.1 (saved sort on PA/G, no view) lands on Per game sorted by rushing TDs
        seed = "if (!sessionStorage.getItem('mx')) { const k = 'ironclad.nfl.state'; sessionStorage.setItem('mx', '1'); }"
        r6 = Run(p); pg6 = r6.open()
        pg6.evaluate("state.matrix = { sort: { col: 'pts', dir: 'desc' }, scope: 'slate' }; Persist.saveNow ? Persist.saveNow() : Persist.schedule()"); pg6.wait_for_timeout(600)
        pg6.evaluate("(() => { const k = STORE_KEYS.state; const raw = JSON.parse(localStorage.getItem(k)); if (raw && raw.ui) { raw.ui.matrix = { sort: { col: 'pts', dir: 'desc' }, scope: 'slate' }; localStorage.setItem(k, JSON.stringify(raw)); } })()")
        pg6.reload(); pg6.wait_for_function("typeof state !== 'undefined' && state.slate && state.slate.games.length === 16", timeout=30000)
        check('v1.1 matrix settings move to Per game sorted by rushing TDs', pg6.evaluate("state.matrix.view === 'pergame' && state.matrix.sort.col === 'rTd'"), pg6.evaluate("JSON.stringify(state.matrix)"))
        r6.close()

    if want('mobile'):
        r4 = Run(p, viewport={'width': 390, 'height': 844}, mobile=True); pg4 = r4.open()
        check('phone: nothing sticks out sideways', pg4.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), pg4.evaluate("[document.documentElement.scrollWidth, window.innerWidth]"))
        pg4.tap('#brain-chip'); pg4.wait_for_timeout(700)
        w = pg4.evaluate("(() => { const c = document.getElementById('brain-field'); const r = c.getBoundingClientRect(); return [r.left, r.right, window.innerWidth, r.height]; })()")
        check('phone: the drive chart fits the screen', w[0] >= 0 and w[1] <= w[2] + 1 and w[3] > 150, w)
        pg4.tap('#brain-close'); pg4.wait_for_timeout(200)
        check('phone: the console closes', pg4.evaluate("document.getElementById('brain-console').classList.contains('hidden')"))
        errs4 = [e for e in r4.errors if 'favicon' not in e]
        check('phone: no page errors', not errs4, errs4[:5])
        r4.close()

passed = sum(1 for _, ok in results if ok)
print(f'\n{passed}/{len(results)} checks passed')
sys.exit(0 if passed == len(results) else 1)
