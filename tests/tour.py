"""Screenshot tour of every tab (desktop + mobile) using the e2e mocks. Usage: python3 tests/tour.py [outdir]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'e2e.py')).read()
exec(src.split('with sync_playwright() as p:')[0])  # mocks, fixtures, handler
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'tour')
os.makedirs(OUT, exist_ok=True)

TABS = ['board', 'usage', 'matrix', 'parlays', 'history', 'ai']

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

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--allow-file-access-from-files'])
    for label, vp in [('desk', {'width': 1500, 'height': 1000}), ('mob', {'width': 390, 'height': 844})]:
        ctx = browser.new_context(viewport=vp, timezone_id='America/Los_Angeles', device_scale_factor=1)
        ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith('file://') else handler(route))
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        prep(page)
        for t in TABS:
            page.evaluate(f"switchTab('{t}')")
            page.wait_for_timeout(400)
            page.screenshot(path=os.path.join(OUT, f'{label}_{t}.png'), full_page=True)
        print(label, 'errors:', errs[:3])
        ctx.close()
    browser.close()
print('shots in', OUT)
