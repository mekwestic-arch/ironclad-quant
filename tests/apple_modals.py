"""Apple look: the overlays the tab tour doesn't reach. Usage: python3 tests/apple_modals.py outdir"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'e2e.py')).read()
exec(src.split('with sync_playwright() as p:')[0])  # mocks, fixtures, handler
def prep(page):
    page.add_init_script("window.__IRONCLAD_NO_AUTO_HISTORY = true")
    page.clock.set_fixed_time('2026-12-07T19:00:00Z')
    page.goto(PAGE)
    page.wait_for_function("document.querySelectorAll('#slate-strip button').length === 4", timeout=15000)
    page.wait_for_function("__ironclad.state.customProps.filter(p => p.isAuto).length >= 10", timeout=60000)
    page.evaluate("__ironclad.runHistoryRebuild()")
    page.wait_for_function("!__ironclad.histState.running", timeout=180000)
    page.evaluate("__ironclad.runAutoTrack()")
    page.wait_for_timeout(500)
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/apple_modals'
os.makedirs(OUT, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--allow-file-access-from-files'])
    for dev, vp, scale, mobile, mode in [('desk', {'width': 1440, 'height': 900}, 1, False, 'light'), ('phone', {'width': 390, 'height': 844}, 2, True, 'light'), ('phone', {'width': 390, 'height': 844}, 2, True, 'dark')]:
        ctx = browser.new_context(viewport=vp, timezone_id='America/Los_Angeles', device_scale_factor=scale, color_scheme=mode, is_mobile=mobile, has_touch=mobile)
        ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith('file://') else handler(route))
        page = ctx.new_page(); errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        prep(page)
        tag = f'{dev}_{mode}'
        page.screenshot(path=os.path.join(OUT, f'{tag}_header.png'))
        for name, js, close in [('brain', "openBrainConsole()", "closeBrainConsole()"), ('gold', "openGoldMotorPanel()", "closeGoldMotorPanel && closeGoldMotorPanel()"),
                                ('addprop', "openCustomPropModal()", "closeCustomPropModal && closeCustomPropModal()")]:
            try:
                page.evaluate(js); page.wait_for_timeout(700)
                page.screenshot(path=os.path.join(OUT, f'{tag}_{name}.png'))
                page.keyboard.press('Escape'); page.wait_for_timeout(200)
                try: page.evaluate(close)
                except Exception: pass
            except Exception as e: errs.append(f'{name}: {e}')
        page.evaluate("switchTab('history')"); page.wait_for_timeout(300)
        page.evaluate("qlOpen()"); page.wait_for_timeout(2500)
        page.screenshot(path=os.path.join(OUT, f'{tag}_quantlab.png'))
        page.evaluate("qlClose()")
        page.evaluate("switchTab('ai')"); page.wait_for_timeout(300)
        page.evaluate("document.getElementById('theme-row').scrollIntoView({block:'center'})"); page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT, f'{tag}_look.png'))
        print(tag, 'errors:', errs[:4])
        ctx.close()
    browser.close()
