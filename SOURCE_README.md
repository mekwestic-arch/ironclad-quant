# Ironclad Quant v3.1.1 source (Dancing in the Dark: long-shot odds, tail-checked)

Build: `python3 build.py && python3 inline_tailwind.py` -> dist/ironclad_quant_terminal_v2.html; packages with
`python3 web/build_web.py` and `python3 desktop/build_desktop.py`. The Courtside theme embeds `assets/anton-latin.woff`
(Anton, SIL Open Font License). Test fixtures (ESPN captures) are not included.

New in v3.1: `src/81_dark.js` (long shots, live "catching fire", record), hooks in 77_history.js (replay), 76_autotrack.js /
50_espn.js (settling), 35_parsers.js (game clock), 02_tabs.html (Tab 4 section). Tests: `tests/dark.test.mjs` (unit),
`tests/e2e_dark.py` (browser), `tests/compare_versions.py OLD.html NEW.html` (no-break check between two builds).
Release notes: docs/release_notes.md.

Restore points: v3.1.0 on `restore-v3.1.0` (site); v3.0 on `restore-v3.0` (site) and `source-v3.0` (source); v2.17 on `restore-v2.17` / `source-v2.17`.
