"""Apple look: screenshots of every tab, light and dark, desktop and iPhone, on the e2e mocks.
Usage: python3 tests/apple_tour.py [outdir] [only: desk|phone] [only: light|dark]"""
import os, sys, json
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'e2e.py')).read()
exec(src.split('with sync_playwright() as p:')[0])  # mocks, fixtures, handler
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/apple_tour'
ONLY_DEV = sys.argv[2] if len(sys.argv) > 2 else ''
ONLY_MODE = sys.argv[3] if len(sys.argv) > 3 else ''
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
    for dev, vp, scale, mobile in [('desk', {'width': 1440, 'height': 900}, 1, False), ('phone', {'width': 390, 'height': 844}, 2, True)]:
        if ONLY_DEV and dev != ONLY_DEV: continue
        for mode in ('light', 'dark'):
            if ONLY_MODE and mode != ONLY_MODE: continue
            ctx = browser.new_context(viewport=vp, timezone_id='America/Los_Angeles', device_scale_factor=scale, color_scheme=mode, is_mobile=mobile, has_touch=mobile)
            ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith('file://') else handler(route))
            page = ctx.new_page()
            errs = []
            page.on('pageerror', lambda e: errs.append(str(e)))
            prep(page)
            info = page.evaluate("[document.documentElement.dataset.theme, document.documentElement.dataset.appearance, document.documentElement.scrollWidth]")
            for t in TABS:
                page.evaluate(f"switchTab('{t}'); window.scrollTo(0, 0)")
                page.wait_for_timeout(450)
                page.screenshot(path=os.path.join(OUT, f'{dev}_{mode}_{t}.png'), full_page=(dev == 'desk'))
                if dev == 'phone':
                    sw = page.evaluate("document.documentElement.scrollWidth")
                    if sw > vp['width'] + 1: errs.append(f'{t}: page {sw}px wide')
            # the deep-dive and the slip
            page.evaluate("switchTab('board'); window.scrollTo(0, 0)")
            pid = page.evaluate("__ironclad.state.customProps.find(p => p.isAuto).id")
            page.evaluate(f"openDeepDive('{pid}')"); page.wait_for_timeout(500)
            page.screenshot(path=os.path.join(OUT, f'{dev}_{mode}_deepdive.png'))
            page.evaluate("closeDeepDive()"); page.wait_for_timeout(200)
            if dev == 'phone':
                page.evaluate("toggleMobileSlip()"); page.wait_for_timeout(400)
                page.screenshot(path=os.path.join(OUT, f'{dev}_{mode}_slip.png'))
                page.evaluate("toggleMobileSlip()")
            print(dev, mode, info, 'errors:', errs[:4])
            ctx.close()
    browser.close()
print('shots in', OUT)
