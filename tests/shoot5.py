import sys; from env import *
out = pathlib.Path('/tmp/shots4'); out.mkdir(exist_ok=True)
with sync_playwright() as p:
    s, base = serve(); net = Net(); b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    for name, size, dark, touch in [('x390', (390, 3000), False, True), ('x375', (375, 3000), True, True)]:
        pg = open_page(p, base, net, size, dark, touch, browser=b); pg.wait_for_selector('.play', timeout=15000)
        for tag, h in [('pts', '3078576.PTS'), ('ast', '3078576.AST'), ('tpm', '3078576.3PM')]:
            pg.evaluate(f"location.hash='#tonight/p/{h}'"); pg.wait_for_timeout(700)
            pg.evaluate("[...document.querySelectorAll('.sheet h2,.sheet h3')].find(h=>h.textContent==='Without a teammate').scrollIntoView()"); pg.wait_for_timeout(200)
            el = pg.locator('.sheet .section', has=pg.locator('text="Without a teammate"')).last; el.screenshot(path=str(out / f'{name}_wo_{tag}.png'))
        pg.locator('.sheet summary, .sheet button', has_text='Every game this season').first.click(); pg.wait_for_timeout(900)
        el = pg.locator('.sheet .section', has=pg.locator('text="Every game this season"')).last; el.screenshot(path=str(out / f'{name}_log.png'))
        print(name, 'errors', pg.errors, 'unknown', net.unknown[:3])
    b.close()
