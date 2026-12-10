"""Van Gogh theme: generate a palette swap for every Tailwind color class in the build,
then append the handwritten theme CSS (src/theme_vangogh.css). Everything is scoped to
html[data-theme="vangogh"], so the default Terminal theme is untouched."""
import re, os

ROOT = os.path.dirname(os.path.abspath(__file__))
SCOPE = 'html[data-theme="vangogh"]'

def hx(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

SHADES = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950']
def ramp(*hexes):
    return {s: hx(h) for s, h in zip(SHADES, hexes)}

# The Starry Night palette, one ramp per Tailwind family the app uses
RAMPS = {
    # cream text on night blue (light end) / blue-grey for UI chrome (dark end)
    'gray':    ramp('#FCF8EC', '#F8F0DA', '#EFE4C6', '#E4D7B4', '#C9BC97', '#A89E80', '#717D9B', '#34507F', '#233F70', '#172E5A', '#0E2047'),
    # the app's main accent becomes star yellow
    'cyan':    ramp('#FFFBEA', '#FFF3C4', '#FDE79A', '#F9D86A', '#F4C842', '#EDB62B', '#D19A1D', '#A97A17', '#7D5A13', '#5A4111', '#36270A'),
    # good / hits: wheat-field green
    'emerald': ramp('#F2F9E8', '#E2F1CB', '#CBE6A6', '#B2D984', '#98C963', '#7DB247', '#649236', '#4D712A', '#385221', '#283B19', '#17230E'),
    # bad / misses: poppy red
    'rose':    ramp('#FEF1EE', '#FCDCD5', '#F8BBAE', '#F59A88', '#EF7663', '#DC5038', '#BD3B27', '#962F20', '#70241A', '#4F1A13', '#2D0E0A'),
    # warnings: the café-terrace orange
    'amber':   ramp('#FFF5EA', '#FFE6CA', '#FDCB98', '#F9AE68', '#F2933F', '#E27A26', '#C1621C', '#994C18', '#713915', '#512A11', '#2E1809'),
    # secondary accent: irises
    'violet':  ramp('#F4F1FC', '#E6E0F8', '#CFC4F1', '#B8AAE8', '#9C8ADB', '#7D6AC8', '#6653AE', '#50418B', '#3C3168', '#2B2349', '#19142C'),
    'sky':     ramp('#F1F7FD', '#DDEBF9', '#C1DCF4', '#A3CBEE', '#7BB0E2', '#568FCF', '#4173B3', '#335A8E', '#27446B', '#1C304C', '#101C2D'),
    'fuchsia': ramp('#FBF0F7', '#F5DCEC', '#EBBCDB', '#E0A0CB', '#D488BE', '#C06BA8', '#A1548C', '#7D426D', '#5B3250', '#402438', '#251420'),
}
SINGLE = {'white': hx('#FBF5E3'), 'black': hx('#040A18')}
# arbitrary colors written as bg-[#07090F] etc.
ARBITRARY = {
    '07090F': '#0A1A36', '0D1320': '#11264D', '131D30': '#18315F', '1B253A': '#2C4A7E', '2D3D5E': '#4166A3',
    '0A0F1A': '#0C1E40', '0B1220': '#0E2249', 'D4AF37': '#E3B23C', 'FFD700': '#F7D046',
}

CLASS_RX = re.compile(r'(?:^|[\s.:>~+(,])(?:\\?[a-z0-9-]*\\:)*-?(?:bg|text|border(?:-[trblxy])?|from|via|to|ring|ring-offset|shadow|placeholder|divide|accent|caret|outline|decoration|fill|stroke)-'
                      r'(?:(gray|cyan|emerald|rose|amber|violet|sky|fuchsia)-(\d{2,3})|(white|black)|\\\[\\#([0-9A-Fa-f]{6})\\\])')
RGB_RX = re.compile(r'rgb\((\d+) (\d+) (\d+)')
HEX_RX = re.compile(r'#([0-9a-fA-F]{6})\b')

def strip_comments(css):
    return re.sub(r'/\*.*?\*/', '', css, flags=re.S)

def parse(css):
    """Yield (media_prefix or None, selector, body) for every rule, one level of @media nesting."""
    i, n = 0, len(css)
    out = []
    def read_block(start):
        depth, j = 0, start
        while j < n:
            if css[j] == '{': depth += 1
            elif css[j] == '}':
                depth -= 1
                if depth == 0: return j
            j += 1
        return n - 1
    while i < n:
        b = css.find('{', i)
        if b < 0: break
        head = css[i:b].strip()
        end = read_block(b)
        if head.startswith('@media') or head.startswith('@supports'):
            inner = css[b + 1:end]
            for _, sel, body in parse(inner):
                out.append((head, sel, body))
        elif not head.startswith('@'):
            out.append((None, head, css[b + 1:end]))
        i = end + 1
    return out

def build_lookup(rules, ramps=None, single=None, arbitrary=None):
    ramps, single, arbitrary = ramps or RAMPS, single or SINGLE, arbitrary or ARBITRARY
    lut = {}
    for _, sel, body in rules:
        m = CLASS_RX.search(sel)
        if not m: continue
        fam, shade, sng, arb = m.groups()
        if fam: new = ramps[fam].get(shade)
        elif sng: new = single[sng]
        else: new = hx(arbitrary[arb.upper()]) if arb.upper() in arbitrary else None
        if not new: continue
        for r in RGB_RX.findall(body): lut[tuple(map(int, r))] = new
        for h in HEX_RX.findall(body): lut[hx(h)] = new
    return lut

def remap(body, lut):
    changed = False
    def rgb(m):
        nonlocal changed
        k = (int(m.group(1)), int(m.group(2)), int(m.group(3)))
        if k not in lut: return m.group(0)
        changed = True
        r, g, b = lut[k]
        return f'rgb({r} {g} {b}'
    def hexs(m):
        nonlocal changed
        k = hx(m.group(1))
        if k not in lut: return m.group(0)
        changed = True
        return '#%02x%02x%02x' % lut[k]
    out = RGB_RX.sub(rgb, body)
    out = HEX_RX.sub(hexs, out)
    if not changed: return None
    # keep only the declarations that carry a color
    decls = [d for d in out.split(';') if d.strip() and (RGB_RX.search(d) or HEX_RX.search(d))]
    return ';'.join(decls)

def scope_selector(sel, scope=None):
    scope = scope or SCOPE
    parts, depth, cur = [], 0, ''
    for ch in sel:
        if ch == '(': depth += 1
        elif ch == ')': depth -= 1
        if ch == ',' and depth == 0: parts.append(cur); cur = ''
        else: cur += ch
    parts.append(cur)
    return ','.join(f'{scope} {p.strip()}' for p in parts if p.strip())

def overrides(tailwind_css, scope=None, ramps=None, single=None, arbitrary=None):
    rules = parse(strip_comments(tailwind_css))
    lut = build_lookup(rules, ramps, single, arbitrary)
    out, by_media = [], {}
    for media, sel, body in rules:
        if '.' not in sel: continue          # leave preflight/base rules alone
        nb = remap(body, lut)
        if not nb: continue
        rule = f'{scope_selector(sel, scope)}{{{nb}}}'
        if media: by_media.setdefault(media, []).append(rule)
        else: out.append(rule)
    for media, rs in by_media.items():
        out.append(media + '{' + ''.join(rs) + '}')
    return '\n'.join(out), len(lut)

def theme_css(tailwind_css):
    gen, n = overrides(tailwind_css)
    hand = open(os.path.join(ROOT, 'src', 'theme_vangogh.css'), encoding='utf-8').read()
    return gen + '\n' + hand, n
