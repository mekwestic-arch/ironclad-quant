// The 32 teams: [ESPN id, nickname, city, jersey color, trim color]. Every source spells a few of them differently.
export const TEAMS = {
  ARI: [22, 'Cardinals', 'Arizona', '97233F', 'FFB612'], ATL: [1, 'Falcons', 'Atlanta', 'A71930', 'A5ACAF'], BAL: [33, 'Ravens', 'Baltimore', '241773', 'BFA14A'], BUF: [2, 'Bills', 'Buffalo', '00338D', 'E0394F'],
  CAR: [29, 'Panthers', 'Carolina', '0079B8', '101820'], CHI: [3, 'Bears', 'Chicago', '0B162A', 'E64100'], CIN: [4, 'Bengals', 'Cincinnati', 'D8430F', '101820'], CLE: [5, 'Browns', 'Cleveland', '472A08', 'FF3C00'],
  DAL: [6, 'Cowboys', 'Dallas', '003594', 'B0B7BC'], DEN: [7, 'Broncos', 'Denver', 'D8430F', '002244'], DET: [8, 'Lions', 'Detroit', '0070AD', 'B0B7BC'], GB: [9, 'Packers', 'Green Bay', '203731', 'FFB612'],
  HOU: [34, 'Texans', 'Houston', '03202F', 'D92B3A'], IND: [11, 'Colts', 'Indianapolis', '002C5F', 'C3CBD1'], JAX: [30, 'Jaguars', 'Jacksonville', '006778', 'D7A22A'], KC: [12, 'Chiefs', 'Kansas City', 'C8102E', 'FFB81C'],
  LAC: [24, 'Chargers', 'Los Angeles', '0073B1', 'FFC20E'], LAR: [14, 'Rams', 'Los Angeles', '003594', 'FFD100'], LV: [13, 'Raiders', 'Las Vegas', '101820', 'A5ACAF'], MIA: [15, 'Dolphins', 'Miami', '007C85', 'FC4C02'],
  MIN: [16, 'Vikings', 'Minnesota', '4F2683', 'FFC62F'], NE: [17, 'Patriots', 'New England', '002244', 'E0394F'], NO: [18, 'Saints', 'New Orleans', '101820', 'D3BC8D'], NYG: [19, 'Giants', 'New York', '0B2265', 'E0394F'],
  NYJ: [20, 'Jets', 'New York', '125740', 'FFFFFF'], PHI: [21, 'Eagles', 'Philadelphia', '004C54', 'A5ACAF'], PIT: [23, 'Steelers', 'Pittsburgh', '101820', 'FFB612'], SEA: [26, 'Seahawks', 'Seattle', '002244', '69BE28'],
  SF: [25, '49ers', 'San Francisco', 'AA0000', 'D0B57C'], TB: [27, 'Buccaneers', 'Tampa Bay', 'C50A0A', 'B1BABF'], TEN: [10, 'Titans', 'Tennessee', '0C2340', '4B92DB'], WAS: [28, 'Commanders', 'Washington', '5A1414', 'FFB612']
};
export const ABBRS = Object.keys(TEAMS);
const ALT = { WSH: 'WAS', JAC: 'JAX', LA: 'LAR', AZ: 'ARI', ARZ: 'ARI', OAK: 'LV', SD: 'LAC', STL: 'LAR', GNB: 'GB', KAN: 'KC', NWE: 'NE', NOR: 'NO', SFO: 'SF', TAM: 'TB', LVR: 'LV', BLT: 'BAL', CLV: 'CLE', HST: 'HOU' };
export const abbr = (a) => { const x = String(a || '').toUpperCase(); return ALT[x] || x; };
const BY_ID = Object.fromEntries(Object.entries(TEAMS).map(([k, v]) => [v[0], k]));
export const byEspnId = (id) => BY_ID[+id] || null;
export const teamName = (t) => TEAMS[t]?.[1] || t, cityOf = (t) => TEAMS[t]?.[2] || t;
// How Kalshi writes a team inside a game's code (the same team has had more than one spelling).
export const KALSHI = { JAX: ['JAC', 'JAX'], LAR: ['LAR', 'LA'], WAS: ['WAS', 'WSH'], ARI: ['ARI', 'AZ'] };
