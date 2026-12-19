"""Apple theme (v3.6 default): Apple's Human Interface Guidelines look, in light and dark.

Same build-time palette swap as the other themes (theme_vangogh.py does the parsing), generated twice:
  html[data-theme="apple"][data-appearance="light"]  and  html[data-theme="apple"][data-appearance="dark"].
The page sets data-appearance from the device's setting (or the user's override in Tab 6) before it paints.

The app was designed dark, so in light mode every color family is mirrored around its 500 shade: the light
shades the app uses for text on dark panels become Apple's darker, accessible text variants; 500 stays the
system color (fills and tints); the dark shades used for backgrounds become pale tints.
The handwritten layer is src/theme_apple.css. Shared by the NBA and NFL builds."""
import os
import theme_vangogh as tv

ROOT = os.path.dirname(os.path.abspath(__file__))
ramp = tv.ramp
SCOPE_LIGHT = 'html[data-theme="apple"][data-appearance="light"]'
SCOPE_DARK = 'html[data-theme="apple"][data-appearance="dark"]'

#                  50         100        200        300        400        500        600        700        800        900        950
LIGHT = {
    # labels: 50–300 are primary text, 400 secondary, 500 tertiary, 600 dimmed; 700–950 are fills and backgrounds
    'gray':    ramp('#1D1D1F', '#1D1D1F', '#2C2C2E', '#3A3A3C', '#5E5E63', '#6E6E73', '#8E8E93', '#C7C7CC', '#E5E5EA', '#F2F2F7', '#F9F9FB'),
    # accent: systemBlue
    'cyan':    ramp('#002B5C', '#00387A', '#00458F', '#0055B3', '#0062CC', '#007AFF', '#0071EB', '#4DA2FF', '#CCE4FF', '#E5F1FF', '#F2F8FF'),
    # good / hits: systemGreen (text: the accessible green)
    'emerald': ramp('#0B3D1A', '#0E4A20', '#145C29', '#186B30', '#1E7B37', '#34C759', '#2EB350', '#7DDB93', '#D3F4DB', '#E8F8EC', '#F3FCF5'),
    # bad / misses: systemRed
    'rose':    ramp('#6B0008', '#86000B', '#A1000E', '#BA0011', '#CC0F1D', '#FF3B30', '#F2352A', '#FF8D86', '#FFD9D6', '#FFECEB', '#FFF6F5'),
    # warnings: systemOrange (text: the accessible orange)
    'amber':   ramp('#5C2A00', '#703300', '#853D00', '#994600', '#A64C00', '#FF9500', '#F28C00', '#FFC266', '#FFE9CC', '#FFF4E5', '#FFFAF2'),
    # second accent: systemIndigo
    'violet':  ramp('#1F1E66', '#28277A', '#302F8F', '#3A38A6', '#4442B8', '#5856D6', '#504ECC', '#9E9DEB', '#DEDDF7', '#EEEEFB', '#F7F7FD'),
    # systemCyan
    'sky':     ramp('#00334D', '#003F5E', '#004B70', '#005A85', '#00658F', '#32ADE6', '#2CA2D9', '#8CD3F2', '#D6EFFA', '#EBF7FD', '#F5FBFE'),
    # systemPink
    'fuchsia': ramp('#5C0019', '#73001F', '#8A0026', '#A3002D', '#B80033', '#FF2D55', '#F2294F', '#FF8AA0', '#FFD5DD', '#FFEBEF', '#FFF5F7'),
}
DARK = {
    'gray':    ramp('#FFFFFF', '#F5F5F7', '#E5E5EA', '#D1D1D6', '#AEAEB2', '#98989D', '#636366', '#48484A', '#2C2C2E', '#1C1C1E', '#000000'),
    'cyan':    ramp('#E5F1FF', '#CCE4FF', '#9ECBFF', '#6CB2FF', '#409CFF', '#0A84FF', '#0077ED', '#0062C4', '#004A94', '#00346B', '#001F40'),
    'emerald': ramp('#E3F9E8', '#C6F2D0', '#9AE8AE', '#6EDD8A', '#4CD86F', '#30D158', '#28B84C', '#1F943D', '#18702F', '#114F21', '#0A2F14'),
    'rose':    ramp('#FFECEB', '#FFD3D0', '#FFB0AA', '#FF8C84', '#FF6961', '#FF453A', '#E63B31', '#B82E26', '#8A221C', '#5C1713', '#330C0A'),
    'amber':   ramp('#FFF4E5', '#FFE6C2', '#FFD38F', '#FFC15C', '#FFB340', '#FF9F0A', '#E68E06', '#B87104', '#8A5503', '#5C3802', '#331F01'),
    'violet':  ramp('#EEEEFF', '#DDDCFF', '#C3C2FF', '#A6A4FF', '#8A88FF', '#5E5CE6', '#5452CF', '#4341A6', '#33317D', '#222153', '#13122F'),
    'sky':     ramp('#E8F9FF', '#CCF1FF', '#A6E6FF', '#82DCFF', '#64D2FF', '#40C8F0', '#36AED4', '#2B8BAA', '#20687F', '#164555', '#0C2730'),
    'fuchsia': ramp('#FFEBEF', '#FFD1DB', '#FFADBE', '#FF8AA1', '#FF6482', '#FF375F', '#E63056', '#B82645', '#8A1D34', '#5C1323', '#330A13'),
}
SINGLE_LIGHT = {'white': tv.hx('#1D1D1F'), 'black': tv.hx('#000000')}
SINGLE_DARK = {'white': tv.hx('#F5F5F7'), 'black': tv.hx('#000000')}
# The app's hand-picked dark surfaces: wells/inputs, panels, hover, separators, strong separators, deep panels, gold.
ARB_LIGHT = {
    '07090F': '#F2F2F7', '0D1320': '#F2F2F7', '131D30': '#E8E8ED', '1B253A': '#E3E3E8', '2D3D5E': '#C7C7CC',
    '0A0F1A': '#FFFFFF', '0B1220': '#FFFFFF', 'D4AF37': '#8F6A00', 'FFD700': '#946C00',
}
ARB_DARK = {
    '07090F': '#2C2C2E', '0D1320': '#2C2C2E', '131D30': '#3A3A3C', '1B253A': '#38383A', '2D3D5E': '#48484A',
    '0A0F1A': '#1C1C1E', '0B1220': '#1C1C1E', 'D4AF37': '#FFD60A', 'FFD700': '#FFD60A',
}
# Surfaces the contrast check reads text against (card and well, per appearance).
SURFACES = {'light': ('#FFFFFF', '#F2F2F7'), 'dark': ('#1C1C1E', '#2C2C2E')}


