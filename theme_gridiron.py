"""Gridiron theme (NFL v2.0 default): a night game under the lights. Same build-time palette swap as the
Van Gogh theme (theme_vangogh.py does the work), scoped to html[data-theme="gridiron"], plus the
handwritten layer in src/theme_gridiron.css. The turf itself is painted on canvases (src/86_field.js)."""
import os, base64
import theme_vangogh as tv

ROOT = os.path.dirname(os.path.abspath(__file__))
SCOPE = 'html[data-theme="gridiron"]'
ramp = tv.ramp
RAMPS = {
    # chalk white at the light end, stadium night at the dark end
    'gray':    ramp('#FAFBF7', '#F2F4EE', '#E2E6DE', '#C9CEC6', '#A6ADAA', '#7E8893', '#5A6471', '#3A4553', '#243141', '#16212D', '#0C141C'),
    # the main accent: pylon orange
    'cyan':    ramp('#FFF5EC', '#FFE6D1', '#FFCBA3', '#FFAA6E', '#FF8A3D', '#F26B1D', '#CC5512', '#A04312', '#743214', '#4F2410', '#2E1509'),
    # good / hits: a bright scoreboard green (the turf stays darker)
    'emerald': ramp('#EEFBF2', '#D3F5DF', '#A6EABF', '#74DB9C', '#4CC77A', '#2FA75E', '#24874C', '#1E6A3D', '#18502F', '#113822', '#0A2114'),
    # bad / misses: challenge-flag red
    'rose':    ramp('#FFF1F1', '#FFDCDD', '#FFB8BB', '#FB8E93', '#F2666D', '#E5484D', '#C2343A', '#9A2A31', '#701F25', '#4C161A', '#2C0C0F'),
    # warnings: penalty-flag yellow
    'amber':   ramp('#FFFBEA', '#FFF3C4', '#FFE68A', '#FAD94F', '#F5CB2A', '#E0AF12', '#B98C0C', '#8F6B0E', '#664D10', '#45340C', '#281E07'),
    # cool contrast: steel blue
    'violet':  ramp('#F0F5FF', '#DDE8FB', '#BDD2F5', '#9AB8EC', '#7E9FE0', '#6383CB', '#4E68AC', '#3F5389', '#313F66', '#222C47', '#141A2B'),
    'sky':     ramp('#EFF7FD', '#D9ECFA', '#B5D9F4', '#8FC4EC', '#69ACE1', '#4A90CC', '#3874AD', '#2D5A89', '#234466', '#183048', '#0E1B2A'),
    'fuchsia': ramp('#FDF1F8', '#F9DDEE', '#F2BCDD', '#E99CCC', '#DD7DBA', '#C65F9F', '#A54B81', '#813A65', '#5D2B49', '#411E34', '#25111D'),
}
SINGLE = {'white': tv.hx('#F7F8F2'), 'black': tv.hx('#05090E')}
ARBITRARY = {
    '07090F': '#0A1118', '0D1320': '#111B26', '131D30': '#172333', '1B253A': '#223042', '2D3D5E': '#34465C',
    '0A0F1A': '#0D1620', '0B1220': '#0E1722', 'D4AF37': '#E3B341', 'FFD700': '#F5C84B',
}

def theme_css(tailwind_css):
    gen, n = tv.overrides(tailwind_css, SCOPE, RAMPS, SINGLE, ARBITRARY)
    hand = open(os.path.join(ROOT, 'src', 'theme_gridiron.css'), encoding='utf-8').read()
    anton = base64.b64encode(open(os.path.join(ROOT, 'assets', 'anton-latin.woff'), 'rb').read()).decode('ascii')
    assert '/*ANTON_WOFF*/' in hand
    return gen + '\n' + hand.replace('/*ANTON_WOFF*/', anton), n
