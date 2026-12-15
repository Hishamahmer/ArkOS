/* ============================================================================
 * diorama.js — 7-Chapter 3D Pop-Up Paper-Theater Film:
 * "Story of Thor in Norse Mythology" (59.70s @ 60fps, 96.0 BPM cut grid)
 * ============================================================================ */

(async function boot() {
  const T = window.THREE;
  const C = window.CRAFT;
  const params = new URLSearchParams(window.location.search);
  const SHOW_CREDIT = params.get('credit') === '1';

  // --------------------------------------------------------------------------
  // 1. Renderer, Camera & Optical Tilt-Shift Composer (1920x1080)
  // --------------------------------------------------------------------------
  const W = 1920, H = 1080;
  const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setSize(W, H, false);
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  document.body.appendChild(renderer.domElement);

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(36, W / H, 0.1, 160);
  const composer = C.createTiltShiftComposer(renderer, W, H);

  // --------------------------------------------------------------------------
  // 2. Load All 16 Hand-Painted Norse Papercraft Cutout Sprites
  // --------------------------------------------------------------------------
  const loader = new T.TextureLoader();
  const SPRITE_KEYS = [
    'thor', 'loki', 'sif', 'odin',
    'dwarf_smith', 'frost_giant', 'hymir', 'norn',
    'goat_chariot', 'jormungandr', 'dragon_prow', 'mjolnir',
    'raven', 'anvil_forge', 'norse_tree', 'ox_head',
  ];

  // Fallback painted standee if any single sprite ever failed to exist on disk
  function makeFallbackTex(label, fill) {
    return C.makeCanvasTex(256, 384, (ctx, w, h) => {
      ctx.fillStyle = fill;
      ctx.fillRect(24, 24, w - 48, h - 48);
      ctx.strokeStyle = '#1b1410';
      ctx.lineWidth = 10;
      ctx.strokeRect(24, 24, w - 48, h - 48);
      ctx.fillStyle = '#efe3c6';
      ctx.font = 'bold 34px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, w / 2, h / 2);
    });
  }

  const sprites = {};
  await Promise.all(SPRITE_KEYS.map(async (k) => {
    try {
      const tex = await new Promise((resolve, reject) => {
        loader.load(`../assets/sprites/${k}.png`, (t) => {
          t.colorSpace = T.SRGBColorSpace;
          t.anisotropy = 8;
          resolve(t);
        }, undefined, reject);
      });
      sprites[k] = tex;
    } catch {
      sprites[k] = makeFallbackTex(k.toUpperCase(), k === 'loki' ? '#2c5a34' : '#6c5a8a');
    }
  }));

  // Pre-build shared procedural paper textures
  const texAsgardNight = C.makeAsgardFloorTex(true);
  const texAsgardDay = C.makeAsgardFloorTex(false);
  const texSeaCalm = C.makeSeaFloorTex(false);
  const texSeaStorm = C.makeSeaFloorTex(true);
  const texMaelstromFloor = C.makeMaelstromFloorTex();
  const texNornsFloor = C.makeNornsFloorTex();
  const texHallFloor = C.makeHallFloorTex();
  const texWallWarm = C.makeCardboardWallTex('warm');
  const texWallOak = C.makeCardboardWallTex('oak');
  const texWallDark = C.makeCardboardWallTex('dark');
  const texWaveCalm = C.makeWaveStripTex(false);
  const texWaveStorm = C.makeWaveStripTex(true);
  const texCloudGold = C.makeCloudStripTex(true);
  const texCloudStorm = C.makeCloudStripTex(false);
  const texSail = C.makeVikingSailTex();
  const texRingOcean = C.makeScallopRingTex('ocean');
  const texRingPortal = C.makeScallopRingTex('portal');
  const texBannerThor = C.makeTitleBannerTex('THOR', false);
  const texBannerCredit = C.makeTitleBannerTex('MADE BY studio', true);

  // Helper math utilities
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

  // --------------------------------------------------------------------------
  // 3. Global Tabletop Lighting Rig (Dynamically Re-Styled Per Chapter!)
  // --------------------------------------------------------------------------
  const hemiLight = new T.HemisphereLight(0xfff1d6, 0x3b2c3d, 0.72);
  scene.add(hemiLight);

  const keyLight = new T.DirectionalLight(0xffe8c2, 1.85);
  keyLight.position.set(10, 18, 12);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 55;
  const dCam = 18;
  keyLight.shadow.camera.left = -dCam;
  keyLight.shadow.camera.right = dCam;
  keyLight.shadow.camera.top = dCam;
  keyLight.shadow.camera.bottom = -dCam;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimLight = new T.DirectionalLight(0x88b4ff, 0.55);
  rimLight.position.set(-12, 9, -10);
  scene.add(rimLight);

  const practicalLight = new T.PointLight(0xff8428, 0.0, 24, 1.5);
  scene.add(practicalLight);

  const flashLight = new T.PointLight(0x9ceeff, 0.0, 32, 1.2);
  scene.add(flashLight);

  // Helper: sky backdrop curved paper cyclorama per chapter
  function makePaperBackdrop(topHex, botHex, stars = false) {
    const tex = C.makeCanvasTex(1024, 512, (ctx, w, h) => {
      const gr = ctx.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, topHex);
      gr.addColorStop(1, botHex);
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, w, h);
      if (stars) {
        const rnd = C.mulberry32(919);
        for (let i = 0; i < 90; i++) {
          const sx = rnd() * w, sy = rnd() * h * 0.72;
          const sr = 1.5 + rnd() * 3.5;
          ctx.fillStyle = i % 3 === 0 ? '#ffe594' : '#eef5ff';
          ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
        }
      }
      // Subtle paper fiber lines
      ctx.fillStyle = 'rgba(255,244,224,0.04)';
      for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);
    });
    const m = new T.Mesh(
      new T.CylinderGeometry(42, 42, 28, 32, 1, true, Math.PI * 0.55, Math.PI * 0.9),
      new T.MeshBasicMaterial({ map: tex, side: T.BackSide })
    );
    m.position.y = 8;
    return m;
  }

  // Reusable Cut-Paper Particle Builders
  function makeFlameCluster(scale = 1.0) {
    const g = new T.Group();
    const tongues = [];
    for (let i = 0; i < 5; i++) {
      const s = C.makeStandee(C.flameTex, (1.2 + (i % 3) * 0.45) * scale, {
        thickness: 0.05, layers: 2, emissive: 0xff6e18, emissiveIntensity: 0.55,
      });
      s.position.set((i - 2) * 0.28 * scale, 0, (i % 2 === 0 ? 0.14 : -0.14) * scale);
      s.rotation.y = (i - 2) * 0.25;
      g.add(s);
      tongues.push(s);
    }
    g.userData = { tongues };
    return g;
  }

  function makeSmokeStream(count = 7, heightSpan = 5.5) {
    const g = new T.Group();
    const puffs = [];
    for (let i = 0; i < count; i++) {
      const m = new T.Mesh(
        new T.PlaneGeometry(1.15, 1.15),
        new T.MeshStandardMaterial({
          map: C.spiralSmokeTex, transparent: true, alphaTest: 0.25, side: T.DoubleSide,
          roughness: 0.95, bumpMap: C.paperBumpTex, bumpScale: 0.03,
        })
      );
      g.add(m);
      puffs.push({ mesh: m, phase: i / count, heightSpan });
    }
    g.userData = { puffs };
    return g;
  }

  function animateSmoke(stream, t) {
    for (const p of stream.userData.puffs) {
      const u = (t * 0.28 + p.phase) % 1;
      p.mesh.position.set(Math.sin(u * 6.2 + p.phase * 10) * 0.45, u * p.heightSpan, Math.cos(u * 4.5) * 0.25);
      const sc = 0.45 + Math.sin(u * Math.PI) * 0.95;
      p.mesh.scale.setScalar(sc);
      p.mesh.rotation.z = t * 1.4 + p.phase * 6.28;
    }
  }

  function makeSparkleField(count = 28, spreadX = 12, spreadY = 6, spreadZ = 8, seed = 101) {
    const g = new T.Group();
    const rnd = C.mulberry32(seed);
    const stars = [];
    const mat = new T.MeshBasicMaterial({ map: C.sparkleTex, transparent: true, alphaTest: 0.2, side: T.DoubleSide });
    for (let i = 0; i < count; i++) {
      const sz = 0.16 + rnd() * 0.24;
      const m = new T.Mesh(new T.PlaneGeometry(sz, sz), mat);
      const base = new T.Vector3((rnd() - 0.5) * spreadX, 0.4 + rnd() * spreadY, (rnd() - 0.5) * spreadZ);
      m.position.copy(base);
      g.add(m);
      stars.push({ mesh: m, base, ph: rnd() * 6.28, sp: 1.5 + rnd() * 2.5 });
    }
    g.userData = { stars };
    return g;
  }

  function animateSparkles(field, t, boost = 1.0) {
    for (const s of field.userData.stars) {
      s.mesh.position.y = s.base.y + ((t * 0.45 + s.ph) % 2.2);
      const pulse = (0.45 + 0.55 * Math.sin(t * s.sp * 3.0 + s.ph)) * boost;
      s.mesh.scale.setScalar(pulse);
      s.mesh.rotation.z = t * 0.8 + s.ph;
    }
  }

  function makeLightningBolts(count = 5) {
    const g = new T.Group();
    const bolts = [];
    for (let i = 0; i < count; i++) {
      const b = C.makeStandee(C.lightningTex, 4.4 + (i % 2) * 1.4, {
        thickness: 0.05, layers: 2, emissive: 0x8beeff, emissiveIntensity: 0.95,
      });
      g.add(b);
      bolts.push(b);
    }
    g.userData = { bolts };
    return g;
  }

  // Slanted vertical cut-paper storm rain slivers (EXACT kf_06 rain craft!)
  function makePaperRain(count = 95) {
    const g = new T.Group();
    const rnd = C.mulberry32(606);
    const drops = [];
    const mat = new T.MeshBasicMaterial({ color: 0xd8ecff, side: T.DoubleSide, transparent: true, opacity: 0.82 });
    for (let i = 0; i < count; i++) {
      const m = new T.Mesh(new T.PlaneGeometry(0.055, 0.62 + rnd() * 0.55), mat);
      const base = new T.Vector3((rnd() - 0.5) * 20, rnd() * 13, (rnd() - 0.5) * 14);
      m.rotation.z = -0.18;
      m.position.copy(base);
      g.add(m);
      drops.push({ mesh: m, base, speed: 12 + rnd() * 7 });
    }
    g.userData = { drops };
    return g;
  }

  function animateRain(rain, t) {
    for (const d of rain.userData.drops) {
      const y = ((d.base.y - t * d.speed) % 13 + 13) % 13;
      const x = d.base.x - (13 - y) * 0.16;
      d.mesh.position.set(x, y, d.base.z);
    }
  }

  // ==========================================================================
  // STAGE 1: CH 1 — ASGARD TWILIGHT & SIF'S STOLEN GOLDEN HAIR (0.00 - 7.183s)
  // ==========================================================================
  const stage1 = new T.Group();
  scene.add(stage1);
  stage1.add(makePaperBackdrop('#0e132c', '#2a2244', true));

  const s1Floor = new T.Mesh(
    new T.PlaneGeometry(34, 28),
    new T.MeshStandardMaterial({ map: texAsgardNight, roughness: 0.92, bumpMap: C.paperBumpTex, bumpScale: 0.04 })
  );
  s1Floor.rotation.x = -Math.PI / 2;
  s1Floor.receiveShadow = true;
  stage1.add(s1Floor);

  // Terraced folded cardboard Asgard palaces in background
  const s1Houses = [
    [-7.5, 4.6, -6.5, 3.6, 3.4, 3.0, 0x8b2c20],
    [-2.5, 5.2, -7.8, 4.2, 4.2, 3.2, 0xb28234],
    [3.8, 4.8, -7.5, 4.4, 3.8, 3.2, 0x8b2c20],
    [8.2, 4.0, -5.5, 3.2, 3.2, 2.8, 0x6f4324],
    [-8.8, 3.2, -1.5, 2.8, 2.8, 2.6, 0x6f4324],
    [9.2, 3.4, -1.0, 3.0, 3.0, 2.6, 0x8b2c20],
  ];
  for (const [x, , z, w, h, d, rc] of s1Houses) {
    const b = C.makeFoldedHouse(w, h, d, texWallWarm, rc);
    b.position.set(x, 0, z);
    b.rotation.y = (x > 0 ? -0.14 : 0.14);
    stage1.add(b);
  }
  // Cross-slotted pine trees framing courtyard
  for (const [tx, tz, th] of [[-5.2, -3.5, 3.8], [6.4, -3.2, 4.1], [-6.6, 2.2, 3.0], [7.2, 2.0, 3.2]]) {
    const tr = C.makeCrossTree(sprites.norse_tree, th);
    tr.position.set(tx, 0, tz);
    stage1.add(tr);
  }

  // Open gilded carved-oak Norse pavilion dais where Sif rests
  const daybed = new T.Group();
  const bedBase = new T.Mesh(
    new T.BoxGeometry(3.4, 0.65, 2.0),
    new T.MeshStandardMaterial({ color: 0x8f281f, roughness: 0.9, bumpMap: C.paperBumpTex, bumpScale: 0.04 })
  );
  bedBase.position.y = 0.325;
  bedBase.castShadow = true; bedBase.receiveShadow = true;
  daybed.add(bedBase);
  const bedTrim = new T.Mesh(
    new T.BoxGeometry(3.52, 0.14, 2.12),
    new T.MeshStandardMaterial({ color: 0xd9a844, roughness: 0.85, bumpMap: C.paperBumpTex, bumpScale: 0.03 })
  );
  bedTrim.position.y = 0.62;
  daybed.add(bedTrim);
  for (const [px, pz] of [[-1.6, -0.9], [1.6, -0.9], [-1.6, 0.9], [1.6, 0.9]]) {
    const post = new T.Mesh(
      new T.BoxGeometry(0.18, 1.35, 0.18),
      new T.MeshStandardMaterial({ color: 0x6b411e, roughness: 0.9 })
    );
    post.position.set(px, 0.68, pz);
    daybed.add(post);
  }
  daybed.position.set(1.8, 0, -0.8);
  stage1.add(daybed);

  // Hearth brazier + flames + spiral paper smoke
  const brazier = new T.Mesh(
    new T.CylinderGeometry(0.75, 0.55, 0.7, 8),
    new T.MeshStandardMaterial({ color: 0x3b3536, roughness: 0.9 })
  );
  brazier.position.set(-4.0, 0.35, -1.8);
  stage1.add(brazier);
  const s1Flames = makeFlameCluster(0.85);
  s1Flames.position.set(-4.0, 0.65, -1.8);
  stage1.add(s1Flames);
  const s1Smoke = makeSmokeStream(6, 5.2);
  s1Smoke.position.set(-4.0, 1.5, -1.8);
  stage1.add(s1Smoke);

  // Hero Cast Stage 1: Sif, Loki, Thor + snipped golden paper hair curls!
  const s1Sif = C.makeStandee(sprites.sif, 3.1, { thickness: 0.14, baseTab: true });
  s1Sif.position.set(1.8, 0.72, -0.6);
  stage1.add(s1Sif);

  const s1Loki = C.makeStandee(sprites.loki, 3.15, { thickness: 0.14, baseTab: true });
  s1Loki.position.set(-4.5, 0, 0.4);
  stage1.add(s1Loki);

  const s1Thor = C.makeStandee(sprites.thor, 3.55, { thickness: 0.16, baseTab: true });
  s1Thor.position.set(-1.6, 0, 1.2);
  stage1.add(s1Thor);

  // 3 Snipped Golden Paper Hair Curls (spring off Sif at t=3.40s!)
  const goldCurlTex = C.makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.strokeStyle = '#1f150c'; ctx.lineWidth = 10; ctx.fillStyle = '#f5c542';
    ctx.beginPath();
    ctx.arc(64, 64, 42, 0.3, Math.PI * 1.85);
    ctx.quadraticCurveTo(85, 50, 58, 72);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  });
  const s1HairCurls = [];
  for (let i = 0; i < 3; i++) {
    const hc = C.makeStandee(goldCurlTex, 0.72, { thickness: 0.06, layers: 2, emissive: 0xffc838, emissiveIntensity: 0.25 });
    stage1.add(hc);
    s1HairCurls.push(hc);
  }
  const s1Lightning = makeLightningBolts(4);
  stage1.add(s1Lightning);
  const s1Sparkles = makeSparkleField(24, 10, 5, 7, 102);
  stage1.add(s1Sparkles);

  // ==========================================================================
  // STAGE 2: CH 2 — THUNDER CHARIOT ACROSS BIFRÖST TO NIDAVELLIR (7.183 - 14.567s)
  // ==========================================================================
  const stage2 = new T.Group();
  scene.add(stage2);
  stage2.add(makePaperBackdrop('#4f7aa6', '#ead8b6', false));

  const s2Floor = new T.Mesh(
    new T.PlaneGeometry(42, 28),
    new T.MeshStandardMaterial({ map: texAsgardDay, roughness: 0.94, bumpMap: C.paperBumpTex, bumpScale: 0.04 })
  );
  s2Floor.rotation.x = -Math.PI / 2;
  s2Floor.receiveShadow = true;
  stage2.add(s2Floor);

  // Giant Rainbow Bifröst Bridge Arch curving majestically across backdrop behind the leaping goats!
  const s2Bifrost = C.makeBifrostArch(13.5, 2.8);
  s2Bifrost.position.set(1.2, 0.0, -8.2);
  stage2.add(s2Bifrost);

  // Golden Asgard spires on far left & dark charcoal Nidavellir mountain peaks on far right!
  for (const [x, z, w, h, d] of [[-12, -5.5, 2.8, 4.4, 2.6], [-8.8, -6.2, 3.2, 5.2, 2.8]]) {
    const hse = C.makeFoldedHouse(w, h, d, texWallWarm, 0xc79234);
    hse.position.set(x, 0, z);
    stage2.add(hse);
  }

  // Dark folded paper Nidavellir mountain peaks + glowing amber forge cavern mouth (Shot 2B!)
  const s2Nidavellir = new T.Group();
  s2Nidavellir.position.set(14.5, 0, -2.5);
  const mtnMat = new T.MeshStandardMaterial({ color: 0x3b3544, roughness: 0.94, bumpMap: C.paperBumpTex, bumpScale: 0.06 });
  for (const [mx, mz, mr, mh] of [[0, -2.5, 4.5, 8.8], [-3.8, -1.8, 3.4, 6.4], [3.6, -2.0, 3.6, 7.2], [0, -0.2, 3.8, 5.6]]) {
    const pk = new T.Mesh(new T.ConeGeometry(mr, mh, 5), mtnMat);
    pk.position.set(mx, mh * 0.5, mz);
    pk.castShadow = true; pk.receiveShadow = true;
    s2Nidavellir.add(pk);
  }
  // Glowing orange cavern arch doorway in mountain base
  const caveDoor = new T.Mesh(
    new T.PlaneGeometry(2.6, 3.0),
    new T.MeshBasicMaterial({ color: 0xff8a24 })
  );
  caveDoor.position.set(0, 1.5, 2.15);
  s2Nidavellir.add(caveDoor);
  const s2CaveSmoke = makeSmokeStream(6, 6.0);
  s2CaveSmoke.position.set(0, 2.8, 2.1);
  s2Nidavellir.add(s2CaveSmoke);
  stage2.add(s2Nidavellir);

  // 5 Layered Serrated Cut-Paper Cloud Strips sliding on mechanical tracks!
  const s2CloudStrips = [];
  for (let i = 0; i < 5; i++) {
    const z = -4.2 + i * 2.15;
    const isGold = i < 2;
    const m = new T.Mesh(
      new T.PlaneGeometry(28, 3.0),
      new T.MeshStandardMaterial({
        map: isGold ? texCloudGold : texCloudStorm, alphaTest: 0.35, side: T.DoubleSide,
        roughness: 0.92, bumpMap: C.paperBumpTex, bumpScale: 0.04,
      })
    );
    m.position.set(0, 1.35 + (i % 2) * 0.2, z);
    m.castShadow = true; m.receiveShadow = true;
    stage2.add(m);
    s2CloudStrips.push({ mesh: m, speed: 1.6 + i * 0.65 });
  }

  // Hero Goat Chariot + Thor standing inside the chariot box!
  const s2ChariotRig = new T.Group();
  const s2Chariot = C.makeStandee(sprites.goat_chariot, 3.6, { thickness: 0.18, layers: 5 });
  s2ChariotRig.add(s2Chariot);
  const s2Thor = C.makeStandee(sprites.thor, 2.75, { thickness: 0.14, layers: 4 });
  s2Thor.position.set(-2.0, 1.35, -0.18);
  s2ChariotRig.add(s2Thor);
  const s2TrailLight = makeLightningBolts(3);
  s2ChariotRig.add(s2TrailLight);
  stage2.add(s2ChariotRig);

  const s2Sparkles = makeSparkleField(32, 16, 6, 8, 202);
  stage2.add(s2Sparkles);

  // ==========================================================================
  // STAGE 3: CH 3 — DWARVEN FORGE & MJÖLNIR CLIMAX #1 (14.567 - 24.567s)
  // ==========================================================================
  const stage3 = new T.Group();
  scene.add(stage3);
  stage3.add(makePaperBackdrop('#181028', '#331d3b', false));

  const s3Floor = new T.Mesh(
    new T.PlaneGeometry(28, 26),
    new T.MeshStandardMaterial({ color: 0x38283e, roughness: 0.94, bumpMap: C.paperBumpTex, bumpScale: 0.05 })
  );
  s3Floor.rotation.x = -Math.PI / 2;
  s3Floor.receiveShadow = true;
  stage3.add(s3Floor);

  // Layered folded purple-charcoal jagged paper cave theatre wings (EXACT kf_03 depth craft!)
  const rockTex = C.makeCanvasTex(512, 768, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    ctx.moveTo(0, h); ctx.lineTo(0, 0);
    ctx.lineTo(w * 0.72, 0);
    ctx.lineTo(w * 0.45, h * 0.25);
    ctx.lineTo(w * 0.92, h * 0.48);
    ctx.lineTo(w * 0.58, h * 0.74);
    ctx.lineTo(w * 0.85, h);
    ctx.closePath();
    const gr = ctx.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#3a2448'); gr.addColorStop(0.55, '#251733'); gr.addColorStop(1, '#190f24');
    ctx.fillStyle = gr; ctx.fill();
    ctx.strokeStyle = '#d4c3b4'; ctx.lineWidth = 7; ctx.stroke();
    ctx.strokeStyle = '#120a18'; ctx.lineWidth = 4; ctx.stroke();
  });
  for (let i = 0; i < 4; i++) {
    const z = -5.5 + i * 3.1;
    const xOff = 7.4 - i * 0.45;
    for (const s of [-1, 1]) {
      const wing = C.makeStandee(rockTex, 9.2, { thickness: 0.22, layers: 4 });
      wing.position.set(s * xOff, 0, z);
      wing.scale.x = s > 0 ? -1 : 1;
      wing.rotation.y = s * -0.18;
      stage3.add(wing);
    }
  }

  // Hero Dwarven Anvil & Runic Hearth Centerpiece
  const s3Anvil = C.makeStandee(sprites.anvil_forge, 3.6, { thickness: 0.22, layers: 5 });
  s3Anvil.position.set(0, 0, -0.8);
  stage3.add(s3Anvil);
  const s3Flames = makeFlameCluster(1.1);
  s3Flames.position.set(1.05, 1.65, -0.5);
  stage3.add(s3Flames);
  const s3Smoke = makeSmokeStream(7, 5.8);
  s3Smoke.position.set(1.05, 2.7, -0.6);
  stage3.add(s3Smoke);

  // Two Dwarven Brothers: Brokkr (left w/ hinged bellows) & Sindri (right)
  const s3Brokkr = C.makeStandee(sprites.dwarf_smith, 3.0, { thickness: 0.14, baseTab: true });
  s3Brokkr.position.set(-3.1, 0, 0.35);
  stage3.add(s3Brokkr);

  const s3Sindri = C.makeStandee(sprites.dwarf_smith, 2.95, { thickness: 0.14, baseTab: true });
  s3Sindri.scale.x = -1;
  s3Sindri.position.set(3.2, 0, 0.25);
  stage3.add(s3Sindri);

  // Articulated paper Loki-Gadfly (emerald wings!) biting Brokkr at 18.2s!
  const gadflyTex = C.makeCanvasTex(256, 192, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // Translucent parchment wings
    ctx.fillStyle = '#d6f5d0'; ctx.strokeStyle = '#181410'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.ellipse(90, 62, 54, 24, -0.45, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(162, 62, 54, 24, 0.45, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Emerald & gold insect body
    ctx.fillStyle = '#246b3a';
    ctx.beginPath(); ctx.ellipse(128, 112, 46, 26, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffdf4d';
    ctx.beginPath(); ctx.arc(164, 106, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  });
  const s3Gadfly = C.makeStandee(gadflyTex, 0.85, { thickness: 0.05, layers: 2 });
  stage3.add(s3Gadfly);

  // Multi-layered Cut-Paper Golden Starburst (explodes at 19.683s CLIMAX #1!)
  const starburstTex = C.makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, spikes = 16;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const ang = (i * Math.PI) / spikes;
      const r = i % 2 === 0 ? 242 : 108;
      const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const gr = ctx.createRadialGradient(cx, cy, 20, cx, cy, 242);
    gr.addColorStop(0, '#fffdf0'); gr.addColorStop(0.55, '#ffd44c'); gr.addColorStop(1, '#ff7718');
    ctx.fillStyle = gr; ctx.fill();
    ctx.strokeStyle = '#2a160c'; ctx.lineWidth = 8; ctx.stroke();
  });
  const s3Starburst = new T.Mesh(
    new T.PlaneGeometry(7.2, 7.2),
    new T.MeshBasicMaterial({ map: starburstTex, transparent: true, alphaTest: 0.2, side: T.DoubleSide })
  );
  s3Starburst.position.set(0, 3.0, -1.35);
  stage3.add(s3Starburst);

  // Rising Incandescent Mjölnir & Victorious Thor (Shots 3C & 3D!)
  const s3Mjolnir = C.makeStandee(sprites.mjolnir, 3.1, {
    thickness: 0.22, layers: 5, emissive: 0xffb838, emissiveIntensity: 0.32,
  });
  stage3.add(s3Mjolnir);

  const s3Thor = C.makeStandee(sprites.thor, 3.65, { thickness: 0.16, baseTab: true });
  s3Thor.position.set(0, 0, 1.5);
  stage3.add(s3Thor);

  const s3Lightning = makeLightningBolts(6);
  stage3.add(s3Lightning);
  const s3Sparkles = makeSparkleField(42, 11, 6, 7, 303);
  stage3.add(s3Sparkles);

  // ==========================================================================
  // STAGE 4: CH 4 — VIKING LONGSHIP VOYAGE INTO JOTUNHEIM SEAS (24.567 - 32.317s)
  // ==========================================================================
  const stage4 = new T.Group();
  scene.add(stage4);
  stage4.add(makePaperBackdrop('#93bfcc', '#eadfc7', false));

  const s4Floor = new T.Mesh(
    new T.PlaneGeometry(42, 30),
    new T.MeshStandardMaterial({ map: texSeaCalm, roughness: 0.92, bumpMap: C.paperBumpTex, bumpScale: 0.04 })
  );
  s4Floor.rotation.x = -Math.PI / 2;
  s4Floor.receiveShadow = true;
  stage4.add(s4Floor);

  // Distant pine-crested paper islands & painted folded cardboard fjord peaks along horizon!
  const fjordMat = new T.MeshStandardMaterial({ color: 0x7496a3, roughness: 0.94, bumpMap: C.paperBumpTex, bumpScale: 0.04 });
  for (const [fx, fz, fr, fh] of [[-14, -12, 5.2, 6.2], [-6, -13, 4.8, 5.2], [5, -13, 5.4, 5.8], [14, -12, 5.0, 6.5]]) {
    const fm = new T.Mesh(new T.ConeGeometry(fr, fh, 5), fjordMat);
    fm.position.set(fx, fh * 0.5 - 0.3, fz);
    stage4.add(fm);
  }
  for (const [ix, iz, ih] of [[-11, -7.2, 4.4], [-7.5, -7.8, 3.5], [10.5, -7.0, 4.8], [6.8, -8.2, 3.2]]) {
    const tr = C.makeCrossTree(sprites.norse_tree, ih);
    tr.position.set(ix, 0, iz);
    stage4.add(tr);
  }
  const iceMat = new T.MeshStandardMaterial({ color: 0xdff2f7, roughness: 0.86, bumpMap: C.paperBumpTex, bumpScale: 0.04 });
  for (const [bx, bz, bh] of [[-13, -3.5, 2.8], [12.5, -4.2, 3.2], [8.5, -5.8, 2.0]]) {
    const berg = new T.Mesh(new T.ConeGeometry(1.7, bh, 5), iceMat);
    berg.position.set(bx, bh * 0.5, bz);
    berg.castShadow = true;
    stage4.add(berg);
  }

  // Hero 3D Folded Cardboard Viking Dragon-Longship!
  const s4Ship = C.makeVikingShip(sprites.dragon_prow, texSail);
  s4Ship.position.set(0, 0.25, 0);
  stage4.add(s4Ship);

  const s4Thor = C.makeStandee(sprites.thor, 2.85, { thickness: 0.14 });
  s4Thor.position.set(2.2, 0.78, 0.05);
  s4Ship.add(s4Thor);

  const s4Hymir = C.makeStandee(sprites.hymir, 3.05, { thickness: 0.14 });
  s4Hymir.position.set(-2.0, 0.78, -0.05);
  s4Ship.add(s4Hymir);

  // Ox-Head Bait on a thick braided cardboard fishing rope over the bow!
  const s4Rope = new T.Mesh(
    new T.CylinderGeometry(0.055, 0.055, 4.0, 8),
    new T.MeshStandardMaterial({ color: 0xc29e65, roughness: 0.92 })
  );
  s4Ship.add(s4Rope);
  const s4Ox = C.makeStandee(sprites.ox_head, 1.35, { thickness: 0.12 });
  s4Ship.add(s4Ox);

  // 5 Layered Sliding Serrated Cardboard Glacial Wave Strips (kf_02 exact craft!)
  const s4Waves = [];
  for (let i = 0; i < 5; i++) {
    const z = -3.8 + i * 2.1;
    const m = new T.Mesh(
      new T.PlaneGeometry(26, 2.35),
      new T.MeshStandardMaterial({
        map: texWaveCalm, alphaTest: 0.35, side: T.DoubleSide,
        roughness: 0.9, bumpMap: C.paperBumpTex, bumpScale: 0.04,
      })
    );
    m.position.set(0, 0.85, z);
    m.castShadow = true; m.receiveShadow = true;
    stage4.add(m);
    s4Waves.push({ mesh: m, dir: i % 2 === 0 ? 1 : -1, sp: 1.0 + i * 0.32 });
  }

  // Glowing emerald submerged ripples beneath bow in Shot 4C
  const s4Ripple = new T.Mesh(
    new T.RingGeometry(1.0, 3.6, 36),
    new T.MeshBasicMaterial({ color: 0x3be095, transparent: true, opacity: 0.0, side: T.DoubleSide })
  );
  s4Ripple.rotation.x = -Math.PI / 2;
  s4Ripple.position.set(4.8, 0.08, 0.6);
  stage4.add(s4Ripple);

  // ==========================================================================
  // STAGE 5: CH 5 — JÖRMUNGANDR & CONCENTRIC CARDBOARD MAELSTROM (32.317 - 42.183s)
  // ==========================================================================
  const stage5 = new T.Group();
  scene.add(stage5);
  stage5.add(makePaperBackdrop('#0a122e', '#1a2e5c', false));

  // Sub-stage 5AB: Open storm sea battle with colossal Jörmungandr
  const s5Battle = new T.Group();
  stage5.add(s5Battle);
  const s5SeaFloor = new T.Mesh(
    new T.PlaneGeometry(42, 30),
    new T.MeshStandardMaterial({ map: texSeaStorm, roughness: 0.92, bumpMap: C.paperBumpTex, bumpScale: 0.04 })
  );
  s5SeaFloor.rotation.x = -Math.PI / 2;
  s5SeaFloor.receiveShadow = true;
  s5Battle.add(s5SeaFloor);

  const s5Ship = C.makeVikingShip(sprites.dragon_prow, texSail);
  s5Ship.position.set(-3.2, 0.35, 1.0);
  s5Battle.add(s5Ship);
  const s5Thor = C.makeStandee(sprites.thor, 2.85, { thickness: 0.14 });
  s5Thor.position.set(2.2, 0.78, 0.1);
  s5Ship.add(s5Thor);
  const s5MjolnirHand = C.makeStandee(sprites.mjolnir, 1.65, { thickness: 0.12, emissive: 0x7beeff, emissiveIntensity: 0.65 });
  s5MjolnirHand.position.set(3.15, 2.45, 0.25);
  s5Ship.add(s5MjolnirHand);
  const s5Hymir = C.makeStandee(sprites.hymir, 3.0, { thickness: 0.14 });
  s5Hymir.position.set(-1.9, 0.78, -0.05);
  s5Ship.add(s5Hymir);

  // Colossal World Serpent Jörmungandr towering out of storm waves!
  const s5Serpent = C.makeStandee(sprites.jormungandr, 8.6, { thickness: 0.26, layers: 6 });
  s5Serpent.scale.x = -1; // Facing left toward Thor's ship!
  s5Serpent.position.set(4.1, -0.4, -0.4);
  s5Battle.add(s5Serpent);

  const s5Waves = [];
  for (let i = 0; i < 4; i++) {
    const m = new T.Mesh(
      new T.PlaneGeometry(26, 2.6),
      new T.MeshStandardMaterial({
        map: texWaveStorm, alphaTest: 0.35, side: T.DoubleSide,
        roughness: 0.9, bumpMap: C.paperBumpTex, bumpScale: 0.04,
      })
    );
    m.position.set(0, 0.9, -3.2 + i * 2.45);
    s5Battle.add(m);
    s5Waves.push({ mesh: m, dir: i % 2 === 0 ? 1 : -1, sp: 1.8 + i * 0.45 });
  }

  // Sub-stage 5C-5F: Concentric Spinning Corrugated-Cardboard Maelstrom (EXACT kf_06!)
  const s5Vortex = new T.Group();
  stage5.add(s5Vortex);

  const s5Disc = new T.Mesh(
    new T.CircleGeometry(13.5, 48),
    new T.MeshStandardMaterial({ map: texMaelstromFloor, roughness: 0.92, bumpMap: C.paperBumpTex, bumpScale: 0.05 })
  );
  s5Disc.rotation.x = -Math.PI / 2;
  s5Disc.receiveShadow = true;
  s5Vortex.add(s5Disc);

  const s5Rings = C.makeConcentricRings(texRingOcean, [2.7, 4.3, 6.0, 7.8, 9.8], [1.1, 1.25, 1.4, 1.55, 1.75]);
  s5Vortex.add(s5Rings);

  // Tilted dragon-prow boat with golden Norse trim & painted shields orbiting on the spinning serrated rings! (kf_06 craft!)
  const s5VortexBoat = new T.Group();
  const s5VortexProw = C.makeStandee(sprites.dragon_prow, 3.6, { thickness: 0.22, layers: 5 });
  s5VortexProw.position.set(1.35, 0.22, 0);
  s5VortexBoat.add(s5VortexProw);
  const s5BoatHull = new T.Mesh(
    new T.BoxGeometry(3.85, 1.08, 1.68),
    new T.MeshStandardMaterial({ color: 0x3b2214, roughness: 0.92, bumpMap: C.paperBumpTex, bumpScale: 0.05 })
  );
  s5BoatHull.position.set(-0.55, 0.72, 0);
  s5BoatHull.castShadow = true;
  s5VortexBoat.add(s5BoatHull);
  const s5BoatTrim = new T.Mesh(
    new T.BoxGeometry(3.92, 0.16, 1.76),
    new T.MeshStandardMaterial({ color: 0xd9a848, roughness: 0.85, bumpMap: C.paperBumpTex, bumpScale: 0.03 })
  );
  s5BoatTrim.position.set(-0.55, 1.18, 0);
  s5VortexBoat.add(s5BoatTrim);
  const s5BoatDeck = new T.Mesh(
    new T.BoxGeometry(3.7, 0.1, 1.5),
    new T.MeshStandardMaterial({ color: 0x8d6138, roughness: 0.92, bumpMap: C.paperBumpTex, bumpScale: 0.04 })
  );
  s5BoatDeck.position.set(-0.55, 1.24, 0);
  s5VortexBoat.add(s5BoatDeck);
  [0x9e241d, 0xd9a838, 0x224c68].forEach((scol, k) => {
    const sh = new T.Mesh(
      new T.CylinderGeometry(0.38, 0.38, 0.08, 16),
      new T.MeshStandardMaterial({ color: scol, roughness: 0.88, bumpMap: C.paperBumpTex, bumpScale: 0.03 })
    );
    sh.rotation.x = Math.PI * 0.5;
    sh.position.set(-1.6 + k * 1.05, 0.95, 0.88);
    s5VortexBoat.add(sh);
  });

  const s5VortexThor = C.makeStandee(sprites.thor, 2.9, { thickness: 0.14 });
  s5VortexThor.position.set(0.15, 1.28, 0.05);
  s5VortexBoat.add(s5VortexThor);
  const s5VortexHymir = C.makeStandee(sprites.hymir, 2.7, { thickness: 0.14 });
  s5VortexHymir.position.set(-1.55, 1.28, -0.05);
  s5VortexBoat.add(s5VortexHymir);
  s5Vortex.add(s5VortexBoat);

  // Jörmungandr coiling inside the swirling center vortex (framed cleanly inside viewport!)
  const s5VortexSerpent = C.makeStandee(sprites.jormungandr, 5.4, { thickness: 0.24, layers: 5 });
  s5VortexSerpent.position.set(-0.8, -0.8, -1.5);
  s5Vortex.add(s5VortexSerpent);

  // Straining line that SNAPS at 40.05s!
  const s5SnapLine = new T.Mesh(
    new T.CylinderGeometry(0.06, 0.06, 4.2, 8),
    new T.MeshStandardMaterial({ color: 0xebd398, emissive: 0xffd268, emissiveIntensity: 0.3 })
  );
  s5Vortex.add(s5SnapLine);

  const s5Rain = makePaperRain(105);
  stage5.add(s5Rain);
  const s5Lightning = makeLightningBolts(5);
  stage5.add(s5Lightning);

  // ==========================================================================
  // STAGE 6: CH 6 — THE NORNS & PROPHECY OF RAGNARÖK (42.183 - 47.183s)
  // ==========================================================================
  const stage6 = new T.Group();
  scene.add(stage6);
  stage6.add(makePaperBackdrop('#0d081d', '#241645', true));

  const s6Disc = new T.Mesh(
    new T.CircleGeometry(14.0, 48),
    new T.MeshStandardMaterial({ map: texNornsFloor, roughness: 0.92, bumpMap: C.paperBumpTex, bumpScale: 0.04 })
  );
  s6Disc.rotation.x = -Math.PI / 2;
  s6Disc.receiveShadow = true;
  stage6.add(s6Disc);

  // Spectral violet concentric corrugated portal rings (seamless visual morph from Ch 5 rings!)
  const s6Rings = C.makeConcentricRings(texRingPortal, [3.2, 5.2, 7.6], [1.0, 1.25, 1.5]);
  stage6.add(s6Rings);

  // Three Tall Pale Hooded Norns around the Well of Urd!
  const s6Norns = [];
  const nornPos = [[-3.3, 0, -1.2, 0.35], [0, 0, -2.6, 0], [3.3, 0, -1.2, -0.35]];
  for (const [nx, ny, nz, ry] of nornPos) {
    const n = C.makeStandee(sprites.norn, 4.1, {
      thickness: 0.14, layers: 4, emissive: 0x624c9e, emissiveIntensity: 0.22,
    });
    n.position.set(nx, ny, nz);
    n.rotation.y = ry;
    stage6.add(n);
    s6Norns.push(n);
  }

  // Glowing Golden Fate-Threads woven between the three Norns!
  const threadMat = new T.MeshBasicMaterial({ color: 0xffdf7a });
  const s6Threads = new T.Group();
  for (let i = 0; i < 6; i++) {
    const y = 1.65 + i * 0.28;
    const pts = [new T.Vector3(-2.7, y, -0.8), new T.Vector3(0, y + 0.35 * Math.sin(i), -2.0), new T.Vector3(2.7, y, -0.8)];
    const curve = new T.CatmullRomCurve3(pts);
    const tube = new T.Mesh(new T.TubeGeometry(curve, 24, 0.035, 6, false), threadMat);
    s6Threads.add(tube);
  }
  stage6.add(s6Threads);

  // Eerie cyan-violet cut-paper spirit flame cluster at the Well of Urd (100% handcrafted paper-cutout, zero primitive cones!)
  const spiritFlameTex = C.makeCanvasTex(256, 384, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    ctx.moveTo(128, 16);
    ctx.bezierCurveTo(186, 108, 228, 200, 210, 305);
    ctx.quadraticCurveTo(188, 366, 128, 366);
    ctx.quadraticCurveTo(68, 366, 46, 305);
    ctx.bezierCurveTo(28, 200, 70, 108, 128, 16);
    ctx.closePath();
    const gr = ctx.createLinearGradient(0, 16, 0, 366);
    gr.addColorStop(0, '#a66bff'); gr.addColorStop(0.5, '#6ce6ff'); gr.addColorStop(1, '#eafcff');
    ctx.fillStyle = gr; ctx.fill();
    ctx.strokeStyle = '#1d1236'; ctx.lineWidth = 8; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(128, 118);
    ctx.bezierCurveTo(162, 185, 182, 248, 168, 314);
    ctx.quadraticCurveTo(150, 344, 128, 344);
    ctx.quadraticCurveTo(106, 344, 88, 314);
    ctx.bezierCurveTo(74, 248, 94, 185, 128, 118);
    ctx.closePath();
    ctx.fillStyle = '#e8fbff'; ctx.fill();
  });
  const s6SpiritFire = new T.Group();
  for (let i = 0; i < 3; i++) {
    const fl = C.makeStandee(spiritFlameTex, 1.9 + (i === 1 ? 0.65 : 0), {
      thickness: 0.06, layers: 2, emissive: 0x5edcff, emissiveIntensity: 0.72,
    });
    fl.position.set((i - 1) * 0.42, 0, i === 1 ? 0.14 : -0.1);
    fl.rotation.y = (i - 1) * 0.35;
    s6SpiritFire.add(fl);
  }
  s6SpiritFire.position.set(0, 0.05, 0.35);
  stage6.add(s6SpiritFire);

  const s6GiantOmen = C.makeStandee(sprites.frost_giant, 6.2, { thickness: 0.1, layers: 2 });
  s6GiantOmen.position.set(0, 0.5, -6.2);
  s6GiantOmen.userData.faceMat.color.setHex(0x281a48);
  s6GiantOmen.userData.faceMat.emissive.setHex(0x4b2a88);
  s6GiantOmen.userData.faceMat.emissiveIntensity = 0.35;
  stage6.add(s6GiantOmen);

  const s6Sparkles = makeSparkleField(34, 12, 6, 8, 606);
  stage6.add(s6Sparkles);

  // ==========================================================================
  // STAGE 7: CH 7 — ASGARD HALL, DOMINO FROST GIANTS & 'THOR' BANNER (47.183 - 59.70s)
  // ==========================================================================
  const stage7 = new T.Group();
  scene.add(stage7);
  stage7.add(makePaperBackdrop('#cf8f54', '#f4e3bd', false));

  // Cutaway Grand Asgard Oak Hall Floor + Sunlit Terraced Exterior Surroundings!
  const s7Floor = new T.Mesh(
    new T.PlaneGeometry(18, 22),
    new T.MeshStandardMaterial({ map: texHallFloor, roughness: 0.9, bumpMap: C.paperBumpTex, bumpScale: 0.04 })
  );
  s7Floor.rotation.x = -Math.PI / 2;
  s7Floor.receiveShadow = true;
  stage7.add(s7Floor);

  const s7OuterGround = new T.Mesh(
    new T.PlaneGeometry(52, 42),
    new T.MeshStandardMaterial({ map: texAsgardDay, roughness: 0.94, bumpMap: C.paperBumpTex, bumpScale: 0.04 })
  );
  s7OuterGround.rotation.x = -Math.PI / 2;
  s7OuterGround.position.y = -0.04;
  s7OuterGround.receiveShadow = true;
  stage7.add(s7OuterGround);

  // Cutaway Carved Oak Back Wall & Side Wing Walls (EXACT kf_08 cutaway palace hall!)
  const hallWallMat = new T.MeshStandardMaterial({
    map: texWallOak, roughness: 0.92, bumpMap: C.paperBumpTex, bumpScale: 0.05, side: T.DoubleSide,
  });
  const backWall = new T.Mesh(new T.BoxGeometry(18.4, 8.6, 0.35), hallWallMat);
  backWall.position.set(0, 4.3, -8.5);
  backWall.castShadow = true; backWall.receiveShadow = true;
  stage7.add(backWall);

  for (const s of [-1, 1]) {
    const sw = new T.Mesh(new T.BoxGeometry(0.35, 7.2, 18.0), hallWallMat);
    sw.position.set(s * 9.0, 3.6, 0.5);
    sw.castShadow = true; sw.receiveShadow = true;
    stage7.add(sw);
    // Carved wooden hall pillars along walls
    for (let pz = -6; pz <= 6; pz += 4) {
      const pil = new T.Mesh(
        new T.BoxGeometry(0.65, 7.6, 0.65),
        new T.MeshStandardMaterial({ color: 0x5c371d, roughness: 0.92, bumpMap: C.paperBumpTex, bumpScale: 0.05 })
      );
      pil.position.set(s * 8.4, 3.8, pz);
      pil.castShadow = true;
      stage7.add(pil);
    }
  }

  // Terraced Folded Cardboard Asgard Town Houses & Cross-Slotted Pines outside hall (kf_07!)
  for (const [hx, hz, hw, hh, hd, rc] of [
    [-13.5, -6.5, 3.4, 3.8, 3.0, 0x8b281c], [13.5, -6.5, 3.4, 3.8, 3.0, 0x8b281c],
    [-13.2, 0.5, 3.2, 3.2, 2.8, 0xb88635], [13.2, 0.5, 3.2, 3.2, 2.8, 0xb88635],
    [-12.2, 6.2, 3.0, 2.8, 2.8, 0x734224], [12.2, 6.2, 3.0, 2.8, 2.8, 0x734224],
    [-6.0, -12.2, 4.2, 5.4, 3.4, 0xc29238], [6.0, -12.2, 4.2, 5.4, 3.4, 0xc29238],
  ]) {
    const b = C.makeFoldedHouse(hw, hh, hd, texWallWarm, rc);
    b.position.set(hx, 0, hz);
    stage7.add(b);
  }
  for (const [tx, tz, th] of [[-11.2, -3.2, 3.8], [11.2, -3.2, 3.8], [-10.8, 4.0, 3.4], [10.8, 4.0, 3.4]]) {
    const tr = C.makeCrossTree(sprites.norse_tree, th);
    tr.position.set(tx, 0, tz);
    stage7.add(tr);
  }

  // Gilded Royal Dais at back of hall where Odin & Golden-Haired Sif stand
  const dais = new T.Mesh(
    new T.BoxGeometry(6.8, 0.65, 2.6),
    new T.MeshStandardMaterial({ color: 0xb68638, roughness: 0.88, bumpMap: C.paperBumpTex, bumpScale: 0.04 })
  );
  dais.position.set(0, 0.325, -6.8);
  dais.receiveShadow = true;
  stage7.add(dais);

  const s7Odin = C.makeStandee(sprites.odin, 3.55, { thickness: 0.14, baseTab: true });
  s7Odin.position.set(-1.6, 0.65, -6.6);
  stage7.add(s7Odin);

  const s7Sif = C.makeStandee(sprites.sif, 3.2, { thickness: 0.14, baseTab: true });
  s7Sif.position.set(1.7, 0.65, -6.6);
  stage7.add(s7Sif);

  // 6 Towering Cardboard Frost Giant Standees lined down the banquet hall (NO baseTab so they topple 100% FLAT like real cards!)
  const s7Giants = [];
  const giantSlots = [
    [-2.1, 3.4], [2.1, 2.2], [-2.2, 0.6], [2.2, -0.8], [-1.9, -2.5], [1.9, -3.8],
  ];
  giantSlots.forEach(([gx, gz], idx) => {
    const fg = C.makeStandee(sprites.frost_giant, 3.75, { thickness: 0.18, layers: 5, baseTab: false });
    fg.position.set(gx, 0, gz);
    fg.rotation.y = gx > 0 ? -0.22 : 0.22;
    stage7.add(fg);
    s7Giants.push({ mesh: fg, baseX: gx, baseZ: gz, fallAt: 54.95 + idx * 0.17 });
  });

  // Hero Thor in Foreground + Spinning Thrown Mjölnir (crisp dark iron runes readable mid-flight!)
  const s7Thor = C.makeStandee(sprites.thor, 3.65, { thickness: 0.16, baseTab: true });
  s7Thor.position.set(0, 0, 7.0);
  stage7.add(s7Thor);

  const s7Mjolnir = C.makeStandee(sprites.mjolnir, 2.15, {
    thickness: 0.18, layers: 5, emissive: 0xffc852, emissiveIntensity: 0.28,
  });
  stage7.add(s7Mjolnir);

  const s7Lightning = makeLightningBolts(6);
  stage7.add(s7Lightning);

  // 7 Fluttering Paper Ravens (Huginn & Muninn + flock) rising in finale (57.3 - 59.4s!)
  const s7Ravens = [];
  const rRnd = C.mulberry32(777);
  for (let i = 0; i < 7; i++) {
    const rv = C.makeStandee(sprites.raven, 1.35 + (i % 3) * 0.25, { thickness: 0.08, layers: 3 });
    stage7.add(rv);
    s7Ravens.push({
      mesh: rv,
      x0: (i - 3) * 1.85 + (rRnd() - 0.5) * 0.8,
      z0: -2.0 + (rRnd() - 0.5) * 6.0,
      delay: 57.15 + i * 0.12,
      dir: i % 2 === 0 ? 1 : -1,
    });
  }

  // DIEGETIC HANGING CARVED-PARCHMENT BANNER: "THOR" mounted on palace back wall! (kf_08!)
  const s7BannerGroup = new T.Group();
  const s7Banner = C.makeStandee(texBannerThor, 2.75, { thickness: 0.16, layers: 4 });
  s7Banner.position.set(0, -2.75, 0); // Pivot from TOP cords so it hangs & sways naturally!
  s7BannerGroup.add(s7Banner);
  // Twin hanging brass cords
  const cordMat = new T.MeshStandardMaterial({ color: 0xd9a844, roughness: 0.7 });
  for (const cx of [-3.6, 3.6]) {
    const cord = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 1.6, 6), cordMat);
    cord.position.set(cx, 0.75, 0);
    s7BannerGroup.add(cord);
  }
  s7BannerGroup.position.set(0, 7.65, -8.12);
  stage7.add(s7BannerGroup);

  // Optional Discreet Parchment Foot-Scroll: "MADE BY studio" (ONLY when ?credit=1!)
  const s7CreditBanner = C.makeStandee(texBannerCredit, 0.92, { thickness: 0.1, layers: 3 });
  s7CreditBanner.position.set(0, 0.22, 3.2);
  s7CreditBanner.visible = false;
  stage7.add(s7CreditBanner);

  const s7Sparkles = makeSparkleField(46, 16, 7, 14, 707);
  stage7.add(s7Sparkles);

  // ==========================================================================
  // 4. CAMERA-ATTACHED PHYSICAL PAPER TRANSITION WIPES (Wave @ 32s & Parchment @ 47s!)
  // ==========================================================================
  const wipeRig = new T.Group();
  camera.add(wipeRig);
  scene.add(camera);

  // Giant serrated cardboard wave wipe rising across full lens (31.85 - 32.40s)
  const waveWipeMesh = new T.Mesh(
    new T.PlaneGeometry(5.6, 2.8),
    new T.MeshBasicMaterial({ map: texWaveStorm, transparent: true, alphaTest: 0.15, depthTest: false })
  );
  waveWipeMesh.renderOrder = 999;
  waveWipeMesh.visible = false;
  wipeRig.add(waveWipeMesh);

  // Heavy crinkled folded golden parchment leaf wipe (46.75 - 47.28s)
  const parchWipeMesh = new T.Mesh(
    new T.PlaneGeometry(5.4, 3.2),
    new T.MeshBasicMaterial({ map: C.parchmentWipeTex, side: T.DoubleSide, depthTest: false })
  );
  parchWipeMesh.renderOrder = 999;
  parchWipeMesh.visible = false;
  wipeRig.add(parchWipeMesh);

  // ==========================================================================
  // 5. DETERMINISTIC MASTER CHOREOGRAPHER: window.renderAt(t)
  // ==========================================================================
  const stages = [stage1, stage2, stage3, stage4, stage5, stage6, stage7];

  function showOnly(idx) {
    for (let i = 0; i < stages.length; i++) stages[i].visible = (i === idx);
  }

  function setCam(px, py, pz, lx, ly, lz, fov = 36) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.position.set(px, py, pz);
    camera.lookAt(lx, ly, lz);
  }

  window.renderAt = function renderAt(t) {
    composer.uniforms.uTime.value = t;
    composer.uniforms.uFlash.value = 0.0;
    composer.uniforms.uBlackout.value = 0.0;
    composer.uniforms.uExposure.value = 1.05;
    composer.uniforms.uVignette.value = 0.34;
    composer.uniforms.uFocusY.value = 0.46;
    composer.uniforms.uFocusBand.value = 0.17;
    composer.uniforms.uBlurStrength.value = 0.95;
    practicalLight.intensity = 0.0;
    flashLight.intensity = 0.0;
    waveWipeMesh.visible = false;
    parchWipeMesh.visible = false;

    // ----------------------------------------------------------------------
    // CHAPTER 1: Asgard Twilight & Sif's Stolen Hair (0.000 - 7.183s)
    // ----------------------------------------------------------------------
    if (t < 7.183) {
      showOnly(0);
      scene.background = new T.Color(0x121329);
      hemiLight.color.setHex(0xbcc6f5); hemiLight.groundColor.setHex(0x3b2638); hemiLight.intensity = 0.68;
      keyLight.color.setHex(0xffd9a0); keyLight.intensity = 1.55; keyLight.position.set(8, 16, 11);
      practicalLight.color.setHex(0xff7a24);
      practicalLight.position.set(-3.8, 2.2, -1.6);
      practicalLight.intensity = 4.2 + Math.sin(t * 24) * 0.7;

      // Animate hearth flames, spiral smoke, sparkles
      s1Flames.userData.tongues.forEach((fl, i) => {
        fl.scale.y = 0.85 + Math.sin(t * 16 + i * 1.9) * 0.22;
        fl.rotation.z = Math.sin(t * 9 + i) * 0.1;
      });
      animateSmoke(s1Smoke, t);
      animateSparkles(s1Sparkles, t, 0.85);

      if (t < 4.683) {
        // Shot 1A: Sneaky Loki glides along floor track & SNIPS Sif's golden hair at 3.40s!
        const u = clamp01(t / 4.683);
        setCam(lerp(-1.2, 0.3, u), lerp(6.8, 4.3, u), lerp(14.2, 8.8, u), 0.5, 1.8, -0.4, 35);
        composer.uniforms.uFocusY.value = 0.44;
        composer.uniforms.uBlurStrength.value = 1.05;

        s1Thor.visible = false;
        s1Lightning.visible = false;
        s1Sif.rotation.z = 0.06 * Math.sin(t * 1.8);
        s1Sif.position.set(1.8, 0.72, -0.6);

        // Loki slides smoothly along floor track toward Sif, snips at 3.40s, hops gleefully back!
        const approach = smooth(0.3, 2.75, t);
        const flee = smooth(3.55, 4.55, t);
        s1Loki.position.set(lerp(-5.2, 0.15, approach) - flee * 2.2, Math.abs(Math.sin(t * 9)) * 0.14 * (approach < 1 || flee > 0 ? 1 : 0), 0.25);
        s1Loki.rotation.z = t > 2.8 && t < 3.55 ? -0.22 * Math.sin((t - 2.8) * 8) : 0.08 * Math.sin(t * 6);
        s1Loki.rotation.y = flee > 0.1 ? -0.35 : 0.2;

        // Snipped golden hair curls ONLY appear at 3.40s springing cleanly out from Loki's shears onto the floor!
        const cutT = t - 3.40;
        s1HairCurls.forEach((hc, i) => {
          if (cutT < 0) {
            hc.visible = false;
          } else {
            hc.visible = true;
            const p = clamp01(cutT / 0.85);
            hc.position.set(
              1.15 - p * (1.1 + i * 0.45),
              Math.max(0.16, 2.3 + p * 1.2 - p * p * 3.5),
              -0.1 + p * (0.45 + i * 0.2)
            );
            hc.rotation.z = p * (3.5 + i * 1.4);
          }
        });
        if (Math.abs(cutT) < 0.14) composer.uniforms.uFlash.value = 0.28 * (1 - Math.abs(cutT) / 0.14);
      } else {
        // Shot 1B (4.683 - 7.183s): THOR SLAMS IN FURIOUS WITH LIGHTNING!
        const lt = t - 4.683;
        const u = clamp01(lt / 2.5);
        const pop = easeOutBack(clamp01(lt / 0.34));
        setCam(lerp(-2.2, -0.8, u), lerp(3.4, 3.0, u), lerp(9.0, 7.2, u), 0.1, 2.0, 0.4, 36);
        composer.uniforms.uFocusY.value = 0.46;
        composer.uniforms.uBlurStrength.value = 1.15;

        s1Thor.visible = true;
        s1Thor.position.set(-1.35, 0, 1.0);
        // Cardboard pop-up slam from flat to upright!
        s1Thor.rotation.x = lerp(-Math.PI * 0.48, 0, pop);
        s1Thor.rotation.z = Math.sin(lt * 22) * 0.05 * Math.exp(-lt * 2.0);

        s1Loki.position.set(1.95 + u * 0.6, 0, 0.65);
        s1Loki.rotation.z = -0.26 - 0.08 * Math.sin(lt * 18); // Cowering backward!
        s1HairCurls.forEach((hc, i) => { hc.visible = true; hc.position.set(0.5 + i * 0.4, 0.16, 0.3); });

        // Crackling cut-paper lightning behind furious Thor!
        s1Lightning.visible = true;
        const flicker = Math.sin(lt * 42) > -0.25;
        s1Lightning.userData.bolts.forEach((b, i) => {
          b.visible = flicker && ((Math.floor(lt * 16) + i) % 2 === 0);
          b.position.set(-2.6 + i * 0.9, 1.8 + (i % 2) * 0.5, 0.35 - i * 0.15);
          b.rotation.z = (i - 1.5) * 0.28;
        });
        flashLight.color.setHex(0x88e6ff);
        flashLight.position.set(-1.3, 3.5, 1.8);
        flashLight.intensity = flicker ? 6.5 : 1.5;
      }

    // ----------------------------------------------------------------------
    // CHAPTER 2: Goat Chariot Across Bifröst to Nidavellir (7.183 - 14.567s)
    // ----------------------------------------------------------------------
    } else if (t < 14.567) {
      showOnly(1);
      scene.background = new T.Color(0x9fb8c9);
      hemiLight.color.setHex(0xfff5e0); hemiLight.groundColor.setHex(0x6d6152); hemiLight.intensity = 0.88;
      keyLight.color.setHex(0xfff0cc); keyLight.intensity = 1.95; keyLight.position.set(8, 18, 12);

      // Slide layered serrated cardboard cloud strips right-to-left!
      const lt = t - 7.183;
      s2CloudStrips.forEach((cs) => {
        cs.mesh.position.x = -((lt * cs.speed) % 10) + 4.5;
      });
      animateSmoke(s2CaveSmoke, t);
      animateSparkles(s2Sparkles, t, 1.0);

      if (t < 12.183) {
        // Shot 2A (7.183 - 12.183s): Goat Chariot thundering rightward across Bifröst clouds!
        const u = clamp01(lt / 5.0);
        const cx = lerp(-6.2, 5.2, u);
        s2ChariotRig.position.set(cx, 0.45 + Math.abs(Math.sin(lt * 11)) * 0.32, 0.2);
        s2ChariotRig.rotation.z = Math.sin(lt * 11) * 0.055;
        s2Thor.rotation.z = -Math.sin(lt * 11) * 0.04;

        // Trailing electric sparks behind chariot hooves
        s2TrailLight.userData.bolts.forEach((b, i) => {
          b.visible = ((Math.floor(lt * 18) + i) % 3) === 0;
          b.scale.setScalar(0.45);
          b.position.set(-3.4 - i * 0.8, 0.5 + i * 0.25, -0.2);
          b.rotation.z = 1.1 + i * 0.2;
        });

        setCam(cx - 1.2, 4.9, 13.4 - u * 1.4, cx + 1.0, 2.3, -0.6, 36);
        composer.uniforms.uFocusY.value = 0.45;
        composer.uniforms.uBlurStrength.value = 0.92;
      } else {
        // Shot 2B (12.183 - 14.567s): Swoop into dark charcoal Nidavellir Forge Mountain!
        const u = clamp01((t - 12.183) / 2.384);
        scene.background = new T.Color(0x3a3c52);
        keyLight.intensity = lerp(1.6, 0.9, u);
        practicalLight.color.setHex(0xff8420);
        practicalLight.position.set(14.5, 2.4, 0.6);
        practicalLight.intensity = 7.5;

        s2ChariotRig.position.set(lerp(6.8, 10.2, u), 0.35 + Math.abs(Math.sin(t * 9)) * 0.16 * (1 - u), 0.4);
        s2TrailLight.visible = false;
        setCam(lerp(10.5, 14.2, u), lerp(5.4, 2.5, u), lerp(11.8, 2.8, u), 14.5, 2.0, -1.0, 38);
        composer.uniforms.uFocusY.value = 0.48;
        composer.uniforms.uBlurStrength.value = 0.85;
      }

    // ----------------------------------------------------------------------
    // CHAPTER 3: The Forging of Mjölnir — CLIMAX #1 & SILENCE DROP #1 (14.567 - 24.567s)
    // ----------------------------------------------------------------------
    } else if (t < 24.567) {
      showOnly(2);
      scene.background = new T.Color(0x1b112c);
      hemiLight.color.setHex(0x9a7ec4); hemiLight.groundColor.setHex(0x452216); hemiLight.intensity = 0.56;
      keyLight.color.setHex(0xffc88a); keyLight.intensity = 1.1; keyLight.position.set(6, 15, 10);
      practicalLight.color.setHex(0xff7818);
      practicalLight.position.set(0.6, 2.6, 0.4);
      practicalLight.intensity = 7.5 + Math.sin(t * 28) * 1.2;

      s3Flames.userData.tongues.forEach((fl, i) => {
        fl.scale.y = 0.9 + Math.sin(t * 18 + i * 2.1) * 0.28;
      });
      animateSmoke(s3Smoke, t);
      animateSparkles(s3Sparkles, t, t >= 19.683 ? 1.45 : 0.75);

      s3Starburst.visible = false;
      s3Mjolnir.visible = false;
      s3Thor.visible = false;
      s3Gadfly.visible = false;
      s3Lightning.visible = false;
      s3Brokkr.visible = true;
      s3Sindri.visible = true;

      if (t < 17.183) {
        // Shot 3A: Pushing through purple layered rock flats into dwarven forge!
        const u = clamp01((t - 14.567) / 2.616);
        setCam(0, lerp(4.8, 3.8, u), lerp(13.8, 9.2, u), 0, 2.0, -0.4, 36);
        s3Brokkr.rotation.z = Math.sin(t * 11) * 0.12; // Pumping forge bellows!
        s3Sindri.rotation.z = -Math.sin(t * 11 + 1.5) * 0.14; // Hammering iron!
        composer.uniforms.uBlurStrength.value = 1.05;
      } else if (t < 19.683) {
        // Shot 3B: Macro close-up! Loki-Gadfly bites Brokkr (18.2s) -> SILENCE DROP #1 (19.05-19.65s)!
        const u = clamp01((t - 17.183) / 2.500);
        setCam(lerp(-1.5, -0.6, u), lerp(3.4, 3.0, u), lerp(6.8, 5.4, u), -0.8, 2.1, -0.1, 34);
        composer.uniforms.uFocusY.value = 0.48;
        composer.uniforms.uBlurStrength.value = 1.3;

        s3Gadfly.visible = true;
        const bite = smooth(17.25, 18.25, t);
        const flyOff = smooth(18.55, 19.3, t);
        s3Gadfly.position.set(
          lerp(-5.2, -2.55, bite) - flyOff * 2.2,
          lerp(4.4, 2.55, bite) + Math.sin(t * 48) * 0.12 + flyOff * 1.5,
          0.95
        );
        s3Gadfly.rotation.z = Math.sin(t * 55) * 0.18;
        // Brokkr recoils when stung at 18.25s!
        const stung = smooth(18.2, 18.55, t);
        s3Brokkr.rotation.z = lerp(Math.sin(t * 10) * 0.08, 0.28, stung);

        // SILENCE DROP #1 (19.05 - 19.65s): Dramatic tension hold right before anvil strike!
        if (t >= 19.05) {
          const su = clamp01((t - 19.05) / 0.60);
          practicalLight.intensity = lerp(7.5, 14.0, su);
          s3Mjolnir.visible = true;
          s3Mjolnir.position.set(-0.6, lerp(1.5, 2.2, su), 0.1);
          s3Mjolnir.scale.setScalar(0.55);
          s3Mjolnir.rotation.z = -0.35;
        }
      } else if (t < 22.183) {
        // Shot 3C (19.683 - 22.183s): ANVIL STRIKE CLIMAX #1! Starburst & Rising Glowing Mjölnir!
        const lt = t - 19.683;
        const u = clamp01(lt / 2.500);
        setCam(0, lerp(3.4, 3.8, u), lerp(7.6, 9.2, u), 0, 2.6, -0.4, 36);
        composer.uniforms.uFocusY.value = 0.50;
        composer.uniforms.uBlurStrength.value = 1.05;

        // Instant blinding impact flash at 19.683s decaying smoothly
        composer.uniforms.uFlash.value = Math.max(0, 0.72 * Math.exp(-lt * 4.5));

        // Giant multi-spiked golden paper starburst blooms behind anvil!
        s3Starburst.visible = true;
        const burstSc = easeOutBack(clamp01(lt / 0.35)) * (1.0 + Math.sin(lt * 10) * 0.06);
        s3Starburst.scale.setScalar(burstSc);
        s3Starburst.rotation.z = lt * 0.65;

        // Glowing Runic Mjölnir rises spinning DEAD-CENTER inside the golden starburst!
        s3Mjolnir.visible = true;
        s3Mjolnir.scale.setScalar(lerp(0.55, 0.88, easeOutBack(clamp01(lt / 0.55))));
        s3Mjolnir.position.set(0, lerp(0.95, 1.45, smooth(0, 0.65, lt)) + Math.sin(lt * 4) * 0.1, 0.45);
        s3Mjolnir.rotation.y = lt * 2.2;
        s3Mjolnir.rotation.z = Math.sin(lt * 3) * 0.08;
        flashLight.color.setHex(0xffd268);
        flashLight.position.set(0, 3.2, 2.0);
        flashLight.intensity = 9.0;
      } else {
        // Shot 3D (22.183 - 24.567s): Thor stands triumphant before the blazing forge crackling with cavern lightning!
        const lt = t - 22.183;
        const u = clamp01(lt / 2.384);
        setCam(lerp(-0.8, 0.6, u), lerp(3.5, 3.1, u), lerp(10.8, 8.4, u), 0, 2.2, 0.8, 36);

        s3Thor.visible = true;
        s3Thor.position.set(0, 0, 1.5);
        s3Thor.rotation.x = lerp(-0.35, 0, easeOutBack(clamp01(lt / 0.35)));
        s3Mjolnir.visible = false; // Thor's standee ALREADY holds Mjölnir cleanly in hand — zero duplicate floating hammer!

        s3Lightning.visible = true;
        const fl = Math.sin(lt * 38) > -0.35;
        s3Lightning.userData.bolts.forEach((b, i) => {
          b.visible = fl && ((Math.floor(lt * 15) + i) % 2 === 0);
          b.position.set(-4.2 + i * 1.65, 1.5 + (i % 2) * 0.9, 0.6 - (i % 3) * 0.7);
          b.rotation.z = (i - 2.5) * 0.25;
        });
        flashLight.color.setHex(0x88ecff);
        flashLight.position.set(0.8, 4.4, 2.5);
        flashLight.intensity = fl ? 8.5 : 2.5;
      }

    // ----------------------------------------------------------------------
    // CHAPTER 4: Viking Dragon-Longship Voyage Into Jotunheim Seas (24.567 - 32.317s)
    // ----------------------------------------------------------------------
    } else if (t < 32.317) {
      showOnly(3);
      scene.background = new T.Color(0x9bc2ce);
      hemiLight.color.setHex(0xfff6e5); hemiLight.groundColor.setHex(0x36607a); hemiLight.intensity = 0.88;
      keyLight.color.setHex(0xfff2d2); keyLight.intensity = 1.9; keyLight.position.set(9, 18, 12);

      const lt = t - 24.567;
      // Slide stacked serrated paper waves & rock Viking longship + synchronized paper oars!
      s4Waves.forEach((w) => {
        w.mesh.position.x = Math.sin(lt * w.sp) * 1.8 * w.dir;
        w.mesh.position.y = 0.82 + Math.cos(lt * w.sp * 1.4) * 0.14;
      });
      s4Ship.position.y = 0.35 + Math.sin(lt * 2.8) * 0.22;
      s4Ship.rotation.z = Math.sin(lt * 2.4) * 0.05;
      s4Ship.userData.oars.forEach((o) => {
        const ph = lt * 3.8 + o.idx * 0.22;
        o.pivot.rotation.y = Math.sin(ph) * 0.42 * o.side;
        o.pivot.rotation.x = Math.cos(ph) * 0.22 * o.side;
      });

      if (t < 27.183) {
        // Shot 4A (24.567 - 27.183s): Hero side-3/4 tracking shot (EXACT kf_02 craft!)
        const u = clamp01(lt / 2.616);
        s4Ship.position.x = lerp(-2.2, 1.4, u);
        s4Ox.visible = false; s4Rope.visible = false;
        s4Ripple.material.opacity = 0;
        setCam(lerp(-0.4, 2.2, u), lerp(5.8, 5.2, u), lerp(13.2, 11.4, u), s4Ship.position.x + 0.5, 2.4, 0, 35);
        composer.uniforms.uFocusY.value = 0.46;
        composer.uniforms.uBlurStrength.value = 1.05;
      } else if (t < 29.683) {
        // Shot 4B (27.183 - 29.683s): Macro close-up over prow! Thor lowers Ox-Head bait! (EXACT kf_04!)
        const u = clamp01((t - 27.183) / 2.500);
        s4Ship.position.x = 0;
        s4Ox.visible = true; s4Rope.visible = true;
        const dropY = lerp(2.1, -0.35, smooth(0.15, 0.88, u));
        s4Ox.position.set(4.6, dropY, 1.35);
        s4Rope.position.set(4.6, (dropY + 2.7) * 0.5, 1.35);
        s4Rope.scale.y = Math.max(0.2, (2.7 - dropY) / 4.0);
        s4Ripple.material.opacity = 0;

        setCam(lerp(5.2, 4.4, u), lerp(4.2, 3.6, u), lerp(7.2, 5.8, u), 2.8, 2.0, 0.4, 34);
        composer.uniforms.uFocusY.value = 0.48;
        composer.uniforms.uBlurStrength.value = 1.35;
      } else {
        // Shot 4C (29.683 - 32.317s): Emerald serpent ripples pulse, rope jerks taut -> PHYSICAL PAPER WAVE WIPE!
        const u = clamp01((t - 29.683) / 2.634);
        s4Ship.position.x = 0;
        s4Ship.rotation.z = -0.08 - Math.sin(t * 16) * 0.04 * u;
        s4Ox.visible = true; s4Rope.visible = true;
        s4Ox.position.set(4.8, -0.4 + Math.sin(t * 20) * 0.12, 1.2);
        s4Rope.position.set(4.7, 1.1, 1.2);
        s4Ripple.material.opacity = 0.55 * (0.5 + 0.5 * Math.sin(t * 12));
        s4Ripple.scale.setScalar(0.75 + u * 0.9);

        setCam(lerp(3.2, 1.8, u), lerp(6.8, 5.4, u), lerp(9.2, 7.6, u), 2.6, 1.4, 0.2, 36);
        composer.uniforms.uBlurStrength.value = 1.0;

        // PHYSICAL SERRATED PAPER-WAVE WIPE (31.82 - 32.317s) rising across full lens!
        if (t >= 31.82) {
          const wu = smooth(31.82, 32.30, t);
          waveWipeMesh.visible = true;
          waveWipeMesh.position.set(Math.sin(wu * 4) * 0.18, lerp(-2.3, 0.15, wu), -2.2);
        }
      }

    // ----------------------------------------------------------------------
    // CHAPTER 5: Jörmungandr & Concentric Maelstrom — SILENCE DROP #2 (32.317 - 42.183s)
    // ----------------------------------------------------------------------
    } else if (t < 42.183) {
      showOnly(4);
      scene.background = new T.Color(0x0d1838);
      hemiLight.color.setHex(0x88b4e6); hemiLight.groundColor.setHex(0x162448); hemiLight.intensity = 0.68;
      keyLight.color.setHex(0xcce2ff); keyLight.intensity = 1.6; keyLight.position.set(-6, 17, 10);

      animateRain(s5Rain, t);

      // Wave wipe receding cleanly on entry (32.317 - 32.72s)
      if (t < 32.72) {
        const wu = smooth(32.317, 32.72, t);
        waveWipeMesh.visible = true;
        waveWipeMesh.position.set(0, lerp(0.15, -2.5, wu), -2.2);
      }

      if (t < 37.183) {
        // Shots 5A & 5B: Open storm ocean — colossal emerald Jörmungandr towers over dragon ship!
        s5Battle.visible = true;
        s5Vortex.visible = false;

        const lt = t - 32.317;
        s5Waves.forEach((w) => {
          w.mesh.position.x = Math.sin(lt * w.sp) * 2.2 * w.dir;
        });
        s5Ship.position.y = 0.35 + Math.sin(lt * 5.2) * 0.35;
        s5Ship.rotation.z = 0.08 + Math.sin(lt * 4.5) * 0.1;
        s5Ship.userData.oars.forEach((o) => { o.pivot.rotation.y = Math.sin(lt * 5 + o.idx) * 0.3; });

        // Jörmungandr breaches & sways menacingly!
        const breach = easeOutBack(clamp01(lt / 0.75));
        s5Serpent.position.y = lerp(-5.5, -0.35, breach) + Math.sin(lt * 3.8) * 0.25;
        s5Serpent.rotation.z = Math.sin(lt * 3.2) * 0.08;

        const stormFlash = (Math.sin(t * 27) > 0.88);
        s5Lightning.visible = stormFlash;
        s5Lightning.userData.bolts.forEach((b, i) => {
          b.position.set(-4.5 + i * 2.4, 4.2, -2.8);
          b.rotation.z = (i - 2) * 0.22;
        });
        flashLight.color.setHex(0xa8eeff);
        flashLight.position.set(1, 9, 4);
        flashLight.intensity = stormFlash ? 11.0 : 0.8;
        if (stormFlash) composer.uniforms.uFlash.value = 0.22;

        if (t < 34.683) {
          // Shot 5A: Wide colossal breach reveal!
          const u = clamp01(lt / 2.366);
          setCam(lerp(0.5, 0.8, u), lerp(5.6, 4.8, u), lerp(15.2, 12.6, u), 0.6, 3.2, 0.0, 38);
          composer.uniforms.uBlurStrength.value = 0.95;
        } else {
          // Shot 5B: Dramatic low-angle clash — Thor lifts crackling Mjölnir!
          const u = clamp01((t - 34.683) / 2.500);
          setCam(lerp(-4.8, -2.6, u), lerp(4.1, 3.6, u), lerp(10.6, 8.8, u), 0.8, 3.0, 0.2, 36);
          s5MjolnirHand.position.y = 2.65 + Math.sin(t * 14) * 0.14;
          composer.uniforms.uBlurStrength.value = 1.1;
        }
      } else {
        // Shots 5C-5F (37.183 / 38.433 / 39.683 / 40.933s): EXACT 1.250s HALF-BAR PUSH-IN ON CONCENTRIC MAELSTROM RINGS!
        s5Battle.visible = false;
        s5Vortex.visible = true;
        s5Lightning.visible = false;

        const vt = t - 37.183;
        s5Rings.userData.rings.forEach((r) => { r.mesh.rotation.y = vt * r.speed * 1.15; });
        s5Disc.rotation.z = -vt * 0.45;

        // Tilted prow boat orbiting on the serrated ring!
        const orb = vt * 0.55;
        const br = 3.6;
        s5VortexBoat.position.set(Math.cos(orb) * br * 0.55 + 1.2, 0.55 + Math.sin(vt * 6) * 0.18, Math.sin(orb) * br * 0.35 + 1.1);
        s5VortexBoat.rotation.set(0.12 * Math.sin(vt * 5), -0.35, -0.14 + Math.cos(vt * 4) * 0.08);

        // Line snaps at 40.05s & Jörmungandr plunges into the abyss!
        const snapped = t >= 40.05;
        s5SnapLine.visible = !snapped;
        s5SnapLine.position.set(0.6, 2.2, 0.2);
        s5SnapLine.rotation.z = 0.85;
        const sink = snapped ? smooth(40.05, 41.3, t) : 0;
        s5VortexSerpent.position.set(-0.9, lerp(-0.75, -6.4, sink), -1.5);
        s5VortexHymir.rotation.z = t > 38.433 && t < 40.2 ? -0.32 * Math.sin((t - 38.433) * 8) : 0;

        const bx = s5VortexBoat.position.x, bz = s5VortexBoat.position.z;
        if (t < 38.433) {
          // 5C: Wide overhead whirlpool establishing
          setCam(0.4, 9.8, 12.6, 0, 1.4, 0, 38);
          composer.uniforms.uBlurStrength.value = 1.05;
        } else if (t < 39.683) {
          // 5D: Mid push-in on Hymir lunging to cut the line
          setCam(bx - 1.2, 6.8, bz + 8.6, bx - 0.4, 2.2, bz - 0.5, 36);
          composer.uniforms.uBlurStrength.value = 1.2;
        } else if (t < 40.933) {
          // 5E: Tight cut on snapping rope & plunging World Serpent!
          setCam(bx + 0.2, 5.2, bz + 6.4, 0.2, 2.1, -0.2, 35);
          if (Math.abs(t - 40.05) < 0.14) composer.uniforms.uFlash.value = 0.45 * (1 - Math.abs(t - 40.05) / 0.14);
          composer.uniforms.uBlurStrength.value = 1.3;
        } else {
          // 5F (40.933 - 42.183s): EXACT kf_06 HERO MACRO SHOT of Thor on tilted prow in concentric spinning rings!
          const su = clamp01((t - 40.933) / 1.250);
          setCam(bx + 0.5, lerp(4.6, 4.0, su), bz + lerp(5.4, 4.4, su), bx + 0.2, 2.5, bz, 34);
          composer.uniforms.uFocusY.value = 0.54;
          composer.uniforms.uBlurStrength.value = 1.4;
          // SILENCE DROP #2 (41.60 - 42.183s): Abyssal blackout plunge right before Norns reveal!
          if (t >= 41.60) {
            composer.uniforms.uBlackout.value = smooth(41.60, 42.10, t) * 0.94;
          }
        }
      }

    // ----------------------------------------------------------------------
    // CHAPTER 6: The Norns & Prophecy of Ragnarök (42.183 - 47.183s)
    // ----------------------------------------------------------------------
    } else if (t < 47.183) {
      showOnly(5);
      scene.background = new T.Color(0x110a24);
      hemiLight.color.setHex(0xb8a2f2); hemiLight.groundColor.setHex(0x1f1238); hemiLight.intensity = 0.62;
      keyLight.color.setHex(0xd4c4ff); keyLight.intensity = 1.15; keyLight.position.set(5, 16, 9);
      practicalLight.color.setHex(0x64e0ff);
      practicalLight.position.set(0, 2.2, 0.4);
      practicalLight.intensity = 5.5 + Math.sin(t * 7) * 0.9;

      const lt = t - 42.183;
      // Reveal cleanly out of Silence Drop #2 blackout
      if (lt < 0.35) composer.uniforms.uBlackout.value = (1 - smooth(0, 0.35, lt)) * 0.94;

      s6Rings.userData.rings.forEach((r) => { r.mesh.rotation.y = lt * r.speed * 0.35; });
      s6Disc.rotation.z = lt * 0.12;
      s6SpiritFire.scale.set(1 + Math.sin(lt * 9) * 0.1, 0.9 + Math.sin(lt * 13) * 0.18, 1);
      s6Norns.forEach((n, i) => { n.position.y = Math.sin(lt * 2.2 + i * 1.4) * 0.14; });
      s6GiantOmen.scale.setScalar(0.95 + Math.sin(lt * 3.5) * 0.06);
      animateSparkles(s6Sparkles, t, 1.0);

      if (t < 44.683) {
        // Shot 6A: Solemn spectral reveal of the 3 Norns weaving golden threads around portal ring!
        const u = clamp01(lt / 2.500);
        setCam(0, lerp(6.6, 5.0, u), lerp(13.2, 10.2, u), 0, 2.1, -1.0, 36);
        composer.uniforms.uFocusY.value = 0.46;
        composer.uniforms.uBlurStrength.value = 1.15;
      } else {
        // Shot 6B: Orbital intimate glide through golden fate-threads -> PHYSICAL PARCHMENT-FOLD WIPE!
        const u = clamp01((t - 44.683) / 2.500);
        const ang = lerp(-0.42, 0.42, u);
        setCam(Math.sin(ang) * 8.4, 3.8, Math.cos(ang) * 8.4, 0, 2.2, -1.2, 35);
        composer.uniforms.uFocusY.value = 0.50;
        composer.uniforms.uBlurStrength.value = 1.25;

        // PHYSICAL CRINKLED PARCHMENT-FOLD WIPE (46.72 - 47.183s) sweeping across full lens!
        if (t >= 46.72) {
          const pu = smooth(46.72, 47.16, t);
          parchWipeMesh.visible = true;
          parchWipeMesh.position.set(lerp(4.4, 0.0, pu), 0, -2.1);
          parchWipeMesh.rotation.y = lerp(-0.55, 0.0, pu);
        }
      }

    // ----------------------------------------------------------------------
    // CHAPTER 7: Defense of Asgard, Mjölnir Domino Strike & 'THOR' Finale (47.183 - 59.70s)
    // ----------------------------------------------------------------------
    } else {
      showOnly(6);
      scene.background = new T.Color(0xe6c89a);
      hemiLight.color.setHex(0xfff5dc); hemiLight.groundColor.setHex(0x8a643d); hemiLight.intensity = 0.92;
      keyLight.color.setHex(0xffebc2); keyLight.intensity = 2.0; keyLight.position.set(11, 20, 14);
      composer.uniforms.uExposure.value = 1.08;

      // Parchment wipe finishes sweeping cleanly off left (47.183 - 47.56s)
      if (t < 47.56) {
        const pu = smooth(47.183, 47.56, t);
        parchWipeMesh.visible = true;
        parchWipeMesh.position.set(lerp(0.0, -4.6, pu), 0, -2.1);
        parchWipeMesh.rotation.y = lerp(0.0, 0.55, pu);
      }

      animateSparkles(s7Sparkles, t, t >= 54.683 ? 1.5 : 0.8);

      // Default states for Stage 7
      s7Mjolnir.visible = false;
      s7Lightning.visible = false;
      s7Ravens.forEach((r) => { r.mesh.visible = false; });
      s7BannerGroup.visible = false;
      s7CreditBanner.visible = false;

      // Frost Giants march & then TOPPLE FLAT BACKWARD LIKE CARDBOARD DOMINOES at 54.95 - 56.10s!
      s7Giants.forEach((g, idx) => {
        if (t < g.fallAt) {
          g.mesh.rotation.x = 0;
          g.mesh.position.set(g.baseX, Math.abs(Math.sin(t * 7 + idx)) * (t < 50.5 ? 0.18 : 0.04), g.baseZ);
          g.mesh.rotation.z = Math.sin(t * 4.5 + idx) * 0.04;
        } else {
          const ft = t - g.fallAt;
          const p = clamp01(ft / 0.32);
          // Crisp cardboard topple with tiny physical bounce on floor!
          let fallAng = p * p * (-Math.PI * 0.49);
          if (ft > 0.32 && ft < 0.55) {
            fallAng = -Math.PI * 0.49 + Math.sin(((ft - 0.32) / 0.23) * Math.PI) * 0.14;
          } else if (ft >= 0.55) {
            fallAng = -Math.PI * 0.49;
          }
          g.mesh.rotation.x = fallAng;
          g.mesh.position.set(g.baseX, 0.04, g.baseZ);
          g.mesh.rotation.z = 0;
        }
      });

      if (t < 49.683) {
        // Shot 7A: Sunlit miniature terraced Asgard approach (EXACT kf_07 grandeur!)
        const u = clamp01((t - 47.183) / 2.500);
        setCam(lerp(-6.2, 0.0, u), lerp(9.2, 6.4, u), lerp(18.5, 14.5, u), 0, 2.0, -1.5, 38);
        s7Thor.position.set(0, 0, 8.6);
        composer.uniforms.uFocusY.value = 0.46;
        composer.uniforms.uBlurStrength.value = 1.05;
      } else if (t < 52.183) {
        // Shot 7B: Cutaway Grand Asgard Hall standoff! (EXACT kf_08 staging!)
        const u = clamp01((t - 49.683) / 2.500);
        setCam(lerp(1.4, -0.4, u), lerp(5.4, 4.6, u), lerp(15.2, 12.8, u), 0, 2.2, -1.5, 36);
        s7Thor.position.set(0, 0, lerp(8.2, 6.6, u));
        composer.uniforms.uBlurStrength.value = 1.0;
      } else if (t < 54.683) {
        // Shot 7C: Tight heroic close-up on Thor charging Mjölnir -> SILENCE DROP #3 (54.05 - 54.65s)!
        const u = clamp01((t - 52.183) / 2.500);
        s7Thor.position.set(0, 0, 6.6);
        const wind = smooth(52.3, 54.1, t);
        s7Thor.rotation.y = lerp(0, -0.28, wind);
        s7Mjolnir.visible = true;
        s7Mjolnir.position.set(lerp(0.95, 1.35, wind), lerp(2.1, 3.45, wind), 6.95);
        s7Mjolnir.rotation.z = lerp(-0.2, -0.68, wind);

        // Crackling lightning builds until 54.05s, then pure tense glowing hold in Silence Drop #3!
        const inSilence = t >= 54.05;
        s7Lightning.visible = !inSilence && (Math.sin(t * 36) > -0.2);
        s7Lightning.userData.bolts.forEach((b, i) => {
          b.scale.setScalar(0.55);
          b.position.set(0.4 + (i - 2.5) * 0.7, 2.6 + (i % 2) * 0.7, 6.5);
          b.rotation.z = (i - 2.5) * 0.35;
        });
        flashLight.color.setHex(inSilence ? 0xfff0b0 : 0x8ef0ff);
        flashLight.position.set(1.2, 3.6, 7.6);
        flashLight.intensity = inSilence ? lerp(5.0, 12.0, clamp01((t - 54.05) / 0.6)) : 5.5;

        setCam(lerp(-1.6, -0.5, u), lerp(3.4, 2.9, u), lerp(12.2, 10.6, u), 0.35, 2.35, 6.5, 34);
        composer.uniforms.uFocusY.value = 0.48;
        composer.uniforms.uBlurStrength.value = 1.3;
      } else if (t < 57.183) {
        // Shot 7D (54.683 - 57.183s): GRAND THUNDERCLAP CLIMAX #3! Mjölnir knocks all 6 Frost Giants flat like dominoes!
        const lt = t - 54.683;
        const u = clamp01(lt / 2.500);
        s7Thor.position.set(0, 0, 6.6);
        s7Thor.rotation.y = lerp(-0.28, 0.0, smooth(0, 0.25, lt));

        // Initial blinding thunderclap flash right at 54.683s!
        composer.uniforms.uFlash.value = Math.max(0, 0.78 * Math.exp(-lt * 5.0));

        // Mjölnir flies straight down the hall (54.68-55.90s), then curves smoothly BACK to Thor's hand (55.90-56.85s)!
        s7Mjolnir.visible = true;
        if (lt < 1.25) {
          const fu = clamp01(lt / 1.25);
          s7Mjolnir.position.set(Math.sin(fu * Math.PI * 3) * 1.4, 2.35, lerp(6.4, -4.6, fu));
          s7Mjolnir.rotation.set(lt * 18, 0, lt * 14);
        } else {
          const ru = smooth(1.25, 2.15, lt);
          s7Mjolnir.position.set(Math.sin(ru * Math.PI) * 3.2, lerp(2.6, 2.4, ru), lerp(-4.6, 6.85, ru));
          s7Mjolnir.rotation.set((1 - ru) * 14, 0, (1 - ru) * 12);
        }

        s7Lightning.visible = lt < 1.35;
        s7Lightning.userData.bolts.forEach((b, i) => {
          b.scale.setScalar(0.85);
          b.visible = ((Math.floor(lt * 20) + i) % 2 === 0);
          b.position.set((i - 2.5) * 1.1, 2.4, lerp(5.0, -3.5, i / 5));
          b.rotation.z = (i - 2.5) * 0.3;
        });
        flashLight.color.setHex(0x9ceeff);
        flashLight.position.copy(s7Mjolnir.position);
        flashLight.intensity = lt < 1.5 ? 10.0 : 3.5;

        setCam(lerp(4.6, 1.2, u), lerp(6.2, 5.0, u), lerp(12.2, 13.4, u), 0, 1.8, -0.5, 38);
        composer.uniforms.uBlurStrength.value = 0.95;
      } else {
        // Shot 7E (57.183 - 59.700s): REUNION, RISING PAPER RAVENS & DIEGETIC HANGING BANNER 'THOR'! (EXACT kf_08!)
        const lt = t - 57.183;
        const u = clamp01(lt / 2.517);

        // Thor joins Sif & Odin proudly at the center dais while toppled Frost Giants lie flat!
        s7Thor.position.set(0, 0.65, -5.9);
        s7Thor.rotation.set(0, 0, 0);
        s7Odin.position.set(-2.3, 0.65, -6.4);
        s7Sif.position.set(2.3, 0.65, -6.4);

        // 7 Paper Ravens (Huginn & Muninn + flock) flutter skyward across the warm sunlit hall!
        s7Ravens.forEach((r, i) => {
          const rt = t - r.delay;
          if (rt > 0) {
            r.mesh.visible = true;
            const p = clamp01(rt / 2.1);
            r.mesh.position.set(
              r.x0 + Math.sin(rt * 3.5 + i) * 1.1 + p * r.dir * 1.8,
              lerp(1.2, 9.8, p),
              r.z0 + p * 1.2
            );
            r.mesh.rotation.z = Math.sin(rt * 14 + i) * 0.16;
            r.mesh.scale.x = r.dir > 0 ? 1 : -1;
          }
        });

        // Diegetic Hanging Carved-Parchment Banner "THOR" unfurls cleanly on the back palace wall!
        s7BannerGroup.visible = true;
        const bu = easeOutBack(clamp01((t - 57.65) / 0.65));
        s7BannerGroup.position.set(0, lerp(11.0, 7.65, bu), -8.12);
        s7BannerGroup.rotation.x = Math.sin(lt * 3.2) * 0.04 * (1 - u * 0.6);

        // Optional 'MADE BY studio' parchment scroll mounted razor-sharp below the THOR banner ONLY in ?credit=1 version!
        if (SHOW_CREDIT && t >= 58.25) {
          s7CreditBanner.visible = true;
          const cu = easeOutBack(clamp01((t - 58.25) / 0.45));
          s7CreditBanner.position.set(0, lerp(-0.6, 0.06, cu), -5.18);
          s7CreditBanner.scale.setScalar(0.82);
        }

        // Smooth majestic pull-back revealing the entire sunlit miniature Asgard palace diorama!
        setCam(0, lerp(4.2, 5.7, u), lerp(9.2, 15.6, u), 0, lerp(3.4, 3.8, u), -4.5, 38);
        composer.uniforms.uFocusY.value = 0.54;
        composer.uniforms.uFocusBand.value = 0.24;
        composer.uniforms.uBlurStrength.value = 0.85;
      }
    }

    composer.render(scene, camera);
  };

  // Render frame 0 once and signal Playwright ready!
  window.renderAt(0.0);
  window.__READY__ = true;
})();
