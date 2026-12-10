"""The Courtside app icon (v3.0): a maple floor tile, the center circle and half-court line in chalk,
and a navy center-court disc with an IQ monogram drawn as shapes (no font needed, so it also works as a favicon)."""
PLANKS = ['#E0B577', '#D6A762', '#E6BF86', '#D9AB69', '#E2B87C', '#D3A15C', '#E7C08A', '#DAAD6C']

def svg(rounded=False, px=None):
    size = f" width='{px}' height='{px}'" if px else ''
    clip_open, clip_close, defs_clip = '', '', ''
    if rounded:
        defs_clip = "<clipPath id='r'><rect x='2' y='2' width='60' height='60' rx='14'/></clipPath>"
        clip_open, clip_close = "<g clip-path='url(#r)'>", '</g>'
    planks = ''.join(f"<rect x='{i * 8}' y='0' width='8' height='64' fill='{c}'/>" for i, c in enumerate(PLANKS))
    seams = ''.join(f"<rect x='{i * 8}' y='0' width='0.35' height='64' fill='#6A431E' opacity='.35'/>" for i in range(1, 8))
    joints = ''.join(f"<rect x='{x}' y='{y}' width='8' height='0.35' fill='#6A431E' opacity='.3'/>" for x, y in [(0, 13), (8, 41), (16, 7), (24, 52), (32, 23), (40, 58), (48, 16), (56, 37)])
    grain = ''.join(f"<path d='M{x} 0 Q{x + 1.2} 20 {x - 0.6} 40 T{x + 0.5} 64' stroke='#9A672F' stroke-width='0.3' fill='none' opacity='.22'/>" for x in [3, 5.5, 11, 13.5, 19, 21.5, 27, 30, 35, 37.5, 43, 46, 51, 53.5, 59, 61.5])
    body = (f"{planks}{grain}{seams}{joints}"
            "<rect width='64' height='64' fill='url(#gl)'/>"
            "<rect x='0' y='31' width='64' height='2' fill='#F7F1E8'/>"
            "<circle cx='32' cy='32' r='26.5' fill='none' stroke='#F7F1E8' stroke-width='2'/>"
            "<circle cx='32' cy='32' r='19.5' fill='#16284A'/>"
            "<circle cx='32' cy='32' r='19.5' fill='none' stroke='#F7F1E8' stroke-width='1.4'/>"
            "<rect x='20.6' y='22.6' width='4.8' height='18.8' rx='0.6' fill='#E7B864'/>"
            "<circle cx='37.4' cy='32' r='7.4' fill='none' stroke='#E7B864' stroke-width='4.6'/>"
            "<path d='M39.6 35.6 L44.6 41.6' stroke='#E7B864' stroke-width='4.6' stroke-linecap='round'/>")
    return (f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'{size}><defs>{defs_clip}"
            "<radialGradient id='gl' cx='.3' cy='.22' r='.75'><stop offset='0' stop-color='#FFF7E6' stop-opacity='.42'/><stop offset='.6' stop-color='#FFF7E6' stop-opacity='.08'/><stop offset='1' stop-color='#3A200A' stop-opacity='.18'/></radialGradient></defs>"
            f"{clip_open}{body}{clip_close}</svg>")

def favicon_data_uri():
    from urllib.parse import quote
    return 'data:image/svg+xml,' + quote(svg(rounded=True), safe="=:/'(), ")
