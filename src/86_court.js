    // =========================================================================
    // COURTSIDE — the default look since v3.0: the arena with the house lights
    // down and the floor lit. The floor is painted on canvases — a strip of
    // glossy maple behind the header (the brand sits at center court, the page
    // below is the out-of-bounds paint) and the half-court the brain's ideas are
    // charted on. Purely visual: nothing about the data or the model changes.
    // =========================================================================
    const CT = { floor: null, ro: null, key: '', timer: null, lit: false };
    const CT_MAPLE = ['#E1B679', '#D9AA69', '#E7C089', '#D4A25E', '#DDAF70', '#EBC690', '#D09C58', '#E4BA80'];
    const CT_PAINT = '#16284A', CT_LINE = 'rgba(250,245,236,0.94)', CT_RIM = '#F26A2E';

    // Maple boards. Boards run along x unless vertical (then they run toward the basket).
    function ctWood(ctx, W, H, { vertical = false, board = 8, seed = 11 } = {}) {
      const r = vgRng(seed);
      ctx.save();
      if (vertical) { ctx.translate(W, 0); ctx.rotate(Math.PI / 2); [W, H] = [H, W]; }
      ctx.fillStyle = '#DBAD6C'; ctx.fillRect(0, 0, W, H);
      for (let y = 0; y < H; y += board) {
        let x = -r() * 200;
        while (x < W) {
          const len = 80 + r() * 260;
          ctx.globalAlpha = 1;
          ctx.fillStyle = CT_MAPLE[Math.floor(r() * CT_MAPLE.length)];
          ctx.fillRect(x, y, len, board);
          // grain: thin, slightly wavy streaks along the board
          const streaks = 2 + Math.floor(r() * 4);
          for (let s = 0; s < streaks; s++) {
            const gy = y + 1 + r() * (board - 2), amp = 0.25 + r() * 0.8;
            ctx.globalAlpha = 0.05 + r() * 0.1;
            ctx.strokeStyle = r() < 0.72 ? '#9A672F' : '#F6DAA8';
            ctx.lineWidth = 0.45 + r() * 0.8;
            ctx.beginPath(); ctx.moveTo(x, gy);
            const segs = 3, step = len / segs;
            for (let k = 1; k <= segs; k++) ctx.quadraticCurveTo(x + step * (k - 0.5), gy + (r() - 0.5) * 2 * amp, x + step * k, gy + (r() - 0.5) * amp);
            ctx.stroke();
          }
          ctx.globalAlpha = 0.2; ctx.fillStyle = '#6A431E'; ctx.fillRect(x, y, 0.8, board);   // end joint
          x += len;
        }
        ctx.globalAlpha = 0.15; ctx.fillStyle = '#5B3918'; ctx.fillRect(0, y, W, 0.7);     // seam between boards
      }
      ctx.restore();
    }
    // The light rig reflecting in the finish: soft elongated highlights (screen) over an edge falloff.
    function ctGloss(ctx, W, H, spots, fall) {
      ctx.save();
      if (fall) {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        fall.forEach(([at, a]) => g.addColorStop(at, `rgba(58,32,10,${a})`));
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
      ctx.globalCompositeOperation = 'screen';
      spots.forEach(([x, y, rx, ry, a]) => {
        ctx.save(); ctx.translate(x, y); ctx.scale(rx, ry);
        const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        rg.addColorStop(0, `rgba(255,247,230,${a})`); rg.addColorStop(0.55, `rgba(255,247,230,${a * 0.35})`); rg.addColorStop(1, 'rgba(255,247,230,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      });
      ctx.restore();
    }

    // ---------------------------------------------------------------- the header floor
    function ensureCourtFloor() {
      const hd = document.querySelector('header');
      if (!hd) return;
      if (!CT.floor) {
        CT.floor = document.createElement('canvas'); CT.floor.id = 'ct-floor';
        CT.floor.setAttribute('aria-hidden', 'true'); CT.floor.setAttribute('role', 'presentation');
        hd.prepend(CT.floor);
        if ('ResizeObserver' in window) { CT.ro = new ResizeObserver(() => { clearTimeout(CT.timer); CT.timer = setTimeout(() => paintCourtFloor(false), 120); }); CT.ro.observe(hd); }
        else window.addEventListener('resize', () => { clearTimeout(CT.timer); CT.timer = setTimeout(() => paintCourtFloor(false), 160); }, { passive: true });
      }
      paintCourtFloor(true);
    }
    function teardownCourtFloor() {
      if (CT.ro) { CT.ro.disconnect(); CT.ro = null; }
      if (CT.floor) { CT.floor.remove(); CT.floor = null; }
      CT.key = ''; CT.lit = false;
    }
    function paintCourtFloor(force) {
      const c = CT.floor; if (!c) return;
      const hd = c.parentElement, W = hd.clientWidth, H = hd.clientHeight;
      if (!W || !H) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const logo = document.getElementById('brand-logo');
      let cx = 38, cy = H / 2;
      if (logo) { const a = logo.getBoundingClientRect(), b = hd.getBoundingClientRect(); cx = a.left - b.left + a.width / 2; cy = a.top - b.top + a.height / 2; }
      const key = `${W}x${H}@${dpr}|${Math.round(cx)},${Math.round(cy)}`;
      if (!force && key === CT.key) return;
      CT.key = key;
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      c.style.width = `${W}px`; c.style.height = `${H}px`;
      const ctx = c.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctWood(ctx, W, H, { board: 9, seed: 23 });
      ctGloss(ctx, W, H, [[W * 0.2, H * 0.38, W * 0.17, H * 1.05, 0.2], [W * 0.54, H * 0.3, W * 0.22, H * 1.2, 0.3], [W * 0.88, H * 0.42, W * 0.15, H, 0.17]],
        [[0, 0.22], [0.42, 0], [1, 0.3]]);
      // paint: the brand sits at center court; the bottom edge is the sideline
      const R = Math.min(64, Math.max(40, H * 0.92));
      ctx.strokeStyle = CT_LINE; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, H); ctx.stroke();
      ctx.fillStyle = CT_LINE; ctx.fillRect(0, H - 3, W, 3);
      if (!CT.lit) {   // the one orchestrated moment: the house lights come up on the floor, once
        CT.lit = true;
        if (vg.motion && !reducedMotion()) { c.classList.add('ct-dim'); requestAnimationFrame(() => requestAnimationFrame(() => c.classList.remove('ct-dim'))); }
      }
    }

    // ---------------------------------------------------------------- the half-court (brain shot chart)
    // Court feet: x −25…25 across, y 0 (baseline) … 47 (half-court line); the basket is at (0, 5.25).
    const CT_COURT_W = 50, CT_COURT_D = 47, CT_BASKET = 5.25;
    function ctCourtGeom(Wc) {
      const pad = Math.max(10, Math.round(Wc * 0.035));
      const s = (Wc - 2 * pad) / CT_COURT_W;
      return { pad, s, W: Wc, H: Math.round(CT_COURT_D * s + 2 * pad), X: (x) => pad + (x + 25) * s, Y: (y) => pad + y * s };
    }
    // Base layer (wood, paint, lines, zone decals), cached per size.
    const ctCourtCache = { key: '', canvas: null };
    // Apple look (v3.6): a flat diagram in system colors instead of painted wood.
    function ctApplePal() {
      const d = document.documentElement;
      if (d.dataset.theme !== 'apple') return null;
      return d.dataset.appearance === 'dark'
        ? { mode: 'dark', floor: '#2C2C2E', paint: 'rgba(10,132,255,0.16)', line: '#636366', label: '#AEAEB2', labelPaint: '#D1D1D6', rim: '#FF9F0A', font: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif' }
        : { mode: 'light', floor: '#F2F2F7', paint: 'rgba(0,122,255,0.10)', line: '#C7C7CC', label: '#6E6E73', labelPaint: '#3A3A3C', rim: '#FF9500', font: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif' };
    }
    function ctCourtBase(g, dpr, zones) {
      const ap = ctApplePal();
      const key = `${g.W}x${g.H}@${dpr}|${zones.map(z => z.label).join(',')}|${ap ? ap.mode : 'wood'}`;
      if (ctCourtCache.key === key) return ctCourtCache.canvas;
      const c = document.createElement('canvas');
      c.width = Math.round(g.W * dpr); c.height = Math.round(g.H * dpr);
      const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const { X, Y, s } = g;
      if (ap) {
        ctx.fillStyle = ap.floor; ctx.fillRect(0, 0, g.W, g.H);
        ctx.fillStyle = ap.paint; ctx.fillRect(X(-8), Y(0), 16 * s, 19 * s);
      } else {
        ctWood(ctx, g.W, g.H, { vertical: true, board: Math.max(6, s * 0.62), seed: 5 });
        // the key in team paint
        ctx.fillStyle = CT_PAINT; ctx.globalAlpha = 0.93;
        ctx.fillRect(X(-8), Y(0), 16 * s, 19 * s);
        ctx.globalAlpha = 1;
        ctGloss(ctx, g.W, g.H, [[X(0), Y(9), 15 * s, 12 * s, 0.34], [X(-15), Y(30), 12 * s, 16 * s, 0.16], [X(16), Y(34), 12 * s, 14 * s, 0.14]],
          [[0, 0.12], [0.5, 0], [1, 0.26]]);
      }
      // zone decals (painted, under the lines)
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = ap ? `500 ${Math.max(11, Math.round(s * 1.05))}px ${ap.font}` : `${Math.max(11, Math.round(s * 1.25))}px Anton, 'Fira Sans', sans-serif`;
      zones.forEach(z => {
        const inPaint = Math.abs(z.label[0]) <= 7.5 && z.label[1] <= 18.5;
        ctx.fillStyle = ap ? (inPaint ? ap.labelPaint : ap.label) : inPaint ? 'rgba(250,245,236,0.5)' : 'rgba(22,40,74,0.55)';
        ctx.fillText(z.name, X(z.label[0]), Y(z.label[1]));
      });
      // lines
      const lw = ap ? Math.max(1.2, s * 0.11) : Math.max(1.6, s * 0.17);
      ctx.strokeStyle = ap ? ap.line : CT_LINE; ctx.lineWidth = lw; ctx.lineJoin = 'round';
      const arc = (x, y, r, a0, a1, dash) => { ctx.setLineDash(dash || []); ctx.beginPath(); ctx.arc(X(x), Y(y), r * s, a0, a1); ctx.stroke(); ctx.setLineDash([]); };
      const line = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(X(x0), Y(y0)); ctx.lineTo(X(x1), Y(y1)); ctx.stroke(); };
      ctx.strokeRect(X(-25), Y(0), 50 * s, 47 * s);                    // baseline, sidelines, half-court line
      ctx.strokeRect(X(-8), Y(0), 16 * s, 19 * s);                     // the key
      line(-6, 0, -6, 19); line(6, 0, 6, 19);                          // inner lane lines
      arc(0, 19, 6, 0, Math.PI);                                       // free-throw circle (outside half)
      arc(0, 19, 6, Math.PI, Math.PI * 2, [s * 1.1, s * 0.9]);         // … and the dashed half inside the lane
      arc(0, CT_BASKET, 4, 0, Math.PI);                                // restricted area
      const cornerY = CT_BASKET + Math.sqrt(23.75 ** 2 - 22 ** 2), a3 = Math.acos(22 / 23.75);
      line(-22, 0, -22, cornerY); line(22, 0, 22, cornerY);            // corner threes
      arc(0, CT_BASKET, 23.75, a3, Math.PI - a3);                      // the arc
      [7, 8, 11, 14].forEach(y => { line(-8.7, y, -8, y); line(8, y, 8.7, y); });   // lane hash marks
      arc(0, 47, 6, Math.PI, Math.PI * 2); arc(0, 47, 2, Math.PI, Math.PI * 2);     // center circle
      ctx.lineWidth = lw * 1.8; line(-3, 4, 3, 4);                     // backboard
      ctx.strokeStyle = ap ? ap.rim : CT_RIM; ctx.lineWidth = lw * 1.3; arc(0, CT_BASKET, 0.75, 0, Math.PI * 2);
      ctCourtCache.key = key; ctCourtCache.canvas = c;
      return c;
    }
    // Draws the court and the shots into a visible canvas; returns the shots with pixel positions (for hit-testing).
    function drawCourtChart(canvas, shots, zones, { pulseId = '', pulse = 0 } = {}) {
      const Wc = Math.max(260, Math.round(canvas.parentElement?.clientWidth || canvas.clientWidth || 520));
      const g = ctCourtGeom(Wc), dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(g.W * dpr) || canvas.height !== Math.round(g.H * dpr)) {
        canvas.width = Math.round(g.W * dpr); canvas.height = Math.round(g.H * dpr);
      }
      canvas.style.width = `${g.W}px`; canvas.style.height = `${g.H}px`;
      const ctx = canvas.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(ctCourtBase(g, dpr, zones), 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const placed = shots.map(sh => ({ ...sh, px: g.X(sh.x), py: g.Y(sh.y) }));
      const order = { retired: 0, test: 1, live: 2 };
      // marker colors: the painted court's, or Apple's system colors for the flat diagram
      const ap = ctApplePal(), dk = ap && ap.mode === 'dark';
      const M = ap
        ? { miss: dk ? '#FF453A' : '#FF3B30', ring: dk ? 'rgba(235,235,245,0.22)' : 'rgba(60,60,67,0.2)', test: dk ? '#0A84FF' : '#007AFF', live: dk ? '#30D158' : '#34C759', edge: ap.floor, pulse: dk ? '255,159,10' : '255,149,0' }
        : { miss: 'rgba(178,40,52,0.88)', ring: 'rgba(22,40,74,0.3)', test: CT_PAINT, live: '#1F8F57', edge: CT_LINE, pulse: '242,106,46' };
      placed.slice().sort((a, b) => order[a.stage] - order[b.stage]).forEach(sh => {
        const { px, py } = sh;
        if (sh.stage === 'retired') {
          const r = Math.max(3.6, g.s * 0.42);
          ctx.strokeStyle = M.miss; ctx.lineWidth = 2.3; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(px - r, py - r); ctx.lineTo(px + r, py + r); ctx.moveTo(px + r, py - r); ctx.lineTo(px - r, py + r); ctx.stroke();
        } else if (sh.stage === 'test') {
          const r = Math.max(5, g.s * 0.55);
          ctx.lineWidth = 2.4; ctx.strokeStyle = M.ring;
          ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = M.test; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(px, py, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.04, Math.min(1, sh.progress || 0))); ctx.stroke();
          ctx.fillStyle = M.test; ctx.beginPath(); ctx.arc(px, py, 1.7, 0, Math.PI * 2); ctx.fill();
        } else {
          const r = Math.max(5, g.s * (0.5 + Math.min(1, Math.abs(sh.eff || 0) / 0.04) * 0.45));
          sh.r = r;
          ctx.lineWidth = 2;
          if (sh.on) {
            ctx.fillStyle = M.live; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = M.edge; ctx.stroke();
          } else {
            ctx.setLineDash([3, 2.5]); ctx.strokeStyle = M.live; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
          }
        }
        if (pulseId && sh.id === pulseId && pulse > 0 && pulse < 1) {
          ctx.strokeStyle = `rgba(${M.pulse},${(1 - pulse) * 0.9})`; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(px, py, 6 + pulse * 26, 0, Math.PI * 2); ctx.stroke();
        }
      });
      return { geom: g, placed };
    }
