// The land itself in 3D: the ground with its relief, living water, wet paint, the rock the island is made of, and
// everything that grows on it. Only for the eye: the game's own map (tiles, paint grid) decides where one can walk,
// and the ground stays flat under the units, so clicking and walking are exact. Hills are light and shade.
import * as THREE from 'three';
import { RIM_ORDER, GEO, join, mat, outlineMat } from './models3d.js';

const PI = Math.PI;
const time = { value: 0 }; // shared clock for wind and water

/** Each region has its own sky, light, and colours. dir = where the sun stands (from the middle of the screen). */
export const LOOK = {
  eng: { // a bright spring morning
    sky: ['#24306e', '#4858a8', '#8f7cc9'], glow: ['255,190,220', '120,200,255', '255,230,150'], stars: 0.6,
    sun: '#fff1d2', sunI: 2.35, dir: [-620, 900, 330], hemi: ['#f3f8ff', '#7d6aa0'], hemiI: 1.0, soil: ['#8a5a3c', '#6d4a55', '#4b3a5e'], shore: '#e6d79a', lip: '#5fae4e', relief: 1,
  },
  skog: { // green shade with low golden light
    sky: ['#0f2a33', '#1f4a4a', '#4b6b45'], glow: ['160,255,170', '255,220,120', '70,160,150'], stars: 0.4,
    sun: '#ffe2a0', sunI: 2.2, dir: [-820, 640, 180], hemi: ['#d8f5dc', '#4d5a86'], hemiI: 0.92, soil: ['#6b4a32', '#4f3d3c', '#33303f'], shore: '#a89868', lip: '#3f8a46', relief: 1.5, tone: '#dbe8d0',
  },
  grotte: { // cool half-dark, lit by the crystals
    sky: ['#0d0a26', '#1b1244', '#3a1c5e'], glow: ['94,230,255', '255,110,210', '150,110,255'], stars: 0.25,
    sun: '#c9d2ff', sunI: 1.55, dir: [-260, 1000, 420], hemi: ['#b9b2ff', '#5a2f78'], hemiI: 0.95, soil: ['#5b4a86', '#41346c', '#2a2150'], shore: '#8d7fc0', lip: '#8272b5', relief: 1.8, tone: '#a99ad6',
  },
  sky: { // high up, white and clear
    sky: ['#4b6fc4', '#86a8e8', '#f3c9dd'], glow: ['255,255,255', '255,210,230', '200,230,255'], stars: 0.35,
    sun: '#fff4e6', sunI: 2.0, dir: [-480, 1000, 300], hemi: ['#f4f7ff', '#8f9fe0'], hemiI: 0.95, soil: ['#c8d2ee', '#a3b0da', '#7f8cc0'], shore: '#f7fbff', lip: '#cdd8f3', relief: 1.6, tone: '#a9bbea',
  },
  strand: { // late afternoon by the sea
    sky: ['#3a2a68', '#a4507e', '#f29a6b'], glow: ['255,190,120', '255,120,150', '255,230,170'], stars: 0.45,
    sun: '#ffd49a', sunI: 2.5, dir: [-900, 560, 260], hemi: ['#fff0e0', '#8a5a94'], hemiI: 0.95, soil: ['#d0a268', '#a87550', '#744a4e'], shore: '#fff3c9', lip: '#e3bf7c', relief: 1.2,
  },
};

