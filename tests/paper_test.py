"""Practice money end to end, against a stand-in for Novig's paper exchange that checks every signature. Run: python3 tests/paper_test.py"""
import base64, hashlib, uuid, sys, time
from urllib.parse import urlsplit
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives import serialization as ser
from env import *
from ideas_net import with_novig
OK = [0, 0]
def check(name, cond, info=''):
    OK[0 if cond else 1] += 1
    if not cond: print('  FAIL', name, str(info)[:400])
TYPES = {'PTS': 'POINTS', 'REB': 'REBOUNDS', 'AST': 'ASSISTS', 'P+A': 'POINTS_ASSISTS', 'P+R': 'POINTS_REBOUNDS', '3PM': 'THREE_POINTERS_MADE', 'PRA': 'POINTS_REBOUNDS_ASSISTS'}; BASE = json.load(open(ROOT / 'data/site/base.json'))
class Exchange:
    def __init__(s, live): s.k = Ed25519PrivateKey.generate(); s.id = str(uuid.uuid4()); s.keys = {s.id: s.k.public_key()}; s.money = {}; s.main = 10000.0; s.fills = []; s.orders = []; s.mode = 'ok'; s.clock = None; s.late = 0; s.bad = []; s.hosts = set(); s.live = live
    def pem(s): return s.k.private_bytes(ser.Encoding.PEM, ser.PrivateFormat.PKCS8, ser.NoEncryption())
    def markets(s):
        import calendar; out = []
        for g in s.live['games']:
            t = int(time.mktime(time.strptime(g['start'], '%Y-%m-%dT%H:%MZ')) - time.timezone) * 1000 + 300000
            for key, rows in g['nov'].items():
                pid, st = key.split('|')
                if st not in TYPES or pid not in BASE['players']: continue
                for k, bid, ask, share, c in rows:
                    ask = round(ask * 2) / 2; out.append({'marketId': str(uuid.uuid5(uuid.NAMESPACE_URL, f'{key}{k}')), 'description': f"{BASE['players'][pid]['n']} {k - .5} {TYPES[st]}", 'marketType': TYPES[st], 'strike': str(k - .5), 'status': 'OPEN', 'startsTs': t, 'fee': {'charged': 'WHEN_LIVE', 'coefficient': '0.06', 'preGame': {'coefficient': '0.03'}}, 'outcomes': [{'outcomeId': str(uuid.uuid5(uuid.NAMESPACE_URL, f'o{key}{k}')), 'name': f'Over {k - .5}', 'side': 'OVER', 'bid': {'price': f'{max(.001, bid / 100):.3f}', 'qty': 20000}}, {'outcomeId': str(uuid.uuid4()), 'name': f'Under {k - .5}', 'side': 'UNDER', 'bid': {'price': f'{1 - ask / 100:.3f}', 'qty': 20000}}]})
        return out
    def __call__(s, route):
        r = route.request; u = urlsplit(r.url); s.hosts.add((u.hostname, r.method, u.path.split('/')[2] if u.path.count('/') > 1 else '')); H = {**CORS, 'access-control-allow-headers': '*'}
        ok = lambda v, c=200: route.fulfill(status=c, headers=H, body=json.dumps(v)); no = lambda c, code, m='': route.fulfill(status=c, headers=H, body=json.dumps({'code': code, 'message': m}))
        if u.path == '/v3/public/catalog/markets':
            ty = re.search('marketType=([^&]+)', u.query)[1].split(','); return ok({'items': [m for m in s.markets() if m['marketType'] in ty]})
        if u.hostname != 'api.paper.novig.com': s.bad.append(r.url); return no(500, 'X')
        h = r.headers; kid, ts = h.get('novig-key-id'), h.get('novig-timestamp'); body = r.post_data or ''
        if s.clock:
            d = int(ts) - (s.clock[0] + (time.time() - s.clock[1]) * 1000)
            if abs(d) > 30000: s.late += 1; return no(401, 'SIGNATURE_REJECTED', 'novig-timestamp is too far in the future' if d > 0 else 'novig-timestamp is too old')
        if kid not in s.keys: return no(401, 'SIGNATURE_REJECTED', 'api key not found')
        try: s.keys[kid].verify(base64.b64decode(h['novig-signature']), '\n'.join(['NOVIG-V3', ts, r.method, u.path, '&'.join(sorted(u.query.split('&'))) if u.query else '', hashlib.sha256(body.encode()).hexdigest()]).encode())
        except Exception as e: s.bad.append(('signature', u.path)); return no(401, 'SIGNATURE_REJECTED', 'signature verification failed')
        j = json.loads(body) if body else {}; mgmt = kid == s.id
        if u.path == '/v3/account/subaccounts': 
            if not mgmt: return no(403, 'SCOPE_INSUFFICIENT')
            if r.method == 'GET': return ok([{'keyId': k, 'label': 'x', 'balance': f'{v:.5f}'} for k, v in s.money.items()])
            n = str(uuid.uuid4()); s.keys[n] = ser.load_pem_public_key(j['publicKey'].encode()); s.money[n] = 0.0; s.label = j['label']; return ok({'keyId': n, 'label': j['label'], 'balance': '0.00000'}, 201)
        m = re.match(r'/v3/account/subaccounts/([^/]+)/(\w+)', u.path)
        if m and m[2] == 'transfer': a = float(j['amount']) * (1 if j['direction'] == 'fund' else -1); s.money[m[1]] += a; s.main -= a; return ok({'transferId': 't1', 'status': 'Requested'}, 202)
        if m and m[2] == 'transfers': return ok({'transferId': 't1', 'status': 'Applied'})
        if m and m[2] == 'balance': return ok({'keyId': m[1], 'balance': f'{s.money[m[1]]:.5f}'})
        if u.path == '/v3/orders' and r.method == 'POST':
            if mgmt: return no(403, 'SCOPE_INSUFFICIENT')
            if s.mode == 'poor': return no(422, 'INSUFFICIENT_BALANCE')
            assert re.fullmatch(r'0\.\d{3}', j['price']) and isinstance(j['qty'], int) and j['tif'] == 'IOC', j; oid = str(uuid.uuid4()); s.orders.append({**j, 'orderId': oid})
            if s.mode != 'gone': fee = .03 * float(j['price']) * (1 - float(j['price'])) * j['qty'] / 100; c = float(j['price']) * j['qty'] / 100; s.money[kid] -= c + fee; s.fills.append({'fillId': 'f', 'orderId': oid, 'clientId': j['clientId'], 'marketId': 'm', 'outcomeId': j['outcomeId'], 'qty': j['qty'], 'cost': f'{c:.5f}', 'fee': f'{fee:.5f}', 'taker': True, 'ts': 1})
            if s.mode == 'lost': return route.abort()
            return ok({'orderId': oid, 'clientId': j['clientId']}, 201)
        if u.path == '/v3/portfolio/fills': q = re.search('order=([^&]+)', u.query); return ok({'items': [f for f in s.fills if not q or f['orderId'] == q[1]]})
        s.bad.append(('unknown', r.method, u.path)); return no(404, 'X')
