"""Replace the Tailwind Play CDN with pre-built CSS (same Tailwind 3.4.17 engine, every class in the file)."""
import re, sys, os
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'dist', 'ironclad_quant_nfl_terminal.html')
TW = '/opt/npm-tools/node_modules/@zenuml/core/dist/vendor/tailwindcss/tailwindcss.js'
doc = open(OUT, encoding='utf-8').read()
head_cdn = re.search(r'  <!-- Tailwind CSS -->\n  <script src="https://cdn\.tailwindcss\.com"></script>\n  <script>.*?</script>\n', doc, re.S)
assert head_cdn, 'CDN block not found'
config_js = re.search(r'<script>(.*?)</script>', head_cdn.group(0), re.S).group(1)
# every class-like token anywhere in the file (markup + JS template strings)
tokens = sorted(set(t for t in re.findall(r"[A-Za-z0-9_:\-\[\]#/.%!]+", doc) if re.search(r'[a-z]', t) and len(t) < 80))
tokens = sorted(set(tokens) | set(open(os.path.join(ROOT, 'assets', 'tw_safelist.txt')).read().split()))   # v1.1's classes, incl. ones built in JS templates
probe = '<div id="__twprobe" class="' + ' '.join(t.replace('"', '') for t in tokens) + '"></div>'
page = '<!DOCTYPE html><html class="dark"><head><script>' + open(TW).read() + '</script><script>' + config_js + '</script></head><body>' + probe + '</body></html>'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox'])
    pg = b.new_page(); pg.set_content(page); pg.wait_for_timeout(1500)
    css = pg.evaluate("[...document.querySelectorAll('style')].map(s => s.textContent).join('\\n')")
    b.close()
assert len(css) > 20000 and '.xl\\:flex' in css and 'bg-\\[\\#07090F\\]' in css, 'tailwind css incomplete'
block = '  <!-- Tailwind CSS 3.4.17, pre-built (no CDN, no production warning) -->\n  <style id="tailwind-prebuilt">\n' + css + '\n  </style>\n'
import theme_vangogh
vg_css, vg_n = theme_vangogh.theme_css(css)
block += '  <!-- Van Gogh theme: generated palette swap + handwritten layer (scoped to html[data-theme="vangogh"]) -->\n  <style id="theme-vangogh">\n' + vg_css + '\n  </style>\n'
import theme_gridiron
gi_css, gi_n = theme_gridiron.theme_css(css)
block += '  <!-- Gridiron theme (default): generated palette swap + handwritten layer (scoped to html[data-theme="gridiron"]) -->\n  <style id="theme-gridiron">\n' + gi_css + '\n  </style>\n'
import theme_apple
ap_css, ap_n = theme_apple.theme_css(css)
block += '  <!-- Apple theme (default since v2.3): light + dark palette swaps + handwritten layer (scoped to html[data-theme="apple"]) -->\n  <style id="theme-apple">\n' + ap_css + '\n  </style>\n'
doc = doc.replace(head_cdn.group(0), block)
assert 'cdn.tailwindcss.com' not in doc
open(OUT, 'w', encoding='utf-8').write(doc)
print(f'inlined {len(css)/1024:.1f} KB of Tailwind CSS + {len(vg_css)/1024:.1f} KB Van Gogh ({vg_n} colors) + {len(gi_css)/1024:.1f} KB Gridiron ({gi_n} colors) + {len(ap_css)/1024:.1f} KB Apple ({ap_n} colors) -> {len(doc)/1024:.1f} KB file')
