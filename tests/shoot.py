"""Pictures of every tab: python3 tests/shoot.py [m] [d] [md]"""
import sys; from env import *
out = pathlib.Path(os.environ.get('SHOTS', '/tmp/shots/t')); out.mkdir(exist_ok=True, parents=True); only = sys.argv[1:]
NAMES = dict(today='Today', players='Players', ranks='Ranks', slips='Slips', record='Record', more='More')
with sync_playwright() as p:
    s, base = serve(); net = Net(); b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    for name, size, dark, touch in [('m', (390, 844), False, True), ('d', (1440, 900), False, False), ('md', (390, 844), True, True)]:
        if only and name not in only: continue
        pg = open_page(p, base, net, size, dark, touch, browser=b); pg.wait_for_selector('.play, .empty, .row', timeout=15000); pg.wait_for_timeout(400)
        for t, n in NAMES.items(): pg.click(f'.tabs button:has-text("{n}")'); pg.wait_for_timeout(600); pg.screenshot(path=str(out / f'{name}_{t}.png'))
        pg.click('.tabs button:has-text("Today")'); pg.wait_for_timeout(200)
        if pg.locator('.play-hit').count(): 
            pg.click('.play-hit >> nth=0'); pg.wait_for_timeout(600); pg.screenshot(path=str(out / f'{name}_match.png'))
            for i, y in enumerate((760, 1500, 2250, 3000)): pg.evaluate(f"document.querySelector('.sheet').scrollTop={y}"); pg.wait_for_timeout(250); pg.screenshot(path=str(out / f'{name}_match{i + 2}.png'))
        print(name, 'errors', pg.errors, 'unknown', net.unknown[:3])
    b.close()
