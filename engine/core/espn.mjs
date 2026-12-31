// ESPN's free pages -> small rows. No network here; every function takes the page's JSON.
import { etDay, etTime, isNum } from './util.mjs';
import { abbr } from './teams.mjs';

export const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
export const CORE = 'https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/events';
export const oddsUrl = (id, page = 1) => `${CORE}/${id}/competitions/${id}/odds/100/propBets?limit=1000&page=${page}`;   // 100 = DraftKings

// ---------------------------------------------------------------- stats
export const STATS = ['PTS', 'REB', 'AST', '3PM', 'P+A', 'P+R', 'R+A', 'PRA', 'STL', 'BLK', 'S+B'];
const MAIN = { 'Total Points': 'PTS', 'Total Rebounds': 'REB', 'Total Assists': 'AST', 'Total 3-Point Field Goals': '3PM', 'Total Points and Assists': 'P+A', 'Total Points and Rebounds': 'P+R', 'Total Assists and Rebounds': 'R+A', 'Total Rebounds and Assists': 'R+A', 'Total Points, Rebounds, and Assists': 'PRA', 'Total Steals': 'STL', 'Total Blocks': 'BLK', 'Total Steals and Blocks': 'S+B' };
const LADDER = { 'Points Milestones': 'PTS', 'Rebounds Milestones': 'REB', 'Assists Milestones': 'AST', '3-Point Field Goals Milestones': '3PM', 'Points + Assists Milestones': 'P+A', 'Points + Rebounds Milestones': 'P+R', 'Points + Assists + Rebounds Milestones': 'PRA', 'Rebounds + Assists Milestones': 'R+A', 'Steals Milestones': 'STL', 'Blocks Milestones': 'BLK' };

// One player's finished game. Order matters: saved files use these positions.
export const BOX = ['pid', 'side', 'start', 'min', 'pts', 'reb', 'ast', 'tpm', 'stl', 'blk', 'tov', 'fgm', 'fga', 'tpa', 'ftm', 'fta', 'oreb', 'pf', 'pm',
  'raA', 'raM', 'ptA', 'ptM', 'mdA', 'mdM', 'c3A', 'c3M', 'a3A', 'a3M', 'drive', 'cut', 'putback', 'pullup', 'post'];
export const B = Object.fromEntries(BOX.map((k, i) => [k, i]));
export const statOf = (r, s) => {
  switch (s) {
    case 'PTS': return r[B.pts]; case 'REB': return r[B.reb]; case 'AST': return r[B.ast]; case '3PM': return r[B.tpm]; case 'STL': return r[B.stl]; case 'BLK': return r[B.blk];
    case 'P+A': return r[B.pts] + r[B.ast]; case 'P+R': return r[B.pts] + r[B.reb]; case 'R+A': return r[B.reb] + r[B.ast]; case 'PRA': return r[B.pts] + r[B.reb] + r[B.ast]; case 'S+B': return r[B.stl] + r[B.blk];
    default: return null;
  }
};

// ---------------------------------------------------------------- shots
export const ZONES = ['ra', 'pt', 'md', 'c3', 'a3'];   // at the rim, rest of the paint, mid-range, corner three, other threes
export function shotKind(play) {
  const t = String(play?.type?.text || '').toLowerCase(), c = play?.coordinate || {};
  const three = +play?.pointsAttempted === 3 || +play?.scoreValue === 3 || /three point/i.test(play?.text || '');
  const okXY = c.x != null && Number.isFinite(+c.x) && Number.isFinite(+c.y) && Math.abs(+c.x) < 100 && Math.abs(+c.y) < 100;
  const feet = +(String(play?.text || '').match(/(\d+)-foot/) || [])[1];
  const x = +c.x - 25, y = +c.y, d = okXY ? Math.hypot(x, y) : Number.isFinite(feet) ? feet : /layup|dunk|tip/.test(t) ? 2 : 10;
  const corner = three && okXY && y <= 8 && Math.abs(x) >= 20, ra = !three && d <= 4.5, paint = !three && !ra && (okXY ? Math.abs(x) <= 8 && y <= 14 : d < 12), drive = /driving/.test(t);
  return {
    zone: ra ? 0 : paint ? 1 : !three ? 2 : corner ? 3 : 4, made: !!play?.scoringPlay,
    style: [drive, !drive && /cutting|alley|dunk/.test(t), /putback|\btip\b/.test(t), /pull ?-?up|step ?back/.test(t), /hook|turn ?around|fade ?-?away/.test(t)].map(b => (b ? 1 : 0))
  };
}

