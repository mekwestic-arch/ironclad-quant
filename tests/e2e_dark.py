"""End-to-end checks for Dancing in the Dark (v3.1, long-shot odds) on the e2e ESPN mocks.
Usage: python3 tests/e2e_dark.py"""
import os, sys, json, copy, time as _t
HERE = os.path.dirname(os.path.abspath(__file__))
_src = open(os.path.join(HERE, 'e2e.py')).read()
exec(_src.split('with sync_playwright() as p:')[0])   # mocks, fixtures, handler, check()
PAGE = os.environ.get('NBA_PAGE', PAGE)

LIVE = {}   # eventId -> {'status': ..., 'scores': {'home': .., 'away': ..}} for today's scoreboard
SB_TODAY = os.path.join(FIX, 'scoreboard_20261207.json')
def handler2(route):
    u = urlparse(route.request.url)
    if 'espn.com' in u.netloc and u.path.endswith('/scoreboard') and parse_qs(u.query).get('dates', [''])[0] == '20261207' and LIVE:
        requests_log.append(route.request.url)
        sb = json.loads(load(SB_TODAY))
        for e in sb['events']:
            if e['id'] in LIVE:
                e['status'] = LIVE[e['id']]['status']
                for c in e['competitions'][0]['competitors']:
                    c['score'] = LIVE[e['id']]['scores'][c['homeAway']]
        return route.fulfill(status=200, body=json.dumps(sb), headers={'content-type': 'application/json', 'access-control-allow-origin': '*'})
    return handler(route)

