# Ironclad v4: full rebuild (started Dec 24, 2026, 2:45 pm PT)

User request: "rebuild the site from top to bottom but this time it is perfect and functions how we mentioned."
Reading: new NBA site, clean code, built around how he bets. NFL site untouched. Old v3.11 kept at /classic/ + branch restore-v3.11.0.

## Must hold (his words / standing rules)
- No API keys typed in. Don't break functions. 6 tabs. Private use. GitHub hosting, publish by git push only, no force push.
- Overs only. His kinds: guards PTS / AST / P+A; forwards + centers PTS / REB / P+R. Mix of stats, never one type.
- Judge by matchup: worst defense, worst defenders, "trash against players like him". Not EV talk anywhere on the main screens.
- "more likely, not better paid" -> Likely list (Kalshi strikes ~70-88c).
- Bets on Novig + Kalshi. Kalshi middle price = real chance. Novig limit = mid - 2c (3c when estimated between strikes).
- Real book lines only (DraftKings through ESPN). No model-made lines.
- No games today -> show the next game day, never an empty board.
- Position badge, soft/tough highlight, likely defenders, tough-defender warning, My read with reasons, Novig check.
- Nightly checklist (5 items, good night = 4+), filled in by itself.
- "press of a button" test of an idea on the whole season (replaces backtest / Quant Lab / ask).
- Daily ladder, long shots, catching fire (live), slip builder, split in two, paper slips graded by themselves.
- Apple look, light / dark / automatic, iPhone + desktop. No player photos or team logos: jersey tile in team color with number.
- Same on every device, nothing needs the site open: jobs do the work.
- Honest: no list has beaten the prices. Never claim it wins.

## Shape
engine/core/*.mjs  pure logic shared by site, jobs and replay
engine/jobs/nightly.mjs  finished games -> data/season/2026/*, data/site/{base,logs,lab,record}.json   (main)
engine/jobs/live.mjs     every 5-15 min -> kalshi-live branch: live.json, nights/{date}.json (+ now.json for classic)
site/ (Preact + esbuild) -> one index.html
tests/ unit + browser. Fixture = real Dec 23 slate rebuilt from the season store.
Publish: /next/ first, check on real data, then classic -> /classic/, new -> /.

## Commit footer
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01Kjgyw1MNY9o9YoN39gxSVX
