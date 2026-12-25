# Ironclad Tennis: source of v1

The published site is `tennis/` on `main`. This branch holds what it is made from.

- `engine/`: the same engine and jobs as on `main`.
- `site/`: the pages (Preact). `npm install`, then `node site/build.mjs` writes `dist/`.
- `tests/engine.test.mjs`: 248 checks of the engine. `tests/site_test.py`: 575 clicks through the whole site in Chrome with real matches. Both need the test days, which `research/fixtures.sh` rebuilds.
- `research/`: how the rule was found and tested. `study/` is the Python work, `make.mjs` replays every priced match and writes the starting numbers. The result files themselves are not here: Valuebetennis (CC BY 4.0, https://www.valuebetennis.com/donnees.htm) and TennisMyLife (private, non-commercial use) have to be downloaded from their own sites.
- `gh/`: the two GitHub jobs.
