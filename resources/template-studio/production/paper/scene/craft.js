/* ============================================================================
 * craft.js — Physical 300gsm Cardstock, Corrugated Cardboard & Paper-Theater
 * 3D Geometry + Procedural Folk-Art Textures + Optical Tilt-Shift DoF Shader
 * Learned directly from @xikhar's Odyssey study (study/STYLE_GUIDE.md).
 * ============================================================================ */

window.CRAFT = (() => {
  const T = window.THREE;

  // Deterministic PRNG so every render frame is 100% identical across runs
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeCanvasTex(w, h, drawFn, opts = {}) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    drawFn(ctx, w, h);
    const tex = new T.CanvasTexture(c);
    if (!opts.noSRGB) tex.colorSpace = T.SRGBColorSpace;
    if (opts.repeat) {
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      tex.repeat.set(opts.repeat[0], opts.repeat[1]);
    } else if (opts.wrapS) {
      tex.wrapS = T.RepeatWrapping;
      tex.wrapT = T.ClampToEdgeWrapping;
      tex.repeat.set(opts.wrapS, 1);
    }
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  }

  // --------------------------------------------------------------------------
  // 1. Shared 300gsm Cold-Press Watercolor Paper Bump Texture
  // --------------------------------------------------------------------------
  const paperBumpTex = makeCanvasTex(512, 512, (ctx, w, h) => {
    const rnd = mulberry32(104729);
    const img = ctx.createImageData(w, h);
    const d = img.data;
    // Soft multi-frequency paper dimples + horizontal/vertical linen fibers
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n1 = Math.sin(x * 0.19 + Math.sin(y * 0.13) * 1.4) * 14;
        const n2 = Math.cos(y * 0.23 + Math.sin(x * 0.17) * 1.3) * 14;
        const grain = (rnd() - 0.5) * 44;
        const v = Math.max(0, Math.min(255, Math.round(132 + n1 + n2 + grain)));
        const idx = (y * w + x) * 4;
        d[idx] = d[idx + 1] = d[idx + 2] = v;
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // Subtle organic fiber scratches
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 650; i++) {
      const x = rnd() * w, y = rnd() * h;
      const len = 6 + rnd() * 24;
      const ang = rnd() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }
  }, { repeat: [3, 3], noSRGB: true });

  // Helper: overlay warm paper watercolor grain onto any 2D canvas
  function paintPaperGrain(ctx, w, h, seed = 42, strength = 0.08) {
    const rnd = mulberry32(seed);
    ctx.save();
    for (let i = 0; i < 1600; i++) {
      const x = rnd() * w, y = rnd() * h;
      const r = 1 + rnd() * 4;
      ctx.fillStyle = rnd() > 0.5
        ? `rgba(255,244,220,${(rnd() * strength).toFixed(3)})`
        : `rgba(48,32,20,${(rnd() * strength * 0.9).toFixed(3)})`;
      ctx.fillRect(x, y, r, r);
    }
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // 2. Hand-Painted Diorama Floor, Wall & Prop Textures (Norse Folk-Art Craft!)
  // --------------------------------------------------------------------------

  // Warm parchment & golden stone courtyard floor (Ch 1 Asgard Twilight + Ch 7 Approach)
  function makeAsgardFloorTex(nightMode = false) {
    return makeCanvasTex(1024, 1024, (ctx, w, h) => {
      ctx.fillStyle = nightMode ? '#2b2842' : '#d8c39b';
      ctx.fillRect(0, 0, w, h);

      // Flagstone blocks with hand-drawn ink outlines
      const rnd = mulberry32(nightMode ? 111 : 777);
      const rows = 14, cols = 14;
      const bw = w / cols, bh = h / rows;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (bw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * bw + off, y = r * bh;
          const lum = (rnd() - 0.5) * 18;
          if (nightMode) {
            ctx.fillStyle = `rgb(${54 + lum},${50 + lum},${82 + lum})`;
          } else {
            ctx.fillStyle = `rgb(${216 + lum},${194 + lum},${150 + lum})`;
          }
          ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
          ctx.strokeStyle = nightMode ? '#141222' : '#5b4228';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(x + 2, y + 2, bw - 4, bh - 4);
        }
      }

      // Painted circular Norse runic medallion in center of courtyard
      const cx = w * 0.5, cy = h * 0.5;
      for (const [rad, col, lw] of [
        [280, nightMode ? '#c89b44' : '#9c5a2c', 6],
        [245, nightMode ? '#746aa8' : '#b8863c', 4],
        [185, nightMode ? '#d9b15e' : '#8d3024', 5],
      ]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Mechanical paper-theater floor track groove across the courtyard (kf_02 motif!)
      ctx.strokeStyle = '#120e0c';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(90, cy + 120);
      ctx.lineTo(w - 90, cy + 120);
      ctx.stroke();
      ctx.strokeStyle = '#e7d8bc';
      ctx.lineWidth = 2;
      ctx.stroke();

      paintPaperGrain(ctx, w, h, nightMode ? 12 : 78, 0.11);
    });
  }

  // Painted Norse sea floor with curling ink swirls + mechanical toy floor tracks (Ch 4)
  function makeSeaFloorTex(stormMode = false) {
    return makeCanvasTex(1024, 1024, (ctx, w, h) => {
      const gr = ctx.createLinearGradient(0, 0, w, h);
      if (stormMode) {
        gr.addColorStop(0, '#122146');
        gr.addColorStop(0.5, '#19325e');
        gr.addColorStop(1, '#0d1936');
      } else {
        gr.addColorStop(0, '#72a7b8');
        gr.addColorStop(0.45, '#467e98');
        gr.addColorStop(1, '#264b74');
      }
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, w, h);

      // Painted curling Norse wave swirls across floor (kf_02 exact language!)
      const rnd = mulberry32(stormMode ? 505 : 404);
      for (let i = 0; i < 95; i++) {
        const x = rnd() * w, y = rnd() * h;
        const rad = 14 + rnd() * 26;
        ctx.strokeStyle = i % 3 === 0 ? 'rgba(235,244,246,0.58)' : 'rgba(18,30,48,0.55)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let a = 0; a < Math.PI * 3.1; a += 0.25) {
          const r = (a / (Math.PI * 3.1)) * rad;
          const px = x + Math.cos(a) * r;
          const py = y + Math.sin(a) * r * 0.72;
          if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }

      // Mechanical black kinetic floor track grooves (kf_02 exact toy detail!)
      for (const ty of [220, 420, 620, 800]) {
        ctx.strokeStyle = '#11131a';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(0, ty); ctx.lineTo(w, ty);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(235,230,214,0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, ty + 5); ctx.lineTo(w, ty + 5);
        ctx.stroke();
      }
      paintPaperGrain(ctx, w, h, stormMode ? 51 : 41, 0.12);
    });
  }

  // Painted circular Maelstrom / Charybdis-inspired Serpent Abyss floor (Ch 5C-5F, kf_06!)
  function makeMaelstromFloorTex() {
    return makeCanvasTex(1024, 1024, (ctx, w, h) => {
      const cx = w / 2, cy = h / 2;
      const gr = ctx.createRadialGradient(cx, cy, 40, cx, cy, 512);
      gr.addColorStop(0, '#0c1538');
      gr.addColorStop(0.55, '#192a66');
      gr.addColorStop(1, '#263f7c');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, w, h);

      // Concentric painted cream-foam rings
      for (let r = 90; r < 500; r += 62) {
        ctx.strokeStyle = 'rgba(226,232,224,0.65)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#0c1022';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Stylized painted coiled emerald-blue sea serpent/tentacle spiral in center (kf_06 octopus parallel!)
      ctx.save();
      ctx.translate(cx, cy);
      for (let arm = 0; arm < 6; arm++) {
        ctx.save();
        ctx.rotate((arm * Math.PI * 2) / 6);
        ctx.strokeStyle = '#79b8a8';
        ctx.lineWidth = 18;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(28, 0);
        ctx.bezierCurveTo(90, 40, 140, -35, 195, 22);
        ctx.stroke();
        ctx.strokeStyle = '#12182b';
        ctx.lineWidth = 3;
        ctx.stroke();
        // Little painted scale dots
        ctx.fillStyle = '#e5f0d8';
        for (let k = 0.2; k <= 0.9; k += 0.18) {
          ctx.beginPath();
          ctx.arc(30 + k * 155, Math.sin(k * 5) * 18, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
      paintPaperGrain(ctx, w, h, 66, 0.11);
    });
  }

  // Upright scalloped corrugated-cardboard ring strip for Maelstrom / Portal (kf_06 exact craft!)
  function makeScallopRingTex(mode = 'ocean') {
    return makeCanvasTex(1024, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const teeth = 28;
      const tw = w / teeth;

      // Top scalloped cardboard wave rim
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i <= teeth; i++) {
        const x0 = i * tw;
        const xc = x0 + tw * 0.5;
        ctx.lineTo(x0, 56);
        if (i < teeth) {
          ctx.quadraticCurveTo(xc, 8, x0 + tw, 56);
        }
      }
      ctx.lineTo(w, h);
      ctx.closePath();

      const gr = ctx.createLinearGradient(0, 20, 0, h);
      if (mode === 'ocean') {
        gr.addColorStop(0, '#eef2e8');
        gr.addColorStop(0.24, '#243c7a');
        gr.addColorStop(1, '#101d45');
      } else {
        gr.addColorStop(0, '#c8b8f2');
        gr.addColorStop(0.24, '#36225a');
        gr.addColorStop(1, '#180e2e');
      }
      ctx.fillStyle = gr;
      ctx.fill();

      // Thick espresso ink top outline + corrugated vertical cardboard flutes
      ctx.strokeStyle = '#151218';
      ctx.lineWidth = 5;
      ctx.stroke();

      // White painted zig-zag wave trim right below scallops (EXACTLY like kf_06!)
      ctx.strokeStyle = mode === 'ocean' ? '#eef3ea' : '#9ee5ff';
      ctx.lineWidth = 6;
      ctx.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const x = (i / (teeth * 2)) * w;
        const y = 96 + (i % 2 === 0 ? -14 : 14);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Subtle vertical cardboard corrugation pleats
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 2;
      for (let x = 0; x < w; x += 18) {
        ctx.beginPath();
        ctx.moveTo(x, 54); ctx.lineTo(x, h);
        ctx.stroke();
      }
    }, { wrapS: 2 });
  }

  // Spectral Well of Urd / Norns runic floor (Ch 6)
  function makeNornsFloorTex() {
    return makeCanvasTex(1024, 1024, (ctx, w, h) => {
      const cx = w / 2, cy = h / 2;
      const gr = ctx.createRadialGradient(cx, cy, 20, cx, cy, 512);
      gr.addColorStop(0, '#2c1f52');
      gr.addColorStop(0.42, '#1d1438');
      gr.addColorStop(1, '#0d091c');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, w, h);

      // Glowing concentric Elder Futhark runic circles
      for (const [r, col, lw] of [
        [150, '#72d8ff', 6], [240, '#d8b468', 5], [340, '#7c5db5', 8], [440, '#4c3876', 5],
      ]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Hand-painted runic glyphs around ring
      const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
      ctx.save();
      ctx.fillStyle = '#e8d49c';
      ctx.font = 'bold 34px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2;
        ctx.save();
        ctx.translate(cx + Math.cos(ang) * 290, cy + Math.sin(ang) * 290);
        ctx.rotate(ang + Math.PI / 2);
        ctx.fillText(runes[i % runes.length], 0, 0);
        ctx.restore();
      }
      ctx.restore();
      paintPaperGrain(ctx, w, h, 88, 0.09);
    });
  }

  // Carved Asgard Oak Banquet Hall Floor with Crimson-Gold Norse Runner (Ch 7, kf_08!)
  function makeHallFloorTex() {
    return makeCanvasTex(1024, 1024, (ctx, w, h) => {
      ctx.fillStyle = '#c49862';
      ctx.fillRect(0, 0, w, h);
      const rnd = mulberry32(909);
      const nPlanks = 18;
      const pw = w / nPlanks;
      for (let i = 0; i < nPlanks; i++) {
        const lum = (rnd() - 0.5) * 22;
        ctx.fillStyle = `rgb(${194 + lum},${150 + lum},${98 + lum})`;
        ctx.fillRect(i * pw, 0, pw, h);
        ctx.strokeStyle = '#4e331c';
        ctx.lineWidth = 3;
        ctx.strokeRect(i * pw, 0, pw, h);
      }
      // Central crimson & gold Norse woven runner rug down the hall
      const rx = w * 0.34, rw = w * 0.32;
      ctx.fillStyle = '#8b241d';
      ctx.fillRect(rx, 0, rw, h);
      ctx.strokeStyle = '#e5b854';
      ctx.lineWidth = 10;
      ctx.strokeRect(rx + 14, 0, rw - 28, h);
      // Diamond Norse tapestry motif along runner
      ctx.strokeStyle = '#f2d382';
      ctx.lineWidth = 4;
      for (let y = 40; y < h; y += 90) {
        ctx.beginPath();
        ctx.moveTo(w / 2, y - 28);
        ctx.lineTo(w / 2 + 44, y);
        ctx.lineTo(w / 2, y + 28);
        ctx.lineTo(w / 2 - 44, y);
        ctx.closePath();
        ctx.stroke();
      }
      paintPaperGrain(ctx, w, h, 93, 0.10);
    });
  }

  // Folded cardboard Norse timber/stone building wall (Ch 1 & Ch 7, kf_07/kf_08!)
  function makeCardboardWallTex(tone = 'warm') {
    return makeCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = tone === 'dark' ? '#3a2c38' : (tone === 'oak' ? '#8c5d36' : '#d5b98b');
      ctx.fillRect(0, 0, w, h);
      const rnd = mulberry32(tone === 'dark' ? 301 : 701);

      // Painted masonry / timber courses
      const rows = 8;
      const rh = h / rows;
      for (let r = 0; r < rows; r++) {
        const y = r * rh;
        ctx.strokeStyle = '#231812';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        const cols = tone === 'oak' ? 2 : 4;
        for (let c = 0; c < cols; c++) {
          const x = ((c + (r % 2) * 0.5) / cols) * w;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + rh); ctx.stroke();
        }
      }
      // Golden Norse knotwork frieze band near top
      ctx.fillStyle = tone === 'dark' ? '#5e3c28' : '#9c2d20';
      ctx.fillRect(0, 34, w, 42);
      ctx.strokeStyle = '#ecc262';
      ctx.lineWidth = 4;
      for (let x = 20; x < w; x += 48) {
        ctx.strokeRect(x, 42, 32, 26);
      }

      // Dark recessed paper-cutout doorway / windows (kf_07 exact look!)
      ctx.fillStyle = '#15100e';
      ctx.fillRect(w * 0.16, h * 0.28, w * 0.18, h * 0.22);
      ctx.fillRect(w * 0.66, h * 0.28, w * 0.18, h * 0.22);
      ctx.fillRect(w * 0.39, h * 0.56, w * 0.22, h * 0.44);
      ctx.strokeStyle = '#efe2c6';
      ctx.lineWidth = 3;
      ctx.strokeRect(w * 0.16, h * 0.28, w * 0.18, h * 0.22);
      ctx.strokeRect(w * 0.66, h * 0.28, w * 0.18, h * 0.22);
      ctx.strokeRect(w * 0.39, h * 0.56, w * 0.22, h * 0.44);

      // Outer pale cut-paper fold border
      ctx.strokeStyle = '#221711';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      paintPaperGrain(ctx, w, h, 303, 0.12);
    });
  }

  // Serrated curling Nordic cardboard ocean wave strip (Ch 4 & Ch 5, kf_02 exact craft!)
  function makeWaveStripTex(storm = false) {
    return makeCanvasTex(1024, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const crests = 6;
      const cw = w / crests;

      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, 128);
      for (let i = 0; i < crests; i++) {
        const x = i * cw;
        ctx.bezierCurveTo(x + cw * 0.25, 130, x + cw * 0.42, 24, x + cw * 0.62, 28);
        ctx.bezierCurveTo(x + cw * 0.78, 30, x + cw * 0.54, 78, x + cw * 0.72, 92);
        ctx.bezierCurveTo(x + cw * 0.85, 102, x + cw * 0.92, 125, x + cw, 128);
      }
      ctx.lineTo(w, h);
      ctx.closePath();

      const gr = ctx.createLinearGradient(0, 20, 0, h);
      if (storm) {
        gr.addColorStop(0, '#c8dce6');
        gr.addColorStop(0.28, '#234278');
        gr.addColorStop(1, '#0e1d3e');
      } else {
        gr.addColorStop(0, '#e3f1ec');
        gr.addColorStop(0.28, '#4e91a8');
        gr.addColorStop(1, '#1c446c');
      }
      ctx.fillStyle = gr;
      ctx.fill();

      // Pale freshly-cut paper rim + dark sepia contour outline
      ctx.strokeStyle = '#eee6d4';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = '#141926';
      ctx.lineWidth = 4.5;
      ctx.stroke();

      // Hand-painted white foam curls inside each wave body
      ctx.strokeStyle = 'rgba(240,248,246,0.75)';
      ctx.lineWidth = 4;
      for (let i = 0; i < crests; i++) {
        const cx = i * cw + cw * 0.48;
        ctx.beginPath();
        ctx.arc(cx, 155, 18, 0.3, Math.PI * 1.65);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + 52, 185, 12, 0.1, Math.PI * 1.55);
        ctx.stroke();
      }
      paintPaperGrain(ctx, w, h, storm ? 61 : 47, 0.10);
    }, { wrapS: 1 });
  }

  // Layered serrated Nordic cloud strip (Ch 2 Goat Chariot across sky!) — clean outer silhouette, ZERO overlapping loop arcs!
  function makeCloudStripTex(golden = false) {
    return makeCanvasTex(1024, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const bumps = [
        [70, 118, 84], [185, 134, 72], [312, 98, 96], [448, 128, 76],
        [575, 102, 92], [705, 130, 76], [835, 98, 94], [960, 126, 86],
      ];
      // Step 1: Paint dark ink outer silhouette (expanded radius +8px)
      ctx.fillStyle = '#241c18';
      ctx.fillRect(0, 138, w, h - 138);
      for (const [bx, by, br] of bumps) {
        ctx.beginPath(); ctx.arc(bx, by, br + 8, 0, Math.PI * 2); ctx.fill();
      }
      // Step 2: Paint warm pale freshly-cut paper rim (expanded radius +4px)
      ctx.fillStyle = '#f6ecd8';
      ctx.fillRect(0, 142, w, h - 142);
      for (const [bx, by, br] of bumps) {
        ctx.beginPath(); ctx.arc(bx, by, br + 4, 0, Math.PI * 2); ctx.fill();
      }
      // Step 3: Fill clean gouache interior gradient (no crossing internal arcs!)
      const gr = ctx.createLinearGradient(0, 20, 0, h);
      if (golden) {
        gr.addColorStop(0, '#faf1da');
        gr.addColorStop(0.58, '#e0caa0');
        gr.addColorStop(1, '#a99172');
      } else {
        gr.addColorStop(0, '#eee7d4');
        gr.addColorStop(0.58, '#a9b6c7');
        gr.addColorStop(1, '#61718a');
      }
      ctx.fillStyle = gr;
      ctx.fillRect(0, 146, w, h - 146);
      for (const [bx, by, br] of bumps) {
        ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
      }
      // Step 4: Hand-inked subtle decorative Norse wind spirals inside cloud body
      ctx.strokeStyle = 'rgba(46,38,44,0.34)';
      ctx.lineWidth = 3.5;
      for (let i = 0; i < bumps.length; i += 2) {
        const [bx, by] = bumps[i];
        ctx.beginPath();
        for (let a = 0; a < Math.PI * 3.1; a += 0.22) {
          const r = (a / (Math.PI * 3.1)) * 24;
          const px = bx + Math.cos(a) * r, py = by + 56 + Math.sin(a) * r * 0.72;
          if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      paintPaperGrain(ctx, w, h, golden ? 21 : 22, 0.11);
    });
  }

  // 3-panel accordion-folded Viking Raven Sail texture (Ch 4 & Ch 5, kf_02 exact craft!)
  function makeVikingSailTex() {
    return makeCanvasTex(1024, 768, (ctx, w, h) => {
      // Heavy textured cream linen watercolor paper
      ctx.fillStyle = '#ece2c8';
      ctx.fillRect(0, 0, w, h);

      // Vertical hand-drawn linen stitch seams (kf_02 sail!)
      ctx.strokeStyle = 'rgba(92,68,46,0.28)';
      ctx.lineWidth = 3;
      for (let x = 64; x < w; x += 64) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }

      // Bold crimson Nordic sail stripes (matching kf_02 horizontal terracotta stripes!)
      ctx.fillStyle = '#8f1f1b';
      ctx.fillRect(0, 88, w, 78);
      ctx.fillRect(0, h - 166, w, 78);

      // Central hand-painted folk-art Odin's Raven silhouette + Valknut emblem!
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.fillStyle = '#221a16';
      ctx.strokeStyle = '#120d0a';
      ctx.lineWidth = 4;
      // Stylized Norse banner raven wings spread
      ctx.beginPath();
      ctx.moveTo(0, -110);
      ctx.quadraticCurveTo(38, -118, 48, -82);
      ctx.lineTo(180, -115);
      ctx.quadraticCurveTo(155, -20, 75, 28);
      ctx.lineTo(52, 118);
      ctx.lineTo(0, 85);
      ctx.lineTo(-52, 118);
      ctx.lineTo(-75, 28);
      ctx.quadraticCurveTo(-155, -20, -180, -115);
      ctx.lineTo(-48, -82);
      ctx.quadraticCurveTo(-38, -118, 0, -110);
      ctx.closePath();
      ctx.fill();
      // Cream folk-art eye & wing lines
      ctx.fillStyle = '#f2e8cf';
      ctx.beginPath(); ctx.arc(14, -76, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#15100c';
      ctx.beginPath(); ctx.arc(16, -76, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#e5d4ae';
      ctx.lineWidth = 4;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * 52, -48); ctx.lineTo(s * 135, -72);
        ctx.moveTo(s * 54, -22); ctx.lineTo(s * 116, -34);
        ctx.moveTo(s * 48, 4); ctx.lineTo(s * 94, 0);
        ctx.stroke();
      }
      ctx.restore();

      // Dark outer cut border & vertical fold shadow creases at 1/3 and 2/3
      ctx.strokeStyle = '#2b1e15';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      for (const fx of [w / 3, (2 * w) / 3]) {
        ctx.strokeStyle = 'rgba(40,26,16,0.38)';
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(fx, 0); ctx.lineTo(fx, h); ctx.stroke();
      }
      paintPaperGrain(ctx, w, h, 402, 0.14);
    });
  }

  // Painted spiral paper smoke disc (kf_01 / kf_03 exact craft!)
  const spiralSmokeTex = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2;
    ctx.fillStyle = '#e7dfd0';
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 2; a += 0.1) {
      const r = 92 + Math.sin(a * 6) * 12;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2a221d';
    ctx.lineWidth = 6;
    ctx.stroke();
    // Hand-inked inner spiral swirl
    ctx.strokeStyle = '#4e4238';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 5.2; a += 0.15) {
      const r = (a / (Math.PI * 5.2)) * 68;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  });

  // Glittering 4-point paper-cut diamond sparkle star
  const sparkleTex = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2;
    ctx.fillStyle = '#fff9df';
    ctx.beginPath();
    ctx.moveTo(cx, 8); ctx.quadraticCurveTo(cx + 8, cy - 8, w - 8, cy);
    ctx.quadraticCurveTo(cx + 8, cy + 8, cx, h - 8);
    ctx.quadraticCurveTo(cx - 8, cy + 8, 8, cy);
    ctx.quadraticCurveTo(cx - 8, cy - 8, cx, 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#d49a2a';
    ctx.lineWidth = 3;
    ctx.stroke();
  });

  // Cut-paper flame tongue texture
  const flameTex = makeCanvasTex(256, 384, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    ctx.moveTo(128, 18);
    ctx.bezierCurveTo(182, 105, 232, 195, 214, 305);
    ctx.quadraticCurveTo(192, 368, 128, 368);
    ctx.quadraticCurveTo(64, 368, 42, 305);
    ctx.bezierCurveTo(24, 195, 74, 105, 128, 18);
    ctx.closePath();
    const gr = ctx.createLinearGradient(0, 20, 0, 368);
    gr.addColorStop(0, '#ff591e');
    gr.addColorStop(0.5, '#ff9d22');
    gr.addColorStop(1, '#fff08a');
    ctx.fillStyle = gr;
    ctx.fill();
    ctx.strokeStyle = '#2a160c';
    ctx.lineWidth = 8;
    ctx.stroke();
    // Inner yellow flame paper cutout
    ctx.beginPath();
    ctx.moveTo(128, 118);
    ctx.bezierCurveTo(164, 185, 185, 250, 172, 315);
    ctx.quadraticCurveTo(154, 348, 128, 348);
    ctx.quadraticCurveTo(102, 348, 84, 315);
    ctx.bezierCurveTo(71, 250, 92, 185, 128, 118);
    ctx.closePath();
    ctx.fillStyle = '#fff29c';
    ctx.fill();
  });

  // Jagged cut-paper lightning bolt texture
  const lightningTex = makeCanvasTex(256, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    ctx.moveTo(155, 10);
    ctx.lineTo(68, 222);
    ctx.lineTo(138, 214);
    ctx.lineTo(84, 496);
    ctx.lineTo(202, 232);
    ctx.lineTo(136, 240);
    ctx.closePath();
    const gr = ctx.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.45, '#92ecff');
    gr.addColorStop(1, '#ffd966');
    ctx.fillStyle = gr;
    ctx.fill();
    ctx.strokeStyle = '#182436';
    ctx.lineWidth = 7;
    ctx.stroke();
  });

  // Diegetic Hanging Carved-Parchment Title Banner: "THOR" (matches ODYSSEY in kf_08!)
  function makeTitleBannerTex(text = 'THOR', isCredit = false) {
    return makeCanvasTex(isCredit ? 768 : 1024, isCredit ? 180 : 320, (ctx, w, h) => {
      // Heavy parchment banner card with notched heraldic ends
      ctx.fillStyle = '#efe3c6';
      ctx.fillRect(10, 10, w - 20, h - 20);
      // Warm crimson & gold Norse horizontal trim bands
      ctx.fillStyle = '#8b211a';
      ctx.fillRect(14, 22, w - 28, isCredit ? 12 : 24);
      ctx.fillRect(14, h - (isCredit ? 34 : 46), w - 28, isCredit ? 12 : 24);
      ctx.strokeStyle = '#d49d38';
      ctx.lineWidth = isCredit ? 4 : 6;
      ctx.strokeRect(20, 20, w - 40, h - 40);

      // Bold carved Norse serif display lettering
      ctx.fillStyle = '#221610';
      ctx.font = isCredit ? 'bold 64px Georgia, "Times New Roman", serif' : 'bold 172px Georgia, "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, w / 2, h / 2 + (isCredit ? 2 : 6));

      // Subtle Elder Futhark runes flanking THOR (bold Norse woodblock)
      if (!isCredit) {
        ctx.fillStyle = '#8b211a';
        ctx.font = 'bold 84px Georgia, serif';
        ctx.fillText('ᚦ', 118, h / 2 + 6);
        ctx.fillText('ᛟ', w - 118, h / 2 + 6);
      }

      // Dark ink outer cut edge + hanging brass eyelet holes
      ctx.strokeStyle = '#1d140f';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      paintPaperGrain(ctx, w, h, isCredit ? 99 : 888, 0.14);
    });
  }

  // Crinkled golden parchment sheet for Chapter 6->7 wipe transition
  const parchmentWipeTex = makeCanvasTex(1024, 1024, (ctx, w, h) => {
    const gr = ctx.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#ead8b2');
    gr.addColorStop(0.45, '#d6bc8a');
    gr.addColorStop(1, '#b89460');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, w, h);
    // Faint Norse map lines & compass rose drawn on the fold
    ctx.strokeStyle = 'rgba(72,46,24,0.42)';
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 36, w - 72, h - 72);
    ctx.strokeRect(52, 52, w - 104, h - 104);
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 220, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 160, 0, Math.PI * 2); ctx.stroke();
    // Diagonal paper fold crease line
    ctx.strokeStyle = 'rgba(35,20,10,0.48)';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(0, h * 0.5); ctx.lineTo(w, h * 0.5); ctx.stroke();
    paintPaperGrain(ctx, w, h, 712, 0.18);
  });

  // --------------------------------------------------------------------------
  // 3. True 3D Thickened Cardboard Standee & Pop-Up Prop Builders
  // --------------------------------------------------------------------------

  /**
   * Builds a physical multi-layer thickened kraft-cardboard standee whose bottom edge
   * sits strictly at y = 0 (ready to pop-up or topple backward like dominoes!).
   */
  function makeStandee(tex, height, opts = {}) {
    const thickness = opts.thickness !== undefined ? opts.thickness : 0.14;
    const layers = opts.layers || 5;
    const aspect = (tex && tex.image && tex.image.width && tex.image.height)
      ? (tex.image.width / tex.image.height)
      : (opts.aspect || 0.72);
    const w = height * aspect;
    const group = new T.Group();

    const geo = new T.PlaneGeometry(w, height);
    geo.translate(0, height * 0.5, 0);

    // Front & back illustrated paper surfaces (with 300gsm paper bump!)
    const faceMat = new T.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.42,
      side: T.DoubleSide,
      roughness: 0.88,
      metalness: 0.02,
      bumpMap: paperBumpTex,
      bumpScale: 0.032,
      emissive: opts.emissive ? new T.Color(opts.emissive) : new T.Color(0x000000),
      emissiveIntensity: opts.emissiveIntensity || 0.0,
    });

    const front = new T.Mesh(geo, faceMat);
    front.position.z = thickness * 0.5;
    front.castShadow = true;
    front.receiveShadow = true;
    group.add(front);

    const back = new T.Mesh(geo, faceMat);
    back.position.z = -thickness * 0.5;
    back.castShadow = true;
    back.receiveShadow = true;
    group.add(back);

    // Warm tan kraft-cardboard extruded core slices (visible when viewed obliquely — EXACT kf_04 craft!)
    const coreMat = new T.MeshStandardMaterial({
      map: tex,
      color: new T.Color(0xb08a60),
      alphaTest: 0.48,
      side: T.DoubleSide,
      roughness: 0.96,
      metalness: 0.0,
    });
    for (let i = 1; i < layers; i++) {
      const f = (i / layers) - 0.5;
      const slice = new T.Mesh(geo, coreMat);
      slice.position.z = f * thickness;
      group.add(slice);
    }

    // Optional small slotted cardboard standee foot tab (like a real tabletop board-game piece!)
    if (opts.baseTab) {
      const tabGeo = new T.BoxGeometry(w * 0.62, 0.06, thickness * 2.8);
      const tabMat = new T.MeshStandardMaterial({
        color: 0x8f6b46, roughness: 0.94, bumpMap: paperBumpTex, bumpScale: 0.03,
      });
      const tab = new T.Mesh(tabGeo, tabMat);
      tab.position.y = 0.03;
      tab.castShadow = true;
      tab.receiveShadow = true;
      group.add(tab);
    }

    group.userData = { width: w, height, faceMat };
    return group;
  }

  /**
   * Cross-slotted 90° intersecting cardboard tree (EXACTLY like kf_07 miniature cypress/olive trees!)
   */
  function makeCrossTree(tex, height, scaleX = 1.0) {
    const g = new T.Group();
    const s1 = makeStandee(tex, height, { thickness: 0.08, layers: 3 });
    const s2 = makeStandee(tex, height, { thickness: 0.08, layers: 3 });
    s2.rotation.y = Math.PI * 0.5;
    s1.scale.x = scaleX;
    s2.scale.x = scaleX;
    g.add(s1, s2);
    return g;
  }

  /**
   * Folded cardboard Norse gable house / Asgard hall block (kf_07 / kf_08 craft!)
   */
  function makeFoldedHouse(w, h, d, wallTex, roofHex = 0x7c2c20) {
    const g = new T.Group();
    const bodyMat = new T.MeshStandardMaterial({
      map: wallTex, roughness: 0.9, bumpMap: paperBumpTex, bumpScale: 0.04,
    });
    const body = new T.Mesh(new T.BoxGeometry(w, h, d), bodyMat);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // Pitched folded cardboard roof with overhang & pale cut-paper edges
    const roofH = h * 0.52;
    const roofGeo = new T.ConeGeometry(Math.max(w, d) * 0.78, roofH, 4);
    roofGeo.rotateY(Math.PI * 0.25);
    const roofMat = new T.MeshStandardMaterial({
      color: roofHex, roughness: 0.92, bumpMap: paperBumpTex, bumpScale: 0.05,
    });
    const roof = new T.Mesh(roofGeo, roofMat);
    roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    roof.position.y = h + roofH * 0.5 - 0.05;
    roof.castShadow = true;
    roof.receiveShadow = true;
    g.add(roof);

    // Crisp dark ink crease wireframe edge around folded box
    const edges = new T.LineSegments(
      new T.EdgesGeometry(new T.BoxGeometry(w + 0.02, h + 0.02, d + 0.02)),
      new T.LineBasicMaterial({ color: 0x1c130e })
    );
    edges.position.y = h * 0.5;
    g.add(edges);
    return g;
  }

  /**
   * 3-panel accordion-folded Viking Raven Sail (EXACT kf_02 V-creased sail geometry!)
   */
  function makeAccordionSail(width, height, sailTex) {
    const g = new T.Group();
    const pw = width / 3;
    const mat = new T.MeshStandardMaterial({
      map: sailTex, side: T.DoubleSide, roughness: 0.92, bumpMap: paperBumpTex, bumpScale: 0.055,
    });
    // Left, center, right folded panels with slight forward billow angle
    const folds = [
      { idx: 0, x: -pw * 0.94, z: -0.18, ry: 0.24 },
      { idx: 1, x: 0, z: 0.06, ry: 0.0 },
      { idx: 2, x: pw * 0.94, z: -0.18, ry: -0.24 },
    ];
    for (const f of folds) {
      const geo = new T.PlaneGeometry(pw * 1.03, height);
      // Slice UVs cleanly into 1/3 panels
      const uv = geo.attributes.uv;
      const u0 = f.idx / 3, u1 = (f.idx + 1) / 3;
      uv.setXY(0, u0, 1); uv.setXY(1, u1, 1);
      uv.setXY(2, u0, 0); uv.setXY(3, u1, 0);
      const m = new T.Mesh(geo, mat);
      m.position.set(f.x, 0, f.z);
      m.rotation.y = f.ry;
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }
    // Cardboard wooden yardarm spar at top
    const sparMat = new T.MeshStandardMaterial({ color: 0x6f4725, roughness: 0.9, bumpMap: paperBumpTex, bumpScale: 0.04 });
    const spar = new T.Mesh(new T.BoxGeometry(width * 1.14, 0.14, 0.14), sparMat);
    spar.position.set(0, height * 0.52, -0.04);
    spar.castShadow = true;
    g.add(spar);
    return g;
  }

  /**
   * Complete Folded Cardboard 3D Viking Dragon-Longship with synchronized wooden oars,
   * painted shields, dragon prow standee, and 3-panel accordion Raven Sail!
   */
  function makeVikingShip(dragonProwTex, sailTex) {
    const ship = new T.Group();
    const hullMat = new T.MeshStandardMaterial({
      color: 0x3b2214, roughness: 0.92, bumpMap: paperBumpTex, bumpScale: 0.05, side: T.DoubleSide,
    });
    const trimMat = new T.MeshStandardMaterial({
      color: 0xd9a848, roughness: 0.85, bumpMap: paperBumpTex, bumpScale: 0.03,
    });
    const deckMat = new T.MeshStandardMaterial({
      color: 0x8e6238, roughness: 0.92, bumpMap: paperBumpTex, bumpScale: 0.05,
    });

    // Deck plank slab
    const deck = new T.Mesh(new T.BoxGeometry(7.2, 0.22, 2.3), deckMat);
    deck.position.y = 0.65;
    deck.castShadow = true; deck.receiveShadow = true;
    ship.add(deck);

    // Angled folded cardboard left & right hull walls
    for (const s of [-1, 1]) {
      const sideWall = new T.Mesh(new T.BoxGeometry(7.4, 1.35, 0.14), hullMat);
      sideWall.position.set(0, 0.82, s * 1.24);
      sideWall.rotation.x = s * 0.18;
      sideWall.castShadow = true; sideWall.receiveShadow = true;
      ship.add(sideWall);

      // Painted golden Norse gunwale border strip
      const trim = new T.Mesh(new T.BoxGeometry(7.45, 0.18, 0.17), trimMat);
      trim.position.set(0, 1.32, s * 1.32);
      trim.rotation.x = s * 0.18;
      ship.add(trim);

      // 5 Painted Norse cardboard shields mounted along gunwale!
      const shieldColors = [0x9e241d, 0xd9a838, 0x224c68, 0x9e241d, 0xd9a838];
      for (let k = 0; k < 5; k++) {
        const sh = new T.Mesh(
          new T.CylinderGeometry(0.42, 0.42, 0.09, 16),
          new T.MeshStandardMaterial({ color: shieldColors[k], roughness: 0.88, bumpMap: paperBumpTex, bumpScale: 0.03 })
        );
        sh.rotation.x = Math.PI * 0.5;
        sh.position.set(-2.2 + k * 1.1, 1.24, s * 1.43);
        sh.castShadow = true;
        ship.add(sh);
        const boss = new T.Mesh(new T.SphereGeometry(0.11, 8, 8), trimMat);
        boss.position.set(-2.2 + k * 1.1, 1.24, s * 1.49);
        ship.add(boss);
      }
    }

    // Tapered cardboard bow & stern endcaps
    const bowCap = new T.Mesh(new T.BoxGeometry(1.5, 1.35, 2.3), hullMat);
    bowCap.position.set(3.8, 0.86, 0);
    bowCap.rotation.z = 0.36;
    bowCap.scale.z = 0.65;
    ship.add(bowCap);

    // Carved Dragon-Head Prow standee at front (+X)
    const prow = makeStandee(dragonProwTex, 3.6, { thickness: 0.22, layers: 5 });
    prow.position.set(4.55, 0.25, 0);
    ship.add(prow);

    // Curled stern post at rear (-X)
    const stern = makeStandee(dragonProwTex, 2.2, { thickness: 0.18, layers: 4 });
    stern.scale.x = -0.8;
    stern.position.set(-4.1, 0.3, 0);
    ship.add(stern);

    // Wooden cardboard mast BEHIND 3-panel accordion-folded Raven Sail so the Raven emblem is 100% unobstructed!
    const mastMat = new T.MeshStandardMaterial({ color: 0x7b502a, roughness: 0.9, bumpMap: paperBumpTex, bumpScale: 0.04 });
    const mast = new T.Mesh(new T.BoxGeometry(0.22, 6.2, 0.22), mastMat);
    mast.position.set(0.2, 3.6, -0.32);
    mast.castShadow = true;
    ship.add(mast);

    const sail = makeAccordionSail(4.7, 3.5, sailTex);
    sail.position.set(0.2, 4.35, -0.02);
    ship.add(sail);

    // 10 Articulated Wooden Paper Oars sticking through hull slots (5 each side!)
    const oars = [];
    const oarMat = new T.MeshStandardMaterial({ color: 0xb98548, roughness: 0.9, bumpMap: paperBumpTex, bumpScale: 0.03 });
    for (const s of [-1, 1]) {
      for (let k = 0; k < 5; k++) {
        const pivot = new T.Group();
        pivot.position.set(-2.0 + k * 1.05, 1.05, s * 1.25);
        const shaft = new T.Mesh(new T.BoxGeometry(0.11, 0.08, 2.7), oarMat);
        shaft.position.set(0, -0.35, s * 1.25);
        shaft.rotation.x = s * 0.34;
        const blade = new T.Mesh(new T.BoxGeometry(0.32, 0.07, 0.72), oarMat);
        blade.position.set(0, -0.82, s * 2.55);
        blade.rotation.x = s * 0.34;
        pivot.add(shaft, blade);
        ship.add(pivot);
        oars.push({ pivot, side: s, idx: k });
      }
    }

    ship.userData = { oars, sail, mast };
    return ship;
  }

  /**
   * Concentric Spinning Scalloped Corrugated-Cardboard Rings (EXACT kf_06 Charybdis craft!)
   */
  function makeConcentricRings(ringTex, radii = [2.6, 4.1, 5.7, 7.4, 9.2], heights = [1.05, 1.2, 1.32, 1.45, 1.6]) {
    const g = new T.Group();
    const rings = [];
    for (let i = 0; i < radii.length; i++) {
      const r = radii[i], h = heights[i];
      const tex = ringTex.clone();
      tex.wrapS = T.RepeatWrapping;
      tex.repeat.set(Math.max(2, Math.round(r * 0.65)), 1);
      tex.needsUpdate = true;

      const mat = new T.MeshStandardMaterial({
        map: tex, alphaTest: 0.4, side: T.DoubleSide,
        roughness: 0.9, bumpMap: paperBumpTex, bumpScale: 0.045,
      });
      // Outer printed ring + inner slightly offset cardboard lining for physical thickness!
      const ringGroup = new T.Group();
      const outer = new T.Mesh(new T.CylinderGeometry(r, r * 0.96, h, 48, 1, true), mat);
      outer.position.y = h * 0.5;
      outer.castShadow = true;
      outer.receiveShadow = true;
      ringGroup.add(outer);

      const inner = new T.Mesh(
        new T.CylinderGeometry(r - 0.14, (r - 0.14) * 0.96, h * 0.94, 48, 1, true),
        new T.MeshStandardMaterial({
          map: tex, color: 0xa6845c, alphaTest: 0.48, side: T.DoubleSide, roughness: 0.95,
        })
      );
      inner.position.y = h * 0.48;
      ringGroup.add(inner);

      g.add(ringGroup);
      rings.push({ mesh: ringGroup, speed: (i % 2 === 0 ? 1 : -0.82) * (1.2 - i * 0.14) });
    }
    g.userData = { rings };
    return g;
  }

  /**
   * Rainbow Painted-Cardboard Bifröst Bridge Arch (Ch 2 background centerpiece!)
   */
  function makeBifrostArch(radius = 12, tubeW = 2.6) {
    const g = new T.Group();
    const stripes = [0xc93b32, 0xe88b35, 0xf2cd4d, 0x5ab882, 0x4ca2d4, 0x6f58b8];
    const sw = tubeW / stripes.length;
    stripes.forEach((col, i) => {
      const r = radius + (i - stripes.length / 2) * sw;
      const geo = new T.TorusGeometry(r, sw * 0.48, 8, 48, Math.PI);
      const mat = new T.MeshStandardMaterial({
        color: col, roughness: 0.85, bumpMap: paperBumpTex, bumpScale: 0.04,
        emissive: new T.Color(col), emissiveIntensity: 0.16,
      });
      const m = new T.Mesh(geo, mat);
      m.scale.z = 0.32;
      g.add(m);
    });
    return g;
  }

  // --------------------------------------------------------------------------
  // 4. Optical Macro Tilt-Shift Miniature Depth-of-Field Post-Process Pipeline
  // --------------------------------------------------------------------------
  function createTiltShiftComposer(renderer, width = 1920, height = 1080) {
    const rt = new T.WebGLRenderTarget(width, height, {
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      format: T.RGBAFormat,
      samples: 2,
    });

    const postScene = new T.Scene();
    const postCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const uniforms = {
      tDiffuse: { value: rt.texture },
      uResolution: { value: new T.Vector2(width, height) },
      uFocusY: { value: 0.46 },
      uFocusBand: { value: 0.17 },
      uBlurStrength: { value: 1.0 },
      uVignette: { value: 0.34 },
      uExposure: { value: 1.04 },
      uFlash: { value: 0.0 },
      uBlackout: { value: 0.0 },
      uTime: { value: 0.0 },
    };

    const mat = new T.ShaderMaterial({
      uniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec2 uResolution;
        uniform float uFocusY;
        uniform float uFocusBand;
        uniform float uBlurStrength;
        uniform float uVignette;
        uniform float uExposure;
        uniform float uFlash;
        uniform float uBlackout;
        uniform float uTime;
        varying vec2 vUv;

        float hash12(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }

        void main() {
          vec2 texel = 1.0 / uResolution;
          float dy = abs(vUv.y - uFocusY);
          float dx = abs(vUv.x - 0.5) * 0.25;
          float dist = max(0.0, dy + dx * 0.35 - uFocusBand);
          float coc = smoothstep(0.0, 0.42, dist) * uBlurStrength * 11.5;

          vec3 col = texture2D(tDiffuse, vUv).rgb;
          if (coc > 0.35) {
            // 16-tap dual-ring optical bokeh kernel for smooth tilt-shift blur
            vec3 acc = col * 1.2;
            float wsum = 1.2;
            const float PI2 = 6.2831853;
            for (int i = 0; i < 8; i++) {
              float ang = float(i) * (PI2 / 8.0) + 0.2;
              vec2 off1 = vec2(cos(ang), sin(ang)) * texel * (coc * 0.52);
              vec2 off2 = vec2(cos(ang + 0.39), sin(ang + 0.39)) * texel * coc;
              acc += texture2D(tDiffuse, clamp(vUv + off1, 0.001, 0.999)).rgb * 1.0;
              acc += texture2D(tDiffuse, clamp(vUv + off2, 0.001, 0.999)).rgb * 0.85;
              wsum += 1.85;
            }
            col = acc / wsum;
          }

          // Warm tactile tabletop lens vignette
          vec2 vc = (vUv - 0.5) * vec2(1.18, 1.08);
          float vig = 1.0 - dot(vc, vc) * uVignette;
          col *= clamp(vig, 0.42, 1.0);

          // Subtle filmic S-curve + warm paper tone + fine optical grain
          col *= uExposure;
          col = col / (col + vec3(0.14)) * 1.14;
          col = pow(max(col, vec3(0.0)), vec3(0.98, 0.99, 1.015));
          float grain = (hash12(vUv * uResolution + fract(uTime) * 137.0) - 0.5) * 0.024;
          col += vec3(grain);

          // Dramatic starburst flash (anvil impact / thunderclap) & silence blackout
          col = mix(col, vec3(1.0, 0.96, 0.84), clamp(uFlash, 0.0, 0.85));
          col *= (1.0 - clamp(uBlackout, 0.0, 1.0));

          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }
      `,
    });

    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
    postScene.add(quad);

    return {
      rt,
      uniforms,
      render(scene, camera) {
        renderer.setRenderTarget(rt);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        renderer.render(postScene, postCam);
      },
    };
  }

  return {
    mulberry32,
    makeCanvasTex,
    paperBumpTex,
    makeAsgardFloorTex,
    makeSeaFloorTex,
    makeMaelstromFloorTex,
    makeScallopRingTex,
    makeNornsFloorTex,
    makeHallFloorTex,
    makeCardboardWallTex,
    makeWaveStripTex,
    makeCloudStripTex,
    makeVikingSailTex,
    makeTitleBannerTex,
    spiralSmokeTex,
    sparkleTex,
    flameTex,
    lightningTex,
    parchmentWipeTex,
    makeStandee,
    makeCrossTree,
    makeFoldedHouse,
    makeAccordionSail,
    makeVikingShip,
    makeConcentricRings,
    makeBifrostArch,
    createTiltShiftComposer,
  };
})();
