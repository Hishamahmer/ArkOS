// A film set in real 3D: three.js behind a camera that sees the way a lens does.
// Every frame is the average of many pictures. Each is taken from another point of the lens, with the lamp at another point of itself, and at
// another moment while the shutter is open. That gives soft shadows, contact shadows, focus and motion blur without a graphics workstation.
import * as THREE from "./three.js";
export { THREE };

const W = innerWidth, H = innerHeight, TAU = Math.PI * 2;
const col = c => c instanceof THREE.Color ? c.clone() : new THREE.Color(c);
const vec = v => v instanceof THREE.Vector3 ? v.clone() : new THREE.Vector3(...v);
const halton = (i, b) => { let f = 1, r = 0; for (i++; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };

// ---------------------------------------------------------------- time
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t;
export const ease = { none: t => t, in: t => t * t * t, out: t => 1 - (1 - t) ** 3, inOut: t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2,
  back: t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2, bounce: t => t < 1 / 2.75 ? 7.5625 * t * t : t < 2 / 2.75 ? 7.5625 * (t -= 1.5 / 2.75) * t + .75 : t < 2.5 / 2.75 ? 7.5625 * (t -= 2.25 / 2.75) * t + .9375 : 7.5625 * (t -= 2.625 / 2.75) * t + .984375 };
/** 0 before frame a, 1 after frame b, and on its way in between. */
export const ramp = (f, a, b, how = "inOut") => ease[how](clamp((f - a) / Math.max(1e-6, b - a)));
/** Values along the film: keys(f, [[0, 1], [30, 2.5, "out"], [90, 2]]). A value may be a list, such as a place. */
export const keys = (f, list) => { let i = list.findIndex(k => k[0] > f); if (i < 0) return list.at(-1)[1]; if (!i) return list[0][1]; const a = list[i - 1], b = list[i]; return mix(a[1], b[1], ramp(f, a[0], b[0], b[2] || "inOut")); };
/** From 0 to 1 past it and back, like something on a spring. */
export const spring = (f, a, { every = 14, calm = .09 } = {}) => f <= a ? 0 : 1 - Math.exp(-(f - a) * calm) * Math.cos((f - a) / every * TAU);
/** A slow, never repeating wander around 0, between about -1 and 1. */
export const wander = (f, seed = 0, every = 60) => (Math.sin(f / every * TAU + seed * 7.1) + Math.sin(f / every * TAU * .618 + seed * 3.7) + Math.sin(f / every * TAU * 1.37 + seed * 1.9)) / 3;

/** A number between 0 and 1 that is always the same for the same i: chance(3), chance(3, "turn"). Math.random() would give every frame another picture. */
export const chance = (i, what = "") => { let h = 2166136261 ^ Math.round(i * 7919); for (const c of String(what)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ h >>> 15, 2246822519); h = Math.imul(h ^ h >>> 13, 3266489917); return ((h ^ h >>> 16) >>> 0) / 2 ** 32; };

// ---------------------------------------------------------------- materials
const noise = (size, seed, octaves, sx = 1, sy = 1) => {
  const out = new Float32Array(size * size); let s = seed * 9301 + 49297; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  for (let o = 0, amp = .5; o < octaves; o++, amp *= .5) {
    const nx = Math.max(1, Math.round(4 * sx * 2 ** o)), ny = Math.max(1, Math.round(4 * sy * 2 ** o)), g = Float32Array.from({ length: nx * ny }, rnd);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size * nx, v = y / size * ny, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), at = (i, j) => g[(j % ny) * nx + i % nx];
      out[y * size + x] += amp * (at(i, j) * (1 - p) * (1 - q) + at(i + 1, j) * p * (1 - q) + at(i, j + 1) * (1 - p) * q + at(i + 1, j + 1) * p * q);
    }
  }
  return out;
};
const sheet = (size, paint) => { const data = new Uint8Array(size * size * 4); for (let i = 0; i < size * size; i++) { const c = paint(i, i % size, Math.floor(i / size)); data.set([c[0], c[1], c[2], 255], i * 4); }
  const t = new THREE.DataTexture(data, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
const grey = list => sheet(Math.sqrt(list.length), i => { const v = clamp(list[i]) * 255; return [v, v, v]; });
const made = new Map(), once = (name, make) => made.get(name) ?? (made.set(name, make()), made.get(name));
const surface = { // a height map for each kind of ground
  paper: () => grey(noise(512, 3, 7).map((v, i) => v * .7 + .3 * Math.random())), stone: () => grey(noise(512, 5, 8)), felt: () => grey(noise(512, 8, 3, 12, 12).map(v => v * .5 + .5 * Math.random())),
  wood: () => { const n = noise(512, 11, 6, .5, 8); return grey(n); }, brushed: () => grey(noise(512, 13, 4, .25, 40)), linen: () => sheet(512, (i, x, y) => { const v = 128 + 60 * Math.sin(x / 512 * TAU * 64) * (((x >> 3) + (y >> 3)) & 1 ? 1 : -1) + 50 * Math.sin(y / 512 * TAU * 64); return [v, v, v]; }),
};
const tiled = (kind, repeat) => { const t = once(kind, surface[kind]).clone(); t.repeat.set(repeat, repeat); t.needsUpdate = true; return t; };
const phys = (colour, o) => new THREE.MeshPhysicalMaterial({ color: col(colour), ...o });
/** Two things a lamp made of many points gets wrong. Close to the ground hardly any light comes from below. And polished skin would show every single point:
 *  it mirrors the room instead, in which the lamp hangs as one bright shape. */
const lifelike = m => {
  if (!m?.isMeshStandardMaterial || m.userData.ark) return; m.userData.ark = true; const before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { before?.call(m, s, r);
    s.vertexShader = "varying float arkY;\n" + s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n{ vec4 p = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\narkY = (modelMatrix * p).y; }");
    s.fragmentShader = "varying float arkY;\n" + s.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
      { float up = inverseTransformDirection(normal, viewMatrix).y, open = mix(mix(.12, 1., smoothstep(0., .45, arkY)), 1., smoothstep(-.1, .8, up));
        float down = -inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix).y, seen = down < .02 ? 1. : mix(.06, 1., smoothstep(0., .5, arkY / down)); seen *= mix(.5, 1., open);
        reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= seen; reflectedLight.directSpecular *= smoothstep(.1, .42, material.roughness);
        #ifdef USE_CLEARCOAT
          clearcoatSpecularDirect *= smoothstep(.1, .42, material.clearcoatRoughness); clearcoatSpecularIndirect *= seen;
        #endif
      }`); };
  m.customProgramCacheKey = () => "ark"; m.needsUpdate = true;
};
const alive = root => root.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) lifelike(m); });
export const mat = {
  matt: (c = "#e9e2d6", o) => phys(c, { roughness: .92, ...o }),
  satin: (c = "#e9e2d6", o) => phys(c, { roughness: .45, ...o }),
  china: (c = "#fbf7ef", o) => phys(c, { roughness: .28, clearcoat: 1, clearcoatRoughness: .06, ...o }),
  gloss: (c = "#d92b2b", o) => phys(c, { roughness: .18, clearcoat: 1, clearcoatRoughness: .03, ...o }),
  metal: (c = "#c9ccd1", o) => phys(c, { metalness: 1, roughness: .24, ...o }),
  chrome: o => phys("#eef1f4", { metalness: 1, roughness: .05, ...o }),
  gold: o => phys("#efb949", { metalness: 1, roughness: .27, ...o }),
  glass: (c = "#ffffff", o) => phys(c, { roughness: .02, transmission: 1, thickness: .15, ior: 1.5, attenuationColor: col(c), attenuationDistance: 1.2, ...o }),
  /** A dark or milky drink, ink, paint: the light sits on its skin. */
  liquid: (c = "#3a1a0d", o) => phys(c, { roughness: .07, ior: 1.34, envMapIntensity: .4, ...o }),
  water: (c = "#dff1f5", o) => phys(c, { roughness: .02, transmission: .96, thickness: .5, ior: 1.33, ...o }),
  paper: (c = "#f3ecdf", o) => phys(c, { roughness: .95, bumpMap: tiled("paper", 3), bumpScale: .6, sheen: .25, sheenRoughness: .9, ...o }),
  linen: (c = "#d8cbb4", o) => phys(c, { roughness: .95, bumpMap: tiled("linen", 4), bumpScale: 2, ...o }),
  felt: (c = "#3b5d4a", o) => phys(c, { roughness: 1, bumpMap: tiled("felt", 4), bumpScale: 3, sheen: 1, sheenRoughness: .6, sheenColor: col(c).lerp(col("#ffffff"), .4), ...o }),
  stone: (c = "#b9aa8c", o) => phys(c, { roughness: .9, bumpMap: tiled("stone", 2), bumpScale: 4, ...o }),
  wood: (c = "#b98a58", o) => { const a = col(c), b = a.clone().multiplyScalar(.55), n = once("woodlist", () => noise(512, 11, 6, .5, 8));
    const map = sheet(512, i => { const k = clamp((Math.sin(n[i] * 38) * .5 + .5) * .55 + n[i] * .5), x = a.clone().lerp(b, k).convertLinearToSRGB(); return [x.r * 255, x.g * 255, x.b * 255]; }); map.colorSpace = THREE.SRGBColorSpace;
    const m = phys("#ffffff", { map, roughness: .55, bumpMap: tiled("wood", 1), bumpScale: 1, ...o }); m.userData.mean = a.clone().lerp(b, .4); return m; },
  /** Lights by itself: a lamp, a sign, a screen. */
  light: (c = "#ffd9a0", power = 4) => new THREE.MeshBasicMaterial({ color: col(c).multiplyScalar(power), toneMapped: false }),
};

// ---------------------------------------------------------------- lettering, on things and in front of them
const FACES = { sans: ["O Sans", 800], thin: ["O Sans", 450], heavy: ["O Heavy", 400], cond: ["O Cond", 400], serif: ["O Serif", 400], bold: ["O Serif", 700], typed: ["O Type", 700], hand: ["O Hand", 400] };
const css = (font, px) => { const [family, weight] = FACES[font] ?? [font, 400]; return `${weight} ${px}px "${family}"`; };
const FONTS = [["O Sans", "HankenGrotesk-wght.ttf", "100 900"], ["O Heavy", "Anton-Regular.ttf", "400"], ["O Cond", "BebasNeue-Regular.ttf", "400"], ["O Serif", "texgyretermes-regular.otf", "400"], ["O Serif", "texgyretermes-bold.otf", "700"], ["O Type", "CourierPrime-Bold.ttf", "700"], ["O Hand", "GochiHand-Regular.ttf", "400"]];
const fontsReady = Promise.all(FONTS.map(async ([name, file, weight]) => { const f = new FontFace(name, `url("/kit/fonts/${file}")`, { weight }); await f.load(); document.fonts.add(f); }));
const written = (text, { font = "heavy", px = 320, gap = 0, leading = 1, align = "center", pad = .12 } = {}) => {
  const c = document.createElement("canvas"), g = c.getContext("2d"), lines = String(text).split("\n"), set = () => { g.font = css(font, px); g.letterSpacing = gap * px + "px"; g.textBaseline = "alphabetic"; };
  set(); const m = lines.map(l => g.measureText(l)), w = Math.max(...m.map(x => x.width)), up = Math.max(...m.map(x => x.actualBoundingBoxAscent)), down = Math.max(...m.map(x => x.actualBoundingBoxDescent)), step = (up + down * .6) * 1.12 * leading;
  c.width = Math.ceil(w + 2 * pad * px); c.height = Math.ceil(up + down + step * (lines.length - 1) + 2 * pad * px); set(); g.fillStyle = "#fff";
  lines.forEach((l, i) => g.fillText(l, align === "left" ? pad * px : align === "right" ? c.width - pad * px - m[i].width : (c.width - m[i].width) / 2, pad * px + up + i * step));
  return { canvas: c, line: up };
};
const textured = (canvas, srgb = true) => { const t = new THREE.CanvasTexture(canvas); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };
/** Words as print: a texture with the words in one colour and nothing around them. */
export function ink(text, { colour = "#1a1411", ...o } = {}) {
  const { canvas, line } = written(text, o), g = canvas.getContext("2d"); g.globalCompositeOperation = "source-in"; g.fillStyle = colour; g.fillRect(0, 0, canvas.width, canvas.height);
  const map = textured(canvas); map.userData = { ratio: canvas.width / canvas.height, line: canvas.height / line }; return map;
}
/** Draw your own print: paint(g, w, h) on a canvas of that many pixels. */
export function printed(w, h, paint) { const c = document.createElement("canvas"); c.width = w; c.height = h; paint(c.getContext("2d"), w, h); const map = textured(c); map.userData = { ratio: w / h }; return map; }
export async function picture(url) {
  const img = new Image(); img.src = url; try { await img.decode(); } catch { throw Error(`The picture ${url} is missing or can't be read`); }
  const w = img.naturalWidth || 1000, h = img.naturalHeight || 1000, k = (/\.svg/i.test(url) ? 1600 : Math.min(4096, Math.max(w, h))) / Math.max(w, h), c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); const map = textured(c); map.userData = { ratio: c.width / c.height }; return map;
}

// ---------------------------------------------------------------- shapes
const mesh = (geometry, material) => { const m = new THREE.Mesh(geometry, material); m.castShadow = m.receiveShadow = true; for (const x of [].concat(material)) x.shadowSide = THREE.DoubleSide; return m; };
/** Turned on a lathe: cups, bottles, drops, lamps, coins. The outline from bottom to top as [radius, height], rounded unless `hard`. */
export function turned(outline, material = mat.china(), { sides = 96, hard = false, open = 0, arc = TAU } = {}) {
  const line = hard ? outline.map(p => new THREE.Vector2(...p)) : new THREE.SplineCurve(outline.map(p => new THREE.Vector2(...p))).getPoints(outline.length * 12).map(p => p.setX(Math.max(0, p.x))), m = mesh(new THREE.LatheGeometry(line, sides, open, arc), material);
  m.userData.line = line; return m;
}
export const box = (w, h, d, material = mat.matt(), round = .04) => mesh(new THREE.RoundedBoxGeometry(w, h, d, 6, Math.min(round, w / 2, h / 2, d / 2)), material);
export const ball = (r, material = mat.matt()) => mesh(new THREE.SphereGeometry(r, 64, 48), material);
export const rod = (r, h, material = mat.metal(), top = r) => mesh(new THREE.CylinderGeometry(top, r, h, 72), material);
/** A rope, a wire, a road, a stream. `m.userData.show(0.4)` shows its first 40 %. */
export function rope(points, r = .05, material = mat.felt("#d5321f"), { steps = points.length * 14, closed = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(vec), closed), m = mesh(new THREE.TubeGeometry(curve, steps, r, 14, closed), material), ends = closed ? [] : [0, 1].map(k => { const e = mesh(new THREE.SphereGeometry(r, 20, 14), material); e.position.copy(curve.getPointAt(k)); m.add(e); return e; });
  m.userData = { curve, show: k => { const n = Math.round(steps * clamp(k)); m.geometry.setDrawRange(0, n * 14 * 6); m.visible = n > 0; ends[1]?.position.copy(curve.getPointAt(n / steps)); } }; return m;
}
/** A flat sheet with a picture or print on it, standing up. Its height is 1 unless you say otherwise. `lit: false` shows the picture as it is. */
export function card(map, { height = 1, width = height * (map.userData?.ratio ?? 1), lit = true, rough = .9 } = {}) {
  const m = mesh(new THREE.PlaneGeometry(width, height), lit ? phys("#ffffff", { map, transparent: true, alphaTest: .02, roughness: rough, side: THREE.DoubleSide }) : new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide }));
  m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .5, side: THREE.DoubleSide }); return m;
}
/** Print on something turned: a cup, a can, a bottle. It follows the outline of `on` (what `turned` or `rod` gave you), its middle at height `y`, and looks
 *  towards +z, or `turn` further round. Add it to the same group as the thing. */
