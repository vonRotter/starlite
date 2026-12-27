'use strict';
// The spring race (Kildekamp), a second way to win in free play. Every colour spring you hold runs into your tank, and
// the first full tank wins. (Here they give no crystals: whoever leads must not get the bigger army as well.) Now and
// then a spring bubbles over: for a while it gives four times as much, and afterwards it has rinsed itself clean and belongs to nobody. It is always told beforehand, so both sides know where
// the next fight is. Then the neighbours help the smaller army, yours or the computer's, so that every round is a fight.
//
// Which spring: the middle one first, then the one nearest to whoever is behind, then the middle one again, and so on.
// (Painting over all the enemy's buildings still wins, but takes longer than the tank does.)

const RACE = {
  goal: 100,
  rate: 0.12,    // what one spring gives a second,
  hot: 4,        // and this many times as much while it bubbles over
  first: 60,     // when the first one starts,
  every: 62,     // how long from one to the next,
  warn: 18,      // how long before it is told,
  last: 32,      // and how long it lasts
  band: 520,     // what the little army is worth (in crystals) that each side starts with: the race is on at once
  help: 0.92,    // when a spring has rinsed itself, the smaller army gets help until it is this large beside the larger
  helpMax: 1500, // (but not more than this at once)
  price: { stjerne: 0.94, summ: 1.12, krystall: 1.38, graa: 1.05 }, // what an equally strong army costs (measured: every people against every other, on all five maps)
};

