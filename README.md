# Ironclad Quant

Private NBA matchup and price board. Served by GitHub Pages from `main`.

- `/` is v4 (rebuilt Dec 24, 2026). One page, six tabs: Tonight, Players, Defense, Slips, Record, More.
- `/nfl/` is the NFL edition, v4 (rebuilt Dec 24, 2026). Same six tabs, built around the week.
- `/classic/` is NBA v3.11 and `/nfl/classic/` is NFL v2.3, both kept working.

## How it runs
- `engine/core/` is the whole engine: plain functions with no network, used by the website, the jobs and the season replay alike.
- `engine/jobs/nightly.mjs` (Nightly data): finished games, graded picks, ratings, rosters. Writes `data/season/`, `data/nights/`, `data/site/`.
- `engine/jobs/live.mjs` (Lines and prices): tonight's games, DraftKings' lines through ESPN, Kalshi's prices, injuries. Writes `live.json`, `nights/` and `now.json` to the `kalshi-live` branch every 5 to 15 minutes. Picks freeze at each tip.
- If a job is late, the page reads ESPN by itself.
- `snapshots.yml`, `picks.yml` and `style.yml` keep the classic site and the January tests going.

## The NFL edition
- `nfl/engine/core/` and `nfl/engine/jobs/` are its own engine and jobs; `nfl/data/` its own files.
- `nfl-nightly.yml`: finished games from nflverse (ESPN's box score until nflverse has the game), graded picks, ratings, rosters. Writes `nfl/data/season/`, `nfl/data/weeks/`, `nfl/data/site/`.
- `nfl-live.yml`: the week's games, DraftKings' lines, Kalshi's prices, injuries and the wind. Writes `live.json` and `weeks/` to the `nfl-live` branch. Picks freeze at each kickoff.

No keys, no accounts. Source for the pages, tests and release notes: branches `source-v4` (NBA) and `source-nfl-v4`. Earlier versions: `restore-*` branches.
Tracking data: github.com/shufinskiy/nba_data (Apache-2.0).
NFL play-by-play, snap counts and rosters: nflverse (CC BY 4.0). Weather: Open-Meteo.
