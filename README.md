# Ironclad Quant NFL — source (v2.1)

The NFL edge & usage terminal is one HTML file built from these parts.

- `src/00_head.html` markup · `src/10_app.js` the app · `src/60_brain.js` the brain · `src/75_matrix.js` the Defensive Matrix (v2.1) ·
  `src/80_results.js` automatic results · `src/83_brain_ui.js` the brain's chip, panel and console · `src/86_field.js` the Gridiron turf · `src/90_boot.js` start-up
- `build.py` joins the parts; `inline_tailwind.py` pre-builds the CSS (Tailwind, Van Gogh and Gridiron palettes); `web/build_web.py` makes the hostable folder
- `tests/` — `brain.test.mjs` (node), `e2e_nfl.py` and `tour_compare.py` (Playwright against a synthetic ESPN season in `nfl_mock.py`)
- `nfl_v1.1.html` — the previous version, for side-by-side checks

Build: `python3 build.py && python3 inline_tailwind.py && python3 web/build_web.py`
