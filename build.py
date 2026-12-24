"""Assemble the single-file site from src/ parts and run static checks."""
import os, re, subprocess, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, 'src')
OUT = os.path.join(ROOT, 'dist', 'ironclad_quant_terminal_v2.html')
HTML_PARTS = ['01_head.html', '02_tabs.html', '03_slip_modals.html']
JS_PARTS = ['10_data.js', '20_utils.js', '30_model.js', '35_parsers.js', '40_state_store.js', '42_storage.js', '50_espn.js', '60_engine.js', '62_absence.js', '63_teamdata.js', '64_grading.js', '65_gold_motor.js', '66_learning.js', '67_calib.js', '68_brain.js', '69_corr.js', '69b_book.js', '69c_ledger.js', '69d_ledger_nba.js', '69e_backtest.js', '69f_montecarlo.js', '69g_mc_nba.js', '69h_quantlab.js', '69i_matchups.js', '69j_kalshi.js',
            '70_ui_board.js', '71_ui_usage_matrix.js', '72_ui_parlay_slip.js', '73_ui_history.js', '74_ui_ai_settings.js', '75_ui_candidates.js', '76_autotrack.js', '77_history.js', '77b_reads.js', '78_glossary.js', '79_askbot.js', '80_ladder.js', '81_dark.js', '82_injwire.js', '83_brain_ui.js', '85_theme.js', '86_court.js', '90_boot.js']

def read(name):
    with open(os.path.join(SRC, name), encoding='utf-8') as f:
        return f.read()

html = ''.join(read(p) for p in HTML_PARTS)
js = '\n'.join(read(p) for p in JS_PARTS)
doc = html + '  <script type="module">\n' + js + '\n  </script>\n</body>\n</html>\n'
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w', encoding='utf-8') as f:
    f.write(doc)

# 1) JS syntax check (as an ES module)
tmp = os.path.join(ROOT, 'dist', '_app.mjs')
with open(tmp, 'w', encoding='utf-8') as f:
    f.write(js)
r = subprocess.run(['node', '--check', tmp], capture_output=True, text=True)
if r.returncode != 0:
    print('SYNTAX ERROR\n', r.stderr)
    sys.exit(1)

# 2) Every inline handler must be exported on window
exported = set(re.findall(r'\b([A-Za-z_]\w*)\b', re.search(r'Object\.assign\(window, \{(.*?)\}\);', js, re.S).group(1)))
called = set()
for m in re.finditer(r'on(?:click|change|input|submit)\s*=\s*(["\'])(.*?)\1', doc, re.S):
    body = m.group(2)
    for fn in re.findall(r'(?<![\.\w])([A-Za-z_]\w*)\s*\(', body):
        called.add(fn)
builtins = {'if', 'switchTab', 'document', 'event', 'JSON', 'parseFloat', 'setTimeout'}
missing = sorted(fn for fn in called if fn not in exported and fn not in builtins and fn not in {'scrollIntoView', 'getElementById'})
if 'switchTab' not in exported:
    missing.append('switchTab')
if missing:
    print('NOT EXPORTED to window:', missing)
    sys.exit(1)

# 3) Every getElementById target must exist in the markup (ignore dynamic ids)
ids_in_markup = set(re.findall(r'\bid="([^"$]+)"', html))
ids_used = set(re.findall(r"getElementById\('([^'$`]+)'\)", js))
dynamic_ok = {'sheet-progress', 'cp-log-status', 'mc-prop-out', 'mc-prop-run'}   # mc-*: drawn inside the deep-dive (69g_mc_nba.js)
ids_missing = sorted(i for i in ids_used if i not in ids_in_markup and i not in dynamic_ok and not i.startswith(('gbtn-', 'hbtn-', 'mscope-', 'mview-', 'tab-', 'ql-')))
if ids_missing:
    print('IDs referenced but missing from markup:', ids_missing)
    sys.exit(1)

print(f'OK  {OUT}  ({len(doc)/1024:.1f} KB, {doc.count(chr(10))} lines, {len(called)} handlers verified, {len(ids_used)} ids verified)')
