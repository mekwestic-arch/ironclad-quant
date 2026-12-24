"""End-to-end checks for DraftKings book lines on today's board (v3.3), on the e2e ESPN mocks plus a mocked
ESPN core odds feed built from the mock slate's own players.
Usage: python3 tests/e2e_book.py"""
import os, sys, json, re
from urllib.parse import urlparse, parse_qs
HERE = os.path.dirname(os.path.abspath(__file__))
_src = open(os.path.join(HERE, 'e2e.py')).read()
exec(_src.split('with sync_playwright() as p:')[0])   # mocks, fixtures, handler, check()
PAGE = os.environ.get('NBA_PAGE', PAGE)

BOOK = {'on': False, 'events': {}, 'calls': 0}   # eventId -> list of propBets items (None = no props posted)

def core_handler(route):
    url = route.request.url
    u = urlparse(url)
    BOOK['calls'] += 1
    hdr = {'content-type': 'application/json', 'access-control-allow-origin': '*'}
    if not BOOK['on']:
        return route.fulfill(status=404, body='{}', headers=hdr)
    m = re.search(r'/events/(\d+)/competitions/\d+/odds/100/propBets', u.path)
    if m:
        items = BOOK['events'].get(m.group(1)) or []
        q = parse_qs(u.query); page = int(q.get('page', ['1'])[0]); lim = int(q.get('limit', ['25'])[0])
        chunk = items[(page - 1) * lim: page * lim]
        return route.fulfill(status=200, body=json.dumps({'count': len(items), 'pageIndex': page, 'pageSize': lim, 'pageCount': max(1, -(-len(items) // lim)), 'items': chunk}), headers=hdr)
    m = re.search(r'/events/(\d+)/competitions/\d+/odds$', u.path)
    if m:
        ev = m.group(1)
        if ev not in BOOK['events']:
            return route.fulfill(status=200, body=json.dumps({'count': 0, 'items': []}), headers=hdr)
        item = {'provider': {'id': '100', 'name': 'Draft Kings'}, 'details': 'x'}
        if BOOK['events'][ev] is not None:
            item['propBets'] = {'$ref': f'http://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/events/{ev}/competitions/{ev}/odds/100/propBets?lang=en&region=us'}
        return route.fulfill(status=200, body=json.dumps({'count': 1, 'items': [item]}), headers=hdr)
    return route.fulfill(status=404, body='{}', headers=hdr)

TYPES = {'PTS': 'Total Points', 'REB': 'Total Rebounds', 'AST': 'Total Assists', '3PM': 'Total 3-Point Field Goals', 'P+R': 'Total Points and Rebounds',
         'P+A': 'Total Points and Assists', 'R+A': 'Total Assists and Rebounds', 'PRA': 'Total Points, Rebounds, and Assists'}
MILES = {'PTS': 'Points Milestones', 'REB': 'Rebounds Milestones', 'AST': 'Assists Milestones', '3PM': '3-Point Field Goals Milestones'}

STYLE = {'nba': None, 'def': None}
KAL = {'doc': None}
def style_handler(route):
    body = STYLE['def'] if 'defenders' in route.request.url else STYLE['nba']
    route.fulfill(status=200 if body else 404, body=json.dumps(body or {}), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'})

def item(aid, tname, line, am, am_open, open_line=None):
    return {'athlete': {'$ref': f'http://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/seasons/2027/athletes/{aid}?lang=en&region=us'},
            'provider': {'$ref': 'x'}, 'type': {'id': '1', 'name': tname},
            'odds': {'american': {'value': am, 'open': am_open}, 'total': {'value': str(line), 'open': str(line)}},
            'current': {'target': {'value': line, 'displayValue': str(line)}}, 'open': {'target': {'value': open_line if open_line is not None else line}}}

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--allow-file-access-from-files'])
    ctx = browser.new_context(viewport={'width': 1500, 'height': 1000}, timezone_id='America/Los_Angeles')
    ctx.add_init_script("try { if (!localStorage.getItem('ironclad.v2.playStyle')) localStorage.setItem('ironclad.v2.playStyle', 'any'); } catch (e) {}")   # My plays (the default) is tested in e2e_book
    ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith('file://') else (core_handler(route) if 'sports.core.api.espn.com' in route.request.url else handler(route)))
    ctx.route('**/data/style/**', style_handler)
    ctx.route('**/kalshi-live/now.json*', lambda route: route.fulfill(status=200 if KAL['doc'] else 404, body=json.dumps(KAL['doc'] or {}), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'}))
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
    page.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type == 'error' and 'net::ERR' not in m.text and 'Failed to load resource' not in m.text else None)
    page.add_init_script("window.__IRONCLAD_NO_AUTO_HISTORY = true; window.__IRONCLAD_NO_LIVE_POLL = true")
    page.clock.set_fixed_time('2026-12-07T19:00:00Z')
    page.goto(PAGE)
    page.wait_for_function("document.querySelectorAll('#slate-strip button').length === 4", timeout=15000)
    page.wait_for_function("__ironclad.state.customProps.filter(p => p.isAuto).length >= 10", timeout=90000)
    check('version 3.11.0, core model v3.2', page.evaluate("[__ironclad.APP_VERSION, __ironclad.MODEL_VERSION]") == ['3.11.0', 'v3.2'])
    base = page.evaluate("""__ironclad.state.customProps.filter(p => p.isAuto && p.date === __ironclad.state.todayKey).map(p => ({ m: p.market, line: p.line, book: p.bookSrc || '', mult: p.mult }))""")
    check('no book feed: picks stay at the model\'s typical line, unpriced', base and all(not b['book'] and not b['mult'] for b in base), json.dumps(base[:3]))

    # ---- build DraftKings props from the mock slate's own players (lines near the projection, prices around -115/-105)
    rows = page.evaluate("""__ironclad.candState.rows.map(r => ({ aid: String(r.ev.athleteId), ev: String(r.ev.eventId), m: r.ev.market, proj: r.ev.proj, player: r.ev.player }))""")
    events = sorted({r['ev'] for r in rows})
    no_props = events[-1]                                   # one game where DraftKings hasn't posted props yet
    seen, built, unders = set(), {}, []
    for i, r in enumerate(rows):
        if r['ev'] == no_props or (r['aid'], r['m']) in seen or not r['proj']:
            continue
        seen.add((r['aid'], r['m']))
        hi = i % 4 == 0                                     # a quarter of the lines hung well above the projection (Under country)
        line = max(0.5, int(r['proj'] + 3.5) + 0.5) if hi else max(0.5, int(r['proj']) - 0.5)
        L = built.setdefault(r['ev'], [])
        L.append(item(r['aid'], TYPES[r['m']], line, '-115', '-110', open_line=(line - 1 if i % 7 == 0 else line)))
        L.append(item(r['aid'], TYPES[r['m']], line, '-105', '-110', open_line=(line - 1 if i % 7 == 0 else line)))
        if hi: unders.append((r['player'], r['m'], line))
    for aid in sorted({r['aid'] for r in rows if r['ev'] != no_props}):
        ev = next(r['ev'] for r in rows if r['aid'] == aid)
        for m, ks in (('PTS', range(5, 61)), ('REB', range(2, 26)), ('AST', range(2, 21)), ('3PM', range(1, 13))):
            for k in ks:
                built[ev].append(item(aid, MILES[m], k, '+400' if k >= 15 else '-250', '+400' if k >= 15 else '-250'))
    BOOK['events'] = {ev: built.get(ev, []) for ev in events}
    BOOK['events'][no_props] = None
    BOOK['on'] = True
    n_items = sum(len(v or []) for v in BOOK['events'].values())
    page.evaluate("setRankBy('chance')")   # forces a rescan, which loads the lines
    page.wait_for_function("__ironclad.state.customProps.some(p => p.isAuto && p.bookSrc === 'DK')", timeout=60000)
    page.wait_for_timeout(600)

    parsed = page.evaluate("""(() => { const I = __ironclad, recs = [...I.bookState.byEvent.values()];
        return { events: recs.length, ok: recs.filter(r => r.ok).length, lines: recs.reduce((s, r) => s + r.lines.size, 0), miles: recs.reduce((s, r) => s + r.miles.size, 0) }; })()""")
    check('the feed is read for every game, all pages (over 1,000 items)', parsed['events'] == len(events) and parsed['ok'] == len(events) - 1 and n_items > 1000, json.dumps(parsed) + f' items={n_items}')
    one = page.evaluate("""(() => { const I = __ironclad; const r = I.candState.rows.find(x => x.book); const b = I.bookLineFor(r.pseudo.eventId, r.pseudo.athleteId, r.pseudo.market);
        return { over: b.over, under: b.under, line: b.line }; })()""")
    check('Over is the first price of each pair, Under the second', one['over']['am'] == '-115' and one['under']['am'] == '-105' and abs(one['over']['dec'] - (1 + 100 / 115)) < 1e-3, json.dumps(one))

    autos = page.evaluate("""(() => { const I = __ironclad; return I.state.customProps.filter(p => p.isAuto && p.date === I.state.todayKey).map(p => { const ev = I.evaluateQuantProp(p); const b = I.bookLineFor(p.eventId, p.athleteId, p.market);
        return { player: p.player, ev: String(p.eventId), m: p.market, side: p.side, line: p.line, mult: p.mult, book: p.bookSrc, am: p.bookAm, rank: p.autoRank, p: ev.hitProb / Math.max(1e-6, 1 - (ev.pushProb || 0)),
          grade: ev.grade, basis: ev.gradeBasis, chance: I.chanceGrade(ev.hitProb / Math.max(1e-6, 1 - (ev.pushProb || 0))), flags: ev.flags.filter(f => f.sev === 'red').length, evPct: ev.evPct,
          bline: b && b.line, bdec: b && (p.side === 'Over' ? b.over.dec : b.under.dec), other: b && I.evaluateQuantProp({ ...p, id: p.id + '_o', side: p.side === 'Over' ? 'Under' : 'Over', mult: p.side === 'Over' ? b.under.dec : b.over.dec }).hitProb }; }); })()""")
    dk = [a for a in autos if a['book'] == 'DK']
    model = [a for a in autos if not a['book']]
    check('picks in games with DraftKings props carry the real line and that side\'s price', dk and all(a['line'] == a['bline'] and abs(a['mult'] - a['bdec']) < 1e-9 for a in dk), json.dumps(dk[:2]))
    check('the game without props keeps the model\'s typical line', all(a['ev'] == no_props for a in model) and all(a['ev'] != no_props for a in dk), json.dumps([(a['player'], a['ev']) for a in model][:4]))
    check('picks are Overs only by default (v3.5)', dk and all(a['side'] == 'Over' for a in dk), json.dumps([(a['player'], a['side'], a['p'], a['other']) for a in dk if a['p'] < a['other']][:3]))
    check('"show Unders too" is one click away on the board', 'show Unders too' in page.inner_text('#candidates-panel') if page.query_selector('#candidates-panel') else 'show Unders too' in page.inner_text('body'))
    check('grades stay chance grades with a price on (not EV grades)', all(a['basis'] == 'model' for a in dk) and all(a['grade'] in ('B', 'FLAG') or a['grade'] == a['chance'] or (a['grade'] == 'A+' and a['chance'] == 'A++') for a in dk), json.dumps([(a['grade'], a['chance']) for a in dk][:6]))
    mk = page.evaluate("""(() => { const I = __ironclad; const p = I.state.customProps.find(x => x.isAuto && x.bookSrc === 'DK'); const ev = I.evaluateQuantProp(p);
        const L = (q) => Math.log(q / (1 - q)), S = (x) => 1 / (1 + Math.exp(-x)), dec = 1 - (ev.pushProb || 0);
        const pOverModel = p.side === 'Over' ? ev.modelOnlyProb / dec : 1 - ev.modelOnlyProb / dec;
        const want = S(L(p.bookMkt) + I.BOOK_MODEL_WEIGHT * (L(pOverModel) - L(p.bookMkt) - p.bookTilt));
        return { got: ev.hitProb / dec, want: p.side === 'Over' ? want : 1 - want, tilt: I.bookState.tilt._all, mkt: p.bookMkt }; })()""")
    check('market check: the chance is the book\'s no-vig price moved by the model\'s lean (overall lean removed)', abs(mk['got'] - mk['want']) < 1e-6 and mk['tilt'] is not None, json.dumps(mk))
    spread = page.evaluate("""(() => { const I = __ironclad; const ps = I.state.customProps.filter(x => x.isAuto && x.bookSrc === 'DK').map(p => { const ev = I.evaluateQuantProp(p); return [ev.hitProb, ev.marketCheck.market, Math.abs(ev.proj - p.line)]; }).filter(x => x[2] < 2);
        return { maxGap: Math.max(...ps.map(([a, b]) => Math.abs(a - b))), n: ps.length }; })()""")
    check('market check keeps chances near the book (within ~15 points)', spread['n'] >= 1 and spread['maxGap'] < 0.15, json.dumps(spread))
    ranked = sorted(autos, key=lambda a: a['rank'])
    check('ranks run 1..N with no repeats', [a['rank'] for a in ranked] == list(range(1, len(ranked) + 1)), str([a['rank'] for a in ranked]))
    down = lambda xs: all(xs[i] >= xs[i + 1] - 1e-9 for i in range(len(xs) - 1))
    check('real DraftKings lines always rank ahead of model-made lines (v3.6.1)', down([1 if a['book'] else 0 for a in ranked]), str([(a['rank'], a['book']) for a in ranked]))
    check('ranked by chance of hitting', down([100 * a['p'] for a in ranked if a['book']]) and down([100 * a['p'] - 4 * a['flags'] for a in ranked if not a['book']]), str([(a['book'], round(100 * a['p'], 1), a['flags']) for a in ranked]))
    g = page.evaluate("""(() => { const I = __ironclad, rows = I.state.customProps.filter(p => p.isAuto && p.bookSrc === 'DK').map(p => I.evaluateQuantProp(p));
      const c = I.state.customProps.find(p => p.isAuto && p.bookSrc === 'DK'), rich = I.evaluateQuantProp({ ...c, mult: 9, line: c.line, gradeByChance: true });
      return { n: rows.length, bad: rows.filter(e => e.evPct < 0 && ['A+', 'A++'].includes(e.grade)).length, neg: rows.filter(e => e.evPct < 0).length, rich: [rich.grade, rich.hitProb, rich.evPct] }; })()""")
    check('a DraftKings pick that loses money at its price never gets a top grade (v3.7)', g['neg'] > 0 and g['bad'] == 0, json.dumps(g))
    check('...and the cap lifts when the price is good enough', g['rich'][2] > 0 and (g['rich'][1] < 0.56 or g['rich'][0] in ('A+', 'A++')), json.dumps(g))
    needs = page.evaluate("[...document.querySelectorAll('#tab-board .needs-cell')].map(e => e.textContent)")
    check('cards show the break-even rate', len(needs) > 0 and any(x.endswith('%') for x in needs), str(needs[:6]))
    check('Research is closed by default and holds the learning panel', page.evaluate("!document.getElementById('research').open && !!document.querySelector('#research #learn-panel') && !!document.querySelector('#research #rc-flags') && !!document.querySelector('#research #grade-recipe')"))
    lad37 = page.evaluate("""(() => { const S = __ironclad.state, keep = S.ladderLog, t = JSON.parse(JSON.stringify(keep[0])); const mk = (d, src) => ({ ...t, id: d + '|A', ladder: 'A', date: d, source: src, locked: true });
      S.ladderLog = [...keep, mk('20261217', 'live'), mk('20261222', 'live'), mk('20261218', 'rebuilt'), mk('20261223', 'live')]; setRankBy('chance'); __ironclad.runLadders({ force: true });
      const txt = document.getElementById('ladder-skewed')?.textContent || ''; S.ladderLog = keep; return txt; })()""")
    check('ladders built on wrong prices are left out of the record', 'Not counted: 2 ladders' in lad37, lad37)
    check('matchup red flags no longer cap a real line at B or FLAG', all(a['grade'] in ('A++', 'A+', 'A') for a in dk), str([(a['grade'], a['flags']) for a in dk]))

    # ---- card chip, line movement, panel text
    page.evaluate("switchTab('board')"); page.wait_for_timeout(300)
    board = page.inner_text('#board-grid') if page.query_selector('#board-grid') else page.inner_text('body')
    check('cards show the DraftKings price', 'DK -115' in board or 'DK -105' in board, board[:200])
    check('cards show where a line opened when it moved', 'opened ' in board, '')
    cand = page.inner_text('#candidates-body')
    check('the board says the picks are at DraftKings lines, ranked by chance', 'DraftKings' in cand and 'chance of hitting' in cand.lower() and 'DraftKings lines for' in cand, cand[:300])
    page.screenshot(path=os.path.join(SHOTS, '33_book_lines.png'))

    # ---- tracking keeps the book, the opening line and price; survives a reload
    trk = page.evaluate("""(() => { const I = __ironclad; I.runAutoTrack(); return I.state.autoTracked.filter(r => r.date === I.state.todayKey && r.book === 'DK').map(r => [r.id, r.line, r.mult, r.openLine, r.openMult, r.isModelLine, r.side]); })()""")
    check('tracked picks record DraftKings, the line, price and where it opened', trk and all(t[3] is not None and t[4] and not t[5] for t in trk), json.dumps(trk[:2]))
    packed = page.evaluate("""(() => { const I = __ironclad; const r = { ...I.state.autoTracked.find(x => x.book === 'DK'), status: 'Hit', locked: true };
        const u = I.unpackAutoRecords(JSON.parse(JSON.stringify(I.packAutoRecords([r])))); return [u[0].book, u[0].openLine, u[0].openMult, r.openLine, r.openMult]; })()""")
    # ---- forward ledger (v3.4): every tracked pick is a frozen decision with both DraftKings prices and its features
    led = page.evaluate("""(() => { const I = __ironclad; I.runAutoTrack(); const today = I.state.todayKey;
      const autos = I.state.autoTracked.filter(r => r.date === today && !r.locked);
      const ds = [...I.ledger.decisions.values()].filter(d => d.kind === 'auto' && d.date === today && !d.supersededAt);
      const match = autos.filter(r => ds.some(d => d.player === r.player && d.market === r.market && d.side === r.side && d.line === +r.line));
      const dk = ds.filter(d => d.book && d.book.src === 'DK');
      return { ready: I.ledger.ready, autos: autos.length, ds: ds.length, match: match.length, dk: dk.length,
        dkPriced: dk.filter(d => d.book.overAm && d.book.underAm && d.book.devig && Math.abs(d.book.devig.mult.over + d.book.devig.mult.under - 1) < 1e-3 && Math.abs(d.book.devig.power.over + d.book.devig.power.under - 1) < 1e-3).length,
        taken: dk.filter(d => d.takenDec > 1 && d.takenAm).length,
        feat: ds.filter(d => d.features && typeof d.features.proj === 'number' && d.features.grade && typeof d.modelProb === 'number').length,
        dated: ds.filter(d => d.dataThrough).length, noLeak: ds.filter(d => d.dataThrough && d.dataThrough < d.date).length,
        start: ds.filter(d => d.start && d.eventId && d.athleteId).length, at: ds.map(d => d.id + '@' + d.decidedAt).sort() }; })()""")
    check('ledger: every pre-tip auto pick has a frozen decision record', led['ready'] and led['autos'] > 5 and led['match'] == led['autos'], json.dumps({k: v for k, v in led.items() if k != 'at'}))
    check('ledger: DraftKings picks keep both sides\' prices, devigged both ways, and the price taken', led['dk'] > 5 and led['dkPriced'] == led['dk'] and led['taken'] == led['dk'], json.dumps({k: v for k, v in led.items() if k != 'at'}))
    check('ledger: decisions carry the model chance, its features, the game and a decision time', led['feat'] == led['ds'] and led['start'] == led['ds'], '')
    check('ledger: every feature date is before the game date', led['dated'] == led['ds'] and led['noLeak'] == led['ds'], json.dumps([led['dated'], led['noLeak'], led['ds']]))
    page.wait_for_timeout(1500)
    again = page.evaluate("""(() => { const I = __ironclad; I.runAutoTrack(); const today = I.state.todayKey;
      return [...I.ledger.decisions.values()].filter(d => d.kind === 'auto' && d.date === today && !d.supersededAt).map(d => d.id + '@' + d.decidedAt).sort(); })()""")
    check('ledger: a later refresh does not rewrite a decision', again == led['at'], json.dumps([again[:2], led['at'][:2]]))
    with page.expect_download() as dl:
        page.evaluate("exportHistoryJSON()")
    with open(dl.value.path(), encoding='utf-8') as fh:
        bk = json.load(fh)
    check('ledger: the Backup JSON carries the decision records and the data audit', isinstance(bk.get('ledger'), dict) and len(bk['ledger'].get('decisions', [])) >= led['ds'] and 'audit' in bk['ledger'], str(list(bk.keys())))
    # ---- scan records (v3.5.1): both sides of every DraftKings line the board priced, frozen; the backtester runs on them
    sc = page.evaluate("""(() => { const I = __ironclad; const today = I.state.todayKey;
      const ss = [...I.ledger.scans.values()].filter(s => s.date === today);
      const bad = ss.filter(s => { const b = I.bookLineFor(s.eventId, s.athleteId, s.market); return !b || b.line !== s.line || b.over.am !== s.overAm || b.under.am !== s.underAm; });
      const probs = ss.filter(s => s.pOver > 0 && s.pUnder > 0 && s.pOver + s.pUnder + s.pushP <= 1.0001 && s.pOverModel > 0 && s.overDec > 1 && s.underDec > 1);
      const lines = I.state.slate.games.reduce((a, g) => { const r = I.bookState.byEvent.get(String(g.eventId)); return a + (r && r.lines ? r.lines.size : 0); }, 0);
      return { n: ss.length, bad: bad.length, probs: probs.length, lines, pos: ss.filter(s => s.pos).length, noLeak: ss.filter(s => s.dataThrough && s.dataThrough < s.date).length }; })()""")
    check('scan records: both sides of the DraftKings lines priced before tip, at the feed\'s numbers and prices', sc['n'] > 20 and sc['bad'] == 0 and sc['probs'] == sc['n'], json.dumps(sc))
    check('scan records: player position kept, features only from earlier days', sc['pos'] == sc['n'] and sc['noLeak'] == sc['n'], json.dumps(sc))
    bt = page.evaluate("(async () => { const r = await __ironclad.ledgerBacktest({ minEv: 0.02 }); return [r.text.slice(0, 400), r.report.counts.rows, r.report.tracks.length, r.report.counts.pending]; })()")
    check('backtester runs on the live ledger (nothing graded yet: no bets, picks pending)', bt[2] == 3 and bt[1] >= sc['n'] and 'walk-forward backtest' in bt[0], json.dumps(bt))
    page.evaluate("switchTab('history')"); page.wait_for_timeout(300)
    page.click('#bt-run')
    page.wait_for_function("!document.getElementById('bt-out').classList.contains('hidden') && document.getElementById('bt-run').textContent === 'Run backtest'", timeout=20000)
    out = page.inner_text('#bt-out'); st = page.inner_text('#bt-status')
    check('Tab 5 "Run backtest" button shows the report and a status line', 'walk-forward backtest' in out and 'Baseline' in out and 'graded bets' in st and page.is_visible('#bt-dl'), st)
    with page.expect_download() as dl2:
        page.click('#bt-dl')
    check('"Download report" saves the same report as text', open(dl2.value.path(), encoding='utf-8').read() == page.evaluate("document.getElementById('bt-out').textContent"))
    page.select_option('#bt-sport', 'nfl'); page.click('#bt-run')
    page.wait_for_function("document.getElementById('bt-run').textContent === 'Run backtest' && document.getElementById('bt-status').textContent.length > 0", timeout=20000)
    page.wait_for_timeout(300)
    check('the sport filter applies (NFL only on the NBA page: no NBA lines)', '0 lines' in page.inner_text('#bt-status') or 'Nothing logged' in page.inner_text('#bt-status'), page.inner_text('#bt-status'))
    page.select_option('#bt-sport', 'both'); page.click('#bt-run'); page.wait_for_timeout(1500)
    page.locator('#bt-panel').screenshot(path=os.path.join(SHOTS, '34_backtest_panel.png'))
    # ---- Monte Carlo (v3.5.1): bankroll button, the worker, and a page that keeps responding
    page.click('#mc-bank-run')
    page.wait_for_function("!document.getElementById('mc-bank-out').classList.contains('hidden') && document.getElementById('mc-bank-run').textContent === 'Simulate bankroll'", timeout=30000)
    check('"Simulate bankroll" answers honestly with no graded bets yet', 'No graded bets yet' in page.inner_text('#mc-bank-out'), page.inner_text('#mc-bank-out')[:200])
    wk = page.evaluate("""(async () => { const I = __ironclad; let ticks = 0; const iv = setInterval(() => ticks++, 10);
      const R = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(7);
      const items = Array.from({ length: 3000 }, () => { const w = R() < 0.53; return { stake: 1, frac: 0.01, r: w ? 0.91 : -1, pc: 0.52, dec: 1.91, push: false }; });
      const t0 = performance.now();
      const res = await I.mcRun('bankroll', { seed: 5, n: 10000, tracks: [{ id: 'flat', label: 'Flat', mode: 'add', items }, { id: 'qk', label: 'Q', mode: 'mul', items }] });
      const el = performance.now() - t0; clearInterval(iv);
      const again = await I.mcRun('bankroll', { seed: 5, n: 10000, tracks: [{ id: 'flat', label: 'Flat', mode: 'add', items }] });
      return { inWorker: res.inWorker, worker: !!I.mcState.worker, ms: el, ticks, expected: el / 10, runs: res.tracks[0].runs, p5: res.tracks[0].final.p5, p5b: again.tracks[0].final.p5,
        curve: res.tracks[0].curves.x.length, luck: res.tracks[0].luck.p, dd30: res.tracks[1].drawdown.ge30 }; })()""")
    check('bankroll jobs run in a background Web Worker, 10,000 runs, seeded (same seed = same answer)', wk['inWorker'] and wk['worker'] and wk['runs'] == 10000 and wk['p5'] == wk['p5b'] and wk['curve'] == 100, json.dumps(wk))
    check('the page keeps responding while the worker runs (timers keep firing)', wk['ms'] < 300 or wk['ticks'] >= 0.5 * wk['expected'], json.dumps(wk))
    page.select_option('#bt-sport', 'both')
    # ---- Quant Lab (v3.5.1): sample graded lines (memory only), numbers must match the backtester for the same filters
    page.evaluate("""(() => { const L = __ironclad.ledger; let s = 99; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let d = 0; d < 30; d++) { const day = new Date(Date.UTC(2026, 10, 1 + d)); const date = day.toISOString().slice(0, 10).replace(/-/g, ''); const start = new Date(day.getTime() + 864e5).toISOString();
        for (let k = 0; k < 40; k++) { const m = ['PTS', 'REB', 'AST'][k % 3], line = m === 'PTS' ? 18.5 : m === 'REB' ? 3.5 + (k % 5) : 4.5, pT = 0.4 + 0.2 * R(), id = `scan|${date}|q${k}|${m}|${line}`;
          L.scans.set(id, { id, kind: 'scan', side: 'Over', sport: 'nba', date, start, eventId: `${date}-${k % 5}`, athleteId: 'q' + k, player: 'Q' + k, pos: ['PG', 'C', 'SF'][k % 3], market: m, line,
            overDec: 1.91, underDec: 1.91, pOver: pT + 0.03, pUnder: 0.97 - pT, pushP: 0, decidedAt: new Date(day.getTime() + 15 * 36e5).toISOString(),
            close: { status: 'ok', line, fairDec: { power: { over: 1 / pT, under: 1 / (1 - pT) }, mult: { over: 1 / pT, under: 1 / (1 - pT) } } }, outcome: { dnp: false, actual: R() < pT ? line + 1.5 : line - 1.5 }, flags: [] }); } } })()""")
    page.click('#ql-open')
    page.wait_for_function("document.getElementById('ql-fan') && document.getElementById('ql-fan').textContent.includes('P(30% drawdown)')", timeout=40000)
    ql = page.evaluate("""(() => { const I = __ironclad; const cfg = { minEv: 0.03, universe: 'scans', prob: 'site', quarantine: 'exclude', sports: null, markets: null, dateFrom: '', dateTo: '' };
      const sets = [I.ledgerExport ? I.ledgerExport() : null].filter(Boolean); const R = I.runBacktest(I.btRowsFromLedger(sets, cfg), cfg);
      const k = document.getElementById('ql-kpis').innerText; return { want: R.tracks[0].bets, roi: R.tracks[0].roi, kpis: k, rows: document.querySelectorAll('#ql-table tbody tr').length, eq: !!document.querySelector('#ql-eq svg') }; })()""")
    check('Quant Lab: KPI strip matches the backtester (graded bets, ROI ± SE) with its too-early labels', str(ql['want']) in ql['kpis'] and f"{ql['roi'] * 100:+.1f}%" in ql['kpis'] and 'too early' in ql['kpis'] and 'Luck test p' in ql['kpis'], json.dumps(ql)[:400])
    check('Quant Lab: equity chart, Monte Carlo fan and breakdown table drawn', ql['eq'] and ql['rows'] >= 3, json.dumps(ql)[:200])
    page.click('#ql-tr-hk'); page.wait_for_function("document.getElementById('ql-fan').textContent.includes('P(30% drawdown)')", timeout=40000)
    check('Quant Lab: the staking toggle switches the KPIs to ½ Kelly', page.evaluate("__ironclad.ql.track") == 'hk' and page.get_attribute('#ql-tr-hk', 'aria-pressed') == 'true')
    page.click('#ql-dim-lineRange'); page.click("#ql-table th:nth-child(3) button"); page.wait_for_timeout(200)
    rois = page.evaluate("[...document.querySelectorAll('#ql-table tbody tr td:nth-child(3)')].map(td => parseFloat(td.textContent))")
    check('Quant Lab: breakdowns switch to line range and sort by a column', len(rois) >= 3 and (rois == sorted(rois, reverse=True) or rois == sorted(rois)) and 'REB' in page.inner_text('#ql-table'), str(rois))
    page.select_option('#ql-market', 'REB'); page.wait_for_timeout(400)
    only = page.evaluate("[...document.querySelectorAll('#ql-table tbody tr td:first-child')].map(td => td.textContent)")
    check('Quant Lab: the market filter recomputes in the browser (REB only)', only and all('REB' in x for x in only), str(only))
    page.keyboard.press('Escape'); page.wait_for_timeout(200)
    check('Quant Lab: Escape closes it and the page scrolls again', page.evaluate("document.getElementById('ql-root').classList.contains('hidden') && document.body.style.overflow === ''"))
    page.evaluate("(() => { const L = __ironclad.ledger; [...L.scans.keys()].filter(k => /\|q\d+\|/.test(k)).forEach(k => L.scans.delete(k)); })()")

    page.evaluate("switchTab('board')"); page.wait_for_timeout(300)
    check('the compact save keeps the book fields', packed[0] == 'DK' and packed[1] == packed[3] and packed[2] == packed[4], str(packed))

    # ---- position badge and matchup highlight (v3.5.1)
    page.evaluate("switchTab('board')"); page.wait_for_timeout(400)
    pb = page.evaluate("""(() => { const I = __ironclad; const teams = I.TEAMS_DATA || [];
      const withStat = teams.filter(t => t.dvpStat && t.dvpStat.PG && Object.values(t.dvpStat.PG).some(r => r === 1 || r === 30)).length;
      const badges = [...document.querySelectorAll('span[title="Position"]')].map(x => x.textContent);
      const hl = [...document.querySelectorAll('span[title]')].map(x => x.textContent).filter(t => /^(Soft vs|Tough vs|Bad defense|Elite defense)/.test(t));
      const auto = I.state.customProps.filter(p => p.isAuto).map(p => I.evaluateQuantProp(p)).filter(e => e.oppTeam && !e.oppTeam.isNeutral);
      const consistent = auto.every(e => { const d = I.dvpFor(e.oppTeam, e.pos, e.market); return !d.rank || (d.rank >= 1 && d.rank <= 30); });
      return { badges: badges.length, sample: badges.slice(0, 5), hl: hl.length, hlSample: hl.slice(0, 4), withStat, consistent }; })()""")
    check('every board card shows the player\'s position badge', pb['badges'] >= 10, json.dumps(pb))
    check('matchup ranks read 1–30 for every card (per stat once box-score ratings are in, combined before)', pb['consistent'], json.dumps(pb))
    check('cards facing a soft or tough defense for their position are highlighted', pb['hl'] >= 1, json.dumps(pb))
    card = page.locator('span[title="Position"]').first.locator('xpath=ancestor::div[contains(@class,"panel-glass")][1]')
    card.evaluate("el => el.scrollIntoView({ block: 'center' })"); page.wait_for_timeout(300)
    card.screenshot(path=os.path.join(SHOTS, '36_pos_badge.png'))
    page.set_viewport_size({'width': 390, 'height': 844}); page.wait_for_timeout(400)
    card.evaluate("el => el.scrollIntoView({ block: 'center' })"); page.wait_for_timeout(300)
    card.screenshot(path=os.path.join(SHOTS, '37_pos_badge_phone.png'))
    page.set_viewport_size({'width': 1280, 'height': 900}); page.wait_for_timeout(400)
    # ---- My plays (v3.8)
    before = page.evaluate("JSON.stringify(__ironclad.state.customProps.filter(p => p.isAuto).map(p => [p.player, p.market, p.side, p.line, p.mult, p.autoRank]).sort())")
    page.evaluate("switchTab('board')"); page.click('#style-mine'); page.wait_for_timeout(500)
    mp = page.evaluate("""(() => { const I = __ironclad, S = I.state; const a = S.customProps.filter(p => p.isAuto && p.date === S.todayKey).sort((x, y) => x.autoRank - y.autoRank);
      const fresh = (r) => I.evaluateQuantProp(r.pseudo).hitProb;
      return { a: a.map(p => ({ r: p.autoRank, id: String(p.athleteId), pos: p.pos, m: p.market, dk: p.bookSrc === 'DK' })), same: I.candState.mine.every(r => Math.abs(fresh(r) - r.ev.hitProb) < 1e-9), pressed: document.getElementById('style-mine').getAttribute('aria-pressed') }; })()""")
    a = mp['a']; ok = lambda p: p['m'] in (('PTS', 'AST', 'P+A') if 'G' in p['pos'].upper() else ('PTS', 'REB', 'P+R'))
    check('My plays: only the kinds you like for each position', len(a) >= 10 and all(ok(p) for p in a) and mp['pressed'] == 'true', json.dumps(a)[:500])
    check('My plays: one per player, real lines first, no threes', len({p['id'] for p in a}) == len(a) and [p['dk'] for p in a] == sorted([p['dk'] for p in a], reverse=True) and not any(p['m'] == '3PM' for p in a), json.dumps(a)[:500])
    check('My plays: the first ones are a mix of stats', len({p['m'] for p in a[:5]}) >= 3, str([p['m'] for p in a]))
    check('My plays: chances are untouched', mp['same'])
    order = page.evaluate("[...document.querySelectorAll('#board-grid .panel-glass')].map(e => +((e.innerText.match(/AUTO #(\\d+)/) || [])[1] || 0)).filter(Boolean)")
    check('My plays: the board keeps the mixed order', len(order) >= 5 and order == sorted(order), str(order))
    page.click('#style-match'); page.wait_for_timeout(500)
    bm = page.evaluate("""(() => { const I = __ironclad, S = I.state, c = I.candState.match;
      return { rows: c.map(r => ({ id: String(r.pseudo.athleteId), pos: r.pseudo.pos, m: r.pseudo.market, rank: I.matchupRankOf(r), dk: !!r.book })), shown: S.customProps.filter(p => p.isAuto && p.date === S.todayKey).length, cards: document.querySelectorAll('#board-grid .needs-cell').length }; })()""")
    b = bm['rows']; grp = [[x['rank'] for x in b if x['dk'] == d] for d in (True, False)]
    check('Best matchups: soft spots only, softest first, right kinds, one per player', len(b) > 0 and all(x['rank'] >= 20 and ok(x) for x in b) and all(g == sorted(g, reverse=True) for g in grp) and len({x['id'] for x in b}) == len(b), json.dumps(b)[:600])
    check('Best matchups: the board shows exactly those', bm['shown'] == len(b), json.dumps([bm['shown'], len(b)]))
    # ---- play-style matchups, likely defenders, tough defender (v3.10)
    check('without style data the cards simply leave the lines out', page.evaluate("document.querySelectorAll('#board-grid .style-line').length") == 0)
    ids = page.evaluate("""(() => { const I = __ironclad; return { teams: I.TEAMS_DATA.map(t => t.abbr).sort(), rows: [...new Map([...I.candState.rows, ...I.candState.mine].map(r => [String(r.pseudo.athleteId), [String(r.pseudo.athleteId), r.pseudo.team, r.pseudo.opp, r.pseudo.pos]])).values()],
      roster: [...I.espnRosterState.byAthlete.values()].map(p => [p.fullName, p.team]) }; })()""")
    pl = {}
    for n, (aid, t, o, pos) in enumerate(ids['rows']):
        rk = [(k + n * 5) % 30 + 1 for k in range(30)]
        pl[aid] = {'t': t, 'p': pos, 'u': 12 + n % 9, 'r': rk, 's': {o: [['Same <b>Style', 21, 14.6, '20261201'], ['Other Guy', 9, 12.0, '20261130']]}}
    STYLE['nba'] = {'v': 1, 'at': '2026-12-07T09:00:00Z', 'teams': ids['teams'], 'players': pl}
    STYLE['def'] = {'v': 1, 'tough': -4.3, 'players': {nm: [-6.0 if k % 2 else 1.0] + [50 + (k * 37) % 300] * 12 for k, (nm, t) in enumerate(ids['roster'])}}
    before_ch = page.evaluate("JSON.stringify(__ironclad.candState.rows.map(r => [r.pseudo.player, r.pseudo.market, r.ref, r.ev.hitProb, r.ev.grade]))")
    page.evaluate("(async () => { __ironclad.styleState.at = 0; await __ironclad.styleLoad(); setRankBy('chance'); })()")
    page.wait_for_function("__ironclad.styleState.data && !__ironclad.candState.loading", timeout=60000); page.wait_for_timeout(1200)
    sm = page.evaluate("""(() => { const I = __ironclad, d = I.styleState.data, c = I.candState.match;
      const want = (r) => ['PTS', 'P+A', 'P+R'].includes(r.pseudo.market) && d.players[r.pseudo.athleteId] ? d.players[r.pseudo.athleteId].r[d.teams.indexOf(r.pseudo.opp)] : null;
      return { rows: c.map(r => [want(r), I.matchupRankOf(r)]), lines: [...document.querySelectorAll('#board-grid .style-line summary')].map(e => e.textContent), sims: document.querySelector('#board-grid .style-line div')?.textContent || '', tags: document.querySelectorAll('#board-grid .style-line b').length,
        defs: [...document.querySelectorAll('#board-grid .def-line')].map(e => e.textContent), tough: document.querySelectorAll('#board-grid .tough-def').length, cards: document.querySelectorAll('#board-grid .needs-cell').length }; })()""")
    check('Best matchups uses the play-style rank for points when there is one', any(w is not None for w, g in sm['rows']) and all(w is None or w == g for w, g in sm['rows']) and all(g >= 20 for w, g in sm['rows']), json.dumps(sm)[:500])
    check('cards show the play-style line with names and usual scoring, safely escaped', len(sm['lines']) > 0 and all('vs his play style' in x and 'of 30' in x for x in sm['lines']) and 'Same <b>Style 21 points (usually 15)' in sm['sims'] and sm['tags'] == 0, json.dumps(sm)[:600])
    check('cards show three likely defenders, all from the opponent', len(sm['defs']) > 0 and all(x.count(',') == 2 for x in sm['defs']), json.dumps(sm['defs'][:3]))
    td = page.evaluate("""(() => { const I = __ironclad, S = I.state; return S.customProps.filter(p => p.isAuto && p.date === S.todayKey).map(p => { const d = I.likelyDefenders(I.evaluateQuantProp(p)); if (!d) return null;
      return { ok: d.top.every(x => (I.espnRosterState.byTeam.get(p.opp) || []).some(r => r.fullName === x.name && r.status !== 'Out')), tough: !!d.tough, first: d.top[0].hold }; }).filter(Boolean); })()""")
    check('likely defenders are on the other team and not Out; the warning follows the main defender', len(td) > 0 and all(x['ok'] and x['tough'] == (x['first'] <= -4.3) for x in td), json.dumps(td)[:400])
    check('matchup data never changes a chance, line or grade', page.evaluate("JSON.stringify(__ironclad.candState.rows.map(r => [r.pseudo.player, r.pseudo.market, r.ref, r.ev.hitProb, r.ev.grade]))") == before_ch)
    stale = page.evaluate("(() => { const I = __ironclad, d = I.styleState.data, keep = d.at, r = I.candState.rows[0].pseudo; const a = !!I.styleFor(r.athleteId, r.opp); d.at = '2026-11-20T00:00:00Z'; const b = !!I.styleFor(r.athleteId, r.opp); d.at = keep; return [a, b]; })()")
    check('stale matchup data is not shown', stale == [True, False], str(stale))
    # ---- My reads (v3.10)
    rid = page.evaluate("__ironclad.state.customProps.find(p => p.isAuto && p.bookSrc === 'DK' && p.date === __ironclad.state.todayKey && +p.autoRank <= 15).id")
    page.click(f"button[onclick=\"openRead('{rid}')\"]"); page.wait_for_timeout(150)
    check('My read asks for a reason', page.locator('#board-grid .read-row button').filter(has_text='Weak defender').count() == 1)
    page.click(f"button[onclick=\"saveRead('{rid}','defender')\"]"); page.wait_for_timeout(300)
    rd = page.evaluate("""(id => { const I = __ironclad, p = I.state.customProps.find(x => x.id === id), a = I.readsAll(); return { n: a.length, r: a[0], line: p.line, am: p.bookAm, player: p.player, row: [...document.querySelectorAll('.read-row')].map(e => e.textContent).find(t => t.includes('✓')) }; })""" + f"('{rid}')")
    check('a read is saved with the line, price and reason', rd['n'] == 1 and rd['r']['line'] == rd['line'] and rd['r']['takenAm'] == rd['am'] and rd['r']['features']['reason'] == 'defender' and 'Weak defender' in (rd['row'] or ''), json.dumps(rd)[:500])
    page.evaluate(f"undoRead('{rid}')"); page.wait_for_timeout(200)
    check('a read can be undone before tip', page.evaluate("__ironclad.readsAll().length") == 0)
    page.evaluate(f"saveRead('{rid}','matchup')"); page.wait_for_timeout(200)
    check('the backtest leaves reads out', page.evaluate("(() => { const I = __ironclad, all = [...I.ledger.decisions.values()]; const n = (u, d) => { const x = I.btRowsFromLedger([{ sport: 'nba', decisions: d, scans: [] }], { universe: u }); return (x.rows || x).length; }; const rd = all.filter(d => d.kind === 'read'), au = all.filter(d => d.kind === 'auto'); return [rd.length, n('decisions', rd), au.length > 0 && n('decisions', au) > 0]; })()") == [1, 0, True])
    gr = page.evaluate("""(async (id) => { const I = __ironclad, p = I.state.customProps.find(x => x.id === id), r = I.readsAll()[0], real = r.start, tip = p.tipISO, gm = p.gameId;
      r.start = new Date(Date.now() - 4 * 3600e3).toISOString(); r.close = { status: 'ok', line: r.line, clvPct: { mult: 2.5 } };
      undoRead(id); const kept = I.readsAll().length;
      p.tipISO = r.start; saveRead(id, 'other'); const late = I.readsAll().length; 
      const o = I.state.customProps.find(x => x.isAuto && x.player !== p.player && x.date === p.date), ot = o.tipISO; o.tipISO = r.start; saveRead(o.id, 'other'); const late2 = I.readsAll().length; o.tipISO = ot; p.tipISO = tip;
      I.ledger.boxes.set(r.eventId, { at: Date.now(), state: 'post', rows: [{ athleteId: r.athleteId, normName: '', didNotPlay: false, stats: { pts: 60, reb: 30, ast: 30, tpm: 9, stl: 0, blk: 0 } }] });
      await I.readsRun(); I.renderReads();
      return { kept, late, late2, g: r.grade, s: I.readStats(I.readsAll()), txt: document.getElementById('my-reads').textContent, dec: r.takenDec }; })""" + f"('{rid}')")
    check('after tip a read cannot be undone or added', [gr['kept'], gr['late'], gr['late2']] == [1, 1, 1], json.dumps(gr)[:300])
    check('reads are graded from the box score with record, units and closing price', gr['g'] and gr['g']['result'] == 'win' and gr['s']['w'] == 1 and abs(gr['s']['units'] - (gr['dec'] - 1)) < 1e-9 and '1-0' in gr['txt'] and '+2.5%' in gr['txt'] and '99 more' in gr['txt'], json.dumps(gr)[:700])
    # ---- Kalshi's price and the Novig check (v3.11)
    check('without Kalshi prices the cards leave the line out', page.evaluate("document.querySelectorAll('.kal-row').length") == 0)
    ks = page.evaluate("""(() => { const I = __ironclad, S = I.state, g = new Map(S.slate.games.map(x => [x.id, x])); return S.customProps.filter(p => p.isAuto && p.date === S.todayKey && +p.autoRank <= 15 && ['PTS','REB','AST','3PM','PRA'].includes(p.market))
      .map(p => ({ id: p.id, player: p.player, m: p.market, line: p.line, side: p.side, code: I.kalCode(g.get(p.gameId)), n: I.kalName(p.player) })); })()""")
    A, Bx, Cx = ks[0], ks[1], ks[2]
    KAL['doc'] = {'v': 1, 'at': '2026-12-07T18:58:00Z', 'games': {}}
    def kput(x, rows):
        KAL['doc']['games'].setdefault(x['code'], {'start': '2026-12-08T00:00Z', 'q': {}})['q'][f"{x['n']}|{x['m']}"] = rows
    kput(A, [[int(A['line'] + .5), 53, 55]]); kput(Bx, [[int(Bx['line'] + .5), 40, 52]]); kput(Cx, [[int(Cx['line'] + .5) - 2, 70, 72], [int(Cx['line'] + .5) + 9, 20, 23]])
    page.evaluate("__ironclad.kalLoad().then(() => renderBoard())"); page.wait_for_timeout(600)
    kr = page.evaluate("(ids => ids.map(id => { const q = __ironclad.kalQuote(__ironclad.evaluateQuantProp(__ironclad.state.customProps.find(p => p.id === id))); return q; }))(" + json.dumps([A['id'], Bx['id'], Cx['id']]) + ")")
    rows_txt = page.evaluate("[...document.querySelectorAll('.kal-row')].map(e => e.innerText)")
    check('Kalshi: the exact line gives the middle price and a Novig limit 2 cents under it', kr[0]['exact'] and kr[0]['mid'] == 54 and kr[0]['max'] == 52 and any('54% chance' in t and '2 min ago' in t and '52¢ (-108) or cheaper' in t for t in rows_txt), json.dumps([kr, rows_txt])[:600])
    check('Kalshi: a loose price is not used, and a missing line shows the closest ones', kr[1]['loose'] and any('too loose' in t for t in rows_txt) and not kr[2]['exact'] and any("doesn't have this line" in t and '71¢' in t and '22¢' in t.replace('21.5', '22') for t in rows_txt), json.dumps(rows_txt)[:500])
    es = page.evaluate("""(id => { const I = __ironclad, p = I.state.customProps.find(x => x.id === id), ev = I.evaluateQuantProp(p), g = I.state.slate.games.find(x => x.id === p.gameId); const q = I.kalState.doc.games[I.kalCode(g)].q, key = I.kalName(p.player) + '|PTS'; q[key] = [[20, 60, 62], [25, 33, 35], [30, 10, 20]];
      const at = (line, side) => I.kalQuote({ ...ev, market: 'PTS', line, side: side || 'Over' }); const r = { a: at(22.5), u: at(22.5, 'Under'), far: at(27.5), out: at(33.5), reb: I.kalEstimate([[4, 60, 62], [8, 20, 22]], 6, 'REB'), v: I.novigVerdict(42, at(22.5)) }; delete q[key]; return r; })""" + f"('{A['id']}')")
    check('a points line between two Kalshi strikes is estimated, with a 3-cent cushion', es['a']['est'] and abs(es['a']['mid'] - 44.5) <= .15 and es['a']['max'] == 41 and abs(es['u']['mid'] - (100 - es['a']['mid'])) < .11 and not es['v']['good'], json.dumps(es)[:500])
    check('no estimate from a loose, missing or far-apart strike', not es['far'].get('est') and not es['out'].get('est') and es['reb'] is None, json.dumps(es)[:500])
    pc = page.evaluate("['52','52¢','0.52','-108','+120','even','105','abc','', '100', '-52', '−150'].map(__ironclad.novigCents)")
    check('Novig prices are read as cents or American odds', pc == [52, 52, 52, 51.9, 45.5, 50, 48.8, None, None, 50, None, 60], str(pc))
    check('cents to American odds', page.evaluate("[50, 52, 40, 80].map(__ironclad.centsToAm)") == ['+100', '-108', '+150', '-400'])
    inp = '#novig-' + A['id'].replace('|', '\\|')
    page.evaluate("id => document.getElementById('novig-' + id).focus()", A['id']); page.keyboard.type('5'); page.evaluate('renderBoard()'); page.keyboard.type('1')
    check('typing a price survives a repaint', page.evaluate("id => [document.getElementById('novig-' + id).value, document.activeElement.id]", A['id']) == ['51', 'novig-' + A['id']])
    page.keyboard.press('Enter'); page.wait_for_timeout(250)
    v1 = page.evaluate("[...document.querySelectorAll('.novig-msg')].map(e => e.textContent)")
    page.evaluate("id => { novigType(id, '54'); novigCheck(id); }", A['id']); page.evaluate("id => novigCheck(id)", A['id']); page.evaluate("id => { novigType(id, 'zzz'); novigCheck(id); }", A['id']); page.wait_for_timeout(150)
    nv = page.evaluate("__ironclad.novigAll().map(r => ({ n: r.features.novig, k: r.features.kalshi, good: r.features.good, dec: r.takenDec, line: r.line, sup: r.supersededAt }))")
    check('a check says good or skip and is logged once per new price', v1 == ['Good price: 3¢ under Kalshi.'] and [x['n'] for x in nv] == [51, 54] and [x['good'] for x in nv] == [True, False] and abs(nv[0]['dec'] - 100 / 51) < 1e-3 and not any(x['sup'] for x in nv), json.dumps([v1, nv]))
    check('Novig checks stay out of the backtest and out of My reads', page.evaluate("(() => { const I = __ironclad, d = I.novigAll(); const x = I.btRowsFromLedger([{ sport: 'nba', decisions: d, scans: [] }], { universe: 'decisions' }); return [(x.rows || x).length, I.readsAll().some(r => r.kind === 'novig')]; })()") == [0, False])
    ng = page.evaluate("""(async () => { const I = __ironclad, all = I.novigAll(), keep = all.map(r => r.start); all.forEach(r => { r.start = new Date(Date.now() - 4 * 3600e3).toISOString(); r.close = { status: 'missing' }; r.features.closeMid = 56; });
      I.ledger.boxes.set(all[0].eventId, { at: Date.now(), state: 'post', rows: [{ athleteId: all[0].athleteId, normName: '', didNotPlay: false, stats: { pts: 60, reb: 30, ast: 30, tpm: 9, stl: 0, blk: 0 } }] });
      await I.readsRun(); I.renderNovig(); return { s: I.novigStats(I.novigAll()), txt: document.getElementById('novig-checks').innerText || document.getElementById('novig-checks').textContent }; })()""")
    sx = ng['s']; check('the paper record counts one bet per prop at the first good price', sx['props'] == 1 and sx['firstGood'] == 1 and len(sx['bets']) == 1 and sx['w'] == 1 and sx['l'] == 0 and abs(sx['units'] - (100 / 51 - 1)) < 1e-6 and sx['beat'] == 1 and abs(sx['clv'] - 5) < 1e-9 and '1-0' in ng['txt'] and '99 more' in ng['txt'], json.dumps(ng)[:600])
    KAL['doc'] = {**KAL['doc'], 'at': '2026-12-07T18:10:00Z'}
    page.evaluate("__ironclad.kalLoad().then(() => renderBoard())"); page.wait_for_timeout(400)
    check('prices older than 35 minutes are hidden', page.evaluate("document.querySelectorAll('.kal-row').length") == 0)
    page.click('#style-any'); page.wait_for_timeout(500)
    check('My plays: "Any stat" brings the old list back exactly', page.evaluate("JSON.stringify(__ironclad.state.customProps.filter(p => p.isAuto).map(p => [p.player, p.market, p.side, p.line, p.mult, p.autoRank]).sort())") == before)
    # ---- Monte Carlo prop simulator in the deep-dive (v3.5.1)
    pid = page.evaluate("(() => { const I = __ironclad; const p = I.state.customProps.find(p => p.isAuto && p.bookSrc === 'DK' && I.evaluateQuantProp(p).build?.source === 'espn'); return p ? p.id : null; })()")
    page.evaluate(f"switchTab('board'); openDeepDive('{pid}')"); page.wait_for_timeout(400)
    check('deep-dive has the Monte Carlo button', page.is_visible('#mc-prop-run'))
    page.click('#mc-prop-run')
    page.wait_for_function("!document.getElementById('mc-prop-out').classList.contains('hidden')", timeout=20000)
    mc = page.evaluate(f"""(async () => {{ const I = __ironclad; const p = I.state.customProps.find(x => x.id === '{pid}'); const ev = I.evaluateQuantProp(p);
      const r = await I.mcRun('prop', I.mcPropInput(ev)); const r2 = await I.mcRun('prop', I.mcPropInput(ev));
      const model = ev.hitProb;
      return {{ side: ev.side, line: ev.line, pOver: r.pOver, pUnder: r.pUnder, pPush: r.pPush, same: r.pOver === r2.pOver, n: r.n, inWorker: r.inWorker, mean: r.mean, proj: ev.proj,
        mmin: r.minutes.mean, model_min: r.minutes.model, pct: r.pct, fair: r.fair, preBrain: ev.preBrainProb, shown: model }}; }})()""")
    txt = page.inner_text('#mc-prop-out')
    check('prop simulation: 10,000 games in the worker, seeded, minutes match the model', mc['n'] == 10000 and mc['inWorker'] and mc['same'] and abs(mc['mmin'] - mc['model_min']) < 0.6, json.dumps(mc))
    check('prop simulation: over + under + push = 1, fair odds both sides, ordered percentiles', abs(mc['pOver'] + mc['pUnder'] + mc['pPush'] - 1) < 1e-9 and mc['fair']['over']['am'] and mc['fair']['under']['am'] and mc['pct']['p10'] <= mc['pct']['p50'] <= mc['pct']['p90'], json.dumps(mc))
    over = mc['pOver'] / (1 - mc['pPush']); board = mc['shown'] if mc['side'] == 'Over' else 1 - mc['shown']
    check('prop simulation is centered on the DraftKings chance the board shows (v3.7.1)', abs(over - board) < 0.01, json.dumps([over, board]))
    check('the deep-dive shows a range, no fair odds of its own, and says it has no opinion', 'nights in 10' in txt and '10th' in txt and 'Minutes' in txt and 'Seed' in txt and 'fair odds' not in txt and 'no opinion of its own' in txt, txt[:600])
    raw = page.evaluate(f"""(() => {{ const I = __ironclad; const p = I.state.customProps.find(x => x.id === '{pid}'); return I.mcPropInput(I.evaluateQuantProp({{ ...p, bookSrc: '', bookMkt: null }})).target; }})()""")
    check('without a DraftKings line it is not centered', raw is None, str(raw))
    page.locator('#mc-prop-box').screenshot(path=os.path.join(SHOTS, '35_mc_prop.png'))
    page.evaluate("closeDeepDive()")
    # ---- rank by edge, then back
    page.evaluate("setRankBy('edge')")
    page.wait_for_function("__ironclad.state.settings.rankBy === 'edge' && !__ironclad.candState.loading", timeout=30000); page.wait_for_timeout(500)
    edge = page.evaluate("""(() => { const I = __ironclad; return I.state.customProps.filter(p => p.isAuto && p.bookSrc === 'DK' && p.date === I.state.todayKey).sort((a, b) => a.autoRank - b.autoRank).map(p => { const ev = I.evaluateQuantProp(p); return ev.evPct - 4 * ev.flags.filter(f => f.code === 'OUT' || f.code === 'ROSTER').length; }); })()""")
    check('"Edge over price" ranks by EV instead', len(edge) > 5 and all(edge[i] >= edge[i + 1] - 1e-9 for i in range(len(edge) - 1)), str(edge[:8]))
    page.evaluate("setRankBy('chance')")
    page.wait_for_function("__ironclad.state.settings.rankBy === 'chance' && !__ironclad.candState.loading", timeout=30000); page.wait_for_timeout(500)

    # ---- the Daily Ladder uses DraftKings milestone prices; long shots prefill them
    page.evaluate("__ironclad.runLadders({ force: true })"); page.wait_for_timeout(800)
    lad = page.evaluate("""(() => { const I = __ironclad; const out = []; I.state.ladderLog.filter(l => l.date === I.state.todayKey).forEach(l => l.legs.forEach(x => { const d = I.bookMilestoneFor(x.eventId, x.athleteId, x.market, x.rung); out.push([x.player, x.market, x.rung, x.est, x.dk, d && d.dec]); })); return out; })()""")
    priced = [l for l in lad if l[5]]
    leak = page.evaluate("""(() => { const I = __ironclad; const p = I.state.customProps.find(x => x.isAuto && x.bookSrc === 'DK'); const bare = { ...p, bookSrc: '', bookMkt: null };
      const alt = I.evaluateQuantProp(p, p.line + 2), want = I.evaluateQuantProp(bare, p.line + 2), own = I.evaluateQuantProp(p);
      const legs = I.state.ladderLog.filter(l => l.date === I.state.todayKey).flatMap(l => l.legs).map(x => { const r = I.candState.rows.find(c => c.pseudo.athleteId === x.athleteId).pseudo; const { bookSrc, bookMkt, ...q } = r;
        const ev = I.evaluateQuantProp({ ...q, id: 'chk', market: x.market, side: 'Over', line: x.line, mult: null, newsAdj: 0, l7: {} }); return Math.abs(ev.hitProb - x.modelProb); });
      return { alt: Math.abs(alt.hitProb - want.hitProb), altCheck: alt.marketCheck, ownCheck: !!own.marketCheck, legs: legs.length, maxLeg: Math.max(0, ...legs) }; })()""")
    check('the book price is only used at its own line: alt lines and ladder legs are the model alone (v3.6.1)', leak['alt'] < 1e-9 and not leak['altCheck'] and leak['ownCheck'] and leak['maxLeg'] < 1e-3, json.dumps(leak))
    check('ladder legs with a DraftKings milestone use its price', lad and all(abs(l[3] - l[5]) < 1e-9 and l[4] for l in priced) and all(not l[4] for l in lad if not l[5]), json.dumps(lad[:4]))
    page.evaluate("switchTab('parlays')"); page.wait_for_timeout(600)
    page.evaluate("setDarkSort('likely'); setDarkMarket('PTS')"); page.wait_for_timeout(600)   # points plays sit on DraftKings milestones
    nplays = page.evaluate("__ironclad.darkState.plays.filter(p => p.market === 'PTS').length")
    dkv = page.evaluate("""(() => { const I = __ironclad; return [...document.querySelectorAll('[id^="dk-odds-"]')].map(e => { const i = +e.id.replace('dk-odds-', ''); const pl = I.darkState.view[i]; const d = pl && I.bookMilestoneFor(pl.read.eventId, pl.read.athleteId, pl.market, pl.k); return [e.value, d ? d.am : '', pl && pl.market, pl && pl.k, pl && String(pl.read.eventId), pl && I.bookState.byEvent.has(String(pl.read.eventId)), I.darkState.view.length]; }); })()""")
    check('long-shot odds boxes are filled with the DraftKings price when posted', dkv and all(x[0] == x[1] for x in dkv) and (any(x[1] for x in dkv) or nplays == 0), json.dumps(dkv)[:300] + f' pts plays {nplays}')

    # ---- switch off: back to the model's typical line
    page.evaluate("setBookLines('off')")
    page.wait_for_function("__ironclad.state.settings.bookLines === 'off' && !__ironclad.candState.loading && !__ironclad.state.customProps.some(p => p.isAuto && p.bookSrc)", timeout=30000)
    off = page.evaluate("""__ironclad.state.customProps.filter(p => p.isAuto && p.date === __ironclad.state.todayKey).map(p => [p.line, p.mult, p.side])""")
    check('"use model lines instead" goes back to unpriced typical lines', off and all(o[1] is None and o[2] == 'Over' for o in off), json.dumps(off[:3]))
    page.evaluate("setBookLines('auto')")
    page.wait_for_function("__ironclad.state.customProps.some(p => p.isAuto && p.bookSrc === 'DK')", timeout=30000)

    # ---- the history replay is untouched by book lines (no past lines)
    hist = page.evaluate("""__ironclad.state.autoTracked.filter(r => r.source === 'rebuilt' && r.book).length""")
    check('rebuilt days never carry book lines', hist == 0, str(hist))
    page.reload()
    page.wait_for_function("__ironclad.state.customProps.filter(p => p.isAuto).length >= 10", timeout=90000)
    page.wait_for_function("__ironclad.state.customProps.some(p => p.isAuto && p.bookSrc === 'DK')", timeout=60000)
    check('after a reload the board comes back at DraftKings lines', True)
    page.wait_for_function("__ironclad.ledger.ready", timeout=20000)
    kept = page.evaluate("[...__ironclad.ledger.decisions.values()].filter(d => d.kind === 'auto').map(d => d.id + '@' + d.decidedAt)")
    check('ledger: decisions survive a reload (IndexedDB), unchanged', all(a in kept for a in led['at']), json.dumps([len(kept), len(led['at'])]))
    check('no JS errors', not errors, '\n'.join(errors[:5]))
    browser.close()

failed = [c for c in checks if not c[1]]
print(f"\n{len(checks) - len(failed)}/{len(checks)} book-line e2e checks passed")
sys.exit(1 if failed else 0)
