'use strict';
// The paint layer: who owns which piece of ground. This is the heart of the game (see PAINT in data.js):
// fighters are stronger on their own colour and weaker on the enemy's, and buildings need painted ground.
//
// There are two ways to paint. Feet and ordinary shots only colour bare ground (over = false): they slip in under
// paint that is already there. Painters, splashes, buildings and every "Poff!" paint over the enemy (over = true).

const PAINT_CELL = 16;
const PAINT_SCALE = 0.5; // the paint canvas is drawn at half resolution

class PaintLayer {
  constructor(map) {
    this.map = map;
    this.gw = Math.ceil(map.pxW / PAINT_CELL);
    this.gh = Math.ceil(map.pxH / PAINT_CELL);
    this.grid = new Int8Array(this.gw * this.gh).fill(-1);
    this.open = new Uint8Array(this.gw * this.gh);
    this.counts = {};
    this.total = 0;
    for (let y = 0; y < this.gh; y++) for (let x = 0; x < this.gw; x++) {
      if (map.terrainOpen(Math.floor((x * PAINT_CELL) / TILE), Math.floor((y * PAINT_CELL) / TILE))) { this.total++; this.open[y * this.gw + x] = 1; }
    }
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.ceil(map.pxW * PAINT_SCALE);
    this.canvas.height = Math.ceil(map.pxH * PAINT_SCALE);
    this.ctx = this.canvas.getContext('2d');
    this.rng = makeRng(4242);
    this.dirty = true;
  }

  teamAt(x, y) {
    const gx = Math.floor(x / PAINT_CELL), gy = Math.floor(y / PAINT_CELL);
    if (gx < 0 || gy < 0 || gx >= this.gw || gy >= this.gh) return -1;
    return this.grid[gy * this.gw + gx];
  }

  coverage(team) { return this.total ? (this.counts[team] || 0) / this.total : 0; }

  // Whose ground is this for a team? side = bit mask of the team and its allies.
  // 1 = ours, -1 = the enemy's, 0 = bare or mixed. Looks at 3 x 3 cells, so one drop does not flip it.
  ground(x, y, side) {
    const gx = Math.floor(x / PAINT_CELL), gy = Math.floor(y / PAINT_CELL);
    let own = 0, foe = 0;
    for (let j = gy - 1; j <= gy + 1; j++) {
      if (j < 0 || j >= this.gh) continue;
      for (let i = gx - 1; i <= gx + 1; i++) {
        if (i < 0 || i >= this.gw) continue;
        const t = this.grid[j * this.gw + i];
        if (t >= 0) { if ((side >> t) & 1) own++; else foe++; }
      }
    }
    return own >= 4 && own > foe ? 1 : foe >= 4 && foe > own ? -1 : 0;
  }

  // Calls fn(index, cx, cy) for every open cell with its centre inside the circle.
  cellsIn(x, y, r, fn) {
    const c = PAINT_CELL, r2 = r * r;
    const gx0 = Math.max(0, Math.floor((x - r) / c)), gx1 = Math.min(this.gw - 1, Math.floor((x + r) / c));
    const gy0 = Math.max(0, Math.floor((y - r) / c)), gy1 = Math.min(this.gh - 1, Math.floor((y + r) / c));
    for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
      const cx = gx * c + c / 2, cy = gy * c + c / 2;
      if ((cx - x) * (cx - x) + (cy - y) * (cy - y) > r2) continue;
      const i = gy * this.gw + gx;
      if (this.open[i]) fn(i, cx, cy);
    }
  }

  // Part of the open ground in a circle that a side owns (0..1), and the part the others own.
  share(x, y, r, side) {
    let n = 0, own = 0, foe = 0;
    this.cellsIn(x, y, r, (i) => { n++; const t = this.grid[i]; if (t >= 0) { if ((side >> t) & 1) own++; else foe++; } });
    return n ? { own: own / n, foe: foe / n } : { own: 0, foe: 0 };
  }

  // The same for a square of tiles (a building's footprint).
  shareRect(tx, ty, size, side) {
    const k = TILE / PAINT_CELL;
    let n = 0, own = 0, foe = 0;
    for (let gy = ty * k; gy < (ty + size) * k; gy++) for (let gx = tx * k; gx < (tx + size) * k; gx++) {
      if (gx < 0 || gy < 0 || gx >= this.gw || gy >= this.gh) continue;
      n++;
      const t = this.grid[gy * this.gw + gx];
      if (t >= 0) { if ((side >> t) & 1) own++; else foe++; }
    }
    return n ? { own: own / n, foe: foe / n } : { own: 0, foe: 0 };
  }

  claim(x, y, r, team, over) {
    this.cellsIn(x, y, r, (i) => {
      const old = this.grid[i];
      if (old === team || (old >= 0 && !over && team >= 0)) return;
      if (old >= 0) this.counts[old]--;
      this.grid[i] = team;
      if (team >= 0) this.counts[team] = (this.counts[team] || 0) + 1;
    });
  }

  // over = paint over other colours too; otherwise only bare ground takes the paint.
  splat(x, y, r, team, color, over = true) {
    const ctx = this.ctx, s = PAINT_SCALE, rng = this.rng;
    ctx.globalCompositeOperation = over ? 'source-over' : 'destination-over';
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x * s, y * s, r * s, 0, TAU);
    // A few blobby lumps and droplets give the classic paint-splat look.
    const lumps = 4 + Math.floor(rng() * 4);
    for (let i = 0; i < lumps; i++) {
      const a = rng() * TAU, d = r * (0.6 + rng() * 0.5), lr = r * (0.25 + rng() * 0.3);
      const lx = (x + Math.cos(a) * d) * s, ly = (y + Math.sin(a) * d) * s;
      ctx.moveTo(lx + lr * s, ly);
      ctx.arc(lx, ly, lr * s, 0, TAU);
    }
    const drops = r < 9 ? 1 : 2 + Math.floor(rng() * 4);
    for (let i = 0; i < drops; i++) {
      const a = rng() * TAU, d = r * (1.2 + rng() * 0.8), dr = Math.max(1.5, r * (0.08 + rng() * 0.12));
      const lx = (x + Math.cos(a) * d) * s, ly = (y + Math.sin(a) * d) * s;
      ctx.moveTo(lx + dr * s, ly);
      ctx.arc(lx, ly, dr * s, 0, TAU);
    }
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    this.claim(x, y, r, team, over);
    this.dirty = true;
  }

  // Rain and the vacuum take the paint away again.
  wash(x, y, r) {
    const ctx = this.ctx, s = PAINT_SCALE;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(x * s, y * s, r * s, 0, TAU);
    for (let i = 0; i < 4; i++) {
      const a = this.rng() * TAU, lx = (x + Math.cos(a) * r * 0.8) * s, ly = (y + Math.sin(a) * r * 0.8) * s, lr = r * 0.4 * s;
      ctx.moveTo(lx + lr, ly);
      ctx.arc(lx, ly, lr, 0, TAU);
    }
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    this.claim(x, y, r, -1, true);
    this.dirty = true;
  }

  // Fill a whole circle at once (the ground round a building that already stands when a game starts).
  fill(x, y, r, team, color, over = true) {
    this.splat(x, y, r * 0.86, team, color, over);
    const n = Math.max(6, Math.round(r / 12));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + this.rng() * 0.3, d = r * (0.72 + this.rng() * 0.12);
      this.splat(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.2 + 6, team, color, over);
    }
  }
}
