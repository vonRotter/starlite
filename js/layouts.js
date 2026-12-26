'use strict';
// The maps of free play. Each region has its own shape of land, and is fought over in its own way:
//
//   eng     Blomsterenga    a hill in the middle with a spring on top: whoever holds it shoots down at everybody else
//   skog    Summeskogen     deep forest, with lanes and clearings: narrow places, and three ways round
//   grotte  Krystallgrotta  both homes stand high above a rift, with three bridges over it
//   sky     Skyøya          islands in the air with bridges between them: flyers go straight, the others have to plan
//   strand  Solstranda      a wide, shallow lagoon with an island in it. No paint sticks there, so nobody owns the way over
//
// A layout is a list of shapes, in tiles, on a map of 64 x 48 (other sizes are stretched). Every shape is there twice,
// the second turned half a round about the middle, so that the two sides have exactly the same land.
//   ['hill', x, y, rx, ry, [[angle, half the width of the ramp], ...]]   high ground: one level up, with ramps
//   ['void' | 'water' | 'shoal' | 'wood' | 'open', r, [[x, y], ...]]     a thick line (or a dot) of that kind of ground
//   ['fill', kind]                                                       everything not laid out yet
//   ['mark', kind, x, y, r]                                              a landmark: something big to steer by
// Later shapes lie on top of earlier ones. home, near, corner: places with crystals. springs: the colour springs.

const HILL = 46;         // how high a hill is, in px
const HILL_SHOT = 0.75;  // what is left of a shot from below at somebody who stands high

const LAYOUTS = {
  eng: {
    tip: 'Hold høyden i midten. Der oppe tåler du skuddene nedenfra bedre.',
    near: [[8, 23]], corner: [[57, 7]], springs: [[32, 24], [47, 17]], blobs: 0.03,
    shapes: [
      ['void', 3.4, [[24, -2], [26, -1]]], ['void', 2.6, [[66, 15.5]]], ['void', 3, [[-2, 33], [-1.4, 34]]],
      ['hill', 32, 24, 9.5, 7.6, [[180, 2.4], [70, 1.9]]],
      ['hill', 33, 6.5, 5.6, 4.4, [[165, 1.8]]],
      ['water', 1.3, [[43, -1], [42, 4], [44, 9], [41, 13]]], ['water', 2.4, [[41, 13]]], ['open', 1.8, [[39, 7.5], [47, 7.5]]],
      ['wood', 1.7, [[19, 13], [22, 15]]], ['wood', 1.5, [[17, 26], [18, 30]]], ['wood', 1.6, [[28, 13.5], [31, 13]]],
      ['mark', 'mill', 24, 9, 1.7],
    ],
  },
  skog: {
    tip: 'Tett skog med smale veier. Det finnes flere veier rundt.',
    near: [[8, 23]], corner: [[57, 7]], springs: [[32, 24], [42, 13]], blobs: 0,
    shapes: [
      ['fill', 'wood'], ['void', 2.8, [[66, 30], [65, 31]]], ['void', 2.4, [[32, -1.4]]],
      ['open', 3.6, [[6, 6], [8, 23]]], ['open', 3.3, [[6, 6], [15, 11], [19, 19], [27, 21], [32, 24]]],
      ['open', 3.2, [[8, 23], [16, 30], [22, 35], [32, 34], [35, 27]]], ['open', 3.2, [[8, 23], [7, 41]]], ['open', 3.2, [[7, 41], [15, 42], [22, 35]]],
      ['open', 3.4, [[6, 6], [22, 6], [31, 11], [42, 13]]],
      ['open', 7.2, [[32, 24]]], ['open', 4.6, [[42, 13]]], ['open', 3.4, [[19, 19]]],
      ['water', 1.6, [[26, 14], [24, 13]]], ['water', 1.5, [[13, 35]]], ['wood', 0.9, [[36.5, 21.5]]],
      ['mark', 'shroom', 27.5, 27.5, 1.8], ['mark', 'shroom', 13, 17, 1.6],
    ],
  },
  grotte: {
    tip: 'Begge bor høyt oppe. Tre broer går over kløften i midten.',
    near: [[8, 26]], corner: [[57, 7]], springs: [[32, 24], [51, 16]], blobs: 0.035,
    shapes: [
      ['void', 2.6, [[66, 36]]], ['void', 2.2, [[34, -1.2]]],
      ['hill', 5, 5, 16, 13.4, [[92, 2.3], [14, 2.3]]],
      ['void', 2.3, [[51, 9], [45, 13], [40, 20], [32, 24]]], ['void', 1.5, [[51, 9], [51, 4]]],
      ['open', 3.9, [[32, 24]]], ['open', 1.9, [[37, 14.5], [46, 21]]], ['open', 1.7, [[27, 19], [37, 29]]],
      ['wood', 1.6, [[24, 14], [26, 11]]], ['wood', 1.4, [[17, 23], [20, 26]]], ['water', 2, [[17, 41], [21, 43]]],
      ['mark', 'geode', 29, 10, 1.8],
    ],
  },
  sky: {
    tip: 'Øyer med broer mellom. De som flyr, tar snarveien.',
    near: [[26, 8]], corner: [[57, 7]], springs: [[32, 24], [54, 24]], blobs: 0.012,
    shapes: [
      ['fill', 'void'],
      ['open', 11, [[6, 6]]], ['open', 7.6, [[26, 8]]], ['open', 8, [[57, 7]]], ['open', 7.4, [[32, 24]]], ['open', 6, [[53, 24]]],
      ['open', 2.1, [[6, 6], [26, 8]]], ['open', 1.8, [[6, 6], [11, 24]]], ['open', 1.8, [[26, 8], [32, 24]]], ['open', 1.7, [[11, 24], [32, 24]]],
      ['open', 1.7, [[11, 24], [7, 41]]], ['open', 1.7, [[7, 41], [38, 40]]],
      ['water', 1.7, [[38.5, 7], [39, 6]]], ['wood', 1.3, [[30, 4], [31, 5]]], ['wood', 1.2, [[27, 27], [28, 28.5]]],
      ['mark', 'castle', 36.2, 20, 1.6],
    ],
  },
  strand: {
    tip: 'En lagune med en øy i midten. Maling fester seg ikke på grunt vann.',
    near: [[8, 23]], corner: [[57, 7]], springs: [[32, 24], [49, 15.5]], blobs: 0.03,
    shapes: [
      ['water', 5, [[37, -2], [40, -1]]], ['water', 4, [[66, 14], [66, 19]]],
      ['shoal', 3.4, [[25, 24], [39, 24]]], ['shoal', 6.8, [[32, 24]]],
      ['water', 1.7, [[23.5, 22.5], [26, 21]]], ['water', 1.4, [[36.5, 18.8], [37.6, 20]]],
      ['open', 4.6, [[32, 24]]],
      ['hill', 24, 6.6, 6.8, 4.7, [[180, 1.5], [0, 1.5]]],
      ['wood', 1.4, [[17, 15], [19, 17]]], ['wood', 1.3, [[20, 35], [22, 36]]],
      ['mark', 'wreck', 43, 6.5, 1.8], ['mark', 'palms', 35, 21.6, 1.2],
    ],
  },
};

