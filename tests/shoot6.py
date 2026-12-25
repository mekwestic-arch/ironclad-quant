import sys; from env import *
out = pathlib.Path('/tmp/shots4'); out.mkdir(exist_ok=True)
with sync_playwright() as p:
    s, base = serve(); net = Net(); b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    pg = open_page(p, base, net, (390, 3000), True, True, browser=b); pg.wait_for_selector('.play', timeout=15000)
    pg.evaluate("location.hash='#defense/t/MIA'"); pg.wait_for_timeout(900); pg.screenshot(path=str(out / 'team.png'))
    b.close()
