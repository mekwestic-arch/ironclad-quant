// One player's finished game and one team's game on offense, as short rows. Order matters: saved files use these positions.
export const BOX = ['pid', 'side', 'pos', 'snap', 'cmp', 'att', 'pyd', 'ptd', 'int', 'sk', 'car', 'ryd', 'rtd', 'rlg', 'tgt', 'rec', 'cyd', 'ctd', 'clg', 'xtd', 'air', 'yac', 'rzt', 'rzc', 'brk', 'kpt', 'fgm', 'xpm'];
export const B = Object.fromEntries(BOX.map((k, i) => [k, i]));
// Offense: dropbacks, passing yards (capped at 45 a play), expected points, good plays, sacks, 20+ gains; the same for runs (12+), plays,
// then yards and targets in twelve parts of the field, then yards and carries to the left, middle and right.
export const OFF = ['db', 'py', 'pe', 'ps', 'sk', 'x20', 'ru', 'ry', 're', 'rs', 'x12', 'pl', ...Array.from({ length: 12 }, (_, i) => `y${i}`), ...Array.from({ length: 12 }, (_, i) => `t${i}`), 'dyL', 'dyM', 'dyR', 'dcL', 'dcM', 'dcR'];
export const O = Object.fromEntries(OFF.map((k, i) => [k, i]));
// Defenders. spot: where the depth chart has a corner that week (N in the slot, L or R outside). left, right: throws at him to each side.
export const DFN = ['pid', 'name', 'grp', 'side', 'snap', 'tgt', 'yds', 'cmp', 'td', 'prs', 'int', 'spot', 'left', 'right'];
export const D = Object.fromEntries(DFN.map((k, i) => [k, i]));
// How a receiver was used in one game. Who was on him: a slot corner, an outside corner, a safety, a linebacker (nb, cb, sf, lb). What the
// charting says about his throws: how many were charted, he was the first read, a checkdown, a designed throw or screen, contested, contested
// and caught, catchable, dropped, a catch he created. Then the catches an average receiver makes on those throws, against his own.
// After that: targets, catches and yards on each of 13 routes.
export const RX = ['m1', 'nb', 'cb', 'sf', 'lb', 'n', 'r1', 'chk', 'des', 'con', 'conc', 'ctb', 'drp', 'cre', 'xt', 'xc', 'c'];
export const X = Object.fromEntries(RX.map((k, i) => [k, i]));
export const ROUTES = ['out', 'dout', 'hitch', 'slant', 'cross', 'dig', 'go', 'post', 'corner', 'screen', 'swing', 'wheel', 'angle'], NR = ROUTES.length;
X.t = RX.length; X.rc = X.t + NR; X.ry = X.rc + NR; export const RX_LEN = X.ry + NR;

export const STATS = ['PASS', 'PTD', 'CMP', 'ATT', 'INT', 'P+R', 'RUSH', 'CAR', 'R+R', 'RECY', 'REC', 'TD', 'LREC', 'LRSH', 'KP'];
export const statOf = (r, s) => {
  switch (s) {
    case 'PASS': return r[B.pyd]; case 'PTD': return r[B.ptd]; case 'CMP': return r[B.cmp]; case 'ATT': return r[B.att]; case 'INT': return r[B.int]; case 'RUSH': return r[B.ryd]; case 'CAR': return r[B.car];
    case 'RECY': return r[B.cyd]; case 'REC': return r[B.rec]; case 'R+R': return r[B.ryd] + r[B.cyd]; case 'P+R': return r[B.pyd] + r[B.ryd]; case 'TD': return r[B.rtd] + r[B.ctd] + r[B.xtd]; case 'LREC': return r[B.clg]; case 'LRSH': return r[B.rlg]; case 'KP': return r[B.kpt]; default: return null;
  }
};
// The twelve parts of the field: behind the line, short, middle and deep, each left, middle and right.
export const DEPTH = ['behind the line', 'short', '10 to 19 yards downfield', '20 or more yards downfield'], SIDE = ['left', 'middle', 'right'];
export const zoneOf = (air, loc) => { const s = { left: 0, middle: 1, right: 2 }[loc]; return s == null || !Number.isFinite(air) ? -1 : (air < 0 ? 0 : air < 10 ? 1 : air < 20 ? 2 : 3) * 3 + s; };
