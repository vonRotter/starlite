// What makes a place one remembers: a landmark or two on each map of free play (js/layouts.js says where), waterfalls
// over the edge, and small living things. Only for the eye. Landmarks stand on tiles nobody can walk on.
import * as THREE from 'three';
import { GEO, join, mat, bakedMat, outlineMat } from './models3d.js';

const PI = Math.PI, Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
/** One mesh out of [shape, colour, x, y, z, sx, sy, sz, rx, ry, rz, { ow: outline, glow, flat }]. */
function solid(list) {
  const body = [], line = [];
  for (const [g, color, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, o = {}] of list) {
    const ow = o.ow == null ? 2.4 : o.ow; Q.setFromEuler(E.set(rx, ry, rz)); V.set(x, y, z);
    body.push([g, new THREE.Matrix4().compose(V, Q, S.set(sx, sy, sz)), mat(color, { flat: o.flat || g === GEO.octa || g === GEO.dodeca, rough: o.rough || 0.5, glow: o.glow || 0 })]);
    // (a box is one wide, the round ones two)
    if (ow) { const k = g === GEO.box ? 2 : 1, tall = g === GEO.cyl || g === GEO.cone || g === GEO.hex || k === 2 ? 2 : 1; line.push([g, new THREE.Matrix4().compose(V, Q, S.set(sx + ow * k, sy + ow * tall, sz + ow * k)), null]); }
  }
  const grp = new THREE.Group(), b = new THREE.Mesh(join(body), bakedMat); b.castShadow = b.receiveShadow = true; grp.add(b);
  if (line.length) grp.add(new THREE.Mesh(join(line), outlineMat));
  return grp;
}
const { box, cyl, cone, sphere, hemi, octa, dodeca, torus } = GEO, NO = { ow: 0 }, GLOW = { ow: 1.4, glow: 0.7 };

