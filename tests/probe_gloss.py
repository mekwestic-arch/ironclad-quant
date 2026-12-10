import os, sys, collections
HERE = '/home/claude/v2/tests'
src = open(os.path.join(HERE, 'e2e.py')).read()
exec(src.split('with sync_playwright() as p:')[0])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--allow-file-access-from-files'])
    ctx = b.new_context(viewport={'width': 1500, 'height': 1000}, timezone_id='America/Los_Angeles')
    ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith('file://') else handler(route))
    page = ctx.new_page(); errs=[]; page.on('pageerror', lambda e: errs.append(str(e)))
    page.add_init_script("window.__IRONCLAD_NO_AUTO_HISTORY = true")
    page.clock.set_fixed_time('2026-12-07T19:00:00Z')
    page.goto(PAGE)
    page.wait_for_function("__ironclad.state.customProps.filter(p => p.isAuto).length >= 10", timeout=60000)
    page.evaluate("__ironclad.runHistoryRebuild()"); page.wait_for_function("!__ironclad.histState.running", timeout=180000)
    c = collections.Counter()
    for t in ['board','usage','matrix','parlays','history','ai']:
        page.evaluate(f"switchTab('{t}')"); page.wait_for_timeout(400)
        texts = page.evaluate("[...document.querySelectorAll('#tab-%s .gl')].map(g => g.textContent + ' => ' + g.dataset.glT)" % t)
        print(t, len(texts)); c.update(texts)
    print([k for k,_ in c.most_common(80)])
    page.evaluate("switchTab('board')"); page.wait_for_timeout(300)
    g = page.locator('#board-grid .gl', has_text='Insulation').first
    g.hover(); page.wait_for_timeout(200)
    page.screenshot(path='/home/claude/gloss_hover.png', clip={'x':0,'y':0,'width':1500,'height':1000})
    print('errors', errs[:3])
    b.close()
