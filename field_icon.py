"""The Gridiron app icon (NFL v2.0): a mowed turf tile with the 50-yard line in chalk, a sideline with one-yard marks,
and a navy midfield disc with an IQ monogram in pylon orange drawn as shapes (no font needed, so it also works as a favicon)."""
STRIPES = ['#2F7036', '#367A3C']

def svg(rounded=False, px=None):
    size = f" width='{px}' height='{px}'" if px else ''
    clip_open, clip_close, defs_clip = '', '', ''
    if rounded:
        defs_clip = "<clipPath id='r'><rect x='2' y='2' width='60' height='60' rx='14'/></clipPath>"
        clip_open, clip_close = "<g clip-path='url(#r)'>", '</g>'
    stripes = ''.join(f"<rect x='{i * 8}' y='0' width='8' height='64' fill='{STRIPES[i % 2]}'/>" for i in range(8))
    blades = ''.join(f"<path d='M{x} {y} l{d} -2.4' stroke='{c}' stroke-width='0.45' opacity='.35'/>" for x, y, d, c in
                     [(3, 9, .4, '#1C4A22'), (11, 21, -.3, '#6FAF62'), (19, 6, .3, '#1C4A22'), (27, 15, .2, '#6FAF62'), (43, 11, -.4, '#1C4A22'),
                      (51, 24, .3, '#6FAF62'), (59, 8, -.2, '#1C4A22'), (6, 47, .3, '#6FAF62'), (14, 38, -.3, '#1C4A22'), (22, 52, .2, '#1C4A22'),
                      (45, 49, .3, '#1C4A22'), (53, 40, -.3, '#6FAF62'), (61, 51, .2, '#1C4A22'), (38, 56, -.2, '#6FAF62')])
    ticks = ''.join(f"<rect x='{x - 0.35}' y='53.6' width='0.7' height='3' fill='#F7F8F2' opacity='.85'/>" for x in range(4, 64, 4) if x != 32)
    body = (f"{stripes}{blades}"
            "<rect width='64' height='64' fill='url(#gl)'/>"
            "<rect x='0' y='0' width='0.9' height='64' fill='#F7F8F2' opacity='.6'/><rect x='63.1' y='0' width='0.9' height='64' fill='#F7F8F2' opacity='.6'/>"
            "<rect x='31' y='0' width='2' height='64' fill='#F7F8F2'/>"
            f"{ticks}<rect x='0' y='56.6' width='64' height='3' fill='#F7F8F2'/>"
            "<circle cx='32' cy='29' r='19.5' fill='#0E1A2A'/>"
            "<circle cx='32' cy='29' r='19.5' fill='none' stroke='#F7F8F2' stroke-width='1.6'/>"
            "<rect x='20.6' y='19.6' width='4.8' height='18.8' rx='0.6' fill='#FF8A3D'/>"
            "<circle cx='37.4' cy='29' r='7.4' fill='none' stroke='#FF8A3D' stroke-width='4.6'/>"
            "<path d='M39.6 32.6 L44.6 38.6' stroke='#FF8A3D' stroke-width='4.6' stroke-linecap='round'/>")
    return (f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'{size}><defs>{defs_clip}"
            "<radialGradient id='gl' cx='.32' cy='.2' r='.8'><stop offset='0' stop-color='#ECFFE2' stop-opacity='.26'/><stop offset='.6' stop-color='#ECFFE2' stop-opacity='.04'/><stop offset='1' stop-color='#04140A' stop-opacity='.22'/></radialGradient></defs>"
            f"{clip_open}{body}{clip_close}</svg>")

def favicon_data_uri():
    from urllib.parse import quote
    return 'data:image/svg+xml,' + quote(svg(rounded=True), safe="=:/'(), ")

if __name__ == '__main__':
    import os, re
    ROOT = os.path.dirname(os.path.abspath(__file__))
    p = os.path.join(ROOT, 'src', '00_head.html')
    s = open(p, encoding='utf-8').read()
    s, n = re.subn(r'<link rel="icon" type="image/svg\+xml" href="[^"]*" />', f'<link rel="icon" type="image/svg+xml" href="{favicon_data_uri()}" />', s)
    assert n == 1
    open(p, 'w', encoding='utf-8').write(s)
    open('/tmp/shots/icon.svg', 'w').write(svg(rounded=True, px=256))
    print('favicon updated')
