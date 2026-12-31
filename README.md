# Ironclad Quant

Private NBA matchup and price board. Served by GitHub Pages from `main`.

- `/` is v4 (rebuilt Dec 24, 2026). One page, six tabs: Tonight, Players, Defense, Slips, Record, More.
- `/#ideas` is the Idea Lab (v4.1): ideas judged only on later games, and tonight's plays at Novig's price.
- `/nfl/` is the NFL edition, v4 (rebuilt Dec 24, 2026). Same six tabs, built around the week.
- `/tennis/` is the tennis edition, v1 (built Dec 25, 2026): match winners, men and women. Tabs: Today, Players, Ranks, Slips, Record, More.
- The classic sites (NBA v3.11, NFL v2.3), their jobs and their data were retired on Dec 31, 2026. All of it is on branch `archive-classic-2026`.

## How it runs
- `engine/core/` is the whole engine: plain functions with no network, used by the website, the jobs and the season replay alike.
- `engine/jobs/nightly.mjs` (Nightly data): finished games, graded picks, ratings, rosters. Writes `data/season/`, `data/nights/`, `data/site/`.
- `engine/jobs/live.mjs` (Lines and prices): tonight's games, DraftKings' lines through ESPN, Kalshi's and Novig's prices (both public, no key), injuries. Writes `live.json`, `nights/` and `now.json` to the `kalshi-live` branch every 5 to 15 minutes. Picks freeze at each tip.
- If a job is late, the page reads ESPN by itself.
- `watchdog.yml`: starts any of the jobs that GitHub skipped. Saves nothing.

## The NFL edition
- `nfl/engine/core/` and `nfl/engine/jobs/` are its own engine and jobs; `nfl/data/` its own files.
- `nfl-nightly.yml`: finished games from nflverse (ESPN's box score until nflverse has the game), graded picks, ratings, rosters. Writes `nfl/data/season/`, `nfl/data/weeks/`, `nfl/data/site/`.
- `nfl-live.yml`: the week's games, DraftKings' lines, Kalshi's prices, injuries and the wind. Writes `live.json` and `weeks/` to the `nfl-live` branch. Picks freeze at each kickoff.

## The tennis edition
- `tennis/engine/core/` and `tennis/engine/jobs/` are its own engine and jobs; `tennis/data/` its own files.
- `tennis-nightly.yml`: finished matches, every player's ratings, graded picks, rankings. Starts from `tennis/data/state.json.gz` (numbers up to a day, moved up once a month) and writes `tennis/data/site/`, `tennis/data/days/` and `tennis/data/h2h.json`.
- `tennis-live.yml`: today's matches and scores from ESPN, Kalshi's prices, the weather. Writes `live.json` and `days/` to the `tennis-live` branch every 10 to 15 minutes. Picks freeze when a match begins.
- `tennis/data/replay/` is the test the site is built on: every priced match from June 2025 to December 2026, with weights learned only on matches before that.

The jobs use no keys and no accounts. Practice bets are optional: the page signs them in the visitor's own browser with a key for Novig's play-money exchange, which is never stored in this repo. Source for the pages, tests and release notes: branches `source-v4` (NBA), `source-nfl-v4` and `source-tennis-v1`. Earlier versions: `restore-*` branches.
Tracking data: github.com/shufinskiy/nba_data (Apache-2.0).
NFL play-by-play, snap counts and rosters: nflverse (CC BY 4.0). Weather: Open-Meteo.
Tennis results and odds: Valuebetennis, Résultats et cotes de tennis depuis 2021, https://www.valuebetennis.com/donnees.htm (CC BY 4.0, reworked). Serve and return averages made from TennisMyLife's data (private, non-commercial use; none of its files are here). Flags: flag-icons (MIT).
