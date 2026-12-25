// The three stars of a mission (js/stars.js): every goal can be won and lost, what is kept, what extra help does,
// what the screens show, and the colours the stars bring. Usage: node tests/stars.js [screenshotDir]
const { serve, launch } = require('./serve');

(async () => {
  const shots = process.argv[2];
  const server = await serve(), browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: 'nb-NO' });
  let failed = 0;
  const check = (ok, what, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${extra !== '' ? `  (${JSON.stringify(extra)})` : ''}`); if (!ok) failed++; };
  page.on('pageerror', (e) => check(false, 'page error', e.message + '\n' + e.stack));
  await page.goto(server.url);
  const ready = () => page.waitForFunction(() => typeof App !== 'undefined' && App.game, null, { timeout: 60000 });
  await ready();
  const shot = (n) => (shots ? page.screenshot({ path: `${shots}/stars-${n}.png` }) : null);

  // --- the rules
  const r = await page.evaluate(() => {
    const start = (id, more) => new Game(Object.assign(missionById(id).setup(), { mission: id }, more));
    const win = (g) => { g.end('win'); return g.starsWon.map(Number).join(''); };
    const soldier = (g) => g.spawnUnit(0, 'malersoldat', 300, 300), lose = (g, n) => { for (let i = 0; i < n; i++) g.kill(soldier(g), 1); };
    const all = (g) => { for (const p of g.springs) g.paint.fill(p.x, p.y, 130, 0, g.teams[0].color.main, true); for (let i = 0; i < 20; i++) g.update(1 / 30); };
    const out = { every: MISSIONS.every((m) => STARS[m.id]?.length === 2) };
    { const a = start(1), b = start(1), c = start(1); lose(b, 1); c.time = 999; c.kill(c.units.find((u) => u.team === 0 && u.def.worker), 1); out.m1 = [win(a), win(b), win(c)]; }
    { const a = start(2), b = start(2); lose(a, 4); lose(b, 5); out.m2 = [win(a), win(b)]; }
    { const a = start(3), b = start(3), c = start(3); b.seen = true; c.update(1 / 30); c.kill(c.units.find((u) => u.team === 0 && u.type === 'spyttsnegl'), 1); c.update(1 / 30); out.m3 = [win(a), win(b), win(c)]; }
    { const a = start(4), b = start(4); all(a); b.time = 999; out.m4 = [win(a), win(b)]; }
    { const a = start(5), b = start(5); b.sucks = 2; lose(b, 21); out.m5 = [win(a), win(b)]; }
    { const a = start(6), b = start(6); all(a); lose(b, 1); out.m6 = [win(a), win(b)]; }
    { const a = start(7), b = start(7); for (let y = 0; y < a.map.pxH; y += 60) for (let x = 0; x < a.map.pxW; x += 60) a.paint.fill(x, y, 50, 0, a.teams[0].color.main, true); all(a); out.m7 = [win(a), win(b)]; }
    { const a = start(1, { help: true }), b = start(1); b.end('lose'); out.none = [win(a), b.starsWon.map(Number).join('')]; }
    // friends who wake at a light in the cave wake on their own colour: nobody sees them before they have moved
    { const g = start(3); const p = g.springs[0]; g.paint.fill(p.x, p.y, 90, 0, g.teams[0].color.main, true); for (let i = 0; i < 20; i++) g.update(1 / 30);
      const near = g.units.filter((u) => u.team === 0 && dist(u.x, u.y, p.x, p.y) < 200); out.woke = [near.length, near.filter((u) => g.paint.ground(u.x, u.y, 1) > 0).length]; }
    return out;
  });
  check(r.every, 'every mission has two goals');
  check(r.m1.join() === '11,01,10', 'landing: soldiers and time; a lost builder does not count', r.m1);
  check(r.m2.join() === '11,01', 'forest: four soldiers may be lost, not five', r.m2);
  check(r.m3.join() === '11,01,10', 'cave: seen, and a snail lost', r.m3);
  check(r.m4.join() === '11,00', 'light wells: all three, and in time', r.m4);
  check(r.m5.join() === '11,00', 'castle: the mouth and the losses', r.m5);
  check(r.m6.join() === '11,00', 'the road: the friends in the springs, and nobody lost', r.m6);
  check(r.m7.join() === '11,00', 'the contest: a clear lead, and all springs', r.m7);
  check(r.none.join() === '00,00', 'no goal stars with extra help, or without winning', r.none);
  check(r.woke[0] === 3 && r.woke[1] === 3, 'friends in the cave wake on their own colour', r.woke);

  // --- the screens, and what is kept
  await page.evaluate(() => { App.progress = { unlocked: 2, done: [1] }; App.showCampaign(); });
  check(await page.locator('.mission .stars').count() === 2 && await page.locator('.mission .star.on').count() === 1, 'an older save: one star for each mission won');
  check(/1 av 21/.test(await page.locator('.star-sum').textContent()), 'the sum of the stars', await page.locator('.star-sum').textContent());
  const play = async (id, help, before) => {
    await page.evaluate(([id, help]) => { App.help = help; App.startMission(MISSIONS.indexOf(missionById(id))); App.dialogEnd(); }, [id, help]);
    await page.waitForTimeout(400);
    if (before) await page.evaluate(before);
    await page.waitForTimeout(300);
  };
  const finish = async () => { await page.evaluate(() => App.game.end('win')); await page.waitForFunction(() => App.dialogState, null, { timeout: 8000 }); await page.evaluate(() => App.dialogEnd()); await page.waitForTimeout(200); };
  await play(1, false, () => App.game.kill(App.game.spawnUnit(0, 'malersoldat', 300, 300), 1));
  await page.waitForFunction(() => document.querySelector('#objectives .goal.lost'), null, { timeout: 8000 }).catch(() => {});
  const box = await page.locator('#objectives .goal').evaluateAll((e) => e.map((x) => [x.classList.contains('lost'), x.textContent]));
  check(box.length === 2 && box[0][0] && !box[1][0] && /3:\d\d/.test(box[1][1]), 'the goals box: one goal lost, the clock of the other', box);
  await shot('hud');
  await finish();
  const card = await page.locator('.goals.big .goal').evaluateAll((e) => e.map((x) => [!x.classList.contains('lost'), /Ny!/.test(x.textContent)]));
  check(JSON.stringify(card) === '[[true,false],[false,false],[true,true]]', 'the result card: the new star is marked', card);
  check(await page.locator('#r-again').count() === 1 && await page.locator('#r-next').count() === 1, 'play again, or go on');
  await shot('result');
  await play(1, false, () => { App.game.time = 500; });
  await finish();
  check(await page.evaluate(() => JSON.stringify(App.progress.stars[1])) === '[true,true]', 'stars from different tries add up');
  await play(1, true);
  check(/telles ikke/.test(await page.locator('.goals-h').textContent()), 'with extra help the box says that goals are not counted');
  await finish();
  const kept = await page.evaluate(() => { App.help = false; return JSON.parse(localStorage.getItem('starlite.progress') || 'null'); });
  check(JSON.stringify(kept.stars[1]) === '[true,true]', 'and nothing already won is taken away', kept);

  // --- the end of the story shows the stars of the finale too
  await play(5, false);
  await finish();
  check(await page.locator('#screen-end .goals.big .goal').count() === 3, 'the end screen has the stars of the finale');
  await page.waitForTimeout(500);
  await shot('end');

  // --- colours
  const colors = () => page.evaluate(() => { App.showSkirmish(); return [...document.querySelectorAll('[data-k=color]')].map((e) => e.dataset.v); });
  check((await colors()).length === 7, 'seven colours to begin with');
  await page.evaluate(() => { App.progress = { unlocked: 5, done: [1, 2, 7, 6, 3, 4], stars: { 1: [true, true], 2: [true, true], 7: [false, false], 3: 'broken' } }; }); // 10 stars
  check((await colors()).length === 7, 'ten stars: not yet');
  await play(7, false, () => { const g = App.game; for (let y = 0; y < g.map.pxH; y += 60) for (let x = 0; x < g.map.pxW; x += 60) g.paint.fill(x, y, 50, 0, g.teams[0].color.main, true); });
  await page.waitForFunction(() => App.game.springsOf(0) === 3, null, { timeout: 8000 }).catch(() => {});
  await finish();
  check(/Rubin/.test(await page.locator('.new-color').textContent()), 'twelve stars bring a colour, and the card says so');
  await shot('color');
  check((await colors()).includes('ruby') && !(await colors()).includes('night'), 'it is there in free play; the last one is not');
  await page.evaluate(() => { App.showCampaign(); });
  await shot('campaign');
  await page.evaluate(() => { App.startSkirmish({ faction: 'stjerne', color: 'ruby', enemy: 'summ', helper: 'none', difficulty: 'lett', theme: 'eng' }); });
  await page.waitForTimeout(1500);
  await shot('ruby');
  check(await page.locator('#objectives .goal').count() === 0, 'free play has no star goals');

  await browser.close(); server.close();
  if (failed) { console.error(`${failed} failed`); process.exit(1); }
  console.log('OK: stars');
})();
