"""Compare v1's claimed probabilities/EV with v2 on the identical Dec 6 sample inputs (manual baselines, ESPN offline)."""
import os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = 'file://' + os.path.join(ROOT, 'dist', 'ironclad_quant_terminal_v2.html')
JS = r"""
(() => {
  const S = __ironclad;
  const T = (a) => TEAMS.find(t => t.abbr === a);
  // ---- v1 formula, reproduced verbatim from the v1 file ----
  function v1(prop) {
    const opp = T(prop.opp), l7 = prop.l7;
    const usgDelta = +(l7.usg - l7.sznUsg).toFixed(1);
    const drtgFactor = 1 + ((opp.adjDrtg - 114.0) / 114.0) * 0.45;
    const paceFactor = 1 + ((opp.pace - 98.2) / 98.2) * 0.35;
    const usgFactor = 1 + (Math.max(-3, Math.min(6, usgDelta)) * 0.012);
    const proj = +(prop.baseAvg * drtgFactor * paceFactor * usgFactor + (prop.injBoost || 0)).toFixed(1);
    let cv = 0.22;
    if (prop.market === 'REB') cv = 0.24; else if (prop.market === 'AST') cv = 0.26; else if (prop.market === '3PM') cv = 0.46;
    else if (prop.market === 'PTS') cv = l7.threePar >= 0.45 ? 0.28 : 0.20; else cv = 0.19;
    const sd = Math.max(1.1, +(proj * cv).toFixed(2));
    const t = 1 / (1 + 0.2316419 * Math.abs((prop.line - proj) / sd)); const x = (prop.line - proj) / sd;
    const d = 0.3989422804014327 * Math.exp(-x * x / 2);
    const pp = d * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    const cdf = x > 0 ? 1 - pp : pp;
    const hit = Math.min(0.97, Math.max(0.03, 1 - cdf));
    return { proj, hit, ev: (hit * prop.mult - 1) * 100 };
  }
  const INJ = { p2: 1.8, p3: 1.1, p4: 0.6, p7: 2.6, p8: 2.8, p9: 1.4 }; // v1 injBoost values
  return S.SAMPLE_PROPS.map(p => {
    const o = v1({ ...p, injBoost: INJ[p.id] || 0 });
    const n = S.evaluateQuantProp(p);
    return { player: p.player, line: `${p.side} ${p.line} ${p.market} @${p.mult}`, v1proj: o.proj, v1hit: +(o.hit*100).toFixed(1), v1ev: +o.ev.toFixed(1),
             v2proj: n.proj, v2hit: +(n.hitProb*100).toFixed(1), v2ev: n.evPct, v2grade: n.grade, src: n.dataSource };
  });
})()
"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox'])
    pg = b.new_page()
    pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith('file://') else r.abort())
    pg.goto(PAGE)
    pg.wait_for_function("window.__ironclad", timeout=10000)
    pg.evaluate("window.TEAMS = " + json.dumps(None) + ";")
    teams = pg.evaluate("(() => { const out=[]; for (const id of ['SAC','CLE','WAS','PHX','MIL','UTA','OKC','LAL','DEN','NYK','ORL','HOU']) out.push(id); return out; })()")
    pg.evaluate("window.TEAMS = (" + "() => { const s = document.createElement('div'); return null; })()")
    # expose TEAMS_DATA through the evaluator of a prop's own team object
    pg.evaluate("window.TEAMS = __ironclad.SAMPLE_PROPS.map(p => __ironclad.evaluateQuantProp(p)).flatMap(e => [e.ownTeam, e.oppTeam])")
    rows = pg.evaluate(JS)
    b.close()
print(f"{'player':26}{'line':26}{'v1 proj':>8}{'v1 hit':>8}{'v1 EV':>8} | {'v2 proj':>8}{'v2 hit':>8}{'v2 EV':>8} {'grade':>6}")
for r in rows:
    print(f"{r['player'][:25]:26}{r['line'][:25]:26}{r['v1proj']:>8}{r['v1hit']:>8}{r['v1ev']:>8} | {r['v2proj']:>8}{r['v2hit']:>8}{r['v2ev']:>8} {r['v2grade']:>6}")
import statistics
print('mean v1 EV', round(statistics.mean(r['v1ev'] for r in rows),1), ' mean v2 EV', round(statistics.mean(r['v2ev'] for r in rows),1))
print('v1 +EV count', sum(r['v1ev']>0 for r in rows), ' v2 +EV count', sum(r['v2ev']>0 for r in rows))
json.dump(rows, open(os.path.join(ROOT,'tests','v1_vs_v2.json'),'w'), indent=1)
