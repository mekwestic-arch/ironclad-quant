import sys; from env import *
out = pathlib.Path('/tmp/shots4'); out.mkdir(exist_ok=True)
with sync_playwright() as p:
    s, base = serve(); net = Net(); b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    for name, size, dark, touch in [('w390', (390, 3400), True, True), ('w320', (320, 3900), True, True), ('d1280', (1280, 2600), False, False)]:
        pg = open_page(p, base, net, size, dark, touch, browser=b); pg.wait_for_selector('.play', timeout=15000)
        ids = pg.evaluate("""() => { const S = window.__ic.S, out = []; const seen = new Set(); for (const q of window.__ic.pickLists ? [] : []) {} return location.hash; }""")
        pg.evaluate("location.hash='#tonight/p/3078576.P%2BA'"); pg.wait_for_timeout(900); pg.screenshot(path=str(out / f'{name}_pa.png'))
        print(name, 'errors', pg.errors, 'unknown', net.unknown[:3])
    b.close()
