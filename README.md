# Source of Ironclad NFL v4

- `engine/` the engine and the GitHub jobs (published as `nfl/engine/` on main)
- `site/` the page: Preact, built into one file with `node site/build.mjs` (published as `nfl/index.html`)
- `gh/` the two workflows
- `tests/` `node tests/engine.test.mjs` and `python3 tests/site_test.py`. They need `data/season/` and `data/site/` from `nfl/data/` on main, copied to `data/`
- `research/` how the weights and prices were measured. Raw files come from nflverse; prices from Kalshi's public history (`prices.mjs`)

v4.0.6 (Dec 25, 2026): the job on GitHub read the season file without `attach`, so in its picks nobody counted as missing, and the picks it saved were not always the ones on the page. `buildSlate` now does that step itself, and test 11c runs the real job against the page. Week 16's saved picks were rebuilt from the readings saved before kickoff. The list rules did not change. Slips on the page come from `slipsNow` in `engine/core/week.mjs`, the function the job saves with.
