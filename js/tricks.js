'use strict';
// Tricks: what a player gets good at with the hands. The second fighter and the giant of each people have one each. A
// trick charges by itself, faster on your own colour and slower on the enemy's. You press its key (T, or R for the
// giant's) and point; the nearest one that is ready does it. Everything that lands shows where first (a circle or a
// strip that fills up), so whoever looks can step out. Nobody steps out by themselves except the computer's units,
// better at the harder levels, and yours when the extra help of a mission is on.
//
// kind: rain    a circle; after the delay it hits everything in it
//       puddle  a circle that lies there for a while: enemies wade slowly through it
//       dash    a strip; the unit rolls along it, paints it, and knocks aside whoever stands there
//       blink   everybody picked who is ready jumps at once
//       bubble  round the unit itself, no pointing: friends close by get a bubble that takes the next hits
// charge: seconds to full on bare ground. range, r, w (half the strip) in px. delay: the warning, in seconds.
const TRICKS = {
  fullgass: { kind: 'dash', key: 'T', name: 'Full gass', charge: 24, range: 270, w: 26, delay: 0.55, speed: 430, dmg: 22, stun: 1.05, paint: 34, desc: 'Suser rett fram, maler en bred vei og dytter alle unna. Pek dit den skal.' },
  malingsregn: { kind: 'rain', key: 'R', name: 'Malingsregn', charge: 30, range: 330, r: 74, delay: 1.3, dmg: 50, air: true, desc: 'Skyter opp en sky av maling som plasker ned i sirkelen. Sikt der fienden står tett.' },
  slimpytt: { kind: 'puddle', key: 'T', name: 'Slimpytt', charge: 42, range: 190, r: 56, delay: 0.8, life: 5, slow: 0.7, desc: 'En pytt som fiender vasser sakte gjennom. Legg den foran dem.' },
  hornstorm: { kind: 'dash', key: 'R', name: 'Hornstorm', charge: 24, range: 240, w: 28, delay: 0.55, speed: 480, dmg: 26, stun: 1.2, paint: 20, desc: 'Stormer fram og velter alle i veien. De må ha tid til å reise seg.' },
  glimt: { kind: 'blink', key: 'T', name: 'Glimt', charge: 32, range: 150, desc: 'Hopper et stykke på et blunk, ut av fare eller helt fram. Alle du har valgt, hopper sammen.' },
  lysboble: { kind: 'bubble', key: 'R', name: 'Lysboble', charge: 36, r: 125, hp: 28, life: 7, desc: 'Vennene rundt får en boble som tar de neste treffene.' },
  graasuppe: { kind: 'puddle', key: 'T', name: 'Gråsuppe', charge: 46, range: 170, r: 50, delay: 0.8, life: 5, slow: 0.72, thin: true, desc: 'En grå pytt som fiender vasser sakte gjennom.' },
  lyn: { kind: 'rain', key: 'R', name: 'Lynnedslag', charge: 30, range: 250, r: 62, delay: 1.2, dmg: 46, desc: 'Et lyn slår ned i sirkelen.' },
};
const TRICK_OF = { rullebil: 'fullgass', malerrobot: 'malingsregn', spyttsnegl: 'slimpytt', kjempebille: 'hornstorm', glimtskytter: 'glimt', lyskjempe: 'lysboble', graabot: 'graasuppe', tordensky: 'lyn' };
for (const [id, t] of Object.entries(TRICKS)) t.id = id;
for (const [type, id] of Object.entries(TRICK_OF)) UNITS[type].trick = TRICKS[id];
const TRICK = { own: 1.7, foe: 0.5, start: 0.35 }; // how fast it charges on your colour and on the enemy's, and how full it is at first
// What the computer does with them: how often it sees a chance (each half second), how many it wants to hit, and how
// often (and how soon) its units step out of a circle.
const TRICK_AI = [{ use: 0, want: 9, dodge: 0, react: 1 }, { use: 0.2, want: 3.2, dodge: 0.1, react: 0.6 }, { use: 0.55, want: 2.4, dodge: 0.4, react: 0.42 }, { use: 1, want: 2, dodge: 0.75, react: 0.28 }];
Object.entries({ fredelig: 0, supersnill: 0, lett: 1, middels: 2, vanskelig: 3 }).forEach(([k, v]) => { DIFFICULTIES[k].tricks = v; });

