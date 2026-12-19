# Ironclad Quant NFL — source (v2.3.0)

The NFL edge & usage terminal is one HTML file built from these parts.

- `src/00_head.html` markup · `src/10_app.js` the app · `src/60_brain.js` the brain · `src/75_matrix.js` the Defensive Matrix (v2.1) ·
  `src/80_results.js` automatic results · `src/83_brain_ui.js` the brain's chip, panel and console · `src/86_field.js` the Gridiron turf · `src/88_ledger.js` the forward ledger · `src/88b_backtest.js` the walk-forward backtester · `src/88c_montecarlo.js` the bankroll Monte Carlo (Web Worker) · `src/88d_quantlab.js` Quant Lab (same code as the NBA site's 69e_backtest.js; Tab 5 → Model accuracy → Backtest → Run backtest, or `await ledgerBacktest()` in the console) (same code as the NBA site's 69c_ledger.js + the leak guard) · `src/89_ledger_nfl.js` its NFL hooks · `src/90_boot.js` start-up
- `build.py` joins the parts; `inline_tailwind.py` pre-builds the CSS (Tailwind, Van Gogh, Gridiron and Apple palettes; `theme_apple.py` is the same file as the NBA source's and fails the build below 4.5:1 contrast); `web/build_web.py` makes the hostable folder
- `tests/` — `brain.test.mjs` (node), `e2e_nfl.py` and `tour_compare.py` (Playwright against a synthetic ESPN season in `nfl_mock.py`)
- `nfl_v1.1.html` — the previous version, for side-by-side checks

Build: `python3 build.py && python3 inline_tailwind.py && python3 web/build_web.py`

v2.1.1 (Dec 17): forward ledger, no UI or model change. Every live pick and paper-slip leg is frozen (line, price, model
chance, features, kickoff); the close is the last line snapshot before kickoff from `data/snapshots/nfl/` (written by the
site repo's GitHub Action; ESPN's free feed has NFL prop lines but no prices, so closes are line-only); graded from the box
scores (void if he didn't play, push on the exact line); missing closes and one-sided markets go to a data audit. The leak
guard throws if a feature reads the game's week or later (player profile, team games, league averages, learning, grade recipe).
v2.1.2 (Dec 17): the walk-forward backtester (no UI). NFL bets exist only for paper-slip legs (the free feed has no NFL prop prices).
Restore: `restore-v3.4.0` on the site repo has NFL v2.1.1, `restore-v3.3.1` NFL v2.1. Note: the Dec 13 NFL v2.2 (forecast check, rebuilt brain) was
never published and isn't in this source.
v2.3.0 (Dec 18): the Apple look by default (system font, grouped surfaces, segmented tabs on computers, a bottom tab bar
with icons on iPhone; light, dark or Automatic in Settings → Look → Appearance), the brain's field drawn flat in system colors.
Gridiron, Terminal and Van Gogh stay in Settings. Display only. `src/theme_apple.css`; `tests/apple_tour.py OUTDIR [desk|phone] [light|dark]`
screenshots every tab. (v2.2 is skipped because that name belongs to the unpublished Dec 13 build.)