/** The space around the island: a gradient in the region's colours, soft nebulas, and stars (screen-sized, fixed). */
export function skyTexture(key) {
  const L = LOOK[key] || LOOK.eng, c = document.createElement('canvas');
  c.width = 1024; c.height = 640;
  const x = c.getContext('2d'), rng = makeRng(7);
  const g = x.createLinearGradient(0, 0, 0, c.height);
  L.sky.forEach((s, i) => g.addColorStop(i / 2, s));
  x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 9; i++) {
    const cx = rng() * 1024, cy = rng() * 640, r = 120 + rng() * 260, n = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    n.addColorStop(0, `rgba(${L.glow[i % 3]},${0.1 + rng() * 0.08})`); n.addColorStop(1, `rgba(${L.glow[i % 3]},0)`);
    x.fillStyle = n; x.fillRect(0, 0, c.width, c.height);
  }
  for (let i = 0; i < 260; i++) {
    const s = rng() < 0.08 ? 2.4 : rng() < 0.3 ? 1.6 : 1;
    x.fillStyle = `rgba(255,255,255,${(0.35 + rng() * 0.6) * L.stars})`;
    x.beginPath(); x.arc(rng() * c.width, rng() * c.height, s, 0, PI * 2); x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- smooth noise ----------
function noise2(seed, cells) {
  const rng = makeRng(seed), n = cells + 1, v = new Float32Array(n * n);
  for (let i = 0; i < v.length; i++) v[i] = rng();
  for (let i = 0; i < n; i++) { v[i * n + cells] = v[i * n]; v[cells * n + i] = v[i]; }
  const sm = (t) => t * t * (3 - 2 * t);
  return (x, y) => { // x, y in cells, repeating
    x = ((x % cells) + cells) % cells; y = ((y % cells) + cells) % cells;
    const i = Math.floor(x), j = Math.floor(y), a = sm(x - i), b = sm(y - j);
    return (v[j * n + i] * (1 - a) + v[j * n + i + 1] * a) * (1 - b) + (v[(j + 1) * n + i] * (1 - a) + v[(j + 1) * n + i + 1] * a) * b;
  };
}

// ---------- the ground ----------
const CELL = 8; // world pixels per texel in the land texture

/** Land texture: r = how much water (above 0) or forest and rock (below 0), b = height of the hills, g and a = their slope. */
function landTexture(map) {
  const w = Math.ceil(map.pxW / CELL), h = Math.ceil(map.pxH / CELL), n = w * h, per = TILE / CELL;
  const field = (type) => {
    let a = new Float32Array(n), b = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (map.tiles[Math.floor(y / per) * map.w + Math.floor(x / per)] === type) a[y * w + x] = 1;
    for (let pass = 0; pass < 3; pass++) for (const [dx, dy] of [[1, 0], [0, 1]]) { // box blur, three times in each direction
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let s = 0;
        for (let k = -2; k <= 2; k++) s += a[clamp(y + dy * k, 0, h - 1) * w + clamp(x + dx * k, 0, w - 1)];
        b[y * w + x] = s / 5;
      }
      [a, b] = [b, a];
    }
    return a;
  };
  const water = field(T_WATER), rock = field(T_ROCK), big = noise2(map.w * 7 + 1, 16), mid = noise2(map.h * 5 + 2, 32), fine = noise2(99, 64);
  const d = new Uint16Array(n * 4), f = THREE.DataUtils.toHalfFloat, hills = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, X = x * CELL, Y = y * CELL;
    const hill = big(X / 190, Y / 150) * 0.62 + mid(X / 80, Y / 66) * 0.28 + fine(X / 30, Y / 30) * 0.1;
    hills[i] = hill + rock[i] * 0.16 - water[i] * 0.3;
    // (a wavy shore: the lakes are made of square tiles)
    const shore = 1 - Math.min(1, Math.abs(water[i] - 0.42) / 0.42);
    d[i * 4] = f(water[i] + shore * ((mid(X / 44 + 3, Y / 44) - 0.5) * 0.5 + (fine(X / 26, Y / 26) - 0.5) * 0.16) - rock[i]);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, H = (a, b) => hills[clamp(b, 0, h - 1) * w + clamp(a, 0, w - 1)];
    d[i * 4 + 1] = f(H(x + 2, y) - H(x - 2, y)); d[i * 4 + 2] = f(hills[i]); d[i * 4 + 3] = f(H(x, y + 2) - H(x, y - 2));
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** A tile of repeating noise for ripples and sparkle. */
let rippleTex = null;
function ripples() {
  if (rippleTex) return rippleTex;
  const S = 128, d = new Uint8Array(S * S * 4), a = noise2(5, 8), b = noise2(6, 16), c = noise2(8, 32);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    d[i] = 255 * (a(x / 16, y / 16) * 0.6 + b(x / 8, y / 8) * 0.4);
    d[i + 1] = 255 * (a(x / 16 + 3.3, y / 16 + 5.1) * 0.6 + b(x / 8 + 7.7, y / 8 + 2.2) * 0.4);
    d[i + 2] = 255 * c(x / 4, y / 4); d[i + 3] = 255;
  }
  rippleTex = new THREE.DataTexture(d, S, S);
  rippleTex.wrapS = rippleTex.wrapT = THREE.RepeatWrapping;
  rippleTex.magFilter = THREE.LinearFilter; rippleTex.minFilter = THREE.LinearMipmapLinearFilter;
  rippleTex.generateMipmaps = true;
  rippleTex.needsUpdate = true;
  return rippleTex;
}

