'use strict';
// Core simulation: teams, units, buildings, crystals, projectiles, objectives.
// Rendering and input live elsewhere; this file has no DOM access except the
// off-screen paint canvas.

let NEXT_ID = 1;

class Game {
  // cfg = {
  //   map: {w, h, seed, theme, bases:[{tx,ty}], fields:[{tx,ty}]},
  //   teams: [{faction, color, name, isPlayer, ai (difficulty key) | null, allies:[ids],
  //            gloom, start:{tx,ty} | null, workers, crystals, noDefeat}],
  //   objectives: [...], protect: buildingType, onStart(game), script(game, dt), speed,
  //   race: true (the first full tank wins, js/race.js),
  //   springs: [{tx,ty,r}] colour springs, peace: true (nobody fights, only paint counts), help: true (the player's units take less)
  // }
  constructor(cfg) {
    this.cfg = cfg;
    this.time = 0;
    this.speed = cfg.speed || 1;
    this.units = [];
    this.buildings = [];
    this.resources = [];
    this.projectiles = [];
    this.effects = [];
    this.dying = [];
    this.springs = [];
    this.zones = [];    // where tricks land, and what they leave lying (js/tricks.js)
    this.clouds = [];   // rain clouds that wash the paint away
    this.selection = [];
    this.peace = !!cfg.peace;
    this.over = false;
    this.result = null; // 'win' | 'lose' | {winner}
    this.onMessage = null;
    this.onSay = null;
    this.onEnd = null;
    this.onObjective = null;
    this.sound = null; // (name, x, y) => void
    this.view = null;  // {x, y, w, h} camera rect, set by the renderer, used for sound culling
    this.lastAlert = -99;
    this.checkT = 0;
    this.stats = { made: 0 };

    const gen = generateMap(cfg.map);
    this.map = gen.map;
    this.paint = new PaintLayer(this.map);

    this.teams = cfg.teams.map((t, i) => ({
      id: i,
      faction: t.faction,
      f: FACTIONS[t.faction],
      name: t.name || FACTIONS[t.faction].name,
      colorKey: t.color,
      color: COLORS[t.color],
      crystals: t.crystals != null ? t.crystals : 100,
      alive: true,
      allies: (t.allies || []).slice(),
      isPlayer: !!t.isPlayer,
      gloom: !!t.gloom,
      noDefeat: !!t.noDefeat,
      gathered: 0, lost: 0, fallen: 0, killed: 0, made: 0,
      incomeMult: 1,
      up: { dmg: 0, armor: 0 },
      side: 1 << i,     // bit mask of this team and its allies
      ai: null,
      aiKey: t.ai || null,
    }));
    for (const t of this.teams) for (const a of t.allies) {
      if (this.teams[a] && !this.teams[a].allies.includes(t.id)) this.teams[a].allies.push(t.id);
    }
    for (const t of this.teams) for (const a of t.allies) t.side |= 1 << a;
    this.player = this.teams.findIndex((t) => t.isPlayer);

    for (const p of cfg.map.springs || []) this.spawnSpring(p.tx, p.ty, p.r);
    for (const c of gen.crystals) this.spawnResource(c.tx, c.ty, CRYSTAL_AMOUNT);
    cfg.teams.forEach((t, i) => {
      if (!t.start) return;
      const b = this.spawnBuilding(i, FACTIONS[t.faction].base, t.start.tx, t.start.ty, true);
      const n = t.workers != null ? t.workers : 4;
      for (let k = 0; k < n; k++) {
        const u = this.spawnFrom(b, FACTIONS[t.faction].worker, true);
        if (u) this.gatherNearest(u);
      }
    });
    for (const t of this.teams) {
      if (t.aiKey) t.ai = new AI(this, t.id, t.aiKey, cfg.aiOpts && cfg.aiOpts[t.id]);
    }
    this.mission = cfg.mission ?? null; // its number, for the goal stars (js/stars.js)
    this.objectives = (cfg.objectives || [{ type: 'destroyAll' }]).map((o) => Object.assign({ done: false }, o));
    this.race = null; if (cfg.race) this.startRace(); // the spring race (js/race.js)
    if (cfg.onStart) cfg.onStart(this);
  }

  // ---------- helpers ----------
  isEnemy(a, b) { return a !== b && !this.teams[a].allies.includes(b); }
  teamUnits(team) { return this.units.filter((u) => u.team === team && !u.dead); }
  teamBuildings(team) { return this.buildings.filter((b) => b.team === team && !b.dead); }
  unitCount(team) {
    let n = 0;
    for (const u of this.units) if (u.team === team && !u.dead) n++;
    for (const b of this.buildings) if (b.team === team && !b.dead) n += b.queue.filter((q) => !q.startsWith('up:')).length;
    return n;
  }
  hasBuilt(team, type) { return this.buildings.some((b) => b.team === team && b.type === type && b.built >= 1 && !b.dead); }
  // Name of the building still needed before def can be made, or null.
  missingReq(team, def) {
    if (!def.requires || this.hasBuilt(team, def.requires)) return null;
    return BUILDINGS[def.requires].name;
  }
  /** A shot from below at somebody who stands on high ground does less. */
  uphill(src, t) { return !this.map.hgt || src.air || t.air || src.def.attack === 'melee' || !this.map.isHigh(t.x, t.y) || this.map.isHigh(src.x, src.y) ? 1 : HILL_SHOT; }
  dmgMult(team) { return 1 + UPGRADE_DMG * this.teams[team].up.dmg; }
  armorMult(team) { return 1 - UPGRADE_ARMOR * this.teams[team].up.armor; }
  // Free expansion spots (no building on them yet).
  freeExpansions() {
    return (this.map.expansions || []).filter((e) => this.map.areaFree(e.tx, e.ty, 4, 4));
  }
  canHit(def, e) { return e.kind === 'spring' || this.peace ? false : e.air ? !!def.hitsAir : def.hitsGround !== false; }