Object.assign(Game.prototype, {
  startRace() {
    this.race = { tank: this.teams.map(() => 0), hot: null, at: RACE.first, n: 0, told: {} };
    for (const t of this.teams) {
      const b = this.buildings.find((x) => x.team === t.id); if (!b) continue;
      const dx = Math.sign(this.map.pxW / 2 - b.x), dy = Math.sign(this.map.pxH / 2 - b.y);
      this.spawnBuildingNear(t.id, t.f.builds[0], b.tx + (dx > 0 ? 6 : -5), b.ty);
      this.spawnBuildingNear(t.id, t.f.builds[1], b.tx, b.ty + (dy > 0 ? 6 : -5));
      this.sendBand(t.id, RACE.band);
    }
  },
  /** How strong the fighters of a side are, in crystals (two friends: on average, so that a helper is a real help). */
  sideArmy(team) { return 1 / this.teams.filter((t) => !this.isEnemy(team, t.id)).length * this.units.reduce((n, u) => n + (u.def.dmg && !u.dead && !this.isEnemy(team, u.team) ? u.def.cost / RACE.price[this.teams[u.team].faction] : 0), 0); },
  /** A little army worth so many crystals, at home: everybody's is worth the same, few who are strong or many who are not. */
  sendBand(team, value) {
    const f = this.teams[team].f, b = this.buildings.find((x) => x.team === team && !x.dead && x.def.isBase) || this.buildings.find((x) => x.team === team && !x.dead); if (!b) return 0;
    const fight = f.builds.slice(0, 2).flatMap((k) => BUILDINGS[k].trains || []).filter((k) => !UNITS[k].heavy), brush = fight.find((k) => UNITS[k].painter), list = fight.filter((k) => k !== brush);
    let left = value * RACE.price[this.teams[team].faction], n = 0;
    for (let i = 0; i < 40 && this.unitCount(team) < UNIT_CAP; i++) {
      // a painter first, then the others in turn, each as long as there is enough for it
      const k = n === 0 || n === 6 ? brush : list[i % list.length], cost = UNITS[k].cost;
      if (cost > left) { if (list.every((q) => UNITS[q].cost > left)) break; continue; }
      if (this.spawnFrom(b, k, true)) { left -= cost; n++; } else break;
    }
    return n;
  },
  /** Friends fill the same tank: the one that belongs to the first of them. */
  tankOf(team) { return this.teams.findIndex((t) => (this.teams[team].side >> t.id) & 1); },
  tank(team) { return this.race.tank[this.tankOf(team)]; },
  rivalOf(team) { return this.teams.find((t) => this.isEnemy(team, t.id)).id; },

  /** The spring that bubbles over next. */
  nextHot() {
    const mid = { x: this.map.pxW / 2, y: this.map.pxH / 2 }, near = (p) => dist(p.x, p.y, mid.x, mid.y), S = this.springs.slice().sort((a, b) => near(a) - near(b));
    if (this.race.n % 2 === 0) return S[0];
    const sides = S.slice(1), a = 0, b = this.rivalOf(0), behind = this.tank(a) <= this.tank(b) ? a : b, home = this.buildings.find((x) => x.team === behind && !x.dead);
    if (!sides.length || !home) return S[0];
    return sides.sort((p, q) => dist(p.x, p.y, home.x, home.y) - dist(q.x, q.y, home.x, home.y))[0];
  },

  updateRace(dt) {
    const R = this.race, P = this.player;
    for (const p of this.springs) if (p.owner >= 0) R.tank[this.tankOf(p.owner)] += RACE.rate * (R.hot && R.hot.p === p && R.hot.on ? RACE.hot : 1) * dt;
    if (!R.hot && this.time >= R.at - RACE.warn) {
      R.hot = { p: this.nextHot(), on: false, from: R.at, to: R.at + RACE.last }; R.n++;
      if (P >= 0) { this.msg(TR('Snart bobler en fargekilde over! Se på det lille kartet.'), 'good'); this.sfx('spring'); }
    }
    const h = R.hot;
    if (h && !h.on && this.time >= h.from) {
      h.on = true;
      this.effects.push({ type: 'wave', x: h.p.x, y: h.p.y, r: 260, t: 0, life: 1.1, color: '#ffffff' });
      this.sfx('done');
      if (P >= 0) this.msg(TR('Kilden bobler over! Den gir fire ganger så mye nå.'), 'good');
    }
    if (h && h.on && this.time >= h.to) {
      const p = h.p;
      for (let i = 0; i < 60; i++) { const a = i * 2.39996, d = Math.sqrt(i / 60) * (p.r + 14); this.paint.wash(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 26); }
      this.effects.push({ type: 'wave', x: p.x, y: p.y, r: p.r + 40, t: 0, life: 0.8, color: '#dff4ff' });
      this.burst(p.x, p.y, '#ffffff', 26, 20); this.sfx('spring', p.x, p.y);
      if (P >= 0) this.msg(TR('Kilden har skylt seg ren. Nå er den ledig igjen.'), 'info');
      R.hot = null; R.at = h.from + RACE.every;
      // the neighbours even it out: what has been won so far counts, but the next fight is a real one again
      const a = 0, b = this.rivalOf(0), A = this.sideArmy(a), B = this.sideArmy(b), less = A < B ? a : b, lack = RACE.help * Math.max(A, B) - Math.min(A, B);
      if (lack > 60 && this.sendBand(less, Math.min(RACE.helpMax, lack)) && P >= 0) {
        this.msg(TR(this.isEnemy(P, less) ? 'Naboene hjelper den minste hæren: Motstanderen får flere enheter.' : 'Naboene hjelper den minste hæren: Du får flere enheter!'), this.isEnemy(P, less) ? 'info' : 'good');
      }
    }
    if (P >= 0) for (const [who, key, text, kind] of [[P, 'us', 'Tanken din er snart full!', 'good'], [this.rivalOf(P), 'them', 'Motstanderens tank er snart full! Ta kildene!', 'alert']]) {
      if (this.tank(who) >= RACE.goal * 0.8 && !R.told[key]) { R.told[key] = true; this.msg(TR(text), kind); }
    }
  },

  /** Somebody's tank is full. (Both in the same moment: the fuller one.) */
  checkRace() {
    const a = this.player >= 0 ? this.player : 0, b = this.rivalOf(a), A = this.tank(a), B = this.tank(b);
    if (Math.max(A, B) < RACE.goal) return;
    const won = A >= B;
    if (this.player < 0) { this.end({ winner: won ? a : b }); return; }
    if (won) this.end('win');
    else this.fail(TR('Motstanderen fylte tanken sin først. Mal rundt kildene, og vær framme når en av dem bobler over.'));
  },
});

