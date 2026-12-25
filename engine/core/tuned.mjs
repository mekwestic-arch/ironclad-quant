// Settings learned from 485,000 matches (2021 to 2026). Ratings were tuned on 2022 to 2024 and checked on 2025 and 2026.
export const ELO = {
  m: { K0: 251.98347, N0: .56215, PW: .40697, KS: .46775, DS: .0046811, KL: [.39572, .70558], MG: .99874, GAP: 10, GB: .17588, RT: .28686, SL: 14.25729, F: [0, 200.56293, 293.95741] },
  w: { K0: 358.73171, N0: .5, PW: .48291, KS: .33624, DS: .012205, KL: [.51884, .71874], MG: 1, GAP: 10, GB: .24569, RT: .40792, SL: 7.20547, F: [0, 116.85495, 320.35587] }
};
export const SRV = {
  m: { K0: .70270296, N0: 1.6301339, PW: .45928927, KS: .56057595, DS: .0064523987, KL: [.14223734, .61505160], KG: 1.1238259, GK: .86219326, CN: 47.459289, GAP: 43.526338, GB: 0, RT: .50312694, F: [0, .037758999, .14796391], mu: [.63714615, .64930021, .61610710, .65450806] },
  w: { K0: .70335826, N0: .37313856, PW: .47466917, KS: .33806069, DS: .012417263, KL: [.195251, .65120781], KG: .69830737, GK: .81578451, CN: 36.192803, GAP: 18.993400, GB: .061692593, RT: .65116958, F: [0, .02358695, .2], mu: [.56908904, .56975115, .55196767, .58649877] }
};
export const LAM = { m: 1.45, w: 1.85 }, SRK = { m: .7, w: .6 };
// What the price tends to miss at tour events. RULE_25 was learned only on matches before June 2025 (Pinnacle's prices), so that everything
// since then is a fair test. RULE is the same five facts, learned on all 35,000 priced matches; the site uses it from 2027 on.
export const RULE_25 = { points: .1894, luck: -.9060, surface: .0712, young: .0223, idle: -.1126 };
export const RULE = { points: .2292, luck: -.8307, surface: .0899, young: .0230, idle: -.1552 };
// Our own chance when nobody has a price yet. Learned on 2022 to 2025.
export const OWN = {
  m: { elo: .2991, sr: .6217, rank: .0791, luck: -.5932, surface: -.0138, young: .0568, old: .0074, idle: -.1882, away: -.6912, rhythm: .0843, newer: .1323 },
  w: { elo: .7318, sr: .2533, rank: .0267, luck: -1.3271, surface: -.1375, young: .0472, old: .0173, idle: -.2602, away: -.4706, rhythm: .0726, newer: .0335 }
};
