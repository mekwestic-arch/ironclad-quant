"""Apple-look tour of the NFL terminal: every tab in light and dark, desktop (1440) and iPhone (390), plus the brain console.
Usage: python3 tests/apple_tour.py OUTDIR [desk|phone] [light|dark]"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from harness import Run, sync_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/nfl_apple'
DEVS = [sys.argv[2]] if len(sys.argv) > 2 else ['desk', 'phone']
MODES = [sys.argv[3]] if len(sys.argv) > 3 else ['light', 'dark']
TABS = ['board', 'usage', 'matrix', 'parlays', 'history', 'ai']
os.makedirs(OUT, exist_ok=True)

with sync_playwright() as p:
    for dev in DEVS:
        for mode in MODES:
            phone = dev == 'phone'
            run = Run(p, viewport={'width': 390, 'height': 844} if phone else {'width': 1440, 'height': 900}, mobile=phone)
            run.page.emulate_media(color_scheme=mode)
            pg = run.open()
            run.wait_history()
            pg.wait_for_timeout(600)
            for t in TABS:
                pg.evaluate(f"switchTab('{t}')"); pg.wait_for_timeout(450)
                pg.evaluate("window.scrollTo(0, 0)")
                pg.screenshot(path=f'{OUT}/{dev}_{mode}_{t}.png', full_page=not phone)
            pg.evaluate("switchTab('board')"); pg.wait_for_timeout(300)
            pg.evaluate("openBrainConsole()"); pg.wait_for_timeout(700)
            pg.screenshot(path=f'{OUT}/{dev}_{mode}_brain.png')
            pg.evaluate("closeBrainConsole()"); pg.wait_for_timeout(200)
            if phone:
                pg.evaluate("toggleMobileSlip()"); pg.wait_for_timeout(500)
                pg.screenshot(path=f'{OUT}/{dev}_{mode}_slip.png')
            info = pg.evaluate("[document.documentElement.dataset.theme, document.documentElement.dataset.appearance, document.documentElement.scrollWidth]")
            print(dev, mode, info, 'errors:', run.errors[:5])
            run.close()
print('shots in', OUT)