const GROUND_FRAG = /* glsl */ `
  vec2 luv = clamp(vW / uSize, 0.0, 1.0);
  vec4 land = texture2D(uLand, luv);
  float rip = texture2D(uRip, vW / 210.0).b;
  // --- hills: only light and shade
  vec2 tilt = -land.ga * 3.1 * uRelief;
  diffuseColor.rgb *= uTone * (0.84 + 0.32 * land.b);
  float under = smoothstep(0.12, 0.62, -land.r);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uUnder, under);
  float rough = 0.93;
  vec3 glow = vec3(0.0);
  float inMap = 1.0 - smoothstep(0.0, 7.0, length(max(max(-vW, vW - uSize), 0.0)));

  // --- paint: thick, wet, with bright edges
  vec2 e = vec2(2.6) / uSize;
  vec4 p0 = texture2D(uPaint, luv);
  #ifdef LOW
  float pl = p0.a, pr = p0.a, pu = p0.a, pd = p0.a;
  #else
  float pl = texture2D(uPaint, luv - vec2(e.x, 0.0)).a, pr = texture2D(uPaint, luv + vec2(e.x, 0.0)).a;
  float pu = texture2D(uPaint, luv - vec2(0.0, e.y)).a, pd = texture2D(uPaint, luv + vec2(0.0, e.y)).a;
  #endif
  float body = (p0.a * 2.0 + pl + pr + pu + pd) / 6.0;
  float cover = smoothstep(0.42, 0.58, p0.a) * inMap;
  // a dark line outside the paint, as round everything else in this world
  diffuseColor.rgb *= 1.0 - 0.42 * smoothstep(0.03, 0.4, body) * (1.0 - cover) * inMap;
  if (cover > 0.001) {
    vec3 col = pow(p0.rgb / max(p0.a, 0.01), vec3(2.2));
    float side = texture2D(uOwn, luv).r;             // 1 ours, 0 theirs, 0.5 nobody asks
    float ours = smoothstep(0.6, 0.9, side), theirs = 1.0 - smoothstep(0.1, 0.4, side);
    float rim = 1.0 - smoothstep(0.62, 0.99, body);
    float swell = texture2D(uRip, vW / 420.0 + 0.3).r;
    col *= 0.62 + 0.24 * swell;                      // deeper than the figures: they carry the bright shade
    col = mix(col, col * 1.22 + 0.13, rim * 0.8);
    // ground held by somebody else is matt with fine stripes; ours is glossy and alive
    float stripe = smoothstep(0.34, 0.42, abs(fract((vW.x + vW.y) / 26.0) - 0.5));
    col *= 1.0 - theirs * (0.06 + 0.17 * stripe);
    diffuseColor.rgb = mix(diffuseColor.rgb, col, cover);
    vec2 wave = vec2(texture2D(uRip, vW / 150.0 + uTime * 0.012).r, texture2D(uRip, vW / 150.0 - uTime * 0.010).g) - 0.5;
    tilt = mix(tilt, tilt * 0.55 + vec2(pl - pr, pu - pd) * 1.5 + wave * (0.16 + 0.3 * ours), cover);
    // toy-like highlights: soft white streaks where the wet surface leans towards the light, and along the lit edge
    float lean = dot(wave, vec2(-0.75, 0.66)) + land.g * -0.5;
    // (in the paint's own colour: white is kept for the figures)
    float shine = smoothstep(0.21, 0.27, lean) * (0.14 + 0.3 * ours);
    float edge = smoothstep(0.30, 0.75, dot(vec2(pr - pl, pu - pd), vec2(0.7, 0.7))) * 0.55;
    glow += (shine * (col * 0.9 + 0.045) + edge) * cover * (1.0 - 0.6 * theirs);
    rough = mix(rough, mix(0.17, 0.5, theirs), cover);
    float band = fract((vW.x * 0.8 - vW.y) / 520.0 - uTime * 0.07);
    glow += col * cover * (0.05 + ours * (0.07 + 0.3 * smoothstep(0.94, 0.985, band) * (1.0 - smoothstep(0.985, 1.0, band))));
    #ifndef LOW
      float spark = smoothstep(0.80, 0.9, texture2D(uRip, vW / 64.0).b) * smoothstep(0.55, 0.9, sin(uTime * 2.1 + swell * 40.0));
      glow += spark * ours * cover * (col * 0.8 + 0.08);
    #endif
  }

  // --- water: shallow by the shore, deep in the middle, with foam and moving light
  float wf = land.r + (rip - 0.5) * 0.10;
  float wet = smoothstep(0.395, 0.425, wf);
  float beach = smoothstep(0.17, 0.34, wf) * (1.0 - wet) * (1.0 - cover);
  diffuseColor.rgb = mix(diffuseColor.rgb, uShore * (0.86 + 0.2 * rip), beach * 0.85);
  diffuseColor.rgb *= 1.0 - 0.35 * smoothstep(0.35, 0.40, wf) * (1.0 - wet);
  if (wet > 0.001) {
    vec2 r1 = texture2D(uRip, vW / 170.0 + vec2(uTime * 0.021, uTime * 0.013)).rg, r2 = texture2D(uRip, vW / 120.0 - vec2(uTime * 0.017, -uTime * 0.02)).gr;
    float depth = smoothstep(0.42, 0.98, wf);
    vec3 wc = mix(uShallow, uDeep, depth);
    float net = 1.0 - abs(r1.x - r2.x) * 7.0;          // the bright net the sun draws on the bottom
    wc += uShallow * smoothstep(0.55, 1.0, net) * (0.42 - 0.26 * depth);
    // the far bank casts its shade on the water
    float bank = 1.0 - smoothstep(0.36, 0.47, texture2D(uLand, luv - vec2(0.0, 13.0 / uSize.y)).r + (rip - 0.5) * 0.10);
    wc = mix(wc, uDeep * 0.55, bank * 0.75);
    float d = wf - 0.42, lap = 0.018 * sin(uTime * 1.3 + rip * 9.0);
    float foam = smoothstep(0.030, 0.0, abs(d - 0.022 - lap)) + 0.6 * smoothstep(0.022, 0.0, abs(d - 0.105 - lap * 1.6)) * smoothstep(0.35, 0.6, r1.y);
    wc = mix(wc, vec3(1.0), clamp(foam, 0.0, 1.0) * 0.92);
    diffuseColor.rgb = mix(diffuseColor.rgb, wc, wet);
    tilt = mix(tilt, (r1 + r2 - 1.0) * 0.5, wet);
    rough = mix(rough, 0.09 + foam * 0.3, wet);
    glow = mix(glow, wc * 0.34 + vec3(smoothstep(0.93, 1.0, net * r2.y * 1.55)) * 0.5, wet);
  }

  // --- the rim outside the map: bare rock
  float out1 = length(max(max(-vW, vW - uSize), 0.0));
  float lip = smoothstep(2.0, 9.0, out1 + (rip - 0.5) * 9.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, uLip * (0.75 + 0.5 * rip), lip * (1.0 - wet));

  roughnessFactor = rough;
  normal = normalize((viewMatrix * vec4(normalize(vec3(tilt.x, 1.0, tilt.y)), 0.0)).xyz);
`;