export function band(map, { on, y = 0, height = .3, turn = 0, rough = .4 } = {}) {
  const p = on?.geometry?.parameters ?? {}, line = on?.userData?.line ?? [new THREE.Vector2(p.radiusBottom ?? 1, -(p.height ?? 1) / 2), new THREE.Vector2(p.radiusTop ?? 1, (p.height ?? 1) / 2)], rows = 24, cells = 96;
  const wide = h => { let r = 0; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i]; if ((a.y - h) * (b.y - h) <= 0 && a.y !== b.y) r = Math.max(r, a.x + (b.x - a.x) * (h - a.y) / (b.y - a.y)); } return r; };
  const middle = wide(y) || 1, arc = Math.min(TAU, height * (map.userData?.ratio ?? 2) / middle), g = new THREE.BufferGeometry(), v = [], uv = [], ix = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cells; i++) { const h = y + (j / rows - .5) * height, r = (wide(h) || middle) + middle * .004, a = (i / cells - .5) * arc + turn; v.push(Math.sin(a) * r, h, Math.cos(a) * r); uv.push(i / cells, j / rows); if (i < cells && j < rows) { const k = j * (cells + 1) + i; ix.push(k, k + 1, k + cells + 1, k + 1, k + cells + 2, k + cells + 1); } }
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const m = mesh(g, phys("#ffffff", { map, transparent: true, roughness: rough, polygonOffset: true, polygonOffsetFactor: -2 })); m.castShadow = false; return m;
}
/** Many of one thing: beans, coins, rain, bricks, a crowd. `place` says for each number where it is: i => ({at: [x, y, z], turn: [x, y, z], size, colour}).
 *  In draw() `m.userData.set(i => …)` moves them all. */
