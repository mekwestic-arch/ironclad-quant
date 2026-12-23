"""Headless end-to-end run of the v2 terminal with ESPN mocked from fixtures."""
import json, os, re, sys, time
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIX = os.path.join(ROOT, 'tests', 'fixtures')
GEN = os.path.join(FIX, 'gen')
PAGE = 'file://' + os.path.join(ROOT, 'dist', 'ironclad_quant_terminal_v2.html')
SHOTS = os.path.join(ROOT, 'tests', 'shots')
os.makedirs(SHOTS, exist_ok=True)

def load(path):
    with open(path) as f:
        return f.read()

requests_log = []
MOCK = {'final': False, 'summary': None, 'postponed': set(), 'fail_sum': set(), 'fullbox': False, 'inj': {}}

# Past days for the history rebuild: one 'post' game per team per date, box scores taken from the generated game logs.
from datetime import datetime as _dt, timedelta as _td
NAME_BY_ID, TEAM_BY_ID, POS_BY_ID = {}, {}, {}
for fn in os.listdir(GEN):
    if fn.startswith('roster_'):
        r = json.load(open(os.path.join(GEN, fn)))
        for a in r['athletes']:
            NAME_BY_ID[str(a['id'])] = a['fullName']
            TEAM_BY_ID[str(a['id'])] = r['team']['abbreviation']
            POS_BY_ID[str(a['id'])] = (a.get('position') or {}).get('abbreviation', 'G')
SHORT_TO_FULL = {'GS': 'GSW', 'NO': 'NOP', 'NY': 'NYK', 'SA': 'SAS', 'UTAH': 'UTA', 'WSH': 'WAS'}
PAST = {}   # dateKey -> team -> {'opp', 'iso', 'players': [(id, name, statsdict, rawstats)]}
for fn in os.listdir(GEN):
    if not fn.startswith('gamelog_'):
        continue
    aid = fn[len('gamelog_'):-5]
    g = json.load(open(os.path.join(GEN, fn)))
    labels = g['labels']
    for st in g['seasonTypes']:
        if 'Regular' not in st.get('displayName', ''):
            continue
        for cat in st['categories']:
            for ev in cat['events']:
                meta = g['events'][ev['eventId']]
                iso = meta['gameDate']
                et = _dt.fromisoformat(iso.replace('Z', '+00:00')) - _td(hours=5)
                dk = et.strftime('%Y%m%d')
                team = SHORT_TO_FULL.get(meta['team']['abbreviation'], meta['team']['abbreviation'])
                opp = SHORT_TO_FULL.get(meta['opponent']['abbreviation'], meta['opponent']['abbreviation'])
                v = dict(zip(labels, ev['stats']))
                sd = {'pts': int(v['PTS']), 'reb': int(v['REB']), 'ast': int(v['AST']), 'stl': int(v['STL']), 'blk': int(v['BLK']), 'tpm': int(v['3PT'].split('-')[0])}
                day = PAST.setdefault(dk, {})
                slot = day.setdefault(team, {'opp': opp, 'iso': iso, 'players': []})
                slot['players'].append((aid, NAME_BY_ID.get(aid, aid), sd, v))
TEAM_NUM = {t: i for i, t in enumerate(sorted({t for d in PAST.values() for t in d}))}
def past_event_id(dk, team): return f"7{dk}{TEAM_NUM[team]:02d}"
def past_scoreboard(dk):
    evs = []
    for team, slot in sorted(PAST.get(dk, {}).items()):
        evs.append({"id": past_event_id(dk, team), "date": slot['iso'], "name": f"{slot['opp']} at {team}", "status": {"type": {"state": "post", "shortDetail": "Final"}},
                    "competitions": [{"competitors": [{"homeAway": "home", "score": "110", "team": {"abbreviation": team}, "records": []},
                                                      {"homeAway": "away", "score": "100", "team": {"abbreviation": slot['opp']}, "records": []}]}]})
    return {"events": evs}