/** Where the crystals and springs of a layout are, for a map of this size. starts: the homes, left alone. */
function layoutSpots(key, w, h) {
  const L = LAYOUTS[key], sx = w / 64, sy = h / 48, both = (l) => l.flatMap(([x, y]) => [[x * sx, y * sy], [w - x * sx, h - y * sy]]);
  const base = (p) => ({ tx: clamp(Math.round(p[0] - 2), 2, w - 6), ty: clamp(Math.round(p[1] - 2), 2, h - 6) }), spring = both(L.springs).map(([x, y]) => ({ tx: Math.floor(x), ty: Math.floor(y) }));
  return {
    expansions: both([...L.near, ...L.corner]).map(base),
    springs: spring.filter((p, i) => spring.findIndex((q) => Math.abs(q.tx - p.tx) < 2 && Math.abs(q.ty - p.ty) < 2) === i),
  };
}

/** Lays the land of a layout on an empty map. keep(x, y): ground that must stay open and flat. */
function layLand(map, key, rng, keep) {
  const L = LAYOUTS[key], { w, h } = map, sx = w / 64, sy = h / 48, n = w * h, KIND = { void: T_VOID, water: T_WATER, shoal: T_SHOAL, wood: T_ROCK, open: T_GROUND };
  // a wavy edge on everything: noise that looks the same from both ends of the map
  const N = 12, noise = Array.from({ length: N * N }, () => rng() - 0.5);
  const wob = (x, y) => { const X = (x / w) * (N - 2), Y = (y / h) * (N - 2), i = Math.floor(clamp(X, 0, N - 2)), j = Math.floor(clamp(Y, 0, N - 2)), a = X - i, b = Y - j; return (noise[j * N + i] * (1 - a) + noise[j * N + i + 1] * a) * (1 - b) + (noise[(j + 1) * N + i] * (1 - a) + noise[(j + 1) * N + i + 1] * a) * b; };
  const line = (pts, x, y) => {
    let best = Infinity;
    for (let i = 0; i < Math.max(1, pts.length - 1); i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[Math.min(i + 1, pts.length - 1)], vx = (bx - ax) * sx, vy = (by - ay) * sy, l2 = vx * vx + vy * vy, t = l2 ? clamp(((x - ax * sx) * vx + (y - ay * sy) * vy) / l2, 0, 1) : 0;
      best = Math.min(best, Math.hypot(x - ax * sx - vx * t, y - ay * sy - vy * t));
    }
    return best;
  };
  const each = (fn) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (const turned of [false, true]) { const X = turned ? w - x - 0.5 : x + 0.5, Y = turned ? h - y - 0.5 : y + 0.5; if (fn(X, Y, y * w + x, turned)) break; } };
  const high = new Uint8Array(n), ramp = new Float32Array(n).fill(-1);
  for (const s of L.shapes) {
    if (s[0] === 'fill') { map.tiles.fill(KIND[s[1]]); continue; }
    if (s[0] === 'mark') {
      each((X, Y, i) => { if (Math.hypot(X - s[2] * sx, Y - s[3] * sy) < s[4] && !keep(X, Y)) { map.tiles[i] = T_ROCK; map.marked[i] = 1; } });
      for (const t of [false, true]) map.marks.push({ kind: s[1], x: (t ? w - s[2] * sx : s[2] * sx) * TILE, y: (t ? h - s[3] * sy : s[3] * sy) * TILE, r: s[4] * TILE, turned: t });
      continue;
    }
    if (s[0] === 'hill') {
      const [, cx, cy, rx, ry, ramps] = s, Cx = cx * sx, Cy = cy * sy, Rx = rx * sx, Ry = ry * sy;
      const inside = (X, Y) => (Math.abs(X - Cx) / Rx) ** 2.5 + (Math.abs(Y - Cy) / Ry) ** 2.5 < 1 + wob(X, Y) * 0.35;
      each((X, Y, i) => { if (inside(X, Y)) { high[i] = 1; return true; } return false; });
      for (const [deg, half] of ramps) {
        const a = (deg / 180) * Math.PI, dx = Math.cos(a), dy = Math.sin(a); let d = Rx + Ry;
        while (d > 0 && !inside(Cx + dx * d, Cy + dy * d)) d -= 0.1;
        const bottom = d + 0.4, len = Math.min(4.6, d * 0.62);
        each((X, Y, i) => { const al = (X - Cx) * dx + (Y - Cy) * dy, off = Math.abs((X - Cx) * dy - (Y - Cy) * dx); if (off < half && al > bottom - len && al < bottom + 1.2) { ramp[i] = clamp((bottom - al) / len, 0, 1); return true; } return false; });
      }
      continue;
    }
    const [kind, r, pts] = s;
    each((X, Y, i) => { if (line(pts, X, Y) < r + wob(X, Y) * Math.min(1.6, r * 0.55)) { if (kind === 'open' || !keep(X, Y)) { map.tiles[i] = KIND[kind]; return true; } } return false; });
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (keep(x + 0.5, y + 0.5)) map.tiles[y * w + x] = T_GROUND;
  // The rim of the high ground is a cliff, except where there is a ramp.
  const at = (x, y) => clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1);
  if (high.some((v) => v)) {
    map.high = high; map.ramp = ramp;
    for (let i = 0; i < n; i++) if (ramp[i] >= 0) { if (!high[i] && ramp[i] > 0.05) ramp[i] = 0.05; map.tiles[i] = T_GROUND; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (!high[i] || ramp[i] >= 0) continue;
      let edge = false; for (const [a, b] of DIRS8) { const j = at(x + a, y + b); if ((!high[j] && ramp[j] < 0) || (ramp[j] >= 0 && ramp[j] < 0.72)) edge = true; }
      if (edge) { map.tiles[i] = T_CLIFF; map.marked[i] = 0; } else if (map.tiles[i] === T_WATER || map.tiles[i] === T_SHOAL) map.tiles[i] = T_GROUND;
    }
    buildHeights(map);
  }
}

