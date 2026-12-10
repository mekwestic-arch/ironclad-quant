"""Courtside theme (v3.0 default): the arena floor at night. Same build-time palette swap as the
Van Gogh theme (theme_vangogh.py does the work), scoped to html[data-theme="courtside"], plus the
handwritten layer in src/theme_courtside.css. The floor itself is painted on a canvas (src/86_court.js)."""
import os
import theme_vangogh as tv

ROOT = os.path.dirname(os.path.abspath(__file__))
SCOPE = 'html[data-theme="courtside"]'
ramp = tv.ramp
RAMPS = {
    # chalk-white text at the light end, arena navy at the dark end
    'gray':    ramp('#FBF8F3', '#F4EEE4', '#E6DED1', '#CFC8BC', '#A8ACB6', '#80879A', '#5A6378', '#3A4459', '#252F44', '#172033', '#0E1523'),
    # the main accent: polished maple gold
    'cyan':    ramp('#FFF9EE', '#FDEDCF', '#F9DCA7', '#F3C981', '#EBB866', '#D99D45', '#B67E34', '#8E612A', '#674621', '#472F18', '#2B1C0E'),
    # good / makes: scoreboard green
    'emerald': ramp('#EEFAF2', '#D3F2DE', '#A9E4C0', '#7DD4A1', '#5AC788', '#3BA86D', '#2E8757', '#256A45', '#1C4F34', '#143826', '#0B2116'),
    # bad / misses
    'rose':    ramp('#FFF0F0', '#FFD9DA', '#FDB3B6', '#F98A90', '#F2676F', '#DC4552', '#B93441', '#932936', '#6C202A', '#4A171E', '#2B0D11'),
    # warnings: rim orange
    'amber':   ramp('#FFF2EA', '#FFDFCC', '#FFC09E', '#FF9E6D', '#F67E47', '#E5622A', '#C24D1E', '#9A3C18', '#712C13', '#4E1F0E', '#2D1208'),
    # cool contrast: the arena's LED ribbon
    'violet':  ramp('#EFF3FF', '#DDE6FF', '#BFD0FC', '#9FB6F5', '#8299EA', '#6479D6', '#4D5FB8', '#3D4B92', '#2F3A6E', '#212A4F', '#141A30'),
    'sky':     ramp('#EFF7FD', '#D9ECFA', '#B5D9F4', '#8FC4EC', '#69ACE1', '#4A90CC', '#3874AD', '#2D5A89', '#234466', '#183048', '#0E1B2A'),
    'fuchsia': ramp('#FDF1F8', '#F9DDEE', '#F2BCDD', '#E99CCC', '#DD7DBA', '#C65F9F', '#A54B81', '#813A65', '#5D2B49', '#411E34', '#25111D'),
}
SINGLE = {'white': tv.hx('#F7F1E8'), 'black': tv.hx('#070B13')}
ARBITRARY = {
    '07090F': '#0C121E', '0D1320': '#121A29', '131D30': '#18223A', '1B253A': '#243049', '2D3D5E': '#36466A',
    '0A0F1A': '#0E1524', '0B1220': '#0F1726', 'D4AF37': '#E3B341', 'FFD700': '#F5C84B',
}

def theme_css(tailwind_css):
    gen, n = tv.overrides(tailwind_css, SCOPE, RAMPS, SINGLE, ARBITRARY)
    hand = open(os.path.join(ROOT, 'src', 'theme_courtside.css'), encoding='utf-8').read()
    import base64
    anton = base64.b64encode(open(os.path.join(ROOT, 'assets', 'anton-latin.woff'), 'rb').read()).decode('ascii')
    assert '/*ANTON_WOFF*/' in hand
    hand = hand.replace('/*ANTON_WOFF*/', anton)
    return gen + '\n' + hand, n
