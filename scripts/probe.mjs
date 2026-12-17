// One-off: can a GitHub-hosted runner read ESPN's public odds feed (no key)?
import fs from 'node:fs';
const out = { at: new Date().toISOString(), tries: [] };
async function get(url) { const t0 = Date.now(); try { const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } }); const txt = await r.text(); return { url: url.replace(/\?.*$/, ''), status: r.status, ms: Date.now() - t0, bytes: txt.length, json: (() => { try { return JSON.parse(txt); } catch { return null; } })() }; } catch (e) { return { url, err: String(e) }; } }
for (const [sport, lg] of [['basketball', 'nba'], ['football', 'nfl']]) {
  const sb = await get(`https://site.api.espn.com/apis/site/v2/sports/${sport}/${lg}/scoreboard`);
  const ev = sb.json?.events?.find(e => e.status?.type?.state === 'pre') || sb.json?.events?.[0];
  const rec = { lg, scoreboard: { status: sb.status, events: sb.json?.events?.length ?? null, err: sb.err } };
  if (ev) {
    const od = await get(`https://sports.core.api.espn.com/v2/sports/${sport}/leagues/${lg}/events/${ev.id}/competitions/${ev.id}/odds`);
    rec.odds = { status: od.status, items: od.json?.items?.length ?? null, providers: (od.json?.items || []).map(i => i.provider?.name), err: od.err };
    const ref = (od.json?.items || []).find(i => i.propBets)?.propBets?.$ref;
    if (ref) { const pb = await get(ref.replace('http:', 'https:') + '&limit=1000'); rec.props = { status: pb.status, count: pb.json?.count ?? null, sample: (pb.json?.items || []).slice(0, 2).map(i => [i.type?.name, i.current?.target?.value, i.odds?.american?.value]), err: pb.err }; }
  }
  out.tries.push(rec);
}
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/probe.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out));
