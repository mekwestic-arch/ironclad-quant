from env import *
out = pathlib.Path('/tmp/shots')
with sync_playwright() as p:
    s, base = serve(); net = Net(); b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    pg = open_page(p, base, net, (390, 844), False, True, browser=b); pg.wait_for_selector('.play'); tab = lambda t: (pg.click(f'.tabs button:has-text("{t}")'), pg.wait_for_timeout(250)); shot = lambda n, full=False: pg.screenshot(path=str(out / f'x_{n}.png'), full_page=full)
    pg.click('.seg button:has-text("All props")'); pg.wait_for_timeout(300); shot('all'); pg.click('.seg button:has-text("Likely")'); pg.wait_for_timeout(300); shot('likely')
    pg.click('.play .add >> nth=0'); pg.click('.play .add >> nth=2'); pg.click('.play .add >> nth=4'); pg.click('.play .add >> nth=6'); pg.wait_for_timeout(300); shot('bar'); pg.click('.slip-bar'); pg.wait_for_timeout(600); pg.click('text=Split it in two'); pg.wait_for_timeout(300); shot('slip'); pg.click('.sheet-close'); pg.wait_for_timeout(300)
    tab('Players'); pg.click('.chip:has-text("Out, and who gains")'); pg.wait_for_timeout(300); shot('outs'); pg.click('.chip:has-text("Role going up")'); pg.wait_for_timeout(200); shot('up')
    tab('Defense'); pg.click('.def-row .row-main >> nth=0'); pg.wait_for_timeout(600); shot('team'); pg.evaluate("document.querySelector('.sheet').scrollTop=760"); pg.wait_for_timeout(200); shot('team2'); pg.click('.sheet-close'); pg.wait_for_timeout(300)
    tab('Record'); pg.click('.chip:has-text("The Gordon rule")'); pg.wait_for_selector('.idea-out', timeout=9000); pg.evaluate("document.querySelector('.idea').scrollIntoView()"); pg.wait_for_timeout(200); shot('idea')
    tab('More'); pg.fill('form.check input', 'who guards Jalen Brunson?'); pg.click('form.check .btn'); pg.wait_for_timeout(200); pg.fill('form.check input', 'best matchups for centers'); pg.click('form.check .btn'); pg.wait_for_timeout(200); pg.fill('form.check input', 'how do the warriors defend forwards'); pg.click('form.check .btn'); pg.wait_for_timeout(200); shot('ask')
    print(pg.errors, net.unknown[:3]); b.close()
