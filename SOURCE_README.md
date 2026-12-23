# Ironclad Quant v3.7.1 source (the Apple look; position badges and matchup highlights; Overs-only picks; Quant Lab; audit fixes; Monte Carlo prop and bankroll simulators in a Web Worker; walk-forward backtester with a Tab 5 button; forward ledger: frozen decisions, closing lines, devig, data audit, leak guard; DraftKings book lines on today's board; the model checks itself: calibration, chance grades and ranking, a sequential brain, pre-tip absences, measured slip correlations)

Build: `python3 build.py && python3 inline_tailwind.py` -> dist/ironclad_quant_terminal_v2.html; packages with
`python3 web/build_web.py` and `python3 desktop/build_desktop.py`. The Courtside theme embeds `assets/anton-latin.woff`
(Anton, SIL Open Font License). Test fixtures (ESPN captures) are not included.
New in v3.6: `theme_apple.py` (the Apple palette for light and dark, with a 4.5:1 contrast check that fails the build),
`src/theme_apple.css` (the handwritten Apple layer: type, surfaces, segmented control, iPhone tab bar), the Appearance
setting in `src/85_theme.js` / `src/02_tabs.html`, the flat court in `src/86_court.js`; probes `tests/apple_tour.py`
and `tests/apple_modals.py` (screenshots of every tab and sheet: `python3 tests/apple_tour.py OUTDIR [desk|phone] [light|dark]`).

New in v3.1: `src/81_dark.js` (long shots, live "catching fire", record), hooks in 77_history.js (replay), 76_autotrack.js /
50_espn.js (settling), 35_parsers.js (game clock), 02_tabs.html (Tab 4 section). Tests: `tests/dark.test.mjs` (unit),
`tests/e2e_dark.py` (browser), `tests/compare_versions.py OLD.html NEW.html` (no-break check between two builds).
New in v3.1.2: `propLineProbs` in `src/81_dark.js` prices every line of a prop (the board's own line unchanged; alt lines
above the model's center tail-checked), used by the engine (60_engine.js), the Alt-Line Ladder and custom alt (70_ui_board.js)
and the slip (72_ui_parlay_slip.js). Tests: `tests/alt.test.mjs` (unit), `tests/e2e_alt.py` (browser); `tests/study/` holds the
real-data study run in the live site's page (`tests/probe_study.py` dry-runs it on the mocks).
v3.1.3: `ALT_TAIL` in `src/81_dark.js` set from that study (80% of the check at a raw chance of 10% or less, fading out by 45%).
New in v3.2: `src/67_calib.js` (calibration of every chance, per stat, walk-forward; the Learning-panel section),
`src/69_corr.js` (slip correlations measured from shared games; `legCorrelation` in 30_model.js asks it first), chance grades
(`chanceGrade` in 64_grading.js, used by 60_engine.js) and ranking (75_ui_candidates.js), the sequential brain test
(68_brain.js), pre-tip absences and fold-safe learning storage in the replay (77_history.js, 66_learning.js). Tests:
`tests/calib.test.mjs`, `tests/corr.test.mjs` (unit); `tests/study/study_cal.js` + `study_cal_analyze.js` are the real-data
calibration study that chose the design. v3.2.1: `CALIB_CFG.kThin` (the thin-player map, from the real-season
walk-forward) and `calibWalkForward()` (the panel's check).
New in v3.3: `src/69b_book.js` (DraftKings props from ESPN's core odds feed; today's scan at the real lines; ladder and
long-shot prices). Tests: `tests/book.test.mjs` (unit), `tests/e2e_book.py` (browser, mocked feed). Release notes: docs/release_notes.md.
New in v3.4: `src/69c_ledger.js` (the forward ledger, same code as the NFL site's `src/88_ledger.js`), `src/69d_ledger_nba.js`
(NBA hooks: auto-track, paper slips, outcomes), the leak guard `assertNoLeak` in `src/20_utils.js` (called by every feature
builder). Line snapshots are written by the site repo's `main` branch: `.github/workflows/snapshots.yml` + `scripts/snapshot.mjs`.
Tests: `tests/ledger.test.mjs` (unit, incl. broken-filter proofs), ledger checks in `tests/e2e_book.py` and `tests/e2e.py`.
New in v3.4.1: `src/69e_backtest.js` (walk-forward backtester, same code as the NFL site's `src/88b_backtest.js`), scan records
in the ledger (both sides of every DraftKings line priced before tip), `tools/backtest.mjs` (backtest from Backup JSON files:
`node tools/backtest.mjs <nba backup> [<nfl backup>] [--min-ev 0.03] [--universe scans|picks] [--prob site|model]`).
Tests: `tests/backtest.test.mjs`, scan tests in `tests/ledger.test.mjs`, checks in `tests/e2e_book.py`.
New in v3.4.3: `src/69f_montecarlo.js` (seeded RNG, samplers, prop and bankroll simulators, the Web Worker built from the
same functions, the bankroll button; same code as the NFL site's `src/88c_montecarlo.js`), `src/69g_mc_nba.js` (prop inputs
from the model and the deep-dive button). Tests: `tests/montecarlo.test.mjs`, checks in `tests/e2e_book.py`.
New in v3.4.4: `src/69h_quantlab.js` (Quant Lab; same code as the NFL site's `src/88d_quantlab.js`), audit fixes in
`src/69e_backtest.js`. Tests: `tests/audit.test.mjs` (synthetic markets, leak guard, one test per fix), checks in `tests/e2e_book.py`.

Restore points: v3.5.0 on `restore-v3.5.0` (site, with NFL v2.1.6); v3.4.4 on `restore-v3.4.4` (site, with NFL v2.1.5); v3.4.3 on `restore-v3.4.3` (site, with NFL v2.1.4); v3.4.2 on `restore-v3.4.2` (site, with NFL v2.1.3); v3.4.1 on `restore-v3.4.1` (site, with NFL v2.1.2); v3.4.0 on `restore-v3.4.0` (site, with NFL v2.1.1); v3.3.1 on `restore-v3.3.1` (site, with NFL v2.1); v3.3.0 on `restore-v3.3.0` (site); v3.2.1 on `restore-v3.2.1` (site); v3.2.0 on `restore-v3.2.0` (site); v3.1.3 on `restore-v3.1.3` (site); v3.1.2 on `restore-v3.1.2` (site); v3.1.1 on `restore-v3.1.1` (site);
v3.1.0 on `restore-v3.1.0` (site); v3.0 on `restore-v3.0` (site) and `source-v3.0` (source); v2.17 on `restore-v2.17` /
`source-v2.17`.

v3.6.1: `tools/realline_study.js` tests the model against logged DraftKings lines (run it in the live site's console).
