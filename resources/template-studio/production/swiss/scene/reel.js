/* ============================================================================
 * reel.js (V3) — True After Effects 180-Deg Shutter Motion Engine
 * Driven 100% dynamically by ElevenLabs Eleven v4 Parakeet word alignment!
 * - ZERO muddy full-screen fog on settled posters (100% razor-sharp artwork!)
 * - TRUE velocity-proportional directional motion blur (180-deg shutter physics!)
 * - Crisp 6-frame optical focus-snap word blooms (7px -> 0px)
 * - Living intra-scene graphic choreography (self-drawing hairlines, orbiting
 *   satellites, animated NLE cursor, rotating wireframe cross, follow-focus ticks!)
 * ============================================================================ */

(function () {
  'use strict';

  window.__READY__ = false;
  window.__TOTAL_FRAMES__ = 860;

  const params = new URLSearchParams(window.location.search);
  const CREDIT_MODE = params.get('credit') === '1';

  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const invLerp = (a, b, v) => (b <= a ? (v >= a ? 1 : 0) : clamp01((v - a) / (b - a)));

  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
  const easeInCubic = (t) => Math.pow(clamp01(t), 3);
  const easeInOutCubic = (t) => {
    t = clamp01(t);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };
  const easeOutQuint = (t) => 1 - Math.pow(1 - clamp01(t), 5);
  const easeInQuart = (t) => Math.pow(clamp01(t), 4);
  const easeInOutQuart = (t) => {
    t = clamp01(t);
    return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
  };
  const easeOutExpo = (t) => {
    t = clamp01(t);
    return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
  };

  // True 180-degree shutter instantaneous velocity helper for ANY scalar curve fn(f)
  const velOf = (fn, f) => Math.abs(fn(f) - fn(f - 1));

  // ---------- Subtle 35mm tactile organic print/film grain ----------
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const grainCanvas = document.getElementById('grain-canvas');
  const grainCtx = grainCanvas.getContext('2d', { alpha: false });
  const GW = grainCanvas.width;
  const GH = grainCanvas.height;
  const grainImg = grainCtx.createImageData(GW, GH);

  function drawGrain(frameIdx) {
    const rng = mulberry32((frameIdx + 1) * 2654435761);
    const data = grainImg.data;
    for (let y = 0; y < GH; y += 2) {
      const row0 = y * GW * 4;
      const row1 = (y + 1) * GW * 4;
      for (let x = 0; x < GW; x += 2) {
        const v = (128 + ((rng() + rng() - 1) * 82)) | 0;
        const i00 = row0 + x * 4, i01 = i00 + 4, i10 = row1 + x * 4, i11 = i10 + 4;
        data[i00] = data[i00 + 1] = data[i00 + 2] = v; data[i00 + 3] = 255;
        data[i01] = data[i01 + 1] = data[i01 + 2] = v; data[i01 + 3] = 255;
        data[i10] = data[i10 + 1] = data[i10 + 2] = v; data[i10 + 3] = 255;
        data[i11] = data[i11 + 1] = data[i11 + 2] = v; data[i11 + 3] = 255;
      }
    }
    grainCtx.putImageData(grainImg, 0, 0);
  }

  const $ = (id) => document.getElementById(id);
  const scenesEl = {
    s01: $('s01'), s02: $('s02'), s03: $('s03'), s04: $('s04'), s05: $('s05'),
    s06: $('s06'), s07: $('s07'), s08: $('s08'), s09: $('s09'),
  };
  const blurYNode = $('blur-y-node');
  const blurXNode = $('blur-x-node');
  const blurIsoNode = $('blur-iso-node');
  const s04Hairlines = Array.from(document.querySelectorAll('.s04-hl'));

  let META = null;
  let SC = null;
  let TOTAL_FRAMES = 860;
  const allWordTokens = [];

  function buildDynamicTypography(meta) {
    allWordTokens.length = 0;
    const touched = new Set();
    for (const beat of meta.beats) {
      for (const tk of beat.tokens) {
        const cid = `${beat.id}-${tk.slot}`;
        const host = $(cid);
        if (!host) continue;
        if (!touched.has(cid)) {
          host.innerHTML = '';
          touched.add(cid);
        }
        const span = document.createElement('span');
        span.className = 'w-tok';
        if (tk.noGap) span.style.marginRight = '0';
        if (tk.html) span.innerHTML = tk.t;
        else span.textContent = tk.t;
        span.style.opacity = '0';
        host.appendChild(span);
        if (tk.brAfter) host.appendChild(document.createElement('br'));

        // Crisp 6-frame surgical optical focus-snap (7px -> 0px, zero muddy fog!)
        allWordTokens.push({
          el: span,
          f: tk.f,
          dur: tk.blurDur || 6,
          maxBlur: tk.blurDur ? 10 : 7,
        });
      }
    }
  }

  function updateWords(f) {
    for (let i = 0; i < allWordTokens.length; i++) {
      const tok = allWordTokens[i];
      if (f < tok.f) {
        tok.el.style.opacity = '0';
        tok.el.style.filter = `blur(${tok.maxBlur}px)`;
        tok.el.style.transform = 'translate3d(0,6px,0) scale(1.04)';
      } else if (f >= tok.f + tok.dur) {
        tok.el.style.opacity = '1';
        tok.el.style.filter = 'none';
        tok.el.style.transform = 'none';
      } else {
        const u = (f - tok.f) / tok.dur;
        const pOp = easeOutCubic(u);
        const pFoc = easeOutExpo(u);
        const b = tok.maxBlur * (1 - pFoc);
        const sc = lerp(1.04, 1.0, pFoc);
        const dy = lerp(6, 0, pFoc);
        tok.el.style.opacity = pOp.toFixed(4);
        tok.el.style.filter = b > 0.2 ? `blur(${b.toFixed(2)}px)` : 'none';
        tok.el.style.transform = `translate3d(0,${dy.toFixed(2)}px,0) scale(${sc.toFixed(4)})`;
      }
    }
  }

  function resetAllScenes() {
    for (const k in scenesEl) {
      const s = scenesEl[k];
      s.style.visibility = 'hidden';
      s.style.zIndex = '1';
      s.style.opacity = '1';
      s.style.transform = 'none';
      s.style.filter = 'none';
    }
    blurYNode.setAttribute('stdDeviation', '0 0');
    blurXNode.setAttribute('stdDeviation', '0 0');
    blurIsoNode.setAttribute('stdDeviation', '0 0');
  }

  function showScene(s, z) {
    s.style.visibility = 'visible';
    s.style.zIndex = String(z);
  }

  // ---------- S01: Living Multi-Plane Poster (Orbiting Satellite + NLE Cursor + Crisp Entrance) ----------
  function animateS01(f) {
    const { f0, f1 } = SC.s01;
    const p = invLerp(f0, f1, f);
    const enter = easeOutExpo(invLerp(f0, f0 + 20, f));
    const exitCurve = (x) => easeInCubic(invLerp(f1 - 7, f1, x)) * 68;
    const exitX = exitCurve(f);
    const exitVelX = velOf(exitCurve, f);

    const cam = $('s01-cam');
    const camScale = lerp(0.96, 1.0, enter) + p * 0.036;
    const camY = lerp(34, 0, enter) - p * 12;
    cam.style.transform = `translate3d(${exitX.toFixed(2)}px,${camY.toFixed(2)}px,0) scale(${camScale.toFixed(4)})`;
    if (exitVelX > 2.2) {
      blurXNode.setAttribute('stdDeviation', `${Math.min(14, exitVelX * 0.42).toFixed(2)} 0`);
      cam.style.filter = 'url(#blur-x)';
    } else {
      cam.style.filter = 'none';
    }

    $('s01-light').style.transform = `translate3d(${lerp(-40, 50, p).toFixed(1)}px,${lerp(-20, 20, p).toFixed(1)}px,0)`;
    $('s01-sun').style.transform = `translate3d(${(lerp(-32, 0, enter) - p * 16).toFixed(2)}px,${(lerp(24, 0, enter) + p * 12).toFixed(2)}px,0)`;

    // Living orbital geometry: dotted ring rotates steadily & satellite physically orbits along arc!
    $('s01-orbit').setAttribute('transform', `rotate(${(p * 34).toFixed(2)} 535 1075)`);
    const ang = lerp(0.74, 0.44, p);
    const satX = (535 + Math.cos(ang) * 385) - 876;
    const satY = (1075 + Math.sin(ang) * 385) - 1486;
    $('s01-sat').style.transform = `translate3d(${satX.toFixed(2)}px,${satY.toFixed(2)}px,0)`;

    // Active NLE tool selector smoothly steps down the vertical toolbar icons
    const toolIdx = Math.min(5, Math.floor(p * 6));
    $('s01-tb-hi').style.transform = `translate3d(0,${(toolIdx * 32).toFixed(1)}px,0)`;
    $('s01-tools').style.transform = `translate3d(${lerp(28, 0, enter).toFixed(2)}px,${(-p * 18).toFixed(2)}px,0)`;
    $('s01-hero').style.transform = `translate3d(${lerp(20, 0, enter).toFixed(2)}px,${(lerp(56, 0, enter) - p * 22).toFixed(2)}px,0)`;
  }

  // ---------- S02: Cut-on-Motion Parallax + Self-Drawing Compass + True 180-Deg Vertical Whip Exit ----------
  function animateS02(f) {
    const { f0, f1 } = SC.s02;
    const p = invLerp(f0, f1, f);

    const enterHeroX = (x) => lerp(-420, 0, easeOutExpo(invLerp(f0, f0 + 22, x)));
    const exCurve = (x) => easeInQuart(invLerp(f1 - 7, f1, x)) * 2050;

    const e1 = easeOutExpo(invLerp(f0, f0 + 18, f));
    const e2 = easeOutExpo(invLerp(f0, f0 + 22, f));
    const e3 = easeOutExpo(invLerp(f0, f0 + 26, f));

    const inVelX = velOf(enterHeroX, f);
    const exY = exCurve(f);
    const exVelY = velOf(exCurve, f);

    // Architectural compass arcs & side margins draw themselves cleanly into view!
    const drawOff = (1 - easeOutCubic(invLerp(f0 + 2, f0 + 28, f))) * 100;
    $('s02-arc1').setAttribute('stroke-dashoffset', drawOff.toFixed(2));
    $('s02-arc2').setAttribute('stroke-dashoffset', drawOff.toFixed(2));
    $('s02-vl1').setAttribute('stroke-dashoffset', drawOff.toFixed(2));
    $('s02-vl2').setAttribute('stroke-dashoffset', drawOff.toFixed(2));

    const cam = $('s02-cam');
    cam.style.transform = `scale(${(1.0 + p * 0.044).toFixed(4)})`;

    if (exVelY > 4.0) {
      blurYNode.setAttribute('stdDeviation', `0 ${Math.min(42, exVelY * 0.14).toFixed(2)}`);
      cam.style.filter = 'url(#blur-y)';
    } else if (inVelX > 5.0) {
      blurXNode.setAttribute('stdDeviation', `${Math.min(18, inVelX * 0.18).toFixed(2)} 0`);
      cam.style.filter = 'url(#blur-x)';
    } else {
      cam.style.filter = 'none';
    }

    $('s02-light').style.transform = `translate3d(${lerp(-45, 55, p).toFixed(1)}px,0,0)`;
    $('s02-arcs').style.transform = `translate3d(${lerp(-40, 0, e1).toFixed(2)}px,${(-exY * 0.55).toFixed(2)}px,0)`;
    $('s02-thumb').style.transform = `translate3d(${(lerp(-160, 0, e1) + p * 22).toFixed(2)}px,${(-exY * 0.80).toFixed(2)}px,0)`;
    $('s02-rect-frame').style.transform = `translate3d(${(lerp(-150, 0, e1) - p * 16).toFixed(2)}px,${(p * 14 - exY * 0.85).toFixed(2)}px,0)`;
    $('s02-rect').style.transform = `translate3d(${(lerp(-240, 0, e2) + p * 16).toFixed(2)}px,${(-p * 16 - exY * 0.92).toFixed(2)}px,0)`;
    $('s02-hero').style.transform = `translate3d(${(enterHeroX(f) - p * 18).toFixed(2)}px,${(-p * 28 - exY * 1.05).toFixed(2)}px,0)`;
    $('s02-sq').style.transform = `translate3d(${(lerp(-240, 0, e2) - p * 30).toFixed(2)}px,${(-p * 14 - exY * 0.98).toFixed(2)}px,0) rotate(${(p * 14).toFixed(2)}deg)`;
    $('s02-bar').style.transform = `translate3d(0,${(-exY * 0.88).toFixed(2)}px,0)`;
    $('s02-type').style.transform = `translate3d(${lerp(-140, 0, e2).toFixed(2)}px,${(-exY * 1.0).toFixed(2)}px,0)`;
    $('s02-giant').style.transform = `translate3d(${(lerp(240, 36, e3) - p * 145).toFixed(2)}px,${(-exY * 1.15).toFixed(2)}px,0)`;
  }

  // ---------- S03: Pitch Black Void + Spinning Asterisk + Exponential Camera Zoom-Through ----------
  function animateS03(f) {
    const { f0, f1 } = SC.s03;
    const p = invLerp(f0, f1 - 9, f);
    const enter = easeOutExpo(invLerp(f0, f0 + 24, f));

    const zoomCurve = (x) => {
      const zt = invLerp(f1 - 10, f1, x);
      return zt > 0 ? lerp(1.0, 5.8, easeInQuart(zt)) : 1.0;
    };
    const zScale = zoomCurve(f);
    const zVel = velOf(zoomCurve, f);

    const baseScale = 1.0 + p * 0.082;
    const cam = $('s03-cam');
    cam.style.transform = `scale(${(baseScale * zScale).toFixed(4)})`;

    // Crisp radial velocity blur ONLY during the final exponential dive!
    if (zVel > 0.08) {
      const rb = Math.min(14, zVel * 14);
      blurIsoNode.setAttribute('stdDeviation', `${rb.toFixed(2)} ${rb.toFixed(2)}`);
      cam.style.filter = 'url(#blur-iso)';
    } else {
      cam.style.filter = 'none';
    }
    scenesEl.s03.style.opacity = (1.0 - invLerp(f1 - 3.5, f1, f)).toFixed(4);

    // Top-right planetary rim draws smoothly + white asterisk spins with crisp Expo deceleration!
    const rimOff = (1 - easeOutCubic(invLerp(f0, f0 + 24, f))) * 100;
    $('s03-rim1').setAttribute('stroke-dashoffset', rimOff.toFixed(2));
    $('s03-rim2').setAttribute('stroke-dashoffset', rimOff.toFixed(2));
    const starRot = lerp(-90, 0, enter) + p * 38;
    $('s03-star').setAttribute('transform', `translate(82,195) rotate(${starRot.toFixed(2)})`);
    $('s03-earth').style.transform = `translate3d(${(lerp(-140, 0, enter) + p * 42).toFixed(2)}px,${(lerp(150, 0, enter) - p * 34).toFixed(2)}px,0) rotate(${(p * 3.2).toFixed(2)}deg)`;
  }

  // ---------- S04: Sunlit Gallery Monolith + Self-Drawing Architectural Hairlines (RAZOR SHARP!) ----------
  function animateS04(f) {
    const { f0, f1 } = SC.s04;
    const p = invLerp(f0, f1, f);
    const settle = easeOutExpo(invLerp(f0 - 2, f0 + 18, f));

    // Architectural hairlines draw cleanly around the gallery edges!
    const hlOff = (1 - easeOutCubic(invLerp(f0, f0 + 20, f))) * 100;
    for (let i = 0; i < s04Hairlines.length; i++) {
      s04Hairlines[i].setAttribute('stroke-dashoffset', hlOff.toFixed(2));
    }

    const cam = $('s04-cam');
    const camScale = lerp(1.12, 1.0, settle) + p * 0.04;
    const camY = lerp(-20, 0, settle) - p * 12;
    cam.style.transform = `translate3d(0,${camY.toFixed(2)}px,0) scale(${camScale.toFixed(4)})`;
    cam.style.filter = 'none';

    $('s04-light').style.transform = `translate3d(${lerp(-35, 40, p).toFixed(1)}px,${lerp(-16, 16, p).toFixed(1)}px,0)`;
    $('s04-hero').style.transform = `translate3d(0,${(lerp(36, 0, settle) - p * 18).toFixed(2)}px,0)`;

    // Clean poise dissolve on final 5 frames before tonal cut to S05
    const textOut = easeInCubic(invLerp(f1 - 6, f1 - 1, f));
    const tEl = $('s04-type');
    tEl.style.opacity = (1 - textOut).toFixed(4);
    tEl.style.filter = textOut > 0.04 ? `blur(${(textOut * 8).toFixed(2)}px)` : 'none';
  }

  // ---------- S05: Pinned Cobalt Sun Stage (S05a Director -> S05b Noise Match-Swap w/ 180-Deg Velocity Blur) ----------
  function animateS05(f) {
    const { f0, f1, swap_f } = SC.s05;
    const pAll = invLerp(f0, f1, f);

    const enterHeroAX = (x) => lerp(460, 0, easeOutExpo(invLerp(f0, f0 + 22, x)));
    const swapCurve = (x) => easeInOutQuart(invLerp(swap_f - 8, swap_f + 10, x)) * 1140;

    const swX = swapCurve(f);
    const swVel = velOf(swapCurve, f);
    const enterVelA = velOf(enterHeroAX, f);

    // Shared electric cobalt sun stays dead-locked with gentle organic pulse at swap apex
    const apexBreath = Math.exp(-Math.pow((f - swap_f) / 7.5, 2)) * 0.036;
    $('s05-sun').style.transform = `scale(${(1.0 + pAll * 0.048 + apexBreath).toFixed(4)})`;
    $('s05-light').style.transform = `translate3d(${lerp(-40, 50, pAll).toFixed(1)}px,0,0)`;

    const lA = $('s05a-layer');
    const lB = $('s05b-layer');

    if (f <= swap_f + 11) {
      lA.style.display = 'block';
      const pA = invLerp(f0, swap_f, f);
      lA.style.transform = `translate3d(${(-swX).toFixed(2)}px,0,0)`;
      const bxA = Math.max(enterVelA * 0.18, swVel * 0.14);
      if (bxA > 1.2) {
        blurXNode.setAttribute('stdDeviation', `${Math.min(18, bxA).toFixed(2)} 0`);
        lA.style.filter = 'url(#blur-x)';
      } else {
        lA.style.filter = 'none';
      }
      $('s05a-hero').style.transform = `translate3d(${(enterHeroAX(f) + pA * 18).toFixed(2)}px,${(-pA * 14).toFixed(2)}px,0) scale(${(1.0 + pA * 0.032).toFixed(4)})`;
      $('s05a-wire').style.transform = `translate3d(${(lerp(240, 0, easeOutExpo(invLerp(f0, f0 + 24, f))) - pA * 42).toFixed(2)}px,${(pA * 22).toFixed(2)}px,0)`;
      const tOut = easeInCubic(invLerp(swap_f - 6, swap_f + 1, f));
      $('s05a-type').style.opacity = (1 - tOut).toFixed(4);
      $('s05a-type').style.filter = tOut > 0.04 ? `blur(${(tOut * 8).toFixed(2)}px)` : 'none';
    } else {
      lA.style.display = 'none';
    }

    if (f >= swap_f - 8) {
      lB.style.display = 'block';
      const pB = invLerp(swap_f, f1, f);
      lB.style.transform = `translate3d(${(1140 - swX).toFixed(2)}px,0,0)`;
      const bxB = swVel * 0.14;
      if (bxB > 1.2) {
        blurXNode.setAttribute('stdDeviation', `${Math.min(18, bxB).toFixed(2)} 0`);
        lB.style.filter = 'url(#blur-x)';
      } else {
        lB.style.filter = 'none';
      }
      $('s05b-hero').style.transform = `translate3d(${(-pB * 24).toFixed(2)}px,${(-pB * 22).toFixed(2)}px,0) rotate(${(-pB * 2.6).toFixed(2)}deg)`;
      $('s05b-orb').style.transform = `translate3d(${(pB * 28).toFixed(2)}px,${(-pB * 22).toFixed(2)}px,0)`;
      $('s05b-cross').setAttribute('transform', `rotate(${lerp(-12, 48, pB).toFixed(2)} 60 60)`);
    } else {
      lB.style.display = 'none';
    }
  }

  // ---------- S06: Broadcast Mast Rising + Self-Drawing L-Brackets + Live Signal Rings ----------
  function animateS06(f) {
    const { f0, f1 } = SC.s06;
    const p = invLerp(f0, f1, f);
    const mastYCurve = (x) => lerp(340, 0, easeOutExpo(invLerp(f0, f0 + 22, x)));
    const mastY = mastYCurve(f);
    const mastVelY = velOf(mastYCurve, f);

    const brOff = (1 - easeOutCubic(invLerp(f0, f0 + 20, f))) * 100;
    $('s06-br1').setAttribute('stroke-dashoffset', brOff.toFixed(2));
    $('s06-br2').setAttribute('stroke-dashoffset', brOff.toFixed(2));

    $('s06-cam').style.transform = `scale(${(1.0 + p * 0.052).toFixed(4)})`;

    const hero = $('s06-hero');
    hero.style.transform = `translate3d(0,${(mastY - p * 26).toFixed(2)}px,0)`;
    if (mastVelY > 3.5) {
      blurYNode.setAttribute('stdDeviation', `0 ${Math.min(16, mastVelY * 0.18).toFixed(2)}`);
      hero.style.filter = 'contrast(1.08) brightness(0.96) url(#blur-y)';
    } else {
      hero.style.filter = 'contrast(1.08) brightness(0.96)';
    }

    const phase = (f - f0) / 34;
    $('s06-ring1').setAttribute('r', (175 + ((phase % 1) * 220)).toFixed(1));
    $('s06-ring2').setAttribute('r', (175 + (((phase + 0.33) % 1) * 320)).toFixed(1));
    $('s06-ring3').setAttribute('r', (175 + (((phase + 0.66) % 1) * 420)).toFixed(1));
  }

  // ---------- S07: 3D Z-Depth Parallax Macro Cinema Lens + Live Follow-Focus Ticks (RAZOR SHARP!) ----------
  function animateS07(f) {
    const { f0, f1 } = SC.s07;
    const p = invLerp(f0, f1, f);
    const enter = easeOutExpo(invLerp(f0, f0 + 20, f));

    const cam = $('s07-cam');
    cam.style.transform = `scale(${(lerp(1.06, 1.0, enter) + p * 0.04).toFixed(4)})`;
    cam.style.filter = 'none';

    // True 3D foreground parallax: cinema lens glides steadily right-to-left IN FRONT OF typography!
    const lensX = lerp(165, -105, easeOutCubic(p));
    const lensY = lerp(80, 0, enter) - p * 26;
    const lensS = lerp(1.14, 1.0, enter) + p * 0.048;
    $('s07-hero').style.transform = `translate3d(${lensX.toFixed(2)}px,${lensY.toFixed(2)}px,0) scale(${lensS.toFixed(4)})`;
    $('s07-type').style.transform = `translate3d(${lerp(-18, 22, p).toFixed(2)}px,${(p * 14).toFixed(2)}px,0)`;
    // Follow-focus dial ticks glide smoothly along right edge
    $('s07-ticks').setAttribute('transform', `translate(0 ${(p * -90).toFixed(1)})`);
  }

  // ---------- S08: Continuous Vertical Camera Rig (Eye -> 180-Deg Shutter Tilt -> Split-Flap Counter!) ----------
  function animateS08(f) {
    const { f0, f1, pan_f } = SC.s08;
    const enter = easeOutExpo(invLerp(f0, f0 + 18, f));

    const panCurve = (x) => easeInOutQuart(invLerp(pan_f - 7, pan_f + 10, x)) * 1920;
    const panY = panCurve(f);
    const panVelY = velOf(panCurve, f);

    const exitCurve = (x) => easeInCubic(invLerp(f1 - 6, f1, x)) * 84;
    const exitX = exitCurve(f);
    const exitVelX = velOf(exitCurve, f);

    const rig = $('s08-rig');
    rig.style.transform = `translate3d(${(-exitX).toFixed(2)}px,${(-panY).toFixed(2)}px,0) scale(${lerp(1.06, 1.0, enter).toFixed(4)})`;

    if (panVelY > 5.0) {
      blurYNode.setAttribute('stdDeviation', `0 ${Math.min(22, panVelY * 0.12).toFixed(2)}`);
      rig.style.filter = 'url(#blur-y)';
    } else if (exitVelX > 2.5) {
      blurXNode.setAttribute('stdDeviation', `${Math.min(14, exitVelX * 0.4).toFixed(2)} 0`);
      rig.style.filter = 'url(#blur-x)';
    } else {
      rig.style.filter = 'none';
    }

    // Upper rig (S08a Views Eye): electric-cobalt horizon line draws left-to-right + bars rise!
    const pA = invLerp(f0, pan_f, f);
    $('s08a-hline').setAttribute('stroke-dashoffset', ((1 - easeOutCubic(invLerp(f0, f0 + 18, f))) * 100).toFixed(2));
    $('s08a-hero').style.transform = `translate3d(0,${(-pA * 26).toFixed(2)}px,0) scale(${(1.0 + pA * 0.045).toFixed(4)})`;
    $('s08a-views-badge').textContent = `${lerp(0.1, 2.4, easeOutCubic(pA)).toFixed(1)}M`;
    const barGrow = lerp(0.82, 1.10, easeOutCubic(pA));
    $('s08a-bars').setAttribute('transform', `translate(0 ${(1920 * (1 - barGrow)).toFixed(1)}) scale(1 ${barGrow.toFixed(4)})`);

    // Lower rig (S08b Split-Flap Numbers): crisp snaps aligned to flap_tick cues
    const pB = invLerp(pan_f, f1, f);
    $('s08b-hero').style.transform = `translate3d(0,${(-pB * 20).toFixed(2)}px,0)`;
    let label = '+142,800';
    let tickF = pan_f;
    if (f >= pan_f + 18) { label = '+2,400,000'; tickF = pan_f + 18; }
    else if (f >= pan_f + 11) { label = '+1,480,000'; tickF = pan_f + 11; }
    else if (f >= pan_f + 5) { label = '+689,450'; tickF = pan_f + 5; }
    const ctr = $('s08b-counter');
    ctr.textContent = label;
    ctr.style.transform = `scale(${lerp(1.04, 1.0, easeOutCubic(invLerp(tickF, tickF + 3, f))).toFixed(4)})`;
  }

  // ---------- S09: Unbroken Single-Take Visor Finale + Continuously Scrolling Charcoal Marquee ----------
  function animateS09(f) {
    const { f0, f1, pan_f } = SC.s09;
    const pAll = invLerp(f0, f1, f);

    const visorXCurve = (x) => {
      const ent = easeOutExpo(invLerp(f0, f0 + 22, x));
      const pan = easeInOutCubic(invLerp(pan_f - 8, pan_f + 22, x));
      return lerp(440, 0, ent) + lerp(0, -495, pan);
    };
    const visorX = visorXCurve(f);
    const visorVelX = velOf(visorXCurve, f);

    // Continuous dual-row charcoal marquee strictly BEHIND opaque visor cutout
    $('s09-mq-r1').style.transform = `translate3d(${lerp(80, -860, pAll).toFixed(2)}px,0,0)`;
    $('s09-mq-r2').style.transform = `translate3d(${lerp(-460, 220, pAll).toFixed(2)}px,0,0)`;

    const ent = easeOutExpo(invLerp(f0, f0 + 22, f));
    const pan = easeInOutCubic(invLerp(pan_f - 8, pan_f + 22, f));
    const visorY = lerp(24, 0, ent) + lerp(0, 68, pan) - pAll * 14;
    const visorS = lerp(0.96, 1.0, ent) + lerp(0, 0.035, pan) + pAll * 0.015;
    const visor = $('s09-visor');
    visor.style.transform = `translate3d(${visorX.toFixed(2)}px,${visorY.toFixed(2)}px,0) scale(${visorS.toFixed(4)})`;

    if (visorVelX > 6.5) {
      blurXNode.setAttribute('stdDeviation', `${Math.min(14, visorVelX * 0.16).toFixed(2)} 0`);
      visor.style.filter = 'url(#blur-x)';
    } else {
      visor.style.filter = 'none';
    }

    // S09a type holds 'to get' crisp until 'attention.' hits, then cleanly softens away during single-take pan
    const fadeA = easeInCubic(invLerp(pan_f - 2, pan_f + 5, f));
    const tA = $('s09a-type');
    tA.style.opacity = (1 - fadeA).toFixed(4);
    tA.style.filter = fadeA > 0.04 ? `blur(${(fadeA * 9).toFixed(2)}px)` : 'none';
    tA.style.transform = `translate3d(0,${(-fadeA * 14).toFixed(2)}px,0)`;

    const cred = $('studio-credit');
    if (CREDIT_MODE) {
      cred.style.display = 'block';
      const cp = easeOutCubic(invLerp(pan_f + 14, pan_f + 26, f));
      cred.style.opacity = (cp * 0.86).toFixed(4);
      cred.style.filter = cp < 0.95 ? `blur(${((1 - cp) * 5).toFixed(2)}px)` : 'none';
    } else {
      cred.style.display = 'none';
    }
  }

  function renderAt(frameIdx) {
    if (!SC) return 0;
    const f = Math.max(0, Math.min(TOTAL_FRAMES - 1, Math.round(frameIdx)));
    resetAllScenes();
    updateWords(f);

    if (f < SC.s01.f1) {
      showScene(scenesEl.s01, 10);
      animateS01(f);
    } else if (f < SC.s02.f1) {
      if (f >= SC.s02.f1 - 3) {
        showScene(scenesEl.s03, 9);
        animateS03(SC.s03.f0);
      }
      showScene(scenesEl.s02, 12);
      animateS02(f);
    } else if (f < SC.s03.f1) {
      if (f >= SC.s03.f1 - 4) {
        showScene(scenesEl.s04, 9);
        animateS04(f);
      }
      showScene(scenesEl.s03, 12);
      animateS03(f);
    } else if (f < SC.s04.f1) {
      showScene(scenesEl.s04, 10);
      animateS04(f);
    } else if (f < SC.s05.f1) {
      showScene(scenesEl.s05, 10);
      animateS05(f);
    } else if (f < SC.s06.f1) {
      showScene(scenesEl.s06, 10);
      animateS06(f);
    } else if (f < SC.s07.f1) {
      showScene(scenesEl.s07, 10);
      animateS07(f);
    } else if (f < SC.s08.f1) {
      showScene(scenesEl.s08, 10);
      animateS08(f);
    } else {
      showScene(scenesEl.s09, 10);
      animateS09(f);
    }

    drawGrain(f);
    return f;
  }

  window.renderAt = renderAt;

  async function boot() {
    const resp = await fetch('./lines.json', { cache: 'no-store' });
    META = await resp.json();
    SC = META.scenes;
    TOTAL_FRAMES = META.total_frames;
    window.__TOTAL_FRAMES__ = TOTAL_FRAMES;
    window.__META__ = META;

    buildDynamicTypography(META);

    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    const imgs = Array.from(document.querySelectorAll('img'));
    await Promise.all(
      imgs.map((img) => {
        if (img.complete && img.naturalWidth > 0) {
          return img.decode ? img.decode().catch(() => {}) : Promise.resolve();
        }
        return new Promise((resolve) => {
          img.addEventListener('load', () => resolve(), { once: true });
          img.addEventListener('error', () => resolve(), { once: true });
        });
      })
    );

    renderAt(Number(params.get('f') || 0));
    window.__READY__ = true;
  }

  boot();
})();
