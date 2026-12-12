# Ironclad Quant

NBA player-prop edge & usage terminal — a single-page static site (`index.html`) with live ESPN data,
paper trading, auto-tracked pick history, team ratings and usage built from ESPN box scores,
the injury wire, the daily ladder, the "Ask the history" chat and (v3.0) the brain: it finds its own
ideas in past results, tests each one on games it hasn't seen, and only the ones that hold up nudge the
win chances. v3.1 adds "Dancing in the Dark" (Tab 4): long-shot odds on big-night milestones with fair
odds, "his usual night" for comparison, live chances while games are on, and a graded record; v3.1.2 gives the
Prop Board's far-off alt lines the same tail check (retuned on real alt lines in v3.1.3).
Courtside look by default (Terminal and Van Gogh in Settings). No API keys.

- `index.html` — the whole app (data is saved in each visitor's own browser; nothing is stored here)
- `manifest.webmanifest`, `apple-touch-icon.png`, `icon-*.png` — home-screen icon and name on iPhone/Android

**NFL edition** (`nfl/`, v2.1): the same idea for football — weekly ESPN slates and box scores, paper picks that
settle themselves when games go final, the weekly ladder, and its own brain that learns from the season. Gridiron look
by default (Terminal and Van Gogh in Settings). Open it at `/nfl/`.

Hosted with GitHub Pages (Settings → Pages → Deploy from branch → `main` / root).
Restore points: `restore-v3.1.2`, `restore-v3.1.1`, `restore-v3.1.0`, `restore-v3.0` (main before v3.1) and `restore-v2.17`; sources on the `source-*` branches.
