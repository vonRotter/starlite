// The paint rules, one check each, and the measure that matters: the same army on its own colour, on bare ground, and
// on the enemy's colour. Usage: node tests/paint.js [fights per case]
const { serve, launch } = require('./serve');

(async () => {
  const n = parseInt(process.argv[2] || '16', 10);
  const server = await serve(), browser = await launch();
  const page = await browser.newPage({ locale: 'nb-NO' });
  let failed = 0;
  const check = (ok, what, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${extra !== '' ? `  (${extra})` : ''}`); if (!ok) failed++; };
  page.on('pageerror', (e) => check(false, 'page error', e.message + '\n' + e.stack));
  await page.goto(server.url);
  await page.waitForFunction(() => typeof App !== 'undefined' && App.game, null, { timeout: 60000 });
  await page.evaluate(() => {
    App.frame = () => {}; // no drawing while we measure
    // An open field without bases; both sides are there but nothing thinks for them.
    window.field = (a = 'stjerne', b = 'graa', more = {}) => new Game(Object.assign({
      map: { w: 40, h: 28, seed: 5, theme: 'eng', density: 0 },
      teams: [{ faction: a, color: 'orange', isPlayer: true, noDefeat: true }, { faction: b, color: 'blue', noDefeat: true }],
      objectives: [{ type: 'custom', check: () => false }],
    }, more));
    window.cover = (g, team) => { for (let y = 0; y < g.map.pxH; y += 30) for (let x = 0; x < g.map.pxW; x += 30) g.splat(x, y, 26, team, true); };
    window.run = (g, s) => { for (let i = 0; i < s * 30 && !g.over; i++) g.update(1 / 30); };
  });

  // --- the rules, one by one
  const r = await page.evaluate(() => {
    const o = {};
    // speed on own, bare and enemy paint
    const pace = (team) => { const g = field(); if (team >= 0) cover(g, team); const u = g.spawnUnit(0, 'malersoldat', 200, 400); g.cmdMove([u], 900, 400); run(g, 4); return u.x - 200; };
    o.pace = [pace(0), pace(-1), pace(1)].map(Math.round);
    // damage taken and given
    const hurt = (team, type = 'graabot') => { const g = field(); if (team >= 0) cover(g, team); const u = g.spawnUnit(1, type, 400, 400), s = g.spawnUnit(0, 'malersoldat', 300, 400); u.hp = u.maxHp = 1000; g.damage(u, 100, s); return 1000 - u.hp; };
    o.taken = [hurt(1), hurt(-1), hurt(0)]; o.takenAir = [hurt(1, 'taakesky'), hurt(0, 'taakesky')];
    const hit = (team) => { const g = field(); if (team >= 0) cover(g, team); const s = g.spawnUnit(0, 'malersoldat', 300, 400), t = g.spawnUnit(1, 'graabot', 380, 400); g.fire(s, t); return +g.projectiles[0].dmg.toFixed(2); };
    o.given = [hit(0), hit(-1), hit(1)];
    // rest
    const rest = (team, fac = 'stjerne', type = 'malersoldat', quiet = -99) => { const g = field(fac); if (team >= 0) cover(g, team); const u = g.spawnUnit(0, type, 300, 400); u.hp = 20; u.lastHit = quiet; run(g, 2); return +(u.hp - 20).toFixed(1); };
    o.rest = [rest(0), rest(-1), rest(1), rest(0, 'stjerne', 'malersoldat', 0)];
    o.restSumm = [rest(0, 'summ', 'sprettbille'), rest(-1, 'summ', 'sprettbille'), rest(0, 'summ', 'sprettbille', 0)]; // (a snail that stands still paints its own puddle)
    const shield = (team) => { const g = field('krystall'); if (team >= 0) cover(g, team); const u = g.spawnUnit(0, 'lysvokter', 300, 400); u.shield = 0; run(g, 2); return Math.round(u.shield); };
    o.shield = [shield(0), shield(-1), shield(1)];
    // who paints over whom
    const over = (type) => { const g = field(type === 'stjerneseiler' ? 'krystall' : type === 'spyttsnegl' ? 'summ' : 'stjerne'); cover(g, 1); const b = g.paint.counts[1]; const u = g.spawnUnit(0, type, 200, 400); g.cmdMove([u], 700, 400); run(g, 5); return b - g.paint.counts[1]; };
    o.over = { malersoldat: over('malersoldat'), rullebil: over('rullebil'), spyttsnegl: over('spyttsnegl'), stjerneseiler: over('stjerneseiler') };
    // building: on own colour yes, on bare ground no, on the enemy's no
    const g = field(); g.teams[0].crystals = 9999;
    o.bare = g.canPlace(0, 'kaserne', 10, 10);
    g.paint.fill(12 * 32, 12 * 32, 110, 0, '#f80', true); o.own = g.canPlace(0, 'kaserne', 10, 10);
    g.paint.fill(12 * 32, 12 * 32, 110, 1, '#00f', true); o.foe = g.canPlace(0, 'kaserne', 10, 10);
    // a finished building keeps its ground painted, but not while it is being hit
    const g2 = field(); const b = g2.spawnBuilding(0, 'kaserne', 10, 10, true); cover(g2, 1);
    const near = () => +g2.paint.share(b.x, b.y, g2.paintRadius(b), 1).own.toFixed(2);
    o.soak = [near()]; for (let i = 0; i < 10; i++) { b.lastHit = g2.time; run(g2, 1); } o.soak.push(near()); run(g2, 60); o.soak.push(near());
    // a painter that stops makes a puddle to stand in; a soldier does not
    const puddle = (type) => { const g = field(type === 'spyttsnegl' ? 'summ' : 'stjerne'); cover(g, 1); const u = g.spawnUnit(0, type, 300, 300); run(g, 2); return g.groundOf(u); };
    o.puddle = [puddle('spyttsnegl'), puddle('rullebil'), puddle('malersoldat')];
    // the paint order: a soldier colours bare ground, a painter also the enemy's
    const job = (type, foe) => { const g = field(); if (foe) cover(g, 1); const u = g.spawnUnit(0, type, 300, 300); g.cmdPaint([u], 500, 420); run(g, 45); return { share: +g.paint.share(500, 420, 90, 1).own.toFixed(2), state: u.state }; };
    o.job = { soldierBare: job('malersoldat'), soldierFoe: job('malersoldat', true), rollerFoe: job('rullebil', true) };
    // springs
    const g3 = field('stjerne', 'graa', { map: { w: 40, h: 28, seed: 5, theme: 'eng', density: 0, springs: [{ tx: 20, ty: 14 }] } });
    const p = g3.springs[0]; o.spring = [p.owner]; const u = [g3.spawnUnit(0, 'rullebil', 500, 420), g3.spawnUnit(0, 'malersoldat', 500, 450)];
    g3.cmdAttack(u, p); run(g3, 40); o.spring.push(p.owner); const c0 = g3.teams[0].crystals; run(g3, 10); o.springPays = Math.round(g3.teams[0].crystals - c0);
    g3.paint.fill(p.x, p.y, 100, 1, '#00f', true); run(g3, 1); o.spring.push(p.owner);
    // the first painter always fits, also when the army is full of soldiers
    const g6 = field('stjerne'), ws = g6.spawnBuildingNear(0, 'verksted', 10, 8); while (g6.unitCount(0) < UNIT_CAP) g6.spawnUnit(0, 'malersoldat', 600, 300 + g6.unitCount(0)); g6.teams[0].crystals = 5000;
    o.full = [g6.cmdTrain(ws, 'ballongflyer'), g6.cmdTrain(ws, 'rullebil'), g6.cmdTrain(ws, 'rullebil')];
    // a builder starts from round the corner; a place nobody can reach is given up, and paid back
    const plan = (tx, ty, walls) => {
      const g = field('stjerne'), x = tx * TILE + 16, y = ty * TILE + 16, w = g.spawnUnit(0, 'byggebot', x, y); cover(g, 0); g.spawnBuildingNear(0, 'stjernestasjon', 14, 14); g.teams[0].crystals = 1000;
      const err = g.cmdBuild(0, 'kaserne', 10, 10, w), b = g.buildings.find((e) => e.type === 'kaserne'); if (err) return err;
      for (const [i, j] of walls) g.map.occupy(i, j, 1, 1, 1);
      w.x = x; w.y = y; w.path = null; const paid = g.teams[0].crystals; run(g, 7);
      return [b.started, b.dead, Math.round((g.teams[0].crystals - paid) / b.def.cost)].join();
    };
    o.corner = plan(9, 9, [[10, 9], [9, 10]]);
    o.nowhere = plan(5, 5, [[4, 4], [5, 4], [6, 4], [4, 5], [6, 5], [4, 6], [5, 6], [6, 6]]);
    // rain washes
    const g4 = field(); cover(g4, 0); const c1 = g4.paint.counts[0]; g4.addCloud({ x: -100, y: 400, r: 120, vx: 60, vy: 0 }); run(g4, 20); o.rain = [+g4.paint.share(600, 400, 80, 1).own.toFixed(2), +(g4.paint.counts[0] / c1).toFixed(2)];
    // canvas and grid agree: count painted pixels at cell centres
    const g5 = field(); for (let i = 0; i < 200; i++) g5.splat(100 + (i * 97) % 1000, 100 + (i * 53) % 700, 8 + i % 30, i % 2, i % 3 > 0);
    const px = g5.paint.ctx.getImageData(0, 0, g5.paint.canvas.width, g5.paint.canvas.height), P = g5.paint; let same = 0, all = 0;
    for (let y = 0; y < P.gh; y++) for (let x = 0; x < P.gw; x++) { const i = ((y * 16 + 8) * 0.5 * px.width + (x * 16 + 8) * 0.5) * 4; const seen = px.data[i + 3] < 128 ? -1 : px.data[i] > 128 ? 0 : 1; all++; if (seen === P.grid[y * P.gw + x]) same++; }
    o.agree = +(same / all).toFixed(3);
    return o;
  });
  check(r.pace[0] > r.pace[1] * 1.2 && r.pace[2] < r.pace[1] * 0.88, 'faster on your own colour, slower on the enemy\'s', r.pace.join(' / '));
  check(r.taken[0] === 75 && r.taken[1] === 100 && r.taken[2] === 100, 'your own colour softens hits by a quarter', r.taken.join(' / '));
  check(r.takenAir[0] === 100 && r.takenAir[1] === 100, 'flyers get nothing from the ground');
  check(r.given[0] === r.given[1] && Math.abs(r.given[2] / r.given[0] - 0.8) < 0.01, 'on the enemy\'s colour you hit 20 % weaker', r.given.join(' / '));
  check(r.rest[0] > 7 && r.rest[1] === 0 && r.rest[2] === 0 && r.rest[3] === 0, 'units recover on their own colour once nobody hits them', r.rest.join(' / '));
  check(r.restSumm[0] > r.restSumm[1] && r.restSumm[1] > 2 && r.restSumm[2] > r.restSumm[1], 'the Buzzers heal everywhere, best at home, also in a fight', r.restSumm.join(' / '));
  check(r.shield[0] > 0 && r.shield[1] > 0 && r.shield[2] === 0, 'shields do not charge on the enemy\'s colour', r.shield.join(' / '));
  check(r.over.malersoldat < 5 && r.over.rullebil > 25 && r.over.spyttsnegl > 15 && r.over.stjerneseiler > 30, 'only painters paint over the enemy\'s colour', JSON.stringify(r.over));
  check(/egen farge/.test(r.bare) && r.own === null && /Fiendens farge/.test(r.foe), 'you build on your own colour only', [r.bare, r.own, r.foe].join(' | '));
  check(r.soak[0] === 0 && r.soak[1] === 0 && r.soak[2] > 0.6, 'a building paints its ground, but not under fire', r.soak.join(' / '));
  check(r.puddle.join() === '1,1,-1', 'a painter that stops stands in its own colour', r.puddle.join(' / '));
  check(r.job.soldierBare.share > 0.7 && r.job.soldierFoe.share < 0.1 && r.job.rollerFoe.share > 0.8, '"Paint here" colours the circle', JSON.stringify(r.job));
  check(r.spring[0] === -1 && r.spring[1] === 0 && r.spring[2] === 1 && r.springPays >= 10, 'a spring follows the paint and pays', JSON.stringify([r.spring, r.springPays]));
  check(!!r.full[0] && r.full[1] === null && !!r.full[2], 'with 60 soldiers and no painter, one painter still fits', JSON.stringify(r.full));
  check(r.corner === 'true,false,0', 'a builder starts from round the corner of the place', r.corner);
  check(r.nowhere === 'false,true,1', 'a place nobody can reach is given up and paid back', r.nowhere);
  check(r.rain[0] < 0.5 && r.rain[1] > 0.6, 'rain washes the paint away where it passes, and only there', r.rain.join(' / '));
  check(r.agree > 0.9, 'what you see is what counts (canvas and grid agree)', r.agree);

  // --- the same army on three grounds
  const rows = await page.evaluate((n) => {
    const armies = { stjerne: ['malersoldat', 8, 'rullebil', 2], summ: ['sprettbille', 10, 'spyttsnegl', 3], krystall: ['lysvokter', 4, 'glimtskytter', 3], graa: ['stovdott', 8, 'graabot', 4] };
    const value = (g, t) => g.units.filter((u) => u.team === t).reduce((s, u) => s + u.def.cost * (u.hp + u.shield) / (u.maxHp + u.maxShield), 0);
    const fight = (f, ground) => {
      const g = field(f, f); if (ground >= 0) cover(g, ground);
      const A = armies[f], x0 = 400, x1 = 880, start = [0, 0];
      for (const t of [0, 1]) { const us = []; for (let k = 0; k < A.length; k += 2) for (let i = 0; i < A[k + 1]; i++) us.push(g.spawnUnit(t, A[k], (t ? x1 : x0) + (t ? 1 : -1) * k * 25, 300 + i * 28 + k * 9)); start[t] = value(g, t); g.cmdMove(us, t ? x0 : x1, 440, true); }
      while (g.time < 120 && g.units.some((u) => u.team === 0) && g.units.some((u) => u.team === 1)) g.update(1 / 30);
      return [value(g, 0) / start[0], value(g, 1) / start[1]];
    };
    return Object.keys(armies).map((f) => {
      const row = { army: f };
      for (const [name, ground] of [['own', 0], ['bare', -1], ['enemy', 1]]) {
        let w = 0, left = 0;
        for (let k = 0; k < n; k++) { const [a, b] = fight(f, ground); if (a > b) w++; left += a; }
        row[name + ' wins %'] = Math.round((100 * w) / n); row[name + ' left %'] = Math.round((100 * left) / n);
      }
      return row;
    });
  }, n);
  console.table(rows);
  for (const row of rows) check(row['own wins %'] >= 85 && row['enemy wins %'] <= 15, `${row.army}: the same army wins at home and loses away`);

  await browser.close(); server.close();
  console.log(failed ? `${failed} failed` : 'OK: paint decides');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
