// ESPN's free tennis pages -> small rows. No network here; every function takes the page's JSON.
import { CODE } from './countries.mjs';
import { CITY, EVENTS } from './events.mjs';
import { dayAt } from './util.mjs';
export const SITE = 'https://site.api.espn.com/apis/site/v2/sports/tennis';
export const boardUrl = (tour, day) => `${SITE}/${tour}/scoreboard?dates=${day}`, eventUrl = (tour, tid) => `${SITE}/${tour}/scoreboard/${tid}`, rankUrl = (tour) => `${SITE}/${tour}/rankings`;
// ESPN's round -> [our number, name]. 1 to 3 qualifying, 4 to 7 the early rounds, 8 groups, 9 quarterfinal, 10 semifinal, 12 final
const ROUND = { 11: [1, 'Qualifying, first round'], 12: [2, 'Qualifying, second round'], 14: [3, 'Qualifying, final round'], 1: [4, 'First round'], 2: [5, 'Second round'], 3: [6, 'Third round'], 4: [7, 'Fourth round'], 15: [8, 'Group stage'], 5: [9, 'Quarterfinal'], 6: [10, 'Semifinal'], 7: [12, 'Final'] };
export const roundName = (rd) => (Object.values(ROUND).find(r => r[0] === rd) || [0, ''])[1];
const SKIP = new Set(['865']);                               // the Next Gen Finals play sets to four, so nothing here fits them
const spot = (c) => { const v = String(c?.fullName || c?.displayName || '').split(',').map(s => s.trim()), city = v.find(q => CITY[q]) || null; return { city, land: city ? CITY[city][3] : CODE[v.at(-1)] || null, raw: v.length > 1 ? v.at(-2) : v[0] }; };
// One tournament from ESPN: name, city, surface and level, from our own table when we know it
export function tournament(e, places = {}, moved = {}) {
  const tid = String(e.id).split('-')[0], k = EVENTS[tid], v = spot(e.venue), city = v.city || k?.[1] || null, plain = k?.[0] || v.raw || e.shortName || e.name, small = /\b(wta )?125k?\b/i.test(e.name), at = (sex) => moved[`${sex}${tid}`] || k?.[2] || places[`${sex}|${String(plain).toLowerCase()}`]?.[0] || 'H';
  return { tid, name: plain, city, land: v.land, tz: CITY[city]?.[2] || 'UTC', sf: at, lv: (sex) => (e.major ? 4 : k?.[sex === 'm' ? 3 : 4] || (small ? 1 : 2)) };
}
// -> [{ id, tid, ev, city, tz, land, sex, lv, sf, rd, rn, start, sure, court, bo, state, off, ret, detail, sets, serve, win, p: [{ eid, n, c, seed }, ...] }]
export function parseBoard(j, places = {}, moved = {}) {
  const out = []; (j?.events || (j?.groupings ? [j] : [])).forEach(e => { const T = tournament(e, places, moved); if (SKIP.has(T.tid)) return;
    (e.groupings || []).forEach(g => { const slug = g.grouping?.slug || '', sex = slug === 'mens-singles' ? 'm' : slug === 'womens-singles' ? 'w' : null; if (!sex) return; const lv = T.lv(sex), sf = T.sf(sex);
      (g.competitions || []).forEach(c => { const ps = [...(c.competitors || [])].sort((a, b) => a.order - b.order); if (ps.length !== 2) return; const [rd, rn] = ROUND[c.round?.id] || [4, c.round?.displayName || ''], st = c.status?.type || {}, name = st.name || '', sets = [0, 1, 2, 3, 4].map(i => [ps[0].linescores?.[i], ps[1].linescores?.[i]]).filter(([a, b]) => a && b).map(([a, b]) => { const s = [Math.round(a.value) || 0, Math.round(b.value) || 0], t = a.tiebreak != null && b.tiebreak != null ? Math.min(a.tiebreak, b.tiebreak) : null; return t == null ? s : [...s, t]; }), at = c.venue?.court || '', serving = ps.findIndex(p => p.possession === true || p.serving === true);
        out.push({ id: `e${c.id}`, tid: T.tid, te: String(e.id), ev: T.name, city: T.city, tz: T.tz, land: T.land, sex, lv, sf, rd, rn, start: c.date || c.startDate, sure: c.timeValid ? 1 : 0, court: at, bo: lv === 4 && sex === 'm' && rd >= 4 ? 5 : 3, state: st.state || 'pre', off: /WALKOVER/.test(name) ? 'walkover' : /CANCEL/.test(name) ? 'canceled' : /POSTPONED/.test(name) ? 'later' : '', ret: /RETIRED|DEFAULT/.test(name) ? 1 : 0, detail: st.state === 'in' ? st.shortDetail || st.detail || '' : '', sets, serve: serving < 0 ? null : serving === 0 ? 1 : 0, win: ps[0].winner ? 1 : ps[1].winner ? 2 : null, p: ps.map(p => ({ eid: +p.id > 0 ? String(p.id) : null, n: p.athlete?.displayName || 'TBD', c: CODE[p.athlete?.flag?.alt] || '', seed: p.curatedRank?.current && p.curatedRank.current < 65 ? p.curatedRank.current : null })) }); }); }); });
  const seen = new Map(); out.forEach(m => seen.set(m.id, m)); return [...seen.values()];
}
// The tournaments on a page, without their matches: what's coming up. ESPN's date is midnight in New York on the first day
export const parseSoon = (j, places = {}, moved = {}) => (j?.events || []).map(e => { const T = tournament(e, places, moved), has = (s) => (e.groupings || []).some(g => g.grouping?.slug === `${s}s-singles`), sex = `${has('men') ? 'm' : ''}${has('women') ? 'w' : ''}`; return SKIP.has(T.tid) || !sex || !e.date ? null : { ev: T.name, d: dayAt(Date.parse(e.date), 'America/New_York'), sf: T.sf(sex[0]), sex, lv: Math.max(...[...sex].map(T.lv)) }; }).filter(Boolean);
export const FIXED = [{ ev: 'United Cup', d: '20270101', sf: 'H', sex: 'mw', lv: 2 }];                    // ESPN doesn't carry it
export const known = (m) => m.p.every(p => p.eid && !/^(tbd|qualifier|lucky loser|bye)$/i.test(p.n));
export const parseRanks = (j) => (j?.rankings?.[0]?.ranks || []).map(r => ({ eid: String(r.athlete?.id || ''), n: r.athlete?.displayName || '', rk: r.current, was: r.previous, pts: r.points })).filter(r => r.eid && r.rk);
