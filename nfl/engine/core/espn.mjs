// ESPN's free pages -> small rows. No network here; every function takes the page's JSON.
import { B, BOX } from './box.mjs';
import { abbr } from './teams.mjs';
import { etHour, isNum, wkOf } from './util.mjs';

export const SITE = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl';
export const CORE = 'https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/events';
export const oddsUrl = (id, page = 1) => `${CORE}/${id}/competitions/${id}/odds/100/propBets?limit=1000&page=${page}`;   // 100 = DraftKings (its football lines come without prices)
// The Super Bowl is ESPN's playoff week 4 since the 2026 season. Before that week 4 was the Pro Bowl and the Super Bowl week 5.
export const weekUrl = (wk) => { const y = Math.floor(wk / 100), w = wk % 100; return `${SITE}/scoreboard?dates=${y}&seasontype=${w > 18 ? 3 : 2}&week=${w > 18 ? (w === 22 && y < 2026 ? 5 : w - 18) : w}&limit=40`; };
export const nextWeek = (wk) => (wk % 100 >= 22 ? null : wk + 1);

// ---------------------------------------------------------------- one week's schedule
// A game whose time isn't set yet (all of Week 18 until the week before): ESPN then says midnight Eastern, which is the evening before on the
// West Coast. Keep the day, count on early afternoon, and mark it so the page doesn't show a time nobody announced.
export const kickoff = (c, date) => (c.timeValid === false ? { start: etHour(date) < 3 ? new Date(Date.parse(date) + 13 * 3600e3).toISOString().replace(':00.000Z', 'Z') : date, tbd: 1 } : { start: date });
const WET = /rain|shower|snow|sleet|flurr|storm|ice|drizzle/i;
export function parseScoreboard(sb) {
  return (sb?.events || []).map(e => {
    const c = e.competitions?.[0]; if (!c || c.competitors?.length !== 2) return null; const type = +e.season?.type || 2; if (type !== 2 && type !== 3) return null;
    const h = c.competitors.find(t => t.homeAway === 'home') || c.competitors[0], a = c.competitors.find(t => t !== h), st = e.status || c.status || {}, o = c.odds?.[0], home = abbr(h.team.abbreviation), away = abbr(a.team.abbreviation), w = e.weather || {}, sit = c.situation, lp = sit?.lastPlay?.probability;
    return {
      id: String(e.id), wk: wkOf(+e.season.year, type, +e.week?.number || +sb?.week?.number || 1), ...kickoff(c, e.date), home, away, state: st.type?.state || 'pre', done: !!st.type?.completed, off: /postponed|canceled|cancelled/i.test(st.type?.name || ''),
      detail: st.type?.shortDetail || '', period: +st.period || 0, clock: +st.clock || 0, score: [+h.score || 0, +a.score || 0], neutral: !!c.neutralSite, indoor: !!c.venue?.indoor, spread: homeSpread(o?.details, home, away), total: isNum(+o?.overUnder) && +o.overUnder > 0 ? +o.overUnder : null,
      tv: (c.broadcasts || []).filter(b => b.market === 'national').flatMap(b => b.names || []).slice(0, 2), rec: [h, a].map(t => (t.records || []).find(r => /total|overall/i.test(r.type || r.name || ''))?.summary || t.records?.[0]?.summary || ''),
      temp: isNum(+w.temperature) && w.temperature != null ? +w.temperature : null, sky: String(/^\d+$/.test(w.displayValue || '') ? w.conditionId || '' : w.displayValue || ''), wet: WET.test(`${w.displayValue} ${w.conditionId}`), wp: isNum(lp?.homeWinPercentage) ? lp.homeWinPercentage : null, sit: st.type?.state === 'in' ? { t: sit?.downDistanceText || '', poss: sit?.possession ? (String(sit.possession) === String(h.team.id) ? home : away) : null } : null
    };
  }).filter(Boolean);
}
// "KC -4.5" -> the home team's spread (negative = favored)
export function homeSpread(details, home, away) {
  const m = String(details || '').match(/^([A-Z]+)\s+([+-]?\d+(?:\.\d+)?)$/i); if (!m) return /^(even|pk|pick)/i.test(String(details || '')) ? 0 : null; const t = abbr(m[1]), v = +m[2]; return t === home ? v : t === away ? -v || 0 : null;
}