/**
 * A mission's land gets a coast and landmarks of its own: shapes as above (no hills), laid once, not on both sides.
 * Places that must stay open stay open, and a shape that would cut the way is left out.
 */
function dressLand(map, shapes, isClear, connected) {
  const { w, h } = map, rng = makeRng(w * 31 + h), KIND = { void: T_VOID, water: T_WATER, shoal: T_SHOAL };
  for (const s of shapes) {
    const was = map.tiles.slice(), spot = s[0] === 'mark', r = spot ? s[4] : s[1], pts = spot ? [[s[2], s[3]]] : s[2], got = []; let whole = true;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let d = Infinity;
      for (let i = 0; i < Math.max(1, pts.length - 1); i++) { const [ax, ay] = pts[i], [bx, by] = pts[Math.min(i + 1, pts.length - 1)], vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy, t = l2 ? clamp(((x + 0.5 - ax) * vx + (y + 0.5 - ay) * vy) / l2, 0, 1) : 0; d = Math.min(d, Math.hypot(x + 0.5 - ax - vx * t, y + 0.5 - ay - vy * t)); }
      if (d >= r + (spot ? 0 : (rng() - 0.5) * 0.8)) continue;
      if (isClear(x, y)) { if (spot) whole = false; continue; }
      map.tiles[y * w + x] = spot ? T_ROCK : KIND[s[0]]; got.push(y * w + x);
    }
    if (!whole || !connected()) { map.tiles.set(was); continue; }
    if (spot) { for (const i of got) map.marked[i] = 1; map.marks.push({ kind: s[1], x: s[2] * TILE, y: s[3] * TILE, r: r * TILE, turned: s[2] > w / 2 }); }
  }
}

