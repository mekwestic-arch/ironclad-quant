    // =========================================================================
    // 0. VERSION & CONFIG
    // =========================================================================
    const APP_VERSION = '2.17.0';
    const MODEL_VERSION = 'v2.17';
    const ESPN_SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
    // site.api.espn.com is the host v1 already called successfully from the browser; site.web is the fallback.
    const ESPN_COMMON_HOSTS = [
      'https://site.api.espn.com/apis/common/v3/sports/basketball/nba',
      'https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba'
    ];
    const STORAGE_KEY = 'ironclad.v2.state';
    const LOG_CACHE_KEY = 'ironclad.v2.gamelogs';
    const CALIBRATION_TARGET = 300;
    const RATINGS_SNAPSHOT_LABEL = 'Dec 6, 2026';
    const SAMPLE_DATE_KEY = '20261206';
    const DEFAULT_SETTINGS = {
      marketVigPct: 4.5,
      kellyFraction: 0.25,
      kellyCapPct: 5,
      proxyPrefix: ''
    };

    // =========================================================================
    // 1. STATIC DATA — 30-team ratings snapshot (Dec 6, 2026) + ESPN ids
    // =========================================================================
    const TEAMS_DATA = [
      { abbr:'SAS', id:1610612759, name:'San Antonio Spurs', w:19, l:5, ortg:119.45, drtg:108.92, adjDrtg:109.59, pa:107.4, pace:99.1, oppEfg:51.2, oppFtr:24.1, oppOrb:28.4, forcedTov:15.6, raRk:2, paintRk:3, midRk:9, threeRk:14, pnrBhRk:6, pnrRollRk:4, postRk:2, dvp:{PG:8,SG:10,SF:7,PF:5,C:3}, onSlate:false },
      { abbr:'HOU', id:1610612745, name:'Houston Rockets', w:17, l:5, ortg:122.64, drtg:113.06, adjDrtg:113.17, pa:109.1, pace:98.4, oppEfg:52.8, oppFtr:26.2, oppOrb:26.9, forcedTov:15.2, raRk:5, paintRk:6, midRk:12, threeRk:15, pnrBhRk:9, pnrRollRk:8, postRk:7, dvp:{PG:11,SG:12,SF:9,PF:8,C:6}, onSlate:false },
      { abbr:'MIN', id:1610612750, name:'Minnesota Timberwolves', w:17, l:6, ortg:115.75, drtg:106.12, adjDrtg:105.40, pa:106.4, pace:98.2, oppEfg:49.8, oppFtr:23.8, oppOrb:27.5, forcedTov:16.1, raRk:1, paintRk:1, midRk:5, threeRk:4, pnrBhRk:2, pnrRollRk:2, postRk:1, dvp:{PG:3,SG:2,SF:1,PF:4,C:2}, onSlate:false },
      { abbr:'POR', id:1610612757, name:'Portland Trail Blazers', w:15, l:8, ortg:117.03, drtg:110.50, adjDrtg:110.47, pa:109.3, pace:98.9, oppEfg:51.9, oppFtr:25.4, oppOrb:29.1, forcedTov:15.8, raRk:7, paintRk:8, midRk:11, threeRk:10, pnrBhRk:8, pnrRollRk:9, postRk:10, dvp:{PG:9,SG:8,SF:11,PF:10,C:9}, onSlate:false },
      { abbr:'BOS', id:1610612738, name:'Boston Celtics', w:15, l:8, ortg:115.81, drtg:107.46, adjDrtg:108.36, pa:103.0, pace:95.3, oppEfg:50.4, oppFtr:22.1, oppOrb:28.0, forcedTov:14.9, raRk:4, paintRk:5, midRk:3, threeRk:6, pnrBhRk:4, pnrRollRk:6, postRk:5, dvp:{PG:4,SG:3,SF:5,PF:6,C:8}, onSlate:false },
      { abbr:'MEM', id:1610612763, name:'Memphis Grizzlies', w:16, l:8, ortg:118.89, drtg:111.85, adjDrtg:113.09, pa:108.5, pace:98.6, oppEfg:52.4, oppFtr:26.8, oppOrb:29.5, forcedTov:15.4, raRk:6, paintRk:9, midRk:13, threeRk:16, pnrBhRk:11, pnrRollRk:10, postRk:8, dvp:{PG:12,SG:13,SF:10,PF:11,C:10}, onSlate:false },
      { abbr:'LAL', id:1610612747, name:'Los Angeles Lakers', w:17, l:5, ortg:118.80, drtg:113.03, adjDrtg:113.71, pa:111.6, pace:99.0, oppEfg:53.1, oppFtr:25.0, oppOrb:30.2, forcedTov:14.5, raRk:10, paintRk:11, midRk:14, threeRk:13, pnrBhRk:13, pnrRollRk:12, postRk:11, dvp:{PG:14,SG:11,SF:13,PF:12,C:11}, onSlate:false },
      { abbr:'DET', id:1610612765, name:'Detroit Pistons', w:14, l:8, ortg:114.29, drtg:108.30, adjDrtg:108.62, pa:106.1, pace:97.6, oppEfg:51.0, oppFtr:25.8, oppOrb:28.8, forcedTov:15.9, raRk:3, paintRk:4, midRk:7, threeRk:8, pnrBhRk:5, pnrRollRk:7, postRk:6, dvp:{PG:6,SG:5,SF:6,PF:7,C:7}, onSlate:false },
      { abbr:'NYK', id:1610612752, name:'New York Knicks', w:12, l:10, ortg:114.31, drtg:110.62, adjDrtg:110.49, pa:106.1, pace:95.6, oppEfg:51.6, oppFtr:23.5, oppOrb:27.9, forcedTov:14.7, raRk:8, paintRk:7, midRk:6, threeRk:7, pnrBhRk:7, pnrRollRk:5, postRk:9, dvp:{PG:5,SG:6,SF:4,PF:9,C:5}, onSlate:false },
      { abbr:'ATL', id:1610612737, name:'Atlanta Hawks', w:14, l:8, ortg:113.56, drtg:110.01, adjDrtg:110.20, pa:111.6, pace:100.8, oppEfg:52.1, oppFtr:25.9, oppOrb:29.8, forcedTov:16.4, raRk:9, paintRk:10, midRk:10, threeRk:12, pnrBhRk:10, pnrRollRk:11, postRk:12, dvp:{PG:10,SG:9,SF:8,PF:13,C:12}, onSlate:false },
      { abbr:'MIA', id:1610612748, name:'Miami Heat', w:14, l:7, ortg:116.96, drtg:115.42, adjDrtg:116.18, pa:117.5, pace:101.2, oppEfg:54.8, oppFtr:26.4, oppOrb:31.5, forcedTov:15.1, raRk:18, paintRk:19, midRk:17, threeRk:22, pnrBhRk:20, pnrRollRk:18, postRk:16, dvp:{PG:21,SG:20,SF:19,PF:18,C:17}, onSlate:false },
      { abbr:'OKC', id:1610612760, name:'Oklahoma City Thunder', w:11, l:11, ortg:114.64, drtg:112.89, adjDrtg:112.36, pa:110.7, pace:98.8, oppEfg:52.2, oppFtr:26.1, oppOrb:30.4, forcedTov:17.2, raRk:4, paintRk:9, midRk:8, threeRk:26, pnrBhRk:8, pnrRollRk:19, postRk:4, dvp:{PG:7,SG:9,SF:12,PF:14,C:15}, onSlate:false },
      { abbr:'PHI', id:1610612755, name:'Philadelphia 76ers', w:18, l:6, ortg:115.19, drtg:113.73, adjDrtg:113.79, pa:111.3, pace:98.1, oppEfg:53.0, oppFtr:25.7, oppOrb:30.0, forcedTov:15.3, raRk:11, paintRk:12, midRk:15, threeRk:14, pnrBhRk:14, pnrRollRk:13, postRk:13, dvp:{PG:13,SG:14,SF:14,PF:15,C:13}, onSlate:false },
      { abbr:'TOR', id:1610612761, name:'Toronto Raptors', w:8, l:13, ortg:116.01, drtg:115.43, adjDrtg:115.15, pa:111.5, pace:97.9, oppEfg:54.4, oppFtr:27.5, oppOrb:31.8, forcedTov:14.8, raRk:17, paintRk:18, midRk:16, threeRk:19, pnrBhRk:18, pnrRollRk:17, postRk:18, dvp:{PG:18,SG:17,SF:18,PF:19,C:18}, onSlate:false },
      { abbr:'DAL', id:1610612742, name:'Dallas Mavericks', w:12, l:10, ortg:113.53, drtg:114.27, adjDrtg:113.63, pa:112.7, pace:98.2, oppEfg:53.4, oppFtr:26.0, oppOrb:30.6, forcedTov:14.4, raRk:14, paintRk:14, midRk:18, threeRk:17, pnrBhRk:16, pnrRollRk:15, postRk:15, dvp:{PG:16,SG:16,SF:15,PF:16,C:14}, onSlate:false },
      { abbr:'GSW', id:1610612744, name:'Golden State Warriors', w:11, l:10, ortg:113.19, drtg:114.06, adjDrtg:113.08, pa:111.8, pace:97.4, oppEfg:53.2, oppFtr:26.5, oppOrb:30.1, forcedTov:15.0, raRk:13, paintRk:13, midRk:12, threeRk:18, pnrBhRk:15, pnrRollRk:14, postRk:14, dvp:{PG:15,SG:15,SF:16,PF:14,C:16}, onSlate:false },
      { abbr:'DEN', id:1610612743, name:'Denver Nuggets', w:11, l:9, ortg:115.49, drtg:116.75, adjDrtg:116.05, pa:115.2, pace:97.8, oppEfg:54.9, oppFtr:23.4, oppOrb:32.1, forcedTov:14.6, raRk:21, paintRk:22, midRk:20, threeRk:21, pnrBhRk:22, pnrRollRk:21, postRk:19, dvp:{PG:24,SG:21,SF:20,PF:22,C:20}, onSlate:false },
      { abbr:'CLE', id:1610612739, name:'Cleveland Cavaliers', w:10, l:12, ortg:117.36, drtg:117.70, adjDrtg:118.36, pa:117.0, pace:99.4, oppEfg:55.8, oppFtr:28.1, oppOrb:33.2, forcedTov:14.2, raRk:25, paintRk:26, midRk:22, threeRk:23, pnrBhRk:24, pnrRollRk:27, postRk:26, dvp:{PG:23,SG:24,SF:26,PF:28,C:27}, onSlate:false },
      { abbr:'PHX', id:1610612756, name:'Phoenix Suns', w:10, l:11, ortg:114.33, drtg:115.85, adjDrtg:115.91, pa:113.6, pace:97.9, oppEfg:54.5, oppFtr:27.2, oppOrb:32.8, forcedTov:14.1, raRk:20, paintRk:21, midRk:19, threeRk:20, pnrBhRk:19, pnrRollRk:23, postRk:22, dvp:{PG:19,SG:19,SF:21,PF:23,C:25}, onSlate:false },
      { abbr:'ORL', id:1610612753, name:'Orlando Magic', w:10, l:10, ortg:111.89, drtg:113.97, adjDrtg:115.12, pa:109.9, pace:96.4, oppEfg:53.5, oppFtr:27.8, oppOrb:29.4, forcedTov:15.5, raRk:12, paintRk:15, midRk:14, threeRk:11, pnrBhRk:12, pnrRollRk:16, postRk:17, dvp:{PG:17,SG:18,SF:17,PF:17,C:19}, onSlate:false },
      { abbr:'IND', id:1610612754, name:'Indiana Pacers', w:8, l:14, ortg:112.02, drtg:114.75, adjDrtg:114.34, pa:114.9, pace:100.1, oppEfg:54.7, oppFtr:28.4, oppOrb:31.9, forcedTov:14.9, raRk:22, paintRk:20, midRk:21, threeRk:15, pnrBhRk:21, pnrRollRk:20, postRk:21, dvp:{PG:20,SG:22,SF:22,PF:21,C:21}, onSlate:false },
      { abbr:'UTA', id:1610612762, name:'Utah Jazz', w:5, l:18, ortg:108.83, drtg:115.52, adjDrtg:113.29, pa:115.0, pace:98.4, oppEfg:55.1, oppFtr:28.0, oppOrb:32.6, forcedTov:13.8, raRk:23, paintRk:24, midRk:23, threeRk:24, pnrBhRk:23, pnrRollRk:24, postRk:25, dvp:{PG:22,SG:23,SF:23,PF:25,C:26}, onSlate:false },
      { abbr:'LAC', id:1610612746, name:'LA Clippers', w:5, l:16, ortg:111.10, drtg:117.02, adjDrtg:116.54, pa:115.4, pace:98.1, oppEfg:56.0, oppFtr:28.8, oppOrb:33.5, forcedTov:14.3, raRk:24, paintRk:25, midRk:26, threeRk:25, pnrBhRk:25, pnrRollRk:25, postRk:24, dvp:{PG:25,SG:25,SF:24,PF:24,C:24}, onSlate:false },
      { abbr:'CHI', id:1610612741, name:'Chicago Bulls', w:8, l:13, ortg:113.63, drtg:118.85, adjDrtg:119.07, pa:121.2, pace:101.0, oppEfg:56.4, oppFtr:29.5, oppOrb:33.1, forcedTov:13.7, raRk:27, paintRk:27, midRk:25, threeRk:27, pnrBhRk:27, pnrRollRk:26, postRk:27, dvp:{PG:27,SG:27,SF:27,PF:26,C:28}, onSlate:false },
      { abbr:'NOP', id:1610612740, name:'New Orleans Pelicans', w:7, l:16, ortg:112.20, drtg:118.98, adjDrtg:119.38, pa:120.8, pace:99.8, oppEfg:56.6, oppFtr:32.4, oppOrb:32.4, forcedTov:14.5, raRk:28, paintRk:28, midRk:27, threeRk:28, pnrBhRk:28, pnrRollRk:28, postRk:28, dvp:{PG:28,SG:28,SF:28,PF:27,C:27}, onSlate:false },
      { abbr:'MIL', id:1610612749, name:'Milwaukee Bucks', w:5, l:18, ortg:111.01, drtg:119.97, adjDrtg:119.10, pa:119.0, pace:99.2, oppEfg:55.9, oppFtr:30.2, oppOrb:34.6, forcedTov:13.4, raRk:26, paintRk:28, midRk:24, threeRk:30, pnrBhRk:26, pnrRollRk:29, postRk:29, dvp:{PG:26,SG:29,SF:29,PF:29,C:29}, onSlate:false },
      { abbr:'WAS', id:1610612764, name:'Washington Wizards', w:7, l:15, ortg:111.25, drtg:117.97, adjDrtg:118.71, pa:116.5, pace:97.8, oppEfg:55.3, oppFtr:24.8, oppOrb:34.2, forcedTov:13.2, raRk:26, paintRk:27, midRk:26, threeRk:26, pnrBhRk:27, pnrRollRk:28, postRk:26, dvp:{PG:29,SG:26,SF:25,PF:27,C:30}, onSlate:false },
      { abbr:'BKN', id:1610612751, name:'Brooklyn Nets', w:6, l:15, ortg:112.80, drtg:120.56, adjDrtg:121.90, pa:118.1, pace:98.0, oppEfg:57.1, oppFtr:32.9, oppOrb:32.5, forcedTov:15.4, raRk:29, paintRk:29, midRk:29, threeRk:29, pnrBhRk:30, pnrRollRk:27, postRk:28, dvp:{PG:30,SG:30,SF:29,PF:28,C:28}, onSlate:false },
      { abbr:'CHA', id:1610612766, name:'Charlotte Hornets', w:5, l:15, ortg:108.18, drtg:116.64, adjDrtg:116.92, pa:110.4, pace:94.7, oppEfg:56.1, oppFtr:27.9, oppOrb:27.4, forcedTov:14.0, raRk:19, paintRk:23, midRk:28, threeRk:29, pnrBhRk:24, pnrRollRk:22, postRk:23, dvp:{PG:23,SG:25,SF:26,PF:20,C:22}, onSlate:false },
      { abbr:'SAC', id:1610612758, name:'Sacramento Kings', w:2, l:19, ortg:107.40, drtg:120.41, adjDrtg:118.68, pa:119.2, pace:99.1, oppEfg:56.8, oppFtr:31.9, oppOrb:33.8, forcedTov:13.8, raRk:30, paintRk:30, midRk:30, threeRk:28, pnrBhRk:29, pnrRollRk:30, postRk:30, dvp:{PG:29,SG:28,SF:30,PF:30,C:30}, onSlate:false }
    ];

    const ESPN_TEAM_IDS = {
      ATL:1, BOS:2, NOP:3, CHI:4, CLE:5, DAL:6, DEN:7, DET:8, GSW:9, HOU:10,
      IND:11, LAC:12, LAL:13, MIA:14, MIL:15, MIN:16, BKN:17, NYK:18, ORL:19, PHI:20,
      PHX:21, POR:22, SAC:23, SAS:24, OKC:25, UTA:26, WAS:27, TOR:28, MEM:29, CHA:30
    };

    // Dec 6 sample slate (only used by the Dec 6 sample props; today's slate loads live from ESPN)
    const SAMPLE_SLATE = [
      { id:'PHX@HOU', away:'PHX', home:'HOU', time:'12:30 PM PST', spread:-9.5, fav:'HOU', ou:220.5, tag:'HOU #6 D + Sengun Hub', sev:'mixed', note:'HOU -9.5 | O/U 220.5. Sengun & Kevin Durant vs PHX 115.9 Adj DRtg.' },
      { id:'MIL@UTA', away:'MIL', home:'UTA', time:'2:00 PM PST', spread:-3.5, fav:'UTA', ou:229.5, tag:'A++ VACANCY + MIL LEAK', sev:'leak', note:'Myles Turner OUT; UTA Markkanen, JJJ, Josh Green OUT. Massive L7 Usage Spike spot.' },
      { id:'WAS@NYK', away:'WAS', home:'NYK', time:'3:00 PM PST', spread:-10.5, fav:'NYK', ou:217.5, tag:'WAS #30 REB/AST vs NYK #4 D', sev:'leak', note:'KAT & Brunson Active; Anunoby/Drummond check. NYK -10.5 blowout caution; fade WAS overs.' },
      { id:'ORL@CLE', away:'ORL', home:'CLE', time:'3:00 PM PST', spread:-2.5, fav:'CLE', ou:222.5, tag:'A++ BANCHERO/MOBLEY VACANCY', sev:'leak', note:'Mobley OUT, Allen Ques; Banchero OUT. Franz Wagner & WCJ massive usage/glass spot.' },
      { id:'LAC@MIN', away:'LAC', home:'MIN', time:'4:00 PM PST', spread:-7.5, fav:'MIN', ou:219.5, tag:'MIN #1 D vs LAC LEAK', sev:'mixed', note:'MIN #1 Adj DRtg (105.4) led by McDaniels/Dosunmu/Kuminga/Gobert; ban LAC overs.' },
      { id:'LAL@OKC', away:'LAL', home:'OKC', time:'4:00 PM PST', spread:-2.5, fav:'LAL', ou:224.5, tag:'SUPERSTAR USG% DUEL', sev:'neutral', note:'Luka (39.9% USG) vs SGA (36.6% USG) in tight -2.5 spread.' },
      { id:'SAC@DEN', away:'SAC', home:'DEN', time:'6:00 PM PST', spread:-13.5, fav:'DEN', ou:228.5, tag:'A++ SAC LEAK / BLOWOUT -13.5', sev:'leak', note:'SAC #29 DRtg (120.41) & #30 Paint. Heavy DEN -13.5 blowout caution — use alt floors.' }
    ].map(g => ({ ...g, dateKey: SAMPLE_DATE_KEY, isSample: true }));

    // Dec 6 sample board (v1 props). v2 change: the old `injBoost` stacked on top of an already-adjusted
    // baseline and an L7 usage multiplier (the same injury counted 3x) — it is now a single, explicit
    // `newsAdj` that defaults to 0 because these baselines already reflect each player's current role.
    const SAMPLE_PROPS = [
      { id:'p1', player:'Nikola Jokić', pos:'C', team:'DEN', opp:'SAC', gameId:'SAC@DEN', side:'Over', market:'P+R', line:35.5, mult:1.45, baseAvg:39.2, spread:-13.5, archetype:'Point-Center Hub', pf:2.3, status:'Active', tankingVetBig:false, secondaryPlaymaker:false, newsAdj:0,
        l7:{ min:36.4, offrtg:124.2, defrtg:114.1, netrtg:10.1, usg:31.8, sznUsg:30.1, ts:66.4, efg:62.1, astPct:44.2, astTo:3.1, astRatio:26.4, orebPct:9.8, drebPct:27.4, rebPct:18.9, tovPct:11.2, pace:98.1, pie:21.8, ftr:0.36, threePar:0.19 },
        note:'SAC #29 DRtg (120.41) & #30 Paint/Post. Heavy -13.5 spread -> buy down or use 35.5 alt.' },
      { id:'p2', player:'Franz Wagner', pos:'SF', team:'ORL', opp:'CLE', gameId:'ORL@CLE', side:'Over', market:'PRA', line:35.5, mult:1.52, baseAvg:39.6, spread:2.5, archetype:'Paint/FT Scorer', pf:2.4, status:'Active', tankingVetBig:false, secondaryPlaymaker:false, newsAdj:0,
        l7:{ min:36.3, offrtg:117.5, defrtg:111.8, netrtg:5.7, usg:33.4, sznUsg:28.9, ts:59.8, efg:49.5, astPct:31.5, astTo:2.8, astRatio:21.2, orebPct:4.1, drebPct:15.2, rebPct:9.7, tovPct:9.8, pace:96.0, pie:17.4, ftr:0.38, threePar:0.24 },
        note:'Paolo Banchero OUT -> 24.6 PPG / 7.1 RPG / 7.9 APG (+4.5% L7 USG%) vs Mobley-less CLE (118.36 Adj).' },
      { id:'p3', player:'Wendell Carter Jr.', pos:'C', team:'ORL', opp:'CLE', gameId:'ORL@CLE', side:'Over', market:'REB', line:8.5, mult:1.48, baseAvg:9.8, spread:2.5, archetype:'Rim-Runner / Glass', pf:2.6, status:'Active', tankingVetBig:false, secondaryPlaymaker:false, newsAdj:0,
        l7:{ min:31.2, offrtg:115.0, defrtg:112.1, netrtg:2.9, usg:17.4, sznUsg:16.2, ts:61.2, efg:57.5, astPct:9.2, astTo:1.6, astRatio:12.1, orebPct:11.2, drebPct:22.8, rebPct:17.1, tovPct:9.4, pace:96.0, pie:11.6, ftr:0.31, threePar:0.18 },
        note:'Zero-jumper glass floor with Evan Mobley OUT & Jarrett Allen Questionable (oblique).' },
      { id:'p4', player:'Karl-Anthony Towns', pos:'C', team:'NYK', opp:'WAS', gameId:'WAS@NYK', side:'Over', market:'REB', line:12.5, mult:1.46, baseAvg:13.3, spread:-10.5, archetype:'Stretch Big', pf:2.8, status:'Active', tankingVetBig:false, secondaryPlaymaker:false, newsAdj:0,
        l7:{ min:32.7, offrtg:119.1, defrtg:109.4, netrtg:9.7, usg:27.2, sznUsg:26.5, ts:63.1, efg:60.8, astPct:14.8, astTo:1.5, astRatio:13.0, orebPct:10.4, drebPct:29.1, rebPct:19.8, tovPct:11.5, pace:95.6, pie:16.9, ftr:0.35, threePar:0.36 },
        note:'NBA #1 glass rate vs WAS #30 DvP Center. Auto-checked against live ESPN NYK injury status.' },
      { id:'p5', player:'Jalen Brunson', pos:'PG', team:'NYK', opp:'WAS', gameId:'WAS@NYK', side:'Over', market:'PTS', line:24.5, mult:1.42, baseAvg:25.3, spread:-10.5, archetype:'PnR Playmaker', pf:2.0, status:'Active', tankingVetBig:false, secondaryPlaymaker:false, newsAdj:0,
        l7:{ min:34.8, offrtg:120.4, defrtg:110.2, netrtg:10.2, usg:30.8, sznUsg:29.5, ts:60.5, efg:48.8, astPct:32.4, astTo:3.0, astRatio:23.1, orebPct:1.8, drebPct:8.4, rebPct:5.1, tovPct:8.2, pace:95.6, pie:15.8, ftr:0.29, threePar:0.34 },
        note:'25.3 PPG / 6.0 APG floor vs WAS 118.71 Adj DRtg (#29 DvP PG). Watch -10.5 blowout spread.' },
      { id:'p6', player:'Alperen Sengun', pos:'C', team:'HOU', opp:'PHX', gameId:'PHX@HOU', side:'Over', market:'R+A', line:14.5, mult:1.50, baseAvg:16.1, spread:-9.5, archetype:'Point-Center Hub', pf:2.9, status:'Active', tankingVetBig:false, secondaryPlaymaker:false, newsAdj:0,
        l7:{ min:33.2, offrtg:123.1, defrtg:111.5, netrtg:11.6, usg:26.9, sznUsg:26.1, ts:61.8, efg:58.9, astPct:31.2, astTo:2.8, astRatio:22.4, orebPct:10.9, drebPct:21.5, rebPct:16.3, tovPct:11.0, pace:96.4, pie:17.2, ftr:0.43, threePar:0.15 },
        note:'Zero-jumper connective hub (8.9 RPG, 7.2 APG) alongside Kevin Durant vs PHX (#25 DvP C).' },
      { id:'p7', player:'Keyonte George', pos:'PG', team:'UTA', opp:'MIL', gameId:'MIL@UTA', side:'Over', market:'P+A', line:25.5, mult:1.54, baseAvg:27.3, spread:-3.5, archetype:'PnR Playmaker', pf:2.5, status:'Active', tankingVetBig:false, secondaryPlaymaker:false, newsAdj:0,
        l7:{ min:34.1, offrtg:113.2, defrtg:114.8, netrtg:-1.6, usg:30.6, sznUsg:26.4, ts:56.2, efg:52.4, astPct:34.1, astTo:1.8, astRatio:22.8, orebPct:1.9, drebPct:9.5, rebPct:5.7, tovPct:11.8, pace:98.7, pie:13.9, ftr:0.39, threePar:0.44 },
        note:'SILENT USG SPIKE (+4.2% L7) — 21.0 PPG / 6.3 APG with Markkanen & JJJ OUT vs MIL (119.10 Adj).' },
      { id:'p8', player:'Kyle Filipowski', pos:'C', team:'UTA', opp:'MIL', gameId:'MIL@UTA', side:'Over', market:'P+R', line:21.5, mult:1.58, baseAvg:22.9, spread:-3.5, archetype:'Stretch Big', pf:2.6, status:'Active', tankingVetBig:false, secondaryPlaymaker:false, newsAdj:0,
        l7:{ min:31.8, offrtg:112.4, defrtg:114.2, netrtg:-1.8, usg:23.8, sznUsg:19.5, ts:58.9, efg:55.1, astPct:14.2, astTo:1.9, astRatio:14.0, orebPct:8.6, drebPct:21.4, rebPct:15.0, tovPct:10.1, pace:98.7, pie:12.8, ftr:0.27, threePar:0.30 },
        note:'SILENT USG SPIKE (+4.3% L7) — UTA missing Markkanen & JJJ vs MIL #29 Opp ORB% (34.6%).' },
      { id:'p9', player:"Kel'el Ware", pos:'C', team:'MIL', opp:'UTA', gameId:'MIL@UTA', side:'Over', market:'REB', line:9.5, mult:1.55, baseAvg:10.4, spread:3.5, archetype:'Rim-Runner / Glass', pf:2.5, status:'Active', tankingVetBig:false, secondaryPlaymaker:false, newsAdj:0,
        l7:{ min:30.4, offrtg:111.8, defrtg:118.2, netrtg:-6.4, usg:18.9, sznUsg:16.0, ts:63.5, efg:61.2, astPct:6.1, astTo:1.2, astRatio:8.2, orebPct:11.8, drebPct:23.9, rebPct:17.9, tovPct:9.2, pace:99.2, pie:12.4, ftr:0.26, threePar:0.15 },
        note:'Myles Turner OUT (knee) unlocks 30+ min & massive glass share vs UTA without Markkanen/JJJ.' },
      { id:'p10', player:'Luka Dončić', pos:'PG', team:'LAL', opp:'OKC', gameId:'LAL@OKC', side:'Over', market:'PRA', line:49.5, mult:1.65, baseAvg:51.8, spread:-2.5, archetype:'PnR Playmaker', pf:2.4, status:'Active', tankingVetBig:false, secondaryPlaymaker:false, newsAdj:0,
        l7:{ min:37.5, offrtg:122.4, defrtg:112.8, netrtg:9.6, usg:40.4, sznUsg:39.9, ts:62.8, efg:57.6, astPct:43.5, astTo:2.3, astRatio:22.1, orebPct:2.4, drebPct:22.1, rebPct:12.5, tovPct:12.4, pace:99.0, pie:22.4, ftr:0.42, threePar:0.35 },
        note:'NBA #1 39.9% USG% (36.3 PPG, 7.9 APG) in tight -2.5 showcase; elite FT floor insulates OKC D.' },
      { id:'p11', player:'Shai Gilgeous-Alexander', pos:'PG', team:'OKC', opp:'LAL', gameId:'LAL@OKC', side:'Over', market:'PTS', line:29.5, mult:1.58, baseAvg:32.0, spread:2.5, archetype:'Paint/FT Scorer', pf:2.2, status:'Active', tankingVetBig:false, secondaryPlaymaker:false, newsAdj:0,
        l7:{ min:35.9, offrtg:121.0, defrtg:110.9, netrtg:10.1, usg:37.2, sznUsg:36.6, ts:64.1, efg:58.2, astPct:30.2, astTo:3.1, astRatio:19.8, orebPct:2.1, drebPct:12.4, rebPct:7.3, tovPct:7.9, pace:98.8, pie:20.6, ftr:0.44, threePar:0.18 },
        note:'36.6% USG% + 0.44 FTr paint/FT floor; buy down to 25+ alt for 85%+ parlay lock.' },
      { id:'p12', player:'Jamal Murray', pos:'PG', team:'DEN', opp:'SAC', gameId:'SAC@DEN', side:'Over', market:'PTS', line:23.5, mult:1.56, baseAvg:24.9, spread:-13.5, archetype:'PnR Playmaker', pf:2.0, status:'Active', tankingVetBig:false, secondaryPlaymaker:false, newsAdj:0,
        l7:{ min:35.2, offrtg:119.6, defrtg:115.2, netrtg:4.4, usg:29.4, sznUsg:26.5, ts:61.2, efg:56.8, astPct:27.4, astTo:2.9, astRatio:20.5, orebPct:1.6, drebPct:10.2, rebPct:5.9, tovPct:8.9, pace:97.8, pie:14.2, ftr:0.26, threePar:0.36 },
        note:'L7 USG% Spike (+2.9%) vs SAC #29 DRtg (120.41). Only risk is DEN -13.5 Q4 blowout.' },
      { id:'p13', player:'Desmond Bane', pos:'SG', team:'ORL', opp:'CLE', gameId:'ORL@CLE', side:'Over', market:'3PM', line:3.5, mult:1.82, baseAvg:4.2, spread:2.5, archetype:'Catch-and-Shoot', pf:3.4, status:'Active', tankingVetBig:false, secondaryPlaymaker:false, newsAdj:0,
        l7:{ min:34.4, offrtg:114.2, defrtg:113.5, netrtg:0.7, usg:22.1, sznUsg:22.4, ts:60.1, efg:57.6, astPct:15.2, astTo:1.4, astRatio:15.8, orebPct:1.9, drebPct:11.0, rebPct:6.5, tovPct:9.5, pace:96.0, pie:10.8, ftr:0.17, threePar:0.68 },
        note:'RED FLAG: Foul-prone (3.4 PF/G >= 3.3) + pure 3PM zero-floor prop (68% 3PAr, 0.17 FTr).' },
      { id:'p14', player:'Domantas Sabonis', pos:'C', team:'SAC', opp:'DEN', gameId:'SAC@DEN', side:'Over', market:'REB', line:12.5, mult:1.68, baseAvg:12.9, spread:13.5, archetype:'Rim-Runner / Glass', pf:3.1, status:'Active', tankingVetBig:true, secondaryPlaymaker:false, newsAdj:0,
        l7:{ min:29.5, offrtg:109.2, defrtg:119.4, netrtg:-10.2, usg:21.4, sznUsg:22.8, ts:60.1, efg:58.2, astPct:25.1, astTo:2.0, astRatio:21.4, orebPct:11.4, drebPct:26.8, rebPct:19.1, tovPct:13.2, pace:99.1, pie:14.5, ftr:0.30, threePar:0.06 },
        note:'RED FLAG: Veteran big on 2-19 tanking SAC facing foul-magnet Jokić + 13.5-pt blowout hook risk.' },
      { id:'p15', player:'Trae Young', pos:'PG', team:'WAS', opp:'NYK', gameId:'WAS@NYK', side:'Over', market:'AST', line:8.5, mult:1.72, baseAvg:8.7, spread:10.5, archetype:'PnR Playmaker', pf:1.8, status:'Active', tankingVetBig:false, secondaryPlaymaker:true, newsAdj:0,
        l7:{ min:34.2, offrtg:112.1, defrtg:118.5, netrtg:-6.4, usg:28.5, sznUsg:29.1, ts:55.4, efg:48.9, astPct:38.2, astTo:2.2, astRatio:26.1, orebPct:1.1, drebPct:7.2, rebPct:4.2, tovPct:14.8, pace:97.8, pie:12.1, ftr:0.35, threePar:0.42 },
        note:'RED FLAG: NYK #2 Opp PPG (106.1), slow 95.6 pace, +10.5 spread & Anthony Davis playmaker siphon.' },
      { id:'p16', player:'Kyshawn George', pos:'SF', team:'WAS', opp:'NYK', gameId:'WAS@NYK', side:'Over', market:'3PM', line:2.5, mult:1.85, baseAvg:2.3, spread:10.5, archetype:'Catch-and-Shoot', pf:3.4, status:'Active', tankingVetBig:false, secondaryPlaymaker:false, newsAdj:0,
        l7:{ min:29.8, offrtg:108.4, defrtg:117.9, netrtg:-9.5, usg:17.8, sznUsg:18.2, ts:53.8, efg:51.0, astPct:13.4, astTo:1.6, astRatio:14.5, orebPct:2.4, drebPct:12.1, rebPct:7.3, tovPct:11.9, pace:97.8, pie:8.4, ftr:0.16, threePar:0.62 },
        note:'TRIPLE TRAP: Foul-prone (3.4 PF/G >= 3.3), pure 3PM (62% 3PAr), NYK #2 Opp PPG & 95.6 slow pace.' }
    ].map(p => ({ ...p, isSample: true, date: SAMPLE_DATE_KEY }));


    const VACANCY_ROSTERS = {
      UTA: [
        { name:'Lauri Markkanen', out:true, usg:27.5, astPct:11.2, rebPct:13.4 },
        { name:'Jaren Jackson Jr.', out:true, usg:24.8, astPct:9.5, rebPct:12.1 },
        { name:'Keyonte George', out:false, usg:26.4, astPct:31.0, rebPct:5.7 },
        { name:'Darryn Peterson', out:false, usg:23.9, astPct:19.6, rebPct:7.3 },
        { name:'Kyle Filipowski', out:false, usg:19.5, astPct:14.2, rebPct:15.0 }
      ],
      ORL: [
        { name:'Paolo Banchero', out:true, usg:30.2, astPct:25.8, rebPct:12.8 },
        { name:'Franz Wagner', out:false, usg:28.9, astPct:26.4, rebPct:9.7 },
        { name:'Wendell Carter Jr.', out:false, usg:16.2, astPct:9.2, rebPct:17.1 },
        { name:'Desmond Bane', out:false, usg:22.4, astPct:15.2, rebPct:6.5 },
        { name:'Jalen Suggs', out:false, usg:21.1, astPct:21.5, rebPct:7.4 }
      ],
      NYK: [
        { name:'Karl-Anthony Towns', out:false, usg:26.5, astPct:14.8, rebPct:19.8 },
        { name:'Jalen Brunson', out:false, usg:29.5, astPct:32.4, rebPct:5.1 },
        { name:'OG Anunoby', out:false, usg:19.4, astPct:9.8, rebPct:8.6 },
        { name:'Mikal Bridges', out:false, usg:18.2, astPct:13.4, rebPct:6.4 },
        { name:'Josh Hart', out:false, usg:14.8, astPct:18.5, rebPct:13.2 }
      ],
      MIL: [
        { name:'Myles Turner', out:true, usg:20.4, astPct:8.4, rebPct:13.6 },
        { name:"Kel'el Ware", out:false, usg:16.0, astPct:6.1, rebPct:17.9 },
        { name:'Tyler Herro', out:false, usg:27.8, astPct:24.8, rebPct:7.3 },
        { name:'Kyle Kuzma', out:false, usg:21.2, astPct:13.4, rebPct:10.0 },
        { name:'Jaime Jaquez Jr.', out:false, usg:21.5, astPct:16.2, rebPct:9.1 }
      ],
      MIN: [
        { name:'Anthony Edwards', out:true, usg:34.8, astPct:20.4, rebPct:7.5 },
        { name:'LaMelo Ball', out:true, usg:29.6, astPct:34.5, rebPct:8.4 },
        { name:'Jaden McDaniels', out:false, usg:21.4, astPct:16.2, rebPct:10.4 },
        { name:'Ayo Dosunmu', out:false, usg:21.0, astPct:17.8, rebPct:7.0 },
        { name:'Jonathan Kuminga', out:false, usg:22.8, astPct:14.5, rebPct:10.2 },
        { name:'Rudy Gobert', out:false, usg:13.6, astPct:6.2, rebPct:20.5 }
      ],
      CLE: [
        { name:'Evan Mobley', out:true, usg:22.1, astPct:16.2, rebPct:15.8 },
        { name:'Jarrett Allen', out:false, usg:17.5, astPct:10.4, rebPct:18.2 },
        { name:'Donovan Mitchell', out:false, usg:31.2, astPct:26.5, rebPct:7.1 },
        { name:'James Harden', out:false, usg:25.8, astPct:34.1, rebPct:8.4 },
        { name:'Peyton Watson', out:false, usg:15.4, astPct:9.2, rebPct:10.6 }
      ]
    };


    const MISS_TAGS = ['Foul Trouble', 'Blowout Bench', 'Cold 3PT', 'Slow Pace', 'Coach Hook', 'Usage Siphon', 'Bad Beat'];

    const FLAG_LABELS = {
      FOUL: 'Foul trap (≥3.3 PF/G)', FOUL_W: 'Foul watch (≥3.0 PF/G)', PACE: 'Slow-pace trap', '3PM': 'Pure 3PM variance', '3PAR': 'High 3PAr',
      TANK: 'Tanking vet big', SIPHON: 'Secondary playmaker', BLOWOUT: 'Blowout spread', OUT: 'ESPN: Out', INJ: 'Injury tag',
      ELITE_D: 'Elite defense', ROSTER: 'Roster mismatch', DATA: 'Manual baseline', GAP: 'Model vs history gap', SGP: 'Same-game leg', CLEAN: 'No flags'
    };

    // Sample history (v1 slips). Legacy legs have no stored model probability, so they count toward
    // hit-rate panels but not toward calibration. The NFL leg is tagged so it never pollutes NBA stats.
    function getSampleSlips() {
      return [
        {
          id:'sample_nov30', isSample:true, createdAt:'2026-11-30T19:45:00Z', displayDate:'Nov 30, 2026', book:'Fliff', strategyTag:'Ironclad Core',
          note:'9.62x cash with Bucky Irving 2-TD anchor.', stake:2, status:'Won',
          legs:[
            { player:'Nikola Jokić', team:'DEN', opp:'DET', market:'P+R', side:'Over', line:34.5, mult:1.40, grade:'A++', insulation:92, usgSpike:false, actualStat:46, status:'Hit', missReason:'', sport:'NBA' },
            { player:'Shai Gilgeous-Alexander', team:'OKC', opp:'BKN', market:'PTS', side:'Over', line:24.5, mult:1.20, grade:'A++', insulation:89, usgSpike:false, actualStat:31, status:'Hit', missReason:'', sport:'NBA' },
            { player:'Darius Acuff Jr.', team:'SAC', opp:'NOP', market:'P+A', side:'Over', line:29.5, mult:1.45, grade:'A++', insulation:78, usgSpike:true, actualStat:39, status:'Hit', missReason:'', sport:'NBA' },
            { player:'Bucky Irving', team:'TB', opp:'CAR', market:'TD', side:'Over', line:1.5, mult:3.95, grade:'A+', insulation:80, usgSpike:false, actualStat:2, status:'Hit', missReason:'', sport:'NFL' }
          ]
        },
        {
          id:'sample_dec1_win', isSample:true, createdAt:'2026-12-01T17:13:00Z', displayDate:'Dec 1, 2026', book:'Fliff', strategyTag:'Glass & Pace',
          note:'3.22x pure glass & pace core — zero jumper reliance.', stake:5, status:'Won',
          legs:[
            { player:'Jalen Johnson', team:'ATL', opp:'MIA', market:'P+R', side:'Over', line:29.5, mult:1.65, grade:'A++', insulation:90, usgSpike:true, actualStat:38, status:'Hit', missReason:'', sport:'NBA' },
            { player:'Pascal Siakam', team:'IND', opp:'CLE', market:'P+R', side:'Over', line:24.5, mult:1.45, grade:'A+', insulation:86, usgSpike:false, actualStat:40, status:'Hit', missReason:'', sport:'NBA' },
            { player:'Karl-Anthony Towns', team:'NYK', opp:'CHI', market:'REB', side:'Over', line:11.5, mult:1.35, grade:'A++', insulation:94, usgSpike:false, actualStat:13, status:'Hit', missReason:'', sport:'NBA' }
          ]
        },
        {
          id:'sample_dec1_loss', isSample:true, createdAt:'2026-12-01T17:33:00Z', displayDate:'Dec 1, 2026', book:'Fliff', strategyTag:'Experimental',
          note:'Role-player Under test vs #1 MIN defense.', stake:5, status:'Lost',
          legs:[
            { player:'Miles Bridges', team:'PHX', opp:'LAC', market:'REB', side:'Over', line:5.5, mult:1.50, grade:'A+', insulation:88, usgSpike:false, actualStat:6, status:'Hit', missReason:'', sport:'NBA' },
            { player:'Toumani Camara', team:'POR', opp:'MIN', market:'PTS', side:'Under', line:11.5, mult:1.75, grade:'FLAG', insulation:32, usgSpike:false, actualStat:26, status:'Miss', missReason:'Usage Siphon', sport:'NBA' }
          ]
        }
      ];
    }
