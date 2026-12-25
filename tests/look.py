"""Pictures of chosen screens: from look import run, strip"""
import sys; from env import *
out = pathlib.Path(os.environ.get('SHOTS', '/tmp/shots/t')); out.mkdir(exist_ok=True, parents=True)
def run(steps, size=(390, 844), dark=False, touch=True, live=None, when=WHEN, full=False, net=None, prep=None):
    with sync_playwright() as p:
        s, base = serve(); net = net or Net(); net.live = live or net.live; pg = open_page(p, base, net, size, dark, touch, when=when, prep=prep); pg.wait_for_selector('.play, .empty, .row', timeout=15000); pg.wait_for_timeout(300)
        for name, js in steps: r = pg.evaluate(js); pg.wait_for_timeout(450); pg.screenshot(path=str(out / f'{name}.png'), full_page=full); print(name, r if r is not None else '')
        print('errors', pg.errors, 'unknown', net.unknown[:3])
def strip(names, dst, w=480, src=None):
    from PIL import Image
    d = pathlib.Path(src) if src else out; ims = [Image.open(d / f'{n}.png').convert('RGB') for n in names]; ims = [i.resize((w, int(i.height * w / i.width))) for i in ims]; W = sum(i.width for i in ims) + 12 * (len(ims) - 1); H = max(i.height for i in ims); o = Image.new('RGB', (W, H), (120, 120, 120)); x = 0
    for i in ims: o.paste(i, (x, 0)); x += i.width + 12
    o.save(out / dst, quality=88)
if __name__ == '__main__': strip(sys.argv[2:], sys.argv[1])