function buildGround(r, game, L, outline) {
  const map = game.map, W = map.pxW, H = map.pxH, th = map.theme;
  const shape = new THREE.Shape();
  outline.forEach((p, i) => (i ? shape.lineTo(p.x, -p.z) : shape.moveTo(p.x, -p.z)));
  const geo = new THREE.ShapeGeometry(shape).rotateX(-PI / 2);
  const uv = geo.attributes.uv, pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / W, 1 - pos.getZ(i) / H);
  const c = (s) => ({ value: new THREE.Color(s) });
  const water = new THREE.Color(th.water);
  const u = {
    uSize: { value: new THREE.Vector2(W, H) }, uLand: { value: landTexture(map) }, uPaint: { value: null }, uOwn: { value: null }, uRip: { value: ripples() }, uTime: time,
    uRelief: { value: L.relief }, uTone: c(L.tone || '#ffffff'), uUnder: c(shade(th.ground[0], -0.45)), uShore: c(L.shore), uLip: c(L.lip),
    uShallow: { value: water.clone().lerp(new THREE.Color(th.waterLight), 0.35) }, uDeep: { value: water.clone().multiplyScalar(0.42).lerp(new THREE.Color('#1d3f9c'), 0.35) },
  };
  const m = new THREE.MeshStandardMaterial({ map: r.groundTex, roughness: 0.92, envMap: r.envTex, envMapIntensity: 0.3 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position.xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vW; uniform vec2 uSize; uniform sampler2D uLand, uPaint, uOwn, uRip; uniform float uTime, uRelief;
        uniform vec3 uTone, uUnder, uShore, uLip, uShallow, uDeep;`)
      .replace('#include <normal_fragment_maps>', GROUND_FRAG)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow;');
  };
  const mesh = new THREE.Mesh(geo, m);
  mesh.receiveShadow = true;
  mesh.renderOrder = RIM_ORDER - 1; // first of all, so that the white edges of the figures land on it
  return { mesh, u };
}

// ---------- the rock under the island ----------
/** The island's outline: the map's rectangle with a rough rim of rock outside it. */
function islandOutline(W, H, rng) {
  const pts = [], step = 24, corner = 46;
  const rim = noise2(31, 64);
  let k = 0;
  const add = (x, z, nx, nz, extra = 0) => {
    const o = 9 + rim(k * 0.37, 3) * 26 + rng() * 5 + extra;
    pts.push({ x: x + nx * o, z: z + nz * o, nx, nz }); k++;
  };
  const side = (x0, z0, x1, z1, nx, nz) => { // one side, then the round corner after it
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / step);
    for (let i = 0; i < n; i++) add(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, nx, nz);
    const a0 = Math.atan2(nz, nx);
    for (let i = 0; i < 4; i++) { const a = a0 + (i / 4) * (PI / 2); add(x1, z1, Math.cos(a), Math.sin(a), Math.sin((i / 4) * PI) * corner * 0.2); }
  };
  side(0, 0, W, 0, 0, -1); side(W, 0, W, H, 1, 0); side(W, H, 0, H, 0, 1); side(0, H, 0, 0, -1, 0);
  return pts;
}

function buildCliff(outline, L, W, H, rng) {
  const N = outline.length, cx = W / 2, cz = H / 2;
  const soil = L.soil.map((s) => new THREE.Color(s)), lip = new THREE.Color(L.lip);
  const col = noise2(17, 64);
  // [depth, how far in (px), how rough, colour]
  const rows = [[0, 0, 0, lip], [-7, -4, 2, lip.clone().multiplyScalar(0.72)], [-13, 5, 4, soil[0].clone().multiplyScalar(0.75)], [-34, 9, 12, soil[0]], [-64, 26, 18, soil[0].clone().lerp(soil[1], 0.6)],
    [-108, 44, 30, soil[1]], [-170, 96, 44, soil[1].clone().lerp(soil[2], 0.6)], [-250, 190, 60, soil[2]], [-360, 380, 80, soil[2].clone().multiplyScalar(0.7)]];
  const grid = rows.map(([y, inn, rough], j) => outline.map((p, i) => {
    const pillar = (col(i * 0.31, j * 0.23) - 0.5) * 2 * rough + (rng() - 0.5) * rough * 0.5, d = inn + pillar;
    let x = p.x - p.nx * d, z = p.z - p.nz * d;
    const lim = Math.min(W, H) * 0.42; // never past the middle
    x = clamp(x, cx - Math.max(10, Math.abs(p.x - cx)), cx + Math.max(10, Math.abs(p.x - cx))); z = clamp(z, cz - Math.max(10, Math.abs(p.z - cz)), cz + Math.max(10, Math.abs(p.z - cz)));
    if (d > lim) { x = p.x - p.nx * lim; z = p.z - p.nz * lim; }
    const hang = j >= 5 ? (rng() < 0.3 ? -rng() * 70 : 0) : 0;
    return [x, y + (j > 1 ? (col(i * 0.2, 9) - 0.5) * -y * 0.35 : 0) + hang, z];
  }));
  const pos = [], cols = [];
  const c = new THREE.Color();
  const put = (a, j, tone) => { pos.push(a[0], a[1], a[2]); c.copy(rows[j][3]).multiplyScalar(tone); cols.push(c.r, c.g, c.b); };
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < N; i++) {
    const k = (i + 1) % N, a = grid[j][i], b = grid[j][k], d = grid[j + 1][i], e = grid[j + 1][k], tone = 0.86 + rng() * 0.28;
    put(a, j, tone); put(b, j, tone); put(d, j + 1, tone);
    put(b, j, tone); put(e, j + 1, tone); put(d, j + 1, tone);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true, side: THREE.DoubleSide }));
}

// ---------- things that grow and stand ----------
const plantMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
const plantLine = new THREE.MeshBasicMaterial({ color: outlineMat.color, side: THREE.BackSide });
const stoneMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 });
const gemMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, emissive: '#ffffff', emissiveIntensity: 0.0 });
gemMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.4;'); };
for (const m of [plantMat, plantLine]) m.onBeforeCompile = (sh) => { // wind: the higher up, the more it sways
  sh.uniforms.uTime = time;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
      float wh = max(position.y - 6.0, 0.0), wp = instanceMatrix[3].x * 0.012 + instanceMatrix[3].z * 0.009;
      float gust = 0.6 + 0.4 * sin(uTime * 0.31 + wp * 0.4);
      transformed.x += (sin(uTime * 1.7 + wp) + 0.4 * sin(uTime * 3.9 + wp * 3.0)) * wh * wh * 0.0011 * gust;
      transformed.z += cos(uTime * 1.3 + wp * 1.7) * wh * wh * 0.0005 * gust;
    #endif`);
};

