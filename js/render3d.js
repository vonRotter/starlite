// three.js renderer: a glossy, toy-like 2.5D view of the game.
// The simulation is unchanged; this file only mirrors game state into a 3D
// scene every frame. A fixed orthographic camera looks down at 40 degrees, so
// screen x is world x and screen y is world y squashed by sin(40).
import * as THREE from 'three';
import { RoomEnvironment } from '../vendor/three/addons/RoomEnvironment.js';
import { GEO, RIM_ORDER, mat, outlineMat, buildUnit, buildBuilding, buildCrystal, buildSpring } from './models3d.js';
import { Scenery, LOOK, skyTexture, drape } from './scenery3d.js';

const PITCH = (40 * Math.PI) / 180;
const UNIT_SCALE = 1.6; // units are drawn larger than their collision size, so children can see who is who

const SIN = Math.sin(PITCH), COS = Math.cos(PITCH);

function webglSupported() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch (e) { return false; }
}

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function setupLook(renderer, scene) {
  renderer.toneMapping = THREE.NoToneMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;
  pmrem.dispose();
  return scene.environment;
}

const flatCircle = new THREE.RingGeometry(0, 1, 40, 7).rotateX(-Math.PI / 2);
const flatPlane = new THREE.PlaneGeometry(1, 1, 6, 6).rotateX(-Math.PI / 2);
const ringGeo = new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2);
const thinRingGeo = new THREE.RingGeometry(0.97, 1, 96).rotateX(-Math.PI / 2);
/** A round soft spot of light (or shade), and a round blob with a clear edge. */
function spotTexture(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [k, a] of stops) g.addColorStop(k, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const spots = {
  soft: spotTexture([[0, 0.9], [0.45, 0.55], [1, 0]]),
  halo: spotTexture([[0, 0.12], [0.55, 0.3], [0.78, 1], [0.86, 0.9], [1, 0]]),
};
// A bubble or dome of light: clear in the middle, bright at the rim.
const bubbleMat = (color, power, base) => new THREE.ShaderMaterial({
  uniforms: { c: { value: new THREE.Color(color) }, p: { value: power }, b: { value: base }, t: { value: 0 } }, transparent: true, depthWrite: false,
  vertexShader: 'varying vec3 n; varying vec3 q; void main() { n = normalize(normalMatrix * normal); q = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform vec3 c; uniform float p, b, t; varying vec3 n; varying vec3 q; void main() { float r = pow(1.0 - abs(normalize(n).z), p); float w = 0.5 + 0.5 * sin(q.y * 9.0 + t * 2.0 + sin(q.x * 6.0 + t)); gl_FragColor = vec4(mix(c, vec3(1.0), r * 0.6), b + r * 0.85 + w * 0.08); }',
});
// A pillar of light that fades upwards.
const beamMat = (color, a) => new THREE.ShaderMaterial({
  uniforms: { c: { value: new THREE.Color(color) }, a: { value: a } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: 'varying float h; void main() { h = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform vec3 c; uniform float a; varying float h; void main() { gl_FragColor = vec4(c * a * pow(1.0 - h, 1.6), 1.0); }',
});
const tubeGeo = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0);
const waveGeo = new THREE.RingGeometry(0.8, 1, 64).rotateX(-Math.PI / 2);
const basicMat = (color, opacity) => drape(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));

class Renderer3D {
  static supported() { return webglSupported(); }