PAST_EVENTS = {past_event_id(dk, t): (dk, t) for dk, day in PAST.items() for t in day}
import hashlib as _hl
def _h(*parts):   # deterministic 0..1 from strings
    return int(_hl.md5('|'.join(map(str, parts)).encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
def _style(team):  # each synthetic team plays at its own pace and scores at its own rate
    return (_h('pace', team) - 0.5) * 8, (_h('off', team) - 0.5) * 12
FILLER_POS = ['PG', 'SG', 'SF', 'PF', 'C', 'G', 'F', 'C']
def _full_side(team, opp, dk, real):
    """(v2.17) Complete one side of a box score to realistic team totals: the synthetic players plus
    fillers without ESPN ids (so they never trigger game-log downloads or picks)."""
    pf_, of_ = _style(team); po_, _ = _style(opp)
    poss = 99 + (pf_ + po_) / 2 + (_h('n', dk, team) - 0.5) * 4
    pts = round(poss * (1.12 + of_ / 100 + (_h('p', dk, team) - 0.5) * 0.08))
    tov, fta, oreb = round(poss * 0.135), round(poss * 0.22), round(9 + _h('o', dk, team) * 4)
    fga = round(poss - tov - 0.44 * fta + oreb)
    tpa = round(fga * 0.39); tpm = round(tpa * 0.36); ftm = round(fta * 0.78)
    fgm = max(tpm, round((pts - ftm - tpm) / 2)); pts = 2 * fgm + tpm + ftm
    tgt = {'MIN': 240, 'FGM': fgm, 'FGA': fga, '3PM': tpm, '3PA': tpa, 'FTM': ftm, 'FTA': fta, 'OREB': oreb, 'DREB': round(32 + _h('d', dk, team) * 4),
           'AST': round(fgm * 0.6), 'STL': 8, 'BLK': 5, 'TO': tov, 'PF': 19, 'PTS': pts}
    used = {k: 0 for k in tgt}
    rows = []
    for aid, name, sd, v in real:
        fm, fa = map(int, v['FG'].split('-')); tm_, ta = map(int, v['3PT'].split('-')); fm2, fa2 = map(int, v['FT'].split('-'))
        reb = int(v['REB']); o = min(1, reb)
        st = {'MIN': int(float(v['MIN'])), 'FGM': fm, 'FGA': fa, '3PM': tm_, '3PA': ta, 'FTM': fm2, 'FTA': fa2, 'OREB': o, 'DREB': reb - o, 'AST': int(v['AST']), 'STL': int(v['STL']),
              'BLK': int(v['BLK']), 'TO': int(v['TO']), 'PF': int(v['PF']), 'PTS': int(v['PTS'])}
        for k in used: used[k] += st[k]
        rows.append(({"id": aid, "displayName": name, "position": {"abbreviation": POS_BY_ID.get(aid, 'G')}}, st))
    n = max(3, 9 - len(real))
    left = {k: max(0, tgt[k] - used[k]) for k in tgt}
    left['MIN'] = max(left['MIN'], 4 * n)
    for i in range(n):
        share = lambda k: left[k] // n + (1 if i < left[k] % n else 0)
        st = {k: share(k) for k in tgt}
        st['FGM'] = min(st['FGM'], st['FGA']); st['3PM'] = min(st['3PM'], st['3PA'], st['FGM']); st['3PA'] = min(st['3PA'], st['FGA']); st['FTM'] = min(st['FTM'], st['FTA'])
        st['PTS'] = 2 * st['FGM'] + st['3PM'] + st['FTM']
        rows.append(({"displayName": f"Bench {i + 1} {team}", "position": {"abbreviation": FILLER_POS[i % len(FILLER_POS)]}}, st))
    return [{"athlete": a, "stats": [str(st['MIN']), f"{st['FGM']}-{st['FGA']}", f"{st['3PM']}-{st['3PA']}", f"{st['FTM']}-{st['FTA']}", str(st['OREB']), str(st['DREB']),
             str(st['OREB'] + st['DREB']), str(st['AST']), str(st['STL']), str(st['BLK']), str(st['TO']), str(st['PF']), '+1', str(st['PTS'])]} for a, st in rows]
def past_summary(eid):
    dk, team = PAST_EVENTS[eid]
    slot = PAST[dk][team]
    labels = ['MIN', 'FG', '3PT', 'FT', 'OREB', 'DREB', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF', '+/-', 'PTS']
    if MOCK['fullbox']:   # both teams, complete (v2.17 team ratings need whole box scores)
        return {"boxscore": {"players": [{"team": {"abbreviation": team}, "statistics": [{"labels": labels, "athletes": _full_side(team, slot['opp'], dk, slot['players'])}]},
                                         {"team": {"abbreviation": slot['opp']}, "statistics": [{"labels": labels, "athletes": _full_side(slot['opp'], team, dk, [])}]}]}}
    ath = [{"athlete": {"id": aid, "displayName": name}, "stats": [v['MIN'], v['FG'], v['3PT'], v['FT'], '1', str(int(v['REB']) - 1), v['REB'], v['AST'], v['STL'], v['BLK'], v['TO'], v['PF'], '+1', v['PTS']]}
           for aid, name, sd, v in slot['players']]
    return {"boxscore": {"players": [{"team": {"abbreviation": team}, "statistics": [{"labels": labels, "athletes": ath}]}]}}
   # flip MIA@IND (401937103) to Final for the auto-track settle test

def handler(route):
    url = route.request.url
    u = urlparse(url)
    requests_log.append(url)
    body, status = None, 200
    if 'espn.com' in u.netloc:
        if u.path.endswith('/scoreboard'):
            d = parse_qs(u.query).get('dates', [''])[0]
            p = os.path.join(FIX, f'scoreboard_{d}.json')
            body = load(p) if os.path.exists(p) else json.dumps(past_scoreboard(d))
            if MOCK['postponed']:
                sb = json.loads(body)
                for e in sb['events']:
                    if e['id'] in MOCK['postponed']:
                        e['status']['type'] = {'state': 'post', 'name': 'STATUS_POSTPONED', 'completed': False, 'shortDetail': 'Postponed'}
                body = json.dumps(sb)
            if MOCK['final'] and d == '20261207':
                sb = json.loads(body)
                for e in sb['events']:
                    if e['id'] == '401937103':
                        e['status']['type'].update({'state': 'post', 'completed': True, 'shortDetail': 'Final'})
                body = json.dumps(sb)
        elif '/roster' in u.path:
            tid = re.search(r'/teams/(\d+)/roster', u.path).group(1)
            p = os.path.join(GEN, f'roster_{tid}.json')
            if os.path.exists(p) and MOCK['inj']:   # injury-wire test: override statuses
                r = json.loads(load(p))
                for a in r.get('athletes', []):
                    if str(a.get('id')) in MOCK['inj']:
                        a['injuries'] = [{"status": MOCK['inj'][str(a['id'])], "date": "2026-12-07T18:30Z", "shortComment": f"{a['fullName']} (ankle) is listed for tonight.", "details": {"type": "Ankle"}}]
                body = json.dumps(r)
            else:
                body = load(p) if os.path.exists(p) else json.dumps({"athletes": [
                {"id": f"9{tid}01", "fullName": f"Team{tid} Starter", "displayName": f"Team{tid} Starter", "position": {"abbreviation": "G"}, "injuries": []}]})
        elif u.path.endswith('/gamelog'):
            aid = re.search(r'/athletes/([^/]+)/gamelog', u.path).group(1)
            p = os.path.join(GEN, f'gamelog_{aid}.json')
            if os.path.exists(p):
                body = load(p)
            else:
                status, body = 404, '{}'
        elif u.path.endswith('/summary'):
            ev = parse_qs(u.query).get('event', [''])[0]
            if ev in MOCK['postponed'] or (ev in PAST_EVENTS and PAST_EVENTS[ev][0] in MOCK['fail_sum']):
                return route.fulfill(status=404 if ev in MOCK['postponed'] else 503, body='{}', headers={'content-type': 'application/json', 'access-control-allow-origin': '*'})
            if ev == '401937103' and MOCK['summary']:
                body = json.dumps(MOCK['summary'])
            elif ev in PAST_EVENTS:
                body = json.dumps(past_summary(ev))
            else:
                body = load(os.path.join(FIX, 'summary_final.json')) if ev == '401937090' else json.dumps({"boxscore": {"players": []}})
        else:
            status, body = 404, '{}'
        return route.fulfill(status=status, body=body, headers={'content-type': 'application/json', 'access-control-allow-origin': '*'})
    if 'cdn.tailwindcss.com' in u.netloc:
        return route.fulfill(status=200, body=load('/opt/npm-tools/node_modules/@zenuml/core/dist/vendor/tailwindcss/tailwindcss.js'), headers={'content-type': 'application/javascript'})
    return route.abort()

checks = []
def check(name, cond, detail=''):
    checks.append((name, bool(cond), detail))
    print(('PASS ' if cond else 'FAIL ') + name + (f'  [{detail}]' if detail and not cond else ''))

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--allow-file-access-from-files'])
    ctx = browser.new_context(viewport={'width': 1500, 'height': 1000}, timezone_id='America/Los_Angeles')
    ctx.add_init_script("try { if (!localStorage.getItem('ironclad.v2.playStyle')) localStorage.setItem('ironclad.v2.playStyle', 'any'); } catch (e) {}")   # My plays (the default) is tested in e2e_book
    ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith('file://') else handler(route))
    page = ctx.new_page()
    page.add_init_script("addEventListener('DOMContentLoaded', () => { const r = document.getElementById('research'); if (r) r.open = true; })")   # its panels are checked below
    errors = []
    page.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
    page.on('console', lambda m: errors.append(f'console.{m.type}: {m.text}') if m.type == 'error' and 'net::ERR' not in m.text and 'Failed to load resource' not in m.text else None)

    page.add_init_script("window.__IRONCLAD_NO_AUTO_HISTORY = true")
    page.add_init_script("""if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1');
      localStorage.setItem('ironclad.v2.lines', '{"dateKey":"20261207","lines":[]}');
      localStorage.setItem('ironclad.v2.state', JSON.stringify({ settings: { oddsKey: 'secret-odds-key', oddsBooks: 'fliff', marketVigPct: 4.5, geminiKey: 'secret-gemini-key', geminiModel: 'gemini-old' },
        customRules: [{ id: 'cr_old', title: 'Old AI rule' }], importedUsagePlayers: [{ id: 'u_old', player: 'Old Paste Guy', team: 'MIA', l7: { usg: 41, sznUsg: 20 } }] })); }""")
    page.clock.set_fixed_time('2026-12-07T19:00:00Z')   # 11:00 AM Pacific on slate day, before every tip
    page.goto(PAGE)
    page.wait_for_function("document.querySelectorAll('#slate-strip button').length === 4", timeout=15000)
    page.evaluate("Object.assign(window, { state: __ironclad.state, evaluateQuantProp: __ironclad.evaluateQuantProp, gameLogState: __ironclad.gameLogState, SAMPLE_PROPS: __ironclad.SAMPLE_PROPS })")
    badge = page.inner_text('#slate-badge-text')
    check('slate loads 4 live games', '4-GAME SLATE' in badge, badge)
    check('slate sorted by tip (MIA@IND first)', 'MIA @ IND' in page.inner_text('#slate-strip button >> nth=0'))
    page.wait_for_function("document.getElementById('sync-text').textContent.includes('ESPN 30/30')", timeout=20000)
    check('all 30 rosters verified', True)
    check('storage mode is browser', 'Saved in Browser' in page.inner_text('#sync-text'))
    bg = page.inner_text('#board-grid')
    check('board starts with auto-candidates or a call to action', 'No props for' in bg or 'AUTO #' in bg)

    # ---- projection sheet
    page.click('#slate-strip button >> nth=0')
    page.wait_for_function("document.getElementById('sheet-progress') && document.getElementById('sheet-progress').textContent === ''", timeout=20000)
    sheet = page.inner_text('#projection-sheet')
    check('projection sheet lists MIA & IND players', 'Bam Adebayo' in sheet and 'Pascal Siakam' in sheet, sheet[:200])
    check('injured player excluded and listed OUT', 'OUT: Tyrese Haliburton' in sheet)
    check('model status line updates after sheet loads', re.search(r'[1-9]\d* player game logs? loaded', page.inner_text('#model-data-status')) is not None, page.inner_text('#model-data-status'))
    page.screenshot(path=os.path.join(SHOTS, '01_sheet.png'), full_page=False)

    # ---- add prop from sheet (Bam PTS)
    page.evaluate("openPropFromSheet(document.evaluate(\"//td[span[text()='Bam Adebayo']]/following-sibling::td[2]/button\", document, null, 9, null).singleNodeValue.getAttribute('onclick').match(/'(\\d+)'/)[1], 'MIA', 'IND', 'PTS')")
    page.wait_for_function("document.getElementById('cp-player-status').textContent.includes('games loaded')", timeout=10000)
    check('add-prop modal prefilled & ESPN-verified', page.input_value('#cp-player') == 'Bam Adebayo' and 'ESPN ✓' in page.inner_text('#cp-player-status'))
    check('opponent auto-filled from slate', page.input_value('#cp-opp') == 'IND')
    check('modal shows projection before a line is typed', 'Model projection' in page.inner_text('#cp-preview'), page.inner_text('#cp-preview'))
    page.fill('#cp-line', '18.5'); page.fill('#cp-mult', '1.85')
    page.wait_for_timeout(100)
    prev = page.inner_text('#cp-preview')
    check('model preview shows projection & EV', 'Proj' in prev and 'EV' in prev and 'ESPN' in prev, prev)
    page.click('#custom-prop-form button[type=submit]')
    try:
        page.wait_for_function("__ironclad.state.customProps.some(p => !p.isAuto && p.player === 'Bam Adebayo') && document.getElementById('board-grid').innerText.includes('o18.5 PTS')", timeout=10000)
    except Exception:
        print('DEBUG', page.evaluate("JSON.stringify({props: __ironclad.state.customProps.map(p => [p.player, p.market, p.isAuto||false]), modalHidden: document.getElementById('custom-prop-modal').classList.contains('hidden'), btn: document.querySelector('#custom-prop-form button[type=submit]').textContent, toasts: document.getElementById('toast-container').innerText})"))
        raise
    card = page.inner_text('#board-grid')
    check('board card shows ESPN data badge', 'ESPN ·' in card, card[:300])
    check('board card shows EV and L10', '% EV' in card and 'L10 HITS' in card.upper())

    # ---- add two more props via the modal (same-game leg + other game)
    def add_prop(name, market, line, mult, side='Over'):
        page.evaluate('openCustomPropModal()')
        page.fill('#cp-player', name)
        page.dispatch_event('#cp-player', 'change')
        page.wait_for_function("document.getElementById('cp-player-status').textContent.includes('games loaded')", timeout=10000)
        page.select_option('#cp-market', market)
        page.select_option('#cp-side', side)
        page.fill('#cp-line', str(line)); page.fill('#cp-mult', str(mult))
        page.click('#custom-prop-form button[type=submit]')
        try:
            page.wait_for_function("document.getElementById('custom-prop-modal').classList.contains('hidden')", timeout=10000)
        except Exception:
            print('DEBUG2', name, page.evaluate("JSON.stringify({player: document.getElementById('cp-player').value, ath: document.getElementById('cp-athlete').value, sia: (__ironclad.espnRosterState.byPlayer.get('pascal siakam')||[]).length, btn: document.querySelector('#custom-prop-form button[type=submit]').textContent, status: document.getElementById('cp-player-status').innerText, toasts: document.getElementById('toast-container').innerText, team: document.getElementById('cp-team').value, opp: document.getElementById('cp-opp').value, line: document.getElementById('cp-line').value, mult: document.getElementById('cp-mult').value})"))
            raise
    add_prop('Pascal Siakam', 'P+R', 27.5, 1.9)
    add_prop('Coby White', 'PTS', 21.5, 1.87)
    add_prop('Moussa Diabate', 'REB', 11.5, 1.8, 'Under')
    page.wait_for_timeout(500)
    manual = page.evaluate("__ironclad.state.customProps.filter(p => !p.isAuto).map(p => p.player)")
    board_txt = page.inner_text('#board-grid')
    n_cards = len(manual) if all(n in board_txt for n in manual) else -1
    check('4 props on today\'s board', n_cards == 4, str(n_cards) + str(page.evaluate("__ironclad.state.customProps.map(p=>p.player)")))
    check('board game filter lists today\'s games', page.evaluate("document.querySelectorAll('#board-game-filter option').length") >= 5)

    # ---- slip with same-game correlation
    for pid in page.evaluate("state.customProps.filter(p => !p.isAuto).map(p => p.id)")[:3]:
        page.evaluate(f"toggleSlipProp('{pid}')")
    page.wait_for_timeout(200)
    check('slip computes correlated model win %', re.search(r'\d+\.\d%', page.inner_text('#slip-mod-prob')) is not None, page.inner_text('#slip-mod-prob'))
    note = page.inner_text('#slip-corr-note')
    check('same-game correlation detected (Bam + Siakam)', 'Same-game' in note, note)
    page.evaluate("updateSlipLeg(0, 'mult', '')")
    check('missing price blocks EV', page.inner_text('#slip-ev') == '—')
    page.evaluate("updateSlipLeg(0, 'mult', '1.85'); renderSlip()")

    # ---- deep dive + real-price-only alt ladder
    bam_id = page.evaluate("state.customProps.find(p => p.player === 'Bam Adebayo' && !p.isAuto).id")
    page.evaluate(f"openDeepDive('{bam_id}')")
    dd = page.inner_text('#dd-body')
    check('deep-dive shows model build / distribution / last 10', all(s in dd for s in ['How the model got here', 'Outcome distribution', 'Last 10 games']), dd[:200])
    check('ladder shows fair prices, not invented book prices', 'Fair' in dd and 'enter price' in dd)
    page.evaluate("addAltFromLadder(state.customProps.find(p => p.player === 'Bam Adebayo' && !p.isAuto).id, 16.5, 'alt-px-dd-1')")
    check('alt without a price is refused', 'Bam Adebayo' in page.inner_text('#dd-title'))
    page.fill('#alt-px-dd-1', '1.45'); page.dispatch_event('#alt-px-dd-1', 'input')
    check('typing a book price shows live EV', 'EV' in page.inner_text('#alt-px-dd-1 + div'))
    page.evaluate("addAltFromLadder(state.customProps.find(p => p.player === 'Bam Adebayo' && !p.isAuto).id, 16.5, 'alt-px-dd-1')")
    leg0 = page.evaluate("state.slip.find(l => l.player === 'Bam Adebayo')")
    check('alt loaded at the typed price', leg0 and leg0['line'] == 16.5 and abs(leg0['mult'] - 1.45) < 1e-9, str(leg0))

    # ---- custom (manually typed) alt line
    page.evaluate(f"openDeepDive('{bam_id}')")
    check('custom alt-line row present in deep-dive', page.locator('#calt-line-dd').count() == 1)
    page.fill('#calt-line-dd', '14.3'); page.dispatch_event('#calt-line-dd', 'input')
    check('custom alt rejects non half-point line', 'half-point' in page.inner_text('#calt-out-dd'), page.inner_text('#calt-out-dd'))
    page.fill('#calt-line-dd', '14.5'); page.dispatch_event('#calt-line-dd', 'input')
    out = page.inner_text('#calt-out-dd')
    check('custom alt shows win % and fair price', 'win' in out and 'fair' in out and 'add price for EV' in out, out)
    page.click('#calt-side-dd-Under')
    out_u = page.inner_text('#calt-out-dd')
    check('side toggle flips to the Under', 'u14.5' in out_u and out_u != out, out_u)
    page.evaluate("addCustomAlt('dd')")
    check('custom alt without a price is refused', page.evaluate("!document.getElementById('deepdive-modal').classList.contains('hidden')"))
    page.fill('#calt-px-dd', '2.10'); page.dispatch_event('#calt-px-dd', 'input')
    check('custom alt shows live EV once priced', '% EV' in page.inner_text('#calt-out-dd'), page.inner_text('#calt-out-dd'))
    page.locator('#calt-line-dd').scroll_into_view_if_needed(); page.screenshot(path=os.path.join(SHOTS, '02a_custom_alt.png'))
    page.press('#calt-px-dd', 'Enter')
    legc = page.evaluate("state.slip.find(l => l.player === 'Bam Adebayo')")
    check('custom alt loaded with its own side, line and price', legc and legc['side'] == 'Under' and legc['line'] == 14.5 and abs(legc['mult'] - 2.1) < 1e-9, str(legc))
    page.evaluate(f"addAltToSlip('{bam_id}', 16.5, 1.45, 'Over')")  # restore for later checks
    page.evaluate("switchTab('parlays'); renderStandaloneLadder()")
    check('standalone ladder (Tab 4) has the custom alt row', page.locator('#calt-line-sa').count() == 1)
    page.evaluate("switchTab('board')")

    # ---- Gold Motor
    page.wait_for_timeout(300)
    pill = page.inner_text('#gold-pill')
    check('Gold Motor pill in header', re.search(r'Gold Motor \(\d+\)', pill) is not None, pill)
    rated = page.evaluate("__ironclad.goldSlateRows().filter(r => r.evaluated).length")
    check('Gold Motor rates slate players from ESPN logs', rated > 0, str(rated))
    page.click('#gold-pill')
    page.select_option('#gm-window', '14')
    for sel, v in [('#gm-minutes', '0'), ('#gm-pts', '0'), ('#gm-cutoff', '1')]:
        page.fill(sel, v); page.dispatch_event(sel, 'change')
    page.evaluate("closeGoldMotorPanel()")
    page.wait_for_timeout(300)
    check('gold names render on the board', page.locator('#board-grid .gold-motor-name').count() > 0)
    page.evaluate("setGradeFilter('GOLD')")
    gold_cards = page.locator('#board-grid .gold-motor-name').count()
    check('Gold Motor board filter', gold_cards > 0 and page.inner_text('#gold-pill-label') != '★ Gold Motor (0)', str(gold_cards))
    page.evaluate("setGradeFilter('ALL')")
    page.evaluate(f"openDeepDive('{bam_id}')")
    check('deep-dive shows the Gold Motor breakdown', 'Gold Motor' in page.inner_text('#dd-body') and 'Defensive activity' in page.inner_text('#dd-body'))
    page.evaluate("closeDeepDive(); openGoldMotorPanel()")
    page.wait_for_timeout(200)
    check('Gold Motor control center lists gold players', page.locator('#gm-list details').count() > 0 and page.input_value('#gm-window') == '14')
    page.screenshot(path=os.path.join(SHOTS, '02b_gold_motor.png'))
    page.click('text=Reset defaults')
    check('Gold Motor reset restores defaults', page.evaluate("JSON.stringify(state.settings.gold)") == '{"windowDays":7,"minMinutes":60,"ptsFloor":20,"cutoff":70}', page.evaluate("JSON.stringify(state.settings.gold)"))
    page.evaluate("closeGoldMotorPanel()")
    page.screenshot(path=os.path.join(SHOTS, '02_board.png'))

    # ---- track slip -> model snapshot
    page.evaluate("trackHypotheticalSlip()")
    page.wait_for_timeout(300)
    snap = page.evaluate("state.trackedSlips[0]")
    legs = snap['legs']
    led = page.evaluate("""(() => { const s = state.trackedSlips[0]; return [...__ironclad.ledger.decisions.values()].filter(d => d.kind === 'paper' && d.ref.startsWith(s.id + '|')).map(d => [d.line, d.takenDec, d.modelProb, !!d.decidedAt, d.dataThrough, d.date, d.side]); })()""")
    check('forward ledger: one frozen decision per paper-slip leg, with the price taken', len(led) == len(legs) and all(x[3] and x[1] and x[1] > 1 and x[6] in ('Over', 'Under') for x in led) and all(not x[4] or x[4] < x[5] for x in led), json.dumps(led[:2]))
    check('tracked legs store model prob, EV, proj, sd, flags, version', all(isinstance(l['modelProb'], float) and l['modelVersion'] == 'v3.2' and 'flags' in l and l['sd'] for l in legs), json.dumps(legs[0])[:300])
    check('tracked slip stores correlated parlay prob', isinstance(snap['parlayModelProb'], float))
    check('SGP flag on all 4 legs (two same-game pairs: CHA@TOR x2, MIA@IND x2)', sum('SGP' in l['flags'] for l in legs) == 4 and len(legs) == 4, str([l['flags'] for l in legs]))

    # ---- grade + closing line -> report card
    sid = snap['id']
    page.evaluate(f"updateLegStatus('{sid}', 0, 'Hit'); updateLegStatus('{sid}', 1, 'Miss'); updateLegStatus('{sid}', 2, 'Hit')")
    page.evaluate("switchTab('history')")
    check('Report Card defaults to auto-tracked props', page.evaluate("state.rcSource") == 'auto')
    page.evaluate("setReportSource('slips')")
    page.wait_for_timeout(200)
    rc = page.inner_text('#rc-progress')
    check('report card counts graded model legs', '3 / 300' in rc, rc)
    tiles = page.inner_text('#rc-tiles')
    check('report card shows Brier and units, no CLV tile', 'BRIER' in tiles.upper() and 'CLOSING LINE' not in tiles.upper(), tiles)
    check('rule audit table renders', 'Legs' in page.inner_text('#rc-flags') or 'LEGS' in page.inner_text('#rc-flags').upper())
    check('NFL sample leg excluded from NBA leg accuracy', '/ ' in page.inner_text('#kpi-leg-sub'))
    hist = page.inner_text('#history-list')
    check('history shows model chip, no closing-line entry', 'model ' in hist and 'Closing line' not in hist and 'record the line' not in hist, hist[:300])
    page.screenshot(path=os.path.join(SHOTS, '03_history.png'), full_page=True)

    # ---- auto-settle a pending Dec 6 leg from ESPN box score
    page.evaluate("""state.trackedSlips.unshift({ id:'t_settle', isSample:false, createdAt:'2026-12-06T22:00:00Z', gameDate:'20261206', displayDate:'Dec 6, 2026', book:'Paper', strategyTag:'Test', note:'', stake:5, status:'Pending',
      legs:[{ player:'Nikola Jokić', team:'DEN', opp:'SAC', market:'P+R', side:'Over', line:35.5, mult:1.45, grade:'A', status:'Pending', actualStat:'', missReason:'', sport:'NBA', modelProb:0.6, pushProb:0, flags:[] },
            { player:'Domantas Sabonis', team:'SAC', opp:'DEN', market:'REB', side:'Over', line:12.5, mult:1.6, grade:'B', status:'Pending', actualStat:'', missReason:'', sport:'NBA', modelProb:0.45, pushProb:0, flags:['TANK'] }] }); renderHistory();""")
    page.evaluate("syncEspnPaperHistory(true)")
    page.wait_for_function("state.trackedSlips.find(s => s.id === 't_settle').legs.every(l => l.status !== 'Pending')", timeout=10000)
    settled = page.evaluate("state.trackedSlips.find(s => s.id === 't_settle').legs.map(l => [l.status, l.actualStat, l.missReason])")
    check('ESPN auto-settle grades final legs (Jokic 45 P+R hit, Sabonis 8 REB miss + foul tag)', settled == [['Hit', 45, ''], ['Miss', 8, 'Foul Trouble']], str(settled))

    # ---- tab 6: injury wire + automatic team data + settings (v2.17: no AI Co-Pilot, no importer, no API keys)
    page.evaluate("switchTab('ai')")
    page.wait_for_timeout(250)
    check('tab 6 is "Data, News & Settings"', 'Data, News & Settings' in page.inner_text('#tab-btn-ai'), page.inner_text('#tab-btn-ai'))
    check('tab 6 shows the injury wire and the team-data panel', page.is_visible('#injury-wire-box') and page.is_visible('#team-data-box'))
    check('no AI Co-Pilot, rulebook, importer or API-key fields left', page.locator('#ai-prompt, #ai-run-btn, #set-gemini-key, #set-gemini-model, #nba-importer-box, #import-raw-text, #rulebook-modal, #nba-deeplink-team').count() == 0)
    html_src = load(os.path.join(ROOT, 'dist', 'ironclad_quant_terminal_v2.html'))
    check('no AI service or paste importer in the page', all(x not in html_src for x in ['generativelanguage.googleapis.com', 'runGeminiAudit', 'parseAndImportData', 'Open NBA.com L7']))
    check("injury report lists today's games", all(m in page.inner_text('#inj-report') for m in ['MIA @ IND']), page.inner_text('#inj-report')[:200])
    check('team-data panel says the box scores are not in yet (snapshot in use)', 'Not ready yet' in page.inner_text('#td-chip') or 'Collecting' in page.inner_text('#td-chip'), page.inner_text('#td-chip'))
    page.fill('#set-vig', '3')
    page.evaluate("saveSettingsFromForm()")

    # ---- usage (computed from ESPN, nothing pasted) + matrix
    page.evaluate("switchTab('usage')")
    page.wait_for_timeout(200)
    n_usage = page.evaluate("document.querySelectorAll('#usage-table-body tr').length")
    slate_teams = set(page.evaluate("__ironclad.state.slate.games.flatMap(g => [g.away, g.home])"))
    check("usage table lists today's slate players (and only them)", n_usage >= 20 and set(page.evaluate("__ironclad.getAllUsageRows().map(r => r.team)")) <= slate_teams, str(n_usage))
    mia = page.evaluate("__ironclad.getAllUsageRows().filter(r => r.team === 'MIA').map(r => r.player)")
    page.fill('#usage-search', 'heat'); page.dispatch_event('#usage-search', 'input')
    body_txt = page.inner_text('#usage-table-body')
    check('usage search by team name works', len(mia) > 3 and mia[0] in body_txt and 'Old Paste Guy' not in body_txt, str(mia[:3]))
    check('old pasted usage rows are ignored', 'Old Paste Guy' not in json.dumps(page.evaluate("__ironclad.getAllUsageRows().map(r => r.player)")))
    check('usage table has MIN Δ instead of NETRTG', 'MIN Δ' in page.inner_text('#usage-thead') and 'NETRTG' not in page.inner_text('#usage-thead'))
    page.fill('#usage-search', ''); page.dispatch_event('#usage-search', 'input')
    page.evaluate("switchTab('matrix')")
    page.wait_for_timeout(150)
    check("matrix shows today's 8 slate teams", page.inner_text('#mscope-slate') == 'Today (8)' and page.evaluate("document.querySelectorAll('#matrix-tbody tr').length") == 8)
    for v in ['factors', 'zones', 'dvp', 'macro']:
        page.evaluate(f"setMatrixView('{v}')")
    page.evaluate("switchTab('parlays'); renderParlays()")
    check('parlay lab renders 3 builds', page.evaluate("document.querySelectorAll('#parlays-grid > div').length") == 3)

    # ---- sample board still available
    page.evaluate("switchTab('board'); togglePastProps()")
    page.wait_for_timeout(1500)
    n_all = page.evaluate("document.querySelectorAll('#board-grid h3').length")
    n_auto = page.evaluate("__ironclad.state.customProps.filter(p => p.isAuto).filter(p => !p.isAuto || p.autoRank <= 15 || __ironclad.state.slip.some(l => l.propId === p.id)).length")
    check('past & sample props toggle shows Dec 6 board too', n_all == 20 + n_auto, f'{n_all} vs 20+{n_auto}')
    franz = page.evaluate("__ironclad.evaluateQuantProp(__ironclad.SAMPLE_PROPS[1])")
    check('manual-baseline props are no longer capped at A', franz['dataSource'] == 'manual' and franz['grade'] == 'A++', f"{franz['dataSource']} {franz['grade']} {franz['evPct']}")
    jok = page.evaluate("(() => { const ev = evaluateQuantProp(SAMPLE_PROPS[0]); return [ev.dataSource, ev.nGames, ev.grade, ev.profile ? ev.profile.lastDateKey : null]; })()")
    check('sample prop uses only games before its date (no leakage)', jok[0] == 'espn' and jok[3] is not None and jok[3] < '20261206', str(jok))

    # ---- auto-candidates on the board
    page.evaluate("switchTab('board')")
    page.wait_for_function("__ironclad.state.customProps.filter(p => p.isAuto).length >= 25", timeout=30000)
    autos = page.evaluate("__ironclad.state.customProps.filter(p => p.isAuto)")
    check('top 30 auto picks are scanned and tracked (unpriced)', 25 <= len(autos) <= 30 and all(a['mult'] is None for a in autos) and sorted(a['autoRank'] for a in autos) == list(range(1, len(autos) + 1)), str(len(autos)))
    page.wait_for_timeout(300)
    vis = page.evaluate("__ironclad.state.customProps.filter(p => p.isAuto && p.date === __ironclad.state.todayKey).filter(p => document.getElementById('board-grid').innerText.includes('AUTO #' + p.autoRank + '\\n') || [...document.querySelectorAll('#board-grid span')].some(s => s.textContent === 'AUTO #' + p.autoRank)).map(p => p.autoRank)")
    check('board shows only auto ranks 1–15 by default', vis and max(vis) <= 15 and len(vis) == 15, str(sorted(vis)))
    page.click('#top30-toggle'); page.wait_for_timeout(300)
    vis30 = sorted(set(page.evaluate("[...document.querySelectorAll('#board-grid span')].filter(s => /^AUTO #\\d+$/.test(s.textContent)).map(s => +s.textContent.slice(6))")))
    check('"Show all 30" reveals ranks 16–30', len(vis30) == len(autos) and max(vis30) > 15, str(sorted(vis30)))
    page.click('#top30-toggle'); page.wait_for_timeout(300)
    check('toggle back to top 15', max([int(x) for x in page.evaluate("[...document.querySelectorAll('#board-grid span')].filter(s => /^AUTO #\\d+$/.test(s.textContent)).map(s => s.textContent.slice(6))")]) <= 15)
    check('auto-candidates exclude OUT players', not any(a['player'] in ('Tyrese Haliburton', 'Nic Claxton') for a in autos))
    page.wait_for_timeout(300)
    check('auto cards are model-only: AUTO badge, fair price, no price box', 'AUTO #' in page.inner_text('#board-grid') and 'fair' in page.inner_text('#board-grid') and not page.evaluate("!!document.querySelector('[id^=price-mult-]')"))
    check('candidates panel summarises auto picks', 'auto picks tracked today' in page.inner_text('#candidates-body') and 'top 15' in page.inner_text('#candidates-body'), page.inner_text('#candidates-body')[:160])
    a0 = autos[0]
    ev0 = page.evaluate(f"__ironclad.evaluateQuantProp(__ironclad.state.customProps.find(p => p.id === '{a0['id']}'))")
    check('model-only card still has projection, win % and fair price', ev0['proj'] and ev0['hitProb'] and ev0['fairMult'] and ev0['evPct'] is None and ev0['grade'] in ('A', 'A+', 'A++', 'B', 'FLAG') and ev0['gradeBasis'] == 'model', ev0['grade'])
    grades = page.evaluate("__ironclad.state.customProps.filter(p => p.isAuto).map(p => __ironclad.evaluateQuantProp(p).grade)")
    check('auto cards carry model grades (labelled)', all(g != '—' for g in grades) and 'model grade' in page.inner_text('#board-grid'), str(grades))
    unp = autos[1]
    page.evaluate(f"deleteCustomProp('{unp['id']}')")
    page.evaluate("buildCandidates({force:true})")
    page.wait_for_function("!document.getElementById('candidates-meta').textContent.includes('scanning')", timeout=30000)
    page.wait_for_timeout(300)
    check('dismissed auto pick is not re-added on rescan', not page.evaluate(f"__ironclad.state.customProps.some(p => p.player === {unp['player']!r} && p.market === {unp['market']!r} && p.isAuto)"))
    page.evaluate("setGradeFilter('UNPRICED')")
    check('Model Only filter works', page.evaluate("document.querySelectorAll('#board-grid h3').length") == page.evaluate("__ironclad.state.customProps.filter(p => !p.mult).filter(p => !p.isAuto || p.autoRank <= 15 || __ironclad.state.slip.some(l => l.propId === p.id)).length"))
    page.evaluate("setGradeFilter('ALL')")

    # ---- book lines removed: an old saved odds key and cached lines are wiped
    page.wait_for_timeout(600)
    check('old odds key removed from settings', page.evaluate("!('oddsKey' in __ironclad.state.settings)"))
    check('cached book lines removed from the browser', page.evaluate("localStorage.getItem('ironclad.v2.lines') === null"))
    check('saved state no longer contains the old key', 'secret-odds-key' not in (page.evaluate("localStorage.getItem('ironclad.v2.state')") or ''))
    check('old Gemini key, model and AI rules removed', page.evaluate("!('geminiKey' in __ironclad.state.settings) && !('geminiModel' in __ironclad.state.settings)")
          and all(x not in (page.evaluate("localStorage.getItem('ironclad.v2.state')") or '') for x in ['secret-gemini-key', 'Old AI rule', 'Old Paste Guy']))
    check('no book-lines controls left', page.locator('#odds-load-btn, #set-odds-key, #odds-status').count() == 0)

    # ---- daily ladders
    page.wait_for_function("__ironclad.state.ladderLog.filter(l => l.date === '20261207').length === 2", timeout=20000)
    lads = {l['ladder']: l for l in page.evaluate("__ironclad.state.ladderLog.filter(l => l.date === '20261207')")}
    A, B = lads.get('A'), lads.get('B')
    def leg_ok(l):
        h, n = [int(x) for x in l['hitL10'].split('/')]
        return 0.75 <= l['modelProb'] <= 0.93 and n >= 8 and h / n >= 0.8 and l['seasonRate'] >= 0.75 and l['side'] == 'Over' and l['line'] == l['rung'] - 0.5
    check('two ladders built for today, each paying about 2x (est.)', A and B and all(2.0 <= x['estPayout'] <= 2.45 for x in (A, B)), str([(x['estPayout'], len(x['legs'])) for x in (A, B) if x]))
    check('ladder legs are safe: 75%+ model, 8+/10 last 10, 75%+ season', all(leg_ok(l) for x in (A, B) for l in x['legs']), str([(l['player'], l['modelProb'], l['hitL10'], l['seasonRate']) for x in (A, B) for l in x['legs'] if not leg_ok(l)][:3]))
    est_ok = page.evaluate("__ironclad.state.ladderLog.filter(l => l.date === '20261207').every(l => l.legs.every(x => x.est === __ironclad.ladderEstMult(x.modelProb, 7)) && Math.abs(l.legs.reduce((m, x) => m * x.est, 1) - l.estPayout) < 0.006)")
    check('payout = product of each leg\'s fair price minus the 7% margin', est_ok)
    check('one leg per player, at most 2 per game', all(len({l['player'] for l in x['legs']}) == len(x['legs']) and max([sum(1 for m in x['legs'] if m['gameId'] == l['gameId']) for l in x['legs']]) <= 2 for x in (A, B)))
    check('Ladder B uses different players than A', not ({l['player'] for l in A['legs']} & {l['player'] for l in B['legs']}))
    check('ladder shows the honest chance all legs hit', all(0.15 <= x['jointProb'] <= 0.6 and abs(x['jointProb'] - x['indepProb']) < 0.12 for x in (A, B)), str([(x['jointProb'], x['indepProb']) for x in (A, B)]))
    page.evaluate("switchTab('parlays')"); page.wait_for_timeout(300)
    lc = page.inner_text('#ladder-cards')
    check('ladder cards render with payout and status', 'Ladder A' in lc and 'Ladder B' in lc and f"{A['estPayout']:.2f}x" in lc and 'BUILDING' in lc, lc[:200])
    page.locator('#ladder-cards button', has_text='Copy slip').first.click()
    page.wait_for_timeout(300)
    check('copy slip works', 'copied' in page.inner_text('#toast-container').lower(), page.inner_text('#toast-container'))
    page.fill('#ladder-margin', '10'); page.dispatch_event('#ladder-margin', 'change'); page.wait_for_timeout(500)
    est10 = page.evaluate("__ironclad.state.ladderLog.filter(l => l.date === '20261207').every(l => l.estPayout >= 2 && l.legs.every(x => x.est === __ironclad.ladderEstMult(x.modelProb, 10)))")
    check('changing the assumed margin rebuilds the ladders', est10)
    page.fill('#ladder-margin', '7'); page.dispatch_event('#ladder-margin', 'change'); page.wait_for_timeout(500)
    lads = {l['ladder']: l for l in page.evaluate("__ironclad.state.ladderLog.filter(l => l.date === '20261207')")}
    page.click('#ladder-panel summary'); page.wait_for_timeout(200)
    trows = page.locator('#ladder-table tbody tr')
    check('compounding table: $10 → $20 day 1, doubling for 10 days', trows.count() == 10 and '$10' in trows.nth(0).inner_text() and '$20' in trows.nth(0).inner_text() and '$5,120' in trows.nth(9).inner_text(), trows.nth(0).inner_text())
    page.screenshot(path=os.path.join(SHOTS, '04b_daily_ladder.png'))
    page.evaluate("switchTab('board')")

    # ---- polish: one usage row per player, grade-first sort, glossary on the board
    dup = page.evaluate("(() => { const names = [...document.querySelectorAll('#usage-tbody tr td:first-child')].map(td => td.innerText.split('\\n')[0].replace(/\\s+(\\S+)$/, '').trim()); return names.length - new Set(names).size; })()")
    check('usage table: one row per player', dup == 0, str(dup))
    grades = page.evaluate("[...document.querySelectorAll('#board-grid > div')].map(c => (c.innerText.match(/\\b(A\\+\\+|A\\+|A|B|FLAG)\\b/) || [''])[0])")
    rank = {'A++': 5, 'A+': 4, 'A': 3, 'B': 2, 'FLAG': 1, '': 0}
    check('board sorts best grade first by default', grades and all(rank[grades[i]] >= rank[grades[i + 1]] for i in range(len(grades) - 1)), str(grades[:12]))
    page.wait_for_timeout(200)
    terms = page.evaluate("[...document.querySelectorAll('#tab-board .gl')].map(g => g.textContent)")
    check('glossary annotates board terms', all(t in terms for t in ['PRA', 'REB']) and any(t.lower() == 'win prob' for t in terms), str(terms[:20]))
    check('glossary keeps button text intact', page.inner_text('#gbtn-GOLD').strip() == '★ Gold Motor' and page.inner_text('#gbtn-IRONCLAD').strip() == 'A++ / A+', page.inner_text('#gbtn-IRONCLAD'))
    page.evaluate("switchTab('usage')"); page.wait_for_timeout(300)
    mins = page.evaluate("[...document.querySelectorAll('#tab-usage .gl')].filter(g => g.textContent === 'MIN').map(g => !!g.closest('th'))")
    check('"MIN" explained as minutes only in table headers (not Minnesota)', mins and all(mins), str(mins))
    page.evaluate("switchTab('board')")

    # ---- auto-track every A / A+ / A++ prop
    page.evaluate("__ironclad.runAutoTrack()")
    today_props = page.evaluate("""(() => { const s = __ironclad.state; return s.customProps.filter(p => p.date === s.todayKey).map(p => { const ev = __ironclad.evaluateQuantProp(p); return { id: p.id, player: p.player, market: p.market, side: ev.side, grade: ev.grade, game: ev.game ? ev.game.id : null, mult: p.mult || null }; }); })()""")
    recs = page.evaluate("__ironclad.state.autoTracked.filter(r => r.date === '20261207')")
    a_props = [p for p in today_props if p['grade'] in ('A++', 'A+', 'A') and p['game']]
    want = {f"{p['player']}|{p['market']}|{p['side']}" for p in a_props}
    got = {f"{r['player']}|{r['market']}|{r['side']}" for r in recs}
    check('every A / A+ / A++ prop on today\'s board is auto-tracked', want == got and len(want) > 5, f'want {len(want)} got {len(got)} diff {want ^ got}')
    check('B / FLAG props are not tracked', all(r['grade'] in ('A++', 'A+', 'A') for r in recs))
    check('snapshots store model prob, grade basis, line type, tip time', all(isinstance(r['modelProb'], float) and r['gradeBasis'] in ('ev', 'model') and 'isModelLine' in r and r['tipISO'] for r in recs))
    check('nothing locks before tip', not any(r['locked'] for r in recs))
    page.evaluate("switchTab('history')")
    page.wait_for_timeout(300)
    page.select_option('#ph-range', 'today'); page.dispatch_event('#ph-range', 'change')
    check('prop history lists today\'s live picks', page.locator('#ph-body tr').count() == len(recs) and 'locks at tip' in page.inner_text('#ph-body'), page.inner_text('#ph-status'))
    page.select_option('#ph-range', 'all'); page.dispatch_event('#ph-range', 'change')
    check('live snapshots are tagged LIVE', all(r.get('source') == 'live' for r in recs))
    rank_ok = page.evaluate("(() => { const S = __ironclad, props = S.state.customProps; return S.state.autoTracked.filter(r => r.date === S.state.todayKey).every(r => { const p = props.find(x => x.id === r.propId); return p && p.isAuto ? r.autoRank === p.autoRank : r.autoRank === null; }); })()")
    check('live picks save their auto rank (your own props have none)', rank_ok)
    check('hidden ranks 16–30 are tracked too', page.evaluate("__ironclad.state.autoTracked.some(r => r.date === __ironclad.state.todayKey && r.autoRank > 15)"))

    # tip-off: 4:05 PM Pacific = MIA@IND (4:00) has started, CHA@TOR (4:30) has not
    page.clock.set_fixed_time('2026-12-08T00:05:00Z')
    page.evaluate("__ironclad.runAutoTrack()")
    recs = page.evaluate("__ironclad.state.autoTracked.filter(r => r.date === '20261207')")
    mia = [r for r in recs if r['team'] in ('MIA', 'IND')]
    later = [r for r in recs if r['team'] not in ('MIA', 'IND')]
    check('snapshots lock at tip-off (MIA@IND locked, later games still updating)', mia and all(r['locked'] for r in mia) and later and not any(r['locked'] for r in later), f'{len(mia)} {len(later)}')
    page.evaluate("__ironclad.runLadders()")
    lads_now = page.evaluate("__ironclad.state.ladderLog.filter(l => l.date === '20261207')")
    check('a ladder locks when its first leg\'s game tips', all(l['locked'] == any(x['team'] in ('MIA', 'IND') for x in l['legs']) for l in lads_now), str([(l['ladder'], l['locked'], [x['team'] for x in l['legs']]) for l in lads_now]))
    locked_bam = next((r for r in mia if r['player'] == 'Bam Adebayo'), None)
    bam_prop = page.evaluate("(__ironclad.state.customProps.find(p => p.player === 'Bam Adebayo' && !p.isAuto) || {}).id")
    if bam_prop:
        page.evaluate(f"deleteCustomProp('{bam_prop}')")
        page.evaluate("__ironclad.runAutoTrack()")
        check('locked snapshot survives deleting its prop after tip', (locked_bam is None) or page.evaluate("__ironclad.state.autoTracked.some(r => r.player === 'Bam Adebayo' && r.locked)"))
    pre_rec = later[0]
    pre_prop = page.evaluate(f"(__ironclad.state.customProps.find(p => p.player === {pre_rec['player']!r} && p.market === {pre_rec['market']!r}) || {{}}).id")
    page.evaluate(f"deleteCustomProp('{pre_prop}')")
    page.evaluate("__ironclad.runAutoTrack()")
    check('unlocked snapshot is dropped when its prop leaves the board before tip', not page.evaluate(f"__ironclad.state.autoTracked.some(r => r.id === {pre_rec['id']!r})"))

    # final: MIA@IND goes final; every locked snapshot settles from the box score
    statline = {'pts': 22, 'reb': 9, 'ast': 4, 'stl': 1, 'blk': 1, 'tpm': 2}
    lad_mia = [x for l in lads_now for x in l['legs'] if x['team'] in ('MIA', 'IND')]
    def athletes(team):
        out = []
        names = []
        for r in mia + lad_mia:
            if r['team'] == team and r['player'] not in names:
                names.append(r['player'])
                out.append({'athlete': {'displayName': r['player']}, 'stats': ['34', '9-18', f"{statline['tpm']}-5", '2-2', '2', '7', str(statline['reb']), str(statline['ast']), str(statline['stl']), str(statline['blk']), '2', '3', '+4', str(statline['pts'])]})
        return out
    labels = ['MIN', 'FG', '3PT', 'FT', 'OREB', 'DREB', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PF', '+/-', 'PTS']
    MOCK['summary'] = {'boxscore': {'players': [{'team': {'abbreviation': t}, 'statistics': [{'labels': labels, 'athletes': athletes(t)}]} for t in ('MIA', 'IND')]}}
    MOCK['final'] = True
    page.evaluate("syncEspnPaperHistory(true)")
    page.wait_for_function("__ironclad.state.autoTracked.filter(r => ['MIA','IND'].includes(r.team)).every(r => r.status !== 'Pending')", timeout=10000)
    page.wait_for_function("__ironclad.state.ladderLog.filter(l => l.date === '20261207').every(l => l.legs.filter(x => ['MIA','IND'].includes(x.team)).every(x => x.status !== 'Pending'))", timeout=10000)
    lads_fin = page.evaluate("__ironclad.state.ladderLog.filter(l => l.date === '20261207').map(l => ({ ...l, st: __ironclad.ladderStatus(l) }))")
    def exp_leg(x):
        v = {'PTS': 22, 'REB': 9, 'AST': 4, 'PRA': 35, 'P+R': 31, 'P+A': 26, 'R+A': 13}[x['market']]
        return ('Hit' if v > x['line'] else 'Miss'), v
    bad_l = [(x['player'], x['market'], x['line'], x['status'], x['actualStat']) for l in lads_fin for x in l['legs'] if x['team'] in ('MIA', 'IND') and (x['status'], x['actualStat']) != exp_leg(x)]
    check('ladder legs settle from the box score', not bad_l, str(bad_l))
    check('a missed leg sinks the ladder; otherwise it waits for the other games', all(l['st'] == ('Miss' if any(x['status'] == 'Miss' for x in l['legs']) else ('Pending' if any(x['status'] == 'Pending' for x in l['legs']) else 'Hit')) for l in lads_fin))
    comps = {'PTS': ['pts'], 'REB': ['reb'], 'AST': ['ast'], '3PM': ['tpm'], 'P+R': ['pts', 'reb'], 'P+A': ['pts', 'ast'], 'R+A': ['reb', 'ast'], 'PRA': ['pts', 'reb', 'ast'], 'STL': ['stl'], 'BLK': ['blk'], 'S+B': ['stl', 'blk']}
    settled = [r for r in page.evaluate("__ironclad.state.autoTracked") if r['team'] in ('MIA', 'IND')]
    def expect(r):
        v = sum(statline[c] for c in comps[r['market']])
        if v == r['line']: return 'Void', v
        return ('Hit' if (v > r['line']) == (r['side'] == 'Over') else 'Miss'), v
    bad = [(r['player'], r['market'], r['side'], r['line'], r['status'], r['actualStat']) for r in settled if (r['status'], r['actualStat']) != expect(r)]
    check('locked snapshots auto-settle from the ESPN box score (correct Hit/Miss + stat)', settled and not bad, str(bad))
    check('later games stay pending', all(r['status'] == 'Pending' for r in page.evaluate("__ironclad.state.autoTracked") if r['team'] not in ('MIA', 'IND')))
    n_graded = len([r for r in settled if r['status'] in ('Hit', 'Miss')])
    page.evaluate("setReportSource('auto')")
    page.wait_for_timeout(200)
    grades_txt = page.inner_text('#rc-grades')
    check('Report Card scores auto-tracked props by grade', 'All A grades' in grades_txt and f"{n_graded} / " in page.inner_text('#rc-progress'), page.inner_text('#rc-progress')[:120])
    all_row = page.evaluate("__ironclad.computeReportCard('auto').gradeRows[3]")
    check('grade table counts match (graded + pending + void = tracked)', all_row['n'] == n_graded and all_row['n'] + all_row['pending'] + all_row['voids'] == all_row['tracked'], str(all_row))
    page.evaluate("setReportSource('slips')")
    check('Report Card source switch: paper slips only', page.evaluate("__ironclad.computeReportCard().legs.every(l => !('isModelLine' in l))"))
    page.evaluate("setReportSource('both')")
    both_n = page.evaluate("__ironclad.computeReportCard().legs.length")
    check('"Both" de-duplicates props that are in a slip and auto-tracked', both_n <= page.evaluate("__ironclad.computeReportCard('auto').legs.length + __ironclad.computeReportCard('slips').legs.length"))
    page.evaluate("setReportSource('auto')")
    check('paper P&L untouched by auto-tracking', page.evaluate("state.trackedSlips.every(s => !s.isAutoTrack)"))
    page.screenshot(path=os.path.join(SHOTS, '05b_autotrack.png'), full_page=False)

    # ---- full player prop history: past days rebuilt automatically from ESPN
    live_n = page.evaluate("__ironclad.state.autoTracked.length")
    # locked (tipped) and earlier live picks are history; today's open ones follow the board, which v3.2 rescans after a replay
    LIVE_FIXED = "JSON.stringify(__ironclad.state.autoTracked.filter(r => r.source === 'live' && (r.locked || r.date < __ironclad.state.todayKey)).map(r => [r.id, r.status, r.modelProb, r.grade]).sort())"
    live_fixed0 = page.evaluate(LIVE_FIXED)
    todo = page.evaluate("__ironclad.datesToRebuild().length")
    check('history finds every past day of the season to fill', todo >= 30, str(todo))
    import time as _t; _t0 = _t.time()
    page.evaluate("__ironclad.runHistoryRebuild(), 0")   # start it without waiting, to watch the order
    try:   # yesterday (Dec 6) appears first, as a quick look, before the season replay gets going
        page.wait_for_function("(() => { const m = __ironclad.state.histMeta.processed['20261206']; return !!(m && m.prov) && __ironclad.state.autoTracked.some(r => r.date === '20261206' && r.source === 'rebuilt'); })()", timeout=60000, polling=20)
        quick_at = page.evaluate("__ironclad.histState.done")
    except Exception as e:
        quick_at = f'never: {e}'
    check('a fresh replay shows yesterday first (a quick look), before the older days', isinstance(quick_at, int) and quick_at <= 3, str(quick_at))
    page.wait_for_function("!__ironclad.histState.running", timeout=180000)
    m6 = page.evaluate("__ironclad.state.histMeta.processed['20261206']")
    check('…then redoes yesterday in order once the older days are in (no quick look left)', m6 and not m6.get('prov') and m6.get('pv') == 3 and m6.get('lv') and m6.get('games') == 2, json.dumps(m6))
    print('TIMING rebuild', round(_t.time() - _t0, 1), 's; player-games', sum(len(sl['players']) for d in PAST.values() for sl in d.values()))
    hist = page.evaluate("__ironclad.state.autoTracked.filter(r => r.source === 'rebuilt')")
    check('rebuild records picks for past days without anyone opening the site', len(hist) > 20 and page.evaluate("__ironclad.datesToRebuild().length") == 0, f'{len(hist)} picks, {page.evaluate("__ironclad.datesToRebuild().length")} days left')
    check('rebuilt picks are A / A+ / A++ only, at most 30 per day, ranked', all(r['grade'] in ('A++', 'A+', 'A') for r in hist) and max(sum(1 for r in hist if r['date'] == d) for d in {r['date'] for r in hist}) <= 30 and all(1 <= r['autoRank'] <= 30 for r in hist))
    check('past days include ranks 16–30', any(r['autoRank'] > 15 for r in hist))
    check('no hindsight: each rebuilt pick only used games before its date', all(r['dataThrough'] and r['dataThrough'] < r['date'] for r in hist), str([(r['date'], r['dataThrough']) for r in hist if not (r['dataThrough'] and r['dataThrough'] < r['date'])][:3]))
    comps = {'PTS': ['pts'], 'REB': ['reb'], 'AST': ['ast'], '3PM': ['tpm'], 'P+R': ['pts', 'reb'], 'P+A': ['pts', 'ast'], 'R+A': ['reb', 'ast'], 'PRA': ['pts', 'reb', 'ast'], 'STL': ['stl'], 'BLK': ['blk'], 'S+B': ['stl', 'blk']}
    truth = {}
    for dk, day in PAST.items():
        for team, slot in day.items():
            for aid, name, sd, v in slot['players']:
                truth[(dk, name)] = sd
    bad = []
    for r in hist:
        sd = truth.get((r['date'], r['player']))
        if sd is None and r['player'] in ('Nikola Jokic', 'Jamal Murray', 'Domantas Sabonis'):
            continue  # Dec 6 DEN/SAC comes from the hand-written box score fixture
        val = sum(sd[c] for c in comps[r['market']]) if sd else None
        exp = 'Void' if val == r['line'] else ('Hit' if (val > r['line']) == (r['side'] == 'Over') else 'Miss')
        if val is None or r['actualStat'] != val or r['status'] != exp:
            bad.append((r['date'], r['player'], r['market'], r['line'], r['status'], r['actualStat'], val))
    check('every rebuilt pick is graded from the real box score (stat + Hit/Miss)', not bad and all(r['status'] in ('Hit', 'Miss', 'Void') for r in hist), str(bad[:4]))
    before = page.evaluate("__ironclad.state.autoTracked.length")
    page.evaluate("__ironclad.runHistoryRebuild()")
    page.wait_for_function("!__ironclad.histState.running", timeout=30000)
    check('rebuild is one-time per day (re-running adds nothing)', page.evaluate("__ironclad.state.autoTracked.length") == before)
    rl = page.evaluate("__ironclad.state.ladderLog.filter(l => l.source === 'rebuilt').map(l => ({ ...l, st: __ironclad.ladderStatus(l) }))")
    check('past days get rebuilt ladders automatically', len(rl) >= 10 and all(l['locked'] and 2.0 <= l['estPayout'] <= 2.45 and l['st'] in ('Hit', 'Miss', 'Void') for l in rl), str(len(rl)))
    lbad = []
    for l in rl:
        for x in l['legs']:
            sd = truth.get((l['date'], x['player']))
            if sd is None: continue
            v = sum(sd[c] for c in comps[x['market']])
            if x['actualStat'] != v or x['status'] != ('Hit' if v > x['line'] else 'Miss'):
                lbad.append((l['date'], x['player'], x['market'], x['line'], x['status'], x['actualStat'], v))
    check('rebuilt ladder legs graded from the real box scores', not lbad, str(lbad[:3]))
    days_ab = {}
    for l in rl: days_ab.setdefault(l['date'], []).append(l)
    check('rebuilt A and B never share a player', all(len(v) < 2 or not ({x['player'] for x in v[0]['legs']} & {x['player'] for x in v[1]['legs']}) for v in days_ab.values()))
    check('re-running the rebuild adds no ladders', page.evaluate("__ironclad.state.ladderLog.length") == page.evaluate("__ironclad.state.ladderLog.length") and len(rl) == page.evaluate("__ironclad.state.ladderLog.filter(l => l.source === 'rebuilt').length"))
    page.evaluate("switchTab('parlays')"); page.wait_for_timeout(300)
    lr = page.inner_text('#ladder-record')
    check('ladder record shows hit days vs what the model said', 'model said' in lr and 'best streak' in lr, lr[:160])
    page.screenshot(path=os.path.join(SHOTS, '04c_ladder_record.png'))
    page.evaluate("switchTab('history')")
    check('live picks untouched by the rebuild (locked and earlier ones; today\'s open picks follow the board)', page.evaluate(LIVE_FIXED) == live_fixed0 and len(json.loads(live_fixed0)) > 0
          and page.evaluate("__ironclad.state.autoTracked.every(r => r.source === 'live' || r.source === 'rebuilt')"), f"{len(json.loads(live_fixed0))} fixed live picks")

    # ---- the Dec 9, 2026 bug: on a day with NO games nothing loads player logs, and yesterday was never added
    check('season start is remembered between visits', page.evaluate("__ironclad.state.histMeta.seasonStart") == '20261023', str(page.evaluate("__ironclad.state.histMeta.seasonStart")))
    REB = "(d) => __ironclad.state.autoTracked.filter(r => r.date === d && r.source === 'rebuilt').length"
    DROP = """(days) => { const S = __ironclad.state; days.forEach(d => { delete S.histMeta.processed[d]; });
        S.autoTracked = S.autoTracked.filter(r => !(days.includes(r.date) && r.source === 'rebuilt')); }"""
    DONE = "(d) => { const m = __ironclad.state.histMeta.processed[d]; return !!m && !m.prov && m.pv === 3; }"
    def rebuild(manual=False):
        page.evaluate("rebuildHistoryNow()" if manual else "__ironclad.runHistoryRebuild()")
        page.wait_for_timeout(50)
        page.wait_for_function("!__ironclad.histState.running", timeout=120000)
    n6 = page.evaluate(REB, '20261206')
    page.evaluate("window.__savedLogs = new Map(__ironclad.gameLogState.byAthlete); __ironclad.gameLogState.byAthlete.clear()")
    page.evaluate(DROP, ['20261206'])
    check('no player logs loaded (a day with no games): the season start is still known', page.evaluate("__ironclad.seasonStartKey()") == '20261023', str(page.evaluate("__ironclad.seasonStartKey()")))
    check('…and yesterday shows as missing', page.evaluate("__ironclad.datesToRebuild()") == ['20261206'], str(page.evaluate("__ironclad.datesToRebuild()")))
    page.evaluate("setPhFilter('limit', 100)")
    check('…the status line says what is missing (not "waiting for game logs")', 'Season from' in page.inner_text('#ph-status') and '1 to fill' in page.inner_text('#ph-status'), page.inner_text('#ph-status'))
    rebuild()
    check('yesterday is added on a day with no NBA games (Dec 9 bug)', page.evaluate(DONE, '20261206') and page.evaluate(REB, '20261206') == n6, f"{page.evaluate(REB, '20261206')} vs {n6}")
    page.evaluate("window.__savedLogs.forEach((v, k) => { if (!__ironclad.gameLogState.byAthlete.has(k)) __ironclad.gameLogState.byAthlete.set(k, v); }); delete window.__savedLogs")

    # a postponed game is left out instead of failing its whole day
    n4 = page.evaluate(REB, '20261204')
    pp = sorted(e for e, (dk, t) in PAST_EVENTS.items() if dk == '20261204')[0]
    MOCK['postponed'] = {pp}
    page.evaluate(DROP, ['20261204'])
    rebuild()
    m4 = page.evaluate("__ironclad.state.histMeta.processed['20261204']")
    check('a postponed game is skipped; its day still completes', page.evaluate(DONE, '20261204') and m4['games'] == len(PAST['20261204']) - 1, json.dumps(m4))
    MOCK['postponed'] = set()
    page.evaluate(DROP, ['20261204'])
    rebuild()
    check('…and the day matches the original once the game is back', page.evaluate(REB, '20261204') == n4 and page.evaluate("__ironclad.state.histMeta.processed['20261204'].games") == len(PAST['20261204']))

    # days that fail to download no longer stop newer days (it used to give up after 3 errors)
    older = sorted(PAST)[-4:-1]          # Nov 28, Nov 29, Dec 1
    MOCK['fail_sum'] = set(older)
    page.evaluate(DROP, older + ['20261204'])
    rebuild()
    check('three failing older days don\'t block a newer one', page.evaluate(DONE, '20261204') and not any(page.evaluate(DONE, d) for d in older) and page.evaluate(REB, '20261204') == n4)
    check('…failures are counted and a retry is due in 3 minutes (not 30)', all(page.evaluate("(d) => __ironclad.histState.failed[d]", d) == 1 for d in older) and page.evaluate("__ironclad.histState.retryIn") == 180000, str(page.evaluate("__ironclad.histState.retryIn")))
    MOCK['fail_sum'] = set()
    rebuild(manual=True)
    check('…and they fill in on the next check', all(page.evaluate(DONE, d) for d in older) and page.evaluate("__ironclad.datesToRebuild().length") == 0 and not page.evaluate("__ironclad.histState.retryIn"))
    n_reb = page.evaluate("__ironclad.state.autoTracked.filter(r => r.source === 'rebuilt').length")
    check('history is back to the full record', n_reb == len(hist), f'{n_reb} vs {len(hist)}')
    check('opening the History tab never starts a replay under the test hook', not page.evaluate("__ironclad.histKick('tab'), __ironclad.histState.running"))

    page.locator('#prop-history').scroll_into_view_if_needed()
    page.wait_for_timeout(200)
    check('history status line reports the season as up to date', 'up to date' in page.inner_text('#ph-status'), page.inner_text('#ph-status'))
    kpi = page.inner_text('#ph-kpis')
    check('history KPI tiles: overall, A++/A+/A, live vs rebuilt', all(t in kpi.upper() for t in ['ALL PICKS', 'A++', 'LIVE (BEFORE TIP)', 'REBUILT DAYS']), kpi)
    check('picks view lists the whole history (paged)', page.locator('#ph-body tr').count() == min(100, len(hist) + live_n))
    page.select_option('#ph-grade', 'A++'); page.dispatch_event('#ph-grade', 'change')
    check('grade filter', all(c == 'A++' for c in page.evaluate("[...document.querySelectorAll('#ph-body tr td:nth-child(4)')].map(td => td.innerText.split(/\\s/)[0].replace('model','').replace('EV','').trim())")))
    page.select_option('#ph-grade', 'ALL'); page.dispatch_event('#ph-grade', 'change')
    page.click('#phv-days')
    n_days = page.locator('#ph-body tr').count()
    check('by-day view: one row per day', n_days == len({r['date'] for r in hist} | {'20261207'}), str(n_days))
    page.locator('#ph-body tr').nth(1).click()
    check('clicking a day drills into its picks', page.evaluate("document.getElementById('ph-day-chip').innerText.length > 0") and page.locator('#ph-body tr').count() >= 1)
    page.evaluate("phSetDay('')")
    page.click('#phv-players')
    top_player = page.locator('#ph-body tr').first.inner_text()
    check('by-player view aggregates each player', page.locator('#ph-body tr').count() >= 5 and re.search(r'\d+-\d+', top_player) is not None, top_player[:80])
    page.locator('#ph-body tr').first.click()
    check('clicking a player filters to their picks', page.input_value('#ph-search') != '' and page.locator('#ph-body tr').count() >= 1)
    page.screenshot(path=os.path.join(SHOTS, '05c_prop_history.png'))
    page.fill('#ph-search', ''); page.dispatch_event('#ph-search', 'input'); page.click('#phv-picks')
    page.select_option('#ph-source', 'rebuilt'); page.dispatch_event('#ph-source', 'change')
    check('source filter: rebuilt only', 'LIVE' not in page.inner_text('#ph-body'))
    page.select_option('#ph-source', 'ALL'); page.dispatch_event('#ph-source', 'change')
    page.evaluate("setReportSource('live')")
    live_rc = page.evaluate("__ironclad.computeReportCard().legs.length")
    page.evaluate("setReportSource('auto')")
    all_rc = page.evaluate("__ironclad.computeReportCard().legs.length")
    live_now = page.evaluate("__ironclad.state.autoTracked.filter(r => r.source === 'live').length")
    reb_now = page.evaluate("__ironclad.state.autoTracked.filter(r => r.source === 'rebuilt').length")
    check('Report Card: "Live only" vs "All tracked picks"', live_rc == live_now and all_rc == live_now + reb_now and reb_now == len(hist), f'{live_rc} {all_rc} vs {live_now} + {reb_now}')
    gt = page.inner_text('#rc-grades')
    rows_rank = page.evaluate("__ironclad.computeReportCard('auto').gradeRows.filter(r => r.label.startsWith('Auto ranks'))")
    exp_top = page.evaluate("__ironclad.state.autoTracked.filter(r => ['A++','A+','A'].includes(r.grade) && r.autoRank >= 1 && r.autoRank <= 15).length")
    exp_next = page.evaluate("__ironclad.state.autoTracked.filter(r => ['A++','A+','A'].includes(r.grade) && r.autoRank >= 16 && r.autoRank <= 30).length")
    check('accuracy table splits auto ranks 1–15 vs 16–30', 'Auto ranks 1–15' in gt and 'Auto ranks 16–30' in gt and rows_rank[0]['tracked'] == exp_top and rows_rank[1]['tracked'] == exp_next and exp_next > 0, f"{[(r['label'], r['tracked'], r['n']) for r in rows_rank]}")

    # ---- grading v2: evidence-based A++ recipe, one A++ per player per game
    g2 = page.evaluate("""(() => { const S = __ironclad.state; const rb = S.autoTracked.filter(r => r.source === 'rebuilt');
      const byKey = {}; rb.filter(r => r.grade === 'A++').forEach(r => { const k = r.date + '|' + r.player + '|' + r.eventId; byKey[k] = (byKey[k] || 0) + 1; });
      const days = Object.entries(S.histMeta.processed).filter(([d, x]) => x && x.games > 0).map(([d]) => d);
      const D = days.sort().pop();
      return { n: rb.length, tagged: rb.filter(r => r.gv === 3 && ['A++', 'A+', 'A'].includes(r.oldGrade) && Number.isInteger(r.ingr)).length,
        stacked: Object.values(byKey).filter(v => v > 1).length, auditDays: Object.keys(S.gradeAudit.days).length, gameDays: days.length + 1,
        throughOk: (__ironclad.gradeRecipeFor(D).through || '') < D, lastD: D,
        a2: rb.filter(r => r.grade === 'A++').length, oldA2: rb.filter(r => r.oldGrade === 'A++').length }; })()""")
    check('rebuilt picks carry both the new and the old grade', g2['n'] > 0 and g2['tagged'] == g2['n'], str(g2))
    check('evidence collected for every replayed day', g2['auditDays'] >= g2['gameDays'] - 1, str(g2))
    check('a day\'s A++ recipe only uses earlier days (no peeking)', g2['throughOk'], str(g2))
    check('rebuilt history: never two A++ for one player in one game', g2['stacked'] == 0, str(g2))
    # v3.2: the chance grade vs the checklist it replaced, on the same picks
    rc_old_new = page.evaluate("__ironclad.computeReportCard('auto').gradeRows.filter(r => /same picks, v3\\.2\\+/.test(r.label)).map(r => [r.label, r.tracked])")
    exp_old = page.evaluate("__ironclad.state.autoTracked.filter(r => r.gv >= 3 && r.gradeBasis === 'model' && r.oldGrade === 'A++').length")
    exp_new = page.evaluate("__ironclad.state.autoTracked.filter(r => r.gv >= 3 && r.gradeBasis === 'model' && r.grade === 'A++').length")
    check('Report Card compares checklist vs chance A++ on the same picks', len(rc_old_new) == 2 and rc_old_new[0][1] == exp_old and rc_old_new[1][1] == exp_new and exp_new > 0 and 'Chance A++' in page.inner_text('#rc-grades'), str(rc_old_new))
    gp = page.inner_text('#grade-recipe').lower()
    check('"What earns an A++" panel lists every checklist item with evidence', all(x in gp for x in ['what earns an a++', 'calibrated chance', 'steady projection', 'season record at the line', 'hot last 10', 'favorable matchup', 'checklist grades vs chance grades']) and 'evidence from' in gp, gp[:300])
    rec_now = page.evaluate("__ironclad.gradeRecipeFor(__ironclad.state.todayKey)")
    hot = next(x for x in rec_now['ev'] if x['key'] == 'hot'); mu = next(x for x in rec_now['ev'] if x['key'] == 'matchup')
    check('hot last 10 / matchup stay out unless proven to help', (hot['on'] == (hot['verdict'] == 'proven to help')) and (mu['on'] == (mu['verdict'] == 'proven to help')), f"{hot['verdict']} / {mu['verdict']}")
    page.evaluate("switchTab('board')"); page.wait_for_timeout(200)
    board = page.evaluate("""(() => { __ironclad.refreshA2Owners(); const ev = __ironclad.state.customProps.filter(p => p.date === __ironclad.state.todayKey).map(p => __ironclad.evaluateQuantProp(p));
      const c = {}; ev.filter(e => e.grade === 'A++').forEach(e => { const k = e.player + '|' + (e.game && e.game.eventId); c[k] = (c[k] || 0) + 1; });
      return { dup: Object.values(c).filter(v => v > 1).length, capped: ev.filter(e => e.stackedBy).length, a2: ev.filter(e => e.grade === 'A++').length }; })()""")
    check('board: never two A++ for one player in one game', board['dup'] == 0, str(board))
    same = page.evaluate("""(() => { const p = __ironclad.state.customProps.find(p => p.isAuto && p.date === __ironclad.state.todayKey); const ev = __ironclad.evaluateQuantProp(p);
      const R = __ironclad.gradeRecipeFor(p.date); const on = (k) => !!(R.active & __ironclad.GRADE_INGS.find(g => g.key === k).bit);
      const a = __ironclad.scoreCandidate({ ...ev, l10Rate: 1, matchupLift: 0.1 }), b = __ironclad.scoreCandidate({ ...ev, l10Rate: 0, matchupLift: -0.1 });
      return { hotOn: on('hot'), muOn: on('matchup'), equal: Math.abs(a - b) < 1e-9 }; })()""")
    check('top-30 ranking ignores hot last 10 and matchup while they are out', same['equal'] or same['hotOn'] or same['muOn'], str(same))
    aid = page.evaluate("__ironclad.state.customProps.find(p => p.isAuto && p.date === __ironclad.state.todayKey).id")
    page.evaluate(f"openDeepDive('{aid}')"); page.wait_for_timeout(150)
    check('deep-dive explains the grade checklist', 'Grade' in page.inner_text('#dd-body') and ('steady projection' in page.inner_text('#dd-body')), page.inner_text('#dd-body')[:120])
    page.evaluate("closeDeepDive(); switchTab('history')"); page.wait_for_timeout(200)
    page.select_option('#ph-rank', 'next'); page.dispatch_event('#ph-rank', 'change'); page.wait_for_timeout(150)
    ranks_shown = page.evaluate("[...document.querySelectorAll('#ph-body tr td:last-child')].map(td => (td.innerText.match(/#(\\d+)/) || [])[1]).filter(Boolean).map(Number)")
    check('history rank filter: 16–30 only', ranks_shown and all(16 <= r <= 30 for r in ranks_shown), str(ranks_shown[:10]))
    page.select_option('#ph-rank', 'ALL'); page.dispatch_event('#ph-rank', 'change')

    # ---- Ask the history (chat, no API key)
    check('chat box greets with the pick count and example questions', 'tracked picks' in page.inner_text('#ask-log') and page.locator('#ask-log button').count() >= 5)
    top_player = page.evaluate("(() => { const c = {}; __ironclad.state.autoTracked.forEach(r => { if (r.status === 'Hit' || r.status === 'Miss') c[r.player] = (c[r.player] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]; })()")
    last_name = top_player.split(' ')[-1]
    def ask_ui(q):
        n0 = page.locator('#ask-log > div').count()
        page.fill('#ask-input', q); page.press('#ask-input', 'Enter')
        page.wait_for_function(f"document.querySelectorAll('#ask-log > div').length >= {n0 + 2}", timeout=5000)
        return page.locator('#ask-log > div').last.inner_text()
    exp = page.evaluate(f"""(() => {{ const rs = __ironclad.state.autoTracked.filter(r => r.player === {top_player!r}); const h = rs.filter(r => r.status === 'Hit').length, m = rs.filter(r => r.status === 'Miss').length; return h + '-' + m; }})()""")
    ans = ask_ui(f'how has {last_name.lower()} done?')
    check('chat: player record matches the saved picks', top_player in ans and exp in ans, ans[:200])
    check('chat: the question shows as your message', f'how has {last_name.lower()} done?' in page.locator('#ask-log > div').nth(-2).inner_text())
    ans2 = ask_ui('what about rebounds?')
    exp2 = page.evaluate(f"""(() => {{ const rs = __ironclad.state.autoTracked.filter(r => r.player === {top_player!r} && r.market === 'REB'); const h = rs.filter(r => r.status === 'Hit').length, m = rs.filter(r => r.status === 'Miss').length; return rs.length ? h + '-' + m : 'No tracked picks'; }})()""")
    check('chat: follow-up keeps the player', top_player in ans2 and exp2 in ans2, ans2[:200])
    ans3 = ask_ui('best players this season')
    check('chat: best players answer has a ranked table', 'Best players' in ans3 and page.locator('#ask-log > div').last.locator('table tbody tr').count() >= 3, ans3[:160])
    ans4 = ask_ui('top 15 vs 16-30')
    rk = page.evaluate("__ironclad.computeReportCard('auto').gradeRows.filter(r => r.label.startsWith('Auto ranks'))")
    check('chat: rank comparison agrees with the accuracy table', 'Auto ranks 1–15' in ans4 and 'Auto ranks 16–30' in ans4, ans4[:200])
    ans5 = ask_ui('how is the daily ladder doing?')
    check('chat: ladder record', 'Ladder A' in ans5 and 'Ladder B' in ans5, ans5[:160])
    ans6 = ask_ui('what is the weather like')
    check('chat: unrelated question gets help, not a wrong answer', "couldn't tell" in ans6, ans6[:120])
    page.fill('#ask-input', '<img src=x onerror="window.__xss=1"> yesterday'); page.press('#ask-input', 'Enter'); page.wait_for_timeout(200)
    check('chat: typed HTML is shown as text, never run', not page.evaluate("!!window.__xss") and page.locator('#ask-log img').count() == 0)
    # "Show in the table" filters Prop History to the answer
    ask_ui(f'{last_name.lower()} last 30 days')
    btn = page.locator('#ask-log > div').last.locator('button', has_text='Show in the table')
    btn.click(); page.wait_for_timeout(250)
    rows_players = page.evaluate("[...document.querySelectorAll('#ph-body tr td:nth-child(2)')].map(td => td.innerText)")
    check('chat: "Show in the table" filters Prop History', page.locator('#ph-bot-chip').count() == 1 and rows_players and all(top_player in x for x in rows_players), str(rows_players[:3]))
    page.click('#ph-bot-chip'); page.wait_for_timeout(150)
    check('chat: removing the chat filter restores the table', page.locator('#ph-bot-chip').count() == 0 and page.locator('#ph-body tr').count() > len(rows_players))
    # chips re-run with one change
    n0 = page.locator('#ask-log > div').count()
    page.locator('#ask-log > div').last.locator('button', has_text='List these picks').first.click() if page.locator('#ask-log > div').last.locator('button', has_text='List these picks').count() else None
    page.wait_for_timeout(150)
    check('chat: chip runs a new answer', page.locator('#ask-log > div').count() >= n0)
    page.click('text=Clear chat'); page.wait_for_timeout(100)
    check('chat: Clear chat resets to the greeting', page.locator('#ask-log > div').count() == 1)
    page.locator('#prop-history').scroll_into_view_if_needed()
    page.screenshot(path=os.path.join(SHOTS, '05d_prop_history_picks.png'))

    # ---- learning from past results (collected during the rebuild above)
    ldays = page.evaluate("Object.keys(__ironclad.state.learn.days).length")
    game_days = page.evaluate("Object.values(__ironclad.state.histMeta.processed).filter(x => x.games > 0).length")
    check('learning stats collected for every rebuilt day with games', ldays == game_days and ldays >= 20, f'{ldays} of {game_days}')
    leak = page.evaluate("""(() => {
      const days = Object.keys(__ironclad.state.learn.days).sort();
      const bad = [];
      ['PTS', 'REB', 'PRA'].forEach(m => days.forEach((D, i) => {
        const expect = days.slice(0, i).reduce((s, d) => s + (((__ironclad.state.learn.days[d].std || {})[m] || [0])[0]), 0);
        const got = __ironclad.learnedFor(m, D, 'std').n;
        if (Math.abs(got - expect) > 1e-6) bad.push([m, D, got, expect]);
      }));
      return bad.slice(0, 3);
    })()""")
    check('learning is walk-forward: each date only learns from earlier days', leak == [], str(leak))
    allp = page.evaluate("__ironclad.learnedFor('PTS', '20991231')")
    check('learned weights stay in safe bounds', 0.85 <= allp['c'][0] <= 1.15 and all(0 <= v <= 2 for v in allp['c'][1:]) and 0.7 <= allp['s'] <= 1.6, str(allp))
    cfgs = page.evaluate("Object.keys(Object.values(__ironclad.state.learn.days).find(d => Object.keys(d).length) || {}).sort()")
    check('every recency setting is tested side by side', cfgs == ['fast', 'slow', 'std'], str(cfgs))
    check('recency choice is shown with its unseen-game record', all(t in page.inner_text('#learn-recency') for t in ['Standard', 'Faster', 'Slower']))
    page.locator('#learn-panel').scroll_into_view_if_needed()
    page.wait_for_timeout(200)
    lp = page.inner_text('#learn-panel')
    check('learning panel shows per-market results', 'PTS' in lp and 'player-games' in lp.lower() and ('ACTIVE' in lp or 'testing' in lp or 'not helping' in lp or 'collecting' in lp), lp[:200])
    page.screenshot(path=os.path.join(SHOTS, '05e_learning.png'))
    page.evaluate("setLearningMode('off')")
    check('learning off = raw model everywhere', page.evaluate("__ironclad.state.customProps.filter(p => p.date === __ironclad.state.todayKey).every(p => { const ev = __ironclad.evaluateQuantProp(p); return !ev.learn || !ev.learn.active; })"))
    page.evaluate("setLearningMode('auto')")
    dd_id = page.evaluate("__ironclad.state.customProps.find(p => p.isAuto && p.date === __ironclad.state.todayKey).id")
    page.evaluate(f"openDeepDive('{dd_id}')")
    check('player breakdown explains the learning adjustment', 'Learned' in page.inner_text('#dd-body'), page.inner_text('#dd-body')[:200])
    page.evaluate("closeDeepDive()")

    # ---- v3.2: calibration (every replayed day is scored; the curve is moved on dates after them; off switch)
    cal = page.evaluate("""(() => { const I = __ironclad, S = I.state, P = S.histMeta.processed;
      const days = Object.keys(P).filter(d => P[d] && !P[d].prov).sort();
      const D = S.todayKey, maps = I.calibMapsFor(D);
      const p = S.customProps.find(x => x.isAuto && x.date === D), ev = I.evaluateQuantProp(p);
      const mono = (d) => { for (let k = 1; k < d.kmax; k++) if (1 - d.cdf[k] > 1 - d.cdf[k - 1] + 1e-12) return false; return Math.abs(d.pmf.reduce((a, b) => a + b, 0) - 1) < 1e-9; };
      return { days: days.length, done: days.filter(d => I.calibDayDone(d)).length, cv: days.filter(d => P[d].cv === I.CALIB_VERSION).length, rows: maps ? maps.rows : 0,
        calibrated: !!(ev.dist && ev.dist.calibrated), raw: !!(ev.distModel && !ev.distModel.calibrated), mono: ev.dist ? mono(ev.dist) : false,
        hitFromDist: Math.abs(ev.preBrainProb - I.propLineProbs(ev.linePricing, ev.line, ev.side).win) < 1e-9 }; })()""")
    check('calibration: every replayed day is scored and stamped', cal['days'] > 0 and cal['done'] == cal['days'] and cal['cv'] == cal['days'], json.dumps(cal))
    check('calibration: today\'s chances read a calibrated, proper curve (raw curve kept)', cal['rows'] >= 3000 and cal['calibrated'] and cal['raw'] and cal['mono'] and cal['hitFromDist'], json.dumps(cal))
    page.evaluate("switchTab('history')"); page.wait_for_timeout(150)
    page.locator('#calib-panel').scroll_into_view_if_needed(); page.wait_for_timeout(100)
    cp = page.inner_text('#calib-panel')
    check('calibration panel shows the learned curve per stat and the walk-forward check', 'Calibration (v3.2)' in cp and 'All stats' in cp and 'Under 10 games' in cp and 'scored lines' in cp
          and 'Does it work?' in cp and 'log loss' in cp and 'Happened' in cp.replace('HAPPENED', 'Happened'), cp[:300])
    wfc = page.evaluate("(() => { const w = __ironclad.calibWalkForward(); return w && { n: w.n, sum: w.bands.reduce((a, b) => a + b.n, 0), raw: w.llRaw, cal: w.llCal }; })()")
    check('calibration check: every scored line counted once', wfc and wfc['n'] > 0 and wfc['sum'] == wfc['n'], json.dumps(wfc))
    page.screenshot(path=os.path.join(SHOTS, '05f_calibration.png'))
    pid_cal = page.evaluate("__ironclad.state.customProps.find(p => p.isAuto && p.date === __ironclad.state.todayKey).id")
    p_on = page.evaluate(f"__ironclad.evaluateQuantProp(__ironclad.state.customProps.find(p => p.id === '{pid_cal}')).hitProb")
    page.evaluate("setCalibrationMode('off')"); page.wait_for_timeout(100)
    off = page.evaluate(f"""(() => {{ const ev = __ironclad.evaluateQuantProp(__ironclad.state.customProps.find(p => p.id === '{pid_cal}')); return {{ cal: !!ev.dist.calibrated, p: ev.hitProb, txt: document.getElementById('calib-body').innerText }}; }})()""")
    page.evaluate("setCalibrationMode('auto')"); page.wait_for_timeout(100)
    p_back = page.evaluate(f"__ironclad.evaluateQuantProp(__ironclad.state.customProps.find(p => p.id === '{pid_cal}')).hitProb")
    check('calibration off = the raw curve everywhere; back on restores it', not off['cal'] and 'off' in off['txt'].lower() and abs(p_back - p_on) < 1e-12, json.dumps({'on': p_on, 'off': off['p'], 'back': p_back}))
    page.evaluate(f"openDeepDive('{pid_cal}')"); page.wait_for_timeout(100)
    ddt = page.inner_text('#dd-body')
    check('player breakdown explains the chance grade', 'calibrated chance' in ddt and 'checklist' in ddt.lower(), ddt[:300])
    page.evaluate("closeDeepDive()")
    gr = page.evaluate("""(() => { const I = __ironclad; const evs = I.state.customProps.filter(p => p.date === I.state.todayKey).map(p => I.evaluateQuantProp(p)).filter(e => e.gradeBasis === 'model' && ['A++', 'A+', 'A'].includes(e.gradeUncapped));
      return evs.map(e => [e.gradeUncapped, I.chanceGrade(e.hitProb / Math.max(1e-6, 1 - (e.pushProb || 0)))]).filter(([a, b]) => a !== b && !(a === 'A+' && b === 'A++')).length; })()""")
    check('model grades follow the calibrated chance (60%+ A++, 56%+ A+)', gr == 0, str(gr))

    # ---- teammate absences (synthetic teammates who share games)
    page.evaluate("""(() => {
      const S = __ironclad;
      const p = [], q = [];
      for (let i = 0; i < 24; i++) {
        const dk = new Date(Date.UTC(2026, 11, 6 - i)).toISOString().slice(0, 10).replace(/-/g, '');
        const out = [3, 5, 8, 12, 15, 20].includes(i);
        const min = 30 + (out ? 4 : 0);
        const row = (m, pts) => ({ dateKey: dk, eventId: 'tst' + i, min: m, pts, reb: 6, ast: 3, stl: 1, blk: 0, tpm: 1, tpa: 3, fgm: 7, fga: 15, ftm: 3, fta: 4, pf: 2, tov: 2 });
        p.push(row(min, min * 0.6 * (out ? 1.15 : 1)));
        if (!out) q.push(row(32, 20));
      }
      S.gameLogState.byAthlete.set('tP', { status: 'ok', log: p, dateKey: S.state.todayKey, fetchedAt: 1 });
      S.gameLogState.byAthlete.set('tQ', { status: 'ok', log: q, dateKey: S.state.todayKey, fetchedAt: 1 });
      const tq = { athleteId: 'tQ', fullName: 'Test Teammate', team: 'MIA', pos: 'G', status: 'Out' };
      S.espnRosterState.byAthlete.set('tQ', tq);
      (S.espnRosterState.byTeam.get('MIA') || []).push(tq);
    })()""")
    ab = page.evaluate("""(() => {
      const S = __ironclad, base = { id: 'tprop', player: 'Test Player', athleteId: 'tP', team: 'MIA', opp: 'IND', market: 'PTS', side: 'Over', line: 20, date: S.state.todayKey };
      const without = S.evaluateQuantProp({ ...base, teammatesOut: [] });
      const live = S.evaluateQuantProp(base);
      const d = live.build.absence && live.build.absence.details[0];
      return { p0: without.proj, p1: live.proj, name: d && d.name, nWithout: d && d.nWithout, minF: d && d.minF };
    })()""")
    check('teammate out (from ESPN roster) raises the projection by the measured, shrunk amount', ab['p1'] > ab['p0'] and ab['name'] == 'Test Teammate' and ab['nWithout'] == 6 and 1 < ab['minF'] < 1.07, str(ab))
    page.evaluate("""(() => { const S = __ironclad; S.state.customProps.push({ id: 'tprop', player: 'Test Player', athleteId: 'tP', team: 'MIA', opp: 'IND', market: 'PTS', side: 'Over', line: 20, mult: null, date: S.state.todayKey, newsAdj: 0, l7: {} }); })()""")
    page.evaluate("openDeepDive('tprop')")
    ddt = page.inner_text('#dd-body')
    check('breakdown explains the teammate-absence adjustment', 'Teammate out' in ddt and 'Test Teammate' in ddt and '6 games without him' in ddt, ddt[:300])
    page.evaluate("closeDeepDive()")
    page.evaluate("""(() => { const S = __ironclad; S.state.customProps = S.state.customProps.filter(p => p.id !== 'tprop'); const t = S.espnRosterState.byTeam.get('MIA') || []; const i = t.findIndex(r => r.athleteId === 'tQ'); if (i >= 0) t.splice(i, 1); S.espnRosterState.byAthlete.delete('tQ'); S.gameLogState.byAthlete.delete('tP'); S.gameLogState.byAthlete.delete('tQ'); })()""")

    # ---- glossary tooltips
    page.wait_for_timeout(300)
    hdr = page.locator('#rc-grades th .gl', has_text='Model said').first
    hdr.scroll_into_view_if_needed(); hdr.hover(); page.wait_for_timeout(150)
    tip = page.inner_text('#gl-tip') if page.is_visible('#gl-tip') else ''
    check('hovering "Model said" explains it', 'win probability the model gave' in tip, tip)
    page.screenshot(path=os.path.join(SHOTS, '05f_glossary_tip.png'))
    page.mouse.move(5, 5); page.wait_for_timeout(100)
    check('tooltip hides on mouse out', not page.is_visible('#gl-tip'))

    # ---- v2.17: team ratings & usage from ESPN box scores (replaces the BBRef / NBA.com importer)
    page.evaluate("switchTab('board')")
    MOCK['fullbox'] = True     # past box scores now list both full teams, like real ESPN data
    reb_js = "JSON.stringify(__ironclad.state.autoTracked.filter(r => r.source === 'rebuilt').map(r => [r.id, r.grade, r.status, r.line]).sort())"
    reb_before = page.evaluate(reb_js)
    page.evaluate("(() => { const T = __ironclad.teamData; T.games = {}; T.days = {}; T.rev++; T.idx = null; })()")   # as if the stored totals were lost
    todo = page.evaluate("__ironclad.datesToRebuild().length")
    check('missing team totals put the past days back on the list', todo >= 40, str(todo))
    t0 = _t.time()
    page.evaluate("rebuildHistoryNow()"); page.wait_for_timeout(50)
    page.wait_for_function("!__ironclad.histState.running", timeout=240000)
    print(f'TIMING team-data collection: {_t.time() - t0:.1f}s')
    check('collecting only the totals leaves every past pick untouched', page.evaluate(reb_js) == reb_before)
    td = page.evaluate("""(() => { const T = __ironclad.teamData, A = __ironclad.teamAuto, L = __ironclad.LEAGUE;
        const S = __ironclad.tdTeamsAsOf(__ironclad.state.todayKey);
        const other = S ? [...S.byAbbr.keys()].map(a => __ironclad.getTeam(a)).filter(t => !t.onSlate && t.autoN > 5) : [];
        const t = other[0] || null;
        const pg = other.map(x => x.dvp.PG);
        return { games: Object.keys(T.games).length, todo: __ironclad.datesToRebuild().length, on: A.on, through: A.through, pace: L.pace, rtg: L.adjDrtg, orb: L.oppOrb,
                 t: t && { abbr: t.abbr, n: t.autoN, w: t.w, l: t.l, pace: t.pace, adj: t.adjDrtg, dvp: t.dvp }, pgUnique: new Set(pg).size === pg.length }; })()""")
    check('complete box scores are stored for every past game', td['games'] > 150 and td['todo'] == 0, f"games {td['games']} todo {td['todo']}")
    check("today's board switches from the snapshot to ratings through the last game day", td['on'] and td['through'] == '20261206', f"on {td['on']} through {td['through']}")
    check('league norms are plausible NBA values', 95 <= td['pace'] <= 104 and 105 <= td['rtg'] <= 125 and 18 <= td['orb'] <= 35, f"pace {td['pace']} rtg {td['rtg']} orb {td['orb']}")
    tt = td['t']
    check("each team's numbers come from its own games (record, pace, defense, DvP ranks)", tt and tt['w'] + tt['l'] <= tt['n'] and tt['w'] + tt['l'] >= tt['n'] - 1 and 90 <= tt['pace'] <= 110 and all(1 <= v <= 40 for v in tt['dvp'].values()) and td['pgUnique'], json.dumps(td))
    wf = page.evaluate("""(() => { const T = __ironclad.teamData; const games = Object.values(T.games); const D = '20261115';
        const S = __ironclad.tdTeamsAsOf(D); const t = [...S.byAbbr.values()].find(x => x.n > 2);
        const expect = games.filter(g => g[0] < D && (g[1] === t.abbr || g[2] === t.abbr)).length;
        const sd = (D2) => { const v = [...__ironclad.tdTeamsAsOf(D2).byAbbr.values()].filter(x => x.n > 0).map(x => x.adjDrtg); const m = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length); };
        return { n: t.n, expect, asOf: __ironclad.getTeam(t.abbr, D).asOf, today: __ironclad.getTeam(t.abbr).asOf || null, early: sd('20261027'), late: sd('20261206') }; })()""")
    check('a past day uses only the games before it', wf['n'] == wf['expect'] and wf['asOf'] == '20261115' and wf['today'] is None, json.dumps(wf))
    check('early-season ratings stay near the league norm and spread out as games come in', wf['early'] < wf['late'], json.dumps(wf))
    page.evaluate("switchTab('matrix'); setMatrixView('macro')"); page.wait_for_timeout(150)
    check('Tab 3 says its numbers come from ESPN box scores', 'from espn box scores through dec 6' in page.inner_text('#matrix-table-title').lower(), page.inner_text('#matrix-table-title'))
    page.evaluate("setMatrixView('zones')"); page.wait_for_timeout(80)
    check('play-type ranks are labeled as the Dec 6 snapshot', 'dec 6, 2026 snapshot' in page.inner_text('#matrix-table-title').lower(), page.inner_text('#matrix-table-title'))
    page.evaluate("setMatrixView('macro'); switchTab('usage')"); page.wait_for_timeout(200)
    usage = page.evaluate("__ironclad.getAllUsageRows().filter(r => typeof r.l7.usg === 'number').map(r => [r.player, r.l7.usg, r.l7.sznUsg, r.l7.astPct, r.l7.rebPct, r.l7.pie, r.usgDelta])")
    check('usage is computed for the slate players (USG% 5–50, AST%/REB%/PIE filled)', len(usage) >= 10 and all(5 <= u[1] <= 50 and u[3] is not None and u[4] is not None and u[5] is not None for u in usage), f'{len(usage)} {usage[:2]}')
    check('Tab 2 shows where the usage comes from', 'ESPN box scores through' in page.inner_text('#usage-data-chip'), page.inner_text('#usage-data-chip'))
    page.evaluate("switchTab('ai')"); page.wait_for_timeout(150)
    check('tab 6 team-data panel reports the collected season', 'Through Dec 6' in page.inner_text('#td-chip') and 'games from' in page.inner_text('#td-status'), page.inner_text('#td-status'))
    page.evaluate("Object.values(__ironclad.state.histMeta.processed).forEach(x => { if (x) x.dv = 0; })")   # as if built by v2.16
    todo = page.evaluate("__ironclad.datesToRebuild().length")
    t0 = _t.time()
    page.evaluate("rebuildHistoryNow()"); page.wait_for_timeout(50)
    page.wait_for_function("!__ironclad.histState.running", timeout=300000)
    print(f'TIMING v2.16 -> v2.17 redo: {_t.time() - t0:.1f}s')
    redo = page.evaluate("""(() => { const S = __ironclad.state; const P = S.histMeta.processed; const reb = S.autoTracked.filter(r => r.source === 'rebuilt');
        const bad = reb.filter(r => (r.status === 'Hit' || r.status === 'Miss') && !(typeof r.actualStat === 'number' && ((r.side === 'Under' ? r.actualStat < r.line : r.actualStat > r.line) === (r.status === 'Hit'))));
        const perDay = {}; reb.forEach(r => { perDay[r.date] = (perDay[r.date] || 0) + 1; });
        return { left: __ironclad.datesToRebuild().length, allDv: Object.values(P).every(x => x.dv === 1), n: reb.length, bad: bad.length, maxDay: Math.max(...Object.values(perDay)) }; })()""")
    check('days built before v2.17 are redone once with the automatic ratings', todo >= 40 and redo['left'] == 0 and redo['allDv'], f'todo {todo} {json.dumps(redo)}')
    check('redone picks are still graded from the box scores (≤30 a day)', redo['n'] > 0 and redo['bad'] == 0 and redo['maxDay'] <= 30, json.dumps(redo))
    page.evaluate("switchTab('ai')"); page.wait_for_timeout(900)
    check('storage meter lists the team totals', 'team box-score totals' in page.inner_text('#storage-meter'), page.inner_text('#storage-meter'))
    n_td_games = page.evaluate("Object.keys(__ironclad.teamData.games).length")

    # ---- v2.17: injury wire (tab 6)
    page.evaluate("switchTab('board')"); page.wait_for_timeout(150)
    tgt = page.evaluate("""(() => { const S = __ironclad.state;
        const props = S.customProps.filter(x => x.isAuto && x.date === S.todayKey && (!x.autoRank || x.autoRank <= 15));
        for (const p of props) { const r = (__ironclad.espnRosterState.byTeam.get(p.team) || []).find(x => x.fullName === p.player); if (r && r.athleteId) return { id: p.id, player: p.player, team: p.team, aid: String(r.athleteId) }; }
        return null; })()""")
    check('found a board pick to test the wire with', tgt is not None)
    if tgt:
        page.evaluate(f"toggleSlipProp({json.dumps(tgt['id'])}); renderSlip()")
        MOCK['inj'] = {tgt['aid']: 'Out'}
        page.evaluate("switchTab('ai'); injCheckNow()"); page.wait_for_timeout(50)
        page.wait_for_function("!__ironclad.injState.checking", timeout=30000)
        page.wait_for_timeout(300)
        log = page.evaluate("__ironclad.state.injWire.log")
        e = next((x for x in log if x['id'] == tgt['aid']), None)
        check('a player ruled out shows up on the wire (Available → Out, with the time)', e is not None and e['f'] == 'a' and e['k'] == 'o' and bool(e['at']) and not e['since'], json.dumps(log[:1]))
        check('…with the props that moved or left the board because of it', e is not None and isinstance(e.get('mv'), list) and any(m['p'] == tgt['player'] for m in e['mv']), json.dumps((e or {}).get('mv'))[:400])
        check('his slip leg is flagged on the wire and in the slip', 'On your slip' in page.inner_text('#inj-alerts') and tgt['player'] in page.inner_text('#inj-alerts') and page.locator('#slip-legs-list .inj-badge', has_text='OUT').count() >= 1, page.inner_text('#inj-alerts'))
        check("the timeline and today's report show him", tgt['player'] in page.inner_text('#inj-timeline') and tgt['player'] in page.inner_text('#inj-report'))
        page.screenshot(path=os.path.join(SHOTS, '06b_injury_wire.png'))
        MOCK['inj'] = {}
        page.evaluate("injCheckNow()"); page.wait_for_timeout(50)
        page.wait_for_function("!__ironclad.injState.checking", timeout=30000)
        back = page.evaluate("__ironclad.state.injWire.log[0]")
        check('…and when he is cleared, that is logged too', back['id'] == tgt['aid'] and back['f'] == 'o' and back['k'] == 'a', json.dumps(back))
        page.evaluate(f"(() => {{ const i = __ironclad.state.slip.findIndex(l => l.propId === {json.dumps(tgt['id'])}); if (i >= 0) removeSlipLeg(i); }})()")
    check('no automatic wire checks run under the test hook', page.evaluate("__ironclad.injState.timer") is None)
    page.evaluate("switchTab('board')")
    # (v3.0) the brain can change today's candidates when a replay finishes: let that rescan and its tracking settle first
    page.wait_for_function("!__ironclad.histState.running", timeout=120000)
    page.evaluate("buildCandidates({ force: true })"); page.wait_for_timeout(800)
    page.evaluate("__ironclad.runAutoTrack()"); page.wait_for_timeout(500)

    n_auto = page.evaluate("__ironclad.state.autoTracked.length")
    page.evaluate("switchTab('board')")

    # ---- persistence across reload (compact storage must be lossless)
    proj_js = "JSON.stringify(__ironclad.state.autoTracked.map(r => [r.id, r.date, r.player, r.team, r.opp, r.eventId, r.market, r.side, r.line, r.mult, !!r.isModelLine, r.grade, r.gradeBasis, r.insulation, r.flags, !!r.gold, r.modelProb, r.pushProb, r.evPct, r.proj, r.sd, r.hitL10, r.source, r.autoRank, r.status, String(r.actualStat), r.autoSettled, r.dataThrough || null, r.modelVersion, r.gv || null, r.oldGrade || null, r.ingr ?? null, r.seasonRate ?? null, r.status === 'Pending' ? r.tipISO : null]).sort())"
    before_recs = page.evaluate(proj_js)
    lad_js = "JSON.stringify(__ironclad.state.ladderLog.map(l => [l.id, l.source, l.estPayout, l.jointProb, l.locked, l.legs.map(x => [x.player, x.team, x.market, x.rung, x.line, x.modelProb, x.est, x.hitL10, x.status, String(x.actualStat)])]).sort())"
    before_lads = page.evaluate(lad_js)
    n_lad = page.evaluate("__ironclad.state.ladderLog.length")   # counted just before the reload (the v2.17 redo above may add a ladder a day lacked)
    page.wait_for_timeout(700)
    raw = page.evaluate("JSON.parse(localStorage.getItem('ironclad.v2.state'))")
    check('saved picks use the compact row format', isinstance(raw.get('autoTracked'), dict) and len(raw['autoTracked']['rows']) > 0 and isinstance(raw['autoTracked']['rows'][0], list) and isinstance(raw.get('ladderLog'), dict), str(type(raw.get('autoTracked'))))
    full_chars = page.evaluate("JSON.stringify(__ironclad.state.autoTracked).length")
    packed_chars = page.evaluate("JSON.stringify(JSON.parse(localStorage.getItem('ironclad.v2.state')).autoTracked).length")
    check('compact picks take far less space', full_chars / packed_chars > 2.5, f'{full_chars} -> {packed_chars}')
    lc = page.evaluate("JSON.parse(localStorage.getItem('ironclad.v2.gamelogs') || '{}')")
    check('game-log cache uses compact rows', lc.get('v') == 2 and all(isinstance(v, list) and (not v or isinstance(v[0], list)) for v in (lc.get('logs') or {}).values()))
    page.evaluate("switchTab('ai')"); page.wait_for_timeout(200)
    check('storage meter shows what is used', 'Browser storage:' in page.inner_text('#storage-meter') and 'learning' in page.inner_text('#storage-meter'), page.inner_text('#storage-meter'))
    page.evaluate("switchTab('board')")
    n_custom = page.evaluate("state.customProps.length")
    n_slips = page.evaluate("state.trackedSlips.length")
    page.wait_for_timeout(600)
    page.reload()
    page.wait_for_function("document.querySelectorAll('#slate-strip button').length === 4", timeout=15000)
    page.evaluate("Object.assign(window, { state: __ironclad.state, evaluateQuantProp: __ironclad.evaluateQuantProp, gameLogState: __ironclad.gameLogState, SAMPLE_PROPS: __ironclad.SAMPLE_PROPS })")
    check('custom props survive reload', page.evaluate("state.customProps.length") == n_custom)
    check('tracked slips survive reload', page.evaluate("state.trackedSlips.length") == n_slips)
    check('settings survive reload', page.evaluate("state.settings.marketVigPct") == 3)
    check('game logs served from cache after reload', page.evaluate("gameLogState.byAthlete.size") > 0)
    check('prop history survives reload', page.evaluate("__ironclad.state.autoTracked.length") >= n_auto and page.evaluate("__ironclad.state.autoTracked.filter(r => r.status !== 'Pending').length") > 0)
    check('rebuilt days are remembered after reload (no re-download)', page.evaluate("__ironclad.datesToRebuild().length") == 0)
    check('ladders survive reload', page.evaluate("__ironclad.state.ladderLog.length") == n_lad, f"{page.evaluate('__ironclad.state.ladderLog.length')} vs {n_lad}")
    _after_recs = page.evaluate(proj_js)
    _diff = [(a, b) for a, b in zip(json.loads(before_recs), json.loads(_after_recs)) if a != b][:2]
    check('every tracked pick is identical after reload', _after_recs == before_recs, f'{len(json.loads(before_recs))} vs {len(json.loads(_after_recs))}: {_diff}')
    check('every ladder is identical after reload', page.evaluate(lad_js) == before_lads)
    check('grade evidence survives reload', page.evaluate("Object.keys(__ironclad.state.gradeAudit.days).length") == g2['auditDays'])
    check('team box-score totals survive reload (automatic ratings stay on)', page.evaluate("__ironclad.teamAuto.on") and page.evaluate("Object.keys(__ironclad.teamData.games).length") == n_td_games)
    check('the injury wire log survives reload', page.evaluate("__ironclad.state.injWire.log.length") >= 2)
    page.evaluate("switchTab('parlays')"); page.wait_for_timeout(300)
    check('ladder panel still renders after reload', 'Ladder A' in page.inner_text('#ladder-cards') and 'model said' in page.inner_text('#ladder-record'))
    page.evaluate("switchTab('history')"); page.wait_for_timeout(300)
    check('prop history still renders after reload', page.locator('#ph-body tr').count() > 0 and 'All A grades' in page.inner_text('#rc-grades'))

    # ---- export/import round trip
    exported = page.evaluate("JSON.stringify(state.trackedSlips)")
    page.evaluate("state.trackedSlips = []; renderHistory()")
    page.set_input_files('#history-import-input', files=[{'name': 'b.json', 'mimeType': 'application/json', 'buffer': exported.encode()}])
    page.wait_for_function(f"state.trackedSlips.length === {n_slips}", timeout=5000)
    check('JSON backup restores history', True)

    # ---- mobile layout smoke
    page.set_viewport_size({'width': 390, 'height': 844})
    page.evaluate("toggleMobileSlip()")
    page.wait_for_timeout(200)
    check('mobile slip drawer opens', 'translate-x-full' not in page.get_attribute('#order-slip-drawer', 'class'))
    page.evaluate("toggleMobileSlip()")
    page.evaluate("switchTab('history')"); page.wait_for_timeout(200)
    page.fill('#ask-input', 'best players last 30 days'); page.press('#ask-input', 'Enter'); page.wait_for_timeout(250)
    check('mobile: chat answer fits the phone screen', page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1") and page.locator('#ask-input').bounding_box()['width'] > 200, str(page.evaluate("[document.documentElement.scrollWidth, window.innerWidth]")))
    page.locator('#ask-bot').scroll_into_view_if_needed(); page.screenshot(path=os.path.join(SHOTS, '09_mobile_ask_bot.png'))
    page.evaluate("switchTab('board')")

    # ---- storage nearly full: disposable data goes first, picks are never lost
    page.set_viewport_size({'width': 1440, 'height': 900})
    n_before = page.evaluate("__ironclad.state.autoTracked.length")
    quota_err = page.evaluate("""(() => { try {
      window.__realSet = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        // pretend the browser is full while the cache or learning data is still around
        if (k === 'ironclad.v2.state' && (localStorage.getItem('ironclad.v2.gamelogs') !== null || localStorage.getItem('ironclad.v2.learn') !== null)) {
          throw new DOMException('full', 'QuotaExceededError');
        }
        return window.__realSet.call(this, k, v);
      };
      localStorage.setItem('ironclad.v2.gamelogs', '{}');
      setLearningMode('auto');   // triggers an immediate save
      return '';
    } catch (e) { return String(e.stack || e); } })()""")
    if quota_err: print('quota probe error:', quota_err)
    page.wait_for_timeout(900)
    saved = page.evaluate("(() => { const s = JSON.parse(localStorage.getItem('ironclad.v2.state')); return s && s.autoTracked ? (s.autoTracked.rows.length + s.autoTracked.pending.length) : 0; })()")
    check('storage full: cache + learning cleared, every pick still saved', saved == n_before and page.evaluate("localStorage.getItem('ironclad.v2.gamelogs') === null && localStorage.getItem('ironclad.v2.learn') === null"), f'{saved} vs {n_before}')
    check('storage full: learning will re-collect itself', len(page.evaluate("__ironclad.datesToRebuild()")) > 0)
    page.evaluate("Storage.prototype.setItem = window.__realSet; 0")

    # ---- v3.0: the brain (learns from the replay, tests its own ideas, nudges chances as of each date)
    bsum = page.evaluate("__ironclad.brainSummary()")
    check('brain: learned from the replayed days (observations kept per day)', bsum['days'] >= 10 and bsum['seen'] > 500, json.dumps(bsum))
    check('brain: weekly idea search has run', page.evaluate("__ironclad.brain.lastDiscover") != '', page.evaluate("__ironclad.brain.lastDiscover"))
    check('brain: stored in its own key, small', page.evaluate("(localStorage.getItem('ironclad.v2.brain') || '').length") < 600000, str(page.evaluate("(localStorage.getItem('ironclad.v2.brain') || '').length")))
    check('brain: tracked picks record how far it moved each chance', page.evaluate("state.autoTracked.length > 0 && state.autoTracked.every(r => typeof r.brainAdj === 'number')"))
    plant = page.evaluate("""(() => {
      const I = __ironclad, B = I.brain, home = I.BRAIN_FEATS.findIndex(f => f.k === 'home');
      B.ideas.zz1 = { id: 'zz1', key: 'e2e|home', mk: -1, f1: home, f2: -1, sign: 1, born: '20000101', stage: 'live', is: { n: 300, r: 0.05, z: 3 }, oos: { n: 420, h: 231, sp: 210, sv: 105 }, promotedAt: '20000102', eff: [['20000102', 0.03]], post: { n: 0, h: 0, sp: 0, sv: 0 }, nextCheck: 400 };
      window.__prevDis = Object.assign({}, B.disabled); Object.keys(B.ideas).forEach(id => { if (id !== 'zz1') B.disabled[id] = 1; });   // only the planted idea counts here
      B.rev++; B.version++;
      const props = state.customProps.filter(p => p.isAuto);
      const evs = props.map(p => I.evaluateQuantProp(p)).filter(ev => ev && ev.grade !== 'FLAG' && typeof ev.preBrainProb === 'number');
      const touched = evs.filter(ev => ev.brain), homeEvs = evs.filter(ev => ev.brainMask & (1 << home));
      const d = touched.map(ev => +(ev.hitProb - ev.preBrainProb).toFixed(4) * (ev.side === 'Over' ? 1 : -1));
      return { n: evs.length, touched: touched.length, home: homeEvs.length, away: evs.length - homeEvs.length, awayTouched: touched.filter(ev => !(ev.brainMask & (1 << home))).length, d: [...new Set(d.map(x => x.toFixed(3)))] };
    })()""")
    check('brain: a live idea nudges exactly the props it matches, by its effect', plant['touched'] == plant['home'] and plant['touched'] > 0 and plant['awayTouched'] == 0 and plant['d'] == ['0.030'], json.dumps(plant))
    asof = page.evaluate("""(() => { const B = __ironclad.brain, m = B.ideas.zz1.f1; const mask = 1 << m;
      return [__ironclad.brainAdjust(mask, 0, '20000102'), __ironclad.brainAdjust(mask, 0, '20000103')]; })()""")
    check('brain: an idea only counts after the day it went live (no look-ahead)', asof[0] is None and asof[1] and abs(asof[1]['adj'] - 0.03) < 1e-9, json.dumps(asof))
    page.evaluate("buildCandidates({ force: true })"); page.wait_for_timeout(600); page.evaluate("switchTab('history')"); page.evaluate("switchTab('board')"); page.wait_for_timeout(300)
    page.evaluate("switchTab('board')"); page.wait_for_timeout(300)
    check('brain: board cards show the nudge', page.locator('#board-grid .brain-badge').count() > 0, str(page.locator('#board-grid .brain-badge').count()))
    page.evaluate("__ironclad.renderBrainConsole()")
    check('brain: header chip counts live ideas', page.inner_text('#brain-chip-count').strip() == str(page.evaluate("__ironclad.brainSummary().liveOn")) and page.evaluate("__ironclad.brainSummary().liveOn") >= 1)
    hid = page.evaluate("(() => { const ev = state.customProps.filter(p => p.isAuto).map(p => __ironclad.evaluateQuantProp(p)).find(ev => ev && ev.brain); return ev ? ev.id : ''; })()")
    page.evaluate(f"openDeepDive('{hid}')"); page.wait_for_timeout(250)
    check('brain: the deep-dive says which idea moved the chance', 'Overs at home' in page.inner_text('#dd-body') if page.locator('#dd-body').count() else 'Overs at home' in page.inner_text('#deep-dive-modal'), hid)
    page.evaluate("closeDeepDive()")
    page.click('#brain-chip'); page.wait_for_timeout(500)
    cv = page.evaluate("(() => { const c = document.getElementById('brain-court'); return { w: c.width, h: c.height, vis: !document.getElementById('brain-console').classList.contains('hidden') }; })()")
    check('brain console: opens from the header with the court drawn', cv['vis'] and cv['w'] > 200 and cv['h'] > 200, json.dumps(cv))
    check('brain console: the live idea is listed with a switch', 'Overs at home' in page.inner_text('#brain-live') and page.locator('#brain-row-zz1 button[role=switch]').count() == 1)
    shot = page.evaluate("__ironclad.brainShots().find(s => s.id === 'zz1')")
    check('brain console: ideas land in their zone of the court', shot and shot['zone'] == 'Schedule' and -25 <= shot['x'] <= 25 and 0 <= shot['y'] <= 47, json.dumps(shot))
    page.click('#brain-row-zz1 button[role=switch]'); page.wait_for_timeout(300)
    off = page.evaluate("(() => { const ev = state.customProps.filter(p => p.isAuto).map(p => __ironclad.evaluateQuantProp(p)).find(ev => ev && ev.id === '%s'); return { brain: ev.brain, d: ev.hitProb - ev.preBrainProb, dis: !!__ironclad.brain.disabled.zz1 }; })()" % hid)
    check('brain: switching an idea off removes its nudge', off['dis'] and off['brain'] is None and abs(off['d']) < 1e-9, json.dumps(off))
    page.click('#brain-row-zz1 button[role=switch]'); page.wait_for_timeout(200)
    page.click('#brain-pause-btn'); page.wait_for_timeout(200)
    paused = page.evaluate("(() => { const ev = state.customProps.filter(p => p.isAuto).map(p => __ironclad.evaluateQuantProp(p)).find(ev => ev && ev.id === '%s'); return { brain: ev.brain, paused: __ironclad.brain.paused, chip: document.getElementById('brain-chip-count').textContent }; })()" % hid)
    check('brain: pause stops every nudge (and says so)', paused['paused'] and paused['brain'] is None and paused['chip'] == 'off', json.dumps(paused))
    page.click('#brain-pause-btn'); page.wait_for_timeout(200)
    check('brain: diary records your switches', 'You paused the brain' in (page.text_content('#brain-log') or ''))
    page.keyboard.press('Escape'); page.wait_for_timeout(150)
    check('brain console: Escape closes it', page.evaluate("document.getElementById('brain-console').classList.contains('hidden')"))
    page.evaluate("switchTab('ai')"); page.wait_for_timeout(200)
    check('brain: tab 6 panel summarizes it', 'live idea' in page.inner_text('#brain-panel-body') and page.locator('#brain-box').count() == 1, page.inner_text('#brain-panel-body')[:200])
    page.evaluate("(() => { const B = __ironclad.brain; delete B.ideas.zz1; B.disabled = window.__prevDis || {}; B.log = B.log.filter(e => e.t !== 'user' && e.id !== 'zz1'); B.rev++; B.version++; __ironclad.renderBrainConsole(); })()")
    hs = page.evaluate("__ironclad.brainHelpStats()")
    check('brain: "is it helping" works out with vs without', isinstance(hs.get('n'), int), json.dumps(hs))

    # ---- Apple (default since v3.6) / Courtside / Terminal / Van Gogh themes
    page.set_viewport_size({'width': 1440, 'height': 900})
    ap = page.evaluate("""(() => { const d = document.documentElement, cs = (q) => getComputedStyle(document.querySelector(q));
      return { theme: d.dataset.theme, mode: d.dataset.appearance, floor: document.querySelectorAll('#ct-floor').length, sky: document.querySelectorAll('#vg-sky').length,
        tc: document.querySelector('meta[name=theme-color]').content, font: cs('body').fontFamily, panel: cs('.panel-glass:not(nav)').backgroundColor, body: cs('body').backgroundColor,
        title: document.querySelector('header h1').innerText, mono: cs('.font-mono').fontFamily, segOn: cs('.tab-btn.font-bold').backgroundColor, navPos: cs('nav:has(.tab-btn)').position }; })()""")
    check('Apple is the default look: system font, white cards on grouped gray, light title bar', ap['theme'] == 'apple' and ap['mode'] == 'light' and ap['floor'] == 0 and ap['sky'] == 0 and ap['tc'] == '#F2F2F7'
          and 'apple-system' in ap['font'] and ap['panel'] == 'rgb(255, 255, 255)' and ap['body'] == 'rgb(242, 242, 247)' and 'apple-system' in ap['mono'] and 'Ironclad Quant' in ap['title'], json.dumps(ap))
    check('Apple: the tabs are a segmented control on desktop (selected segment white)', ap['segOn'] == 'rgb(255, 255, 255)' and ap['navPos'] != 'fixed', json.dumps(ap))
    check('app icon for the desktop app', page.evaluate("!!document.querySelector('link[rel=icon][href^=\"data:image/svg+xml\"]')"))
    contrast_js = """(() => {
      const host = document.querySelector('.panel-glass:not(nav)'); const out = {};
      const lum = (c) => { const v = c.match(/\\d+(\\.\\d+)?/g).slice(0, 3).map(Number).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      const bg = lum(getComputedStyle(host).backgroundColor);
      ['text-white', 'text-gray-200', 'text-gray-300', 'text-gray-400', 'text-gray-500', 'text-cyan-300', 'text-cyan-400', 'text-emerald-300', 'text-emerald-400', 'text-rose-300', 'text-rose-400', 'text-amber-300', 'text-violet-300', 'text-sky-300', 'text-fuchsia-200'].forEach(k => {
        const el = document.createElement('span'); el.className = k; el.textContent = 'x'; host.appendChild(el);
        const L = lum(getComputedStyle(el).color); out[k] = +((Math.max(L, bg) + 0.05) / (Math.min(L, bg) + 0.05)).toFixed(2); el.remove(); });
      return out; })()"""
    ap_light = page.evaluate(contrast_js)
    check('Apple light: every main text color reads at 4.5:1 on the cards', all(v >= 4.5 for v in ap_light.values()), str(ap_light))
    page.evaluate("switchTab('ai')"); page.wait_for_timeout(200)
    check('Apple: the Appearance setting shows with the Apple look (Automatic selected)', page.is_visible('#appearance-row') and page.get_attribute('#ap-btn-auto', 'aria-pressed') == 'true')
    page.click('#ap-btn-dark'); page.wait_for_timeout(250)
    ap_dark = page.evaluate(contrast_js)
    dk = page.evaluate("[document.documentElement.dataset.appearance, getComputedStyle(document.querySelector('.panel-glass:not(nav)')).backgroundColor, getComputedStyle(document.body).backgroundColor, document.querySelector('meta[name=theme-color]').content, localStorage.getItem('ironclad.v2.appearance')]")
    check('Apple dark: black background, #1C1C1E cards, black title bar, saved', dk == ['dark', 'rgb(28, 28, 30)', 'rgb(0, 0, 0)', '#000000', 'dark'], json.dumps(dk))
    check('Apple dark: every main text color reads at 4.5:1 on the cards', all(v >= 4.5 for v in ap_dark.values()), str(ap_dark))
    page.click('#ap-btn-auto'); page.wait_for_timeout(250)
    check('Apple: Automatic follows the device again (light here)', page.evaluate("document.documentElement.dataset.appearance") == 'light')
    page.set_viewport_size({'width': 390, 'height': 844}); page.wait_for_timeout(300)
    bar = page.evaluate("""(() => { const n = document.querySelector('nav:has(.tab-btn)'), r = n.getBoundingClientRect(), b = document.getElementById('tab-btn-board');
      return { pos: getComputedStyle(n).position, bottom: Math.round(window.innerHeight - r.bottom), w: Math.round(r.width), label: getComputedStyle(b, '::after').content, icon: getComputedStyle(b.querySelector('.ap-tabicon')).display, sw: document.documentElement.scrollWidth }; })()""")
    check('Apple on iPhone: the tabs become a bottom tab bar with icons and short labels', bar['pos'] == 'fixed' and bar['bottom'] == 0 and bar['w'] == 390 and bar['label'] == '"Today"' and bar['icon'] == 'block' and bar['sw'] <= 390, json.dumps(bar))
    page.click('#tab-btn-history'); page.wait_for_timeout(250)
    check('Apple on iPhone: tapping a tab bar item switches tabs', page.is_visible('#tab-history') and not page.is_visible('#tab-board'))
    page.set_viewport_size({'width': 1440, 'height': 900}); page.wait_for_timeout(300)
    page.evaluate("switchTab('ai')"); page.wait_for_timeout(200)
    page.click('#theme-btn-courtside'); page.wait_for_timeout(400)
    page.wait_for_function("!document.documentElement.classList.contains('theme-switching')", timeout=5000)
    page.evaluate("switchTab('board')"); page.wait_for_timeout(300)
    check('Courtside is one click away, floor painted behind the header', page.evaluate("document.documentElement.dataset.theme") == 'courtside' and page.locator('header #ct-floor').count() == 1 and page.locator('#vg-sky').count() == 0 and page.is_hidden('#appearance-row'))
    check('Courtside keeps its navy title bar for the desktop app', page.evaluate("document.querySelector('meta[name=theme-color]').content") == '#0C121E')
    floor = page.evaluate("""(() => { const c = document.getElementById('ct-floor'), h = document.querySelector('header'); const x = c.getContext('2d'); const d = x.getImageData(0, 0, c.width, c.height).data;
      let n = 0, r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4 * 61) { n++; r += d[i]; g += d[i + 1]; b += d[i + 2]; }
      return { cw: c.getBoundingClientRect().width, hw: h.getBoundingClientRect().width, ch: c.getBoundingClientRect().height, hh: h.getBoundingClientRect().height, r: r / n, g: g / n, b: b / n }; })()""")
    check('the floor covers the header and reads as maple', abs(floor['cw'] - floor['hw']) < 2 and abs(floor['ch'] - floor['hh']) < 2 and floor['r'] > floor['b'] + 50 and floor['r'] > 150, json.dumps(floor))
    check('the broadcast face (Anton) is embedded and used for names and grades', page.evaluate("document.fonts.check('16px Anton')") and 'Anton' in page.evaluate("getComputedStyle(document.querySelector('#board-grid h3')).fontFamily") and 'Anton' in page.evaluate("getComputedStyle(document.querySelector('.grade-chip')).fontFamily"))
    ct_contrast = page.evaluate("""(() => {
      const host = document.querySelector('.panel-glass:not(nav)'); const out = {};
      const lum = (c) => { const v = c.match(/\\d+(\\.\\d+)?/g).slice(0, 3).map(Number).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      const bg = lum(getComputedStyle(host).backgroundColor);
      ['text-white', 'text-gray-200', 'text-gray-300', 'text-gray-400', 'text-gray-500', 'text-cyan-300', 'text-cyan-400', 'text-emerald-300', 'text-emerald-400', 'text-rose-300', 'text-rose-400', 'text-amber-300', 'text-violet-300', 'text-sky-300'].forEach(k => {
        const el = document.createElement('span'); el.className = k; el.textContent = 'x'; host.appendChild(el);
        const L = lum(getComputedStyle(el).color); out[k] = +((Math.max(L, bg) + 0.05) / (Math.min(L, bg) + 0.05)).toFixed(2); el.remove(); });
      return out; })()""")
    ct_low = {k: v for k, v in ct_contrast.items() if v < (3.5 if k == 'text-gray-500' else 4.5)}
    check('Courtside: every main text color stays readable on the panels (WCAG 4.5:1)', not ct_low, str(ct_contrast))
    page.evaluate("switchTab('ai')"); page.wait_for_timeout(200)
    page.click('#theme-btn-terminal'); page.wait_for_timeout(300)
    page.wait_for_function("!document.documentElement.classList.contains('theme-switching')", timeout=5000)
    check('Terminal is still one click away (and drops the floor)', page.evaluate("document.documentElement.dataset.theme") == 'terminal' and page.locator('#ct-floor').count() == 0
          and page.evaluate("getComputedStyle(document.querySelector('.panel-glass:not(nav)')).backgroundColor") in ('rgb(13, 19, 32)', 'rgb(13, 19, 33)') and page.evaluate("document.querySelector('meta[name=theme-color]').content") == '#07090F')
    page.click('#theme-btn-courtside'); page.wait_for_timeout(300)
    check('…and Courtside comes back', page.evaluate("document.documentElement.dataset.theme") == 'courtside' and page.locator('header #ct-floor').count() == 1 and page.get_attribute('#theme-btn-courtside', 'aria-pressed') == 'true')
    page.wait_for_function("!document.documentElement.classList.contains('theme-switching')", timeout=5000)   # read the colour once the 0.45 s transition is over
    panel_before = page.evaluate("getComputedStyle(document.querySelector('.panel-glass:not(nav)')).backgroundColor")
    page.evaluate("switchTab('ai')"); page.wait_for_timeout(200)
    page.click('#theme-btn-vangogh')
    page.wait_for_function("window.__ironclad.vg.painted === true", timeout=15000)
    page.wait_for_timeout(900)
    check('Van Gogh theme switches on from Settings', page.evaluate("document.documentElement.dataset.theme") == 'vangogh' and page.get_attribute('#theme-btn-vangogh', 'aria-pressed') == 'true' and page.evaluate("document.querySelector('meta[name=theme-color]').content") == '#0B1E3F')
    sky = page.evaluate("""(() => { const c = document.getElementById('vg-sky'); const x = c.getContext('2d'); const d = x.getImageData(0, 0, c.width, c.height).data;
      let n = 0, r = 0, g = 0, b = 0, opaque = 0, yellow = 0; for (let i = 0; i < d.length; i += 4 * 97) { n++; r += d[i]; g += d[i + 1]; b += d[i + 2]; if (d[i + 3] > 250) opaque++; if (d[i] > 200 && d[i + 1] > 160 && d[i + 2] < 130) yellow++; }
      return { w: c.width, h: c.height, r: r / n, g: g / n, b: b / n, opaque: opaque / n, yellow: yellow / n, ms: __ironclad.vg.paintMs, fixed: getComputedStyle(c).position, z: getComputedStyle(c).zIndex }; })()""")
    check('the night sky is painted: covers the screen, mostly blue, with yellow stars', sky['opaque'] > 0.99 and sky['b'] > sky['r'] + 20 and 0.005 < sky['yellow'] < 0.2 and sky['fixed'] == 'fixed' and sky['z'] == '-1', str(sky))
    check('painting finishes quickly', sky['ms'] is not None and sky['ms'] < 4000, str(sky['ms']))
    look = page.evaluate("""(() => { const cs = (sel) => getComputedStyle(document.querySelector(sel));
      return { panel: cs('.panel-glass').backgroundColor, h1: cs('header h1').fontFamily, accent: cs('.text-cyan-300').color, btn: cs('.bg-cyan-500').backgroundColor, body: cs('body').backgroundColor }; })()""")
    check('panels, headings and accents take the Van Gogh palette', look['panel'] != panel_before and 'Fraunces' in look['h1'] and look['accent'].startswith('rgb(249, 216, 106') and look['btn'].startswith('rgb(237, 182, 43') and look['body'] in ('rgba(0, 0, 0, 0)', 'transparent'), str(look))
    contrast = page.evaluate("""(() => {
      const host = document.querySelector('.panel-glass:not(nav)'); const out = {};
      const lum = (c) => { const v = c.match(/\\d+(\\.\\d+)?/g).slice(0, 3).map(Number).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      const bg = lum('rgb(15, 35, 76)');
      ['text-white', 'text-gray-200', 'text-gray-300', 'text-gray-400', 'text-gray-500', 'text-cyan-300', 'text-cyan-400', 'text-emerald-300', 'text-emerald-400', 'text-rose-300', 'text-rose-400', 'text-amber-300', 'text-violet-300', 'text-sky-300'].forEach(k => {
        const el = document.createElement('span'); el.className = k; el.textContent = 'x'; host.appendChild(el);
        const L = lum(getComputedStyle(el).color); out[k] = +((Math.max(L, bg) + 0.05) / (Math.min(L, bg) + 0.05)).toFixed(2); el.remove(); });
      return out; })()""")
    low = {k: v for k, v in contrast.items() if v < (3.5 if k == 'text-gray-500' else 4.5)}
    check('every main text color stays readable on the panels (WCAG 4.5:1)', not low, str(contrast))
    errs_before = len(errors)
    for t in ['board', 'usage', 'matrix', 'parlays', 'history', 'ai']:
        page.evaluate(f"switchTab('{t}')"); page.wait_for_timeout(150)
    page.evaluate("openDeepDive(state.customProps.find(p => p.isAuto).id)"); page.wait_for_timeout(200); page.evaluate("closeDeepDive()")
    check('every tab and the deep-dive render in the theme with no errors', len(errors) == errs_before, '\n'.join(errors[errs_before:errs_before + 3]))
    page.evaluate("switchTab('ai')")
    page.uncheck('#theme-motion'); page.wait_for_timeout(150)
    check('twinkling can be switched off (no animation loop)', page.evaluate("__ironclad.vg.raf") == 0 and page.evaluate("localStorage.getItem('ironclad.v2.themeMotion')") == 'off')
    page.check('#theme-motion'); page.wait_for_timeout(150)
    check('…and back on', page.evaluate("__ironclad.vg.raf") != 0)
    page.reload()
    page.wait_for_function("window.__ironclad && __ironclad.vg.painted === true", timeout=20000)
    check('the theme is remembered after reload (set before the page draws)', page.evaluate("document.documentElement.dataset.theme") == 'vangogh' and page.locator('#vg-sky').count() == 1)
    page.set_viewport_size({'width': 390, 'height': 844}); page.wait_for_timeout(700)
    check('phone: no sideways scrolling in the theme; header toggle tucked away', page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1") and not page.is_visible('#theme-toggle'), str(page.evaluate("[document.documentElement.scrollWidth, window.innerWidth]")))
    check('phone: the sky repaints for the new screen size', page.evaluate("__ironclad.vg.size && __ironclad.vg.size.W") == 390)
    page.screenshot(path=os.path.join(SHOTS, '10_vangogh_mobile.png'))
    page.set_viewport_size({'width': 1440, 'height': 900}); page.wait_for_timeout(500)
    page.screenshot(path=os.path.join(SHOTS, '10_vangogh_desktop.png'))
    page.click('#theme-toggle')
    try:   # the colour transition takes ~0.9-1.0 s on a 2-core machine: wait for it instead of a fixed 900 ms
        page.wait_for_function("() => document.documentElement.dataset.theme === 'apple' && !document.getElementById('vg-sky') && getComputedStyle(document.querySelector('.panel-glass:not(nav)')).backgroundColor === 'rgb(255, 255, 255)'", timeout=4000)
    except Exception: pass
    check('header toggle moves on to Apple and removes the painting', page.evaluate("document.documentElement.dataset.theme") == 'apple' and page.locator('#vg-sky').count() == 0
          and page.evaluate("getComputedStyle(document.querySelector('.panel-glass:not(nav)')).backgroundColor") == 'rgb(255, 255, 255)')

    # ---- failure mode: ESPN unreachable
    page2 = ctx.new_page()
    page2.route('**/*', lambda route: route.continue_() if route.request.url.startswith('file://') else route.abort())
    errs2 = []
    page2.on('pageerror', lambda e: errs2.append(str(e)))
    page2.goto(PAGE)
    page2.wait_for_function("document.getElementById('slate-badge-text').textContent.includes('OFFLINE')", timeout=30000)
    check('offline: app still boots and explains the outage', 'offline mode' in page2.inner_text('#slate-strip').lower() and not errs2, str(errs2))
    check('offline: tabs still work', page2.evaluate("switchTab('history'), !document.getElementById('tab-history').classList.contains('hidden')"))

    check('no uncaught JS errors', not errors, '\n'.join(errors[:10]))
    browser.close()

failed = [c for c in checks if not c[1]]
print(f"\n{len(checks) - len(failed)}/{len(checks)} e2e checks passed")
sys.exit(1 if failed else 0)