Object.assign(Game.prototype, {
  /** The picked units that have this trick (or any), and are not already at it. */
  trickUnits(units, id) { return units.filter((u) => !u.dead && u.kind === 'unit' && u.def.trick && (!id || u.def.trick.id === id)); },
  trickReady(u) { return !!u.def.trick && u.trick >= 1 && !u.dash && !u.dead; },

  /** Do a trick at (x, y). Returns null, or why not. */
  cmdTrick(units, id, x, y) {
    const T = TRICKS[id], us = this.trickUnits(units, id), ready = us.filter((u) => this.trickReady(u) && u.state !== 'trick');
    if (!us.length) return TR('Ingen av disse kan det.');
    if (!ready.length) return TR('{n} lader fortsatt. Det går fortest på din egen farge.', { n: TR(T.name) });
    if (T.kind === 'blink') { this.doBlink(ready, T, x, y); return null; }
    if (T.kind === 'bubble') {
      const near = (u) => this.units.filter((f) => !f.dead && f.team === u.team && !f.def.worker && dist(f.x, f.y, u.x, u.y) < T.r).length;
      this.doTrick(ready.reduce((a, b) => (near(b) > near(a) ? b : a)), T); return null;
    }
    x = clamp(x, 8, this.map.pxW - 8); y = clamp(y, 8, this.map.pxH - 8);
    const u = ready.reduce((a, b) => (dist2(b.x, b.y, x, y) < dist2(a.x, a.y, x, y) ? b : a));
    // afterwards it goes on with what it was doing
    if (u.amGoal) u.orders.unshift({ kind: 'amove', x: u.amGoal.x, y: u.amGoal.y });
    else if (u.state === 'attack' && u.target && !u.target.dead) u.orders.unshift({ kind: 'attack', target: u.target });
    u.trickAt = { x, y }; u.state = 'trick'; u.path = null; u.target = null; u.amGoal = null; u.anchor = null; u.job = null; u.attackMove = false; u.hold = false;
    return null;
  },

  /** On the way to where the trick reaches, and then the trick. */
  goTrick(u, dt) {
    const T = u.def.trick, at = u.trickAt;
    if (!at || u.trick < 1) { u.trickAt = null; this.nextOrder(u); return; }
    if (dist(u.x, u.y, at.x, at.y) <= T.range) { u.trickAt = null; u.path = null; u.state = 'idle'; this.doTrick(u, T, at.x, at.y); if (!u.dash) this.nextOrder(u); return; }
    if (!u.path || this.time >= u.repathAt) { u.repathAt = this.time + 1.5; this.setPath(u, at); }
    if (this.followPath(u, dt)) { if (dist(u.x, u.y, at.x, at.y) > T.range + 30) { u.trickAt = null; this.nextOrder(u); } u.path = null; }
  },

  doTrick(u, T, x, y) {
    u.trick = 0; u.attackAnim = 0.4; u.lastShot = this.time; this.teams[u.team].tricks = (this.teams[u.team].tricks || 0) + 1;
    if (x != null && Math.abs(x - u.x) > 1) u.facing = x < u.x ? -1 : 1;
    const col = this.teams[u.team].color;
    if (T.kind === 'rain' || T.kind === 'puddle') {
      this.addZone({ kind: T.kind, T, x, y, r: T.r, team: u.team, src: u, delay: T.delay, life: T.delay + (T.life || 0.05) });
      this.effects.push({ type: 'lob', x: u.x, y: u.y, z: this.muzzleH(u), x2: x, y2: y, t: 0, life: T.delay, color: col.main, high: T.kind === 'rain' ? 150 : 60, n: T.kind === 'rain' ? 5 : 2 });
      this.sfx('whoosh', u.x, u.y);
    } else if (T.kind === 'dash') {
      const d = dist(u.x, u.y, x, y) || 1, dx = d > 1 ? (x - u.x) / d : u.facing, dy = d > 1 ? (y - u.y) / d : 0, len = clamp(d, 90, T.range);
      u.dash = { dx, dy, left: len, wind: T.delay, hit: new Set() };
      this.addZone({ kind: 'strip', T, x: u.x, y: u.y, dx, dy, len, w: T.w, r: len, team: u.team, src: u, delay: T.delay, life: T.delay + len / T.speed });
      this.sfx('rev', u.x, u.y);
    } else if (T.kind === 'bubble') {
      for (const f of this.units) if (!f.dead && (this.teams[u.team].side >> f.team) & 1 && !f.def.worker && dist(f.x, f.y, u.x, u.y) < T.r + f.radius) { f.bubble = T.hp; f.bubbleT = T.life; f.bubble0 = T.hp; }
      this.effects.push({ type: 'wave', x: u.x, y: u.y, r: T.r, t: 0, life: 0.6, color: col.light });
      this.sfx('bubble', u.x, u.y);
    }
  },

  doBlink(us, T, x, y) {
    let cx = 0, cy = 0;
    for (const u of us) { cx += u.x / us.length; cy += u.y / us.length; }
    const d = dist(cx, cy, x, y) || 1, k = Math.min(1, T.range / d), dx = (x - cx) * k, dy = (y - cy) * k;
    for (const u of us) {
      let nx = clamp(u.x + dx, 10, this.map.pxW - 10), ny = clamp(u.y + dy, 10, this.map.pxH - 10);
      if (!this.map.walkablePx(nx, ny)) { const w = this.map.nearestWalkable(Math.floor(nx / TILE), Math.floor(ny / TILE), 4); if (!w) continue; nx = (w[0] + 0.5) * TILE; ny = (w[1] + 0.5) * TILE; }
      const col = this.teams[u.team].color;
      this.burst(u.x, u.y, col.light, 7, 14);
      this.effects.push({ type: 'beam', x: u.x, y: u.y, z: 14, x2: nx, y2: ny, z2: 14, color: col.light, t: 0, life: 0.28 });
      u.x = nx; u.y = ny; u.trick = 0; u.flee = null; u.groundT = 0; u.path = null; u.anchor = null; u.born = this.time; // (it pops up, like a new one)
      this.burst(nx, ny, '#ffffff', 5, 14);
      if (u.state === 'move' && u.goal) this.setPath(u, u.goal);
      this.teams[u.team].tricks = (this.teams[u.team].tricks || 0) + 1;
    }
    this.sfx('blink', us[0].x, us[0].y);
  },

  // ---------- what lies on the ground ----------
  addZone(z) {
    z.id = NEXT_ID++; z.t = 0; z.tick = 0;
    this.zones.push(z);
    if (this.peace) return;
    for (const u of this.units) {
      if (u.dead || !this.isEnemy(z.team, u.team) || !this.zoneHits(z, u) || u.flee) continue;
      const T = this.teams[u.team], k = T.ai ? TRICK_AI[T.ai.tricks] : u.team === this.player && this.cfg.help ? TRICK_AI[2] : null;
      if (u.team === this.player && this.onTrickSeen) this.onTrickSeen(z);
      if (k && !u.def.worker && !u.hold && Math.random() < k.dodge) u.flee = { z, at: this.time + k.react * (0.8 + Math.random() * 0.4) };
    }
  },
  /** Is this unit where it lands (m: a little margin)? */
  zoneHits(z, u, m = 0) {
    if (u.air && !z.T.air) return false;
    if (z.kind !== 'strip') return dist(u.x, u.y, z.x, z.y) < z.r + u.radius * 0.6 + m;
    const rx = u.x - z.x, ry = u.y - z.y, along = rx * z.dx + ry * z.dy;
    return along > -u.radius && along < z.len + u.radius && Math.abs(rx * z.dy - ry * z.dx) < z.w + u.radius * 0.7 + m;
  },
  updateZones(dt) {
    for (const z of this.zones) {
      z.t += dt;
      if (z.t < z.delay || z.kind === 'strip') continue;
      const col = this.teams[z.team].color;
      if (!z.landed) {
        z.landed = true;
        const wet = z.T.wet || 1, over = !z.T.thin; // (thin: it does not cover the enemy's colour)
        this.splat(z.x, z.y, z.r * (z.kind === 'rain' ? 0.55 : 0.85) * wet, z.team, over);
        for (let i = 0; i < 6; i++) { const a = Math.random() * TAU, d = z.r * (0.4 + Math.random() * 0.45); this.splat(z.x + Math.cos(a) * d * wet, z.y + Math.sin(a) * d * wet, z.r * 0.3 * wet, z.team, over); this.burst(z.x + Math.cos(a) * d, z.y + Math.sin(a) * d, col.main, 4, 8); }
        this.effects.push({ type: 'wave', x: z.x, y: z.y, r: z.r, t: 0, life: 0.45, color: col.light });
        this.sfx(z.kind === 'rain' ? 'crash' : 'spring', z.x, z.y);
        if (z.kind === 'rain' && !this.peace) {
          const dmg = z.T.dmg * this.dmgMult(z.team); let n = 0;
          for (const u of this.units) if (!u.dead && this.isEnemy(z.team, u.team) && this.zoneHits(z, u)) { this.damage(u, dmg, z.src, z.team); n++; }
          for (const b of this.buildings) if (!b.dead && this.isEnemy(z.team, b.team) && this.distToRect(z.x, z.y, b.rect) < z.r * 0.8) this.damage(b, dmg * 0.6, z.src, z.team);
          this.teams[z.team].trickHits = (this.teams[z.team].trickHits || 0) + n;
        }
      }
      if (z.kind === 'puddle' && !this.peace) {
        z.tick -= dt; const bite = z.tick <= 0; if (bite) z.tick = 0.5;
        for (const u of this.units) if (!u.dead && this.isEnemy(z.team, u.team) && this.zoneHits(z, u)) { u.slowT = 0.25; u.slowK = z.T.slow; if (bite && z.T.dps) this.damage(u, z.T.dps * 0.5, z.src, z.team); }
      }
    }
    if (this.zones.some((z) => z.t >= z.life)) this.zones = this.zones.filter((z) => z.t < z.life);
  },

  // ---------- each unit, before anything else it does. True: it can do nothing else now ----------
  trickTick(u, dt) {
    const T = u.def.trick;
    if (T && u.trick < 1) {
      const on = this.groundOf(u); u.trick = Math.min(1, u.trick + (dt / T.charge) * (on > 0 ? TRICK.own : on < 0 ? TRICK.foe : 1));
      if (u.trick >= 1 && u.team === this.player && this.onTrickReady) this.onTrickReady(u, T);
    }
    if (u.bubble > 0 && ((u.bubbleT -= dt) <= 0)) u.bubble = 0;
    if (u.slowT > 0) u.slowT -= dt;
    if (u.shove) { u.shove.t -= dt; if (u.shove.t <= 0) u.shove = null; else this.moveBy(u, u.shove.x * dt, u.shove.y * dt); }
    if (u.dash) { this.runDash(u, dt); return true; }
    if (u.stunT > 0) { u.stunT -= dt; return true; }
    if (u.flee) {
      const f = u.flee, z = f.z;
      if (z.t >= z.delay + (z.kind === 'puddle' ? z.T.life : 0) || !this.zoneHits(z, u, 10)) { u.flee = null; if (u.state === 'attack' || u.state === 'move') u.path = null; if (u.state === 'move' && u.goal) this.setPath(u, u.goal); return false; }
      if (this.time < f.at) return false;
      let ax, ay;
      if (z.kind === 'strip') { const s = (u.x - z.x) * -z.dy + (u.y - z.y) * z.dx >= 0 ? 1 : -1; ax = -z.dy * s; ay = z.dx * s; } else { const d = dist(u.x, u.y, z.x, z.y); if (d < 1) { ax = 1; ay = 0; } else { ax = (u.x - z.x) / d; ay = (u.y - z.y) / d; } }
      const v = this.speedOf(u) * dt; u.moving = true; this.moveBy(u, ax * v, ay * v);
      return true;
    }
    return false;
  },
  runDash(u, dt) {
    const D = u.dash, T = u.def.trick;
    if (D.wind > 0) { D.wind -= dt; u.anim += dt * 2; return; }
    const step = Math.min(T.speed * dt, D.left), nx = u.x + D.dx * step, ny = u.y + D.dy * step;
    let stop = D.left <= step + 0.01;
    if (!this.map.walkablePx(nx, ny) || nx < 6 || ny < 6 || nx > this.map.pxW - 6 || ny > this.map.pxH - 6) {
      stop = true;
      if (!this.peace) for (const b of this.buildings) if (!b.dead && this.isEnemy(u.team, b.team) && this.distToRect(nx, ny, b.rect) < 20) { this.damage(b, T.dmg * 2 * this.dmgMult(u.team), u); break; }
      this.burst(u.x, u.y, '#ffffff', 8, 12); this.sfx('boing', u.x, u.y);
    } else { u.x = nx; u.y = ny; u.moving = true; }
    D.left -= step; D.p = (D.p || 0) + step;
    if (D.p > 10) { D.p = 0; this.splat(u.x, u.y, T.paint, u.team, true); u.groundT = 0; if (Math.random() < 0.5) this.burst(u.x, u.y, this.teams[u.team].color.main, 2, 5); }
    if (!this.peace) for (const e of this.units) {
      if (e.dead || e.air || D.hit.has(e.id) || !this.isEnemy(u.team, e.team) || e.def.untouchable || dist(u.x, u.y, e.x, e.y) > T.w + e.radius) continue;
      D.hit.add(e.id); this.damage(e, T.dmg * this.dmgMult(u.team), u); this.sfx('bonk', e.x, e.y);
      this.teams[u.team].trickHits = (this.teams[u.team].trickHits || 0) + 1;
      if (e.dead) continue;
      const s = (e.x - u.x) * -D.dy + (e.y - u.y) * D.dx >= 0 ? 1 : -1, k = e.def.heavy ? 0.4 : 1;
      e.stunT = Math.max(e.stunT || 0, T.stun * (e.def.heavy ? 0.5 : 1)); e.flee = null; e.shove = { x: (-D.dy * s + D.dx * 0.4) * 230 * k, y: (D.dx * s + D.dy * 0.4) * 230 * k, t: 0.2 };
      if (e.dash) e.dash = null;
    }
    if (stop) { u.dash = null; u.path = null; this.nextOrder(u); }
  },
});

