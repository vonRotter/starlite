// The maps of free play (js/layouts.js): fair to both sides, everything can be reached, bases stand flat, high ground
// protects, no paint in the shallows, nobody ends up inside a cliff or in the air, and clicks hit what one sees on a hill.
// Usage: node tests/maps.js [screenshot dir]
const { serve, launch } = require('./serve');
(async () => {
  const dir = process.argv[2], server = await serve(), browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [], fails = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && /shader|THREE/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(server.url);
  await page.waitForFunction(() => typeof App !== 'undefined' && App.game, null, { timeout: 60000 });
  const ok = (name, v, note = '') => { console.log(v ? 'ok  ' : 'FAIL', name, note); if (!v) fails.push(name); };

  const land = await page.evaluate(() => {
    const out = [], real = App.startGame; App.startGame = () => {};
    const cfg = (theme, seed, o = {}) => skirmishConfig({ faction: 'stjerne', color: 'orange', enemy: 'summ', enemyColor: 'blue', difficulty: 'fredelig', theme, seed, ...o });
    for (const theme of MAP_CHOICES) {
      let odd = 0, lost = 0, tilted = 0, poor = 0, n = 0; const looks = new Set();
      for (const helper of [null, 'krystall']) for (let seed = 1; seed <= 15; seed++) {
        const c = cfg(theme, seed * 131, { helper, helperColor: 'green' }), { map, crystals } = generateMap(c.map), { w, h } = map, homes = [...c.map.bases, ...c.map.expansions]; n++;
        looks.add(map.tiles.join(''));
        for (let i = 0; i < w * h; i++) if (map.tiles[i] !== map.tiles[w * h - 1 - i]) { odd++; break; }
        const P = homes.map((b) => [b.tx + 1, b.ty + 1]).concat(c.map.springs.map((p) => [p.tx, p.ty])), seen = new Set([P[0][1] * w + P[0][0]]), q = [...seen];
        while (q.length) { const k = q.pop(), x = k % w, y = (k - x) / w; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (map.terrainOpen(x + a, y + b)) { const j = (y + b) * w + x + a; if (!seen.has(j)) { seen.add(j); q.push(j); } } }
        if (P.some(([x, y]) => !seen.has(y * w + x))) lost++;
        if (!homes.every((b) => map.areaFlat(b.tx, b.ty, 4, 4))) tilted++;
        if (homes.some((b) => crystals.filter((k) => Math.hypot(k.tx - b.tx - 1.5, k.ty - b.ty - 1.5) < 8).length < 6)) poor++;
      }
      out.push([theme + ': the same land for both sides', !odd, odd || ''], [theme + ': every home, crystal field, and spring can be reached', !lost, lost || ''], [theme + ': bases have flat ground and crystals', !tilted && !poor], [theme + ': no two games on quite the same land', looks.size > n * 0.4, looks.size + ' of ' + n]);
    }
    // high ground
    const bare = (theme) => { const g = new Game(cfg(theme, 7)); g.teams[1].ai = null; g.units = []; g.resources = []; return g; };
    const find = (m, f) => { for (let y = 3; y < m.h - 3; y++) for (let x = 3; x < m.w - 3; x++) if (m.walkable(x, y) && f((x + 0.5) * TILE, (y + 0.5) * TILE, y * m.w + x)) return { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE }; return null; };
    { const g = bare('eng'), m = g.map, up = find(m, (x, y) => m.isHigh(x, y)), low = find(m, (x, y) => !m.isHigh(x, y) && m.heightAt(x, y) < 1), d = {}, shot = (from, to) => g.uphill({ def: UNITS.malersoldat, ...from }, { ...to });
      out.push(['there is a hill in the meadow', !!up && !!low && m.heightAt(up.x, up.y) > 30]);
      out.push(['a shot from below does less, from above or on the level it does not', shot(low, up) === HILL_SHOT && shot(up, low) === 1 && shot(up, up) === 1 && shot(low, low) === 1]);
      out.push(['flyers do not care about hills', g.uphill({ def: UNITS.stjerneseiler, air: true, ...low }, up) === 1 && g.uphill({ def: UNITS.malersoldat, ...low }, { air: true, ...up }) === 1]); }
    // no paint in the shallows, and no building
    { const g = bare('strand'), m = g.map, s = find(m, (x, y, i) => m.tiles[i] === T_SHOAL && m.tiles[i + 1] === T_SHOAL && m.tiles[i + m.w] === T_SHOAL && m.tiles[i + m.w + 1] === T_SHOAL && m.tiles[i - 1] === T_SHOAL && m.tiles[i - m.w] === T_SHOAL);
      out.push(['one can wade over to the island', !!s]); if (s) { g.splat(s.x, s.y, 60, 0, true); const p = g.paint.share(s.x, s.y, 14, g.teams[0].side); out.push(['paint does not stick there', p.own === 0, p.own]); out.push(['and nothing can be built there', !m.areaFlat(Math.floor(s.x / TILE), Math.floor(s.y / TILE), 2, 2)]); } }
    // tricks that move somebody never leave them inside a cliff, or in the air above nothing
    { let bad = 0, n = 0; const rng = makeRng(5);
      for (const theme of ['eng', 'grotte', 'sky']) { const g = bare(theme), m = g.map; for (let k = 0; k < 40; k++) { const p = { x: rng() * m.pxW, y: rng() * m.pxH }; if (!m.walkable(Math.floor(p.x / TILE), Math.floor(p.y / TILE))) continue; const type = k % 2 ? 'glimtskytter' : 'rullebil', u = g.spawnUnit(0, type, p.x, p.y); u.trick = 1; g.cmdTrick([u], TRICK_OF[type], p.x + (rng() - 0.5) * 600, p.y + (rng() - 0.5) * 600); for (let i = 0; i < 70; i++) g.update(1 / 30); n++; if (!m.terrainOpen(Math.floor(u.x / TILE), Math.floor(u.y / TILE))) bad++; g.units = []; } }
      out.push(['dashes and jumps end on land', !bad && n > 50, `${bad} of ${n}`]); }
    App.startGame = real; return out;
  });
  for (const r of land) ok(...r);

  // the picture and the clicks
  for (const theme of ['eng', 'skog', 'grotte', 'sky', 'strand']) {
    const r = await page.evaluate(async (theme) => {
      App.startSkirmish({ faction: 'stjerne', color: 'orange', enemy: 'summ', helper: 'none', difficulty: 'fredelig', theme });
      const g = App.game, m = g.map, R = App.renderer; App.paused = true; const frames = (n) => new Promise((f) => { const go = () => (n-- ? requestAnimationFrame(go) : f()); go(); });
      let far = 0, n = 0;
      for (let k = 0; k < 60; k++) { const x = m.pxW * (0.1 + 0.8 * ((k * 0.618) % 1)), y = m.pxH * (0.1 + 0.8 * ((k * 0.37) % 1)), i = Math.floor(y / TILE) * m.w + Math.floor(x / TILE); if (m.tiles[i] !== T_GROUND || (m.ramp && m.ramp[i] >= 0)) continue;
        const behind = [1, 2].some((d) => m.heightAt(x, y + d * TILE) > m.heightAt(x, y) + 5); if (behind) continue; // (hidden by a cliff in front of it)
        App.cam.x = x - 500; App.cam.y = y - 500; const s = R.project(x, y), p = App.input.toWorld(s.x, s.y); n++; if (Math.hypot(p.x - x, p.y - y) > 5) far++; }
      const top = m.high && [...m.high.keys()].find((i) => m.high[i] && m.tiles[i] === T_GROUND && m.ramp[i] < 0 && i % m.w > 20 && i > 12 * m.w);
      if (top) { App.cam.x = (top % m.w) * TILE - 640; App.cam.y = Math.floor(top / m.w) * TILE - 500; } await frames(4);
      return { far, n, gl: !!R.gl || !!R.world };
    }, theme);
    ok(theme + ': a click lands where one points, also on hills', !r.far && r.n > 15, `${r.far} of ${r.n}`);
    if (dir) await page.screenshot({ path: `${dir}/map-${theme}.png` });
  }
  if (dir) { await page.evaluate(() => { App.showMenu(); App.showSkirmish(); }); await page.waitForTimeout(500); await page.evaluate(() => document.querySelector('.mapcard').scrollIntoView()); await page.waitForTimeout(300); await page.screenshot({ path: dir + '/map-menu.png' }); }
  for (const e of errors) console.log('ERROR', e);
  console.log(fails.length || errors.length ? `${fails.length} failed, ${errors.length} errors` : 'all fine');
  await browser.close(); server.close(); process.exit(fails.length || errors.length ? 1 : 0);
})();