// ---------------------------------------------------------------- one finished (or running) game
const two = (v) => String(v || '0/0').split(/[/-]/).map(x => +x || 0);
export function parseSummary(s) {
  const c = s?.header?.competitions?.[0]; if (!c) return null; const h = c.competitors.find(t => t.homeAway === 'home'), a = c.competitors.find(t => t.homeAway === 'away'); if (!h || !a) return null;
  const home = abbr(h.team.abbreviation), away = abbr(a.team.abbreviation), box = new Map(), names = {}, st = c.status || {}, wp = (s.winprobability || []).at(-1)?.homeWinPercentage;
  (s.boxscore?.players || []).forEach(t => {
    const side = abbr(t.team?.abbreviation) === home ? 0 : 1;
    (t.statistics || []).forEach(g => { const at = Object.fromEntries((g.keys || []).map((k, i) => [k, i])); (g.athletes || []).forEach(x => {
      const id = +x.athlete?.id; if (!id) return; const v = x.stats || [], n = (k) => +String(v[at[k]] ?? 0).replace(/,/g, '') || 0; let r = box.get(id); if (!r) { r = new Array(BOX.length).fill(0); r[B.pid] = id; r[B.side] = side; r[B.pos] = null; r[B.snap] = null; box.set(id, r); } names[id] = [x.athlete.displayName, null, x.athlete.jersey || ''];
      if (g.name === 'passing') { const [cm, at2] = two(v[at['completions/passingAttempts']]); r[B.cmp] = cm; r[B.att] = at2; r[B.pyd] = n('passingYards'); r[B.ptd] = n('passingTouchdowns'); r[B.int] = n('interceptions'); r[B.sk] = two(v[at['sacks-sackYardsLost']])[0]; }
      else if (g.name === 'rushing') { r[B.car] = n('rushingAttempts'); r[B.ryd] = n('rushingYards'); r[B.rtd] = n('rushingTouchdowns'); r[B.rlg] = n('longRushing'); }
      else if (g.name === 'receiving') { r[B.rec] = n('receptions'); r[B.cyd] = n('receivingYards'); r[B.ctd] = n('receivingTouchdowns'); r[B.clg] = n('longReception'); r[B.tgt] = n('receivingTargets'); }
      else if (g.name === 'kicking') { r[B.fgm] = two(v[at['fieldGoalsMade/fieldGoalAttempts']])[0]; r[B.xpm] = two(v[at['extraPointsMade/extraPointAttempts']])[0]; r[B.kpt] = n('totalKickingPoints'); }
      else if (g.name === 'kickReturns') r[B.xtd] += n('kickReturnTouchdowns'); else if (g.name === 'puntReturns') r[B.xtd] += n('puntReturnTouchdowns'); else if (g.name === 'interceptions') r[B.xtd] += n('interceptionTouchdowns');
    }); });
  });
  const o = (s.pickcenter || []).find(p => String(p.provider?.id) === '100') || s.pickcenter?.[0];
  return { id: String(s.header.id), start: c.date, home, away, neutral: !!c.neutralSite, state: st.type?.state || '', done: !!st.type?.completed, detail: st.type?.shortDetail || '', period: +st.period || 0, clock: clockSec(st.displayClock), score: [+h.score || 0, +a.score || 0], spread: homeSpread(o?.details, home, away), total: isNum(+o?.overUnder) && +o.overUnder > 0 ? +o.overUnder : null, wp: isNum(wp) ? wp : null, box: [...box.values()], names, wk: s.header?.season ? wkOf(+s.header.season.year, +s.header.season.type, +s.header.week || 1) : null };
}
// A game that is never played, or not within a week. One moved by a day or two still counts, so its legs wait. g: its game page, start: the
// kickoff the bet was made for.
export const calledOff = (g, start, now) => !!g && !g.done && (/cancell?ed/i.test(g.detail || '') || now - Date.parse(start) > 7 * 864e5);
const clockSec = (t) => { const m = String(t || '').match(/^(\d+):(\d+)/); return m ? +m[1] * 60 + +m[2] : 0; };

// ---------------------------------------------------------------- DraftKings lines (no prices for football)
const LINE = { 'Total Passing Yards': 'PASS', 'Total Passing Touchdowns': 'PTD', 'Total Pass Completions': 'CMP', 'Total Passing Attempts': 'ATT', 'Total Passing Interceptions': 'INT', 'Total Passing Plus Rushing Yards': 'P+R', 'Total Rushing Yards': 'RUSH', 'Total Carries': 'CAR', 'Total Rushing Plus Receiving Yards': 'R+R', 'Total Receiving Yards': 'RECY', 'Total Receptions': 'REC', 'Longest Reception': 'LREC', 'Longest Rush': 'LRSH', 'Total Kicking Points': 'KP' };
const athlete = (it) => +(String(it?.athlete?.$ref || '').match(/athletes\/(\d+)/) || [])[1] || null;
// -> [[pid, stat, line, openLine]], one line per player and stat
export function parseLines(items) {
  const out = new Map(); (items || []).forEach(a => { const s = LINE[String(a?.type?.name || '').replace(' (incl. overtime)', '').trim()], pid = athlete(a), v = +a?.current?.target?.value, o = +a?.open?.target?.value; if (!s || !pid || !(v > 0) || v % 1 !== 0.5) return; const k = `${pid}|${s}`; if (!out.has(k)) out.set(k, [pid, s, v, o > 0 && o % 1 === 0.5 ? o : null]); });
  return [...out.values()].sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]));
}

// ---------------------------------------------------------------- who is out, and rosters
export function parseInjuries(j) {
  const out = []; (j?.injuries || []).forEach(t => (t.injuries || []).forEach(x => {
    const link = (x.athlete?.links || []).map(l => String(l.href || '').match(/\/id\/(\d+)/)).find(Boolean), pid = +(x.athlete?.id || link?.[1]) || null; if (!pid || /^active$/i.test(x.status || '')) return; const team = abbr(x.athlete?.team?.abbreviation || '');
    out.push({ pid, name: x.athlete.displayName, team: team || null, status: String(x.status || ''), note: String(x.shortComment || '').slice(0, 260), what: [x.details?.side, x.details?.type].filter(v => v && !/not specified/i.test(v)).join(' '), pos: x.athlete?.position?.abbreviation || '', at: x.date || null });
  })); return out;
}
export const isOut = (s) => /^(out|doubtful|suspen|injured reserve|physically unable|non-football|reserve|did not)/i.test(s || '');
export const isQuestionable = (s) => /^(questionable|day-to-day|probable|game time)/i.test(s || '');
export const POS = { QB: 'Q', RB: 'R', FB: 'R', HB: 'R', WR: 'W', TE: 'T', K: 'K', PK: 'K' };
export function parseRoster(j) { return (j?.athletes || []).flatMap(g => g.items || [g]).filter(a => a?.id && a.displayName).map(a => ({ pid: +a.id, name: a.displayName, num: a.jersey || '', pos: POS[a.position?.abbreviation] || a.position?.abbreviation || '', htIn: +a.height || null, wt: +a.weight || null, age: a.age || null })); }
