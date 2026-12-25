import copy, runpy, sys
from env import *
src = open(ROOT / 'tests/site_test.py').read().split("with sync_playwright() as p:")[0]; exec(compile(src, 'helpers', 'exec'))
out = pathlib.Path('/tmp/shots')
with sync_playwright() as p:
    s, base = serve(); b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox']); net = Net(); pg = open_page(p, base, net, (390, 844), False, True, browser=b); ready(pg)
    pg.evaluate("""(() => { const { S, set } = window.__ic, sl = S.slate, L = (n, s, k, pr) => { const p = sl.plays.find(p => p.s === s && sl.players.get(p.pid).pl.n === n), w = sl.players.get(p.pid); return { id: `${p.gid}|${p.pid}|${s}|${k}`, gid: p.gid, pid: p.pid, s, k, p: pr, src: 'kal', max: 58, n, t: w.team, o: w.opp, num: w.pl.num, start: w.game.start, day: sl.day, v: null, hit: null }; }; S.user.slips = [{ id: 'a', at: '2026-12-24T23:20:00Z', name: 'Daily ladder', stake: 10, pay: 1.95, p: .53, legs: [L('Derrick White', 'PTS', 10, .81), L('Jayson Tatum', 'PTS', 20, .85), L('Nikola Jokic', 'P+R', 25, .87)], hit: null, done: false }]; set({}); })()""")
    q = {'MIA@BOS': dict(state='in', period=3, clock=372, score=(71, 63), detail='6:12 - 3rd'), 'SAS@NYK': dict(state='post', period=4, clock=0, score=(101, 99), detail='Final', done=True)}; net.boards['20261225'] = board(q); net.summaries[G['MIA@BOS']['id']] = summary('MIA@BOS', {'Derrick White': (22, 17, 2, 4, 3), 'Jayson Tatum': (24, 13, 7, 3), 'Payton Pritchard': (18, 6, 1, 2), 'Giannis Antetokounmpo': (25, 31, 11, 3), 'Norman Powell': (24, 9, 1, 2)}, **q['MIA@BOS']); net.live = copy.deepcopy(LIVE); net.live['at'] = '2026-12-25T21:00:00Z'; [g.update(lock=1) for g in net.live['games'] if g['start'] < '2026-12-25T20']
    pg.clock.set_fixed_time('2026-12-25T21:03:00Z'); TAB(pg, 'Slips'); pg.evaluate("window.__ic.refresh(true)"); pg.wait_for_timeout(500); pg.evaluate("window.__ic.pollScores(true)"); pg.wait_for_timeout(700); pg.evaluate("window.scrollTo(0, 230)"); pg.wait_for_timeout(200); pg.screenshot(path=str(out / 'live_slips.png')); TAB(pg, 'Tonight'); pg.wait_for_timeout(300); pg.screenshot(path=str(out / 'live_tonight.png'))
    for look in ['courtside', 'terminal', 'night']:
        for mode in ['light', 'dark']:
            c = open_page(p, base, Net(), (780, 620), mode == 'dark', False, browser=b, prep=f"localStorage.setItem('ironclad.v4.look', JSON.stringify(['auto', '{look}'])); localStorage.setItem('ironclad.v4.user', JSON.stringify({{ v: 1, savedAt: 1, slips: [], reads: [], checks: [], draft: [], set: {{ mode: 'auto', look: '{look}' }}, imported: true }}))"); ready(c); c.screenshot(path=str(out / f'look_{look}_{mode}.png')); c.context.close()
    b.close()
from PIL import Image
ims = [Image.open(out / f'look_{l}_{m}.png') for l in ['courtside', 'terminal', 'night'] for m in ['light', 'dark']]; W, H = ims[0].size; sheet = Image.new('RGB', (2 * W, 3 * H)); [sheet.paste(im, ((i % 2) * W, (i // 2) * H)) for i, im in enumerate(ims)]; sheet.save(out / 'looks.png')