  // ---------- paint ----------
  // 1 = the unit stands on its own colour (or a friend's), -1 = on the enemy's, 0 = bare ground, or flying.
  groundOf(u) {
    if (u.air) return 0;
    if (this.time >= u.groundT) {
      u.groundT = this.time + 0.2;
      u.ground = this.paint.ground(u.x, u.y, this.teams[u.team].side);
    }
    return u.ground;
  }
  splat(x, y, r, team, over) { this.paint.splat(x, y, r, team, this.teams[team].color.main, over); }
  // How far out a building keeps the ground painted.
  paintRadius(b) { return b.def.isBase ? 7.6 * TILE : b.size * TILE * 0.5 + 60; }
  // A finished building paints the ground round itself, a dab at a time. One that is being hit has other worries.
  soak(b, dt) {
    b.soakT -= dt;
    b.soakR = Math.min(1, b.soakR + dt / 14);
    if (b.soakT > 0 || this.time - b.lastHit < 3) return;
    b.soakT = 0.35;
    const side = this.teams[b.team].side, R = this.paintRadius(b) * b.soakR;
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * R;
      const x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d;
      const t = this.paint.teamAt(x, y);
      if ((t >= 0 && (side >> t) & 1) || !this.map.terrainOpen(Math.floor(x / TILE), Math.floor(y / TILE))) continue;
      this.splat(x, y, 20, b.team, true);
      return;
    }
  }

  // ---------- colour springs ----------
  spawnSpring(tx, ty, r = SPRING.r) {
    const p = { id: NEXT_ID++, kind: 'spring', tx, ty, x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE, r, radius: 16, rect: [tx, ty, tx, ty],
      owner: -1, share: 0, lead: -1, checkT: Math.random() * 0.3, payT: 0, dead: false };
    this.map.occupy(tx, ty, 1, 1, 1);
    this.springs.push(p);
    return p;
  }
  updateSpring(p, dt) {
    if (p.owner >= 0 && !p.quiet && !this.race) {
      const T = this.teams[p.owner];
      T.crystals += SPRING.income * dt * T.incomeMult;
      T.fromSprings = (T.fromSprings || 0) + SPRING.income * dt * T.incomeMult;
      p.payT += dt;
      if (p.payT > 4) {
        p.payT = 0;
        if (p.owner === this.player) this.effects.push({ type: 'text', text: '+' + Math.round(4 * SPRING.income), x: p.x, y: p.y, z: 44, t: 0, life: 0.9, color: '#1aa7c9' });
      }
    }
    p.checkT -= dt;
    if (p.checkT > 0) return;
    p.checkT = 0.25;
    // Who has painted most of the ground round it?
    const n = {};
    let total = 0;
    this.paint.cellsIn(p.x, p.y, p.r, (i) => { total++; const t = this.paint.grid[i]; if (t >= 0) n[t] = (n[t] || 0) + 1; });
    let best = -1, share = 0;
    for (const t of this.teams) {
      if (!n[t.id]) continue;
      let s = 0;
      for (const o of this.teams) if ((t.side >> o.id) & 1) s += n[o.id] || 0;
      if (best < 0 || s / total > share + 1e-6 || (Math.abs(s / total - share) < 1e-6 && n[t.id] > n[best])) { best = t.id; share = s / total; }
    }
    p.share = share; p.lead = best;
    const held = p.owner >= 0 ? this.teams.reduce((s, o) => s + ((this.teams[p.owner].side >> o.id) & 1 ? n[o.id] || 0 : 0), 0) / total : 0;
    let now = p.owner;
    if (p.owner >= 0 && held < SPRING.keep) now = -1;
    if (best >= 0 && share >= SPRING.take && !(p.owner >= 0 && (this.teams[p.owner].side >> best) & 1)) now = best;
    if (now === p.owner) return;
    const was = p.owner, P = this.player;
    p.owner = now; p.payT = 0;
    if (now >= 0) {
      const col = this.teams[now].color;
      this.burst(p.x, p.y, col.main, 26, 30);
      this.burst(p.x, p.y, '#ffffff', 8, 30);
      this.effects.push({ type: 'wave', x: p.x, y: p.y, r: p.r, t: 0, life: 0.9, color: col.main });
      this.sfx('spring', p.x, p.y);
    }
    if (P >= 0 && !p.quiet) {
      if (now === P) this.msg(TR(this.race ? 'Fargekilden er din! Den fyller tanken.' : 'Fargekilden er din! Den gir deg krystaller.'), 'good');
      else if (was === P) this.msg(TR('Du mistet en fargekilde!'), 'alert');
    }
    if (this.cfg.onSpring) this.cfg.onSpring(this, p, now, was);
  }
  springsOf(team) { return this.springs.filter((p) => p.owner >= 0 && (this.teams[team].side >> p.owner) & 1).length; }

  // ---------- rain ----------
  // c = { x, y, r, vx, vy, until }: a cloud that drifts over the map; the rain under it washes all paint away.
  addCloud(c) { const o = Object.assign({ id: NEXT_ID++, washT: 0, t: 0, dead: false }, c); this.clouds.push(o); return o; }
  updateCloud(c, dt) {
    c.t += dt;
    c.x += c.vx * dt; c.y += c.vy * dt;
    const m = c.r + 260;
    if ((c.vx > 0 && c.x > this.map.pxW + m) || (c.vx < 0 && c.x < -m) || (c.vy > 0 && c.y > this.map.pxH + m) || (c.vy < 0 && c.y < -m)) c.dead = true;
    c.washT -= dt;
    if (c.washT > 0 || c.dry) return;
    c.washT = 0.12;
    const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * c.r;
    this.paint.wash(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, 26);
  }
  msg(text, kind = 'info') { if (this.onMessage) this.onMessage(text, kind); }
  sfx(name, x, y) {
    if (!this.sound) return;
    if (x != null && this.view) {
      const v = this.view, m = 80;
      if (x < v.x - m || y < v.y - m || x > v.x + v.w + m || y > v.y + v.h + m) return;
    }
    this.sound(name);
  }
  distToRect(x, y, rect) {
    const x0 = rect[0] * TILE, y0 = rect[1] * TILE, x1 = (rect[2] + 1) * TILE, y1 = (rect[3] + 1) * TILE;
    const dx = Math.max(x0 - x, 0, x - x1), dy = Math.max(y0 - y, 0, y - y1);
    return Math.sqrt(dx * dx + dy * dy);
  }
  // Distance from a unit's edge to the edge of e.
  edgeDist(u, e) {
    if (e.kind === 'building' || e.kind === 'resource') return this.distToRect(u.x, u.y, e.rect) - u.radius;
    return dist(u.x, u.y, e.x, e.y) - u.radius - e.radius;
  }

  // ---------- spawning ----------
  spawnUnit(team, type, x, y) {
    const d = UNITS[type];
    const u = {
      id: NEXT_ID++, kind: 'unit', type, def: d, team, x, y,
      hp: d.hp, maxHp: d.hp, shield: d.shield || 0, maxShield: d.shield || 0,
      radius: d.radius, air: !!d.air, state: 'idle', path: null, pathI: 0,
      target: null, cooldown: 0, carry: 0, res: null, facing: 1, anim: Math.random() * 10,
      lastHit: -99, hitFlash: 0, attackAnim: 0, nextScan: 0, amGoal: null, anchor: null,
      stuckT: 0, stuckN: 0, lastX: x, lastY: y, repathAt: 0, mineT: 0, born: this.time,
      moving: false, paintDist: 0, dead: false, orders: [], hold: false, site: null,
      ground: 0, groundT: 0, job: null,
      trick: TRICK.start, dash: null, flee: null, stunT: 0, slowT: 0, bubble: 0, trickAt: null,
    };
    this.units.push(u);
    return u;
  }

  spawnBuilding(team, type, tx, ty, built) {
    const d = BUILDINGS[type], s = d.size;
    const b = {
      id: NEXT_ID++, kind: 'building', type, def: d, team, tx, ty, size: s,
      x: (tx + s / 2) * TILE, y: (ty + s / 2) * TILE, radius: s * TILE * 0.5,
      hp: built ? d.hp : d.hp * 0.1, maxHp: d.hp,
      shield: built ? d.shield || 0 : 0, maxShield: d.shield || 0,
      built: built ? 1 : 0, queue: [], prog: 0, rally: null, cooldown: 0, target: null,
      nextScan: 0, lastHit: -99, hitFlash: 0, aim: 0, rect: [tx, ty, tx + s - 1, ty + s - 1],
      dead: false, born: this.time, started: !!built, builder: null, reassignAt: 0,
      soakT: 0, soakR: built ? 1 : 0.3,
    };
    this.map.occupy(tx, ty, s, s, 1);
    this.buildings.push(b);
    if (built) this.paint.fill(b.x, b.y, this.paintRadius(b), team, this.teams[team].color.main, false);
    // Shove units that stand where the building appears.
    for (const u of this.units) {
      if (u.air || u.dead) continue;
      const utx = Math.floor(u.x / TILE), uty = Math.floor(u.y / TILE);
      if (utx >= tx && uty >= ty && utx < tx + s && uty < ty + s) {
        const nw = this.map.nearestWalkable(utx, uty, 8);
        if (nw) { u.x = nw[0] * TILE + TILE / 2; u.y = nw[1] * TILE + TILE / 2; u.path = null; }
      }
    }
    return b;
  }

  // Place a ready building on the nearest free spot (used by mission scripts).
  spawnBuildingNear(team, type, tx, ty, built = true) {
    const s = BUILDINGS[type].size, map = this.map;
    for (let r = 0; r <= 10; r++) {
      for (let y = ty - r; y <= ty + r; y++) for (let x = tx - r; x <= tx + r; x++) {
        if (Math.max(Math.abs(x - tx), Math.abs(y - ty)) !== r) continue;
        let ok = true;
        for (let yy = y - 1; yy <= y + s && ok; yy++) for (let xx = x - 1; xx <= x + s; xx++) {
          if (!map.inBounds(xx, yy)) { if (xx >= x && xx < x + s && yy >= y && yy < y + s) { ok = false; break; } continue; }
          if (!map.walkable(xx, yy)) { ok = false; break; }
        }
        if (ok) return this.spawnBuilding(team, type, x, y, built);
      }
    }
    return null;
  }

  spawnResource(tx, ty, amount) {
    const r = {
      id: NEXT_ID++, kind: 'resource', tx, ty, x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE,
      radius: 14, amount, max: amount, rect: [tx, ty, tx, ty], dead: false, variant: (tx * 7 + ty * 13) % 3,
    };
    this.map.occupy(tx, ty, 1, 1, 1);
    this.resources.push(r);
    return r;
  }

  // Spawn a unit next to a building, on the side facing the rally point.
  spawnFrom(b, type, silent) {
    const d = UNITS[type];
    const goal = b.rally || { x: this.map.pxW / 2, y: this.map.pxH / 2 };
    let best = null, bd = Infinity;
    for (let ring = 1; ring <= 3 && !best; ring++) {
      for (let y = b.ty - ring; y < b.ty + b.size + ring; y++) {
        for (let x = b.tx - ring; x < b.tx + b.size + ring; x++) {
          const onRing = x === b.tx - ring || y === b.ty - ring || x === b.tx + b.size + ring - 1 || y === b.ty + b.size + ring - 1;
          if (!onRing || !this.map.walkable(x, y)) continue;
          const dd = dist2((x + 0.5) * TILE, (y + 0.5) * TILE, goal.x, goal.y);
          if (dd < bd) { bd = dd; best = [x, y]; }
        }
      }
    }
    let x, y;
    if (best) { x = (best[0] + 0.5) * TILE + (Math.random() - 0.5) * 8; y = (best[1] + 0.5) * TILE + (Math.random() - 0.5) * 8; }
    else if (d.air) { x = b.x; y = b.y + b.radius; }
    else return null;
    if (d.air && best == null) { x = b.x; y = b.y; }
    const u = this.spawnUnit(b.team, type, x, y);
    this.teams[b.team].made++;
    if (!silent) {
      this.burst(x, y, this.teams[b.team].color.light, 8);
      if (b.team === this.player) this.sfx('spawn', x, y);
    }
    if (b.rally) {
      if (b.rally.res && d.worker) this.cmdGather([u], b.rally.res);
      else this.cmdMove([u], b.rally.x, b.rally.y, !d.worker);
    } else if (d.worker && !silent) this.gatherNearest(u);
    return u;
  }

  // ---------- commands ----------
  formation(n, x, y, air) {
    const slots = [];
    const side = Math.ceil(Math.sqrt(n));
    const sp = 30;
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / side), col = i % side;
      let sx = x + (col - (side - 1) / 2) * sp, sy = y + (row - (Math.ceil(n / side) - 1) / 2) * sp;
      sx = clamp(sx, 10, this.map.pxW - 10); sy = clamp(sy, 10, this.map.pxH - 10);
      if (!air && !this.map.walkablePx(sx, sy)) {
        const nw = this.map.nearestWalkable(Math.floor(sx / TILE), Math.floor(sy / TILE), 6);
        if (nw) { sx = (nw[0] + 0.5) * TILE; sy = (nw[1] + 0.5) * TILE; }
      }
      slots.push({ x: sx, y: sy });
    }
    return slots;
  }

  // queue = add to the end of each unit's order list (Shift in StarCraft mode).
  cmdMove(units, x, y, attackMove, queue) {
    units = units.filter((u) => !u.dead);
    if (!units.length) return;
    const groups = [units.filter((u) => !u.air), units.filter((u) => u.air)];
    for (const g of groups) {
      if (!g.length) continue;
      const slots = this.formation(g.length, x, y, g[0].air);
      const left = g.slice().sort((a, b) => dist2(a.x, a.y, x, y) - dist2(b.x, b.y, x, y));
      for (const u of left) {
        let bi = 0, bd = Infinity;
        for (let i = 0; i < slots.length; i++) {
          const dd = dist2(u.x, u.y, slots[i].x, slots[i].y);
          if (dd < bd) { bd = dd; bi = i; }
        }
        const s = slots.splice(bi, 1)[0];
        const order = { kind: attackMove && u.def.dmg ? 'amove' : 'move', x: s.x, y: s.y };
        if (queue && this.busy(u)) { u.orders.push(order); continue; }
        u.orders = []; u.hold = false;
        this.runOrder(u, order);
      }
    }
  }

  busy(u) { return u.state !== 'idle' || u.orders.length > 0; }

  // "Mal her": go there and colour the ground, all round the circle. Painters paint over the enemy's colour;
  // everyone else can only colour bare ground.
  cmdPaint(units, x, y, queue, r = PAINT.order) {
    x = clamp(x, 10, this.map.pxW - 10); y = clamp(y, 10, this.map.pxH - 10);
    for (const u of units) {
      if (u.dead || !u.def.dmg) continue;
      const order = { kind: 'paint', x, y, r };
      if (queue && this.busy(u)) { u.orders.push(order); continue; }
      u.orders = []; u.hold = false;
      this.runOrder(u, order);
    }
  }

  runOrder(u, o) {
    u.res = null; u.anchor = null; u.site = null; u.resume = null; u.job = null;
    if (o.kind === 'paint') {
      u.target = null; u.amGoal = null; u.attackMove = false; u.path = null;
      u.job = { x: o.x, y: o.y, r: o.r, spot: null, miss: 0, t: 0 };
      u.state = 'paint';
      return;
    }
    if (o.kind === 'attack') {
      if (o.target.dead) { this.nextOrder(u); return; }
      u.target = o.target; u.state = 'attack'; u.amGoal = null; u.path = null;
      return;
    }
    u.target = null;
    const am = o.kind === 'amove';
    u.amGoal = am ? { x: o.x, y: o.y } : null;
    u.state = 'move';
    u.attackMove = am;
    u.goal = { x: o.x, y: o.y };
    this.setPath(u, u.goal);
  }

  // Current order finished: take the next queued one or stand still.
  nextOrder(u) {
    u.amGoal = null; u.attackMove = false; u.target = null; u.path = null;
    if (u.orders.length) this.runOrder(u, u.orders.shift());
    else u.state = 'idle';
  }

  cmdAttack(units, target, queue) {
    if (target.kind === 'spring') { this.cmdPaint(units, target.x, target.y, queue, target.r); return; }
    for (const u of units) {
      if (u.dead) continue;
      if (!u.def.dmg || !this.canHit(u.def, target)) { this.cmdMove([u], target.x, target.y, true, queue); continue; }
      const order = { kind: 'attack', target };
      if (queue && this.busy(u)) { u.orders.push(order); continue; }
      u.orders = []; u.hold = false;
      this.runOrder(u, order);
    }
  }

  cmdGather(units, res) {
    for (const u of units) {
      if (u.dead || !u.def.worker) continue;
      u.res = res; u.state = u.carry > 0 ? 'return' : 'gather'; u.path = null; u.target = null; u.mineT = 0;
      u.orders = []; u.site = null;
    }
  }

  cmdReturn(units) {
    for (const u of units) if (u.def.worker && u.carry > 0) { u.state = 'return'; u.path = null; }
  }

  cmdStop(units) {
    for (const u of units) {
      u.state = 'idle'; u.path = null; u.target = null; u.amGoal = null; u.anchor = null; u.res = null;
      u.orders = []; u.hold = false; u.site = null; u.job = null;
    }
  }

  // Hold position: shoot what comes in range, but never walk away.
  cmdHold(units) {
    this.cmdStop(units);
    for (const u of units) if (u.def.dmg) u.hold = true;
  }

  gatherNearest(u) {
    const r = this.pickResource(u.x, u.y, u.team);
    if (r) this.cmdGather([u], r); else u.state = 'idle';
  }

  pickResource(x, y, team) {
    // Prefer close crystals that few workers are already using.
    const use = new Map();
    for (const w of this.units) if (w.team === team && w.res && !w.dead) use.set(w.res.id, (use.get(w.res.id) || 0) + 1);
    let best = null, bs = Infinity;
    for (const r of this.resources) {
      if (r.dead) continue;
      const s = dist(x, y, r.x, r.y) + (use.get(r.id) || 0) * 45;
      if (s < bs) { bs = s; best = r; }
    }
    return best;
  }

  cmdTrain(b, type) {
    const t = this.teams[b.team], d = UNITS[type];
    if (b.dead || b.built < 1) return TR('Bygningen er ikke ferdig ennå.');
    if (!b.def.trains || !b.def.trains.includes(type)) return TR('Kan ikke lage det her.');
    if (b.queue.length >= 5) return TR('Køen er full.');
    const need = this.missingReq(b.team, d);
    if (need) return TR('Du må bygge {b} først.', { b: need });
    if (t.crystals < d.cost) return TR('Ikke nok krystaller!');
    // (the first painter always fits: without one, nobody could ever paint over the enemy's colour)
    const first = d.painter && !this.units.some((u) => u.team === b.team && !u.dead && u.def.painter) && !this.buildings.some((x) => x.team === b.team && !x.dead && x.queue.some((q) => UNITS[q] && UNITS[q].painter));
    if (this.unitCount(b.team) >= UNIT_CAP && !first) return TR('Du har for mange enheter!');
    t.crystals -= d.cost;
    b.queue.push(type);
    return null;
  }

  // Research level the team would get next for key, or null if maxed/in progress.
  researchState(team, key) {
    const lvl = this.teams[team].up[key];
    const busy = this.buildings.some((b) => b.team === team && !b.dead && b.queue.includes('up:' + key));
    return { level: lvl, busy, max: lvl >= UPGRADE_MAX };
  }

  cmdResearch(b, key) {
    const t = this.teams[b.team], up = UPGRADES[key];
    if (b.dead || b.built < 1 || !b.def.research || !b.def.research.includes(key)) return TR('Kan ikke forske på det her.');
    const st = this.researchState(b.team, key);
    if (st.max) return TR('Det er allerede helt ferdig forsket!');
    if (st.busy) return TR('Det forskes allerede på dette.');
    if (b.queue.length >= 5) return TR('Køen er full.');
    const cost = up.cost[st.level];
    if (t.crystals < cost) return TR('Ikke nok krystaller!');
    t.crystals -= cost;
    b.queue.push('up:' + key);
    return null;
  }

  itemTime(b, item) {
    if (item.startsWith('up:')) { const k = item.slice(3); return UPGRADES[k].time[this.teams[b.team].up[k]]; }
    return UNITS[item].time;
  }

  cancelTrain(b, idx) {
    if (idx < 0 || idx >= b.queue.length) return;
    const item = b.queue.splice(idx, 1)[0];
    const t = this.teams[b.team];
    if (item.startsWith('up:')) t.crystals += UPGRADES[item.slice(3)].cost[t.up[item.slice(3)]];
    else t.crystals += UNITS[item].cost;
    if (idx === 0) b.prog = 0;
  }

  canPlace(team, type, tx, ty) {
    const d = BUILDINGS[type], s = d.size;
    if (tx < 0 || ty < 0 || tx + s > this.map.w || ty + s > this.map.h) return TR('Utenfor kartet.');
    if (!this.map.areaFree(tx, ty, s, s)) return TR('Det er ikke plass her.');
    if (!this.map.areaFlat(tx, ty, s, s)) return TR('Bygninger må stå på flat, tørr bakke.');
    const cx = (tx + s / 2) * TILE, cy = (ty + s / 2) * TILE;
    const rect = [tx, ty, tx + s - 1, ty + s - 1];
    // Keep a gap to the crystals so workers can reach them.
    const gap = d.isBase ? 2.5 * TILE : 0.9 * TILE;
    if (this.resources.some((r) => !r.dead && this.distToRect(r.x, r.y, rect) < gap)) {
      return TR(d.isBase ? 'Basen må stå litt lenger unna krystallene.' : 'Ikke bygg helt inntil krystallene.');
    }
    if (this.springs.some((p) => this.distToRect(p.x, p.y, rect) < 1.6 * TILE)) return TR('Ikke bygg helt inntil fargekilden.');
    // Buildings need ground in your own colour. A new base may also go on bare ground by crystals: that is how you expand.
    const sh = this.paint.shareRect(tx, ty, s, 1 << team);
    if (sh.own < PAINT.build) {
      const nearCrystal = d.isBase && this.resources.some((r) => !r.dead && dist(r.x, r.y, cx, cy) <= EXPAND_RADIUS);
      const foe = this.paint.shareRect(tx, ty, s, this.teams[team].side).foe;
      if (foe > 0.25) return TR('Fiendens farge ligger her. Mal over den først.');
      if (!nearCrystal) return TR(d.isBase ? 'En ny base må stå ved krystaller, eller på din egen farge.' : 'Du kan bare bygge på din egen farge. Mal bakken først.');
    }
    for (const u of this.units) {
      if (u.dead || u.air || !this.isEnemy(team, u.team)) continue;
      if (u.x > tx * TILE && u.x < (tx + s) * TILE && u.y > ty * TILE && u.y < (ty + s) * TILE) return TR('Fienden står i veien.');
    }
    return null;
  }

  // Places a foundation; a worker walks there and starts the construction.
  // worker: the worker to send (optional, otherwise the nearest one goes).
  cmdBuild(team, type, tx, ty, worker) {
    const t = this.teams[team], d = BUILDINGS[type];
    if (!t.f.builds.includes(type)) return TR('Kan ikke bygge det.');
    const need = this.missingReq(team, d);
    if (need) return TR('Du må bygge {b} først.', { b: need });
    if (t.crystals < d.cost) return TR('Ikke nok krystaller!');
    const why = this.canPlace(team, type, tx, ty);
    if (why) return why;
    const cx = (tx + d.size / 2) * TILE, cy = (ty + d.size / 2) * TILE;
    const w = worker && !worker.dead && worker.def.worker ? worker : this.nearestWorker(team, cx, cy);
    if (!w) return TR('Du trenger en bygger!');
    t.crystals -= d.cost;
    const b = this.spawnBuilding(team, type, tx, ty, false);
    this.sendBuilder(w, b);
    if (team === this.player) this.sfx('build', b.x, b.y);
    return null;
  }

  nearestWorker(team, x, y) {
    let best = null, bd = Infinity;
    for (const u of this.units) {
      if (u.dead || u.team !== team || !u.def.worker) continue;
      // Prefer workers that are not already on their way to build something.
      const dd = dist(u.x, u.y, x, y) + (u.state === 'build' ? 2000 : 0) + (u.carry > 0 ? 60 : 0);
      if (dd < bd) { bd = dd; best = u; }
    }
    return best;
  }

  sendBuilder(w, b) {
    w.state = 'build'; w.waitT = 0; w.site = b; w.path = null; w.target = null; w.orders = []; w.res = null;
    b.builder = w;
  }

  doBuild(u, dt) {
    const b = u.site;
    if (!b || b.dead || b.started) { u.site = null; if (u.carry > 0) { u.state = 'return'; u.path = null; } else this.gatherNearest(u); return; }
    // Standing as close as one can get counts too: a builder reaches round a corner.
    const far = this.edgeDist(u, b);
    if (far <= 16 || (far <= 48 && u.waitT > 0.6)) {
      u.waitT = 0;
      b.started = true;
      this.burst(b.x, b.y, this.teams[b.team].color.light, 14);
      u.site = null;
      u.path = null;
      if (u.carry > 0) u.state = 'return'; else this.gatherNearest(u);
      return;
    }
    if (!u.path) this.setPath(u, { rect: b.rect });
    if (this.followPath(u, dt) && this.edgeDist(u, b) > 16) u.path = null;
    // No way there at all? Then the plan is dropped and the crystals come back.
    u.waitT = u.moving ? 0 : (u.waitT || 0) + dt;
    if (u.waitT > 4) {
      u.waitT = 0; b.dead = true;
      this.map.occupy(b.tx, b.ty, b.size, b.size, -1);
      this.teams[b.team].crystals += b.def.cost;
      if (b.team === this.player) this.msg(TR('Byggeren kommer ikke fram dit. Du får krystallene tilbake.'), 'alert');
    }
  }

  setRally(b, x, y, res) {
    b.rally = { x, y, res: res || null };
  }

  // ---------- update ----------
  update(dt) {
    if (this.over) { this.updateEffects(dt); if (this.flood) this.updateFlood(dt); return; }
    this.time += dt;
    for (const t of this.teams) if (t.ai && t.alive) t.ai.update(dt);
    for (const u of this.units) if (!u.dead) this.updateUnit(u, dt);
    for (const b of this.buildings) if (!b.dead) this.updateBuilding(b, dt);
    for (const p of this.springs) this.updateSpring(p, dt);
    this.updateZones(dt);
    for (const c of this.clouds) this.updateCloud(c, dt);
    if (this.clouds.some((c) => c.dead)) this.clouds = this.clouds.filter((c) => !c.dead);
    this.updateProjectiles(dt);
    this.separate(dt);
    this.updateEffects(dt);
    if (this.race) this.updateRace(dt);
    if (this.cfg.script) this.cfg.script(this, dt);
    // Remove the dead.
    if (this.units.some((u) => u.dead)) this.units = this.units.filter((u) => !u.dead);
    if (this.buildings.some((b) => b.dead)) this.buildings = this.buildings.filter((b) => !b.dead);
    if (this.resources.some((r) => r.dead)) this.resources = this.resources.filter((r) => !r.dead);
    if (this.selection.some((e) => e.dead)) this.selection = this.selection.filter((e) => !e.dead);
    this.checkT -= dt;
    if (this.checkT <= 0) { this.checkT = 0.25; this.checkEnd(); }
  }

  traitRegen(e, dt) {
    const f = this.teams[e.team].faction;
    const quiet = this.time - e.lastHit;
    const on = e.kind === 'unit' ? this.groundOf(e) : 0;
    // Everyone rests on their own colour. The Buzzers do not even have to wait for the fight to end.
    if (on > 0 && e.hp < e.maxHp && (quiet > PAINT.restAfter || f === 'summ')) {
      e.hp = Math.min(e.maxHp, e.hp + PAINT.rest * (quiet > PAINT.restAfter ? 1 : 0.5) * dt);
    }
    if (f === 'summ' && e.hp < e.maxHp && (e.kind === 'unit' ? true : e.built >= 1)) {
      e.hp = Math.min(e.maxHp, e.hp + (e.kind === 'unit' ? 1.5 : 4) * dt);
    }
    if (f === 'stjerne' && e.kind === 'building' && e.built >= 1 && quiet > 5 && e.hp < e.maxHp) {
      e.hp = Math.min(e.maxHp, e.hp + 6 * dt);
    }
    // Shields charge up again, but not on the enemy's colour; on your own they start sooner.
    if (e.maxShield > 0 && on >= 0 && quiet > (on > 0 ? 3 : 4) && e.shield < e.maxShield && (e.kind === 'unit' || e.built >= 1)) {
      e.shield = Math.min(e.maxShield, e.shield + (e.kind === 'unit' ? 12 : 16) * dt);
    }
  }

  updateUnit(u, dt) {
    const d = u.def;
    u.anim += dt;
    if (u.cooldown > 0) u.cooldown -= dt;
    if (u.hitFlash > 0) u.hitFlash -= dt;
    if (u.attackAnim > 0) u.attackAnim -= dt;
    this.traitRegen(u, dt);
    u.moving = false;
    const busy = this.trickTick(u, dt);

    if (!busy) switch (u.state) {
      case 'trick': this.goTrick(u, dt); break;
      case 'idle': {
        if (d.dmg && this.time >= u.nextScan) {
          u.nextScan = this.time + 0.3 + Math.random() * 0.1;
          let t = this.findTarget(u, u.hold ? d.range + u.radius : d.sight);
          if (t && !this.sneakHit(u, t)) t = null;
          if (t) { u.target = t; u.state = 'attack'; u.anchor = { x: u.x, y: u.y }; u.path = null; }
        }
        break;
      }
      case 'build': this.doBuild(u, dt); break;
      case 'move': {
        if (u.attackMove && this.time >= u.nextScan) {
          u.nextScan = this.time + 0.3 + Math.random() * 0.1;
          const t = this.findTarget(u, d.sight);
          if (t) { u.target = t; u.state = 'attack'; u.path = null; break; }
        }
        if (this.followPath(u, dt)) {
          if (u.goal && dist(u.x, u.y, u.goal.x, u.goal.y) > 40 && u.stuckN < 3 && !u.pathGaveUp) {
            this.setPath(u, u.goal); // path was cut short; try again
            u.pathGaveUp = true;
          } else {
            u.pathGaveUp = false;
            this.nextOrder(u);
          }
        }
        break;
      }
      case 'attack': this.doAttack(u, dt); break;
      case 'paint': this.doPaint(u, dt); break;
      case 'gather': this.doGather(u, dt); break;
      case 'return': this.doReturn(u, dt); break;
    }

    // Painters paint over everything they pass, also from the air. Everyone else colours only bare ground, in
    // narrow footprints (wider when they are told to paint).
    if (u.moving && (!u.air || d.painter)) {
      u.paintDist += this.speedOf(u) * dt;
      const w = d.painter || (u.state === 'paint' ? 12 : 6);
      if (u.paintDist > w * 0.8 + (d.painter ? 0 : 10)) {
        u.paintDist = 0;
        if (d.painter) this.splat(u.x, u.y, w, u.team, true);
        else this.splat(u.x + (Math.random() - 0.5) * 6, u.y + u.radius * 0.4, w, u.team, false);
      }
      u.stillT = 0;
    } else if (d.painter && !u.air) {
      // A painter that has stopped makes a puddle to stand in.
      u.stillT = (u.stillT || 0) + dt;
      if (u.stillT > 0.35) { u.stillT = -1.2; if (this.paint.ground(u.x, u.y, this.teams[u.team].side) <= 0) { this.splat(u.x, u.y, d.painter + 12, u.team, true); u.groundT = 0; } }
    }
    u.x = clamp(u.x, 4, this.map.pxW - 4);
    u.y = clamp(u.y, 4, this.map.pxH - 4);
  }

  setPath(u, goal) {
    if (u.air) {
      const p = goal.rect ? { x: (goal.rect[0] + goal.rect[2] + 1) * TILE / 2, y: (goal.rect[1] + goal.rect[3] + 1) * TILE / 2 } : goal;
      u.path = [{ x: p.x, y: p.y }];
    } else {
      u.path = this.map.findPath(u.x, u.y, goal, u.radius);
    }
    u.pathI = 0;
    u.stuckT = 0;
    u.lastX = u.x; u.lastY = u.y;
  }

  speedOf(u) {
    let s = u.pace && u.state === 'move' ? Math.min(u.pace, u.def.speed) : u.def.speed; // (pace: an army that keeps together)
    if (u.speedMult && u.state === 'move') s *= u.speedMult;
    const on = this.groundOf(u);
    if (on > 0) s *= PAINT.ownSpeed;
    else if (on < 0) s *= PAINT.foeSpeed;
    if (u.slowT > 0) s *= u.slowK;
    return s;
  }

  // Moves along u.path. Returns true when the path is finished.
  followPath(u, dt) {
    if (!u.path || u.pathI >= u.path.length) return true;
    const wp = u.path[u.pathI];
    const dx = wp.x - u.x, dy = wp.y - u.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    const step = this.speedOf(u) * dt;
    u.moving = true;
    if (Math.abs(dx) > 0.5) u.facing = dx < 0 ? -1 : 1;
    if (d <= Math.max(step, 3)) {
      if (u.air || this.map.walkablePx(wp.x, wp.y)) { u.x = wp.x; u.y = wp.y; }
      u.pathI++;
      return u.pathI >= u.path.length;
    }
    this.moveBy(u, (dx / d) * step, (dy / d) * step);
    // Stuck detection
    u.stuckT += dt;
    if (u.stuckT > 0.7) {
      const moved = dist(u.x, u.y, u.lastX, u.lastY);
      if (moved < this.speedOf(u) * 0.7 * 0.25) {
        u.stuckN++;
        if (u.stuckN > 4) { u.path = null; u.stuckN = 0; return true; }
        const end = u.path[u.path.length - 1];
        this.setPath(u, { x: end.x, y: end.y });
      } else u.stuckN = 0;
      u.stuckT = 0; u.lastX = u.x; u.lastY = u.y;
    }
    return false;
  }

  moveBy(u, mx, my) {
    if (u.air) { u.x += mx; u.y += my; return; }
    const map = this.map;
    const inBlocked = !map.walkablePx(u.x, u.y);
    const nx = u.x + mx, ny = u.y + my;
    if (inBlocked || map.walkablePx(nx, ny)) { u.x = nx; u.y = ny; }
    else if (map.walkablePx(nx, u.y)) u.x = nx;
    else if (map.walkablePx(u.x, ny)) u.y = ny;
  }

  // Colour a circle: walk to the nearest spot that still needs paint, until none is left.
  doPaint(u, dt) {
    const j = u.job;
    if (!j) { this.nextOrder(u); return; }
    // An enemy in the way comes first; then back to the brush.
    if (this.time >= u.nextScan) {
      u.nextScan = this.time + 0.4;
      let t = this.findTarget(u, u.def.range + 50);
      if (t && !this.sneakHit(u, t)) t = null;
      if (t && t.kind === 'unit') { u.target = t; u.state = 'attack'; u.anchor = { x: u.x, y: u.y }; u.path = null; return; }
    }
    j.t += dt;
    const need = (x, y) => {
      if (!this.map.walkablePx(x, y) && !u.air) return false;
      const t = this.paint.teamAt(x, y);
      return u.def.painter ? !(t >= 0 && (this.teams[u.team].side >> t) & 1) : t < 0;
    };
    if (!j.spot || (j.near && !need(j.spot.x, j.spot.y))) {
      let best = null, bd = Infinity;
      for (let k = 0; k < 14; k++) {
        const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * j.r;
        const x = j.x + Math.cos(a) * d, y = j.y + Math.sin(a) * d;
        if (x < 8 || y < 8 || x > this.map.pxW - 8 || y > this.map.pxH - 8 || !need(x, y)) continue;
        const dd = dist(u.x, u.y, x, y);
        // a little way off is best, so each stroke is a long one
        const s = Math.abs(dd - 50);
        if (s < bd) { bd = s; best = { x, y }; }
      }
      if (!best) {
        if (++j.miss > 5 || j.t > 60) { u.job = null; this.nextOrder(u); }
        return;
      }
      j.miss = 0;
      j.spot = best; j.near = dist(u.x, u.y, j.x, j.y) < j.r + 40;
      this.setPath(u, best);
    }
    if (j.t > 60) { u.job = null; this.nextOrder(u); return; }
    if (this.followPath(u, dt)) j.spot = null;
  }

  // Is this unit hidden? In sneaking missions nobody sees a unit that stands still on its own colour.
  isHidden(u) { return !!this.cfg.stealth && u.team === this.player && this.groundOf(u) > 0 && !u.moving && u.attackAnim <= 0 && this.time - (u.lastShot || -9) > 1.5; }

  // In a sneaking mission the player's people start no fights by themselves: they wait for an order, or for somebody to attack one of them.
  sneakHit(u, t) { return !this.cfg.stealth || u.team !== this.player || !!(t.state === 'attack' && t.target && t.target.team === u.team); }

  // Move towards a target entity (or stay if in range).
  approach(u, e, dt) {
    if (!u.path || this.time >= u.repathAt) {
      u.repathAt = this.time + (e.kind === 'unit' ? 0.6 : 2.0);
      if (e.kind === 'unit') this.setPath(u, { x: e.x, y: e.y });
      else this.setPath(u, { rect: e.rect });
    }
    if (this.followPath(u, dt)) u.path = null;
  }

  // How far a guard with short sight sees (the ring round it shows this).
  sightOf(u) { return Math.max((u.def.range || 0) + 12, u.def.sight * (u.sightMult || 1)); }

  findTarget(u, range) {
    let best = null, bs = Infinity;
    const d = u.def || u;
    if (this.peace || d.blind) return null;
    if (u.sightMult) range = this.sightOf(u);
    for (const e of this.units) {
      if (e.dead || !this.isEnemy(u.team, e.team) || !this.canHit(d, e)) continue;
      const dd = dist(u.x, u.y, e.x, e.y) - e.radius;
      if (dd > range || e.def.untouchable || (this.cfg.stealth && this.isHidden(e))) continue;
      const s = dd - (e.def.dmg ? 80 : 0);
      if (s < bs) { bs = s; best = e; }
    }
    if (best) return best;
    if (d.hitsGround === false) return null;
    for (const b of this.buildings) {
      if (b.dead || b.ward || !this.isEnemy(u.team, b.team)) continue; // (a warded one only when told to)
      const dd = this.distToRect(u.x, u.y, b.rect);
      if (dd > range) continue;
      const s = dd - (b.def.dmg ? 60 : 0);
      if (s < bs) { bs = s; best = b; }
    }
    return best;
  }

  doAttack(u, dt) {
    const d = u.def, t = u.target;
    const lost = t && !t.dead && u.team !== this.player && this.cfg.stealth && t.kind === 'unit' && this.isHidden(t);
    if (lost) this.effects.push({ type: 'text', text: '?', x: u.x, y: u.y, z: 60, t: 0, life: 1.1, color: '#7a5cff', big: true });
    if (!t || t.dead || lost || !this.canHit(d, t)) {
      u.target = null;
      // A building we were sent to, left for a fighter that came at us: back to it.
      if (u.resume) {
        const r = u.resume; u.resume = null;
        if (!r.dead && this.canHit(d, r)) { u.target = r; return; }
      }
      // Look for something else nearby before giving up.
      const nt = this.findTarget(u, u.job ? d.range + 50 : d.sight);
      if (nt && (u.amGoal || u.anchor)) { u.target = nt; return; }
      if (u.job) { u.anchor = null; u.path = null; u.job.spot = null; u.state = 'paint'; return; }
      if (u.amGoal) { u.state = 'move'; u.attackMove = true; u.goal = u.amGoal; this.setPath(u, u.amGoal); }
      else if (u.anchor && !u.hold && dist(u.x, u.y, u.anchor.x, u.anchor.y) > 40) {
        const a = u.anchor; u.anchor = null; u.state = 'move'; u.attackMove = false; u.goal = a; this.setPath(u, a);
      } else { u.anchor = null; this.nextOrder(u); }
      return;
    }
    // Sent at a building, units first deal with enemy fighters that come close (children send their army at the
    // building, as the tutorial says, and should not lose it to the guards while they shoot at a wall).
    if (t.kind === 'building' && !u.hold && this.time >= (u.nextGuardScan || 0)) {
      u.nextGuardScan = this.time + 0.4;
      const near = this.findTarget(u, d.range + 40);
      if (near && near.kind === 'unit' && near.def.dmg) { u.resume = t; u.target = near; return; }
    }
    const inRange = this.edgeDist(u, t) <= d.range;
    if (!inRange && u.hold) { u.target = null; u.state = 'idle'; u.path = null; return; }
    if (inRange) {
      u.path = null;
      if (Math.abs(t.x - u.x) > 1) u.facing = t.x < u.x ? -1 : 1;
      if (u.cooldown <= 0) this.fire(u, t);
      return;
    }
    // Do not chase forever when we only noticed the enemy by ourselves.
    if (u.anchor && dist(u.x, u.y, u.anchor.x, u.anchor.y) > 330) {
      const a = u.anchor; u.anchor = null; u.target = null;
      if (u.job) { u.state = 'paint'; u.job.spot = null; u.path = null; return; }
      u.state = 'move'; u.attackMove = false; u.goal = a; this.setPath(u, a);
      return;
    }
    // While attack-moving, switch to a closer enemy that is already in range.
    if (u.amGoal && this.time >= u.nextScan) {
      u.nextScan = this.time + 0.4;
      const nt = this.findTarget(u, d.range + 10);
      if (nt) { u.target = nt; return; }
    }
    this.approach(u, t, dt);
  }

  fire(src, t) {
    const d = src.def;
    src.cooldown = d.cd;
    src.attackAnim = 0.25;
    src.lastShot = this.time;
    const team = this.teams[src.team];
    const sx = src.x, sy = src.y, sz = this.muzzleH(src), tz = this.hitH(t);
    if (src.kind === 'building') src.aim = Math.atan2(t.y - sy, t.x - sx);
    // On the enemy's colour you slip and slide, and hit 20 % weaker.
    const dmg = d.dmg * (src.kind === 'unit' ? this.dmgMult(src.team) * (this.groundOf(src) < 0 ? PAINT.foeDmg : 1) : 1) * this.uphill(src, t);
    if (d.attack === 'melee') {
      this.damage(t, dmg, src);
      if (d.splash) {
        // Big melee units hit everything around their target.
        for (const e of this.units) {
          if (e === t || e.dead || e.air || !this.isEnemy(src.team, e.team)) continue;
          if (dist(t.x, t.y, e.x, e.y) - e.radius <= d.splash) this.damage(e, dmg * 0.5, src);
        }
        this.splat(t.x, t.y, d.splash * 0.7, src.team, true);
      }
      const hx = lerp(src.x, t.x, 0.6), hy = lerp(src.y, t.y, 0.6);
      this.splat(t.x + (Math.random() - 0.5) * 10, t.y + (Math.random() - 0.5) * 10, 7, src.team, false);
      this.burst(hx, hy, team.color.main, 3, tz);
      this.sfx('bonk', src.x, src.y);
    } else if (d.attack === 'beam') {
      this.damage(t, dmg, src);
      this.effects.push({ type: 'beam', x: sx, y: sy, z: sz, x2: t.x, y2: t.y, z2: tz, color: team.color.main, t: 0, life: 0.18 });
      if (Math.random() < 0.35) this.splat(t.x, t.y, 9, src.team, true);
      this.sfx('beam', src.x, src.y);
    } else {
      this.projectiles.push({
        x: sx, y: sy, z: sz, sx, sy, sz, target: t, tx: t.x, ty: t.y, tz, total: Math.max(1, dist(sx, sy, t.x, t.y)), team: src.team, src,
        dmg, splash: d.splash || 0, color: team.color.main, speed: d.projSpeed || 340,
        size: d.splash ? 7 : 4.5, hitsAir: d.hitsAir, hitsGround: d.hitsGround !== false, t: 0,
      });
      this.sfx(d.splash ? 'boom' : 'pew', src.x, src.y);
    }
  }

  updateProjectiles(dt) {
    for (const p of this.projectiles) {
      p.t += dt;
      if (p.target && !p.target.dead) { p.tx = p.target.x; p.ty = p.target.y; p.tz = this.hitH(p.target); }
      const dx = p.tx - p.x, dy = p.ty - p.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      const step = p.speed * dt;
      if (d <= step + 4) { p.done = true; this.impact(p); continue; }
      p.x += (dx / d) * step; p.y += (dy / d) * step;
      // Height: straight line from muzzle to target plus a little lob.
      const k = clamp(1 - (d - step) / Math.max(p.total, d), 0, 1);
      p.z = lerp(p.sz, p.tz, k) + Math.sin(k * Math.PI) * Math.min(40, p.total * 0.18);
    }
    this.projectiles = this.projectiles.filter((p) => !p.done);
  }

  impact(p) {
    const tgt = p.target;
    const gx = tgt && !tgt.dead ? tgt.x : p.tx, gy = tgt && !tgt.dead ? tgt.y : p.ty;
    if (p.splash) {
      const air = tgt ? !!tgt.air : false;
      for (const e of this.units) {
        if (e.dead || !this.isEnemy(p.team, e.team) || !!e.air !== air) continue;
        const dd = dist(gx, gy, e.x, e.y) - e.radius;
        if (dd <= p.splash) this.damage(e, e === tgt ? p.dmg : p.dmg * 0.5, p.src, p.team);
      }
      if (!air) for (const b of this.buildings) {
        if (b.dead || !this.isEnemy(p.team, b.team)) continue;
        if (this.distToRect(gx, gy, b.rect) <= p.splash * 0.5) this.damage(b, b === tgt ? p.dmg : p.dmg * 0.5, p.src, p.team);
      }
      this.splat(gx, gy, p.splash * 0.8, p.team, true);
      this.burst(p.tx, p.ty, p.color, 10, p.tz);
    } else {
      if (tgt && !tgt.dead) this.damage(tgt, p.dmg, p.src, p.team);
      const ox = tgt && tgt.kind === 'building' ? (Math.random() - 0.5) * tgt.radius : (Math.random() - 0.5) * 12;
      const oy = tgt && tgt.kind === 'building' ? (Math.random() - 0.5) * tgt.radius : (Math.random() - 0.5) * 12;
      this.splat(gx + ox, gy + oy, 10 + Math.random() * 5, p.team, false);
      this.burst(p.tx, p.ty, p.color, 4, p.tz);
    }
    this.sfx('splat', p.tx, p.ty);
  }

  damage(t, amt, src, srcTeam) {
    if (t.dead || t.def.untouchable) return;
    // A warded building (a grey bubble round it) cannot be painted over yet.
    if (t.ward) {
      t.hitFlash = 0.12;
      if (this.time - (t.wardT || -9) > 0.25) { t.wardT = this.time; this.effects.push({ type: 'wave', x: t.x, y: t.y, r: t.size * TILE * 0.7, t: 0, life: 0.4, color: '#ffffff' }); this.sfx('boing', t.x, t.y); }
      if (src && src.team === this.player && this.time - (this.wardMsg || -99) > 7) { this.wardMsg = this.time; this.msg(t.ward, 'alert'); }
      return;
    }
    t.lastHit = this.time;
    if (t.kind === 'unit') {
      amt *= this.armorMult(t.team);
      if (this.groundOf(t) > 0) amt *= PAINT.ownTaken; // the paint you stand on softens the splash
      if (this.cfg.help && t.team === this.player) amt *= 0.7;
    }
    if (t.dash) amt *= 0.4; // hard to hit in full speed
    if (t.bubble > 0) { const a = Math.min(t.bubble, amt); t.bubble -= a; amt -= a; if (t.bubble <= 0) { this.burst(t.x, t.y, '#ffffff', 5, this.hitH(t)); this.sfx('pop', t.x, t.y); } }
    if (t.shield > 0) { const a = Math.min(t.shield, amt); t.shield -= a; amt -= a; }
    t.hp -= amt;
    t.hitFlash = 0.12;
    const team = src ? src.team : srcTeam;
    if (t.team === this.player && this.time - this.lastAlert > 12) {
      this.lastAlert = this.time;
      this.msg(TR(t.kind === 'building' ? 'Basen din blir angrepet!' : 'Enhetene dine blir angrepet!'), 'alert');
      this.effects.push({ type: 'ping', x: t.x, y: t.y, t: 0, life: 3 });
      this.sfx('alert');
    }
    if (t.hp <= 0) { this.kill(t, team); return; }
    // Fight back if we were just standing around.
    if (t.kind === 'unit' && src && !src.dead && t.def.dmg && t.state === 'idle' && this.canHit(t.def, src) && (!t.hold || this.edgeDist(t, src) <= t.def.range)) {
      t.target = src; t.state = 'attack'; t.anchor = { x: t.x, y: t.y };
    }
    if (t.kind === 'unit' && t.team !== this.player && t.def.worker && src && t.team >= 0 && this.teams[t.team].ai) {
      this.teams[t.team].ai.underAttack(src);
    }
  }

  kill(e, byTeam) {
    if (e.dead) return;
    e.dead = true;
    e.hp = 0;
    const killer = byTeam != null && byTeam >= 0 ? this.teams[byTeam] : null;
    const col = killer ? killer.color.main : this.teams[e.team].color.main;
    if (killer) killer.killed++;
    this.teams[e.team].lost++;
    if (e.kind === 'unit') {
      if (!e.def.worker) this.teams[e.team].fallen++;
      this.dying.push({ e, t: 0 });
      this.splat(e.x, e.y, 26, killer ? killer.id : e.team, true);
      this.burst(e.x, e.y, col, 14, this.hitH(e));
      this.effects.push({ type: 'text', text: 'Poff!', x: e.x, y: e.y, z: this.hitH(e) + 22, t: 0, life: 0.9, color: col });
      this.sfx('poof', e.x, e.y);
    } else if (e.kind === 'building') {
      this.map.occupy(e.tx, e.ty, e.size, e.size, -1);
      this.dying.push({ e, t: 0 });
      const s = e.size * TILE;
      for (let i = 0; i < 6; i++) {
        this.splat(e.x + (Math.random() - 0.5) * s * 1.6, e.y + (Math.random() - 0.5) * s * 1.6, 16 + e.size * 8, killer ? killer.id : e.team, true);
      }
      this.burst(e.x, e.y, col, 40, s * 0.3);
      this.burst(e.x, e.y, '#ffffff', 16, s * 0.3);
      this.effects.push({ type: 'text', text: TR('SPLASJ!'), x: e.x, y: e.y, z: s * 0.7, t: 0, life: 1.4, color: col, big: true });
      this.sfx('crash', e.x, e.y);
      if (e.team === this.player) this.msg(TR('{n} ble malt over!', { n: e.def.name }), 'alert');
      else if (killer && killer.id === this.player) this.msg(TR('Du malte over {n}!', { n: e.def.name }), 'good');
    }
  }

  doGather(u, dt) {
    let r = u.res;
    if (!r || r.dead) {
      r = u.res = this.pickResource(u.x, u.y, u.team);
      u.path = null;
      if (!r) { u.state = 'idle'; return; }
    }
    if (u.carry >= CARRY) { u.state = 'return'; u.path = null; return; }
    if (this.edgeDist(u, r) <= 14) {
      u.path = null;
      u.mineT += dt;
      u.facing = r.x < u.x ? -1 : 1;
      if (u.mineT >= MINE_TIME) {
        u.mineT = 0;
        const amt = Math.min(CARRY, r.amount);
        r.amount -= amt;
        u.carry = amt;
        if (r.amount <= 0) { r.dead = true; this.map.occupy(r.tx, r.ty, 1, 1, -1); this.burst(r.x, r.y, '#bff6ff', 12); }
        u.state = 'return';
      }
    } else {
      if (!u.path) this.setPath(u, { rect: r.rect });
      if (this.followPath(u, dt) && this.edgeDist(u, r) > 14) {
        u.path = null;
        u.gatherFails = (u.gatherFails || 0) + 1;
        if (u.gatherFails > 3) { u.gatherFails = 0; u.res = null; }
      }
    }
  }

  doReturn(u, dt) {
    let best = null, bd = Infinity;
    for (const b of this.buildings) {
      if (b.dead || b.team !== u.team || !b.def.isBase || b.built < 1) continue;
      const dd = dist(u.x, u.y, b.x, b.y);
      if (dd < bd) { bd = dd; best = b; }
    }
    if (!best) { u.state = 'idle'; return; }
    if (this.edgeDist(u, best) <= 14) {
      const t = this.teams[u.team];
      const amt = u.carry * t.incomeMult;
      t.crystals += amt;
      t.gathered += u.carry;
      if (u.team === this.player) this.effects.push({ type: 'text', text: '+' + u.carry, x: u.x, y: u.y, z: 28, t: 0, life: 0.8, color: '#1aa7c9' });
      u.carry = 0;
      u.path = null;
      u.state = 'gather';
      return;
    }
    if (!u.path || u.retBase !== best.id) { u.retBase = best.id; this.setPath(u, { rect: best.rect }); }
    if (this.followPath(u, dt) && this.edgeDist(u, best) > 14) u.path = null;
  }

  updateBuilding(b, dt) {
    const d = b.def;
    if (b.hitFlash > 0) b.hitFlash -= dt;
    if (!b.started) {
      // Waiting for a worker. If ours got lost, send another one.
      const w = b.builder;
      if ((!w || w.dead || w.site !== b) && this.time >= b.reassignAt) {
        b.reassignAt = this.time + 1;
        const nw = this.nearestWorker(b.team, b.x, b.y);
        if (nw) this.sendBuilder(nw, b);
      }
      return;
    }
    if (b.built < 1) {
      const inc = dt / d.time;
      b.built = Math.min(1, b.built + inc);
      b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.9 * inc);
      if (b.built >= 1) {
        b.shield = b.maxShield;
        if (b.team === this.player) { this.msg(TR('{n} er ferdig!', { n: d.name }), 'good'); this.sfx('done'); }
        this.burst(b.x, b.y, this.teams[b.team].color.light, 20);
      }
      return;
    }
    this.traitRegen(b, dt);
    if (!b.noSoak) this.soak(b, dt);
    if (b.queue.length) {
      const item = b.queue[0];
      b.prog += dt;
      const need = this.itemTime(b, item);
      if (b.prog >= need) {
        if (item.startsWith('up:')) {
          const key = item.slice(3), T = this.teams[b.team];
          T.up[key]++;
          b.queue.shift(); b.prog = 0;
          if (b.team === this.player) { this.msg(TR('Ferdig forsket: {n}!', { n: `${UPGRADES[key].name[T.faction]} ${T.up[key]}` }), 'good'); this.sfx('done'); }
        } else {
          const u = this.spawnFrom(b, item);
          if (u) { b.queue.shift(); b.prog = 0; }
          else b.prog = need; // no room yet, try again next tick
        }
      }
    }
    if (d.dmg) {
      if (b.cooldown > 0) b.cooldown -= dt;
      const t = b.target;
      const valid = t && !t.dead && this.canHit(d, t) && this.towerDist(b, t) <= d.range;
      if (!valid) {
        b.target = null;
        if (this.time >= b.nextScan) {
          b.nextScan = this.time + 0.3;
          b.target = this.findTarget({ team: b.team, x: b.x, y: b.y, def: d, hitsAir: d.hitsAir }, d.range);
        }
      }
      if (b.target) {
        b.aim = Math.atan2(b.target.y - b.y, b.target.x - b.x);
        if (b.cooldown <= 0) this.fire(b, b.target);
      }
    }
  }

  towerDist(b, t) {
    if (t.kind === 'building') return this.distToRect(b.x, b.y, t.rect);
    return dist(b.x, b.y, t.x, t.y) - t.radius;
  }

  // Soft collisions so units do not stand on top of each other.
  separate(dt) {
    const cell = 48, grid = new Map();
    const key = (x, y, air) => ((x * 1024 + y) * 2) + (air ? 1 : 0);
    for (const u of this.units) {
      if (u.dead) continue;
      const k = key(Math.floor(u.x / cell), Math.floor(u.y / cell), u.air);
      let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(u);
    }
    const map = this.map;
    for (const u of this.units) {
      if (u.dead) continue;
      const cx = Math.floor(u.x / cell), cy = Math.floor(u.y / cell);
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const a = grid.get(key(cx + ox, cy + oy, u.air));
        if (!a) continue;
        for (const v of a) {
          if (v.id <= u.id || v.dead) continue;
          if (u.def.worker && v.def.worker) continue; // workers slip past each other
          const dx = v.x - u.x, dy = v.y - u.y;
          const min = (u.radius + v.radius) * 0.9;
          const d2 = dx * dx + dy * dy;
          if (d2 >= min * min) continue;
          let d = Math.sqrt(d2);
          let nx, ny;
          if (d < 0.01) { const a = Math.random() * TAU; nx = Math.cos(a); ny = Math.sin(a); d = 0; }
          else { nx = dx / d; ny = dy / d; }
          const push = Math.min((min - d), 6) * 0.5;
          let wu = 0.5, wv = 0.5;
          if (u.moving && !v.moving) { wu = 0.15; wv = 0.85; }
          else if (v.moving && !u.moving) { wu = 0.85; wv = 0.15; }
          this.nudge(u, -nx * push * wu * 2, -ny * push * wu * 2);
          this.nudge(v, nx * push * wv * 2, ny * push * wv * 2);
        }
      }
      // Keep ground units off buildings and rocks.
      if (!u.air) {
        const tx = Math.floor(u.x / TILE), ty = Math.floor(u.y / TILE);
        if (!map.walkable(tx, ty)) {
          const nw = map.nearestWalkable(tx, ty, 4);
          if (nw) {
            const gx = (nw[0] + 0.5) * TILE, gy = (nw[1] + 0.5) * TILE;
            const dd = dist(u.x, u.y, gx, gy) || 1;
            const s = Math.min(dd, 90 * dt);
            u.x += (gx - u.x) / dd * s; u.y += (gy - u.y) / dd * s;
          }
        } else {
          const r = Math.min(u.radius * 0.75, 14);
          const fx = u.x - tx * TILE, fy = u.y - ty * TILE;
          if (fx < r && !map.walkable(tx - 1, ty)) u.x += (r - fx) * 0.5;
          if (TILE - fx < r && !map.walkable(tx + 1, ty)) u.x -= (r - (TILE - fx)) * 0.5;
          if (fy < r && !map.walkable(tx, ty - 1)) u.y += (r - fy) * 0.5;
          if (TILE - fy < r && !map.walkable(tx, ty + 1)) u.y -= (r - (TILE - fy)) * 0.5;
        }
      }
    }
  }

  nudge(u, mx, my) {
    if (u.air) { u.x += mx; u.y += my; return; }
    const nx = u.x + mx, ny = u.y + my;
    if (this.map.walkablePx(nx, ny)) { u.x = nx; u.y = ny; }
  }

  // ---------- effects ----------
  // Paint droplets flying out in 3D (x, y on the ground, z = height).
  burst(x, y, color, n, z = 6) {
    if (this.effects.length > 700) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = 30 + Math.random() * 100;
      this.effects.push({
        type: 'particle', x, y, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: 80 + Math.random() * 170, color,
        size: 2 + Math.random() * 3.5, t: 0, life: 0.45 + Math.random() * 0.4,
      });
    }
  }

  // Heights used for projectiles and effects.
  hitH(e) {
    if (e.kind === 'building') return e.size * TILE * 0.35;
    return e.air ? AIR_H : e.radius * 0.9;
  }
  muzzleH(e) {
    if (e.kind === 'building') return e.size * TILE * 0.9;
    return e.air ? AIR_H : e.radius * 1.1;
  }

  updateEffects(dt) {
    for (const e of this.effects) {
      e.t += dt;
      if (e.type === 'particle') {
        e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; e.vz -= 520 * dt;
        if (e.z < 0) { e.z = 0; e.vz = 0; e.vx *= 0.4; e.vy *= 0.4; }
      } else if (e.type === 'text') e.z += 30 * dt;
    }
    this.effects = this.effects.filter((e) => e.t < e.life);
    for (const d of this.dying) d.t += dt;
    this.dying = this.dying.filter((d) => d.t < (d.e.kind === 'building' ? 0.8 : 0.7));
  }

  // ---------- objectives, victory and defeat ----------
  objectiveProgress(o) {
    const P = this.player;
    switch (o.type) {
      case 'build': return { have: this.buildings.filter((b) => b.team === P && b.type === o.what && b.built >= 1 && !b.dead).length, need: o.count || 1 };
      case 'train': return { have: this.units.filter((u) => u.team === P && u.type === o.what && !u.dead).length, need: o.count || 1 };
      case 'gather': return { have: Math.floor(this.teams[P].gathered), need: o.amount };
      case 'survive': return { left: Math.max(0, o.time - this.time) };
      case 'springs': return { have: this.springsOf(P), need: o.count || 1 };
      case 'custom': return o.progress ? o.progress(this) : null; // { have, need } or { pct } or { left }
      default: return null;
    }
  }

  objectiveDone(o) {
    const pr = this.objectiveProgress(o);
    switch (o.type) {
      case 'build': case 'train': case 'gather': return pr.have >= pr.need;
      case 'springs': return pr.have >= pr.need;
      case 'survive': return pr.left <= 0;
      case 'custom': return o.check(this);
      case 'destroyAll': return this.teams.every((t) => !this.isEnemy(this.player, t.id) || !t.alive || t.noDefeat);
      case 'destroyTeam': return !this.teams[o.team].alive;
      default: return false;
    }
  }

  checkEnd() {
    // Teams without buildings are out.
    for (const t of this.teams) {
      if (!t.alive || t.noDefeat) continue;
      if (!this.buildings.some((b) => b.team === t.id && !b.dead)) {
        t.alive = false;
        for (const u of this.units) if (u.team === t.id && !u.dead) this.kill(u, null);
        if (t.id !== this.player) this.msg(TR('{n} er malt over!', { n: t.name }), t.allies.includes(this.player) ? 'alert' : 'good');
      }
    }
    if (this.race && this.teams.some((t) => t.alive && this.isEnemy(this.player < 0 ? 0 : this.player, t.id))) { this.checkRace(); if (this.over) return; }
    if (this.player < 0) {
      // Spectator (demo) game: ends when one side remains.
      const alive = this.teams.filter((t) => t.alive && !t.noDefeat);
      const sides = new Set(alive.map((t) => Math.min(t.id, ...t.allies)));
      if (sides.size <= 1) this.end({ winner: alive.length ? alive[0].id : -1 });
      return;
    }
    const P = this.teams[this.player];
    if (!P.alive) { this.end('lose'); return; }
    if (this.cfg.protect) {
      const prot = this.cfg.protect;
      if (!this.buildings.some((b) => b.team === this.player && b.type === prot && !b.dead)) { this.end('lose'); return; }
    }
    let changed = false;
    for (const o of this.objectives) {
      if (o.done) continue;
      if (this.objectiveDone(o)) {
        o.done = true; changed = true;
        if (this.onObjective) this.onObjective(o);
        continue;
      }
      if (!o.parallel) break; // objectives are done in order
    }
    if (changed && this.onObjective) this.onObjective(null);
    if (this.objectives.every((o) => o.done)) this.end('win');
  }

  // Victory: a wave of colour rolls out over the whole planet from (x, y).
  startFlood(x, y, colors) { this.flood = { x, y, r: 0, colors, team: this.player }; }
  updateFlood(dt) {
    const f = this.flood, max = Math.hypot(this.map.pxW, this.map.pxH);
    if (f.r > max) { this.flood = null; return; }
    const r0 = f.r;
    f.r += (260 + f.r * 0.9) * dt;
    for (let r = r0; r < f.r; r += 26) {
      const n = Math.max(5, Math.floor((r * TAU) / 60));
      for (let i = 0; i < n; i++) {
        const a = ((i + Math.random()) / n) * TAU, x = f.x + Math.cos(a) * r, y = f.y + Math.sin(a) * r;
        if (x < -20 || y < -20 || x > this.map.pxW + 20 || y > this.map.pxH + 20) continue;
        const k = Math.floor(r / 90) % f.colors.length;
        this.paint.splat(x, y, 34, f.team, f.colors[k], true);
        if (Math.random() < 0.12) this.burst(x, y, f.colors[k], 3, 6);
      }
    }
  }

  // A few words from somebody in the story, while the game goes on (shown by the HUD).
  say(who, text) { if (this.onSay) this.onSay(who, text); }

  // Lost, and why: the result card says it.
  fail(text) { if (this.over) return; this.failText = text; this.end('lose'); }

  end(result) {
    if (this.over) return;
    this.over = true;
    this.result = result;
    this.starsWon = starsWon(this);
    if (result === 'win' && this.player >= 0) {
      const b = this.buildings.find((e) => e.team === this.player && !e.dead) || this.units.find((e) => e.team === this.player && !e.dead) || { x: this.map.pxW / 2, y: this.map.pxH / 2 };
      const c = this.teams[this.player].color;
      this.startFlood(b.x, b.y, this.cfg.rainbow ? ['#ff3d6e', '#ff8a00', '#ffcf0a', '#4fd11a', '#2f6bff', '#9b4dff'] : [c.main, c.main, c.light]);
    }
    if (this.onEnd) this.onEnd(result);
  }
}