export function many(thing, count, place) {
  const m = new THREE.InstancedMesh(thing.geometry, thing.material, count), o = new THREE.Object3D(), c = new THREE.Color(); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  m.userData.set = place => { for (let i = 0; i < count; i++) { const p = place(i) ?? { at: [0, 0, 0], size: 0 }; o.position.set(...p.at); o.rotation.set(...p.turn ?? [0, 0, 0]); if (Array.isArray(p.size)) o.scale.set(...p.size); else o.scale.setScalar(p.size ?? 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (p.colour) m.setColorAt(i, c.set(p.colour)); } m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.boundingBox = m.boundingSphere = null; };
  m.userData.set(place); return m;
}
/** Steam, smoke, breath, dust in a beam: soft, rising, gone at the top. In draw(): `m.userData.show(f)`, or `show(f, 0.5)` for half as much. */
export function steam({ height = 1.8, width = .6, colour = "#ffffff", strength = .3, every = 110, puffs = 14 } = {}) {
  const map = printed(256, 256, g => { for (let i = 0; i < 22; i++) { const x = 128 + (chance(i, "x") - .5) * 110, y = 128 + (chance(i, "y") - .5) * 110, r = 30 + chance(i, "r") * 45, d = g.createRadialGradient(x, y, 0, x, y, r); d.addColorStop(0, "rgba(255,255,255,.16)"); d.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = d; g.fillRect(0, 0, 256, 256); } });
  const m = new THREE.Group(), all = Array.from({ length: puffs }, () => { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: col(colour), transparent: true, depthWrite: false, toneMapped: false })); m.add(p); return p; });
  m.userData.show = (f, much = 1) => all.forEach((p, i) => { const k = ((f / every + i / puffs + chance(i) * .05) % 1 + 1) % 1, s = width * (.5 + 1.5 * k); p.position.set((wander(f, i, 150) * .5 + Math.sin(k * 5 + i)) * width * .35 * k, k * height, 0); p.scale.set(s, s * 1.3, 1); p.material.rotation = i * 2.4 + f * .004; p.material.opacity = Math.sin(Math.PI * k ** .7) * strength * much; });
  m.userData.show(0); return m;
}
// The outline of whatever is opaque in a picture, as closed curves.
function outlines(canvas, soft = .6) {
  const w = canvas.width, h = canvas.height, px = canvas.getContext("2d").getImageData(0, 0, w, h).data, a = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? 0 : px[(y * w + x) * 4 + 3] / 255, next = new Map();
  const E = { 1: [[3, 2]], 2: [[2, 1]], 3: [[3, 1]], 4: [[1, 0]], 5: [[3, 0], [1, 2]], 6: [[2, 0]], 7: [[3, 0]], 8: [[0, 3]], 9: [[0, 2]], 10: [[0, 1], [2, 3]], 11: [[0, 1]], 12: [[1, 3]], 13: [[1, 2]], 14: [[2, 3]] };
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    const v = [a(x, y), a(x + 1, y), a(x + 1, y + 1), a(x, y + 1)], k = (v[0] > .5) * 8 + (v[1] > .5) * 4 + (v[2] > .5) * 2 + (v[3] > .5);
    if (!k || k === 15) continue;
    const cut = (p, q) => (.5 - p) / (q - p || 1e-6), at = [[x + cut(v[0], v[1]), y], [x + 1, y + cut(v[1], v[2])], [x + cut(v[3], v[2]), y + 1], [x, y + cut(v[0], v[3])]], id = [`h${x},${y}`, `v${x + 1},${y}`, `h${x},${y + 1}`, `v${x},${y}`];
    for (const [s, e] of E[k]) next.set(id[s], { to: id[e], at: at[s] });
  }
  const loops = [];
  while (next.size) { let id = next.keys().next().value; const loop = []; while (next.has(id)) { const n = next.get(id); next.delete(id); loop.push(n.at); id = n.to; } if (loop.length > 8) loops.push(loop); }
  const thin = (pts, eps) => { const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const todo = [[0, pts.length - 1]];
    while (todo.length) { const [s, e] = todo.pop(), [ax, ay] = pts[s], dx = pts[e][0] - ax, dy = pts[e][1] - ay, l = Math.hypot(dx, dy) || 1e-9; let far = 0, at = 0; for (let i = s + 1; i < e; i++) { const d = l < 1e-6 ? Math.hypot(pts[i][0] - ax, pts[i][1] - ay) : Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / l; if (d > far) { far = d; at = i; } } if (far > eps) { keep[at] = 1; todo.push([s, at], [at, e]); } } return pts.filter((_, i) => keep[i]); };
  return loops.map(l => { const half = l.length >> 1; return [...thin(l.slice(0, half + 1), soft).slice(0, -1), ...thin([...l.slice(half), l[0]], soft).slice(0, -1)]; }).filter(l => l.length > 2);
}
const area = l => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const within = (p, l) => l.reduce((c, a, i) => { const b = l[(i + 1) % l.length]; return (a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0] ? !c : c; }, false);
function solid(canvas, unit, depth, bevel, soft) { // unit: how many pixels are 1 in the scene
  const w = canvas.width, h = canvas.height, loops = outlines(canvas, soft).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a))), flip = l => l.map(([x, y]) => new THREE.Vector2((x - w / 2) / unit, (h / 2 - y) / unit)), shapes = [];
  for (const l of loops) { const host = shapes.filter(s => within(l[0], s.loop)); if (host.length % 2) host.at(-1).holes.push(l); else shapes.push({ loop: l, holes: [] }); }
  const g = new THREE.ExtrudeGeometry(shapes.map(s => { const x = new THREE.Shape(flip(s.loop)); x.holes = s.holes.map(o => new THREE.Path(flip(o))); return x; }), { depth: Math.max(.001, depth - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * .8, bevelOffset: -bevel * .8, bevelSegments: 4, curveSegments: 4 });
  g.translate(0, 0, -(depth - 2 * bevel) / 2); return g;
}
/** Words as solid letters, standing up, their capitals `height` high. */
export function letters(text, { font = "heavy", height = 1, depth = height * .22, bevel = Math.min(depth, height) * .06, material = mat.gloss(), gap = .02, leading = 1, align } = {}) {
  const { canvas, line } = written(text, { font, px: 360, gap, leading, align }), g = solid(canvas, line / height, depth, bevel, .5), m = mesh(THREE.toCreasedNormals(g, .6), material);
  m.geometry.computeBoundingBox(); m.userData.width = m.geometry.boundingBox.max.x - m.geometry.boundingBox.min.x; return m;
}
/** A cut-out picture (or a logo, a drawing, an SVG) as a piece of card with an edge: its transparent parts are cut away. */
export async function piece(url, { height = 1, depth = .04, bevel = 0, edge = "#f6f0e4", rough = .9, soft = 1 } = {}) {
  const img = new Image(); img.src = url; await img.decode(); const k = Math.min(1, 900 / Math.max(img.naturalWidth || 900, img.naturalHeight || 900)), c = document.createElement("canvas"); c.width = Math.round((img.naturalWidth || 900) * k) + 4; c.height = Math.round((img.naturalHeight || 900) * k) + 4;
  c.getContext("2d").drawImage(img, 2, 2, c.width - 4, c.height - 4); const unit = c.height / height, g = solid(c, unit, depth, bevel, soft), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * unit / c.width + .5, p.getY(i) * unit / c.height + .5);
  const map = await picture(url), m = mesh(g, [phys("#ffffff", { map, roughness: rough }), phys(edge, { roughness: .95 })]); m.userData = { ratio: c.width / c.height }; return m;
}