const lump = new THREE.SphereGeometry(1, 11, 7), rod = new THREE.CylinderGeometry(0.75, 1, 1, 7), fir = new THREE.ConeGeometry(1, 1, 9), flat = new THREE.SphereGeometry(1, 9, 5);
const Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), SC = new THREE.Vector3();
/** A model out of simple shapes: [geometry, colour, x, y, z, sx, sy, sz, rx, ry, rz, outline width]. */
function build(list) {
  const body = [], line = [];
  for (const [g, color, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, ow = 2] of list) {
    Q.setFromEuler(E.set(rx, ry, rz)); V.set(x, y, z);
    body.push([g, new THREE.Matrix4().compose(V, Q, SC.set(sx, sy, sz)), mat(color, { flat: g === GEO.octa || g === GEO.dodeca, rough: 0.5 })]);
    if (ow) line.push([g, new THREE.Matrix4().compose(V, Q, SC.set(sx + ow, sy + ow * (g === rod || g === fir ? 1.6 : 1), sz + ow)), null]);
  }
  return { body: join(body), line: line.length ? join(line) : null };
}

function models(th, key) {
  const f = th.obstacleFill, l = th.obstacleLight, d = th.obstacleDark, bark = '#8a5a3a';
  if (key === 'eng') return {
    kind: plantMat,
    big: [
      build([[rod, bark, 0, 9, 0, 4.5, 20, 4.5], [lump, f, 0, 27, 0, 18, 15, 17], [lump, f, -11, 22, 5, 12, 11, 12], [lump, l, 6, 36, 3, 11, 9, 11, 0, 0, 0, 0.8], [lump, '#ff9ccb', 13, 26, 9, 3.4, 3.4, 3.4, 0, 0, 0, 1], [lump, '#ff9ccb', -8, 33, 12, 3, 3, 3, 0, 0, 0, 1], [lump, '#fff3f8', 3, 23, 17, 3, 3, 3, 0, 0, 0, 1]]),
      build([[rod, bark, 0, 12, 0, 4, 26, 4], [lump, '#58c04f', 0, 33, 0, 15, 19, 15], [lump, l, -4, 43, 4, 9, 8, 9, 0, 0, 0, 0.8], [lump, '#58c04f', 9, 24, 5, 9, 8, 9]]),
      build([[rod, '#a8745a', 0, 9, 0, 4, 20, 4], [lump, '#ffb0d4', 0, 28, 0, 17, 14, 16], [lump, '#ff93c2', -10, 24, 6, 10, 9, 10], [lump, '#ffd6e8', 6, 36, 4, 10, 8, 10, 0, 0, 0, 0.8]]), // a tree in blossom
    ],
    small: [build([[lump, f, 0, 8, 0, 12, 10, 11], [lump, l, -4, 13, 3, 7, 6, 7, 0, 0, 0, 0.8], [lump, '#ffe14d', 6, 13, 7, 2.4, 2.4, 2.4, 0, 0, 0, 0.8]]), build([[lump, '#58c04f', -5, 7, 2, 9, 8, 9], [lump, f, 6, 8, -2, 10, 9, 9], [lump, '#ff9ccb', 5, 15, 5, 2.6, 2.6, 2.6, 0, 0, 0, 0.8]])],
  };
  if (key === 'skog') return {
    kind: plantMat,
    big: [
      build([[rod, '#6b4630', 0, 8, 0, 4.5, 18, 4.5], [fir, d, 0, 21, 0, 19, 22, 19], [fir, f, 0, 34, 0, 15, 20, 15], [fir, l, 0, 46, 0, 10, 17, 10]]),
      build([[rod, '#6b4630', 0, 10, 0, 4, 22, 4], [fir, d, 0, 27, 0, 14, 26, 14], [fir, f, 0, 44, 0, 10, 24, 10]]),
      build([[rod, '#7a5236', 0, 10, 0, 5.5, 22, 5.5], [lump, d, -9, 24, 2, 13, 11, 13], [lump, f, 5, 29, 0, 17, 14, 16], [lump, l, 1, 38, 5, 10, 8, 10, 0, 0, 0, 0.8]]),
    ],
    small: [build([[lump, d, 0, 7, 0, 12, 9, 11], [lump, f, -4, 11, 4, 8, 7, 8, 0, 0, 0, 0.8]]), build([[rod, '#fff1dc', 0, 7, 0, 4, 14, 4], [lump, '#ff5b5b', 0, 15, 0, 11, 7.5, 11], [flat, '#ffffff', 4, 21, 5, 2.4, 1.6, 2.4, 0, 0, 0, 0], [flat, '#ffffff', -5, 20, 5, 2.2, 1.6, 2.2, 0, 0, 0, 0]])],
  };
  if (key === 'strand') {
    const leaf = (a, tilt) => [flat, tilt ? '#4fb765' : '#3aa05a', Math.cos(a) * 12 + 4, 44 - tilt * 2, Math.sin(a) * 12, 13, 1.6, 4.4, 0, -a, -0.42 - tilt * 0.1, 1.4];
    const palm = (n, s) => build([[rod, '#b98050', -1, 9, 0, 3.8, 18, 3.8, 0, 0, -0.1], [rod, '#c98f5c', 1.4, 24, 0, 3.2, 17, 3.2, 0, 0, -0.18], [rod, '#b98050', 4, 37, 0, 2.7, 14, 2.7, 0, 0, -0.12], ...Array.from({ length: n }, (_, i) => leaf((i / n) * PI * 2 + s, i % 2)), [lump, '#7a4a2c', 7, 41, 4, 3, 3, 3, 0, 0, 0, 1]]);
    return {
      kind: plantMat, big: [palm(7, 0), palm(6, 0.6), build([[GEO.dodeca, f, 0, 9, 0, 19, 14, 17, 0.3, 0.4], [GEO.dodeca, l, -9, 6, 9, 9, 8, 9, 0, 1]])],
      small: [build([[GEO.dodeca, f, 0, 6, 0, 15, 10, 13, 0.2, 0.8], [GEO.dodeca, l, 10, 4, 6, 7, 6, 7, 0.5, 0]]), build([[GEO.dodeca, l, 0, 6, 0, 14, 9, 14, 0.5, 0.2], [GEO.dodeca, d, -9, 4, 5, 8, 6, 8, 0, 0.6]])],
    };
  }
  if (key === 'grotte') {
    const gem = (c, x, z, h, w, rx, rz) => [GEO.octa, c, x, h * 0.42, z, w, h * 0.55, w, rx, 0.5, rz, 1.6];
    return {
      kind: gemMat,
      big: [
        build([[GEO.dodeca, d, 0, 6, 0, 19, 11, 18, 0.2, 0.7], gem('#5ee6ff', 0, 0, 48, 8, 0, 0.06), gem('#8fd7ff', -9, 4, 30, 6, 0.1, 0.4), gem('#b28cff', 9, 5, 26, 5.5, 0.15, -0.4)]),
        build([[GEO.dodeca, f, 0, 7, 0, 18, 12, 17, 0.1, 0.2], gem('#ff8fd0', 2, 0, 42, 7.5, 0, -0.1), gem('#ffc1e6', -8, 6, 24, 5.5, 0.2, 0.42)]),
        build([[GEO.dodeca, f, 0, 12, 0, 18, 20, 17, 0.2, 0.9], [GEO.dodeca, l, 4, 27, 1, 11, 13, 11, 0.3, 0.2], [GEO.dodeca, d, -11, 6, 8, 9, 8, 9, 0, 0.3]]),
      ],
      small: [build([[GEO.dodeca, f, 0, 6, 0, 15, 10, 14, 0.2, 0.8], [GEO.dodeca, l, 9, 5, 6, 8, 7, 8, 0.4, 0]]), build([[GEO.dodeca, d, 0, 5, 0, 14, 8, 13, 0.5, 0.2], gem('#5ee6ff', -3, 3, 20, 4.5, 0.1, 0.25), gem('#7ff0e5', 6, 3, 15, 4, 0.1, -0.3)])],
    };
  }
  const w = '#ffffff', b = '#dfe8ff', p = '#ffe3f0';
  return {
    kind: stoneMat,
    big: [
      build([[lump, b, 0, 13, 0, 20, 14, 18], [lump, w, -9, 22, 3, 13, 11, 12], [lump, w, 9, 20, 4, 12, 10, 12], [lump, p, 1, 30, 0, 11, 9, 11, 0, 0, 0, 0.8]]),
      build([[lump, p, 0, 12, 0, 20, 13, 18], [lump, w, 5, 23, 2, 14, 12, 13], [lump, b, -11, 15, 8, 10, 8, 10]]),
      build([[lump, b, 0, 14, 0, 18, 15, 17], [lump, w, 0, 29, 1, 13, 12, 13], [lump, w, 0, 41, 2, 8, 7, 8]]),
    ],
    small: [build([[lump, w, 0, 9, 0, 16, 10, 14], [lump, p, 8, 13, 5, 8, 7, 8, 0, 0, 0, 0.8]]), build([[lump, b, -4, 8, 0, 14, 9, 13], [lump, w, 7, 10, 4, 10, 8, 9]])],
  };
}

