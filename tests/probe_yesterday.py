# Recreates "yesterday's results never showed up" on the test data.
#   offday-returning : history already filled; the next morning has NO games (like Dec 9, 2026). Yesterday = Dec 4.
#   offday-fresh     : brand-new device / web address (empty storage) on a day with no games. Yesterday = Dec 4.
#   gameday-fresh    : brand-new device / web address on a game day: the whole season replays. Yesterday = Dec 6.
#   flaky            : like gameday-fresh, but three early-season days fail to download.
#   rollover         : the site is left open overnight; just after midnight the day that ended should be added.
# Usage: python3 tests/probe_yesterday.py <scenario> [page.html]
import os, sys, time, json
HERE = os.path.dirname(os.path.abspath(__file__))
_src = open(os.path.join(HERE, 'e2e.py')).read().split('with sync_playwright() as p:')[0]
__file__ = os.path.join(HERE, 'e2e.py')
exec(_src)
if len(sys.argv) > 2: PAGE = 'file://' + os.path.abspath(sys.argv[2])
MODE = sys.argv[1] if len(sys.argv) > 1 else 'offday-returning'
GAMEDAY, OFFDAY = '2026-12-07T19:00:00Z', '2026-12-05T16:30:00Z'   # test data: Dec 7 has a real slate; Dec 5 has no games
FAIL_DAYS = {'20261023', '20261024', '20261026'} if MODE == 'flaky' else set()
FAIL_SB = set()   # scoreboard days that fail to download (used to keep "yesterday" unrecorded on day 1)

def h2(route):
    u = route.request.url
    if FAIL_SB and u.split('?')[0].endswith('/scoreboard') and parse_qs(urlparse(u).query).get('dates', [''])[0] in FAIL_SB:
        return route.fulfill(status=503, body='{}', headers={'access-control-allow-origin': '*'})
    if FAIL_DAYS and '/summary' in u:
        ev = parse_qs(urlparse(u).query).get('event', [''])[0]
        if ev in PAST_EVENTS and PAST_EVENTS[ev][0] in FAIL_DAYS:
            return route.fulfill(status=503, body='{}', headers={'access-control-allow-origin': '*'})
    return handler(route)

def snap(page, day):
    return page.evaluate("""(day) => { const S = __ironclad; const pm = S.state.histMeta.processed;
      return { running: S.histState.running, done: Object.keys(pm).sort(), pending: S.datesToRebuild().length,
               n: S.state.autoTracked.filter(r => r.date === day).length, prov: !!(pm[day] && pm[day].prov), meta: pm[day] || null,
               status: (document.getElementById('ph-status') || {}).textContent || '' }; }""", day)

def watch(page, t0, limit, label, day):
    seen, st = None, None
    while time.time() - t0 < limit:
        st = snap(page, day)
        if seen is None and st['n'] > 0: seen = round(time.time() - t0, 1)
        if seen is not None and not st['running'] and st['pending'] == 0: break
        time.sleep(1)
    print(f'[{label}] yesterday ({day}) picks visible after: {seen} s' if seen is not None else f'[{label}] yesterday ({day}) picks NOT visible after {round(time.time() - t0)} s')
    print(f'[{label}] finished: running={st["running"]} days-still-to-fill={st["pending"]} days-recorded={len(st["done"])} yesterday-meta={json.dumps(st["meta"])}')
    print(f'[{label}] status line: {st["status"][:170]}')
    return seen, st

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--allow-file-access-from-files'])
    ctx = b.new_context(viewport={'width': 1400, 'height': 900}, timezone_id='America/Los_Angeles')
    ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith('file://') else h2(route))
    page = ctx.new_page(); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    if MODE == 'offday-returning':
        # Day 1: a normal game day — the season fills in.
        # Day 1: a normal game day — the season fills in (Dec 4 can't be downloaded yet, so it stays "not added").
        FAIL_SB.add('20261204')
        page.clock.set_fixed_time(GAMEDAY)
        page.goto(PAGE)
        page.wait_for_function("__ironclad.state.histMeta.processed['20261206'] && !__ironclad.histState.running", timeout=420000)
        page.wait_for_timeout(1500)
        print('day 1 done: days recorded =', len(page.evaluate("Object.keys(__ironclad.state.histMeta.processed)")), '| Dec 4 recorded?', page.evaluate("!!__ironclad.state.histMeta.processed['20261204']"))
        FAIL_SB.clear()
        # Day 2: next morning, a day with no NBA games.
        page.clock.set_fixed_time(OFFDAY)
        t0 = time.time(); page.reload()
        watch(page, t0, 150, 'next morning, no games today', '20261204')
    elif MODE == 'rollover':
        page.clock.set_fixed_time('2026-12-05T07:50:00Z')          # 11:50 PM Pacific on Dec 4 (its games are final)
        page.goto(PAGE)
        page.wait_for_function("__ironclad.state.histMeta.processed['20261203'] && !__ironclad.histState.running", timeout=420000)
        page.wait_for_timeout(1500)
        print('before midnight: Dec 4 recorded?', page.evaluate("!!__ironclad.state.histMeta.processed['20261204']"))
        page.clock.set_fixed_time('2026-12-05T08:01:00Z')          # 12:01 AM Pacific, Dec 5
        t0 = time.time()
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")   # same check the once-a-minute timer runs
        watch(page, t0, 120, 'just after midnight', '20261204')
    elif MODE == 'offday-fresh':
        page.clock.set_fixed_time(OFFDAY)
        t0 = time.time(); page.goto(PAGE)
        watch(page, t0, 420, MODE, '20261204')
    else:
        page.clock.set_fixed_time(GAMEDAY)
        t0 = time.time(); page.goto(PAGE)
        watch(page, t0, 420, MODE, '20261206')
    print('page errors:', errs[:3])
    b.close()
