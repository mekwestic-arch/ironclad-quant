import sys; from env import *
with sync_playwright() as p:
    s, base = serve(); net = Net(); b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    for size, touch in [((390, 844), True), ((1280, 800), False)]:
        pg = open_page(p, base, net, size, False, touch, browser=b); pg.wait_for_selector('.play', timeout=15000); pg.evaluate("location.hash='#tonight/p/3078576.P%2BA'"); pg.wait_for_timeout(900)
        for y in (150, 161, 170):
            print(size, y, pg.evaluate("""(y) => { const s = document.querySelector('.sheet'); s.scrollTop = y; const b = [...s.querySelectorAll('.sheet-body button')].find(b => /20\\+ points/.test(b.ariaLabel || '')); const r = b.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, e = document.elementFromPoint(cx, cy); return [Math.round(r.top), Math.round(r.bottom), Math.round(cy), s.getBoundingClientRect().bottom, e?.outerHTML.slice(0, 160)]; }""", y))
    b.close()
