// Balance check: a stand-in player plays every campaign mission and reports whether it wins and how long it takes.
// Missions with a base are played by the game's own computer opponent on the player's side ("lett" and "middels"); the
// two missions without a base (3 and 6) have small scripted players below: a careful one and a careless one. In
// mission 4 the careless one ignores the light wells, and has to lose.
// Usage: node tests/campaign.js [comma separated mission numbers] [runs]
// Fails if a mission cannot be won by any stand-in, or if the careless one does as well as the careful one.
const { serve, launch } = require('./serve');

const only = process.argv[2] ? process.argv[2].split(',').map(Number) : null;
const runs = parseInt(process.argv[3] || '3', 10);

/** In the page: the scripted players. Each returns a function that is called every tick. */
function bots() {
  const units = (g, type) => g.units.filter((u) => u.team === 0 && (!type || u.type === type));
  // Mission 6: rollers drive the road leg by leg, soldiers go first. good = takes the calm southern ford second and the springs.
  const road = (g, good) => {
    const T = (x, y) => ({ x: x * 32 + 16, y: y * 32 + 16 });
    const legs = good ? [T(14, 19), T(22, 24), T(27, 25), T(33, 24), T(40, 19), T(48, 23), T(54, 24), T(60, 23), T(65, 19), T(70, 12), T(75, 8)]
      : [T(75, 8)];
    let leg = 0, t = 0;
    return (dt) => {
      t -= dt; if (t > 0 || !legs[leg]) return; t = 1;
      const rollers = units(g, 'rullebil'), army = units(g, 'malersoldat'), goal = legs[leg], glim = g.friend.u;
      if (!good) { if (!g.bot) { g.bot = 1; g.cmdMove(units(g), goal.x, goal.y, false); } return; }
      const next = legs[leg + 1] || goal;
      const foe = g.units.some((u) => u.team === 1 && !u.air && dist(u.x, u.y, goal.x, goal.y) < 260);
      const near = rollers.length ? Math.min(...rollers.map((r) => dist(r.x, r.y, goal.x, goal.y))) : 0;
      // is the road still whole behind us? If Glim waits, a roller paints back towards it.
      if (g.friend.wait > 5 && rollers.length && dist(glim.x, glim.y, rollers[0].x, rollers[0].y) > 260) {
        const r = rollers[0];
        if (r.state === 'idle') g.cmdMove([r], glim.x, glim.y, false);
        if (dist(r.x, r.y, glim.x, glim.y) < 60) g.friend.wait = 0;
        return;
      }
      for (const u of army) if (u.state === 'idle' && dist(u.x, u.y, goal.x, goal.y) > 90) g.cmdMove([u], goal.x, goal.y, true);
      if (!foe) for (const r of rollers) if (r.state === 'idle' && dist(r.x, r.y, goal.x, goal.y) > 50) g.cmdMove([r], goal.x, goal.y, false);
      if (near < 60 && !foe) {
        const p = g.springs.find((s) => dist(s.x, s.y, goal.x, goal.y) < 60);
        if (p && p.owner !== 0) { for (const u of units(g)) if (u.state === 'idle') g.cmdPaint([u], p.x, p.y, false, p.r); return; }
        leg++;
        void next;
      }
    };
  };
  // Mission 3: snails paint, everybody freezes when a guard is close. bad = never stops to hide.
  const sneak = (g, good) => {
    let t = 0;
    return (dt) => {
      t -= dt; if (t > 0) return; t = 0.25;
      const us = units(g), snails = us.filter((u) => u.type === 'spyttsnegl'), rest = us.filter((u) => u.type !== 'spyttsnegl');
      if (!snails.length) return;
      const lit = g.springs.filter((p) => p.owner !== 0);
      const at = snails[0];
      lit.sort((a, b) => dist2(a.x, a.y, at.x, at.y) - dist2(b.x, b.y, at.x, at.y));
      const goal = lit[0] || { x: g.heart.x, y: g.heart.y, r: 150 };
      const guards = g.units.filter((u) => u.team === 1);
      if (!good) { for (const u of us) if (u.state === 'idle') g.cmdPaint([u], goal.x, goal.y, false, goal.r || 150); return; }
      // The beetles wait, hidden, at the light that was lit last, and all jump on a guard that has seen a snail. The
      // snails always stand on their own trail, so stopping is enough to hide.
      const hunter = guards.find((x) => x.state === 'attack' && us.some((u) => dist(u.x, u.y, x.x, x.y) < 220));
      const done = g.springs.filter((p) => p.owner === 0).sort((a, b) => dist2(a.x, a.y, goal.x, goal.y) - dist2(b.x, b.y, goal.x, goal.y))[0];
      for (const u of rest) {
        if (hunter && dist(u.x, u.y, hunter.x, hunter.y) < 420) { if (u.state !== 'attack') g.cmdMove([u], hunter.x, hunter.y, true); }
        else if (done && u.state === 'idle' && dist(u.x, u.y, done.x, done.y) > 80 && !guards.some((x) => dist(x.x, x.y, done.x, done.y) < 160)) g.cmdMove([u], done.x + (Math.random() - 0.5) * 60, done.y + (Math.random() - 0.5) * 60, false);
      }
      for (const u of snails) {
        const danger = guards.some((x) => dist(u.x, u.y, x.x, x.y) < g.sightOf(x) + 60);
        if (danger) { if (u.state !== 'idle' && u.state !== 'attack') g.cmdStop([u]); }
        else if (u.state === 'idle') g.cmdPaint([u], goal.x, goal.y, false, goal.r || 150);
      }
    };
  };
  // Mission 3 the patient way: one snail at a time, everybody else stays hidden, and it stands still when a guard is near.
  const ghost = (g) => {
    let t = 0;
    return (dt) => {
      t -= dt; if (t > 0) return; t = 0.1;
      const snails = units(g, 'spyttsnegl'), d = (a, b) => dist(a.x, a.y, b.x, b.y);
      if (!snails.length) return;
      const goals = g.springs.filter((p) => p.owner !== 0);
      let best = null;
      for (const p of goals.length ? goals : [{ x: g.heart.x, y: g.heart.y, r: 150 }]) for (const u of snails) { const k = d(u, p) - (u === g.sneaker ? 60 : 0); if (!best || k < best.k) best = { k, u, p }; }
      const u = g.sneaker = best.u;
      for (const o of snails) if (o !== u && o.state !== 'idle') g.cmdStop([o]);
      const near = g.units.some((x) => x.team === 1 && d(u, x) < g.sightOf(x) + g.PATIENCE);
      if (near) { if (u.state !== 'idle') g.cmdStop([u]); }
      else if (u.state === 'idle') g.cmdPaint([u], best.p.x, best.p.y, false, best.p.r);
    };
  };
  window.BOTS = { 3: sneak, 6: road };
  window.playMission = (id, level, limit = 1500) => {
    const cfg = missionById(id).setup();
    cfg.mission = id;
    const g = new Game(cfg);
    let tick = null;
    if (level === 'patient') { g.PATIENCE = 45; tick = ghost(g); }
    else if (BOTS[id]) tick = BOTS[id](g, level === 'middels');
    else g.teams[0].ai = new AI(g, 0, level === 'careless' ? 'lett' : level, { attack: !g.peace && id !== 4, springsAt: level === 'careless' ? Infinity : 40 });
    while (!g.over && g.time < limit) { if (tick) tick(1 / 30); g.update(1 / 30); }
    return g;
  };
}

