// The 30 teams. ESPN and Kalshi use a few different short names; `abbr()` turns any of them into ours.
//          ours: [ESPN id, city, name, main color, second color, conference]
export const TEAMS = {
  ATL: ['1', 'Atlanta', 'Hawks', 'c8102e', 'fdb927', 'E'], BOS: ['2', 'Boston', 'Celtics', '008348', 'ffffff', 'E'], BKN: ['17', 'Brooklyn', 'Nets', '1c1c1e', 'ffffff', 'E'],
  CHA: ['30', 'Charlotte', 'Hornets', '008ca8', '1d1160', 'E'], CHI: ['4', 'Chicago', 'Bulls', 'ce1141', 'ffffff', 'E'], CLE: ['5', 'Cleveland', 'Cavaliers', '860038', 'fdbb30', 'E'],
  DAL: ['6', 'Dallas', 'Mavericks', '0064b1', 'c4ced4', 'W'], DEN: ['7', 'Denver', 'Nuggets', '0e2240', 'fec524', 'W'], DET: ['8', 'Detroit', 'Pistons', '1d42ba', 'c8102e', 'E'],
  GSW: ['9', 'Golden State', 'Warriors', '1d428a', 'fdb927', 'W'], HOU: ['10', 'Houston', 'Rockets', 'ce0e2d', 'c4ced4', 'W'], IND: ['11', 'Indiana', 'Pacers', '0c2340', 'ffd520', 'E'],
  LAC: ['12', 'Los Angeles', 'Clippers', '12173f', 'c8102e', 'W'], LAL: ['13', 'Los Angeles', 'Lakers', '552583', 'fdb927', 'W'], MEM: ['29', 'Memphis', 'Grizzlies', '5d76a9', '12173f', 'W'],
  MIA: ['14', 'Miami', 'Heat', '98002e', 'f9a01b', 'E'], MIL: ['15', 'Milwaukee', 'Bucks', '00471b', 'eee1c6', 'E'], MIN: ['16', 'Minnesota', 'Timberwolves', '0c2340', '79bc43', 'W'],
  NOP: ['3', 'New Orleans', 'Pelicans', '0a2240', 'b4975a', 'W'], NYK: ['18', 'New York', 'Knicks', '006bb6', 'f58426', 'E'], OKC: ['25', 'Oklahoma City', 'Thunder', '007ac1', 'ef3b24', 'W'],
  ORL: ['19', 'Orlando', 'Magic', '0077c0', 'c4ced4', 'E'], PHI: ['20', 'Philadelphia', '76ers', '006bb6', 'ed174c', 'E'], PHX: ['21', 'Phoenix', 'Suns', '1d1160', 'e56020', 'W'],
  POR: ['22', 'Portland', 'Trail Blazers', 'e03a3e', 'ffffff', 'W'], SAC: ['23', 'Sacramento', 'Kings', '5a2d81', 'c4ced4', 'W'], SAS: ['24', 'San Antonio', 'Spurs', '1c1c1e', 'c4ced4', 'W'],
  TOR: ['28', 'Toronto', 'Raptors', 'ce1141', 'ffffff', 'E'], UTA: ['26', 'Utah', 'Jazz', '4e008e', '79a3dc', 'W'], WAS: ['27', 'Washington', 'Wizards', '002b5c', 'e31837', 'E']
};
export const ABBRS = Object.keys(TEAMS).sort();
const ALIAS = { GS: 'GSW', NO: 'NOP', NY: 'NYK', SA: 'SAS', UTAH: 'UTA', WSH: 'WAS', PHO: 'PHX', BRK: 'BKN', CHO: 'CHA' };
export const abbr = (a) => { const u = String(a || '').toUpperCase(); return ALIAS[u] || u; };
export const teamName = (a) => (TEAMS[a] ? TEAMS[a][2] : a);
export const teamCity = (a) => (TEAMS[a] ? (a === 'LAC' || a === 'LAL' ? TEAMS[a][2] : TEAMS[a][1]) : a);
const BY_NAME = Object.fromEntries(Object.entries(TEAMS).map(([k, t]) => [t[2].split(' ').pop().toLowerCase(), k]));
export const teamFromName = (s) => BY_NAME[String(s || '').trim().split(' ').pop().toLowerCase()] || null;   // "Portland Trail Blazers" -> POR
