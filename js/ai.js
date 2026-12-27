'use strict';
// A simple computer opponent: gathers, follows a small build plan, trains an
// army, expands to new crystal fields, researches upgrades, defends its base
// and attacks in waves that grow over time.
//
// It plays by the same paint rules as you do, and knows them (the harder, the better; DIFFICULTIES[...].paint):
//  - it makes a few painters and sends them to the colour springs,
//  - it lets you come to its own colour instead of running out to meet you,
//  - before an attack the painters colour a place near the target, where the army gathers,
//  - tired units walk home to their own colour and rest,
//  - it does tricks where many stand together, and steps out of yours (js/tricks.js).

class AI {
  // opts: { attack: bool, build: bool, firstAttack: s, wave: n, unitMix: {type: weight} }
  constructor(game, teamId, diffKey, opts) {
    this.g = game;
    this.team = teamId;
    this.diff = DIFFICULTIES[diffKey] || DIFFICULTIES.lett;
    this.opts = opts || {};
    game.teams[teamId].incomeMult = this.diff.income;
    this.thinkT = 0.5 + Math.random();
    this.wave = this.opts.wave != null ? this.opts.wave : this.diff.wave;
    this.nextAttack = this.opts.firstAttack != null ? this.opts.firstAttack : this.diff.firstAttack;
    this.threat = null;
    const b = game.teams[teamId].f.builds; // [prodA, prodB, tower, base, tech]
    const plans = {
      fredelig: [[b[0], 1], [b[2], 1], [b[1], 1]],
      supersnill: [[b[0], 1], [b[2], 1], [b[1], 1]],
      lett: [[b[0], 1], [b[2], 1], [b[1], 1], [b[2], 2], [b[4], 1]],
      middels: [[b[0], 1], [b[2], 1], [b[1], 1], [b[4], 1], [b[0], 2], [b[2], 2]],
      vanskelig: [[b[0], 1], [b[0], 2], [b[2], 1], [b[1], 1], [b[4], 1], [b[2], 2], [b[1], 2], [b[2], 3]],
    };
    this.plan = this.opts.plan || plans[diffKey] || plans.lett;
    // in the spring race the painters decide: their building comes before the towers
    if (game.cfg.race && !this.opts.plan) this.plan = this.plan.filter(([t]) => t !== b[2]).concat(this.plan.filter(([t]) => t === b[2]).slice(0, 1));
    // When to take a new base, and how many bases at most.
    const expand = { lett: [420, 2], middels: [280, 2], vanskelig: [200, 3] }[diffKey] || [Infinity, 1];
    this.expandAt = this.opts.expandAt != null ? this.opts.expandAt : expand[0];
    this.maxBases = this.opts.maxBases != null ? this.opts.maxBases : expand[1];
    this.paint = this.opts.paint != null ? this.opts.paint : this.diff.paint || 0;
    this.tricks = this.opts.tricks != null ? this.opts.tricks : this.diff.tricks || 0; // (js/tricks.js)
    this.trickT = Math.random();
    this.op = null; // the attack being prepared: { x, y, tgt, t, units }
    this.research = this.opts.research != null ? this.opts.research : diffKey === 'middels' || diffKey === 'vanskelig';
  }

  underAttack(src) { this.threat = src; }

  update(dt) {
    if ((this.trickT -= dt) <= 0) { this.trickT = 0.5; this.useTricks(); }
    this.thinkT -= dt;
    if (this.thinkT > 0) return;
    this.thinkT = this.diff.think;
    this.think();
  }

