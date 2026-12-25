import sys; from env import *
out = pathlib.Path('/tmp/shots'); out.mkdir(exist_ok=True); only = sys.argv[1:] 
with sync_playwright() as p:
    s, base = serve(); net = Net(); b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    for name, size, dark, touch in [('m', (390, 844), False, True), ('d', (1440, 900), False, False), ('md', (390, 844), True, True)]:
        if only and name not in only: continue
        pg = open_page(p, base, net, size, dark, touch, browser=b); pg.wait_for_selector('.play', timeout=15000)
        for t in ['tonight', 'players', 'defense', 'slips', 'record', 'more']:
            pg.evaluate(f"location.hash='#{t}'") if False else pg.click(f'.tabs button:has-text("{dict(tonight="Tonight",players="Players",defense="Defense",slips="Slips",record="Record",more="More")[t]}")'); pg.wait_for_timeout(500); pg.screenshot(path=str(out / f'{name}_{t}.png'), full_page=False)
            if touch and name == 'm': pg.screenshot(path=str(out / f'{name}_{t}_full.png'), full_page=True)
        pg.click('.tabs button:has-text("Tonight")'); pg.wait_for_timeout(200); pg.click('.play-hit >> nth=2'); pg.wait_for_timeout(600); pg.screenshot(path=str(out / f'{name}_player.png'))
        pg.evaluate("document.querySelector('.sheet').scrollTop=780"); pg.wait_for_timeout(300); pg.screenshot(path=str(out / f'{name}_player2.png')); pg.evaluate("document.querySelector('.sheet').scrollTop=1700"); pg.wait_for_timeout(300); pg.screenshot(path=str(out / f'{name}_player3.png'))
        print(name, 'errors', pg.errors, 'unknown', net.unknown[:3])
    b.close()
