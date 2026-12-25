import sys; from env import *
JS = """() => [...document.querySelectorAll('*')].filter(e => { const c = getComputedStyle(e); return (c.overflowX === 'auto' || c.overflowX === 'scroll' || c.overflowX === 'hidden') && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0; }).map(e => `${e.tagName}.${e.className?.baseVal ?? e.className} ${e.scrollWidth}>${e.clientWidth} "${(e.textContent || '').trim().slice(0, 50)}"`)"""
with sync_playwright() as p:
    s, base = serve(); net = Net(); b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    for w in (375, 390, 430, 768, 1280):
        pg = open_page(p, base, net, (w, 900), True, w < 700, browser=b); pg.wait_for_selector('.play', timeout=15000); seen = {}
        def look(tag):
            for x in pg.evaluate(JS):
                k = x.split(' ')[0]
                if k.startswith(('DIV.chips', 'DIV.games', 'NAV', 'DIV.strip')): continue
                seen.setdefault(x[:90], tag)
        def folds():
            for d in pg.query_selector_all('details:not([open]) > summary, .fold > button[aria-expanded=false]'):
                try: d.click(timeout=800)
                except Exception: pass
            pg.wait_for_timeout(250)
        for t in ['tonight', 'players', 'defense', 'slips', 'record', 'more']:
            pg.evaluate(f"location.hash='#{t}'"); pg.wait_for_timeout(500); look(t)
            n = pg.evaluate("document.querySelectorAll('main .seg button').length")
            for i in range(n):
                pg.evaluate(f"document.querySelectorAll('main .seg button')[{i}]?.click()"); pg.wait_for_timeout(250); look(f'{t} seg {i}')
            folds(); look(t + ' folds')
        ids = pg.evaluate("Object.entries(window.__ic.S.base.players).filter(([k, v]) => v.u).slice(0, 400).filter((_, i) => i % 25 === 0).map(x => x[0])")
        for i in ids + ['3078576.PTS', '3078576.PRA', '3078576.P%2BA']:
            pg.evaluate(f"location.hash='#players/p/{i}'"); pg.wait_for_timeout(300); folds(); look('player ' + i)
        for t in ('MIA', 'OKC', 'GSW'):
            pg.evaluate(f"location.hash='#defense/t/{t}'"); pg.wait_for_timeout(300); folds(); look('team ' + t)
        print(w, 'errors', pg.errors); [print('   ', v, '|', k) for k, v in seen.items()]
    b.close()
