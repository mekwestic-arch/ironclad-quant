# Ironclad Quant v3.1.3 source (Dancing in the Dark: long-shot odds, tail-checked; tail-checked alt lines, retuned on real alt lines)

Build: `python3 build.py && python3 inline_tailwind.py` -> dist/ironclad_quant_terminal_v2.html; packages with
`python3 web/build_web.py` and `python3 desktop/build_desktop.py`. The Courtside theme embeds `assets/anton-latin.woff`
(Anton, SIL Open Font License). Test fixtures (ESPN captures) are not included.

New in v3.1: `src/81_dark.js` (long shots, live "catching fire", record), hooks in 77_history.js (replay), 76_autotrack.js /
50_espn.js (settling), 35_parsers.js (game clock), 02_tabs.html (Tab 4 section). Tests: `tests/dark.test.mjs` (unit),
`tests/e2e_dark.py` (browser), `tests/compare_versions.py OLD.html NEW.html` (no-break check between two builds).
New in v3.1.2: `propLineProbs` in `src/81_dark.js` prices every line of a prop (the board's own line unchanged; alt lines
above the model's center tail-checked), used by the engine (60_engine.js), the Alt-Line Ladder and custom alt (70_ui_board.js)
and the slip (72_ui_parlay_slip.js). Tests: `tests/alt.test.mjs` (unit), `tests/e2e_alt.py` (browser); `tests/study/` holds the
real-data study run in the live site's page (`tests/probe_study.py` dry-runs it on the mocks).
v3.1.3: `ALT_TAIL` in `src/81_dark.js` set from that study (80% of the check at a raw chance of 10% or less, fading out by 45%).
Release notes: docs/release_notes.md.

Restore points: v3.1.2 on `restore-v3.1.2` (site); v3.1.1 on `restore-v3.1.1` (site); v3.1.0 on `restore-v3.1.0` (site); v3.0 on `restore-v3.0` (site) and `source-v3.0` (source); v2.17 on `restore-v2.17` / `source-v2.17`.
