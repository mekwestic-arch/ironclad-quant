"""Shared setup for the Apple-look probes: the e2e mocks plus a page prepared with a replayed history."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
_src = open(os.path.join(HERE, 'e2e.py')).read()
exec(_src.split('with sync_playwright() as p:')[0])  # mocks, fixtures, handler, PAGE, sync_playwright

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

def context(browser, dev='desk', mode='light'):
    phone = dev == 'phone'
    ctx = browser.new_context(viewport={'width': 390, 'height': 844} if phone else {'width': 1440, 'height': 900}, device_scale_factor=2 if phone else 1,
                              color_scheme=mode, is_mobile=phone, has_touch=phone, timezone_id='America/Los_Angeles')
    ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith('file://') else handler(route))
    return ctx
