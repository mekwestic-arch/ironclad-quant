"""App icon: a white football jersey with three rising bars, on turf green. Drawn once at 1024 and sized down."""
import pathlib
from playwright.sync_api import sync_playwright
from PIL import Image
import io
out = pathlib.Path(__file__).parent / 'public'
svg = '''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="#17663a"/>
<g transform="translate(112 118) scale(16.67)"><path d="M16.5 3.2c2 2.7 4.4 3.9 7.5 3.9s5.5-1.2 7.5-3.9l9.3 3.9c2.300 1 3.700 2.700 4.200 5.100l1.800 9.300-9.900 2.700v18.900a2.600 2.600 0 0 1-2.600 2.600H13.700a2.600 2.600 0 0 1-2.600-2.600V24.200l-9.900-2.700L3 12.200c.5-2.400 1.900-4.100 4.200-5.100z" fill="#fff"/>
<path d="M16.500 3.200c2 2.700 4.400 3.900 7.500 3.900s5.500-1.200 7.500-3.900M2.100 17.300l9.600 2.600M45.900 17.300l-9.600 2.600" fill="none" stroke="#f08a2c" stroke-width="2.200" stroke-linecap="round"/>
<g fill="#17663a"><rect x="15.600" y="29.500" width="4.600" height="8.500" rx="1.200"/><rect x="21.700" y="24" width="4.600" height="14" rx="1.200"/><rect x="27.800" y="17.500" width="4.600" height="20.500" rx="1.200"/></g></g></svg>'''
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1024, 'height': 1024}); pg.set_content(f'<body style="margin:0">{svg}</body>'); im = Image.open(io.BytesIO(pg.screenshot())).convert('RGB'); b.close()
for n, s in [('apple-touch-icon.png', 180), ('icon-192.png', 192), ('icon-512.png', 512)]: im.resize((s, s), Image.LANCZOS).save(out / n)
im.resize((256, 256), Image.LANCZOS).save('/tmp/shots/n/icon.png')