def _lum(h):
    def ch(c):
        c = c / 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = tv.hx(h) if isinstance(h, str) else h
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def contrast(a, b):
    la, lb = sorted((_lum(a), _lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def check_contrast():
    """Text shades the app relies on must read at 4.5:1 on both card and well, in both appearances."""
    bad = []
    for mode, ramps, single in (('light', LIGHT, SINGLE_LIGHT), ('dark', DARK, SINGLE_DARK)):
        texts = [('white', single['white'])] + [(f'gray-{s}', ramps['gray'][s]) for s in ('200', '300', '400', '500')]
        texts += [(f'{f}-{s}', ramps[f][s]) for f in ('cyan', 'emerald', 'rose', 'amber', 'violet', 'sky', 'fuchsia') for s in ('200', '300', '400')]
        for name, col in texts:
            for surf in SURFACES[mode]:
                c = contrast(col, surf)
                if c < 4.5:
                    bad.append(f'{mode} {name} on {surf}: {c:.2f}')
    return bad


def theme_css(tailwind_css):
    bad = check_contrast()
    assert not bad, 'Apple theme text contrast below 4.5:1: ' + '; '.join(bad)
    light, n1 = tv.overrides(tailwind_css, SCOPE_LIGHT, LIGHT, SINGLE_LIGHT, ARB_LIGHT)
    dark, n2 = tv.overrides(tailwind_css, SCOPE_DARK, DARK, SINGLE_DARK, ARB_DARK)
    hand = open(os.path.join(ROOT, 'src', 'theme_apple.css'), encoding='utf-8').read()
    return light + '\n' + dark + '\n' + hand, max(n1, n2)


if __name__ == '__main__':
    for line in check_contrast() or ['all text shades pass 4.5:1']:
        print(line)