  think() {
    const g = this.g, T = g.teams[this.team], f = T.f;
    const units = g.teamUnits(this.team);
    const blds = g.teamBuildings(this.team);
    const bases = blds.filter((b) => b.def.isBase && b.built >= 1);
    const workers = units.filter((u) => u.def.worker);
    const army = units.filter((u) => u.def.dmg);
    this.army = army;

    for (const w of workers) if (w.state === 'idle') g.gatherNearest(w);

    // 1. Workers
    const queuedWorkers = bases.reduce((n, b) => n + b.queue.filter((q) => UNITS[q] && UNITS[q].worker).length, 0);
    const wantWorkers = this.diff.workers + (bases.length - 1) * 6;
    if (bases.length && workers.length + queuedWorkers < wantWorkers) {
      const b = bases.find((x) => x.queue.length === 0);
      if (b && T.crystals >= UNITS[f.worker].cost) g.cmdTrain(b, f.worker);
    }

    // 2. Build plan
    let reserve = 0;
    if (this.opts.build !== false && bases.length) {
      for (const [type, count] of this.plan) {
        const have = blds.filter((b) => b.type === type).length;
        if (have >= count) continue;
        const cost = BUILDINGS[type].cost;
        if (T.crystals >= cost) { // where land is tight: at the next base, or right up against the woods
          for (const tight of [false, true]) if (bases.some((b) => this.placeBuilding(type, b, tight))) break;
        }
        else reserve = cost;
        break;
      }
      // Crystals piling up while every workshop is busy: one more workshop, for the people whose units take long to make.
      const shops = blds.filter((b) => b.type === f.builds[0]);
      if (g.race && this.paint >= 1 && !reserve && shops.length && shops.length < 2 + this.paint && shops.every((b) => b.built >= 1 && b.queue.length) && T.crystals >= BUILDINGS[f.builds[0]].cost + 20) bases.some((b) => this.placeBuilding(f.builds[0], b));
    }

    // 2b. Expand to a new crystal field when it is time (or the home field runs dry).
    if (this.opts.build !== false && bases.length) reserve = Math.max(reserve, this.thinkExpand(bases, blds));
    this.balanceWorkers(bases, workers);

    // 2c. Research
    if (this.research) {
      for (const b of blds) {
        if (b.built < 1 || !b.def.research || b.queue.length) continue;
        for (const key of b.def.research) {
          const st = g.researchState(this.team, key);
          if (st.max || st.busy) continue;
          if (T.crystals >= UPGRADES[key].cost[st.level] + 150) { g.cmdResearch(b, key); break; }
        }
      }
    }

    // 3. Army
    const bare = g.peace ? 1 - g.teams.reduce((n, t) => n + g.paint.coverage(t.id), 0) : 1;
    for (const b of blds) {
      if (b.built < 1 || !b.def.trains || b.def.isBase || b.queue.length >= 2) continue;
      let choices = b.def.trains.filter((t) => !g.missingReq(this.team, UNITS[t]));
      // in a painting contest only painters are of use once the bare ground is gone
      if (g.peace && bare < 0.18) choices = choices.filter((t) => UNITS[t].painter);
      if (!choices.length) continue;
      const type = this.pickPainter(choices, army) || this.pickUnit(choices);
      if (T.crystals - UNITS[type].cost >= reserve * 0.5) g.cmdTrain(b, type);
    }

    if (g.peace) { this.thinkCover(army, blds); return; }
    if (this.paint >= 2) this.restTired(army, blds);

    // 4. Defend
    let threat = null;
    for (const u of g.units) {
      if (u.dead || u.def.untouchable || !g.isEnemy(this.team, u.team)) continue;
      if (!blds.some((b) => dist(b.x, b.y, u.x, u.y) < 360)) continue;
      // At home on our own colour we are stronger: wait there, unless somebody is already being hit.
      const wait = this.paint >= 2 && !u.air && g.groundOf(u) >= 0 && g.time - u.lastHit > 2 && g.time - (u.lastShot || -9) > 2;
      if (!wait) { threat = u; break; }
    }
    if (!threat && this.threat && !this.threat.dead) threat = this.threat;
    this.threat = null;
    if (threat) {
      const defenders = army.filter((u) => !u.tired && (!u.aiAttack || dist(u.x, u.y, threat.x, threat.y) < 500));
      const idle = defenders.filter((u) => u.state !== 'attack');
      for (const u of idle) u.pace = 0;
      if (idle.length) g.cmdMove(idle, threat.x, threat.y, true);
      return;
    }

    if (g.race) { this.thinkRace(army, blds); return; }

    // 5. Colour springs
    this.thinkSprings(army, blds);

    // 6. Attack
    if (this.opts.attack === false) return;
    const home = bases[0] || blds[0];
    if (this.op) { this.runOp(army); return; }
    const ready = army.filter((u) => !u.aiAttack && !u.tired && (u.state === 'idle' || u.state === 'paint'));
    // Out of crystals, or waiting too long: go with what we have so games always end.
    const broke = g.resources.length === 0 || (T.crystals < 60 && workers.every((w) => w.state === 'idle'));
    const overdue = g.time >= this.nextAttack + 90;
    const need = broke ? 1 : overdue ? Math.min(this.wave, 4) : this.wave;
    if (g.time >= this.nextAttack && ready.length && ready.length >= need) {
      const tgt = this.pickTarget(home || ready[0]);
      if (tgt) {
        for (const u of ready) { u.aiAttack = true; u.duty = null; }
        this.startAttack(ready, tgt, home || ready[0]);
        this.wave = Math.min(this.wave + this.diff.waveGrow, 16);
        this.nextAttack = g.time + 40;
      }
    }
    // Attackers that finished their job keep pushing on.
    for (const u of army) {
      if (u.aiAttack && !u.tired && u.state === 'idle') {
        const tgt = this.pickTarget(u);
        if (tgt) g.cmdMove([u], tgt.x, tgt.y, true);
      }
    }
  }

