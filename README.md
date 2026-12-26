# Past seasons for the weekly practice

The trained version of each Ironclad site's numbers learns from these files once a week (see `.github/workflows/practice.yml` on `main`).
Nothing here is loaded by the websites. One file per season, named by the year the season began, in the same format as the season files on `main`.

- `nba/`: box scores, spreads and closing player lines, October 2023 to December 2025, read from ESPN's public pages.
- `nfl/`: player and defense stats by week, 2019 to 2025, worked out from [nflverse](https://github.com/nflverse/nflverse-data) data
  (CC BY 4.0, changed: added up per player and game, starting quarterbacks added from the schedule). Route and catch charting from 2022 on:
  FTN Data via nflverse, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); these football files are shared under that license too.
