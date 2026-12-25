# Ironclad Quant v4 source

- `engine/` is a copy of what runs on `main` (core = plain functions, jobs = GitHub jobs). `site/` is the page (Preact, one file out). `tests/` is everything that must pass before publishing.
- Build: `npm install`, then `node site/build.mjs` -> `dist/`. Copy `dist/*` to the root of `main`.
- Test: get `data/season` and `data/site` from `main`, run `node -e "..."` compile (see `engine/jobs/compile.mjs`), then `node --test tests/engine.test.mjs` and `python3 tests/site_test.py` (needs Chrome).
- `gh/` holds the two workflow files used on `main`. `tools/v4_study/` holds the four-season study behind the matchup weights.
- The list rules in `engine/core/lists.mjs` and `slate.mjs` were frozen on Dec 24, 2026. Changing them restarts the live test.

- v4.1.0 adds the Idea Lab (`site/src/ideas.jsx`), Novig's public prices (`engine/core/novig.mjs`, no key) and ideas on trial (`engine/core/trial.mjs`). The seven ideas, their sizes and the pass mark were fixed on Dec 25, 2026. Changing one means giving it a new id and a new start day. Test: `python3 tests/ideas_test.py`.
- v4.2.0 joins Tonight and the Idea Lab and adds practice money: `site/src/paper.js` signs in the browser and only ever orders on api.paper.novig.com (`engine/core/paper.mjs`, checked against Novig's published test answers). Prices include Novig's pregame fee. Test: `python3 tests/paper_test.py`.
- v4.2.2: the slips on the page come from `slipsNow` in `engine/core/night.mjs`, the same function the job saves with, so what you see is what gets graded (`readyNow` and `longNow` in `site/src/slips.jsx` add fresh ones only when the night's lists run out). Tapping a game that is on loads its box score at once (`lookNow` in `site/src/data.js`). The list rules did not change.
- v4.2.3: once a game has begun, Tonight shows the picks that were saved at its tip (`live.picks`, written by `engine/jobs/live.mjs`; the page falls back to `nights/{day}.json`). Before this, a pick in a game that was on could vanish or appear when prices moved in other games.