  // Keep a few painters: the first after two fighters, more in a bigger army.
  pickPainter(list, army) {
    const type = list.find((t) => UNITS[t].painter && !(this.opts.unitMix && this.opts.unitMix[t] === 0));
    if (!type) return null;
    const have = army.filter((u) => u.def.painter).length + this.g.teamBuildings(this.team).reduce((n, b) => n + b.queue.filter((q) => UNITS[q] && UNITS[q].painter).length, 0);
    const want = this.g.peace ? 99 : army.length < 2 ? 0 : Math.min(1 + this.paint, 1 + Math.floor(army.length / 5));
    return have < want ? type : null;
  }

  // In a painting contest: colour the planet, everybody where there is most to do near them.
  thinkCover(army, blds) {
    const g = this.g, side = g.teams[this.team].side, R = 95;
    for (const u of army) {
      if (u.state !== 'idle') continue;
      let best = null, bs = 0;
      for (let k = 0; k < 14; k++) {
        const near = k < 7 ? 320 : Math.max(g.map.pxW, g.map.pxH), a = Math.random() * TAU, d = Math.random() * near;
        const x = clamp(u.x + Math.cos(a) * d, 40, g.map.pxW - 40), y = clamp(u.y + Math.sin(a) * d, 40, g.map.pxH - 40);
        const sh = g.paint.share(x, y, R, side), gain = u.def.painter ? 1 - sh.own + sh.foe * 0.6 : 1 - sh.own - sh.foe;
        const s = gain / (1 + dist(u.x, u.y, x, y) / 400);
        if (s > bs) { bs = s; best = { x, y }; }
      }
      if (best && bs > 0.12) g.cmdPaint([u], best.x, best.y, false, R);
    }
  }

  // Send somebody to colour the ground round springs that are not ours. The gentle levels take only free ones.
  thinkSprings(army, blds) {
    const g = this.g, side = g.teams[this.team].side;
    if (!g.springs.length || this.opts.springs === false || g.time < (this.opts.springsAt != null ? this.opts.springsAt : [90, 80, 50, 35][this.paint])) return;
    const home = blds[0];
    const wild = g.springs.filter((p) => !(p.owner >= 0 && (side >> p.owner) & 1) && !(this.paint === 0 && (p.owner >= 0 || p.lead >= 0 && !((side >> p.lead) & 1))));
    if (home) wild.sort((a, b) => dist2(a.x, a.y, home.x, home.y) - dist2(b.x, b.y, home.x, home.y));
    for (const p of wild) {
      const on = army.filter((u) => u.duty === p.id && u.state !== 'idle' && !u.tired);
      const foePaint = g.paint.share(p.x, p.y, p.r, side).foe > 0.35;
      if (on.some((u) => u.def.painter) || (!foePaint && on.length >= 2)) continue;
      const free = army.filter((u) => !u.aiAttack && !u.tired && (u.duty == null || u.state === 'idle') && u.state !== 'attack');
      free.sort((a, b) => dist2(a.x, a.y, p.x, p.y) - dist2(b.x, b.y, p.x, p.y));
      const brush = free.find((u) => u.def.painter);
      if (foePaint && !brush) continue; // only a painter can paint over the enemy's colour
      const party = brush ? [brush, ...free.filter((u) => u !== brush && !u.def.painter).slice(0, this.paint >= 2 ? 2 : 1)] : free.slice(0, 2);
      if (!party.length) return;
      for (const u of party) u.duty = p.id;
      g.cmdPaint(party, p.x, p.y, false, p.r);
      if (this.paint < 3) return; // one at a time
    }
  }

