import sys; from env import *
out = pathlib.Path('/tmp/shots7'); out.mkdir(exist_ok=True)
with sync_playwright() as p:
    s, base = serve(); net = Net(); b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    pg = open_page(p, base, net, (390, 844), True, True, browser=b); pg.wait_for_selector('.play', timeout=15000)
    for t in ['tonight', 'players', 'defense', 'slips', 'record', 'more']:
        pg.evaluate(f"location.hash='#{t}'"); pg.wait_for_timeout(700)
        if t == 'record':
            pg.evaluate("window.scrollTo(0, 99999)"); pg.wait_for_timeout(900); pg.evaluate("window.scrollTo(0, 0)"); pg.wait_for_timeout(300)
        pg.add_style_tag(content='.tabs{position:absolute!important;visibility:hidden}') if t == 'tonight' else None
        pg.screenshot(path=str(out / f'{t}.png'), full_page=True)
    print('errors', pg.errors, 'unknown', net.unknown[:3]); b.close()
