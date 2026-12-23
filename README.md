# Ironclad Quant

NBA player-prop edge & usage terminal — a single-page static site (`index.html`) with live ESPN data,
paper trading, auto-tracked pick history, team ratings and usage built from ESPN box scores,
the injury wire, the daily ladder, the "Ask the history" chat and (v3.0) the brain: it finds its own
ideas in past results, tests each one on games it hasn't seen, and only the ones that hold up nudge the
win chances. v3.1 adds "Dancing in the Dark" (Tab 4): long-shot odds on big-night milestones with fair
odds, "his usual night" for comparison, live chances while games are on, and a graded record; v3.1.2 gives the
Prop Board's far-off alt lines the same tail check (retuned on real alt lines in v3.1.3). v3.2 has the model check
itself: every chance is calibrated against how often lines like it really hit on earlier days, grades and the top-30
ranking follow that calibrated chance, the brain keeps testing ideas as evidence builds, rebuilt days use who was out
before tip, and same-game slip legs are linked by how the players' stats actually moved together.
v3.3 reads DraftKings' real player-prop lines and prices from ESPN's public odds feed (no key), so today's board is
scanned at the line you can actually bet, Over or Under, ranked by chance of hitting.
v3.4 adds a forward ledger behind the scenes (no screen changes): every pick is frozen with its line, both prices and
the model's inputs, then compared with the closing line and graded (see `data/` below). v3.4.1 adds a walk-forward
backtester on that record (v3.4.2: Tab 5 → Backtest → Run backtest; flat, ¼ and ½ Kelly; CLV; breakdowns by line range).
v3.4.3 adds Monte Carlo in a background worker: "Simulate 10,000 games" in a prop's deep-dive, and "Simulate bankroll"
(bootstrap, shuffled drawdowns, luck test) under the backtest. v3.4.4: Quant Lab (Tab 5 → Backtest → Open Quant Lab):
KPIs, equity vs CLV-expected, Monte Carlo fan, sortable breakdowns, data health, plus fixes from an adversarial audit.
v3.5: auto picks are Overs only ("show Unders too" on the board switches back). v3.5.1: position badges and
soft / tough defense-vs-position highlights on every card. v3.6: the Apple look (system font, white cards on grouped
gray, a segmented control for the tabs and a frosted tab bar with icons on iPhone; light, dark or following the device).
Apple look by default (Courtside, Terminal and Van Gogh in Settings → Look). No API keys.

- `index.html` — the whole app (data is saved in each visitor's own browser; nothing is stored here)
- `manifest.webmanifest`, `apple-touch-icon.png`, `icon-*.png` — home-screen icon and name on iPhone/Android
- `data/snapshots/{nba,nfl}/{YYYYMMDD}/{eventId}.json` — DraftKings line snapshots for games that haven't started,
  written every 15 minutes by `.github/workflows/snapshots.yml` (`scripts/snapshot.mjs`, ESPN's free odds feed, no key).
  The sites read them to find each pick's closing line. NFL player props come with lines only (no prices) in that feed.
  The Action can be paused in the repo's Actions tab (Line snapshots → ⋯ → Disable workflow).

**NFL edition** (`nfl/`, v2.3.0): the same idea for football — weekly ESPN slates and box scores, paper picks that
settle themselves when games go final, the weekly ladder, and its own brain that learns from the season. Apple look
by default since v2.3 (Gridiron, Terminal and Van Gogh in Settings → Look). Open it at `/nfl/`.

Hosted with GitHub Pages (Settings → Pages → Deploy from branch → `main` / root).
Restore points: `restore-v3.7.1`, `restore-v3.7.0`, `restore-v3.6.1`, `restore-v3.6.0` (Apple look, before the real-line fixes), `restore-v3.5.1` (NBA v3.5.1 + NFL v2.1.7, before the Apple look), `restore-v3.5.0`, `restore-v3.4.4`, `restore-v3.4.3`, `restore-v3.4.2`, `restore-v3.4.1`, `restore-v3.4.0`, `restore-v3.3.1` (NBA v3.3.1 + NFL v2.1, before the ledger), `restore-v3.3.0`, `restore-v3.2.1`, `restore-v3.2.0`, `restore-v3.1.3`, `restore-v3.1.2`, `restore-v3.1.1`, `restore-v3.1.0`, `restore-v3.0` (main before v3.1) and `restore-v2.17`; sources on the `source-*` branches.