/** Small things on open ground: tufts, flowers, shells, crystals. */
function smallThings(key) {
  const blade = new THREE.ConeGeometry(1, 1, 4), tuft = (c1, c2) => build([[blade, c1, -3, 4, 0, 1.5, 9, 1.5, 0.1, 0, 0.35, 0], [blade, c2, 0, 5.5, 0, 1.6, 12, 1.6, 0, 0, 0, 0], [blade, c1, 3, 4, 1, 1.5, 9, 1.5, 0, 0, -0.35, 0]]);
  const flower = (c) => build([[rod, '#3f9a45', 0, 3.5, 0, 0.6, 7, 0.6, 0, 0, 0, 0], ...[0, 1, 2, 3, 4].map((i) => [flat, c, Math.cos(i * 1.257) * 2.7, 7.5, Math.sin(i * 1.257) * 2.7, 2.1, 1.1, 2.1, 0, 0, 0, 0.8]), [flat, '#ffd23f', 0, 8.3, 0, 1.7, 1.2, 1.7, 0, 0, 0, 0]]);
  switch (key) {
    case 'eng': return [[tuft('#5bbf52', '#7ad468'), 5], [flower('#ff6fb5'), 1.6], [flower('#ffffff'), 1.4], [flower('#b48cff'), 1]];
    case 'skog': return [[tuft('#3f9c4a', '#5fb95a'), 6], [build([[rod, '#fff1dc', 0, 2.5, 0, 1.3, 5, 1.3, 0, 0, 0, 0.6], [lump, '#ffb03a', 0, 5.5, 0, 3.6, 2.4, 3.6, 0, 0, 0, 0.8]]), 1.2], [flower('#fff6c9'), 0.7]];
    case 'grotte': return [[build([[GEO.octa, '#7ff0e5', 0, 4, 0, 2, 5.5, 2, 0, 0, 0.15, 0.7], [GEO.octa, '#ff9fd2', 3.4, 2.5, 1, 1.5, 3.6, 1.5, 0, 0, -0.35, 0.7]]), 2], [build([[GEO.dodeca, '#9a88c8', 0, 1.6, 0, 4, 2.6, 3.6, 0, 0, 0, 0.8]]), 3]];
    case 'strand': return [[tuft('#b9b05a', '#d6c96a'), 2], [build([[flat, '#ff9fb0', 0, 1.4, 0, 3.6, 1.8, 3, 0, 0, 0, 0.8]]), 1.2], [build([[GEO.dodeca, '#d8b588', 0, 1.8, 0, 4.4, 2.8, 4, 0, 0, 0, 0.8]]), 2]];
    default: return [[build([[lump, '#ffffff', 0, 2.2, 0, 7, 3, 5.5, 0, 0, 0, 0], [lump, '#ffffff', 6, 1.8, 1, 4.4, 2.3, 4, 0, 0, 0, 0]]), 1.6], [build([[GEO.octa, '#ffe14d', 0, 4, 0, 2.4, 3.4, 2.4, 0, 0, 0, 0.8]]), 0.6], [flower('#a9c4ff'), 0.7]];
  }
}

