"""End-to-end checks for the Prop Board's tail-checked alt lines (v3.1.2, retuned in v3.1.3) on the e2e ESPN mocks.
Usage: python3 tests/e2e_alt.py"""
import os, sys, json, re
HERE = os.path.dirname(os.path.abspath(__file__))
_src = open(os.path.join(HERE, 'e2e.py')).read()
exec(_src.split('with sync_playwright() as p:')[0])   # mocks, fixtures, handler, check()
PAGE = os.environ.get('NBA_PAGE', PAGE)

# In-page helpers: the old (v3.1.1) ladder price, straight from the raw distribution, and the expected new one.
HELP = """window.__altT = {
  oldWin: (ev, L, side) => { const d = ev.dist, isInt = Math.abs(L - Math.round(L)) < 1e-9, cdf = (k) => (k < 0 ? 0 : k >= d.kmax ? 1 : d.cdf[Math.floor(k)]);
    const w = side === 'Under' ? (isInt ? cdf(Math.round(L) - 1) : cdf(Math.floor(L))) : (isInt ? 1 - cdf(Math.round(L)) : 1 - cdf(Math.floor(L))); return Math.min(1, Math.max(0, w)); },
  surv: (ev, L) => { const d = ev.dist, K = Math.abs(L - Math.round(L)) < 1e-9 ? Math.round(L) + 1 : Math.floor(L) + 1; return 1 - (K - 1 >= d.kmax ? 1 : d.cdf[K - 1]); },
  rungs: (ev) => { const step = ['3PM', 'REB', 'AST', 'STL', 'BLK', 'S+B'].includes(ev.market) ? 1 : 2; return [-2 * step, -step, 0, step, 2 * step].map(o => Math.max(0.5, +(ev.line + o).toFixed(1))); }
};"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--allow-file-access-from-files'])
    ctx = browser.new_context(viewport={'width': 1500, 'height': 1000}, timezone_id='America/Los_Angeles')
    ctx.add_init_script("try { if (!localStorage.getItem('ironclad.v2.playStyle')) localStorage.setItem('ironclad.v2.playStyle', 'any'); } catch (e) {}")   # My plays (the default) is tested in e2e_book
    ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith('file://') else handler(route))
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
    page.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type == 'error' and 'net::ERR' not in m.text and 'Failed to load resource' not in m.text else None)
    page.add_init_script("window.__IRONCLAD_NO_AUTO_HISTORY = true; window.__IRONCLAD_NO_LIVE_POLL = true")
    page.clock.set_fixed_time('2026-12-07T19:00:00Z')
    page.goto(PAGE)
    page.wait_for_function("document.querySelectorAll('#slate-strip button').length === 4", timeout=15000)
    page.wait_for_function("__ironclad.state.customProps.filter(p => p.isAuto).length >= 10", timeout=90000)
    page.evaluate(HELP)
    check('version 3.10.0, core model v3.2', page.evaluate("[__ironclad.APP_VERSION, __ironclad.MODEL_VERSION]") == ['3.10.0', 'v3.2'])

    # ---- every ESPN-log prop on the board: the posted line and near-center alt lines are unchanged to the bit
    sweep = page.evaluate("""(() => { const S = __ironclad, T = __altT, out = { props: 0, same: 0, checked: 0, bad: [], own: 0 };
        S.state.customProps.forEach(p => { const ev = S.evaluateQuantProp(p); if (!ev.dist || ev.dataSource !== 'espn') return; out.props++;
          const own = S.propLineProbs(ev.linePricing, ev.line, ev.side);
          if (Math.abs(Math.min(0.97, Math.max(0.02, own.win)) - ev.preBrainProb) > 0 || own.raw !== undefined && !p.tailCheck) out.bad.push(['own', p.player, p.market]); else out.own++;
          for (let L = 0.5; L <= ev.line + 25; L += 0.5) for (const side of ['Over', 'Under']) {
            const lp = S.propLineProbs(ev.linePricing, L, side), old = T.oldWin(ev, L, side), sv = T.surv(ev, L), isOwn = Math.abs(L - ev.line) < 1e-9;
            if (isOwn) continue;
            if (sv > S.ALT_TAIL.none) { if (lp.win !== old || lp.raw !== undefined) out.bad.push([p.player, p.market, L, side, lp.win, old]); else out.same++; }
            else { out.checked++; if (Math.abs(lp.raw - old) > 1e-12) out.bad.push(['raw', p.player, p.market, L, side]); }
          } });
        return out; })()""")
    check('every board prop keeps its posted-line chance exactly', sweep['props'] >= 15 and sweep['own'] == sweep['props'], json.dumps(sweep)[:300])
    check('alt lines near or below the model\'s center are unchanged to the bit', sweep['same'] > 500 and not sweep['bad'], json.dumps(sweep)[:400])
    check('alt lines well above the center are tail-checked', sweep['checked'] > 500, json.dumps({k: sweep[k] for k in ('props', 'same', 'checked')}))

    # ---- the deep-dive ladder: pick a prop whose top rungs reach the tail
    pick = page.evaluate("""(() => { const S = __ironclad, T = __altT;
        const cands = S.state.customProps.filter(p => !p.tailCheck).map(p => S.evaluateQuantProp(p)).filter(ev => ev.dist && ev.dataSource === 'espn' && ev.side === 'Over');
        const ev = cands.find(ev => T.rungs(ev).some(L => T.surv(ev, L) <= S.ALT_TAIL.full)) || cands.find(ev => T.rungs(ev).some(L => T.surv(ev, L) <= S.ALT_TAIL.none));
        return ev ? { id: ev.id, player: ev.player, market: ev.market, line: ev.line, side: ev.side, pre: ev.preBrainProb, rungs: T.rungs(ev), surv: T.rungs(ev).map(L => T.surv(ev, L)) } : null; })()""")
    check('a board prop with tail rungs exists in the mock slate', pick is not None, str(pick))
    page.evaluate(f"openDeepDive('{pick['id']}')"); page.wait_for_timeout(150)
    rungs = page.evaluate("""(id) => { const S = __ironclad, T = __altT, ev = S.evaluateQuantProp(S.state.customProps.find(p => p.id === id));
        return T.rungs(ev).map((L, i) => { const el = document.getElementById(`alt-px-dd-${i}`), lp = S.propLineProbs(ev.linePricing, L, ev.side), card = el.closest('div.rounded-xl');
          return { L, dom: +el.dataset.win, want: Math.min(0.97, Math.max(0.02, lp.win)), old: Math.min(0.97, Math.max(0.02, T.oldWin(ev, L, ev.side))), checked: lp.raw !== undefined, txt: card.innerText, push: +el.dataset.push }; }); }""", pick['id'])
    check('ladder rungs show the tail-checked chance', all(abs(r['dom'] - r['want']) < 1e-12 for r in rungs), json.dumps(rungs)[:500])
    check('the center rung is the board\'s own chance; unchecked rungs are exactly the old numbers',
          abs(rungs[2]['dom'] - pick['pre']) < 1e-12 and all(r['dom'] == r['old'] for r in rungs if not r['checked']), json.dumps([[r['L'], r['dom'], r['old'], r['checked']] for r in rungs]))
    far = [r for r in rungs if r['checked'] and abs(r['dom'] - r['old']) >= 0.0005]
    check('a checked rung says so and shows the raw read', far and all('tail-checked' in r['txt'] and f"raw {r['old'] * 100:.1f}%" in r['txt'] for r in far)
          and all('tail-checked' not in r['txt'] for r in rungs if not r['checked']), json.dumps([[r['L'], r['txt']] for r in rungs]))
    check('rung chances fall as the line rises', all(rungs[i]['dom'] <= rungs[i - 1]['dom'] + 1e-12 for i in range(1, 5)))
    check('ladder header explains the check', 'tail-checked' in page.inner_text('#dd-body'))
    page.screenshot(path=os.path.join(SHOTS, '30_alt_ladder.png'))

    # ---- typed alt line, far above the center: shown checked, then loaded into the slip at that chance
    far_line = page.evaluate("""(id) => { const S = __ironclad, T = __altT, ev = S.evaluateQuantProp(S.state.customProps.find(p => p.id === id));
        for (let L = Math.floor(ev.line) + 0.5; L < ev.line + 40; L += 1) if (T.surv(ev, L) <= 0.2 && T.surv(ev, L) >= 0.05) return L; return null; }""", pick['id'])
    page.fill('#calt-line-dd', str(far_line)); page.dispatch_event('#calt-line-dd', 'input')
    out = page.inner_text('#calt-out-dd')
    want = page.evaluate("""([id, L]) => { const S = __ironclad, T = __altT, ev = S.evaluateQuantProp(S.state.customProps.find(p => p.id === id)); const lp = S.propLineProbs(ev.linePricing, L, 'Over');
        return { win: Math.min(0.999, Math.max(0.001, lp.win)), raw: T.oldWin(ev, L, 'Over') }; }""", [pick['id'], far_line])
    check('a typed far alt line shows the checked chance and the raw read', f"{want['win'] * 100:.1f}% win" in out and f"raw {want['raw'] * 100:.1f}%" in out and want['win'] < want['raw'], out)
    page.click('#calt-side-dd-Under')
    out_u = page.inner_text('#calt-out-dd')
    check('…and its Under is the complement', f"{(1 - want['win']) * 100:.1f}% win" in out_u, out_u)
    page.click('#calt-side-dd-Over')
    page.fill('#calt-px-dd', '6.5'); page.dispatch_event('#calt-px-dd', 'input'); page.press('#calt-px-dd', 'Enter')
    page.wait_for_timeout(200)
    leg = page.evaluate("(id) => __ironclad.state.slip.find(l => l.propId === id)", pick['id'])
    check('the typed alt is loaded into the slip', leg and leg['line'] == far_line and leg['side'] == 'Over' and abs(leg['mult'] - 6.5) < 1e-9, str(leg))
    ev_leg = page.evaluate("""([id, L]) => { const S = __ironclad, base = S.state.customProps.find(p => p.id === id); const e = S.evaluateQuantProp(base, L, 6.5, 'Over'); const b = S.evaluateQuantProp(base);
        const e2 = S.evaluateQuantProp(base, base.line, base.mult, base.side);
        return { pre: e.preBrainProb, hit: e.hitProb, alt: e.altNote, brain: e.brain ? e.brain.adj : 0, ownHit: b.hitProb, ownPre: b.preBrainProb, sameHit: e2.hitProb, samePre: e2.preBrainProb, sameAlt: e2.altNote }; }""", [pick['id'], far_line])
    check('the slip prices that leg at the same checked chance (before the brain)', abs(ev_leg['pre'] - max(0.02, min(0.97, want['win']))) < 1e-12 and ev_leg['alt'] and abs(ev_leg['alt']['model'] - max(0.02, min(0.97, want['raw']))) < 1e-12, json.dumps(ev_leg))
    check('a slip leg at the posted line is priced exactly like the board', ev_leg['sameHit'] == ev_leg['ownHit'] and ev_leg['samePre'] == ev_leg['ownPre'] and ev_leg['sameAlt'] is None, json.dumps(ev_leg))
    audit = page.inner_text('#slip-audit-rows')
    check('the slip audit marks the leg tail-checked', '(tail-checked)' in audit, audit[:300])
    # moving a slip leg's line by hand also prices it as an alt line
    i = page.evaluate("(id) => __ironclad.state.slip.findIndex(l => l.propId === id)", pick['id'])
    page.evaluate(f"updateSlipLeg({i}, 'line', '{pick['line']}')")
    check('moving the leg back to the posted line drops the check', '(tail-checked)' not in page.inner_text('#slip-audit-rows'))
    page.evaluate(f"removeSlipLeg({i})")

    # ---- a whole-number alt line: push handled, chances add up
    whole = page.evaluate("""(id) => { const S = __ironclad, T = __altT, ev = S.evaluateQuantProp(S.state.customProps.find(p => p.id === id));
        const L = Math.ceil(ev.line) + 6; const o = S.propLineProbs(ev.linePricing, L, 'Over'), u = S.propLineProbs(ev.linePricing, L, 'Under');
        return { L, o, u }; }""", pick['id'])
    o, u = whole['o'], whole['u']
    check('whole-number alt line: push split off, Over + push + Under = 1', o['push'] > 0 and abs(o['push'] - u['push']) < 1e-12 and abs(o['win'] + o['push'] + u['win'] - 1) < 1e-9, json.dumps(whole)[:300])
    page.evaluate("closeDeepDive()")

    # ---- the standalone ladder (Tab 4) uses the same numbers
    page.evaluate(f"switchTab('parlays'); document.getElementById('ladder-prop-select').value = '{pick['id']}'; renderStandaloneLadder()")
    sa = page.evaluate("Array.from({ length: 5 }, (_, i) => +document.getElementById(`alt-px-sa-${i}`).dataset.win)")
    check('standalone ladder matches the deep-dive ladder', all(abs(a - r['dom']) < 1e-15 for a, r in zip(sa, rungs)), json.dumps([sa, [r['dom'] for r in rungs]]))
    page.evaluate("switchTab('board')")

    # ---- a long shot added from Dancing in the Dark: its ladder center is the section's checked chance
    page.wait_for_function("__ironclad.darkState.reads.length > 0", timeout=30000)
    page.evaluate("switchTab('parlays')"); page.wait_for_timeout(400)
    if page.locator('#dk-odds-0').count():
        if not page.evaluate("document.querySelector('#dark-cards > details').open"):
            page.click('#dark-cards > details >> nth=0 >> summary'); page.wait_for_timeout(150)
        page.fill('#dk-odds-0', '+900'); page.wait_for_timeout(100)
        page.click('#dark-cards > details >> nth=0 >> button:has-text("Add to board")'); page.wait_for_timeout(300)
        ls = page.evaluate("""(() => { const S = __ironclad, p = S.state.customProps[0]; if (!p.tailCheck) return null; const ev = S.evaluateQuantProp(p);
            const c = S.propLineProbs(ev.linePricing, ev.line, 'Over'), u = S.propLineProbs(ev.linePricing, ev.line, 'Under'), up = S.propLineProbs(ev.linePricing, ev.line + 1, 'Over');
            return { id: p.id, pre: ev.preBrainProb, c: c.win, kind: c.kind, u: u.win, upKind: up.kind, up: up.win, note: ev.tailNote }; })()""")
        check('a long shot keeps its own check at its milestone (both sides), its other lines are alt lines', ls and ls['kind'] == 'long shot' and abs(ls['pre'] - max(0.02, min(0.97, ls['c']))) < 1e-12
              and abs(ls['u'] - (1 - ls['c'])) < 1e-12 and ls['upKind'] == 'alt line' and ls['up'] < ls['c'], json.dumps(ls))
        page.evaluate(f"openDeepDive('{ls['id']}')"); page.wait_for_timeout(150)
        center = page.evaluate("+document.getElementById('alt-px-dd-2').dataset.win")
        check('its ladder center rung shows the same checked chance as the board', abs(center - ls['pre']) < 1e-12, f"{center} vs {ls['pre']}")
        page.evaluate(f"closeDeepDive(); deleteCustomProp('{ls['id']}')")
    else:
        check('long-shot cards render for the add-to-board check', False, 'no #dk-odds-0')

    # ---- mobile: the ladder still fits
    page.set_viewport_size({'width': 390, 'height': 844}); page.wait_for_timeout(200)
    page.evaluate(f"switchTab('board'); openDeepDive('{pick['id']}')"); page.wait_for_timeout(200)
    over = page.evaluate("Array.from(document.querySelectorAll('[id^=alt-px-dd-]')).some(el => { const c = el.closest('div.rounded-xl'); return c.scrollWidth > c.clientWidth + 1; })")
    check('ladder cards fit on a phone', not over)
    page.locator('#alt-px-dd-4').scroll_into_view_if_needed(); page.screenshot(path=os.path.join(SHOTS, '31_alt_ladder_phone.png'))
    page.evaluate("closeDeepDive()")
    check('no page errors', not errors, '\n'.join(errors[:5]))
    browser.close()

ok = sum(1 for c in checks if c[1])
for name, passed, detail in checks: print(('PASS ' if passed else 'FAIL ') + name + (f' — {detail}' if detail and not passed else ''))
print(f'{ok}/{len(checks)} passed')
sys.exit(0 if ok == len(checks) else 1)
