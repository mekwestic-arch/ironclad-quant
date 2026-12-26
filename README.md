# Source of Ironclad NFL v4

- `engine/` the engine and the GitHub jobs (published as `nfl/engine/` on main)
- `site/` the page: Preact, built into one file with `node site/build.mjs` (published as `nfl/index.html`)
- `gh/` the workflows. `practice.yml` is shared with the basketball site
- `tests/` `node tests/engine.test.mjs` and `python3 tests/site_test.py`. They need `data/season/`, `data/site/` and `data/train/` from `nfl/data/` on main, copied to `data/` (the numbers in the tests are from the files up to Week 15)
- `research/` how the weights and prices were measured. Raw files come from nflverse; prices from Kalshi's public history (`prices.mjs`). `research/roles.md` is the receiver study

Credits: play data from nflverse (CC BY 4.0). Routes, reads and hands come from FTN Data via nflverse (CC BY-SA 4.0); the numbers derived from them in `nfl/data/` are shared under the same license.

v4.0.6 (Dec 25, 2026): the job on GitHub read the season file without `attach`, so in its picks nobody counted as missing, and the picks it saved were not always the ones on the page. `buildSlate` now does that step itself, and test 11c runs the real job against the page. Week 16's saved picks were rebuilt from the readings saved before kickoff. The list rules did not change. Slips on the page come from `slipsNow` in `engine/core/week.mjs`, the function the job saves with.

v4.1.0 (Dec 25, 2026): how each receiver is used. The nightly job also reads FTN's charting, the depth charts and, once a season is over, the charted routes; `engine/jobs/routes.mjs` guesses the route of each throw until then. `engine/core/roles.mjs` holds the slot estimate, route mix, hands and labels; `ratings.mjs` adds what a defense gives up by route, to slot, outside and top receivers. For receivers' catches the matchup now counts routes, volume and slot or outside instead of the parts of the field; for yards it keeps the field and adds a little of the routes. This changed the matchup weights, so the live test of the NFL lists starts over with it.

v4.2.0 (Dec 25, 2026): a quarterback's games count by the share he played, squared (`playedShare` in `engine/core/season.mjs`); what defenses allow quarterbacks and returning receivers follow the same idea. And a second version of every number that is learned instead of worked out: `trees.mjs` (gradient-boosted trees in plain JavaScript), `trained.mjs` (74 facts, all from the files the page has), `handover.mjs` (when it may take over; set before its first game counted), `engine/jobs/train.mjs` (the weekly practice, past seasons from branch `training-data`). The live job writes both numbers down at every kickoff (`tr` in the week files) and the nightly job compares them (`rival` in record.json, `use` in base.json). Study: `research/trained/`.
