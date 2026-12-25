# Ironclad Quant v4 source

- `engine/` is a copy of what runs on `main` (core = plain functions, jobs = GitHub jobs). `site/` is the page (Preact, one file out). `tests/` is everything that must pass before publishing.
- Build: `npm install`, then `node site/build.mjs` -> `dist/`. Copy `dist/*` to the root of `main`.
- Test: get `data/season` and `data/site` from `main`, run `node -e "..."` compile (see `engine/jobs/compile.mjs`), then `node --test tests/engine.test.mjs` and `python3 tests/site_test.py` (needs Chrome).
- `gh/` holds the two workflow files used on `main`. `tools/v4_study/` holds the four-season study behind the matchup weights.
- The list rules in `engine/core/lists.mjs` and `slate.mjs` were frozen on Dec 24, 2026. Changing them restarts the live test.
