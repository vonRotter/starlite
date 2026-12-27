// The spring race (js/race.js): the same start for both sides, what the springs give, the bubbling and the rinsing,
// the help for the smaller army, winning and losing, the computer at every level, and the tanks on the screen.
// Usage: node tests/race.js [screenshot dir]
const { serve, launch } = require('./serve');
(async () => {
  const dir = process.argv[2], server = await serve(), browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'nb-NO' });
  const errors = [], fails = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && /shader|THREE/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(server.url);
  await page.waitForFunction(() => typeof App !== 'undefined' && App.game, null, { timeout: 60000 });
  const ok = (name, v, note = '') => { console.log(v ? 'ok  ' : 'FAIL', name, note); if (!v) fails.push(name); };

  const sim = await page.evaluate(() => {
    const real = App.startGame; App.startGame = () => {};
    const out = [], F = ['stjerne', 'summ', 'krystall', 'graa'];
    const make = (o = {}) => new Game(skirmishConfig({ faction: 'stjerne', color: 'orange', enemy: 'summ', enemyColor: 'blue', difficulty: 'middels', theme: 'eng', seed: 7, mode: 'race', ...o }));
    // nobody does anything: only the rules
    const still = (o) => { const g = make(o); for (const t of g.teams) t.ai = null; return g; };
    const run = (g, s) => { for (let t = 0; t < s; t += 1 / 30) g.update(1 / 30); };
    const clear = (g) => { g.units = g.units.filter((u) => u.def.worker); };
    const own = (g, p, t) => g.paint.fill(p.x, p.y, p.r + 10, t, g.teams[t].color.main, true);
    out.push(['an ordinary free game has no tanks', new Game(skirmishConfig({ faction: 'stjerne', color: 'orange', enemy: 'summ', enemyColor: 'blue', difficulty: 'lett', theme: 'eng', seed: 3 })).race === null]);
    for (const theme of MAP_CHOICES) {
      let odd = 0; for (const a of F) for (const b of F) { if (a === b) continue; const g = still({ faction: a, enemy: b, theme }), A = g.sideArmy(0), B = g.sideArmy(1), n = (t) => g.buildings.filter((x) => x.team === t).length; if (n(0) !== 3 || n(1) !== 3 || Math.abs(A - B) > 95 || ![0, 1].every((t) => g.units.some((u) => u.team === t && u.def.painter))) odd++; }
      out.push([`${theme}: both sides start with two workshops, a painter, and armies worth the same`, !odd, odd || '']);
    }
    { const g = still(), p = g.springs[0]; clear(g); own(g, p, 0); run(g, 11); const at = g.tank(0), cr = g.teams[0].fromSprings || 0; out.push(['a spring fills the tank of whoever holds it', at > 0.8 && at < RACE.rate * 11.2 && g.tank(1) === 0, at.toFixed(2)]); out.push(['and gives no crystals here', cr === 0]); }
    { const g = still(); clear(g); const said = []; g.onMessage = (t) => said.push(t); run(g, RACE.first - RACE.warn - 1); const before = g.race.hot; run(g, 2); const h = g.race.hot; out.push(['a bubbling is told beforehand', !before && !!h && !h.on && said.length > 0, said[0]]);
      const mid = Math.min(...g.springs.map((p) => dist(p.x, p.y, g.map.pxW / 2, g.map.pxH / 2))); out.push(['the first one is in the middle', Math.abs(dist(h.p.x, h.p.y, g.map.pxW / 2, g.map.pxH / 2) - mid) < 1]);
      own(g, h.p, 0); run(g, RACE.warn); const a = g.tank(0); own(g, h.p, 0); run(g, 10); const got = g.tank(0) - a; out.push(['while it bubbles it gives four times as much', Math.abs(got - RACE.rate * RACE.hot * 10) < 0.5, got.toFixed(2)]);
      run(g, RACE.last - 9); out.push(['then it has rinsed itself, and is nobody\'s', g.race.hot === null && h.p.owner === -1 && g.paint.share(h.p.x, h.p.y, h.p.r, 1).own < 0.1, h.p.owner]);
      run(g, RACE.every - RACE.last - RACE.warn + 1); const behind = g.buildings.find((x) => x.team === 1), next = g.race.hot && g.race.hot.p; out.push(['the next one is nearest to whoever is behind', !!next && g.springs.every((p) => p === h.p || dist(p.x, p.y, behind.x, behind.y) >= dist(next.x, next.y, behind.x, behind.y) - 1)]); }
    for (const [less, more] of [[0, 1], [1, 0]]) { const g = still(); g.units = g.units.filter((u) => u.def.worker || u.team === more); const A = g.sideArmy(more); run(g, RACE.first + RACE.last - 0.5); const had = g.sideArmy(less); run(g, 1); const now = g.sideArmy(less); out.push([`the smaller army gets help, also when it is ${less ? "the computer's" : 'yours'}, and does not become the larger`, had === 0 && now > A * 0.6 && now <= A, `${Math.round(now)} beside ${Math.round(A)}`]); }
    { const g = still({ helper: 'krystall', helperColor: 'green' }), p = g.springs[0]; clear(g); own(g, p, 2); run(g, 10); out.push(['a friend fills the same tank', g.tank(0) > 0.7 && g.tank(0) === g.tank(2) && g.tank(1) === 0, g.tank(0).toFixed(2)]); }
    { const g = still(); g.race.tank[0] = RACE.goal; run(g, 0.5); out.push(['a full tank wins', g.over && g.result === 'win']); }
    { const g = still(); g.race.tank[1] = RACE.goal; run(g, 0.5); out.push(['the opponent\'s full tank loses, and the card says why', g.over && g.result === 'lose' && !!g.failText, g.failText]); }
    { const g = still(); for (const b of g.buildings) if (b.team === 1) b.dead = true; run(g, 0.6); out.push(['painting over every building still wins', g.over && g.result === 'win']); }
    // the computer: every race ends with a full tank, the harder level wins, and both sides come to the bubbling
    const race = (a, b, k, theme) => { const g = make({ faction: F[k % 4], enemy: F[(k + 1 + (k >> 2)) % 4], difficulty: b, seed: 40 + k, theme }); g.teams[0].ai = new AI(g, 0, a); let on = 0, both = 0, n = 0; while (!g.over && g.time < 1200) { g.update(1 / 30); if (g.time > n) { n += 2; const h = g.race.hot; if (h && h.on) { on++; if ([0, 1].every((t) => g.units.some((u) => u.team === t && u.def.dmg && dist(u.x, u.y, h.p.x, h.p.y) < 300))) both++; } } } return { win: g.result === 'win', t: g.time, over: g.over, both: both / on }; };
    let better = 0, ended = 0, both = 0, long = 0, n = 0;
    for (let k = 0; k < 8; k++) { const theme = MAP_CHOICES[k % 5], up = race('middels', 'lett', k, theme), down = race('lett', 'middels', k, theme); better += up.win + !down.win; for (const r of [up, down]) { n++; ended += r.over; both += r.both; long = Math.max(long, r.t); } }
    out.push(['the harder level wins', better >= 13, `${better} of ${n}`]); out.push(['every race ends', ended === n && long < 900, `longest ${Math.round(long)} s`]); out.push(['both armies come when it bubbles', both / n > 0.3, (both / n).toFixed(2)]);
    { const g = make({ difficulty: 'fredelig' }); let far = 0; g.teams[0].ai = null; const mine = g.springs[0]; clear(g); g.units = g.units.filter((u) => u.team === 0 || u.def.worker); own(g, mine, 0); for (let i = 0; i < 30 * 50; i++) { g.update(1 / 30); if (mine.owner !== 0) far++; } out.push(['the peaceful level leaves the springs you hold alone', far < 60, far]); }
    App.startGame = real; return out;
  });
  for (const r of sim) ok(...r);

  // the menu, the tanks, and the button between them
  const click = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
  await page.evaluate(() => App.showSkirmish()); await click('[data-k="mode"][data-v="race"]'); await click('#s-start');
  await page.waitForFunction(() => App.mode === 'game' && App.game.race);
  const ui = await page.evaluate(async () => {
    const g = App.game, f = (n) => new Promise((r) => { const go = () => (n-- ? requestAnimationFrame(go) : r()); go(); }), el = document.getElementById('race'), out = [];
    for (const t of g.teams) t.ai = null; App.paused = false;
    while (g.time < 62) g.update(1 / 30); g.race.tank[0] = 40; g.race.tank[1] = 85; await f(20);
    const w = (s) => el.querySelector(s).getBoundingClientRect().width, box = (e) => e.getBoundingClientRect(), a = box(el), b = box(document.getElementById('objectives')), c = box(document.getElementById('topbar'));
    out.push(['the tanks show how full they are', Math.abs(w('.us i') / w('.us') - 0.4) < 0.04 && el.querySelector('.us b').textContent === '40' && el.querySelector('.them').classList.contains('near')]);
    out.push(['nothing lies on top of them', !(b.right > a.left && b.left < a.right && b.bottom > a.top && b.top < a.bottom) && a.top >= c.bottom - 10, `${Math.round(a.top)} ${Math.round(b.top)}`]);
    App.input.centerOn(100, 100); await f(3); const p = g.race.hot.p; el.click(); await f(6); const s = App.renderer.project(p.x, p.y); out.push(['the button between them shows the spring that bubbles', el.classList.contains('hot') && s.x > 300 && s.x < 980 && s.y > 60 && s.y < 560, `${Math.round(s.x)}, ${Math.round(s.y)}`]);
    return out;
  });
  for (const r of ui) ok(...r);
  if (dir) await page.screenshot({ path: `${dir}/race.png` });
  await page.evaluate(() => { App.game.race.tank[1] = 100; });
  await page.waitForSelector('#screen-result:not(.hidden)', { timeout: 20000 });
  const card = await page.evaluate(() => document.getElementById('screen-result').textContent.replace(/\s+/g, ' ')); ok('the card says how full both tanks were', /Tanken din/.test(card) && /Motstanderens tank/.test(card));
  await click('#r-again'); await page.waitForFunction(() => App.mode === 'game' && !App.game.over); ok('and again is a race again', await page.evaluate(() => !!App.game.race && App.game.tank(0) < 5));
  await page.evaluate(() => { App.quitToMenu(); }); await page.waitForTimeout(200);

  await browser.close(); server.close();
  for (const e of errors) console.log('error', e);
  console.log(fails.length || errors.length ? `${fails.length} failed` : 'all ok');
  if (fails.length || errors.length) process.exit(1);
})();
