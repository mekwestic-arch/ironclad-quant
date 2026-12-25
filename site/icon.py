"""App icon: a tennis ball with three rising bars, on hard-court blue. Drawn once at 1024 and sized down."""
import pathlib, io
from playwright.sync_api import sync_playwright
from PIL import Image
out = pathlib.Path(__file__).parent / 'public'
svg = '''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="#1f4f86"/>
<g fill="none" stroke="#fff" stroke-width="16" opacity=".32"><path d="M0 836H1024M150 1024V836M874 1024V836M512 1024V836"/></g>
<circle cx="512" cy="478" r="318" fill="#d7ea3d"/><g fill="none" stroke="#fff" stroke-width="30" stroke-linecap="round"><path d="M262 282C372 372 372 584 262 674"/><path d="M762 282C652 372 652 584 762 674"/></g>
<g fill="#1f4f86"><rect x="404" y="516" width="58" height="112" rx="16"/><rect x="483" y="432" width="58" height="196" rx="16"/><rect x="562" y="338" width="58" height="290" rx="16"/></g></svg>'''
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1024, 'height': 1024}); pg.set_content(f'<body style="margin:0">{svg}</body>'); im = Image.open(io.BytesIO(pg.screenshot())).convert('RGB'); b.close()
for n, s in [('apple-touch-icon.png', 180), ('icon-192.png', 192), ('icon-512.png', 512)]: im.resize((s, s), Image.LANCZOS).save(out / n)
pathlib.Path('/tmp/shots/t').mkdir(parents=True, exist_ok=True); im.resize((256, 256), Image.LANCZOS).save('/tmp/shots/t/icon.png')
