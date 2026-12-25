"""App icon: a white jersey with three rising bars, on the site's blue. Drawn once at 1024 and sized down."""
import pathlib
from playwright.sync_api import sync_playwright
from PIL import Image
import io
out = pathlib.Path(__file__).parent / 'public'
svg = '''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="#1b62d1"/>
<path d="M372 214c14 96 66 150 140 150s126-54 140-150l112 30c-4 131 34 225 116 284v300c0 26-18 44-44 44H188c-26 0-44-18-44-44V528c82-59 120-153 116-284z" fill="#fff"/>
<path d="M372 214c14 96 66 150 140 150s126-54 140-150" fill="none" stroke="#ff8a3d" stroke-width="34" stroke-linecap="round"/>
<g fill="#1b62d1"><rect x="330" y="640" width="92" height="118" rx="22"/><rect x="466" y="560" width="92" height="198" rx="22"/><rect x="602" y="470" width="92" height="288" rx="22"/></g></svg>'''
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1024, 'height': 1024}); pg.set_content(f'<body style="margin:0">{svg}</body>'); im = Image.open(io.BytesIO(pg.screenshot())).convert('RGB'); b.close()
for n, s in [('apple-touch-icon.png', 180), ('icon-192.png', 192), ('icon-512.png', 512)]: im.resize((s, s), Image.LANCZOS).save(out / n)
im.resize((256, 256), Image.LANCZOS).save('/tmp/shots/icon.png')