// ---------------------------------------------------------------- the set
const ROOMS = { // what shiny things mirror: [colour, power, width, height, place], and the colour of the walls
  studio: ["#8d9096", [["#ffffff", 9, 5, 7, [-9, 5, 3]], ["#ffffff", 4, 3, 8, [9, 4, 2]], ["#ffffff", 6, 8, 5, [0, 11, 0]], ["#ffffff", 1.6, 10, 2, [0, 3, 11]]]],
  window: ["#a08d78", [["#eaf3ff", 14, 2.6, 4, [-9, 5.5, -1.6]], ["#eaf3ff", 14, 2.6, 4, [-9, 5.5, 1.6]], ["#eaf3ff", 10, 2.6, 2, [-9, 9, 0]], ["#ffd9a8", 1.2, 9, 5, [9, 3, 0]], ["#fff4e2", 1.7, 8, 7, [2, 11, 1]], ["#fff4e2", 1.3, 9, 3, [-2, 5, 11]]]],
  day: ["#9cc3e6", [["#fff3d6", 40, 1.6, 1.6, [-6, 9, 4]], ["#ffffff", 2, 14, 5, [0, 9, -8]], ["#c9a877", 1, 20, 3, [0, -4, 10]]]],
  night: ["#141a2c", [["#5b8cff", 8, 1.6, 8, [-9, 3, 2]], ["#ff9a4a", 8, 1.6, 8, [9, 3, -1]], ["#c9d6ff", 2.4, 7, 3, [0, 10, 3]], ["#7f9be0", 1.1, 12, 3, [-2, 5, 11]], ["#ffb06a", 1.4, 3, 6, [6, 3, 10]]]],
};
function mirrored(renderer, kind, sun, under) {
  const [wall, lamps] = Array.isArray(kind) ? kind : ROOMS[kind] ?? ROOMS.studio, s = new THREE.Scene(); s.background = col(wall).multiplyScalar(.55);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshBasicMaterial({ color: under ? col(under).multiplyScalar(clamp(sun.power * .28, .05, .85)) : col(wall).multiplyScalar(.3) })); floor.rotation.x = -Math.PI / 2; floor.position.y = -3; s.add(floor);
  for (const [c, power, w, h, at] of lamps) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col(c).multiplyScalar(power), side: THREE.DoubleSide })); p.position.set(...at); p.lookAt(0, 0, 0); s.add(p); }
  if (sun) { const a = Math.max(.07, sun.size) * 10, p = new THREE.Mesh(new THREE.CircleGeometry(a, 48), new THREE.MeshBasicMaterial({ color: sun.colour.clone().multiplyScalar(Math.min(60, sun.power * 9 / (a * a))), side: THREE.DoubleSide })); p.position.copy(sun.from).setLength(10); p.lookAt(0, 0, 0); s.add(p); }
  const maker = new THREE.PMREMGenerator(renderer), t = maker.fromScene(s, .03, .1, 60).texture; maker.dispose(); return t;
}
const QUAD = "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }";