def bets(pg): return pg.evaluate('window.__ic.S.user.paper')
SHOT = pathlib.Path('/tmp/shots'); SHOT.mkdir(exist_ok=True)
with sync_playwright() as p:
    srv, base = serve(); b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox']); net = with_novig(Net()); X = net.novig = Exchange(net.live)
    pg = open_page(p, base, net, browser=b, path='#ideas'); pg.clock.resume(); pg.wait_for_selector('.trial'); pg.wait_for_selector('.steps')
    def fill(pem, i): pg.set_input_files('input[type=file][aria-label="Key file"]', {'name': 'novig-api-key-x.pem', 'mimeType': 'text/plain', 'buffer': pem}); pg.fill('[aria-label="Key ID"]', i); pg.click('form.check >> text=Connect'); pg.wait_for_timeout(500)
    print('wrong keys'); fill(b'hello', X.id); check('not a key file', "isn't the key file" in pg.inner_text('.verdict.bad')); fill(X.pem(), 'abc'); check('bad id', 'looks like' in pg.inner_text('.verdict.bad')); fill(X.pem(), str(uuid.uuid4())); check('unknown key', 'paper.novig.com, not novig.com' in pg.inner_text('.verdict.bad'))
    pg.screenshot(path=str(SHOT / 'connect.png'))
    print('connect'); fill(X.pem(), X.id); pg.wait_for_selector('.tiles:has-text("Balance")', timeout=9000); pg.wait_for_timeout(1800); check('funded', '$1000.00' in pg.inner_text('.tiles >> nth=0'), pg.inner_text('.tiles >> nth=0')); check('labelled', X.label.startswith('Ironclad'))
    secret = X.pem().decode().split('\n')[1]; dump = pg.evaluate("JSON.stringify(localStorage) + JSON.stringify(window.__ic.S.user)"); check('key is never in plain storage', secret not in dump and X.id not in dump); check('key cannot be read back', pg.evaluate("window.__ic.S.paper.main.key.extractable === false && window.__ic.S.paper.wallet.key.extractable === false"))
    print('all plays of one idea'); btn = pg.locator('.trial button:has-text("of play money")').first; n0 = len(bets(pg)); btn.click(); pg.wait_for_timeout(300); pg.wait_for_function("!document.querySelector('.trial button:disabled')", timeout=60000); pg.wait_for_timeout(600); B = bets(pg); check('bets placed', len(B) > 0 and all(x['state'] == 'filled' for x in B), B[:1]); check('one order each', len(X.orders) == len(B) == len({x['gid'] + str(x['pid']) + x['s'] for x in B})); check('about $10 each', all(9.9 <= x['paid'] <= 10.0 for x in B), [x['paid'] for x in B]); check('tagged by idea', all(any(w != 'own' for w in x['why']) for x in B)); check('balance follows', abs(pg.evaluate('window.__ic.S.paper.balance') - (1000 - sum(x['paid'] for x in B))) < .01)
    print('one play from a player page, and double taps'); used = {(x['gid'], x['pid'], x['s']) for x in B}; pg.click('.tabs button:has-text("Tonight")'); pg.wait_for_selector('.play'); check('bridge', pg.locator('.bridge').count() == 1); check('Novig on the card', 'Novig asks' in pg.inner_text('main')); check('idea on the card', pg.locator('.tie:has-text("per 100")').count() > 0)
    def sheet_bet(double=False):
        for i in range(pg.locator('.play-hit').count()):
            pg.locator('.play-hit').nth(i).click(); pg.wait_for_selector('.sheet'); pg.wait_for_timeout(200); q = pg.locator('.sheet button:has-text("of play money")'); tried = q.count()
            if tried: (q.dblclick() if double else q.click()); pg.wait_for_timeout(300); pg.wait_for_function("![...document.querySelectorAll('.sheet button')].some(b => b.textContent === 'Sending')", timeout=15000); pg.wait_for_function("document.querySelector('.toast-zone').textContent", timeout=15000); t = pg.inner_text('.toast-zone'); pg.keyboard.press('Escape'); pg.wait_for_timeout(200); pg.evaluate('window.__ic.set({ toast: null })'); pg.wait_for_timeout(150)
            if tried and 'Nobody is selling' not in t: return t   # the stand-in prices now and then ask less than they bid, which no real board does
            pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
    c0 = len(X.orders); t = sheet_bet(True); check('double tap is one order', len(X.orders) == c0 + 1, (len(X.orders) - c0, t))
    X.mode = 'poor'; c0 = len(X.orders); t = sheet_bet(); check('no money left is said', t and 'Not enough practice money' in t, t); check('no order', len(X.orders) == c0)
    X.mode = 'gone'; t = sheet_bet(); check('not filled', t and bets(pg)[0]['state'] in ('sent', 'missed'), t)
    X.mode = 'lost'; c0 = len(X.orders); t = sheet_bet(); check('a lost answer is not sent twice', len(X.orders) == c0 + 1 and "don't send it again" in t, t); X.mode = 'ok'; pg.click('.tabs button:has-text("Record")'); pg.click('text=Open the Idea Lab'); pg.wait_for_timeout(1500); lost = X.orders[-1]['clientId']; check('and it is found again', next(x for x in bets(pg) if x['id'] == lost)['state'] == 'filled')
    print('reload, grade, disconnect'); pg.wait_for_timeout(500); pg.reload(); pg.wait_for_selector('.tiles:has-text("Balance")'); check('still connected', pg.locator('.steps').count() == 0); N = len(bets(pg)); pg.evaluate("() => { const S = window.__ic.S; const f = S.user.paper.filter(b => b.state === 'filled'); f.forEach((b, i) => { b.hit = i % 2 === 0; b.v = b.k; }); window.__ic.set({ user: { ...S.user, paper: [...S.user.paper] } }); }"); pg.wait_for_timeout(300); t = pg.inner_text('main'); check('table by reason', 'Needed' in t and 'Matchups list' in t or 'defense' in t); pg.screenshot(path=str(SHOT / 'practice.png'), full_page=True)
    check('no sideways scroll', pg.evaluate('document.documentElement.scrollWidth <= innerWidth')); pg.click('text=Disconnect Novig from this device'); pg.wait_for_selector('.steps'); pg.wait_for_timeout(300); check('play money went back', all(v < 0.01 for v in X.money.values()), X.money); check('bets stay', len(bets(pg)) == N); pg.reload(); pg.wait_for_selector('.steps')
    check('every signature was right, nothing unknown', not X.bad, X.bad); check('orders only ever go to paper', all(h == 'api.paper.novig.com' for h, m, _ in X.hosts if m == 'POST'), X.hosts); check('the real host is only read, publicly', {q for h, m, q in X.hosts if h == 'api.novig.com'} <= {'public'}, X.hosts); errs = [e for e in pg.errors]; check('no errors', not errs, errs)
    pg.context.close()
    print('a device clock that is wrong')
    for off in (56, -200, 3600, -40):          # seconds the device runs ahead of Novig
        net = with_novig(Net()); X = net.novig = Exchange(net.live); pg = open_page(p, base, net, browser=b, path='#ideas'); pg.clock.resume(); pg.wait_for_selector('.steps'); X.clock = (pg.evaluate('Date.now()') - off * 1000, time.time())
        fill(X.pem(), X.id); pg.wait_for_selector('.tiles:has-text("Balance")', timeout=15000); pg.wait_for_timeout(2000); check(f'{off}s off still connects', '$1000.00' in pg.inner_text('.tiles >> nth=0'), pg.inner_text('.tiles >> nth=0')); check('one wallet, funded once', len(X.money) == 1 and abs(X.main - 9000) < .01, (X.money, X.main)); late = X.late; check('settles quickly', late <= 16, late)
        pg.locator('.trial button:has-text("of play money")').first.click(); pg.wait_for_timeout(300); pg.wait_for_function("!document.querySelector('.trial button:disabled')", timeout=60000); check('bets once, clock already right', X.late == late and len(X.orders) == len(bets(pg)) > 0, (X.late, late, len(X.orders))); pg.context.close()
    net = with_novig(Net()); X = net.novig = Exchange(net.live); pg = open_page(p, base, net, browser=b, path='#ideas'); pg.clock.resume(); pg.wait_for_selector('.steps'); fill(Exchange(net.live).pem(), X.id); check('a wrong file is named as that', "doesn't belong to this key ID" in pg.inner_text('.verdict.bad')); pg.context.close()
    print('fresh prices without the job'); net = Net(); src = with_novig(Net()); net.novig = Exchange(src.live); pg = open_page(p, base, net, browser=b, path='#ideas'); pg.wait_for_selector('.row.nov', timeout=9000); check('read straight from Novig', pg.locator('.row.nov').count() > 0); pg.context.close()
    pg = open_page(p, base, with_novig(Net()), browser=b, size=(1440, 900), touch=False); pg.wait_for_selector('.bridge'); pg.wait_for_timeout(500); pg.screenshot(path=str(SHOT / 'tonight.png')); check('no errors on a computer', not pg.errors, pg.errors)
print(f'{OK[0]} passed, {OK[1]} failed'); sys.exit(OK[1] > 0)