/** The height of the land, four points to a tile: flat on the tiles one can stand on, steep on the cliffs. */
function buildHeights(map) {
  const { w, h, high, ramp, tiles } = map, k = 4, W = w * k, H = h * k, g = (map.hgt = new Float32Array(W * H)); map.hgtW = W; map.hgtH = H;
  // ramps rise evenly: smooth the steps between their tiles
  const own = new Float32Array(w * h); for (let i = 0; i < own.length; i++) own[i] = ramp[i] >= 0 ? ramp[i] : high[i];
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    const px = (X + 0.5) / k, py = (Y + 0.5) / k, x = Math.floor(px), y = Math.floor(py), i = y * w + x;
    if (tiles[i] !== T_CLIFF && ramp[i] < 0) { g[Y * W + X] = own[i] * HILL; continue; }
    if (ramp[i] >= 0) { // a ramp: straight from the middle of one tile to the next, so that it meets the top and the foot without a step
      const u = px - 0.5, q = py - 0.5, a0 = Math.floor(u), b0 = Math.floor(q); let s = 0, n = 0;
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const A = a0 + a, B = b0 + b; if (A < 0 || B < 0 || A >= w || B >= h || tiles[B * w + A] === T_CLIFF) continue; const v = (a ? u - a0 : 1 - u + a0) * (b ? q - b0 : 1 - q + b0) + 1e-4; s += v * own[B * w + A]; n += v; }
      const v = n ? s / n : own[i]; g[Y * W + X] = (v * 0.6 + v * v * (3 - 2 * v) * 0.4) * HILL; continue;
    }
    let s = 0, n = 0;
    for (let b = y - 2; b <= y + 2; b++) for (let a = x - 2; a <= x + 2; a++) {
      if (a < 0 || b < 0 || a >= w || b >= h) continue; const j = b * w + a; if (tiles[j] === T_CLIFF) continue;
      const v = Math.exp(-((a + 0.5 - px) ** 2 + (b + 0.5 - py) ** 2) * 1.4); s += v * own[j]; n += v;
    }
    let v = clamp(((n ? s / n : own[i]) - 0.2) / 0.6, 0, 1); v = v * v * (3 - 2 * v); // (a cliff: steep in the middle, and round at the corners)
    g[Y * W + X] = v * HILL;
  }
}