/** Puts many copies of the models into the world, in squares, so that what is off the screen is not drawn. */
class Planter {
  constructor(world) { this.world = world; this.sets = new Map(); this.meshes = []; }
  add(model, kind, x, z, s, ry, sy = s, tint = [1, 1, 1], small = false) {
    const key = Math.floor(x / 640) + ',' + Math.floor(z / 640);
    let m = this.sets.get(model);
    if (!m) this.sets.set(model, (m = { kind, small, cells: new Map() }));
    let c = m.cells.get(key);
    if (!c) m.cells.set(key, (c = []));
    c.push([x, z, s, sy, ry, tint]);
  }
  finish() {
    const M = new THREE.Matrix4(), c = new THREE.Color();
    for (const [model, { kind, small, cells }] of this.sets) for (const list of cells.values()) {
      const n = list.length, body = new THREE.InstancedMesh(model.body, kind, n), line = model.line ? new THREE.InstancedMesh(model.line, kind === plantMat ? plantLine : outlineMat, n) : null;
      list.forEach(([x, z, s, sy, ry, tint], i) => {
        M.compose(V.set(x, 0, z), Q.setFromEuler(E.set(0, ry, 0)), SC.set(s, sy, s));
        body.setMatrixAt(i, M); body.setColorAt(i, c.setRGB(tint[0], tint[1], tint[2]));
        if (line) line.setMatrixAt(i, M);
      });
      body.castShadow = !small; body.receiveShadow = true;
      for (const m of [body, line]) if (m) { m.computeBoundingSphere(); m.userData.small = small; this.world.add(m); this.meshes.push(m); }
    }
  }
}

function plant(r, game, key) {
  const map = game.map, th = map.theme, set = models(th, key), rng = makeRng(map.w * 131 + map.h * 7), P = new Planter(r.world);
  const at = (x, y) => (map.inBounds(x, y) ? map.tiles[y * map.w + x] : T_ROCK);
  const pick = (a) => a[Math.floor(rng() * a.length)];
  const grove = noise2(map.w + 3, 16);
  // every plant its own shade: lighter and yellower, or deeper and bluer
  const shades = (x, y) => { const k = grove(x / 3 + 40, y / 3) * 0.6 + rng() * 0.4, v = 0.78 + rng() * 0.3; return key === 'sky' ? [0.93 + k * 0.07, 0.95 + k * 0.05, 1] : [v * (0.82 + k * 0.5), v * (0.94 + k * 0.12), v * (1.12 - k * 0.42)]; };
  // Work through the tiles in a mixed order. In the middle of a clump a giant takes four tiles, around it stand
  // smaller ones of the same kind, and bushes grow at the edge.
  const tiles = [];
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (at(x, y) === T_ROCK) tiles.push([x, y, rng()]);
  tiles.sort((a, b) => a[2] - b[2]);
  const used = new Set(), id = (x, y) => y * map.w + x;
  for (const [x, y] of tiles) {
    if (used.has(id(x, y))) continue;
    let near = 0;
    for (const [dx, dy] of DIRS8) if (at(x + dx, y + dy) === T_ROCK) near++;
    const g = grove(x / 5, y / 5), kindOf = (k) => set.big[Math.min(set.big.length - 1, Math.floor((g * 0.7 + k * 0.42) * set.big.length))];
    const free4 = [[1, 0], [0, 1], [1, 1]].every(([a, b]) => at(x + a, y + b) === T_ROCK && !used.has(id(x + a, y + b)));
    if (free4 && near >= 5 && rng() < 0.62) {
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) used.add(id(x + a, y + b));
      const s = 1.3 + rng() * 0.35, cx = (x + 1) * TILE, cz = (y + 1) * TILE;
      P.add(kindOf(rng()), set.kind, cx + (rng() - 0.5) * 6, cz + (rng() - 0.5) * 6, s, rng() * 6.28, s * (0.86 + rng() * 0.16), shades(x, y));
      for (let i = 0; i < 2; i++) { const a = rng() * 6.28; P.add(pick(set.small), set.kind, cx + Math.cos(a) * 25, cz + Math.sin(a) * 25, 0.7 + rng() * 0.4, rng() * 6.28, undefined, shades(x, y)); }
      continue;
    }
    used.add(id(x, y));
    const cx = (x + 0.5) * TILE + (rng() - 0.5) * 10, cz = (y + 0.5) * TILE + (rng() - 0.5) * 10, big = near >= 5 ? rng() < 0.8 : rng() < 0.45;
    const s = big ? 0.62 + rng() * 0.42 : 0.95 + rng() * 0.4;
    P.add(big ? kindOf(rng()) : pick(set.small), set.kind, cx, cz, s, rng() * 6.28, s * (0.85 + rng() * 0.4), shades(x, y));
    if (rng() < 0.45) P.add(pick(set.small), set.kind, cx + (rng() - 0.5) * 26, cz + (rng() - 0.5) * 26, 0.45 + rng() * 0.4, rng() * 6.28, undefined, shades(x, y));
  }
  const small = smallThings(key), total = small.reduce((n, [, w]) => n + w, 0), patch = noise2(map.h + 9, 32);
  const n = map.w * map.h * (key === 'sky' ? 0.2 : 0.4);
  for (let i = 0; i < n; i++) {
    const x = rng() * map.pxW, z = rng() * map.pxH;
    if (at(Math.floor(x / TILE), Math.floor(z / TILE)) !== T_GROUND || patch(x / 90, z / 90) < 0.42) continue;
    let k = rng() * total, m = small[0][0];
    for (const [mod, w] of small) { k -= w; if (k <= 0) { m = mod; break; } }
    P.add(m, key === 'grotte' ? gemMat : plantMat, x, z, 0.75 + rng() * 0.55, rng() * 6.28, undefined, undefined, true);
  }
  P.finish();
  return P.meshes;
}

