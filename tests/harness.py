"""Shared Playwright harness for the NFL terminal: serves the synthetic ESPN (nfl_mock) and opens the built page."""
import json, os, sys, time
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from nfl_mock import Mock
PAGE = 'file://' + os.path.abspath(os.environ.get('NFL_PAGE') or os.path.join(HERE, '..', 'dist', 'ironclad_quant_nfl_terminal.html'))
CLOCK = '2026-12-09T19:00:00Z'      # Wednesday of week 14: weeks 1-13 final, week 14 scheduled

class Run:
    def __init__(self, p, mock=None, viewport=None, init_script='', clock=CLOCK, mobile=False, storage=None):
        self.mock = mock or Mock()
        self.browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--allow-file-access-from-files'])
        kw = dict(viewport=viewport or {'width': 1440, 'height': 950}, timezone_id='America/Los_Angeles')
        if mobile: kw.update(device_scale_factor=3, is_mobile=True, has_touch=True, user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1')
        if storage: kw['storage_state'] = storage
        self.ctx = self.browser.new_context(**kw)
        self.requests = []
        self.snapshots = {}   # 'nfl/YYYYMMDD/eventId.json' -> doc, served as the published data/snapshots/ files
        self.ctx.route('**/*', self._route)
        self.page = self.ctx.new_page()
        self.errors = []
        self.page.on('pageerror', lambda e: self.errors.append(str(e)))
        self.page.on('console', lambda m: self.errors.append(m.text) if m.type == 'error' and 'net::' not in m.text and 'Failed to load resource' not in m.text else None)
        if init_script: self.page.add_init_script(init_script)
        if clock: self.page.clock.set_fixed_time(clock)

    def _route(self, route):
        url = route.request.url
        if url.startswith('file://'): return route.continue_()
        if '/data/snapshots/' in url:
            key = url.split('/data/snapshots/', 1)[1].split('?')[0]
            if key in self.snapshots: return route.fulfill(status=200, body=json.dumps(self.snapshots[key]), content_type='application/json', headers={'access-control-allow-origin': '*'})
            return route.fulfill(status=404, body='')
        if 'espn.com' in url:
            self.requests.append(url)
            st, body = self.mock.respond(url)
            if body is None: return route.fulfill(status=st, body='{}', content_type='application/json')
            return route.fulfill(status=200, body=json.dumps(body), content_type='application/json', headers={'access-control-allow-origin': '*'})
        return route.fulfill(status=404, body='')

    def open(self, wait_board=True):
        self.page.goto(PAGE)
        if wait_board:
            self.page.wait_for_function("typeof state !== 'undefined' && state.slate && state.slate.source === 'espn' && state.slate.games.length === 16", timeout=30000)
            self.page.wait_for_function("document.querySelectorAll('#board-grid > *').length >= 5", timeout=120000)
        return self.page

    def wait_history(self, timeout=180000):
        self.page.wait_for_function("Object.keys(state.histWeeks || {}).length >= 13 && !hist.running", timeout=timeout)

    def close(self):
        self.ctx.close(); self.browser.close()
