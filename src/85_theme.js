    // =========================================================================
    // THEMES — "Courtside" (default since v3.0, painted floor in 86_court.js), "Terminal"
    // (the original look) and "Van Gogh" (in the spirit of The Starry Night).
    // The Van Gogh look is CSS (a build-generated palette swap for every color the
    // app uses, plus brush texture and serif headings) and a night sky painted live
    // on a canvas behind the app: thousands of short brushstrokes that follow a
    // swirling flow field, haloed stars, a crescent moon, a cypress and a sleeping
    // village. Purely visual: nothing about the data or the model changes.
    // =========================================================================
    // v3.6: "Apple" (Human Interface Guidelines look, light and dark) is the default; everyone is moved to it once.
    const THEME_KEY = 'ironclad.v2.theme', THEME_MOTION_KEY = 'ironclad.v2.themeMotion', APPEARANCE_KEY = 'ironclad.v2.appearance';
    const THEMES = ['apple', 'courtside', 'terminal', 'vangogh'], THEME_V3_KEY = 'ironclad.v2.themeV3', THEME_V36_KEY = 'ironclad.v2.themeV36';
    const THEME_NAMES = { apple: 'Apple', courtside: 'Courtside', terminal: 'Terminal', vangogh: 'Van Gogh' };
    const APPEARANCES = ['auto', 'light', 'dark'];
    const vg = { theme: 'apple', appearance: 'auto', mq: null, motion: true, sky: null, glow: null, raf: 0, paintJob: 0, painted: false, size: null, glows: [], resizeTimer: null, fontAsked: false, paintMs: null, last: 0 };

    function themeNow() { const t = document.documentElement.dataset.theme; return THEMES.includes(t) ? t : 'apple'; }
    function reducedMotion() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
    function readThemePrefs() {
      try {
        let t = localStorage.getItem(THEME_KEY);
        if (!localStorage.getItem(THEME_V36_KEY)) {   // v3.6: everyone gets the Apple look once; a later choice sticks
          t = 'apple';
          localStorage.setItem(THEME_KEY, t); localStorage.setItem(THEME_V36_KEY, '1'); localStorage.setItem(THEME_V3_KEY, '1');
        }
        vg.theme = THEMES.includes(t) ? t : 'apple';
        vg.motion = localStorage.getItem(THEME_MOTION_KEY) !== 'off';
        const a = localStorage.getItem(APPEARANCE_KEY);
        vg.appearance = APPEARANCES.includes(a) ? a : 'auto';
      } catch (e) { vg.theme = themeNow(); }
    }
    function initTheme() {
      readThemePrefs();
      try {   // follow the device's light / dark setting live (when Appearance is Automatic)
        vg.mq = window.matchMedia('(prefers-color-scheme: dark)');
        const on = () => { if (vg.appearance === 'auto') applyAppearance(); };
        if (vg.mq.addEventListener) vg.mq.addEventListener('change', on); else if (vg.mq.addListener) vg.mq.addListener(on);
      } catch (e) { vg.mq = null; }
      applyTheme();
    }
    function appearanceNow() {
      if (vg.appearance === 'light' || vg.appearance === 'dark') return vg.appearance;
      return vg.mq && vg.mq.matches ? 'dark' : 'light';
    }
    function applyAppearance() {
      document.documentElement.dataset.appearance = appearanceNow();
      const tc = document.querySelector('meta[name="theme-color"]');
      if (tc && themeNow() === 'apple') tc.setAttribute('content', appearanceNow() === 'dark' ? '#000000' : '#F2F2F7');
      try { if (typeof bc !== 'undefined' && bc.open) drawBrainCourt(); } catch (e) { /* the console redraws when it opens */ }
      renderThemeControls();
    }
    function setAppearance(mode) {
      vg.appearance = APPEARANCES.includes(mode) ? mode : 'auto';
      try { localStorage.setItem(APPEARANCE_KEY, vg.appearance); } catch (e) { /* private mode */ }
      applyAppearance();
    }
    function setTheme(name) {
      vg.theme = THEMES.includes(name) ? name : 'apple';
      try { localStorage.setItem(THEME_KEY, vg.theme); } catch (e) { /* private mode: still switches for this visit */ }
      document.documentElement.classList.add('theme-switching');
      setTimeout(() => document.documentElement.classList.remove('theme-switching'), 700);
      applyTheme();
      if (typeof showToast === 'function') showToast(vg.theme === 'vangogh' ? 'Van Gogh theme on: painting the night sky…' : `${THEME_NAMES[vg.theme]} theme on.`);
    }
    function toggleTheme() { setTheme(THEMES[(THEMES.indexOf(themeNow()) + 1) % THEMES.length]); }
    function setThemeMotion(on) {
      vg.motion = !!on;
      try { localStorage.setItem(THEME_MOTION_KEY, on ? 'on' : 'off'); } catch (e) { }
      startGlow();
      renderThemeControls();
    }
    function applyTheme() {
      document.documentElement.dataset.theme = vg.theme;
      document.documentElement.dataset.appearance = appearanceNow();
      const tc = document.querySelector('meta[name="theme-color"]');   // desktop-app title bar follows the theme
      if (tc) tc.setAttribute('content', vg.theme === 'apple' ? (appearanceNow() === 'dark' ? '#000000' : '#F2F2F7') : vg.theme === 'vangogh' ? '#0B1E3F' : vg.theme === 'courtside' ? '#0C121E' : '#07090F');
      if (vg.theme === 'vangogh') { askThemeFont(); ensureSky(); }
      else teardownSky();
      if (vg.theme === 'courtside') ensureCourtFloor(); else teardownCourtFloor();
      try { if (typeof bc !== 'undefined' && bc.open) drawBrainCourt(); } catch (e) { /* the console redraws when it opens */ }
      renderThemeControls();
    }
    function askThemeFont() {
      if (vg.fontAsked) return;
      vg.fontAsked = true;
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,700;0,9..144,800;1,9..144,600&display=swap';
      document.head.appendChild(l);
    }
    function renderThemeControls() {
      const t = themeNow();
      THEMES.forEach(k => {
        const b = document.getElementById(`theme-btn-${k}`);
        if (b) { b.className = t === k ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-500 text-[#07090F] transition' : 'px-2.5 py-1 rounded-lg text-[11px] font-semibold text-gray-400 hover:text-white transition'; b.setAttribute('aria-pressed', String(t === k)); }
      });
      const m = document.getElementById('theme-motion');
      if (m) { m.checked = vg.motion; m.disabled = t === 'terminal' || t === 'apple'; }
      APPEARANCES.forEach(k => {
        const b = document.getElementById(`ap-btn-${k}`);
        if (b) { b.className = vg.appearance === k ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-cyan-500 text-[#07090F] transition' : 'px-2.5 py-1 rounded-lg text-[11px] font-semibold text-gray-400 hover:text-white transition'; b.setAttribute('aria-pressed', vg.appearance === k ? 'true' : 'false'); }
      });
      const ar = document.getElementById('appearance-row');
      if (ar) ar.classList.toggle('hidden', t !== 'apple');
      const ml = document.getElementById('theme-motion-label');
      if (ml) { ml.classList.toggle('opacity-40', t === 'terminal' || t === 'apple'); ml.title = t === 'vangogh' ? 'Twinkling stars' : t === 'courtside' ? 'The floor lights coming up, and the brain chart' : 'The Terminal theme has no animations'; }
      const hb = document.getElementById('theme-toggle');
      if (hb) { const nx = THEMES[(THEMES.indexOf(t) + 1) % THEMES.length]; hb.title = `Switch to the ${THEME_NAMES[nx]} theme`; hb.setAttribute('aria-label', hb.title); }
    }

    // ---------------------------------------------------------------- canvas lifecycle
    function ensureSky() {
      if (!document.body) return;
      if (!vg.sky) {
        vg.sky = document.createElement('canvas'); vg.sky.id = 'vg-sky';
        vg.glow = document.createElement('canvas'); vg.glow.id = 'vg-glow';
        [vg.sky, vg.glow].forEach(c => { c.setAttribute('aria-hidden', 'true'); c.setAttribute('role', 'presentation'); });
        document.body.prepend(vg.glow);
        document.body.prepend(vg.sky);
        window.addEventListener('resize', onSkyResize, { passive: true });
        document.addEventListener('visibilitychange', startGlow);
      }
      paintSky(false);
    }
    function teardownSky() {
      cancelAnimationFrame(vg.raf); vg.raf = 0; vg.paintJob++;
      if (vg.sky) vg.sky.remove();
      if (vg.glow) vg.glow.remove();
      vg.sky = vg.glow = null; vg.size = null; vg.painted = false;
      window.removeEventListener('resize', onSkyResize);
      document.removeEventListener('visibilitychange', startGlow);
    }
    function onSkyResize() {
      clearTimeout(vg.resizeTimer);
      vg.resizeTimer = setTimeout(() => paintSky(false), 280);
    }
    function skyViewport() {
      const W = Math.max(320, Math.round(document.documentElement.clientWidth || window.innerWidth || 1024));
      const H = Math.max(480, Math.round(Math.max(window.innerHeight || 0, (window.visualViewport && window.visualViewport.height) || 0) || 768));
      return { W, H };
    }
    function paintSky(force) {
      if (!vg.sky) return;
      const { W, H } = skyViewport();
      // Phones resize the viewport as the address bar slides; only repaint for real changes.
      if (!force && vg.size && vg.size.W === W && Math.abs(vg.size.H - H) / vg.size.H < 0.2) return;
      vg.size = { W, H };
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      [vg.sky, vg.glow].forEach(c => { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.height = `${H}px`; });
      const ctx = vg.sky.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const scene = starryScene(W, H);
      vg.glows = scene.glows; vg.dpr = dpr;
      const steps = starryPaintSteps(ctx, scene);
      const job = ++vg.paintJob;
      const instant = !vg.motion || reducedMotion() || document.hidden;
      const t0 = performance.now();
      vg.painted = false;
      vg.sky.classList.remove('vg-ready');
      const run = () => {
        if (job !== vg.paintJob) return;
        const s = performance.now();
        while (steps.length && (instant || performance.now() - s < 14)) steps.shift()();
        if (steps.length) { requestAnimationFrame(run); return; }
        vg.painted = true; vg.paintMs = Math.round(performance.now() - t0);
        vg.sky.classList.add('vg-ready');
        startGlow();
      };
      if (instant) run(); else requestAnimationFrame(run);
    }

    // ---------------------------------------------------------------- the painting (pure: same size -> same picture)
    const VG_SKY = ['#10295E', '#153170', '#1A3A7C', '#1F4388', '#244C95', '#0D2352', '#2A549F', '#1B3D80', '#305CA6', '#183676'];
    const VG_SKY_LIGHT = ['#3C68B2', '#4E7CC0', '#6390CE', '#7BA4D8', '#5A87C8'];
    const VG_SWIRL = ['#9EC2E8', '#C7DCF0', '#6F9BD6', '#E3ECF1', '#8DB2DE', '#A6CDD8', '#B9D4EC', '#5F8ECE'];
    const VG_TEAL = ['#3E7C90', '#4A8A8C', '#2F6C86'];
    const VG_CORE = ['#FFF8D8', '#FDEBA2', '#FAE07A', '#FFFDF2'];
    const VG_HALO = ['#F6CC43', '#EEB82D', '#F8DD76', '#E9C44C', '#FFF1B5', '#F3D15C'];
    const VG_RING = ['#CFE1F3', '#E9E3B9', '#A3C5E8', '#F4E8B2', '#86ADDC', '#DCE8F2'];
    const VG_MOON_HALO = ['#F3B33A', '#F7C94E', '#EFA232', '#FAD970', '#F6BC45'];
    const VG_HILL = ['#1B2F5E', '#223A6B', '#2A4577', '#1F3550', '#2C4A62', '#365470', '#18284D', '#2E4F49', '#26445A'];
    const VG_GROUND = ['#142446', '#1A2D52', '#1E3552', '#203A4A', '#162A3E', '#25403F'];
    const VG_CYPRESS = ['#0A120D', '#0E1912', '#13211A', '#18291D', '#1E3222', '#243A25', '#2E3F22', '#3A3520', '#231E15', '#121F26', '#18262F', '#0C161A'];
    const VG_CYPRESS_LIGHT = ['#3E5A33', '#4B6A3C', '#56703A', '#36524A'];
    const VG_RIDGE = ['#35588C', '#3E6494', '#4A7099', '#2F4F7E', '#557C9E'];

    function vgRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
    function vgPick(arr, r) { return arr[Math.min(arr.length - 1, Math.floor(r * arr.length))]; }
    function vgShade(hex, f) {
      const n = parseInt(hex.slice(1), 16);
      let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
      if (f < 0) { r *= 1 + f; g *= 1 + f; b *= 1 + f; } else { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
      return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
    }

    function starryScene(W, H) {
      const portrait = W < H * 0.85;
      const D = Math.sqrt(W * H);
      const cell = Math.max(5.5, Math.min(11, D / 150));
      const horizon = portrait ? 0.79 : 0.74;
      const horizonAt = (x) => H * (horizon + 0.035 * Math.sin((x / W) * 5.3 + 0.6) + 0.018 * Math.sin((x / W) * 12.7 + 2.1) - (portrait ? 0 : 0.03 * Math.exp(-(((x / W) - 0.88) ** 2) / 0.01)));
      const P = (fx, fy, r, kind = 'star') => ({ x: fx * W, y: fy * H, R: r * D, kind });
      const glows = portrait
        ? [P(0.80, 0.10, 0.060, 'moon'), P(0.12, 0.07, 0.024), P(0.36, 0.15, 0.021), P(0.58, 0.05, 0.018), P(0.90, 0.27, 0.020), P(0.20, 0.33, 0.019), P(0.68, 0.37, 0.021), P(0.44, 0.50, 0.016), P(0.88, 0.56, 0.016), P(0.14, 0.60, 0.015), P(0.55, 0.66, 0.013)]
        : [P(0.87, 0.14, 0.042, 'moon'), P(0.06, 0.10, 0.017), P(0.19, 0.22, 0.014), P(0.31, 0.08, 0.019), P(0.47, 0.13, 0.012), P(0.62, 0.20, 0.018), P(0.73, 0.07, 0.013), P(0.94, 0.38, 0.013), P(0.80, 0.45, 0.017), P(0.11, 0.45, 0.013), P(0.27, 0.58, 0.011), P(0.66, 0.54, 0.012), P(0.52, 0.47, 0.010)];
      const vort = portrait
        ? [{ x: 0.40 * W, y: 0.29 * H, R: 0.36 * W, s: 1.0 }, { x: 0.66 * W, y: 0.21 * H, R: 0.26 * W, s: -0.85 }, { x: 0.30 * W, y: 0.52 * H, R: 0.22 * W, s: 0.6 }]
        : [{ x: 0.36 * W, y: 0.37 * H, R: 0.16 * W, s: 1.0 }, { x: 0.53 * W, y: 0.30 * H, R: 0.13 * W, s: -0.9 }, { x: 0.19 * W, y: 0.63 * H, R: 0.08 * W, s: 0.55 }, { x: 0.70 * W, y: 0.62 * H, R: 0.07 * W, s: -0.45 }];
      // cypress: a dark flame rising from the bottom-left
      const cyp = portrait ? { x: 0.13 * W, top: 0.36 * H, hw: 0.11 * W } : { x: 0.10 * W, top: 0.13 * H, hw: 0.055 * W };
      cyp.halfWidthAt = (y) => {
        const t = clamp((y - cyp.top) / (H - cyp.top), 0, 1);           // 0 at the tip, 1 at the ground
        return cyp.hw * (0.02 + 0.98 * Math.pow(t, 0.78)) * (1 + 0.22 * Math.sin(t * 17 + 1.3) + 0.1 * Math.sin(t * 37 + 0.5));
      };
      cyp.centerAt = (y) => { const t = clamp((y - cyp.top) / (H - cyp.top), 0, 1); return cyp.x + cyp.hw * 0.5 * Math.sin(t * 6.2 + 0.4) * (1 - t * 0.6) + cyp.hw * 0.35 * (1 - t) * (1 - t); };
      // stars hidden behind the cypress would shine through it: leave them out
      const behindCypress = (g) => g.y > cyp.top - g.R && Math.abs(g.x - cyp.centerAt(g.y)) < cyp.halfWidthAt(g.y) + g.R * 1.5;
      const visible = glows.filter(g => g.kind === 'moon' || !behindCypress(g));
      // a distant ridge behind the hills
      const ridgeAt = (x) => horizonAt(x) - H * (0.035 + 0.03 * Math.sin((x / W) * 3.1 + 2.2) + 0.012 * Math.sin((x / W) * 9.4));
      return { W, H, D, cell, portrait, horizonAt, ridgeAt, glows: visible, vort, cyp, seed: 1853 };
    }

    function starryField(sc, x, y) {
      const { W, H } = sc;
      let vx = 1, vy = 0.22 * Math.sin((x / W) * 8.5 + (y / H) * 4.2) + 0.12 * Math.sin((y / H) * 13 + 1.7);
      for (const v of sc.vort) {
        const dx = x - v.x, dy = y - v.y, d2 = dx * dx + dy * dy;
        const fall = Math.exp(-d2 / (2 * v.R * v.R));
        if (fall < 0.01) continue;
        const d = Math.sqrt(d2) + 1e-6;
        const t = v.s * fall * 2.4, pull = Math.abs(v.s) * fall * 0.28;
        vx += (-dy / d) * t - (dx / d) * pull; vy += (dx / d) * t - (dy / d) * pull;
      }
      for (const g of sc.glows) {
        const dx = x - g.x, dy = y - g.y, d2 = dx * dx + dy * dy, R = g.R * (g.kind === 'moon' ? 2.6 : 3.0);
        if (d2 > 4 * R * R) continue;
        const d = Math.sqrt(d2) + 1e-6, fall = 3.2 * Math.exp(-d2 / (R * R));
        vx += (-dy / d) * fall; vy += (dx / d) * fall;
      }
      const m = Math.hypot(vx, vy) || 1;
      return [vx / m, vy / m];
    }
    function starryNearest(sc, x, y) {
      let best = null;
      for (const g of sc.glows) { const d = Math.hypot(x - g.x, y - g.y) / g.R; if (!best || d < best.d) best = { g, d }; }
      return best;
    }
    function starrySkyColor(sc, x, y, rng) {
      const n = starryNearest(sc, x, y);
      if (n) {
        const moon = n.g.kind === 'moon';
        if (n.d < 1.05) return vgPick(VG_CORE, rng());
        if (n.d < 2.0) return vgPick(moon ? VG_MOON_HALO : VG_HALO, rng());
        if (n.d < 2.75) return vgPick(moon ? VG_MOON_HALO.concat(VG_RING) : VG_RING, rng());
        if (n.d < 3.4 && rng() < 0.55) return vgPick(VG_SKY_LIGHT, rng());
      }
      for (const v of sc.vort) {
        const d = Math.hypot(x - v.x, y - v.y) / v.R;
        if (d < 1.0 && rng() < 0.62 * (1 - d * 0.75)) return vgPick(VG_SWIRL, rng());
      }
      const toHorizon = (sc.horizonAt(x) - y) / sc.H;
      if (toHorizon < 0.09 && rng() < 0.75 - toHorizon * 5) return vgPick(VG_SKY_LIGHT, rng());
      const r = rng();
      if (r < 0.035) return vgPick(VG_TEAL, rng());
      if (r < 0.12) return vgPick(VG_SKY_LIGHT, rng());
      return vgPick(VG_SKY, rng());
    }
    function starryTrace(sc, x, y, len, steps, dirFn) {
      const pts = [];
      let px = x, py = y;
      // start half a stroke "behind" so strokes are centred on their seed point
      const back = [];
      for (let i = 0; i < steps / 2; i++) { const [dx, dy] = dirFn(px, py); px -= dx * len / steps; py -= dy * len / steps; back.push(px, py); }
      for (let i = back.length - 2; i >= 0; i -= 2) pts.push(back[i], back[i + 1]);
      px = x; py = y; pts.push(px, py);
      for (let i = 0; i < steps / 2; i++) { const [dx, dy] = dirFn(px, py); px += dx * len / steps; py += dy * len / steps; pts.push(px, py); }
      return pts;
    }
    // Draw strokes in buckets of the same color and width (fast), with a shadow, the paint and a ridge highlight (impasto)
    function starryStrokeBatch(ctx, strokes, { shadow = 0.5, ridge = 0.45, alpha = 0.95 } = {}) {
      const buckets = new Map();
      for (const s of strokes) {
        const wk = Math.round(s.w * 2) / 2;
        const key = `${s.c}|${wk}`;
        let b = buckets.get(key);
        if (!b) { b = { c: s.c, w: wk, path: new Path2D(), hi: new Path2D() }; buckets.set(key, b); }
        const p = s.pts;
        b.path.moveTo(p[0], p[1]);
        for (let i = 2; i < p.length; i += 2) b.path.lineTo(p[i], p[i + 1]);
        if (s.hi) { b.hi.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) b.hi.lineTo(p[i], p[i + 1]); }
      }
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const list = [...buckets.values()];
      if (shadow) {
        ctx.globalAlpha = shadow;
        ctx.save(); ctx.translate(0.7, 0.9);
        list.forEach(b => { ctx.strokeStyle = vgShade(b.c, -0.42); ctx.lineWidth = b.w + 1.3; ctx.stroke(b.path); });
        ctx.restore();
      }
      ctx.globalAlpha = alpha;
      list.forEach(b => { ctx.strokeStyle = b.c; ctx.lineWidth = b.w; ctx.stroke(b.path); });
      if (ridge) {
        ctx.globalAlpha = ridge;
        ctx.save(); ctx.translate(-0.45, -0.55);
        list.forEach(b => { ctx.strokeStyle = vgShade(b.c, 0.38); ctx.lineWidth = Math.max(0.8, b.w * 0.3); ctx.stroke(b.hi); });
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    function vgShuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

    // Returns the painting as a list of small steps, so it can be spread across frames.
    function starryPaintSteps(ctx, sc) {
      const { W, H, cell } = sc;
      const rng = vgRng(sc.seed);
      const steps = [];
      // 1) underpainting: sky gradient, warm glows, dark ground
      steps.push(() => {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#0B2257'); g.addColorStop(0.45, '#17377A'); g.addColorStop(0.72, '#2B579F'); g.addColorStop(0.8, '#183062'); g.addColorStop(1, '#0B1838');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        sc.glows.forEach(s => {
          const r = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.R * 3.2);
          r.addColorStop(0, 'rgba(255,240,180,0.85)'); r.addColorStop(0.35, 'rgba(242,196,70,0.55)'); r.addColorStop(1, 'rgba(242,196,70,0)');
          ctx.fillStyle = r; ctx.fillRect(s.x - s.R * 3.2, s.y - s.R * 3.2, s.R * 6.4, s.R * 6.4);
        });
        ctx.beginPath(); ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 8) ctx.lineTo(x, sc.horizonAt(x));
        ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = '#16294F'; ctx.fill();
      });
      // 2) sky strokes, following the swirling field
      const sky = [];
      for (let gy = -cell; gy < H; gy += cell) {
        for (let gx = -cell; gx < W + cell; gx += cell) {
          const x = gx + rng() * cell, y = gy + rng() * cell;
          if (y > sc.horizonAt(x) + cell * 0.5) continue;
          const near = starryNearest(sc, x, y);
          const close = near && near.d < 3.0;
          const len = cell * (close ? 1.35 + rng() * 0.8 : 1.8 + rng() * 1.4);
          sky.push({ x, y, len, w: cell * (close ? 0.5 + rng() * 0.25 : 0.58 + rng() * 0.34), hi: rng() < 0.45, c: starrySkyColor(sc, x, y, rng) });
        }
      }
      vgShuffle(sky, rng);
      const traceSky = (s) => { s.pts = starryTrace(sc, s.x, s.y, s.len, 4, (px, py) => starryField(sc, px, py)); return s; };
      for (let i = 0; i < sky.length; i += 1500) { const chunk = sky.slice(i, i + 1500); steps.push(() => starryStrokeBatch(ctx, chunk.map(traceSky))); }
      // 3) halos painted again on top so the rings read clearly
      const halo = [];
      sc.glows.forEach(g => {
        const rings = g.kind === 'moon' ? 5 : 4;
        for (let k = 0; k < rings; k++) {
          const rr = g.R * (0.75 + k * 0.48);
          const n = Math.max(10, Math.round((2 * Math.PI * rr) / (cell * 1.1)));
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + rng() * 0.3;
            const x = g.x + Math.cos(a) * rr * (0.94 + rng() * 0.12), y = g.y + Math.sin(a) * rr * (0.94 + rng() * 0.12);
            const c = k === 0 ? vgPick(VG_CORE, rng()) : k < 3 ? vgPick(g.kind === 'moon' ? VG_MOON_HALO : VG_HALO, rng()) : vgPick(g.kind === 'moon' ? VG_MOON_HALO.concat(VG_RING) : VG_RING, rng());
            halo.push({ x, y, len: cell * (1.1 + rng() * 0.8), w: cell * (0.45 + rng() * 0.2), hi: rng() < 0.6, c, g });
          }
        }
      });
      steps.push(() => starryStrokeBatch(ctx, halo.map(s => {
        s.pts = starryTrace(sc, s.x, s.y, s.len, 3, (px, py) => { const dx = px - s.g.x, dy = py - s.g.y, d = Math.hypot(dx, dy) || 1; return [-dy / d, dx / d]; });
        return s;
      }), { shadow: 0.35 }));
      // 4) a distant ridge, then the hills: strokes along the land's contour
      const ridge = [];
      for (let gy = 0; gy < H; gy += cell * 0.9) {
        for (let gx = -cell; gx < W + cell; gx += cell * 1.2) {
          const x = gx + rng() * cell, y = gy + rng() * cell;
          if (y < sc.ridgeAt(x) || y > sc.horizonAt(x) + cell) continue;
          ridge.push({ x, y, len: cell * (2.2 + rng() * 1.6), w: cell * (0.55 + rng() * 0.3), hi: rng() < 0.4, c: vgPick(VG_RIDGE, rng()) });
        }
      }
      const ridgeDir = (px, py) => { const s = (sc.ridgeAt(px + 4) - sc.ridgeAt(px - 4)) / 8; const m = Math.hypot(1, s); return [1 / m, s / m]; };
      steps.push(() => {
        ctx.beginPath(); ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 8) ctx.lineTo(x, sc.ridgeAt(x));
        ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = '#2C4C80'; ctx.fill();
        starryStrokeBatch(ctx, ridge.map(s => { s.pts = starryTrace(sc, s.x, s.y, s.len, 4, ridgeDir); return s; }), { ridge: 0.35 });
        ctx.beginPath(); ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 8) ctx.lineTo(x, sc.horizonAt(x));
        ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = '#16294F'; ctx.fill();
      });
      const hills = [];
      for (let gy = 0; gy < H; gy += cell * 0.9) {
        for (let gx = -cell; gx < W + cell; gx += cell * 1.1) {
          const x = gx + rng() * cell, y = gy + rng() * cell;
          const top = sc.horizonAt(x);
          if (y < top - cell * 0.3) continue;
          const depth = (y - top) / Math.max(1, H - top);
          const crest = depth < 0.06 && rng() < 0.6;
          hills.push({ x, y, len: cell * (2.0 + rng() * 1.8), w: cell * (0.6 + rng() * 0.35), hi: rng() < 0.35,
            c: crest ? vgPick(VG_RIDGE, rng()) : depth < 0.35 ? vgPick(VG_HILL, rng()) : vgPick(VG_GROUND, rng()), depth });
        }
      }
      // contour lines bend more as they come forward
      const hillDir = (px, py) => {
        const top = sc.horizonAt(px), depth = clamp((py - top) / Math.max(1, H - top), 0, 1);
        const s = (sc.horizonAt(px + 4) - sc.horizonAt(px - 4)) / 8 * (1 - depth) + 0.35 * depth * Math.sin(px / W * 9 + py / H * 7);
        const m = Math.hypot(1, s); return [1 / m, s / m];
      };
      for (let i = 0; i < hills.length; i += 1500) { const chunk = hills.slice(i, i + 1500); steps.push(() => starryStrokeBatch(ctx, chunk.map(s => { s.pts = starryTrace(sc, s.x, s.y, s.len, 4, hillDir); return s; }), { ridge: 0.25 })); }
      // 5) the village, asleep in the valley, with a church spire and lit windows
      steps.push(() => starryVillage(ctx, sc, vgRng(sc.seed + 7)));
      // 6) the cypress
      steps.push(() => starryCypress(ctx, sc, vgRng(sc.seed + 11)));
      // 7) star cores and the crescent moon
      steps.push(() => {
        const rng = vgRng(sc.seed + 23);
        sc.glows.forEach(g => {
          if (g.kind === 'moon') return;
          const r = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, g.R * 1.15);
          r.addColorStop(0, 'rgba(255,253,240,1)'); r.addColorStop(0.45, 'rgba(252,232,140,0.95)'); r.addColorStop(1, 'rgba(246,204,67,0)');
          ctx.fillStyle = r; ctx.beginPath(); ctx.arc(g.x, g.y, g.R * 1.15, 0, Math.PI * 2); ctx.fill();
        });
        const m = sc.glows.find(g => g.kind === 'moon');
        if (m) {
          ctx.save();
          ctx.beginPath(); ctx.arc(m.x, m.y, m.R, 0, Math.PI * 2); ctx.clip();
          const disc = ctx.createRadialGradient(m.x + m.R * 0.3, m.y - m.R * 0.2, m.R * 0.1, m.x, m.y, m.R);
          disc.addColorStop(0, '#F0A83A'); disc.addColorStop(1, '#D9822A');
          ctx.fillStyle = disc; ctx.fillRect(m.x - m.R, m.y - m.R, m.R * 2, m.R * 2);
          const lit = ctx.createRadialGradient(m.x - m.R * 0.45, m.y + m.R * 0.1, m.R * 0.1, m.x - m.R * 0.2, m.y, m.R * 1.1);
          lit.addColorStop(0, '#FFF6CC'); lit.addColorStop(0.55, '#FBDD72'); lit.addColorStop(1, '#F5C04A');
          ctx.fillStyle = lit; ctx.beginPath(); ctx.arc(m.x, m.y, m.R, 0, Math.PI * 2); ctx.fill();
          const shade = ctx.createRadialGradient(m.x + m.R * 0.6, m.y - m.R * 0.25, m.R * 0.1, m.x + m.R * 0.55, m.y - m.R * 0.2, m.R * 0.85);
          shade.addColorStop(0, '#E9A038'); shade.addColorStop(1, '#D7832C');
          ctx.fillStyle = shade; ctx.beginPath(); ctx.arc(m.x + m.R * 0.58, m.y - m.R * 0.22, m.R * 0.78, 0, Math.PI * 2); ctx.fill();
          // dabs of paint on the disc
          for (let i = 0; i < 14; i++) {
            const a = rng() * Math.PI * 2, rr = rng() * m.R * 0.85;
            ctx.strokeStyle = vgPick(['#F7C24C', '#EFA33A', '#FBE08A', '#E48C2E'], rng()); ctx.lineWidth = Math.max(1, cell * 0.3); ctx.globalAlpha = 0.6;
            ctx.beginPath(); ctx.arc(m.x, m.y, rr, a, a + 0.4); ctx.stroke();
          }
          ctx.globalAlpha = 1;
          ctx.restore();
          ctx.lineCap = 'round';
          for (let i = 0; i < 9; i++) {
            const a0 = 1.7 + i * 0.16, rr = m.R * (0.82 + (i % 3) * 0.06);
            ctx.strokeStyle = i % 2 ? '#FBE08A' : '#F0A93A'; ctx.lineWidth = Math.max(1.2, cell * 0.35); ctx.globalAlpha = 0.85;
            ctx.beginPath(); ctx.arc(m.x, m.y, rr, a0, a0 + 0.5); ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
      });
      // 8) vignette, so the edges sink back behind the app
      steps.push(() => {
        const v = ctx.createRadialGradient(W / 2, H * 0.42, Math.min(W, H) * 0.25, W / 2, H * 0.45, Math.max(W, H) * 0.82);
        v.addColorStop(0, 'rgba(4,10,26,0)'); v.addColorStop(1, 'rgba(4,10,26,0.5)');
        ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
      });
      return steps;
    }

    function starryVillage(ctx, sc, rng) {
      const { W, H, cell } = sc;
      const x0 = (sc.portrait ? 0.30 : 0.38) * W, x1 = 0.985 * W;
      const base = (x) => sc.horizonAt(x) + H * (sc.portrait ? 0.075 : 0.09);
      const houses = [];
      for (let x = x0; x < x1;) {
        const w = W * (sc.portrait ? 0.05 : 0.022) * (0.75 + rng() * 0.7);
        const h = H * (sc.portrait ? 0.018 : 0.026) * (0.7 + rng() * 0.8);
        houses.push({ x, w, h, y: base(x + w / 2) + rng() * H * 0.03, roof: rng() < 0.6 ? 'gable' : 'slope' });
        x += w * (0.55 + rng() * 0.7);
      }
      houses.sort((a, b) => a.y - b.y);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      const churchX = (sc.portrait ? 0.62 : 0.6) * W;
      const drawHouse = (hs) => {
        const { x, w, h, y } = hs, top = y - h, rh = h * 0.55;
        ctx.beginPath();
        ctx.moveTo(x, y); ctx.lineTo(x, top);
        if (hs.roof === 'gable') { ctx.lineTo(x + w / 2, top - rh); ctx.lineTo(x + w, top); }
        else { ctx.lineTo(x + w, top - rh * 0.6); ctx.lineTo(x + w, top); }
        ctx.lineTo(x + w, y); ctx.closePath();
        const wall = vgPick(['#2F4470', '#3B4F7A', '#34496F', '#425883', '#293D66'], rng());
        ctx.fillStyle = wall; ctx.fill();
        ctx.save(); ctx.clip();
        for (let i = 0; i < 7; i++) {   // brush marks on the wall
          const bx = x + rng() * w, by = top - rh + rng() * (h + rh);
          ctx.strokeStyle = vgShade(wall, rng() < 0.5 ? 0.18 : -0.25); ctx.lineWidth = Math.max(1, cell * 0.35);
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + (rng() - 0.5) * cell * 0.6, by + cell * (0.8 + rng())); ctx.stroke();
        }
        ctx.restore();
        ctx.strokeStyle = '#0C1630'; ctx.lineWidth = Math.max(1, cell * 0.22);
        ctx.stroke();
        ctx.save(); ctx.translate((rng() - 0.5) * 1.2, (rng() - 0.5) * 1.2); ctx.globalAlpha = 0.5; ctx.stroke(); ctx.restore();
        // roof strokes
        ctx.strokeStyle = vgPick(['#1C2B52', '#22345E', '#2A2A4A'], rng()); ctx.lineWidth = Math.max(1, cell * 0.3);
        ctx.beginPath(); ctx.moveTo(x + 1, top - 1); ctx.lineTo(hs.roof === 'gable' ? x + w / 2 : x + w - 1, top - (hs.roof === 'gable' ? rh : rh * 0.6) + 1); ctx.stroke();
        // lit windows
        const nWin = rng() < 0.75 ? 1 + Math.floor(rng() * 2) : 0;
        for (let i = 0; i < nWin; i++) {
          const ww = Math.max(2, w * 0.16), wx = x + w * (0.2 + 0.45 * i) + rng() * w * 0.1, wy = top + h * (0.3 + rng() * 0.25);
          ctx.save(); ctx.shadowColor = 'rgba(250,210,90,0.8)'; ctx.shadowBlur = cell * 0.9;
          ctx.fillStyle = vgPick(['#F7D35C', '#F4C34A', '#FBE48C'], rng()); ctx.fillRect(wx, wy, ww, ww * 1.1); ctx.restore();
        }
      };
      houses.filter(hs => hs.x + hs.w < churchX - W * 0.01 || hs.x > churchX + W * 0.03).forEach(drawHouse);
      // church: nave + tall spire
      const cy = base(churchX) + H * 0.012, cw = W * (sc.portrait ? 0.06 : 0.03), ch = H * 0.04;
      ctx.fillStyle = '#26365F'; ctx.strokeStyle = '#0B1430'; ctx.lineWidth = Math.max(1, cell * 0.2);
      ctx.beginPath(); ctx.rect(churchX, cy - ch, cw, ch); ctx.fill(); ctx.stroke();
      const sx = churchX + cw * 0.3, sw = cw * 0.4, sh = H * (sc.portrait ? 0.09 : 0.13);
      ctx.beginPath(); ctx.moveTo(sx, cy - ch); ctx.lineTo(sx + sw / 2, cy - ch - sh); ctx.lineTo(sx + sw, cy - ch); ctx.closePath();
      ctx.fillStyle = '#1D2B52'; ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#3E5A8C'; ctx.lineWidth = Math.max(1, cell * 0.22);
      ctx.beginPath(); ctx.moveTo(sx + sw * 0.5, cy - ch - sh * 0.95); ctx.lineTo(sx + sw * 0.35, cy - ch - sh * 0.1); ctx.stroke();
      // a few trees between the houses
      for (let i = 0; i < (sc.portrait ? 4 : 8); i++) {
        const tx = x0 + rng() * (x1 - x0), ty = base(tx) + H * 0.035, tr = cell * (1.2 + rng());
        ctx.fillStyle = vgPick(['#1C3324', '#22402C', '#1A2E3A'], rng()); ctx.beginPath(); ctx.ellipse(tx, ty - tr, tr * 0.8, tr * 1.3, 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    function starryCypress(ctx, sc, rng) {
      const { H, cell } = sc, c = sc.cyp;
      // silhouette first
      ctx.beginPath();
      for (let y = c.top; y <= H; y += 6) ctx.lineTo(c.centerAt(y) - c.halfWidthAt(y), y);
      for (let y = H; y >= c.top; y -= 6) ctx.lineTo(c.centerAt(y) + c.halfWidthAt(y), y);
      ctx.closePath();
      ctx.fillStyle = '#0F1C15'; ctx.fill();
      // upward, wavering strokes inside the flame
      const strokes = [];
      const n = Math.round(((H - c.top) * c.hw * 1.4) / (cell * cell * 0.55));
      for (let i = 0; i < n; i++) {
        const y = c.top + rng() * (H - c.top);
        const hw = c.halfWidthAt(y), cx = c.centerAt(y);
        const x = cx + (rng() * 2 - 1) * hw * 0.95;
        strokes.push({ x, y, len: cell * (2.8 + rng() * 3.2), w: cell * (0.55 + rng() * 0.45), hi: rng() < 0.3, c: rng() < 0.07 ? vgPick(VG_CYPRESS_LIGHT, rng()) : vgPick(VG_CYPRESS, rng()), ph: rng() * 6 });
      }
      starryStrokeBatch(ctx, strokes.map(s => {
        s.pts = starryTrace(sc, s.x, s.y, s.len, 4, (px, py) => {
          const t = (py - c.top) / (H - c.top);
          const lean = (px - c.centerAt(py)) / Math.max(1, c.halfWidthAt(py));
          const dx = 0.6 * Math.sin(t * 14 + s.ph + px * 0.02) - lean * 0.3, dy = -1;
          const m = Math.hypot(dx, dy); return [dx / m, dy / m];
        });
        return s;
      }), { shadow: 0.6, ridge: 0.14 });
      // flame tongues licking out of the edges, and a curl at the tip
      ctx.lineCap = 'round';
      for (let side = -1; side <= 1; side += 2) {
        for (let y = c.top + cell * 2; y < H; y += cell * (1.3 + rng())) {
          const hw = c.halfWidthAt(y), x = c.centerAt(y) + side * hw * 0.9;
          const reach = cell * (1.2 + rng() * 1.6) * Math.min(1, hw / (cell * 2));
          ctx.strokeStyle = vgPick(['#14261A', '#1E3524', '#0E1912', '#2A3F27', '#172433'], rng());
          ctx.lineWidth = cell * (0.45 + rng() * 0.35);
          ctx.beginPath(); ctx.moveTo(x, y + cell);
          ctx.bezierCurveTo(x + side * reach, y, x + side * reach * 0.2, y - cell * 2.2, x + side * reach * 0.9, y - cell * 3.4);
          ctx.stroke();
        }
      }
      ctx.strokeStyle = '#101D15'; ctx.lineWidth = cell * 0.6;
      ctx.beginPath(); ctx.moveTo(c.centerAt(c.top + cell * 3), c.top + cell * 3);
      ctx.bezierCurveTo(c.centerAt(c.top) + cell, c.top + cell, c.centerAt(c.top) - cell * 0.5, c.top - cell * 1.5, c.centerAt(c.top) + cell * 0.8, c.top - cell * 2.6);
      ctx.stroke();
    }

    // ---------------------------------------------------------------- twinkling: soft glows and slowly turning halos
    function startGlow() {
      cancelAnimationFrame(vg.raf); vg.raf = 0;
      if (!vg.glow || !vg.painted) return;
      const animate = vg.motion && !reducedMotion() && !document.hidden;
      if (!animate) { drawGlow(0); return; }
      const loop = (ts) => {
        if (!vg.glow) return;
        if (ts - vg.last > 45) { vg.last = ts; drawGlow(ts / 1000); }
        vg.raf = requestAnimationFrame(loop);
      };
      vg.raf = requestAnimationFrame(loop);
    }
    function drawGlow(t) {
      const c = vg.glow;
      if (!c) return;
      const ctx = c.getContext('2d');
      ctx.setTransform(vg.dpr || 1, 0, 0, vg.dpr || 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      vg.glows.forEach((g, i) => {
        const ph = i * 1.7 + t * (0.7 + (i % 4) * 0.18);
        const a = (g.kind === 'moon' ? 0.14 : 0.2) * (0.55 + 0.45 * Math.sin(ph));
        const r = g.R * (2.3 + 0.25 * Math.sin(ph * 0.6));
        const grad = ctx.createRadialGradient(g.x, g.y, g.R * 0.3, g.x, g.y, r);
        grad.addColorStop(0, `rgba(255,246,205,${a.toFixed(3)})`); grad.addColorStop(0.55, `rgba(247,210,90,${(a * 0.45).toFixed(3)})`); grad.addColorStop(1, 'rgba(247,210,90,0)');
        ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(g.x, g.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.save();
        ctx.setLineDash([g.R * 0.55, g.R * 0.95]);
        ctx.lineDashOffset = -t * g.R * 0.5 * (i % 2 ? 1 : -1);
        ctx.lineWidth = Math.max(1.2, g.R * 0.16); ctx.lineCap = 'round';
        ctx.strokeStyle = `rgba(255,236,170,${(0.12 + 0.08 * Math.sin(ph + 1)).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(g.x, g.y, g.R * 1.75, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      });
    }