/** Loose pieces of the planet floating round the island. */
function floaters(r, L, W, H, rng) {
  const list = [], soil = new THREE.Color(L.soil[0]), low = new THREE.Color(L.soil[2]);
  const rock = new THREE.MeshStandardMaterial({ color: soil.lerp(low, 0.3), roughness: 0.8, flatShading: true }), top = new THREE.MeshStandardMaterial({ color: L.lip, roughness: 0.7, flatShading: true });
  for (let i = 0; i < 16; i++) {
    const side = i % 4, t = rng(), far = 90 + rng() * 190, s = 12 + rng() * 26;
    const x = side === 0 ? -far : side === 1 ? W + far : t * W, z = side === 2 ? -far - 60 : side === 3 ? H + far : t * H;
    const g = new THREE.Group(), a = new THREE.Mesh(GEO.dodeca, rock), b = new THREE.Mesh(GEO.dodeca, top), o = new THREE.Mesh(GEO.dodeca, outlineMat);
    a.scale.set(s, s * 1.1, s * 0.9); b.scale.set(s * 1.02, s * 0.34, s * 0.94); b.position.y = s * 0.72; o.scale.set(s + 2.4, s * 1.1 + 2.4, s * 0.9 + 2.4);
    g.add(a, b, o);
    g.position.set(x, -40 - rng() * 120, z); g.rotation.y = rng() * 6;
    g.userData = { y: g.position.y, p: rng() * 6, v: 0.3 + rng() * 0.4 };
    r.world.add(g); list.push(g);
  }
  return list;
}

/** Everything that belongs to the land of one game. */
export class Scenery {
  constructor(r, game) {
    const map = game.map, W = map.pxW, H = map.pxH, key = LOOK[map.themeKey] ? map.themeKey : 'eng', L = LOOK[key], rng = makeRng(map.w * 3 + map.h);
    this.look = L; this.game = game;
    const outline = islandOutline(W, H, rng);
    this.ground = buildGround(r, game, L, outline);
    r.world.add(this.ground.mesh, buildCliff(outline, L, W, H, rng));
    this.plants = plant(r, game, key);
    this.floats = floaters(r, L, W, H, rng);

    const P = game.paint;
    const pt = this.paintTex = new THREE.CanvasTexture(P.canvas);
    pt.premultiplyAlpha = true; pt.flipY = false; pt.generateMipmaps = false; pt.minFilter = THREE.LinearFilter;
    this.own = new Uint8Array(P.gw * P.gh).fill(128);
    this.ownTex = new THREE.DataTexture(this.own, P.gw, P.gh, THREE.RedFormat);
    this.ownTex.magFilter = this.ownTex.minFilter = THREE.LinearFilter; this.ownTex.unpackAlignment = 1;
    this.ownTex.needsUpdate = true;
    this.ground.u.uPaint.value = pt; this.ground.u.uOwn.value = this.ownTex;
    this.sideT = 0;
    this.sides();
  }
  /** Whose ground is it, seen from the player: ours glossy, theirs striped. (With no player, all paint is just paint.) */
  sides() {
    const g = this.game, P = g.paint;
    if (g.player < 0 || !g.teams[g.player]) return;
    const side = g.teams[g.player].side, a = this.own, foe = g.teams.map((t) => !((side >> t.id) & 1));
    for (let i = 0; i < a.length; i++) { const t = P.grid[i]; a[i] = t < 0 ? 128 : foe[t] ? 0 : 255; }
    this.ownTex.needsUpdate = true;
  }
  update(now, dt) {
    time.value = now % 3600;
    const P = this.game.paint;
    this.sideT -= dt;
    if (P.dirty && now - (this.paintT || 0) > 0.08) { this.paintTex.needsUpdate = true; P.dirty = false; this.paintT = now; this.stale = true; }
    if (this.stale && this.sideT <= 0) { this.sides(); this.stale = false; this.sideT = 0.3; }
    for (const f of this.floats) { f.position.y = f.userData.y + Math.sin(now * f.userData.v + f.userData.p) * 9; f.rotation.y += dt * 0.05; }
  }
  setQuality(q) {
    for (const m of this.plants) if (m.userData.small) m.visible = q > 0;
    for (const f of this.floats) f.visible = q > 0;
    const m = this.ground.mesh.material;
    m.defines = m.defines || {};
    if (q === 0) m.defines.LOW = 1; else delete m.defines.LOW;
    m.needsUpdate = true;
  }
  dispose() {
    this.paintTex.dispose(); this.ownTex.dispose(); this.ground.u.uLand.value.dispose(); this.ground.mesh.geometry.dispose(); this.ground.mesh.material.dispose();
    for (const m of this.plants) m.dispose();
  }
}
