    // =========================================================================
    // GRIDIRON — the default look since v2.0: a night game under the lights.
    // The turf is painted on canvases — a strip at midfield behind the header
    // (the brand sits on the 50, the bottom edge is the sideline) and the full
    // field the brain's ideas are charted on as drives. Purely visual: nothing
    // about the data or the model changes.
    // =========================================================================
    const GI = { strip: null, ro: null, key: '', timer: null, lit: false };
    const GI_TURF = ['#2F7036', '#357A3C'];            // mowed stripes: dark, light
    const GI_ENDZONE = '#245C2D', GI_APRON = '#1E4A26';
    const GI_CHALK = 'rgba(247,248,242,0.93)', GI_PYLON = '#FF7A1A', GI_FLAG = '#E5484D', GI_BALL = '#7B4A24', GI_NAVY = '#0E1A2A';

    // Grass: short blades leaning a little, lighter and darker than the stripe under them.
    function giGrass(ctx, x0, y0, W, H, seed, density = 0.55) {
      const r = vgRng(seed), n = Math.round(W * H * density / 40);
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const x = x0 + r() * W, y = y0 + r() * H, len = 1.6 + r() * 3.2, lean = (r() - 0.5) * 1.6;
        ctx.globalAlpha = 0.05 + r() * 0.09;
        ctx.strokeStyle = r() < 0.55 ? '#1C4A22' : '#6FAF62';
        ctx.lineWidth = 0.5 + r() * 0.6;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + lean, y - len); ctx.stroke();
      }
      ctx.restore();
    }
    // The light rig: soft pools of light (screen) over a falloff toward the edges.
    function giLights(ctx, W, H, spots, fall) {
      ctx.save();
      if (fall) {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        fall.forEach(([at, a]) => g.addColorStop(at, `rgba(4,14,8,${a})`));
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
      ctx.globalCompositeOperation = 'screen';
      spots.forEach(([x, y, rx, ry, a]) => {
        ctx.save(); ctx.translate(x, y); ctx.scale(rx, ry);
        const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        rg.addColorStop(0, `rgba(236,255,226,${a})`); rg.addColorStop(0.55, `rgba(236,255,226,${a * 0.35})`); rg.addColorStop(1, 'rgba(236,255,226,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      });
      ctx.restore();
    }
    // A chalk line with a little paint texture.
    function giChalk(ctx, x0, y0, x1, y1, w, seed, alpha = 0.92) {
      ctx.save();
      ctx.strokeStyle = `rgba(247,248,242,${alpha})`; ctx.lineWidth = w; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      const r = vgRng(seed), len = Math.hypot(x1 - x0, y1 - y0), n = Math.round(len / 9);
      ctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < n; i++) {
        const t = r(), x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
        ctx.globalAlpha = 0.12 + r() * 0.18; ctx.fillStyle = '#000';
        ctx.fillRect(x - w / 2, y - 0.4, w, 0.4 + r() * 1.4);
      }
      ctx.restore();
    }

    // ---------------------------------------------------------------- the header strip
    function ensureFieldStrip() {
      const hd = document.querySelector('header');
      if (!hd) return;
      if (!GI.strip) {
        GI.strip = document.createElement('canvas'); GI.strip.id = 'gi-field';
        GI.strip.setAttribute('aria-hidden', 'true'); GI.strip.setAttribute('role', 'presentation');
        hd.prepend(GI.strip);
        if ('ResizeObserver' in window) { GI.ro = new ResizeObserver(() => { clearTimeout(GI.timer); GI.timer = setTimeout(() => paintFieldStrip(false), 120); }); GI.ro.observe(hd); }
        else window.addEventListener('resize', () => { clearTimeout(GI.timer); GI.timer = setTimeout(() => paintFieldStrip(false), 160); }, { passive: true });
      }
      paintFieldStrip(true);
    }
    function teardownFieldStrip() {
      if (GI.ro) { GI.ro.disconnect(); GI.ro = null; }
      if (GI.strip) { GI.strip.remove(); GI.strip = null; }
      GI.key = ''; GI.lit = false;
    }
    function paintFieldStrip(force) {
      const c = GI.strip; if (!c) return;
      const hd = c.parentElement, W = hd.clientWidth, H = hd.clientHeight;
      if (!W || !H) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const logo = document.getElementById('brand-logo');
      let cx = 38;
      if (logo) { const a = logo.getBoundingClientRect(), b = hd.getBoundingClientRect(); cx = a.left - b.left + a.width / 2; }
      const key = `${W}x${H}@${dpr}|${Math.round(cx)}`;
      if (!force && key === GI.key) return;
      GI.key = key;
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      c.style.width = `${W}px`; c.style.height = `${H}px`;
      const ctx = c.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // the 50 runs through the brand; a yard is ~13 px, so stripes and lines are every 5 yards (~65 px)
      const yd = 13, band = 5 * yd;
      const first = Math.floor(-cx / band) - 1, last = Math.ceil((W - cx) / band) + 1;
      for (let k = first; k <= last; k++) {
        ctx.fillStyle = GI_TURF[((k % 2) + 2) % 2];
        ctx.fillRect(cx + k * band, 0, band, H);
      }
      giGrass(ctx, 0, 0, W, H, 41, 0.75);
      giLights(ctx, W, H, [[W * 0.18, H * 0.2, W * 0.2, H * 1.1, 0.12], [cx + W * 0.32, H * 0.1, W * 0.26, H * 1.3, 0.16], [W * 0.92, H * 0.3, W * 0.16, H, 0.1]],
        [[0, 0.32], [0.45, 0.04], [1, 0.22]]);
      for (let k = first; k <= last + 1; k++) {
        const x = cx + k * band;
        if (x < -4 || x > W + 4) continue;
        giChalk(ctx, x, 0, x, H - 4, k === 0 ? 2.6 : 2, 300 + k);
      }
      // the sideline and its one-yard marks
      ctx.fillStyle = GI_CHALK; ctx.fillRect(0, H - 4, W, 4);
      for (let x = cx - Math.ceil(cx / yd) * yd; x < W; x += yd) {
        if (Math.abs(((x - cx) / yd) % 5) < 0.01) continue;
        ctx.fillStyle = 'rgba(247,248,242,0.8)'; ctx.fillRect(Math.round(x) - 0.6, H - 10, 1.3, 6);
      }
      if (!GI.lit) {   // the one orchestrated moment: the stadium lights come up on the field, once
        GI.lit = true;
        if (vg.motion && !reducedMotion()) { c.classList.add('gi-dim'); requestAnimationFrame(() => requestAnimationFrame(() => c.classList.remove('gi-dim'))); }
      }
    }

    // ---------------------------------------------------------------- the full field (brain drive chart)
    // Field yards: x 0…120 (end zones 0-10 and 110-120), lanes stacked across the field's width.
    function giFieldGeom(Wc, lanes) {
      const pad = Math.max(8, Math.round(Wc * 0.018));
      const sx = (Wc - 2 * pad) / 120;
      const fh = Math.round(Math.max(53.33 * sx, lanes * 34));
      return { pad, sx, W: Wc, H: fh + 2 * pad, fh, X: (yd) => pad + yd * sx, laneH: fh / lanes, top: pad };
    }
    const giFieldCache = { key: '', canvas: null };
    // v2.3 Apple look: the same field drawn flat in system colors (light and dark), no turf or lights.
    const AP_FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif';
    function giApplePal() {
      const d = document.documentElement;
      if (d.dataset.theme !== 'apple') return null;
      return d.dataset.appearance === 'dark'
        ? { mode: 'dark', apron: '#1C1C1E', turf: ['#2C2C2E', '#303032'], endzone: 'rgba(48,209,88,0.16)', line: '#48484A', line5: '#38383A', sep: 'rgba(84,84,88,0.5)', goal: '#7C7C80', num: '#8E8E93', lane: '#AEAEB2', ez: '#30D158', drive: 'rgba(235,235,245,0.5)', td: 'rgba(235,235,245,0.85)', live: '#FF9F0A', plus: '#FFFFFF', edge: '#2C2C2E', miss: '#FF453A', ball: '#AC8E68', ballEdge: 'rgba(0,0,0,0.5)', pulse: '255,159,10' }
        : { mode: 'light', apron: '#FFFFFF', turf: ['#F2F2F7', '#EDEDF2'], endzone: 'rgba(52,199,89,0.14)', line: '#D1D1D6', line5: '#E5E5EA', sep: 'rgba(60,60,67,0.1)', goal: '#AEAEB2', num: '#8E8E93', lane: '#6E6E73', ez: '#248A3D', drive: 'rgba(60,60,67,0.45)', td: 'rgba(60,60,67,0.8)', live: '#FF9500', plus: '#FFFFFF', edge: '#F2F2F7', miss: '#FF3B30', ball: '#A2845E', ballEdge: 'rgba(60,60,67,0.55)', pulse: '255,149,0' };
    }
    function giFieldBaseApple(c, ctx, g, lanes, ap) {
      const { X, sx, pad, fh } = g, T = pad, B = pad + fh;
      ctx.fillStyle = ap.apron; ctx.fillRect(0, 0, g.W, g.H);
      for (let k = 0; k < 20; k++) { ctx.fillStyle = ap.turf[k % 2]; ctx.fillRect(X(10 + 5 * k), T, 5 * sx, fh); }
      ctx.fillStyle = ap.turf[0]; ctx.fillRect(X(0), T, 10 * sx, fh); ctx.fillRect(X(110), T, 10 * sx, fh);
      ctx.fillStyle = ap.endzone; ctx.fillRect(X(0), T, 10 * sx, fh); ctx.fillRect(X(110), T, 10 * sx, fh);
      for (let yd = 10; yd <= 110; yd += 5) {
        const goal = yd === 10 || yd === 110;
        ctx.fillStyle = goal ? ap.goal : yd % 10 ? ap.line5 : ap.line;
        const w = goal ? 2 : 1;
        ctx.fillRect(X(yd) - w / 2, T, w, fh);
      }
      if (sx >= 3.2) {
        ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        ctx.font = `600 ${Math.round(Math.min(13, sx * 2))}px ${AP_FONT}`;
        ctx.fillStyle = ap.num;
        [10, 20, 30, 40, 50, 40, 30, 20, 10].forEach((n, i) => ctx.fillText(String(n), X(20 + 10 * i), B - 5));
      }
      ctx.textBaseline = 'top'; ctx.textAlign = 'left';
      ctx.font = `600 ${g.W < 480 ? 10 : 11}px ${AP_FONT}`;
      lanes.forEach((l, i) => {
        const y = T + i * g.laneH;
        if (i > 0) { ctx.fillStyle = ap.sep; ctx.fillRect(X(10), y - 0.5, 100 * sx, 1); }
        ctx.fillStyle = ap.lane; ctx.fillText(l.name, X(10) + 6, y + 4);
      });
      const ezFont = Math.round(Math.min(10 * sx * 0.5, fh * 0.1));
      ctx.font = `700 ${ezFont}px ${AP_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = ap.ez;
      ctx.save(); ctx.translate(X(5), T + fh / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('Brain', 0, 0); ctx.restore();
      ctx.save(); ctx.translate(X(115), T + fh / 2); ctx.rotate(Math.PI / 2); ctx.fillText('Live', 0, 0); ctx.restore();
      ctx.strokeStyle = ap.goal; ctx.lineWidth = 1; ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(X(0) + 0.5, T + 0.5, 120 * sx - 1, fh - 1, 6) : ctx.rect(X(0) + 0.5, T + 0.5, 120 * sx - 1, fh - 1);
      ctx.stroke();
      return c;
    }
    function giFieldBase(g, dpr, lanes) {
      const ap = giApplePal();
      const key = `${g.W}x${g.H}@${dpr}|${lanes.map(l => l.name).join(',')}|${ap ? ap.mode : 'turf'}`;
      if (giFieldCache.key === key) return giFieldCache.canvas;
      const c = document.createElement('canvas');
      c.width = Math.round(g.W * dpr); c.height = Math.round(g.H * dpr);
      const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (ap) { giFieldBaseApple(c, ctx, g, lanes, ap); giFieldCache.key = key; giFieldCache.canvas = c; return c; }
      const { X, sx, pad, fh } = g, T = pad, B = pad + fh;
      ctx.fillStyle = GI_APRON; ctx.fillRect(0, 0, g.W, g.H);
      for (let k = 0; k < 20; k++) { ctx.fillStyle = GI_TURF[k % 2]; ctx.fillRect(X(10 + 5 * k), T, 5 * sx, fh); }
      ctx.fillStyle = GI_ENDZONE; ctx.fillRect(X(0), T, 10 * sx, fh); ctx.fillRect(X(110), T, 10 * sx, fh);
      giGrass(ctx, X(0), T, 120 * sx, fh, 7, 0.9);
      giLights(ctx, g.W, g.H, [[X(32), T + fh * 0.25, 30 * sx, fh * 0.6, 0.12], [X(78), T + fh * 0.3, 34 * sx, fh * 0.7, 0.15], [X(60), T + fh * 0.95, 50 * sx, fh * 0.3, 0.06]],
        [[0, 0.16], [0.5, 0], [1, 0.2]]);
      // yard lines (goal lines heavier), numbers on desktop sizes
      for (let yd = 10; yd <= 110; yd += 5) giChalk(ctx, X(yd), T, X(yd), B, yd === 10 || yd === 110 ? 3 : yd === 60 ? 2.4 : 1.7, 500 + yd, yd % 10 ? 0.75 : 0.9);
      if (sx >= 3.2) {
        ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        ctx.font = `${Math.round(Math.min(18, sx * 2.6))}px Anton, 'Fira Sans', sans-serif`;
        ctx.fillStyle = 'rgba(247,248,242,0.5)';
        [10, 20, 30, 40, 50, 40, 30, 20, 10].forEach((n, i) => ctx.fillText(String(n), X(20 + 10 * i), B - 5));
      }
      // lane dividers are rows of hash marks; lane names are stenciled in chalk near the left goal line
      ctx.textBaseline = 'top'; ctx.textAlign = 'left';
      ctx.font = `600 ${g.W < 480 ? 10 : 11}px 'Fira Sans', 'Inter', sans-serif`;
      lanes.forEach((l, i) => {
        const y = T + i * g.laneH;
        if (i > 0) for (let yd = 11; yd < 110; yd++) { ctx.fillStyle = 'rgba(247,248,242,0.55)'; ctx.fillRect(X(yd) - 0.5, y - 2, 1, 4); }
        const tw = ctx.measureText(l.name).width;
        ctx.fillStyle = 'rgba(10,30,16,0.5)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(X(10) + 3, y + 2.5, tw + 6, 14, 3) : ctx.rect(X(10) + 3, y + 2.5, tw + 6, 14); ctx.fill();
        ctx.fillStyle = 'rgba(247,248,242,0.85)'; ctx.fillText(l.name, X(10) + 6, y + 4);
      });
      // end zones: lettering and pylons
      const ezFont = Math.round(Math.min(10 * sx * 0.7, fh * 0.16));
      ctx.font = `${ezFont}px Anton, 'Fira Sans', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(247,248,242,0.8)';
      ctx.save(); ctx.translate(X(5), T + fh / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('BRAIN', 0, 0); ctx.restore();
      ctx.save(); ctx.translate(X(115), T + fh / 2); ctx.rotate(Math.PI / 2); ctx.fillText('LIVE', 0, 0); ctx.restore();
      ctx.strokeStyle = GI_CHALK; ctx.lineWidth = 2.5; ctx.strokeRect(X(0), T, 120 * sx, fh);
      const py = Math.max(4, sx * 0.9);
      [[0, T], [10, T], [110, T], [120, T], [0, B], [10, B], [110, B], [120, B]].forEach(([yd, y]) => {
        ctx.fillStyle = GI_PYLON; ctx.fillRect(X(yd) - py / 2, y - py / 2, py, py);
      });
      giFieldCache.key = key; giFieldCache.canvas = c;
      return c;
    }
    function giFootball(ctx, x, y, s, ap) {
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = ap ? ap.ball : GI_BALL; ctx.strokeStyle = ap ? ap.ballEdge : 'rgba(14,26,42,0.85)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-s, 0); ctx.quadraticCurveTo(0, -s * 0.82, s, 0); ctx.quadraticCurveTo(0, s * 0.82, -s, 0); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(-s * 0.36, 0); ctx.lineTo(s * 0.36, 0);
      for (const lx of [-0.2, 0, 0.2]) { ctx.moveTo(s * lx, -s * 0.17); ctx.lineTo(s * lx, s * 0.17); }
      ctx.stroke(); ctx.restore();
    }
    function giCross(ctx, x, y, r, ap) {
      ctx.save(); ctx.lineCap = 'round';
      (ap ? [[ap.edge, 4.2], [ap.miss, 2.3]] : [[GI_NAVY, 4.2], [GI_FLAG, 2.3]]).forEach(([col, w]) => {
        ctx.strokeStyle = col; ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); ctx.stroke();
      });
      ctx.restore();
    }
    // Draws the field and the drives into a visible canvas; returns each drive's end marker in pixels (for hit-testing).
    function drawDriveChart(canvas, drives, lanes, { pulseId = '', pulse = 0 } = {}) {
      const Wc = Math.max(300, Math.round(canvas.parentElement?.clientWidth || canvas.clientWidth || 600));
      const g = giFieldGeom(Wc, lanes.length), dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(g.W * dpr) || canvas.height !== Math.round(g.H * dpr)) {
        canvas.width = Math.round(g.W * dpr); canvas.height = Math.round(g.H * dpr);
      }
      canvas.style.width = `${g.W}px`; canvas.style.height = `${g.H}px`;
      const ctx = canvas.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(giFieldBase(g, dpr, lanes), 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const { X, sx } = g, placed = [], ap = giApplePal();
      lanes.forEach((l, li) => {
        const top = g.top + li * g.laneH, inLane = drives.filter(d => d.lane === li);
        // drives still going or scored get a row each (scores first); stopped ones are crosses where they ended
        const rows = inLane.filter(d => d.end === 'td' || d.end === 'test').sort((a, b) => (b.end === 'td') - (a.end === 'td') || b.progress - a.progress || a.h - b.h);
        const usable = g.laneH - 18, slots = Math.max(1, Math.min(rows.length, Math.floor(usable / 6)));
        rows.forEach((d, k) => {
          const slot = k % slots, y = top + 15 + usable * (slot + 0.5) / slots;
          const xEnd = d.end === 'td' ? X(111.5 + (d.h % 1000) / 1000 * 6) : X(10 + 100 * Math.max(0.03, d.progress));
          ctx.strokeStyle = ap ? (d.end === 'td' ? ap.td : ap.drive) : d.end === 'td' ? 'rgba(247,248,242,0.95)' : 'rgba(247,248,242,0.72)';
          ctx.lineWidth = d.end === 'td' ? 2.4 : 1.8; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(X(10), y); ctx.lineTo(xEnd, y); ctx.stroke();
          if (d.end === 'test') { giFootball(ctx, xEnd + 1, y, Math.max(6, Math.min(9, sx * 1.4)), ap); placed.push({ ...d, px: xEnd + 1, py: y }); }
          else {
            const r = Math.max(5, Math.min(9.5, 5 + Math.min(1, Math.abs(d.eff || 0) / 0.04) * 4.5));
            ctx.lineWidth = 1.6;
            if (d.on) {
              ctx.fillStyle = ap ? ap.live : GI_PYLON; ctx.beginPath(); ctx.arc(xEnd, y, r, 0, Math.PI * 2); ctx.fill();
              ctx.strokeStyle = ap ? ap.edge : GI_CHALK; ctx.stroke();
              ctx.strokeStyle = ap ? ap.plus : '#FFFFFF'; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
              const a = r * 0.48;
              ctx.beginPath(); ctx.moveTo(xEnd - a, y); ctx.lineTo(xEnd + a, y);
              if ((d.eff || 0) >= 0) { ctx.moveTo(xEnd, y - a); ctx.lineTo(xEnd, y + a); }
              ctx.stroke();
            } else {
              ctx.setLineDash([3, 2.5]); ctx.strokeStyle = ap ? ap.live : GI_PYLON; ctx.beginPath(); ctx.arc(xEnd, y, r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
            }
            placed.push({ ...d, px: xEnd, py: y });
          }
        });
        inLane.filter(d => d.end === 'stopped' || d.end === 'overturned').forEach(d => {
          const u = (d.h & 0xffff) / 0xffff, v = (d.h >>> 16) / 0xffff;
          const x = d.end === 'overturned' ? X(111.5 + u * 6) : X(10 + 100 * Math.max(0.03, d.progress)) + (u - 0.5) * 4;
          const y = top + 15 + (g.laneH - 21) * v;
          giCross(ctx, x, y, Math.max(3.4, Math.min(5, sx * 0.9)), ap);
          placed.push({ ...d, px: x, py: y });
        });
      });
      const hit = pulseId && placed.find(p => p.id === pulseId);
      if (hit && pulse > 0 && pulse < 1) {
        ctx.strokeStyle = `rgba(${ap ? ap.pulse : '255,122,26'},${(1 - pulse) * 0.9})`; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(hit.px, hit.py, 6 + pulse * 26, 0, Math.PI * 2); ctx.stroke();
      }
      return { geom: g, placed };
    }
    // Anton arrives with the page's CSS; repaint the field's lettering once it is ready.
    try { document.fonts?.ready?.then(() => { giFieldCache.key = ''; if (typeof bc !== 'undefined' && bc.open) drawBrainField(); }); } catch (e) { /* older browsers: fallback lettering */ }
