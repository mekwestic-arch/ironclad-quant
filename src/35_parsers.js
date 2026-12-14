    // =========================================================================
    // 3B. ESPN RESPONSE PARSERS (pure) — scoreboard, roster, game log, box score
    // =========================================================================
    // "IND -1.5" -> { fav: 'IND', spread: -1.5 }. Falls back to the home-perspective `spread` field.
    function parseSpreadDetails(details, homeAbbr, awayAbbr, spreadHome) {
      const txt = String(details || '').trim();
      if (/^(even|pk|pick)/i.test(txt)) return { fav: null, spread: 0 };
      const m = /^([A-Za-z]{2,5})\s*([+-]?\d+(?:\.\d+)?)$/.exec(txt);
      if (m) return { fav: normalizeEspnAbbr(m[1]), spread: -Math.abs(parseFloat(m[2])) };
      if (isNum(spreadHome)) {
        if (spreadHome === 0) return { fav: null, spread: 0 };
        return { fav: spreadHome < 0 ? homeAbbr : awayAbbr, spread: -Math.abs(spreadHome) };
      }
      return { fav: null, spread: null };
    }

    function parseScoreboardSlate(data) {
      const out = [];
      (Array.isArray(data?.events) ? data.events : []).forEach(ev => {
        const comp = ev?.competitions?.[0];
        if (!comp) return;
        const cs = Array.isArray(comp.competitors) ? comp.competitors : [];
        const home = cs.find(c => c.homeAway === 'home');
        const away = cs.find(c => c.homeAway === 'away');
        if (!home || !away) return;
        const homeAbbr = normalizeEspnAbbr(home.team?.abbreviation);
        const awayAbbr = normalizeEspnAbbr(away.team?.abbreviation);
        const rec = (c) => {
          const rs = Array.isArray(c.records) ? c.records : [];
          return (rs.find(r => r.type === 'total' || r.name === 'overall') || rs[0])?.summary || '';
        };
        const odds = Array.isArray(comp.odds) && comp.odds.length ? comp.odds[0] : null;
        const sp = odds
          ? parseSpreadDetails(odds.details, homeAbbr, awayAbbr, typeof odds.spread === 'number' ? odds.spread : NaN)
          : { fav: null, spread: null };
        const ou = odds && typeof odds.overUnder === 'number' ? odds.overUnder : null;
        const st = ev?.status?.type || {};
        out.push({
          id: `${awayAbbr}@${homeAbbr}`,
          eventId: String(ev.id ?? ''),
          away: awayAbbr, home: homeAbbr,
          tipISO: ev.date || '',
          state: st.state || 'pre',
          shortDetail: st.shortDetail || '',
          statusName: st.name || '',   // e.g. STATUS_POSTPONED / STATUS_CANCELED
          // game clock while it's being played (period 1-4, 5+ = overtime; clock = seconds left in the period)
          period: typeof ev?.status?.period === 'number' ? ev.status.period : null,
          clockSec: typeof ev?.status?.clock === 'number' ? ev.status.clock : null,
          displayClock: ev?.status?.displayClock || '',
          fav: sp.fav, spread: sp.spread, ou,
          awayRec: rec(away), homeRec: rec(home),
          awayScore: away.score ?? '', homeScore: home.score ?? '',
          provider: odds?.provider?.name || ''
        });
      });
      return out.sort((a, b) => new Date(a.tipISO) - new Date(b.tipISO));
    }

    // Spread from one team's perspective: favorite negative, underdog positive.
    function teamSpreadFromGame(game, abbr) {
      if (!game || !isNum(game.spread)) return null;
      if (!game.fav) return 0;
      return game.fav === abbr ? game.spread : -game.spread;
    }

    function parseEspnRoster(data, abbr) {
      const raw = [];
      if (Array.isArray(data?.athletes)) {
        data.athletes.forEach(entry => {
          if (Array.isArray(entry?.items)) raw.push(...entry.items);
          else if (entry?.displayName || entry?.fullName) raw.push(entry);
        });
      }
      return raw.map(a => {
        const fullName = a.fullName || a.displayName || '';
        if (!fullName) return null;
        const inj = Array.isArray(a.injuries) && a.injuries.length ? a.injuries[0] : null;
        const rawStatus = String(inj?.status || '');
        let status = 'Active';
        if (/out/i.test(rawStatus)) status = 'Out';
        else if (/doubtful/i.test(rawStatus)) status = 'Doubtful';
        else if (/questionable/i.test(rawStatus)) status = 'Questionable';
        else if (/day-to-day|dtd/i.test(rawStatus)) status = 'Day-To-Day';
        else if (/probable/i.test(rawStatus)) status = 'Probable';
        const injuryNote = inj?.details?.type ? `${status} (${inj.details.type})` : (status !== 'Active' ? status : '');
        return {
          athleteId: a.id != null ? String(a.id) : '',
          fullName, normName: normalizeStr(fullName), looseKey: normalizePlayerKey(fullName),
          team: abbr, pos: a.position?.abbreviation || 'G/F', status, injuryNote,
          injDate: inj?.date || '', injComment: String(inj?.shortComment || inj?.longComment || '').slice(0, 240)   // for the injury wire
        };
      }).filter(Boolean);
    }

    // ESPN common/v3 athlete game log -> newest-first array of game rows (regular season + playoffs)
    function parseEspnGameLog(data) {
      if (!data || typeof data !== 'object') return [];
      const labels = (Array.isArray(data.labels) ? data.labels : []).map(l => String(l).toUpperCase());
      const ix = (l) => labels.indexOf(l);
      const I = { MIN: ix('MIN'), FG: ix('FG'), TP: ix('3PT'), FT: ix('FT'), REB: ix('REB'), AST: ix('AST'), BLK: ix('BLK'), STL: ix('STL'), PF: ix('PF'), TO: ix('TO'), PTS: ix('PTS') };
      if (I.PTS < 0 || I.MIN < 0) return [];
      const meta = (data.events && typeof data.events === 'object') ? data.events : {};
      const types = Array.isArray(data.seasonTypes) ? data.seasonTypes : (Array.isArray(data.seasonTypes?.entries) ? data.seasonTypes.entries : []);
      const rows = new Map();
      types.forEach(st => {
        if (/pre-?season|all-?star/i.test(String(st?.displayName || ''))) return;
        (Array.isArray(st?.categories) ? st.categories : []).forEach(cat => {
          if (cat?.type && cat.type !== 'event') return;
          (Array.isArray(cat?.events) ? cat.events : []).forEach(ev => {
            const id = String(ev?.eventId ?? '');
            const s = ev?.stats;
            if (!id || !Array.isArray(s) || rows.has(id)) return;
            const m = meta[id] || {};
            const at = (i) => (i >= 0 && i < s.length ? s[i] : '');
            const [fgm, fga] = parseMadeAtt(at(I.FG));
            const [tpm, tpa] = parseMadeAtt(at(I.TP));
            const [ftm, fta] = parseMadeAtt(at(I.FT));
            rows.set(id, {
              eventId: id,
              gameDate: m.gameDate || '',
              dateKey: etDateKey(m.gameDate),
              opp: normalizeEspnAbbr(m.opponent?.abbreviation),
              atVs: m.atVs || '',
              result: m.gameResult || '',
              margin: (() => { const sc = String(m.score || '').match(/(\d+)\D+(\d+)/); return sc ? Math.abs(+sc[1] - +sc[2]) : null; })(),
              min: toNum(at(I.MIN)), pts: toNum(at(I.PTS)), reb: toNum(at(I.REB)), ast: toNum(at(I.AST)),
              stl: toNum(at(I.STL)), blk: toNum(at(I.BLK)), pf: toNum(at(I.PF)), tov: toNum(at(I.TO)),
              fgm, fga, tpm, tpa, ftm, fta
            });
          });
        });
      });
      return [...rows.values()].filter(r => r.dateKey).sort((a, b) => (a.gameDate < b.gameDate ? 1 : a.gameDate > b.gameDate ? -1 : 0));
    }

    // ESPN /summary box score -> flat player rows (used by Paper History auto-settle)
    function parseEspnBoxScoreSummary(summaryData, eventMeta) {
      const players = [];
      const teamBlocks = summaryData?.boxscore?.players;
      if (!Array.isArray(teamBlocks)) return players;
      teamBlocks.forEach(tb => {
        const teamAbbr = normalizeEspnAbbr(tb?.team?.abbreviation);
        const statGroup = Array.isArray(tb?.statistics) ? tb.statistics[0] : null;
        if (!statGroup || !Array.isArray(statGroup.athletes)) return;
        const labels = (statGroup.labels || []).map(l => String(l).toUpperCase());
        const idxOf = (lbl) => labels.indexOf(lbl);
        const iMin = idxOf('MIN'), iPts = idxOf('PTS'), iReb = idxOf('REB'), iAst = idxOf('AST');
        const iStl = idxOf('STL'), iBlk = idxOf('BLK'), iPf = idxOf('PF'), i3pt = idxOf('3PT');
        const iFg = idxOf('FG'), iFt = idxOf('FT'), iOreb = idxOf('OREB'), iDreb = idxOf('DREB'), iTo = idxOf('TO');
        statGroup.athletes.forEach(entry => {
          const fullName = entry?.athlete?.displayName || entry?.athlete?.fullName || '';
          if (!fullName) return;
          const rawStats = Array.isArray(entry?.stats) ? entry.stats : [];
          const dnp = Boolean(entry?.didNotPlay) || rawStats.length === 0;
          const numAt = (idx) => {
            if (idx < 0 || idx >= rawStats.length) return 0;
            const n = parseFloat(String(rawStats[idx]).split('-')[0]);
            return Number.isFinite(n) ? n : 0;
          };
          const minVal = iMin >= 0 && rawStats[iMin] ? (parseInt(String(rawStats[iMin]), 10) || 0) : 0;
          const pts = numAt(iPts), reb = numAt(iReb), ast = numAt(iAst), stl = numAt(iStl), blk = numAt(iBlk), pf = numAt(iPf), tpm = numAt(i3pt);
          const ma = (idx) => (idx >= 0 && idx < rawStats.length ? parseMadeAtt(rawStats[idx]) : [0, 0]).map(v => (Number.isFinite(v) ? v : 0));
          const [fgm, fga] = ma(iFg), [, tpa] = ma(i3pt), [ftm, fta] = ma(iFt);
          players.push({
            fullName, normName: normalizeStr(fullName), looseKey: normalizePlayerKey(fullName),
            athleteId: entry?.athlete?.id != null ? String(entry.athlete.id) : '',
            pos: entry?.athlete?.position?.abbreviation || '',
            team: teamAbbr, opp: (eventMeta.teams || []).find(t => t !== teamAbbr) || '',
            didNotPlay: dnp || (eventMeta.state === 'post' && minVal === 0 && pts === 0 && reb === 0 && ast === 0),
            espnDnp: Boolean(entry?.didNotPlay), dnpReason: String(entry?.reason || ''),   // ESPN's own DNP flag and reason ("COACH'S DECISION", …)
            min: minVal, stats: { pts, reb, ast, stl, blk, pf, tpm },
            box: { fgm, fga, tpa, ftm, fta, oreb: numAt(iOreb), dreb: numAt(iDreb), tov: numAt(iTo) },   // for team totals (63_teamdata.js)
            lineSummary: `${pts}P / ${reb}R / ${ast}A`,
            eventId: eventMeta.id, dateKey: eventMeta.dateKey, gameState: eventMeta.state, clock: eventMeta.shortDetail
          });
        });
      });
      return players;
    }
