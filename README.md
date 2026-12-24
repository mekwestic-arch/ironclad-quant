# Ironclad Quant

Private NBA matchup and price board. Served by GitHub Pages from `main`.

- `/` is v4 (rebuilt Dec 24, 2026). One page, six tabs: Tonight, Players, Defense, Slips, Record, More.
- `/classic/` is v3.11, kept working. `/nfl/` is the NFL edition.

## How it runs
- `engine/core/` is the whole engine: plain functions with no network, used by the website, the jobs and the season replay alike.
- `engine/jobs/nightly.mjs` (Nightly data): finished games, graded picks, ratings, rosters. Writes `data/season/`, `data/nights/`, `data/site/`.
- `engine/jobs/live.mjs` (Lines and prices): tonight's games, DraftKings' lines through ESPN, Kalshi's prices, injuries. Writes `live.json`, `nights/` and `now.json` to the `kalshi-live` branch every 5 to 15 minutes. Picks freeze at each tip.
- If a job is late, the page reads ESPN by itself.
- `snapshots.yml`, `picks.yml` and `style.yml` keep the classic site and the January tests going.

No keys, no accounts. Source for the page, tests and release notes: branch `source-v4`. Earlier versions: `restore-*` branches.
Tracking data: github.com/shufinskiy/nba_data (Apache-2.0).
