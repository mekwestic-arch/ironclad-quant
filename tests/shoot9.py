import sys; from env import *
out = pathlib.Path('/tmp/shots9'); out.mkdir(exist_ok=True)
with sync_playwright() as p:
    s, base = serve(); net = Net(); b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    for name, size, dark, touch in [('m', (390, 844), True, True), ('d', (1280, 844), False, False)]:
        pg = open_page(p, base, net, size, dark, touch, browser=b); pg.wait_for_selector('.play', timeout=15000)
        for i, y in enumerate([0, 40, 60, 760]):
            pg.evaluate("location.hash='#tonight/p/3078576.P%2BA'"); pg.wait_for_timeout(500); pg.evaluate(f"document.querySelector('.sheet').scrollTop={y}"); pg.wait_for_timeout(250); pg.screenshot(path=str(out / f'{name}{i}.png'))
        pg.evaluate("location.hash='#tonight/p/99999999'"); pg.wait_for_timeout(500); pg.screenshot(path=str(out / f'{name}4.png'))
        print(name, 'errors', pg.errors)
    b.close()
