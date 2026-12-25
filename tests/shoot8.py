import sys; from env import *
out = pathlib.Path('/tmp/shots8'); out.mkdir(exist_ok=True)
with sync_playwright() as p:
    s, base = serve(); net = Net(); b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    pg = open_page(p, base, net, (1440, 900), False, False, browser=b); pg.wait_for_selector('.play', timeout=15000)
    for t in ['tonight', 'players', 'slips', 'record']:
        pg.evaluate(f"location.hash='#{t}'"); pg.wait_for_timeout(700); pg.screenshot(path=str(out / f'{t}.png'))
    pg.evaluate("location.hash='#tonight/p/3078576.P%2BA'"); pg.wait_for_timeout(900); pg.screenshot(path=str(out / 'sheet.png'))
    pg.evaluate("document.querySelector('.sheet').scrollTop=900"); pg.wait_for_timeout(300); pg.screenshot(path=str(out / 'sheet2.png'))
    print('errors', pg.errors, 'unknown', net.unknown[:3]); b.close()