LABELS = ['MIN', 'FG', '3PT', 'FT', 'OREB', 'DREB', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF', '+/-', 'PTS']
def box_row(aid, name, mins, pts, reb, ast, tpm, pf=2):
    fga = max(1, pts // 2); fgm = max(tpm, min(fga, (pts - tpm) // 2))
    ftm = max(0, pts - 2 * fgm - tpm)
    return {'athlete': {'id': str(aid), 'displayName': name}, 'stats': [str(mins), f'{fgm}-{fga + 3}', f'{tpm}-{tpm + 3}', f'{ftm}-{ftm}', '1', str(max(0, reb - 1)), str(reb), str(ast), '1', '0', '2', str(pf), '+3', str(pts)]}
def box(rows_by_team):
    return {'boxscore': {'players': [{'team': {'abbreviation': t}, 'statistics': [{'labels': LABELS, 'athletes': rows}]} for t, rows in rows_by_team.items()]}}
COMPS = {'PTS': ['pts'], 'REB': ['reb'], 'AST': ['ast'], '3PM': ['tpm'], 'PRA': ['pts', 'reb', 'ast']}

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--allow-file-access-from-files'])
    ctx = browser.new_context(viewport={'width': 1500, 'height': 1000}, timezone_id='America/Los_Angeles')
    ctx.add_init_script("try { if (!localStorage.getItem('ironclad.v2.playStyle')) localStorage.setItem('ironclad.v2.playStyle', 'any'); } catch (e) {}")   # My plays (the default) is tested in e2e_book
    ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith('file://') else handler2(route))
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
    page.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type == 'error' and 'net::ERR' not in m.text and 'Failed to load resource' not in m.text else None)
    page.add_init_script("window.__IRONCLAD_NO_AUTO_HISTORY = true; window.__IRONCLAD_NO_LIVE_POLL = true")
    page.clock.set_fixed_time('2026-12-07T19:00:00Z')   # 11:00 AM Pacific, before every tip
    page.goto(PAGE)
    page.wait_for_function("document.querySelectorAll('#slate-strip button').length === 4", timeout=15000)
    page.wait_for_function("__ironclad.state.customProps.filter(p => p.isAuto).length >= 10", timeout=90000)
    page.wait_for_function("__ironclad.darkState.reads.length > 0", timeout=30000)
    check('version 3.10.0 with the calibrated model', page.evaluate("[__ironclad.APP_VERSION, __ironclad.MODEL_VERSION]") == ['3.10.0', 'v3.2'])

    # ---- tonight's read
    info = page.evaluate("""(() => { const S = __ironclad, D = S.darkState, Z = S.DARK_CFG;
        const plays = D.plays, top = S.darkTopList(plays);
        const zoneOk = plays.every(p => p.p >= Z.minP && p.p <= Z.maxP);
        const mono = D.reads.every(r => Object.values(r.markets).every(m => m.rungs.every((x, i) => i === 0 || (x.p <= m.rungs[i - 1].p + 1e-12 && x.pb <= m.rungs[i - 1].pb + 1e-12))));
        return { reads: D.reads.length, plays: plays.length, top: top.map(p => [p.read.athleteId, p.market, p.k, p.p, p.pb, p.lift, p.score]), zoneOk, mono,
                 through: D.reads.every(r => r.dataThrough < S.state.todayKey), mkts: [...new Set(plays.map(p => p.market))].sort(),
                 dates: [...new Set(D.reads.map(r => r.date))] }; })()""")
    check('every rotation player on the slate gets a long-shot read', info['reads'] >= 30 and info['dates'] == ['20261207'], f"{info['reads']} reads")
    check('plays sit in the long-shot zone (4–30%) for every market', info['zoneOk'] and info['plays'] > 40 and info['mkts'] == sorted(['PTS', '3PM', 'REB', 'AST', 'PRA']), f"{info['plays']} plays {info['mkts']}")
    check('chances fall as the milestone rises (model and his usual)', info['mono'])
    check('reads use only games before today', info['through'])
    top = info['top']
    check('top list: at most 12, one per player, setups only, best first', 0 < len(top) <= 12 and len({t[0] for t in top}) == len(top)
          and all(t[5] >= 1.15 and t[6] > 0 for t in top) and all(top[i][6] >= top[i + 1][6] for i in range(len(top) - 1)), str(top[:3]))
    tail = page.evaluate("""(() => { const S = __ironclad; return S.darkState.plays.slice(0, 60).map(pl => { const r = pl.read;
        const ev = S.evaluateQuantProp({ athleteId: r.athleteId, player: r.player, team: r.team, opp: r.opp, gameId: r.gameId, eventId: r.eventId, tipISO: r.tipISO, market: pl.market,
          side: 'Over', line: pl.k - 0.5, mult: null, newsAdj: 0, l7: {}, date: r.date, status: 'Active' });
        return [pl.pm, 1 - ev.dist.cdf[pl.k - 1], ev.preBrainProb, pl.p, S.darkCheckWith(pl.pm, pl.pb, S.darkCheckParams(r.date))]; }); })()""")
    check("a play's raw read is the model's own distribution at the milestone (same as the board at line k-0.5)", tail and all(abs(a - b) < 1e-9 and abs(a - c) < 1e-9 for a, b, c, d, e in tail), str([x for x in tail if abs(x[0] - x[1]) > 1e-9][:3]))
    check("the chance shown is the tail check of that read and his usual night", all(abs(d - e) < 1e-12 for a, b, c, d, e in tail))
    usual = page.evaluate("""(() => { const S = __ironclad; const T = S.state.todayKey; return S.darkTopList(S.darkState.plays, 60).map(pl => {
        const vals = pl.read.profile.games.map(g => { const s = { pts: g.pts, reb: g.reb, ast: g.ast, tpm: g.tpm }; return pl.market === 'PRA' ? s.pts + s.reb + s.ast : pl.market === '3PM' ? s.tpm : s[pl.market.toLowerCase()]; });
        return [pl.pb, vals.filter(v => v >= pl.k).length / vals.length, vals.length, pl.read.profile.games.every(g => g.dateKey < T)]; }); })()""")
    check('"his usual" tracks how often he has actually done it this season', usual and all(abs(a - b) <= 0.12 and n >= 5 and ok for a, b, n, ok in usual), str([u for u in usual if abs(u[0] - u[1]) > 0.12][:3]))

    # ---- recorded before tip
    recs = page.evaluate("__ironclad.darkStore.log.filter(r => r.date === '20261207')")
    check('the top plays are tracked for today (live, not locked before tip)', recs and len(recs) == len(top) and all(r['src'] == 'live' and not r['locked'] and r['status'] == 'Pending' for r in recs)
          and {(r['athleteId'], r['market'], r['k']) for r in recs} == {(t[0], t[1], t[2]) for t in top}, f"{len(recs)} vs {len(top)}")
    stored = json.loads(page.evaluate("(__ironclad.darkFlush && 0), localStorage.getItem('ironclad.v2.dark') || 'null'") or 'null')
    page.wait_for_timeout(900)
    stored = json.loads(page.evaluate("localStorage.getItem('ironclad.v2.dark') || 'null'") or 'null')
    check('the long-shot record saves in its own storage key', stored and stored['v'] == 1 and len(stored['log']['pending']) == len(recs))

    # ---- the section in Tab 4
    page.evaluate("switchTab('parlays')"); page.wait_for_timeout(400)
    check('tab 4 is labelled with long shots (still 6 tabs)', 'Long Shots' in page.inner_text('#tab-btn-parlays') and page.locator('.tab-btn').count() == 6, page.inner_text('#tab-btn-parlays'))
    panel = page.inner_text('#dark-panel')
    check('Dancing in the Dark section sits in Tab 4 after the Daily Ladder', 'Dancing in the Dark' in panel and page.evaluate("(() => { const k = [...document.querySelectorAll('#tab-parlays > div')].map(d => d.id); return k.indexOf('dark-panel') === k.indexOf('ladder-panel') + 1; })()"))
    cards = page.locator('#dark-cards > details')
    n_cards = cards.count()
    check('one card per top play', n_cards == len(top), f'{n_cards} vs {len(top)}')
    view = page.evaluate("__ironclad.darkState.view.map(p => ({ player: p.read.player, k: p.k, m: p.market, fair: (p.p > 0 ? 1 / p.p : 0), p: p.p }))")
    collapsed_h = page.evaluate("document.querySelector('#dark-cards > details').getBoundingClientRect().height")
    page.click('#dark-cards > details >> nth=0 >> summary'); page.wait_for_timeout(150)
    first = page.inner_text('#dark-cards > details >> nth=0')
    fair0 = page.evaluate("__ironclad.fmtAmerican(1 / __ironclad.darkState.view[0].p)")
    check('cards show the player, milestone, fair odds, model vs his usual, history and why', view[0]['player'] in first and fair0 in first and 'fair odds' in first and 'His usual' in first.replace('HIS USUAL', 'His usual')
          and 'Did it' in first and 'TRACKED' in first.upper(), first[:300])
    terms = page.evaluate("[...document.querySelectorAll('#dark-panel .gl')].map(g => g.textContent.toLowerCase())")
    check('glossary explains fair odds, his usual and lift', all(any(t == w for t in terms) for w in ['fair odds', 'lift']) and any('his usual' in t for t in terms), str(sorted(set(terms))[:20]))
    mk0 = top[0][1]   # a market that has a setup tonight
    page.click(f'#dkm-{mk0}'); page.wait_for_timeout(200)
    pts_view = page.evaluate("__ironclad.darkState.view.map(p => p.market)")
    check('market chips filter the list', pts_view and all(m == mk0 for m in pts_view), f'{mk0}: {pts_view}')
    empty_mk = page.evaluate("(() => { const S = __ironclad; const have = new Set(S.darkTopList(S.darkState.plays, 99).map(p => p.market)); return ['PTS', '3PM', 'REB', 'AST', 'PRA'].find(m => !have.has(m)) || null; })()")
    if empty_mk:
        page.click(f'#dkm-{empty_mk}'); page.wait_for_timeout(200)
        check('a market with no setup tonight says so instead of showing nothing', 'No setups' in page.inner_text('#dark-cards'), empty_mk)
    page.click('#dkm-ALL'); page.select_option('#dark-sort', 'likely'); page.wait_for_timeout(200)
    lk = page.evaluate("__ironclad.darkState.view.map(p => p.p)")
    check('"Most likely" sorts by the model\'s chance', lk and all(lk[i] >= lk[i + 1] for i in range(len(lk) - 1)))
    page.select_option('#dark-sort', 'longest'); page.wait_for_timeout(200)
    lg = page.evaluate("__ironclad.darkState.view.map(p => p.p)")
    check('"Longest odds" puts the biggest prices first', lg and all(lg[i] <= lg[i + 1] for i in range(len(lg) - 1)))
    page.select_option('#dark-sort', 'setup'); page.click('#dark-all'); page.wait_for_timeout(200)
    n_more = page.locator('#dark-cards > details').count()
    check('"Show more" lists more setups', n_more >= n_cards, f'{n_more}')
    page.click('#dark-all'); page.wait_for_timeout(200)
    check('cards start as a compact summary that opens on tap', collapsed_h < 190 and page.evaluate("document.querySelector('#dark-cards > details').open"), f'{collapsed_h:.0f}px')
    # book odds -> EV, survives a repaint, then onto the board
    p0 = page.evaluate("__ironclad.darkState.view[0].p")
    page.fill('#dk-odds-0', '+900'); page.wait_for_timeout(100)
    ev_txt = page.inner_text('#dk-ev-0')
    want = f"{'+' if p0 * 10 - 1 >= 0 else ''}{(p0 * 10 - 1) * 100:.0f}% EV"
    check('typing the book\'s odds shows the EV at the model\'s chance', want in ev_txt, f'{ev_txt} vs {want}')
    page.evaluate("document.getElementById('dark-cards').dataset.sig = 'x'; setDarkSort('setup')"); page.wait_for_timeout(300)
    check('typed odds (and the open card) survive a repaint', page.input_value('#dk-odds-0') == '+900' and want in page.inner_text('#dk-ev-0') and page.evaluate("document.querySelector('#dark-cards > details').open"))
    n_props = page.evaluate("__ironclad.state.customProps.length")
    pl0 = page.evaluate("(() => { const p = __ironclad.darkState.view[0]; return { player: p.read.player, market: p.market, k: p.k, p: p.p }; })()")
    page.click('#dark-cards > details >> nth=0 >> button:has-text("Add to board")'); page.wait_for_timeout(300)
    added = page.evaluate("__ironclad.state.customProps[0]")
    ev_b = page.evaluate("(() => { const p = __ironclad.state.customProps[0]; return __ironclad.evaluateQuantProp(p); })()")
    check('"Add to board" puts the long shot on the Prop Board at the book\'s price', page.evaluate("__ironclad.state.customProps.length") == n_props + 1 and added['player'] == pl0['player']
          and added['market'] == pl0['market'] and added['line'] == pl0['k'] - 0.5 and added['side'] == 'Over' and abs(added['mult'] - 10) < 1e-9, json.dumps({k: added.get(k) for k in ('player', 'market', 'line', 'mult')}))
    check('…and the board uses the same tail-checked chance as the card (deep-dive says so)', abs(ev_b['preBrainProb'] - pl0['p']) < 1e-9 and ev_b.get('tailNote') and abs(ev_b['tailNote']['checked'] - pl0['p']) < 1e-9,
          json.dumps({'board': ev_b['preBrainProb'], 'card': pl0['p'], 'note': ev_b.get('tailNote')}))
    plain = page.evaluate("""(() => { const p = { ...__ironclad.state.customProps[0] }; delete p.tailCheck; const a = __ironclad.evaluateQuantProp(p); const q = { ...p, line: p.line + 1, tailCheck: __ironclad.state.customProps[0].tailCheck }; const b = __ironclad.evaluateQuantProp(q); const qq = { ...q }; delete qq.tailCheck; const c = __ironclad.evaluateQuantProp(qq);
        return [a.tailNote, a.preBrainProb, 1 - a.dist.cdf[Math.floor(p.line)], b.tailNote, b.preBrainProb, c.preBrainProb]; })()""")
    check('props without the tail check (or at another line) are scored exactly as before', plain[0] is None and abs(plain[1] - max(0.02, min(0.97, plain[2]))) < 1e-12 and plain[3] is None and plain[4] == plain[5], str(plain))
    page.evaluate(f"deleteCustomProp('{added['id']}')")
    page.fill('#dk-odds-0', 'abc'); page.click('#dark-cards > details >> nth=0 >> button:has-text("Add to board")'); page.wait_for_timeout(200)
    check('no odds, no add (asks for the book\'s price)', page.evaluate("__ironclad.state.customProps.length") == n_props and "book's odds" in page.inner_text('#toast-container'))
    page.screenshot(path=os.path.join(SHOTS, '11a_dark_cards.png'))
    page.locator('#dark-panel').screenshot(path=os.path.join(SHOTS, '11b_dark_panel.png'))

    # ---- tip-off: MIA@IND (4:00 PM PT) locks, CHA@TOR (4:30) still open
    page.clock.set_fixed_time('2026-12-08T00:20:00Z')
    page.evaluate("__ironclad.runDark()")
    recs = page.evaluate("__ironclad.darkStore.log.filter(r => r.date === '20261207')")
    mi = [r for r in recs if r['team'] in ('MIA', 'IND')]
    other = [r for r in recs if r['team'] not in ('MIA', 'IND')]
    check('plays lock when their game tips; later games keep updating', (not mi or all(r['locked'] for r in mi)) and other and not any(r['locked'] for r in other), f'{len(mi)} {len(other)}')
    page.evaluate("__ironclad.runDark({ force: true })")
    recs2 = page.evaluate("__ironclad.darkStore.log.filter(r => r.date === '20261207')")
    check('a rebuild after tip keeps locked plays and adds none from started games', all(any(x['id'] == r['id'] and x['locked'] for x in recs2) for r in mi)
          and not any(x['team'] in ('MIA', 'IND') and not x['locked'] for x in recs2) and len({x['athleteId'] for x in recs2}) == len(recs2))

    # ---- live: MIA@IND in the 2nd quarter, one player on fire
    mia_ind = page.evaluate("""(() => { const out = []; __ironclad.darkLive.pre.forEach((r, id) => { if (r && ['MIA', 'IND'].includes(r.team) && r.markets.PTS) out.push({ id, player: r.player, team: r.team, proj: r.markets.PTS.proj, min: r.markets.PTS.minutes }); }); return out.sort((a, b) => b.proj - a.proj); })()""")
    check('pregame reads are kept for the live view', len(mia_ind) >= 6, str(len(mia_ind)))
    hot = mia_ind[0]
    rows = {'MIA': [], 'IND': []}
    for r in mia_ind:
        if r['id'] == hot['id']: rows[r['team']].append(box_row(r['id'], r['player'], 17, 30, 4, 3, 4))
        else: rows[r['team']].append(box_row(r['id'], r['player'], 14, 6, 3, 2, 1))
    for tr in recs2:   # tracked MIA/IND players not in the list above
        if tr['team'] in ('MIA', 'IND') and not any(x['id'] == tr['athleteId'] for x in mia_ind):
            rows[tr['team']].append(box_row(tr['athleteId'], tr['player'], 14, 6, 3, 2, 1))
    MOCK['summary'] = box(rows)
    LIVE['401937103'] = {'status': {'period': 2, 'clock': 300.0, 'displayClock': '5:00', 'type': {'state': 'in', 'name': 'STATUS_IN_PROGRESS', 'shortDetail': '5:00 - 2nd'}}, 'scores': {'home': '58', 'away': '55'}}
    page.evaluate("__ironclad.darkLive.lastPoll = 0; __ironclad.darkKick('tab')")
    page.wait_for_function("__ironclad.darkLive.lastAt && !__ironclad.darkLive.busy", timeout=30000)
    live = page.evaluate(f"""(() => {{ const S = __ironclad, L = S.darkLive;
        const e = L.byPlayer.get('{hot['id']}'); const g = L.games.get('401937103');
        const r = L.pre.get('{hot['id']}'), m = r.markets.PTS;
        const clock = S.darkGameClock(g, L.rows.get('401937103'));
        const want = S.darkLiveProject({{ mean: m.proj, var: m.var, minutes: m.minutes }}, 30, 17, clock.G, clock.R, 'PTS', 1);
        const v = L.view.find(x => x.read.athleteId === '{hot['id']}');
        return {{ G: clock.G, R: clock.R, src: clock.src, proj: e.markets.PTS.L.proj, want: want.proj, raw: e.markets.PTS.L.rawPace, pre: m.proj,
                 inView: !!v, head: v && v.head, market: v && v.market, viewOk: L.view.every(x => (x.head ? x.head.pNow >= 0.25 && x.head.pPre <= 0.35 && x.L.proj >= x.preProj * 1.15 + 1 : x.done && x.done.pPre <= 0.35)) }}; }})()""")
    check('live clock comes from the scoreboard (Q2 5:00 = 19 minutes played)', live['src'] == 'clock' and abs(live['G'] - 19) < 1e-9 and abs(live['R'] - 29) < 1e-9, json.dumps(live))
    check('raw pace is the straight tick rate (30 in 19 min = 76)', abs(live['raw'] - 30 * 48 / 19) < 1e-9, str(live['raw']))
    check('the honest projection blends the pregame read with tonight (well under the raw pace)', abs(live['proj'] - live['want']) < 1e-9 and live['pre'] < live['proj'] < live['raw'] - 10, json.dumps(live))
    check('catching fire lists the hot player with a pregame long shot that is now live', live['inView'] and live['head'] and live['head']['pPre'] <= 0.35 and live['head']['pNow'] >= 0.25 and live['viewOk'], json.dumps(live))
    lv = page.inner_text('#dark-live')
    check('the live strip explains raw pace vs honest, and shows the player', page.is_visible('#dark-live') and 'Catching fire' in lv and hot['player'] in lv and 'raw pace' in lv.lower() and 'honest' in lv.lower(), lv[:300])
    page.locator('#dark-live').screenshot(path=os.path.join(SHOTS, '11c_dark_live.png'))
    tracked_live = [r for r in recs2 if r['team'] in ('MIA', 'IND')]
    if tracked_live:
        txt = page.inner_text('#dark-cards')
        check('tracked plays in a live game show the live stat and chance', 'TRACKED' in txt.upper() and ' now' in txt, txt[:200])

    # ---- final: every tracked MIA/IND play settles from the box score
    LIVE.clear()
    final_line = {'pts': 31, 'reb': 11, 'ast': 9, 'tpm': 5}
    rows = {'MIA': [], 'IND': []}
    for tr in recs2:
        if tr['team'] in ('MIA', 'IND'):
            rows[tr['team']].append(box_row(tr['athleteId'], tr['player'], 36, final_line['pts'], final_line['reb'], final_line['ast'], final_line['tpm']))
    if not any(rows.values()):
        rows['MIA'].append(box_row(hot['id'], hot['player'], 36, 31, 4, 3, 4))
    MOCK['summary'] = box(rows); MOCK['final'] = True
    page.evaluate("syncEspnPaperHistory(true)")
    page.wait_for_function("__ironclad.darkStore.log.filter(r => r.date === '20261207' && ['MIA','IND'].includes(r.team)).every(r => r.status !== 'Pending')", timeout=15000)
    fin = page.evaluate("__ironclad.darkStore.log.filter(r => r.date === '20261207' && ['MIA','IND'].includes(r.team))")
    bad = [(r['player'], r['market'], r['k'], r['status'], r['actualStat']) for r in fin if r['status'] != ('Hit' if sum(final_line[c] for c in COMPS[r['market']]) >= r['k'] else 'Miss') or r['actualStat'] != sum(final_line[c] for c in COMPS[r['market']])]
    check('tracked long shots settle from the ESPN box score (hit = reached the milestone)', not bad, str(bad))
    MOCK['final'] = False; MOCK['summary'] = None

    # ---- history replay: past days' long shots and the calibration record
    t0 = _t.time()
    page.evaluate("__ironclad.runHistoryRebuild()"); page.wait_for_timeout(50)
    page.wait_for_function("!__ironclad.histState.running", timeout=600000)
    print(f'TIMING history replay with long shots: {_t.time() - t0:.1f}s')
    hist = page.evaluate("""(() => { const S = __ironclad; const P = S.state.histMeta.processed;
        const days = Object.keys(P).filter(d => P[d] && P[d].games > 0);
        return { days, todo: S.datesToRebuild().length, allDark: Object.keys(P).every(d => S.darkDayDone(d)),
                 cal: days.map(d => S.darkStore.days[d] && S.darkStore.days[d].n),
                 reb: S.darkStore.log.filter(r => r.src === 'rebuilt') }; })()""")
    check('every replayed day gets a long-shot record (only the first few, before anyone has 5 games, are empty)', hist['days'] and hist['allDark'] and hist['todo'] == 0 and all(isinstance(n, int) for n in hist['cal'])
          and all(d in sorted(hist['days'])[:5] for d, n in zip(hist['days'], hist['cal']) if n == 0), f"{len(hist['days'])} days todo {hist['todo']} cal {list(zip(hist['days'], hist['cal']))}")
    reb = hist['reb']
    per_day = {}
    for r in reb: per_day.setdefault(r['date'], []).append(r)
    check('rebuilt days keep their top plays: at most 12, one per player, setups in the zone', reb and all(len(v) <= 12 and len({x['athleteId'] for x in v}) == len(v) for v in per_day.values())
          and all(0.04 <= r['p'] <= 0.30 and r['p'] / max(r['pb'], 1e-6) >= 1.15 - 1e-9 for r in reb) and '20261207' not in per_day, f'{len(reb)} plays on {len(per_day)} days')
    truth = {}
    for dk, day in PAST.items():
        for team, slot in day.items():
            for aid, name, sd, v in slot['players']: truth[(dk, str(aid))] = sd
    # Dec 6 is served from the recorded SAC@DEN box score (fixtures/summary_final.json), not the game-log fixtures
    id_by_name = {v: k for k, v in NAME_BY_ID.items()}
    for tm in json.load(open(os.path.join(FIX, 'summary_final.json')))['boxscore']['players']:
        for st in tm['statistics']:
            for a in st['athletes']:
                aid = id_by_name.get(a['athlete']['displayName'])
                if a.get('didNotPlay') or not a.get('stats') or not aid: continue
                v = dict(zip(st['labels'], a['stats']))
                truth[('20261206', str(aid))] = {'pts': int(v['PTS']), 'reb': int(v['REB']), 'ast': int(v['AST']), 'stl': int(v['STL']), 'blk': int(v['BLK']), 'tpm': int(v['3PT'].split('-')[0])}
    rbad = []
    for r in reb:
        sd = truth.get((r['date'], str(r['athleteId'])))
        if sd is None: rbad.append(('missing', r['date'], r['player'])); continue
        v = sum(sd[c] for c in COMPS[r['market']])
        if r['actualStat'] != v or r['status'] != ('Hit' if v >= r['k'] else 'Miss'): rbad.append((r['date'], r['player'], r['market'], r['k'], r['status'], r['actualStat'], v))
    check('rebuilt long shots are graded from the real box scores', not rbad, str(rbad[:3]))
    cal = page.evaluate("__ironclad.darkCalibSum()")
    bands_n = sum(b[0] for b in cal['b'])
    check('calibration counts every milestone in the zone (bands and markets add up; fit sums cover the log-loss set)', cal['n'] > 500 and abs(bands_n - cal['n']) < 1e-6 and abs(sum(m[0] for m in cal['m'].values()) - cal['n']) < 1e-6 and abs(cal['t'][0] - cal['ll'][0]) < 1e-6 and len(cal['ll']) == 4, json.dumps({'n': cal['n'], 'll': cal['ll'][:1], 't': cal['t'][:1]}))
    said = sum(b[1] for b in cal['b']); hit = sum(b[3] for b in cal['b'])
    check('model and reality are in the same range on the synthetic season', 0.5 < hit / said < 2.0, f'hits {hit} vs said {said:.1f}')
    print(f"INFO calibration: {cal['n']} milestones, said {said:.1f}, hit {hit:.0f}; log loss checked {cal['ll'][1] / cal['ll'][0]:.4f} vs usual {cal['ll'][2] / cal['ll'][0]:.4f} vs raw {cal['ll'][3] / cal['ll'][0]:.4f}")
    # the tail check in force on a day is one Newton step (from the start values, with the prior) on the days before it
    Dm = sorted(d for d in per_day)[len(per_day) // 2]
    wf_chk = page.evaluate(f"""(() => {{ const S = __ironclad, C = S.DARK_CHECK; const t = [0, 0, 0, 0, 0, 0];
        Object.entries(S.darkStore.days).forEach(([d, x]) => {{ if (d < '{Dm}' && x.v === S.DARK_VERSION && x.t) x.t.forEach((v, i) => {{ t[i] += v; }}); }});
        return {{ t, cp: S.darkCheckParams('{Dm}'), C }}; }})()""")
    tt, C = wf_chk['t'], wf_chk['C']
    haa, haw, hww = tt[3] + C['prior'], tt[4], tt[5] + C['prior']; det = haa * hww - haw * haw
    a_ = C['a0'] - (hww * tt[1] - haw * tt[2]) / det if tt[0] else C['a0']; w_ = C['w0'] - (haa * tt[2] - haw * tt[1]) / det if tt[0] else C['w0']
    a_ = min(C['aMax'], max(C['aMin'], a_)); w_ = min(C['wMax'], max(C['wMin'], w_))
    check('the tail check on a past day is fitted only from the days before it', abs(wf_chk['cp']['a'] - a_) < 1e-9 and abs(wf_chk['cp']['w'] - w_) < 1e-9 and tt[0] > 0, json.dumps({'page': wf_chk['cp'], 'py': [a_, w_], 'n': tt[0]}))
    rec_txt = page.inner_text('#dark-record')
    check('the record shows hits vs the chances shown, the band table, the tail check in force and recent hits', 'top plays hit' in rec_txt and 'said' in rec_txt.lower() and 'Happened' in rec_txt.replace('HAPPENED', 'Happened') and 'Tail check today' in rec_txt and ('Recent hits' in rec_txt or hit == 0), rec_txt[:300])
    page.locator('#dark-panel').screenshot(path=os.path.join(SHOTS, '11d_dark_record.png'))

    # walk-forward: changing games on/after a day must not move that day's read; changing an earlier game must
    D = sorted(per_day)[len(per_day) // 2]
    wf = page.evaluate(f"""(() => {{ const S = __ironclad, D = '{D}';
        const plays = S.darkStore.log.filter(r => r.date === D && r.src === 'rebuilt').slice(0, 3);
        const readOf = (r) => S.darkPlayerRead({{ athleteId: r.athleteId, player: r.player, team: r.team, opp: r.opp, status: 'Active', spread: 0, teammatesOut: [] }}, D);
        const sig = () => JSON.stringify(plays.map(r => {{ const x = readOf(r); return x && x.markets[r.market].rungs; }}));
        const before = sig();
        const saved = plays.map(r => {{ const rec = S.gameLogState.byAthlete.get(String(r.athleteId)); return [rec, rec.log, rec.fetchedAt]; }});
        // new objects for every changed game (cached profiles keep pointing at the originals)
        saved.forEach(([rec]) => {{ rec.log = rec.log.map(g => g.dateKey >= D ? {{ ...g, pts: g.pts * 3, reb: g.reb * 3, ast: g.ast * 3, tpm: g.tpm * 3 }} : g); rec.fetchedAt = (rec.fetchedAt || 0) + 1; }});
        const future = sig();
        saved.forEach(([rec]) => {{ rec.log = rec.log.map(g => g.dateKey < D ? {{ ...g, pts: g.pts + 9, tpm: g.tpm + 2 }} : g); rec.fetchedAt = (rec.fetchedAt || 0) + 1; }});
        const past = sig();
        saved.forEach(([rec, log, f]) => {{ rec.log = log; rec.fetchedAt = f; }});
        return {{ n: plays.length, same: before === future, moved: before !== past, back: sig() === before }}; }})()""")
    check('no look-ahead: later games never change a past day\'s long-shot read', wf['n'] > 0 and wf['same'] and wf['moved'] and wf['back'], json.dumps(wf))

    # reload: the record is remembered (no re-download)
    page.evaluate("__ironclad.Persist.saveNow()")
    page.wait_for_timeout(900)
    n_log = page.evaluate("__ironclad.darkStore.log.length"); n_days = page.evaluate("Object.keys(__ironclad.darkStore.days).length")
    kept_js = "__ironclad.darkStore.log.filter(r => r.src === 'rebuilt' || r.locked).map(r => r.id + r.status).sort().join(',')"
    kept = page.evaluate(kept_js)
    page.reload()
    page.wait_for_function("document.querySelectorAll('#slate-strip button').length === 4", timeout=15000)
    page.wait_for_function("__ironclad.state.customProps.filter(p => p.isAuto).length >= 10", timeout=90000)
    page.wait_for_timeout(500)   # let the post-scan long-shot run settle (today's open plays may legitimately re-rank)
    check('the long-shot record survives a reload and no day needs replaying', page.evaluate(kept_js) == kept and page.evaluate("Object.keys(__ironclad.darkStore.days).length") == n_days
          and page.evaluate("__ironclad.datesToRebuild().length") == 0, f"{page.evaluate('__ironclad.darkStore.log.length')} vs {n_log}")
    bk = page.evaluate("(() => { let out = null; const orig = window.URL.createObjectURL; return out; })()")
    exp = page.evaluate("""(() => { let body = null; const o = Blob; window.Blob = function (parts, opts) { body = parts.join(''); return new o(parts, opts); };
        try { exportHistoryJSON(); } finally { window.Blob = o; } const j = JSON.parse(body); return { n: (j.darkLog || []).length, ids: (j.darkLog || []).map(r => r.id).sort().join(','), cur: __ironclad.darkStore.log.map(r => r.id).sort().join(','), curN: __ironclad.darkStore.log.length }; })()""")
    check('Backup JSON includes the long-shot record', exp['n'] == exp['curN'] and exp['ids'] == exp['cur'] and exp['n'] > 0, json.dumps({'n': exp['n'], 'cur': exp['curN']}))

    # upgrade from v3.0: no long-shot record yet -> only the long shots are replayed; picks, ladders, learning and the brain stay as they were
    sig_js = """JSON.stringify([__ironclad.state.autoTracked.map(r => [r.id, r.grade, r.status, r.modelProb]).sort(), __ironclad.state.ladderLog.map(l => [l.id, l.jointProb, l.legs.map(x => x.status).join('')]).sort(),
        Object.keys(__ironclad.state.learn.days).sort(), __ironclad.brain.version, Object.keys(__ironclad.brain.ideas || {}).length])"""
    page.evaluate("__ironclad.runAutoTrack()")   # today's open picks follow the board scanned after the reload (it runs on a 4 s throttle otherwise)
    before = page.evaluate(sig_js)
    reb_ids = sorted(page.evaluate("__ironclad.darkStore.log.filter(r => r.src === 'rebuilt').map(r => r.id + r.status)"))
    page.evaluate("(() => { const S = __ironclad; localStorage.removeItem('ironclad.v2.dark'); S.darkStore.days = {}; S.darkStore.log = S.darkStore.log.filter(r => r.src === 'live'); S.darkStore.rev++; })()")
    todo = page.evaluate("__ironclad.datesToRebuild().length")
    t0 = _t.time()
    page.evaluate("__ironclad.runHistoryRebuild()"); page.wait_for_timeout(50)
    page.wait_for_function("!__ironclad.histState.running", timeout=600000)
    print(f'TIMING v3.0 -> v3.1 long-shot replay: {_t.time() - t0:.1f}s')
    check('upgrading from v3.0 replays every past day once for the long shots', todo >= len(hist['days']) and page.evaluate("__ironclad.datesToRebuild().length") == 0, f'todo {todo}')
    _after = json.loads(page.evaluate(sig_js)); _before = json.loads(before)
    check('…and leaves every pick, ladder, learning day and brain idea untouched', _after == _before,
          str([(i, [x for x in _after[i] if x not in _before[i]][:3] if isinstance(_after[i], list) else _after[i], [x for x in _before[i] if x not in _after[i]][:3] if isinstance(_before[i], list) else _before[i]) for i in range(len(_after)) if _after[i] != _before[i]]))
    check('…and rebuilds the same long-shot record', sorted(page.evaluate("__ironclad.darkStore.log.filter(r => r.src === 'rebuilt').map(r => r.id + r.status)")) == reb_ids)

    # upgrade from v3.1.0: a version-1 long-shot record (no tail check) is replayed once; nothing else moves
    before = page.evaluate(sig_js)
    page.evaluate("(() => { const S = __ironclad; Object.values(S.darkStore.days).forEach(d => { d.v = 1; delete d.t; d.ll = (d.ll || []).slice(0, 3); }); S.darkStore.rev++; })()")
    todo = page.evaluate("__ironclad.datesToRebuild().length")
    page.evaluate("__ironclad.runHistoryRebuild()"); page.wait_for_timeout(50)
    page.wait_for_function("!__ironclad.histState.running", timeout=600000)
    check('upgrading from v3.1.0 replays the long-shot record once with the tail check', todo >= len(hist['days']) and page.evaluate("__ironclad.datesToRebuild().length") == 0
          and page.evaluate("Object.values(__ironclad.darkStore.days).every(d => d.v === __ironclad.DARK_VERSION)"), f'todo {todo}')
    _after = json.loads(page.evaluate(sig_js)); _before = json.loads(before)
    check('…and leaves every pick, ladder, learning day and brain idea untouched', _after == _before,
          str([(i, [x for x in _after[i] if x not in _before[i]][:3] if isinstance(_after[i], list) else _after[i], [x for x in _before[i] if x not in _after[i]][:3] if isinstance(_before[i], list) else _before[i]) for i in range(len(_after)) if _after[i] != _before[i]]))
    check('…and rebuilds the same long-shot record', sorted(page.evaluate("__ironclad.darkStore.log.filter(r => r.src === 'rebuilt').map(r => r.id + r.status)")) == reb_ids)

    # phone
    page.set_viewport_size({'width': 390, 'height': 844}); page.evaluate("switchTab('parlays')"); page.wait_for_timeout(500)
    check('phone: the section fits without sideways scrolling', page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
    page.locator('#dark-panel').screenshot(path=os.path.join(SHOTS, '11e_dark_phone.png'))
    for theme in ('terminal', 'vangogh'):
        page.evaluate(f"__ironclad.setTheme('{theme}')"); page.wait_for_timeout(500)
        page.set_viewport_size({'width': 1440, 'height': 900}); page.wait_for_timeout(300)
        page.locator('#dark-panel').screenshot(path=os.path.join(SHOTS, f'11f_dark_{theme}.png'))
    page.evaluate("__ironclad.setTheme('courtside')")
    check('no uncaught JS errors', not errors, '\n'.join(errors[:10]))
    browser.close()

failed = [c for c in checks if not c[1]]
print(f"\n{len(checks) - len(failed)}/{len(checks)} long-shot e2e checks passed")
sys.exit(1 if failed else 0)
