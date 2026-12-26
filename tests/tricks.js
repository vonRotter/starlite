// Tricks (js/tricks.js): charging, each kind of trick, stepping out of circles, the computer's use of them, and the buttons and keys.
// Usage: node tests/tricks.js [screenshot dir]
const { serve, launch } = require('./serve');
(async () => {
  const dir = process.argv[2], server = await serve(), browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [], fails = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url);
  await page.waitForFunction(() => typeof App !== 'undefined' && App.game, null, { timeout: 60000 });
  const ok = (name, v, note = '') => { console.log(v ? 'ok  ' : 'FAIL', name, note); if (!v) fails.push(name); };
  const sim = await page.evaluate(() => {
    App.startGame = () => {};
    const out = [];
    const make = (level = 'fredelig', a = 'stjerne', b = 'summ') => { const cfg = skirmishConfig({ faction: a, color: 'orange', enemy: b, enemyColor: 'blue', difficulty: level, theme: 'eng', seed: 7 }); cfg.map = { ...cfg.map, layout: null, density: 0 }; return new Game(cfg); }; // (a bare field: the real maps have hills and woods)
    // an open place, with nothing on it
    const field = (ai = null, a, b) => {
      const g = make('middels', a, b); g.teams[1].ai = null; g.units = []; g.resources = []; g.springs = [];
      let best = null; const m = g.map;
      for (let y = 8; y < m.h - 8 && !best; y++) for (let x = 12; x < m.w - 12; x++) { let free = true; for (let j = -6; j <= 6 && free; j++) for (let i = -10; i <= 10; i++) if (!m.walkable(x + i, y + j)) { free = false; break; } if (free && g.buildings.every((q) => dist(q.x, q.y, x * TILE, y * TILE) > 620)) { best = { x: x * TILE, y: y * TILE }; break; } }
      g.at = best || { x: m.pxW / 2, y: m.pxH / 2 };
      if (ai != null) { g.teams[1].ai = new AI(g, 1, 'middels', { build: false, attack: false }); g.teams[1].ai.tricks = ai; g.teams[1].ai.think = () => {}; }
      return g;
    };
    const run = (g, s) => { for (let t = 0; t < s; t += 1 / 30) g.update(1 / 30); };
    const put = (g, team, type, dx, dy) => { const u = g.spawnUnit(team, type, g.at.x + dx, g.at.y + dy); u.trick = 1; u.hold = true; return u; };
    out.push(['the field is open', !!field().at]);
    for (const [t, id] of Object.entries(TRICK_OF)) if (!UNITS[t] || !TRICKS[id]) out.push(['data ' + t, false]);
    const by = {}; for (const t of Object.keys(TRICK_OF)) { const f = UNITS[t].faction; (by[f] = by[f] || []).push(UNITS[t].trick.key); }
    out.push(['two tricks for each people, on different keys', Object.keys(by).length === 4 && Object.values(by).every((k) => k.length === 2 && k[0] !== k[1]), JSON.stringify(by)]);
    // charging
    { const g = field(), a = put(g, 0, 'rullebil', -200, 0), b = put(g, 0, 'rullebil', 200, 0), c = put(g, 0, 'rullebil', 0, 100); a.trick = b.trick = c.trick = 0;
      g.splat(a.x, a.y, 60, 0, true); g.splat(b.x, b.y, 60, 1, true); a.groundT = b.groundT = 0; a.def = { ...a.def, painter: 0, trail: 0 }; b.def = { ...b.def, painter: 0, trail: 0 }; c.def = { ...c.def, painter: 0, trail: 0 }; run(g, 5);
      out.push(['charges faster on your own colour than on bare ground', a.trick > c.trick * 1.3, `${a.trick.toFixed(2)} ${c.trick.toFixed(2)}`]); }
    { const g = field(), u = put(g, 0, 'rullebil', 0, 0); u.trick = 0.5; const e = g.cmdTrick([u], 'fullgass', u.x + 100, u.y); out.push(['not before it has charged, and it says so', !!e && !u.dash, e]); }
    // dash
    { const g = field(), u = put(g, 0, 'rullebil', -120, 0), e = put(g, 1, 'sprettbille', -20, 4), f = put(g, 1, 'kjempebille', 40, 0), off = put(g, 1, 'spyttsnegl', 0, 120); const x0 = u.x, h = [e.hp, f.hp];
      e.hp = e.maxHp = 500; h[0] = 500; for (const q of [e, f, off]) { q.def = { ...q.def, dmg: 0.001 }; } u.def = { ...u.def, dmg: 0.001 };
      g.cmdTrick([u], 'fullgass', g.at.x + 130, g.at.y); run(g, 0.4); const still = Math.abs(u.x - x0) < 4; let stun = 0; for (let i = 0; i < 40; i++) { g.update(1 / 30); stun = Math.max(stun, e.stunT, f.stunT ? 0.01 : 0); }
      out.push(['a dash waits first, so it can be seen', still]); out.push(['and then crosses the field', u.x - x0 > 200, (u.x - x0).toFixed()]);
      out.push(['it hurts and knocks over whoever is in the way', e.hp < h[0] - 8 && f.hp < h[1] - 8 && stun > 0.5, `${(h[0] - e.hp).toFixed()} ${(h[1] - f.hp).toFixed()} ${stun.toFixed(2)}`]); out.push(['not whoever stands beside it', off.hp === off.maxHp]);
      out.push(['and it paints a road', g.paint.share(g.at.x, g.at.y, 25, g.teams[0].side).own > 0.6]); }
    // rain
    { const g = field(), u = put(g, 0, 'malerrobot', -250, 0), e = put(g, 1, 'spyttsnegl', 0, 0), fl = put(g, 1, 'vingesumm', 10, 10), own = put(g, 0, 'malersoldat', 20, 0); for (const q of [u, e, fl, own]) { q.def = { ...q.def, dmg: 0.0001 }; q.hp = q.maxHp = 400; }
      g.cmdTrick([u], 'malingsregn', g.at.x, g.at.y); run(g, 0.9); const before = e.hp > 399; run(g, 1); out.push(['rain gives a warning first', before]); out.push(['then it hits all enemies in the circle, flyers too', e.hp < 370 && fl.hp < 370, `${e.hp.toFixed()} ${fl.hp.toFixed()}`]); out.push(['and never your own', own.hp > 399]); }
    { const g = field(), u = put(g, 0, 'malerrobot', -330, 0), e = put(g, 1, 'spyttsnegl', 150, 0); u.hold = false; e.def = { ...e.def, dmg: 0.0001 }; e.hp = e.maxHp = 900; u.def = { ...u.def, dmg: 0.0001 }; g.cmdTrick([u], 'malingsregn', e.x, e.y); run(g, 0.2); const walks = u.state === 'trick' && u.trick >= 1; run(g, 8); out.push(['out of reach: it walks up first', walks && u.trick < 1 && e.hp < 880, e.hp.toFixed()]); }
    // puddle
    { const g = field(null, 'summ', 'stjerne'), u = put(g, 0, 'spyttsnegl', -160, 0), e = put(g, 1, 'malersoldat', 0, 0); u.def = { ...u.def, dmg: 0.0001 }; e.def = { ...e.def, dmg: 0.0001 }; const v0 = g.speedOf(e); g.cmdTrick([u], 'slimpytt', e.x, e.y); run(g, 1.4); const v1 = g.speedOf(e); run(g, 8); out.push(['a puddle slows those in it, and dries up', v1 < v0 * 0.62 && !g.zones.length, `${v0.toFixed()} ${v1.toFixed()}`]); }
    // blink
    { const g = field(null, 'krystall', 'summ'), us = [0, 1, 2].map((i) => put(g, 0, 'glimtskytter', -100, i * 24)), x = us.map((u) => u.x); g.cmdTrick(us, 'glimt', g.at.x + 300, g.at.y + 24); out.push(['all who are picked jump together, as far as it reaches', us.every((u, i) => Math.abs(u.x - x[i] - 150) < 8 && u.trick === 0), us.map((u, i) => (u.x - x[i]).toFixed()).join()]); }
    // bubble
    { const g = field(null, 'krystall', 'summ'), u = put(g, 0, 'lyskjempe', 0, 0), a = put(g, 0, 'lysvokter', 40, 0), far = put(g, 0, 'lysvokter', 300, 0), e = put(g, 1, 'spyttsnegl', 0, 200); g.cmdTrick([u], 'lysboble', 0, 0); const h = a.hp + a.shield; g.damage(a, 20, e); out.push(['a bubble takes the hits of friends close by', a.bubble === TRICKS.lysboble.hp - 20 && a.hp + a.shield === h && !far.bubble]); run(g, 7.5); out.push(['and bursts after a while', !a.bubble]); }
    // stepping out
    const dodge = (k) => { let out = 0; for (let i = 0; i < 40; i++) { const g = field(k), u = put(g, 0, 'malerrobot', -250, 0), e = put(g, 1, 'sprettbille', 30, 0); e.hold = false; e.hp = e.maxHp = 900; e.def = { ...e.def, dmg: 0.0001 }; u.def = { ...u.def, dmg: 0.0001 }; g.cmdTrick([u], 'malingsregn', g.at.x, g.at.y); run(g, 1.6); if (e.hp > 890) out++; } return out; };
    const d0 = dodge(0), d3 = dodge(3); out.push(['easy ones stay in the circle, hard ones step out of it', d0 <= 2 && d3 >= 20, `${d0}/40 ${d3}/40`]);
    { const g = field(), u = put(g, 1, 'spyttsnegl', -120, 0), e = put(g, 0, 'malersoldat', 0, 0); e.def = { ...e.def, dmg: 0.0001 }; u.def = { ...u.def, dmg: 0.0001 }; g.cmdTrick([u], 'slimpytt', e.x, e.y); run(g, 3); out.push(['your own never step out by themselves', !e.flee && Math.abs(e.x - g.at.x) < 5 && e.hp < e.maxHp]); }
    // after a trick it goes on with what it was doing
    { const g = field(), u = put(g, 0, 'rullebil', -200, 0); u.hold = false; g.cmdMove([u], g.at.x + 200, g.at.y + 90, true); run(g, 0.2); g.cmdTrick([u], 'fullgass', u.x + 40, u.y - 80); run(g, 9); out.push(['afterwards it goes on with its order', dist(u.x, u.y, g.at.x + 200, g.at.y + 90) < 40, dist(u.x, u.y, g.at.x + 200, g.at.y + 90).toFixed()]); }
    // whole games
    const count = (level) => { const cfg = skirmishConfig({ faction: 'krystall', color: 'orange', enemy: 'summ', enemyColor: 'blue', difficulty: level, theme: 'eng', seed: 11 }); cfg.teams[0].ai = level; cfg.teams[0].isPlayer = false; const g = new Game(cfg); while (!g.over && g.time < 900) g.update(1 / 30); return [g.teams[0].tricks || 0, g.teams[1].tricks || 0, Math.round(g.time)]; };
    const e0 = count('supersnill'), m = count('middels'); out.push(['the computer uses them in a real game at the middle level', m[0] + m[1] >= 4, m.join()]); out.push(['and not at the gentlest', e0[0] + e0[1] === 0, e0.join()]);
    return out;
  });
  for (const [n, v, note] of sim) ok(n, v, note);

  // ---- buttons and keys, in a real game ----
  await page.reload(); await page.waitForFunction(() => typeof App !== 'undefined' && App.game, null, { timeout: 60000 });
  await page.evaluate(() => { localStorage.removeItem('starlite.tricks'); const cfg = skirmishConfig({ faction: 'stjerne', color: 'orange', enemy: 'summ', enemyColor: 'pink', difficulty: 'fredelig', theme: 'eng', seed: 7 }); cfg.map = { ...cfg.map, layout: null, density: 0 }; App.startGame(cfg); });
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const g = App.game, b = g.buildings.find((q) => q.team === 0); let at = null;
    for (let r = 5; r < 16 && !at; r++) for (let a = 0; a < 12; a++) { const x = b.x + Math.cos(a / 2) * r * TILE, y = b.y + Math.sin(a / 2) * r * TILE; let free = true; for (let j = -3; j <= 3; j++) for (let i = -7; i <= 7; i++) if (!g.map.walkablePx(x + i * TILE, y + j * TILE)) free = false; if (free) { at = { x, y }; break; } }
    window.AT = at; g.teams[1].ai = null; const put = (t, y, dx, dy) => { const u = g.spawnUnit(t, y, at.x + dx, at.y + dy); u.trick = 0.99; if (t) { u.def = { ...u.def, dmg: 0.001, sight: 1 }; u.hp = u.maxHp = 300; } return u; };
    window.US = [put(0, 'rullebil', -200, 0), put(0, 'rullebil', -190, 40), put(0, 'malerrobot', -160, -50)]; window.FOE = [put(1, 'sprettbille', 60, 0), put(1, 'sprettbille', 80, 30), put(1, 'spyttsnegl', 100, -20)];
    for (const u of window.US) { u.hold = true; u.def = { ...u.def, dmg: 0.001 }; }
    App.input.select(window.US); App.input.centerOn(at.x, at.y);
  });
  // (on a busy machine the game's clock runs slower than the wall's)
  await page.waitForFunction(() => US.every((u) => u.trick >= 1), null, { timeout: 30000 }).catch(() => {}); await page.waitForTimeout(900);
  const shot = async (n) => { if (dir) await page.screenshot({ path: `${dir}/${n}.png` }); };
  const st = () => page.evaluate(() => ({ btn: [...document.querySelectorAll('.cmd.trick')].map((b) => b.textContent + (b.classList.contains('ready') ? '*' : '')), mode: App.input.mode, dash: US.map((u) => !!u.dash), trick: US.map((u) => +u.trick.toFixed(2)), said: !document.getElementById('say').classList.contains('hidden'), zones: App.game.zones.length }));
  let s = await st();
  ok('two trick buttons, both ready', s.btn.length === 2 && s.btn.every((b) => b.endsWith('*')) && s.btn[0][0] === 'T' && s.btn[1][0] === 'R', JSON.stringify(s.btn)); ok('the first ready trick is explained', s.said);
  const at = await page.evaluate(() => { const c = App.renderer || App.input.R, p = c.project(AT.x + 70, AT.y, 0), r = App.input.canvas.getBoundingClientRect(); return { x: p.x + r.left, y: p.y + r.top }; });
  await page.mouse.move(at.x, at.y); await page.keyboard.press('t'); await page.waitForTimeout(300); s = await st(); ok('T aims', s.mode && s.mode.type === 'trick' && s.mode.what === 'fullgass'); await shot('aim');
  await page.mouse.click(at.x, at.y); await page.waitForTimeout(250); s = await st(); ok('a click sends one of the two, the nearest', s.dash.filter(Boolean).length === 1 && !s.mode, JSON.stringify(s.dash)); await shot('dash');
  await page.waitForTimeout(1500);
  await page.keyboard.press('r'); await page.waitForTimeout(150); await page.mouse.click(at.x, at.y); await page.waitForTimeout(650); await shot('rain'); s = await st(); ok('R and a click make it rain', s.zones >= 1 && s.trick[2] < 0.3, JSON.stringify(s.trick)); await page.waitForTimeout(900); await shot('splash');
  await page.keyboard.press('r'); await page.waitForTimeout(150); s = await st(); ok('one that is charging does not aim', !s.mode);
  await page.keyboard.press('t'); await page.waitForTimeout(100); await page.keyboard.press('Escape'); await page.waitForTimeout(100); s = await st(); ok('Esc lets go', !s.mode);
  await page.evaluate(() => { App.input.sc = false; App.hud.dirty = true; US.forEach((u) => { u.trick = 1; }); }); await page.waitForTimeout(300); await page.keyboard.press('1'); await page.waitForTimeout(200); s = await st(); ok('simple controls: number keys', s.mode && s.mode.type === 'trick', JSON.stringify(s.btn));
  await browser.close(); server.close();
  if (errors.length) { console.error(errors.join('\n')); fails.push('page errors'); }
  if (fails.length) { console.error('FAILED: ' + fails.join('; ')); process.exit(1); }
  console.log('all fine');
})();
