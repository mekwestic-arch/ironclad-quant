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
        pg.clock.set_fixed_time('2026-12-11T05:30:00Z')       # Thursday night game is over
        mock.finish_game(tnf['id'])
        pg.evaluate("switchTab('history'); setHistSub('paper')"); pg.wait_for_timeout(300)
        pg.click('#hist-sync-btn')
        pg.wait_for_function(f"state.picks.filter(p => p.eventId === '{tnf['id']}' && p.status !== 'Pending').length === {n_tnf}", timeout=20000)
        check('no new pick is started for a game after its kickoff', pg.evaluate(f"state.picks.filter(p => p.eventId === '{tnf['id']}').length") == n_tnf, pg.evaluate(f"state.picks.filter(p => p.eventId === '{tnf['id']}').length"))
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

    errs = [e for e in run.errors if 'favicon' not in e]
    check('no page errors', not errs, errs[:5])
    run.close()

    if want('theme') or want('tabs'):
        # ---- the look: a fresh visitor gets Gridiron
        r2 = Run(p); pg2 = r2.open()
        check('Gridiron is the default look', pg2.evaluate("document.documentElement.dataset.theme") == 'gridiron')
        fs = pg2.evaluate("(() => { const c = document.getElementById('gi-field'); return c ? [c.parentElement.tagName, c.width, c.height] : null; })()")
        check('the header is painted turf', fs and fs[0] == 'HEADER' and fs[1] > 300 and fs[2] > 40, fs)
        check('the broadcast type is embedded', pg2.evaluate("document.fonts.check('16px Anton')"))
        if want('tabs'):
            tabs = ['board', 'usage', 'matrix', 'parlays', 'history', 'ai']
            for t in tabs:
                pg2.evaluate(f"switchTab('{t}')"); pg2.wait_for_timeout(500)
            check('all six tabs open in the Gridiron look', pg2.evaluate("document.querySelectorAll('nav .tab-btn').length") == 6 and pg2.evaluate("!document.getElementById('tab-ai').classList.contains('hidden')"))
            over = pg2.evaluate("[...document.querySelectorAll('nav .tab-btn')].filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.id)")
            check('tab labels fit their buttons', not over, over)
            check('tab 6 shows the brain panel', any(w in pg2.inner_text('#brain-panel-body') for w in ('touchdown', 'starts learning', 'being tested', 'strong enough')))
        seq = []
        for _ in range(3):
            pg2.evaluate("toggleTheme()"); pg2.wait_for_timeout(500)
            seq.append(pg2.evaluate("[document.documentElement.dataset.theme, !!document.getElementById('gi-field'), !!document.getElementById('vg-sky')]"))
        check('the theme button cycles Terminal, Van Gogh, Gridiron', [x[0] for x in seq] == ['terminal', 'vangogh', 'gridiron'], seq)
        check('the turf is only painted in Gridiron, the sky only in Van Gogh', seq[0][1:] == [False, False] and seq[1][1:] == [False, True] and seq[2][1:] == [True, False], seq)
        check('three look buttons in Data & Settings', pg2.evaluate("['gridiron','terminal','vangogh'].every(k => !!document.getElementById('theme-btn-' + k))"))
        errs2 = [e for e in r2.errors if 'favicon' not in e]
        check('no page errors in the looks and tabs', not errs2, errs2[:5])
        r2.close()
        # someone who picked Van Gogh in v1.1 gets the new look once; a later choice sticks
        seed = "if (!sessionStorage.getItem('seeded')) { localStorage.setItem('ironclad.nfl.theme', 'vangogh'); sessionStorage.setItem('seeded', '1'); }"
        r3 = Run(p, init_script=seed); pg3 = r3.open(wait_board=False)
        pg3.wait_for_function("typeof state !== 'undefined'", timeout=30000)
        check('v1.1 users switch to Gridiron once', pg3.evaluate("document.documentElement.dataset.theme") == 'gridiron' and pg3.evaluate("localStorage.getItem('ironclad.nfl.themeV2')") == '1')
        pg3.evaluate("setTheme('vangogh')"); pg3.reload(); pg3.wait_for_function("typeof state !== 'undefined'", timeout=30000)
        check('…and a theme chosen after that sticks', pg3.evaluate("document.documentElement.dataset.theme") == 'vangogh')
        r3.close()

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
