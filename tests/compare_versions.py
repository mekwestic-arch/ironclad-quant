"""No-break check: run two builds of the NBA site through the same mocked day and compare everything they share.
Usage: python3 tests/compare_versions.py OLD.html NEW.html"""
import os, sys, json, hashlib
HERE = os.path.dirname(os.path.abspath(__file__))
_src = open(os.path.join(HERE, 'e2e.py')).read()
exec(_src.split('with sync_playwright() as p:')[0])   # mocks, fixtures, handler
OLD, NEW = sys.argv[1], sys.argv[2]
h = lambda x: hashlib.md5(json.dumps(x, sort_keys=True, default=str).encode()).hexdigest()[:12]

SNAP = """(() => { const S = __ironclad, st = S.state;
  const txt = (sel) => { const el = document.querySelector(sel); return el ? el.innerText : null; };
  const props = st.customProps.map(p => { const ev = S.evaluateQuantProp(p); return [p.player, p.market, p.side, p.line, p.isAuto ? 1 : 0, ev.hitProb, ev.grade, ev.proj, ev.evPct, ev.fairMult]; });
  return {
    props,
    auto: st.autoTracked.map(r => [r.id, r.source, r.grade, r.status, r.modelProb, r.line, r.side, r.autoRank, r.actualStat, r.locked]).sort(),
    ladders: st.ladderLog.map(l => [l.id, l.source, l.estPayout, l.jointProb, l.legs.map(x => [x.player, x.market, x.rung, x.modelProb, x.status, x.actualStat])]).sort(),
    learn: Object.keys(st.learn.days).sort().map(d => [d, JSON.stringify(st.learn.days[d])]),
    audit: JSON.stringify(st.gradeAudit.days),
    brain: { version: S.brain.version, epoch: S.brain.epoch, ideas: JSON.stringify(S.brain.ideas), counts: JSON.stringify(S.brain.counts), rows: S.brain.rows.length },
    teamGames: Object.keys(S.teamData.games).length,
    processed: Object.keys(st.histMeta.processed).sort().map(d => [d, st.histMeta.processed[d].games, st.histMeta.processed[d].picks]),
    report: JSON.stringify(S.computeReportCard ? S.computeReportCard() : null, (k, v) => (k === 'propId' ? undefined : v)),   // prop ids carry a random suffix
    tabs: { board: txt('#board-grid'), cands: txt('#candidates-body'), usage: txt('#usage-tbody'), matrix: txt('#tab-matrix'), parlays: txt('#parlays-grid'),
            ladder: txt('#ladder-panel'), history: txt('#ph-body'), report: txt('#tab-history'), settings: (txt('#settings-net-status') || '').replace(/app [0-9.]+/, 'app X') }
  }; })()"""

def run(path, browser):
    ctx = browser.new_context(viewport={'width': 1500, 'height': 1000}, timezone_id='America/Los_Angeles')
    ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith('file://') else handler(route))
    page = ctx.new_page()
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.add_init_script("window.__IRONCLAD_NO_AUTO_HISTORY = true; window.__IRONCLAD_NO_LIVE_POLL = true")
    page.clock.set_fixed_time('2026-12-07T19:00:00Z')
    page.goto('file://' + os.path.abspath(path))
    page.wait_for_function("document.querySelectorAll('#slate-strip button').length === 4", timeout=15000)
    page.wait_for_function("__ironclad.state.customProps.filter(p => p.isAuto).length >= 10", timeout=90000)
    page.evaluate("__ironclad.runHistoryRebuild()"); page.wait_for_timeout(50)
    page.wait_for_function("!__ironclad.histState.running", timeout=600000)
    page.wait_for_timeout(1500)   # the brain can rescan today's candidates after a replay
    page.evaluate("__ironclad.runAutoTrack(); __ironclad.runLadders()")
    for t in ['board', 'usage', 'matrix', 'parlays', 'history', 'ai']:
        page.evaluate(f"switchTab('{t}')"); page.wait_for_timeout(250)
    snap = page.evaluate(SNAP)
    if os.environ.get('DUMP_REPORT'):
        open(os.environ['DUMP_REPORT'] + ('_new' if path == NEW else '_old') + '.json', 'w').write(snap['report'])
    ctx.close()
    return snap, errs

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--allow-file-access-from-files'])
    a, ea = run(OLD, browser)
    b, eb = run(NEW, browser)
    browser.close()

diff = []
for k in a:
    if k == 'tabs':
        for t in a[k]:
            same = a[k][t] == b[k][t]
            print(f"{'same' if same else 'DIFF'}  tab text  {t:9s} {h(a[k][t])} {h(b[k][t])}")
            if not same: diff.append(f'tab:{t}')
        continue
    same = a[k] == b[k]
    n = len(a[k]) if isinstance(a[k], (list, dict, str)) else a[k]
    print(f"{'same' if same else 'DIFF'}  {k:10s} {h(a[k])} {h(b[k])}  ({n})")
    if not same: diff.append(k)
print('errors old:', ea[:3], 'new:', eb[:3])
print('\nIDENTICAL on every shared key' if not diff and not eb else f'\nDIFFERENCES: {diff}')
if diff:
    for t in [d[4:] for d in diff if d.startswith('tab:')]:
        import difflib
        la, lb = (a['tabs'][t] or '').splitlines(), (b['tabs'][t] or '').splitlines()
        print(f'--- {t}'); print('\n'.join(list(difflib.unified_diff(la, lb, lineterm='', n=0))[:30]))
sys.exit(1 if diff or eb else 0)