  constructor(canvas, minimap, overlay) {
    this.canvas = canvas;
    this.mm = minimap;
    this.overlay = overlay;
    this.octx = overlay.getContext('2d');
    this.dpr = 1;
    this.game = null;
    this.cam = null;

    const gl = this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.skies = {};
    this.envTex = setupLook(gl, this.scene);

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 10, 8000);
    this.hemi = new THREE.HemisphereLight('#ffffff', '#6a5a98', 1.0);
    this.scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight('#fff3dc', 2.3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.6;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 3000;
    this.scene.add(sun, sun.target);

    this.world = new THREE.Group();
    this.scene.add(this.world);
    this.views = new Map();
    this.seen = new Set();

    // A 2D renderer is reused to paint the ground texture and the minimap.
    this.helper2D = new Renderer(document.createElement('canvas'), minimap);

    // Pools for rings, discs and instanced effects (kept outside this.world).
    this.fx = new THREE.Group();
    this.scene.add(this.fx);
    this.ringMats = {
      own: basicMat('#3dff8a', 0.95), enemy: basicMat('#ff4d4d', 0.95), ally: basicMat('#ffe14d', 0.95),
      ownH: basicMat('#3dff8a', 0.5), enemyH: basicMat('#ff4d4d', 0.5), allyH: basicMat('#ffe14d', 0.5),
      range: basicMat('#ffffff', 0.5), disc: basicMat('#ffffff', 0.09), exp: basicMat('#ffe14d', 0.35), ok: basicMat('#50ff78', 0.4), bad: basicMat('#ff3c3c', 0.45),
    };
    this.rings = []; this.discs = []; this.thinRings = []; this.expMarks = [];

    const instMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.18 });
    const drop = new THREE.SphereGeometry(1, 10, 7);
    this.projMesh = new THREE.InstancedMesh(drop, instMat, 400);
    this.projLine = new THREE.InstancedMesh(drop, outlineMat, 400);
    this.partMesh = new THREE.InstancedMesh(drop, instMat, 900);
    this.projLine.count = 0; this.projLine.frustumCulled = false; this.fx.add(this.projLine);
    // Flat spots under the units: a glow on their own colour, a murky ring on the enemy's, and always a ring in the
    // team's colour. `far` is the round shade used when real shadows are switched off.
    const flatInst = (map, n, o) => {
      const m = new THREE.InstancedMesh(flatPlane, drape(new THREE.MeshBasicMaterial(Object.assign({ map, blending: THREE.CustomBlending, depthWrite: false }, o))), n);
      m.setColorAt(0, new THREE.Color('#ffffff')); m.count = 0; m.frustumCulled = false; m.renderOrder = RIM_ORDER - 0.5; // (on the ground, under the white edges)
      this.fx.add(m);
      return m;
    };
    this.shadeSpots = flatInst(spots.soft, 400, { opacity: 0.55, color: '#1d1438' }); this.shadeSpots.renderOrder += 0.2;
    this.teamSpots = flatInst(spots.halo, 400, { opacity: 0.75 });
    this.glowSpots = flatInst(spots.soft, 400, { blending: THREE.AdditiveBlending });
    this.murkSpots = flatInst(spots.soft, 400, { opacity: 0.75 });
    this.rain = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.7, 0.7, 20, 4), basicMat('#a9d2ff', 0.75), 700);
    this.rain.count = 0; this.rain.frustumCulled = false; this.fx.add(this.rain);
    this.waves = []; this.sprites = new Map();
    this.quality = 2; this.slow = 0; this.shakeT = 0;
    this.calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const m of [this.projMesh, this.partMesh]) {
      m.setColorAt(0, new THREE.Color('#ffffff'));
      m.count = 0;
      m.castShadow = true;
      m.frustumCulled = false;
      this.fx.add(m);
    }
    this.tmpM = new THREE.Matrix4();
    this.tmpC = new THREE.Color();
    this.tmpQ = new THREE.Quaternion();
    this.tmpS = new THREE.Vector3();
    this.tmpP = new THREE.Vector3();

    this.footprint = new THREE.Mesh(flatPlane, this.ringMats.ok);
    this.footprint.visible = false;
    this.fx.add(this.footprint);
    this.ghost = null; this.ghostType = null; this.ghostMats = new Map();
    this.paintT = 0;
    this.lastShadowHalf = 0;
  }

  get K() { return 1 / SIN; }

  project(x, y, h = 0) {
    const c = this.cam;
    h += this.game.map.heightAt(x, y);
    return { x: (x - c.x) * c.zoom, y: ((y - c.y) * SIN - h * COS) * c.zoom };
  }

  buildingScreenBox(b) {
    const S = b.size * TILE, c = this.cam;
    const v = this.views.get(b.id);
    const h = v ? v.height : S * 0.7, up = this.game.map.heightAt(b.x, b.y), y = (at, k) => ((at - c.y) * SIN - (k + up) * COS) * c.zoom;
    return {
      x0: (b.x - S / 2 - c.x) * c.zoom, x1: (b.x + S / 2 - c.x) * c.zoom,
      y0: y(b.y - S / 2, h), y1: y(b.y + S / 2, 0),
    };
  }
  /** The point on the land that is seen where flat ground would show (x, y0): on a hill it lies farther south. */
  onLand(x, y0) {
    const map = this.game.map; if (!map.hgt) return y0;
    const k = COS / SIN; let y = y0 + HILL * k;
    while (y > y0 && y - y0 > map.heightAt(x, y) * k) y -= 3;
    return Math.max(y, y0);
  }

  resize(w, h) {
    this.cssW = w; this.cssH = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, [1, 1.25, 1.75][this.quality]);
    this.gl.setPixelRatio(this.dpr);
    this.gl.setSize(w, h);
    this.overlay.width = Math.round(w * this.dpr);
    this.overlay.height = Math.round(h * this.dpr);
    this.overlay.style.width = w + 'px';
    this.overlay.style.height = h + 'px';
    const r = this.mm.getBoundingClientRect();
    if (r.width > 0) {
      this.mm.width = Math.round(r.width * this.dpr);
      this.mm.height = Math.round(r.height * this.dpr);
    }
  }

  // ---------- per-game setup ----------
  setGame(game) {
    this.game = game;
    for (const v of this.views.values()) this.world.remove(v.obj);
    this.views.clear();
    this.world.clear();
    for (const o of this.sprites.values()) this.fx.remove(o.obj);
    this.sprites.clear();
    if (this.groundTex) this.groundTex.dispose();
    if (this.land) this.land.dispose();
    if (this.ghost) { this.fx.remove(this.ghost); this.ghost = null; this.ghostType = null; }

    const key = LOOK[game.map.themeKey] ? game.map.themeKey : 'eng', L = LOOK[key];
    this.helper2D.game = game;
    this.helper2D.buildStatic();
    const gt = this.groundTex = new THREE.CanvasTexture(this.helper2D.ground);
    gt.colorSpace = THREE.SRGBColorSpace;
    gt.wrapS = gt.wrapT = THREE.MirroredRepeatWrapping;
    gt.anisotropy = Math.min(4, this.gl.capabilities.getMaxAnisotropy());
    this.land = new Scenery(this, game);
    // the region's own light
    this.scene.background = this.skies[key] || (this.skies[key] = skyTexture(key));
    this.hemi.color.set(L.hemi[0]); this.hemi.groundColor.set(L.hemi[1]); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sun); this.sun.intensity = L.sunI; this.sunDir = L.dir;
    this.setQuality(this.quality, true);
    this.grace = performance.now() + 2500;
  }

  /**
   * How much to draw: 2 everything, 1 fewer pixels and smaller shadows, 0 round shades for shadows and no small plants.
   * Found out by itself (see draw): a machine that cannot keep up gets less detail, never a slower game.
   */
  setQuality(q, force) {
    if (q === this.quality && !force) return;
    this.quality = q;
    const size = q === 2 ? 2048 : 1024, sh = this.sun.shadow;
    if (sh.mapSize.x !== size) { sh.mapSize.set(size, size); if (sh.map) { sh.map.dispose(); sh.map = null; } }
    this.sun.castShadow = q > 0;
    if (this.land) this.land.setQuality(q);
    if (this.cssW) this.resize(this.cssW, this.cssH);
  }

  // ---------- views (3D objects mirroring game entities) ----------
  grumpOf(team) {
    const T = this.game.teams[team];
    return T.gloom || T.faction === 'graa';
  }

  makeView(e) {
    let v;
    if (e.kind === 'unit') {
      const { obj, parts } = buildUnit(e.type, this.game.teams[e.team].color, this.grumpOf(e.team));
      if (parts.weapon) parts.weaponX = parts.weapon.position.x;
      v = { obj, parts, heading: e.facing < 0 ? Math.PI : 0, lx: e.x, ly: e.y };
    } else if (e.kind === 'building') {
      const { obj, parts } = buildBuilding(e.type, this.game.teams[e.team].color, this.grumpOf(e.team));
      const box = new THREE.Box3().setFromObject(obj);
      v = { obj, parts, height: box.max.y };
      if (parts.pulse) parts.pulseY = parts.pulse.scale.y;
      const S = e.size * TILE;
      const sc = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(S * 0.86, v.height, S * 0.86)),
        new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }));
      sc.position.y = v.height / 2;
      sc.visible = false;
      this.world.add(sc);
      v.scaffold = sc;
    } else {
      v = { obj: buildCrystal(e.variant) };
      v.obj.rotation.y = e.id * 1.7;
    }
    this.world.add(v.obj);
    this.views.set(e.id, v);
    return v;
  }

  dropView(id, v) {
    this.world.remove(v.obj);
    if (v.scaffold) { this.world.remove(v.scaffold); v.scaffold.geometry.dispose(); }
    this.views.delete(id);
  }

  updateUnit(v, u, dt, dying) {
    const o = v.obj, P = v.parts, g = this.game, t = u.anim;
    const lift = u.air ? AIR_H + Math.sin(u.anim * 2 + u.id) * 2 : 0;
    const land = g.map.heightAt(u.x, u.y);
    v.land = v.land == null || !u.air ? land : v.land + (land - v.land) * Math.min(1, dt * 5); // (flyers rise and sink softly)
    o.position.set(u.x, lift + v.land, u.y);
    // Face where we walk, or the enemy we are shooting at.
    let want = null;
    const dx = u.x - v.lx, dy = u.y - v.ly;
    const tgt = u.target;
    if (tgt && !tgt.dead && (u.attackAnim > 0 || (u.state === 'attack' && dx * dx + dy * dy < 0.05))) want = Math.atan2(tgt.y - u.y, tgt.x - u.x);
    else if (dx * dx + dy * dy > 0.04) want = Math.atan2(dy, dx);
    else if (u.state === 'gather' && u.res) want = Math.atan2(u.res.y - u.y, u.res.x - u.x);
    v.lx = u.x; v.ly = u.y;
    if (want != null) v.heading = lerpAngle(v.heading, want, Math.min(1, dt * 10));
    o.rotation.set(0, -v.heading, 0);

    let s = 1;
    const age = g.time - u.born;
    if (age >= 0 && age < 0.25) s = 0.4 + (age / 0.25) * 0.6;
    if (u.hitFlash > 0) s *= 1 + u.hitFlash * 1.3;
    if (dying) {
      const k = dying.t / 0.7;
      o.rotation.z = -Math.min(1, dying.t / 0.25) * 1.45;
      if (u.air) o.position.y = lift * (1 - k) + v.land;
      s = k > 0.55 ? 1 - (k - 0.55) / 0.45 : 1;
    }
    o.scale.setScalar(Math.max(0.01, s) * UNIT_SCALE);

    if (P.body) {
      if (P.float) P.body.position.y = Math.sin(t * 3 + u.id) * 1.8;
      else if (P.hop) P.body.position.y = u.moving ? Math.abs(Math.sin(t * 12)) * 5 : 0;
      else P.body.position.y = u.moving ? Math.abs(Math.sin(t * 14)) * 1.3 : 0;
    }
    if (P.legs) P.legs.forEach((l, i) => { l.rotation.z = u.moving ? Math.sin(t * 14 + i * Math.PI) * 0.6 : 0; });
    if (P.weapon) {
      if (P.sword) P.weapon.rotation.z = u.attackAnim > 0 ? -1.4 : 0.35;
      else P.weapon.position.x = P.weaponX - (u.attackAnim > 0 ? 2.5 : 0);
    }
    if (P.wings) for (const w of P.wings) w.rotation.x = -w.userData.side * (0.15 + Math.sin(t * 32) * 0.45);
    if (P.carry) P.carry.visible = u.carry > 0;
    if (P.rain) { P.rain.visible = u.attackAnim > 0; P.rain.position.y = -10 - ((t * 60) % 8); }
    if (P.orbit) P.orbit.rotation.y = t * 1.6;
  }

  updateBuilding(v, b, dt, now, dying) {
    const o = v.obj, P = v.parts, t = now + b.id;
    const land = this.game.map.heightAt(b.x, b.y);
    o.position.set(b.x, land, b.y);
    let sx = 1, sy = b.built < 1 ? 0.12 + 0.88 * b.built : 1;
    if (b.hitFlash > 0) sx = 1 + b.hitFlash * 0.5;
    if (dying) {
      const k = dying.t / 0.8;
      sx = 1 + k * 0.35; sy = Math.max(0.02, 1 - k);
      o.rotation.z = Math.sin(k * 25) * 0.05 * (1 - k);
    }
    o.scale.set(sx, sy, sx);
    if (v.scaffold) { v.scaffold.visible = b.built < 1 && !dying; v.scaffold.position.set(b.x, land + v.height / 2, b.y); }
    if (P.spin) P.spin.rotation.y = t * 1.2;
    if (P.gear) P.gear.rotation.z = t * 1.5;
    if (P.flag) P.flag.rotation.y = Math.sin(t * 5) * 0.35;
    if (P.eggs) P.eggs.forEach((e, i) => { e.rotation.z = Math.sin(t * 3 + i * 2) * 0.13; });
    if (P.wings) for (const w of P.wings) w.rotation.z = w.userData.side * Math.sin(t * 3) * 0.3;
    if (P.smoke) P.smoke.forEach((s, i) => {
      const p = (t * 0.5 + i / 3) % 1, at = P.smokeAt || [28, 82, -14];
      s.position.set(at[0] + p * 12, at[1] + p * 34, at[2]);
      s.scale.setScalar(4 + p * 9);
      s.material.opacity = (1 - p) * 0.9;
    });
    if (P.bubbles) P.bubbles.forEach((m, i) => {
      const p = (t * 0.7 + i / 3) % 1;
      m.position.set(-10 + Math.sin(t * 3 + i) * 3, 52 + p * 26, 0);
      m.scale.setScalar(2 + p * 3);
    });
    if (P.pulse) P.pulse.scale.y = P.pulseY * (1 + Math.sin(t * 3) * 0.05);
    if (P.swirl) P.swirl.rotation.z = t * 2.2;
    if (P.orbit) P.orbit.rotation.y = t * 0.8;
    if (P.orb) P.orb.scale.setScalar(9.5 * (1 + Math.sin(t * 4) * 0.08));
    if (P.turret) P.turret.rotation.y = -(b.aim || 0);
    if (P.gearL) { P.gearL.rotation.z = t * 0.9; P.gearR.rotation.z = -t * 0.9; }
    if (P.swirl2) P.swirl2.rotation.y = -t * (this.game.suck ? 14 : 2);
    if (b.rise != null) { // the Grey Machine comes up out of the ground
      const k = Math.min(1, (this.game.time - b.rise) / 1.6), e = 1 - (1 - k) * (1 - k);
      o.position.y = -v.height * (1 - e) + (k < 1 ? Math.sin(t * 60) * 1.5 : 0);
    }
    if (b.asleep && P.turret) P.turret.rotation.z = -0.45;
    if (b.ward && !dying) this.sprite('ward' + b.id, () => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), bubbleMat('#b9c4e4', 2.2, 0.1));
      m.renderOrder = 5;
      return { obj: m };
    }, (w) => { const R = b.size * TILE * 0.74 * (1 + Math.max(0, 0.25 - (this.game.time - (b.wardT || -9))) * 0.3); w.obj.position.set(b.x, land + v.height * 0.32, b.y); w.obj.scale.set(R, Math.max(R * 0.9, v.height * 0.78), R); w.obj.material.uniforms.t.value = now; });
  }

  sync(dt) {
    const g = this.game, seen = this.seen, now = performance.now() / 1000;
    seen.clear();
    for (const u of g.units) {
      const v = this.views.get(u.id) || this.makeView(u);
      seen.add(u.id);
      this.updateUnit(v, u, dt, null);
    }
    for (const b of g.buildings) {
      const v = this.views.get(b.id) || this.makeView(b);
      seen.add(b.id);
      this.updateBuilding(v, b, dt, now, null);
    }
    for (const d of g.dying) {
      const v = this.views.get(d.e.id);
      if (!v) continue;
      seen.add(d.e.id);
      if (d.e.kind === 'unit') this.updateUnit(v, d.e, dt, d);
      else this.updateBuilding(v, d.e, dt, now, d);
    }
    for (const r of g.resources) {
      const v = this.views.get(r.id) || this.makeView(r);
      seen.add(r.id);
      v.obj.position.set(r.x, g.map.heightAt(r.x, r.y), r.y);
      v.obj.scale.setScalar(0.55 + 0.45 * (r.amount / r.max));
    }
    for (const [id, v] of this.views) if (!seen.has(id)) this.dropView(id, v);
  }

  // ---------- things that are neither unit nor building ----------
  // Made when first asked for in a frame, taken away again when nobody asks for them.
  sprite(key, make, upd) {
    let v = this.sprites.get(key);
    if (!v) { v = make(); this.sprites.set(key, v); this.fx.add(v.obj); }
    v.used = true;
    upd(v);
  }
  dropSprites() {
    for (const [k, v] of this.sprites) { if (v.used) { v.used = false; continue; } this.fx.remove(v.obj); this.sprites.delete(k); }
  }
  /** A flat ring (or a filled circle) on the ground. */
  groundRing(key, x, z, r, color, opacity, geo = thinRingGeo, y = 1.6) {
    this.sprite(key, () => { const m = new THREE.Mesh(geo, basicMat(color, opacity)); m.renderOrder = 3; return { obj: m }; }, (v) => {
      v.obj.position.set(x, y, z); v.obj.scale.setScalar(r); v.obj.material.color.set(color); v.obj.material.opacity = opacity;
    });
  }

  /**
   * The spring that bubbles over (js/race.js): a clock of beads round it (they light up one by one before it starts, and
   * go out one by one while it lasts), and then a golden fountain, with drops that fall in the owner's colour.
   */
  hotSpring(h, now) {
    const g = this.game, p = h.p, H = g.map.heightAt(p.x, p.y), N = 24, k = h.on ? (h.to - g.time) / RACE.last : 1 - (h.from - g.time) / RACE.warn, col = p.owner >= 0 ? g.teams[p.owner].color.main : '#ffcf0a';
    this.sprite('hotbeads', () => { const grp = new THREE.Group(); for (let i = 0; i < N; i++) { const b = new THREE.Mesh(GEO.sphere, new THREE.MeshStandardMaterial({ color: '#ffcf0a', emissive: '#ffb000', emissiveIntensity: 0.55, roughness: 0.25 })); grp.add(b); } return { obj: grp }; }, (v) => {
      v.obj.children.forEach((b, i) => { const a = (i / N) * TAU - Math.PI / 2, on = i < k * N, x = p.x + Math.cos(a) * (p.r + 16), z = p.y + Math.sin(a) * (p.r + 16);
        b.position.set(x, g.map.heightAt(x, z) + (on ? 9 + Math.sin(now * 5 + i * 0.8) * 2.5 : 4), z); b.scale.setScalar(on ? 7 : 3.4); b.material.color.set(on ? '#ffcf0a' : '#8d86a8'); b.material.emissiveIntensity = on ? 0.55 : 0; });
    });
    this.groundRing('hotring', p.x, p.y, p.r + 16, '#ffcf0a', h.on ? 0.95 : 0.6);
    if (h.on) {
      const rise = Math.min(1, (g.time - h.from) * 2.2) * Math.min(1, (h.to - g.time) * 1.5);
      this.sprite('hotbeam', () => ({ obj: new THREE.Mesh(tubeGeo, beamMat('#ffe14d', 0.7)) }), (v) => { v.obj.position.set(p.x, 9 + H, p.y); v.obj.scale.set(26 + Math.sin(now * 9) * 3, 190 * rise + 1, 26 + Math.sin(now * 9) * 3); v.obj.material.uniforms.a.value = 0.75; });
      this.sprite('hottop', () => { const grp = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#ffd93b', emissive: '#ffb000', emissiveIntensity: 0.35, roughness: 0.08 }); for (let i = 0; i < 9; i++) grp.add(new THREE.Mesh(GEO.sphere, m)); return { obj: grp, m }; }, (v) => {
        v.m.color.set(col); v.m.emissive.set(col);
        v.obj.children.forEach((b, i) => { const f = (now * 0.55 + i / 9) % 1, a = i * 2.4 + now * 0.4; b.position.set(p.x + Math.cos(a) * f * 34, H + 14 + (150 * f * (1.75 - f) + Math.sin(now * 6 + i) * 3) * rise, p.y + Math.sin(a) * f * 34); b.scale.setScalar((13 - 8 * f) * rise + 0.01); });
      });
      if (g.effects.length < 460 && !g.over) for (let i = 0; i < 3; i++) { const a = Math.random() * TAU, s = 60 + Math.random() * 110; g.effects.push({ type: 'particle', x: p.x, y: p.y, z: 120 * rise, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: 120 + Math.random() * 120, color: i ? col : '#fff3b0', size: 2.6 + Math.random() * 2.4, t: 0, life: 1.1 }); }
    } else if (g.effects.length < 460 && Math.random() < 0.25 + k * 0.6) g.effects.push({ type: 'particle', x: p.x + (Math.random() - 0.5) * 24, y: p.y + (Math.random() - 0.5) * 24, z: 14, vx: (Math.random() - 0.5) * 70, vy: (Math.random() - 0.5) * 70, vz: 120 + 130 * k * Math.random(), color: '#ffcf0a', size: 2.2 + Math.random() * 2, t: 0, life: 0.8 });
  }

  syncExtras(st, now) {
    const g = this.game;
    for (const p of g.springs) {
      const col = p.owner >= 0 ? g.teams[p.owner].color : null;
      this.sprite('spring' + p.id, buildSpring, (v) => {
        v.obj.position.set(p.x, g.map.heightAt(p.x, p.y), p.y);
        v.pool.color.set(col ? col.main : '#cfd6ea'); v.pool.emissive.set(col ? col.main : '#8f97b5');
        const k = (now * 0.9 + p.id) % 1;
        v.blob.position.y = 12 + Math.sin(now * 3 + p.id) * 2 + (col ? 4 : 0); v.blob.scale.setScalar((col ? 9 : 6) * (1 + Math.sin(k * 6.28) * 0.1));
      });
      this.groundRing('sr' + p.id, p.x, p.y, p.r, col ? col.main : '#ffffff', col ? 0.9 : 0.65);
      if (col) this.sprite('beam' + p.id, () => ({ obj: new THREE.Mesh(tubeGeo, beamMat(col.main, 0.5)) }), (v) => { v.obj.position.set(p.x, 9 + g.map.heightAt(p.x, p.y), p.y); v.obj.scale.set(17, 105, 17); v.obj.material.uniforms.c.value.set(col.main); v.obj.material.uniforms.a.value = 0.42 + Math.sin(now * 2 + p.id) * 0.1; });
      if (Math.random() < (col ? 0.3 : 0.08) && g.effects.length < 500 && !g.over) g.effects.push({ type: 'particle', x: p.x + (Math.random() - 0.5) * 14, y: p.y + (Math.random() - 0.5) * 14, z: 18, vx: (Math.random() - 0.5) * 50, vy: (Math.random() - 0.5) * 50, vz: 110 + Math.random() * 60, color: col ? col.main : '#ffffff', size: 2 + Math.random() * 1.6, t: 0, life: 0.75 });
    }
    if (g.race && g.race.hot) this.hotSpring(g.race.hot, now);
    // Rain clouds: a bank of cloud high up, its shade with a clear edge on the ground, and the rain between them.
    let n = 0;
    const M = this.tmpM, Q = this.tmpQ.identity(), S = this.tmpS.set(1, 1, 1), P = this.tmpP;
    for (const c of g.clouds) {
      this.sprite('cloud' + c.id, () => {
        const grp = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#8d97b8', roughness: 0.7, transparent: true, opacity: 0.86 }), rng = makeRng(c.id);
        for (let i = 0; i < 13; i++) {
          const a = i * 2.4, d = c.r * 0.78 * Math.sqrt((i + 0.4) / 13), s = c.r * (0.3 + rng() * 0.14), b = new THREE.Mesh(GEO.sphere, m);
          b.position.set(Math.cos(a) * d, 178 + rng() * 14 - d * 0.06, Math.sin(a) * d * 0.9); b.scale.set(s, s * 0.6, s * 0.85); b.userData.y = b.position.y;
          grp.add(b);
        }
        return { obj: grp };
      }, (v) => { v.obj.position.set(c.x, 0, c.y); v.obj.children.forEach((b, i) => { b.position.y = b.userData.y + Math.sin(now * 0.8 + i) * 4; }); });
      this.sprite('shade' + c.id, () => { const m = new THREE.Mesh(flatPlane, drape(new THREE.MeshBasicMaterial({ map: spots.halo, color: '#26315f', transparent: true, opacity: 0.45, depthWrite: false }))); m.renderOrder = 2; return { obj: m }; }, (v) => { v.obj.position.set(c.x, 1.4, c.y); v.obj.scale.set(c.r * 2.3, 1, c.r * 2.3); });
      const k = this.quality ? 90 : 40;
      for (let i = 0; i < k && n < 700; i++) {
        const a = i * 2.4 + c.id, d = c.r * Math.sqrt((i + 0.5) / k), f = (now * 2.1 + i * 0.37) % 1;
        P.set(c.x + Math.cos(a) * d, 165 * (1 - f) + 8, c.y + Math.sin(a) * d);
        M.compose(P, Q, S); this.rain.setMatrixAt(n++, M);
      }
    }
    this.rain.count = n; this.rain.instanceMatrix.needsUpdate = true;
    // Where the brush will paint
    if (st.brush && g.player >= 0) {
      const c = g.teams[g.player].color.main, b = st.brush;
      this.groundRing('brush', b.x, b.y, b.r, c, 0.4, flatCircle, 1.5);
      this.groundRing('brushr', b.x, b.y, b.r, '#ffffff', 0.95, thinRingGeo, 2);
    }
    this.syncTricks(st, now);
    // How far the guards see (missions where one sneaks)
    for (const u of g.units) if (u.showSight) {
      const hunting = u.state === 'attack', r = g.sightOf(u);
      this.groundRing('sight' + u.id, u.x, u.y, r, hunting ? '#ff4d4d' : '#ffd94a', hunting ? 0.24 : 0.16, flatCircle, 1.3);
      this.groundRing('sightr' + u.id, u.x, u.y, r, hunting ? '#ff4d4d' : '#ffe98a', 0.9, thinRingGeo, 1.7);
    }
    // The suction mouth: the ring fills up before it draws breath.
    if (g.suck) {
      const s = g.suck, k = Math.min(1, (g.time - s.t0) / 3), blink = 0.5 + 0.5 * Math.sin(g.time * (8 + k * 16));
      this.groundRing('suck', s.x, s.y, s.r, '#ff5f4d', 0.7 + 0.3 * blink, thinRingGeo, 2);
      this.groundRing('suckf', s.x, s.y, s.r * k, '#ff7a5c', 0.22 + 0.1 * blink, flatCircle, 1.6);
    }
    // Where Glim wants to go: the mouth of the cave, with light in it
    if (g.goal) this.sprite('goal', () => {
      const grp = new THREE.Group(), stone = mat('#8f7fc4', { flat: true, rough: 0.5 });
      for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI, b = new THREE.Mesh(GEO.dodeca, stone), o = new THREE.Mesh(GEO.dodeca, outlineMat); b.position.set(Math.cos(a) * 46, Math.sin(a) * 52 + 4, -26); b.scale.set(17, 15, 17); b.rotation.set(i, i * 2, 0); b.castShadow = true; o.scale.setScalar(1.13); b.add(o); grp.add(b); }
      const hole = new THREE.Mesh(new THREE.CircleGeometry(42, 24), new THREE.MeshBasicMaterial({ color: '#6fe9ff' })); hole.scale.y = 1.15; hole.position.set(0, 6, -28); grp.add(hole);
      const beam = new THREE.Mesh(tubeGeo, beamMat('#8ff0ff', 0.4)); beam.scale.set(48, 170, 48); grp.add(beam);
      return { obj: grp };
    }, (v) => v.obj.position.set(g.goal.x, g.map.heightAt(g.goal.x, g.goal.y), g.goal.y));
    // Rings of light that run out over the ground
    let w = 0;
    for (const e of g.effects) {
      if (e.type !== 'wave' && e.type !== 'ring') continue;
      const k = e.t / e.life, small = e.type === 'ring';
      let m = this.waves[w];
      if (!m) { m = this.waves[w] = new THREE.Mesh(waveGeo, basicMat('#ffffff', 1)); m.renderOrder = 4; this.fx.add(m); }
      w++;
      m.visible = true; m.material.color.set(e.color); m.material.opacity = (small ? 0.9 : 0.8) * (1 - k * k);
      m.position.set(e.x, 2.4, e.y);
      m.scale.setScalar(small ? 8 + k * 18 : e.r * (e.inward ? 1 - k * 0.85 : 0.15 + 0.85 * (1 - (1 - k) * (1 - k))));
      if (w > 24) break;
    }
    for (; w < this.waves.length; w++) this.waves[w].visible = false;
  }

  /** Tricks (js/tricks.js): where one lands, what lies there, where yours reaches, and bubbles. */
  syncTricks(st, now) {
    const g = this.game, strip = (key, x, y, dx, dy, len, w, color, opacity, h) => this.sprite(key, () => { const m = new THREE.Mesh(flatPlane, basicMat(color, opacity)); m.renderOrder = 3; return { obj: m }; }, (v) => {
      v.obj.position.set(x + dx * len / 2, h, y + dy * len / 2); v.obj.scale.set(Math.max(0.1, len), 1, w * 2); v.obj.rotation.y = -Math.atan2(dy, dx); v.obj.material.color.set(color); v.obj.material.opacity = opacity;
    });
    for (const z of g.zones) {
      const foe = g.player >= 0 && g.isEnemy(g.player, z.team), col = foe ? '#ff3b3b' : g.teams[z.team].color.main, k = Math.min(1, z.t / z.delay), id = 'z' + z.id;
      if (z.kind === 'strip') {
        if (k < 1) { strip(id, z.x, z.y, z.dx, z.dy, z.len, z.w, col, 0.28, 1.6); strip(id + 'f', z.x, z.y, z.dx, z.dy, z.len * k, z.w, col, 0.4, 1.8); }
      } else if (k < 1) {
        this.groundRing(id, z.x, z.y, z.r, col, 0.24, flatCircle, 1.6); this.groundRing(id + 'f', z.x, z.y, z.r * k, col, 0.42, flatCircle, 1.8);
        this.groundRing(id + 'r', z.x, z.y, z.r, foe ? '#ff3b3b' : '#ffffff', 1, ringGeo, 2.2);
      } else if (z.kind === 'puddle') {
        const end = Math.min(1, (z.life - z.t) / 0.8), C = g.teams[z.team].color;
        this.groundRing(id, z.x, z.y, z.r * end, C.main, 0.75, flatCircle, 1.7); this.groundRing(id + 'r', z.x, z.y, z.r * end, foe ? '#ff3b3b' : '#ffffff', 0.9, thinRingGeo, 2.2);
        for (let i = 0; i < 4; i++) { const f = (now * 0.5 + i * 0.27) % 1, a = i * 2.4 + Math.floor(now * 0.5 + i * 0.27) * 1.9, d = z.r * 0.7 * ((i * 0.37 + 0.3) % 1); this.groundRing(id + 'b' + i, z.x + Math.cos(a) * d, z.y + Math.sin(a) * d, 2 + f * 9 * end, C.light, 0.9 * (1 - f), ringGeo, 2); }
      }
    }
    for (const u of g.units) if (u.bubble > 0) this.sprite('bub' + u.id, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), bubbleMat('#a8f0ff', 1.3, 0.3)); m.renderOrder = 5; return { obj: m }; }, (v) => { const R = u.radius * 1.95 * (u.bubbleT < 1 ? 0.96 + 0.05 * Math.sin(now * 30) : 1); v.obj.position.set(u.x, (u.air ? AIR_H : 0) + u.radius + g.map.heightAt(u.x, u.y), u.y); v.obj.scale.setScalar(R); v.obj.material.uniforms.t.value = now; });
    if (!st.trick || !st.trick.us.length || g.player < 0) return;
    const { T, us } = st.trick, near = us.reduce((a, b) => (dist2(b.x, b.y, st.trick.x, st.trick.y) < dist2(a.x, a.y, st.trick.x, st.trick.y) ? b : a)), C = g.teams[g.player].color;
    const d = dist(near.x, near.y, st.trick.x, st.trick.y) || 1, dx = (st.trick.x - near.x) / d, dy = (st.trick.y - near.y) / d;
    this.groundRing('tr', near.x, near.y, T.range, '#ffffff', 0.8, thinRingGeo, 1.9);
    if (T.kind === 'dash') {
      // (from where it stands, or from where it stops to begin when you point farther off)
      const far = Math.max(0, d - T.range), len = clamp(d, 90, T.range); strip('ts', near.x + dx * far, near.y + dy * far, dx, dy, len, T.w, C.main, 0.5, 1.7);
    } else if (T.kind === 'blink') {
      let cx = 0, cy = 0; for (const u of us) { cx += u.x / us.length; cy += u.y / us.length; }
      const q = Math.min(1, T.range / (dist(cx, cy, st.trick.x, st.trick.y) || 1)); us.forEach((u) => this.groundRing('tb' + u.id, u.x + (st.trick.x - cx) * q, u.y + (st.trick.y - cy) * q, u.radius * 1.2, '#ffffff', 0.85, ringGeo, 1.9));
    } else { this.groundRing('tc', st.trick.x, st.trick.y, T.r, C.main, 0.4, flatCircle, 1.7); this.groundRing('tcr', st.trick.x, st.trick.y, T.r, '#ffffff', 1, ringGeo, 2.1); }
  }

  /** The spots on the ground under every unit: whose it is, and what the paint there does for it. */
  syncSpots(now) {
    const g = this.game, M = this.tmpM, Q = this.tmpQ.identity(), S = this.tmpS, P = this.tmpP, C = this.tmpC;
    let a = 0, b = 0, c = 0, d = 0;
    const put = (mesh, i, u, r, y, col, k = 1) => { P.set(u.x, y, u.y); S.set(r * 2, 1, r * 2); M.compose(P, Q, S); mesh.setMatrixAt(i, M); mesh.setColorAt(i, C.set(col).multiplyScalar(k)); };
    for (const u of g.units) {
      if (a >= 400) break;
      const col = g.teams[u.team].color, r = u.radius * 1.55, on = u.air ? 0 : u.ground;
      put(this.shadeSpots, d++, u, r * (u.air ? 1.1 : 1.25), 1.6, '#1d1438'); // a dark foot, so that the figure stands on the light
      put(this.teamSpots, a++, u, r * (u.air ? 0.8 : 1.05), 1.5, col.main, 1);
      if (on > 0) put(this.glowSpots, b++, u, r * (2 + 0.16 * Math.sin(now * 3 + u.id)), 1.25, col.light, 0.62);
      else if (on < 0) put(this.murkSpots, c++, u, r * 1.75, 1.2, '#241a3d');
    }
    for (const [m, n] of [[this.teamSpots, a], [this.glowSpots, b], [this.murkSpots, c], [this.shadeSpots, d]]) { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }

  // ---------- helpers for rings and discs ----------
  pooled(pool, geo, i) {
    let m = pool[i];
    if (!m) { m = new THREE.Mesh(geo, this.ringMats.own); m.renderOrder = 2; this.fx.add(m); pool[i] = m; }
    m.visible = true;
    return m;
  }
  relation(team) {
    const g = this.game;
    if (team === g.player) return 'own';
    return g.player >= 0 && g.isEnemy(g.player, team) ? 'enemy' : 'ally';
  }

  updateMarkers(st) {
    const g = this.game;
    let ri = 0, di = 0, ti = 0, ei = 0;
    const ring = (e, hover) => {
      const m = this.pooled(this.rings, ringGeo, ri++);
      m.material = this.ringMats[(e.team == null ? 'ally' : this.relation(e.team)) + (hover ? 'H' : '')];
      const r = e.kind === 'spring' ? 34 : e.kind === 'building' ? e.size * TILE * 0.62 : e.radius + 5;
      m.position.set(e.x, 1.2, e.y);
      m.scale.setScalar(r);
    };
    for (const e of g.selection) if (!e.dead && e.kind !== 'resource') ring(e, false);
    if (st.hover && !st.hover.dead && st.hover.kind !== 'resource' && !g.selection.includes(st.hover)) ring(st.hover, true);
    for (const e of g.selection) {
      if (e.kind === 'building' && e.def.dmg && !e.dead) {
        const m = this.pooled(this.thinRings, thinRingGeo, ti++);
        m.material = this.ringMats.range;
        m.position.set(e.x, 1.3, e.y);
        m.scale.setScalar(e.def.range);
      }
    }
    // Building placement
    if (st.ghost) {
      const gh = st.ghost, s = BUILDINGS[gh.type].size * TILE;
      const cx = gh.tx * TILE + s / 2, cz = gh.ty * TILE + s / 2;
      this.footprint.visible = true;
      this.footprint.material = gh.ok ? this.ringMats.ok : this.ringMats.bad;
      this.footprint.position.set(cx, 2, cz);
      this.footprint.scale.set(s, 1, s);
      if (this.ghostType !== gh.type) {
        if (this.ghost) this.fx.remove(this.ghost);
        this.ghost = this.makeGhost(gh.type);
        this.ghostType = gh.type;
        this.fx.add(this.ghost);
      }
      this.ghost.visible = true;
      this.ghost.position.set(cx, g.map.heightAt(cx, cz), cz);
      if (BUILDINGS[gh.type].isBase) {
        for (const e of g.freeExpansions()) {
          const m = this.pooled(this.expMarks, flatPlane, ei++);
          m.material = this.ringMats.exp;
          m.position.set((e.tx + 2) * TILE, 1.4, (e.ty + 2) * TILE);
          m.scale.set(4 * TILE, 1, 4 * TILE);
        }
      }
    } else {
      this.footprint.visible = false;
      if (this.ghost) this.ghost.visible = false;
    }
    for (let i = ri; i < this.rings.length; i++) this.rings[i].visible = false;
    for (let i = di; i < this.discs.length; i++) this.discs[i].visible = false;
    for (let i = ti; i < this.thinRings.length; i++) this.thinRings[i].visible = false;
    for (let i = ei; i < this.expMarks.length; i++) this.expMarks[i].visible = false;
  }

  makeGhost(type) {
    const { obj } = buildBuilding(type, this.game.teams[this.game.player].color, false);
    obj.traverse((m) => {
      if (!m.isMesh) return;
      let gm = this.ghostMats.get(m.material.uuid);
      if (!gm) {
        gm = m.material.clone();
        gm.transparent = true;
        gm.opacity = m.material === outlineMat ? 0.3 : 0.55;
        gm.depthWrite = false;
        this.ghostMats.set(m.material.uuid, gm);
      }
      m.material = gm;
      m.castShadow = false;
    });
    return obj;
  }

  updateInstanced() {
    const g = this.game, M = this.tmpM, Q = this.tmpQ.identity(), S = this.tmpS, P = this.tmpP, C = this.tmpC;
    let n = 0;
    for (const p of g.projectiles) {
      if (n >= this.projMesh.instanceMatrix.count) break;
      if (g.map.hgt) { if (p.h0 == null) p.h0 = g.map.heightAt(p.sx, p.sy); const k = Math.min(1, dist(p.x, p.y, p.tx, p.ty) / p.total); p.h = p.h0 * k + g.map.heightAt(p.tx, p.ty) * (1 - k); }
      P.set(p.x, p.z + (p.h || 0), p.y); S.setScalar(p.size * 1.15);
      M.compose(P, Q, S);
      this.projMesh.setMatrixAt(n, M);
      this.projMesh.setColorAt(n, C.set(p.color));
      S.addScalar(1.7); M.compose(P, Q, S); this.projLine.setMatrixAt(n, M);
      n++;
    }
    this.projMesh.count = this.projLine.count = n;
    this.projLine.instanceMatrix.needsUpdate = true;
    this.projMesh.instanceMatrix.needsUpdate = true;
    if (this.projMesh.instanceColor) this.projMesh.instanceColor.needsUpdate = true;
    n = 0;
    for (const e of g.effects) {
      if (e.type !== 'particle') continue;
      if (n >= this.partMesh.instanceMatrix.count) break;
      const k = e.t / e.life;
      // drops stretch while they fly and flatten where they land
      const land = e.z <= 1.5 ? 1 : 0;
      P.set(e.x, e.z + 1 + g.map.heightAt(e.x, e.y), e.y); S.setScalar(e.size * (1 - k * k * 0.8)); S.x *= 1 + land * 0.6; S.z *= 1 + land * 0.6; S.y *= land ? 0.35 : 1.15;
      M.compose(P, Q, S);
      this.partMesh.setMatrixAt(n, M);
      this.partMesh.setColorAt(n, C.set(e.color));
      n++;
    }
    this.partMesh.count = n;
    this.partMesh.instanceMatrix.needsUpdate = true;
    if (this.partMesh.instanceColor) this.partMesh.instanceColor.needsUpdate = true;
  }

  // ---------- frame ----------
  draw(cam, st) {
    this.cam = cam;
    const g = this.game, z = cam.zoom, W = cam.w, H = cam.h;
    const now = performance.now();
    const dt = this.lastDraw ? Math.min(0.1, (now - this.lastDraw) / 1000) : 0.016;
    this.lastDraw = now;
    g.view = { x: cam.x, y: cam.y, w: W / z, h: (H * this.K) / z };
    this.watchSpeed(now);

    const cx = cam.x + W / (2 * z), cz = cam.y + (H / 2) * this.K / z;
    const c = this.camera;
    c.left = -W / (2 * z); c.right = W / (2 * z); c.top = H / (2 * z); c.bottom = -H / (2 * z);
    c.updateProjectionMatrix();
    // The ground shakes when the machine wakes and when something big falls over.
    let sx = 0, sz = 0;
    for (const d of g.dying) if (d.e.kind === 'building' && d.t < 0.45) this.shakeT = Math.max(this.shakeT, (0.45 - d.t) * 9);
    if (g.quake != null && g.time - g.quake < 1.6) this.shakeT = Math.max(this.shakeT, (1.6 - (g.time - g.quake)) * 6);
    if (this.shakeT > 0.05 && !this.calm) { sx = Math.sin(now * 0.071) * this.shakeT / z; sz = Math.cos(now * 0.093) * this.shakeT / z; this.shakeT *= Math.exp(-dt * 7); }
    c.position.set(cx + sx, SIN * 3000, cz + COS * 3000 + sz);
    c.lookAt(cx + sx, 0, cz + sz);

    const half = Math.ceil((Math.max(W / z, (H * this.K) / z) * 0.62 + 80) / 50) * 50;
    if (half !== this.lastShadowHalf) {
      const sc = this.sun.shadow.camera;
      sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
      sc.updateProjectionMatrix();
      this.lastShadowHalf = half;
    }
    this.sun.target.position.set(cx, 0, cz);
    const D = this.sunDir || [-450, 950, 320];
    this.sun.position.set(cx + D[0], D[1], cz + D[2]);

    this.land.update(now / 1000, dt);
    this.sync(dt);
    this.updateMarkers(st || {});
    this.syncExtras(st || {}, now / 1000);
    this.syncSpots(now / 1000);
    this.dropSprites();
    this.updateInstanced();
    this.gl.render(this.scene, c);
    this.drawOverlay(st || {});
  }

  /** Steps the detail down when the machine cannot keep up (a tab in the background does not count). */
  watchSpeed(now) {
    const ms = now - (this.prevNow || now); this.prevNow = now;
    if (ms > 3000 || ms <= 0) { this.slow = 0; return; }
    if (now < this.grace) return; // the first moments of a game are always slow
    this.slow = Math.max(0, this.slow + (ms > 30 ? Math.min(ms, 400) : -ms * 1.5));
    if (this.slow > 2500 && this.quality > 0) { this.slow = 0; this.setQuality(this.quality - 1); }
  }

  // ---------- 2D overlay: health bars, popup text, beams, markers ----------
  drawOverlay(st) {
    const g = this.game, ctx = this.octx, dpr = this.dpr, z = this.cam.zoom;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = this.cam.w, H = this.cam.h;
    const vis = (p, m = 40) => p.x > -m && p.y > -m && p.x < W + m && p.y < H + m;
    const selected = new Set(g.selection), now = performance.now() / 1000;

    for (const e of g.effects) {
      const k = e.t / e.life;
      if (e.type === 'ping') {
        const p = this.project(e.x, e.y, 0);
        if (!vis(p, 80)) continue;
        const r = (20 + ((e.t * 60) % 40)) * z;
        ctx.globalAlpha = 0.8 * (1 - k);
        ctx.strokeStyle = '#ff3d3d'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * SIN, 0, 0, TAU); ctx.stroke();
      } else if (e.type === 'beam') {
        const a = this.project(e.x, e.y, e.z), b = this.project(e.x2, e.y2, e.z2);
        ctx.globalAlpha = 1 - k;
        ctx.lineCap = 'round';
        ctx.strokeStyle = e.color; ctx.lineWidth = 7 * z;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5 * z;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    for (const b of g.buildings) {
      const v = this.views.get(b.id);
      const p = this.project(b.x, b.y, (v ? v.height * (b.built < 1 ? 0.12 + 0.88 * b.built : 1) : 60) + 12);
      if (vis(p, 100)) this.bar(b, p, selected.has(b), b.size * TILE * 0.7 * z);
      if (b.queue.length && b.team === g.player) {
        const q = this.project(b.x, b.y + b.size * TILE * 0.5, 0);
        const k = b.prog / g.itemTime(b, b.queue[0]), w = b.size * TILE * 0.6 * z;
        Art.rrect(ctx, q.x - w / 2, q.y - 4, w, 8, 4, '#ffffff', OUTLINE, 1.6);
        Art.rrect(ctx, q.x - w / 2 + 1.5, q.y - 2.5, Math.max(0, (w - 3) * k), 5, 2.5, g.teams[b.team].color.main, null);
      }
    }
    for (const u of g.units) {
      const p = this.project(u.x, u.y, (u.air ? AIR_H + u.radius * 1.5 : u.radius * 3.1) + 8);
      if (!vis(p)) continue;
      this.bar(u, p, selected.has(u), Math.max(22, u.radius * 2.2) * z);
      const on = g.player >= 0 ? Art.showsGround(g, u, selected.has(u)) : 0, bz = clamp(z, 0.75, 1.3);
      if (on) Art.groundBadge(ctx, p.x - Math.max(22, u.radius * 2.2) * z / 2 - 9 * bz, p.y, on, 0.8 * bz);
      if (g.cfg.stealth && u.team === g.player && g.isHidden(u)) this.hiddenMark(p.x, p.y - 12);
      // little plus signs rise from those who are resting on their own colour
      else if (u.ground > 0 && !u.air && u.hp < u.maxHp && g.time - u.lastHit > PAINT.restAfter && g.player >= 0 && !g.isEnemy(g.player, u.team)) {
        const f = (now * 0.8 + u.id * 0.37) % 1, x = p.x + u.radius * z * 0.9, y = p.y + (18 - f * 30) * z, h = 4.5 * z;
        ctx.globalAlpha = 1 - f; ctx.lineCap = 'round';
        for (const [col, w] of [['#1b5e36', 6 * z], ['#7dffa8', 3 * z]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x - h, y); ctx.lineTo(x + h, y); ctx.moveTo(x, y - h); ctx.lineTo(x, y + h); ctx.stroke(); }
        ctx.globalAlpha = 1;
      }
    }

    this.trickMarks(ctx, z, vis, selected, now);

    // Planned path of selected units (shows queued Shift orders).
    ctx.lineWidth = 2;
    for (const u of g.selection) {
      if (u.kind !== 'unit' || u.team !== g.player || u.dead) continue;
      const pts = [];
      if (u.state === 'move' && u.goal) pts.push({ ...u.goal, am: u.attackMove });
      else if (u.state === 'attack' && u.target && !u.target.dead) pts.push({ x: u.target.x, y: u.target.y, am: true });
      else if (u.state === 'build' && u.site) pts.push({ x: u.site.x, y: u.site.y });
      for (const o of u.orders) pts.push(o.kind === 'attack' ? { x: o.target.x, y: o.target.y, am: true } : { x: o.x, y: o.y, am: o.kind === 'amove' });
      if (!pts.length) continue;
      let a = this.project(u.x, u.y, 0);
      for (const p of pts) {
        const b = this.project(p.x, p.y, 0);
        ctx.strokeStyle = p.am ? 'rgba(255,90,90,0.75)' : 'rgba(90,255,140,0.75)';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.fillStyle = ctx.strokeStyle;
        ctx.beginPath(); ctx.arc(b.x, b.y, 3.5, 0, TAU); ctx.fill();
        a = b;
      }
    }

    // Rally point of the selected building
    for (const e of g.selection) {
      if (e.kind !== 'building' || !e.rally || e.team !== g.player) continue;
      const a = this.project(e.x, e.y, 0), b = this.project(e.rally.x, e.rally.y, 0);
      ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.setLineDash([]);
      Art.line(ctx, b.x, b.y, b.x, b.y - 24, OUTLINE, 2.5);
      Art.poly(ctx, [b.x, b.y - 24, b.x + 15, b.y - 19, b.x, b.y - 14], g.teams[e.team].color.main, OUTLINE, 1.5);
    }

    for (const e of g.effects) {
      if (e.type !== 'text') continue;
      const p = this.project(e.x, e.y, e.z);
      if (!vis(p)) continue;
      const k = e.t / e.life;
      ctx.globalAlpha = 1 - k * k;
      ctx.font = `700 ${(e.big ? 28 : 16) * Math.max(0.8, z)}px Fredoka, "Baloo 2", "Comic Sans MS", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = e.big ? 6 : 4; ctx.strokeStyle = '#ffffff'; ctx.lineJoin = 'round';
      ctx.strokeText(e.text, p.x, p.y);
      ctx.fillStyle = e.color; ctx.fillText(e.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;

    if (st.box) {
      const { x0, y0, x1, y1 } = st.box;
      ctx.fillStyle = 'rgba(120,255,160,0.15)';
      ctx.strokeStyle = '#7dffa8'; ctx.lineWidth = 2;
      ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
      ctx.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    }
  }

  // A star over your own whose trick is ready, dizzy stars round somebody knocked over, and what flies towards a circle.
  trickMarks(ctx, z, vis, selected, now) {
    const g = this.game, bz = clamp(z, 0.75, 1.3);
    for (const u of g.units) {
      const p = this.project(u.x, u.y, (u.air ? AIR_H + u.radius * 1.5 : u.radius * 3.1) + 8);
      if (!vis(p)) continue;
      if (u.stunT > 0) for (let i = 0; i < 3; i++) { const a = now * 6 + i * TAU / 3; Art.star(ctx, p.x + Math.cos(a) * u.radius * 1.1 * z, p.y + 6 * z + Math.sin(a) * u.radius * 0.45 * z, 5 * bz, '#ffe14d', OUTLINE, 1.2); }
      else if (u.team === g.player && u.def.trick && u.trick >= 1 && !g.over) Art.star(ctx, p.x + Math.max(22, u.radius * 2.2) * z / 2 + 9 * bz, p.y + 3, (selected.has(u) ? 8.5 : 6.5) * bz, '#ffcf0a', OUTLINE, 1.6);
    }
    for (const e of g.effects) if (e.type === 'lob') {
      const k = e.t / e.life;
      for (let i = 0; i < e.n; i++) {
        const a = i * 2.4, s = i ? 26 * k : 0, x = lerp(e.x, e.x2, k) + Math.cos(a) * s, y = lerp(e.y, e.y2, k) + Math.sin(a) * s, p = this.project(x, y, lerp(e.z, 0, k) + Math.sin(k * Math.PI) * e.high * (1 - i * 0.06));
        if (vis(p)) Art.circ(ctx, p.x, p.y, (i ? 6 : 9) * z, e.color, OUTLINE, 2);
      }
    }
  }

  // A closed eye: this one cannot be seen.
  hiddenMark(x, y) {
    const c = this.octx;
    c.lineCap = 'round';
    for (const [col, w] of [['#2a2440', 6], ['#ffffff', 2.6]]) {
      c.strokeStyle = col; c.lineWidth = w; c.beginPath();
      c.arc(x, y - 5, 8, 0.12 * Math.PI, 0.88 * Math.PI);
      for (const a of [-0.55, 0, 0.55]) { c.moveTo(x + Math.sin(a) * 8.5, y - 5 + Math.cos(a) * 8.5); c.lineTo(x + Math.sin(a) * 13, y - 5 + Math.cos(a) * 13); }
      c.stroke();
    }
  }

  bar(e, p, sel, w) {
    const damaged = e.hp < e.maxHp - 0.5 || (e.maxShield && e.shield < e.maxShield - 0.5);
    if (!sel && !damaged) return;
    const ctx = this.octx;
    const x = p.x - w / 2, y = p.y;
    const k = clamp(e.hp / e.maxHp, 0, 1);
    Art.rrect(ctx, x, y, w, 7, 3.5, '#ffffff', OUTLINE, 1.5);
    const col = k > 0.6 ? '#4fd11a' : k > 0.3 ? '#ffcf0a' : '#ff4d4d';
    if (k > 0) Art.rrect(ctx, x + 1.3, y + 1.3, (w - 2.6) * k, 4.4, 2.2, col, null);
    if (e.maxShield) {
      const ks = clamp(e.shield / e.maxShield, 0, 1);
      Art.rrect(ctx, x, y - 7, w, 6, 3, '#ffffff', OUTLINE, 1.3);
      if (ks > 0) Art.rrect(ctx, x + 1.2, y - 5.8, (w - 2.4) * ks, 3.6, 1.8, '#3fb8ff', null);
    }
  }

  drawMinimap(cam) {
    if (!this.game) return;
    this.helper2D.game = this.game;
    this.helper2D.drawMinimap({ x: cam.x, y: cam.y, zoom: cam.zoom, w: cam.w, h: cam.h * this.K });
  }
}

// ---------- 3D icons for buttons and menus ----------
class IconMaker {
  constructor() {
    this.size = 192;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = this.size;
    this.gl = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    this.gl.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    setupLook(this.gl, this.scene);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#6a5a98', 0.95));
    const sun = new THREE.DirectionalLight('#fff3dc', 2.1);
    sun.position.set(-1, 2, 1.2);
    this.scene.add(sun);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 5000);
    this.cache = new Map();
    this.dir = new THREE.Vector3(Math.sin(0.65) * Math.cos(0.5), Math.sin(0.5), Math.cos(0.65) * Math.cos(0.5)).normalize();
  }
  icon(kind, type, colorKey) {
    const key = kind + type + colorKey;
    if (this.cache.has(key)) return this.cache.get(key);
    const col = COLORS[colorKey] || COLORS.orange, grump = colorKey === 'grey';
    const { obj } = kind === 'unit' ? buildUnit(type, col, grump) : buildBuilding(type, col, grump);
    this.scene.add(obj);
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const r = Math.max(size.x, size.y, size.z) * 0.6;
    const c = this.camera;
    c.left = -r; c.right = r; c.top = r; c.bottom = -r;
    c.updateProjectionMatrix();
    c.position.copy(center).addScaledVector(this.dir, 1000);
    c.lookAt(center);
    this.gl.render(this.scene, c);
    const url = this.canvas.toDataURL();
    this.scene.remove(obj);
    this.cache.set(key, url);
    return url;
  }
}

if (webglSupported()) {
  window.Renderer3D = Renderer3D;
  try {
    const icons = new IconMaker();
    const flat = Art.icon;
    Art.icon = (kind, type, colorKey, size) => {
      if (kind !== 'unit' && kind !== 'building') return flat(kind, type, colorKey, size);
      try { return icons.icon(kind, type, colorKey); } catch (e) { return flat(kind, type, colorKey, size); }
    };
  } catch (e) { /* keep the 2D icons */ }
}
