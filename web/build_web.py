"""Package the site for hosting (Netlify, GitHub Pages, any static host) with iPhone home-screen icons and a web app manifest."""
import os, re, io, json, shutil, zipfile
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, 'dist')
OUTDIR = os.path.join(DIST, 'web')
ZIP = os.path.join(DIST, 'Ironclad-Quant-website.zip')
version = re.search(r"APP_VERSION = '([^']+)'", open(os.path.join(ROOT, 'src', '10_data.js')).read()).group(1)

# Full-bleed square icon: iOS and Android cut their own rounded corners (transparent corners would turn black)
GLYPH = ("<g transform='translate(14.5 13.5) scale(1.46)' fill='none' stroke='#07090F' stroke-width='2.3' stroke-linecap='round' stroke-linejoin='round'>"
         "<path d='M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5'/>"
         "<path d='M7 12.2l3-3 2.5 2.4L16.8 7.3'/></g>")
SVG = ("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64' width='512' height='512'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>"
       "<stop offset='0' stop-color='#10B981'/><stop offset='.5' stop-color='#06B6D4'/><stop offset='1' stop-color='#8B5CF6'/></linearGradient></defs>"
       f"<rect width='64' height='64' fill='url(#g)'/>{GLYPH}</svg>")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 512, 'height': 512})
    pg.set_content(f'<html><body style="margin:0">{SVG}</body></html>')
    png = pg.screenshot(clip={'x': 0, 'y': 0, 'width': 512, 'height': 512})
    b.close()
big = Image.open(io.BytesIO(png)).convert('RGB')

shutil.rmtree(OUTDIR, ignore_errors=True)
os.makedirs(OUTDIR)
shutil.copy(os.path.join(DIST, 'ironclad_quant_terminal_v2.html'), os.path.join(OUTDIR, 'index.html'))
for name, size in [('apple-touch-icon.png', 180), ('icon-192.png', 192), ('icon-512.png', 512)]:
    big.resize((size, size), Image.LANCZOS).save(os.path.join(OUTDIR, name), optimize=True)
manifest = {
    'name': 'Ironclad Quant', 'short_name': 'Ironclad', 'description': 'NBA player-prop edge and usage terminal',
    'start_url': './', 'scope': './', 'display': 'standalone', 'orientation': 'any',
    'background_color': '#07090F', 'theme_color': '#07090F',
    'icons': [{'src': 'icon-192.png', 'sizes': '192x192', 'type': 'image/png', 'purpose': 'any maskable'},
              {'src': 'icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any maskable'}],
}
json.dump(manifest, open(os.path.join(OUTDIR, 'manifest.webmanifest'), 'w'), indent=2)
with zipfile.ZipFile(ZIP, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for f in sorted(os.listdir(OUTDIR)):
        z.write(os.path.join(OUTDIR, f), f'ironclad-quant-site/{f}')
print(f'{ZIP} ({os.path.getsize(ZIP) / 1024:.0f} KB, v{version}): ' + ', '.join(sorted(os.listdir(OUTDIR))))