// ---------------------------------------------------------------- one day's schedule
// A game whose time isn't set yet (it happens in the playoffs): ESPN then says midnight Eastern, which is the evening before on the West Coast.
// Keep the day, count on 7 PM, and mark it so the page doesn't show a time nobody announced.
export const tipoff = (c, date) => (c.timeValid === false ? { start: new Date(etTime(etDay(date), 19)).toISOString().replace(':00.000Z', 'Z'), tbd: 1 } : { start: date });
export function parseScoreboard(sb) {
  return (sb?.events || []).map(e => {
    const c = e.competitions?.[0]; if (!c || c.competitors?.length !== 2) return null;
    const h = c.competitors.find(t => t.homeAway === 'home') || c.competitors[0], a = c.competitors.find(t => t !== h), st = e.status || c.status || {}, o = c.odds?.[0];
    const spread = homeSpread(o?.details, abbr(h.team.abbreviation), abbr(a.team.abbreviation));
    return {
      id: String(e.id), ...tipoff(c, e.date), home: abbr(h.team.abbreviation), away: abbr(a.team.abbreviation), state: st.type?.state || 'pre', done: !!st.type?.completed, off: /postponed|canceled|cancelled/i.test(st.type?.name || ''),
      detail: st.type?.shortDetail || '', period: +st.period || 0, clock: +st.clock || 0, score: [+h.score || 0, +a.score || 0], season: +e.season?.type || 2, neutral: !!c.neutralSite,
      spread, total: isNum(+o?.overUnder) && +o.overUnder > 0 ? +o.overUnder : null, tv: (c.broadcasts || []).filter(b => b.market === 'national').flatMap(b => b.names || []).slice(0, 2), rec: [h, a].map(t => (t.records || []).find(r => /total|overall/i.test(r.type || r.name || ''))?.summary || t.records?.[0]?.summary || '')
    };
  }).filter(Boolean);
}
// "NYK -4.5" -> the home team's spread (negative = favored)
export function homeSpread(details, home, away) {
  const m = String(details || '').match(/^([A-Z]+)\s+([+-]?\d+(?:\.\d+)?)$/i); if (!m) return /^(even|pk|pick)/i.test(String(details || '')) ? 0 : null;
  const t = abbr(m[1]), v = +m[2]; return t === home ? v : t === away ? -v : null;
}

// ---------------------------------------------------------------- one finished (or running) game
export function parseSummary(s) {
  const c = s?.header?.competitions?.[0]; if (!c) return null;
  const h = c.competitors.find(t => t.homeAway === 'home'), a = c.competitors.find(t => t.homeAway === 'away'); if (!h || !a) return null;
  const home = abbr(h.team.abbreviation), away = abbr(a.team.abbreviation), shots = new Map(), box = [], dnp = [], names = {};
  (s.plays || []).forEach(p => {
    if (!p.shootingPlay || /free throw/i.test(p.type?.text || '')) return;
    const id = String(p.participants?.[0]?.athlete?.id || ''); if (!id) return;
    const v = shots.get(id) || new Array(15).fill(0), k = shotKind(p); v[k.zone * 2]++; if (k.made) v[k.zone * 2 + 1]++; k.style.forEach((q, i) => { v[10 + i] += q; }); shots.set(id, v);
  });
  (s.boxscore?.players || []).forEach(t => {
    const side = abbr(t.team?.abbreviation) === home ? 0 : 1, st = t.statistics?.[0]; if (!st) return;
    const at = Object.fromEntries((st.names || []).map((n, i) => [n, i])), two = (v) => String(v || '0-0').split('-').map(Number);
    (st.athletes || []).forEach(x => {
      const id = +x.athlete.id, v = x.stats || [], min = parseInt(v[at.MIN], 10); names[id] = [x.athlete.displayName, x.athlete.position?.abbreviation || '', x.athlete.jersey || ''];
      if (x.didNotPlay || !(min > 0)) { dnp.push([id, side, String(x.reason || 'DNP').slice(0, 60)]); return; }
      const n = (k) => +String(v[at[k]] ?? 0).replace('+', '') || 0, fg = two(v[at.FG]), tp = two(v[at['3PT']]), ft = two(v[at.FT]);
      box.push([id, side, x.starter ? 1 : 0, min, n('PTS'), n('REB'), n('AST'), tp[0], n('STL'), n('BLK'), n('TO'), fg[0], fg[1], tp[1], ft[0], ft[1], n('OREB'), n('PF'), n('+/-'), ...(shots.get(String(id)) || new Array(15).fill(0))]);
    });
  });
  const o = (s.pickcenter || []).find(p => String(p.provider?.id) === '100') || s.pickcenter?.[0], st = c.status || {};
  return {
    id: String(s.header.id), start: c.date, home, away, neutral: !!c.neutralSite, state: st.type?.state || '', done: !!st.type?.completed, detail: st.type?.shortDetail || '',
    score: [+h.score || 0, +a.score || 0], q: [h, a].map(t => (t.linescores || []).map(l => +(l.displayValue ?? l.value) || 0)), spread: homeSpread(o?.details, home, away), total: isNum(+o?.overUnder) && +o.overUnder > 0 ? +o.overUnder : null, box, dnp, names
  };
}

