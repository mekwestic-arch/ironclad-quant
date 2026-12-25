# How receivers are used, and whether it changes their numbers

December 25, 2026. Player games from 2020 to 2026 (10,458 receiver games for catches, 12,613 for yards). Every test keeps the teammates who were out or back, the quarterback, the spread, the total and the weather in, and groups errors by game. "As we would have it" means: only what could be known before kickoff, routes of the current season guessed, older ones charted.

## What the free data has
- During a season: play-by-play (depth, side, who defended), FTN charting (first read, checkdown, screen, contested, catchable, drop, created catch), depth charts with LCB, RCB and NB for all 32 teams.
- Only after a season: the route of every throw (participation files).
- Nowhere for free during a season: how often a receiver lines up in the slot. So that is estimated.

## Slot estimate
Ridge regression on depth, share of short and middle throws, height, weight and the kind of defender on his throws. Checked on 139 receivers with their real 2023 shares, each left out in turn: correlation .68, average miss 10 points (8 with 60 or more throws). Everyone called "outside" was under half; of those called "slot", 64% were over half.

## Route guess
Logistic model on facts the nightly job has (`roles/small2.py`, exported to `engine/jobs/routes.json`). Learned on two seasons, tried on the third: 54% exactly right among 13 routes, log loss 1.26 against 2.34 for the league mix. A receiver's share of outs over a season correlates .63 to .71 with the charted share, go balls .82 to .86, screens 1.0, hitches .39 to .57.

## What moved results (t-values)
| | Catches | Yards |
|---|---|---|
| Defense against his routes | +4.1 (2.9, 2.4 and 1.8 in 2020-22, 2023-25, 2026) | +1.7 |
| Softness toward receivers thrown to a lot | +3.3 | +1.2 |
| Softness toward slot or outside receivers | +1.7 to +2.0 | about 0 |
| Parts of the field, once routes are in | 0.7 | +1.2 |
| The corners he'll see, by spot and side | about 0 | about 0 |
| Contested catches won, drops | about 0 | about 0 |
| Catch rate above expected | -1.7 | -2.0 | 

Memory settings (8 or 16 games, last season at 35 or 60%, four priors) all gave t between 3.6 and 4.1 for the routes, so the choice isn't a lucky one. A receiver who has caught more than expected tends to fall back a little, so hands are shown but not counted. Men who gain a lot after the catch beat their usual catches (t 5.2), but that is the same against every defense, so it says nothing about a matchup. For tight ends and backs nothing was clear enough to use.

## Each season predicted from the other six
| Catches | correlation | gap, softest to toughest fifth, by season |
|---|---|---|
| Before (position, per throw, parts of the field) | .043 | 8, 2, 9, 11, 5, 7, 4 |
| Now (position, per throw, routes, volume, slot) | .058 | 15, 6, 7, 13, 10, 11, 17 |

Better than before by t = 1.9 with weights learned on other seasons, 2.9 with the final ones. (The table is the straight-line version; the final one caps the volume effect at 10% because it stopped growing there, with the same fit.) For yards the difference was inside luck (t = 0.4), so routes count for little there.

On the site's own engine, weeks 4 to 15 of 2026: correlation .074 before, .111 now; softest fifth +12%, toughest fifth -10%.

The prices already know most of it: replaying the season's lists, Matchups hit 116 of 242 instead of 115.

The files with real slot shares used for checking are not included; they belong to the sites that publish them.