// ---------- the computer ----------
Object.assign(AI.prototype, {
  /** Twice a second: is there a chance for a trick? */
  useTricks() {
    const g = this.g, K = TRICK_AI[this.tricks];
    if (!K.use || g.peace) return;
    const foes = g.units.filter((e) => !e.dead && g.isEnemy(this.team, e.team) && !e.def.untouchable && !(g.cfg.stealth && g.isHidden(e)));
    if (!foes.length) return;
    const worth = (e) => (e.def.heavy ? 2.2 : e.def.worker ? 0.5 : e.def.cost < 40 ? 0.65 : 1) * (e.stunT > 0 || e.slowT > 0 ? 1.15 : 1);
    const lead = (e, s) => { const p = e.moving && e.path && e.path[e.pathI]; if (!p) return e; const d = dist(e.x, e.y, p.x, p.y) || 1, m = Math.min(d, g.speedOf(e) * s * (this.tricks >= 3 ? 0.8 : 0.4)); return { x: e.x + ((p.x - e.x) / d) * m, y: e.y + ((p.y - e.y) / d) * m }; };
    for (const u of g.units) {
      if (u.team !== this.team || !g.trickReady(u) || u.state === 'trick' || u.stunT > 0 || Math.random() > K.use) continue;
      const T = u.def.trick, R = T.range || 0, near = foes.filter((e) => dist(u.x, u.y, e.x, e.y) < Math.max(R, 200) + 20);
      if (!near.length) continue;
      if (T.kind === 'bubble') {
        const n = g.units.filter((f) => !f.dead && f.team === this.team && dist(f.x, f.y, u.x, u.y) < T.r && (g.time - f.lastHit < 1.2 || f.state === 'attack')).length;
        if (n >= K.want + 0.6) g.doTrick(u, T);
      } else if (T.kind === 'blink') {
        // out of trouble: a hurt one jumps away from whoever is close
        if (this.tricks >= 3 && Math.random() > 0.4) continue; // (nobody is that quick every time)
        if ((u.hp + u.shield) / (u.maxHp + u.maxShield) > 0.32 || g.time - u.lastHit > 1.5) continue;
        const e = near.reduce((a, b) => (dist2(u.x, u.y, b.x, b.y) < dist2(u.x, u.y, a.x, a.y) ? b : a)), d = dist(u.x, u.y, e.x, e.y) || 1;
        g.doBlink([u], T, u.x + ((u.x - e.x) / d) * T.range, u.y + ((u.y - e.y) / d) * T.range);
      } else if (T.kind === 'dash') {
        let best = null, bs = K.want;
        for (const e of near) {
          const d = dist(u.x, u.y, e.x, e.y); if (d < 30 || d > R || e.air) continue;
          const dx = (e.x - u.x) / d, dy = (e.y - u.y) / d, len = clamp(d + 40, 90, R); let s = 0;
          for (const f of near) { if (f.air) continue; const rx = f.x - u.x, ry = f.y - u.y, al = rx * dx + ry * dy; if (al > 0 && al < len + f.radius && Math.abs(rx * dy - ry * dx) < T.w + f.radius * 0.7) s += worth(f); }
          if (s > bs) { bs = s; best = { x: u.x + dx * len, y: u.y + dy * len }; }
        }
        if (best) g.cmdTrick([u], T.id, best.x, best.y);
      } else {
        let best = null, bs = K.want;
        for (const e of near) {
          if (e.air && !T.air) continue; const c = lead(e, T.delay); if (dist(u.x, u.y, c.x, c.y) > R) continue; let s = 0;
          for (const f of near) if ((T.air || !f.air) && dist(c.x, c.y, f.x, f.y) < T.r + f.radius * 0.4) s += worth(f);
          if (g.zones.some((z) => z.team === this.team && dist(z.x, z.y, c.x, c.y) < z.r)) s *= 0.4; // (one is on its way there already)
          if (s > bs) { bs = s; best = c; }
        }
        if (best) g.cmdTrick([u], T.id, best.x, best.y);
      }
    }
  },
});

