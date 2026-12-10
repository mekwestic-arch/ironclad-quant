"""Courtside look + brain console screenshots (e2e mocks, synthetic brain ideas). Usage: python3 tests/probe_courtside.py [outdir]"""
import os, sys, json
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'e2e.py')).read()
exec(src.split('with sync_playwright() as p:')[0])  # mocks, fixtures, handler
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'shots')
os.makedirs(OUT, exist_ok=True)

SEED = """(() => {
  const B = __ironclad.brain, F = (k) => __ironclad.BRAIN_FEATS.findIndex(f => f.k === k), M = (m) => __ironclad.BRAIN_MARKETS.indexOf(m);
  const st = (n, e) => ({ n, h: Math.round(n * (0.5 + e)), sp: n * 0.5, sv: n * 0.25 });
  const mk = (id, m, a, b, sign, stage, n, extra) => { B.ideas[id] = Object.assign({ id, key: `${m}|${a}|${b}`, mk: M(m), f1: F(a), f2: b ? F(b) : -1, sign, born: '20261110', stage, is: { n: 220 + n % 97, r: 0.045 * sign, z: 2.8 * sign }, oos: st(n, 0.03 * sign) }, extra || {}); };
  mk('t1', 'PTS', 'road', 'b2b', -1, 'test', 130); mk('t2', 'REB', 'softD', null, 1, 'test', 260); mk('t3', 'PRA', 'hot', 'fav', 1, 'test', 60);
  mk('t4', 'AST', 'minUp', null, 1, 'test', 330); mk('t5', 'P+R', 'gA2', 'close', -1, 'test', 210); mk('t6', 'PTS', 'rested', null, 1, 'test', 20);
  mk('l1', 'REB', 'tmOut', null, 1, 'live', 410, { promotedAt: '20261128', eff: [['20261128', 0.021]] });
  mk('l2', 'PTS', 'dog', 'role', -1, 'live', 450, { promotedAt: '20261202', eff: [['20261202', -0.034]] });
  mk('l3', 'PRA', 'lineLow', null, 1, 'live', 520, { promotedAt: '20261121', eff: [['20261121', 0.012]] });
  mk('r1', 'AST', 'fast', null, 1, 'retired', 400, { retiredAt: '20261130', why: 'not confirmed' });
  mk('r2', 'PTS', 'gA', 'home', 1, 'retired', 400, { retiredAt: '20261201', why: 'not confirmed' });
  mk('r3', 'R+A', 'cold', null, -1, 'retired', 140, { retiredAt: '20261203', why: 'too rare' });
  mk('r4', 'P+A', 'toughD', 'star', -1, 'retired', 400, { retiredAt: '20261126', why: 'not confirmed' });
  mk('r5', 'PTS', 'usg', null, 1, 'retired', 400, { retiredAt: '20261204', why: 'faded', promotedAt: '20261119', eff: [['20261119', 0.015]] });
  B.log.unshift({ d: '20261206', t: 'live', id: 'l2', msg: 'Went live: PTS Overs as a 7+ point underdog and for role players.' });
  B.counts['20261206'] = 4120; B.lastDay = '20261206';
  B.rev++;
})()"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--allow-file-access-from-files'])
    for label, vp in [('desk', {'width': 1500, 'height': 1000}), ('mob', {'width': 390, 'height': 844})]:
        ctx = browser.new_context(viewport=vp, timezone_id='America/Los_Angeles', device_scale_factor=2 if label == 'mob' else 1)
        ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith('file://') else handler(route))
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        page.add_init_script("window.__IRONCLAD_NO_AUTO_HISTORY = true")
        page.clock.set_fixed_time('2026-12-07T19:00:00Z')
        page.goto(PAGE)
        page.wait_for_function("document.querySelectorAll('#slate-strip button').length === 4", timeout=15000)
        page.wait_for_function("__ironclad.state.customProps.filter(p => p.isAuto).length >= 10", timeout=60000)
        page.wait_for_timeout(1800)
        page.screenshot(path=os.path.join(OUT, f'{label}_top.png'))
        page.evaluate(SEED)
        page.evaluate("openBrainConsole()")
        page.wait_for_timeout(1400)
        page.screenshot(path=os.path.join(OUT, f'{label}_brain.png'))
        if label == 'desk':
            page.evaluate("document.querySelector('#brain-console .overflow-y-auto').scrollTo(0, 820)")
            page.wait_for_timeout(300)
            page.screenshot(path=os.path.join(OUT, f'{label}_brain2.png'))
        page.evaluate("closeBrainConsole(); switchTab('ai')")
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(OUT, f'{label}_ai.png'))
        print(label, 'theme', page.evaluate("document.documentElement.dataset.theme"), 'errors:', [e for e in errs if 'net::' not in e][:4])
        ctx.close()
    browser.close()
print('shots in', OUT)