// A game that was called off or moved to another day. Betting sites give the money back, so a leg on it drops out instead of waiting for the
// make-up game weeks later. g: its game page (parseSummary), start: the tip the bet was made for.
export const calledOff = (g, start, now) => !!g && !g.done && (/postponed|cancell?ed/i.test(g.detail || '') || (g.state === 'pre' && Math.abs(Date.parse(g.start) - Date.parse(start)) > 20 * 3600e3) || now - Date.parse(start) > 4 * 864e5);

// ---------------------------------------------------------------- DraftKings prices
export const american = (v) => { const s = String(v ?? '').trim(); if (/^even$/i.test(s)) return 100; const x = Number(s.replace(/^\+/, '')); return s && Number.isFinite(x) && Math.abs(x) >= 100 ? x : null; };
const athlete = (it) => +(String(it?.athlete?.$ref || '').match(/athletes\/(\d+)/) || [])[1] || null;
// -> { main: [[pid, stat, line, over, under, openLine, openOver, openUnder]], miles: [[pid, stat, k, price]] }
export function parseProps(items) {
  const main = [], miles = [], seen = new Set();
  for (let i = 0; i < (items || []).length; i++) {
    const a = items[i], pid = athlete(a), type = String(a?.type?.name || '').trim(), v = +a?.current?.target?.value; if (!pid || !Number.isFinite(v)) continue;
    if (LADDER[type]) { const k = Math.ceil(v), over = american(a?.odds?.american?.value), key = `${pid}|${LADDER[type]}|${k}`; if (over != null && !seen.has(key)) { seen.add(key); miles.push([pid, LADDER[type], k, over]); } continue; }
    const stat = MAIN[type]; if (!stat) continue;
    const b = items[i + 1], pair = b && athlete(b) === pid && String(b?.type?.name || '').trim() === type && +b?.current?.target?.value === v; if (!pair) continue;
    i++;
    const over = american(a.odds?.american?.value), under = american(b.odds?.american?.value), key = `${pid}|${stat}`; if (over == null || under == null || seen.has(key)) continue;
    seen.add(key); const ol = +(a.open?.target?.value ?? a.odds?.total?.open); main.push([pid, stat, v, over, under, Number.isFinite(ol) && ol > 0 ? ol : null, american(a.odds?.american?.open), american(b.odds?.american?.open)]);
  }
  return { main, miles };
}

// ---------------------------------------------------------------- who is out, and rosters
export function parseInjuries(j) {
  const out = [];
  (j?.injuries || []).forEach(t => (t.injuries || []).forEach(x => {
    const link = (x.athlete?.links || []).map(l => String(l.href || '').match(/\/id\/(\d+)/)).find(Boolean), pid = +(x.athlete?.id || link?.[1]) || null; if (!pid) return;
    const team = abbr(x.athlete?.team?.abbreviation || ''); out.push({ pid, name: x.athlete.displayName, team: team || null, teamName: t.displayName, status: String(x.status || ''), note: String(x.shortComment || '').slice(0, 260), what: [x.details?.side, x.details?.type].filter(v => v && !/not specified/i.test(v)).join(' '), back: x.details?.returnDate || null, at: x.date || null });
  }));
  return out;
}
export const isOut = (s) => /^(out|doubtful|suspen|injured reserve)/i.test(s || '');
export const isQuestionable = (s) => /^(questionable|day-to-day|probable|game time)/i.test(s || '');
export const parseRoster = (j) => (j?.athletes || []).map(a => ({ pid: +a.id, name: a.displayName, num: a.jersey || '', pos: a.position?.abbreviation || '', ht: a.displayHeight || '', htIn: +a.height || null, wt: +a.weight || null, age: a.age || null }));
