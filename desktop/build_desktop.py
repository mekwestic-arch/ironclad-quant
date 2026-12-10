"""Package dist/ironclad_quant_terminal_v2.html as a Windows desktop app (zip with a one-click installer)."""
import sys, os, re, io, zipfile
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HERE = os.path.join(ROOT, 'desktop')
DIST = os.path.join(ROOT, 'dist')
HTML = os.path.join(DIST, 'ironclad_quant_terminal_v2.html')
OUT = os.path.join(DIST, 'Ironclad-Quant-for-Windows.zip')

version = re.search(r"APP_VERSION = '([^']+)'", open(os.path.join(ROOT, 'src', '10_data.js')).read()).group(1)

# ---- icon: render the SVG logo once at 256 px, then let PIL build every size Windows asks for
sys.path.insert(0, os.path.dirname(HERE))
import court_icon
svg = court_icon.svg(rounded=True)   # v3.0 Courtside icon (desktop/icon.svg was the v2 one)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 256, 'height': 256})
    pg.set_content(f'<html><body style="margin:0;background:transparent">{svg.replace("<svg ", "<svg width=256 height=256 ", 1)}</body></html>')
    png = pg.screenshot(omit_background=True, clip={'x': 0, 'y': 0, 'width': 256, 'height': 256})
    b.close()
img = Image.open(io.BytesIO(png)).convert('RGBA')
ico_buf = io.BytesIO()
img.save(ico_buf, format='ICO', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
img.save(os.path.join(DIST, 'ironclad-icon.png'))

def crlf(text):
    return text.replace('\r\n', '\n').replace('\n', '\r\n').encode('ascii')   # Windows scripts: ASCII + CRLF

def read(name):
    return open(os.path.join(HERE, name), encoding='utf-8').read()

install = read('install.ps1').replace('__VERSION__', version)
assert '__VERSION__' not in install
files = {
    'Ironclad Quant/Install Ironclad Quant.cmd': crlf(read('Install Ironclad Quant.cmd')),
    'Ironclad Quant/README.txt': crlf(read('README.txt')),
    'Ironclad Quant/app/index.html': open(HTML, 'rb').read(),
    'Ironclad Quant/app/ironclad.ico': ico_buf.getvalue(),
    'Ironclad Quant/app/install.ps1': crlf(install),
    'Ironclad Quant/app/uninstall.ps1': crlf(read('uninstall.ps1')),
    'Ironclad Quant/app/Uninstall Ironclad Quant.cmd': crlf(read('Uninstall Ironclad Quant.cmd')),
    'Ironclad Quant/app/README.txt': crlf(read('README.txt')),
}
with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for name, data in files.items():
        z.writestr(name, data)
print(f'{OUT}  ({os.path.getsize(OUT) / 1024:.0f} KB, v{version}, {len(files)} files)')
