"""Ironclad Quant NFL build: src parts -> dist/ironclad_quant_nfl_terminal.html (then inline_tailwind.py)."""
import os, re
ROOT = os.path.dirname(os.path.abspath(__file__))
S = lambda f: open(os.path.join(ROOT, 'src', f), encoding='utf-8').read()
JS_PARTS = ['10_app.js', '60_brain.js', '75_matrix.js', '80_results.js', '83_brain_ui.js', '86_field.js', '88_ledger.js', '88b_backtest.js', '88c_montecarlo.js', '88d_quantlab.js', '89_ledger_nfl.js', '90_boot.js']
html = S('00_head.html') + '  <script>\n' + ''.join(S(p) for p in JS_PARTS) + S('99_tail.html')
os.makedirs(os.path.join(ROOT, 'dist'), exist_ok=True)
open(os.path.join(ROOT, 'dist', 'ironclad_quant_nfl_terminal.html'), 'w', encoding='utf-8').write(html)
# every inline handler must be a top-level function in the script (the NFL script isn't wrapped, so they're globals)
script = ''.join(S(p) for p in JS_PARTS)
handlers = set(re.findall(r'on(?:click|change|input|submit|keydown|mousemove|mouseleave|keyup|focus|blur)="(?:event\.stopPropagation\(\);\s*)?([A-Za-z_$][\w$]*)\(', html))
defined = set(re.findall(r'^    (?:async )?function ([A-Za-z_$][\w$]*)\(', script, re.M))
builtin = {'event', 'document', 'this', 'window', 'history', 'navigator', 'location', 'alert', 'confirm', 'if'}
missing = sorted(h for h in handlers if h not in defined and h not in builtin)
ids_used = set(re.findall(r"getElementById\('([\w-]+)'\)", script))
ids_have = set(re.findall(r'id="([\w-]+)"', html)) | set(re.findall(r"id=\\?[\"']([\w-]+)", script)) | set(re.findall(r"\.id = '([\w-]+)'", script))
dyn = sorted(i for i in ids_used if i not in ids_have)
print(f'built {len(html)/1024:.1f} KB; {len(handlers)} inline handlers' + (f'; NOT DEFINED: {missing}' if missing else '') + (f'; ids never created: {dyn}' if dyn else ''))
assert not missing, missing
