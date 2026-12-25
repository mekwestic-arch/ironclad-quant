"""The Idea Lab in Chrome, with stand-in Novig prices on the real Christmas slate. Run: python3 tests/ideas_test.py"""
import random, sys, math
from env import *
OK = [0, 0]
def check(name, cond, info=''):
    OK[0 if cond else 1] += 1
    if not cond: print('  FAIL', name, str(info)[:300])
def with_novig(net, at='2026-12-24T23:15:00Z', shift=0):
    random.seed(4)
    for g in net.live['games']:
        g['nov'] = {}; g['novAt'] = at
        for key, rows in g['kal'].items(): g['nov'][key] = [[k, max(0, b - 2), min(99, a + random.choice([-5, -3, 0, 1, 3]) + shift), random.randint(3, 97)] for k, b, a in rows if 1 < a + shift < 97]
    return net
SHOT = pathlib.Path('/tmp/shots'); SHOT.mkdir(exist_ok=True)
with sync_playwright() as p:
    srv, base = serve(); b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    for name, size, touch, dark in [('phone', (390, 844), True, False), ('desk', (1440, 900), False, True), ('small', (320, 640), True, False)]:
        net = with_novig(Net()); pg = open_page(p, base, net, size=size, touch=touch, dark=dark, browser=b, path='#ideas'); pg.wait_for_selector('.trial', timeout=15000); pg.wait_for_timeout(400)
        check('title', pg.inner_text('.top h1') == 'Idea Lab'); check('seven ideas', pg.locator('.trial').count() == 7); check('prices shown', pg.locator('.row.nov').count() > 0); check('Record stays lit', pg.inner_text('.tabs button.on span') == 'Record')
        check('no sideways scroll', pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), pg.evaluate('document.documentElement.scrollWidth')); check('no errors', not pg.errors and not net.unknown, (pg.errors, net.unknown)); pg.screenshot(path=str(SHOT / f'{name}.png'), full_page=True)
        pg.locator('.row.nov .row-main').first.click(); pg.wait_for_selector('.sheet'); check('player page shows Novig', 'Novig was asking' in pg.inner_text('.sheet') or 'Type what Novig' in pg.inner_text('.sheet')); pg.keyboard.press('Escape'); pg.context.close()
    print('good prices are really good')
    pg = open_page(p, base, with_novig(Net()), browser=b, path='#ideas'); pg.wait_for_selector('.row.nov')
    for i in range(pg.locator('.row.nov').count()):
        t = pg.locator('.row.nov .row-side').nth(i); ask = float(pg.locator('.row.nov .row-side strong').nth(i).inner_text()[:-1]); worth = float(re.search(r'worth (\d+)', t.inner_text())[1]); green = 'soft' in (pg.locator('.row.nov .row-side strong').nth(i).get_attribute('class') or ''); check('green means at or under worth', green == (ask <= worth + 0.999), (ask, worth, green))
    pg.click('text=All matchups'); pg.wait_for_timeout(150); low = {'points': 10, 'rebounds': 6, 'assists': 4}
    for t in pg.locator('.row.nov .row-text > span').all_inner_texts(): m = re.match(r'(\d+)\+ (\w+)', t); check('no tiny lines', int(m[1]) >= low[m[2]], t)
    print('your own idea')
    pg.click('.idea .btn.fill'); pg.wait_for_selector('.idea-out'); pg.click('text=Put it on trial'); pg.wait_for_timeout(150); check('needs a sentence', pg.locator('.trial').count() == 7)
    pg.fill('[aria-label="Your idea in one sentence"]', 'Points overs hit in soft matchups.'); pg.click('text=Put it on trial'); pg.wait_for_timeout(300); check('eight now', pg.locator('.trial').count() == 8); check('mine first', 'soft matchups' in pg.locator('.trial h3').first.inner_text()); check('waits for new games', 'Starts with the next games' in pg.locator('.trial').first.inner_text()); pg.wait_for_timeout(400)
    pg.reload(); pg.wait_for_selector('.trial'); pg.wait_for_timeout(400); check('kept after a reload', pg.locator('.trial').count() == 8); pg.click('text=Remove this idea'); pg.wait_for_timeout(200); check('removed', pg.locator('.trial').count() == 7); pg.click('text=Undo'); pg.wait_for_timeout(200); check('undone', pg.locator('.trial').count() == 8); pg.context.close()
    print('no prices, old prices, dear prices, nav')
    pg = open_page(p, base, Net(), browser=b, path='#ideas'); pg.wait_for_selector('.trial'); check('says none', 'No Novig prices right now' in pg.inner_text('main')); pg.context.close()
    pg = open_page(p, base, with_novig(Net(), at='2026-12-24T20:00:00Z'), browser=b, path='#ideas'); pg.wait_for_selector('.trial'); check('old prices hidden', pg.locator('.row.nov').count() == 0); pg.context.close()
    pg = open_page(p, base, with_novig(Net(), shift=12), browser=b, path='#ideas'); pg.wait_for_selector('.row.nov'); check('nothing cheap', 'Nothing is cheap enough' in pg.inner_text('main')); pg.context.close()
    pg = open_page(p, base, with_novig(Net()), browser=b); pg.wait_for_selector('.play'); pg.click('.tabs button:has-text("Record")'); pg.click('text=Open the Idea Lab'); pg.wait_for_selector('.trial'); pg.go_back(); pg.wait_for_timeout(400); check('Back works', pg.inner_text('.top h1') == 'Record', pg.inner_text('.top h1')); pg.click('.tabs button:has-text("More")'); pg.click('.links a:has-text("Idea Lab")'); pg.wait_for_timeout(300); check('from More', pg.inner_text('.top h1') == 'Idea Lab'); check('still no errors', not pg.errors, pg.errors)
print(f'{OK[0]} passed, {OK[1]} failed'); sys.exit(OK[1] > 0)