/** Each returns { obj, move(now) }. */
const LANDMARKS = {
  mill() {
    const obj = solid([
      [dodeca, '#a99a8c', -30, 5, 20, 13, 9, 11], [dodeca, '#bcae9e', 34, 5, 14, 11, 8, 10], [dodeca, '#a99a8c', 20, 4, 30, 8, 6, 7],
      [cyl, '#cdb59a', 0, 8, 0, 35, 16, 35], [cyl, '#fff4dd', 0, 34, 0, 29, 44, 29], [cyl, '#fff9ec', 0, 72, 0, 24, 40, 24], [cyl, '#b5643c', 0, 54, 0, 31, 5, 31],
      [cone, '#e8524a', 0, 108, 0, 32, 36, 32], [sphere, '#ffd23f', 0, 128, 0, 5, 5, 5],
      [box, '#8a5638', 0, 25, 28, 19, 30, 6], [cyl, '#8a5638', 0, 40, 28, 9.5, 6, 9.5, PI / 2], [sphere, '#ffd23f', 6, 25, 32, 2, 2, 2, 0, 0, 0, NO],
      [cyl, '#ffe89a', -13, 69, 19, 6, 6, 6, PI / 2, 0, 0, GLOW], [cyl, '#ffe89a', 14, 50, 24, 6, 6, 6, PI / 2, 0, 0, GLOW],
      [box, '#e2a44e', -40, 12, -4, 18, 22, 18], [box, '#e2a44e', 40, 9, -6, 16, 16, 16, 0, 0.5],
    ]);
    const list = [[cyl, '#8a5638', 0, 0, 6, 6, 10, 6, PI / 2]];
    for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2, c = Math.cos(a), s = Math.sin(a); list.push([box, '#8a5638', c * 28, s * 28, 6, 54, 4, 4, 0, 0, a], [box, i % 2 ? '#fff4dd' : '#ff9ccb', c * 34 - s * 8, s * 34 + c * 8, 5, 38, 14, 2.4, 0, 0, a, { ow: 1.6 }]); }
    const sails = solid(list); sails.position.set(0, 84, 27); obj.add(sails);
    return { obj, move: (t) => { sails.rotation.z = -t * 0.6; } };
  },
  shroom() {
    const dots = [[0, 113, 0, 9], [30, 100, 16, 8], [-30, 101, 14, 9], [6, 97, 38, 9], [-18, 104, -26, 8], [26, 103, -22, 7], [44, 84, -6, 7], [-45, 84, -10, 7], [-14, 86, 47, 6]];
    const obj = solid([
      [cyl, '#ffeed4', 0, 28, 0, 25, 58, 25], [sphere, '#ffeed4', 0, 10, 0, 31, 14, 30], [torus, '#ffd9ae', 0, 54, 0, 27, 27, 14, PI / 2],
      [hemi, '#e9433f', 0, 60, 0, 56, 54, 56], [cyl, '#ffd9c4', 0, 60, 0, 54, 5, 54], ...dots.map(([x, y, z, r]) => [sphere, '#fff7ec', x, y, z, r, r * 0.55, r, z * 0.017, 0, -x * 0.017, NO]),
      [box, '#8a5638', 0, 20, 24, 19, 32, 7], [cyl, '#8a5638', 0, 36, 24, 9.5, 7, 9.5, PI / 2], [sphere, '#ffd23f', 6, 20, 29, 2, 2, 2, 0, 0, 0, NO],
      [cyl, '#ffe27a', -18, 38, 18, 6, 6, 6, PI / 2, 0, 0.7, GLOW], [cyl, '#ffe27a', 19, 34, 17, 6, 6, 6, PI / 2, 0, -0.7, GLOW],
      [box, '#8a7068', 26, 104, -8, 12, 28, 12], [cyl, '#ffeed4', 42, 10, 26, 6, 20, 6], [hemi, '#ffb03a', 42, 18, 26, 14, 12, 14], [cyl, '#ffeed4', -44, 7, 24, 5, 14, 5], [hemi, '#e9433f', -44, 12, 24, 11, 10, 11],
    ]);
    return { obj };
  },
  geode() {
    const g = (c, x, z, h, w, rx, rz) => [octa, c, x, h * 0.45, z, w, h * 0.58, w, rx, 0.4, rz, { ow: 2, glow: 0.35, rough: 0.1 }];
    const obj = solid([
      [dodeca, '#5f4f94', -26, 10, 12, 26, 18, 22, 0.3, 0.4], [dodeca, '#6d5ca6', 28, 10, 10, 24, 17, 22, 0, 1], [dodeca, '#5f4f94', 2, 8, -24, 30, 18, 20], [dodeca, '#7b6aa8', 4, 5, 34, 18, 9, 12, 0.4, 0.2],
      g('#5ee6ff', 0, 0, 128, 17, 0, 0.05), g('#8fd7ff', -20, 6, 84, 13, 0.08, 0.32), g('#b28cff', 21, 4, 92, 13, 0.05, -0.3), g('#ff8fd0', -4, 22, 56, 10, 0.36, 0.06), g('#ffc1e6', 32, 16, 44, 8, 0.3, -0.55), g('#7ff0e5', -36, 14, 46, 8, 0.2, 0.6),
    ]);
    const halo = glowSpot('#7fe9ff', 210, 0.55); halo.position.y = 3; obj.add(halo);
    return { obj, move: (t) => { halo.material.opacity = 0.45 + 0.16 * Math.sin(t * 1.4); } };
  },
  castle() {
    const tower = (x, z, h, r, c) => [[cyl, '#ffffff', x, h / 2, z, r, h, r], [cyl, '#dfe8ff', x, h - 3, z, r + 3, 7, r + 3], [cone, c, x, h + r * 1.1, z, r + 4, r * 2.4, r + 4], [sphere, '#ffd23f', x, h + r * 2.4, z, 3, 3, 3, 0, 0, 0, { ow: 1.4 }], [cyl, '#ffe89a', x, h * 0.66, z + r - 1, 3.6, 4, 3.6, PI / 2, 0, 0, GLOW]];
    const obj = solid([
      [sphere, '#ffffff', -26, 6, 14, 24, 14, 20], [sphere, '#eef3ff', 26, 6, 16, 24, 14, 20], [sphere, '#ffffff', 0, 5, 26, 24, 12, 18], [sphere, '#e4ecff', 0, 6, -22, 34, 14, 20],
      [box, '#f4f7ff', 0, 28, 0, 52, 44, 34], ...tower(-27, 8, 58, 11, '#ff8fc4'), ...tower(27, 8, 52, 11, '#8fb4ff'), ...tower(0, -8, 88, 14, '#b48cff'),
      [box, '#7a5a86', 0, 18, 17, 15, 26, 5], [cyl, '#7a5a86', 0, 31, 17, 7.5, 5, 7.5, PI / 2],
    ]);
    const flag = solid([[box, '#ff5fa2', 10, 0, 0, 20, 11, 2, 0, 0, 0, { ow: 1.4 }]]); flag.position.set(0, 130, -8); obj.add(flag); obj.add(solid([[cyl, '#7a6a96', 0, 126, -8, 1.4, 26, 1.4, 0, 0, 0, { ow: 1.2 }]]));
    return { obj, move: (t) => { flag.rotation.y = Math.sin(t * 2.4) * 0.45; } };
  },
  wreck() {
    const ribs = []; for (let i = 0; i < 5; i++) ribs.push([torus, '#8a5a3a', -34 + i * 15, 17, 0, 19 - Math.abs(i - 2) * 1.6, 19, 7, 0, PI / 2, 0, { ow: 1.6 }]);
    const obj = solid([
      [sphere, '#a86c42', -2, 9, 0, 56, 19, 23, 0, 0, 0.1], [sphere, '#7e4d30', -2, 15, 0, 50, 14, 18, 0, 0, 0.1, NO], ...ribs, [cone, '#a86c42', 53, 20, 0, 11, 34, 13, 0, 0, -1.15],
      [cyl, '#8a5a3a', -6, 52, 0, 3.6, 92, 3.6, 0, 0, 0.2], [cyl, '#8a5a3a', -14, 74, 0, 2.6, 50, 2.6, PI / 2, 0, 0], [box, '#6f4a30', 30, 23, 0, 26, 4, 30, 0, 0, 0.1],
      [box, '#b5763f', -48, 11, 34, 24, 18, 17, 0, 0.4], [cyl, '#b5763f', -48, 21, 34, 8.6, 23, 8.6, 0, 0.4, PI / 2], [box, '#ffd23f', -46, 16, 43, 5, 7, 3, 0, 0.4, 0, NO], [sphere, '#ffd23f', -30, 3, 42, 4, 3, 4, 0, 0, 0, { ow: 1.4 }], [sphere, '#ffd23f', -37, 3, 50, 3.4, 2.6, 3.4, 0, 0, 0, { ow: 1.4 }],
    ]);
    const sail = solid([[box, '#fff4dd', 0, -20, 0, 2.4, 40, 42, 0, 0, 0, { ow: 1.6 }], [box, '#ff6f61', 0.4, -20, 0, 2.8, 9, 42.4, 0, 0, 0, NO]]); sail.position.set(-14, 73, 0); obj.add(sail);
    return { obj, move: (t) => { sail.rotation.z = 0.12 + Math.sin(t * 1.1) * 0.1; } };
  },
  palms() {
    const list = [];
    for (const [x, z, h, lean, turn] of [[0, 0, 84, 0.16, 0], [-22, 12, 62, -0.2, 2], [16, 18, 54, 0.3, 4]]) {
      let px = x, y = 0; for (let i = 0; i < 5; i++) { const s = h / 5, a = lean * (0.4 + i * 0.3); list.push([cyl, i % 2 ? '#c98f5c' : '#b98050', px + Math.sin(a) * s / 2, y + s / 2, z, 5.4 - i * 0.6, s + 2, 5.4 - i * 0.6, 0, 0, -a]); px += Math.sin(a) * s; y += s * Math.cos(a); }
      for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2 + turn, r = 17; list.push([sphere, i % 2 ? '#4fb765' : '#35a058', px + Math.cos(a) * r, y - 2 - (i % 2) * 4, z + Math.sin(a) * r, 20, 2.4, 6.4, 0, -a, -0.36 - (i % 2) * 0.14, { ow: 1.8 }]); }
      list.push([sphere, '#7a4a2c', px + 5, y - 5, z + 5, 5, 5, 5, 0, 0, 0, { ow: 1.6 }], [sphere, '#7a4a2c', px - 4, y - 5, z + 6, 5, 5, 5, 0, 0, 0, { ow: 1.6 }]);
    }
    return { obj: solid(list) };
  },
};

