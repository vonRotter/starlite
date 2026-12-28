// What the Couch island hears (js/island.js): a story mission won is written once, with the time of the first win; an
// old save fills it in; nothing is written when the game is played on its own.
const { serve, launch } = require('./serve');

const KEY = 'p.kid.island.from.starlite';
(async () => {
  const server = await serve();
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 640 } });
  let failed = 0;
  const check = (ok, what, extra = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${extra ? `  (${extra})` : ''}`); if (!ok) failed++; };
  page.on('pageerror', (e) => check(false, 'page error', e.message));
  const ready = () => page.waitForFunction(() => typeof App !== 'undefined' && App.game, null, { timeout: 60000 });
  const open = async (query = '') => { await page.goto(server.url + query); await ready(); };
  const heard = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  const set = (k, v) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [k, v]);
  /** Play mission n (1 to 5) to its end: 'win' or 'lose', and wait for what comes after. */
  const finish = async (n, result) => {
    await page.evaluate(([n, r]) => { App.startMission(n - 1); App.dialogEnd(); App.onEnd(r); }, [n, result]);
    await page.waitForTimeout(2300);
    await page.evaluate(() => { App.dialogEnd?.(); App.quitToMenu(); });
  };

  await open();
  await set('starlite.progress', JSON.stringify({ unlocked: 3, done: [1, 2] }));
  await open();
  check(!(await page.evaluate(() => Object.keys(localStorage).some((k) => k.includes('island.from')))), 'played on its own, nothing is written');

  await open('?profile=kid&lang=en');
  check((await heard()) === null, 'a new profile: nothing done, nothing written');
  await finish(1, 'lose');
  check((await heard()) === null, 'a lost mission is not written');
  await finish(1, 'win');
  const one = await heard();
  check(one?.v === 1 && Object.keys(one.done).join() === 'm1' && one.done.m1 > Date.now() - 60000, 'a mission won is written', JSON.stringify(one));
  await finish(1, 'win');
  await open('?profile=kid&lang=en');
  check(JSON.stringify(await heard()) === JSON.stringify(one), 'winning it again and reloading keep the first time');

  await set('p.kid.starlite.progress', JSON.stringify({ unlocked: 5, done: [1, 2, 4, 9] }));
  await open('?profile=kid&lang=en');
  const two = await heard();
  check(Object.keys(two.done).sort().join() === 'm1,m2,m4' && two.done.m1 === one.done.m1, 'an old save fills in what is missing', JSON.stringify(two));
  for (const junk of ['{oops', '7', '{"v":1,"done":[1]}']) {
    await set(KEY, junk);
    await open('?profile=kid&lang=en');
    check(Object.keys((await heard())?.done ?? {}).sort().join() === 'm1,m2,m4', `an unreadable list is written anew: ${junk}`);
  }

  // the way back: a choice in the main menu and in the pause menu, only when opened from the island
  const back = `${server.url}index.html?island=1`;
  await open(`?profile=kid&lang=en&return=${encodeURIComponent(back)}`);
  check(await page.locator('#m-island').isVisible() && (await page.locator('body > a').count()) === 0, 'opened from the island: the main menu leads back, and there is no small link in the corner');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.evaluate(() => { App.startMission(0); App.dialogEnd(); App.togglePause(); });
  check(await page.locator('#p-island').isVisible(), 'the pause menu does too');
  await page.click('#p-island'); await page.waitForURL(back, { timeout: 20000 }).catch(() => {});
  check(page.url() === back, 'and it goes there', page.url());
  await page.evaluate(() => sessionStorage.clear()); await open();
  check(!(await page.locator('#m-island').count()), 'played on its own, no way back is offered');

  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
