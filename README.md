# Past seasons for the weekly practice

The trained version of each Ironclad site's numbers learns from these files once a week (see `.github/workflows/practice.yml` on `main`).
Nothing here is loaded by the websites. One file per season, named by the year the season began, in the same format as the season files on `main`.

- `nba/`: box scores and spreads, regular season and playoffs, October 2021 to June 2026, read from ESPN's public pages. Closing player lines are
  in there from October 2023 to December 3, 2025. The predicted minutes learn from every game; the trained numbers only from games with lines. The
  games added on December 26, 2026 (two older seasons, playoffs, the rest of 2025-26) come without lines on purpose: with ESPN's few extra lines the
  trained numbers got no better, so what they learn from stayed exactly the same.
- `nfl/`: player and defense stats by week, 2019 to 2025, worked out from [nflverse](https://github.com/nflverse/nflverse-data) data
  (CC BY 4.0, changed: added up per player and game, starting quarterbacks added from the schedule). Route and catch charting from 2022 on:
  FTN Data via nflverse, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); these football files are shared under that license too.