// ---------- the computer ----------
Object.assign(AI.prototype, {
  /**
   * In the spring race the army weighs the springs against each other: what one is worth (four times as much when it
   * bubbles over, or soon will), how strong the enemy is there, and how far it is. So it goes where the enemy is thin,
   * and gathers at home first when the enemy is stronger everywhere: an army that comes one by one is lost one by one.
   */
  thinkRace(army, blds) {
    const g = this.g, L = this.paint, home = blds[0], R = g.race;
    if (L === 0) this.thinkSprings(army, blds); // (the gentle levels take springs that are free)
    if (!home || g.time < Math.min(this.diff.firstAttack * 0.12, 60) || this.diff.firstAttack === Infinity) return;
    const mine = (p) => p.owner >= 0 && !!((g.teams[this.team].side >> p.owner) & 1);
    const worth = (us) => us.reduce((n, u) => n + u.def.cost * (0.35 + 0.65 * (u.hp + u.shield) / (u.maxHp + u.maxShield)), 0);
    const well = army.filter((u) => !u.tired), free = well.filter((u) => u.state !== 'attack' && u.state !== 'trick');
    if (!free.length) return;
    let cx = 0, cy = 0; for (const u of well) { cx += u.x; cy += u.y; } cx /= well.length; cy /= well.length;
    // the harder levels are there before it starts, the gentle ones come when it bubbles
    const h = R.hot, hot = h && (h.on ? h.to - g.time > 6 : g.time > h.from - [0, 4, 13, 17][L]) ? h.p : null;
    const foes = g.units.filter((u) => u.def.dmg && g.isEnemy(this.team, u.team)), force = worth(well);
    let goal = null, best = 0;
    for (const p of g.springs) {
      // (who is near counts, and half of who can be there soon)
      const there = foes.reduce((n, u) => { const d = dist(u.x, u.y, p.x, p.y); return n + (d < 330 ? 1 : d < 800 ? 0.5 : 0) * worth([u]); }, 0), odds = force / (force + there * 1.15 + 1);
      if (L >= 2 && odds < (p === hot ? 0.4 : 0.48)) continue; // too strong for us right now
      const v = (p === hot ? RACE.hot : 1) * (mine(p) ? (there > 0 ? 0.9 : p === hot ? 0.8 : 0.3) : 1) * (L >= 1 ? odds * odds : 1) / (1 + dist(p.x, p.y, cx, cy) / 1400) * (p.id === this.raceGoal ? 1.25 : 1);
      if (v > best) { best = v; goal = p; }
    }
    if (!goal) { // stronger everywhere: wait at home until we are more
      this.raceGoal = null;
      const out = free.filter((u) => !(u.duty === 'home' && u.state !== 'idle') && dist(u.x, u.y, home.x, home.y) > 330);
      for (const u of out) { u.duty = 'home'; u.pace = 0; }
      if (out.length) g.cmdMove(out, home.x + 60, home.y + 60, L < 3);
      return;
    }
    if (free.length < (goal === hot ? 1 : [3, 2, 3, 3][L]) && this.raceGoal !== goal.id) return;
    this.raceGoal = goal.id;
    // one painter and a friend look after another free spring meanwhile
    if (L >= 2 && well.length >= 7 && !this.errand) {
      const q = g.springs.filter((p) => p !== goal && !mine(p) && !foes.some((u) => dist(u.x, u.y, p.x, p.y) < 300)).sort((a, b) => dist2(a.x, a.y, cx, cy) - dist2(b.x, b.y, cx, cy))[0], brush = q && free.find((u) => u.def.painter);
      if (brush) { this.errand = { p: q, us: [brush, ...free.filter((u) => u !== brush && !u.def.painter).slice(0, 1)], until: g.time + 25 }; g.cmdPaint(this.errand.us, q.x, q.y, false, q.r); }
    }
    if (this.errand && (g.time > this.errand.until || mine(this.errand.p))) this.errand = null;
    const away = this.errand ? this.errand.us : [];
    const go = free.filter((u) => !away.includes(u) && dist(u.x, u.y, goal.x, goal.y) > goal.r * 1.1 && !(u.duty === goal.id && u.state !== 'idle'));
    const brush = go.filter((u) => u.def.painter), rest = go.filter((u) => !u.def.painter);
    for (const u of go) u.duty = goal.id;
    if (rest.length) this.march(rest, goal.x, goal.y);
    if (brush.length) this.march(brush, goal.x, goal.y);
    // whoever has come paints it, as long as it is not ours
    if (!mine(goal)) { const on = free.filter((u) => u.state === 'idle' && !go.includes(u) && !away.includes(u)); if (on.length) g.cmdPaint(on, goal.x, goal.y, false, goal.r); }
  },
});
