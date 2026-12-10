import os, json
HERE = os.path.dirname(os.path.abspath(__file__)); __file__ = os.path.join(HERE, 'e2e.py')
exec(open(__file__).read().split('with sync_playwright() as p:')[0])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox', '--allow-file-access-from-files'])
    ctx = b.new_context(viewport={'width': 1500, 'height': 1000}, timezone_id='America/Los_Angeles')
    ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith('file://') else handler(route))
    page = ctx.new_page()
    page.add_init_script("window.__IRONCLAD_NO_AUTO_HISTORY = true")
    page.clock.set_fixed_time('2026-12-07T19:00:00Z')
    page.goto(PAGE)
    page.wait_for_function("__ironclad.state.customProps.filter(p => p.isAuto).length >= 10", timeout=60000)
    page.wait_for_timeout(1500)
    print(page.evaluate("""(() => {
      const S = __ironclad, today = S.state.todayKey;
      const autos = S.state.customProps.filter(p => p.isAuto);
      const f = { players: 0, probeOk: 0, mins: 0, rungs: 0, pRange: 0, flags: 0, l10: 0, szn: 0, insul: 0 };
      const ex = [];
      const seen = new Set();
      autos.forEach(a => {
        if (seen.has(a.athleteId)) return; seen.add(a.athleteId); f.players++;
        const base = { ...a, isAuto: false };
        const probe = S.evaluateQuantProp({ ...base, market: 'PTS', line: 0.5, mult: null });
        if (!probe.dist) return; f.probeOk++;
        if (probe.build.minutes < 26) { ex.push(a.player + ' min ' + probe.build.minutes.toFixed(1)); return; } f.mins++;
        [['PTS',[10,15,20,25,30]],['REB',[4,6,8,10]],['AST',[2,4,6,8]],['PRA',[15,20,25,30,35,40]]].forEach(([m, rs]) => rs.forEach(r => {
          const ev = S.evaluateQuantProp({ ...base, market: m, line: r - 0.5, side: 'Over', mult: null }); f.rungs++;
          if (!(ev.hitProb >= 0.75 && ev.hitProb <= 0.93)) return; f.pRange++;
          if (ev.flags.some(x => x.sev === 'red' || ['BLOWOUT','INJ','FOUL_W'].includes(x.code))) { if (ex.length < 12) ex.push(a.player+' '+m+r+' flags '+ev.flags.map(x=>x.code).join('/')); return; } f.flags++;
          const h = ev.hitL10, hs = ev.hitSeason; const n10 = h ? h.n - h.pushes : 0, ns = hs ? hs.n - hs.pushes : 0;
          if (n10 < 8 || h.hits / n10 < 0.8) { if (ex.length < 20) ex.push(a.player+' '+m+r+' p'+ev.hitProb.toFixed(2)+' L10 '+(h?h.hits+'/'+n10:'-')); return; } f.l10++;
          if (ns < 10 || hs.hits / ns < 0.75) return; f.szn++;
          if ((ev.insul ?? 0) < 60) return; f.insul++;
        }));
      });
      return JSON.stringify({ f, ex });
    })()"""))
    b.close()
