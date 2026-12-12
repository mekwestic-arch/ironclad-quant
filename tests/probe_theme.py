import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); __file__ = os.path.join(HERE, 'e2e.py')
exec(open(__file__).read().split('with sync_playwright() as p:')[0])
OUTD = '/tmp/vg'; os.makedirs(OUTD, exist_ok=True)
tabs = sys.argv[1].split(',') if len(sys.argv) > 1 else ['board']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--allow-file-access-from-files'])
    for name, vp in [('desk', {'width': 1440, 'height': 900}), ('mob', {'width': 390, 'height': 844})]:
        ctx = b.new_context(viewport=vp, timezone_id='America/Los_Angeles', device_scale_factor=1 if name == 'desk' else 2)
        ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith('file://') else handler(route))
        page = ctx.new_page(); errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
        page.add_init_script("window.__IRONCLAD_NO_AUTO_HISTORY = true; try { localStorage.setItem('ironclad.v2.theme', 'vangogh'); localStorage.setItem('ironclad.v2.themeV3', '1'); } catch (e) {}")
        page.clock.set_fixed_time('2026-12-07T19:00:00Z')
        page.goto(PAGE)
        page.wait_for_function("__ironclad.vg.painted === true", timeout=30000)
        print(name, 'paint ms', page.evaluate("__ironclad.vg.paintMs"))
        page.wait_for_function("__ironclad.state.customProps.filter(p => p.isAuto).length >= 10", timeout=60000)
        page.wait_for_timeout(800)
        for t in tabs:
            page.evaluate(f"switchTab('{t}')"); page.wait_for_timeout(500)
            page.screenshot(path=f'{OUTD}/{name}_{t}.png')
        print(name, 'errors', errs[:3])
        ctx.close()
    b.close()
