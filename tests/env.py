"""Local copy of the site with real data and no outside network: the pages it would fetch are answered from saved files."""
import http.server, json, os, pathlib, shutil, socketserver, threading, functools, re
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; WEB = pathlib.Path('/tmp/nfl4web'); CHROME = '/usr/bin/google-chrome'
def deploy():
    shutil.rmtree(WEB, ignore_errors=True); shutil.copytree(ROOT / 'dist', WEB); (WEB / 'data').mkdir(); shutil.copytree(ROOT / 'data/site', WEB / 'data/site')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serve():
    deploy(); s = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(H, directory=str(WEB))); s.daemon_threads = True; threading.Thread(target=s.serve_forever, daemon=True).start(); return s, f'http://127.0.0.1:{s.server_address[1]}/'
CORS = {'access-control-allow-origin': '*', 'content-type': 'application/json'}
class Net:
    """Answers for GitHub's raw files, ESPN and the weather. Set .live, .weeks, .boards, .summaries, .props or .down to change the world."""
    def __init__(self): self.live = json.load(open(ROOT / 'fixtures/live_wk16.json')); self.weeks = {}; self.boards = {}; self.summaries = {}; self.props = {}; self.inj = {'injuries': []}; self.wx = None; self.down = set(); self.calls = []; self.unknown = []; self.novig = None
    def handle(self, route):
        u = route.request.url; self.calls.append(u); ok = lambda v: route.fulfill(status=200, headers=CORS, body=json.dumps(v)); no = lambda c=404: route.fulfill(status=c, headers=CORS, body='{}')
        if 'api.github.com' in u and '/contents/live.json' in u: return route.abort() if 'raw' in self.down else ok(self.live)
        if 'raw.githubusercontent.com' in u:
            if 'raw' in self.down: return route.abort()
            if 'raw 503' in self.down: return no(503)
            if 'raw stalls' in self.down: return
            if '/live.json' in u: return ok(self.live) if self.live else no()
            m = re.search(r'/main/nfl/data/site/(\w+)\.json', u)
            if m: return ok(json.load(open(ROOT / f'data/site/{m[1]}.json')))
            m = re.search(r'weeks/(\d{6})\.json', u); return ok(self.weeks[m[1]]) if m and m[1] in self.weeks else no()
        if 'espn.com' in u:
            if 'espn' in self.down: return route.abort()
            if '/scoreboard' in u: m = re.search(r'week=(\d+)', u); return ok(self.boards.get(int(m[1]) if m else 'now', self.boards.get('now', {'events': []})))
            if '/summary' in u: e = re.search(r'event=(\d+)', u)[1]; return ok(self.summaries[e]) if e in self.summaries else no()
            if '/propBets' in u: e = re.search(r'events/(\d+)', u)[1]; return ok(self.props.get(e, {'items': [], 'pageCount': 1}))
            if '/injuries' in u: return ok(self.inj)
        if 'api.novig.com/v3/public/catalog/markets' in u: return ok({'items': self.novig, 'next': None}) if self.novig else no(503)
        if 'open-meteo.com' in u: return ok(self.wx) if self.wx else no(503)
        self.unknown.append(u); return route.abort()
def open_page(p, base, net, size=(390, 844), dark=False, touch=True, when='2026-12-25T02:33:00Z', path='', prep=None, browser=None, zone='America/Los_Angeles'):
    b = browser or p.chromium.launch(executable_path=CHROME, args=['--no-sandbox']); c = b.new_context(viewport={'width': size[0], 'height': size[1]}, device_scale_factor=2 if touch else 1, is_mobile=touch, has_touch=touch, color_scheme='dark' if dark else 'light', locale='en-US', timezone_id=zone)
    c.route(re.compile(r'^https://'), net.handle)
    if 'pages data' in net.down: c.route(re.compile(r'^http://127.*data/site/'), lambda r: r.fulfill(status=503, body='{}'))
    if prep: c.add_init_script(prep)
    pg = c.new_page(); pg.errors = []; pg.on('pageerror', lambda e: pg.errors.append(str(e))); pg.on('console', lambda m: pg.errors.append(m.text) if m.type == 'error' and 'net::ERR' not in m.text and 'Failed to load resource' not in m.text else None)
    if when: pg.clock.install(time=when)
    pg.goto(base + path); return pg
