"""Pictures of chosen screens: python3 look.py name 'js to run' [...]"""
import sys; from env import *
out = pathlib.Path('/tmp/shots/n'); 
def run(steps, size=(390, 844), dark=False, touch=True, live=None, when='2026-12-25T02:33:00Z', full=False):
    with sync_playwright() as p:
        s, base = serve(); net = Net(); net.live = live or net.live; pg = open_page(p, base, net, size, dark, touch, when=when); pg.wait_for_selector('.play, .empty', timeout=15000); pg.wait_for_timeout(300)
        for name, js in steps: r = pg.evaluate(js); pg.wait_for_timeout(450); pg.screenshot(path=str(out / f'{name}.png'), full_page=full); print(name, r if r is not None else '')
        print('errors', pg.errors, 'unknown', net.unknown[:3])
def strip(names, dst, w=480):
    from PIL import Image
    ims = [Image.open(out / f'{n}.png').convert('RGB') for n in names]; ims = [i.resize((w, int(i.height * w / i.width))) for i in ims]; W = sum(i.width for i in ims) + 12 * (len(ims) - 1); H = max(i.height for i in ims); o = Image.new('RGB', (W, H), (120, 120, 120)); x = 0
    for i in ims: o.paste(i, (x, 0)); x += i.width + 12
    o.save(out / dst, quality=88)
