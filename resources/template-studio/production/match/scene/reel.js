/* Steal Like an Artist — V5 True 60fps After Effects Cinema Engine.
 * Zero frozen action stills. Zero clipping. 100% authentic SVG UI & official brand logos.
 * Full @earn.edits craft: 60fps CFD Aero Wind-Tunnel, Pitch-Black Neon Matrix -> IG Match-Cut,
 * Sunlit Oak Desk 3-Move Phone, Pure-White Google Autocomplete, Glowing Blue Timeline,
 * Sparkles + 1-Frame 1.88x Punch-In, Books + Live LED Clock 3D Occlusion, Symmetrical Diamond Word Wall,
 * Apple Notes SF-Symbols, Independent 3D Hanging Props + Foreground Swinging Phone + Invert Flash,
 * X-Star Anamorphic Flare -> iOS Camera Viewfinder + Opening Printed Clapperboard + 35mm Filmstrips!
 */
(function () {
  'use strict';
  const FPS = 60, LEAD = 0.20, TAIL = 1.15;
  const Q = new URLSearchParams(location.search);
  const CREDIT = Q.get('credit') === '1';
  const $ = (id) => document.getElementById(id);
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const inv = (a, b, v) => (b === a ? (v >= a ? 1 : 0) : clamp((v - a) / (b - a)));
  const eOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
  const eOutQuint = (t) => 1 - Math.pow(1 - t, 5);
  const eOutCub = (t) => 1 - Math.pow(1 - t, 3);
  const eInCub = (t) => t * t * t;
  const eInOut = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const eInOutQuint = (t) => (t < .5 ? 16 * Math.pow(t, 5) : 1 - Math.pow(-2 * t + 2, 5) / 2);
  const eBack = (t) => { const c1 = 1.85, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

  let W = [], TOTAL = 2822;
  const wf = (i) => Math.round((W[i].t + LEAD) * FPS);
  const s2f = (sec) => Math.round(sec * FPS);

  // ---------- crisp monochrome cinema grain (photo scenes only!) ----------
  const gc = $('grain'), gx = gc.getContext('2d'), gimg = gx.createImageData(540, 960);
  function drawGrain(f) {
    // Update at 24fps film cadence for organic analog grain feel
    const gf = Math.floor(f * 24 / FPS);
    let s = (gf + 1) * 2654435761 >>> 0;
    const d = gimg.data;
    for (let i = 0; i < d.length; i += 4) {
      s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
      const v = 128 + ((s & 255) - 128) * 0.68;
      d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
    }
    gx.putImageData(gimg, 0, 0);
  }

  // ---------- kinetic typography helpers (all frame durations scaled to 60fps!) ----------
  function stamp(el, f, f0, opt = {}) {
    const d = opt.d || 12, s0 = opt.s0 ?? 1.32, blur = opt.blur ?? 8;
    if (f < f0) { el.style.opacity = '0'; return 0; }
    const t = inv(f0, f0 + d, f), e = opt.back ? eBack(t) : eOutExpo(t);
    el.style.opacity = String(clamp(t * 2.5));
    el.style.transform = `${opt.base || ''} translateY(${lerp(opt.y0 || 0, 0, e)}px) scale(${lerp(s0, 1, e)})`;
    el.style.filter = t < 1 && blur ? `blur(${(1 - e) * blur}px)` : 'none';
    return t;
  }
  function typed(parts, f) {
    let out = '', started = false;
    for (let k = 0; k < parts.length; k++) {
      const [txt, wi] = parts[k];
      const s = wf(wi);
      if (f < s) break;
      const next = k + 1 < parts.length ? wf(parts[k + 1][1]) : s + 24;
      const dur = Math.max(4, Math.min(next - s, txt.length * 2.4));
      const n = Math.min(txt.length, Math.ceil((f - s + 1) / dur * txt.length));
      out += (started ? ' ' : '') + txt.slice(0, n);
      started = true;
    }
    return out;
  }
  function mix(a, b, t) {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const r = Math.round(lerp(pa >> 16, pb >> 16, t)), g = Math.round(lerp(pa >> 8 & 255, pb >> 8 & 255, t)), bl = Math.round(lerp(pa & 255, pb & 255, t));
    return `rgb(${r},${g},${bl})`;
  }
  function wordSpans(el, parts, f, cols = ['#b8bec2', '#0e1012'], focusBlur = 6) {
    if (!el._built) {
      el.innerHTML = parts.map(([t]) => `<span>${t}</span>`).join(' ');
      el._built = true;
    }
    const sp = el.children;
    parts.forEach(([, wi], k) => {
      const s = wf(wi), t = inv(s, s + 14, f), e = eOutExpo(t);
      sp[k].style.opacity = f < s ? '0' : String(clamp(t * 2.4));
      sp[k].style.color = t >= 1 ? cols[1] : mix(cols[0], cols[1], eOutCub(t));
      sp[k].style.transform = `translateY(${(1 - e) * 14}px) scale(${lerp(1.06, 1, e)})`;
      sp[k].style.filter = (f >= s && t < 1 && focusBlur) ? `blur(${(1 - e) * focusBlur}px)` : 'none';
    });
  }
  function rng(seed) { let s = seed >>> 0; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  // ---------- 60fps Analytical 180-degree Shutter Camera System ----------
  const bxn = $('bxn'), byn = $('byn');
  function evalCamPose(sc, f) {
    const lf = f - sc.f0, dur = Math.max(1, sc.f1 - sc.f0);
    let p;
    if (sc.pose) {
      p = sc.pose(f, sc, lf, dur);
    } else {
      const c = sc.cam || {}, u = eOutCub(inv(0, dur, lf));
      p = {
        x: lerp(...(c.x || [0, 0]), u),
        y: lerp(...(c.y || [0, 0]), u),
        s: lerp(...(c.s || [1, 1.07]), u),
        r: lerp(...(c.r || [0, 0]), u),
        rx: lerp(...(c.rx || [0, 0]), u),
        ry: lerp(...(c.ry || [0, 0]), u),
      };
    }
    let { x = 0, y = 0, s = 1, r = 0, rx = 0, ry = 0 } = p;
    // Snappy entrance kick (16 frames @ 60fps = 0.27s)
    const en = sc.enter, k = 16;
    if (en && lf >= 0 && lf < k) {
      const e = eOutExpo(lf / k);
      if (en === 'push') { s *= 1 + .16 * (1 - e); }
      if (en === 'whipL') { x += 620 * (1 - e); }
      if (en === 'whipR') { x -= 620 * (1 - e); }
      if (en === 'whipU') { y += 780 * (1 - e); }
      if (en === 'zoomOut') { s *= 1 - .18 * (1 - e); }
    }
    // Exit anticipation (7 frames @ 60fps = 0.117s)
    const ex = sc.exit, kx = 7, rem = dur - lf;
    if (ex && rem <= kx && rem >= 0) {
      const e = eInCub(1 - rem / kx);
      if (ex === 'L') { x -= 480 * e; }
      if (ex === 'U') { y -= 620 * e; }
      if (ex === 'Z') { s *= 1 + .54 * e; }
    }
    return { x, y, s, r, rx, ry };
  }

  function applyCamera(sc, f, opt = {}) {
    const c = sc.el.querySelector('.cam');
    const p = evalCamPose(sc, f);
    const pPrev = evalCamPose(sc, Math.max(sc.f0, f - 1));
    const lf = f - sc.f0;
    // Scale 60fps per-frame delta x2 so shutter velocity thresholds match 30fps shutter energy
    let vx = lf === 0 ? 0 : (p.x - pPrev.x) * 2.0;
    let vy = lf === 0 ? 0 : (p.y - pPrev.y) * 2.0;
    let vs = lf === 0 ? 0 : Math.abs(p.s - pPrev.s) * 900;
    if (lf < 3 && sc.enter === 'whipL') vx = -140;
    if (lf < 3 && sc.enter === 'whipU') vy = -170;
    if (lf < 3 && sc.enter === 'push') vs = Math.max(vs, 22);

    let x = p.x, y = p.y, s = p.s, r = p.r, rx = p.rx || 0, ry = p.ry || 0;
    if (opt.shake) { x += opt.shake[0]; y += opt.shake[1]; }

    const persp = (rx || ry) ? `perspective(1450px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) ` : '';
    c.style.transform = `${persp}translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${r.toFixed(2)}deg) scale(${s.toFixed(4)})`;

    let flt = '';
    if (opt.invert) {
      flt = 'invert(1) sepia(0.18) brightness(1.06) blur(2.5px)';
    } else if (opt.vblur && opt.vblur > 0.5) {
      byn.setAttribute('stdDeviation', `0 ${opt.vblur.toFixed(1)}`);
      flt = 'url(#by)';
    } else if (opt.rblur && opt.rblur > 0.5) {
      flt = `blur(${opt.rblur.toFixed(1)}px)`;
    } else if (Math.abs(vx) > 22 && Math.abs(vx) >= Math.abs(vy) * 1.15) {
      bxn.setAttribute('stdDeviation', `${Math.min(36, (Math.abs(vx) - 14) * 0.28).toFixed(1)} 0`);
      flt = 'url(#bx)';
    } else if (Math.abs(vy) > 22 && Math.abs(vy) > Math.abs(vx)) {
      byn.setAttribute('stdDeviation', `0 ${Math.min(36, (Math.abs(vy) - 14) * 0.28).toFixed(1)}`);
      flt = 'url(#by)';
    } else if (vs > 22) {
      flt = `blur(${Math.min(7, (vs - 18) * 0.22).toFixed(1)}px)`;
    } else {
      flt = 'none';
    }
    c.style.filter = flt;
  }

  // ---------- Helper: Draw sleek aerodynamic racing cyclist silhouette on Canvas2D (60fps LIVE pedaling!) ----------
  function drawAeroCyclist(ctx, cx, cy, scale, phase, isLead) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    const accent = isLead ? '#ff4a3d' : '#19ee68';
    const rim = isLead ? 'rgba(255,110,96,0.9)' : 'rgba(92,255,152,0.9)';
    const bodyCol = '#0b1216';

    // Ground glow / road shadow
    const sh = ctx.createRadialGradient(0, 128, 10, 0, 128, 220);
    sh.addColorStop(0, isLead ? 'rgba(255,68,54,0.22)' : 'rgba(25,238,104,0.24)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh;
    ctx.fillRect(-230, 96, 460, 68);

    // Draw spinning aero carbon wheels (rear x=-126, front x=+126, y=62, r=62)
    [-126, 126].forEach((wx) => {
      ctx.save();
      ctx.translate(wx, 62);
      // Tire & deep-section carbon rim
      ctx.beginPath();
      ctx.arc(0, 0, 62, 0, Math.PI * 2);
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#18242b';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = rim;
      ctx.stroke();
      // Spinning motion-blurred carbon spokes (rotating smoothly every 60fps frame!)
      ctx.rotate(phase * 1.85);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 53, Math.sin(a) * 53);
        ctx.strokeStyle = 'rgba(185,225,240,0.34)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
      // Rotating specular highlight arc on carbon rim
      ctx.beginPath();
      ctx.arc(0, 0, 58, 0, 0.85);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      // Hub
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.restore();
    });

    // Carbon aero frame
    ctx.strokeStyle = '#d8edf5';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-126, 62); // rear axle
    ctx.lineTo(-14, 64);  // bottom bracket
    ctx.lineTo(94, -22);  // head tube top
    ctx.lineTo(-56, -24); // seat cluster
    ctx.closePath();
    ctx.stroke();
    // Fork + seat post + drop handlebars
    ctx.beginPath();
    ctx.moveTo(94, -22); ctx.lineTo(126, 62); // aero fork
    ctx.moveTo(-56, -24); ctx.lineTo(-68, -54); // seatpost
    ctx.moveTo(-88, -56); ctx.lineTo(-48, -56); // saddle
    ctx.moveTo(94, -22); ctx.lineTo(122, -26); ctx.quadraticCurveTo(142, -20, 128, 2); // aero drops
    ctx.stroke();

    // Animated pedaling crank + legs (smooth 60fps cadence!)
    const angR = phase;
    const angL = phase + Math.PI;
    const drawLeg = (ang, alpha) => {
      const px = -14 + Math.cos(ang) * 26;
      const py = 64 + Math.sin(ang) * 26;
      // Knee IK approximation from hip (-66, -64) to pedal (px, py)
      const kx = (-66 + px) * 0.5 + 34 + Math.cos(ang) * 8;
      const ky = (-64 + py) * 0.5 - 12 + Math.sin(ang) * 10;
      ctx.strokeStyle = alpha < 1 ? 'rgba(20,34,42,0.85)' : '#111d24';
      ctx.lineWidth = 17;
      ctx.beginPath();
      ctx.moveTo(-66, -64); ctx.lineTo(kx, ky); ctx.lineTo(px, py);
      ctx.stroke();
      ctx.strokeStyle = alpha < 1 ? 'rgba(130,185,205,0.22)' : rim;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-66, -64); ctx.lineTo(kx, ky); ctx.lineTo(px, py);
      ctx.stroke();
      // Shoe
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.ellipse(px + 6, py + 2, 13, 6, 0.15, 0, Math.PI * 2);
      ctx.fill();
    };
    drawLeg(angL, 0.55); // far leg

    // Tucked aerodynamic rider torso + shoulders + arm on drops
    const breathe = Math.sin(phase * 2) * 2.5;
    ctx.fillStyle = bodyCol;
    ctx.strokeStyle = rim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-76, -54);
    ctx.quadraticCurveTo(-22, -124 + breathe, 64, -96 + breathe); // curved aero back
    ctx.lineTo(74, -68 + breathe);
    ctx.quadraticCurveTo(0, -64, -56, -42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Forearm gripping aero drops
    ctx.strokeStyle = '#15242c';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(58, -84 + breathe); ctx.lineTo(94, -36 + breathe); ctx.lineTo(126, -12);
    ctx.stroke();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Near leg
    drawLeg(angR, 1.0);

    // Aerodynamic teardrop helmet + glowing visor
    ctx.save();
    ctx.translate(88, -102 + breathe);
    ctx.rotate(0.18);
    ctx.fillStyle = '#0f1b22';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-36, -6);
    ctx.quadraticCurveTo(-8, -28, 30, -14);
    ctx.quadraticCurveTo(44, 0, 22, 16);
    ctx.quadraticCurveTo(-8, 16, -36, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Visor
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.ellipse(24, 2, 11, 5.5, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  // ---------- scene renderers ----------
  const R = {};

  // S1: Real NB3 photographic collage wall + tactile orange poster + EXACT @earn.edits 3D snap + defocused yellow/black chevron tapes!
  R.s1 = (f, sc) => {
    const cut = wf(1) - 2;
    // Frame 0 instant presence — NOTHING lands right on beat 0!
    stamp($('s1-w0'), f, Math.max(2, wf(0)), { s0: 1.24, d: 10, blur: 8 });
    stamp($('s1-w1'), f, wf(1), { s0: 1.42, d: 10, blur: 9 });
    stamp($('s1-w2'), f, wf(2), { s0: 1.42, d: 10, blur: 9 });
    const uAll = inv(sc.f0, sc.f1, f);
    $('s1-sun').style.transform = `translateX(${lerp(-180, 210, uAll)}px)`;
    const ph = $('s1-phone'), h1 = $('s1-h1'), h2 = $('s1-h2');
    if (f < cut) {
      ph.style.opacity = '0';
      h1.style.opacity = '0';
      h2.style.opacity = '0';
    } else {
      const lf = f - cut, d = Math.max(1, sc.f1 - cut), u = inv(0, d, lf);
      ph.style.opacity = String(clamp(lf / 6));
      ph.style.transform = `rotate(${lerp(-16, -11, u)}deg) translateY(${lerp(24, -18, u)}px)`;
      h1.style.opacity = '1';
      h1.style.transform = `rotate(-48deg) translateX(${lerp(260, -240, u)}px) translateY(${lerp(40, -30, u)}px)`;
      h1.style.filter = 'blur(8.5px)';
      h2.style.opacity = '0.92';
      h2.style.transform = `rotate(56deg) translateX(${lerp(-340, 120, u)}px) translateY(${lerp(-90, 40, u)}px)`;
      h2.style.filter = 'blur(5.5px)';
    }
  };

  // S2: EXACT @earn.edits 2-Stage 3D Spotify Dive (tight album art -> smooth 3D swoop down to clean white tracklist!)
  R.s2 = (f) => {
    $('s2-title').textContent = typed([['Every', 3], ['idea', 4]], f);
    const rows = [
      [$('s2-r1'), [['you', 5], ['love', 6]]],
      [$('s2-r2'), [['was', 7], ['stolen', 8]]],
      [$('s2-r3'), [['from', 9], ['somewhere', 10]]],
    ];
    rows.forEach(([el, parts], k) => {
      const started = f >= wf(parts[0][1]) - 6;
      el.style.opacity = started ? '1' : '0.18';
      el.querySelector('.t').textContent = typed(parts, f);
      const on = f >= wf(parts[0][1]) && (k === 2 || f < wf(rows[k + 1][1][0][1]));
      el.classList.toggle('active', on);
    });
    // Stage 1: Tight tilted focus on album art + "Every idea" (ZERO right clipping!)
    // Stage 2: Dramatic 60fps 3D swoop down onto tracklist 1..3!
    const swoop = eInOutQuint(inv(wf(5) - 18, wf(5) + 22, f));
    const drift = inv(wf(5) + 22, wf(10) + 20, f);
    const rx = lerp(24, 14, swoop);
    const rz = lerp(-24, -12, swoop) + drift * 2.5;
    const tx = lerp(18, 62, swoop) + drift * 14;
    const ty = lerp(285, -245, swoop) - drift * 44;
    const sc3 = lerp(1.24, 1.15, swoop) + drift * 0.05;
    $('s2-tilt').style.transform = `perspective(1750px) rotateX(${rx.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) scale(${sc3.toFixed(4)})`;
  };

  // S3: LIVE 60FPS WIN-TUNNEL CYCLING CFD SIMULATION (ZERO FROZEN STILLS!)
  const s3Streams = (() => {
    const r = rng(77), a = [];
    for (let i = 0; i < 48; i++) {
      const y = 560 + (i / 47) * 760 + (r() - 0.5) * 12;
      a.push({ y, sp: 24 + r() * 18, len: 240 + r() * 320, ph: r() * 1800, w: 1.8 + r() * 2.4, al: 0.35 + r() * 0.55 });
    }
    return a;
  })();

  R.s3 = (f, sc) => {
    const lf = f - sc.f0;
    const tSec = lf / FPS;
    $('s3-top').textContent = typed([['In', 11], ['cycling,', 12]], f);
    stamp($('s3-hud'), f, wf(14), { s0: 0.9, y0: 22, d: 14, blur: 6 });
    $('s3-w').textContent = String(Math.round(408 + Math.sin(lf * 0.22) * 14));
    $('s3-kmh').textContent = `${(48.2 + Math.sin(lf * 0.14) * 0.8).toFixed(1)} KM/H`;
    const pOn = inv(wf(13), wf(13) + 12, f);
    $('s3-pocket').style.opacity = String(pOn);
    const big = $('s3-big').children;
    [17, 18, 19].forEach((wi, k) => stamp(big[k], f, wf(wi), { s0: 1.55, y0: 26, d: 12, blur: 9 }));

    const cv = $('s3-cfd'), ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 1080, 1920);

    // Subtle precision engineering wind-tunnel grid
    ctx.strokeStyle = 'rgba(110,210,225,0.06)';
    ctx.lineWidth = 1;
    const gridScroll = (lf * 16) % 90;
    for (let x = -gridScroll; x < 1080; x += 90) {
      ctx.beginPath(); ctx.moveTo(x, 460); ctx.lineTo(x, 1400); ctx.stroke();
    }
    for (let y = 520; y <= 1360; y += 90) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1080, y); ctx.stroke();
    }

    // Road deck + rushing 60fps asphalt speed dashes
    const roadY = 1138;
    const rg = ctx.createLinearGradient(0, roadY, 0, roadY + 140);
    rg.addColorStop(0, 'rgba(32,76,88,0.45)');
    rg.addColorStop(1, 'rgba(4,12,16,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, roadY, 1080, 140);
    ctx.strokeStyle = 'rgba(130,235,245,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, roadY); ctx.lineTo(1080, roadY); ctx.stroke();

    // Rushing road markers
    ctx.fillStyle = 'rgba(140,235,245,0.38)';
    for (let i = 0; i < 9; i++) {
      const rx = 1200 - ((lf * 28 + i * 160) % 1440);
      ctx.fillRect(rx, roadY + 18, 72, 4);
    }

    // Glowing emerald slipstream pocket zone behind lead rider (x=180..540, y=820..1120)
    const pk = ctx.createRadialGradient(380, 990, 20, 380, 990, 260);
    pk.addColorStop(0, 'rgba(25,238,104,0.22)');
    pk.addColorStop(0.6, 'rgba(25,238,104,0.07)');
    pk.addColorStop(1, 'rgba(25,238,104,0)');
    ctx.fillStyle = pk;
    ctx.fillRect(100, 740, 560, 400);

    // Live 60fps CFD Airflow Streamlines curving over Lead Cyclist (cx=745, cy=990) into Trailing Cyclist's draft (cx=345, cy=990)!
    const windAmp = 0.55 + 0.45 * inv(wf(15), wf(18), f);
    ctx.lineCap = 'round';
    for (const st of s3Streams) {
      const headX = 1320 - ((lf * st.sp + st.ph) % 1740);
      const pts = 20;
      const inHit = st.y > 760 && st.y < 1120;
      ctx.beginPath();
      for (let j = 0; j <= pts; j++) {
        const px = headX + (j / pts) * st.len;
        const dx = (px - 750) / 185;
        const dy = (st.y - 965) / 185;
        const defl = Math.exp(-(dx * dx + dy * dy) * 1.4) * (st.y < 975 ? -108 : 52) * (inHit ? 1 : 0.3);
        const wake = px < 640 && inHit ? Math.sin(px * 0.024 + tSec * 14 + st.y) * 11 * Math.exp(-Math.pow((st.y - 970) / 170, 2)) : 0;
        const py = st.y + defl + wake;
        if (j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      const grad = ctx.createLinearGradient(headX, st.y, headX + st.len, st.y);
      if (inHit && headX > 560 && headX < 1040) {
        // High-pressure crimson headwind slamming into Lead Rider!
        grad.addColorStop(0, 'rgba(255,65,50,0)');
        grad.addColorStop(0.35, `rgba(255,82,66,${(st.al * windAmp).toFixed(2)})`);
        grad.addColorStop(0.75, `rgba(255,170,120,${(st.al * windAmp * 0.78).toFixed(2)})`);
        grad.addColorStop(1, 'rgba(255,170,120,0)');
      } else if (inHit && headX < 580) {
        // Calm low-pressure emerald slipstream pocket shielding Trailing Rider!
        grad.addColorStop(0, 'rgba(25,238,104,0)');
        grad.addColorStop(0.5, `rgba(25,238,104,${(st.al * windAmp * 0.82).toFixed(2)})`);
        grad.addColorStop(1, 'rgba(25,238,104,0)');
      } else {
        grad.addColorStop(0, 'rgba(130,230,245,0)');
        grad.addColorStop(0.5, `rgba(145,236,250,${(st.al * 0.52).toFixed(2)})`);
        grad.addColorStop(1, 'rgba(130,230,245,0)');
      }
      ctx.strokeStyle = grad;
      ctx.lineWidth = st.w;
      ctx.stroke();
    }

    // Draw BOTH live 60fps pedaling cyclists with subtle realistic vertical bob!
    const bob1 = Math.sin(tSec * 11) * 3;
    const bob2 = Math.sin(tSec * 9.5 + 1.3) * 2.5;
    drawAeroCyclist(ctx, 315, 1012 + bob2, 1.02, tSec * 9.5, false); // Rear drafting rider (emerald)
    drawAeroCyclist(ctx, 735, 1012 + bob1, 1.05, tSec * 11.2, true); // Lead rider fighting wind (crimson)

    // Bow-wave pressure arc right in front of Lead Rider's helmet & chest
    const bowA = 0.35 + 0.45 * windAmp + Math.sin(tSec * 18) * 0.1;
    ctx.strokeStyle = `rgba(255,75,60,${bowA.toFixed(2)})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(765, 965, 162, -0.78, 0.55);
    ctx.stroke();
  };

  // S4 + S5: EXACT @earn.edits ELEMENT-BY-ELEMENT PITCH-BLACK NEON MATRIX -> SEAMLESS INSTAGRAM POST MATCH-CUT!!
  R.s45 = (f, sc) => {
    const fMatch = wf(32) - 2; // "then passes him at the finish." -> Instagram Post Match-Cut!
    const fCap2 = wf(35) - 2;  // "at the finish." -> Exact vertical blur-snap to Line 2!

    // 1. Element-by-element @earn.edits choreography inside the live neon board (w20..w31)
    const popEl = (id, f0, dy = 110, s0 = 0.72, dur = 16) => {
      const el = $(id);
      if (f < f0) { el.style.opacity = '0'; return 0; }
      const t = eOutExpo(inv(f0, f0 + dur, f));
      el.style.opacity = String(clamp(t * 2.2));
      el.style.transform = `translateY(${lerp(dy, 0, t).toFixed(1)}px) scale(${lerp(s0, 1, t).toFixed(4)})`;
      return t;
    };

    // Beat 1 ("The one behind"): green Behind circle rises first, then vertical DRAFT pill!
    popEl('mx-behind', wf(20), 180, 0.65, 18);
    popEl('mx-draft', wf(22), 160, 0.75, 16);
    // Beat 2 ("saves up to"): vertical glowing white bar + red arrow circle rises & ROTATES (-135 -> 0 deg!)
    popEl('mx-barw', wf(23) + 2, 190, 0.85, 15);
    const tAr1 = popEl('mx-ar1', wf(24), 170, 0.78, 16);
    const rot1 = lerp(-135, 0, eOutExpo(inv(wf(24) + 6, wf(26) + 12, f)));
    $('mx-ar1').querySelector('svg').style.transform = `rotate(${rot1.toFixed(1)}deg)`;
    // Beat 3 ("thirty percent"): green SAVES pill stretches open from dot (scaleX 0.05->1, exact dense_0060 f0114-f0118!)
    const tSav = inv(wf(25) + 4, wf(27) + 4, f);
    if (f < wf(25) + 4) { $('mx-saves').style.opacity = '0'; }
    else {
      const e = eOutExpo(tSav);
      $('mx-saves').style.opacity = String(clamp(e * 3));
      $('mx-saves').style.transform = `scaleX(${lerp(0.08, 1, e).toFixed(4)})`;
    }
    // Red "-30% DRAG" pill expands right next to red arrow!
    const tDrg = inv(wf(27), wf(28) + 10, f);
    if (f < wf(27)) { $('mx-drag').style.opacity = '0'; }
    else {
      const e = eOutExpo(tDrg);
      $('mx-drag').style.opacity = String(clamp(e * 3));
      $('mx-drag').style.transform = `scaleX(${lerp(0.06, 1, e).toFixed(4)})`;
    }
    // Beat 4 ("of his energy"): bottom orange row rises + orange arrow rotates (-90 -> +45 deg!)
    popEl('mx-o1', wf(29), 120, 0.88, 14);
    popEl('mx-ar2', wf(29) + 6, 120, 0.82, 14);
    const rot2 = lerp(-90, 45, eOutExpo(inv(wf(29) + 8, wf(31) + 14, f)));
    $('mx-ar2').querySelector('svg').style.transform = `rotate(${rot2.toFixed(1)}deg)`;
    popEl('mx-os', wf(30) + 4, 120, 0.85, 14);

    // Subtle continuous pulse on live neon board
    const pulse = 1 + Math.sin((f - sc.f0) * 0.09) * 0.018;
    $('mx-behind').style.boxShadow = `0 0 ${(48 * pulse).toFixed(0)}px rgba(89,255,28,.88), 0 0 110px rgba(89,255,28,.30)`;

    // 2. SEAMLESS MATCH-CUT: Full-bleed pitch-black S4 -> Pure-white Instagram Feed Post S5!
    const mT = eOutExpo(inv(fMatch, fMatch + 16, f));
    const bgStage = mT < 0.02 ? '#020708' : `rgb(${Math.round(lerp(2, 244, mT))},${Math.round(lerp(7, 245, mT))},${Math.round(lerp(8, 246, mT))})`;
    const bgCard = mT < 0.02 ? '#020708' : `rgb(${Math.round(lerp(2, 255, mT))},${Math.round(lerp(7, 255, mT))},${Math.round(lerp(8, 255, mT))})`;
    $('ig-stage').style.background = bgStage;
    $('ig-card').style.background = bgCard;
    $('ig-head').style.opacity = String(inv(fMatch + 2, fMatch + 14, f));
    $('ig-foot').style.opacity = String(inv(fMatch + 2, fMatch + 14, f));

    // Live Instagram caption typing (exact @earn.edits f0168-f0218!)
    $('ig-t1').textContent = typed([['PASSES', 33], ['HIM', 34]], f);
    const c2On = f >= fCap2;
    $('ig-cap2').style.opacity = c2On ? '1' : '0';
    $('ig-t2').textContent = typed([['AT', 35], ['THE', 36], ['FINISH!', 37]], f);

    // Exact @earn.edits f0188 4-frame vertical optical motion-blur snap right between Line 1 and Line 2!
    let vblur = 0;
    if (f >= fCap2 - 3 && f <= fCap2 + 2) {
      vblur = 28 * (1 - Math.abs(f - fCap2) / 3.5);
    }
    return { vblur };
  };

  // S6: 60FPS AERO OVERTAKE & SLIPSTREAM PRISM
  const s6Lines = (() => {
    const r = rng(21), a = [];
    for (let i = 0; i < 40; i++) a.push({ y: 180 + r() * 1560, len: 240 + r() * 580, sp: 46 + r() * 64, ph: r() * 1900, w: 1.4 + r() * 3.2, o: 0.16 + r() * 0.46, em: i % 3 === 0 });
    return a;
  })();

  R.s6 = (f, sc) => {
    const lf = f - sc.f0;
    stamp($('s6-small'), f, wf(38), { s0: 1.14, y0: 18, d: 12, blur: 6 });
    const word = $('s6-word'), txt = 'SLIPSTREAM';
    if (!word._b) {
      const ctx = document.createElement('canvas').getContext('2d'); ctx.font = '152px Imp';
      let x = 0; const xs = []; for (const ch of txt) { xs.push(x); x += ctx.measureText(ch).width; }
      const off = (1080 - x) / 2;
      word.innerHTML = [...txt].map((ch, i) =>
        `<span class="G2" data-i="${i}" data-g="3" style="left:${off + xs[i]}px">${ch}</span>` +
        `<span class="G" data-i="${i}" data-g="2" style="left:${off + xs[i]}px">${ch}</span>` +
        `<span class="G" data-i="${i}" data-g="1" style="left:${off + xs[i]}px">${ch}</span>` +
        `<span class="L" data-i="${i}" style="left:${off + xs[i]}px">${ch}</span>`
      ).join('');
      word._b = 1;
    }
    const s0 = wf(40);
    for (const sp of word.children) {
      const i = +sp.dataset.i, g = +(sp.dataset.g || 0);
      const st = s0 + i * 2.1 - 4, t = eOutExpo(inv(st, st + 18, f - g * 2.2));
      const drift = -Math.max(0, f - (s0 + 30)) * 0.28;
      sp.style.transform = `translateX(${((1 - t) * 960 + drift).toFixed(1)}px)`;
      if (g) sp.style.opacity = String(f < st ? 0 : (0.36 / g) * (1 - inv(st + 16, st + 40, f) * 0.72));
      else sp.style.opacity = f < st ? '0' : '1';
      if (!g) sp.style.filter = t < 1 ? `blur(${((1 - t) * 10).toFixed(1)}px)` : 'none';
    }
    const cv = $('s6-fx'), ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 1080, 1920);
    ctx.lineCap = 'round';
    for (const L of s6Lines) {
      const x = 1400 - ((lf * L.sp + L.ph) % 2100);
      const grad = ctx.createLinearGradient(x, L.y, x + L.len, L.y);
      const rgb = L.em ? '25,238,104' : '110,238,230';
      grad.addColorStop(0, `rgba(${rgb},0)`);
      grad.addColorStop(0.5, `rgba(${rgb},${L.o.toFixed(2)})`);
      grad.addColorStop(1, `rgba(${rgb},0)`);
      ctx.strokeStyle = grad; ctx.lineWidth = L.w;
      ctx.beginPath(); ctx.moveTo(x, L.y); ctx.lineTo(x + L.len, L.y); ctx.stroke();
    }
    // Live slingshot overtake telemetry path below SLIPSTREAM (y=1180)
    const u = eInOutQuint(inv(0, sc.f1 - sc.f0, lf));
    const xLead = lerp(340, 680, u);
    const xPass = lerp(210, 865, u);
    const yPass = 1205 - Math.sin(u * Math.PI) * 95;
    // Track line
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(150, 1205); ctx.lineTo(930, 1205); ctx.stroke();
    // Glowing emerald overtake arc trail
    ctx.strokeStyle = 'rgba(25,238,104,0.65)'; ctx.lineWidth = 4;
    ctx.beginPath();
    for (let s = 0; s <= 24; s++) {
      const uu = (s / 24) * u;
      const px = lerp(210, 865, uu), py = 1205 - Math.sin(uu * Math.PI) * 95;
      if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    // Finish tick
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.setLineDash([8, 8]); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(810, 1100); ctx.lineTo(810, 1270); ctx.stroke(); ctx.setLineDash([]);
    // Rider dots
    ctx.fillStyle = '#ff4a3d'; ctx.beginPath(); ctx.arc(xLead, 1205, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#19ee68'; ctx.shadowColor = '#19ee68'; ctx.shadowBlur = 22;
    ctx.beginPath(); ctx.arc(xPass, yPass, 14, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  };

  // S7: Ultra-clean Apple White Breath (ZERO cheesy green bar!)
  R.s7 = (f) => {
    wordSpans($('s7-line'), [['And', 41], ['business', 42], ['works', 43], ['the', 44], ['same', 45], ['way.', 46]], f, ['#b6bcbf', '#0e1012'], 6);
  };

  // S8: Warm Sunlit Oak Desk + Pixel-Locked Titanium iPhone + Floating Sun Bokeh + EXACT @earn.edits 3-Move Camera!
  const s8Dust = (() => {
    const r = rng(88), a = [];
    for (let i = 0; i < 16; i++) a.push({ x: r() * 1080, y: r() * 1920, rad: 18 + r() * 56, vx: 0.25 + r() * 0.45, vy: -0.18 + r() * 0.36, al: 0.08 + r() * 0.16 });
    return a;
  })();

  R.s8 = (f, sc) => {
    const lf = f - sc.f0;
    // Warm sunlit lens dust bokeh orbs drifting gently over wood desk
    const cv = $('s8-bokeh'), ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 1080, 1920);
    for (const d of s8Dust) {
      const px = (d.x + lf * d.vx) % 1160 - 40;
      const py = (d.y + lf * d.vy + 1920) % 1920;
      const g = ctx.createRadialGradient(px, py, 2, px, py, d.rad);
      g.addColorStop(0, `rgba(255,232,178,${d.al.toFixed(2)})`);
      g.addColorStop(0.6, `rgba(255,212,140,${(d.al * 0.4).toFixed(2)})`);
      g.addColorStop(1, 'rgba(255,212,140,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, d.rad, 0, Math.PI * 2); ctx.fill();
    }

    const n1 = $('s8-n1'), n2 = $('s8-n2');
    const t1 = eBack(inv(wf(48) - 4, wf(48) + 14, f));
    const t2 = eBack(inv(wf(50) - 2, wf(50) + 14, f));
    n1.style.opacity = f >= wf(48) - 4 ? '1' : '0';
    n1.style.transform = `translateY(${(lerp(-90, 0, t1) + t2 * 92).toFixed(1)}px) scale(${lerp(0.86, 1, t1).toFixed(4)})`;
    // Live typing inside Snapchat notification while zoomed in!
    const msg = 'We invented Stories.';
    const nChars = Math.min(msg.length, Math.max(0, Math.ceil(inv(wf(48) + 2, wf(49) + 22, f) * msg.length)));
    $('s8-nx1').textContent = msg.slice(0, nChars);
    n2.style.opacity = f >= wf(50) - 2 ? '1' : '0';
    n2.style.transform = `translateY(${lerp(-90, 0, t2).toFixed(1)}px) scale(${lerp(0.86, 1, t2).toFixed(4)})`;

    // White hand-drawn curved arrow + "Stories" in LEFT wood margin (ZERO overlap with phone!)
    const hand = $('s8-hand'), ht = inv(wf(50) - 2, wf(50) + 24, f);
    const fadeHand = 1 - inv(wf(51) + 4, wf(51) + 18, f);
    hand.style.opacity = f >= wf(50) - 2 ? String(clamp(ht * 2) * fadeHand) : '0';
    const ar = $('s8-arrow');
    if (!ar._len) { ar._len = ar.getTotalLength(); ar.style.strokeDasharray = ar._len; }
    ar.style.strokeDashoffset = String(ar._len * (1 - eOutCub(ht)));

    // 3D blue iMessage bubble popping directly off the RIGHT side of the phone + red underline on "copied it."!
    stamp($('s8-bubble'), f, wf(51) - 4, { s0: 0.35, d: 14, back: true, blur: 0 });
    const rl = $('s8-redline');
    if (!rl._len) { rl._len = rl.getTotalLength(); rl.style.strokeDasharray = rl._len; }
    rl.style.strokeDashoffset = String(rl._len * (1 - eOutCub(inv(wf(51) + 14, wf(52) + 20, f))));
  };

  // S10: Zero-Clipping Apple Keynote Race Card with Live 166M Overtake Benchmark!
  R.s10 = (f) => {
    $('s10-title').textContent = typed([['Within', 53], ['a', 54], ['year,', 55]], f);
    const s1Grow = eOutExpo(inv(wf(53) + 4, wf(55) + 18, f));
    $('s10-f1').style.width = `${(66.4 * s1Grow).toFixed(2)}%`;
    $('s10-v1').textContent = `${Math.round(166 * s1Grow)}M`;
    const g = eOutCub(inv(wf(56), wf(62) + 10, f));
    $('s10-f2').style.width = `${(g * 100).toFixed(2)}%`;
    $('s10-v2').textContent = `${Math.round(250 * g)}M`;
    // Live vertical 166M dashed overtake benchmark snaps in right as Instagram passes 166M!
    const passed = inv(0.62, 0.72, g);
    $('s10-bench').style.opacity = String(passed);
    const dim = inv(wf(62) + 4, wf(63) + 14, f);
    $('s10-r1').style.opacity = String(1 - dim * 0.54);
    stamp($('s10-badge'), f, wf(63) - 4, { s0: 0.3, d: 14, back: true, blur: 0 });
    const ct = eOutCub(inv(wf(53), wf(65), f));
    $('s10-card').style.transform = `perspective(2400px) rotateX(${lerp(9, 0, ct).toFixed(2)}deg)`;
  };

  // S11: 100% Authentic Pure-White Google.com + Connected Expanding Autocomplete Dropdown!
  R.s11 = (f) => {
    const t = typed([['Google', 66], ["wasn't", 67], ['the', 68], ['first', 69], ['search', 70], ['engine', 71]], f);
    $('s11-t').innerHTML = t.replace(/&/g, '&amp;') + '<i class="cur"></i>';
    // Expand connected autocomplete dropdown directly inside the unified Google search box!
    const dT = eOutExpo(inv(wf(69) - 2, wf(70) + 14, f));
    const drop = $('s11-drop');
    drop.style.maxHeight = `${Math.round(dT * 520)}px`;
    drop.style.opacity = String(clamp(dT * 2.5));
    [0, 1, 2, 3].forEach((k) => {
      stamp($('s11-r' + k), f, wf(69) + k * 7, { s0: 0.96, y0: 18, d: 12, blur: 3 });
    });
  };

  // S12: @earn.edits Glowing Blue Social Timeline (ZERO CLIPPING + ALL 4 NODES COMPLETE + SLIDE-UP EXIT!)
  R.s12 = (f, sc) => {
    wordSpans($('s12-title'), [['Facebook', 72], ["wasn't", 73], ['the', 74], ['first', 75], ['social', 76], ['network.', 77]], f, ['#b8c0c8', '#0e1114'], 5);
    // Calibrated so ALL 4 nodes complete cleanly BEFORE f1 - 24 (full readable hold of Facebook #4 blue!)
    const span = Math.max(40, wf(77) - wf(72));
    const hits = [wf(72) + 4, wf(72) + Math.round(span * 0.34), wf(72) + Math.round(span * 0.68), wf(77) + 2];
    hits.forEach((h, k) => $('s12-r' + (k + 1)).classList.toggle('on', f >= h));
    let prog = 0;
    hits.forEach((h, k) => { prog = Math.max(prog, (k / 3) * eOutCub(inv(h, h + 14, f))); });
    $('s12-line').style.height = `${(prog * 100).toFixed(1)}%`;
    // Exact @earn.edits f0586-f0591 clean upward slide-off exit!
    const exT = eInCub(inv(sc.f1 - 12, sc.f1, f));
    $('s12-wrap').style.transform = `translateY(${(-exT * 1450).toFixed(1)}px)`;
  };

  // S13: EXACT @earn.edits 2-Beat Sparkles + 1-FRAME 1.88x PUNCH-IN + Wavy Green Squiggle!
  R.s13 = (f) => {
    const sw = wf(84) - 2; // "The copier" -> instant hard beat-cut to glowing green sparkles!
    const punch = wf(86) - 2; // "rides it." -> instant 1-frame 1.88x punch-in!
    const a = $('s13a'), b = $('s13b');
    wordSpans(a, [['The', 78], ['innovator', 79], ['pays', 80], ['for', 81], ['the', 82], ['wind.', 83]], f, ['#b8bec2', '#0e1012'], 6);
    if (f < sw) {
      a.style.opacity = '1'; b.style.opacity = '0';
      [1, 2, 3, 4].forEach(k => $('s13-st' + k).style.opacity = '0');
      return;
    }
    a.style.opacity = '0';
    b.style.opacity = '1';
    // Animate wavy green squiggle under "rides it." right after 1-frame punch-in!
    const sq = $('s13-sq');
    if (!sq._len) { sq._len = sq.getTotalLength(); sq.style.strokeDasharray = sq._len; }
    sq.style.strokeDashoffset = String(sq._len * (1 - eOutCub(inv(punch + 2, punch + 24, f))));

    // 4 spinning glowing neon-green 4-point sparkles (2 giant FG + 2 crisp mid)
    const lf = f - sw;
    const stConf = [
      [1, 0, 1.0, 0.55],
      [2, 2, 1.0, -0.48],
      [3, 1, 1.0, 0.85],
      [4, 4, 1.0, -0.75],
    ];
    for (const [k, dl, scMul, spd] of stConf) {
      const st = $('s13-st' + k);
      const t = inv(sw + dl, sw + dl + 14, f);
      // Giant outer stars hide cleanly on punch-in (matching dense_0600 f0638 where only mid/small stars remain!)
      const hideOnPunch = (k <= 2 && f >= punch) ? 0 : 1;
      st.style.opacity = f < sw + dl ? '0' : String(hideOnPunch);
      st.style.transform = `scale(${(eBack(t) * scMul).toFixed(3)}) rotate(${(lf * spd).toFixed(1)}deg)`;
    }
  };

  // S14: STUDIO BOOKS + LIVE 7-SEGMENT LED CLOCK + 3D BOOK-OCCLUDED TYPE (EXACT @earn.edits dense_0360!)
  const s14Dust = (() => {
    const r = rng(144), a = [];
    for (let i = 0; i < 18; i++) a.push({ x: r() * 1080, y: r() * 1050, rad: 20 + r() * 68, vx: -0.2 + r() * 0.4, vy: -0.35 - r() * 0.35, al: 0.06 + r() * 0.14 });
    return a;
  })();

  R.s14 = (f, sc) => {
    const lf = f - sc.f0;
    // Soft warm amber bokeh orbs rising gently in upper dark studio void
    const cv = $('s14-bokeh'), ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 1080, 1920);
    for (const d of s14Dust) {
      const px = (d.x + lf * d.vx + 1080) % 1080;
      const py = (d.y + lf * d.vy + 1100) % 1100;
      const g = ctx.createRadialGradient(px, py, 2, px, py, d.rad);
      g.addColorStop(0, `rgba(255,195,120,${d.al.toFixed(2)})`);
      g.addColorStop(1, 'rgba(255,175,90,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, d.rad, 0, Math.PI * 2); ctx.fill();
    }
    // Live glowing red-orange 7-segment LED counter inside oval clock glass!
    // Counts up fast 00:00 -> 00:59 then locks onto "00:01" on "one person", flashes "01" bright red on "theft."!
    const fOne = wf(91), fTheft = wf(94);
    let dig = '00:00';
    if (f < fOne) {
      const cnt = Math.min(59, Math.floor(inv(sc.f0, fOne, f) * 59));
      dig = `00:${String(cnt).padStart(2, '0')}`;
    } else if (f < fTheft) {
      dig = '00:01';
    } else {
      dig = '00:01';
    }
    const ledEl = $('s14-digits');
    ledEl.textContent = dig;
    ledEl.style.color = f >= fTheft ? '#ff2b1a' : '#ff5a22';
    ledEl.style.textShadow = f >= fTheft
      ? '0 0 24px rgba(255,40,24,1), 0 0 60px rgba(255,30,15,.85)'
      : '0 0 18px rgba(255,90,34,.95), 0 0 42px rgba(255,65,20,.65)';

    // 3D Typography rising UP FROM BEHIND the book stack (masked by clock_books_fg.png!)
    const rise = (id, f0, yStart = 210, dur = 20) => {
      const el = $(id);
      if (f < f0) { el.style.opacity = '0'; return; }
      const t = eOutExpo(inv(f0, f0 + dur, f));
      el.style.opacity = String(clamp(t * 2.2));
      el.style.transform = `translateY(${lerp(yStart, 0, t).toFixed(1)}px)`;
    };
    rise('s14-w1', wf(88), 160, 18);
    rise('s14-w2', wf(91), 220, 18);
    if (f >= fTheft) {
      const t = eOutExpo(inv(fTheft, fTheft + 14, f));
      $('s14-w3').style.opacity = String(clamp(t * 2.5));
      $('s14-w3').style.transform = `translateY(${lerp(240, 0, t).toFixed(1)}px) scale(${lerp(1.22, 1, t).toFixed(4)})`;
    } else {
      $('s14-w3').style.opacity = '0';
    }
  };

  // S15: EXACT @earn.edits SYMMETRICAL FOREST-GREEN DIAMOND WORD WALL (DEAD-CENTER AT x=540px, ZERO BLANK GAPS!)
  R.s15 = (f, sc) => {
    const cam = $('s15-cam');
    if (!cam._b) {
      let h = '';
      // 15 dead-level rows centered around x=540px! Rows 5..9 form exact symmetrical green diamond:
      // r5: copy | r6: ten | r7 (center): research | r8: ten | r9: copy
      const diamond = { 5: 'copy', 6: 'ten', 7: 'research', 8: 'ten', 9: 'copy' };
      for (let i = 0; i < 15; i++) {
        const y = -20 + i * 130;
        const dWord = diamond[i];
        let row = '';
        if (dWord) {
          // Flex-centered: equal-width side spans guarantee <span class="d"> sits at EXACT x = 540px!
          const L = 'copy ten &nbsp; research &nbsp; copy ten';
          const R = 'copy ten &nbsp; research &nbsp; copy ten';
          row = `<span>${L}</span><span class="d" data-dr="${i}">${dWord}</span><span>${R}</span>`;
        } else {
          const seq = i % 2 === 0
            ? 'copy ten &nbsp; research &nbsp; copy ten &nbsp; research &nbsp; copy ten &nbsp; research &nbsp; copy ten'
            : 'research &nbsp; copy ten &nbsp; research &nbsp; copy ten &nbsp; research &nbsp; copy ten &nbsp; research';
          row = `<span>${seq}</span>`;
        }
        const blur = Math.abs(i - 7) <= 2 ? 0 : Math.min(7.0, (Math.abs(i - 7) - 2) * 1.65);
        h += `<div class="wrow" data-i="${i}" style="top:${y}px;filter:blur(${blur}px)">${row}</div>`;
      }
      cam.innerHTML = h; cam._b = 1;
    }
    const lf = f - sc.f0;
    for (const row of cam.children) {
      const i = +row.dataset.i;
      const st = Math.abs(i - 7) * 1.3;
      row.style.opacity = String(clamp((lf - st) / 5));
      const isDiamond = i >= 5 && i <= 9;
      // Keep center diamond dead-centered at 0px while outer rows subtly counter-scroll!
      const dx = isDiamond ? 0 : ((i % 2 ? 1 : -1) * lf * 1.35);
      row.style.transform = `translateX(${dx.toFixed(1)}px)`;
    }
  };

  // S16: Pure-White Apple Notes with Authentic SF-Symbols + Stagger-Pop UI Entrance + Safe Centered Zoom!
  R.s16 = (f, sc) => {
    const lf = f - sc.f0;
    // Exact @earn.edits stagger-pop entrance of Notes chrome (f0396-f0402)
    stamp($('s16-stat'), f, sc.f0 + 1, { s0: 0.96, y0: -12, d: 10, blur: 0 });
    stamp($('s16-nav'), f, sc.f0 + 3, { s0: 0.95, y0: -10, d: 10, blur: 0 });
    stamp($('s16-title'), f, sc.f0 + 5, { s0: 0.96, y0: 14, d: 12, blur: 3 });
    stamp($('s16-tool'), f, sc.f0 + 4, { s0: 0.95, y0: 24, d: 12, blur: 0 });

    const t = typed([['Steal', 99], ['the', 100], ['thinking,', 101], ['not', 102], ['the', 103], ['look.', 104]], f);
    const i = t.indexOf('thinking');
    let html = t.replace(/&/g, '&amp;');
    if (i >= 0) {
      const mk = eOutCub(inv(wf(102) - 4, wf(102) + 16, f)) * 100;
      const end = Math.min(t.length, i + 8);
      html = t.slice(0, i) + `<span class="mk" style="background-size:${mk.toFixed(1)}% 100%">${t.slice(i, end)}</span>` + t.slice(end);
    }
    $('s16-t').innerHTML = html;
    $('s16-c').style.opacity = (Math.floor(lf / 16) % 2 === 0 || t.length < 33) ? '1' : '0';
  };

  // S17: Independent 3D Hanging Props + Foreground Swinging Coiled Phone + 2-Frame Warm Invert Flash!
  R.s17 = (f, sc) => {
    const lf = f - sc.f0;
    const rm = $('s17-remix');
    if (!rm._b) { rm.innerHTML = [...'REMIX'].map(c => `<span>${c}</span>`).join(''); rm._b = 1; }
    const sw = wf(107) - 2; // "Make it" -> 2-frame warm cream invert flash!
    // Out-of-order letter slam right from frame 1 (ZERO empty opening second!)
    const order = [2, 0, 4, 1, 3];
    [...rm.children].forEach((sp, k) => stamp(sp, f, sc.f0 + 2 + order[k] * 2.4, { s0: 1.65, d: 10, blur: 10, y0: -28 }));

    // Shift REMIX up & slightly blur when MAKE IT slams in (exact dense_0720 f0747-f0760!)
    const up = eOutExpo(inv(sw, sw + 14, f));
    const yoursT = eOutExpo(inv(wf(109) - 2, wf(109) + 10, f));
    rm.style.transform = `translateY(${(-up * 165).toFixed(1)}px) rotate(${(-yoursT * 6).toFixed(2)}deg) scale(${(1 - up * 0.36).toFixed(4)})`;
    rm.style.filter = yoursT > 0.1 ? `blur(${(yoursT * 5.5).toFixed(1)}px)` : (up > 0 && up < 1 ? `blur(${((1 - up) * 4).toFixed(1)}px)` : 'none');

    stamp($('s17-m1'), f, sw + 2, { s0: 1.45, d: 10, blur: 9 });
    stamp($('s17-m2'), f, wf(108), { s0: 1.45, d: 10, blur: 9 });
    $('s17-make').style.transform = `rotate(${(-yoursT * 6).toFixed(2)}deg) translateY(${(-yoursT * 36).toFixed(1)}px)`;
    $('s17-make').style.filter = yoursT > 0.1 ? `blur(${(yoursT * 5.5).toFixed(1)}px)` : 'none';

    // GIANT BOLD YELLOW "YOURS" slamming right OVER MAKE IT — BEHIND the swinging glossy phone!
    stamp($('s17-yours'), f, wf(109) - 2, { s0: 2.25, d: 12, blur: 11, back: true, base: 'rotate(-4.5deg)' });

    // INDEPENDENT 3D PROPS MOTION: spinning CD, floating camera, swinging FOREGROUND phone!
    $('s17-cd').style.transform = `rotate(${(lf * 0.45).toFixed(2)}deg) translateY(${(Math.sin(lf * 0.05) * 14).toFixed(1)}px)`;
    $('s17-cam').style.transform = `translate(${(Math.sin(lf * 0.04) * 10).toFixed(1)}px, ${(Math.cos(lf * 0.055) * 14).toFixed(1)}px) rotate(${(Math.sin(lf * 0.035) * 3.2).toFixed(2)}deg)`;
    const swing = Math.sin(lf * 0.068) * 7.5 + (f >= sw ? Math.exp(-(f - sw) * 0.07) * 9.0 : 0);
    // Shift phone slightly left (-55px) so the glossy handset physically swings RIGHT ACROSS the right edge of REMIX/YOURS!
    $('s17-phone').style.transform = `translateX(${(-58 + Math.sin(lf * 0.068) * 18).toFixed(1)}px) rotate(${swing.toFixed(2)}deg)`;

    // Radial zoom-blur implosion in last 8 frames before X-Star Flare!
    const rem = sc.f1 - f;
    const rblur = rem <= 8 ? (9 - rem) * 2.2 : 0;
    // Exact @earn.edits 2-frame (4 frames @ 60fps = 67ms) warm cream inverted color-flash on MAKE IT!
    const invert = f >= sw && f < sw + 4;
    return { invert, rblur };
  };

  // S18: X-STAR FLARE -> AUTHENTIC iOS CAMERA VIEWFINDER + OPENING PRINTED CLAPPERBOARD + 35MM FILMSTRIPS + FINALE!
  const FS_THUMBS = [
    `<div style="width:100%;height:100%;background:linear-gradient(145deg,#cf5022,#8e2508);display:flex;align-items:center;justify-content:center;font:36px/.9 Imp;color:#110400;text-align:center">NOTHING<br>ORIGINAL</div>`,
    `<div style="width:100%;height:100%;background:#0a1214;display:flex;flex-direction:column;justify-content:center;padding:18px;gap:8px"><div style="display:flex;gap:8px;align-items:center"><i style="width:36px;height:36px;border-radius:50%;background:#59ff1c;box-shadow:0 0 14px #59ff1c;display:block"></i><i style="height:30px;flex:1;border-radius:16px;border:3px solid #ff2414;display:block"></i></div><div style="font:700 18px Mono;color:#59ff1c">-30% DRAG</div></div>`,
    `<div style="width:100%;height:100%;background:#ffffff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px"><img src="../assets/logos/google_wordmark.svg" style="height:34px"><div style="width:185px;height:24px;border-radius:12px;border:1.5px solid #dfe1e5"></div></div>`,
    `<div style="width:100%;height:100%;background:#eeeeec;display:flex;align-items:center;justify-content:center;gap:16px"><img src="../assets/logos/snapchat.svg" style="width:52px;height:52px;border-radius:12px"><img src="../assets/logos/instagram.svg" style="width:52px;height:52px;border-radius:12px"></div>`,
  ];

  R.s18 = (f, sc) => {
    const lf = f - sc.f0;
    const fOpen = wf(113) - 6;  // "Great" -> Rainbow top clap-stick opens upward!
    const fLift = wf(114) + 8;  // "artists" -> Clapperboard zooms out & slides up to top half of viewfinder!
    const fSteal = wf(115) - 2; // "steal." -> Massive bold white finale slams in!

    // 1. Exact @earn.edits X-Star Anamorphic Flare transition at start of S18 (first 12 frames = 0.20s!)
    const xf = $('xflare');
    if (lf < 12) {
      xf.style.opacity = '1';
      const u = lf / 12;
      xf.querySelector('.xf-d1').style.opacity = lf < 4 ? String(1 - lf / 4) : '0';
      xf.querySelector('.xf-d2').style.opacity = lf < 4 ? String(1 - lf / 4) : '0';
      xf.querySelector('.xf-h').style.transform = `scaleX(${lerp(1.0, 0.04, eOutCub(u)).toFixed(3)}) scaleY(${lerp(1.4, 0.3, u).toFixed(2)})`;
      xf.querySelector('.xf-core').style.transform = `scale(${lerp(1.3, 0.0, eOutCub(u)).toFixed(3)})`;
      xf.querySelector('.xf-core').style.opacity = String(1 - u);
    } else {
      xf.style.opacity = '0';
    }

    // 2. Smooth camera exposure fade-up onto the real printed clapperboard (lf 12..34)
    const exp = lerp(0.08, 1.0, eOutCub(inv(12, 34, lf)));
    $('s18-stage').style.filter = `brightness(${exp.toFixed(3)})`;

    // 3. Red gaffer-tape strip typing "Good artists copy." across SCENE header!
    const tapeEl = $('s18-tape');
    tapeEl.style.opacity = String(inv(18, 28, lf));
    $('s18-ttxt').textContent = typed([['Good', 110], ['artists', 111], ['copy.', 112]], f);

    // 4. TWO authentic 35mm sprocket-hole filmstrips bouncing onto the slate cycling reel flashbacks!
    const fs1 = $('s18-fs1'), fs2 = $('s18-fs2');
    stamp(fs1, f, wf(111) - 4, { s0: 0.45, y0: 90, d: 14, back: true, blur: 4, base: 'rotate(-8deg)' });
    stamp(fs2, f, wf(112) - 4, { s0: 0.45, y0: 90, d: 14, back: true, blur: 4, base: 'rotate(6deg)' });
    // Cycle live flashback thumbnails smoothly every 16 frames!
    const idx1 = Math.floor(lf / 18) % FS_THUMBS.length;
    const idx2 = (idx1 + 2) % FS_THUMBS.length;
    if (fs1._idx !== idx1) { $('s18-w1').innerHTML = FS_THUMBS[idx1]; fs1._idx = idx1; }
    if (fs2._idx !== idx2) { $('s18-w2').innerHTML = FS_THUMBS[idx2]; fs2._idx = idx2; }

    // 5. Rainbow top clap-stick HINGES SMOOTHLY OPEN TO -21deg revealing glowing cursive handwriting + red underline!
    const openT = eOutExpo(inv(fOpen, fOpen + 22, f));
    $('s18-stick').style.transform = `rotate(${lerp(0, -21, openT).toFixed(2)}deg)`;
    const handEl = $('s18-hand');
    if (f >= fOpen + 6) {
      handEl.style.opacity = '1';
      const txt = 'Steal Like an Artist';
      const nc = Math.min(txt.length, Math.ceil(inv(fOpen + 6, fOpen + 36, f) * txt.length));
      $('s18-htxt').textContent = txt.slice(0, nc);
      $('s18-rline').style.width = `${(eOutCub(inv(fOpen + 18, fOpen + 42, f)) * 100).toFixed(1)}%`;
    } else {
      handEl.style.opacity = '0';
    }

    // 6. Clapperboard smoothly zooms out & lifts to top half of camera viewfinder (exact dense_1020 f1036-f1048!)
    const lift = eInOutQuint(inv(fLift, fLift + 24, f));
    $('s18-stage').style.transform = `translateY(${(-lift * 330).toFixed(1)}px) scale(${lerp(1.02, 0.68, lift).toFixed(4)})`;

    // 7. Massive bold white finale "Great artists steal." slams cleanly into open lower half of viewfinder!
    const fin = $('s18-final');
    fin.style.opacity = f >= fLift + 6 ? '1' : '0';
    const fa = $('s18-fa').children;
    stamp(fa[0], f, fLift + 6, { s0: 1.25, y0: 18, d: 12, blur: 6 });
    stamp(fa[1], f, fLift + 12, { s0: 1.25, y0: 18, d: 12, blur: 6 });
    stamp($('s18-fb'), f, fSteal, { s0: 1.55, d: 14, blur: 12, back: true });
    stamp($('s18-sub'), f, fSteal + 18, { s0: 1.0, y0: 14, d: 14, blur: 4 });
    const cr = $('studio');
    if (CREDIT) { cr.style.display = 'block'; stamp(cr, f, fSteal + 22, { s0: 1, y0: 10, d: 12, blur: 3 }); }

    // Camera shutter press right on "steal."!
    const pr = inv(fSteal + 2, fSteal + 12, f);
    $('s18-sh').querySelector('i').style.transform = `scale(${(1 - Math.sin(pr * Math.PI) * 0.16).toFixed(3)})`;
  };

  // ---------- Master 60fps Multi-Beat Camera Timeline ----------
  let SCENES = [];
  function build() {
    const S = (id, w0, enter, cam, exit, vig = 1, pose = null) => ({ id, el: $(id), w0, enter, cam, exit, vig, pose });
    SCENES = [
      // S1: Editorial collage drift -> HARD 1-frame 3D perspective snap on "is" (exact @earn.edits f0023!)
      S('s1', 0, null, null, null, 0.9, (f, sc) => {
        const cut = wf(1) - 2;
        if (f < cut) {
          const u = inv(sc.f0, cut, f);
          return { x: 0, y: lerp(14, -14, u), s: lerp(0.95, 1.12, u), r: lerp(-1.5, 0.5, u) };
        }
        const lf = f - cut, d = Math.max(1, sc.f1 - cut), e = eOutExpo(inv(0, 12, lf)), u = inv(0, d, lf);
        return {
          x: lerp(-10, -28, u),
          y: lerp(-22, -48, u),
          s: lerp(1.56, 1.42, e) + u * 0.08,
          r: lerp(-12, -8.5, u),
          rx: lerp(11, 5, u),
          ry: lerp(-16, -9, u),
        };
      }),

      // S2: Spotify 3D 2-stage dive
      S('s2', 3, 'whipL', { s: [1.0, 1.06], r: [-0.6, 1.0] }, null, 0.75),

      // S3: Live 60fps Aero Wind-Tunnel Cycling — SAFE zero-clipping push-in onto live pedaling cyclists!
      S('s3', 11, 'push', null, null, 0.65, (f, sc, lf, dur) => {
        const zIn = eInOutQuint(inv(wf(15) - 8, wf(17) + 10, f));
        const u = inv(0, dur, lf);
        return {
          x: lerp(14, -14, zIn),
          y: lerp(10, -14, u),
          s: lerp(1.00, 1.07, zIn) + u * 0.02,
          r: lerp(-0.3, 0.5, zIn),
        };
      }),

      // S4 + S5 SEAMLESS MATCH-CUT: Starts zoomed tight on rising neon Behind circle -> zooms out across board -> MATCH-CUTS into Instagram Post -> SAFE punch-in on typing caption!
      S('s45', 20, null, null, 'L', 0, (f, sc) => {
        const fMatch = wf(32) - 2;
        const fPunch = wf(33) - 6;
        const fCap2 = wf(35) - 2;
        if (f < fMatch) {
          const pull = eInOutQuint(inv(wf(22), wf(29) + 14, f));
          const u = inv(sc.f0, fMatch, f);
          return {
            x: lerp(24, 0, pull),
            y: lerp(165, 0, pull) + lerp(12, -10, u),
            s: lerp(1.62, 1.18, pull) + u * 0.02,
            r: lerp(-2.2, 0, pull),
          };
        }
        const mOut = eOutExpo(inv(fMatch, fMatch + 18, f));
        const pIn = eInOutQuint(inv(fPunch, fPunch + 18, f));
        const glide = eInOut(inv(fCap2, sc.f1, f));
        const s = lerp(1.20, 0.96, mOut) + pIn * 0.16;
        const x = lerp(0, 16, pIn) - glide * 24;
        const y = lerp(0, -195, pIn) - glide * 18;
        const r = lerp(0, -0.9, pIn) + glide * 0.5;
        return { x, y, s, r };
      }),

      // S6: Slipstream overtake warp
      S('s6', 38, 'whipL', { s: [0.98, 1.10], x: [20, -24] }, null, 0.65),

      // S7: Crisp white breath -> SAFE horizontal glide (zero clipping!) -> whip right into desk!
      S('s7', 41, null, { s: [1.0, 1.05], x: [14, -14] }, 'L', 0),

      // S8: Warm Sunlit Oak Desk — EXACT @earn.edits 3-Move Camera (1.76x notif punch -> pull-back + left arrow -> pan cleanly right onto blue bubble!)
      S('s8', 47, 'whipL', null, null, 0.30, (f, sc) => {
        const m1 = eOutExpo(inv(wf(48) - 4, wf(48) + 16, f));
        const m2 = eInOutQuint(inv(wf(50) - 6, wf(50) + 14, f));
        const m3 = eOutExpo(inv(wf(51) - 4, wf(51) + 18, f));
        const drift = inv(wf(51) + 18, sc.f1, f);
        const s = 1.02 + m1 * 0.74 - m2 * 0.70 + m3 * 0.14 + drift * 0.04;
        const x = lerp(0, -8, m1) + m2 * 26 - m3 * 195 - drift * 40;
        const y = lerp(0, -10, m1) + m2 * 10 + m3 * 20;
        const r = lerp(-1.5, -4.2, m1) + m2 * 4.2 + m3 * 1.2;
        return { x, y, s, r };
      }),

      // S10: Zero-Clipping Apple Keynote Race Card (STRICTLY safe scale 1.00..1.07!)
      S('s10', 53, 'whipL', null, null, 0, (f, sc, lf, dur) => {
        const race = eInOutQuint(inv(wf(56) - 6, wf(61) + 10, f));
        const settle = eInOutQuint(inv(wf(62), wf(64) + 12, f));
        return {
          x: lerp(12, -10, race) * (1 - settle),
          y: lerp(18, -16, inv(0, dur, lf)),
          s: 1.01 + race * 0.06 - settle * 0.05,
          r: lerp(-0.6, 0.3, race) * (1 - settle),
        };
      }),

      // S11: Authentic Pure-White Google.com (clean 1.16x -> 0.99x reveal, ZERO clipped text!)
      S('s11', 66, 'push', null, null, 0, (f) => {
        const pull = eInOutQuint(inv(wf(69) - 4, wf(71) + 10, f));
        const pan = eInOut(inv(wf(66), wf(69), f));
        return {
          x: lerp(36, -18, pan) * (1 - pull),
          y: lerp(95, -8, pull),
          s: lerp(1.16, 0.99, pull),
          r: 0,
        };
      }),

      // S12: Glowing Blue Social Timeline (STRICTLY safe 1.00..1.05 scale — ZERO clipped headline/years!)
      S('s12', 72, 'whipU', null, null, 0, (f, sc, lf, dur) => {
        const u = inv(0, dur, lf);
        return { x: 0, y: lerp(24, -20, u), s: lerp(1.00, 1.05, u), r: 0 };
      }),

      // S13: Kinetic contrast -> HARD 1-FRAME 1.88x PUNCH-IN on "rides it." (exact @earn.edits f0638!)
      S('s13', 78, null, null, null, 0, (f, sc) => {
        const sw = wf(84) - 2;
        const punch = wf(86) - 2;
        if (f < sw) {
          const u = inv(sc.f0, sw, f);
          return { x: lerp(24, -24, u), y: 0, s: lerp(1.0, 1.07, u), r: 0 };
        }
        if (f < punch) {
          const u = inv(sw, punch, f);
          return { x: 0, y: 0, s: lerp(1.02, 1.08, u), r: 0 };
        }
        // Instant 1-frame 1.88x punch-in framing "rides it." tightly + smooth horizontal glide!
        const u = inv(punch, sc.f1, f);
        return { x: lerp(-160, -235, u), y: 12, s: lerp(1.88, 1.96, u), r: 0 };
      }),

      // S14: Moody Studio Books + Digital Clock — calm luxury push-in
      S('s14', 88, 'push', { s: [1.0, 1.11], y: [14, -14] }, null, 0.65),

      // S15: Symmetrical Diamond Word Wall — dead-level smooth zoom straight into center diamond!
      S('s15', 95, 'zoomOut', { s: [1.0, 1.44], x: [0, 0], y: [0, 0], r: [0, 0] }, null, 0),

      // S16: Pure-White Apple Notes — SAFE centered zoom (1.00 -> 1.15, x=0 so ZERO letters ever clip!)
      S('s16', 99, null, null, null, 0, (f, sc, lf, dur) => {
        const z = eInOutQuint(inv(wf(101) - 8, wf(104) + 12, f));
        return { x: 0, y: lerp(16, 42, z), s: lerp(1.0, 1.15, z), r: 0 };
      }),

      // S17: Independent 3D Hanging Props — dynamic punch kicks on MAKE IT + YOURS!
      S('s17', 105, 'push', null, null, 0.50, (f, sc, lf, dur) => {
        const sw = wf(107) - 2;
        const k1 = eOutExpo(inv(sw, sw + 14, f));
        const k2 = eOutExpo(inv(wf(109) - 2, wf(109) + 14, f));
        const u = inv(0, dur, lf);
        return {
          x: 0,
          y: lerp(10, -14, u),
          s: lerp(1.0, 1.07, u) + k1 * 0.05 + k2 * 0.06,
          r: lerp(-0.8, 1.8, k1) - k2 * 2.8,
        };
      }),

      // S18: Camera Viewfinder + Opening Clapperboard + Finale (steady camera frame while clapperboard lifts!)
      S('s18', 110, null, { s: [1.0, 1.02] }, null, 0.25),
    ];
    SCENES.forEach((sc, k) => { sc.f0 = k === 0 ? 0 : wf(sc.w0) - 4; });
    SCENES.forEach((sc, k) => { sc.f1 = k + 1 < SCENES.length ? SCENES[k + 1].f0 : TOTAL; });
  }

  function renderAt(fi) {
    const f = Math.max(0, Math.min(TOTAL - 1, Math.round(fi)));
    let flash = 0;
    const PHOTO_SCENES = new Set(['s1', 's8', 's14', 's17', 's18']);
    let grainOp = 0;
    for (const sc of SCENES) {
      const on = f >= sc.f0 && f < sc.f1;
      sc.el.style.visibility = on ? 'visible' : 'hidden';
      if (!on) continue;
      $('vig').style.opacity = String(sc.vig);
      grainOp = PHOTO_SCENES.has(sc.id) ? 0.024 : 0;
      const res = R[sc.id](f, sc) || {};
      applyCamera(sc, f, res);
      if (res.flash) flash = Math.max(flash, res.flash);
    }
    const last = SCENES[SCENES.length - 1];
    if (f < last.f0 || f >= last.f0 + 12) $('xflare').style.opacity = '0';
    $('flash').style.opacity = String(flash);
    $('grain').style.opacity = String(grainOp);
    if (grainOp > 0) drawGrain(f);
    return f;
  }
  window.renderAt = renderAt;

  (async function boot() {
    W = await (await fetch('./words.json', { cache: 'no-store' })).json();
    TOTAL = Math.round((W[W.length - 1].e + LEAD + TAIL) * FPS);
    window.__TOTAL_FRAMES__ = TOTAL;
    window.__FPS__ = FPS;
    window.__SCENES__ = () => SCENES.map(s => ({ id: s.id, f0: s.f0, f1: s.f1 }));
    build();
    await Promise.all([
      document.fonts.load('400 40px Inter'),
      document.fonts.load('500 40px Inter'),
      document.fonts.load('600 40px Inter'),
      document.fonts.load('700 40px Inter'),
      document.fonts.load('900 40px Inter'),
      document.fonts.load('400 40px Imp'),
      document.fonts.load('700 40px Bahn'),
      document.fonts.load('700 40px Caveat'),
      document.fonts.load('400 40px Marker'),
      document.fonts.load('700 40px Mono'),
    ]);
    await document.fonts.ready;
    await Promise.all([...document.images].map(i => i.decode ? i.decode().catch(() => 0) : 0));
    renderAt(+(Q.get('f') || 0));
    window.__READY__ = true;
  })();
})();