/** Said once each, when it first comes up: the first time a trick is ready, and the first circle under your feet. */
function trickTips(g) {
  const seen = safeStorageGet('starlite.tricks', {}), P = g.player;
  if (P < 0) return;
  const who = g.teams[P].f.leader, once = (k, text) => { if (seen[k] || g.time - (g.trickSaid || -99) < 6) return; seen[k] = 1; g.trickSaid = g.time; safeStorageSet('starlite.tricks', seen); g.say(who, text); };
  g.onTrickReady = (u, T) => once(T.id, TR('{u} har et triks klart: {t}! Velg den, trykk {k} og pek.', { u: u.def.name, t: TR(T.name), k: typeof App !== 'undefined' && App.input && (!App.input.sc || Pad.on) ? TR('knappen') : T.key }) + ' ' + TR(T.desc));
  g.onTrickSeen = () => once('ring', TR('Se opp! Den røde ringen viser hvor det lander. Gå ut av den!'));
}

/** Small pictures for the buttons. */
const trickIcons = {};
function trickIcon(id, colorKey) {
  const k = id + colorKey; if (trickIcons[k]) return trickIcons[k];
  const cv = document.createElement('canvas'); cv.width = cv.height = 96; const c = cv.getContext('2d'), col = COLORS[colorKey] || COLORS.orange, kind = TRICKS[id].kind;
  c.translate(48, 48); c.scale(1.5, 1.5); c.lineJoin = c.lineCap = 'round';
  const drop = (x, y, s, f = col.main) => { c.beginPath(); c.moveTo(x, y - s * 1.5); c.bezierCurveTo(x + s, y - s * 0.3, x + s, y + s, x, y + s); c.bezierCurveTo(x - s, y + s, x - s, y - s * 0.3, x, y - s * 1.5); c.closePath(); c.fillStyle = f; c.fill(); c.lineWidth = 2.4; c.strokeStyle = OUTLINE; c.stroke(); };
  const oval = (y, rx, ry, f) => Art.ell ? Art.ell(c, 0, y, rx, ry, f, OUTLINE, 2.4) : null;
  if (id === 'lyn') { oval(17, 22, 8, '#c8cbd2'); Art.poly(c, [4, -26, -12, 2, -2, 2, -6, 20, 13, -7, 3, -7, 12, -26], '#ffcf0a', OUTLINE, 2.4); }
  else if (kind === 'rain') { oval(17, 22, 8, col.light); drop(-12, -6, 6); drop(2, 6, 7); drop(14, -8, 6); }
  else if (kind === 'puddle') { oval(8, 25, 13, col.main); c.fillStyle = 'rgba(255,255,255,.7)'; for (const [x, y, r] of [[-9, 5, 4], [6, 10, 3], [10, 2, 2.4]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } drop(0, -14, 5); }
  else if (kind === 'dash') { for (const y of [-12, 0, 12]) Art.line(c, -25, y, -10, y, col.main, 4.5); Art.poly(c, [-6, -8, 6, -8, 6, -18, 25, 0, 6, 18, 6, 8, -6, 8], id === 'hornstorm' ? '#ffcf0a' : col.main, OUTLINE, 2.6); }
  else if (kind === 'blink') { c.setLineDash([4, 5]); c.lineWidth = 3; c.strokeStyle = OUTLINE; c.beginPath(); c.arc(-14, 8, 9, 0, TAU); c.stroke(); c.setLineDash([]); c.beginPath(); c.arc(0, 6, 17, Math.PI * 1.1, Math.PI * 1.75); c.stroke(); Art.poly(c, [14, -20, 17, -10, 27, -7, 17, -4, 14, 6, 11, -4, 1, -7, 11, -10], '#fff6b0', OUTLINE, 2.2); }
  else { c.globalAlpha = 0.55; Art.circ(c, 0, 0, 23, col.light, null); c.globalAlpha = 1; c.lineWidth = 3; c.strokeStyle = OUTLINE; c.beginPath(); c.arc(0, 0, 23, 0, TAU); c.stroke(); Art.poly(c, [0, -11, 3, -3, 11, 0, 3, 3, 0, 11, -3, 3, -11, 0, -3, -3], '#ffffff', OUTLINE, 2); }
  return (trickIcons[k] = cv.toDataURL());
}
