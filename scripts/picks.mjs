// Ironclad Quant: log the site's own NBA picks without anyone opening it (run by .github/workflows/picks.yml).
// Opens this repo's classic/index.html (v3.11, kept for the January tests) in headless Chrome, waits for the season replay and tonight's DraftKings scan, and saves the
// auto picks the page shows to data/picks/nba/{YYYYMMDD}.json. Only games that haven't tipped; nothing is ever rewritten.
//   picks: { key: { player, team, opp, eventId, start, market, side, line, proj } }        key = eventId|player|market|side|line
//   runs:  [{ at, version, calibDays, list: [[key, rank, American price, chance, chance needed, grade], ...], mine: [same] }]
//   list = likeliest of any stat (the main test); mine = the owner's kinds of plays ("My plays", from site v3.8);
//   match = "Best matchups" (from site v3.10)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

// Runs inside the page. DraftKings-line picks for today's games that haven't started, as the site tracks them.
export function readPicks(style) {
  const I = window.__ironclad, S = I.state, now = Date.now();
  I.setPlayStyle(style);
  I.runAutoTrack();
  const props = new Map(S.customProps.map(p => [p.id, p]));
  return S.autoTracked.filter(r => r.date === S.todayKey && !r.locked && r.source === 'live' && r.book === 'DK' && r.autoRank && r.mult && Date.parse(r.tipISO) > now)
    .sort((a, b) => a.autoRank - b.autoRank)
    .map(r => ({ player: r.player, team: r.team, opp: r.opp, eventId: r.eventId, start: r.tipISO, market: r.market, side: r.side, line: r.line, proj: r.proj,
      rank: r.autoRank, am: props.get(r.propId)?.bookAm || null, p: r.modelProb, needs: +((1 - (r.pushProb || 0)) / r.mult).toFixed(4), grade: r.grade }));
}
export function merge(doc, rows, meta, own = [], soft = []) {
  const pack = (rs) => rs.map(r => {
    const key = [r.eventId, r.player, r.market, r.side, r.line].join('|');
    if (!doc.picks[key]) doc.picks[key] = { player: r.player, team: r.team, opp: r.opp, eventId: r.eventId, start: r.start, market: r.market, side: r.side, line: r.line, proj: r.proj };
    return [key, r.rank, r.am, r.p, r.needs, r.grade];
  });
  const list = pack(rows), mine = pack(own), match = pack(soft);
  if (!list.length && !doc.runs.length) return false;
  doc.runs.push({ ...meta, list, mine, match });
  return true;
}

async function main() {
  const { chromium } = await import('playwright-core');
  const types = { '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  const srv = http.createServer((q, r) => {
    const f = path.join(ROOT, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/\/$/, '/index.html'));
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'content-type': types[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await (await browser.newContext({ timezoneId: 'America/Los_Angeles', viewport: { width: 1400, height: 1000 } })).newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${srv.address().port}/classic/`);
    const status = () => page.evaluate(() => {
      const I = window.__ironclad, S = I?.state; if (!S) return {};
      const up = (S.slate.games || []).filter(g => g.state === 'pre' || Date.parse(g.tipISO) > Date.now()).length;
      return { today: S.todayKey, slate: S.slate.dateKey, loading: S.slate.loading, up, busy: !!(I.histState.busy ?? I.histState.running), left: I.datesToRebuild().length,
        scanning: !!I.candState.loading, built: +new Date(I.candState.builtAt || 0), props: I.candState.rows?.length || 0, calib: Object.keys(I.calibStore.days || {}).length, v: I.APP_VERSION };
    });
    // Ready = the season is replayed, the scan is done, and nothing has changed for 30 seconds.
    const t0 = Date.now(); let s = {}, sig = '', since = Date.now(), ready = false;
    while (Date.now() - t0 < 8 * 60e3) {
      await page.waitForTimeout(5000); s = await status();
      if (s.today && s.slate === s.today && !s.loading && !s.up && Date.now() - t0 > 30e3) { console.log('no games left today', JSON.stringify(s)); return; }
      const now = JSON.stringify([s.busy, s.left, s.scanning, s.built, s.calib]);
      if (now !== sig) { sig = now; since = Date.now(); }
      if (s.props && !s.busy && !s.left && !s.scanning && s.calib >= 20 && Date.now() - since > 30e3) { ready = true; break; }
    }
    console.log(`after ${Math.round((Date.now() - t0) / 1000)} s`, JSON.stringify(s), 'page errors:', errors.length, errors.slice(0, 3));
    if (!ready) throw new Error('the page never settled; nothing saved');
    const rows = await page.evaluate(readPicks, 'any'), own = await page.evaluate(readPicks, 'mine'), soft = await page.evaluate(readPicks, 'match');
    const dir = path.join(ROOT, 'data', 'picks', 'nba'), file = path.join(dir, `${s.today}.json`);
    let doc; try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { doc = { v: 1, date: s.today, picks: {}, runs: [] }; }
    console.log(`${rows.length} DraftKings picks`, JSON.stringify(rows.slice(0, 5)), `${own.length} of the owner's kinds`, `${soft.length} best matchups`);
    if (!merge(doc, rows, { at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'), version: s.v, calibDays: s.calib }, own, soft)) return;
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, JSON.stringify(doc));
  } finally { await browser.close(); srv.close(); }
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e.message); process.exit(1); });
