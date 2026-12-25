# Source of Ironclad NFL v4

- `engine/` the engine and the GitHub jobs (published as `nfl/engine/` on main)
- `site/` the page: Preact, built into one file with `node site/build.mjs` (published as `nfl/index.html`)
- `gh/` the two workflows
- `tests/` `node tests/engine.test.mjs` and `python3 tests/site_test.py`. They need `data/season/` and `data/site/` from `nfl/data/` on main, copied to `data/`
- `research/` how the weights and prices were measured. Raw files come from nflverse; prices from Kalshi's public history (`prices.mjs`)