  /** Goes together, no faster than the slowest: an army that arrives in a long line loses one by one. */
  march(units, x, y) {
    if (!units.length) return;
    const pace = this.paint >= 1 ? Math.min(...units.map((u) => u.def.speed)) * 1.06 : 0;
    for (const u of units) u.pace = pace;
    this.g.cmdMove(units, x, y, true);
  }

  // With painters along, the army first gathers on a freshly painted place just outside the target's reach.
  startAttack(units, tgt, home) {
    const g = this.g, brushes = units.filter((u) => u.def.painter);
    if (this.paint < 2 || !brushes.length || units.length < 5) { this.march(units, tgt.x, tgt.y); return; }
    let cx = 0, cy = 0;
    for (const u of units) { cx += u.x; cy += u.y; }
    cx /= units.length; cy /= units.length;
    const path = g.map.findPath(cx, cy, { x: tgt.x, y: tgt.y }, 12);
    // walk back along the path from the target until we are out of its towers' reach
    let spot = null, last = { x: tgt.x, y: tgt.y };
    for (let i = path.length - 1; i >= -1 && !spot; i--) {
      const p = i >= 0 ? path[i] : { x: cx, y: cy }, d = dist(last.x, last.y, p.x, p.y), n = Math.ceil(d / 40);
      for (let k = 1; k <= n; k++) {
        const x = lerp(last.x, p.x, k / n), y = lerp(last.y, p.y, k / n);
        if (g.buildings.every((b) => !g.isEnemy(this.team, b.team) || dist(b.x, b.y, x, y) > 330)) { spot = { x, y }; break; }
      }
      last = p;
    }
    if (!spot || dist(spot.x, spot.y, cx, cy) < 200) { this.march(units, tgt.x, tgt.y); return; }
    this.op = { x: spot.x, y: spot.y, tgt, t: g.time, units: units.slice() };
    g.cmdPaint(brushes, spot.x, spot.y, false, 110);
    this.march(units.filter((u) => !u.def.painter), spot.x, spot.y);
  }
  runOp() {
    const g = this.g, op = this.op, side = g.teams[this.team].side;
    op.units = op.units.filter((u) => !u.dead && !u.tired);
    if (!op.units.length) { this.op = null; return; }
    const there = op.units.filter((u) => dist(u.x, u.y, op.x, op.y) < 200).length / op.units.length;
    const painted = g.paint.share(op.x, op.y, 110, side).own;
    const waited = g.time - op.t;
    if ((there > 0.7 && painted > 0.55) || waited > 55 || (there > 0.7 && !op.units.some((u) => u.def.painter))) {
      const tgt = op.tgt.dead ? this.pickTarget(op.units[0]) : op.tgt;
      if (tgt) this.march(op.units, tgt.x, tgt.y);
      this.op = null;
    }
  }

  // Tired units walk home to their own colour and rest until they are well again.
  restTired(army, blds) {
    const g = this.g, low = this.paint >= 3 ? 0.4 : 0.28;
    for (const u of army) {
      const k = (u.hp + u.shield) / (u.maxHp + u.maxShield);
      if (u.tired) {
        if (k > 0.85 || !blds.length) { u.tired = false; u.aiAttack = false; }
        else if (u.state === 'idle' && g.groundOf(u) <= 0) this.goHome(u, blds);
        continue;
      }
      // only when it is worth it: on the ground, away from home, and not in the very last fight
      if (u.air || k > low || g.groundOf(u) > 0 || !blds.length || army.length < 4) continue;
      u.tired = true; u.duty = null;
      this.goHome(u, blds);
    }
  }
  goHome(u, blds) {
    let best = blds[0], bd = Infinity; u.pace = 0;
    for (const b of blds) { const d = dist(b.x, b.y, u.x, u.y); if (d < bd) { bd = d; best = b; } }
    this.g.cmdMove([u], best.x, best.y + best.radius + 24, false);
  }

  pickUnit(list) {
    const mix = this.opts.unitMix || {};
    // Heavy units are expensive, so pick them less often.
    const weight = (t) => (mix[t] != null ? mix[t] : UNITS[t].heavy ? 0.45 : 1);
    const opts = list.filter((t) => weight(t) > 0);
    if (!opts.length) return list[0];
    let r = Math.random() * opts.reduce((s, t) => s + weight(t), 0);
    for (const t of opts) { r -= weight(t); if (r <= 0) return t; }
    return opts[opts.length - 1];
  }