let spot = null;
function spotTex() {
  if (spot) return spot;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return (spot = new THREE.CanvasTexture(c));
}
/** A soft pool of light on the ground. */
function glowSpot(color, size, opacity) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: spotTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.renderOrder = 2; return m;
}

/** Water that runs over the edge of the island falls. loops: the coast (scenery3d.js). */
const fallMat = () => new THREE.ShaderMaterial({
  uniforms: { t: { value: 0 }, a: { value: new THREE.Color('#ffffff') }, b: { value: new THREE.Color('#5cc4ff') } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: 'varying vec2 q; varying float s; attribute float along; void main() { q = uv; s = along; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float t; uniform vec3 a, b; varying vec2 q; varying float s;
    float h(float n) { return fract(sin(n * 91.7) * 4375.5); }
    float band(float x, float y) { float c = floor(x); return smoothstep(0.35, 0.75, fract(y + h(c)) ) * smoothstep(0.0, 0.25, fract(x)) * smoothstep(1.0, 0.75, fract(x)); }
    void main() {
      float y = q.y, foam = max(band(s * 0.22, y * 1.6 - t * 0.75), 0.7 * band(s * 0.09 + 3.0, y * 1.1 - t * 0.55));
      vec3 c = mix(b, a, clamp(foam + smoothstep(0.10, 0.0, y), 0.0, 1.0));
      gl_FragColor = vec4(c, (0.72 + 0.28 * foam) * smoothstep(1.0, 0.45, y) * smoothstep(0.0, 0.12, q.x) * smoothstep(1.0, 0.88, q.x));
      #include <colorspace_fragment>
    }`,
});
export function waterfalls(map, loops, color) {
  const pos = [], uv = [], along = [], idx = [], wet = (p) => { const x = Math.floor(clamp(p.x - p.nx * 26, 1, map.pxW - 1) / TILE), y = Math.floor(clamp(p.z - p.nz * 26, 1, map.pxH - 1) / TILE); return map.tiles[y * map.w + x] === T_WATER; };
  for (const l of loops) {
    let run = [];
    const end = () => {
      if (run.length > 2) {
        const rows = [[0, -3], [-6, 5], [-34, 11], [-110, 15], [-240, 18]], n0 = pos.length / 3; let s = 0;
        run.forEach((p, i) => { if (i) s += Math.hypot(p.x - run[i - 1].x, p.z - run[i - 1].z); rows.forEach(([y, o]) => { pos.push(p.x + p.nx * o, y + 1, p.z + p.nz * o); uv.push(i / (run.length - 1), -y / 240); along.push(s); }); });
        for (let i = 0; i < run.length - 1; i++) for (let j = 0; j < 4; j++) { const a = n0 + i * 5 + j; idx.push(a, a + 1, a + 5, a + 5, a + 1, a + 6); }
      }
      run = [];
    };
    for (const p of l) if (wet(p)) run.push(p); else end();
    end();
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1)); g.setIndex(idx);
  const m = new THREE.Mesh(g, fallMat()); m.material.uniforms.b.value.set(color); m.renderOrder = 3;
  return m;
}

/** Small living things, each region its own: they wander about by themselves. */
const LIFE = {
  eng: { kind: 'wing', n: 22, colors: ['#ff8fc4', '#ffe14d', '#ffffff', '#b48cff', '#ff9a3d'], size: 5.5, h: [16, 34], flap: 13, speed: 0.5 },
  skog: { kind: 'dot', n: 46, colors: ['#fff27a', '#c9ff7a'], size: 15, h: [10, 46], speed: 0.35 },
  grotte: { kind: 'dot', n: 46, colors: ['#7fe9ff', '#ff9fe0', '#b9a2ff'], size: 14, h: [8, 70], speed: 0.2 },
  sky: { kind: 'wing', n: 14, colors: ['#ffffff', '#cfe0ff'], size: 11, h: [90, 150], flap: 6, speed: 1.1, flock: true },
  strand: { kind: 'wing', n: 9, colors: ['#ffffff', '#f3f3ff'], size: 13, h: [95, 150], flap: 4, speed: 0.9, flock: true },
};
export function life(map, key) {
  const L = LIFE[key]; if (!L) return null;
  const rng = makeRng(map.w * 17 + map.h), n = L.n, many = [], M = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < n; i++) many.push({ x: rng() * map.pxW, z: rng() * map.pxH, a: rng() * 6.28, b: rng() * 6.28, r: (L.flock ? 260 : 60) + rng() * (L.flock ? 260 : 130), h: L.h[0] + rng() * (L.h[1] - L.h[0]), v: L.speed * (0.7 + rng() * 0.6), s: L.size * (0.8 + rng() * 0.5) });
  const wing = L.kind === 'wing', geo = wing ? new THREE.BufferGeometry() : new THREE.PlaneGeometry(1, 1);
  if (wing) { geo.setAttribute('position', new THREE.Float32BufferAttribute(L.flock ? [0.34, 0, 0, -0.26, 0, 0, 0.1, 0.12, 0.8, -0.26, 0, 0, -0.42, -0.02, 1.7, 0.1, 0.12, 0.8] : [0.35, 0, 0, -0.5, 0, 0, -0.1, 0, 1.3, 0.35, 0, 0, -0.1, 0, 1.3, 0.5, 0, 0.9], 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(Array(6).fill([0, 1, 0]).flat(), 3)); }
  const m = wing ? new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }) : new THREE.MeshBasicMaterial({ map: spotTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const mesh = new THREE.InstancedMesh(geo, m, wing ? n * 2 : n), rim = wing ? new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#2a2440', side: THREE.DoubleSide }), n * 2) : null;
  for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, c.set(L.colors[(wing ? i >> 1 : i) % L.colors.length]));
  const obj = new THREE.Group(); obj.add(mesh); if (rim) obj.add(rim); mesh.frustumCulled = false; if (rim) rim.frustumCulled = false; mesh.renderOrder = 6;
  const face = new THREE.Quaternion().setFromEuler(new THREE.Euler(-PI / 4, 0, 0));
  return { obj, move(t) {
    many.forEach((q, i) => {
      const w = t * q.v, x = q.x + Math.cos(w * 0.6 + q.a) * q.r + Math.sin(w * 1.7 + q.b) * (L.flock ? 20 : 26), z = q.z + Math.sin(w * 0.47 + q.b) * q.r * 0.8 + Math.cos(w * 1.9 + q.a) * (L.flock ? 14 : 20), land = map.heightAt(clamp(x, 0, map.pxW), clamp(z, 0, map.pxH));
      const y = land + q.h + Math.sin(t * (L.flock ? 0.7 : 2.6) + q.a) * (L.flock ? 12 : 6);
      if (!wing) { const tw = Math.max(0, Math.sin(t * 1.3 + q.b * 5)); M.compose(V.set(x, y, z), face, S.setScalar(q.s * (0.25 + 0.75 * tw))); mesh.setMatrixAt(i, M); return; }
      const dx = x - (q.px == null ? x - 1 : q.px), dz = z - (q.pz == null ? z : q.pz); if (dx * dx + dz * dz > 1e-5) q.yaw = Math.atan2(-dz, dx); q.px = x; q.pz = z;
      const glide = L.flock ? Math.max(0, Math.sin(t * 0.5 + q.b)) : 0, up = 0.25 + Math.sin(t * L.flap + q.a) * (0.85 - glide * 0.75);
      for (let k = 0; k < 2; k++) {
        E.set(k ? PI + up : -up, q.yaw || 0, 0, 'YXZ'); Q.setFromEuler(E); M.compose(V.set(x, y, z), Q, S.setScalar(q.s)); mesh.setMatrixAt(i * 2 + k, M);
        M.compose(V.set(x, y - 0.8, z - 0.4), Q, S.setScalar(q.s * 1.28)); rim.setMatrixAt(i * 2 + k, M);
      }
    });
    mesh.instanceMatrix.needsUpdate = true; if (rim) rim.instanceMatrix.needsUpdate = true;
  } };
}

export function landmark(mark, map) {
  const L = LANDMARKS[mark.kind](); L.obj.position.set(mark.x, map.heightAt(mark.x, mark.y), mark.y);
  if (mark.kind === 'wreck') L.obj.rotation.y = mark.turned ? 2.7 : -0.3; else L.obj.rotation.y = mark.turned ? -0.35 : 0.25;
  return L;
}