/** Trodden paths from place to place: they show the way, and are the first thing one sees of a map. */
function layTrails(map, places) {
  map.trails = [];
  const seen = new Set();
  for (const [a, b] of places) {
    const p = map.findPath(a.x, a.y, { x: b.x, y: b.y }, 12), k = [a.x, a.y, b.x, b.y].map(Math.round).join();
    if (!p.length || seen.has(k)) continue;
    seen.add(k);
    // nobody walks in a straight line
    const t = [{ x: a.x, y: a.y }]; let run = map.trails.length * 2;
    for (const q of p) {
      const s = t[t.length - 1], d = dist(s.x, s.y, q.x, q.y), m = Math.max(1, Math.round(d / 85)), nx = -(q.y - s.y) / (d || 1), ny = (q.x - s.x) / (d || 1);
      for (let i = 1; i < m; i++) { run += 0.9; let o = Math.sin(run) * 24 + Math.sin(run * 0.37 + 2) * 16; const x = s.x + ((q.x - s.x) * i) / m, y = s.y + ((q.y - s.y) * i) / m; while (Math.abs(o) > 2 && !map.dry(Math.floor((x + nx * o * 1.5) / TILE), Math.floor((y + ny * o * 1.5) / TILE))) o *= 0.5; t.push({ x: x + nx * o, y: y + ny * o }); }
      t.push(q);
    }
    map.trails.push(t);
  }
}

/** A small picture of a map, for choosing one. */
const layoutPics = {};
function layoutPic(key) {
  if (layoutPics[key]) return layoutPics[key];
  const o = skirmishConfig({ faction: 'stjerne', enemy: 'summ', difficulty: 'lett', theme: key, seed: 4 }).map, { map, crystals } = generateMap(o), th = map.theme, k = 4;
  const cv = document.createElement('canvas'); cv.width = map.w * k; cv.height = map.h * k; const c = cv.getContext('2d');
  c.fillStyle = th.ground[0]; c.fillRect(0, 0, cv.width, cv.height);
  c.strokeStyle = th.trail; c.lineWidth = 5; c.lineJoin = c.lineCap = 'round'; c.beginPath(); for (const t of map.trails) t.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x / TILE * k, p.y / TILE * k)); c.stroke();
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const i = y * map.w + x, t = map.tiles[i], high = map.high && map.high[i];
    if (t === T_GROUND) { if (high) { c.fillStyle = 'rgba(255,255,240,0.42)'; c.fillRect(x * k, y * k, k, k); } continue; }
    c.fillStyle = t === T_WATER ? th.water : t === T_SHOAL ? th.waterLight : t === T_VOID ? '#2a2440' : t === T_CLIFF ? '#8a5f48' : key === 'sky' ? th.obstacleDark : th.obstacleFill;
    c.fillRect(x * k, y * k, k, k);
  }
  const dot = (x, y, r, col) => { c.beginPath(); c.arc(x * k, y * k, r, 0, TAU); c.fillStyle = col; c.fill(); c.lineWidth = 2; c.strokeStyle = OUTLINE; c.stroke(); };
  c.fillStyle = '#b06bff'; for (const p of crystals) c.fillRect(p.tx * k, p.ty * k, k, k);
  for (const p of o.springs) dot(p.tx + 0.5, p.ty + 0.5, 6, '#ffffff');
  o.bases.forEach((b, i) => dot(b.tx + 2, b.ty + 2, 10, i ? '#ff4fa0' : '#ff9a1f'));
  return (layoutPics[key] = cv.toDataURL());
}

/** The first time somebody of yours stands on a hill, or wades: say what that means. */
function landTips(g) {
  if (g.player < 0 || !g.map.layout) return;
  const seen = safeStorageGet('starlite.land', {}), who = g.teams[g.player].f.leader; let t = 0;
  const b0 = g.buildings.find((b) => b.team === g.player), home = !!b0 && g.map.isHigh(b0.x, b0.y); // (who lives on a hill knows)
  g.landTick = (dt) => {
    if ((t += dt) < 0.7) return; t = 0; if (g.time < 12 || (seen.high && seen.shoal) || g.time - (g.landSaid || -99) < 8) return;
    const say = (k, text) => { seen[k] = 1; g.landSaid = g.time; safeStorageSet('starlite.land', seen); g.say(who, text); };
    for (const u of g.units) {
      if (u.team !== g.player || u.air || u.dead) continue;
      if (!seen.high && !home && g.map.isHigh(u.x, u.y)) return say('high', TR('Nå står vi høyt! Skudd nedenfra gjør mindre skade her oppe.'));
      if (!seen.shoal && g.map.tiles[Math.floor(u.y / TILE) * g.map.w + Math.floor(u.x / TILE)] === T_SHOAL) return say('shoal', TR('Vi kan vasse her, men malingen skylles bort.'));
    }
  };
}
