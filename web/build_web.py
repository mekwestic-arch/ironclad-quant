"""Package the NFL site for hosting (GitHub Pages folder /nfl/, or any static host) with home-screen icons and a web app manifest."""
import sys, os, re, io, json, shutil, zipfile
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, 'dist')
OUTDIR = os.path.join(DIST, 'web')
ZIP = os.path.join(DIST, 'Ironclad-Quant-NFL-website.zip')
version = re.search(r"APP_VERSION = '([^']+)'", open(os.path.join(ROOT, 'src', '10_app.js')).read()).group(1)

# Full-bleed square icon: iOS and Android cut their own rounded corners (transparent corners would turn black)
sys.path.insert(0, ROOT)
import field_icon
SVG = field_icon.svg(rounded=False, px=512)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 512, 'height': 512})
    pg.set_content(f'<html><body style="margin:0">{SVG}</body></html>')
    png = pg.screenshot(clip={'x': 0, 'y': 0, 'width': 512, 'height': 512})
    b.close()
big = Image.open(io.BytesIO(png)).convert('RGB')

shutil.rmtree(OUTDIR, ignore_errors=True)
os.makedirs(OUTDIR)
shutil.copy(os.path.join(DIST, 'ironclad_quant_nfl_terminal.html'), os.path.join(OUTDIR, 'index.html'))
for name, size in [('apple-touch-icon.png', 180), ('icon-192.png', 192), ('icon-512.png', 512)]:
    big.resize((size, size), Image.LANCZOS).save(os.path.join(OUTDIR, name))
manifest = {
    'name': 'Ironclad Quant NFL', 'short_name': 'Ironclad NFL', 'description': 'NFL player-prop edge and usage terminal',
    'start_url': './', 'scope': './', 'display': 'standalone', 'orientation': 'any',
    'background_color': '#0A1118', 'theme_color': '#0A1118',
    'icons': [{'src': 'icon-192.png', 'sizes': '192x192', 'type': 'image/png', 'purpose': 'any maskable'},
              {'src': 'icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any maskable'}],
}
json.dump(manifest, open(os.path.join(OUTDIR, 'manifest.webmanifest'), 'w'), indent=2)
with zipfile.ZipFile(ZIP, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for f in sorted(os.listdir(OUTDIR)):
        z.write(os.path.join(OUTDIR, f), f'ironclad-quant-nfl-site/{f}')
print(f'{ZIP} ({os.path.getsize(ZIP) / 1024:.0f} KB, v{version}): ' + ', '.join(sorted(os.listdir(OUTDIR))))