  // Returns crystals to save up for a new base (0 if not expanding now).
  thinkExpand(bases, blds) {
    const g = this.g, T = g.teams[this.team], baseType = T.f.base;
    const building = blds.some((b) => b.def.isBase && b.built < 1);
    if (building || bases.length >= this.maxBases) return 0;
    const home = bases[0];
    const nearHome = g.resources.filter((r) => dist(r.x, r.y, home.x, home.y) < 12 * TILE).length;
    if (g.time < this.expandAt && nearHome > 2) return 0;
    const spots = g.freeExpansions().filter((e) => !g.units.some((u) => g.isEnemy(this.team, u.team) && dist(u.x, u.y, (e.tx + 2) * TILE, (e.ty + 2) * TILE) < 300));
    if (!spots.length) return 0;
    spots.sort((a, b) => dist2(a.tx, a.ty, home.tx, home.ty) - dist2(b.tx, b.ty, home.tx, home.ty));
    const cost = BUILDINGS[baseType].cost;
    if (T.crystals < cost) return cost;
    // Somebody's colour on the best spot? Take the next one (or paint over it first, if we have a painter free).
    for (const e of spots) if (g.cmdBuild(this.team, baseType, e.tx, e.ty) === null) return 0;
    const brush = this.army.find((u) => u.def.painter && u.duty == null && !u.aiAttack && u.state === 'idle');
    if (brush) g.cmdPaint([brush], (spots[0].tx + 2) * TILE, (spots[0].ty + 2) * TILE, false, 100);
    return 0;
  }

  // Send workers from crowded bases to bases with few workers.
  balanceWorkers(bases, workers) {
    if (bases.length < 2) return;
    const g = this.g;
    const near = (b) => workers.filter((w) => w.res && !w.res.dead && dist(w.res.x, w.res.y, b.x, b.y) < 10 * TILE);
    const fields = bases.map((b) => ({ b, ws: near(b), res: g.resources.filter((r) => dist(r.x, r.y, b.x, b.y) < 10 * TILE) }));
    const poor = fields.find((f) => f.res.length && f.ws.length < Math.min(6, f.res.length));
    const rich = fields.slice().sort((a, b) => b.ws.length - a.ws.length)[0];
    if (!poor || !rich || rich === poor || rich.ws.length <= poor.ws.length + 2) return;
    const move = rich.ws.filter((w) => w.state === 'gather').slice(0, 2);
    for (const w of move) g.cmdGather([w], poor.res[Math.floor(Math.random() * poor.res.length)]);
  }

  pickTarget(from) {
    const g = this.g;
    const prefer = this.opts.targetTeam;
    let best = null, bd = Infinity;
    for (const b of g.buildings) {
      if (b.dead || b.ward || !g.isEnemy(this.team, b.team)) continue;
      let d = dist(from.x, from.y, b.x, b.y);
      if (prefer != null && b.team !== prefer) d += 5000;
      if (d < bd) { bd = d; best = b; }
    }
    if (best) return best;
    for (const u of g.units) {
      if (u.dead || u.def.untouchable || !g.isEnemy(this.team, u.team)) continue;
      const d = dist(from.x, from.y, u.x, u.y);
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  }

  placeBuilding(type, base, tight = false) {
    const g = this.g, map = g.map, s = BUILDINGS[type].size;
    const cx = base.tx + 2, cy = base.ty + 2;
    let dx = map.w / 2 - cx, dy = map.h / 2 - cy;
    const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
    const px = cx + dx * 6, py = cy + dy * 6; // prefer the side facing the map centre
    const cands = [];
    for (let y = cy - 11; y <= cy + 11; y++) {
      for (let x = cx - 11; x <= cx + 11; x++) {
        const d = Math.hypot(x + s / 2 - cx, y + s / 2 - cy);
        if (d < 4.5 || d > 10) continue;
        cands.push({ x, y, score: Math.hypot(x + s / 2 - px, y + s / 2 - py) + Math.random() * 2 });
      }
    }
    cands.sort((a, b) => a.score - b.score);
    for (const c of cands) {
      // Leave a one-tile gap around the building so paths stay open.
      let ok = true;
      for (let y = c.y - 1; y <= c.y + s && ok; y++) for (let x = c.x - 1; x <= c.x + s; x++) {
        if (map.inBounds(x, y) && !map.walkable(x, y) && !(tight && !map.terrainOpen(x, y))) { ok = false; break; }
      }
      if (!ok) continue;
      if (g.cmdBuild(this.team, type, c.x, c.y) === null) return true;
    }
    return false;
  }
}