(async () => {
  const server = await serve();
  const browser = await launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message + '\n' + e.stack));
  await page.goto(server.url);
  await page.waitForFunction(() => typeof App !== 'undefined' && App.game, null, { timeout: 60000 });
  await page.evaluate(() => { App.frame = () => {}; });
  await page.evaluate(bots);
  const all = [];
  const play = (level, only, runs) => page.evaluate(([level, only, runs]) => {
      const out = [];
      for (const id of MISSION_ORDER) {
        if (only && !only.includes(id)) continue;
        for (let run = 0; run < runs; run++) {
          const g = playMission(id, level);
          out.push({ level: BOTS[id] ? (level === 'middels' ? 'careful' : 'careless') : level, mission: id, title: missionById(id).title, run, result: g.result, time: Math.round(g.time), lost: g.teams[0].lost, killed: g.teams[0].killed,
            paint: Math.round(g.paint.coverage(0) * 100), goals: g.objectives.filter((o) => o.done).length + '/' + g.objectives.length, stars: g.starsWon ? (g.result === 'win' ? 1 : 0) + g.starsWon.map(Number).join('') : '', soldiers: g.teams[0].fallen });
        }
      }
      return out;
  }, [level, only, runs]);
  for (const level of ['lett', 'middels']) {
    const res = await play(level, only, runs);
    console.table(res);
    all.push(...res);
  }
  // Mission 4 once more, by somebody who builds and fights but leaves the light wells alone.
  if (!only || only.includes(4)) {
    const res = await page.evaluate((runs) => Array.from({ length: runs }, (_, run) => { const g = playMission(4, 'careless'); return { level: 'careless', mission: 4, title: missionById(4).title, run, result: g.result, time: Math.round(g.time), charge: Math.round(g.charge) }; }), runs);
    console.table(res);
    all.push(...res);
    if (res.some((r) => r.result === 'win')) errors.push('mission 4 was won without the light wells');
  }
  if (!only || only.includes(3)) {
    const res = await page.evaluate((runs) => Array.from({ length: Math.max(8, runs) }, (_, run) => { const g = playMission(3, 'patient', 500); return { level: 'patient', mission: 3, title: missionById(3).title, run, result: g.result, time: Math.round(g.time), stars: g.starsWon ? 1 + g.starsWon.map(Number).join('') : '' }; }), runs);
    console.table(res);
    all.push(...res);
    if (!res.some((r) => /^11/.test(r.stars))) errors.push('mission 3: nobody got through unseen');
  }
  for (const id of new Set(all.map((r) => r.mission))) {
    const rs = all.filter((r) => r.mission === id);
    if (!rs.some((r) => r.result === 'win')) errors.push(`mission ${id} was never won`);
    const wins = (l) => rs.filter((r) => r.level === l && r.result === 'win').length;
    const noGain = () => rs.some((r) => r.level === 'careless') && wins('careless') >= wins('careful') + wins('middels');
    // (three games of each can go either way by luck: nine more of each before it counts)
    if (noGain()) for (const level of ['lett', 'middels']) rs.push(...await play(level, [id], 9));
    if (noGain()) errors.push(`mission ${id}: care does not pay (${wins('careful') + wins('middels')} wins against ${wins('careless')})`);
  }
  await browser.close();
  server.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  console.log('OK: every mission can be won');
})();
