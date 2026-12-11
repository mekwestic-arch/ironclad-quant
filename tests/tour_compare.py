"""Press every button the site has, on v1.1 (the Project's copy) and on the new build, against the same synthetic ESPN,
and compare what comes out. Usage: python3 tests/tour_compare.py [old.html] [new.html]"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
OLD = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'nfl_v1.1.html')
NEW = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '..', 'dist', 'ironclad_quant_nfl_terminal.html')

def tour(path):
    os.environ['NFL_PAGE'] = path
    import importlib, harness
    importlib.reload(harness)
    out = {}
    with harness.sync_playwright() as p:
        r = harness.Run(p); pg = r.open(); r.wait_history(); pg.wait_for_timeout(1500)
        E = pg.evaluate
        out['history'] = E("({ weeks: Object.keys(state.histWeeks).length, picks: state.picks.length, live: state.picks.filter(p => p.source === 'live').length, settled: state.picks.filter(p => p.status === 'Hit' || p.status === 'Miss').length, hits: state.picks.filter(p => p.status === 'Hit').length, ladders: state.ladders.length, auditWeeks: Object.keys(state.gradeAudit.weeks || {}).length })")
        out['picks_sig'] = E("state.picks.filter(p => p.source === 'rebuilt').map(p => `${p.weekKey}|${p.athleteId}|${p.market}|${p.line}|${p.grade}|${p.status}`).sort().join(';').length")
        out['picks_hash'] = E("(() => { const s = state.picks.filter(p => p.source === 'rebuilt').map(p => `${p.weekKey}|${p.athleteId}|${p.market}|${p.line}|${p.grade}|${p.status}`).sort().join(';'); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; })()")
        out['board'] = E("({ cards: document.querySelectorAll('#board-grid > *').length, cand: cand.rows.length, props: state.props.length, first: boardEvals().slice(0, 5).map(e => [e.player, e.market, e.line, e.grade, +e.hitProb.toFixed(4)]) })")
        # slate: open a game's projections
        pg.click('text=Open player projections >> nth=0'); pg.wait_for_timeout(800)
        out['sheet'] = E("document.body.innerText.includes('Projections open')")
        # deep-dive from the first card
        pg.click('#board-grid button:has-text("Deep-Dive") >> nth=0'); pg.wait_for_timeout(400)
        out['deepdive'] = E("({ open: !document.getElementById('deepdive-modal').classList.contains('hidden'), len: document.getElementById('dd-body').innerText.length > 200, proj: evaluateProp(dd.prop).proj })")
        E("closeDeepDive()")
        # slip: add the first card, stake, track
        n0 = E("state.trackedSlips.length")
        pg.click('#board-grid button:has-text("Add to Slip") >> nth=0') if pg.query_selector('#board-grid button:has-text("Add to Slip")') else E("toggleSlipProp(boardEvals()[0].id)")
        pg.wait_for_timeout(200)
        E("addStake(5)"); E("trackPaperSlip()"); pg.wait_for_timeout(300)
        out['slip'] = E(f"({{ legs: state.slip.length, tracked: state.trackedSlips.length - {n0} }})")
        # grade filters and sorts
        out['filters'] = {}
        for g in ['ALL', 'IRONCLAD', 'PRICED', 'TRAPS', 'UNPRICED', 'GOLD']:
            E(f"setGradeFilter('{g}')"); pg.wait_for_timeout(120)
            out['filters'][g] = E("document.querySelectorAll('#board-grid > *').length")
        E("setGradeFilter('ALL')")
        out['sorts'] = {}
        for o in E("[...document.querySelectorAll('#board-sort option')].map(o => o.value)"):
            pg.select_option('#board-sort', o); pg.wait_for_timeout(150)
            out['sorts'][o] = E("(document.querySelector('#board-grid h3') || {}).innerText || ''")
        # every tab, every scope
        for t in ['usage', 'matrix', 'parlays', 'history', 'ai', 'board']:
            E(f"switchTab('{t}')"); pg.wait_for_timeout(500)
        E("switchTab('usage')"); pg.wait_for_timeout(300)
        for b in pg.query_selector_all('[onclick^="setUsageScope"]'): b.click(); pg.wait_for_timeout(250)
        out['usage_rows'] = E("document.querySelectorAll('#tab-usage tr').length")
        E("switchTab('matrix')"); pg.wait_for_timeout(300)
        for b in pg.query_selector_all('[onclick^="setMatrixScope"]'): b.click(); pg.wait_for_timeout(250)
        out['matrix_rows'] = E("document.querySelectorAll('#tab-matrix tr').length")
        E("switchTab('parlays')"); pg.wait_for_timeout(500)
        out['parlays_text'] = E("document.getElementById('tab-parlays').innerText.length > 100")
        E("switchTab('history')"); pg.wait_for_timeout(400)
        E("setHistSub('model')"); pg.wait_for_timeout(300); out['hist_model'] = E("document.getElementById('tab-history').innerText.length")
        E("setHistSub('paper')"); pg.wait_for_timeout(300); out['hist_paper'] = E("document.getElementById('tab-history').innerText.length > 100")
        E("switchTab('board')")
        # weeks back and forth
        E("shiftWeek(-1)"); pg.wait_for_timeout(1500)
        out['last_week'] = E("[state.viewWeek, document.querySelectorAll('#board-grid > *').length]")
        E("goToCurrentWeek()"); pg.wait_for_timeout(1500)
        out['back'] = E("state.viewWeek")
        # panels and modals
        E("openGoldMotorPanel()"); pg.wait_for_timeout(300)
        out['gold'] = E("[...document.querySelectorAll('[id$=modal]')].filter(m => !m.classList.contains('hidden')).map(m => m.id)")
        E("[...document.querySelectorAll('[id$=modal]')].forEach(m => hideModal(m.id))")
        E("openCustomPropModal()"); pg.wait_for_timeout(200)
        out['custom'] = E("!document.getElementById('custom-prop-modal').classList.contains('hidden')")
        E("closeCustomPropModal()")
        E("openRulebook()"); pg.wait_for_timeout(200)
        out['rulebook'] = E("[...document.querySelectorAll('[id$=modal]')].filter(m => !m.classList.contains('hidden')).map(m => m.id)")
        E("[...document.querySelectorAll('[id$=modal]')].forEach(m => hideModal(m.id))")
        with pg.expect_download() as d1: E("exportBackup()")
        with pg.expect_download() as d2: E("exportPicksCsv()")
        out['downloads'] = [d1.value.suggested_filename.split('_')[0], d2.value.suggested_filename.split('_')[0]]
        E("refreshInjuries()"); pg.wait_for_timeout(1500)
        out['errors'] = [e for e in r.errors if 'favicon' not in e]
        r.close()
    return out

a, b = tour(OLD), tour(NEW)
same, diff = [], []
for k in a:
    (same if a[k] == b.get(k) else diff).append(k)
print('same:', ', '.join(same))
for k in diff: print(f'DIFF {k}:\n  v1.1 {json.dumps(a[k])[:400]}\n  new  {json.dumps(b.get(k))[:400]}')