export async function Stage({ frames, background = "#e9e2d6", room = "studio", shine = .55, exposure = 1, samples, shutter = .5, grain = .035, vignette = .22, glow = .12, tone = "true", reach = 0 } = {}) {
  await fontsReady;
  const canvas = document.createElement("canvas"), front = document.createElement("div");
  document.body.style.cssText += ";margin:0;overflow:hidden;background:#000"; canvas.style.cssText = "position:absolute;left:0;top:0;display:block"; front.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:hidden`; document.body.append(canvas, front);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(1); renderer.setSize(W, H); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, W / H, .05, 400);
  scene.background = background && !background.isTexture ? col(background) : background; scene.environmentIntensity = shine;

  const lamp = (map, spread) => { const l = new THREE.DirectionalLight("#ffffff", 0); l.castShadow = true; l.shadow.mapSize.set(map, map); l.shadow.radius = spread; scene.add(l, l.target); return l; };
  const sunLight = lamp(2048, 1.5), skyLight = lamp(1024, 5), clear = new Set(), bounce = new THREE.HemisphereLight("#000000", "#ffffff", 0); scene.add(bounce);
  const sun = { from: vec([-4, 6, 4]), size: .25, power: 2.6, colour: col("#fff6e8") }, sky = { power: 1.1, top: col("#f2f6ff"), side: col("#fffaf2"), bounce: .35, ground: null };
  let view = () => ({ at: [0, 1.5, 8], look: [0, 1, 0] }), draw = () => {}, words = [], under = null;

  const target = (type, extra = {}) => new THREE.WebGLRenderTarget(W, H, { type, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, ...extra });
  const one = target(THREE.HalfFloatType, { depthBuffer: true }), soft = target(THREE.HalfFloatType, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); let sum = [target(THREE.FloatType), target(THREE.FloatType)];
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadScene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; quadScene.add(quad);
  const pass = (material, to) => { quad.material = material; renderer.setRenderTarget(to); renderer.render(quadScene, flat); };
  const shader = (uniforms, fragmentShader, defines = {}) => new THREE.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), defines, vertexShader: QUAD, fragmentShader: "varying vec2 at;\n" + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
  const add = shader({ a: null, b: null, first: 1 }, "uniform sampler2D a, b; uniform float first; void main() { vec4 n = min(texture2D(b, at), vec4(60.)); gl_FragColor = vec4(n.rgb, 1.) + (first > .5 ? vec4(0.) : texture2D(a, at)); }");
  const even = shader({ a: null }, "uniform sampler2D a; void main() { vec4 s = texture2D(a, at); gl_FragColor = vec4(s.rgb / s.a, 1.); }");
  const show = shader({ a: null, m: null, exposure, grain, vignette, glow, seed: 0, px: new THREE.Vector2(W, H) }, `uniform sampler2D a, m; uniform float exposure, grain, vignette, glow, seed; uniform vec2 px;
    #include <common>
    float n(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031 + seed * .0173); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    vec3 neutral(vec3 c) { float s = .76, x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < s) return c; float d = 1. - s, q = 1. - d * d / (p + d - s); c *= q / p; float g = 1. - 1. / (.15 * (p - q) + 1.); return mix(c, vec3(q), g); }
    vec3 film(vec3 c) { c *= .72; return clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.); }
    void main() {
      vec4 s = texture2D(a, at); vec3 c = s.rgb / s.a;
      vec3 b = vec3(0.); for (int i = 0; i < 6; i++) for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { float l = float(i) + 3.; vec3 t = textureLod(m, at + vec2(x, y) * exp2(l) * .75 / px, l).rgb; float w = max(t.r, max(t.g, t.b)); b += t * smoothstep(.75, 2.2, w) * float((2 - abs(x)) * (2 - abs(y))) / 16.; }
      c = (c + b * glow * .7) * exposure;
      vec2 e = (at - .5) * vec2(min(1., px.x / px.y) * .5 + .5, min(1., px.y / px.x) * .5 + .5); c *= 1. - vignette * smoothstep(.12, .62, dot(e, e) * 2.);
      c = FILM > 0 ? film(c) : neutral(c); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(.0031308)), vec3(1. / 2.4)) - .055, step(.0031308, c));
      gl_FragColor = vec4(c + (n(at * px) + n(at * px + 91.7) - 1.) * grain * (1. - .5 * dot(c, vec3(.333))), 1.);
    }`, { FILM: tone === "film" ? 1 : 0 });

  // Where the things are that throw shadows: the lamps' shadow maps cover them, and nothing more.
  const bounds = () => { const b = new THREE.Box3(), x = new THREE.Box3(); scene.updateMatrixWorld(); scene.traverseVisible(o => { if (o.isMesh && (o.castShadow || clear.has(o)) && !o.userData.ground) b.union(x.setFromObject(o)); }); if (b.isEmpty()) b.set(vec([-2, -1, -2]), vec([2, 3, 2])); const s = b.getBoundingSphere(new THREE.Sphere()); s.radius = clamp(s.radius * 1.12, .2, reach || 14); if (reach) s.center.copy(eye.look); return s; };
  const eye = { look: vec([0, 0, 0]) }, ready = root => { alive(root); root.traverse(o => { if (o.isMesh && o.castShadow && [].concat(o.material).some(m => m.transmission > .5)) clear.add(o); }); };
  const aim = (l, dir, s) => { l.target.position.copy(s.center); l.position.copy(s.center).addScaledVector(dir, s.radius * 3); const c = l.shadow.camera; if (c.right !== s.radius) { c.left = c.bottom = -s.radius; c.right = c.top = s.radius; c.near = s.radius * .5; c.far = s.radius * 7; c.updateProjectionMatrix(); } l.shadow.normalBias = s.radius / l.shadow.mapSize.x * 2.4; l.shadow.bias = -.0004; };
  const quality = window.__QUALITY__ || "look"; let count = Math.round(samples ?? { look: 40, draft: 16, final: 72 }[quality] ?? 32), spent = [];

  const up = vec([0, 1, 0]), z = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3();
  function frame(f) {
    const began = performance.now(); let v;
    const n = count;
    for (let i = 0; i < n; i++) {
      const u = (i + .5) / n, now = f + u * shutter;   // never back over a cut that lies on this frame
      draw(now); v = view(now); eye.look.copy(vec(v.look ?? [0, 0, 0]));
      // the lens
      const at = vec(v.at), lens = v.lens ?? 50, side = 36 * Math.min(1, H / W), fov = 2 * Math.atan(side / 2 / lens); z.copy(at).sub(eye.look); const far = z.length(); z.normalize(); x.crossVectors(Math.abs(z.y) > .999 ? vec([0, 0, z.y > 0 ? -1 : 1]) : up, z).normalize(); y.crossVectors(z, x);
      if (v.roll) { const c = Math.cos(v.roll), s = Math.sin(v.roll), a = x.clone(); x.multiplyScalar(c).addScaledVector(y, s); y.multiplyScalar(c).addScaledVector(a, -s); }
      const focus = v.focus === undefined ? far : Array.isArray(v.focus) ? Math.max(.05, -vec(v.focus).sub(at).dot(z)) : v.focus, r = Math.sqrt(halton(i, 2)) * (v.blur ?? 0), t = halton(i, 3) * TAU, lx = r * Math.cos(t), ly = r * Math.sin(t), k = H / 2 / Math.tan(fov / 2) / focus;
      camera.fov = fov * 180 / Math.PI; camera.position.copy(at).addScaledVector(x, lx).addScaledVector(y, ly); camera.matrixAutoUpdate = true; camera.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      const tent = q => q < .5 ? Math.sqrt(2 * q) - 1 : 1 - Math.sqrt(2 - 2 * q);
      camera.setViewOffset(W, H, tent(halton(i, 5)) * .8 - lx * k, tent(halton(i, 7)) * .8 + ly * k, W, H);
      // the lamps; glass and water keep only a little of the light
      for (const o of clear) o.castShadow = i % 5 === 2;
      const s = bounds(), d = sun.from.clone().normalize(), a = new THREE.Vector3().crossVectors(Math.abs(d.y) > .99 ? vec([1, 0, 0]) : up, d).normalize(), b = new THREE.Vector3().crossVectors(d, a), q = Math.sqrt(halton(i, 11)) * sun.size, w = halton(i, 13) * TAU;
      aim(sunLight, d.addScaledVector(a, q * Math.cos(w)).addScaledVector(b, q * Math.sin(w)).normalize(), s); sunLight.intensity = sun.power; sunLight.color.copy(sun.colour);
      const h = (halton(i, 17) * .96 + .04), g = Math.sqrt(1 - h * h), p = halton(i, 19) * TAU; aim(skyLight, new THREE.Vector3(g * Math.cos(p), h, g * Math.sin(p)), s); skyLight.intensity = sky.power * 2; skyLight.color.copy(sky.side).lerp(sky.top, h);
      bounce.intensity = sky.power * sky.bounce * 2; bounce.groundColor.copy(sky.ground ?? (scene.background?.isColor ? scene.background : sky.side)); bounce.color.setScalar(0);
      renderer.setRenderTarget(one); renderer.render(scene, camera);
      add.uniforms.a.value = sum[0].texture; add.uniforms.b.value = one.texture; add.uniforms.first.value = i ? 0 : 1; pass(add, sum[1]); sum.reverse();
    }
    even.uniforms.a.value = sum[0].texture; pass(even, soft);
    show.uniforms.a.value = sum[0].texture; show.uniforms.m.value = soft.texture; show.uniforms.seed.value = Math.round(f) % 97; pass(show, null);
    for (const w of words) w(f);
    // Too slow for a whole film on this graphics card? Then with fewer pictures for each frame.
    if (quality !== "look" && spent.length < 4) { renderer.getContext().finish(); spent.push(performance.now() - began); if (spent.length === 4) { const each = Math.min(...spent.slice(1)), most = quality === "draft" ? 700 : 2000; if (each > most) count = Math.max(8, Math.round(count * most / each)); } }
  }

  const stage = {
    THREE, scene, camera, renderer, frames, front,
    add: (...things) => { scene.add(...things); things.forEach(ready); return things[0]; },
    /** The lamp: where it stands, how large it is (0 = hard shadows, 0.25 = a softbox, 0.6 = a big window), how strong. */
    sun: o => { if (o.from) sun.from = vec(o.from); if (o.colour) sun.colour = col(o.colour); Object.assign(sun, { size: o.size ?? sun.size, power: o.power ?? sun.power }); },
    /** The light from everywhere, with the soft dark where things touch. */
    sky: o => { for (const k of ["top", "side", "ground"]) if (o[k]) sky[k] = col(o[k]); Object.assign(sky, { power: o.power ?? sky.power, bounce: o.bounce ?? sky.bounce }); },
    /** A ground that bends up into a wall. `wall` is how far behind the middle it stands; without it the ground runs on. */
    ground: ({ colour = background, material = mat.matt(colour), wall, bend = 2, wide = 60 } = {}) => {
      const pts = [[-30, 0]]; if (wall === undefined) pts.push([60, 0]); else { pts.push([wall - bend, 0]); for (let i = 1; i <= 24; i++) { const a = i / 24 * Math.PI / 2; pts.push([wall - bend + Math.sin(a) * bend, bend - Math.cos(a) * bend]); } pts.push([wall, 40]); }
      const g = new THREE.BufferGeometry(), p = [], uv = [], ix = []; let run = 0; pts.forEach(([d, h], i) => { if (i) run += Math.hypot(d - pts[i - 1][0], h - pts[i - 1][1]); p.push(-wide / 2, h, -d, wide / 2, h, -d); uv.push(0, run / 8, wide / 8, run / 8); if (i) { const k = i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); } });
      g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); const m = mesh(g, material); m.castShadow = false; m.userData.ground = true; m.material.side = THREE.DoubleSide; under = material.userData.mean ?? material.color; scene.add(m); return m;
    },
    /** f => ({at, look, lens (mm), focus (a place or a distance), blur (0.02 a little, 0.15 a lot), roll}) */
    view: fn => { view = typeof fn === "function" ? fn : () => fn; },
    draw: fn => { draw = fn; },
    /** Words in front of the picture. `at` is the middle of the first line in px of the frame. */
    say: (text, { from = 0, to = 1e9, at = [W / 2, H * .3], size = 110, font = "heavy", colour = "#1a1411", how = "rise", every = 3, gap = 0, leading = 1.02, align = "center", turn = 0, wide } = {}) => {
      const p = document.createElement("p"); p.style.cssText = `position:absolute;margin:0;white-space:pre-line;font:${css(font, size)};line-height:${leading};letter-spacing:${gap}em;color:${colour};text-align:${align};left:${at[0]}px;top:${at[1] - size * leading / 2}px;width:${wide ? wide + "px" : "max-content"};transform:translateX(${align === "left" ? 0 : align === "right" ? -100 : -50}%) rotate(${turn}deg)`;
      const parts = String(text).split(/(\s+)/).map(w => { if (!w.trim()) { p.append(w); return null; } const o = document.createElement("span"), i = document.createElement("span"); o.style.cssText = `display:inline-block;${how === "rise" ? "overflow:hidden;padding:.12em .06em .18em;margin:-.12em -.06em -.18em;" : ""}`; i.style.display = "inline-block"; i.textContent = w; o.append(i); p.append(o); return i; }).filter(Boolean);
      front.append(p);
      words.push(f => { const on = f >= from && f < to; p.style.visibility = on ? "visible" : "hidden"; if (on) parts.forEach((w, i) => { const k = from <= 0 || how === "cut" ? +(f >= from + i * every) : ramp(f, from + i * every, from + i * every + (how === "pop" ? 9 : 11), how === "pop" ? "back" : "out"); w.style.transform = how === "rise" ? `translateY(${(1 - k) * 115}%)` : how === "pop" ? `scale(${k})` : "none"; w.style.visibility = how === "cut" && f < from + i * every || k <= 0 ? "hidden" : "inherit"; }); });
      return p;
    },
    /** The voice's times: `const at = await s.voice()`, then at("lost") is the frame of that line's first word, at("lost", 3) of its fourth, at("lost", "end") where it ends. */
    voice: async () => { const l = (await (await fetch("voice/lines.json")).json()).lines; return (id, word = 0) => { const x = l.find(y => y.id === id); if (!x) throw Error(`The script has no line "${id}"`); const w = word === "end" ? { f: x.f1 } : x.words?.[word]; if (!w) throw Error(`Line "${id}" has no word ${word}: counting starts at 0`); return w.f; }; },
    ready: async () => {
      if (!(frames > 0)) throw Error("Say how long the film is: Stage({frames: 450})");
      scene.environment = mirrored(renderer, room, sun, under); ready(scene);
      window.renderAt = frame; window.__TOTAL_FRAMES__ = frames; frame(0); renderer.getContext().finish(); spent = []; window.__READY__ = true;
    },
  };
  return stage;
}
